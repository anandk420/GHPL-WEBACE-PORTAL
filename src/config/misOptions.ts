/*
 * Option lists for the Download MIS filters (agentMIS / agentCommDashBoard).
 *
 * No master-data API or confirmed value list exists yet for Claim Type, Type, Claim Status or Hospital, so the
 * lists are deliberately empty. While a list is empty the screen shows a plain input for that filter (Claim Status
 * becomes a list of IDs typed by the user). Fill a list here, or load it from a master-data API once one is
 * provided, and the screen switches to a dropdown automatically. Do not add values that are not confirmed.
 */
export interface MisOption<V = string> { value: V; label: string }

export const MIS_OPTIONS: {
  /** agentMIS claimType (string). */
  claimType: MisOption[];
  /** agentMIS type (number). */
  type: MisOption<number>[];
  /** agentMIS claimStatus IDs (sent comma-separated). */
  claimStatus: MisOption[];
  /** agentMIS hospitalId. */
  hospital: MisOption[];
} = { claimType: [], type: [], claimStatus: [], hospital: [] };
