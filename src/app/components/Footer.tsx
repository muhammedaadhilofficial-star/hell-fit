import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { useContent } from '../admin/content'
import { Container, inputClass } from './ui'
import { Logo } from './Nav'

const columns = [
  { title: 'Shop', links: [['All pieces', '/shop'], ['Hoodies', '/shop?category=hoodies'], ['Tees', '/shop?category=tees'], ['Outerwear', '/shop?category=outerwear'], ['Bottoms', '/shop?category=bottoms']] },
  { title: 'Help', links: [['Shipping', '/about'], ['Returns', '/about'], ['Size guide', '/about'], ['Contact', '/about']] },
  { title: 'Brand', links: [['Story', '/about'], ['Get the app', '/app'], ['Stockists', '/about'], ['Wholesale', '/about']] },
]

export function Footer() {
  const { content } = useContent()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setState('sending')
    try {
      const response = await fetch('/api/newsletter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) })
      setState(response.ok ? 'done' : 'error')
    } catch {
      setState('error')
    }
  }

  return (
    <footer className="mt-24 border-t border-white/10">
      <Container className="py-16">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_1fr]">
          <div className="max-w-md">
            <h2 className="font-display text-[40px] leading-[0.95]">{content.footer.headline}</h2>
            <p className="mt-3 text-[15px] text-muted">{content.footer.note}</p>
            {state === 'done' ? (
              <p className="glass-chip mt-6 inline-flex h-12 items-center rounded-control px-5 text-[15px]">Demo complete. No subscription was saved.</p>
            ) : (
              <form onSubmit={submit} className="mt-6 flex gap-2">
                <label className="sr-only" htmlFor="newsletter">
                  Email
                </label>
                <input id="newsletter" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={inputClass} />
                <button type="submit" aria-label="Subscribe" disabled={state === 'sending'} className="btn-primary grid size-12 shrink-0 place-items-center rounded-control text-white">
                  <ArrowRight className="size-4" />
                </button>
              </form>
            )}
            {state === 'error' && <p className="mt-2 text-[13px] text-accent">Could not submit. Check your email and try again.</p>}
          </div>
          <div className="grid grid-cols-3 gap-6">
            {columns.map((col) => (
              <div key={col.title}>
                <p className="text-[13px] font-medium">{col.title}</p>
                <ul className="mt-4 flex flex-col gap-2.5">
                  {col.links.map(([label, to]) => (
                    <li key={label}>
                      <Link to={to} className="text-[14px] text-muted transition-colors hover:text-fg">
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-16 flex flex-col-reverse items-start justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row sm:items-center">
          <p className="text-[13px] text-faint">
            © {new Date().getFullYear()} {content.brand.name}. {content.brand.footerNote}
          </p>
          <Logo className="text-muted" />
        </div>
      </Container>
    </footer>
  )
}
