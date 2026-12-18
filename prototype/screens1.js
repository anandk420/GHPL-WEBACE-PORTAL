'use strict';
/* ===== Role scoping (prototype only; the backend enforces real access) ===== */
function policiesFor(){
  const ids={insured:[401,402],emp:[397,398],agent:[402,403],broker:[397,398,403]}[S.role];
  return ids?POLICIES.filter(p=>ids.includes(p.id)):POLICIES;
}
function claimsFor(){
  const ids=policiesFor().map(p=>p.id);
  let r=CLAIMS.filter(c=>ids.includes(c.pid));
  if(S.role==='emp') r=r.filter(c=>c.selfName==='KARTHIK MENON');
  if(S.role==='insured') r=r.filter(c=>c.selfName==='ANANYA RAO');
  if(S.role==='provider') r=CLAIMS.filter(c=>c.hospitalName.startsWith('Lakeview'));
  return r;
}
function membersFor(){
  const ids=policiesFor().map(p=>String(p.id)); let r=MEMBERS.filter(m=>ids.includes(m.currentPolicyId));
  if(S.role==='emp') r=r.filter(m=>m.familyId==='4410021');
  if(S.role==='insured') r=r.filter(m=>m.familyId==='5520101');
  return r;
}
const polLabel=p=>`${p.name} (${p.no})`;
const statCat=s=>['Settled','Approved','Payment Initiated'].includes(s)?0:['Under Process','Claim Received'].includes(s)?1:['Query Raised','Deficiency'].includes(s)?2:3;

/* ===== Dashboard ===== */
SCREENS.dashboard=c=>{
  const r=S.role, cl=claimsFor(), pols=policiesFor(), open=cl.filter(x=>![ 'Settled','Rejected'].includes(x.stateDesc)).length;
  const settled=cl.filter(x=>x.stateDesc==='Settled').reduce((s,x)=>s+x.authAmt,0), totSI=pols.filter(p=>p.active).reduce((s,p)=>s+p.si,0);
  const K={
    insured:[['Active policies',pols.filter(p=>p.active).length,'shield'],['Sum insured',inr(totSI),'rupee'],['Open claims',open,'file','warn'],['Paid this year',inr(settled),'check','ok']],
    agent:[['Policies serviced',128,'shield','', '+6 this month'],['Open claims',open+14,'file','warn'],['Renewals due in 30 days',14,'refresh','err'],['Premium book',inr(18240000),'rupee','ok','+4.2%']],
    emp:[['Cover available',inr(500000),'shield'],['Dependants covered',3,'users'],['Claims this year',cl.length,'file'],['E-cards ready',membersFor().length,'card','ok']],
    hr:[['Covered lives',1482,'users','', '+23 this quarter'],['Pending endorsements',9,'edit','warn'],['Claims in process',31,'file'],['Utilisation',63+'%','trend','ok']],
    provider:[['Pre-auth pending',12,'clip','warn'],['Approved today',8,'check','ok'],['Average response',3.4+' hrs','clock'],['Payments due',inr(1860000),'rupee']],
    insurer:[['Claims received',412,'file','', '+9% vs last month'],['Awaiting approval',37,'check','warn'],['Settled amount',inr(32000000),'rupee','ok'],['Average TAT',11+' days','clock']],
    broker:[['Clients',46,'briefcase'],['Covered lives',18420,'users'],['Renewals in 30 days',7,'refresh','err'],['Claim ratio',68+'%','trend','warn']],
    admin:[['Active users',3214,'users','', '+112 this month'],['Roles',ROLES.length,'lock'],['Menus and features',MENUS.length,'menu'],['Open support tickets',18,'help','warn']]
  }[r];
  const quick={insured:[['ecards','Download e-card','download'],['intimate','Intimate a claim','plus'],['hospitals','Find a hospital','hospital']],
    agent:[['ecards','Download e-card','download'],['mis','MIS report','chart'],['claims','Search claims','search']],emp:[['ecards','Download e-card','download'],['intimate','Intimate a claim','plus'],['hospitals','Find a hospital','hospital']],
    hr:[['employees','Add employee','plus'],['endorsements','Endorsements','edit'],['mis','MIS report','chart']],provider:[['preauth','New pre-auth','plus'],['claims','Claims','file'],['settlements','Settlements','rupee']],
    insurer:[['approvals','Review approvals','check'],['mis','MIS report','chart'],['renewals','Renewals','refresh']],broker:[['clients','Clients','briefcase'],['renewals','Renewals','refresh'],['mis','MIS report','chart']],
    admin:[['admin_perms','Role permissions','lock'],['admin_roles','Roles','users'],['audit','Audit log','clock']]}[r].filter(q=>allowed(q[0]));
  const cat=[0,0,0,0]; cl.forEach(x=>cat[statCat(x.stateDesc)]++);
  const kpi=K.map(k=>`<div class="card kpi"><div class="kpi-i ${k[3]||''}">${ic(k[2],'l')}</div><div><div class="kpi-l">${k[0]}</div><div class="kpi-v">${k[1]}</div>${k[4]?`<div class="kpi-d up">${k[4]}</div>`:''}</div></div>`).join('');
  const recent=cl.slice(0,5);
  const sideCard = r==='admin'?`<div class="card"><div class="card-h"><h2>Role coverage</h2></div><div class="card-b">${ROLES.map(x=>{const n=Object.keys(S.perms[x.id]).length;return `<div class="list-i"><div class="grow">${x.label}</div><div class="tnum muted small">${n} menus</div></div>`}).join('')}</div></div>`
    :`<div class="card"><div class="card-h"><h2>${r==='insured'||r==='emp'||r==='agent'?'My policies':'Policies'}</h2></div><div class="card-b">${pols.slice(0,4).map(p=>`<div class="list-i"><div class="kpi-i" style="width:34px;height:34px">${ic('shield')}</div><div class="grow"><div style="font-weight:600">${esc(p.name)}</div><div class="small muted">${dt(p.from)} to ${dt(p.to)}</div></div>${p.active?badge('Active'):badge('Inactive')}</div>`).join('')||emptyBox('shield','No policies','')}</div></div>`;
  c.innerHTML=`<div class="welcome"><div><h1>Good morning, ${esc(S.user.name.split(' ')[0])}</h1><p>${ROLES.find(x=>x.id===r).label} · ${esc(S.user.org)}</p></div><div class="quick">${quick.map(q=>`<button class="btn on-dark" data-act="go" data-r="${q[0]}">${ic(q[2])} ${q[1]}</button>`).join('')}</div></div>
  <div class="grid g4 mb16">${kpi}</div>
  <div class="grid g-main mb16"><div class="card"><div class="card-h"><h2>Claims intimated per month</h2><span class="small muted">Jul to Dec 2026</span></div><div class="card-b">${bars(MONTHS,[{n:'Cashless',vals:MONTH_CLAIMS.map(x=>Math.round(x*.62)),c:'var(--c1)'},{n:'Reimbursement',vals:MONTH_CLAIMS.map(x=>Math.round(x*.38)),c:'var(--c4)'}])}</div></div>
  <div class="card"><div class="card-h"><h2>Claims by status</h2></div><div class="card-b">${donut([{l:'Approved or paid',v:cat[0],c:'var(--c3)'},{l:'In process',v:cat[1],c:'var(--c1)'},{l:'Needs action',v:cat[2],c:'var(--c4)'},{l:'Rejected',v:cat[3],c:'var(--c5)'}])}</div></div></div>
  <div class="grid g-main"><div class="card"><div class="card-h"><h2>Recent claims</h2>${allowed('claims')?`<button class="btn ghost sm" data-act="go" data-r="claims">View all</button>`:''}</div><div class="card-b flush"><div class="tw"><table class="tbl stack"><thead><tr><th>Claim no.</th><th>Patient</th><th>Hospital</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody>${recent.map(x=>`<tr><td data-l="Claim no." class="nw">${x.ccno}</td><td data-l="Patient">${esc(x.patientName)}</td><td data-l="Hospital" class="mw">${esc(x.hospitalName)}</td><td data-l="Amount" class="r">${inr(x.claimReqAmt)}</td><td data-l="Status">${badge(x.stateDesc)}</td></tr>`).join('')||`<tr><td colspan="5">${emptyBox('file','No claims yet','')}</td></tr>`}</tbody></table></div></div></div>${sideCard}</div>`;
};

