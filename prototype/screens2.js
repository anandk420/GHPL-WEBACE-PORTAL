'use strict';
/* ===== MIS reports ===== */
const MIS={tab:'claims',v:{from:'2026-07-01',to:'2026-12-10',ty:'',st:[],id:'',mob:'',em:'',hosp:'',proc:'',doa:'',dod:'',ins:'',let:'',type:''},rows:null};
const misRecs=()=>claimsFor().map(c=>{const d=claimDetail(c);const [rm,pf,iv,ph,ot,oth]=d.heads;return {ccn_NO:c.ccno,claimant_NAME:c.patientName,employee_NAME:c.selfName,cardid:c.patientCardId,relation:c.relation,age:d.age,gender:d.patient.gender,policyno:c.policyNo,policyholdername:c.policyHolderName,insurer:pol(c.pid).insurer,suminsured:pol(c.pid).si,claim_TYPE:c.claimType,status:c.stateDesc,intimation_DATE:c.createdDate,hospital_NAME:c.hospitalName,hospital_CITY:c.hosCityName,network_TYPE:'NETWORK',doa:c.hospFrom,dod:c.hospTo,diagnosis:c.disease,claimed_AMOUNT:c.claimReqAmt,total_APPROVED_AMOUNT:c.authAmt,settled_AMOUNT:c.stateDesc==='Settled'?c.authAmt:0,amount_DEDUCTED:c.authAmt?c.claimReqAmt-c.authAmt:0,room_RENT:rm.rq,room_PAID:rm.paid,professional_FEES:pf.rq,professional_PAID:pf.paid,investigation_CHARGES:iv.rq,pharmacy_CHARGES:ph.rq,operation_THEATRE_CHARGES:ot.rq,other_CHARGES:oth.rq,deducted_REMARKS:c.authAmt?'PROFESSIONAL FEE: original consultation paper not given. OTHERS: receipt not provided.':null,deficiency_REMARKS:c.stateDesc==='Deficiency'?'Kindly provide original consultation papers and discharge summary.':null,claim_TAT:String(8+ +c.ccn%14)};});
SCREENS.mis=c=>{
  const v=MIS.v;
  c.innerHTML=`${pageHead('MIS reports','Generate claims and communication reports for your portfolio.')}
  <div class="row mb16 wrap"><div class="seg" role="tablist"><button role="tab" aria-selected="${MIS.tab==='claims'}" data-act="misTab" data-t="claims">Claims report</button><button role="tab" aria-selected="${MIS.tab==='comm'}" data-act="misTab" data-t="comm">Communication log</button></div><span class="chip">${ic('user')} ${S.role==='agent'?'Agent code':'User code'}: ${S.user.code}</span></div>
  ${MIS.tab==='claims'?`<form class="card mb16" data-submit="misSearch" novalidate><div class="card-h"><h2>Report filters</h2><button type="button" class="btn ghost sm" data-act="misAdv">${ic('sliders')} Advanced filters</button></div><div class="card-b"><div class="filters">
  ${fld('mf','Intimation from',`<input class="inp" type="date" id="mf" name="from" value="${v.from}">`)}${fld('mt','Intimation to',`<input class="inp" type="date" id="mt" name="to" value="${v.to}">`)}
  ${fld('mty','Claim type',`<select class="sel" id="mty" name="ty">${opt([['1','Cashless'],['2','Reimbursement']],v.ty,'--All--')}</select>`)}
  <div class="fld"><label>Claim status</label><details class="ms"><summary class="sel" id="msum">${v.st.length?v.st.length+' selected':'--All--'}</summary><div class="ms-p">${CLAIM_STATUSES.map(s=>`<label class="chk" style="padding:6px"><input type="checkbox" value="${s}" data-chg="msChg" ${v.st.includes(s)?'checked':''}> ${s}</label>`).join('')}</div></details></div>
  ${fld('mid','Claim ID',`<input class="inp" id="mid" name="id" value="${esc(v.id)}" inputmode="numeric" placeholder="Claim ID">`)}${fld('mmo','Mobile number',`<input class="inp" id="mmo" name="mob" value="${esc(v.mob)}" inputmode="numeric" maxlength="10" placeholder="10-digit mobile">`)}${fld('mem','Email',`<input class="inp" id="mem" name="em" value="${esc(v.em)}" placeholder="name@example.org">`)}</div>
  <div class="filters hide mt16" id="misAdv">${fld('mlt','Letter name',`<input class="inp" id="mlt" name="let" placeholder="Letter name">`)}${fld('mdoa','Date of admission',`<input class="inp" type="date" id="mdoa" name="doa">`)}${fld('mdod','Date of discharge',`<input class="inp" type="date" id="mdod" name="dod">`)}${fld('min','Insured ID',`<input class="inp" id="min" name="ins" placeholder="Insured ID">`)}${fld('mho','Hospital',`<input class="inp" id="mho" name="hosp" placeholder="Hospital name or ID">`)}${fld('mpr','Procedures',`<input class="inp" id="mpr" name="proc" placeholder="Procedure">`)}${fld('mtp','Type',`<select class="sel" id="mtp" name="type">${opt(['Network','Non-network'],'','--All--')}</select>`)}</div>
  <div class="fbar"><button type="button" class="btn sec" data-act="misReset">${ic('x')} Reset</button><button class="btn pri" type="submit" id="misBtn">${ic('search')} Search</button></div></div></form><div id="misres"></div>`
  :`<div class="card mb16"><div class="card-h"><h2>Communication log</h2><span class="small muted">SMS and email counts by claim stage</span></div><div id="commres">${skel(5)}</div></div>`}`;
  if(MIS.tab==='claims'&&MIS.rows) drawMis(); if(MIS.tab==='comm') loadComm();
};
ACT.misTab=t=>{MIS.tab=t.dataset.t;SCREENS.mis($('#content'));}; ACT.misAdv=()=>$('#misAdv').classList.toggle('hide');
ACT.misReset=()=>{MIS.v={from:'2026-07-01',to:'2026-12-10',ty:'',st:[],id:'',mob:'',em:'',hosp:'',proc:'',doa:'',dod:'',ins:'',let:'',type:''};MIS.rows=null;SCREENS.mis($('#content'));};
CHG.msChg=()=>{const n=$$('.ms input:checked').length;$('#msum').textContent=n?n+' selected':'--All--';};
SUB.misSearch=async f=>{
  ['mf','mt','mid','mmo','mem'].forEach(i=>{$('#'+i+'-e').textContent='';$('#'+i).classList.remove('bad');}); let bad=0; const e=(i,m)=>{$('#'+i+'-e').textContent=m;$('#'+i).classList.add('bad');bad=1;};
  if(!f.from.value) e('mf','Select a from date.'); if(!f.to.value) e('mt','Select a to date.'); if(f.from.value&&f.to.value&&f.from.value>f.to.value) e('mf','From date cannot be after the to date.');
  if(f.id.value&&!/^\d+$/.test(f.id.value)) e('mid','Claim ID must be a number.'); if(f.mob.value&&!/^[6-9]\d{9}$/.test(f.mob.value)) e('mmo','Enter a valid 10-digit mobile number.'); if(f.em.value&&!/^\S+@\S+\.\S+$/.test(f.em.value)) e('mem','Enter a valid email address.');
  if(bad) return;
  MIS.v={...MIS.v,from:f.from.value,to:f.to.value,ty:f.ty.value,st:$$('.ms input:checked').map(x=>x.value),id:f.id.value,mob:f.mob.value,em:f.em.value};
  $('#misBtn').classList.add('busy'); $('#misres').innerHTML=`<div class="card">${skel(6)}</div>`;
  try{await sim(900);}catch(err){$('#misBtn').classList.remove('busy');$('#misres').innerHTML=`<div class="card">${errBox('misRetry')}</div>`;return;}
  const v=MIS.v; MIS.rows=misRecs().filter(r=>r.intimation_DATE>=v.from&&r.intimation_DATE<=v.to&&(!v.ty||r.claim_TYPE===(v.ty==='1'?'CASHLESS':'REIMBURSEMENT'))&&(!v.st.length||v.st.includes(r.status))&&(!v.id||r.ccn_NO.endsWith(v.id)));
  $('#misBtn')&&$('#misBtn').classList.remove('busy'); drawMis();
};
ACT.misRetry=()=>$('[data-submit="misSearch"]').requestSubmit();
function drawMis(){
  const rows=MIS.rows; $('#misres').innerHTML=`<div class="card"><div class="card-h"><h2>${rows.length} record${rows.length===1?'':'s'}</h2>${can('mis','export')?`<button class="btn sec sm" data-act="misExport" ${rows.length?'':'disabled'}>${ic('download')} Export all fields</button>`:''}</div><div id="mist" class="card-b flush"></div></div>`;
  mountTable('#mist',{id:'mis',rows,empty:emptyBox('chart','No matching claims','Widen the date range or clear the status filter. No file is created when there are no records.'),cols:[
    {k:'ccn_NO',l:'Claim number',cls:'nw'},{k:'claimant_NAME',l:'Claimant',cls:'mw'},{k:'cardid',l:'Card ID',cls:'nw'},{k:'policyholdername',l:'Policy holder',cls:'mw'},{k:'claim_TYPE',l:'Type'},{k:'status',l:'Status',f:r=>badge(r.status)},
    {k:'hospital_NAME',l:'Hospital',cls:'mw'},{k:'doa',l:'Admission',f:r=>dt(r.doa),cls:'nw'},{k:'claimed_AMOUNT',l:'Claimed',r:1,f:r=>inr(r.claimed_AMOUNT)},{k:'total_APPROVED_AMOUNT',l:'Approved',r:1,f:r=>inr(r.total_APPROVED_AMOUNT)},{k:'settled_AMOUNT',l:'Settled',r:1,f:r=>inr(r.settled_AMOUNT)}],
    actions:r=>`<button class="btn sec sm" data-act="misView" data-id="${r.ccn_NO}">${ic('eye')} Details</button>`});
}
ACT.misExport=()=>{const cols=Object.keys(MIS.rows[0]).map(k=>[k,k.replace(/_/g,' ').toLowerCase()]); csvModal('Export claims MIS report',exportCSV(cols,MIS.rows),MIS.rows.length);};
ACT.misView=t=>{ const r=MIS.rows.find(x=>x.ccn_NO===t.dataset.id); const g=(title,ic2,pairs)=>`<h3 class="sec-t" style="margin-top:18px">${ic(ic2)} ${title}</h3><dl class="info" style="grid-template-columns:1fr;margin:0">${pairs.map(([l,k,m])=>infoRow(l,m==='inr'?inr(r[k]):m==='dt'?dt(r[k]):r[k],m)).join('')}</dl>`;
  modal({drawer:1,size:'wide',title:'Claim '+r.ccn_NO,sub:esc(r.claimant_NAME),body:`<div>${badge(r.status)}</div>`+
  g('Claim information','file',[['Claim type','claim_TYPE'],['Intimation date','intimation_DATE','dt'],['Claim TAT (days)','claim_TAT']])+
  g('Insured and policy','shield',[['Employee','employee_NAME'],['Card ID','cardid'],['Relation','relation'],['Age / gender','age'],['Policy number','policyno'],['Sum insured','suminsured','inr'],['Insurer','insurer']])+
  g('Hospital and treatment','hospital',[['Hospital','hospital_NAME'],['City','hospital_CITY'],['Network type','network_TYPE'],['Admission','doa','dt'],['Discharge','dod','dt'],['Diagnosis','diagnosis']])+
  g('Amounts','rupee',[['Claimed','claimed_AMOUNT','inr'],['Approved','total_APPROVED_AMOUNT','inr'],['Settled','settled_AMOUNT','inr'],['Deducted','amount_DEDUCTED','inr']])+
  g('Expense breakdown','chart',[['Room rent','room_RENT','inr'],['Professional fees','professional_FEES','inr'],['Investigations','investigation_CHARGES','inr'],['Pharmacy','pharmacy_CHARGES','inr'],['Operation theatre','operation_THEATRE_CHARGES','inr'],['Other charges','other_CHARGES','inr']])+
  g('Remarks','info',[['Deducted remarks','deducted_REMARKS'],['Deficiency remarks','deficiency_REMARKS']]),foot:`<button class="btn sec" data-act="closeModal">Close</button>`}); };
