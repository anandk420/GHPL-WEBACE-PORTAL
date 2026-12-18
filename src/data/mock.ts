/* All records below are fictional prototype data, ported 1:1 from prototype/data.js.
   Real data will come from the Spring Boot APIs via src/services. */
import type { Claim, ClaimStatus, Hospital, ListDef, Member, MenuItem, Notif, Perms, Policy, Right, Role, RoleId, State, Tpa, User } from './types';

interface Family { fid: string; pid: number; pol: string; no: string; emp: string | null; m: [string, string, string, string][] }

export const ROLES: Role[] = [
  {id:'insured', label:'Retail Insured', icon:'user', mobile:'9848011223', desc:'Individual policyholder'},
  {id:'agent', label:'Retail Agent', icon:'briefcase', mobile:'9440089111', desc:'Sells and services retail policies'},
  {id:'emp', label:'Corporate Employee', icon:'users', mobile:'9700112233', desc:'Employee under a group policy'},
  {id:'hr', label:'Corporate HR', icon:'building', mobile:'9700445566', desc:'Manages employees and endorsements'},
  {id:'provider', label:'Provider (hospital)', icon:'hospital', mobile:'9000122334', desc:'Network hospital desk'},
  {id:'insurer', label:'Insurer', icon:'shield', mobile:'9000788990', desc:'Underwriter claims team'},
  {id:'broker', label:'Corporate Broker', icon:'clip', mobile:'9000556677', desc:'Intermediary for corporate clients'},
  {id:'admin', label:'TPA Admin', icon:'lock', mobile:'9000999000', desc:'Administers roles and menus'}
];
export const USERS: Record<RoleId, User> = {
  insured:{name:'Ananya Rao', org:'Retail member', code:'GHRI-20418'},
  agent:{name:'Vikram Chauhan', org:'Sterling Insurance Advisors', code:'ISBS5352'},
  emp:{name:'Karthik Menon', org:'Meridian Software Pvt Ltd', code:'MSP-1482'},
  hr:{name:'Sneha Iyer', org:'Meridian Software Pvt Ltd', code:'MSP-HR-07'},
  provider:{name:'Dr. Arjun Naidu', org:'Lakeview Multispeciality Hospital', code:'HOSP-160702'},
  insurer:{name:'Farah Qureshi', org:'Horizon General Insurance Ltd.', code:'HGI-CL-221'},
  broker:{name:'Rohit Bansal', org:'Sterling Risk Brokers', code:'BRK-3310'},
  admin:{name:'Meera Pillai', org:'Good Health TPA', code:'GHPL-ADM-01'}
};