/* ===== Policy details ===== */
const roomCache={};
SCREENS.policies=c=>{
  const list=policiesFor();
  c.innerHTML=`${pageHead(lbl(M.policies),'View policy, insured member, insurer and TPA information.',can('policies','export')?`<button class="btn sec" data-act="polExport">${ic('download')} Export list</button>`:'')}
  <div class="card mb16"><div class="card-b row wrap" style="align-items:flex-end">${fld('psel','Select policy',`<select class="sel" id="psel" data-chg="polSel">${opt(list.map(p=>[p.id,polLabel(p)]),'','--All--')}</select>`,{cls:'grow'})}${fld('pq','Search',`<input class="inp" id="pq" data-in="polQ" placeholder="Policy name, number or holder">`,{cls:'grow'})}</div></div><div id="pbody"></div>`;
  loadPolicies();
};
async function loadPolicies(){
  const b=$('#pbody'); if(!b) return; b.innerHTML=`<div class="card">${skel(6)}</div>`;
  try{ await sim(600); }catch(e){ b.innerHTML=`<div class="card">${errBox('polRetry')}</div>`; return; }
  drawPolicies();
}
ACT.polRetry=loadPolicies; CHG.polSel=drawPolicies; INP.polQ=drawPolicies;
function polStatus(p){ return p.active===1&&p.expired===0?badge('Active'):p.expired===1?'<span class="badge draft">Expired</span>':'<span class="badge draft plain">Status unavailable</span>'; }
function drawPolicies(){
  const b=$('#pbody'); if(!b) return; const sel=$('#psel').value, q=($('#pq').value||'').toLowerCase();
  const rows=policiesFor().filter(p=>(!sel||String(p.id)===sel)&&(!q||(p.name+p.no+p.holder).toLowerCase().includes(q)));
  if(!rows.length){ b.innerHTML=`<div class="card">${emptyBox('shield','No policy details found','No policies match your selection.')}</div>`; return; }
  b.innerHTML=rows.map((p,i)=>{
    const mem=(S.role==='insured'||S.role==='emp')?MEMBERS.find(m=>m.currentPolicyId===String(p.id)&&m.relationship==='SELF'&&(S.role==='insured'?m.familyId==='5520101':m.familyId==='4410021')):null;
    const open=rows.length===1||i===0;
    return `<section class="acc" data-pid="${p.id}"><button class="acc-h" data-act="accToggle" aria-expanded="${open}"><div class="kpi-i" style="width:36px;height:36px">${ic('shield')}</div><div class="grow"><div>${esc(p.name)}</div><div class="small muted" style="font-weight:400">${esc(p.no)} · ${dt(p.from)} to ${dt(p.to)}</div></div>${polStatus(p)}${ic('chevd').replace('class="i','class="i chev')}</button>
    <div class="acc-b ${open?'':'hide'}"><div class="card-b">
      <div class="stat-strip mb16"><div><div class="l">Sum insured</div><div class="v">${inr(p.si)}</div></div><div><div class="l">Cumulative bonus</div><div class="v">${inr(p.bonus)}</div></div><div><div class="l">Premium</div><div class="v">${inr(p.premium)}</div></div><div><div class="l">Total lives</div><div class="v">${p.lives.toLocaleString('en-IN')}</div></div></div>
      <div class="grid g2"><div><h3 class="sec-t">${ic('file')} Policy overview</h3><dl class="info" style="grid-template-columns:1fr;margin:0">${infoRow('Policy name',p.name)}${infoRow('Policy holder',p.holder)}${infoRow('Policy number',p.no)}${infoRow('Policy ID',p.id)}${infoRow('Start date',dt(p.from),1)}${infoRow('End date',dt(p.to),1)}${infoRow('Inception date',dt(p.incep),1)}${infoRow('Group name',p.group)}${infoRow('UIN number',p.uin)}${infoRow('Initial lives',p.initial)}</dl></div>
      <div><h3 class="sec-t">${ic('rupee')} Premium and coverage</h3><dl class="info" style="grid-template-columns:1fr;margin:0">${infoRow('Basic premium',inr(p.basic),1)}${infoRow('Premium',inr(p.premium),1)}${infoRow('Policy net premium',inr(p.net),1)}${infoRow('Net premium with tax',inr(p.withTax),1)}${infoRow('Plan opted',p.plan)}${infoRow('Policy type',p.ptype)}${infoRow('Policy year',p.pyear)}${infoRow('Renewal type',p.renew)}</dl>
        <h3 class="sec-t" style="margin-top:16px">${ic('building')} Insurer</h3><dl class="info" style="grid-template-columns:1fr;margin:0">${infoRow('Insurer name',p.insurer)}${infoRow('Insurer code',p.uwId)}${infoRow('Underwriter code',p.uwCode)}</dl></div></div>
      ${mem?`<h3 class="sec-t" style="margin-top:20px">${ic('user')} Insured member</h3><dl class="info" style="margin:0">${infoRow('Insured name',mem.insuredName)}${infoRow('GH card ID',mem.cardId)}${infoRow('Date of birth',dt(mem.dob),1)}${infoRow('Age / gender',mem.age+' / '+mem.gender)}${infoRow('Employee ID',mem.empId)}${infoRow('Relation code',mem.relationCode)}${infoRow('Date of joining',dt(mem.doj),1)}${infoRow('Date of leaving',dt(mem.dol),1)}</dl>`:''}
      <h3 class="sec-t" style="margin-top:20px">${ic('pin')} TPA office</h3><div class="card" style="box-shadow:none;background:var(--surface-2)"><div class="card-b grid g2"><div><b>${TPA.office}</b><div class="muted">${TPA.a1}<br>${TPA.a2}<br>${TPA.city}, State code ${TPA.state} - ${TPA.pin}</div></div><div class="grid" style="gap:6px"><div class="row gap8">${ic('phone')} ${TPA.phone} <span class="muted small">Fax ${TPA.fax}</span></div><div class="row gap8">${ic('mail')} ${TPA.head}</div><div class="row gap8 muted">${ic('mail')} Operations head email: -</div></div></div></div>
      <div style="margin-top:16px"><button class="btn sec" data-act="roomRent" data-id="${p.id}">${ic('hospital')} View room rent eligibility</button></div></div></div></section>`;
  }).join('');
}
ACT.accToggle=t=>{const e=t.getAttribute('aria-expanded')==='true';t.setAttribute('aria-expanded',!e);t.nextElementSibling.classList.toggle('hide',e);};
ACT.polExport=()=>csvModal('Export policies',exportCSV([['no','Policy number'],['name','Policy'],['holder','Holder'],['from','From'],['to','To'],['si','Sum insured']],policiesFor()),policiesFor().length);
ACT.roomRent=async t=>{
  const p=pol(t.dataset.id);
  const ov=modal({title:'Room rent eligibility',sub:esc(p.name),body:skel(3),foot:`<button class="btn sec" data-act="closeModal">Close</button>`});
  const body=$('.md-b',ov);
  const load=async()=>{
    body.innerHTML=skel(3);
    try{ if(!roomCache[p.id]){ await sim(700); roomCache[p.id]=p.room; } const d=roomCache[p.id];
      body.innerHTML=d.length?`<div class="tw"><table class="tbl"><thead><tr><th>ID</th><th>Type</th><th>SI percentage</th><th class="r">SI value</th></tr></thead><tbody>${d.map(x=>`<tr><td>${v(x.id)}</td><td>${v(x.type)}</td><td>${v(x.siPer)}</td><td class="r">${x.siValue==null?'-':inr(x.siValue)}</td></tr>`).join('')}</tbody></table></div><p class="small muted" style="margin:12px 0 0">Values are shown exactly as returned. The meaning of each type code is pending backend confirmation.</p>`:emptyBox('info','No eligibility records','No room rent limits were returned for this policy.');
    }catch(e){ body.innerHTML=`<div class="alert err">${ic('alert')}<div>Could not load room rent eligibility.<div class="mt8"><button class="btn sec sm" id="rrRetry">${ic('refresh')} Retry</button></div></div></div>`; $('#rrRetry',body).onclick=load; }
  }; load();
};

