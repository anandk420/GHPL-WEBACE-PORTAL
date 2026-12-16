/*
 * New-password rules for Reset Password. The project and the supplied contract define none, so the list is
 * empty: only "entered" and "both fields match" are checked, and the backend's own validation message is
 * shown if it rejects a password. Add the confirmed rules here; the screen lists and enforces each one.
 */
export interface PasswordRule { label: string; test: (pw: string) => boolean }

export const PASSWORD_RULES: PasswordRule[] = [];
