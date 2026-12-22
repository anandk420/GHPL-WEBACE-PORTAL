/*
 * Claim details sections: Documents, Letters, Communication. Each loads on its own (per claim, cached),
 * with its own loading, error and retry, so a failure in one never blocks the others or the overview.
 */
import { useState, type ReactNode } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { EmptyState, InlineError, Skeleton } from '../../../components/ui/basics';
import { v } from '../../../lib/format';
import { useKeyedLoad } from '../../../lib/keyedLoader';
import { ApiError } from '../../../services/http';
import {
  communicationLoader, documentsLoader, lettersLoader, toCommunicationView, toDocumentView, type CommunicationView,
} from '../../../services/claimSectionsApi';
import { Section } from '../../policies/agentPolicy/sections';
import { useToast } from '../../../components/ui/overlays';
import { downloadClaimDocument, saveBlob } from '../../../services/claimDocDownload';

const errText = (what: string) => (e: unknown) => (e instanceof ApiError ? e.message : `${what} could not be loaded. Please try again.`);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Loading / error wrapper shared by the three sections. */
function SectionBody<T>({ st, label, children }: { st: { status: string; data: T | undefined; err: string; retry: () => void }; label: string; children: (d: T) => ReactNode }) {
  if (st.data !== undefined) return <>{children(st.data)}</>;
  if (st.status === 'error') return <InlineError msg={st.err || `${label} could not be loaded. Please try again.`} onRetry={st.retry} />;
  return <div aria-busy="true" aria-label={`Loading ${label.toLowerCase()}`}><Skeleton n={3} /></div>;
}

const PendingNote = ({ what }: { what: string }) => (
  <div className="alert info mb16"><Icon name="info" /><div>{what} download is not available yet: the download service has not been confirmed by the backend team.</div></div>
);
const PendingBtn = ({ label }: { label: string }) => (
  <button className="btn sec sm" disabled title="Download not available yet" aria-label={`${label}: download not available yet`}><Icon name="download" /> Download</button>
);

/**
 * Download for one document row (POST MISService/downloadDocsFromFtp with the row's DOCID and FILENAME).
 * Busy while the request runs, so repeated clicks send no extra requests.
 */
function DocDownloadBtn({ claimId, docId, fileName, label }: { claimId: number; docId: string | null; fileName: string | null; label: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!docId || !fileName) {
    return <button className="btn sec sm" disabled title="Document details not available for download" aria-label={`${label}: download not available`}><Icon name="download" /> Download</button>;
  }
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { blob, name } = await downloadClaimDocument(claimId, fileName, docId);
      saveBlob(blob, name);
      toast('ok', 'Document downloaded', name);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) { // 401: the central sign-out handles it
        toast('err', 'Document not downloaded', e instanceof ApiError ? e.message : 'The document could not be downloaded. Please try again.');
      }
    } finally { setBusy(false); }
  };
  return (
    <button className={`btn sec sm ${busy ? 'busy' : ''}`} onClick={run} disabled={busy} aria-busy={busy}
      aria-label={`Download ${label}: ${fileName}`}><Icon name="download" /> {busy ? 'Downloading' : 'Download'}</button>
  );
}