/* ===== E-cards ===== */
const EC={q:{},res:null};
SCREENS.ecards=c=>{
  const pols=policiesFor();
  c.innerHTML=`${pageHead(lbl(M.ecards),'Search and retrieve insured member e-cards.')}
  <form class="card mb16" data-submit="ecSearch" novalidate><div class="card-h"><h2>Search members</h2><span class="chip" id="ecChip" style="visibility:hidden"></span></div><div class="card-b"><div class="filters" style="grid-template-columns:repeat(4,minmax(0,1fr))">
  ${fld('ecp','Policy',`<select class="sel" id="ecp" name="pol">${opt(pols.map(p=>[p.id,polLabel(p)]),'','All policies')}</select>`)}
  ${fld('ecn','Employee name',`<input class="inp" id="ecn" name="n" data-in="ecIn" data-k="n" placeholder="e.g. Karthik Menon" autocomplete="off">`)}
  ${fld('ecpn','Policy number',`<input class="inp" id="ecpn" name="pn" data-in="ecIn" data-k="pn" placeholder="Policy number" autocomplete="off">`)}
  ${fld('ecg','GH card ID',`<input class="inp" id="ecg" name="g" data-in="ecIn" data-k="g" placeholder="e.g. GHNAHYD06639309" autocomplete="off">`)}</div>
  <div class="hint mt8">Use one search criterion at a time. The other two are disabled while one has a value.</div><div class="alert err hide mt8" id="ecerr" role="alert">${ic('alert')}<div>Enter an employee name, policy number or GH card ID.</div></div>
  <div class="fbar"><button type="button" class="btn sec" data-act="ecClear">${ic('x')} Clear</button><button class="btn pri" type="submit" id="ecBtn">${ic('search')} Search</button></div></div></form><div id="ecres"></div>`;
  if(EC.res) drawEc();
};
INP.ecIn=t=>{ const k=t.dataset.k, has=t.value.trim()!==''; ['n','pn','g'].forEach(x=>{ if(x!==k){const e=$(`[data-k="${x}"]`); e.disabled=has; if(has) e.value='';} });
  const chip=$('#ecChip'); chip.style.visibility=has?'visible':'hidden'; chip.textContent='Searching by '+({n:'employee name',pn:'policy number',g:'GH card ID'}[k]); $('#ecerr').classList.add('hide'); };