/* Rights: access, view, create, edit, delete, approve, export */
export const RIGHT_LABEL: Record<Right, string> = {access:'Access menu', view:'View', create:'Create', edit:'Edit', delete:'Delete', approve:'Approve', export:'Export'};
export const MENUS: MenuItem[] = [
  {id:'dashboard', l:'Dashboard', i:'dashboard', g:'Overview', r:['access','view']},
  {id:'policies', l:'Policy details', i:'shield', g:'Policies', r:['access','view','export']},
  {id:'ecards', l:'E-cards', i:'card', g:'Policies', r:['access','view','export']},
  {id:'claims', l:'Claims', i:'file', g:'Claims', r:['access','view','export']},
  {id:'intimate', l:'Intimate a claim', i:'plus', g:'Claims', r:['access','view','create']},
  {id:'preauth', l:'Pre-authorisation', i:'clip', g:'Claims', r:['access','view','create','edit','approve']},
  {id:'approvals', l:'Claim approvals', i:'check', g:'Claims', r:['access','view','approve','export']},
  {id:'settlements', l:'Settlements', i:'rupee', g:'Claims', r:['access','view','export']},
  {id:'employees', l:'Employees', i:'users', g:'Corporate', r:['access','view','create','edit','delete','export']},
  {id:'endorsements', l:'Endorsements', i:'edit', g:'Corporate', r:['access','view','create','edit','approve']},
  {id:'renewals', l:'Renewals', i:'refresh', g:'Corporate', r:['access','view','export']},
  {id:'clients', l:'Clients', i:'briefcase', g:'Intermediary', r:['access','view','create','export']},
  {id:'customers', l:'Customers', i:'users', g:'Intermediary', r:['access','view','create','export']},
  {id:'mis', l:'MIS reports', i:'chart', g:'Reports', r:['access','view','export']},
  {id:'hospitals', l:'Network hospitals', i:'hospital', g:'Network', r:['access','view']},
  {id:'profile', l:'My profile', i:'user', g:'Account', r:['access','view','edit']},
  {id:'support', l:'Help and support', i:'help', g:'Account', r:['access','view','create']},
  {id:'admin_dash', l:'Admin dashboard', i:'dashboard', g:'Administration', p:'admin', r:['access','view']},
  {id:'admin_roles', l:'Role management', i:'users', g:'Administration', p:'admin', r:['access','view','create','edit','delete']},
  {id:'admin_menus', l:'Menu and features', i:'menu', g:'Administration', p:'admin', r:['access','view']},
  {id:'admin_perms', l:'Role permissions', i:'lock', g:'Administration', p:'admin', r:['access','view','edit']},
  {id:'audit', l:'Audit log', i:'clock', g:'Administration', p:'admin', r:['access','view','export']}
];
export const M: Record<string, MenuItem> = Object.fromEntries(MENUS.map(m=>[m.id,m]));
/* shorthand: 'id' = all applicable rights except delete/approve; 'id!' = all; 'id:a,b' = explicit */
export const PERM_SRC: Record<RoleId, string[]> = {
  insured:['dashboard','policies','ecards','claims:access,view,export','intimate','hospitals','profile','support'],
  agent:['dashboard','policies','ecards','claims','mis','hospitals','profile','support'], // Renewals and Customers removed for agents
  emp:['dashboard','policies','ecards','claims:access,view','intimate','hospitals','profile:access,view,edit','support'],
  hr:['dashboard','policies','ecards','claims','employees!','endorsements','renewals','mis','hospitals','profile','support'],
  provider:['dashboard','preauth:access,view,create,edit','claims:access,view','settlements','ecards:access,view','profile','support'],
  insurer:['dashboard','policies','claims','approvals!','endorsements:access,view,approve','renewals','settlements','mis','profile','support'],
  broker:['dashboard','policies','claims','clients','endorsements:access,view,create','renewals','mis','hospitals','profile','support'],
  admin:MENUS.map(m=>m.id+'!')
};
export function buildPerms(): Perms {
  const out: Perms = {};
  for(const [role,list] of Object.entries(PERM_SRC)){
    out[role]={};
    for(const s of list){
      const [idRaw, rs] = s.split(':'); const all=idRaw.endsWith('!'); const id=idRaw.replace('!','');
      const m=M[id]; if(!m) continue;
      out[role][id] = rs ? (rs.split(',') as Right[]) : all ? [...m.r] : m.r.filter(x => x !== 'delete' && x !== 'approve');
    }
  }
  return out;
}
export const ROLE_META: Record<RoleId, { code: string; status: string }> = {
  insured:{code:'RETAIL_INSURED', status:'Active'}, agent:{code:'RETAIL_AGENT', status:'Active'}, emp:{code:'CORP_EMPLOYEE', status:'Active'},
  hr:{code:'CORP_HR', status:'Active'}, provider:{code:'PROVIDER', status:'Active'}, insurer:{code:'INSURER', status:'Active'},
  broker:{code:'CORP_BROKER', status:'Active'}, admin:{code:'TPA_ADMIN', status:'Active'}
};

export const INSURERS: [number, string][] = [[12,'Horizon General Insurance Ltd.'],[14,'The New India Assurance Co. Ltd'],[12.5,'United India Insurance Co. Ltd.'],[22,'CARE Health Insurance Ltd'],[20,'HDFC ERGO Health Insurance Ltd.'],[36,'Niva Bupa Health Insurance Co. Ltd'],[35,'Aditya Birla Health Insurance Co. Ltd.']];

