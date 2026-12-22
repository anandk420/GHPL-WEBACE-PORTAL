/*
 * Login CAPTCHA: hook + field. TEMPORARY, frontend-only (see services/captcha.ts); not bot protection.
 * The current code is kept only in React memory: never in storage, the URL, the DOM or the login request.
 */
import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { Icon } from './ui/Icon';
import { CAPTCHA_HEIGHT, CAPTCHA_WIDTH, clearCaptcha, drawCaptcha } from '../lib/captchaCanvas';
import { CAPTCHA_MAX_LENGTH, localCaptcha, type CaptchaChallenge, type CaptchaProvider } from '../services/captcha';

export interface CaptchaState {
  challenge: CaptchaChallenge | null;
  /** Number of new challenges asked for by the user (refresh button), used for the screen-reader notice. */
  refreshes: number;
  /** True when a challenge could not be created. */
  failed: boolean;
  /** Replaces the current challenge. `user` marks a refresh asked for by the user. */
  refresh: (user?: boolean) => void;
  /** Checks an answer against the current challenge. */
  verify: (answer: string) => Promise<boolean>;
}

/** Holds the current challenge: a new one on mount and on every `refresh()`. Late results of older requests are ignored. */
export function useCaptcha(provider: CaptchaProvider = localCaptcha): CaptchaState {
  const [challenge, setChallenge] = useState<CaptchaChallenge | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshes, setRefreshes] = useState(0);
  const current = useRef<CaptchaChallenge | null>(null);
  const latest = useRef(0);

  const refresh = useCallback((user = false) => {
    const n = ++latest.current;
    current.current = null; // the old code can no longer be used
    if (user) setRefreshes(x => x + 1);
    provider.create().then(
      c => { if (n === latest.current) { current.current = c; setChallenge(c); setFailed(false); } },
      () => { if (n === latest.current) { setChallenge(null); setFailed(true); } },
    );
  }, [provider]);

  useEffect(() => {
    refresh();
    return () => { latest.current++; current.current = null; }; // drop pending results on unmount
  }, [refresh]);

  const verify = useCallback(async (answer: string) => {
    const c = current.current;
    return !!c && provider.verify(c, answer);
  }, [provider]);

  return { challenge, refreshes, failed, refresh, verify };
}

/** The CAPTCHA image: drawn on a canvas for a text challenge, or an <img> for an image challenge. */
function CaptchaImage({ challenge }: { challenge: CaptchaChallenge | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = challenge?.kind === 'text' ? challenge.text : null;
  const id = challenge?.id;
  useEffect(() => {
    const c = canvas.current;
    if (!c || text === null) return;
    drawCaptcha(c, text);
    return () => clearCaptcha(c);
  }, [id, text]);

  const label = 'CAPTCHA image with distorted letters and numbers';
  if (challenge?.kind === 'image') return <img className="cap-img" src={challenge.src} alt={label} width={CAPTCHA_WIDTH} height={CAPTCHA_HEIGHT} />;
  return <canvas ref={canvas} className="cap-img" role="img" aria-label={label} style={{ aspectRatio: `${CAPTCHA_WIDTH} / ${CAPTCHA_HEIGHT}` }} />;
}

export function CaptchaField({ captcha, value, onChange, error, disabled, inputRef, id = 'lc' }: {
  captcha: CaptchaState; value: string; onChange: (v: string) => void; error?: string; disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>; id?: string;
}) {
  const { challenge, failed, refresh, refreshes } = captcha;
  return (
    <div className="fld cap">
      <label htmlFor={id}>CAPTCHA</label>
      <div className="cap-row">
        <div className="cap-box" aria-busy={!challenge && !failed}>
          {failed ? <span className="small muted cap-fail">CAPTCHA could not be loaded. Use refresh.</span> : <CaptchaImage challenge={challenge} />}
        </div>
        <button type="button" className="cap-ref" onClick={() => refresh(true)} disabled={disabled}
          aria-label="Generate a new CAPTCHA" title="Generate a new CAPTCHA">
          <Icon name="refresh" />
        </button>
      </div>
      <input className={`inp cap-inp ${error ? 'bad' : ''}`} id={id} ref={inputRef} type="text" placeholder="Enter CAPTCHA code"
        value={value} onChange={e => onChange(e.target.value)} maxLength={CAPTCHA_MAX_LENGTH + 2}
        autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} aria-describedby={`${id}-e ${id}-n`} aria-invalid={!!error} />
      <div className="ferr" id={`${id}-e`} role="alert">{error}</div>
      <div className="sr" id={`${id}-n`} aria-live="polite">{refreshes > 0 && challenge ? `New CAPTCHA image ${refreshes} shown.` : ''}</div>
    </div>
  );
}
