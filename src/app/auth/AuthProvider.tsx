import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { authErrorMessage, createAccount, signInWithEmail, signOutUser, watchAuth, type AuthUser } from '../firebase/client'
import { firebaseEnabled } from '../firebase/config'

interface AuthValue {
  /** False when no Firebase config is present: the store runs guest-only. */
  enabled: boolean
  loading: boolean
  user: AuthUser | null
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(firebaseEnabled)

  useEffect(() => {
    if (!firebaseEnabled) return
    let active = true
    let stop: (() => void) | null = null
    void watchAuth((next) => {
      if (!active) return
      setUser(next)
      setLoading(false)
    })
      .then((unsubscribe) => {
        if (active) stop = unsubscribe
        else unsubscribe()
      })
      .catch(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      stop?.()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmail(email.trim(), password)
    } catch (error) {
      throw new Error(authErrorMessage(error))
    }
  }, [])

  const signUp = useCallback(async (email: string, password: string) => {
    try {
      await createAccount(email.trim(), password)
    } catch (error) {
      throw new Error(authErrorMessage(error))
    }
  }, [])

  const signOut = useCallback(async () => {
    try {
      await signOutUser()
    } catch (error) {
      throw new Error(authErrorMessage(error))
    }
  }, [])

  const value = useMemo<AuthValue>(
    () => ({ enabled: firebaseEnabled, loading, user, signIn, signUp, signOut }),
    [loading, user, signIn, signUp, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth outside AuthProvider')
  return context
}
