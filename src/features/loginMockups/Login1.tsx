/* Design 1: Premium Corporate Healthcare. Navy page with header and footer bars; introduction beside a white sign-in card. */
import { BrandLogo } from '../../components/BrandLogo';
import { Copyright } from '../../components/Copyright';
import { Icon } from '../../components/ui/Icon';
import { INTRO } from './content';
import { MockSignInForm, useHelpDialog } from './MockSignInForm';
import { useMockTitle } from './shared';

export default function Login1() {
  useMockTitle(1);
  const help = useHelpDialog();
  return (
    <div className="ml ml1">
      <header className="ml1-top">
        <BrandLogo className="ml-logo" />
        <button type="button" className="ml1-help" onClick={help}><Icon name="help" /> Help signing in</button>
      </header>
      <main className="ml1-main">
        <section className="ml1-intro" aria-label="About Good Health">
          <span className="ml1-rule" aria-hidden="true" />
          <h1>{INTRO.heading}</h1>
          {INTRO.paragraphs.map(p => <p key={p.slice(0, 20)}>{p}</p>)}
          <p className="ml1-tag"><Icon name="heart" /> {INTRO.tagline}</p>
        </section>
        <section className="ml1-card" aria-label="Sign in">
          <MockSignInForm />
        </section>
      </main>
      <footer className="ml1-foot"><Copyright /></footer>
    </div>
  );
}
