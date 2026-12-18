/*
 * Login CAPTCHA: generation and validation.
 *
 * TEMPORARY, FRONTEND-ONLY. The code is created and checked in the browser, so this is a UI speed bump,
 * not bot protection: anything running in the page can read it. It is not sent to the login API.
 *
 * Migration to the backend: replace `localCaptcha` with a provider whose `create()` calls a server endpoint
 * (returning a challenge id and an image) and whose `verify()` is done by the server (for example by sending
 * the id and answer with the login request). The login screen only talks to the `CaptchaProvider` interface,
 * so the UI does not change.
 */

/** What the screen needs to show one challenge. */
export type CaptchaChallenge =
  /** Drawn in the browser from the text (frontend-only provider). */
  | { id: string; kind: 'text'; text: string }
  /** A ready-made image, e.g. a data URL from a server (backend provider, later). */
  | { id: string; kind: 'image'; src: string };

export interface CaptchaProvider {
  /** Creates a new challenge. */
  create(): Promise<CaptchaChallenge>;
  /** Checks an answer against a challenge. */
  verify(challenge: CaptchaChallenge, answer: string): Promise<boolean>;
}

/** Uppercase letters and digits without the look-alikes O/0 and I/1. 32 characters, so a random byte maps without bias. */
export const CAPTCHA_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CAPTCHA_MIN_LENGTH = 5;
export const CAPTCHA_MAX_LENGTH = 6;

/** A new random code of 5 or 6 characters, from the browser's cryptographic random source. */
export function generateCaptchaCode(): string {
  const bytes = new Uint8Array(CAPTCHA_MAX_LENGTH + 1);
  crypto.getRandomValues(bytes);
  const length = CAPTCHA_MIN_LENGTH + (bytes[CAPTCHA_MAX_LENGTH] % (CAPTCHA_MAX_LENGTH - CAPTCHA_MIN_LENGTH + 1));
  let code = '';
  for (let i = 0; i < length; i++) code += CAPTCHA_CHARSET[bytes[i] % CAPTCHA_CHARSET.length];
  return code;
}

/** Answer normalisation: surrounding and inner spaces ignored, case-insensitive. */
export const normalizeCaptchaAnswer = (s: string) => s.replace(/\s+/g, '').toUpperCase();

/** Case-insensitive comparison of an answer with the expected code. */
export const captchaMatches = (expected: string, answer: string) =>
  !!expected && normalizeCaptchaAnswer(answer) === normalizeCaptchaAnswer(expected);

let seq = 0;

/** Frontend-only provider (current implementation). The code lives only in memory; nothing is stored. */
export const localCaptcha: CaptchaProvider = {
  async create() { return { id: `local-${++seq}`, kind: 'text', text: generateCaptchaCode() }; },
  async verify(challenge, answer) { return challenge.kind === 'text' && captchaMatches(challenge.text, answer); },
};