ACT.ecClear=()=>{ $$('[data-k]').forEach(i=>{i.value='';i.disabled=false;}); $('#ecChip').style.visibility='hidden'; $('#ecres').innerHTML=''; EC.res=null; $('#ecerr').classList.add('hide'); };
SUB.ecSearch=async f=>{
  const q={pol:f.pol.value,n:f.n.value.trim(),pn:f.pn.value.trim(),g:f.g.value.trim()};
  if(!q.n&&!q.pn&&!q.g){ $('#ecerr').classList.remove('hide'); return; }
  const b=$('#ecBtn'); b.classList.add('busy'); $('#ecres').innerHTML=`<div class="card">${skel(6)}</div>`;
  try{ await sim(700); }catch(e){ b.classList.remove('busy'); $('#ecres').innerHTML=`<div class="card">${errBox('ecRetry')}</div>`; EC.q=q; return; }
  b.classList.remove('busy'); EC.q=q;
  const ids=membersFor(); EC.res=ids.filter(m=>(!q.pol||m.currentPolicyId===q.pol)&&(!q.n||m.insuredName.includes(q.n.toUpperCase()))&&(!q.pn||m.policyNo.toLowerCase().includes(q.pn.toLowerCase()))&&(!q.g||m.cardId.toLowerCase().includes(q.g.toLowerCase())));
  drawEc();
};
ACT.ecRetry=()=>{ const f=$('[data-submit="ecSearch"]'); f&&f.requestSubmit(); };
function drawEc(){
  const q=EC.q, crit=q.n?'Employee name = '+q.n:q.pn?'Policy number = '+q.pn:'GH card ID = '+q.g;
  $('#ecres').innerHTML=`<div class="card"><div class="card-h"><h2>${EC.res.length} record${EC.res.length===1?'':'s'} found</h2><span class="chip">${esc(crit)}</span></div><div id="ect" class="card-b flush"></div></div>`;
  mountTable('#ect',{id:'ec',rows:EC.res,cols:[
    {k:'n',l:'S.No.',sort:false,f:(r,i)=>i+1},
    {k:'insuredName',l:'Insured name',cls:'mw'},{k:'cardId',l:'GH card ID',cls:'nw',f:r=>`<b>${r.cardId}</b>`},
    {k:'relationship',l:'Relationship',f:r=>`<span class="badge ${r.relationship==='SELF'?'info':'draft'} plain">${r.relationship}</span>`},
    {k:'age',l:'Age',r:1,s:r=>+r.age},{k:'gender',l:'Gender'},{k:'dob',l:'Date of birth',cls:'nw',f:r=>dt(r.dob)},{k:'empId',l:'Employee ID'},{k:'familyId',l:'Family ID'},
    {k:'policyHolderName',l:'Policy holder',cls:'mw'},{k:'policyNo',l:'Policy number',cls:'nw'},{k:'policyFrom',l:'Policy period',cls:'nw',f:r=>dt(r.policyFrom)+' to '+dt(r.policyTo)}],
    actions:r=>`<button class="btn sec sm" data-act="ecView" data-id="${r.cardId}">${ic('users')} View</button><button class="btn pri sm" data-act="dl" data-l="E-card ${r.cardId}" aria-label="Download e-card ${r.cardId}">${ic('download')} Download</button>`});
}
const famCache={};
ACT.ecView=async t=>{
  const m=MEMBERS.find(x=>x.cardId===t.dataset.id);
  const ov=modal({drawer:1,size:'wide',title:'Family members',sub:`${esc(m.insuredName)} · ${m.cardId}`,body:skel(4),foot:`<button class="btn sec" data-act="closeModal">Close</button>`}); const body=$('.md-b',ov);
  const load=async()=>{ body.innerHTML=skel(4);
    try{ if(!famCache[m.familyId+m.currentPolicyId]){await sim(650);famCache[m.familyId+m.currentPolicyId]=MEMBERS.filter(x=>x.familyId===m.familyId&&x.currentPolicyId===m.currentPolicyId);} const fam=famCache[m.familyId+m.currentPolicyId];
      body.innerHTML=fam.length?`<div class="small muted mb16">${fam.length} member${fam.length>1?'s':''} on policy ${esc(m.policyNo)}</div><div class="grid">${fam.map(x=>`<div class="card" style="box-shadow:none"><div class="card-b row wrap"><div class="avatar" style="background:var(--surface-3);color:var(--text)">${initials(x.insuredName)}</div><div class="grow"><div class="row gap8 wrap"><b>${esc(x.insuredName)}</b><span class="badge ${x.relationship==='SELF'?'info':'draft'} plain">${x.relationship}</span></div><div class="small muted">${x.cardId} · ${x.age} yrs · ${x.gender==='M'?'Male':'Female'} · Born ${dt(x.dob)}</div><div class="small muted">${dt(x.policyFrom)} to ${dt(x.policyTo)}</div></div><button class="btn pri sm" data-act="dl" data-l="E-card ${x.cardId}">${ic('download')} Download e-card</button></div></div>`).join('')}</div>`:emptyBox('users','No family members','No members were returned for this card.');
    }catch(e){ body.innerHTML=`<div class="alert err">${ic('alert')}<div>Could not load family members.<div class="mt8"><button class="btn sec sm" id="famRetry">${ic('refresh')} Retry</button></div></div></div>`; $('#famRetry',body).onclick=load; } };
  load();
};

