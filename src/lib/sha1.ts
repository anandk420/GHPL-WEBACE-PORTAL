/**
 * SHA-1 hex digest of a string (Web Crypto). PREPARED BUT NOT USED: the login API currently takes the
 * entered password as typed. See `prepareLoginPassword` in services/auth.ts, the single place to switch.
 *
 * SHA-1 is not a substitute for HTTPS or for proper server-side password storage.
 * Requires a secure context (HTTPS or localhost), where `crypto.subtle` is available.
 */
export async function sha1Hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