export function DocumentsSection({ claimId }: { claimId: number | null }) {
  const st = useKeyedLoad(documentsLoader, claimId, errText('Claim documents'));
  return (
    <Section icon="file" title="Claim documents" sub={st.data ? count(st.data.data.length, 'document', 'documents') : undefined}>
      {claimId === null ? <div className="muted">Claim ID not available, so documents cannot be loaded.</div> : (
        <SectionBody st={st} label="Claim documents">{res => res.data.length ? (
          <>
            <div className="tw cl-sub"><table className="tbl">
              <caption className="sr">Claim documents</caption>
              {/* Document ID (DOCID), Source Document (SRCDOC) and FTP Flag (FTPFLAG) are not shown; they stay in each record. */}
              <thead><tr><th>Document</th><th className="r">Action</th></tr></thead>
              <tbody>{res.data.map((r, i) => {
                const d = toDocumentView(r);
                return (
                  <tr key={i}>
                    <td><div className="cl-doc"><b>{d.docType ?? 'Document type not available'}</b><span className="small muted">{d.fileName ?? '-'}</span></div></td>
                    <td className="r"><DocDownloadBtn claimId={claimId} docId={d.docId} fileName={d.fileName} label={d.docType ?? 'Document'} /></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          </>
        ) : <EmptyState icon="file" title="No documents" sub="No documents were returned for this claim." />}</SectionBody>
      )}
    </Section>
  );
}

const CAT_TONE: Record<string, string> = { QUERY: 'warn', AUTH: 'info' };

export function LettersSection({ claimId }: { claimId: number | null }) {
  const st = useKeyedLoad(lettersLoader, claimId, errText('Letters'));
  return (
    <Section icon="mail" title="Letters" sub={st.data ? count(st.data.data.length, 'letter', 'letters') : undefined}>
      {claimId === null ? <div className="muted">Claim ID not available, so letters cannot be loaded.</div> : (
        <SectionBody st={st} label="Letters">{res => res.data.length ? (
          <>
            <PendingNote what="Letter" />
            <div className="tw cl-sub"><table className="tbl">
              <caption className="sr">Letters</caption>
              <thead><tr><th>Category</th><th>Letter Type</th><th>Letter Type ID</th><th>Claim Number</th><th>GH Card ID</th><th>Policy Number</th><th>Module Letter ID</th><th className="r">Action</th></tr></thead>
              <tbody>{res.data.map((r, i) => (
                <tr key={i}>
                  <td>{r.category ? <span className={`badge ${CAT_TONE[r.category] ?? 'draft'} plain`}>{r.category}</span> : '-'}</td>
                  <td className="cl-wrap">{v(r.type)}</td><td>{v(r.letterType)}</td><td>{v(r.ccno)}</td><td>{v(r.ghplID)}</td><td>{v(r.policyNO)}</td><td>{v(r.moduleLetterId)}</td>
                  <td className="r"><PendingBtn label={r.type ?? 'Letter'} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          </>
        ) : <EmptyState icon="mail" title="No letters" sub="No letters were returned for this claim." />}</SectionBody>
      )}
    </Section>
  );
}

/** Columns are the fields actually present in the records (no assumed log fields); scalar values only. */
function LogTable({ view, label }: { view: CommunicationView; label: string }) {
  const keys: string[] = [];
  view.records.forEach(r => Object.entries(r).forEach(([k, x]) => { if (!keys.includes(k) && (x === null || ['string', 'number', 'boolean'].includes(typeof x))) keys.push(k); }));
  if (!view.records.length) {
    return <EmptyState icon={label === 'SMS' ? 'send' : 'mail'} title={view.statusMessage ?? `No ${label} records`} sub={`No ${label} communication was returned for this claim.`} />;
  }
  return (
    <div className="tw cl-sub"><table className="tbl">
      <caption className="sr">{label} communication</caption>
      <thead><tr><th>#</th>{keys.map(k => <th key={k}>{k}</th>)}</tr></thead>
      <tbody>{view.records.map((r, i) => <tr key={i}><td>{i + 1}</td>{keys.map(k => <td key={k} className="cl-wrap">{v(r[k] as string | number | null)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export function CommunicationSection({ claimId }: { claimId: number | null }) {
  const st = useKeyedLoad(communicationLoader, claimId, errText('Communication details'));
  const [tab, setTab] = useState<'sms' | 'email'>('sms');
  const view = st.data ? toCommunicationView(st.data.data) : null;
  return (
    <Section icon="send" title="Communication" sub="SMS and email sent for this claim"
      aside={view && (
        <div className="seg" role="tablist" aria-label="Communication channel">
          <button role="tab" aria-selected={tab === 'sms'} onClick={() => setTab('sms')}>SMS ({view.sms.records.length})</button>
          <button role="tab" aria-selected={tab === 'email'} onClick={() => setTab('email')}>Email ({view.email.records.length})</button>
        </div>
      )}>
      {claimId === null ? <div className="muted">Claim ID not available, so communication cannot be loaded.</div> : (
        <SectionBody st={st} label="Communication details">{() => view && (
          <div role="tabpanel" aria-label={tab === 'sms' ? 'SMS' : 'Email'}>
            {tab === 'sms' ? <LogTable view={view.sms} label="SMS" /> : <LogTable view={view.email} label="Email" />}
          </div>
        )}</SectionBody>
      )}
    </Section>
  );
}
