'use strict';
/* ===== v2: role-specific home screens and member-friendly inner screens (fictional data) ===== */
const TODAY=new Date('2026-12-10T00:00:00');
const daysTo=d=>Math.round((new Date(d+'T00:00:00')-TODAY)/864e5);
const first=()=>esc(S.user.name.replace(/^Dr\.?\s+/,'').split(' ')[0]);
const lstInit=id=>{const L=LISTS[id]; if(!LST[id]) LST[id]={rows:L.rows.map(r=>Object.fromEntries(L.cols.map((col,i)=>[col[0],r[i]]))),q:'',st:''}; return LST[id];};
const goBtn=(r,t,cls='btn sec sm',x='')=>allowed(r)?`<button class="${cls}" data-act="go" data-r="${r}" ${x}>${t}</button>`:'';
const spark=(vals,w=220,h=56)=>{const mx=Math.max(...vals),mn=Math.min(...vals),st=w/(vals.length-1);const pts=vals.map((v,i)=>[i*st,h-6-(v-mn)/((mx-mn)||1)*(h-14)]);const d=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Trend line"><defs><linearGradient id="spg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--c1)" stop-opacity=".25"/><stop offset="1" stop-color="var(--c1)" stop-opacity="0"/></linearGradient></defs><path d="${d} L${w} ${h} L0 ${h}Z" fill="url(#spg)"/><path d="${d}" fill="none" stroke="var(--c1)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="4" fill="var(--c1)"/></svg>`;};
const ringSvg=(pct,txt,sub,size=120)=>{const r=size/2-10,c=2*Math.PI*r;return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(txt+' '+sub)}"><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="12"/><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--c1)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c*pct} ${c}" transform="rotate(-90 ${size/2} ${size/2})"/><text x="50%" y="48%" text-anchor="middle" class="ring-t" font-size="24" fill="var(--text)">${txt}</text><text x="50%" y="64%" text-anchor="middle" font-size="11" fill="var(--text-2)">${sub}</text></svg>`;};
/* claim tracker */
const STEPS=['Intimated','Documents checked','Approved','Payment'];
function stepIdx(st){return {'Claim Received':0,'Under Process':1,'Query Raised':1,'Deficiency':1,'Approved':2,'Payment Initiated':3,'Settled':4,'Rejected':1}[st]??0;}
function stepper(st){const i=stepIdx(st),bad=['Query Raised','Deficiency'].includes(st),rej=st==='Rejected';
  return `<div class="stepper" role="list" aria-label="Claim progress">${STEPS.map((l,k)=>{const cls=k<i?'done':k===i?(rej?'rej':bad?'bad':'now'):'';return `<div class="step ${cls}" role="listitem"><i>${k<i?'✓':rej&&k===i?'✕':bad&&k===i?'!':k+1}</i>${l==='Documents checked'&&rej?'Reviewed':l}</div>`;}).join('')}</div>`;}
const stText=st=>({'Claim Received':'We have received your claim.','Under Process':'Being reviewed by our claims team.','Query Raised':'We need a clarification from you.','Deficiency':'Some documents are missing.','Approved':'Approved. Payment will start soon.','Payment Initiated':'Payment is on its way.','Settled':'Paid and closed.','Rejected':'Not payable under policy terms.'}[st]||st);
const needsAct=st=>['Query Raised','Deficiency'].includes(st);
function claimCard(x,{full}={}){
  return `<div class="card" style="padding:18px"><div class="row" style="align-items:flex-start;gap:12px"><div class="grow"><div style="font-weight:700">${esc(x.patientName.toLowerCase().replace(/\b\w/g,m=>m.toUpperCase()))} <span class="small muted" style="font-weight:400">· ${esc(x.disease)}</span></div><div class="small muted">${esc(x.hospitalName)} · ${dt(x.hospFrom)}</div></div>${badge(x.stateDesc)}</div>
  <div style="margin:14px 0 6px">${stepper(x.stateDesc)}</div>
  <div class="row wrap" style="justify-content:space-between;gap:8px;margin-top:8px"><div class="small ${needsAct(x.stateDesc)?'':'muted'}" style="${needsAct(x.stateDesc)?'color:var(--warn);font-weight:600':''}">${stText(x.stateDesc)}</div><div class="row" style="gap:12px"><span class="small muted">Claimed <b style="color:var(--text)">${inr(x.claimReqAmt)}</b>${x.authAmt?` · Approved <b style="color:var(--ok)">${inr(x.authAmt)}</b>`:''}</span><button class="btn ${needsAct(x.stateDesc)?'pri':'sec'} sm" data-act="viewClaim" data-id="${x.ccn}">${needsAct(x.stateDesc)?'Fix now':'Details'}</button></div></div></div>`;
}
function mini(m,i){return `<div class="mcard"><div class="cm"><div><small>Health card</small><div style="font-weight:700;font-size:16px;margin-top:2px">${esc(m.insuredName.toLowerCase().replace(/\b\w/g,x=>x.toUpperCase()))}</div></div><span class="pill-w">${esc(m.relationship==='SELF'?'Self':m.relationship.charAt(0)+m.relationship.slice(1).toLowerCase())}</span></div><div class="cn">${m.cardId}</div><div class="cm" style="margin-top:12px"><small>Valid till ${dt(m.policyTo||m.dol)}</small><button class="btn sm white" data-act="dl" data-l="E-card ${m.cardId}">${ic('download')} Download</button></div></div>`;}
const qaGrid=l=>`<div class="qa">${l.filter(q=>allowed(q[0])).map(q=>`<button data-act="go" data-r="${q[0]}"><span class="qi">${ic(q[2],'l')}</span>${q[1]}</button>`).join('')}</div>`;
const greetHead=(sub,right)=>`<div class="ph greet"><div><h1>${greet()}, ${first()} 👋</h1><p>${sub}</p></div>${right?`<div class="quick">${right}</div>`:''}</div>`;
const tile=(l,v,s,icn,acc)=>`<div class="tile ${acc?'accent':''}"><div class="l">${ic(icn)} ${l}</div><div class="v">${typeof v==='number'?v.toLocaleString('en-IN'):v}</div><div class="s">${s||''}</div></div>`;

/* ---------- member-style home (insured + employee) ---------- */
function memberHome(c){
  const emp=S.role==='emp';
  const cl=claimsFor().slice().sort((a,b)=>b.hospFrom.localeCompare(a.hospFrom));
  const pols=policiesFor().filter(p=>p.active===1);
  const total=pols.reduce((s,p)=>s+p.si+(p.bonus||0),0);
  const used=cl.filter(x=>x.pid&&pols.some(p=>p.id===x.pid)).reduce((s,x)=>s+(x.authAmt||0),0);
  const mem=membersFor().filter(m=>pols.some(p=>String(p.id)===m.currentPolicyId));
  const base=pols[0];
  const open=cl.filter(x=>!['Settled','Rejected'].includes(x.stateDesc));
  const act=cl.find(x=>needsAct(x.stateDesc));
  const rd=daysTo(base.to);
  const pct=Math.min(1,used/total);
  c.innerHTML=`${greetHead(emp?`Covered through ${esc(S.user.org)}`:'Here is your health cover at a glance.')}
  ${act?`<div class="alertbar mb16">${ic('alert','l')}<div class="grow"><b>Action needed on a claim.</b> ${esc(act.patientName.toLowerCase().replace(/\b\w/g,m=>m.toUpperCase()))}'s claim for ${esc(act.disease.toLowerCase())} is waiting for ${act.stateDesc==='Deficiency'?'documents':'your reply'}.</div><button class="btn sm white" data-act="viewClaim" data-id="${act.ccn}">Fix now</button></div>`:''}
  <div class="page2"><div class="stack-y">
    <div class="hero"><div class="row wrap" style="justify-content:space-between"><span class="pill-w">${ic('shield')} ${emp?'Group cover':'Family floater'} · Active</span><span class="pill-w">${rd>0?`Renews in ${rd} days`:'Expired'}</span></div>
      <div style="margin-top:18px" class="muted">Cover remaining</div><div class="hero-n">${inr(total-used)}</div>
      <div class="meter" style="margin-top:14px" role="progressbar" aria-valuenow="${Math.round(pct*100)}" aria-valuemin="0" aria-valuemax="100" aria-label="Cover used"><i style="width:${Math.max(2,pct*100)}%"></i></div>
      <div class="hstats"><div><b>${inr(used)}</b><span>Used so far</span></div><div><b>${inr(total)}</b><span>Total cover${emp&&pols.length>1?' (incl. top-up)':''}</span></div><div><b>${mem.length}</b><span>Members covered</span></div></div></div>
    ${qaGrid([['ecards','E-cards','card'],['intimate','Raise a claim','plus'],['hospitals','Find hospital','hospital'],['support','Get help','help']])}
    <div class="card"><div class="card-h"><h2>Your claims</h2>${goBtn('claims','See all','btn ghost sm')}</div><div class="card-b">${open.length?`<div style="display:grid;gap:14px">${open.slice(0,2).map(x=>claimCard(x)).join('')}</div>`:emptyBox('check','No open claims','Everything is settled. Stay healthy!')}</div></div>
  </div><div class="stack-y">
    <div class="card"><div class="card-h"><h2>Your e-cards</h2>${goBtn('ecards','All','btn ghost sm')}</div><div class="card-b" style="display:grid;gap:12px">${mem.slice(0,3).map(mini).join('')}</div></div>
    ${emp?`<div class="card"><div class="card-b"><div class="row"><div class="kpi-i">${ic('building')}</div><div class="grow"><b>HR desk</b><div class="small muted">Sneha Iyer · Meridian Software</div></div></div><div class="row mt16" style="gap:8px"><button class="btn sec sm grow" data-act="toast2" data-t="Calling HR desk">${ic('phone')} Call</button><button class="btn sec sm grow" data-act="toast2" data-t="Opening email to HR">${ic('mail')} Email</button></div></div></div>`
    :`<div class="card"><div class="card-b"><div class="row"><div class="kpi-i">${ic('refresh')}</div><div class="grow"><b>Renewal on ${dt(base.to)}</b><div class="small muted">${rd} days to go. Your agent will help you renew.</div></div></div><div class="meter dk mt16"><i style="width:${Math.max(4,100-rd/3.65)}%"></i></div></div></div>`}
    <div class="card" style="background:var(--grad-soft)"><div class="card-b"><div class="row"><div class="kpi-i" style="background:var(--surface)">${ic('hospital')}</div><div class="grow"><b>Cashless at 7,400+ hospitals</b><div class="small muted">Show your e-card at the desk. No upfront payment.</div></div></div>${goBtn('hospitals','Find a hospital near you','btn pri sm','style="margin-top:14px"')}</div></div>
  </div></div>`;
}
ACT.toast2=t=>toast('info',t.dataset.t,'This is a prototype action.');

/* ---------- agent ---------- */
function agentHome(c){
  const L=lstInit('customers'), due=L.rows.filter(r=>r.status==='Renewal due'), cl=claimsFor().filter(x=>needsAct(x.stateDesc)||x.stateDesc==='Under Process');
  c.innerHTML=`${greetHead('Your book, renewals and claims that need a nudge.',goBtn('customers','Add customer','btn pri','data-act="go" data-r="customers"'))}
  <div class="page2"><div class="stack-y">
    <div class="hero"><span class="pill-w">${ic('trend')} December target</span><div class="hero-n" style="margin-top:14px">14 <span style="font-size:18px;font-weight:600;opacity:.85">of 20 policies</span></div><div class="meter" style="margin-top:12px"><i style="width:70%"></i></div>
      <div class="hstats"><div><b>6 more</b><span>to hit your target</span></div><div><b>${inr(18240000)}</b><span>Premium book</span></div><div><b>128</b><span>Policies serviced</span></div></div></div>
    <div class="card"><div class="card-h"><h2>Renewals due soon</h2><span class="badge warn">${due.length} due</span></div><div class="card-b">${due.map(r=>`<div class="act-row"><div class="avatar">${initials(r.name)}</div><div class="grow"><b>${esc(r.name)}</b><div class="small muted">${inr(r.prem)} premium · due ${dt(r.renew)}</div></div><span class="sla ${daysTo(r.renew)<30?'hot':'mid'}">${daysTo(r.renew)} days</span><button class="btn sec sm" data-act="toast2" data-t="Calling ${esc(r.name)}">${ic('phone')}</button><button class="btn pri sm" data-act="toast2" data-t="Reminder sent to ${esc(r.name)}">${ic('send')} Remind</button></div>`).join('')||emptyBox('check','Nothing due','')}</div></div>
    <div class="card"><div class="card-h"><h2>Customer claims to watch</h2>${goBtn('claims','All claims','btn ghost sm')}</div><div class="card-b">${cl.slice(0,3).map(x=>`<div class="act-row"><div class="grow"><b>${esc(x.patientName.toLowerCase().replace(/\b\w/g,m=>m.toUpperCase()))}</b><div class="small muted">${esc(x.disease)} · ${inr(x.claimReqAmt)}</div></div>${badge(x.stateDesc)}<button class="btn sec sm" data-act="viewClaim" data-id="${x.ccn}">Open</button></div>`).join('')||emptyBox('check','All clear','')}</div></div>
  </div><div class="stack-y">
    ${qaGrid([['ecards','E-card','card'],['claims','Claims','file'],['mis','Reports','chart'],['hospitals','Hospitals','hospital']]).replace('repeat(4','repeat(2')}
    <div class="card"><div class="card-h"><h2>Premium, last 6 months</h2></div><div class="card-b">${spark([2.4,2.9,2.7,3.3,3.1,3.8])}<div class="row" style="justify-content:space-between"><span class="small muted">Jul</span><b>₹38 lakh in Dec</b><span class="small muted">Dec</span></div></div></div>
  </div></div>`;
}

/* ---------- HR ---------- */
function hrHome(c){
  const en=lstInit('endorsements').rows.filter(r=>r.status!=='Approved'&&r.status!=='Rejected'), rd=daysTo('2027-03-31');
  const dept=[['Engineering',72],['Operations',64],['Finance',51],['Sales',58],['HR and admin',33]];
  const joiners=[['Nikhil Joshi','Engineering','15 Dec'],['Reema Das','Sales','18 Dec'],['Tarun Pillai','Operations','22 Dec']];
  c.innerHTML=`${greetHead('Keep every employee and dependant covered.',goBtn('employees','Add employee','btn pri','data-act="go" data-r="employees"'))}
  <div class="grid g4 mb16" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${tile('Employees covered',1482,'of 1,510 on payroll','users',1)}${tile('Dependants',2630,'spouse, children, parents','user')}${tile('Awaiting action',en.length+joiners.length,'endorsements and joiners','edit')}${tile('Claims in process',31,'across all employees','file')}</div>
  <div class="page2"><div class="stack-y">
    <div class="card"><div class="card-h"><h2>New joiners to enrol</h2><span class="badge warn">${joiners.length} pending</span></div><div class="card-b">${joiners.map(j=>`<div class="act-row"><div class="avatar">${initials(j[0])}</div><div class="grow"><b>${j[0]}</b><div class="small muted">${j[1]} · joins ${j[2]}</div></div><button class="btn pri sm" data-act="toast2" data-t="Enrolment started for ${j[0]}">Enrol</button></div>`).join('')}</div></div>
    <div class="card"><div class="card-h"><h2>Endorsements in progress</h2>${goBtn('endorsements','Open','btn ghost sm')}</div><div class="card-b">${en.map(r=>`<div class="act-row"><div class="grow"><b>${esc(r.type)} · ${esc(r.emp)}</b><div class="small muted">${esc(r.id)} · effective ${dt(r.eff)}</div></div>${badge(r.status)}</div>`).join('')||emptyBox('check','Nothing pending','')}</div></div>
    <div class="card"><div class="card-h"><h2>Claims by department</h2><span class="small muted">% of cover used</span></div><div class="card-b">${dept.map(d=>`<div class="hbar"><span>${d[0]}</span><div class="meter dk ${d[1]>65?'warn':''}"><i style="width:${d[1]}%"></i></div><b class="tnum" style="text-align:right">${d[1]}%</b></div>`).join('')}</div></div>
  </div><div class="stack-y"><div class="card"><div class="card-b" style="text-align:center">${ringSvg(1-rd/365,rd,'days to renewal',150)}<div style="font-weight:700;margin-top:8px">Group policy renews 31 Mar 2027</div><div class="small muted">${inr(1475000)} expiring premium</div>${goBtn('renewals','View renewal plan','btn pri sm','style="margin-top:14px"')}</div></div>
    ${qaGrid([['ecards','E-cards','card'],['mis','Reports','chart']]).replace('repeat(4','repeat(2')}</div></div>`;
}

/* ---------- provider ---------- */
function providerHome(c){
  const q=lstInit('preauth').rows, pay=lstInit('settlements').rows;
  const sla={'Under Process':['2h 10m left','mid'],'Claim Received':['45m left','hot'],'Query Raised':['Reply due','hot'],'Approved':['Done','ok']};
  c.innerHTML=`${greetHead(esc(S.user.org),goBtn('preauth','New pre-auth request','btn pri','data-act="go" data-r="preauth"'))}
  <div class="grid mb16" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${tile('Waiting on insurer',q.filter(r=>r.status!=='Approved').length,'pre-auth requests','clock',1)}${tile('Approved today',8,'ready for admission','check')}${tile('Avg. response',`3.4<span style="font-size:16px"> hrs</span>`,'last 7 days','trend')}${tile('Payments expected',inr(1860000),'next 7 days','rupee')}</div>
  <div class="page2"><div class="stack-y">
    <div class="card"><div class="card-h"><h2>Verify a patient</h2></div><div class="card-b"><form class="row" style="gap:10px" data-submit="verifyPt" novalidate><input class="inp grow" name="q" placeholder="Enter GH card ID or patient name" aria-label="GH card ID or patient name"><button class="btn pri" type="submit">${ic('search')} Verify</button></form><div id="vres" class="mt16"></div></div></div>
    <div class="card"><div class="card-h"><h2>Pre-auth work queue</h2>${goBtn('preauth','All requests','btn ghost sm')}</div><div class="card-b">${q.map(r=>{const s=sla[r.status]||['',''];return `<div class="act-row"><div class="grow"><b>${esc(r.patient)}</b><div class="small muted">${esc(r.proc)} · ${inr(r.amt)} · ${esc(r.id)}</div></div><span class="sla ${s[1]}">${s[0]}</span>${badge(r.status)}</div>`;}).join('')}</div></div>
  </div><div class="stack-y"><div class="card"><div class="card-h"><h2>Payment pipeline</h2>${goBtn('settlements','Payments','btn ghost sm')}</div><div class="card-b">${pay.slice(0,4).map(r=>`<div class="act-row"><div class="grow"><b>${inr(r.amt)}</b><div class="small muted">Claim ${esc(r.claim)} · ${dt(r.date)}</div></div>${badge(r.status)}</div>`).join('')}</div></div></div></div>`;
}
SUB.verifyPt=async f=>{const q=f.q.value.trim().toUpperCase(),o=$('#vres'); if(!q){o.innerHTML=`<div class="alert err">${ic('alert')}<div>Enter a card ID or patient name.</div></div>`;return;} o.innerHTML=skel(2); try{await sim(600);}catch(e){o.innerHTML=errBox('go','data-r="dashboard"');return;}
  const m=MEMBERS.find(x=>x.cardId.toUpperCase()===q||x.insuredName.includes(q)); o.innerHTML=m?`<div class="alert ok">${ic('check')}<div class="grow"><b>${esc(m.insuredName)}</b> is covered.<div class="small">${esc(m.policyHolderName)} · ${esc(m.policyNo)} · valid till ${dt(m.policyTo||m.dol)}</div><div class="mt8">${goBtn('preauth','Start pre-auth','btn pri sm')}</div></div></div>`:`<div class="alert warn">${ic('info')}<div>No active cover found for this patient. Check the card ID.</div></div>`;};

/* ---------- insurer ---------- */
function insurerHome(c){
  const L=lstInit('approvals'), pend=L.rows.filter(r=>r.status!=='Approved'&&r.status!=='Rejected');
  const ratio=[['Corporate Health Secure',71],['Corporate Top-up',48],['Family Medicare',39],['Senior Citizen Care',92]];
  const pipe=[['Renewals in 30 days',7],['Quotes sent',12],['Won this quarter',5]];
  c.innerHTML=`${greetHead('Claims awaiting your decision and portfolio health.')}
  <div class="grid mb16" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${tile('Awaiting approval',pend.length,'recommended by TPA','check',1)}${tile('Settled this month',inr(3200000),'+9% vs last month','rupee')}${tile('Avg. turnaround',`11<span style="font-size:16px"> days</span>`,'target 10 days','clock')}${tile('Claims received',412,'this month','file')}</div>
  <div class="page2"><div class="stack-y"><div class="card"><div class="card-h"><h2>Approval inbox</h2>${goBtn('approvals','Open all','btn ghost sm')}</div><div class="card-b" id="inbox">${inbox()}</div></div></div>
  <div class="stack-y"><div class="card"><div class="card-h"><h2>Claims ratio by policy</h2></div><div class="card-b">${ratio.map(d=>`<div class="hbar" style="grid-template-columns:110px 1fr 44px"><span class="small">${d[0]}</span><div class="meter dk ${d[1]>85?'err':d[1]>65?'warn':''}"><i style="width:${d[1]}%"></i></div><b class="tnum" style="text-align:right">${d[1]}%</b></div>`).join('')}</div></div>
  <div class="card"><div class="card-h"><h2>Renewal pipeline</h2></div><div class="card-b">${pipe.map(p=>`<div class="act-row"><div class="grow">${p[0]}</div><b style="font-size:18px">${p[1]}</b></div>`).join('')}</div></div></div></div>`;
}
function inbox(){const pend=lstInit('approvals').rows.filter(r=>r.status!=='Approved'&&r.status!=='Rejected'); return pend.map(r=>`<div class="act-row" style="flex-wrap:wrap"><div class="grow" style="min-width:180px"><b>${esc(r.insured)}</b><div class="small muted">${esc(r.hosp)}</div></div><div style="text-align:right"><div class="small muted">Recommended</div><b>${inr(r.rec)}</b></div>${can('approvals','approve')?`<button class="btn sec sm" data-act="inbRej" data-r="${r.id}">Reject</button><button class="btn pri sm" data-act="inbApp" data-r="${r.id}">Approve</button>`:''}</div>`).join('')||emptyBox('check','Inbox clear','All recommended claims have been decided.');}
ACT.inbApp=async t=>{const r=LST.approvals.rows.find(x=>x.id===t.dataset.r);t.classList.add('busy');try{await sim(600);r.status='Approved';auditPush('Approved claim approvals',r.id);toast('ok','Approved',r.insured+' · '+inr(r.rec));$('#inbox').innerHTML=inbox();}catch(e){t.classList.remove('busy');toast('err','Could not approve','Network error. Please retry.');}};
ACT.inbRej=t=>{const r=LST.approvals.rows.find(x=>x.id===t.dataset.r);confirmBox('Reject '+r.insured+'?','This marks the claim as rejected and notifies the TPA.','Reject',()=>{r.status='Rejected';auditPush('Rejected claim approvals',r.id);toast('info','Rejected',r.id);$('#inbox').innerHTML=inbox();});};

/* ---------- broker ---------- */
function brokerHome(c){
  const cl=lstInit('clients').rows, ren=cl.filter(r=>r.status==='Renewal due');
  const health=r=>r.status==='Renewal due'?['Renewal due','warn']:['Healthy','ok'];
  c.innerHTML=`${greetHead('Your corporate clients, renewals and alerts.',goBtn('clients','Add client','btn pri','data-act="go" data-r="clients"'))}
  <div class="grid mb16" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${tile('Clients',cl.length+42,'in your book','briefcase',1)}${tile('Covered lives',18420,'across all clients','users')}${tile('Renewals in 30 days',ren.length+5,'start early','refresh')}${tile('Avg. claim ratio',`68<span style="font-size:16px">%</span>`,'healthy range','trend')}</div>
  <div class="page2"><div class="stack-y"><div class="card"><div class="card-h"><h2>Client portfolio</h2>${goBtn('clients','All clients','btn ghost sm')}</div><div class="card-b"><div class="hcard">${cl.slice(0,6).map(r=>{const h=health(r);return `<div class="tile cl-card"><div class="row"><div class="avatar">${initials(r.name)}</div><div class="grow"><b>${esc(r.name)}</b><div class="small muted">${r.lives.toLocaleString('en-IN')} lives · ${r.pols} polic${r.pols>1?'ies':'y'}</div></div></div><div class="row" style="justify-content:space-between"><span class="badge ${h[1]}">${h[0]}</span><span class="small muted">Renews ${dt(r.renew)}</span></div></div>`;}).join('')}</div></div></div></div>
  <div class="stack-y"><div class="card"><div class="card-h"><h2>Renewal timeline</h2></div><div class="card-b"><div class="tline">${cl.slice().sort((a,b)=>a.renew.localeCompare(b.renew)).slice(0,5).map(r=>`<div class="${daysTo(r.renew)<45?'hot':''}"><b>${esc(r.name)}</b><div class="small muted">${dt(r.renew)} · ${daysTo(r.renew)} days</div></div>`).join('')}</div></div></div></div></div>`;
}

/* ---------- admin ---------- */
function adminHome(c){
  const users=[['Retail Insured',1820],['Corporate Employee',1042],['Retail Agent',184],['Corporate HR',46],['Provider',58],['Insurer',22],['Corporate Broker',34],['TPA Admin',8]];
  const aud=lstInit('audit').rows.slice(0,5);
  c.innerHTML=`${greetHead('Access, roles and activity across the portal.')}
  <div class="grid mb16" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${tile('Active users',3214,'+112 this month','users',1)}${tile('Access requests',6,'waiting for review','lock')}${tile('Failed sign-ins',14,'last 24 hours','alert')}${tile('Open tickets',18,'help and support','help')}</div>
  <div class="page2"><div class="stack-y"><div class="card"><div class="card-h"><h2>Users by role</h2></div><div class="card-b">${users.map(u=>`<div class="hbar" style="grid-template-columns:150px 1fr 56px"><span class="small">${u[0]}</span><div class="meter dk"><i style="width:${u[1]/18.2}%"></i></div><b class="tnum" style="text-align:right">${u[1].toLocaleString('en-IN')}</b></div>`).join('')}</div></div>
  <div class="card"><div class="card-h"><h2>Recent activity</h2>${goBtn('audit','Audit log','btn ghost sm')}</div><div class="card-b">${aud.map(r=>`<div class="act-row"><div class="avatar">${initials(r.user)}</div><div class="grow"><b>${esc(r.act)}</b><div class="small muted">${esc(r.user)} · ${esc(r.ent)}</div></div><span class="small muted">${esc(String(r.time).slice(5))}</span></div>`).join('')}</div></div></div>
  <div class="stack-y">${qaGrid([['admin_perms','Permissions','lock'],['admin_roles','Roles','users'],['admin_menus','Menus','menu'],['audit','Audit','clock']]).replace('repeat(4','repeat(2')}</div></div>`;
}

SCREENS.dashboard=c=>{
  const f={insured:memberHome,emp:memberHome,agent:agentHome,hr:hrHome,provider:providerHome,insurer:insurerHome,broker:brokerHome,admin:adminHome}[S.role];
  f(c);
};

/* ---------- member: My coverage ---------- */
const _pol=SCREENS.policies, _ecards=SCREENS.ecards, _claims=SCREENS.claims;
const MC={pid:null};
SCREENS.policies=c=>{
  if(S.role!=='insured'&&S.role!=='emp') return _pol(c);
  const list=policiesFor().slice().sort((a,b)=>b.active-a.active); if(!MC.pid||!list.some(p=>p.id===MC.pid)) MC.pid=list[0].id;
  const p=list.find(x=>x.id===MC.pid), mem=membersFor().filter(m=>m.currentPolicyId===String(p.id)), cl=claimsFor().filter(x=>x.pid===p.id);
  const total=p.si+(p.bonus||0), used=cl.reduce((s,x)=>s+(x.authAmt||0),0), pct=Math.min(1,used/total);
  c.innerHTML=`<div class="ph greet"><div><h1>My coverage</h1><p>Your policy, members and what is left to use.</p></div></div>
  ${list.length>1?`<div class="row wrap mb16" role="tablist" aria-label="Policies">${list.map(x=>`<button class="btn ${x.id===p.id?'pri':'sec'} sm" role="tab" aria-selected="${x.id===p.id}" data-act="mcPol" data-id="${x.id}">${esc(x.name.replace(' (renewed)','').replace('Corporate ',''))} ${x.active?'':'(old)'}</button>`).join('')}</div>`:''}
  <div class="hero mb16"><div class="row wrap" style="justify-content:space-between"><span class="pill-w">${ic('shield')} ${esc(p.insurer)}</span>${p.active?'<span class="pill-w">Active</span>':'<span class="pill-w">Expired</span>'}</div>
    <h2 style="margin:14px 0 2px;font-size:20px;font-family:var(--display)">${esc(p.name)}</h2><div class="muted">${esc(p.no)} · ${dt(p.from)} to ${dt(p.to)}</div>
    <div class="hstats"><div><b>${inr(total-used)}</b><span>Remaining</span></div><div><b>${inr(p.si)}</b><span>Base cover</span></div><div><b>${inr(p.bonus||0)}</b><span>Bonus cover</span></div><div><b>${inr(used)}</b><span>Used</span></div></div>
    <div class="meter" style="margin-top:16px"><i style="width:${Math.max(2,pct*100)}%"></i></div></div>
  <div class="page2"><div class="stack-y"><div class="card"><div class="card-h"><h2>Who is covered</h2></div><div class="card-b" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px">${mem.map(mini).join('')||emptyBox('users','No members','')}</div></div>
    <div class="card"><div class="card-h"><h2>Policy details</h2></div><div class="card-b"><dl class="info">${[['Plan',p.plan||p.ptype],['Policy type',p.ptype],['Policy holder',p.holder],['Insurer',p.insurer],['Premium paid',inr(p.withTax)],['Policy start',dt(p.incep)],['UIN',p.uin],['TPA','Good Health TPA']].map(r=>infoRow(r[0],r[1])).join('')}</dl></div></div></div>
  <div class="stack-y"><div class="card"><div class="card-b"><div class="row"><div class="kpi-i">${ic('hospital')}</div><div class="grow"><b>Room rent limits</b><div class="small muted">See what your policy pays per day for room and ICU.</div></div></div><button class="btn sec sm mt16" data-act="roomRent" data-id="${p.id}" id="rrb">${ic('search')} Check room rent</button></div></div>
  <div class="card"><div class="card-b"><b>Need your policy copy?</b><div class="small muted mt8">Download the schedule and terms.</div><button class="btn pri sm mt16" data-act="dl" data-l="Policy copy ${esc(p.no)}">${ic('download')} Download policy</button></div></div></div></div>`;
};
ACT.mcPol=t=>{MC.pid=+t.dataset.id;SCREENS.policies($('#content'));};

/* ---------- member: My e-cards ---------- */
SCREENS.ecards=c=>{
  if(S.role!=='insured'&&S.role!=='emp') return _ecards(c);
  const mem=membersFor().filter(m=>m.currentPolicyId===String(policiesFor().find(p=>p.active)?.id));
  c.innerHTML=`<div class="ph greet"><div><h1>My e-cards</h1><p>Show the card at any network hospital for cashless treatment.</p></div></div>
  <div class="hcard" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${mem.map(mini).join('')}</div>
  <div class="alert info mt16">${ic('info')}<div>Carry a photo ID along with your e-card when you visit the hospital.</div></div>`;
};

/* ---------- member: My claims ---------- */
const MQ={f:'all'};
SCREENS.claims=c=>{
  if(S.role!=='insured'&&S.role!=='emp') return _claims(c);
  const all=claimsFor().slice().sort((a,b)=>b.hospFrom.localeCompare(a.hospFrom));
  const f={all:()=>1,open:x=>!['Settled','Rejected'].includes(x.stateDesc),act:x=>needsAct(x.stateDesc),done:x=>['Settled','Rejected'].includes(x.stateDesc)}[MQ.f];
  const rows=all.filter(f);
  c.innerHTML=`<div class="ph greet"><div><h1>My claims</h1><p>Track every claim from intimation to payment.</p></div><div class="quick">${goBtn('intimate','Raise a claim','btn pri','data-act="go" data-r="intimate"')}</div></div>
  <div class="row wrap mb16" role="tablist" aria-label="Filter claims">${[['all','All'],['open','In progress'],['act','Needs action'],['done','Closed']].map(([k,l])=>`<button class="btn ${MQ.f===k?'pri':'sec'} sm" role="tab" aria-selected="${MQ.f===k}" data-act="mqf" data-k="${k}">${l}${k==='act'?` (${all.filter(x=>needsAct(x.stateDesc)).length})`:''}</button>`).join('')}</div>
  <div style="display:grid;gap:14px">${rows.map(x=>claimCard(x)).join('')||`<div class="card">${emptyBox('file','No claims here','Nothing matches this filter.')}</div>`}</div>`;
};
ACT.mqf=t=>{MQ.f=t.dataset.k;SCREENS.claims($('#content'));};
