/* Design 2: Modern Minimal Enterprise. Light grey page, one centred form, minimal decoration. */
import { BrandLogo } from '../../components/BrandLogo';
import { Copyright } from '../../components/Copyright';
import { INTRO } from './content';
import { MockLinks, MockSignInForm } from './MockSignInForm';
import { useMockTitle } from './shared';

export default function Login2() {
  useMockTitle(2);
  return (
    <div className="ml ml2">
      <main className="ml2-col">
        <BrandLogo className="ml2-logo" />
        <section className="ml2-card" aria-label="Sign in">
          <MockSignInForm heading="h1" links={false} />
        </section>
        <MockLinks className="ml2-links" />
        <footer className="ml2-foot">
          <p className="ml2-tag">{INTRO.tagline}</p>
          <Copyright />
        </footer>
      </main>
    </div>
  );
}
