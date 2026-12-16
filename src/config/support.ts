/** Support contact shown on Help and support and on the sign-in page. One source so both always agree. */
export const SUPPORT = { phone: '1860 425 3545', email: 'support@ghpltpa.example', hours: 'Weekdays 9:00 to 18:00 IST' };

/**
 * Optional sign-in notice for maintenance or service availability (spec 7.5), set per deployment:
 * VITE_LOGIN_NOTICE (text) and VITE_LOGIN_NOTICE_LEVEL ('info' | 'warn'). Nothing is shown when unset.
 */
export const LOGIN_NOTICE = {
  text: ((import.meta.env.VITE_LOGIN_NOTICE as string | undefined) ?? '').trim(),
  level: (import.meta.env.VITE_LOGIN_NOTICE_LEVEL as string | undefined) === 'warn' ? 'warn' : 'info',
};

/** Contacts shown in the sign-in page's "Help signing in" dialog (exact values supplied by Good Health). */
export const SIGN_IN_HELP = {
  customerCare: ['1800-425-3232', '1860-425-3232'],
  seniorCitizen: ['1800-102-9919'],
  email: 'customer.care@ghpltpa.com',
};