async function loadComm(){
  const el=$('#commres'); try{await sim(700);}catch(e){el.innerHTML=errBox('commRetry');return;}
  const ts=COMM.reduce((s,r)=>s+r[1],0), te=COMM.reduce((s,r)=>s+r[2],0);
  el.innerHTML=`<div class="card-b"><div class="grid g4 mb16"><div class="card kpi" style="box-shadow:none"><div class="kpi-i">${ic('send','l')}</div><div><div class="kpi-l">Total SMS <span class="small">(calculated)</span></div><div class="kpi-v">${ts.toLocaleString('en-IN')}</div></div></div><div class="card kpi" style="box-shadow:none"><div class="kpi-i ok">${ic('mail','l')}</div><div><div class="kpi-l">Total emails <span class="small">(calculated)</span></div><div class="kpi-v">${te.toLocaleString('en-IN')}</div></div></div></div>
  ${bars(COMM.map(r=>r[0].split(/[ -]/)[0]),[{n:'SMS',vals:COMM.map(r=>r[1]),c:'var(--c1)'},{n:'Email',vals:COMM.map(r=>r[2]),c:'var(--c4)'}],240)}<p class="small muted">Counts only. They do not show whether a message was delivered.</p></div><div id="commt" class="card-b flush" style="border-top:1px solid var(--border)"></div>`;
  mountTable('#commt',{id:'comm',size:10,rows:COMM.map(r=>({n:r[0],s:r[1],e:r[2]})),cols:[{k:'n',l:'Claim status',cls:'mw'},{k:'s',l:'SMS count',r:1},{k:'e',l:'Email count',r:1}]});
}
ACT.commRetry=()=>SCREENS.mis($('#content'));

