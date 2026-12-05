import type { Metadata } from 'next';
import { LegacyScripts } from '@/components/legacy-scripts';

// Reset password. One route serves both halves of the flow and public/reset-password.js
// decides which to show: no ?token means "where shall we send the link", a ?token means
// "choose a new password". Same auth frame as /login and /verify-email.
export const metadata: Metadata = { title: 'Reset your password | Veyora', robots: 'noindex' };

export default function ResetPasswordPage() {
  return (
    <div className="page vy-type-app">
      <img className="page-bg" src="/design/05-backgrounds/sections/auth-page-bg-1440x900.svg" alt="" aria-hidden="true" />
      <header className="auth-top">
        <span className="mono at-l"><i />Reset / 01</span>
        <a className="at-brand" href="/" aria-label="Veyora home">
          <img
            src="/design/03-logo/3d/veyora-logo-3d-ink-27h@1x.png"
            srcSet="/design/03-logo/3d/veyora-logo-3d-ink-27h@1x.png 1x, /design/03-logo/3d/veyora-logo-3d-ink-27h@2x.png 2x"
            height={27}
            alt="Veyora"
          />
        </a>
        <span className="mono at-r">Prepaid · No contract</span>
      </header>

      <main className="card">
        <section className="card__form" aria-labelledby="reset-title">
          <div className="formwrap">
            {/* Ask for a link */}
            <div id="reset-ask" hidden>
              <header className="head">
                <h1 id="reset-title">Reset your password</h1>
                <p>Tell us the email address on your account and we&apos;ll send you a link.</p>
              </header>
              <form className="form" id="reset-ask-form" noValidate>
                <div className="field">
                  <label className="mono" htmlFor="email">Email</label>
                  <input id="email" type="email" name="email" autoComplete="email" required maxLength={254} placeholder="Enter your email" />
                </div>
                <p className="form__error" role="alert" hidden />
                <button className="vy-btn vy-btn--primary vy-btn--block" type="submit">
                  Send the link <span className="ar">↗</span>
                </button>
              </form>
              <p className="switch">
                Remembered it? <a href="/login">Log in</a>
              </p>
            </div>

            {/* Link sent. Deliberately says nothing about whether the address has an account. */}
            <div id="reset-sent" hidden>
              <header className="head">
                <h1>Check your inbox</h1>
                <p>
                  If that address has a Veyora account, a reset link is on its way. It expires in an hour.
                  Nothing arrived? Check the spam folder, or <a className="vy-link" href="/support">contact support</a>.
                </p>
              </header>
              <p className="switch">
                <a href="/login">Back to log in</a>
              </p>
            </div>

            {/* Choose a new password */}
            <div id="reset-choose" hidden>
              <header className="head">
                <h1>Choose a new password</h1>
                <p>At least 10 characters. You&apos;ll need to sign in again on your other devices.</p>
              </header>
              <form className="form" id="reset-choose-form" noValidate>
                <div className="field">
                  <label className="mono" htmlFor="password">New password</label>
                  <input
                    id="password"
                    type="password"
                    name="password"
                    autoComplete="new-password"
                    required
                    minLength={10}
                    maxLength={256}
                    placeholder="At least 10 characters"
                  />
                </div>
                <div className="field">
                  <label className="mono" htmlFor="confirm">Repeat it</label>
                  <input
                    id="confirm"
                    type="password"
                    name="confirm"
                    autoComplete="new-password"
                    required
                    minLength={10}
                    maxLength={256}
                    placeholder="Type it once more"
                  />
                </div>
                <p className="form__error" role="alert" hidden />
                <button className="vy-btn vy-btn--primary vy-btn--block" type="submit">
                  Save and sign in <span className="ar">↗</span>
                </button>
              </form>
              <p className="switch">
                Link expired? <a href="/reset-password">Ask for a new one</a>
              </p>
            </div>

            <div id="reset-done" hidden>
              <header className="head">
                <h1>Password changed</h1>
                <p>You&apos;re signed in. Taking you to your dashboard…</p>
              </header>
            </div>
          </div>
        </section>

        <aside className="stage" aria-label="About Veyora">
          <img className="stage-bg" src="/design/05-backgrounds/sections/auth-lilac-visual-panel-bg-592x680.svg" alt="" aria-hidden="true" />
          <div className="spec-card">
            <div className="sc-top mono">
              <span className="sc-top-l"><i />Account security</span>
              <span className="sc-top-tag">Sessions reset</span>
            </div>
            <img className="sc-art" src="/design/04-illustrations/radar/network-specimen-ip-nodes.svg" alt="" aria-hidden="true" />
          </div>
          <p className="stage__cap">
            Changing your password signs out every other device. Your API keys and proxy password are
            untouched — rotate those from{' '}
            <a className="vy-link" href="/account/api-keys">
              your dashboard
            </a>
            .
          </p>
        </aside>
      </main>

      <footer className="auth-bottom mono">
        <span className="ab-l"><i />Veyora.pro · Self-serve onboarding</span>
        <nav aria-label="Footer">
          <a href="/support">Support</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </nav>
      </footer>
      <LegacyScripts sources={['/reset-password.js']} />
    </div>
  );
}