export const POLICIES: Policy[] = [
  {id:397,name:'Corporate Health Secure - Group Floater',holder:'Meridian Software Pvt Ltd',no:'HGI/GMC/2026/784521',from:'2026-04-01',to:'2027-03-31',incep:'2023-04-01',si:500000,bonus:50000,basic:null,premium:6864,net:1250000,withTax:1475000,lives:1482,initial:1210,group:'Employees',uin:'HGIHLGP26012V012526',insurer:'Horizon General Insurance Ltd.',uwId:12,uwCode:'HG',active:1,expired:0,renew:1,ptype:'Floater',pyear:'2026-27',plan:'Plan B',subtype:2,
   room:[{id:'1',type:'ROOM',siPer:'1',siValue:null},{id:'2',type:'ICU',siPer:'2',siValue:null}]},
  {id:398,name:'Corporate Top-up Cover',holder:'Meridian Software Pvt Ltd',no:'HGI/GMC/2026/784522',from:'2026-04-01',to:'2027-03-31',incep:'2023-04-01',si:1500000,bonus:0,basic:null,premium:3120,net:480000,withTax:566400,lives:1482,initial:1210,group:'Employees',uin:'HGIHLGP26013V012526',insurer:'Horizon General Insurance Ltd.',uwId:12,uwCode:'HG',active:1,expired:0,renew:1,ptype:'Super top-up',pyear:'2026-27',plan:'Plan C',subtype:3,
   room:[{id:'1',type:'ROOM',siPer:'0',siValue:7500},{id:'2',type:'ICU',siPer:'0',siValue:12000}]},
  {id:401,name:'Family Medicare Policy - Floater',holder:'Ananya Rao',no:'NIA/FMP/2025/118204',from:'2025-10-01',to:'2026-09-30',incep:'2021-10-01',si:1000000,bonus:100000,basic:14200,premium:21436,net:21436,withTax:25294,lives:4,initial:3,group:'NA',uin:'NIAHLIP25019V012425',insurer:'The New India Assurance Co. Ltd',uwId:14,uwCode:'NI',active:0,expired:1,renew:2,ptype:'Floater',pyear:'2025-26',plan:'Gold',subtype:1,
   room:[{id:'1',type:'ROOM',siPer:'1',siValue:null}]},
  {id:402,name:'Family Medicare Policy - Floater (renewed)',holder:'Ananya Rao',no:'NIA/FMP/2026/118204',from:'2026-10-01',to:'2027-09-30',incep:'2021-10-01',si:1000000,bonus:150000,basic:15300,premium:23110,net:23110,withTax:27270,lives:4,initial:3,group:'NA',uin:'NIAHLIP25019V012425',insurer:'The New India Assurance Co. Ltd',uwId:14,uwCode:'NI',active:1,expired:0,renew:1,ptype:'Floater',pyear:'2026-27',plan:'Gold',subtype:1,
   room:[{id:'1',type:'ROOM',siPer:'1',siValue:null},{id:'2',type:'ICU',siPer:'2',siValue:null}]},
  {id:403,name:'Senior Citizen Care',holder:'Sterling Risk Brokers client pool',no:'CHI/SCC/2026/330019',from:'2026-06-15',to:'2027-06-14',incep:'2026-06-15',si:500000,bonus:0,basic:null,premium:38900,net:38900,withTax:45902,lives:212,initial:180,group:'Retail',uin:'CHIHLIP26044V012526',insurer:'CARE Health Insurance Ltd',uwId:22,uwCode:'CH',active:1,expired:0,renew:0,ptype:'Individual',pyear:'2026-27',plan:'Silver',subtype:0,
   room:[]}
];
export const TPA: Tpa = {id:1,office:'HYDERABAD',a1:'Good Health Insurance TPA Ltd., Plot 60',a2:'Lakeview Plaza, Hitech City Road, Madhapur',city:'HYDERABAD',state:'34',pin:'500081',phone:'040 4000 1234',fax:'1860 425 3545',head:'branch.head@ghpltpa.example',ops:null};

