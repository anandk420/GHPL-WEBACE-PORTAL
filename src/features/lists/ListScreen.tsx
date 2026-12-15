/* Generic list modules (screens2.js `listScreen`, `drawList`, `lstForm`, `lstSave`). */
import { useState, type FormEvent } from 'react';
import { LISTS } from '../../data/mock';
import type { ListRow } from '../../data/types';
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, Field, Options, PageHead } from '../../components/ui/basics';
import { DataTable, type Col } from '../../components/ui/DataTable';
import { ModalBody, ModalFoot, useCsvExport, useModal, useToast } from '../../components/ui/overlays';
import { dt, exportCSV, inr, v } from '../../lib/format';
import { auditPush } from '../../services/admin';
import { DATEK, isPending, keyOf, lst, NUMK, removeRow, saveRow, setFilter, setStatus } from '../../services/lists';
import { useData } from '../../services/store';

function ListForm({ id, row, user, close }: { id: string; row?: ListRow; user: string; close: () => void }) {
  const L = LISTS[id], toast = useToast();
  const fields = L.cols.filter(c => c[0] !== 'status' && !(c[0] === 'id' && !row) && !DATEK.includes(c[0]));
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(c => [c[0], row ? String(row[c[0]] ?? '') : ''])));
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fid = `lf-${id}`;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    fields.forEach(c => {
      if (c[0] === 'id') return;
      const x = vals[c[0]].trim();
      if (!x) er[c[0]] = 'This field is required.';
      else if (c[2] && isNaN(+x.replace(/,/g, ''))) er[c[0]] = 'Enter a number.';
    });
    setErrs(er);
    if (Object.keys(er).length) return;
    const data: ListRow = {};
    fields.forEach(c => { if (c[0] !== 'id') data[c[0]] = c[2] ? +vals[c[0]].replace(/,/g, '') : vals[c[0]].trim(); });
    setBusy(true);
    try {
      const rk = row ? String(row[keyOf(id)]) : null;
      const k = await saveRow(id, rk, data);
      if (rk) { auditPush(user, 'Updated ' + L.title.toLowerCase(), rk); toast('ok', 'Saved', 'Changes were saved.'); }
      else { auditPush(user, 'Created ' + L.title.toLowerCase(), k); toast('ok', 'Created', k + ' was added.'); }
      close();
    } catch {
      setBusy(false);
      toast('err', 'Could not save', 'Network error. Please retry.');
    }
  };
  return (
    <>
      <ModalBody>
        <form id={fid} className="grid" onSubmit={save} noValidate>
          {fields.map(c => (
            <Field key={c[0]} id={`lf_${c[0]}`} label={c[1]} req={c[0] !== 'id'} error={errs[c[0]]}>
              <input className={`inp ${errs[c[0]] ? 'bad' : ''}`} id={`lf_${c[0]}`} name={c[0]} value={vals[c[0]]} disabled={c[0] === 'id'}
                inputMode={c[2] ? 'numeric' : undefined} onChange={e => setVals(x => ({ ...x, [c[0]]: e.target.value }))} />
            </Field>
          ))}
        </form>
      </ModalBody>
      <ModalFoot>
        <button className="btn sec" onClick={close}>Cancel</button>
        <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" form={fid}>Save</button>
      </ModalFoot>
    </>
  );
}

