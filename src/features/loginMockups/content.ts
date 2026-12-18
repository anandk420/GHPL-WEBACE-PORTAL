/* Shared content for the login design mockups (client review only; not the live sign-in page). */

export const INTRO = {
  heading: 'Welcome to Good Health Insurance TPA Ltd.',
  paragraphs: [
    "Established in 2003, Good Health Insurance TPA Ltd. (GHITL) is one of India's earliest Third Party Administrators (TPAs), providing comprehensive health insurance and healthcare administration services.",
    'With expertise across Retail, Group & Corporate Health Insurance, Ayushman Bharat, Government Schemes, Travel Insurance, Pre-Policy Medical Check-ups and Wellness Programs, we are committed to delivering seamless and reliable services.',
  ],
  tagline: 'Your Health. Our Commitment.',
} as const;

export interface DesignInfo { n: number; path: string; name: string; description: string }

export const DESIGNS: readonly DesignInfo[] = [
  { n: 1, path: '/login1', name: 'Premium Corporate Healthcare',
    description: 'Deep navy and healthcare blue with a header and footer bar. Company introduction beside a structured white sign-in card.' },
  { n: 2, path: '/login2', name: 'Modern Minimal Enterprise',
    description: 'White and light grey with navy and teal accents. A single centred form with minimal decoration.' },
  { n: 3, path: '/login3', name: 'Split-Screen Insurance Experience',
    description: 'Branding panel with a healthcare illustration and company introduction; sign-in card on the right.' },
  { n: 4, path: '/login4', name: 'Premium Gradient & Glassmorphism',
    description: 'Soft blue, teal and navy gradient with a frosted-glass sign-in panel and rounded, soft-shadowed fields.' },
];