/* ===== Network hospitals ===== */
const NH={v:{ins:'12',st:'',city:'',name:''},rows:null,tok:0,cities:[]};
SCREENS.hospitals=c=>{
  const v=NH.v;
  c.innerHTML=`${pageHead('Network hospitals','Find cashless network hospitals by state and city.')}
  <form class="card mb16" data-submit="hSearch" novalidate><div class="card-h"><h2>Search</h2></div><div class="card-b"><div class="filters">
  ${fld('hi','Insurer',`<select class="sel" id="hi" name="ins">${opt(INSURERS.map(x=>[x[0],x[1]]),v.ins)}</select>`,{req:1})}
  ${fld('hs','State',`<select class="sel" id="hs" name="st" data-chg="hState">${opt(STATES.map(s=>[s.id,s.name]),v.st,'Select state')}</select>`,{req:1})}
  ${fld('hc','City',`<select class="sel" id="hc" name="city" ${v.st?'':'disabled'}>${opt(v.st?CITIES[v.st]:[],v.city,v.st?'Select city':'Select state first')}</select>`,{req:1})}
  ${fld('hn','Hospital name',`<input class="inp" id="hn" name="name" value="${esc(v.name)}" placeholder="Optional, partial name">`)}</div>
  <div class="fbar"><button type="button" class="btn sec" data-act="hReset">${ic('x')} Reset</button><button class="btn pri" type="submit" id="hBtn">${ic('search')} Search</button></div></div></form><div id="hres"></div>`;
  if(NH.rows) drawH();
};
CHG.hState=async t=>{ const id=t.value, c=$('#hc'); NH.v.st=id; NH.v.city=''; NH.rows=null; $('#hres').innerHTML=''; const tok=++NH.tok;
  if(!id){c.innerHTML=opt([],'','Select state first');c.disabled=true;return;}
  c.disabled=true; c.innerHTML='<option>Loading cities</option>';
  try{await sim(450);}catch(e){c.innerHTML='<option value="">Could not load cities</option>';toast('err','Could not load cities','Select the state again to retry.');return;}
  if(tok!==NH.tok) return; c.innerHTML=opt(CITIES[id],'','Select city'); c.disabled=false; };
ACT.hReset=()=>{NH.v={ins:'12',st:'',city:'',name:''};NH.rows=null;SCREENS.hospitals($('#content'));};
SUB.hSearch=async f=>{
  ['hs','hc'].forEach(i=>{$('#'+i+'-e').textContent='';$('#'+i).classList.remove('bad');}); let bad=0;
  if(!f.st.value){$('#hs-e').textContent='Select a state.';$('#hs').classList.add('bad');bad=1;} if(!f.city.value){$('#hc-e').textContent='Select a city.';$('#hc').classList.add('bad');bad=1;} if(bad) return;
  NH.v={ins:f.ins.value,st:f.st.value,city:f.city.value,name:f.name.value.trim()}; $('#hBtn').classList.add('busy'); $('#hres').innerHTML=`<div class="card">${skel(5)}</div>`;
  try{await sim(800);}catch(e){$('#hBtn').classList.remove('busy');$('#hres').innerHTML=`<div class="card">${errBox('hRetry')}</div>`;return;}
  $('#hBtn').classList.remove('busy'); NH.rows=HOSPITALS.filter(h=>h.stateId===NH.v.st&&h.city===NH.v.city&&(!NH.v.name||h.name.toLowerCase().includes(NH.v.name.toLowerCase()))); drawH();
};
ACT.hRetry=()=>$('[data-submit="hSearch"]').requestSubmit();
const safeUrl=u=>{try{const x=new URL(u);return x.protocol==='https:'||x.protocol==='http:'?x.href:null}catch(e){return null}};
function drawH(){
  const rows=NH.rows; $('#hres').innerHTML=`<div class="card"><div class="card-h"><h2>Network hospital results</h2><span class="chip">${rows.length} hospital${rows.length===1?'':'s'}</span></div><div id="ht" class="card-b flush"></div></div>`;
  mountTable('#ht',{id:'hosp',rows,empty:emptyBox('hospital','No network hospitals found for the selected criteria.','Try a different city or clear the hospital name.'),cols:[
    {k:'name',l:'Hospital',cls:'mw',f:r=>`<b>${esc(r.name)}</b><div class="small muted">${r.code}</div>`},
    {k:'a1',l:'Address',sort:false,cls:'mw',f:r=>`${esc(r.a1)}${r.a2?', '+esc(r.a2):''}<br>${esc(r.city)}, ${esc(STATES.find(s=>s.id===r.stateId).name)} - ${r.pin}${r.web&&safeUrl(r.web)?`<br><a href="${safeUrl(r.web)}" target="_blank" rel="noopener noreferrer">${ic('ext')} Website</a>`:''}`},
    {k:'ph',l:'Contact',sort:false,f:r=>`${r.ph.length?r.ph.map(p=>`<div class="row gap8">${ic('phone')} ${p}</div>`).join(''):'<div class="muted">Phone: NA</div>'}<div class="small muted">Pre-auth ${r.pre} · Fax ${r.fax||'NA'}</div>`}],
    actions:r=>`<a class="btn sec sm" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(r.name+', '+r.a1+', '+r.city+' '+r.pin)}">${ic('pin')} Directions</a><button class="btn sec sm" data-act="hQual" data-id="${r.id}">${ic('check')} Quality</button><button class="btn ghost sm" data-act="hDet" data-id="${r.id}">Details</button>`});
}
ACT.hQual=async t=>{ const h=HOSPITALS.find(x=>x.id===t.dataset.id); const ov=modal({title:'Quality parameters',sub:esc(h.name),body:skel(4),foot:`<button class="btn sec" data-act="closeModal">Close</button>`}); const b=$('.md-b',ov);
  const load=async()=>{b.innerHTML=skel(4);try{await sim(650);b.innerHTML=`<dl class="info" style="grid-template-columns:1fr;margin:0">${QUALITY.map(q=>infoRow(q[0],q[1])).join('')}</dl><p class="small muted" style="margin:12px 0 0">Design preview. Parameter names will come from the quality API once it is available.</p>`;}catch(e){b.innerHTML=`<div class="alert err">${ic('alert')}<div>Could not load quality parameters.<div class="mt8"><button class="btn sec sm" id="qRetry">${ic('refresh')} Retry</button></div></div></div>`;$('#qRetry',b).onclick=load;}}; load(); };
ACT.hDet=t=>{ const h=HOSPITALS.find(x=>x.id===t.dataset.id); const g=(tt,rows)=>`<h3 class="sec-t" style="margin-top:16px">${tt}</h3><dl class="info" style="grid-template-columns:1fr;margin:0">${rows.map(r=>infoRow(r[0],r[1])).join('')}</dl>`;
  modal({drawer:1,title:esc(h.name),sub:h.code,body:g('Hospital information',[['Zone',h.zone],['Location class',h.loc],['Beds',h.beds]])+g('Address',[['Line 1',h.a1],['Line 2',h.a2],['City',h.city],['Pincode',h.pin]])+g('Contact',[['Pre-auth mobile',h.pre],['Query mobile',h.q],['Email',h.em],['Fax',h.fax]])+g('Reference',[['Hospital ID',h.id]]),foot:`<button class="btn sec" data-act="closeModal">Close</button>`}); };