/* ===== Claims: search, list, details ===== */
const CQ={v:{},searched:false};
SCREENS.claims=c=>{
  const pols=policiesFor(), v=CQ.v;
  c.innerHTML=`${pageHead(lbl(M.claims),'Search claims across your policies and open the full claim record.')}
  <form class="card mb16" data-submit="claimSearch" novalidate><div class="card-h"><h2>Search claims</h2><button type="button" class="btn ghost sm" data-act="cqMore" id="cqMoreB">${ic('sliders')} More filters</button></div><div class="card-b">
  <div class="filters">${fld('cqp','Policy',`<select class="sel" id="cqp" name="pol">${opt(pols.map(p=>[p.id,polLabel(p)]),v.pol,'All policies')}</select>`)}
  ${fld('cqn','Employee name',`<input class="inp" id="cqn" name="n" value="${esc(v.n||'')}" placeholder="Employee or patient name">`)}
  ${fld('cqc','Claim ID',`<input class="inp" id="cqc" name="id" inputmode="numeric" value="${esc(v.id||'')}" placeholder="e.g. 2867436">`)}
  ${fld('cqs','Claim status',`<select class="sel" id="cqs" name="st">${opt(CLAIM_STATUSES,v.st,'All statuses')}</select>`)}</div>
  <div class="filters hide mt16" id="cqAdv">${fld('cqpn','Policy number',`<input class="inp" id="cqpn" name="pn" value="${esc(v.pn||'')}" placeholder="Policy number">`)}
  ${fld('cqt','Claim type',`<select class="sel" id="cqt" name="ty">${opt(['CASHLESS','REIMBURSEMENT'],v.ty,'All types')}</select>`)}
  ${fld('cqg','GH TSID',`<input class="inp" id="cqg" name="g" value="${esc(v.g||'')}" placeholder="GH card ID">`)}</div>
  <div class="fbar"><button type="button" class="btn sec" data-act="cqReset">${ic('x')} Reset</button><button class="btn pri" type="submit" id="cqBtn">${ic('search')} Search</button></div></div></form><div id="cqres"></div>`;
  if(CQ.searched) runClaims(false);
};
ACT.cqMore=()=>{$('#cqAdv').classList.toggle('hide');};
ACT.cqReset=()=>{CQ.v={};CQ.searched=false;SCREENS.claims($('#content'));};
SUB.claimSearch=f=>{ const id=f.id.value.trim(); if(id&&!/^\d+$/.test(id)){ $('#cqc-e').textContent='Claim ID must be a number.'; f.id.classList.add('bad'); return; } $('#cqc-e').textContent=''; f.id.classList.remove('bad');
  CQ.v={pol:f.pol.value,n:f.n.value.trim(),id,st:f.st.value,pn:f.pn.value.trim(),ty:f.ty.value,g:f.g.value.trim()}; CQ.searched=true; runClaims(true); };
