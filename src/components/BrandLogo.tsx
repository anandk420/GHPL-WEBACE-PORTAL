/*
 * The Good Health company logo, served from the project (public/assets/good-health-logo.png).
 * One source for every place the logo appears. The image is shown at a fixed height with its own width,
 * so its aspect ratio is kept. It sits on a white plate so it stays visible on dark and coloured backgrounds.
 */
export const LOGO_SRC = `${import.meta.env.BASE_URL}assets/good-health-logo.png`;
export const LOGO_ALT = 'Good Health Insurance TPA Ltd.';

export function BrandLogo({ className = '' }: { className?: string }) {
  return <span className={`brand-logo ${className}`.trim()}><img src={LOGO_SRC} alt={LOGO_ALT} /></span>;
}
