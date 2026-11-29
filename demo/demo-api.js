'use strict';
function createDemo(now = new Date(), makeId = () => crypto.randomUUID()) {
  const copy=x=>JSON.parse(JSON.stringify(x));
  const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const dateAt=(m,d)=>iso(new Date(now.getFullYear(),m,d,12));
  const fail=s=>{throw new Error(s)};
  let db, current;
  function reset(){
    const members=[{id:'demo-owner',name:'Thomas van Dijk',email:'thomas@example.invalid',role:'owner',active:1},{id:'demo-admin',name:'Lisa de Vries',email:'lisa@example.invalid',role:'admin',active:1},{id:'demo-member',name:'Mark Jansen',email:'mark@example.invalid',role:'member',active:1}];
    const clients=[{id:'c1',name:'Voorbeeld Vastgoed',contact:'Alex Voorbeeld',email:'alex@example.invalid',phone:'',active:1},{id:'c2',name:'Studio Fictief',contact:'Sam Voorbeeld',email:'sam@example.invalid',phone:'',active:1}];
    const projects=[{code:'P2601',name:'Nieuwbouw woning',rate:8500,active:1,client_id:'c1',budget_minutes:6000,budget_cents:850000},{code:'P2602',name:'Verbouwing kantoor',rate:9000,active:1,client_id:'c2',budget_minutes:4800,budget_cents:720000},{code:'P2603',name:'Ontwerp bedrijfspand',rate:9500,active:1,client_id:'c1',budget_minutes:7200,budget_cents:1140000},{code:'INT',name:'Interne werkzaamheden',rate:0,active:1,client_id:'',budget_minutes:0,budget_cents:0}];
    const activities=[{name:'Ontwerp',kind:'DIRECT'},{name:'Tekenen',kind:'DIRECT'},{name:'Overleg',kind:'DIRECT'},{name:'Administratie',kind:'INDIRECT'},{name:'Reistijd',kind:'DIRECT'}];
    const entries=[];
    let idx=0;
    for(let offset=0;offset<Math.min(now.getMonth()+1,4);offset++){
      const month=now.getMonth()-offset;
      const limit=offset===0?now.getDate():28;
      for(let day=1;day<=limit;day++){
        const d=new Date(now.getFullYear(),month,day,12);
        if(d.getDay()===0||d.getDay()===6)continue;
        for(let j=0;j<3;j++){
          const pattern=(day*7+j*3+offset*5)%10;
          // Part-time days, split shifts, late starts and occasional days off.
          const shifts=[
            [[8*60+30,12*60],[13*60,16*60+30]],
            [[9*60+30,12*60],[12*60+45,16*60]],
            [[10*60+30,14*60+30]],
            [[8*60,11*60],[11*60+30,15*60+30]],
            [[9*60,12*60+30]],
            [[11*60,13*60],[14*60,17*60+30]],
            [[8*60+45,12*60],[13*60,15*60]],
            [[13*60,17*60]],
            [],
            [[9*60,12*60],[13*60,17*60]]
          ][pattern];
          const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
          shifts.forEach(([start,end],k)=>{
            const p=projects[(day+j+offset+k*2)%4],a=p.code==='INT'?activities[3]:activities[(day+j+k)%3];
            const trip=k===0&&day%5===0&&p.code!=='INT';
            entries.push({id:'demo-entry-'+(++idx),rev:1,member_id:members[j].id,project:p.code,date:dateAt(month,day),activity:a.name,kind:a.kind,note:p.code==='INT'?'Interne planning':['Schetsontwerp','Projectafstemming','Uitwerking tekeningen'][(day+j+k)%3],start:clock(start),end:clock(end),minutes:end-start,km:trip?24:0,from_pc:trip?'1234 AB':'',to_pc:trip?'5678 CD':'',return_trip:1});
          });
          if(pattern===8&&(day+j)%2===0)entries.push({id:'demo-entry-'+(++idx),rev:1,member_id:members[j].id,project:'INT',date:dateAt(month,day),activity:'Administratie',kind:'INDIRECT',note:'Korte administratie, zonder vaste tijd',start:'',end:'',minutes:90,km:0,from_pc:'',to_pc:'',return_trip:1});
        }
      }
    }
    if(!entries.some(r=>r.date.slice(0,7)===iso(now).slice(0,7))){
      entries.push({id:'demo-entry-'+(++idx),rev:1,member_id:members[0].id,project:projects[0].code,date:iso(now),activity:'Ontwerp',kind:'DIRECT',note:'Voorbeeldregistratie',start:'09:00',end:'12:00',minutes:180,km:0,from_pc:'',to_pc:'',return_trip:1});
    }
    const billed=entries.filter(r=>r.project==='P2601').slice(-3);
    const claims=billed.length?[{id:'demo-claim',project:'P2601',date:billed[0].date,amount:Math.round(billed.reduce((s,r)=>s+r.minutes,0)/60*8500),status:'sent',method:'hours',reference:'DEMO-001',allocations:billed.map(r=>({id:r.id,minutes:r.minutes}))}]:[];
    db={company:{company:'Studio Boekuur (demo)',slug:'boekuur-demo',mode:'team',rate:8500,logo:''},members,clients,projects,activities,entries,claims,modules:{clients:true,budgets:true,warnings:true},preferences:{},timers:{}};
    current=members[0].id;
  }
  reset();
  const me=()=>db.members.find(m=>m.id===current&&m.active)||fail('Kies een actieve medewerker.');
  const manager=()=>['owner','admin'].includes(me().role);
  const requireManager=()=>{if(!manager())fail('Alleen eigenaar of administratie.');};
  const requireOwner=()=>{if(me().role!=='owner')fail('Alleen de eigenaar.');};
  const billed=id=>db.claims.filter(c=>c.status!=='void').reduce((s,c)=>s+c.allocations.filter(a=>a.id===id).reduce((n,a)=>n+a.minutes,0),0);
  const decorated=()=>db.entries.map(r=>({...r,billed:billed(r.id),member_name:db.members.find(m=>m.id===r.member_id)?.name||'Medewerker'}));
  const projects=()=>db.projects.map(p=>{const used=db.entries.filter(r=>r.project===p.code).reduce((s,r)=>s+r.minutes,0);return manager()?{...p,used_minutes:used,used_cents:Math.round(used/60*(p.rate||db.company.rate)),estimate_available:true}:{code:p.code,name:p.name,active:p.active};});
  const preferences=()=>db.preferences[current]||{stopwatch:true,repeat_entry:true,dark:false};
  function profile(){const m=me();return {...db.company,...m,rate:manager()?db.company.rate:0};}
  function data(year){return {projects:projects(),members:manager()?db.members:[me()],activities:db.activities,entries:decorated().filter(r=>r.date.startsWith(year+'-')&&(manager()||r.member_id===current)),claims:manager()?db.claims.filter(c=>c.date.startsWith(year+'-')):[],clients:manager()?db.clients:[],modules:db.modules,preferences:preferences()};}
  const put=(arr,key,value)=>{const i=arr.findIndex(x=>x[key]===value[key]);if(i<0)arr.push(value);else arr[i]={...arr[i],...value};};
  function request(path,method='GET',b={}){
    if(method==='GET'){
      if(path==='/me')return copy(profile());
      if(path.startsWith('/data?year='))return copy(data(path.split('=')[1]));
      if(path==='/signup/status')return {enabled:false};
      if(path==='/export'){requireManager();return copy({Registraties:decorated(),Projecten:projects(),Declaraties:db.claims.map(({allocations,...c})=>c),Medewerkers:db.members,Klanten:db.clients});}
    }
    if(method!=='POST')fail('Niet beschikbaar in de demo.');
    switch(path){
      case '/entries': {
        const old=db.entries.find(r=>r.id===b.id),p=db.projects.find(p=>p.code===b.project),a=db.activities.find(a=>a.name===b.activity),m=db.members.find(m=>m.id===b.member_id);
        if(!m||!m.active||!p||(!p.active&&old?.project!==p.code)||!a)fail('Kies een actief project, activiteit en medewerker.');
        if(!manager()&&(b.member_id!==current||(old&&old.member_id!==current)))fail('Je kunt alleen je eigen uren wijzigen.');
        if(old&&old.rev!==b.rev)fail('Registratie is gewijzigd.');
        if(old&&billed(old.id))fail('Deze registratie is al toegewezen aan een declaratie. Laat het concept eerst vervallen.');
        let minutes=b.minutes;
        if(b.start||b.end){if(!b.start||!b.end)fail('Vul beide tijden in.');const mm=s=>{const [h,m]=s.split(':').map(Number);return h*60+m;};minutes=mm(b.end)-mm(b.start);}
        if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isInteger(minutes)||minutes<1||minutes>1440||!Number.isFinite(b.km)||b.km<0)fail('Controleer datum, uren en kilometers.');
        put(db.entries,'id',{...b,minutes,kind:a.kind,rev:(old?.rev||0)+1,return_trip:b.return_trip?1:0});break;
      }
      case '/entries/delete':{const r=db.entries.find(r=>r.id===b.id);if(!r||r.rev!==b.rev||(!manager()&&r.member_id!==current)||billed(r.id))fail('Registratie kan niet worden verwijderd.');db.entries=db.entries.filter(x=>x.id!==b.id);break;}
      case '/projects':requireManager();if(!b.code.trim()||!b.name.trim())fail('Vul projectnummer en naam in.');put(db.projects,'code',{...b,active:b.active?1:0});break;
      case '/clients':requireManager();if(!db.modules.clients||!b.name.trim())fail('Klantnaam ontbreekt.');put(db.clients,'id',{...b,id:b.id||makeId(),active:b.active?1:0});break;
      case '/claims':{requireManager();if(!db.projects.some(p=>p.code===b.project)||!Number.isFinite(b.amount)||b.amount<0||!b.allocations.length)fail('Selecteer open uren en een geldig bedrag.');const seen=new Set();for(const a of b.allocations){const r=db.entries.find(x=>x.id===a.id);if(!r||r.project!==b.project||seen.has(a.id)||!Number.isInteger(a.minutes)||a.minutes<=0||a.minutes>r.minutes-billed(r.id))fail('Meer uren toegewezen dan beschikbaar.');seen.add(a.id);}db.claims.push({...b,id:makeId(),status:'draft'});break;}
      case '/claims/status':{requireManager();const c=db.claims.find(c=>c.id===b.id);if(!c||c.status!=='draft'||!['sent','void'].includes(b.status))fail('Ongeldige statuswijziging.');c.status=b.status;break;}
      case '/invites':requireOwner();if(!['admin','member'].includes(b.role))fail('Ongeldige rol.');if(db.members.some(m=>m.email===b.email))fail('Dit account bestaat al.');db.members.push({id:makeId(),name:'Demo '+b.email.split('@')[0],email:b.email,role:b.role,active:1});return {invite:'DEMO – lokaal account toegevoegd; geen e-mail verzonden'};
      case '/members/disable':{requireOwner();const m=db.members.find(m=>m.id===b.id);if(!m||m.role==='owner')fail('Account kan niet worden gedeactiveerd.');m.active=0;break;}
      case '/modules':requireOwner();db.modules={clients:!!b.clients,budgets:!!b.budgets,warnings:!!b.budgets&&!!b.warnings};break;
      case '/preferences':db.preferences[current]={stopwatch:!!b.stopwatch,repeat_entry:!!b.repeat_entry,dark:!!b.dark};break;
      case '/company':requireOwner();if(!b.name.trim()||!Number.isFinite(b.rate)||b.rate<0)fail('Ongeldige bedrijfsgegevens.');Object.assign(db.company,{company:b.name,rate:b.rate,logo:b.logo});break;
      case '/activities':requireOwner();if(!b.name.trim()||!['DIRECT','INDIRECT'].includes(b.kind))fail('Ongeldige activiteit.');put(db.activities,'name',b);break;
      case '/route':if(!/^\d{4}\s?[a-z]{2}$/i.test(b.from)||!/^\d{4}\s?[a-z]{2}$/i.test(b.to))fail('Gebruik twee Nederlandse voorbeeldpostcodes.');return {km:b.from.replace(/\s/g,'').toUpperCase()===b.to.replace(/\s/g,'').toUpperCase()?0:12.5};
      case '/logout':reset();break;
      default:fail('Deze externe functie is uitgeschakeld in de demo.');
    }
    return {ok:true};
  }
  return {request,reset,roles:()=>copy(db.members.filter(m=>m.active)),switchRole:id=>{if(!db.members.some(m=>m.id===id&&m.active))fail('Account niet beschikbaar.');current=id;},timerRead:()=>copy(db.timers[current]||null),timerWrite:t=>{db.timers[current]=copy(t);}};
}
if(typeof module==='object'&&module.exports)module.exports=createDemo;else window.BoekuurDemo=createDemo();