/* ===== Generic list modules ===== */
const LST={};
const NUMK=['amt','req','rec','prem','si']; const DATEK=['date','doj','eff','due','renew','paid'];
function listScreen(id){
  return c=>{
    const L=LISTS[id]; if(!LST[id]) LST[id]={rows:L.rows.map(r=>Object.fromEntries(L.cols.map((col,i)=>[col[0],r[i]]))),q:'',st:''};
    const st=LST[id], sts=[...new Set(st.rows.map(r=>r.status).filter(Boolean))];
    c.innerHTML=`${pageHead(L.title,L.sub,[can(id,'create')&&L.create?`<button class="btn pri" data-act="lstNew" data-id="${id}">${ic('plus')} ${L.create}</button>`:'',can(id,'export')?`<button class="btn sec" data-act="lstExp" data-id="${id}">${ic('download')} Export</button>`:''].join(''))}
    ${id==='audit'?'':`<div class="card mb16"><div class="card-b row wrap" style="align-items:flex-end">${fld('lq','Search',`<input class="inp" id="lq" data-in="lstQ" data-id="${id}" placeholder="Type to filter" value="${esc(st.q)}">`,{cls:'grow'})}${fld('ls','Status',`<select class="sel" id="ls" data-chg="lstSt" data-id="${id}">${opt(sts,st.st,'All statuses')}</select>`,{cls:'grow'})}</div></div>`}
    <div class="card" id="lstc"></div>`; drawList(id);
  };
}
function drawList(id){
  const L=LISTS[id], st=LST[id], q=st.q.toLowerCase(); const rows=st.rows.filter(r=>(!st.st||r.status===st.st)&&(!q||Object.values(r).join(' ').toLowerCase().includes(q)));
  const pend=r=>['Under Process','Claim Received','Query Raised','Pending'].includes(r.status);
  const cols=L.cols.map(c=>({k:c[0],l:c[1],r:!!c[2],f:r=>c[0]==='status'?badge(r.status):DATEK.includes(c[0])?dt(r[c[0]]):c[2]&&NUMK.includes(c[0])?inr(r[c[0]]):c[2]?Number(r[c[0]]).toLocaleString('en-IN'):v(r[c[0]]),cls:['id','date'].includes(c[0])?'nw':''}));
  const act=r=>{let h=''; if(L.approve&&can(id,'approve')&&pend(r)) h+=`<button class="btn suc sm" data-act="lstApp" data-id="${id}" data-r="${esc(r[L.cols[0][0]])}">${ic('check')} Approve</button><button class="btn sec sm" data-act="lstRej" data-id="${id}" data-r="${esc(r[L.cols[0][0]])}">Reject</button>`;
    if(L.edit&&can(id,'edit')) h+=`<button class="btn sec sm" data-act="lstEdit" data-id="${id}" data-r="${esc(r[L.cols[0][0]])}" aria-label="Edit">${ic('edit')}</button>`; if(L.del&&can(id,'delete')) h+=`<button class="btn sec sm" data-act="lstDel" data-id="${id}" data-r="${esc(r[L.cols[0][0]])}" aria-label="Delete">${ic('trash')}</button>`; return h; };
  const hasAct=(L.approve&&can(id,'approve'))||(L.edit&&can(id,'edit'))||(L.del&&can(id,'delete'));
  mountTable('#lstc',{id:'l_'+id,rows,cols,size:8,actions:hasAct?act:null});
}
INP.lstQ=t=>{LST[t.dataset.id].q=t.value;drawList(t.dataset.id);}; CHG.lstSt=t=>{LST[t.dataset.id].st=t.value;drawList(t.dataset.id);};
const keyOf=(id)=>LISTS[id].cols[0][0];
function auditPush(a,e){ LISTS.audit.rows.unshift([new Date('2026-12-10T10:30').toISOString().slice(0,10)+' 10:'+String(30+LISTS.audit.rows.length).slice(-2),S.user.name,a,e]); if(LST.audit) LST.audit.rows.unshift({time:LISTS.audit.rows[0][0],user:S.user.name,act:a,ent:e}); }
ACT.lstApp=async t=>{const id=t.dataset.id,st=LST[id],r=st.rows.find(x=>String(x[keyOf(id)])===t.dataset.r);t.classList.add('busy');try{await sim(600);r.status='Approved';auditPush('Approved '+LISTS[id].title.toLowerCase(),r[keyOf(id)]);toast('ok','Approved',r[keyOf(id)]+' has been approved.');drawList(id);}catch(e){t.classList.remove('busy');toast('err','Could not approve','Network error. Please retry.');}};
ACT.lstRej=t=>{const id=t.dataset.id,r=LST[id].rows.find(x=>String(x[keyOf(id)])===t.dataset.r);confirmBox('Reject '+r[keyOf(id)]+'?','This marks the item as rejected and notifies the requester.','Reject',()=>{r.status='Rejected';auditPush('Rejected '+LISTS[id].title.toLowerCase(),r[keyOf(id)]);toast('warn','Rejected',r[keyOf(id)]);drawList(id);},true);};
ACT.lstDel=t=>{const id=t.dataset.id,r=LST[id].rows.find(x=>String(x[keyOf(id)])===t.dataset.r);confirmBox('Remove '+r.name+'?','This removes the employee from the list. This cannot be undone.','Remove',()=>{LST[id].rows=LST[id].rows.filter(x=>x!==r);auditPush('Removed employee',r.id);toast('ok','Removed',r.name);drawList(id);},true);};
ACT.lstExp=t=>{const id=t.dataset.id,L=LISTS[id];csvModal('Export '+L.title.toLowerCase(),exportCSV(L.cols.map(c=>[c[0],c[1]]),LST[id].rows),LST[id].rows.length);};
function lstForm(id,row){ const L=LISTS[id]; const fields=L.cols.filter(c=>!['status'].includes(c[0])&&!(c[0]==='id'&&!row)&&!DATEK.includes(c[0]));
  const ov=modal({title:(row?'Edit ':'')+(row?L.title.replace(/s$/,''):L.create),body:`<form id="lf" data-submit="lstSave" data-id="${id}" novalidate class="grid">${fields.map(c=>fld('lf_'+c[0],c[1],`<input class="inp" id="lf_${c[0]}" name="${c[0]}" value="${esc(row?row[c[0]]??'':'')}" ${c[0]==='id'?'disabled':''} ${c[2]?'inputmode="numeric"':''}>`,{req:c[0]!=='id'})).join('')}</form>`,foot:`<button class="btn sec" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="lf">Save</button>`}); ov.dataset.row=row?row[keyOf(id)]:''; }
ACT.lstNew=t=>lstForm(t.dataset.id); ACT.lstEdit=t=>lstForm(t.dataset.id,LST[t.dataset.id].rows.find(x=>String(x[keyOf(t.dataset.id)])===t.dataset.r));
SUB.lstSave=async f=>{ const id=f.dataset.id,L=LISTS[id],ov=OVS[OVS.length-1],rk=ov.dataset.row; let bad=0;
  $$('.inp:not([disabled])',f).forEach(i=>{const e=$('#'+i.id+'-e');e.textContent='';i.classList.remove('bad');if(!i.value.trim()){e.textContent='This field is required.';i.classList.add('bad');bad=1;}else if(i.inputMode==='numeric'&&isNaN(+i.value.replace(/,/g,''))){e.textContent='Enter a number.';i.classList.add('bad');bad=1;}}); if(bad) return;
  const sv=$('.md-f .btn.pri',ov); sv.classList.add('busy'); try{await sim(700);}catch(e){sv.classList.remove('busy');toast('err','Could not save','Network error. Please retry.');return;}
  const data={}; $$('.inp:not([disabled])',f).forEach(i=>{data[i.name]=i.inputMode==='numeric'?+i.value.replace(/,/g,''):i.value.trim();});
  if(rk){ Object.assign(LST[id].rows.find(x=>String(x[keyOf(id)])===rk),data); auditPush('Updated '+L.title.toLowerCase(),rk); toast('ok','Saved','Changes were saved.'); }
  else { const n={}; L.cols.forEach(c=>{n[c[0]]=data[c[0]]??''}); const k=keyOf(id); if(k==='id'){n.id=({preauth:'PA-',endorsements:'END-2026-',employees:'MSP-'}[id]||'REQ-')+(8900+LST[id].rows.length);} n.status=id==='employees'?'Pending':'Claim Received'; DATEK.forEach(d=>{if(n[d]!==undefined)n[d]='2026-12-10';}); LST[id].rows.unshift(n); auditPush('Created '+L.title.toLowerCase(),n[k]); toast('ok','Created',n[k]+' was added.'); }
  closeModal(); drawList(id); };
