/*
 * Preview and Download for one member's e-card: card/familyEcard with the row's cardId (from card/searchAgentCard),
 * then the returned ecardDownloadUrl (see services/ecardDownload.ts). The GH card ID also names the saved file. Each button has its own loading state; failures are shown as a toast with a
 * description of the response format (never its content). Temporary object URLs are revoked after use.
 */
import { useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { useToast } from '../../../components/ui/overlays';
import { ApiError } from '../../../services/http';
import { ecardErrorText, ecardFileName, ecardIdForCard, EcardFormatError, loadEcardPdf } from '../../../services/ecardDownload';

/** How long a preview tab keeps access to its PDF before the temporary URL is revoked. */
const PREVIEW_URL_LIFETIME_MS = 60_000;

/** `icon`: compact icon buttons with tooltips (results table); default: labelled buttons. */
export function EcardPdfActions({ cardId, name, compact, icon }: { cardId: string | null | undefined; name?: string | null; compact?: boolean; icon?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState<'preview' | 'download' | null>(null);
  const ecardId = ecardIdForCard(cardId);
  const who = name?.trim() || 'this member';

  const fail = (e: unknown, tab?: Window | null) => {
    tab?.close();
    if (e instanceof ApiError && e.status === 401) return; // central sign-out handles it
    toast('err', 'E-card not available', `${ecardErrorText(e)}${e instanceof EcardFormatError ? ` (Received: ${e.detail})` : ''}`);
  };

  const preview = async () => {
    if (!ecardId || busy) return;
    // Opened inside the click so pop-up blockers allow it; filled once the PDF is ready.
    const tab = window.open('', '_blank');
    if (tab) { tab.opener = null; tab.document.title = 'Loading e-card…'; tab.document.body.textContent = 'Loading e-card…'; }
    setBusy('preview');
    try {
      const blob = await loadEcardPdf(cardId!);
      const url = URL.createObjectURL(blob);
      if (tab && !tab.closed) tab.location.href = url;
      else toast('warn', 'Preview blocked', 'Allow pop-ups for this site to preview e-cards, or use Download E-card.');
      setTimeout(() => URL.revokeObjectURL(url), PREVIEW_URL_LIFETIME_MS);
    } catch (e) { fail(e, tab); } finally { setBusy(null); }
  };

  const download = async () => {
    if (!ecardId || busy) return;
    setBusy('download');
    try {
      const blob = await loadEcardPdf(cardId!);
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: ecardFileName(ecardId) });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('ok', 'E-card downloaded', ecardFileName(ecardId));
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  if (icon) {
    const na = 'GH card ID not available for this record';
    return (
      <>
        <button type="button" className={`btn sec sm ic-btn ${busy === 'preview' ? 'busy' : ''}`} onClick={preview} disabled={!ecardId || !!busy} aria-busy={busy === 'preview'}
          title={ecardId ? 'Preview E-Card' : na} aria-label={`Preview E-Card of ${who}`}>{busy !== 'preview' && <Icon name="eye" />}</button>
        <button type="button" className={`btn sec sm ic-btn ${busy === 'download' ? 'busy' : ''}`} onClick={download} disabled={!ecardId || !!busy} aria-busy={busy === 'download'}
          title={ecardId ? 'Download E-Card' : na} aria-label={`Download E-Card of ${who}`}>{busy !== 'download' && <Icon name="download" />}</button>
      </>
    );
  }
  if (!ecardId) return <button className="btn sec sm" disabled title="GH card ID not available for this record"><Icon name="download" /> Download E-card</button>;
  return (
    <>
      <button className={`btn sec sm ${busy === 'preview' ? 'busy' : ''}`} onClick={preview} disabled={!!busy} aria-busy={busy === 'preview'}
        aria-label={`Preview e-card of ${who}`}><Icon name="ext" /> {compact ? 'Preview' : busy === 'preview' ? 'Opening' : 'Preview'}</button>
      <button className={`btn sec sm ${busy === 'download' ? 'busy' : ''}`} onClick={download} disabled={!!busy} aria-busy={busy === 'download'}
        aria-label={`Download e-card of ${who}`}><Icon name="download" /> {busy === 'download' ? 'Downloading' : 'Download E-card'}</button>
    </>
  );
}
