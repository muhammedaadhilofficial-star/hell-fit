import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'

import { useAuth } from '../auth/AuthProvider'
import { AuthForm } from '../components/AuthForm'
import { Button, ButtonLink, Container } from '../components/ui'
import { listOrders } from '../firebase/client'
import type { StoredOrder } from '../firebase/orders'
import { money } from '../lib/cart'

function OrderRow({ order }: { order: StoredOrder }) {
  const placed = new Date(order.createdAt)
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4 text-[14.5px]">
      <div className="min-w-0">
        <p className="font-medium">{order.reference}</p>
        <p className="text-[13px] text-muted">
          {Number.isNaN(placed.valueOf())
            ? 'Just now'
            : placed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
          {' · '}
          {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <span className="rounded-full border border-line-strong px-2.5 py-0.5 text-[12px] capitalize text-muted">{order.status}</span>
        <span className="tabular-nums">{money(order.total)}</span>
      </div>
    </li>
  )
}

export function Account() {
  const auth = useAuth()
  const [orders, setOrders] = useState<StoredOrder[] | null>(null)
  const [ordersError, setOrdersError] = useState('')
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    if (!auth.user) {
      setOrders(null)
      setOrdersError('')
      return
    }
    let active = true
    setOrders(null)
    setOrdersError('')
    void listOrders(auth.user.uid)
      .then((rows) => {
        if (active) setOrders(rows)
      })
      .catch((caught) => {
        if (!active) return
        setOrders([])
        setOrdersError(caught instanceof Error ? caught.message : 'Could not load your orders.')
      })
    return () => {
      active = false
    }
  }, [auth.user])

  return (
    <Container className="pt-10 sm:pt-14">
      <h1 className="font-display text-[44px] sm:text-[56px]">Account</h1>

      {!auth.enabled ? (
        <div className="glass-card mt-8 max-w-xl p-6 text-[14.5px] leading-relaxed text-muted">
          <p>Customer accounts are not open yet.</p>
          <p className="mt-3">
            Checkout still works as a demo. The developer can turn accounts on with the <code>VITE_FIREBASE_*</code> settings
            (see the README).
          </p>
        </div>
      ) : auth.loading ? (
        <p className="mt-10 flex items-center gap-2 text-[14px] text-muted">
          <Loader2 className="size-4 animate-spin" /> Checking your session…
        </p>
      ) : auth.user ? (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_420px] lg:gap-20">
          <section>
            <h2 className="text-[16px] font-medium">Your orders</h2>
            {orders === null && (
              <p className="mt-4 flex items-center gap-2 text-[14px] text-muted">
                <Loader2 className="size-4 animate-spin" /> Loading orders…
              </p>
            )}
            {ordersError && <p className="mt-4 text-[14px] text-accent">{ordersError}</p>}
            {orders && orders.length === 0 && !ordersError && (
              <div className="glass-card mt-4 p-6">
                <p className="text-[14.5px] text-muted">No orders yet.</p>
                <ButtonLink to="/shop" variant="secondary" className="mt-4">
                  Shop the drop
                </ButtonLink>
              </div>
            )}
            {orders && orders.length > 0 && (
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {orders.map((order) => (
                  <OrderRow key={order.id} order={order} />
                ))}
              </ul>
            )}
          </section>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="glass-card glass-sheen p-6">
              <h2 className="text-[16px] font-medium">Signed in</h2>
              <p className="mt-2 break-all text-[14.5px] text-muted">{auth.user.email}</p>
              <Button
                variant="secondary"
                className="mt-5 w-full"
                loading={signingOut}
                onClick={() => {
                  setSigningOut(true)
                  void auth
                    .signOut()
                    .catch(() => undefined)
                    .finally(() => setSigningOut(false))
                }}
              >
                Sign out
              </Button>
            </div>
          </aside>
        </div>
      ) : (
        <div className="mt-8 max-w-md">
          <p className="text-[15px] leading-relaxed text-muted">
            Sign in to keep your details and see every order in one place.
          </p>
          <AuthForm />
        </div>
      )}
    </Container>
  )
}
