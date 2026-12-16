/*
 * Value lists for the Agent Profile screen. The backend has not supplied the meaning of these codes, so both
 * lists are empty: the screen then shows the raw value and offers a plain input. Add confirmed values here
 * (value exactly as the API sends it, as a string) and the screen switches to a dropdown with these labels.
 */
export interface CodeOption { value: string; label: string }

/** agentNotificationUpdate `notificationFlag` values (sample values seen: "1", "3"; meanings unknown). */
export const NOTIFICATION_FLAG_OPTIONS: CodeOption[] = [];

/** editAgentTagToInsurer `uwActiveStatus` values (sample value seen: 1; meaning unknown). */
export const UW_STATUS_OPTIONS: CodeOption[] = [];

export const labelOf = (list: CodeOption[], value: string | null | undefined) =>
  value === null || value === undefined ? undefined : list.find(o => o.value === String(value))?.label;
