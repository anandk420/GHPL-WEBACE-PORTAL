/*
 * Draws a CAPTCHA code on a canvas: tinted background, noise dots, interference lines, and characters with
 * their own font, size, rotation, colour and spacing. Visual randomness only (Math.random); the code itself
 * comes from services/captcha.ts.
 */

export const CAPTCHA_WIDTH = 180;
export const CAPTCHA_HEIGHT = 52;

const FONTS = ['Arial', 'Verdana', 'Georgia', 'Trebuchet MS', 'Tahoma'];
const rnd = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Renders `text` into `canvas` (sized for the device pixel ratio). Returns false if 2D canvas is unavailable. */
export function drawCaptcha(canvas: HTMLCanvasElement, text: string): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
  const w = CAPTCHA_WIDTH, h = CAPTCHA_HEIGHT;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  // Light tinted background.
  const hue = rnd(0, 360);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, `hsl(${hue} 45% 94%)`);
  bg.addColorStop(1, `hsl(${(hue + 60) % 360} 45% 90%)`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Background noise: dots and short arcs.
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `hsla(${rnd(0, 360)} 40% ${rnd(35, 70)}% / ${rnd(0.25, 0.6)})`;
    ctx.beginPath(); ctx.arc(rnd(0, w), rnd(0, h), rnd(0.5, 1.6), 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = `hsla(${rnd(0, 360)} 35% 55% / 0.35)`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(rnd(0, w), rnd(0, h), rnd(8, 22), rnd(0, Math.PI), rnd(Math.PI, Math.PI * 2)); ctx.stroke();
  }

  // Lines behind the text.
  const line = (alpha: number, width: number) => {
    ctx.strokeStyle = `hsla(${rnd(0, 360)} 45% 35% / ${alpha})`; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(rnd(-10, 20), rnd(0, h));
    ctx.bezierCurveTo(rnd(w * 0.2, w * 0.4), rnd(-10, h + 10), rnd(w * 0.6, w * 0.8), rnd(-10, h + 10), rnd(w - 20, w + 10), rnd(0, h));
    ctx.stroke();
  };
  line(0.35, 1.2); line(0.35, 1.2);

  // Characters: even slots with jitter, each rotated and styled on its own.
  const pad = 14, step = (w - pad * 2) / text.length;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  [...text].forEach((ch, i) => {
    const size = rnd(24, 30);
    ctx.save();
    ctx.translate(pad + step * (i + 0.5) + rnd(-2.5, 2.5), h / 2 + rnd(-5, 5));
    ctx.rotate(rnd(-0.38, 0.38));
    ctx.transform(1, 0, rnd(-0.18, 0.18), 1, 0, 0); // slight shear for distortion
    ctx.font = `${Math.random() < 0.5 ? 'bold' : '800'} ${size.toFixed(1)}px ${pick(FONTS)}, sans-serif`;
    ctx.fillStyle = `hsl(${rnd(0, 360)} 60% ${rnd(18, 32)}%)`;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });

  // Interference lines over the text (thin, so it stays readable).
  line(0.45, 1.4); line(0.3, 1);
  return true;
}

/** Empties a canvas and releases its backing store. */
export function clearCaptcha(canvas: HTMLCanvasElement) {
  canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  canvas.width = 0; canvas.height = 0;
}
