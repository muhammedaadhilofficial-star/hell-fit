import { motion } from 'motion/react'
import { ArrowRight, Flame, RefreshCcw, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { categories } from '../../data/products'
import { useContent } from '../admin/content'
import { ProductCard } from '../components/ProductCard'
import { RailSpace } from '../rail/RailSpace'
import { Button, ButtonLink, Container, Reveal, SectionTitle } from '../components/ui'

const ease = [0.22, 1, 0.36, 1] as const

export function Home() {
  const { content } = useContent()
  const newArrivals = content.products.slice(0, 4)
  const featured = content.products.filter((product) => product.featured)
  const [railOpen, setRailOpen] = useState(false)
  return (
    <>
      {/* Hero */}
      <section className="pt-10 sm:pt-16">
        <Container>
          <div className="grid items-end gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
            <div className="pb-4">
              <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="text-[13px] uppercase tracking-[0.18em] text-accent">
                {content.home.eyebrow}
              </motion.p>
              <h1 className="font-display mt-4 text-[64px] leading-[0.9] sm:text-[96px] lg:text-[112px]">
                {[content.home.titleTop, content.home.titleBottom].map((line, i) => (
                  <span key={line} className="block overflow-hidden pb-[0.1em] -mb-[0.1em]">
                    <motion.span
                      className="block"
                      initial={{ y: '100%' }}
                      animate={{ y: 0 }}
                      transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease }}
                    >
                      {i === 1 ? <em className="not-italic text-accent">{line}</em> : line}
                    </motion.span>
                  </span>
                ))}
              </h1>
              <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.45, ease }} className="mt-6 max-w-md text-[17px] leading-relaxed text-muted">
                {content.home.intro}
              </motion.p>
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.55, ease }} className="mt-8 flex flex-col gap-3 sm:flex-row">
                <ButtonLink to="/shop" size="lg" className="w-full sm:w-auto">
                  {content.home.primaryCta}
                  <ArrowRight />
                </ButtonLink>
                <ButtonLink to="/about" size="lg" variant="secondary" className="w-full sm:w-auto">
                  {content.home.secondaryCta}
                </ButtonLink>
              </motion.div>
            </div>
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 1.1, delay: 0.2, ease }}
              className="image-frame relative aspect-[4/3] rounded-image lg:aspect-[5/4]"
            >
              <img src="/images/hero.jpg" alt="Model in an oversized black hoodie and wide cargo trousers under red light" className="size-full object-cover" fetchPriority="high" />
              <Link
                to="/product/ashes-hoodie"
                className="glass absolute bottom-4 left-4 flex items-center gap-3 rounded-[16px] py-2 pl-2 pr-4 text-[13px] transition-colors"
              >
                <span className="image-frame size-10 rounded-[8px]">
                  <img src="/images/hoodie.jpg" alt="" className="size-full object-cover" />
                </span>
                <span>
                  <span className="block font-medium">Ashes hoodie</span>
                  <span className="text-muted">$98</span>
                </span>
                <ArrowRight className="size-4 text-muted" />
              </Link>
            </motion.div>
          </div>
        </Container>
      </section>

      {/* The rail, opened in its own space */}
      <section className="pt-20 sm:pt-28">
        <Container>
          <Reveal>
            <div className="glass-card glass-sheen relative overflow-hidden p-5 sm:p-9 lg:p-11">
              <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto] lg:gap-12">
                <div>
                  <p className="text-[13px] uppercase tracking-[0.18em] text-accent">The rail</p>
                  <h2 className="font-display mt-3 max-w-xl text-balance text-[38px] leading-[0.95] sm:text-[52px]">
                    Twenty pieces, hanging in their own room
                  </h2>
                  <p className="mt-4 max-w-lg text-[15.5px] leading-relaxed text-muted">
                    Open the rail and the shop steps aside. Drag the rack, tap a garment, pick a size and send it straight to the bag.
                  </p>
                  <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3">
                    <Button size="lg" onClick={() => setRailOpen(true)}>
                      Open the rail
                      <ArrowRight />
                    </Button>
                    <span className="text-[13px] text-faint">Drag or scroll · tap to look closer</span>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2.5 sm:gap-4 lg:pr-2">
                  {[2, 7, 4].map((n, i) => (
                    <div
                      key={n}
                      className={`image-frame h-[132px] w-[92px] rounded-[16px] shadow-soft sm:h-[210px] sm:w-[142px] ${
                        i === 1 ? '-translate-y-2 -rotate-2' : i === 0 ? 'translate-y-1 rotate-2' : 'translate-y-2 rotate-1'
                      }`}
                    >
                      <img src={`/images/rail-${n}.jpg`} alt="" loading="lazy" className="size-full object-cover" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </Container>
      </section>

      {/* New arrivals */}
      <section className="pt-24 sm:pt-32">
        <Container>
          <Reveal>
            <SectionTitle
              eyebrow="Just in"
              title="New arrivals"
              action={
                <Link to="/shop" className="hidden items-center gap-1.5 text-[14px] text-muted transition-colors hover:text-fg sm:inline-flex">
                  View all
                  <ArrowRight className="size-4" />
                </Link>
              }
            />
          </Reveal>
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-x-6">
            {newArrivals.map((p, i) => (
              <ProductCard key={p.slug} product={p} index={i} priority={i < 2} />
            ))}
          </div>
        </Container>
      </section>

      {/* Categories */}
      <section className="pt-24 sm:pt-32">
        <Container>
          <div className="grid gap-4 md:grid-cols-3 lg:gap-6">
            {categories.map((c, i) => (
              <Reveal key={c.key} delay={i * 0.08}>
                <Link to={`/shop?category=${c.key}`} className="group image-frame relative block aspect-[4/5] rounded-image">
                  <img src={c.image} alt={c.label} className="size-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]" />
                  <div className="glass absolute inset-x-4 bottom-4 flex items-end justify-between rounded-[16px] p-4">
                    <div>
                      <p className="font-display text-[26px] leading-none">{c.label}</p>
                      <p className="mt-1.5 text-[13px] text-muted">{c.blurb}</p>
                    </div>
                    <span className="grid size-10 place-items-center rounded-[10px] bg-fg text-bg transition-transform group-hover:translate-x-0.5">
                      <ArrowRight className="size-4" />
                    </span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Editorial */}
      <section className="pt-24 sm:pt-32">
        <Container>
          <div className="glass-card glass-sheen grid items-center gap-10 p-5 sm:p-8 lg:grid-cols-2 lg:gap-16 lg:p-12">
            <Reveal className="image-frame aspect-[4/3] rounded-image">
              <img src="/images/lookbook.jpg" alt="Two models in oversized Hell Fit streetwear against a concrete wall" className="size-full object-cover" loading="lazy" />
            </Reveal>
            <Reveal delay={0.1} className="lg:pr-8">
              <p className="text-[13px] uppercase tracking-[0.18em] text-muted">{content.home.editorialEyebrow}</p>
              <h2 className="font-display mt-3 text-balance text-[42px] leading-[0.95] sm:text-[56px]">{content.home.editorialTitle}</h2>
              <p className="mt-5 text-pretty text-[16px] leading-relaxed text-muted">{content.home.editorialBody}</p>
              <ButtonLink to="/about" variant="secondary" className="mt-8">
                Read our story
              </ButtonLink>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* Bestsellers */}
      <section className="pt-24 sm:pt-32">
        <Container>
          <Reveal>
            <SectionTitle eyebrow="Loved for a reason" title="Bestsellers" />
          </Reveal>
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3 lg:gap-x-6">
            {featured.slice(0, 6).map((p, i) => (
              <ProductCard key={p.slug} product={p} index={i} />
            ))}
          </div>
          <div className="mt-12 flex justify-center">
            <ButtonLink to="/shop" variant="secondary" size="lg">
              Shop everything
            </ButtonLink>
          </div>
        </Container>
      </section>

      {/* Promises */}
      <section className="pt-24 sm:pt-32">
        <Container>
          <ul className="grid gap-4 border-y border-white/10 py-10 sm:grid-cols-3">
            {[
              { icon: Truck, title: 'Free shipping over $150', body: 'Tracked, in recycled mailers.' },
              { icon: RefreshCcw, title: '30 day returns', body: 'Try it on at home. Send it back if it is not you.' },
              { icon: Flame, title: 'Small runs, no restocks', body: 'Drop 004 is 300 pieces, numbered.' },
            ].map(({ icon: Icon, title, body }, i) => (
              <Reveal key={title} delay={i * 0.08}>
                <li className="flex items-start gap-4">
                  <span className="glass-chip grid size-11 shrink-0 place-items-center rounded-[14px] text-accent">
                    <Icon className="size-4.5" />
                  </span>
                  <div>
                    <p className="text-[15px] font-medium">{title}</p>
                    <p className="mt-0.5 text-[14px] text-muted">{body}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ul>
        </Container>
      </section>

      <RailSpace open={railOpen} onClose={() => setRailOpen(false)} />
    </>
  )
}