/* Members & e-cards */
export const FAMILIES: Family[] = [
  {fid:'4410021',pid:397,pol:'Corporate Health Secure - Group Floater',no:'HGI/GMC/2026/784521',emp:'MSP-1482',m:[['Karthik Menon','SELF','M','1985-03-14'],['Divya Menon','SPOUSE','F','1988-07-22'],['Aarav Menon','SON','M','2016-11-02'],['Lakshmi Menon','MOTHER','F','1958-01-30']]},
  {fid:'4410022',pid:397,pol:'Corporate Health Secure - Group Floater',no:'HGI/GMC/2026/784521',emp:'MSP-0931',m:[['Rahul Deshpande','SELF','M','1979-09-09'],['Pooja Deshpande','SPOUSE','F','1982-12-18']]},
  {fid:'4410023',pid:398,pol:'Corporate Top-up Cover',no:'HGI/GMC/2026/784522',emp:'MSP-1120',m:[['Imran Sheikh','SELF','M','1990-05-25'],['Nasreen Sheikh','SPOUSE','F','1992-02-11'],['Zoya Sheikh','DAUGHTER','F','2019-08-03']]},
  {fid:'5520101',pid:402,pol:'Family Medicare Policy - Floater (renewed)',no:'NIA/FMP/2026/118204',emp:null,m:[['Ananya Rao','SELF','F','1992-04-17'],['Prakash Rao','SPOUSE','M','1989-10-06'],['Ishaan Rao','SON','M','2020-01-21']]},
  {fid:'5520102',pid:403,pol:'Senior Citizen Care',no:'CHI/SCC/2026/330019',emp:null,m:[['Sulochana Varma','SELF','F','1955-06-02'],['Gopal Varma','SPOUSE','M','1952-03-28']]}
];
export const MEMBERS: Member[] = [];
let _n = 6639300;
FAMILIES.forEach(f => f.m.forEach(([name, rel, g, dob]) => {
  _n+=1; const age=Math.floor((new Date('2026-12-10').getTime() - new Date(dob).getTime())/31557600000);
  MEMBERS.push({ipid:String(123123100+_n%1000),insuredName:name.toUpperCase(),age:String(age),gender:g,empId:f.emp,cardId:'GHNAHYD0'+_n,familyId:f.fid,dob,doj:f.pid<401?'2023-04-01':'2021-10-01',dol:f.pid<401?'2027-03-31':'2027-09-30',policyHolderName:f.pol,policyFrom:f.pid<401?'2026-04-01':f.pid===403?'2026-06-15':'2026-10-01',policyTo:f.pid<401?'2027-03-31':f.pid===403?'2027-06-14':'2027-09-30',policyNo:f.no,relationCode:rel==='SELF'?'0':'1',relationship:rel,grade:f.pid<401?'Grade L3, Optional cover opted - I':null,plantName:f.pid<401?'Hyderabad campus':null,currentPolicyId:String(f.pid)});
}));

/* Claims */
const mkC = (ccn: number, type: string, pi: string, rel: string, self: string, hosp: string, city: string, from: string, to: string, req: number, auth: number, st: ClaimStatus, pid: number, dis: string): Claim => {
  const mem = MEMBERS.find(m => m.insuredName === pi.toUpperCase());
  const sm = MEMBERS.find(m => m.insuredName === self.toUpperCase());
  const p = POLICIES.find(x => x.id === pid)!;
  return {ccn:String(ccn),ccno:'14040'+String(ccn),claimType:type,disease:dis,patientName:pi.toUpperCase(),patientCardId:mem?.cardId,selfName:self.toUpperCase(),selfCardId:sm?.cardId,relation:rel,createdDate:from,hospitalName:hosp,hosCityName:city,hospFrom:from,hospTo:to,stateDesc:st,policyNo:p.no,policyHolderName:p.holder,claimReqAmt:req,authAmt:auth,pid,statusId:st};};