ACT.cqRetry=()=>runClaims(true);
async function runClaims(anim){
  const r=$('#cqres'), q=CQ.v; if(!r) return; if(anim){ r.innerHTML=`<div class="card">${skel(6)}</div>`; $('#cqBtn')?.classList.add('busy'); try{await sim(700);}catch(e){r.innerHTML=`<div class="card">${errBox('cqRetry')}</div>`;$('#cqBtn')?.classList.remove('busy');return;} $('#cqBtn')?.classList.remove('busy'); }
  const rows=claimsFor().filter(c=>(!q.pol||String(c.pid)===q.pol)&&(!q.n||(c.selfName+c.patientName).includes(q.n.toUpperCase()))&&(!q.id||c.ccn===q.id)&&(!q.st||c.stateDesc===q.st)&&(!q.pn||c.policyNo.toLowerCase().includes(q.pn.toLowerCase()))&&(!q.ty||c.claimType===q.ty)&&(!q.g||(c.patientCardId+c.selfCardId).toLowerCase().includes(q.g.toLowerCase())));
  const chips=[['Policy',q.pol&&pol(q.pol)?.name],['Name',q.n],['Claim ID',q.id],['Status',q.st],['Policy no.',q.pn],['Type',q.ty],['GH TSID',q.g]].filter(x=>x[1]);
  r.innerHTML=`<div class="card"><div class="card-h"><h2>${rows.length} claim${rows.length===1?'':'s'} found</h2><div class="row wrap gap8">${chips.map(x=>`<span class="chip">${x[0]}: ${esc(x[1])}</span>`).join('')}${can('claims','export')?`<button class="btn sec sm" data-act="cqExport">${ic('download')} Export</button>`:''}</div></div><div id="cqt2" class="card-b flush"></div></div>`;
  CQ.rows=rows;
  mountTable('#cqt2',{id:'cq',rows,empty:emptyBox('file','No claims found','No claims match these filters. Adjust them and search again.'),cols:[
    {k:'ccn',l:'Claim ID',cls:'nw'},{k:'ccno',l:'Claim number',cls:'nw'},{k:'claimType',l:'Type',f:r=>`<span class="badge draft plain">${r.claimType}</span>`},
    {k:'selfName',l:'Employee',cls:'mw'},{k:'patientName',l:'Patient',cls:'mw'},{k:'relation',l:'Relation'},{k:'patientCardId',l:'GH card ID',cls:'nw'},
    {k:'hospitalName',l:'Hospital',cls:'mw'},{k:'hosCityName',l:'City'},{k:'hospFrom',l:'Admission',cls:'nw',f:r=>dt(r.hospFrom)+' to '+dt(r.hospTo)},
    {k:'claimReqAmt',l:'Claim amount',r:1},{k:'stateDesc',l:'Status',f:r=>badge(r.stateDesc)}].map(c=>c.k==='claimReqAmt'?{...c,f:r=>inr(r.claimReqAmt)}:c),
    actions:r=>`<button class="btn sec sm" data-act="viewClaim" data-id="${r.ccn}">${ic('eye')} View details</button>`});
}
ACT.cqExport=()=>csvModal('Export claims',exportCSV([['ccn','Claim ID'],['ccno','Claim number'],['claimType','Type'],['patientName','Patient'],['hospitalName','Hospital'],['claimReqAmt','Amount'],['stateDesc','Status']],CQ.rows),CQ.rows.length);
ACT.viewClaim=t=>go('claim',{claim:t.dataset.id});

