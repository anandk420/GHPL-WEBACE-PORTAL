/* Design 4: Premium Gradient & Glassmorphism. Soft gradient backdrop with a frosted-glass sign-in panel. */
import { BrandLogo } from '../../components/BrandLogo';
import { Copyright } from '../../components/Copyright';
import { INTRO } from './content';
import { MockSignInForm } from './MockSignInForm';
import { useMockTitle } from './shared';

export default function Login4() {
  useMockTitle(4);
  return (
    <div className="ml ml4">
      <div className="ml4-orb a" aria-hidden="true" /><div className="ml4-orb b" aria-hidden="true" />
      <main className="ml4-wrap">
        <div className="ml4-brand">
          <BrandLogo className="ml-logo" />
          <p className="ml4-welcome">{INTRO.heading}</p>
        </div>
        <section className="ml4-glass" aria-label="Sign in">
          <MockSignInForm heading="h1" />
        </section>
        <footer className="ml4-foot">
          <p className="ml4-tag">{INTRO.tagline}</p>
          <Copyright />
        </footer>
      </main>
    </div>
  );
}
