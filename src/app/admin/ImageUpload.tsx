import { ImagePlus, Loader2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'

import { useAuth } from '../auth/AuthProvider'
import { uploadProductImage } from '../firebase/client'
import { firebaseEnabled } from '../firebase/config'

const field = 'glass-field h-11 w-full rounded-[11px] px-3 text-[14px] text-fg outline-none'
const button =
  'glass-btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[11px] px-4 text-[14px] text-fg transition-colors hover:text-accent disabled:opacity-50'

/**
 * Product photos go to Firebase Storage. Storage rules allow writes only from
 * the owner account, so this asks for that account once per session instead of
 * reusing the panel passcode (the Worker never sees Firebase credentials).
 */
export function ImageUpload({ slug, onUploaded }: { slug: string; onUploaded: (url: string) => void }) {
  const auth = useAuth()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)

  if (!firebaseEnabled) return null

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setSigningIn(true)
    setError('')
    try {
      await auth.signIn(email, password)
      setPassword('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign-in failed.')
    } finally {
      setSigningIn(false)
    }
  }

  async function upload(file?: File) {
    if (!file) return
    if (!/^image\/(png|jpeg|webp|avif)$/.test(file.type)) {
      setError('Choose a PNG, JPEG, WebP or AVIF image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Keep the image under 5 MB.')
      return
    }
    setBusy(true)
    setError('')
    try {
      onUploaded(await uploadProductImage(file, slug))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 grid gap-2">
      {auth.user ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
            {busy ? 'Uploading…' : 'Upload photo'}
          </button>
          <span className="text-[12px] text-muted">Storage uploads as {auth.user.email}</span>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void upload(file)
            }}
          />
        </div>
      ) : (
        <form onSubmit={signIn} className="grid gap-2 sm:grid-cols-2">
          <p className="text-[12px] leading-relaxed text-muted sm:col-span-2">
            Photo uploads use Firebase Storage. Sign in with the owner account that the Storage rules allow.
          </p>
          <input
            className={field}
            type="email"
            required
            autoComplete="email"
            placeholder="Owner email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <input
            className={field}
            type="password"
            required
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button type="submit" className={button} disabled={signingIn}>
            {signingIn ? <Loader2 className="size-4 animate-spin" /> : null}
            {signingIn ? 'Signing in…' : 'Sign in to upload'}
          </button>
        </form>
      )}
      {error && <p className="text-[13px] text-accent">{error}</p>}
    </div>
  )
}
