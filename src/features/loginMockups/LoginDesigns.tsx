/* /login-designs: comparison page for client review. Each preview is the live design page, scaled down. */
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../components/BrandLogo';
import { Copyright } from '../../components/Copyright';
import { Icon } from '../../components/ui/Icon';
import { DESIGNS } from './content';
import './mockups.css';

/** Live preview of a design: the page rendered at 1440×900 and scaled to the card width. */
function Thumb({ path, n, name }: { path: string; n: number; name: string }) {
  const box = useRef<HTMLAnchorElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const b = box.current, f = frame.current;
    if (!b || !f) return;
    const fit = () => { f.style.transform = `scale(${b.clientWidth / 1440})`; };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    return () => ro.disconnect();
  }, []);
  return (
    <Link to={path} ref={box} className="mld-thumb" aria-label={`Open design ${n}: ${name}`}>
      <iframe ref={frame} src={path} title={`Preview of design ${n}`} tabIndex={-1} aria-hidden="true" loading="lazy" />
    </Link>
  );
}

export default function LoginDesigns() {
  useEffect(() => { const prev = document.title; document.title = 'Login designs · Good Health portal'; return () => { document.title = prev; }; }, []);
  return (
    <div className="ml mld">
      <header className="mld-head">
        <BrandLogo className="ml-logo" />
        <div>
          <h1>Login page designs</h1>
          <p>Four sign-in page concepts for review. Open a design to see it full size; each one also works on mobile.</p>
        </div>
      </header>
      <main className="mld-grid">
        {DESIGNS.map(d => (
          <article key={d.n} className="mld-card">
            <Thumb path={d.path} n={d.n} name={d.name} />
            <div className="mld-body">
              <span className="mld-n">Design {d.n}</span>
              <h2>{d.name}</h2>
              <p>{d.description}</p>
              <div className="mld-foot">
                <code>{d.path}</code>
                <Link to={d.path} className="mld-btn">View design <Icon name="chevr" /></Link>
              </div>
            </div>
          </article>
        ))}
      </main>
      <footer className="mld-copy"><Copyright /></footer>
    </div>
  );
}