['preauth','settlements','approvals','employees','endorsements','renewals','clients','customers','audit'].forEach(k=>SCREENS[k]=listScreen(k));

/* ===== Intimate a claim ===== */
SCREENS.intimate=c=>{
  const pols=policiesFor(), mem=membersFor();
  c.innerHTML=`${pageHead('Intimate a claim','Tell us about a hospital admission or a bill you want to claim.')}
  <form class="card" data-submit="intimate" novalidate><div class="card-b"><div class="grid g2">
  ${fld('ip','Policy',`<select class="sel" id="ip" name="pol">${opt(pols.map(p=>[p.id,polLabel(p)]),'','Select policy')}</select>`,{req:1})}
  ${fld('im','Patient',`<select class="sel" id="im" name="mem">${opt(mem.map(m=>[m.cardId,`${m.insuredName} (${m.relationship})`]),'','Select patient')}</select>`,{req:1})}
  ${fld('ih','Hospital',`<select class="sel" id="ih" name="hosp">${opt(HOSPITALS.map(h=>[h.name,h.name]),'','Select hospital')}</select>`,{req:1})}
  ${fld('it','Claim type',`<select class="sel" id="it" name="ty">${opt(['CASHLESS','REIMBURSEMENT'],'','Select type')}</select>`,{req:1})}
  ${fld('ia','Date of admission',`<input class="inp" type="date" id="ia" name="doa" max="2026-12-10">`,{req:1})}
  ${fld('iam','Estimated amount (₹)',`<input class="inp" id="iam" name="amt" inputmode="numeric" placeholder="e.g. 85000">`,{req:1})}
  ${fld('id','Diagnosis or reason',`<textarea class="txt" id="id" name="dx" placeholder="Short description"></textarea>`,{cls:'g-span',req:1})}
  ${fld('if','Supporting documents',`<input class="inp" type="file" id="if" name="files" multiple style="padding-top:8px">`,{hint:'Optional now. You can add discharge summary and bills later.'})}</div>
  <div class="fbar"><button class="btn pri" type="submit" id="ibtn">${ic('send')} Submit intimation</button></div><div id="ires" class="mt16"></div></div></form>`;
};
SUB.intimate=async f=>{
  let bad=0; const chk=(id,ok,m)=>{const e=$('#'+id+'-e'),i=$('#'+id);e.textContent='';i.classList.remove('bad');if(!ok){e.textContent=m;i.classList.add('bad');bad=1;}};
  chk('ip',f.pol.value,'Select a policy.');chk('im',f.mem.value,'Select the patient.');chk('ih',f.hosp.value,'Select the hospital.');chk('it',f.ty.value,'Select the claim type.');chk('ia',f.doa.value,'Enter the admission date.');chk('iam',/^\d+$/.test(f.amt.value.replace(/,/g,'')),'Enter the amount as a number.');chk('id',f.dx.value.trim().length>=3,'Describe the reason in a few words.'); if(bad) return;
  const b=$('#ibtn'); b.classList.add('busy'); try{await sim(1000);}catch(e){b.classList.remove('busy');$('#ires').innerHTML=`<div class="alert err">${ic('alert')}<div>We could not submit this claim. Please try again.</div></div>`;return;}
  b.classList.remove('busy'); const m=MEMBERS.find(x=>x.cardId===f.mem.value); const ccn=String(2869000+CLAIMS.length);
  CLAIMS.unshift({ccn,ccno:'14040'+ccn,claimType:f.ty.value,disease:f.dx.value.trim(),patientName:m.insuredName,patientCardId:m.cardId,selfName:(MEMBERS.find(x=>x.familyId===m.familyId&&x.relationship==='SELF')||m).insuredName,selfCardId:(MEMBERS.find(x=>x.familyId===m.familyId&&x.relationship==='SELF')||m).cardId,relation:m.relationship,createdDate:'2026-12-10',hospitalName:f.hosp.value,hosCityName:'HYDERABAD',hospFrom:f.doa.value,hospTo:f.doa.value,stateDesc:'Claim Received',policyNo:pol(f.pol.value).no,policyHolderName:pol(f.pol.value).holder,claimReqAmt:+f.amt.value.replace(/,/g,''),authAmt:0,pid:+f.pol.value,statusId:'Claim Received'});
  $('#ires').innerHTML=`<div class="alert ok">${ic('check')}<div><b>Claim intimated.</b> Your claim number is 14040${ccn}.<div class="mt8"><button type="button" class="btn sec sm" data-act="viewClaim" data-id="${ccn}">View claim</button></div></div></div>`; toast('ok','Claim intimated','Claim number 14040'+ccn); f.reset();
};

