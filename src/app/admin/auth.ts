// Developer-panel access. The passcode is checked by the Worker, which compares
// the SHA-256 the panel sends against ADMIN_KEY_HASH (set that secret to the
// SHA-256 of your own passcode). The default below is for local development.
export const DEFAULT_PASSCODE_HASH = '44464526acffec5960a1b17efb39f32e46038befc0c25db3e9fc0745778be919'
export const ADMIN_KEY_STORAGE = 'hell-fit-admin-key'

const read = () => {
  try {
    return sessionStorage.getItem(ADMIN_KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

export const getAdminKey = read
export const isAdminUnlocked = () => read().length === 64

export function setAdminKey(key: string) {
  try {
    sessionStorage.setItem(ADMIN_KEY_STORAGE, key)
  } catch {
    /* private mode without storage: the panel stays open for this page only */
  }
}

export function clearAdminKey() {
  try {
    sessionStorage.removeItem(ADMIN_KEY_STORAGE)
  } catch {
    /* ignore */
  }
}

export async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}
