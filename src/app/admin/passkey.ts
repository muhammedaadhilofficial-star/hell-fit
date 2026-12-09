import { getAdminKey } from './auth'

/** Fingerprint / Face ID unlock for the developer panel (WebAuthn passkeys). */
export const passkeysSupported = () =>
  typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined' && Boolean(navigator.credentials)

function toBytes(value: string) {
  const normalised = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalised.padEnd(Math.ceil(normalised.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function toBase64Url(value: ArrayBuffer | Uint8Array) {
  const view = value instanceof Uint8Array ? value : new Uint8Array(value)
  let binary = ''
  for (const byte of view) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function passkeyMessage(error: unknown) {
  const name = (error as { name?: string })?.name
  if (name === 'NotAllowedError') return 'The fingerprint prompt was dismissed or timed out.'
  if (name === 'InvalidStateError') return 'This device already has a fingerprint saved for the site.'
  if (name === 'SecurityError') return 'This browser will not allow fingerprint unlock on this address.'
  return (error as Error)?.message || 'Fingerprint unlock failed.'
}

export async function passkeyAvailable(): Promise<boolean> {
  if (!passkeysSupported()) return false
  try {
    const response = await fetch('/api/passkeys/status', { cache: 'no-store' })
    if (!response.ok) return false
    const body = (await response.json()) as { available?: boolean }
    return Boolean(body.available)
  } catch {
    return false
  }
}

export async function registerPasskey(label = 'Fingerprint / Face ID') {
  if (!passkeysSupported()) throw new Error('This browser has no fingerprint support.')
  const key = getAdminKey()
  if (!key) throw new Error('Unlock the panel before adding a fingerprint.')

  const optionsResponse = await fetch('/api/admin/passkeys/options', { method: 'POST', headers: { 'x-admin-key': key } })
  const options = (await optionsResponse.json().catch(() => ({}))) as {
    challengeId?: string
    challenge?: string
    rpId?: string
    rpName?: string
    userId?: string
    userName?: string
    userDisplayName?: string
    error?: string
  }
  if (!optionsResponse.ok || !options.challenge || !options.challengeId || !options.rpId) {
    throw new Error(options.error ?? 'Could not start fingerprint setup.')
  }

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: toBytes(options.challenge),
      rp: { id: options.rpId, name: options.rpName ?? 'Hell Fit' },
      user: {
        id: toBytes(options.userId ?? ''),
        name: options.userName ?? 'developer',
        displayName: options.userDisplayName ?? 'Hell Fit developer',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      timeout: 60_000,
      attestation: 'none',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
    },
  })) as PublicKeyCredential | null
  if (!credential) throw new Error('Fingerprint setup was cancelled.')

  const attestation = credential.response as AuthenticatorAttestationResponse
  const verifyResponse = await fetch('/api/admin/passkeys/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-key': key },
    body: JSON.stringify({
      challengeId: options.challengeId,
      label,
      attestationObject: toBase64Url(attestation.attestationObject),
      clientDataJSON: toBase64Url(attestation.clientDataJSON),
    }),
  })
  const verified = (await verifyResponse.json().catch(() => ({}))) as { error?: string }
  if (!verifyResponse.ok) throw new Error(verified.error ?? 'The fingerprint could not be saved.')
}

/** Runs the platform prompt and returns the admin key once the Worker verifies it. */
export async function unlockWithPasskey(): Promise<string> {
  if (!passkeysSupported()) throw new Error('This browser has no fingerprint support.')

  const optionsResponse = await fetch('/api/passkeys/options', { method: 'POST' })
  const options = (await optionsResponse.json().catch(() => ({}))) as {
    challengeId?: string
    challenge?: string
    rpId?: string
    allowCredentials?: { id: string; type: 'public-key' }[]
    error?: string
  }
  if (!optionsResponse.ok || !options.challenge || !options.challengeId || !options.rpId) {
    throw new Error(options.error ?? 'Fingerprint unlock is not available yet.')
  }

  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: toBytes(options.challenge),
      rpId: options.rpId,
      allowCredentials: (options.allowCredentials ?? []).map((entry) => ({ id: toBytes(entry.id), type: entry.type })),
      userVerification: 'required',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!credential) throw new Error('Fingerprint unlock was cancelled.')

  const assertion = credential.response as AuthenticatorAssertionResponse
  const verifyResponse = await fetch('/api/passkeys/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      challengeId: options.challengeId,
      credentialId: toBase64Url(credential.rawId),
      authenticatorData: toBase64Url(assertion.authenticatorData),
      clientDataJSON: toBase64Url(assertion.clientDataJSON),
      signature: toBase64Url(assertion.signature),
    }),
  })
  const body = (await verifyResponse.json().catch(() => ({}))) as { key?: string; error?: string }
  if (!verifyResponse.ok || typeof body.key !== 'string') throw new Error(body.error ?? 'The fingerprint could not be verified.')
  return body.key
}