/* ===== Profile ===== */
const PROF={};
function prof(){ if(!PROF[S.role]){ const u=S.user,r=ROLES.find(x=>x.id===S.role); PROF[S.role]={agentId:14539,name:u.name,irda:u.code,mobile:r.mobile,email:u.name.split(' ')[0].toLowerCase()+'@example.org',disp:null,notif:'3',uw:[{uwid:12,name:'Horizon General Insurance Ltd.',code:u.code,active:1,map:5444}],edit:null}; } return PROF[S.role]; }
SCREENS.profile=c=>{
  const p=prof(); const row=(k,label,val,type)=>`<div class="ir" style="grid-template-columns:150px minmax(0,1fr) auto;align-items:center"><dt>${label}</dt><dd>${p.edit===k?`<input class="inp" id="pe_${k}" value="${esc(val||'')}" ${type==='tel'?'inputmode="numeric" maxlength="10"':''} style="height:36px"><div class="ferr" id="pe_${k}-e" role="alert"></div>`:v(val)}</dd><div class="act">${p.edit===k?`<button class="btn pri sm" data-act="pSave" data-k="${k}" id="pb_${k}">Update</button><button class="btn sec sm" data-act="pCancel">Cancel</button>`:`<button class="btn sec sm" data-act="pEdit" data-k="${k}" aria-label="Edit ${label}" ${p.edit&&p.edit!==k?'disabled':''}>${ic('edit')} Edit</button>`}</div></div>`;
  c.innerHTML=`${pageHead('My profile','Each field is updated on its own. Changes apply right after you save.')}
  <div class="grid g-main"><div class="grid" style="align-content:start"><div class="card"><div class="card-h"><h2>Personal information</h2></div><div class="card-b" style="padding-top:8px"><dl style="margin:0"><div class="ir" style="grid-template-columns:150px 1fr"><dt>Name</dt><dd>${esc(p.name)}</dd></div><div class="ir" style="grid-template-columns:150px 1fr"><dt>Agent ID</dt><dd>${p.agentId}</dd></div>${row('irda','IRDA code',p.irda)}${row('email','Email address',p.email)}${row('mobile','Mobile number',p.mobile,'tel')}<div class="ir" style="grid-template-columns:150px 1fr"><dt>Display name</dt><dd>${v(p.disp)}</dd></div></dl></div></div>
  <div class="card"><div class="card-h"><h2>Mapped underwriters</h2></div><div class="card-b flush"><div class="tw"><table class="tbl stack"><thead><tr><th>Underwriter</th><th>Agent code</th><th>Status</th><th class="r">Action</th></tr></thead><tbody>${p.uw.map(u=>`<tr><td data-l="Underwriter">${esc(u.name)}</td><td data-l="Agent code">${esc(u.code)}</td><td data-l="Status">${badge(u.active?'Active':'Inactive')}</td><td class="act-c"><div class="act"><button class="btn sec sm" data-act="uwEdit" data-m="${u.map}">${ic('edit')} Edit</button></div></td></tr>`).join('')}</tbody></table></div></div></div></div>
  <div class="grid" style="align-content:start"><div class="card"><div class="card-h"><h2>Notification alerts</h2></div><div class="card-b">${fld('pn','Alert setting',`<select class="sel" id="pn">${opt([['1','Option 1'],['2','Option 2'],['3','Option 3']],p.notif)}</select>`,{hint:'Labels will change once the backend confirms what each value means.'})}<div class="fbar"><button class="btn pri sm" data-act="pNotif" id="pnb">Update</button></div></div></div>
  <div class="card"><div class="card-h"><h2>Appearance</h2></div><div class="card-b row"><div class="grow"><b>Dark theme</b><div class="small muted">Applies across the portal.</div></div><button class="tgl" role="switch" aria-checked="${S.theme==='dark'}" aria-label="Dark theme" data-act="theme"></button></div></div></div></div>`;
};
ACT.pEdit=t=>{prof().edit=t.dataset.k;SCREENS.profile($('#content'));$('#pe_'+t.dataset.k).focus();}; ACT.pCancel=()=>{prof().edit=null;SCREENS.profile($('#content'));};
ACT.pSave=async t=>{ const k=t.dataset.k,i=$('#pe_'+k),val=i.value.trim(),e=$('#pe_'+k+'-e'); e.textContent='';
  const rule={irda:[/^[A-Za-z0-9]{4,}$/,'Enter a valid IRDA code.'],email:[/^\S+@\S+\.\S+$/,'Enter a valid email address.'],mobile:[/^[6-9]\d{9}$/,'Enter a valid 10-digit mobile number.']}[k];
  if(!rule[0].test(val)){e.textContent=rule[1];i.classList.add('bad');return;}
  confirmBox('Update '+({irda:'IRDA code',email:'email address',mobile:'mobile number'}[k])+'?','Your new value will replace '+esc(prof()[k])+'.','Update',async()=>{ const b=$('#pb_'+k); b&&b.classList.add('busy'); try{await sim(800);}catch(err){b&&b.classList.remove('busy');toast('err','Update failed','Network error. Nothing was changed.');return;} prof()[k]=val;prof().edit=null;SCREENS.profile($('#content'));toast('ok',{irda:'Agent IRDA code',email:'Agent email',mobile:'Agent mobile'}[k]+' updated successfully'); }); };
ACT.pNotif=async t=>{t.classList.add('busy');try{await sim(700);}catch(e){t.classList.remove('busy');toast('err','Update failed','Network error.');return;}prof().notif=$('#pn').value;t.classList.remove('busy');toast('ok','Agent notification flag updated successfully');};
ACT.uwEdit=t=>{ const u=prof().uw.find(x=>String(x.map)===t.dataset.m); modal({title:'Edit mapped underwriter',body:`<form id="uf" data-submit="uwSave" class="grid">${fld('uu','Underwriter',`<select class="sel" id="uu" name="uw">${opt(INSURERS.filter(x=>Number.isInteger(x[0])).map(x=>[x[0],x[1]]),u.uwid)}</select>`)}${fld('uc','Underwriter agent code',`<input class="inp" id="uc" name="code" value="${esc(u.code)}">`)}${fld('us','Status',`<select class="sel" id="us" name="act">${opt([['1','Active'],['0','Inactive']],String(u.active))}</select>`)}</form>`,foot:`<button class="btn sec" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="uf">Save</button>`}).dataset.m=t.dataset.m; };
SUB.uwSave=async f=>{ if(!f.code.value.trim()){$('#uc-e').textContent='Enter the agent code.';return;} const ov=OVS[OVS.length-1],b=$('.md-f .btn.pri',ov);b.classList.add('busy');try{await sim(800);}catch(e){b.classList.remove('busy');toast('err','Update failed','Network error.');return;}
  const u=prof().uw.find(x=>String(x.map)===ov.dataset.m); u.uwid=+f.uw.value;u.name=INSURERS.find(x=>x[0]==f.uw.value)[1];u.code=f.code.value.trim();u.active=+f.act.value; closeModal(); SCREENS.profile($('#content')); toast('ok','Agent tagging to insurer details updated successfully'); };

/* ===== Support ===== */
SCREENS.support=c=>{
  c.innerHTML=`${pageHead('Help and support','Answers to common questions, or send us a request.')}<div class="grid g-main"><div>${FAQ.map((f,i)=>`<section class="acc"><button class="acc-h" data-act="accToggle" aria-expanded="false">${f[0]}${ic('chevd').replace('class="i','class="i chev')}</button><div class="acc-b hide"><div class="card-b muted">${f[1]}</div></div></section>`).join('')}</div>
  <div class="grid" style="align-content:start"><form class="card" data-submit="ticket" novalidate><div class="card-h"><h2>Raise a request</h2></div><div class="card-b grid">${fld('tc','Category',`<select class="sel" id="tc" name="c">${opt(['Claim query','E-card issue','Policy change','Technical problem'],'','Select category')}</select>`,{req:1})}${fld('tm','Message',`<textarea class="txt" id="tm" name="m" placeholder="How can we help?"></textarea>`,{req:1})}<button class="btn pri" type="submit" id="tbtn">${ic('send')} Send request</button></div></form>
  <div class="card"><div class="card-b grid" style="gap:10px"><div class="row gap8">${ic('phone')} 1860 425 3545</div><div class="row gap8">${ic('mail')} support@ghpltpa.example</div><div class="small muted">Weekdays 9:00 to 18:00 IST</div></div></div></div></div>`;
};
SUB.ticket=async f=>{ let bad=0; if(!f.c.value){$('#tc-e').textContent='Select a category.';bad=1;}else $('#tc-e').textContent=''; if(f.m.value.trim().length<5){$('#tm-e').textContent='Write a few words about the problem.';bad=1;}else $('#tm-e').textContent=''; if(bad) return;
  $('#tbtn').classList.add('busy'); try{await sim(800);}catch(e){$('#tbtn').classList.remove('busy');toast('err','Could not send','Network error.');return;} $('#tbtn').classList.remove('busy'); f.reset(); toast('ok','Request sent','Reference TKT-'+(48200+Math.floor(Math.random()*90))); };