export function ListScreen({ id }: { id: string }) {
  const { can, user } = useAuthed();
  useData();
  const modal = useModal(), toast = useToast(), csv = useCsvExport();
  const [busy, setBusy] = useState<string | null>(null);
  const L = LISTS[id], st = lst(id), key = keyOf(id);
  const sts = [...new Set(st.rows.map(r => String(r.status ?? '')).filter(Boolean))];
  const q = st.q.toLowerCase();
  const rows = st.rows.filter(r => (!st.st || r.status === st.st) && (!q || Object.values(r).join(' ').toLowerCase().includes(q)));

  const cols: Col<ListRow>[] = L.cols.map(c => ({
    k: c[0], l: c[1], r: !!c[2], cls: ['id', 'date'].includes(c[0]) ? 'nw' : undefined,
    f: r => c[0] === 'status' ? <Badge s={String(r.status)} /> : DATEK.includes(c[0]) ? dt(String(r[c[0]])) : c[2] && NUMK.includes(c[0]) ? inr(r[c[0]]) : c[2] ? Number(r[c[0]]).toLocaleString('en-IN') : v(r[c[0]]),
  }));

  const form = (row?: ListRow) => modal.open({
    title: row ? 'Edit ' + L.title.replace(/s$/, '') : L.create!,
    render: close => <ListForm id={id} row={row} user={user.name} close={close} />,
  });
  const approve = async (k: string) => {
    setBusy(k);
    try { await setStatus(id, k, 'Approved'); auditPush(user.name, 'Approved ' + L.title.toLowerCase(), k); toast('ok', 'Approved', k + ' has been approved.'); }
    catch { toast('err', 'Could not approve', 'Network error. Please retry.'); }
    setBusy(null);
  };
  const reject = (k: string) => modal.confirm(`Reject ${k}?`, 'This marks the item as rejected and notifies the requester.', 'Reject', async () => {
    await setStatus(id, k, 'Rejected', 0).catch(() => toast('err', 'Could not reject', 'Network error. Please retry.'));
    auditPush(user.name, 'Rejected ' + L.title.toLowerCase(), k); toast('warn', 'Rejected', k);
  }, true);
  const del = (r: ListRow) => modal.confirm(`Remove ${r.name}?`, 'This removes the employee from the list. This cannot be undone.', 'Remove', async () => {
    await removeRow(id, String(r[key])); auditPush(user.name, 'Removed employee', String(r.id)); toast('ok', 'Removed', String(r.name));
  }, true);
  const exp = () => csv('Export ' + L.title.toLowerCase(), exportCSV(L.cols.map(c => [c[0], c[1]]), st.rows), st.rows.length);

  const canApp = !!L.approve && can(id, 'approve'), canEdit = !!L.edit && can(id, 'edit'), canDel = !!L.del && can(id, 'delete');
  const actions = canApp || canEdit || canDel ? (r: ListRow) => {
    const k = String(r[key]);
    return <>
      {canApp && isPending(r) && <>
        <button className={`btn suc sm ${busy === k ? 'busy' : ''}`} onClick={() => approve(k)}><Icon name="check" /> Approve</button>
        <button className="btn sec sm" onClick={() => reject(k)}>Reject</button>
      </>}
      {canEdit && <button className="btn sec sm" aria-label={`Edit ${k}`} onClick={() => form(r)}><Icon name="edit" /></button>}
      {canDel && <button className="btn sec sm" aria-label={`Delete ${k}`} onClick={() => del(r)}><Icon name="trash" /></button>}
    </>;
  } : null;

  return (
    <>
      <PageHead title={L.title} sub={L.sub} actions={<>
        {can(id, 'create') && L.create && <button className="btn pri" onClick={() => form()}><Icon name="plus" /> {L.create}</button>}
        {can(id, 'export') && <button className="btn sec" onClick={exp}><Icon name="download" /> Export</button>}
      </>} />
      {id !== 'audit' && (
        <div className="card mb16"><div className="card-b row wrap" style={{ alignItems: 'flex-end' }}>
          <Field id="lq" label="Search" cls="grow"><input className="inp" id="lq" placeholder="Type to filter" value={st.q} onChange={e => setFilter(id, { q: e.target.value })} /></Field>
          <Field id="ls" label="Status" cls="grow"><select className="sel" id="ls" value={st.st} onChange={e => setFilter(id, { st: e.target.value })}><Options list={sts} placeholder="All statuses" /></select></Field>
        </div></div>
      )}
      <div className="card" id="lstc"><DataTable rows={rows} cols={cols} size={8} actions={actions} rowKey={(r, i) => String(r[key] ?? i) + i} /></div>
    </>
  );
}
