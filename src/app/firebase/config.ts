/**
 * Firebase is optional and driven entirely by build-time env vars. Without them
 * the store stays a guest storefront on the existing Worker backend: the
 * account page explains that accounts are off, checkout keeps its demo receipt,
 * and no Firebase code is downloaded.
 *
 * The web config is public by design (it ships in the browser); access is
 * controlled by the Firestore and Storage rules in `firebase/`.
 */
const env = import.meta.env as Record<string, string | undefined>
const read = (value: string | undefined) => (typeof value === 'string' ? value.trim() : '')

export const firebaseConfig = {
  apiKey: read(env.VITE_FIREBASE_API_KEY),
  authDomain: read(env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: read(env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: read(env.VITE_FIREBASE_STORAGE_BUCKET),
  appId: read(env.VITE_FIREBASE_APP_ID),
  messagingSenderId: read(env.VITE_FIREBASE_MESSAGING_SENDER_ID) || undefined,
}

export const firebaseEnabled = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId)

/** Which variables are still missing, so the setup copy can name them. */
export const firebaseMissing = Object.entries({
  VITE_FIREBASE_API_KEY: firebaseConfig.apiKey,
  VITE_FIREBASE_PROJECT_ID: firebaseConfig.projectId,
  VITE_FIREBASE_APP_ID: firebaseConfig.appId,
})
  .filter(([, value]) => !value)
  .map(([name]) => name)