/* ===== Admin ===== */
const AR = ROLES.map(r=>({id:r.id,name:r.label,code:ROLE_META[r.id].code,desc:r.desc,status:'Active'}));
const permCount=id=>Object.keys(S.perms[id]||{}).length;
const featCount=()=>MENUS.reduce((s,m)=>s+m.r.length,0);
SCREENS.admin_dash=c=>{
  const act=AR.filter(r=>r.status==='Active').length, withP=AR.filter(r=>permCount(r.id)).length;
  c.innerHTML=`${pageHead('Admin dashboard','Overview of roles, menus and permissions.')}
  <div class="grid g4 mb16">${[['Total roles',AR.length,'users'],['Total menus',MENUS.length,'menu'],['Total features',featCount(),'sliders'],['Active roles',act,'check','ok'],['Roles with permissions',withP,'lock','ok']].map(k=>`<div class="card kpi"><div class="kpi-i ${k[3]||''}">${ic(k[2],'l')}</div><div><div class="kpi-l">${k[0]}</div><div class="kpi-v">${k[1]}</div></div></div>`).join('')}</div>
  <div class="card"><div class="card-h"><h2>Menus assigned per role</h2><button class="btn ghost sm" data-act="go" data-r="admin_perms">Manage permissions</button></div><div class="card-b">${AR.map(r=>{const n=permCount(r.id);return `<div class="list-i"><div style="width:180px;flex:none">${esc(r.name)}</div><div class="grow" style="background:var(--surface-3);border-radius:6px;height:12px;overflow:hidden"><div style="width:${n/MENUS.length*100}%;height:100%;background:var(--c1);border-radius:6px"></div></div><div class="tnum small muted" style="width:70px;text-align:right">${n} of ${MENUS.length}</div></div>`}).join('')}</div></div>`;
};
SCREENS.admin_roles=c=>{
  c.innerHTML=`${pageHead('Role management','Roles, their codes and the menus they can open.',can('admin_roles','create')?`<button class="btn pri" data-act="roleNew">${ic('plus')} Create role</button>`:'')}<div class="card" id="rolet"></div>`; drawRoles();
};
function drawRoles(){ mountTable('#rolet',{id:'roles',rows:AR.map(r=>({...r,n:permCount(r.id)})),cols:[{k:'name',l:'Role name',f:r=>`<b>${esc(r.name)}</b>`},{k:'code',l:'Role code',cls:'nw'},{k:'desc',l:'Description',cls:'mw'},{k:'n',l:'Assigned menus',r:1},{k:'status',l:'Status',f:r=>badge(r.status)}],
  actions:r=>`<button class="btn sec sm" data-act="roleView" data-id="${r.id}">View</button>${can('admin_roles','edit')?`<button class="btn sec sm" data-act="roleEdit" data-id="${r.id}">Edit</button>`:''}<button class="btn pri sm" data-act="rolePerm" data-id="${r.id}">${ic('lock')} Permissions</button>`}); }
ACT.roleView=t=>{const r=AR.find(x=>x.id===t.dataset.id);modal({title:esc(r.name),sub:r.code,body:Object.entries(S.perms[r.id]||{}).map(([m,rs])=>`<div class="list-i"><div class="grow"><b>${M[m].l}</b><div class="small muted">${M[m].g}</div></div><div class="small muted">${rs.filter(x=>x!=='access').map(x=>RIGHT_LABEL[x]).join(', ')||'Access only'}</div></div>`).join('')||emptyBox('lock','No menus assigned',''),foot:`<button class="btn sec" data-act="closeModal">Close</button>`});};
ACT.rolePerm=t=>{PM.role=t.dataset.id;PM.draft=null;go('admin_perms');};
ACT.roleNew=()=>modal({title:'Create role',body:`<form id="rf" data-submit="roleSave" class="grid">${fld('rn','Role name',`<input class="inp" id="rn" name="n">`,{req:1})}${fld('rc','Role code',`<input class="inp" id="rc" name="c" placeholder="E.G. CORP_AUDITOR">`,{req:1})}${fld('rd','Description',`<input class="inp" id="rd" name="d">`)}</form>`,foot:`<button class="btn sec" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="rf">Create</button>`});
ACT.roleEdit=t=>{const r=AR.find(x=>x.id===t.dataset.id);const ov=modal({title:'Edit role',sub:r.code,body:`<form id="rf" data-submit="roleSave" class="grid">${fld('rn','Role name',`<input class="inp" id="rn" name="n" value="${esc(r.name)}">`,{req:1})}${fld('rd','Description',`<input class="inp" id="rd" name="d" value="${esc(r.desc)}">`)}${fld('rs','Status',`<select class="sel" id="rs" name="s" ${r.id==='admin'?'disabled':''}>${opt(['Active','Inactive'],r.status)}</select>`,{hint:r.id==='admin'?'TPA Admin cannot be deactivated.':''})}</form>`,foot:`<button class="btn sec" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="rf">Save</button>`});ov.dataset.id=r.id;};
SUB.roleSave=async f=>{ const ov=OVS[OVS.length-1]; if(!f.n.value.trim()){$('#rn-e').textContent='Enter a role name.';return;} if(f.c&&!/^[A-Z_]{3,}$/.test(f.c.value.trim())){$('#rc-e').textContent='Use capital letters and underscores, at least 3 characters.';return;}
  const b=$('.md-f .btn.pri',ov);b.classList.add('busy');try{await sim(700);}catch(e){b.classList.remove('busy');toast('err','Could not save','Network error.');return;}
  if(ov.dataset.id){const r=AR.find(x=>x.id===ov.dataset.id);r.name=f.n.value.trim();r.desc=f.d.value.trim();if(f.s&&!f.s.disabled)r.status=f.s.value;auditPush('Edited role',r.code);toast('ok','Role updated',r.name);}
  else{const id='r'+Date.now();AR.push({id,name:f.n.value.trim(),code:f.c.value.trim(),desc:f.d.value.trim(),status:'Active'});S.perms[id]={};auditPush('Created role',f.c.value.trim());toast('ok','Role created',f.n.value.trim());}
  closeModal(); drawRoles(); };
SCREENS.admin_menus=c=>{
  c.innerHTML=`${pageHead('Menu and features','Every menu and the features it exposes. Permissions map to these items by ID.')}<div class="card mb16"><div class="card-b">${fld('mq','Filter menus',`<input class="inp" id="mq" data-in="menuQ" placeholder="Type a menu name">`)}</div></div><div id="menutree"></div>`; drawMenuTree('');
};
INP.menuQ=t=>drawMenuTree(t.value);
function drawMenuTree(q){ q=q.toLowerCase(); const groups=[...new Set(MENUS.map(m=>m.g))]; const h=groups.map(g=>{const ms=MENUS.filter(m=>m.g===g&&(!q||m.l.toLowerCase().includes(q)));return ms.length?`<section class="acc"><div class="acc-h" style="cursor:default">${ic('menu','l')}<div class="grow">${g}</div><span class="chip">${ms.length} menus</span></div><div class="acc-b">${ms.map(m=>`<div class="tree-r">${ic(m.i)}<div class="grow"><b>${m.l}</b> <span class="small muted">ID: ${m.id}</span></div><div class="row wrap gap8">${m.r.map(r=>`<span class="badge draft plain">${RIGHT_LABEL[r]}</span>`).join('')}</div></div>`).join('')}</div></section>`:''}).join('');
  $('#menutree').innerHTML=h||`<div class="card">${emptyBox('search','No menus match','')}</div>`; }

