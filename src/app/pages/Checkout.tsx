import { Check, Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'

import { useContent } from '../admin/content'
import { useAuth } from '../auth/AuthProvider'
import { AuthForm } from '../components/AuthForm'
import { Button, ButtonLink, Container, inputClass } from '../components/ui'
import { saveOrder } from '../firebase/client'
import { firebaseEnabled } from '../firebase/config'
import { money, useCart } from '../lib/cart'

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={className}>
      <span className="mb-1.5 block text-[13px] font-medium">{label}</span>
      {children}
    </label>
  )
}

export function Checkout() {
  const { content } = useContent()
  const cart = useCart()
  const auth = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'error'>('idle')
  const [error, setError] = useState('')

  if (cart.items.length === 0) return <Navigate to="/shop" replace />

  const shipping = cart.subtotal >= content.shipping.freeAt ? 0 : 8
  const total = cart.subtotal + shipping
  const accounts = firebaseEnabled
  const signedIn = Boolean(auth.user)
  const blocked = accounts && !signedIn

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (blocked) return
    setState('sending')
    setError('')
    try {
      const lines = cart.items.map((item) => ({
        slug: item.slug,
        name: item.product.name,
        price: item.product.price,
        quantity: item.quantity,
        ...(item.option ? { option: item.option } : {}),
      }))
      const summaryItems = cart.items

      if (accounts && auth.user) {
        const order = await saveOrder({
          uid: auth.user.uid,
          email: auth.user.email || email,
          lines,
          subtotal: cart.subtotal,
          shipping,
          total,
        })
        cart.clear()
        navigate(`/order/${order.reference}`, {
          state: { reference: order.reference, email: auth.user.email || email, items: summaryItems, total, saved: true },
        })
        return
      }

      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email, items: lines.map((line) => ({ id: line.slug, option: line.option, quantity: line.quantity })) }),
      })
      const body = (await response.json()) as { reference?: string; error?: string }
      if (!response.ok || !body.reference) throw new Error(body.error ?? 'Something went wrong.')
      cart.clear()
      navigate(`/order/${body.reference}`, { state: { reference: body.reference, email: email, items: summaryItems, total } })
    } catch (caught) {
      setState('error')
      setError(caught instanceof Error ? caught.message : 'Something went wrong.')
    }
  }

  return (
    <Container className="pt-10 sm:pt-14">
      <h1 className="font-display text-[44px] sm:text-[56px]">Checkout</h1>
      <div className="mt-8 grid gap-12 lg:grid-cols-[1fr_420px] lg:gap-20">
        <div className="flex flex-col gap-10">
          <section>
            <h2 className="text-[16px] font-medium">Contact</h2>
            {accounts ? (
              auth.loading ? (
                <p className="mt-4 flex items-center gap-2 text-[14px] text-muted">
                  <Loader2 className="size-4 animate-spin" /> Checking your session…
                </p>
              ) : auth.user ? (
                <div className="glass-card mt-4 flex flex-wrap items-center justify-between gap-3 p-4 text-[14px]">
                  <span>
                    Signed in as <span className="font-medium">{auth.user.email}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void auth.signOut().catch(() => undefined)}
                    className="text-[13px] text-muted underline underline-offset-4 transition-colors hover:text-fg"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="glass-card mt-4 p-5">
                  <AuthForm hint="Sign in to place the order. It is saved to your account so you can find it again." compact />
                </div>
              )
            ) : (
              <Field label="Email" className="mt-4 block">
                <input form="checkout-form" type="email" required className={inputClass} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
              </Field>
            )}
          </section>

          {/* The sign-in form above is a sibling: forms must not nest. */}
          <form id="checkout-form" onSubmit={submit} className="flex flex-col gap-10">
            <p className="glass-card p-5 text-[14px] text-muted">
              {accounts
                ? 'No payment is taken yet. The order is saved to your account with the status pending.'
                : 'Demo checkout. No payment is taken, no order is saved and no email is sent.'}
            </p>
            {state === 'error' && <p className="text-[14px] text-accent">{error}</p>}
            <Button type="submit" size="lg" loading={state === 'sending'} disabled={blocked} className="w-full sm:w-auto">
              {accounts ? 'Place order' : 'Try demo checkout'}
            </Button>
          </form>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="glass-card glass-sheen p-6">
            <h2 className="text-[16px] font-medium">Order summary</h2>
            <ul className="mt-4 divide-y divide-line">
              {cart.items.map((item) => (
                <li key={`${item.slug}-${item.option ?? ''}`} className="flex items-center gap-4 py-3">
                  <span className="image-frame relative size-16 shrink-0 rounded-[14px]">
                    <img src={item.product.image} alt="" className="size-full object-cover" />
                    <span className="round absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-fg px-1.5 text-[11px] font-semibold tabular-nums text-bg">{item.quantity}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{item.product.name}</span>
                    {item.option && <span className="block text-[13px] text-muted">{item.option}</span>}
                  </span>
                  <span className="tabular-nums">{money(item.product.price * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-[14.5px]">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums">{money(cart.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Shipping</dt>
                <dd className="tabular-nums">{shipping === 0 ? 'Free' : money(shipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-3 text-[16px] font-medium">
                <dt>Total</dt>
                <dd className="tabular-nums">{money(total)}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </Container>
  )
}

export function OrderConfirmed() {
  const { state } = useLocation() as { state?: { reference: string; email: string; total: number; saved?: boolean } }
  const saved = Boolean(state?.saved)
  return (
    <Container className="pt-16 sm:pt-24">
      <div className="mx-auto max-w-md text-center">
        <span className="round mx-auto grid size-14 place-items-center rounded-full bg-fg text-bg">
          <Check className="size-6" />
        </span>
        <h1 className="font-display mt-6 text-[44px] leading-[1.02] sm:text-[56px]">{saved ? 'Order placed' : 'Demo complete'}</h1>
        <p className="mt-4 text-[16px] leading-relaxed text-muted">
          {state ? (
            saved ? (
              <>
                Order <span className="font-medium text-fg">{state.reference}</span> is saved to your account with the status
                pending. No payment was taken.
              </>
            ) : (
              <>
                Demo reference <span className="font-medium text-fg">{state.reference}</span>. No order was placed, payment taken
                or email sent.
              </>
            )
          ) : (
            'This is a demo receipt. No order was placed.'
          )}
        </p>
        {saved && (
          <ButtonLink to="/account" variant="secondary" className="mt-8">
            See your orders
          </ButtonLink>
        )}
        <ButtonLink to="/shop" variant={saved ? 'ghost' : 'secondary'} className="mt-8 sm:mt-3">
          Continue shopping
        </ButtonLink>
        <p className="mt-10 text-[13px] text-faint">
          Questions? <Link to="/about" className="underline underline-offset-4">Write to us</Link>
        </p>
      </div>
    </Container>
  )
}