export const CLAIMS: Claim[] = [
  mkC(2867436,'CASHLESS','Divya Menon','SPOUSE','Karthik Menon','Apollo Emergency Hospital, Hyderguda','HYDERABAD','2026-11-16','2026-11-17',93731,68140,'Payment Initiated',397,'Swelling, left knee'),
  mkC(2867901,'REIMBURSEMENT','Karthik Menon','SELF','Karthik Menon','Lakeview Multispeciality Hospital','HYDERABAD','2026-10-02','2026-10-05',124500,118200,'Settled',397,'Viral pneumonia'),
  mkC(2868214,'CASHLESS','Aarav Menon','SON','Karthik Menon','Sunrise Childrens Hospital','HYDERABAD','2026-12-01','2026-12-03',48200,0,'Under Process',397,'Appendicitis'),
  mkC(2868377,'REIMBURSEMENT','Lakshmi Menon','MOTHER','Karthik Menon','Krishna Institute of Medical Sciences','SECUNDERABAD','2026-09-12','2026-09-18',286000,201400,'Deficiency',397,'Cataract surgery, both eyes'),
  mkC(2866120,'CASHLESS','Rahul Deshpande','SELF','Rahul Deshpande','Meridian Care Hospital','PUNE','2026-08-21','2026-08-24',156800,148900,'Settled',397,'Fracture of femur'),
  mkC(2868502,'CASHLESS','Pooja Deshpande','SPOUSE','Rahul Deshpande','Meridian Care Hospital','PUNE','2026-12-04','2026-12-06',72300,0,'Claim Received',397,'Gall bladder stones'),
  mkC(2865009,'REIMBURSEMENT','Imran Sheikh','SELF','Imran Sheikh','City Heart Institute','HYDERABAD','2026-07-10','2026-07-14',410000,0,'Rejected',398,'Coronary angiography'),
  mkC(2868611,'REIMBURSEMENT','Zoya Sheikh','DAUGHTER','Imran Sheikh','Sunrise Childrens Hospital','HYDERABAD','2026-11-28','2026-11-30',22400,0,'Query Raised',398,'Dengue fever'),
  mkC(2867845,'CASHLESS','Ananya Rao','SELF','Ananya Rao','Apollo Emergency Hospital, Hyderguda','HYDERABAD','2026-11-02','2026-11-04',64900,61200,'Approved',402,'Acute gastroenteritis'),
  mkC(2866755,'REIMBURSEMENT','Ishaan Rao','SON','Ananya Rao','Sunrise Childrens Hospital','HYDERABAD','2026-06-09','2026-06-10',18700,16900,'Settled',402,'Tonsillitis'),
  mkC(2868090,'CASHLESS','Sulochana Varma','SELF','Sulochana Varma','Lakeview Multispeciality Hospital','HYDERABAD','2026-11-20','2026-11-27',318000,0,'Under Process',403,'Hip replacement'),
  mkC(2865432,'REIMBURSEMENT','Gopal Varma','SPOUSE','Sulochana Varma','Krishna Institute of Medical Sciences','SECUNDERABAD','2026-08-02','2026-08-06',96400,88000,'Settled',403,'Pacemaker check and cardiac evaluation')
];
export const CLAIM_STATUSES: ClaimStatus[] = ['Claim Received','Under Process','Query Raised','Deficiency','Approved','Payment Initiated','Settled','Rejected'];
export const HEADS: string[] = ['Room Rent','Professional fee','Investigations','Pharmacy','OT Related','Others'];

