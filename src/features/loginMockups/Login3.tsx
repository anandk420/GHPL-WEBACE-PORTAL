/* Design 3: Split-Screen Insurance Experience. Branding panel with illustration and introduction; sign-in card on the right. */
import { BrandLogo } from '../../components/BrandLogo';
import { Copyright } from '../../components/Copyright';
import { HealthIllustration } from './HealthIllustration';
import { INTRO } from './content';
import { MockSignInForm } from './MockSignInForm';
import { useMockTitle } from './shared';

function Intro({ className }: { className: string }) {
  return (
    <div className={className}>
      <h2>{INTRO.heading}</h2>
      {INTRO.paragraphs.map(p => <p key={p.slice(0, 20)}>{p}</p>)}
      <p className="ml3-tag">{INTRO.tagline}</p>
    </div>
  );
}

export default function Login3() {
  useMockTitle(3);
  return (
    <div className="ml ml3">
      <aside className="ml3-art" aria-label="About Good Health">
        <BrandLogo className="ml-logo" />
        <HealthIllustration className="ml3-ill" />
        <Intro className="ml3-intro" />
      </aside>
      <main className="ml3-side">
        <section className="ml3-card" aria-label="Sign in">
          <MockSignInForm heading="h1" />
        </section>
        <Intro className="ml3-intro-m" />
        <footer className="ml3-foot"><Copyright /></footer>
      </main>
    </div>
  );
}
