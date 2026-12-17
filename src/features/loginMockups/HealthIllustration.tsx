/* Flat healthcare-insurance illustration (inline SVG, no external image): hospital, protection shield, health card, pulse. */
export function HealthIllustration({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 520 380" role="img" aria-label="Illustration of a hospital, a protection shield and a health card">
      <defs>
        <linearGradient id="hi-sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#14B8A6" /><stop offset="1" stopColor="#0F766E" /></linearGradient>
        <linearGradient id="hi-card" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1E3A8A" /><stop offset="1" stopColor="#0E5A8A" /></linearGradient>
        <linearGradient id="hi-bld" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor="#E6F1F5" /></linearGradient>
      </defs>
      {/* ground + soft circles */}
      <ellipse cx="260" cy="338" rx="230" ry="22" fill="#0F766E" opacity=".08" />
      <circle cx="402" cy="92" r="58" fill="#FFFFFF" opacity=".55" />
      <circle cx="88" cy="120" r="34" fill="#FFFFFF" opacity=".5" />

      {/* hospital */}
      <g>
        <rect x="120" y="120" width="220" height="214" rx="10" fill="url(#hi-bld)" stroke="#C9DEE5" strokeWidth="2" />
        <rect x="190" y="84" width="80" height="50" rx="8" fill="#FFFFFF" stroke="#C9DEE5" strokeWidth="2" />
        <path d="M230 96v26M217 109h26" stroke="#E5484D" strokeWidth="7" strokeLinecap="round" />
        {[0, 1, 2].map(r => [0, 1, 2, 3].map(c => (
          <rect key={`${r}-${c}`} x={140 + c * 50} y={150 + r * 48} width="30" height="28" rx="4" fill={(r + c) % 3 ? '#D6EAF2' : '#BFE3EC'} />
        )))}
        <rect x="205" y="290" width="50" height="44" rx="4" fill="#0F766E" opacity=".85" />
        <path d="M230 290v44" stroke="#FFFFFF" strokeWidth="2" opacity=".7" />
      </g>

      {/* pulse line */}
      <path d="M24 250h70l14-30 18 58 16-44 10 16h54" fill="none" stroke="#14B8A6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity=".9" />

      {/* health card */}
      <g transform="translate(300 214) rotate(-8)">
        <rect width="176" height="108" rx="12" fill="url(#hi-card)" />
        <rect x="16" y="18" width="30" height="22" rx="4" fill="#FCD34D" opacity=".9" />
        <rect x="16" y="56" width="110" height="8" rx="4" fill="#FFFFFF" opacity=".75" />
        <rect x="16" y="72" width="74" height="8" rx="4" fill="#FFFFFF" opacity=".45" />
        <circle cx="148" cy="30" r="14" fill="#FFFFFF" opacity=".18" />
        <path d="M148 22v16M140 30h16" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* shield with heart */}
      <g transform="translate(46 150)">
        <path d="M58 0 110 18v42c0 38-24 64-52 76C30 124 6 98 6 60V18Z" fill="url(#hi-sh)" />
        <path d="M58 98s-28-16-28-36c0-10 8-17 17-17 5 0 9 2 11 6 2-4 6-6 11-6 9 0 17 7 17 17 0 20-28 36-28 36Z" fill="#FFFFFF" />
      </g>

      {/* small plus marks */}
      <path d="M452 170v14M445 177h14M70 70v10M65 75h10M470 300v10M465 305h10" stroke="#0F766E" strokeWidth="3" strokeLinecap="round" opacity=".45" />
    </svg>
  );
}