/* Hospitals */
export const STATES: State[] = [{id:'22',name:'ANDHRA PRADESH'},{id:'34',name:'TELANGANA'},{id:'29',name:'KARNATAKA'},{id:'33',name:'TAMIL NADU'}];
export const CITIES: Record<string, string[]> = {'22':['ANAKAPALLE','VISAKHAPATNAM','VIJAYAWADA'],'34':['HYDERABAD','SECUNDERABAD','WARANGAL'],'29':['BENGALURU','MYSURU'],'33':['CHENNAI','COIMBATORE']};
export const HOSPITALS: Hospital[] = [
  {id:'160702',code:'GH2023160702',name:'ANANYA HOSPITAL-SABBAVARAM',a1:'D No 11-207, beside State Bank, Sabbavaram Road',a2:null,stateId:'22',city:'ANAKAPALLE',pin:'531001',zone:'SOUTH',loc:'URBAN',beds:'30',pre:'7793955380',q:'7793955380',em:'ananya.hospital@example.org',web:null,fax:null,ph:['0891 255 0101']},
  {id:'160711',code:'GH2023160711',name:'SRI VENKATA SAI MULTISPECIALITY HOSPITAL',a1:'Main Road, Anakapalle',a2:'Opp. Bus Stand',stateId:'22',city:'ANAKAPALLE',pin:'531001',zone:'SOUTH',loc:'URBAN',beds:'60',pre:'9100456781',q:'9100456782',em:'preauth@svsai.example.org',web:'https://svsai.example.org',fax:'0891 255 0199',ph:['0891 255 0120','0891 255 0121']},
  {id:'110045',code:'GH2019110045',name:'LAKEVIEW MULTISPECIALITY HOSPITAL',a1:'Plot 14, Lakeview Plaza Road, Madhapur',a2:null,stateId:'34',city:'HYDERABAD',pin:'500081',zone:'SOUTH',loc:'METRO',beds:'220',pre:'9000011222',q:'9000011223',em:'preauth@lakeview.example.org',web:'https://lakeview.example.org',fax:'040 4455 6678',ph:['040 4455 6677','040 4455 6600']},
  {id:'110302',code:'GH2019110302',name:'APOLLO EMERGENCY HOSPITAL-HYDERGUDA',a1:'Hyderguda Main Road',a2:'Near Basheerbagh',stateId:'34',city:'HYDERABAD',pin:'500029',zone:'SOUTH',loc:'METRO',beds:'140',pre:'9000033444',q:'9000033445',em:'claims@apolloem.example.org',web:'https://apolloem.example.org',fax:null,ph:['040 2323 1010']},
  {id:'110377',code:'GH2020110377',name:'SUNRISE CHILDRENS HOSPITAL',a1:'Road No. 12, Banjara Hills',a2:null,stateId:'34',city:'HYDERABAD',pin:'500034',zone:'SOUTH',loc:'METRO',beds:'85',pre:'9000077888',q:'9000077889',em:'tpa@sunrisekids.example.org',web:null,fax:null,ph:['040 6677 8899']},
  {id:'110490',code:'GH2021110490',name:'KRISHNA INSTITUTE OF MEDICAL SCIENCES',a1:'1-8-31/1, Minister Road',a2:'Secunderabad',stateId:'34',city:'SECUNDERABAD',pin:'500003',zone:'SOUTH',loc:'METRO',beds:'450',pre:'9000099100',q:'9000099101',em:'tpadesk@krishnaims.example.org',web:'https://krishnaims.example.org',fax:'040 4488 5501',ph:['040 4488 5500']},
  {id:'120018',code:'GH2018120018',name:'CITY HEART INSTITUTE',a1:'Station Road, Hanamkonda',a2:null,stateId:'34',city:'WARANGAL',pin:'506001',zone:'SOUTH',loc:'URBAN',beds:'75',pre:'9000200300',q:'9000200301',em:'insurance@cityheart.example.org',web:null,fax:null,ph:[]},
  {id:'130055',code:'GH2022130055',name:'NANDI VALLEY HOSPITAL',a1:'80 Feet Road, Indiranagar',a2:null,stateId:'29',city:'BENGALURU',pin:'560038',zone:'SOUTH',loc:'METRO',beds:'180',pre:'9000400500',q:'9000400501',em:'tpa@nandivalley.example.org',web:'https://nandivalley.example.org',fax:'080 4141 2200',ph:['080 4141 2211']},
  {id:'140022',code:'GH2022140022',name:'MARINA COAST HOSPITAL',a1:'Beach Road, Adyar',a2:null,stateId:'33',city:'CHENNAI',pin:'600020',zone:'SOUTH',loc:'METRO',beds:'260',pre:'9000600700',q:'9000600701',em:'claims@marinacoast.example.org',web:'https://marinacoast.example.org',fax:null,ph:['044 4200 1100']}
];
export const QUALITY: [string, string][] = [['NABH accreditation','Accredited (entry level)'],['Valid from','01-Jan-2025'],['Valid to','31-Dec-2027'],['ICU beds','24'],['Operation theatres','6'],['Network type','Cashless']];

/* Dashboard / list data */
export const MONTHS: string[] = ['Jul','Aug','Sep','Oct','Nov','Dec'];
export const MONTH_CLAIMS: number[] = [38,44,41,52,61,47];
export const COMM: [string, number, number][] = [['Approved - Payment under process',172,172],['Claim Received',177,174],['Deficiency',317,368],['Preauth Approved',352,494],['Preauth Denial',13,14],['Preauth Query',129,172],['Preauth received',356,500],['Query Received',6,1],['Settled',357,365]];

