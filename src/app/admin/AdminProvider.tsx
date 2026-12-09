import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

import { isAdminUnlocked, setAdminKey } from './auth'
import { AdminGate, AdminPanel } from './AdminPanel'

type View = 'closed' | 'gate' | 'panel'

interface AdminContextValue {
  /** Counts a tap on the store name. Returns true while a sequence is building. */
  registerLogoHit: () => boolean
  open: () => void
  close: () => void
}

const AdminContext = createContext<AdminContextValue | null>(null)

export function AdminProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<View>('closed')
  const taps = useRef<number[]>([])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setView((current) => (current === 'closed' ? current : 'closed'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const registerLogoHit = useCallback(() => {
    const now = performance.now()
    taps.current = [...taps.current.filter((time) => now - time < 3000), now]
    if (taps.current.length >= 10) {
      taps.current = []
      setView(isAdminUnlocked() ? 'panel' : 'gate')
    }
    return taps.current.length > 1
  }, [])

  const open = useCallback(() => setView(isAdminUnlocked() ? 'panel' : 'gate'), [])
  const close = useCallback(() => setView('closed'), [])

  return (
    <AdminContext.Provider value={{ registerLogoHit, open, close }}>
      {children}
      {view === 'gate' && (
        <AdminGate
          onPassed={(key) => {
            setAdminKey(key)
            setView('panel')
          }}
          onClose={close}
        />
      )}
      {view === 'panel' && <AdminPanel onClose={close} />}
    </AdminContext.Provider>
  )
}

export function useAdmin(): AdminContextValue {
  const context = useContext(AdminContext)
  if (!context) throw new Error('useAdmin outside AdminProvider')
  return context
}