/* ---- claim details ---- */
const CD={sec:{}};
function claimDetail(c){
  const m=MEMBERS.find(x=>x.cardId===c.patientCardId)||{}, s=MEMBERS.find(x=>x.cardId===c.selfCardId)||{}, p=pol(c.pid);
  const w=[.25,.15,.12,.18,.20,.10], rec=c.authAmt? c.authAmt/c.claimReqAmt:.88;
  const heads=HEADS.map((h,i)=>{const rq=Math.round(c.claimReqAmt*w[i]), rc=Math.round(rq*(i===5?1.1:rec)); return {headName:h,id:13+i,rq,rc,ded:rc-rq,paid:c.stateDesc==='Settled'?rc:0};});
  return {...c,policy:p,patient:m,self:s,age:m.age,heads,intim:c.createdDate+'T18:07:02'};
}
SCREENS.claim=async c=>{
  const cl=CLAIMS.find(x=>x.ccn===S.claimId); if(!cl){ c.innerHTML=emptyBox('alert','Claim not found','This claim is invalid or you do not have access to it.',`<button class="btn pri" data-act="go" data-r="claims">Back to claims</button>`); return; }
  c.innerHTML=`<div class="row mb16"><button class="btn sec sm" data-act="go" data-r="claims">${ic('back')} Back to claims</button></div><div class="card">${skel(8)}</div>`;
  const draw=async()=>{
    try{ await sim(700); }catch(e){ c.innerHTML=`<div class="card">${errBox('cdRetry')}</div>`; return; }
    const d=claimDetail(cl), tot=d.heads.reduce((a,h)=>({rq:a.rq+h.rq,rc:a.rc+h.rc,ded:a.ded+h.ded,paid:a.paid+h.paid}),{rq:0,rc:0,ded:0,paid:0});
    const section=(k,title,icn,sub)=>`<section class="acc" id="sec-${k}"><div class="acc-h" style="cursor:default">${ic(icn,'l')}<div class="grow">${title}<div class="small muted" style="font-weight:400">${sub}</div></div><button class="btn sec sm" data-act="secView" data-k="${k}" id="secb-${k}">View</button></div><div class="acc-b hide" id="secbody-${k}"></div></section>`;
    c.innerHTML=`<div class="row mb16 wrap"><button class="btn sec sm" data-act="go" data-r="claims">${ic('back')} Back to claims</button></div>
    <div class="ph"><div><h1>Claim details for CCN no. ${d.ccno}</h1><p>${pol(d.pid)?esc(pol(d.pid).name)+' · '+esc(d.policyNo):''}</p></div><div>${badge(d.stateDesc)}</div></div>
    <div class="card mb16"><div class="card-b">${stepper(d.stateDesc)}<div class="small ${needsAct(d.stateDesc)?'':'muted'}" style="text-align:center;${needsAct(d.stateDesc)?'color:var(--warn);font-weight:600':''}">${stText(d.stateDesc)}</div></div></div>
    <div class="grid g4 mb16"><div class="card kpi"><div class="kpi-i">${ic('rupee','l')}</div><div><div class="kpi-l">Amount requested</div><div class="kpi-v">${inr(d.claimReqAmt)}</div></div></div><div class="card kpi"><div class="kpi-i ok">${ic('check','l')}</div><div><div class="kpi-l">Amount authorised</div><div class="kpi-v">${inr(d.authAmt)}</div></div></div><div class="card kpi"><div class="kpi-i warn">${ic('rupee','l')}</div><div><div class="kpi-l">Co-pay amount</div><div class="kpi-v">${inr(0)}</div></div></div><div class="card kpi"><div class="kpi-i">${ic('clock','l')}</div><div><div class="kpi-l">Claim intimated</div><div class="kpi-v" style="font-size:18px">${dt(d.intim)}</div></div></div></div>
    <div class="grid g2 mb16"><div class="card"><div class="card-h"><h2>Claim overview</h2></div><div class="card-b"><dl class="info" style="grid-template-columns:1fr;margin:0">${infoRow('Claim ID',d.ccn)}${infoRow('Claim number',d.ccno)}${infoRow('Claim type',d.claimType)}${infoRow('Status',badge(d.stateDesc),1)}${infoRow('Disease',d.disease)}${infoRow('Hospital',d.hospitalName+', '+d.hosCityName)}${infoRow('Admission',dt(d.hospFrom),1)}${infoRow('Discharge',dt(d.hospTo),1)}</dl></div></div>
    <div class="card"><div class="card-h"><h2>Policy information</h2></div><div class="card-b"><dl class="info" style="grid-template-columns:1fr;margin:0">${infoRow('Policy ID',d.pid)}${infoRow('Policy number',d.policyNo)}${infoRow('Policy holder',d.policyHolderName)}${infoRow('Insurer',d.policy.insurer)}</dl></div></div>
    <div class="card"><div class="card-h"><h2>Patient information</h2></div><div class="card-b"><dl class="info" style="grid-template-columns:1fr;margin:0">${infoRow('Patient name',d.patientName)}${infoRow('Patient GH card ID',d.patientCardId)}${infoRow('Date of birth',dt(d.patient.dob),1)}${infoRow('Age',d.age)}${infoRow('Relationship with insured',d.relation)}${infoRow('Employee ID',d.self.empId)}</dl></div></div>
    <div class="card"><div class="card-h"><h2>Insured person</h2></div><div class="card-b"><dl class="info" style="grid-template-columns:1fr;margin:0">${infoRow('Insured name',d.selfName)}${infoRow('Insured GH card ID',d.selfCardId)}${infoRow('Insured ID',d.self.ipid)}</dl></div></div></div>
    <div class="card mb16"><div class="card-h"><h2>Deduction remarks and expense breakdown</h2></div><div class="tw"><table class="tbl stack"><thead><tr><th>Sub-head ID</th><th>Expense head</th><th class="r">Amount requested</th><th class="r">Amount recommended</th><th class="r">Amount deducted</th><th class="r">Amount paid</th></tr></thead><tbody>${d.heads.map(h=>`<tr><td data-l="Sub-head ID">${h.id}</td><td data-l="Expense head">${h.headName}</td><td class="r" data-l="Requested">${inr(h.rq)}</td><td class="r" data-l="Recommended">${inr(h.rc)}</td><td class="r" data-l="Deducted" style="color:${h.ded<0?'var(--err)':'inherit'}">${inr(h.ded)}</td><td class="r" data-l="Paid">${inr(h.paid)}</td></tr>`).join('')}<tr style="background:var(--surface-3);font-weight:700"><td data-l=""></td><td data-l="">Calculated total <span class="badge draft plain" title="Summed in the interface, not returned by the server">UI total</span></td><td class="r" data-l="Requested">${inr(tot.rq)}</td><td class="r" data-l="Recommended">${inr(tot.rc)}</td><td class="r" data-l="Deducted">${inr(tot.ded)}</td><td class="r" data-l="Paid">${inr(tot.paid)}</td></tr></tbody></table></div></div>
    ${section('docs','Claim documents','file','Load documents attached to this claim')}${section('letters','Claim letters','mail','Authorisation, query and settlement letters')}${section('comm','Communication (SMS / Email)','send','Messages sent to the member and hospital')}`;
  };
  CD.redraw=draw; draw();
};
ACT.cdRetry=()=>CD.redraw&&CD.redraw();
const docsFor=id=>[['DISCHARGE SUMMARY','Discharge_summary.pdf','5','0'],['AUTHORISATION REQUEST','Authorisation_request.pdf','36','1'],['FINAL BILL','Final_bill.pdf','12','1'],['ID PROOF','Id_proof.pdf','2','0']].map((x,i)=>({docid:String(860100+i+ +id%90),doctype:x[0],filename:`${id}_${x[1]}`,srcdoc:x[2],ftp:x[3]}));
const lettersFor=cl=>{const q=['Query Raised','Deficiency'].includes(cl.stateDesc);return [...(q?[['QUERY','QUERY LETTER TO HOSPITAL IN AUTHORIZATION','5']]:[]),['AUTH','AUTHORIZATION LETTER TO HOSPITAL','2'],...(cl.stateDesc==='Settled'?[['SETTLE','SETTLEMENT ADVICE TO MEMBER','9']]:[])].map((x,i)=>({category:x[0],type:x[1],letterType:x[2],ccno:cl.ccno,ghplID:cl.patientCardId,policyNO:cl.policyNo,moduleLetterId:String(6534700+i*811+ +cl.ccn%500)}));};
const commFor=cl=>{ if(+cl.ccn%3===0) return {sms:[],email:[],smsMsg:'No DATA FOUND',emailMsg:'No DATA FOUND'};
  return {sms:[{to:'98XXXXX223',msg:`Claim ${cl.ccno}: status updated to ${cl.stateDesc}.`,at:'2026-12-02 10:14',st:'Delivered'},{to:'98XXXXX223',msg:`Claim ${cl.ccno} received by Good Health TPA.`,at:'2026-11-30 16:02',st:'Delivered'}],email:[{to:'member@example.org',sub:'Claim status update',msg:`Your claim ${cl.ccno} is now ${cl.stateDesc}.`,at:'2026-12-02 10:14',st:'Sent'}],smsMsg:'',emailMsg:''}; };
