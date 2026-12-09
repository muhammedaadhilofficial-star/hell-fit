/**
 * Every Firebase SDK import is dynamic so a store without a Firebase config
 * never downloads it. When a feature needs Firebase and none is configured the
 * call rejects with a plain message the UI can show.
 */
import { firebaseConfig, firebaseEnabled } from './config'
import { buildOrderRecord, referenceFor, type OrderDraft, type StoredOrder } from './orders'

export interface AuthUser {
  uid: string
  email: string
}

export const NOT_CONFIGURED = 'Accounts are not set up yet.'

let appPromise: Promise<import('firebase/app').FirebaseApp> | null = null

async function getApp() {
  if (!firebaseEnabled) throw new Error(NOT_CONFIGURED)
  if (!appPromise) {
    appPromise = (async () => {
      const { getApp: existing, getApps, initializeApp } = await import('firebase/app')
      return getApps().length ? existing() : initializeApp(firebaseConfig)
    })()
  }
  return appPromise
}

async function getAuthClient() {
  const { getAuth } = await import('firebase/auth')
  return getAuth(await getApp())
}

async function getDbClient() {
  const { getFirestore } = await import('firebase/firestore')
  return getFirestore(await getApp())
}

async function getStorageClient() {
  const { getStorage } = await import('firebase/storage')
  return getStorage(await getApp())
}

/* --------------------------------------------------------------------- auth */

export function authErrorMessage(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code ?? '') : ''
  switch (code) {
    case 'auth/invalid-email':
      return 'That email address does not look right.'
    case 'auth/missing-password':
      return 'Enter your password.'
    case 'auth/weak-password':
      return 'Use a password with at least 6 characters.'
    case 'auth/email-already-in-use':
      return 'That email already has an account. Sign in instead.'
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password do not match.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a minute and try again.'
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is switched off. Enable it in the Firebase console under Authentication → Sign-in method.'
    case 'auth/configuration-not-found':
      return 'Firebase Authentication is not set up for this project yet. Enable it in the Firebase console.'
    case 'auth/network-request-failed':
      return 'The network refused the request. Check the connection and try again.'
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'The Firebase API key is not valid. Check VITE_FIREBASE_API_KEY.'
    default:
      return error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.'
  }
}

export async function watchAuth(onChange: (user: AuthUser | null) => void) {
  const { onAuthStateChanged } = await import('firebase/auth')
  return onAuthStateChanged(await getAuthClient(), (user) => {
    onChange(user ? { uid: user.uid, email: user.email ?? '' } : null)
  })
}

export async function signInWithEmail(email: string, password: string) {
  const { signInWithEmailAndPassword } = await import('firebase/auth')
  await signInWithEmailAndPassword(await getAuthClient(), email, password)
}

export async function createAccount(email: string, password: string) {
  const { createUserWithEmailAndPassword } = await import('firebase/auth')
  await createUserWithEmailAndPassword(await getAuthClient(), email, password)
}

export async function signOutUser() {
  const { signOut } = await import('firebase/auth')
  await signOut(await getAuthClient())
}

/* ------------------------------------------------------------------- orders */

export async function saveOrder(draft: OrderDraft): Promise<{ id: string; reference: string }> {
  const [{ collection, doc, serverTimestamp, setDoc }, db] = await Promise.all([import('firebase/firestore'), getDbClient()])
  const target = doc(collection(db, 'orders'))
  const record = buildOrderRecord(draft, referenceFor(target.id))
  await setDoc(target, { ...record, createdAt: serverTimestamp() })
  return { id: target.id, reference: record.reference }
}

/**
 * Reads the signed-in customer's own orders. No composite index is needed: the
 * query filters by uid only and sorting happens here.
 */
export async function listOrders(uid: string): Promise<StoredOrder[]> {
  const { collection, getDocs, limit, query, where } = await import('firebase/firestore')
  const snapshot = await getDocs(query(collection(await getDbClient(), 'orders'), where('uid', '==', uid), limit(25)))
  return snapshot.docs
    .map((entry) => {
      const data = entry.data() as Record<string, unknown>
      const createdAt = data.createdAt as { toDate?: () => Date } | undefined
      return {
        id: entry.id,
        reference: typeof data.reference === 'string' ? data.reference : referenceFor(entry.id),
        total: typeof data.total === 'number' ? data.total : 0,
        itemCount: typeof data.itemCount === 'number' ? data.itemCount : Array.isArray(data.lines) ? data.lines.length : 0,
        status: typeof data.status === 'string' ? data.status : 'pending',
        createdAt: createdAt?.toDate ? createdAt.toDate().toISOString() : new Date().toISOString(),
      }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/* ------------------------------------------------------------------ storage */

/** Uploads a product photo and returns its public download URL. */
export async function uploadProductImage(file: File, slug: string): Promise<string> {
  const { getDownloadURL, ref, uploadBytes } = await import('firebase/storage')
  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'image'
  const target = ref(await getStorageClient(), `products/${safeSlug}-${Date.now()}.${extension}`)
  await uploadBytes(target, file, { contentType: file.type })
  return getDownloadURL(target)
}
