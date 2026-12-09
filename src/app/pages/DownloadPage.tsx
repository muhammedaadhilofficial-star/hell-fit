import { ArrowDownToLine, ShieldCheck, Smartphone } from 'lucide-react'

import { ButtonLink, Container } from '../components/ui'

const steps = [
  'Tap the download button and wait for the file to arrive.',
  'Open the file, then allow installs from this browser when your phone asks.',
  'Install, open Hell Fit, and shop as usual.',
]

export function DownloadPage() {
  return (
    <Container className="pt-10 sm:pt-14">
      <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-accent">Android app</p>
      <h1 className="font-display mt-3 text-[44px] leading-[0.98] sm:text-[64px]">
        The shop,
        <br />
        in your pocket
      </h1>
      <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-muted">
        The Hell Fit app is the same shop in a fast native shell. New drops, prices and stock show up without an update.
      </p>

      <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-12">
        <div className="glass-card glass-sheen p-6 sm:p-8">
          <div className="flex items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-[18px] border border-white/10 bg-white/[0.06]">
              <svg viewBox="0 0 24 24" className="size-7 text-accent" fill="currentColor" aria-hidden>
                <path d="M12 1.8c.6 3.6 2.9 5.2 4.4 7.7 1.9 3.2 1 6.8-2.1 8.9.6-1.8.3-3.3-.9-4.5.2 2.4-.8 4.1-2.8 5.4.7-2.3.8-4.2-.8-6.4-.4 1.5-1.2 2.7-2.5 3.9-.8.8-1.2 1.7-1.1 2.8-2-1.7-3-4.3-2.4-6.8.7-3 2.8-5.2 5-8.2 1.2-1.6 2.3-2.2 3.2-2.8z" />
              </svg>
            </span>
            <div>
              <h2 className="font-display text-[26px] leading-none">Hell Fit for Android</h2>
              <p className="mt-1.5 text-[13.5px] text-muted">Version 1.0.0 · Android 7.0 and up</p>
            </div>
          </div>

          <a
            href="/downloads/hell-fit.apk"
            download="hell-fit.apk"
            className="btn-primary mt-7 inline-flex h-14 w-full items-center justify-center gap-2 rounded-[14px] px-7 text-[16px] font-medium text-white"
          >
            <ArrowDownToLine className="size-4" />
            Download the app (.apk)
          </a>
          <p className="mt-3 flex items-center gap-2 text-[12.5px] text-faint">
            <ShieldCheck className="size-4" /> No account or payment needed to install.
          </p>

          <div className="mt-8 border-t border-line pt-6">
            <p className="text-[13px] font-medium text-muted">How to install</p>
            <ol className="mt-3 flex flex-col gap-3">
              {steps.map((step, index) => (
                <li key={step} className="flex gap-3 text-[14.5px] leading-relaxed">
                  <span className="round mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-line-strong text-[11px] tabular-nums text-muted">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </div>

        <aside className="flex flex-col gap-6">
          <div className="glass-card p-6">
            <Smartphone className="size-5 text-muted" />
            <h3 className="mt-3 text-[15px] font-medium">Prefer the browser?</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">The web shop does everything the app does. Nothing is missing.</p>
            <ButtonLink to="/shop" variant="secondary" className="mt-4 w-full">
              Shop in the browser
            </ButtonLink>
          </div>
          <div className="glass-card p-6 text-[13.5px] leading-relaxed text-muted">
            The app is not on the Play Store yet, so your phone may warn you about installing from outside a store. That warning is
            normal for a direct download.
          </div>
        </aside>
      </div>
    </Container>
  )
}