export const LISTS: Record<string, ListDef> = {
  preauth:{title:'Pre-authorisation requests',sub:'Cashless requests raised against your hospital.',cols:[['id','Request ID'],['patient','Patient'],['card','GH card ID'],['proc','Procedure'],['amt','Estimate',1],['date','Submitted'],['status','Status']],
    rows:[['PA-88121','Divya Menon','GHNAHYD06639310','Knee arthroscopy',93731,'2026-12-08','Approved'],['PA-88130','Aarav Menon','GHNAHYD06639311','Appendectomy',48200,'2026-12-09','Under Process'],['PA-88134','Pooja Deshpande','GHNAHYD06639315','Laparoscopic cholecystectomy',72300,'2026-12-09','Query Raised'],['PA-88140','Sulochana Varma','GHNAHYD06639323','Total hip replacement',318000,'2026-12-10','Claim Received'],['PA-88141','Gopal Varma','GHNAHYD06639324','Cardiac evaluation',45600,'2026-12-10','Claim Received'],['PA-88102','Rahul Deshpande','GHNAHYD06639313','Fracture fixation',156800,'2026-12-02','Approved'],['PA-88095','Imran Sheikh','GHNAHYD06639316','Angiography',410000,'2026-11-28','Rejected']],
    create:'New request',approve:true},
  settlements:{title:'Settlements',sub:'Payments released against settled claims.',cols:[['id','Payment ref'],['claim','Claim no.'],['payee','Payee'],['amt','Amount',1],['utr','UTR'],['date','Paid on'],['status','Status']],
    rows:[['PAY-50231','140402867901','Lakeview Multispeciality Hospital',118200,'AXISCN1234033712','2026-11-12','Settled'],['PAY-50240','140402866120','Meridian Care Hospital',148900,'HDFCN5521188273','2026-09-18','Settled'],['PAY-50266','140402867436','Apollo Emergency Hospital',68140,'-','2026-12-09','Payment Initiated'],['PAY-50271','140402866755','Ananya Rao',16900,'ICICN2231900145','2026-07-02','Settled'],['PAY-50280','140402865432','Gopal Varma',88000,'SBINN7720041183','2026-09-02','Settled']]},
  approvals:{title:'Claim approvals',sub:'Claims recommended by the TPA awaiting your decision.',cols:[['id','Claim no.'],['insured','Insured'],['hosp','Hospital'],['req','Requested',1],['rec','Recommended',1],['date','Received'],['status','Status']],
    rows:[['140402868214','Aarav Menon','Sunrise Childrens Hospital',48200,44800,'2026-12-03','Under Process'],['140402868502','Pooja Deshpande','Meridian Care Hospital',72300,66500,'2026-12-06','Under Process'],['140402868090','Sulochana Varma','Lakeview Multispeciality Hospital',318000,289000,'2026-11-28','Under Process'],['140402867845','Ananya Rao','Apollo Emergency Hospital',64900,61200,'2026-11-05','Approved'],['140402865009','Imran Sheikh','City Heart Institute',410000,0,'2026-07-18','Rejected']],approve:true},
  employees:{title:'Employees',sub:'Covered employees and their dependants.',cols:[['id','Emp ID'],['name','Name'],['dept','Department'],['dep','Dependants',1],['pol','Policy'],['doj','Joined'],['status','Status']],
    rows:[['MSP-1482','Karthik Menon','Engineering',3,'Group Floater','2023-04-01','Active'],['MSP-0931','Rahul Deshpande','Finance',1,'Group Floater','2019-06-17','Active'],['MSP-1120','Imran Sheikh','Operations',2,'Top-up Cover','2021-02-08','Active'],['MSP-1301','Nidhi Kapoor','Design',0,'Group Floater','2024-01-15','Active'],['MSP-1377','Suresh Babu','Engineering',4,'Group Floater','2024-08-19','Active'],['MSP-0745','Harini Raghavan','People',2,'Group Floater','2018-03-12','Active'],['MSP-1410','Vivek Joshi','Sales',1,'Group Floater','2025-02-03','Pending'],['MSP-0618','Lata Pradhan','Finance',3,'Group Floater','2017-09-25','Exited']],
    create:'Add employee',del:true,edit:true},
  endorsements:{title:'Endorsements',sub:'Member additions, deletions and corrections.',cols:[['id','Request ID'],['type','Type'],['emp','Employee'],['eff','Effective from'],['prem','Premium impact',1],['date','Raised'],['status','Status']],
    rows:[['END-2026-0412','Add member','Karthik Menon',  '2026-12-15',2840,'2026-12-05','Under Process'],['END-2026-0409','Delete member','Lata Pradhan','2026-12-01',-4120,'2026-12-01','Approved'],['END-2026-0415','Correction','Imran Sheikh','2026-12-10',0,'2026-12-08','Claim Received'],['END-2026-0402','Add member','Vivek Joshi','2026-11-20',6864,'2026-11-18','Approved'],['END-2026-0420','Add member','Nidhi Kapoor','2027-01-01',6864,'2026-12-09','Under Process']],
    create:'New endorsement',approve:true},
  renewals:{title:'Renewals',sub:'Policies approaching expiry and renewal progress.',cols:[['pol','Policy'],['client','Holder'],['due','Renewal due'],['prem','Expiring premium',1],['lives','Lives',1],['status','Status']],
    rows:[['Corporate Health Secure','Meridian Software Pvt Ltd','2027-03-31',1475000,1482,'Under Process'],['Senior Citizen Care','Pooled retail','2027-06-14',45902,212,'Claim Received'],['Family Medicare Policy','Ananya Rao','2027-09-30',27270,4,'Approved'],['Group Mediclaim','Orchid Textiles','2026-12-31',2210000,640,'Query Raised'],['Group Mediclaim','Vega Logistics','2027-01-18',980000,310,'Under Process']]},
  clients:{title:'Clients',sub:'Corporate clients under your book.',cols:[['name','Client'],['pols','Policies',1],['lives','Lives',1],['prem','Annual premium',1],['renew','Next renewal'],['status','Status']],
    rows:[['Meridian Software Pvt Ltd',2,1482,2041400,'2027-03-31','Active'],['Orchid Textiles',1,640,2210000,'2026-12-31','Renewal due'],['Vega Logistics',1,310,980000,'2027-01-18','Renewal due'],['Blue Harbour Foods',2,880,1720000,'2027-05-02','Active'],['Quill Education Trust',1,205,410000,'2027-08-11','Active']],create:'Add client'},
  customers:{title:'Customers',sub:'Retail customers you service.',cols:[['name','Customer'],['pols','Policies',1],['si','Sum insured',1],['prem','Premium',1],['renew','Next renewal'],['status','Status']],
    rows:[['Ananya Rao',1,1000000,23110,'2027-09-30','Active'],['Sulochana Varma',1,500000,45902,'2027-06-14','Active'],['Dev Malhotra',2,1500000,38200,'2026-12-28','Renewal due'],['Kavita Nair',1,700000,19950,'2027-02-14','Active'],['Arun Bhatia',1,500000,17400,'2026-12-20','Renewal due']],create:'Add customer'},
  audit:{title:'Audit log',sub:'Sensitive administration and document access events.',cols:[['time','Time'],['user','User'],['act','Action'],['ent','Entity']],
    rows:[['2026-12-10 09:42','Meera Pillai','Viewed role permissions','Role: Corporate HR'],['2026-12-09 17:10','Meera Pillai','Updated permissions','Role: Retail Agent (+MIS reports)'],['2026-12-09 11:05','Rohit Bansal','Downloaded MIS report','Claims report'],['2026-12-08 15:31','Dr. Arjun Naidu','Opened claim documents','Claim 140402867436'],['2026-12-08 10:12','Sneha Iyer','Created endorsement','END-2026-0420']]}
};
export const NOTIFS: Notif[] = [
  {t:'Claim 140402867436: payment initiated',s:'2 hours ago',u:1},{t:'Query letter received for claim 140402868377',s:'Yesterday',u:1},
  {t:'Policy renewal reminder: Family Medicare Policy',s:'3 days ago',u:0},{t:'New network hospital added in Hyderabad',s:'1 week ago',u:0}
];
export const FAQ: [string, string][] = [
  ['How do I download an e-card?','Open E-cards, search by name, card ID or policy number, then choose View to see every family member and download each card.'],
  ['What does the claim status "Deficiency" mean?','Documents are missing or unclear. Open the claim, check Letters for the deficiency letter, and upload the requested papers.'],
  ['How long does cashless approval take?','Most pre-authorisations are answered within a few hours of a complete request.'],
  ['How do I change my registered mobile number?','Go to My profile and use Update next to Mobile number. Each field is saved on its own.']
];
