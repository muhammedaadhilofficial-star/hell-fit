import { useContent } from '../admin/content'
import { ButtonLink, Container, Reveal } from '../components/ui'

export function About() {
  const { content } = useContent()
  const about = content.about
  const paragraphs = about.body.split(/\n{2,}/).filter((paragraph) => paragraph.trim())

  return (
    <Container className="pt-10 sm:pt-16">
      <div className="max-w-3xl">
        <p className="text-[13px] uppercase tracking-[0.18em] text-muted">{about.eyebrow}</p>
        <h1 className="font-display mt-3 text-balance text-[52px] leading-[0.92] sm:text-[80px]">{about.title}</h1>
      </div>
      <Reveal className="image-frame mt-12 aspect-[16/9] rounded-image">
        <img src="/images/lookbook.jpg" alt="Hell Fit lookbook shot against a concrete wall" className="size-full object-cover" />
      </Reveal>
      <div className="mt-16 grid gap-12 lg:grid-cols-[1fr_2fr]">
        <Reveal>
          <p className="font-display text-[34px] leading-[0.98]">{about.lead}</p>
        </Reveal>
        <Reveal delay={0.1} className="flex flex-col gap-5 text-[17px] leading-relaxed text-muted">
          {paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          <ButtonLink to="/shop" className="mt-2 self-start">
            Shop the drop
          </ButtonLink>
        </Reveal>
      </div>
      <dl className="mt-20 grid gap-8 border-t border-line pt-10 sm:grid-cols-3">
        {[
          ['Pieces per drop', '300'],
          ['Made in', 'Portugal'],
          ['Returns last year', '2.1%'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-[14px] text-muted">{label}</dt>
            <dd className="font-display mt-2 text-[48px] leading-none">{value}</dd>
          </div>
        ))}
      </dl>
    </Container>
  )
}