ACT.secView=async t=>{
  const k=t.dataset.k, cl=CLAIMS.find(x=>x.ccn===S.claimId), body=$('#secbody-'+k), key=S.claimId+k; body.classList.remove('hide');
  const render=()=>{ const d=CD.sec[key];
    if(k==='docs') body.innerHTML=d.length?`<div class="tfoot" style="border:0;padding-bottom:0"><span>${d.length} documents</span></div><div class="tw"><table class="tbl stack"><thead><tr><th>Document ID</th><th>Document type</th><th>File name</th><th>Source doc</th><th>FTP flag</th><th class="r">Action</th></tr></thead><tbody>${d.map(x=>`<tr><td data-l="Document ID">${x.docid}</td><td data-l="Type"><b>${x.doctype}</b></td><td data-l="File" class="mw muted">${esc(x.filename)}</td><td data-l="Source">${x.srcdoc}</td><td data-l="FTP">${x.ftp}</td><td class="act-c"><div class="act"><button class="btn sec sm" data-act="dl" data-l="${esc(x.doctype)}">${ic('download')} Download</button></div></td></tr>`).join('')}</tbody></table></div>`:emptyBox('file','No claim documents available','');
    if(k==='letters') body.innerHTML=d.length?`<div class="tfoot" style="border:0;padding-bottom:0"><span>${d.length} letters</span></div><div class="tw"><table class="tbl stack"><thead><tr><th>Category</th><th>Letter type</th><th>Type ID</th><th>Claim number</th><th>GH card ID</th><th>Module letter ID</th><th class="r">Action</th></tr></thead><tbody>${d.map(x=>`<tr><td data-l="Category"><span class="badge ${x.category==='AUTH'?'ok':x.category==='QUERY'?'warn':'info'} plain">${x.category}</span></td><td data-l="Type" class="mw">${x.type}</td><td data-l="Type ID">${x.letterType}</td><td data-l="Claim no.">${x.ccno}</td><td data-l="GH card">${x.ghplID}</td><td data-l="Letter ID">${x.moduleLetterId}</td><td class="act-c"><div class="act"><button class="btn sec sm" data-act="dl" data-l="${esc(x.type)}">${ic('download')} View</button></div></td></tr>`).join('')}</tbody></table></div>`:emptyBox('mail','No claim letters available','');
    if(k==='comm'){ const tab=CD.tab||'sms';
      const list=(arr,msg)=>arr.length?`<div class="tw"><table class="tbl stack"><thead><tr><th>Recipient</th>${arr[0].sub?'<th>Subject</th>':''}<th>Message</th><th>Date and time</th><th>Status</th></tr></thead><tbody>${arr.map(x=>`<tr><td data-l="Recipient">${x.to}</td>${x.sub?`<td data-l="Subject">${x.sub}</td>`:''}<td data-l="Message" class="mw">${esc(x.msg)}</td><td data-l="Date" class="nw">${x.at}</td><td data-l="Status">${badge(x.st==='Delivered'?'Approved':'Claim Received').replace(/>(Approved|Claim Received)</,`>${x.st}<`)}</td></tr>`).join('')}</tbody></table></div>`:emptyBox('mail',msg,'');
      body.innerHTML=`<div class="tabs" role="tablist"><button role="tab" aria-selected="${tab==='sms'}" data-act="commTab" data-t="sms">SMS (${d.sms.length})</button><button role="tab" aria-selected="${tab==='email'}" data-act="commTab" data-t="email">Email (${d.email.length})</button></div>${tab==='sms'?list(d.sms,d.smsMsg):list(d.email,d.emailMsg)}<div class="small muted" style="padding:10px 16px">Record fields are shown for design only. They will follow the API response once it is confirmed.</div>`; } };
  const load=async()=>{ body.innerHTML=skel(3); t.classList.add('busy');
    try{ await sim(800); CD.sec[key]=k==='docs'?docsFor(cl.ccn):k==='letters'?lettersFor(cl):commFor(cl); t.classList.remove('busy'); t.innerHTML=`${ic('refresh')} Refresh`; render(); }
    catch(e){ t.classList.remove('busy'); body.innerHTML=`<div class="alert err" style="margin:16px">${ic('alert')}<div>Could not load this section. The rest of the claim is unaffected.<div class="mt8"><button class="btn sec sm" id="secRetry">${ic('refresh')} Retry</button></div></div></div>`; $('#secRetry',body).onclick=load; } };
  if(CD.sec[key]&&t.textContent.trim()==='View'){ t.innerHTML=`${ic('refresh')} Refresh`; render(); return; }
  load();
};
ACT.commTab=t=>{CD.tab=t.dataset.t;const b=$('#secbody-comm');const btn=$('#secb-comm');const k=S.claimId+'comm';if(CD.sec[k]){ const prev=btn.textContent; btn.textContent='View'; ACT.secView(btn); btn.innerHTML=`${ic('refresh')} Refresh`; }};