/* permissions editor */
const PM={role:'hr',draft:null,open:new Set(MENUS.map(m=>m.g)),q:''};
const clone=o=>JSON.parse(JSON.stringify(o));
const norm=o=>JSON.stringify(Object.keys(o).sort().map(k=>[k,[...o[k]].sort()]));
function permDirty(){ S.dirty=PM.draft?norm(PM.draft)!==norm(S.perms[PM.role]||{}):false; return S.dirty; }
SCREENS.admin_perms=c=>{
  if(!PM.draft) PM.draft=clone(S.perms[PM.role]||{});
  c.innerHTML=`${pageHead('Role permissions','Choose which menus and actions each role can use. Changes reach users after they sign in again.')}
  <div class="card"><div class="card-h"><div class="row wrap grow" style="gap:16px">${fld('pr','Role',`<select class="sel" id="pr" data-chg="pmRole" style="min-width:220px">${opt(AR.map(r=>[r.id,r.name]),PM.role)}</select>`)}${fld('pq2','Find menu',`<input class="inp" id="pq2" data-in="pmQ" value="${esc(PM.q)}" placeholder="Search menus">`)}</div>
  <div class="row wrap gap8"><button class="btn sec sm" data-act="pmAll">Select all</button><button class="btn sec sm" data-act="pmNone">Deselect all</button><button class="btn sec sm" data-act="pmExp">Expand all</button><button class="btn sec sm" data-act="pmCol">Collapse all</button></div></div>
  <div id="pmlock"></div><div class="card-b" id="pmtree"></div><div class="sticky-save"><span id="pmstat" class="small muted"></span><div class="row gap8"><button class="btn sec" data-act="pmReset" id="pmReset">Reset changes</button><button class="btn pri" data-act="pmSave" id="pmSave">Save permissions</button></div></div></div>`;
  drawPerm();
};
function locked(){return PM.role==='admin';}
function drawPerm(){
  const d=PM.draft, q=PM.q.toLowerCase(), lk=locked(); const groups=[...new Set(MENUS.map(m=>m.g))];
  const st=(rs,all)=>{const n=rs.filter(r=>all.includes(r)).length;return n===0?'none':n===all.length?'all':'some';};
  const cb=(state,attrs,label,bold)=>`<label class="chk" style="padding:4px 0"><input type="checkbox" ${state==='all'?'checked':''} ${state==='some'?'data-ind="1"':''} ${attrs} ${lk?'disabled':''}><span ${bold?'style="font-weight:600"':''}>${label}</span></label>`;
  $('#pmlock').innerHTML=lk?`<div class="alert warn" style="margin:16px 20px 0">${ic('lock')}<div>TPA Admin always has full access and cannot be edited here. This prevents an admin from locking themselves out.</div></div>`:'';
  $('#pmtree').innerHTML=groups.map(g=>{ const ms=MENUS.filter(m=>m.g===g&&(!q||m.l.toLowerCase().includes(q))); if(!ms.length) return '';
    const gAll=ms.flatMap(m=>m.r.map(r=>m.id+'|'+r)), gHave=ms.flatMap(m=>(d[m.id]||[]).map(r=>m.id+'|'+r)); const open=PM.open.has(g)||q;
    return `<div style="margin-bottom:6px"><div class="tree-r">${cb(st(gHave,gAll),`data-act="pmGroup" data-g="${g}"`,g,1)}<button class="icon-btn" style="width:28px;height:28px;margin-left:auto" data-act="pmOpen" data-g="${g}" aria-label="${open?'Collapse':'Expand'} ${g}" aria-expanded="${!!open}">${ic(open?'chevd':'chevr')}</button></div>
    ${open?`<div class="tree-c">${ms.map(m=>{const have=d[m.id]||[];return `<div class="tree-r" style="flex-wrap:wrap;align-items:flex-start">${cb(st(have,m.r),`data-act="pmMenu" data-m="${m.id}"`,m.l,1)}<div class="row wrap" style="gap:4px 18px;margin-left:12px">${m.r.map(r=>cb(have.includes(r)?'all':'none',`data-act="pmRight" data-m="${m.id}" data-x="${r}"`,RIGHT_LABEL[r])).join('')}</div></div>`}).join('')}</div>`:''}</div>`; }).join('')||emptyBox('search','No menus match','');
  $$('#pmtree input[data-ind]').forEach(i=>i.indeterminate=true);
  const dirty=permDirty(); $('#pmstat').textContent=lk?'Read only':dirty?'You have unsaved changes':'No changes'; $('#pmSave').disabled=lk||!dirty; $('#pmReset').disabled=lk||!dirty;
  const n=Object.keys(d).length; $('#pmstat').textContent+=` · ${n} of ${MENUS.length} menus enabled`;
}
const setR=(m,rs)=>{ if(rs.length) PM.draft[m]=rs; else delete PM.draft[m]; };
ACT.pmRight=t=>{const m=t.dataset.m,x=t.dataset.x;let rs=new Set(PM.draft[m]||[]);if(x==='access'){rs.has('access')?rs.clear():rs.add('access');}else{rs.has(x)?rs.delete(x):(rs.add(x),rs.add('access'));}setR(m,[...rs]);drawPerm();};
ACT.pmMenu=t=>{const m=M[t.dataset.m];const have=PM.draft[m.id]||[];setR(m.id,have.length===m.r.length?[]:[...m.r]);drawPerm();};
ACT.pmGroup=t=>{const ms=MENUS.filter(m=>m.g===t.dataset.g);const full=ms.every(m=>(PM.draft[m.id]||[]).length===m.r.length);ms.forEach(m=>setR(m.id,full?[]:[...m.r]));drawPerm();};
ACT.pmOpen=t=>{PM.open.has(t.dataset.g)?PM.open.delete(t.dataset.g):PM.open.add(t.dataset.g);drawPerm();};
ACT.pmExp=()=>{MENUS.forEach(m=>PM.open.add(m.g));drawPerm();}; ACT.pmCol=()=>{PM.open.clear();PM.q='';$('#pq2').value='';drawPerm();};
ACT.pmAll=()=>{MENUS.forEach(m=>PM.draft[m.id]=[...m.r]);drawPerm();}; ACT.pmNone=()=>{PM.draft={};drawPerm();};
ACT.pmReset=()=>{PM.draft=clone(S.perms[PM.role]||{});drawPerm();toast('info','Changes reset');};
INP.pmQ=t=>{PM.q=t.value;drawPerm();};
CHG.pmRole=t=>{ const sw=()=>{PM.role=t.value;PM.draft=clone(S.perms[PM.role]||{});S.dirty=false;drawPerm();}; if(permDirty()){confirmBox('Discard unsaved changes?','Switching role will discard the changes you made to '+esc(AR.find(r=>r.id===PM.role).name)+'.','Discard and switch',sw,true);t.value=PM.role;} else sw(); };
ACT.pmSave=()=>{ const old=S.perms[PM.role]||{}, nw=PM.draft; let add=0,rem=0; new Set([...Object.keys(old),...Object.keys(nw)]).forEach(k=>{const a=new Set(old[k]||[]),b=new Set(nw[k]||[]);b.forEach(x=>{if(!a.has(x))add++});a.forEach(x=>{if(!b.has(x))rem++});});
  const r=AR.find(x=>x.id===PM.role);
  confirmBox('Save permissions for '+esc(r.name)+'?',`<b>${add}</b> permissions will be added and <b>${rem}</b> removed. Users in this role see the change after they sign in again.`,'Save permissions',async()=>{ const b=$('#pmSave'); b.classList.add('busy'); try{await sim(900);}catch(e){b.classList.remove('busy');toast('err','Permissions not saved','The server did not respond. Your edits are still here.');return;}
    S.perms[PM.role]=clone(PM.draft); S.dirty=false; auditPush('Updated permissions','Role: '+r.name+` (+${add} / -${rem})`); toast('ok','Permissions saved',r.name+' now has '+Object.keys(PM.draft).length+' menus.'); drawPerm(); }); };
