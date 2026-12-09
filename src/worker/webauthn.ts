// Minimal WebAuthn helpers for the developer panel: just enough CBOR and
// ES256 verification to check a fingerprint assertion in the Worker. No
// attestation trust chain is evaluated (attestation is requested as "none");
// what matters here is that the private key stays on the device.

export type CborMap = Map<string | number, unknown>
export type CborValue = number | string | boolean | null | Uint8Array | CborValue[] | CborMap

const textDecoder = new TextDecoder()

export function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(value: string): Uint8Array {
  const normalised = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalised.padEnd(Math.ceil(normalised.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** Copy into a plain ArrayBuffer so WebCrypto accepts it. */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

export async function sha256Bytes(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', toArrayBuffer(bytes)))
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i]
  return diff === 0
}

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

export function decodeCbor(bytes: Uint8Array, start = 0): { value: CborValue; offset: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const initial = bytes[start]
  const major = initial >> 5
  const info = initial & 0x1f
  let offset = start + 1
  let length = info

  if (info === 24) {
    length = view.getUint8(offset)
    offset += 1
  } else if (info === 25) {
    length = view.getUint16(offset)
    offset += 2
  } else if (info === 26) {
    length = view.getUint32(offset)
    offset += 4
  } else if (info === 27) {
    length = Number(view.getBigUint64(offset))
    offset += 8
  }

  switch (major) {
    case 0:
      return { value: length, offset }
    case 1:
      return { value: -1 - length, offset }
    case 2: {
      const slice = bytes.slice(offset, offset + length)
      return { value: slice, offset: offset + length }
    }
    case 3:
      return { value: textDecoder.decode(bytes.slice(offset, offset + length)), offset: offset + length }
    case 4: {
      const items: CborValue[] = []
      for (let i = 0; i < length; i += 1) {
        const item = decodeCbor(bytes, offset)
        items.push(item.value)
        offset = item.offset
      }
      return { value: items, offset }
    }
    case 5: {
      const map: CborMap = new Map()
      for (let i = 0; i < length; i += 1) {
        const key = decodeCbor(bytes, offset)
        offset = key.offset
        const value = decodeCbor(bytes, offset)
        offset = value.offset
        map.set(key.value as string | number, value.value)
      }
      return { value: map, offset }
    }
    case 7:
      if (info === 20) return { value: false, offset }
      if (info === 21) return { value: true, offset }
      return { value: null, offset }
    default:
      throw new Error('Unsupported CBOR item')
  }
}

export interface AuthenticatorData {
  rpIdHash: Uint8Array
  flags: number
  signCount: number
  credentialId?: Uint8Array
  publicKey?: CborValue
}

export function parseAuthenticatorData(bytes: Uint8Array): AuthenticatorData | null {
  if (bytes.length < 37) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const rpIdHash = bytes.slice(0, 32)
  const flags = bytes[32]
  const signCount = view.getUint32(33)
  if (!(flags & 0x40)) return { rpIdHash, flags, signCount }

  let offset = 37 + 16
  if (bytes.length < offset + 2) return null
  const idLength = view.getUint16(offset)
  offset += 2
  if (bytes.length < offset + idLength) return null
  const credentialId = bytes.slice(offset, offset + idLength)
  offset += idLength
  const key = decodeCbor(bytes, offset)
  return { rpIdHash, flags, signCount, credentialId, publicKey: key.value }
}

export function parseAttestationObject(bytes: Uint8Array): AuthenticatorData | null {
  const { value } = decodeCbor(bytes)
  if (!(value instanceof Map)) return null
  const authData = value.get('authData')
  return authData instanceof Uint8Array ? parseAuthenticatorData(authData) : null
}

/** COSE_Key (EC2 / ES256 / P-256) to a WebCrypto JWK. */
export function coseToJwk(key: CborValue): JsonWebKey | null {
  if (!(key instanceof Map)) return null
  const kty = key.get(1)
  const alg = key.get(3)
  const crv = key.get(-1)
  const x = key.get(-2)
  const y = key.get(-3)
  if (kty !== 2 || alg !== -7 || crv !== 1 || !(x instanceof Uint8Array) || !(y instanceof Uint8Array)) return null
  return { kty: 'EC', crv: 'P-256', x: toBase64Url(x), y: toBase64Url(y) }
}

/** WebAuthn signatures are ASN.1 DER; WebCrypto wants r || s. */
export function derSignatureToRaw(signature: Uint8Array): Uint8Array | null {
  if (signature.length < 8 || signature[0] !== 0x30) return null
  let offset = 1
  let sequenceLength = signature[offset]
  offset += 1
  if (sequenceLength & 0x80) {
    const count = sequenceLength & 0x7f
    if (count > 2) return null
    sequenceLength = 0
    for (let i = 0; i < count; i += 1) {
      sequenceLength = (sequenceLength << 8) | signature[offset]
      offset += 1
    }
  }
  if (offset + sequenceLength > signature.length) return null

  if (signature[offset] !== 0x02) return null
  offset += 1
  const rLength = signature[offset]
  offset += 1
  const r = signature.slice(offset, offset + rLength)
  offset += rLength

  if (signature[offset] !== 0x02) return null
  offset += 1
  const sLength = signature[offset]
  offset += 1
  const s = signature.slice(offset, offset + sLength)

  const raw = new Uint8Array(64)
  const copy = (part: Uint8Array, at: number) => {
    let value = part
    while (value.length > 32 && value[0] === 0) value = value.slice(1)
    if (value.length > 32) return false
    raw.set(value, at + (32 - value.length))
    return true
  }
  if (!copy(r, 0) || !copy(s, 32)) return null
  return raw
}

export async function verifyEs256(jwk: JsonWebKey, data: Uint8Array, signature: Uint8Array): Promise<boolean> {
  const raw = derSignatureToRaw(signature)
  if (!raw) return false
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, toArrayBuffer(raw), toArrayBuffer(data))
  } catch {
    return false
  }
}
