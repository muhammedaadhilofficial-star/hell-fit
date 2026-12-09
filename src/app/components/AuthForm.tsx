import { useState, type FormEvent } from 'react'

import { useAuth } from '../auth/AuthProvider'
import { Button, inputClass } from './ui'

/**
 * Email and password form for customers. Firebase's popup and redirect flows
 * are not used, so nothing depends on a third-party cookie or a popup window.
 */
export function AuthForm({ hint, onDone, compact }: { hint?: string; onDone?: () => void; compact?: boolean }) {
  const auth = useAuth()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!auth.enabled) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'signup') await auth.signUp(email, password)
      else await auth.signIn(email, password)
      setPassword('')
      onDone?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className={compact ? 'grid gap-3' : 'mt-5 grid gap-4'}>
      {hint && <p className="text-[13.5px] leading-relaxed text-muted">{hint}</p>}
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-medium">Email</span>
        <input
          type="email"
          required
          autoComplete="email"
          className={inputClass}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-medium">Password</span>
        <input
          type="password"
          required
          minLength={6}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          className={inputClass}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
        />
      </label>
      {error && <p className="text-[13.5px] text-accent">{error}</p>}
      <Button type="submit" loading={busy} className="w-full sm:w-auto">
        {mode === 'signup' ? 'Create account' : 'Sign in'}
      </Button>
      <p className="text-[13.5px] text-muted">
        {mode === 'signup' ? 'Already have an account? ' : 'New here? '}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signup' ? 'signin' : 'signup')
            setError('')
          }}
          className="text-fg underline underline-offset-4"
        >
          {mode === 'signup' ? 'Sign in' : 'Create an account'}
        </button>
      </p>
    </form>
  )
}
