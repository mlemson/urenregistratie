/* LA uren en kilometers · data blijven eigendom van de gebruiker. */
(() => {
'use strict';
const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const DEFAULT_ACTIVITIES=['1 ontwerp','2 def ontwerp','3 bouwaanvraag','4 esth begeleiding','Bespreking','Offertes','Acquisitie','Administratie /boekh','Scholing / meeting','Overig'];
const DB_VERSION=4;
function fallbackStore(name){try{const st=window[name];if(st){st.getItem('la-storage-check');return st;}}catch(e){}const cache={};return {getItem:k=>cache[k]??null,setItem:(k,v)=>{cache[k]=String(v)},removeItem:k=>{delete cache[k]}};}
const safeLocal=fallbackStore('localStorage');
const safeSession=fallbackStore('sessionStorage');
const SESSION_PASSWORD_KEY='la-stack-session-password';
function rememberCloudPassword(password){safeSession.setItem(SESSION_PASSWORD_KEY,password);}
function forgetCloudPassword(){safeSession.removeItem(SESSION_PASSWORD_KEY);}
const FIELDS={
 Projecten:['Projectnummer','Omschrijving','Actueel','Uurtarief','Prijsafspraak','Contractbedrag','Opmerking','KlantId','BudgetUren','BudgetEuro'],
 Klanten:['Id','Naam','Contactpersoon','Email','Telefoon','Actueel'],
 Activiteiten:['Naam','SoortUren'],
 Registraties:['Id','Datum','Begintijd','Eindtijd','Projectnummer','Activiteit','Omschrijving','Uren','SoortUren','VanPostcode','NaarPostcode','Retour','Km','ReistijdMinuten','KmMethode','OdometerBegin','OdometerEind','WerkelijkVertrek','WerkelijkeBestemming','RouteOpmerking','FacturatieStatus','VroegerGedeclareerdeUren','BronMaand','BronRij','Aangemaakt','Gewijzigd'],
 Declaraties:['Id','Projectnummer','Datum','Kenmerk','Status','Methode','Uurtarief','Percentage','Grondslag','BedragExBtw','BtwPercentage','Opmerking','Aangemaakt'],
 Declaratieregels:['Id','DeclaratieId','RegistratieId','Uren','Omschrijving'],
 HistorischeDeclaraties:['Projectnummer','BronKolom','Brontitel','Waarde','BronRij'],
 Instellingen:['Sleutel','Waarde'],
 Mutaties:['Id','Tijdstip','Actie','Type','ObjectId','Details']
};
const $=id=>document.getElementById(id);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{let s=typeof v==='number'?v:String(v??'').replace(',','.');let n=Number(s);return Number.isFinite(n)?n:0};
const money=n=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(num(n));
const dec=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2,minimumFractionDigits:0}).format(num(n));
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const uid=()=> globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const normalizedProject=s=>String(s??'').trim().toUpperCase();
const yearFromDate=d=>parseInt(String(d||'').slice(0,4),10);
const monthOf=r=>r.Datum?Number(r.Datum.slice(5,7)):num(r.BronMaand);
const sourceRows=r=>Number.isFinite(num(r.Uren))&&num(r.Uren)>0;
const round=n=>Math.round(n*100)/100;
function defaultDB(year){return {schema:DB_VERSION,year,Projecten:[],Klanten:[],Activiteiten:DEFAULT_ACTIVITIES.map(a=>({Naam:a,SoortUren:/Administratie|Scholing|Acquisitie/i.test(a)?'INDIRECT':'DIRECT'})),Registraties:[],Declaraties:[],Declaratieregels:[],HistorischeDeclaraties:[],Instellingen:[{Sleutel:'StandaardUurtarief',Waarde:'0'},{Sleutel:'KilometerTarief',Waarde:year===2026?'0.25':''},{Sleutel:'Bedrijfsnaam',Waarde:'Lemson Architecten'}],Mutaties:[]};}
function cleanDB(data,year){let b=defaultDB(year);if(!data||typeof data!=='object')return b;for(const k of Object.keys(FIELDS)){if(Array.isArray(data[k]))b[k]=data[k].map(r=>({...r}));}b.year=year;b.schema=DB_VERSION;return b;}
function stored(y){try{let s=safeLocal.getItem(`la-db-${y}`);return s?cleanDB(JSON.parse(s),y):null;}catch(e){return null;}}
function initDB(y){return stored(y)||((y===2026&&window.LA_SEED)?cleanDB(window.LA_SEED,2026):defaultDB(y));}
const app={year:2026,db:null,page:'overzicht',dashboardMonth:11,dashboardMore:false,month:11,agendaDate:today(),agendaMode:'werkweek',agendaProject:'',agendaKind:'',agendaSelected:'',projectFilter:'actueel',projectQuery:'',billingProject:'',billMethod:'',billHours:{},billReference:'',billNote:'',billOverride:'',billPercentage:0,billBase:0,showLegacy:false,showAllEntries:false,wizard:null,projectWizard:null,archiveYear:2026,monthProject:'',cloud:{url:safeLocal.getItem('la-stack-url')||'',password:safeSession.getItem(SESSION_PASSWORD_KEY)||'',etag:'',connected:false,dirty:false,busy:false,conflict:false},notifying:false};
const pendingKey=y=>`la-pending-${y}`;
const syncedKey=y=>`la-last-synced-${y}`;
const hasPending=y=>safeLocal.getItem(pendingKey(y))==='1';
const recoveryKey=y=>`la-recovery-${y}`;
function requireLogin(){if(app.cloud.connected&&!cloudConnecting)return true;notify('Log eerst in om gegevens te wijzigen.',true);return false;}
function preserveLocalRecovery(year){
 const original=safeLocal.getItem(`la-db-${year}`);
 if(!original||(!hasPending(year)&&safeLocal.getItem(syncedKey(year))))return false;
 try{safeLocal.setItem(recoveryKey(year),original);return true;}
 catch(e){try{downloadBytes(workbookBytes(cleanDB(JSON.parse(original),year),year),`LA-Uren-Km-${year}-HERSTEL.xlsx`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');return true;}catch(e2){return false;}}
}
function downloadRecovery(){
 if(!requireLogin())return;
 try{const raw=safeLocal.getItem(recoveryKey(app.year));if(!raw)throw Error('Geen lokale herstelkopie beschikbaar.');
 downloadBytes(workbookBytes(cleanDB(JSON.parse(raw),app.year),app.year),`LA-Uren-Km-${app.year}-HERSTEL.xlsx`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}
 catch(e){notify(e.message,true);}
}
let localRevision=0;
app.db=initDB(app.year);
function setting(k){return app.db.Instellingen.find(x=>x.Sleutel===k)?.Waarde??'';}
function setSetting(k,v){let s=app.db.Instellingen.find(x=>x.Sleutel===k);if(!s){s={Sleutel:k,Waarde:String(v)};app.db.Instellingen.push(s);}else s.Waarde=String(v);}
const dateLabel=(iso)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(iso||'')))return 'Datum onbekend';
 const d=new Date(iso+'T12:00:00');return Number.isNaN(+d)?'Datum onbekend':new Intl.DateTimeFormat('nl-NL',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'}).format(d).replace(/\.$/,'');};
const logoValue=()=>{const v=setting('Bedrijfslogo');return /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<31000?v:'';};
let pendingLogo=null;
function renderBrand(){
 const name=app.cloud.connected?(setting('Bedrijfsnaam').trim()||'Lemson Architecten'):'Urenregistratie';
 const el=document.getElementById('brandName'),icon=document.getElementById('brandIcon');if(!el||!icon)return;
 el.textContent=name;document.title=`${name} · Uren en kilometers`;
 const v=app.cloud.connected?logoValue():'';if(v){icon.textContent='';const im=document.createElement('img');im.alt='Bedrijfslogo';im.src=v;icon.appendChild(im);icon.classList.add('has-logo');}
 else {icon.classList.remove('has-logo');icon.textContent=(name.match(/\b[\p{L}\p{N}]/gu)||['L','A']).slice(0,2).join('').toUpperCase();}
}
function showLogoPreview(){const el=$('brandLogoPreview');if(!el)return;const value=pendingLogo===null?logoValue():pendingLogo;
 el.innerHTML=value?`<img src="${E(value)}" alt="Voorbeeld logo">`:'Geen afbeelding gekozen';}
async function prepareLogo(file){if(!requireLogin())return;const logoYear=app.year;
 if(!file)return; if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Gebruik PNG, JPG of WebP.');
 if(file.size>6*1024*1024)throw Error('Het logo mag maximaal 6 MB zijn.');
 const url=URL.createObjectURL(file);let img;
 try{img=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Logo kon niet worden gelezen.'));im.src=url;});}
 finally{URL.revokeObjectURL(url);}
 let scale=Math.min(1,360/img.width,160/img.height),v='';
 for(let n=0;n<7;n++){
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  v=c.toDataURL('image/webp',.82);if(!v.startsWith('data:image/webp'))v=c.toDataURL('image/png');
  if(v.length<22000){if(app.cloud.connected&&app.year===logoYear){pendingLogo=v;showLogoPreview();}return;}scale*=.7;
 }
 throw Error('Logo te groot na verkleinen. Kies een eenvoudiger afbeelding.');
}
function saveBrand(){if(!requireLogin())return;const name=$('businessName')?.value.trim();if(!name||name.length>100){notify('Vul een bedrijfsnaam in van maximaal 100 tekens.',true);return;}
 setSetting('Bedrijfsnaam',name);if(pendingLogo!==null)setSetting('Bedrijfslogo',pendingLogo);
 pendingLogo=null;audit('Gewijzigd','Instellingen','Bedrijfsidentiteit','Bedrijfsnaam of logo');persist();render();notify('Naam en logo bewaard.',false,true);
}
function project(n){return app.db.Projecten.find(p=>normalizedProject(p.Projectnummer)===normalizedProject(n));}
function projectName(n){return project(n)?.Omschrijving||'Onbekend project';}
function isActive(p){return !/^(n|nee|false|0)$/i.test(String(p.Actueel||'J'));}
function tariff(p){return num(p?.Uurtarief)||num(setting('StandaardUurtarief'));}
function regHours(r){return num(r.Uren);}
function claimActive(d){return !['vervallen','teruggedraaid'].includes(String(d.Status||'').toLowerCase());}
function allocations(rid){let ids=new Set(app.db.Declaraties.filter(claimActive).map(d=>d.Id));return round(app.db.Declaratieregels.filter(d=>d.RegistratieId===rid&&ids.has(d.DeclaratieId)).reduce((s,d)=>s+num(d.Uren),0));}
function availableHours(r){return Math.max(0,round(regHours(r)-num(r.VroegerGedeclareerdeUren)-allocations(r.Id)));}
function availableEntries(p){return app.db.Registraties.filter(r=>normalizedProject(r.Projectnummer)===normalizedProject(p)&&String(r.FacturatieStatus||'').trim().toLowerCase()==='open'&&availableHours(r)>0).sort((a,b)=>String(b.Datum).localeCompare(String(a.Datum)));}
function unknownEntries(p){return app.db.Registraties.filter(r=>normalizedProject(r.Projectnummer)===normalizedProject(p)&&(!String(r.FacturatieStatus||'').trim()||String(r.FacturatieStatus||'').trim().toLowerCase()==='onbekend')&&regHours(r)>0).sort((a,b)=>String(b.Datum).localeCompare(String(a.Datum))||String(b.Aangemaakt||'').localeCompare(String(a.Aangemaakt||'')));}
function audit(action,type,id,details){app.db.Mutaties.push({Id:uid(),Tijdstip:new Date().toISOString(),Actie:action,Type:type,ObjectId:id,Details:typeof details==='string'?details:JSON.stringify(details)});}
function persist(){if(!requireLogin())return;try{safeLocal.setItem(`la-db-${app.year}`,JSON.stringify(app.db));safeLocal.setItem(pendingKey(app.year),'1');localRevision++;app.cloud.dirty=true;syncStatus();if(app.cloud.connected&&!app.cloud.conflict) queueSave();}catch(e){notify('Opslaan op dit apparaat mislukt. Exporteer het bestand.',true);}}
let saveTimer=null;
function queueSave(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>saveCloud(),1000);}
function syncStatus(){
 const signedIn=app.cloud.connected, label=signedIn?'Ingelogd':'Niet ingelogd';
 const color=!signedIn?'amber':app.cloud.conflict?'red':app.cloud.dirty||app.cloud.busy?'amber':'';
 const detail=!signedIn?'Inloggen met STACK':app.cloud.conflict?'Versieconflict · opnieuw inloggen':app.cloud.busy?'Opslaan…':app.cloud.dirty?'Nog niet op STACK opgeslagen':'STACK bijgewerkt';
 $('syncLabel').textContent=label;$('syncDot').className=`dot ${color}`;
 $('syncButton').title=detail;
 const info=$('syncDetail');if(info){info.textContent=signedIn?detail:'';info.hidden=!signedIn;}
 $('fileName').textContent=signedIn?`LA-Uren-Km-${app.year}.xlsx`:'';
 $('footerHint').textContent=signedIn?'Moederbestand op STACK':'';
}
function notify(message,error=false,ok=false){const el=$('notice');el.textContent=message;el.className='notice'+(error?' error':ok?' ok':'');el.hidden=false;clearTimeout(app.notifying);app.notifying=setTimeout(()=>{el.hidden=true},8500);}
function eventRender(){document.querySelectorAll('.tab').forEach(b=>{b.classList.toggle('active',b.dataset.page===app.page)});$('year').value=String(app.year);syncStatus();render();}
function pageTitle(title,caption='',actions=''){return `<div class="page-top"><div><h1>${title}</h1>${caption?`<p>${caption}</p>`:''}</div>${actions?`<div class="actions">${actions}</div>`:''}</div>`;}
function b(text,action,cls='',attrs=''){return `<button type="button" class="btn ${cls}" data-action="${action}" ${attrs}>${text}</button>`;}
function currentMonthRegs(){return app.db.Registraties.filter(r=>monthOf(r)===app.month&&(!r.Datum||yearFromDate(r.Datum)===app.year)).sort((a,b)=>String(b.Datum).localeCompare(String(a.Datum))||String(b.Aangemaakt).localeCompare(String(a.Aangemaakt)));}
function monthStats(){let rs=currentMonthRegs();return {hours:round(rs.reduce((s,r)=>s+regHours(r),0)),km:round(rs.reduce((s,r)=>s+num(r.Km),0)),yearHours:round(app.db.Registraties.reduce((s,r)=>s+regHours(r),0))};}
function initWizard(editId=''){let reg=editId?app.db.Registraties.find(r=>r.Id===editId):null;app.wizard={step:0,id:editId,Datum:reg?.Datum|| (today().startsWith(`${app.year}-`)?today():`${app.year}-${String(app.month).padStart(2,'0')}-01`),Projectnummer:reg?.Projectnummer||'',Activiteit:reg?.Activiteit||'',Uren:reg?.Uren??'',Omschrijving:reg?.Omschrijving||'',hasRide:!!num(reg?.Km),VanPostcode:reg?.VanPostcode||setting('StandaardVertrekPostcode')||'',NaarPostcode:reg?.NaarPostcode||'',Retour:reg?.Retour!=='Nee',Km:reg?.Km||'',ReistijdMinuten:reg?.ReistijdMinuten||'',KmMethode:reg?.KmMethode||'',SoortUren:reg?.SoortUren||'',OdometerBegin:reg?.OdometerBegin||'',OdometerEind:reg?.OdometerEind||'',WerkelijkVertrek:reg?.WerkelijkVertrek||'',WerkelijkeBestemming:reg?.WerkelijkeBestemming||'',RouteOpmerking:reg?.RouteOpmerking||''};}
function wizardSummary(w){let t=[];if(w.Datum)t.push(dateLabel(w.Datum));if(w.Projectnummer)t.push(w.Projectnummer);if(w.Activiteit)t.push(w.Activiteit);if(w.Uren)t.push(`${dec(w.Uren)} uur`);return t.map(x=>`<span>${E(x)}</span>`).join('');}
function stepMarkup(w){const s=w.step;let question='',content='',hint='';const field=(title,control,extra='')=>`<div class="field"><label>${title}</label>${control}${extra?`<small>${extra}</small>`:''}</div>`;
if(s===0){question='Op welke datum?';content=field('Datum',`<input id="wizValue" type="date" value="${E(w.Datum)}" max="${app.year}-12-31" min="${app.year}-01-01">`);}
if(s===1){question='Voor welk project?';let pro=[...app.db.Projecten].sort((a,b)=>Number(isActive(b))-Number(isActive(a))||String(a.Projectnummer).localeCompare(String(b.Projectnummer),'nl',{numeric:true}));content=field('Projectnummer',`<select id="wizValue" class="focus-input"><option value="">Kies project</option>${pro.map(p=>`<option value="${E(p.Projectnummer)}" ${normalizedProject(w.Projectnummer)===normalizedProject(p.Projectnummer)?'selected':''}>${E(p.Projectnummer)} · ${E(p.Omschrijving)}</option>`).join('')}</select>`)+(w.Projectnummer?`<p class="tagline">${E(projectName(w.Projectnummer))}</p>`:'')+`<button class="link-btn" type="button" data-action="new-project">+ Nieuw project</button>`;}
if(s===2){question='Wat heb je gedaan?';let opts=app.db.Activiteiten.map(a=>a.Naam);if(w.Activiteit&&!opts.includes(w.Activiteit))opts.unshift(w.Activiteit);content=field('Activiteit',`<select id="wizValue" class="focus-input"><option value="">Kies activiteit</option>${opts.map(a=>`<option value="${E(a)}" ${w.Activiteit===a?'selected':''}>${E(a)}</option>`).join('')}</select>`);}
if(s===3){question='Hoeveel uur?';content=field('Uren',`<input id="wizValue" class="focus-input" type="number" min="0" max="24" step="0.25" inputmode="decimal" placeholder="Bijv. 2,5" value="${E(w.Uren)}">`,'Een kwartier is 0,25 uur');}
if(s===4){question='Nog een toelichting?';content=field('Omschrijving · optioneel',`<textarea id="wizValue" placeholder="Korte toelichting">${E(w.Omschrijving)}</textarea>`);}
if(s===5){question='Kilometers gereden?';content=`<div class="actions">${b('Nee, opslaan','wizard-no-ride','primary')}${b('Ja, rit toevoegen','wizard-yes-ride')}</div>`;}
if(s===6){question='Waar vertrok je?';content=field('Postcode vertrek',`<input id="wizValue" class="focus-input" autocomplete="postal-code" placeholder="7462 MR" value="${E(w.VanPostcode)}">`,'Postcode of volledig adres');}
if(s===7){question='Waar ging je naartoe?';content=field('Postcode bestemming',`<input id="wizValue" class="focus-input" autocomplete="postal-code" placeholder="7511 AB" value="${E(w.NaarPostcode)}">`)+`<label class="check"><input type="checkbox" id="wizReturn" ${w.Retour?'checked':''}> Heen en terug</label><p class="subnote">Je kunt de afstand bij de volgende stap controleren.</p>`;}
if(s===8){question='Controleer de afstand';content=field('Kilometers totaal',`<input id="wizValue" class="focus-input" type="number" min="0" step="0.1" placeholder="Vul kilometers in" value="${E(w.Km)}">`)+`<div class="route-result" id="routeInfo">${w.Km?`${dec(w.Km)} km · ${E(w.KmMethode||'handmatig')}`:'Afstand wordt berekend of kan handmatig worden ingevuld.'}</div>`+`<details><summary class="link-btn">Ritgegevens aanvullen</summary><div class="divider"></div><div class="field"><label>Werkelijk vertrekadres</label><input id="rideStart" value="${E(w.WerkelijkVertrek)}"></div><div class="field"><label>Werkelijk aankomstadres</label><input id="rideEnd" value="${E(w.WerkelijkeBestemming)}"></div><div class="rowform"><div class="field"><label>Km-stand vertrek</label><input type="number" id="rideOdoStart" value="${E(w.OdometerBegin)}"></div><div class="field"><label>Km-stand aankomst</label><input type="number" id="rideOdoEnd" value="${E(w.OdometerEind)}"></div></div><div class="field"><label>Afwijkende route / toelichting</label><input id="rideRoute" value="${E(w.RouteOpmerking)}"></div><div class="field"><label>Reistijd (minuten)</label><input type="number" id="rideMinutes" min="0" value="${E(w.ReistijdMinuten)}"></div></details>`;}
let controls=s===5?'':`<div class="step-actions">${b('Vorige','wizard-back','ghost',s===0?'disabled':'')}<div class="actions">${s===4?b('Overslaan','wizard-skip'):''}${s===8?b('Opslaan','wizard-save','primary'):b('Verder','wizard-next','primary')}</div></div>`;
return `<div class="card"><div class="card-pad"><div class="step-marker">${w.id?'Registratie aanpassen':'Nieuwe registratie'} · ${Math.min(s+1,9)} / 9</div><div class="progress"><span style="width:${(s+1)/9*100}%"></span></div><div class="summary-tags">${wizardSummary(w)}</div><div class="guided-input"><h2 class="question">${question}</h2>${content}<div class="form-error" id="wizError"></div></div>${controls}${s===5?`<div class="step-actions">${b('Vorige','wizard-back','ghost')}</div>`:''}${w.id?`<div style="margin-top:12px">${b('Registratie verwijderen','delete-entry','small danger',`data-id="${E(w.id)}"`)}</div>`:''}</div></div>`;}
function renderRegistration(){const m=monthStats();const openHint=!app.db.Projecten.length?'<div class="card card-pad" style="margin-bottom:18px"><strong>Open het Excel-moederbestand</strong><p class="tagline">Importeer de urenregistratie 2026 of verbind STACK om te beginnen.</p><div class="actions"><button class="btn primary" data-action="open-first-import">Excel openen</button><button class="btn" data-action="open-stack-settings">STACK verbinden</button></div></div>':'';const entries=currentMonthRegs(),shown=app.showAllEntries?entries:entries.slice(0,6);let caption=`${MONTHS[app.month-1]} ${app.year}`;$('app').innerHTML=pageTitle('Registreren',caption,`<div class="month-nav">${b('‹','prev-month','small')}<span>${MONTHS[app.month-1]} ${app.year}</span>${b('›','next-month','small')}</div>`)+openHint+`<div class="kpis"><div class="kpi"><span>Uren deze maand</span><strong>${dec(m.hours)}</strong></div><div class="kpi"><span>Kilometers</span><strong>${dec(m.km)}</strong></div><div class="kpi"><span>Uren dit jaar</span><strong>${dec(m.yearHours)}</strong></div></div><div class="two-col"><div>${stepMarkup(app.wizard)}</div><div class="card"><div class="section-head"><h2>Registraties · ${MONTHS[app.month-1]}</h2><span class="muted">${entries.length} regels</span></div>${entries.length?`<div class="stack-list">${shown.map(r=>`<div class="entry"><div class="entry-day">${r.Datum?String(Number(r.Datum.slice(-2))).padStart(2,'0'):'—'}<small>${r.Datum?MONTHS[monthOf(r)-1].slice(0,3):'geen datum'}</small></div><div class="entry-label"><strong>${E(r.Activiteit||'Werkzaamheden')}</strong><small class="entry-full-date">${E(dateLabel(r.Datum))}${r.Begintijd&&r.Eindtijd?` · ${E(r.Begintijd)}–${E(r.Eindtijd)}`:""}</small><small>${E(r.Projectnummer)} · ${E(projectName(r.Projectnummer))}${r.Omschrijving?' · '+E(r.Omschrijving):''}</small></div><div class="entry-numbers"><strong>${dec(r.Uren)} u</strong><small>${num(r.Km)?dec(r.Km)+' km':''}</small><button class="link-btn" data-action="edit-entry" data-id="${E(r.Id)}">Wijzig</button>${moduleEnabled('Herhalen')?b('Kopieer','repeat-entry','small',`data-id="${E(r.Id)}" title="Maak een nieuwe registratie met dezelfde werkzaamheden"`):''}</div></div>`).join('')}</div>${entries.length>6?`<div class="section-head">${b(app.showAllEntries?'Toon minder':'Toon alle regels','toggle-entries','small')}</div>`:''}`:`<div class="empty">Nog geen registraties voor deze maand.</div>`}</div></div>`;}
function projectHours(p,m){return round(app.db.Registraties.filter(r=>normalizedProject(r.Projectnummer)===normalizedProject(p)&&(m===0||monthOf(r)===m)).reduce((s,r)=>s+regHours(r),0));}
function renderProjects(){let pro=app.db.Projecten.filter(p=>(app.projectFilter==='alle'||(app.projectFilter==='actueel'&&isActive(p))||(app.projectFilter==='afgerond'&&!isActive(p)))&&(`${p.Projectnummer} ${p.Omschrijving}`.toLowerCase().includes(app.projectQuery.toLowerCase()))).sort((a,b)=>String(a.Projectnummer).localeCompare(String(b.Projectnummer),'nl',{numeric:true}));let total=round(app.db.Registraties.reduce((s,r)=>s+regHours(r),0));
 $('app').innerHTML=pageTitle('Projecten',`${pro.length} projecten · ${dec(total)} uur dit jaar`,b('+ Project','new-project','primary'))+`<div class="toolbar"><select id="projectFilter"><option value="actueel" ${app.projectFilter==='actueel'?'selected':''}>Actueel</option><option value="afgerond" ${app.projectFilter==='afgerond'?'selected':''}>Niet actueel</option><option value="alle" ${app.projectFilter==='alle'?'selected':''}>Alle projecten</option></select><input id="projectQuery" placeholder="Project zoeken" value="${E(app.projectQuery)}"><span class="muted" style="font-size:12px">Uren per maand · ${app.year}</span></div><div class="card table-scroll"><table class="data-table"><thead><tr><th>Project</th><th>Omschrijving</th>${moduleEnabled('Klanten')?'<th>Klant</th>':''}${moduleEnabled('Budgetten')?'<th>Jaarbudget</th>':''}<th>Status</th><th class="num">Totaal</th>${MONTHS.map(m=>`<th class="num">${m.slice(0,3)}</th>`).join('')}<th class="num">€/uur</th><th></th></tr></thead><tbody>${pro.map(p=>`<tr><td><strong>${E(p.Projectnummer)}</strong></td><td class="project-desc" title="${E(p.Omschrijving)}">${E(p.Omschrijving)}</td>${moduleEnabled('Klanten')?`<td>${E(clientName(p.KlantId)||'—')}</td>`:''}${moduleEnabled('Budgetten')?`<td class="budget-col">${budgetMarkup(p)}</td>`:''}<td><span class="pill ${isActive(p)?'':'off'}">${isActive(p)?'Actueel':'Afgerond'}</span></td><td class="num"><strong>${dec(projectHours(p.Projectnummer,0))}</strong></td>${MONTHS.map((m,i)=>{let n=projectHours(p.Projectnummer,i+1);return `<td class="num ${!n?'empty-month':''}">${n?dec(n):'–'}</td>`}).join('')}<td class="num">${tariff(p)?money(tariff(p)):'—'}</td><td>${b('Wijzig','edit-project','small',`data-id="${E(p.Projectnummer)}"`)}</td></tr>`).join('')}</tbody></table>${!pro.length?`<div class="empty">Geen projecten in deze selectie.</div>`:''}</div>`;}
function billProjectOptions(){return [...app.db.Projecten].sort((a,b)=>String(a.Projectnummer).localeCompare(String(b.Projectnummer),'nl',{numeric:true}));}
function initializeBilling(p){let pr=project(p);app.billingProject=p;app.billHours={};for(const r of availableEntries(p))app.billHours[r.Id]=availableHours(r);app.billReference='';app.billNote='';app.billOverride='';app.billPercentage=0;app.billBase=num(pr?.Contractbedrag);app.billMethod=pr?.Prijsafspraak||'Uren';}
function computedBill(){const p=project(app.billingProject),hrs=availableEntries(app.billingProject).reduce((s,r)=>s+num(app.billHours[r.Id]??availableHours(r)),0),rate=tariff(p),mode=app.billMethod;let result=mode==='Vast bedrag'?num(app.billBase):mode==='Percentage'?num(app.billBase)*num(app.billPercentage)/100:mode==='Vrij bedrag'?num(app.billOverride):hrs*rate;return {hrs:round(hrs),amount:round(result),rate};}

function projectRegistrations(p){return app.db.Registraties.filter(r=>normalizedProject(r.Projectnummer)===normalizedProject(p)).sort((a,b)=>String(b.Datum||'').localeCompare(String(a.Datum||''))||String(b.Aangemaakt||'').localeCompare(String(a.Aangemaakt||'')));}
function claimedParts(r){const byId=new Map(app.db.Declaraties.map(d=>[d.Id,d]));let concept=0,sent=0,other=0,returned=0;const links=[];for(const line of app.db.Declaratieregels){if(line.RegistratieId!==r.Id)continue;const claim=byId.get(line.DeclaratieId);if(!claim)continue;const amount=num(line.Uren);links.push({claim,amount});if(!claimActive(claim))returned+=amount;else if(claim.Status==='concept')concept+=amount;else if(claim.Status==='verzonden')sent+=amount;else other+=amount;}return {concept:round(concept),sent:round(sent),other:round(other),returned:round(returned),links};}
function entryBillingStatus(r,parts=claimedParts(r)){const flag=String(r.FacturatieStatus||'').trim().toLowerCase(),open=availableHours(r);if(flag==='onbekend'||!flag)return 'Te beoordelen';if(flag!=='open')return flag==='uitgesloten'?'Uitgesloten':'Niet vrijgegeven ('+flag+')';if(open>0&&open<regHours(r))return 'Gedeeltelijk beschikbaar';if(open>0)return 'Open';if(parts.concept>0)return 'In concept';if(parts.sent>0)return 'Gedeclareerd';if(parts.other>0)return 'Toegewezen';if(num(r.VroegerGedeclareerdeUren)>=regHours(r))return 'Historisch gedeclareerd';return 'Geen beschikbare uren';}
function ledgerTotals(rows){const total={registered:0,historical:0,concept:0,sent:0,other:0,eligible:0,review:0,excluded:0,overallocated:0};for(const r of rows){const part=claimedParts(r),status=String(r.FacturatieStatus||'').toLowerCase();total.registered+=regHours(r);total.historical+=num(r.VroegerGedeclareerdeUren);total.concept+=part.concept;total.sent+=part.sent;total.other+=part.other;if(status.trim()==='open')total.eligible+=availableHours(r);else if(status==='onbekend'||!status)total.review++;else total.excluded++;if(num(r.VroegerGedeclareerdeUren)+part.concept+part.sent+part.other>regHours(r)+.001)total.overallocated++;}for(const k of ['registered','historical','concept','sent','other','eligible'])total[k]=round(total[k]);return total;}
function claimLines(d){return app.db.Declaratieregels.filter(x=>x.DeclaratieId===d.Id);}
function claimHours(d){return round(claimLines(d).reduce((sum,r)=>sum+num(r.Uren),0));}
function claimStatusText(s){return ({concept:'Concept · uren gereserveerd',verzonden:'Verzonden',vervallen:'Concept ingetrokken',teruggedraaid:'Teruggedraaid'})[s]||s||'Onbekend';}
function billingAllocationTable(rows,expanded=false){
 return '<details class="card billing-ledger"'+(expanded?' open':'')+'><summary><strong>'+(expanded?'Historische en te beoordelen registraties':'Alle registraties van dit project')+'</strong><span>'+rows.length+' registraties · inclusief gedeclareerd en te beoordelen</span></summary><div class="billing-ledger-body">'+(expanded?'<div class="toolbar">'+b('Selectie openstaand','billing-bulk-open','small')+b('Selectie historisch gedeclareerd','billing-bulk-historical','small')+'</div><p class="subnote">Selecteer uitsluitend gecontroleerde regels. Actief gekoppelde declaraties zijn beschermd.</p>':'')+'<p class="subnote">Een registratie verdwijnt hier nooit doordat uren zijn toegewezen. Uren met onbekende of uitgesloten status worden niet automatisch opgenomen in een nieuw voorstel.</p><div class="table-scroll"><table class="data-table billing-ledger-table"><thead><tr>'+(expanded?'<th>Selectie</th>':'')+'<th>Datum / activiteit</th><th class="num">Gereg.</th><th class="num">Historisch</th><th class="num">Concept</th><th class="num">Verzonden / overig</th><th class="num">Open</th><th>Status</th><th></th></tr></thead><tbody>'+rows.map(r=>{const x=claimedParts(r);return '<tr>'+(expanded?'<td><input type="checkbox" data-history-select="'+E(r.Id)+'" aria-label="Selecteer registratie '+E(dateLabel(r.Datum))+'" '+(allocations(r.Id)>0?'disabled':'')+'></td>':'')+'<td><strong>'+E(dateLabel(r.Datum))+'</strong><small>'+E(r.Activiteit||'')+(r.Omschrijving?' · '+E(r.Omschrijving):'')+'</small></td><td class="num">'+dec(regHours(r))+'</td><td class="num">'+dec(r.VroegerGedeclareerdeUren)+'</td><td class="num">'+dec(x.concept)+'</td><td class="num">'+dec(x.sent+x.other)+'</td><td class="num">'+dec(String(r.FacturatieStatus||'').trim().toLowerCase()==='open'?availableHours(r):0)+'</td><td><span class="billing-status">'+E(entryBillingStatus(r,x))+'</span></td><td>'+b('Details','billing-entry-detail','small','data-id="'+E(r.Id)+'"')+b('Status wijzigen','review-legacy','small','data-id="'+E(r.Id)+'"')+'</td></tr>';}).join('')+(rows.length?'':'<tr><td colspan="'+(expanded?9:8)+'">Geen registraties bij dit project.</td></tr>')+'</tbody></table></div></div></details>';
}
function claimHistoryTable(claims){return '<section class="card history"><div class="section-head"><h2>Declaratiehistorie</h2><span class="muted">'+claims.length+' declaraties</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Datum</th><th>Kenmerk</th><th class="num">Uren</th><th class="num">Bedrag excl.</th><th>Status</th><th></th></tr></thead><tbody>'+claims.map(d=>'<tr><td>'+E(dateLabel(d.Datum))+'</td><td>'+E(d.Kenmerk||'—')+'</td><td class="num">'+dec(claimHours(d))+'</td><td class="num">'+money(d.BedragExBtw)+'</td><td><span class="pill '+(d.Status==='concept'?'pending':claimActive(d)?'':'off')+'">'+E(claimStatusText(d.Status))+'</span></td><td><div class="actions billing-history-actions">'+b('Inzien','billing-claim-detail','small','data-id="'+E(d.Id)+'"')+(d.Status==='concept'?b('Verzonden','mark-sent','small','data-id="'+E(d.Id)+'"')+b('Intrekken','delete-bill','small danger','data-id="'+E(d.Id)+'"'):'')+(d.Status==='verzonden'?b('Corrigeren','billing-reverse','small','data-id="'+E(d.Id)+'"'):'')+(!claimActive(d)?b('Herstellen','billing-restore','small','data-id="'+E(d.Id)+'"'):'')+'</div></td></tr>').join('')+(claims.length?'':'<tr><td colspan="6">Nog geen declaraties vastgelegd.</td></tr>')+'</tbody></table></div></section>';}
function billingBreakdown(d){return claimLines(d).map(line=>{const r=app.db.Registraties.find(e=>e.Id===line.RegistratieId);return '<tr><td>'+E(r?dateLabel(r.Datum):'Registratie niet gevonden')+'</td><td>'+E(r?.Activiteit||line.Omschrijving||'—')+'</td><td>'+E(r?.Omschrijving||'')+'</td><td class="num">'+dec(line.Uren)+'</td></tr>';}).join('');}
function billingClaimDetail(id){const d=app.db.Declaraties.find(c=>c.Id===id);if(!d)return;const log=app.db.Mutaties.filter(m=>m.Type==='Declaratie'&&m.ObjectId===d.Id).sort((a,b)=>String(b.Tijdstip).localeCompare(String(a.Tijdstip)));const content='<div class="billing-detail"><div class="billing-detail-summary"><div><small>Datum</small><strong>'+E(dateLabel(d.Datum))+'</strong></div><div><small>Status</small><strong>'+E(claimStatusText(d.Status))+'</strong></div><div><small>Uren</small><strong>'+dec(claimHours(d))+'</strong></div><div><small>Bedrag excl. btw</small><strong>'+money(d.BedragExBtw)+'</strong></div></div><p class="subnote">'+E(d.Methode||'Uren')+(d.Kenmerk?' · '+E(d.Kenmerk):'')+(d.Opmerking?' · '+E(d.Opmerking):'')+'</p><h3>Gekoppelde registraties</h3><div class="table-scroll"><table class="data-table"><thead><tr><th>Datum</th><th>Activiteit</th><th>Omschrijving</th><th class="num">Uren</th></tr></thead><tbody>'+billingBreakdown(d)+(claimLines(d).length?'':'<tr><td colspan="4">Geen uren aan deze declaratie gekoppeld.</td></tr>')+'</tbody></table></div><h3>Wijzigingen</h3>'+(log.length?log.map(m=>'<div class="billing-log">'+E(m.Tijdstip)+' · '+E(m.Actie)+' · '+E(m.Details)+'</div>').join(''):'<p class="subnote">Geen wijzigingen vastgelegd.</p>')+'</div>';modal('Declaratie '+(d.Kenmerk||d.Id.slice(0,8)),content,b('Sluiten','close-modal')+(d.Status==='concept'?b('Concept intrekken','delete-bill','danger','data-id="'+E(d.Id)+'"'):'')+(d.Status==='verzonden'?b('Corrigeren','billing-reverse','','data-id="'+E(d.Id)+'"'):'')+(!claimActive(d)?b('Herstellen','billing-restore','','data-id="'+E(d.Id)+'"'):''));}
function billingEntryDetail(id){const r=app.db.Registraties.find(x=>x.Id===id);if(!r)return;const x=claimedParts(r),logs=app.db.Mutaties.filter(m=>['Historische uren','Registratie'].includes(m.Type)&&m.ObjectId===r.Id).sort((a,b)=>String(b.Tijdstip).localeCompare(String(a.Tijdstip)));const rows=x.links.map(l=>'<tr><td>'+E(dateLabel(l.claim.Datum))+'</td><td>'+E(l.claim.Kenmerk||'—')+'</td><td>'+dec(l.amount)+'</td><td>'+E(claimStatusText(l.claim.Status))+'</td><td>'+b('Inzien','billing-claim-detail','small','data-id="'+E(l.claim.Id)+'"')+'</td></tr>').join('');modal('Registratie '+dateLabel(r.Datum),'<div class="billing-detail"><p>'+E(r.Activiteit||'')+(r.Omschrijving?' · '+E(r.Omschrijving):'')+'</p><div class="billing-detail-summary"><div><small>Geregistreerd</small><strong>'+dec(regHours(r))+' u</strong></div><div><small>Historisch gedeclareerd</small><strong>'+dec(r.VroegerGedeclareerdeUren)+' u</strong></div><div><small>In actieve declaraties</small><strong>'+dec(x.concept+x.sent+x.other)+' u</strong></div><div><small>Beschikbaar (na beoordeling)</small><strong>'+dec(availableHours(r))+' u</strong></div></div><p class="subnote">Status: '+E(entryBillingStatus(r,x))+'</p><h3>Gekoppelde declaraties</h3><div class="table-scroll"><table class="data-table"><thead><tr><th>Datum</th><th>Kenmerk</th><th>Uren</th><th>Status</th><th></th></tr></thead><tbody>'+rows+(rows?'':'<tr><td colspan="5">Geen gekoppelde declaraties. Historische bedragen kunnen apart in de oude projectlijst staan.</td></tr>')+'</tbody></table></div><h3>Beoordelingshistorie</h3>'+(logs.length?logs.map(m=>'<div class="billing-log">'+E(m.Tijdstip)+' · '+E(m.Actie)+' · '+E(m.Details)+'</div>').join(''):'<p class="subnote">Geen wijzigingen vastgelegd.</p>')+'</div>',b('Sluiten','close-modal')+b('Beoordelen / wijzigen','review-legacy','primary','data-id="'+E(r.Id)+'"'));}
function billingReversePrompt(id){const d=app.db.Declaraties.find(c=>c.Id===id);if(!d||d.Status!=='verzonden')return;modal('Verzonden declaratie corrigeren','<p>De uren worden pas opnieuw beschikbaar na een bevestigde correctie. Dit past geen factuur in je boekhoudprogramma aan en verstuurt geen creditnota.</p><div class="field"><label>Reden van correctie</label><textarea id="reverseReason" maxlength="500" rows="3" placeholder="Bijvoorbeeld: factuur gecrediteerd"></textarea></div><p class="subnote">De oorspronkelijke declaratie en alle gekoppelde registraties blijven in het moederbestand bewaard.</p><div id="reverseError" class="form-error" aria-live="polite"></div>',b('Annuleren','close-modal')+b('Correctie vastleggen','billing-reverse-confirm','danger','data-id="'+E(id)+'"'));}
function cancelConcept(id){if(!requireLogin())return false;const d=app.db.Declaraties.find(x=>x.Id===id);if(!d||d.Status!=='concept')return false;if(!confirm('Concept intrekken? De gekoppelde uren worden weer beschikbaar. De declaratie blijft in de historie.'))return false;d.Status='vervallen';audit('Ingetrokken','Declaratie',d.Id,{voor:'concept',na:'vervallen',uren:claimHours(d)});persist();closeModal();render();notify('Concept ingetrokken. Uren weer beschikbaar.',false,true);return true;}
function reverseClaim(id,reason){if(!requireLogin())return false;const d=app.db.Declaraties.find(x=>x.Id===id);if(!d||d.Status!=='verzonden')return false;reason=String(reason||'').trim();if(reason.length<5||reason.length>500)return false;d.Status='teruggedraaid';audit('Gecorrigeerd','Declaratie',d.Id,{voor:'verzonden',na:'teruggedraaid',reden:reason,uren:claimHours(d),bedrag:d.BedragExBtw});persist();closeModal();render();notify('Correctie vastgelegd. Gekoppelde uren zijn weer beschikbaar.',false,true);return true;}
function claimRestorable(d){if(claimActive(d)||!['vervallen','teruggedraaid'].includes(d.Status))return false;const planned=new Map();for(const line of claimLines(d)){if(num(line.Uren)<=0)return false;const r=app.db.Registraties.find(x=>x.Id===line.RegistratieId);if(!r||normalizedProject(r.Projectnummer)!==normalizedProject(d.Projectnummer))return false;planned.set(r.Id,(planned.get(r.Id)||0)+num(line.Uren));}for(const [id,amount] of planned){const r=app.db.Registraties.find(x=>x.Id===id);if(availableHours(r)+.0001<amount)return false;}return true;}
function restoreClaim(id){if(!requireLogin())return false;const d=app.db.Declaraties.find(x=>x.Id===id);if(!d||!claimRestorable(d)){notify('Herstellen is niet mogelijk: een deel van de uren is inmiddels anders gedeclareerd of gewijzigd.',true);return false;}const previous=d.Status;if(!confirm('Declaratie '+(d.Kenmerk||dateLabel(d.Datum))+' herstellen? De oorspronkelijke gekoppelde uren worden opnieuw vastgezet; controleer eerst of dit administratief klopt.'))return false;d.Status=previous==='vervallen'?'concept':'verzonden';audit('Hersteld','Declaratie',d.Id,{voor:previous,na:d.Status,uren:claimHours(d)});persist();closeModal();render();notify('Declaratie hersteld.',false,true);return true;}

function billRecords(){
 const p=app.billingProject,entries=availableEntries(p),unknown=unknownEntries(p),all=projectRegistrations(p),totals=ledgerTotals(all);
 const histories=app.db.Declaraties.filter(d=>normalizedProject(d.Projectnummer)===normalizedProject(p)).sort((a,b)=>String(b.Datum).localeCompare(String(a.Datum))||String(b.Aangemaakt).localeCompare(String(a.Aangemaakt)));
 const old=app.db.HistorischeDeclaraties.filter(d=>normalizedProject(d.Projectnummer)===normalizedProject(p));
 const {hrs,amount,rate}=computedBill(),mode=app.billMethod;
 const availableBox='<div class="billing-stats">'+[['Geregistreerd',dec(totals.registered)+' u'],['Historisch gedeclareerd',dec(totals.historical)+' u'],['In concept',dec(totals.concept)+' u'],['Verzonden / overige',dec(totals.sent+totals.other)+' u'],['Nog beschikbaar',dec(totals.eligible)+' u'],['Te beoordelen',String(totals.review)+' regels']].map(x=>'<div><small>'+x[0]+'</small><strong>'+x[1]+'</strong></div>').join('')+'</div>';
 const warnings=(totals.overallocated?'<p class="billing-alert">Let op: bij '+totals.overallocated+' registraties is meer aan declaraties gekoppeld dan er uren zijn geregistreerd. Controleer deze in het volledige overzicht.</p>':'')+(totals.excluded?'<p class="subnote">'+totals.excluded+' registraties zijn niet vrijgegeven voor declaratie. Je kunt deze onder alle registraties beoordelen.</p>':'');
 const free='<section class="card"><div class="section-head"><h2>Uren nog te declareren</h2><span class="muted">'+entries.length+' registraties</span></div>'+(entries.length?'<div class="bill-rows">'+entries.map(r=>{const left=availableHours(r),val=app.billHours[r.Id]??left;return '<div class="bill-row"><input type="checkbox" data-bill-check="'+E(r.Id)+'" '+(val>0?'checked':'')+' aria-label="Regel opnemen"><div><strong>'+E(dateLabel(r.Datum))+' · '+E(r.Activiteit)+'</strong><small>'+E(r.Omschrijving||'')+(r.Omschrijving?' · ':'')+dec(regHours(r))+' uur geregistreerd'+(num(r.VroegerGedeclareerdeUren)?' · '+dec(r.VroegerGedeclareerdeUren)+' uur historisch gedeclareerd':'')+'</small></div><input type="number" min="0" max="'+left+'" step="0.25" data-bill-hours="'+E(r.Id)+'" value="'+E(val)+'" aria-label="Uren te declareren"></div>';}).join('')+'</div>':'<div class="empty">Geen vrijgegeven openstaande uren. Bekijk het volledige overzicht hieronder voor andere registraties.</div>')+'</section>';
 const unreviewed=unknown.length?'<section class="card history"><div class="section-head"><h2>Te beoordelen oude uren <span class="pill pending">'+unknown.length+'</span></h2>'+b(app.showLegacy?'Sluiten':'Bekijken','toggle-legacy','small')+'</div>'+(app.showLegacy?'<div class="bill-rows"><p class="tagline">Van deze uren is nog niet vastgesteld wat al gedeclareerd is.</p>'+unknown.map(r=>'<div class="bill-row"><span class="muted">?</span><div><strong>'+E(dateLabel(r.Datum))+' · '+E(r.Activiteit)+'</strong><small>'+E(r.Omschrijving)+' · '+dec(r.Uren)+' uur</small></div>'+b('Beoordeel','review-legacy','small','data-id="'+E(r.Id)+'"')+'</div>').join('')+'</div>':'')+'</section>':'';
 const legacy=old.length?'<details class="card history"><summary class="section-head"><h2>Bedragen uit oude projectlijst</h2></summary><div class="card-pad"><p class="tagline">Oude bedragen en factuurnummers zijn niet altijd te koppelen aan specifieke uren. De app gaat niet automatisch uit van een betaalde of verzonden factuur.</p>'+old.map(r=>'<div class="spaced" style="font-size:12px;padding:5px 0"><span>'+E(r.Brontitel||r.BronKolom)+'</span><strong>'+E(r.Waarde)+'</strong></div>').join('')+'</div></details>':'';
 const side='<div class="card bill-summary"><h2 style="font-size:15px;margin:0 0 18px">Declaratievoorstel</h2><div class="field"><label>Berekening</label><select id="billMethod"><option value="Uren" '+(mode==='Uren'?'selected':'')+'>Uren × uurtarief</option><option value="Vast bedrag" '+(mode==='Vast bedrag'?'selected':'')+'>Vast bedrag</option><option value="Percentage" '+(mode==='Percentage'?'selected':'')+'>Percentage van projectbedrag</option><option value="Vrij bedrag" '+(mode==='Vrij bedrag'?'selected':'')+'>Ander bedrag</option></select></div>'+(mode==='Uren'?'<p class="tagline">'+dec(hrs)+' uur × '+money(rate)+'</p>':'')+(['Vast bedrag','Percentage'].includes(mode)?'<div class="field"><label>Projectbedrag exclusief btw</label><input id="billBase" type="number" step="0.01" min="0" value="'+E(app.billBase)+'"></div>':'')+(mode==='Percentage'?'<div class="field"><label>Te declareren percentage</label><input id="billPercentage" type="number" step="0.1" min="0" max="100" value="'+E(app.billPercentage)+'"></div>':'')+(mode==='Vrij bedrag'?'<div class="field"><label>Bedrag exclusief btw</label><input id="billOverride" type="number" step="0.01" min="0" value="'+E(app.billOverride)+'"></div>':'')+'<div class="bill-total"><small>Geselecteerde uren</small><strong>'+dec(hrs)+' <span class="smaller">uur</span></strong><div class="divider"></div><small>Voorgesteld bedrag exclusief btw</small><strong>'+money(amount)+'</strong></div><div class="field"><label>Kenmerk / factuurnummer · optioneel</label><input id="billReference" placeholder="Bijv. 26067" value="'+E(app.billReference)+'"></div><div class="field"><label>Omschrijving · optioneel</label><input id="billNote" placeholder="Bijv. termijn 2" value="'+E(app.billNote)+'"></div>'+b('Declaratie vastleggen','create-bill','primary','style="width:100%"')+'<p class="subnote">Dit registreert de declaratie. Het vervangt geen volledige btw-factuur.</p></div>';
 const historical=all.filter(r=>num(r.VroegerGedeclareerdeUren)>0||String(r.FacturatieStatus||'').trim().toLowerCase()!=='open'||r.BronRij);
 const view=app.billingView||'nieuw';
 const nav='<div class="toolbar" aria-label="Declaratieoverzicht">'+b('Nieuwe declaratie','billing-view',view==='nieuw'?'primary':'','data-view="nieuw"')+b('Declaraties','billing-view',view==='declaraties'?'primary':'','data-view="declaraties"')+b('Historisch / controle','billing-view',view==='historisch'?'primary':'','data-view="historisch"')+b('Vergelijk Excel','billing-compare','small')+'</div>';
 if(view==='declaraties')return nav+availableBox+warnings+claimHistoryTable(histories)+billingAllocationTable(all);
 if(view==='historisch')return nav+availableBox+warnings+unreviewed+legacy+billingAllocationTable(historical,true)+'<p class="subnote">Historische bedragen zijn geen bewijs dat een specifieke urenregel gefactureerd is. Controleer aan de hand van de oude factuur.</p>';
 return nav+availableBox+warnings+'<div class="billing-grid"><div>'+free+unreviewed+billingAllocationTable(all)+'</div>'+side+'</div>'+claimHistoryTable(histories);
}
function bulkReviewHistory(historical){
 if(!requireLogin()||app.billingView!=='historisch')return;
 const ids=[...document.querySelectorAll('[data-history-select]:checked')].map(el=>el.dataset.historySelect);
 const rows=app.db.Registraties.filter(r=>ids.includes(String(r.Id))&&normalizedProject(r.Projectnummer)===normalizedProject(app.billingProject));
 if(!rows.length){notify('Selecteer eerst gecontroleerde registraties.',true);return;}
 if(rows.length!==ids.length||rows.some(r=>allocations(r.Id)>0||regHours(r)<=0)){notify('De selectie bevat beschermde of ongeldige uren. Er is niets gewijzigd.',true);return;}
 if(!confirm(rows.length+' registraties ('+dec(rows.reduce((sum,r)=>sum+regHours(r),0))+' uur) markeren als '+(historical?'historisch gedeclareerd':'openstaand')+'? Controleer dit eerst aan de hand van de facturen.'))return;
 const before=billingAvailability(app.billingProject),selection={...app.billHours};
 for(const r of rows){const prev={status:r.FacturatieStatus||'',historisch:num(r.VroegerGedeclareerdeUren)};r.FacturatieStatus='open';r.VroegerGedeclareerdeUren=historical?regHours(r):0;r.Gewijzigd=new Date().toISOString();audit('Groepsbeoordeling gewijzigd','Historische uren',r.Id,{voor:prev,na:{status:r.FacturatieStatus,historisch:r.VroegerGedeclareerdeUren}});}
 app.billHours=reconcileBillingHours(before,billingAvailability(app.billingProject),selection);persist();render();notify(rows.length+' registraties bijgewerkt.',false,true);
}
function compareBillingSource(previous,current){
 const norm=v=>String(v??'').trim(),key=r=>norm(r.Id);
 const fingerprint=r=>JSON.stringify([norm(r.Datum),norm(r.Projectnummer),norm(r.Activiteit),norm(r.Omschrijving),num(r.Uren)]);
 const status=r=>norm(r.FacturatieStatus).toLowerCase()||'onbekend';
 const old=new Map(),now=new Map();
 for(const [list,map] of [[previous,old],[current,now]])for(const r of list){const id=key(r);if(!id||map.has(id))throw Error('Ontbrekend of dubbel registratie-ID. Vergelijking niet betrouwbaar.');map.set(id,r);}
 const changes=[];let unchanged=0;
 for(const [id,a] of old){const b=now.get(id);if(!b){changes.push({kind:'Niet meer aanwezig',a,b:null});continue;}const labels=[];if(fingerprint(a)!==fingerprint(b))labels.push('Registratie gewijzigd');if(status(a)!==status(b)||num(a.VroegerGedeclareerdeUren)!==num(b.VroegerGedeclareerdeUren))labels.push('Historische status gewijzigd');if(labels.length)changes.push({kind:labels.join(' / '),a,b});else unchanged++;}
 for(const [id,b] of now)if(!old.has(id))changes.push({kind:'Nieuw sinds bronbestand',a:null,b});
 return {changes,unchanged};
}
function billingCompareDialog(){
 modal('Vergelijk met oude Excel-administratie','<p>Kies een eerder Boekuur Excel-bestand met het tabblad Registraties. De vergelijking gebeurt alleen in dit browservenster; niets wordt geüpload of gewijzigd.</p><div class="field"><label for="billingCompareFile">Oud Excel-bestand</label><input id="billingCompareFile" type="file" accept=".xlsx,.xls"></div><div id="billingCompareResult" aria-live="polite"></div>',b('Sluiten','close-modal'));
 const input=$('billingCompareFile'),result=$('billingCompareResult'),year=app.year,session=app.cloud.password,db=app.db;
 input.addEventListener('change',async()=>{try{
 const file=input.files?.[0];if(!file)return;
 const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false}),sheet=wb.Sheets.Registraties;
 if(!sheet)throw Error('Geen tabblad Registraties gevonden. Gebruik een Boekuur Excel-export.');
 const rows=XLSX.utils.sheet_to_json(sheet,{defval:'',raw:true});
 if(!rows.length||!['Id','Datum','Projectnummer','Uren','FacturatieStatus','VroegerGedeclareerdeUren'].every(k=>Object.hasOwn(rows[0],k)))throw Error('Dit bestand heeft niet de vereiste registratiekolommen.');
 if(rows.some(r=>yearFromDate(r.Datum)!==year))throw Error('Selecteer een bronbestand uit hetzelfde administratiejaar.');
 if(!app.cloud.connected||app.cloud.password!==session||app.year!==year||app.db!==db||$('billingCompareFile')!==input)return;
 const {changes,unchanged}=compareBillingSource(rows,app.db.Registraties);
 const describe=r=>r?E(r.FacturatieStatus||'onbekend')+' / '+dec(r.VroegerGedeclareerdeUren)+' u historisch':'—';
 result.innerHTML='<p><strong>'+changes.length+' afwijkingen</strong> · '+unchanged+' ongewijzigd. Vergelijking met de nu geladen administratie. Controleer facturen voordat je statussen aanpast.</p><div class="table-scroll"><table class="data-table"><thead><tr><th>Project / datum / activiteit</th><th>Afwijking</th><th>Oud</th><th>Huidig</th></tr></thead><tbody>'+changes.map(({kind,a,b})=>{const r=b||a;return '<tr><td>'+E(r.Projectnummer)+' · '+E(dateLabel(r.Datum))+'<br>'+E(r.Activiteit||'')+' · '+E(r.Omschrijving||'')+' · '+dec(r.Uren)+' u</td><td>'+E(kind)+'</td><td>'+describe(a)+'</td><td>'+describe(b)+'</td></tr>';}).join('')+'</tbody></table></div>';
 }catch(e){if($('billingCompareResult')===result)result.textContent=e.message;}});
}
function renderBilling(){let options=billProjectOptions();if(!app.billingProject||!project(app.billingProject)){initializeBilling(options[0]?.Projectnummer||'');}let p=project(app.billingProject);$('app').innerHTML=pageTitle('Declaraties','Alle registraties, openstaande uren en declaratiehistorie · jaar '+app.year)+`<div class="toolbar"><select id="billingProject" style="min-width:min(100%,400px)">${options.map(x=>`<option value="${E(x.Projectnummer)}" ${app.billingProject===x.Projectnummer?'selected':''}>${E(x.Projectnummer)} · ${E(x.Omschrijving)}</option>`).join('')}</select></div>${p?billRecords():`<div class="card empty">Nog geen projecten met te declareren uren.</div>`}`;}
function overviewRows(month=app.dashboardMonth){return app.db.Registraties.filter(r=>(!month||monthOf(r)===month)&&(!r.Datum||yearFromDate(r.Datum)===app.year));}
function overviewHours(rs){return round(rs.reduce((s,r)=>s+regHours(r),0));}
function overviewKm(rs){return round(rs.reduce((s,r)=>s+num(r.Km),0));}
function overviewAvailable(rs){return round(rs.filter(r=>String(r.FacturatieStatus||'').trim().toLowerCase()==='open').reduce((s,r)=>s+availableHours(r),0));}
function overviewMetric(label,value,detail,extra=''){return `<div class="overview-metric ${extra}"><small>${E(label)}</small><strong>${E(value)}</strong><span>${E(detail)}</span></div>`;}
function overviewProgress(total,open){const n=total?Math.min(100,Math.max(0,(total-open)/total*100)):0;return `<div class="overview-progress" role="progressbar" aria-label="Gedeclareerde of gereserveerde uren" aria-valuenow="${Math.round(n)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${n}%"></i></div>`;}
function overviewProjectRows(p,rows){return rows.filter(r=>normalizedProject(r.Projectnummer)===normalizedProject(p.Projectnummer));}
function overviewProjects(rows){return app.db.Projecten.filter(p=>isActive(p)||overviewProjectRows(p,rows).length).map(p=>{const rs=overviewProjectRows(p,rows);return {p,rs,hours:overviewHours(rs),open:overviewAvailable(rs)};}).sort((a,b)=>b.hours-a.hours||String(a.p.Projectnummer).localeCompare(String(b.p.Projectnummer),'nl',{numeric:true}));}
function moduleEnabled(key){return setting('Module'+key)==='1';}
function optionSwitch(id,title,description,on){return `<label class="option-switch"><span><strong>${E(title)}</strong><small>${E(description)}</small></span><input type="checkbox" id="${id}" ${on?'checked':''}><span class="option-toggle" aria-hidden="true"></span></label>`;}
function renderModuleSettings(){return `<section class="card option-settings"><h2>Extra functies</h2><p>Schakel alleen in wat je gebruikt.</p>${optionSwitch('moduleClients','Klantenbeheer','Klanten koppelen aan projecten.',moduleEnabled('Klanten'))}${optionSwitch('moduleBudgets','Projectbudgetten','Jaarbudget in uren of euro’s per project.',moduleEnabled('Budgetten'))}${optionSwitch('moduleWarnings','Budgetwaarschuwingen','Signalering vanaf 80% van het jaarbudget.',moduleEnabled('Waarschuwingen'))}${optionSwitch('moduleTimer','Stopwatch','Tijd meten vanuit de agenda.',moduleEnabled('Stopwatch'))}${optionSwitch('moduleRepeat','Registratie kopiëren','Toont Kopieer bij Registreren en in Wijzig. Tijd en kilometers worden niet overgenomen; daarna moet je nog Bewaren.',moduleEnabled('Herhalen'))}${optionSwitch('moduleDark','Donkere modus','Donkere weergave voor deze STACK-omgeving.',moduleEnabled('Donker'))}<div class="actions">${b('Opties bewaren','save-modules','primary')}</div></section>`;}
function clientName(id){return app.db.Klanten.find(c=>c.Id===id)?.Naam||'';}
function renderClients(){if(!moduleEnabled('Klanten')){app.page='overzicht';eventRender();return;}const rows=[...app.db.Klanten].sort((a,b)=>String(a.Naam).localeCompare(String(b.Naam),'nl'));$('app').innerHTML=pageTitle('Klanten',`${rows.length} klanten`,b('+ Klant','new-client','primary'))+`<div class="card table-scroll"><table class="data-table"><thead><tr><th>Klant</th><th>Contactpersoon</th><th>E-mail</th><th>Telefoon</th><th>Projecten</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(c=>`<tr><td><strong>${E(c.Naam)}</strong></td><td>${E(c.Contactpersoon||'')}</td><td>${E(c.Email||'')}</td><td>${E(c.Telefoon||'')}</td><td>${app.db.Projecten.filter(p=>p.KlantId===c.Id).length}</td><td>${c.Actueel!=='N'?'Actief':'Inactief'}</td><td>${b('Wijzig','edit-client','small',`data-id="${E(c.Id)}"`)}</td></tr>`).join('')||'<tr><td colspan="7">Nog geen klanten.</td></tr>'}</tbody></table></div>`;}
function openClientEditor(id=''){if(!moduleEnabled('Klanten'))return;const c=app.db.Klanten.find(x=>x.Id===id),v=(key)=>E(c?.[key]||'');const html=`<div class="editor-grid"><div class="field"><label>Naam / bedrijf</label><input id="clientName" maxlength="200" value="${v('Naam')}"></div><div class="field"><label>Contactpersoon</label><input id="clientContact" maxlength="200" value="${v('Contactpersoon')}"></div><div class="field"><label>E-mailadres</label><input id="clientEmail" type="email" maxlength="254" value="${v('Email')}"></div><div class="field"><label>Telefoon</label><input id="clientPhone" maxlength="80" value="${v('Telefoon')}"></div><div class="field"><label>Status</label><select id="clientActive"><option value="J" ${c?.Actueel==='N'?'':'selected'}>Actief</option><option value="N" ${c?.Actueel==='N'?'selected':''}>Inactief</option></select></div></div><div id="clientError" class="form-error" aria-live="polite"></div>`;modal(c?'Klant wijzigen':'Klant toevoegen',html,b('Annuleren','close-modal')+b('Bewaren','save-client','primary',`data-id="${E(id)}"`));$('dialogRoot').querySelector('.dialog')?.classList.add('wide-editor');}
function saveClient(id){if(!requireLogin()||!moduleEnabled('Klanten'))return;const name=$('clientName').value.trim(),contact=$('clientContact').value.trim(),email=$('clientEmail').value.trim(),phone=$('clientPhone').value.trim(),fail=t=>{$('clientError').textContent=t;};if(!name||name.length>200)return fail('Vul een klantnaam in.');if(contact.length>200||phone.length>80||email.length>254)return fail('Invoer is te lang.');if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail('Vul een geldig e-mailadres in.');const existing=app.db.Klanten.find(c=>c.Id===id);const c={Id:existing?.Id||uid(),Naam:name,Contactpersoon:contact,Email:email,Telefoon:phone,Actueel:$('clientActive').value};if(existing)Object.assign(existing,c);else app.db.Klanten.push(c);audit(existing?'Gewijzigd':'Toegevoegd','Klant',c.Id,c.Naam);closeModal();persist();render();notify('Klant bewaard.',false,true);}
function budgetStats(p){const used=projectHours(p.Projectnummer,0),maxHours=num(p.BudgetUren),maxEuro=num(p.BudgetEuro),rate=tariff(p);return {used,maxHours,maxEuro,rate,estimate:round(used*rate),nearHours:maxHours>0&&used/maxHours>=.8,nearEuro:maxEuro>0&&rate>0&&used*rate/maxEuro>=.8};}
function budgetMarkup(p){let h='';if(moduleEnabled('Klanten')&&p.KlantId)h+=`<small class="budget-client">${E(clientName(p.KlantId))}</small>`;if(!moduleEnabled('Budgetten'))return h;const s=budgetStats(p);const one=(title,used,max,form,known)=>{if(!max)return '';const ratio=known?used/max:0;const high=moduleEnabled('Waarschuwingen')&&known&&ratio>=.8;return `<div class="budget-item ${high?(ratio>=1?'over':'near'):''}"><div><span>${E(title)}</span><b>${known?form(used)+' / ':''}${form(max)}${known?'':' · tarief ontbreekt'}</b></div>${known?`<div class="budget-track"><i style="width:${Math.min(100,Math.max(0,ratio*100))}%"></i></div>`:''}${high?`<small>${ratio>=1?'Budget bereikt of overschreden':'Budget bijna bereikt'}</small>`:''}</div>`;};return h+one('Jaarurenbudget',s.used,s.maxHours,dec,true)+one('Jaarbudget (€)',s.estimate,s.maxEuro,money,s.rate>0);}
function overviewWarnings(){if(!moduleEnabled('Waarschuwingen')||!moduleEnabled('Budgetten'))return '';const rs=app.db.Projecten.filter(isActive).filter(p=>{const s=budgetStats(p);return s.nearHours||s.nearEuro});return rs.length?`<section class="overview-warning"><strong>Budgetwaarschuwingen · ${rs.length}</strong><div>${rs.map(p=>b(p.Projectnummer+' · '+p.Omschrijving,'dashboard-project','small',`data-id="${E(p.Projectnummer)}"`)).join('')}</div></section>`:'';}
function overviewProjectCard(item){const {p,rs,hours,open}=item;return `<button type="button" class="overview-project" data-action="dashboard-project" data-id="${E(p.Projectnummer)}"><div class="overview-project-top"><span class="overview-project-code">${E(p.Projectnummer)}</span><small>${isActive(p)?'Actueel':'Afgerond'}</small></div><strong>${E(p.Omschrijving)}</strong><div class="overview-project-numbers"><span><small>Uren</small><b>${dec(hours)}</b></span><span><small>Open uren</small><b>${dec(open)}</b></span><span><small>Km</small><b>${dec(overviewKm(rs))}</b></span></div>${overviewProgress(hours,open)}${budgetMarkup(p)}<span class="overview-project-bottom">${dec(hours-open)} u gereserveerd of gedeclareerd <span aria-hidden="true">→</span></span></button>`;}
function overviewRecent(rows,limit=6){return [...rows].sort((a,b)=>String(b.Datum).localeCompare(String(a.Datum))||String(b.Begintijd||b.Aangemaakt||'').localeCompare(String(a.Begintijd||a.Aangemaakt||''))).slice(0,limit).map(r=>`<button class="overview-recent" type="button" data-action="edit-entry" data-id="${E(r.Id)}"><span class="overview-recent-icon">${E(String(r.Projectnummer).slice(0,2))}</span><span class="overview-recent-copy"><strong>${E(projectName(r.Projectnummer))}</strong><small>${E(r.Activiteit)} · ${E(dateLabel(r.Datum))}</small></span><b>${dec(regHours(r))} u</b></button>`).join('')||'<p class="overview-empty">Geen registraties in deze periode.</p>';}
function overviewChart(){const rs=MONTHS.map((m,i)=>{const rr=overviewRows(i+1);return {name:m,direct:overviewHours(rr.filter(r=>r.SoortUren!=='INDIRECT')),indirect:overviewHours(rr.filter(r=>r.SoortUren==='INDIRECT'))};});const max=Math.max(1,...rs.map(x=>x.direct+x.indirect));return `<div class="overview-chart" aria-label="Uren per maand in ${app.year}">${rs.map((x,i)=>{const total=x.direct+x.indirect,n=total?x.indirect/total*100:0;return `<button type="button" data-action="dashboard-month" data-month="${i+1}" class="overview-chart-month ${app.dashboardMonth===i+1?'selected':''}" aria-pressed="${app.dashboardMonth===i+1}" title="${E(x.name)}: ${dec(total)} uur" aria-label="${E(x.name)}: ${dec(total)} uur"><span class="overview-chart-slot"><span class="overview-chart-bar" style="height:${total/max*100}%"><i class="indirect" style="height:${n}%"></i><i style="height:${100-n}%"></i></span></span><small>${E(x.name.slice(0,3))}</small></button>`;}).join('')}</div><div class="overview-legend"><span><i></i> Direct</span><span><i></i> Indirect</span></div>`;}
function renderOverview(){const rows=overviewRows(),all=overviewRows(0),total=overviewHours(rows),open=overviewAvailable(rows),direct=overviewHours(rows.filter(r=>r.SoortUren!=='INDIRECT')),kilometers=overviewKm(rows);const sent=round(app.db.Declaraties.filter(d=>d.Status==='verzonden'&&(!app.dashboardMonth||monthOf({Datum:d.Datum})===app.dashboardMonth)).reduce((s,d)=>s+num(d.BedragExBtw),0));const projects=overviewProjects(rows);const label=app.dashboardMonth?MONTHS[app.dashboardMonth-1]+' '+app.year:String(app.year);const opts='<option value="0" '+(!app.dashboardMonth?'selected':'')+'>Hele jaar</option>'+MONTHS.map((m,i)=>`<option value="${i+1}" ${app.dashboardMonth===i+1?'selected':''}>${E(m)}</option>`).join('');$('app').innerHTML=pageTitle('Overzicht',label,b('+ Registratie','new-entry','primary')+b('+ Project','new-project'))+`<div class="overview-filters"><label>Periode<select id="dashboardMonth">${opts}</select></label></div>`+overviewWarnings()+`<div class="overview-metrics">${overviewMetric('Gewerkte uren',dec(total)+' u',dec(direct)+' direct')}${overviewMetric('Kilometers',dec(kilometers)+' km',rows.filter(r=>num(r.Km)>0).length+' ritregistraties')}${overviewMetric('Open uren',dec(open)+' u','Nog niet gedeclareerd','highlight')}${overviewMetric('Verzonden declaraties',money(sent),'Excl. btw · niet betaalstatus')}</div>`+`<div class="overview-panels"><section class="card overview-panel"><header><h2>Uren per maand</h2><small>${app.year} · ${dec(overviewHours(all))} u</small></header>${overviewChart()}</section><section class="card overview-panel"><header><h2>Recente registraties</h2>${b('Alle registraties','dashboard-show-records','small')}</header>${overviewRecent(rows)}</section></div>`+`<section class="overview-project-section"><header><h2>Projecten <span>${projects.length}</span></h2>${b('Alle projecten','dashboard-show-projects','small')}</header><div class="overview-project-grid">${projects.length?projects.map(overviewProjectCard).join(''):'<p class="overview-empty">Geen projecten in deze periode.</p>'}</div></section>`+`<section class="card overview-more"><button type="button" class="overview-more-toggle" data-action="dashboard-more" aria-expanded="${!!app.dashboardMore}"><span>Uitgebreid overzicht</span><span>${app.dashboardMore?'−':'+'}</span></button>${app.dashboardMore?`<div class="overview-more-body"><div class="overview-mini-stats">${overviewMetric('Directe uren',dec(direct)+' u','')}${overviewMetric('Indirecte uren',dec(total-direct)+' u','')}${overviewMetric('Kilometerberekening',money(kilometers*num(setting('KilometerTarief'))),'Privéauto, indien van toepassing')}</div><div class="table-scroll"><table class="data-table"><thead><tr><th>Maand</th><th class="num">Direct</th><th class="num">Indirect</th><th class="num">Totaal</th><th class="num">Km</th><th></th></tr></thead><tbody>${MONTHS.map((m,i)=>{const rr=overviewRows(i+1),d=overviewHours(rr.filter(r=>r.SoortUren!=='INDIRECT')),t=overviewHours(rr);return `<tr><td>${E(m)}</td><td class="num">${dec(d)}</td><td class="num">${dec(t-d)}</td><td class="num"><strong>${dec(t)}</strong></td><td class="num">${dec(overviewKm(rr))}</td><td>${b('Details','month-overview','small',`data-month="${i+1}"`)}</td></tr>`;}).join('')}</tbody></table></div><div class="actions">${b('Excel downloaden','export-excel')}${b('Afdrukken / PDF','print-report')}</div></div>`:''}</section>`;}
function openDashboardProject(id){const p=project(id);if(!p)return;const rs=overviewProjectRows(p,overviewRows()),hours=overviewHours(rs),open=overviewAvailable(rs);const content=`<div class="overview-project-dialog"><div class="overview-metrics">${overviewMetric('Geregistreerd',dec(hours)+' u','')}${overviewMetric('Open uren',dec(open)+' u','')}${overviewMetric('Kilometers',dec(overviewKm(rs))+' km','')}</div>${overviewProgress(hours,open)}${budgetMarkup(p)}<h3>Recente registraties</h3>${overviewRecent(rs,8)}</div>`;modal(id+' · '+p.Omschrijving,content,b('Sluiten','close-modal')+b('Registraties','dashboard-project-entries','',`data-id="${E(id)}"`)+b('+ Uren','dashboard-project-new','primary',`data-id="${E(id)}"`));}
function renderKilometers(){const rs=app.db.Registraties.filter(r=>num(r.Km)>0&&monthOf(r)===app.month).sort((a,b)=>String(b.Datum).localeCompare(String(a.Datum)));$('app').innerHTML=pageTitle('Kilometers',MONTHS[app.month-1]+' '+app.year,b('+ Registratie','new-entry','primary'))+`<div class="toolbar"><div class="month-nav">${b('‹','prev-month','small')}<span>${E(MONTHS[app.month-1])} ${app.year}</span>${b('›','next-month','small')}</div></div><div class="overview-metrics">${overviewMetric('Ritten',String(rs.length),'')}${overviewMetric('Kilometers',dec(overviewKm(rs))+' km','')}</div><div class="card table-scroll"><table class="data-table"><thead><tr><th>Datum</th><th>Project</th><th>Van</th><th>Naar</th><th>Rit</th><th class="num">Km</th><th></th></tr></thead><tbody>${rs.map(r=>`<tr><td>${E(dateLabel(r.Datum))}</td><td>${E(r.Projectnummer)}</td><td>${E(r.VanPostcode)}</td><td>${E(r.NaarPostcode)}</td><td>${E(r.Retour==='Nee'?'Enkel':'Retour')}</td><td class="num">${dec(r.Km)}</td><td>${b('Wijzig','edit-entry','small',`data-id="${E(r.Id)}"`)}</td></tr>`).join('')||'<tr><td colspan="7">Geen ritten in deze periode.</td></tr>'}</tbody></table></div>`;}
function renderMonthOverview(){const entries=currentMonthRegs().filter(r=>!app.monthProject||normalizedProject(r.Projectnummer)===normalizedProject(app.monthProject));const by={};for(const r of entries){let k=normalizedProject(r.Projectnummer);if(!by[k])by[k]={name:projectName(k),hrs:0,km:0};by[k].hrs+=regHours(r);by[k].km+=num(r.Km)};$('app').innerHTML=pageTitle(`${MONTHS[app.month-1]} ${app.year}`,'Maandoverzicht per project',`${b('CSV downloaden','export-month-csv')}${b('Afdrukken / PDF','print-report','primary')}`)+`<div class="toolbar hide-print"><div class="month-nav">${b('‹','prev-month','small')}<span>${MONTHS[app.month-1]} ${app.year}</span>${b('›','next-month','small')}</div><select id="monthProjectFilter"><option value="">Alle projecten</option>${app.db.Projecten.map(p=>`<option value="${E(p.Projectnummer)}" ${app.monthProject===p.Projectnummer?'selected':''}>${E(p.Projectnummer)} · ${E(p.Omschrijving)}</option>`).join('')}</select></div><div class="card table-scroll"><table class="data-table"><thead><tr><th>Project</th><th>Omschrijving</th><th class="num">Uren</th><th class="num">Km</th></tr></thead><tbody>${Object.entries(by).sort((a,b)=>a[0].localeCompare(b[0])).map(([no,row])=>`<tr><td>${E(no)}</td><td>${E(row.name)}</td><td class="num">${dec(row.hrs)}</td><td class="num">${dec(row.km)}</td></tr>`).join('')}${!entries.length?`<tr><td colspan="4" class="empty">Geen registraties</td></tr>`:''}</tbody></table></div><div class="card table-scroll history"><div class="section-head"><h2>Werkzaamheden</h2></div><table class="data-table"><thead><tr><th>Datum</th><th>Project</th><th>Activiteit</th><th>Omschrijving</th><th class="num">Uren</th><th class="num">Km</th></tr></thead><tbody>${entries.map(r=>`<tr><td>${E(dateLabel(r.Datum))}</td><td>${E(r.Projectnummer)}</td><td>${E(r.Activiteit)}</td><td>${E(r.Omschrijving)}</td><td class="num">${dec(r.Uren)}</td><td class="num">${dec(r.Km)}</td></tr>`).join('')}</tbody></table></div>`;}
function renderSettings(){let a=app.db.Activiteiten;let summary=`<span class="pill">Ingelogd</span>`;
 $('app').innerHTML=pageTitle('Instellingen','Gegevensbestand en vaste keuzes')+`<div class="bookuur-help-inline"><a href="handleiding.html" target="_blank" rel="noopener">Handleiding</a> · <a href="starten.html" target="_blank" rel="noopener">Nieuwe gebruikers</a></div>`+renderModuleSettings()+`<div class="card setting-card"><div class="section-head" style="padding:0 0 12px"><h2>Bedrijf</h2></div>
<div class="field"><label>Naam</label><input id="businessName" maxlength="100" value="${E(setting('Bedrijfsnaam')||'Lemson Architecten')}"></div>
<div class="field"><label>Logo · PNG, JPG of WebP</label><input id="businessLogoFile" type="file" accept="image/png,image/jpeg,image/webp"></div>
<div class="logo-setting-preview" id="brandLogoPreview"></div><div class="actions">${b('Logo verwijderen','remove-brand-logo','small')}${b('Naam en logo bewaren','save-brand','primary')}</div>
<div class="divider"></div><div class="section-head" style="padding:0 0 12px"><h2>Bestand</h2></div><div class="setting-row"><div><strong>Moederbestand</strong><small>LA-Uren-Km-${app.year}.xlsx</small></div><div class="actions">${b('Importeren','import-excel')}${b('Downloaden','export-excel','primary')}</div></div><input type="file" id="importFile" accept=".xlsx,.xls" hidden><div class="setting-row"><div><strong>STACK</strong><small>Automatisch opslaan in het online moederbestand</small></div>${summary}</div><div class="actions">${b('Opnieuw inloggen','connect-cloud')}${b('Uitloggen','disconnect-cloud')}${safeLocal.getItem(recoveryKey(app.year))?b('Lokale herstelkopie downloaden','download-recovery','small'):''}</div><div class="divider"></div><div class="section-head" style="padding:0 0 12px"><h2>Tarieven</h2></div><div class="setting-row"><div><strong>Standaard uurtarief</strong><small>Alleen gebruikt als een project geen eigen tarief heeft.</small></div><div class="field" style="margin:0"><input class="setting-input" type="number" min="0" step="0.01" id="defaultRate" value="${E(setting('StandaardUurtarief'))}" aria-label="Standaard uurtarief"></div></div><div class="setting-row"><div><strong>Kilometerbedrag voor eigen berekening</strong><small>Voor privévervoer in 2026 is de fiscale aftrek € 0,25 per zakelijke km.</small></div><div class="field" style="margin:0"><input class="setting-input" type="number" min="0" step="0.01" id="kmRate" value="${E(setting('KilometerTarief'))}" aria-label="Kilometertarief"></div></div><div class="actions" style="justify-content:flex-end;margin-top:12px">${b('Tarieven bewaren','save-settings','primary')}</div><div class="divider"></div><div class="section-head" style="padding:0 0 12px"><h2>Activiteiten</h2><span class="muted" style="font-size:12px">10 keuzes</span></div>${a.map((x,i)=>`<div class="setting-row"><div><strong>${i+1}. ${E(x.Naam)}</strong><small>${x.SoortUren==='INDIRECT'?'Indirect':'Direct'}</small></div>${b('Wijzig','edit-activity','small',`data-index="${i}"`)}</div>`).join('')}<div class="divider"></div><div class="section-head" style="padding:0 0 12px"><h2>Jaren</h2></div><div class="setting-row"><div><strong>Nieuw jaar</strong><small>Neem de projecten over. Uren en declaraties beginnen opnieuw.</small></div>${b(`${app.year+1} aanmaken`,'create-next-year')}</div><div class="divider"></div><div class="section-head" style="padding:0 0 12px"><h2>Archief</h2></div><p class="subnote">Bewaar het oorspronkelijke Numbers-bestand en geëxporteerde Excel-bestanden. Conceptdeclaraties zijn geen vervanging van verzonden facturen. Mutaties worden in het bestand geregistreerd.</p><div class="actions">${b('Mutaties exporteren','export-audit')}${b('Registraties CSV','export-register-csv')}</div></div>`;}
function timerKey(){return 'la-stack-timer-'+app.year;}
function timerRead(){try{const t=JSON.parse(safeLocal.getItem(timerKey())||'null');return t&&typeof t.date==='string'&&Number.isFinite(t.elapsed)&&t.elapsed>=0&&Number.isFinite(t.started)?t:null;}catch{return null;}}
function timerWrite(t){if(t)safeLocal.setItem(timerKey(),JSON.stringify(t));else safeLocal.removeItem(timerKey());}
function timerElapsed(t){return t?Math.max(0,t.elapsed+(t.started?Math.max(0,Date.now()-t.started):0)):0;}
function timerText(ms){const x=Math.floor(ms/1000);return [Math.floor(x/3600),Math.floor(x/60)%60,x%60].map(n=>String(n).padStart(2,'0')).join(':');}
function timerPanel(){if(!moduleEnabled('Stopwatch'))return '';const t=timerRead();return `<section class="card stopwatch-panel"><div><small>Stopwatch</small><strong id="timerDisplay">${timerText(timerElapsed(t))}</strong><small>Alleen op dit apparaat; pas na bewaren geregistreerd</small></div><div class="actions">${!t?b('Start','timer-start','primary'):(t.started?b('Pauze','timer-pause'):b('Hervatten','timer-resume'))}${t?b('Registreren','timer-register','primary')+b('Wissen','timer-clear','small'):''}</div></section>`;}
function timerAction(type){if(!requireLogin()||!moduleEnabled('Stopwatch'))return;let t=timerRead();if(type==='timer-start'&&!t){if(yearFromDate(today())!==app.year){notify('Kies eerst het huidige jaar voor de stopwatch.',true);return;}timerWrite({date:today(),elapsed:0,started:Date.now()});}else if(type==='timer-pause'&&t?.started)timerWrite({...t,elapsed:timerElapsed(t),started:0});else if(type==='timer-resume'&&t&&!t.started)timerWrite({...t,started:Date.now()});else if(type==='timer-clear'&&t){if(confirm('De stopwatch wissen? Niet geregistreerde tijd gaat verloren.'))timerWrite(null);}else if(type==='timer-register'&&t){const elapsed=timerElapsed(t),minutes=Math.min(1440,Math.round(elapsed/60000));if(minutes<1){notify('Laat de stopwatch minimaal één minuut lopen.',true);return;}timerWrite({...t,elapsed,started:0});openEntryEditor('',{Datum:t.date,Uren:Math.round(minutes/60*100)/100,fromTimer:true});if(elapsed>86400000)notify('Meer dan 24 uur gemeten. Sla de tijd in meerdere registraties op.');render();return;}render();}
function canDeleteEntry(r){
 if(!r)return false;
 if(num(r.VroegerGedeclareerdeUren)>0)return false;
 // Preserve references for all claims, including cancelled claims.
 return !app.db.Declaratieregels.some(x=>x.RegistratieId===r.Id);
}
function deleteEntry(id){
 if(!requireLogin())return false;
 const r=app.db.Registraties.find(x=>x.Id===id);
 if(!r){notify('Registratie niet gevonden.',true);return false;}
 if(!canDeleteEntry(r)){notify('Deze uren hebben declaratiehistorie. Verwijderen is niet toegestaan; bekijk Declaraties voor een correctie.',true);return false;}
 if(!confirm('Registratie van '+dateLabel(r.Datum)+' ('+dec(regHours(r))+' uur) verwijderen? De uren en kilometers verdwijnen uit de totalen. De verwijdering wordt vastgelegd in het mutatielog.'))return false;
 audit('Verwijderd','Registratie',r.Id,{...r});
 app.db.Registraties=app.db.Registraties.filter(x=>x.Id!==r.Id);
 if(app.agendaSelected===id)app.agendaSelected='';
 closeModal();persist();render();notify('Registratie verwijderd; een kopie staat in het mutatielog.',false,true);
 return true;
}
function repeatEntry(id){if(!requireLogin()||!moduleEnabled('Herhalen'))return;const r=app.db.Registraties.find(x=>x.Id===id);if(!r||!project(r.Projectnummer)||!isActive(project(r.Projectnummer))){notify('Dit project is niet meer actueel. Kopiëren is niet mogelijk.',true);return;}const date=yearFromDate(today())===app.year?today():`${app.year}-${String(app.month).padStart(2,'0')}-01`;openEntryEditor('',{Datum:date,Projectnummer:r.Projectnummer,Activiteit:r.Activiteit,Omschrijving:r.Omschrijving,Uren:r.Uren});}
function renderAgenda(){
 const calendar=window.LAAgenda;
 if(!calendar){$('app').innerHTML='<div class="card card-pad">Agenda is niet geladen. Vernieuw de website.</div>';return;}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(app.agendaDate))app.agendaDate=`${app.year}-01-01`;
 $('app').innerHTML=timerPanel()+calendar.render({
  year:app.year,anchor:app.agendaDate,mode:app.agendaMode,fullDay:!!app.agendaFullDay,project:app.agendaProject,kind:app.agendaKind,
  selectedId:app.agendaSelected,today:today(),entries:app.db.Registraties,projects:app.db.Projecten,
  getProjectName:projectName
 });
}
function renderLogin(){
 const pageLocation=globalThis.location;
 if(pageLocation?.protocol==='http:'&&!['localhost','127.0.0.1'].includes(pageLocation.hostname)){
  const secureURL='https://'+pageLocation.host+pageLocation.pathname+pageLocation.search;
  $('app').innerHTML='<section class="card login-card"><h1>Beveiligde verbinding nodig</h1><p>Deze website is via HTTP geopend. Voor het inloggen en opslaan van uren moet de website via HTTPS bereikbaar zijn.</p><a class="btn primary" href="'+E(secureURL)+'">Website beveiligd openen</a><p class="subnote">Lukt dit niet? Controleer het SSL-certificaat en schakel HTTPS in bij de domeininstellingen. Voer je toegangscode hier niet in.</p></section>';
  return;
 }
 $('app').innerHTML=`<section class="card login-card"><h1>Inloggen</h1><form id="stackLoginForm"><div class="field"><label for="cloudUrl">Adres beveiligde koppeling</label><input id="cloudUrl" type="url" value="${E(app.cloud.url)}" placeholder="https://…workers.dev" required></div><div class="field"><label for="cloudPassword">Toegangscode</label><input id="cloudPassword" type="password" placeholder="Toegangscode" autocomplete="current-password"></div><button class="btn primary login-submit" type="submit" ${cloudConnecting?'disabled':''}>${cloudConnecting?'Inloggen…':'Inloggen'}</button></form><div class="bookuur-login-links"><a href="handleiding.html">Handleiding</a><a href="starten.html">Nieuw bij Boekuur?</a></div><p class="subnote">Deze toegang hoort bij één bestaande STACK-administratie. Een ander bedrijf gebruikt een eigen account.</p></section>`;
}
function render(){document.body.classList.toggle('stack-authed',app.cloud.connected);document.body.classList.toggle('stack-dark',app.cloud.connected&&moduleEnabled('Donker'));const clientsTab=$('clientsTab');if(clientsTab)clientsTab.hidden=!app.cloud.connected||!moduleEnabled('Klanten');renderBrand();const tabs=document.querySelector('.tabs');if(tabs)tabs.hidden=!app.cloud.connected;if(!app.cloud.connected){renderLogin();return;}if(!app.wizard)initWizard();switch(app.page){case 'agenda':renderAgenda();break;case 'kilometers':renderKilometers();break;case 'klanten':renderClients();break;case 'registreren':renderRegistration();break;case 'projecten':renderProjects();break;case 'declaraties':renderBilling();break;case 'overzicht':renderOverview();break;case 'maandoverzicht':renderMonthOverview();break;case 'instellingen':renderSettings();showLogoPreview();break;}}
function wizardRead(){let w=app.wizard,s=w.step,input=$('wizValue');if(s===0){w.Datum=input?.value||'';if(!w.Datum||yearFromDate(w.Datum)!==app.year)throw Error('Kies een datum in het geselecteerde jaar.');}
if(s===1){w.Projectnummer=input?.value||'';if(!project(w.Projectnummer))throw Error('Kies een project.');}
if(s===2){w.Activiteit=input?.value||'';if(!w.Activiteit)throw Error('Kies een activiteit.');let a=app.db.Activiteiten.find(x=>x.Naam===w.Activiteit);w.SoortUren=a?.SoortUren||w.SoortUren||'DIRECT';}
if(s===3){w.Uren=String(input?.value??'');if(!(num(w.Uren)>0&&num(w.Uren)<=24))throw Error('Vul het aantal uren in (maximaal 24).');}
if(s===4)w.Omschrijving=input?.value||'';
if(s===6){w.VanPostcode=input?.value.trim()||'';if(!w.VanPostcode)throw Error('Vul een vertrekpostcode of adres in.');}
if(s===7){w.NaarPostcode=input?.value.trim()||'';w.Retour=$('wizReturn')?.checked??true;if(!w.NaarPostcode)throw Error('Vul een bestemmingspostcode of adres in.');}
if(s===8){w.Km=String(input?.value??'');if(!(num(w.Km)>0))throw Error('Vul de gereden kilometers in.');for(const [key,id] of [['WerkelijkVertrek','rideStart'],['WerkelijkeBestemming','rideEnd'],['OdometerBegin','rideOdoStart'],['OdometerEind','rideOdoEnd'],['RouteOpmerking','rideRoute'],['ReistijdMinuten','rideMinutes']]){if($(id))w[key]=$(id).value;}if(!w.KmMethode)w.KmMethode='Handmatig';}}
function wizardNext(skip=false){if(!requireLogin())return;try{if(!skip)wizardRead();}catch(e){$('wizError').textContent=e.message;return;}app.wizard.step++;render();if(app.wizard.step===8&&app.wizard.hasRide)routeAuto();else $('wizValue')?.focus();}
function wizardBack(){if(app.wizard.step>0){if(app.wizard.step===5)app.wizard.step=4;else app.wizard.step--;render();}}
async function routeAuto(){let w=app.wizard;let info=$('routeInfo');if(!info||!w.VanPostcode||!w.NaarPostcode)return;info.textContent='Afstand berekenen…';try{let data=await routeDistance(w.VanPostcode,w.NaarPostcode);if(app.wizard!==w||w.step!==8)return;w.Km=String(round(data.km*(w.Retour?2:1)));w.KmMethode=data.source||'Routeberekening (postcode)';$('wizValue').value=w.Km;info.textContent=`${dec(w.Km)} km ${w.Retour?'retour':'enkele reis'} · berekend vanaf postcodecentra. Controleer de werkelijk gereden afstand.`;}catch(e){if(!info.isConnected)return;info.textContent=`Automatisch berekenen mislukt: ${e.message}. Vul de gereden kilometers zelf in.`;}}
async function geocode(q){
 const postcode=String(q).trim().toUpperCase().replace(/\s+/g,'');
 const exact=/^[1-9][0-9]{3}[A-Z]{2}$/.test(postcode),u=new URL('https://api.pdok.nl/bzk/locatieserver/search/v3_1/free');
 u.searchParams.set('q',exact?postcode:q);u.searchParams.set('rows','10');
 if(exact)u.searchParams.set('fq','type:postcode');
 const r=await fetch(u,{headers:{Accept:'application/json'}});if(!r.ok)throw Error('Postcodezoeker niet beschikbaar');
 const json=await r.json(),rows=json?.response?.docs||[];
 const match=exact?rows.find(d=>String(d.postcode||d.weergavenaam||'').toUpperCase().replace(/\s+/g,'').includes(postcode)):rows[0];
 const d=match||(!exact?rows[0]:null);
 const text=d?.centroide_ll;
 const m=String(text||'').match(/^POINT\s*\(([-\d.]+)\s+([-\d.]+)\)$/i);
 if(!m)throw Error(`Geen locatie gevonden voor ${q}`);
 return [Number(m[1]),Number(m[2])];
}
async function routeDistance(from,to){
 if(app.cloud.connected){let q=`?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  try{let r=await fetch(`${app.cloud.url}/api/route${q}`,{headers:{Authorization:`Bearer ${app.cloud.password}`}});if(r.ok)return await r.json();}catch(e){/* gebruik publieke router indien beschikbaar */}}
 const [a,b]=await Promise.all([geocode(from),geocode(to)]);
 const u=`https://router.project-osrm.org/route/v1/driving/${a.join(',')};${b.join(',')}?overview=false`;
 const r=await fetch(u,{headers:{Accept:'application/json'}});if(!r.ok)throw Error('Autoroute niet beschikbaar');
 const j=await r.json(),meters=j?.routes?.[0]?.distance;
 if(!Number.isFinite(meters)||meters<0)throw Error('Geen autoroute gevonden');
 return {km:round(meters/1000),source:'OSRM · postcodecentra (indicatief)'};
}
function saveWizard(){if(!requireLogin())return;try{wizardRead();}catch(e){$('wizError').textContent=e.message;return;}let w=app.wizard,old=w.id?app.db.Registraties.find(r=>r.Id===w.id):null;if(!project(w.Projectnummer)){notify('Project niet gevonden.',true);return;}let now=new Date().toISOString();let val={Id:old?.Id||uid(),Datum:w.Datum,Begintijd:old?.Begintijd||'',Eindtijd:old?.Eindtijd||'',Projectnummer:w.Projectnummer,Activiteit:w.Activiteit,Omschrijving:w.Omschrijving,Uren:round(num(w.Uren)),SoortUren:w.SoortUren||'DIRECT',VanPostcode:w.hasRide?w.VanPostcode:'',NaarPostcode:w.hasRide?w.NaarPostcode:'',Retour:w.hasRide?(w.Retour?'Ja':'Nee'):'',Km:w.hasRide?round(num(w.Km)):0,ReistijdMinuten:w.hasRide?num(w.ReistijdMinuten):0,KmMethode:w.hasRide?w.KmMethode:'',OdometerBegin:w.hasRide?w.OdometerBegin:'',OdometerEind:w.hasRide?w.OdometerEind:'',WerkelijkVertrek:w.hasRide?w.WerkelijkVertrek:'',WerkelijkeBestemming:w.hasRide?w.WerkelijkeBestemming:'',RouteOpmerking:w.hasRide?w.RouteOpmerking:'',FacturatieStatus:old?.FacturatieStatus||'open',VroegerGedeclareerdeUren:old?.VroegerGedeclareerdeUren||0,BronMaand:old?.BronMaand||monthOf({Datum:w.Datum}),BronRij:old?.BronRij||'',Aangemaakt:old?.Aangemaakt||now,Gewijzigd:now};if(old&&regHours(val)<num(old.VroegerGedeclareerdeUren)+allocations(old.Id)){notify('De uren kunnen niet lager zijn dan de al gedeclareerde uren.',true);return;}if(old){let before={...old};Object.assign(old,val);audit('Gewijzigd','Registratie',old.Id,{voor:before,na:val});}else{app.db.Registraties.push(val);audit('Toegevoegd','Registratie',val.Id,val.Datum);}if(w.hasRide&&w.VanPostcode)setSetting('StandaardVertrekPostcode',w.VanPostcode);app.month=monthOf(val);initWizard();app.showAllEntries=false;persist();render();notify('Registratie opgeslagen.',false,true);}
function modal(title,body,actions){$('dialogRoot').innerHTML=`<div class="dialog-backdrop" role="presentation"><div class="dialog" role="dialog" aria-modal="true" aria-label="${E(title)}"><h2>${E(title)}</h2>${body}<div class="dialog-actions">${actions}</div></div></div>`;}
function closeModal(){app.timerDraft=false;clearTimeout(editRouteTimer);editRouteRun++;$('dialogRoot').innerHTML='';}
function initProjectWizard(id=''){if(id){openProjectEditor(id);return;}const old=id?project(id):null;app.projectWizard={id,step:0,Projectnummer:old?.Projectnummer||'',Omschrijving:old?.Omschrijving||'',Actueel:old?.Actueel||'J',Uurtarief:old?.Uurtarief||'',Prijsafspraak:old?.Prijsafspraak||'Uren',Contractbedrag:old?.Contractbedrag||'',Opmerking:old?.Opmerking||''};renderProjectWizard();}
function renderProjectWizard(){const w=app.projectWizard,s=w.step;let q=['Projectnummer','Omschrijving','Is dit project actueel?','Uurtarief','Prijsafspraak','Contractbedrag'][s];let val=w[q]||'',ctl='';if(s===2)ctl=`<select id="projectValue"><option value="J" ${w.Actueel==='J'?'selected':''}>Ja</option><option value="N" ${w.Actueel==='N'?'selected':''}>Nee</option></select>`;else if(s===4)ctl=`<select id="projectValue"><option value="Uren" ${w.Prijsafspraak==='Uren'?'selected':''}>Uurtarief</option><option value="Vast bedrag" ${w.Prijsafspraak==='Vast bedrag'?'selected':''}>Vast bedrag</option><option value="Percentage" ${w.Prijsafspraak==='Percentage'?'selected':''}>Percentage</option></select>`;else ctl=`<input id="projectValue" type="${s===3||s===5?'number':'text'}" ${s===3||s===5?'min="0" step="0.01"':''} ${s===0&&w.id?'readonly':''} value="${E(val)}" placeholder="${s===3?'Leeg = standaardtarief':''}">`;
let detail=s===3?'Leeg laten om het standaardtarief te gebruiken.':s===5?'Alleen nodig bij vaste bedragen of percentages.':'';modal(w.id?'Project wijzigen':'Nieuw project',`<div class="step-marker">${s+1} / 6</div><h3 class="question">${q}</h3><div class="field">${ctl}${detail?`<small>${detail}</small>`:''}</div><div id="projectError" class="form-error"></div>`,`${b('Vorige','project-back','ghost',s===0?'disabled':'')}${b(s===5?'Bewaren':'Verder','project-next','primary')}`);$('projectValue')?.focus();}
function saveProjectWizard(){if(!requireLogin())return;let w=app.projectWizard,pr={Projectnummer:normalizedProject(w.Projectnummer),Omschrijving:w.Omschrijving,Actueel:w.Actueel,Uurtarief:round(num(w.Uurtarief))||'',Prijsafspraak:w.Prijsafspraak,Contractbedrag:round(num(w.Contractbedrag))||'',Opmerking:w.Opmerking};let old=w.id?project(w.id):null;if(old){Object.assign(old,pr);audit('Gewijzigd','Project',pr.Projectnummer,pr.Omschrijving);}else{app.db.Projecten.push(pr);audit('Toegevoegd','Project',pr.Projectnummer,pr.Omschrijving);}closeModal();persist();render();notify('Project bewaard.',false,true);if(app.page==='registreren'&&!old){app.wizard.Projectnummer=pr.Projectnummer;app.wizard.step=2;render();}}
function projectWizardNext(){if(!requireLogin())return;let w=app.projectWizard,s=w.step,val=$('projectValue')?.value.trim();if(s===0){let no=normalizedProject(val);if(!no){$('projectError').textContent='Projectnummer invullen.';return;}if(!w.id&&project(no)){$('projectError').textContent='Dit nummer bestaat al.';return;}w.Projectnummer=no;}if(s===1){if(!val){$('projectError').textContent='Omschrijving invullen.';return;}w.Omschrijving=val;}if(s===2)w.Actueel=val;if(s===3)w.Uurtarief=val;if(s===4)w.Prijsafspraak=val;if(s===5)w.Contractbedrag=val;if(s<5){w.step++;renderProjectWizard();}else saveProjectWizard();}
// Eén compleet venster voor bestaande registraties. Nieuwe registraties behouden de stapsgewijze invoer.
let editRouteTimer=null,editRouteRun=0,editLastRouteKey='';
function editField(label,control){return `<div class="field"><label>${label}</label>${control}</div>`;}
function openEntryEditor(id,defaults={}){if(!requireLogin())return;
 editLastRouteKey='';editRouteRun++;clearTimeout(editRouteTimer);
 const original=id?app.db.Registraties.find(x=>x.Id===id):null;
 if(id&&!original)return;
 if(!app.db.Projecten.length){notify('Voeg eerst een project toe of importeer het Excel-moederbestand.',true);return;}
 if(!id)app.timerDraft=!!defaults.fromTimer;
 const r=original||{Id:'',Datum:defaults.Datum||today(),Projectnummer:defaults.Projectnummer||app.agendaProject||app.db.Projecten.find(isActive)?.Projectnummer||app.db.Projecten[0].Projectnummer,Activiteit:defaults.Activiteit||app.db.Activiteiten[0]?.Naam||'',Omschrijving:defaults.Omschrijving||'',Uren:defaults.Uren||1,Begintijd:defaults.Begintijd||'',Eindtijd:defaults.Eindtijd||'',Km:0,Retour:'Ja'};
 const projects=[...app.db.Projecten].sort((a,b)=>Number(isActive(b))-Number(isActive(a))||String(a.Projectnummer).localeCompare(String(b.Projectnummer),'nl',{numeric:true}));
 const activityNames=[...new Set([...app.db.Activiteiten.map(x=>x.Naam),r.Activiteit].filter(Boolean))];
 const ride=!!(num(r.Km)||r.VanPostcode||r.NaarPostcode);
 const input=(id,value,extra='')=>`<input id="${id}" value="${E(value??'')}" ${extra}>`;
 const body=`<div class="editor-grid">
  ${editField('Datum',input('editDate',r.Datum,`type="date" min="${app.year}-01-01" max="${app.year}-12-31"`))}
  ${editField('Project',`<select id="editProject">${projects.map(p=>`<option value="${E(p.Projectnummer)}" ${normalizedProject(r.Projectnummer)===normalizedProject(p.Projectnummer)?'selected':''}>${E(p.Projectnummer)} · ${E(p.Omschrijving)}</option>`).join('')}</select>`)}
  ${editField('Activiteit',`<select id="editActivity">${activityNames.map(x=>`<option ${x===r.Activiteit?'selected':''} value="${E(x)}">${E(x)}</option>`).join('')}</select>`)}
  ${editField('Begintijd · optioneel',input('editStartTime',r.Begintijd||'','type="time" step="300"'))}
  ${editField('Eindtijd · optioneel',input('editEndTime',r.Eindtijd||'','type="time" step="300"'))}
  ${editField('Uren',input('editHours',r.Uren,'type="number" min="0.01" max="24" step="0.01"'))}
  <div class="editor-wide">${editField('Omschrijving',`<textarea id="editDescription">${E(r.Omschrijving)}</textarea>`)}</div>
  </div><p class="agenda-time-hint" id="editTimeHint">Met twee tijden wordt het aantal uren automatisch berekend. Laat beide leeg om alleen uren te registreren.</p>
  <label class="check"><input id="editHasRide" type="checkbox" ${ride?'checked':''}> Autorit registreren</label>
  <div id="editRideFields" ${ride?'':'hidden'}>
    <div class="editor-grid">
    ${editField('Van postcode',input('editFrom',r.VanPostcode,'placeholder="7462 MR" autocomplete="postal-code"'))}
    ${editField('Naar postcode',input('editTo',r.NaarPostcode,'placeholder="7511 AB" autocomplete="postal-code"'))}
    <label class="check"><input id="editReturn" type="checkbox" ${r.Retour!=='Nee'?'checked':''}> Heen en terug</label>
    ${editField('Km totaal',input('editKm',r.Km,'type="number" min="0" step="0.1"'))}
    </div><p class="subnote" id="editRouteStatus">${E(r.KmMethode||'Berekening op basis van autoroute')}</p>
    ${b('Km opnieuw berekenen','recalculate-edit-km','small')}
    <details class="editor-details"><summary>Aanvullende ritgegevens</summary>
      <div class="editor-grid">${editField('Werkelijk vertrek',input('editAddressFrom',r.WerkelijkVertrek))}${editField('Werkelijke bestemming',input('editAddressTo',r.WerkelijkeBestemming))}${editField('Km-stand begin',input('editOdoFrom',r.OdometerBegin,'type="number" min="0"'))}${editField('Km-stand eind',input('editOdoTo',r.OdometerEind,'type="number" min="0"'))}${editField('Reistijd minuten',input('editRideMinutes',r.ReistijdMinuten,'type="number" min="0"'))}${editField('Route-opmerking',input('editRideNote',r.RouteOpmerking))}</div>
    </details>
  </div><div id="editError" class="form-error" aria-live="polite"></div>`;
 modal(original?'Registratie wijzigen':'Registratie toevoegen',body,`${b('Annuleren','close-modal')}${original?b('Verwijderen','delete-entry','danger',`data-id="${E(id)}"`):''}${original&&moduleEnabled('Herhalen')?b('Kopieer als nieuw','repeat-entry','',`data-id="${E(id)}"`):''}${b('Bewaren','save-entry-edit','primary',`data-id="${E(id)}"`)}`);
 const d=$('dialogRoot').querySelector('.dialog');d.classList.add('wide-editor');syncEditDuration();
}
function syncEditDuration(){
 const start=$('editStartTime')?.value||'',end=$('editEndTime')?.value||'';
 const hours=$('editHours'),hint=$('editTimeHint');if(!hours||!hint)return;
 const calculated=window.LAAgenda?.duration(start,end);
 if(start&&end){
  if(calculated!==null&&calculated>0){hours.readOnly=true;hours.value=String(calculated);hint.textContent='Duur automatisch berekend op basis van begin- en eindtijd.';hint.classList.remove('error');}
  else{hours.readOnly=true;hint.textContent='Eindtijd moet later zijn dan begintijd, op dezelfde dag.';hint.classList.add('error');}
 }else{
  hours.readOnly=false;
  hint.textContent=start||end?'Vul beide tijden in, of verwijder beide tijden om uren handmatig in te voeren.':'Geen tijden ingevuld: vul het aantal uren zelf in.';
  hint.classList.remove('error');
 }
}
function toggleEditRide(){const panel=$('editRideFields');if(panel)panel.hidden=!$('editHasRide').checked;if($('editHasRide').checked)scheduleEditRoute();}
function scheduleEditRoute(){const from=$('editFrom')?.value.trim(),to=$('editTo')?.value.trim();
 if(!$('editHasRide')?.checked||!from||!to)return;const key=JSON.stringify([from,to,$('editReturn')?.checked]);if(key===editLastRouteKey)return;
 editLastRouteKey=key;editRouteRun++;clearTimeout(editRouteTimer);if($('editKm'))$('editKm').value='';const status=$('editRouteStatus');if(status)status.textContent='Autoroute wordt berekend…';editRouteTimer=setTimeout(calculateEditKm,650);
}
async function calculateEditKm(){
 clearTimeout(editRouteTimer);const from=$('editFrom')?.value.trim(),to=$('editTo')?.value.trim(),ret=$('editReturn')?.checked;
 const status=$('editRouteStatus');if(!status)return;
 if(!from||!to){status.textContent='Vul beide postcodes in.';return;}
 status.textContent='Autoroute berekenen…';const request=++editRouteRun;
 try{const result=await routeDistance(from,to);if(request!==editRouteRun||!$('editFrom')||$('editFrom').value.trim()!==from||$('editTo').value.trim()!==to)return;
  const distance=round(result.km*(ret?2:1));$('editKm').value=distance;$('editKm').dataset.method=result.source||'Autoroute op postcodes';
  status.textContent=`${dec(distance)} km ${ret?'heen en terug':'enkele reis'} · indicatief, corrigeer indien nodig.`;
 }catch(e){if(request!==editRouteRun||!$('editRouteStatus'))return;status.textContent=`Niet automatisch berekend: ${e.message}. Vul km handmatig in.`;}
}
function saveEntryEdit(id){if(!requireLogin())return;
 const original=id?app.db.Registraties.find(r=>r.Id===id):null;if(id&&!original)return;
 const msg=$('editError'),fail=t=>{if(msg)msg.textContent=t;};
 const date=$('editDate').value,pr=$('editProject').value,activity=$('editActivity').value;
 const start=$('editStartTime')?.value||'',end=$('editEndTime')?.value||'';
 if(yearFromDate(date)!==app.year||!/^\d{4}-\d{2}-\d{2}$/.test(date))return fail('Vul een datum in dit jaar in.');
 if(!project(pr))return fail('Kies een geldig project.');
 if(!activity)return fail('Kies een activiteit.');
 if(Boolean(start)!==Boolean(end))return fail('Vul beide tijden in, of laat beide leeg.');
 const duration=start?window.LAAgenda?.duration(start,end):null;
 if(start&&(duration===null||duration===undefined||duration<=0))return fail('Eindtijd moet later zijn dan begintijd op dezelfde dag.');
 const hours=start?duration:num($('editHours').value);
 if(!(hours>0&&hours<=24))return fail('Vul een geldig aantal uren in (maximaal 24).');
 if(original&&hours+0.0001<num(original.VroegerGedeclareerdeUren)+allocations(id))return fail('Minder uren dan al gedeclareerd is niet toegestaan.');
 if(start){
  const a=window.LAAgenda.minute(start),b=window.LAAgenda.minute(end);
  const overlap=app.db.Registraties.find(r=>r.Id!==id&&r.Datum===date&&window.LAAgenda.interval(r)&&a<window.LAAgenda.interval(r).end&&b>window.LAAgenda.interval(r).start);
  if(overlap&&!confirm('Dit tijdvak overlapt een andere registratie op '+date+'. Toch bewaren?'))return;
 }
 const ride=$('editHasRide').checked,from=ride?$('editFrom').value.trim():'',to=ride?$('editTo').value.trim():'',km=ride?num($('editKm').value):0;
 if(ride&&(!from||!to))return fail('Vul de vertrek- en bestemmingspostcode in.');
 if(ride&&(!(km>=0)||!Number.isFinite(km)))return fail('Vul geldige kilometers in.');
 if(ride&&!$('editKm').value.trim())return fail('Laat de kilometers berekenen of vul ze zelf in.');
 const now=new Date().toISOString();
 const updated={Datum:date,Begintijd:start,Eindtijd:end,Projectnummer:pr,Activiteit:activity,Omschrijving:$('editDescription').value,Uren:round(hours),SoortUren:app.db.Activiteiten.find(a=>a.Naam===activity)?.SoortUren||original?.SoortUren||'DIRECT',VanPostcode:from,NaarPostcode:to,Retour:ride?($('editReturn').checked?'Ja':'Nee'):'',Km:ride?round(km):0,KmMethode:ride?($('editKm').dataset.method||(km!==num(original?.Km)?'Handmatig':original?.KmMethode||'Handmatig')):'',WerkelijkVertrek:ride?$('editAddressFrom').value:'',WerkelijkeBestemming:ride?$('editAddressTo').value:'',OdometerBegin:ride?$('editOdoFrom').value:'',OdometerEind:ride?$('editOdoTo').value:'',ReistijdMinuten:ride?num($('editRideMinutes').value):0,RouteOpmerking:ride?$('editRideNote').value:'',BronMaand:Number(date.slice(5,7)),Gewijzigd:now};
 let saved;
 if(original){
  const previous={...original};Object.assign(original,updated);saved=original;
  audit('Gewijzigd','Registratie',id,{voor:previous,na:{...original}});
 }else{
  saved={Id:uid(),...updated,FacturatieStatus:'open',VroegerGedeclareerdeUren:0,BronRij:'',Aangemaakt:now};
  app.db.Registraties.push(saved);audit('Toegevoegd','Registratie',saved.Id,{datum:date,project:pr,uren:hours});
 }
 if(ride&&from)setSetting('StandaardVertrekPostcode',from);
 app.month=Number(date.slice(5,7));app.agendaDate=date;app.agendaSelected=saved.Id;
 if(!original&&app.timerDraft){const t=timerRead();if(t){const remaining=Math.max(0,timerElapsed(t)-Math.round(hours*3600000));timerWrite(remaining>=60000?{...t,elapsed:remaining,started:0}:null);}app.timerDraft=false;}closeModal();initWizard();persist();render();notify(original?'Registratie gewijzigd.':'Registratie toegevoegd.',false,true);
}
function openProjectEditor(id){
 const p=project(id);if(!p)return;const input=(name,v,attr='')=>`<input id="${name}" value="${E(v??'')}" ${attr}>`;
 modal('Project wijzigen',`<div class="editor-grid">
  ${editField('Projectnummer',input('projectEditNo',p.Projectnummer,'maxlength="32"'))}
  ${editField('Omschrijving',input('projectEditName',p.Omschrijving,'maxlength="200"'))}
  ${editField('Actueel',`<select id="projectEditActive"><option value="J" ${isActive(p)?'selected':''}>Ja</option><option value="N" ${!isActive(p)?'selected':''}>Nee</option></select>`)}
  ${editField('Uurtarief (leeg = standaard)',input('projectEditRate',p.Uurtarief,'type="number" min="0" step="0.01"'))}
  ${editField('Prijsafspraak',`<select id="projectEditType">${['Uren','Vast bedrag','Percentage'].map(x=>`<option value="${x}" ${p.Prijsafspraak===x?'selected':''}>${x}</option>`).join('')}</select>`)}
  ${editField('Contractbedrag',input('projectEditAmount',p.Contractbedrag,'type="number" min="0" step="0.01"'))}
  ${moduleEnabled('Klanten')?editField('Klant',`<select id="projectEditClient"><option value="">Geen klant</option>${app.db.Klanten.filter(c=>c.Actueel!=='N'||c.Id===p.KlantId).map(c=>`<option value="${E(c.Id)}" ${p.KlantId===c.Id?'selected':''}>${E(c.Naam)}</option>`).join('')}</select>`):''}
  ${moduleEnabled('Budgetten')?editField('Jaarurenbudget (0 = geen)',input('projectEditBudgetHours',p.BudgetUren||'','type="number" min="0" step="0.01"'))+editField('Jaarbudget € (0 = geen)',input('projectEditBudgetEuro',p.BudgetEuro||'','type="number" min="0" step="0.01"')):''}
  <div class="editor-wide">${editField('Opmerking',`<textarea id="projectEditNote">${E(p.Opmerking)}</textarea>`)}</div>
 </div><div id="projectEditError" class="form-error" aria-live="polite"></div>`,`${b('Annuleren','close-modal')}${b('Bewaren','save-project-edit','primary',`data-id="${E(id)}"`)}`);
 $('dialogRoot').querySelector('.dialog').classList.add('wide-editor');
}
function saveProjectEdit(id){if(!requireLogin())return;
 const p=project(id);if(!p)return;
 const no=normalizedProject($('projectEditNo').value),desc=$('projectEditName').value.trim(),rate=$('projectEditRate').value,amount=$('projectEditAmount').value;
 if(!no||no.length>32){$('projectEditError').textContent='Vul een geldig projectnummer in.';return;}
 if(no!==normalizedProject(id)&&project(no)){$('projectEditError').textContent='Dit projectnummer bestaat al.';return;}
 if(!desc){$('projectEditError').textContent='Omschrijving invullen.';return;}
 if((rate&&(!Number.isFinite(Number(rate))||Number(rate)<0))||(amount&&(!Number.isFinite(Number(amount))||Number(amount)<0))){$('projectEditError').textContent='Gebruik positieve bedragen.';return;}
 const budHours=moduleEnabled('Budgetten')?num($('projectEditBudgetHours').value):num(p.BudgetUren),budEuro=moduleEnabled('Budgetten')?num($('projectEditBudgetEuro').value):num(p.BudgetEuro);
 if(budHours<0||budEuro<0||budHours>1000000||budEuro>100000000){$('projectEditError').textContent='Ongeldig budget.';return;}
 const clientId=moduleEnabled('Klanten')?$('projectEditClient').value:(p.KlantId||'');if(clientId&&!app.db.Klanten.some(c=>c.Id===clientId)){$('projectEditError').textContent='Klant niet gevonden.';return;}
 const old={...p};Object.assign(p,{Projectnummer:no,Omschrijving:desc,Actueel:$('projectEditActive').value,Uurtarief:rate?round(Number(rate)):'',Prijsafspraak:$('projectEditType').value,Contractbedrag:amount?round(Number(amount)):'',Opmerking:$('projectEditNote').value,KlantId:clientId,BudgetUren:budHours||'',BudgetEuro:budEuro||''});
 if(no!==normalizedProject(id)){for(const sheet of ['Registraties','Declaraties','HistorischeDeclaraties'])for(const row of app.db[sheet])if(normalizedProject(row.Projectnummer)===normalizedProject(id))row.Projectnummer=no;if(normalizedProject(app.billingProject)===normalizedProject(id))app.billingProject=no;if(normalizedProject(app.wizard?.Projectnummer)===normalizedProject(id))app.wizard.Projectnummer=no;}
 audit('Gewijzigd','Project',id,{voor:old,na:{...p}});closeModal();persist();render();notify('Project gewijzigd.',false,true);
}
function reviewLegacy(id){
 const r=app.db.Registraties.find(x=>x.Id===id);if(!r)return;
 const current=String(r.FacturatieStatus||'onbekend').toLowerCase();
 const oldHours=num(r.VroegerGedeclareerdeUren),maxHistorical=Math.max(0,round(regHours(r)-allocations(r.Id))); const option=current==='open'?(oldHours>0?(oldHours>=maxHistorical?'historisch':'gedeeltelijk'):'open'):current==='uitgesloten'?'uitgesloten':'onbekend';
 const content='<p class="tagline">'+E(dateLabel(r.Datum))+' · '+E(r.Activiteit)+' · '+dec(r.Uren)+' uur</p><div class="field"><label>Status</label><select id="reviewStatus"><option value="open" '+(option==='open'?'selected':'')+'>Openstaand (niet eerder gedeclareerd)</option><option value="historisch" '+(option==='historisch'?'selected':'')+'>Al gedeclareerd (historisch)</option><option value="gedeeltelijk" '+(option==='gedeeltelijk'?'selected':'')+'>Gedeeltelijk historisch gedeclareerd</option><option value="onbekend" '+(option==='onbekend'?'selected':'')+'>Nog te beoordelen</option><option value="uitgesloten" '+(option==='uitgesloten'?'selected':'')+'>Niet declarabel</option></select></div><div class="field"><label>Al eerder gedeclareerde uren (uit oude administratie)</label><input id="reviewAlready" type="number" step="0.01" min="0" max="'+E(maxHistorical)+'" value="'+E(oldHours)+'"></div><p class="subnote">Uren die al aan een concept of verzonden declaratie zijn gekoppeld, blijven beschermd. Deze correctie wordt in het mutatielog opgeslagen.</p><div id="reviewError" class="form-error" aria-live="polite"></div>';
 modal('Declaratiestatus beoordelen',content,b('Annuleren','close-modal')+b('Bewaren','save-review','primary','data-id="'+E(id)+'"'));
 const select=$('reviewStatus'),input=$('reviewAlready');
 if(select&&input){const sync=()=>{if(select.value==='open')input.value='0';if(select.value==='historisch')input.value=String(maxHistorical);input.readOnly=['open','historisch'].includes(select.value);};select.addEventListener('change',sync);sync();}
}
function saveReview(id){
 if(!requireLogin())return false;const r=app.db.Registraties.find(x=>x.Id===id);if(!r)return false;
 const choice=$('reviewStatus')?.value,value=$('reviewAlready')?.value,already=Number(String(value||'').replace(',','.')),status=['historisch','gedeeltelijk'].includes(choice)?'open':choice;
 const error=$('reviewError');const fail=t=>{if(error)error.textContent=t;else notify(t,true);return false;};
 if(!['open','historisch','gedeeltelijk','onbekend','uitgesloten'].includes(choice))return fail('Kies een geldige status.');
 if(!String(value||'').trim()||!Number.isFinite(already)||already<0||Math.round(already*100)/100!==already)return fail('Vul een geldig aantal eerder gedeclareerde uren in.');
 if(already+allocations(r.Id)>regHours(r)+.0001)return fail('Historische en gekoppelde declaraties samen mogen de geregistreerde uren niet overschrijden.');
 if(choice==='open'&&already!==0)return fail('Openstaand betekent nul eerder gedeclareerde uren.');
 if(choice==='historisch'&&Math.abs(already+allocations(r.Id)-regHours(r))>.0001)return fail('Het resterende saldo moet volledig als historisch worden gemarkeerd.');
 if(choice==='gedeeltelijk'&&(!(already>0)||already+allocations(r.Id)>=regHours(r)-.0001))return fail('Kies een positief aantal historische uren met nog een openstaand saldo.');
 const before=billingAvailability(app.billingProject),selection={...app.billHours};
 const prev={status:r.FacturatieStatus||'',historisch:num(r.VroegerGedeclareerdeUren)};
 r.VroegerGedeclareerdeUren=already;r.FacturatieStatus=status;r.Gewijzigd=new Date().toISOString();
 audit('Beoordeling gewijzigd','Historische uren',id,{voor:prev,na:{status,historisch:already}});
 app.billHours=reconcileBillingHours(before,billingAvailability(app.billingProject),selection);
 closeModal();persist();render();notify('Declaratiestatus opgeslagen.',false,true);return true;
}
let billingRefreshing=false;
function billingAvailability(p){return new Map(availableEntries(p).map(r=>[r.Id,availableHours(r)]));}
function reconcileBillingHours(before,after,selection){
 const next={};
 for(const [id,left] of after){
  const old=before.get(id),chosen=selection[id]??old;
  next[id]=old===undefined||chosen===undefined||chosen>=old-0.0001?left:Math.min(left,Math.max(0,chosen));
 }
 return next;
}
function billingAvailabilityChanged(before,after){return before.size!==after.size||[...before].some(([id,left])=>after.get(id)!==left);}
function billingDraftSnapshot(){return JSON.stringify([app.billingProject,app.billHours,app.billMethod,app.billBase,app.billPercentage,app.billOverride,$('billReference')?.value,$('billNote')?.value]);}
async function createBill(){
 if(!requireLogin()||billingRefreshing)return;
 if(cloudSaving||app.cloud.conflict){notify('Synchroniseer de administratie eerst voordat je een declaratie vastlegt.',true);return;}
 const year=app.year,p=app.billingProject,session=app.cloud.password,url=app.cloud.url,revision=localRevision,draft=billingDraftSnapshot();
 const before=billingAvailability(p),oldRate=tariff(project(p));
 const button=document.querySelector('[data-action="create-bill"]');
 billingRefreshing=true;if(button)button.disabled=true;
 try{
  if(app.cloud.dirty){clearTimeout(saveTimer);await saveCloud();}
  if(app.cloud.dirty||app.cloud.conflict||!app.cloud.connected)throw Error('Niet alle wijzigingen zijn veilig opgeslagen. Declaratie niet vastgelegd.');
  const response=await fetch(url+'/api/year/'+year,{headers:cloudHeaders(),cache:'no-store'});
  if(!response.ok)throw Error('Actuele uren konden niet worden opgehaald. Declaratie niet vastgelegd.');
  const etag=response.headers.get('etag');if(!etag)throw Error('Bestandsversie ontbreekt. Declaratie niet vastgelegd.');
  const remote=parseWorkbook(await response.arrayBuffer());
  if(!app.cloud.connected||app.cloud.password!==session||app.cloud.url!==url||app.year!==year||localRevision!==revision||app.cloud.dirty||cloudSaving||app.page!=='declaraties'||billingDraftSnapshot()!==draft)throw Error('De administratie of het voorstel is intussen gewijzigd. Probeer opnieuw.');
  app.db=remote;app.cloud.etag=etag;
  try{safeLocal.setItem(`la-db-${year}`,JSON.stringify(remote));safeLocal.setItem(syncedKey(year),etag);}catch(e){}
  const after=billingAvailability(p);
  app.billHours=reconcileBillingHours(before,after,app.billHours);
  if(!project(p)||billingAvailabilityChanged(before,after)||oldRate!==tariff(project(p))){
   render();notify('Actuele uren zijn opgehaald en herberekend. Controleer het bijgewerkte voorstel en klik opnieuw op Declaratie vastleggen.');return;
  }
  createBillFromCurrentData();
 }catch(e){notify(e.message,true);}
 finally{billingRefreshing=false;if(button)button.disabled=false;}
}
function createBillFromCurrentData(){if(!requireLogin())return;let p=project(app.billingProject);if(!p)return;for(let r of availableEntries(p.Projectnummer)){let v=num(app.billHours[r.Id]??availableHours(r));if(v<0||v>availableHours(r)+.0001){notify('Uren overschrijden het openstaande saldo.',true);return;}}let {hrs,amount,rate}=computedBill(),mode=app.billMethod;if((mode==='Uren'&&hrs<=0)||(mode==='Percentage'&&num(app.billPercentage)<=0)||(mode!=='Uren'&&amount<=0)){notify('Selecteer uren of vul een geldig bedrag in.',true);return;}if(amount<=0&&mode==='Uren'){notify('Stel eerst een uurtarief in bij het project.',true);return;}let d={Id:uid(),Projectnummer:p.Projectnummer,Datum:today(),Kenmerk:$('billReference')?.value.trim()||'',Status:'concept',Methode:mode,Uurtarief:rate,Percentage:mode==='Percentage'?num(app.billPercentage):'',Grondslag:mode==='Percentage'||mode==='Vast bedrag'?num(app.billBase):'',BedragExBtw:amount,BtwPercentage:'',Opmerking:$('billNote')?.value||'',Aangemaakt:new Date().toISOString()};for(let r of availableEntries(p.Projectnummer)){let v=num(app.billHours[r.Id]??availableHours(r));if(v>0)app.db.Declaratieregels.push({Id:uid(),DeclaratieId:d.Id,RegistratieId:r.Id,Uren:v,Omschrijving:r.Activiteit});}app.db.Declaraties.push(d);audit('Toegevoegd','Declaratie',d.Id,`${p.Projectnummer}, ${hrs} uur, ${amount} euro`);persist();initializeBilling(p.Projectnummer);render();notify('Declaratievoorstel vastgelegd. Uren zijn gereserveerd.',false,true);}
function createNextYear(){if(!requireLogin())return;let target=app.year+1;modal(`Nieuw jaar ${target}`,`<p>Projecten en activiteiten overnemen uit ${app.year}. Registraties, declaraties en uren beginnen op nul.</p><p class="subnote">Het bestaande jaar blijft ongewijzigd.</p>`,`${b('Annuleren','close-modal')}${b('Jaar aanmaken','confirm-new-year','primary')}`);}
async function confirmNextYear(){
 if(!requireLogin()||cloudSaving||app.cloud.busy||app.cloud.conflict||app.cloud.dirty){notify('Sla eerst het huidige jaar op STACK op.',true);return;}
 const current=app.year,next=current+1,n=defaultDB(next);
 n.Projecten=app.db.Projecten.map(p=>({...p}));n.Klanten=app.db.Klanten.map(c=>({...c}));n.Activiteiten=app.db.Activiteiten.map(a=>({...a}));
 for(const key of ['Bedrijfsnaam','Bedrijfslogo','StandaardUurtarief','StandaardVertrekPostcode','ModuleKlanten','ModuleBudgetten','ModuleWaarschuwingen','ModuleStopwatch','ModuleHerhalen','ModuleDonker']){const found=app.db.Instellingen.find(x=>x.Sleutel===key);if(found){n.Instellingen=n.Instellingen.filter(x=>x.Sleutel!==key);n.Instellingen.push({...found});}}
 n.Mutaties.push({Id:uid(),Tijdstip:new Date().toISOString(),Actie:'Jaar aangemaakt',Type:'Jaar',ObjectId:String(next),Details:'Projectlijst meegenomen'});
 cloudSaving=true;app.cloud.busy=true;syncStatus();
 let created=false;
 try{const res=await fetch(`${app.cloud.url}/api/year/${next}`,{method:'PUT',headers:cloudHeaders({'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','If-None-Match':'*'}),body:workbookBytes(n,next),cache:'no-store'});
 if(res.status===412||res.status===409){notify(`Het jaar ${next} bestaat al op STACK. Selecteer het bovenaan.`);return;}
 if(!res.ok)throw Error(`Jaar aanmaken mislukt (${res.status}): ${await res.text()}`);
 created=true;closeModal();
 }catch(e){notify(e.message,true);}
 finally{cloudSaving=false;app.cloud.busy=false;syncStatus();}
 if(created&&app.year===current){changeYear(next);notify(`${next} aangemaakt op STACK.`,false,true);}
}
function changeYear(y){if(cloudConnecting||cloudSaving){$('year').value=String(app.year);notify('Wacht tot de huidige aanvraag is afgerond.');return;}pendingLogo=null;if(!Number.isInteger(y)||y<2020||y>2100)return;clearTimeout(saveTimer);if(app.cloud.connected&&(app.cloud.dirty||app.cloud.busy)){notify('Het vorige jaar is nog niet gesynchroniseerd. Download het bestand eerst.',true);$('year').value=String(app.year);return;}app.year=y;app.db=initDB(y);app.agendaDate=y===new Date().getFullYear()?today():`${y}-01-01`;app.agendaSelected='';app.agendaProject='';localRevision=0;app.month=y===new Date().getFullYear()?new Date().getMonth()+1:1;app.cloud.etag='';app.cloud.connected=false;app.cloud.dirty=hasPending(y);app.cloud.conflict=false;app.showLegacy=false;app.billingProject='';initWizard();eventRender();if(app.cloud.url&&app.cloud.password)void connectCloud({automatic:true});}
function workbookBytes(db=app.db,year=app.year){if(!window.XLSX)throw Error('Excelbibliotheek niet geladen. Controleer de internetverbinding.');let wb=XLSX.utils.book_new();for(let [name,headers] of Object.entries(FIELDS)){let rows=db[name].map(r=>Object.fromEntries(headers.map(k=>[k,r[k]??''])));let ws=XLSX.utils.json_to_sheet(rows,{header:headers,skipHeader:false});ws['!cols']=headers.map(h=>({wch:Math.min(35,Math.max(12,h.length+3))}));XLSX.utils.book_append_sheet(wb,ws,name);}const hd=['Projectnummer','Omschrijving','Actueel','Klant','Jaaruren',...MONTHS.map(m=>m.slice(0,3)),'Uurtarief','Prijsafspraak','BudgetUren','BudgetEuro'];const report=[hd];for(const p of db.Projecten){const monthly=MONTHS.map((_,i)=>round(db.Registraties.filter(r=>normalizedProject(r.Projectnummer)===normalizedProject(p.Projectnummer)&&monthOf(r)===i+1).reduce((sum,r)=>sum+regHours(r),0)));report.push([p.Projectnummer,p.Omschrijving,p.Actueel,db.Klanten.find(c=>c.Id===p.KlantId)?.Naam||'',round(monthly.reduce((a,b)=>a+b,0)),...monthly,p.Uurtarief||'',p.Prijsafspraak||'',p.BudgetUren||'',p.BudgetEuro||'']);}const sheet=XLSX.utils.aoa_to_sheet(report);sheet['!cols']=hd.map((h,i)=>({wch:i===1?45:Math.max(12,h.length+2)}));XLSX.utils.book_append_sheet(wb,sheet,'Projectoverzicht');return XLSX.write(wb,{bookType:'xlsx',type:'array'});}
function parseWorkbook(buf){if(!window.XLSX)throw Error('Excelbibliotheek niet geladen.');const wb=XLSX.read(buf,{type:'array',cellDates:false});if(!wb.SheetNames.includes('Registraties')||!wb.SheetNames.includes('Projecten'))throw Error('Dit is geen LA-urenbestand. Gebruik de bijgeleverde 2026-database.');let data=defaultDB(app.year);for(const name of Object.keys(FIELDS)){let sheet=wb.Sheets[name];data[name]=sheet?XLSX.utils.sheet_to_json(sheet,{defval:'',raw:true}):[];}return cleanDB(data,app.year);}
function downloadBytes(bytes,name,mime){let blob=new Blob([bytes],{type:mime});let u=URL.createObjectURL(blob);let a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);}
function exportExcel(){try{downloadBytes(workbookBytes(),`LA-Uren-Km-${app.year}.xlsx`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}catch(e){notify(e.message,true);}}
function downloadCSV(rows,headers,name){let qs=v=>`"${String(v??'').replace(/"/g,'""')}"`;let text='\uFEFF'+[headers.join(';'),...rows.map(r=>headers.map(h=>qs(r[h])).join(';'))].join('\r\n');downloadBytes(text,name,'text/csv;charset=utf-8');}
async function importWorkbook(file){
 if(!file||!requireLogin())return;
 const year=app.year,etag=app.cloud.etag,revision=localRevision;
 const found=file.name.match(/20\d{2}/);if(found&&Number(found[0])!==year){notify(`Bestand is voor ${found[0]}. Selecteer eerst dat jaar.`,true);return;}
 try{
  const buf=await file.arrayBuffer();
  if(!requireLogin()||app.year!==year||app.cloud.etag!==etag||localRevision!==revision||cloudSaving)return;
  const db=parseWorkbook(buf);
  if(!confirm(`Moederbestand ${year} op STACK vervangen door ${file.name}? Maak vooraf een Excel-back-up.`))return;
  if(!app.cloud.etag||app.cloud.conflict){notify('Log opnieuw in voordat je een bestand importeert.',true);return;}
  app.db=db;app.month=year===new Date().getFullYear()?new Date().getMonth()+1:1;initWizard();persist();app.page='agenda';eventRender();
  clearTimeout(saveTimer);await saveCloud();
 }catch(e){notify(e.message,true);}
}
function makeBaseUrl(s){let u=new URL(s);if(u.protocol!=='https:')throw Error('Gebruik een HTTPS-adres.');return u.origin+u.pathname.replace(/\/$/,'');}
function cloudHeaders(extra={}){return {Authorization:`Bearer ${app.cloud.password}`,...extra};}
let cloudConnecting=false;
async function connectCloud({automatic=false}={}){
 if(cloudConnecting||cloudSaving)return;
 const inputURL=$('cloudUrl')?.value.trim()||app.cloud.url;
 const inputPassword=$('cloudPassword')?.value||app.cloud.password;
 const year=app.year;
 cloudConnecting=true;
 try{
  const url=makeBaseUrl(inputURL),password=inputPassword;
  if(!password)throw Error('Toegangscode invullen.');
  if(url.includes('stack.storage'))throw Error('Vul het Cloudflare Worker-adres in, niet het STACK-adres.');
  if(!app.cloud.connected){const form=$('stackLoginForm');const submit=form?.querySelector?.('button[type="submit"]');if(submit){submit.disabled=true;submit.textContent='Inloggen…';}}
  clearTimeout(saveTimer);
  const r=await fetch(`${url}/api/year/${year}`,{headers:{Authorization:`Bearer ${password}`},cache:'no-store'});
  if(year!==app.year)return;
  if(r.status===404)throw Error(`Geen moederbestand voor ${year} op STACK. Kies een bestaand jaar of maak een nieuw jaar aan vanuit het ingelogde jaar.`);
  if(!r.ok)throw Error(r.status===401?'Onjuiste toegangscode.':`STACK: ${r.status} · ${await r.text()}`);
  const etag=r.headers.get('etag')||'';
  if(!etag)throw Error('Bestandsversie ontbreekt. De koppeling kan niet veilig werken.');
  const remote=parseWorkbook(await r.arrayBuffer());
  if(year!==app.year)return;
  // STACK is always authoritative. Never upload a local cache on login.
  const ignored=hasPending(year)||Boolean(safeLocal.getItem(`la-db-${year}`)&&!safeLocal.getItem(syncedKey(year)));
  const backedUp=ignored&&preserveLocalRecovery(year);
  app.db=remote;localRevision=0;pendingLogo=null;
  app.cloud.url=url;app.cloud.password=password;
  app.cloud.connected=true;app.cloud.etag=etag;app.cloud.dirty=false;app.cloud.conflict=false;
  try{safeLocal.setItem('la-stack-url',url);rememberCloudPassword(password);safeLocal.setItem(`la-db-${year}`,JSON.stringify(remote));safeLocal.removeItem(pendingKey(year));safeLocal.setItem(syncedKey(year),etag);}catch(e){/* Online workbook remains usable if browser storage is unavailable. */}
  initWizard();app.agendaSelected='';if(!automatic||app.page==='instellingen')app.page='overzicht';
  closeModal();eventRender();
  if(ignored)notify(backedUp?'Ingelogd. STACK geladen; lokale wijzigingen zijn genegeerd en als herstelkopie bewaard.':'Ingelogd. STACK geladen; lokale wijzigingen zijn genegeerd. Er kon geen herstelkopie worden bewaard.',!backedUp,backedUp);
  else if(!automatic)notify('Ingelogd.',false,true);
 }catch(e){app.cloud.connected=false;app.cloud.etag='';app.cloud.dirty=hasPending(app.year);app.cloud.conflict=false;app.cloud.password='';forgetCloudPassword();app.cloud.url=inputURL;pendingLogo=null;notify(e.message,true);}
 finally{cloudConnecting=false;syncStatus();if(!app.cloud.connected)eventRender();}
}
let cloudSaving=false;
async function saveCloud(){
 if(!app.cloud.connected||cloudSaving||app.cloud.conflict||!app.cloud.dirty)return;
 cloudSaving=true;app.cloud.busy=true;syncStatus();
 const year=app.year,revision=localRevision;
 try {
  const token=app.cloud.etag,bytes=workbookBytes();
  const headers=cloudHeaders({'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  if(token==='*')headers['If-None-Match']='*';
  else if(token)headers['If-Match']=token;
  else throw Error('Onbekende bestandsversie. Laad STACK opnieuw.');
  const r=await fetch(`${app.cloud.url}/api/year/${year}`,{method:'PUT',headers,body:bytes,cache:'no-store'});
  if(r.status===409||r.status===412){app.cloud.conflict=true;throw Error('STACK is elders gewijzigd. Log opnieuw in om de online versie te laden.');}if(r.status===401||r.status===403){forgetCloudPassword();app.cloud.password='';app.cloud.connected=false;app.cloud.etag='';closeModal();eventRender();throw Error('Niet ingelogd. Log opnieuw in.');}
  if(!r.ok)throw Error(`Opslaan op STACK mislukt (${r.status}): ${await r.text()}`);
  const etag=r.headers.get('etag')||'';
  if(!etag)throw Error('Geen bestandsversie ontvangen. Verbind opnieuw voordat je verder werkt.');
  if(app.year!==year)return;
  app.cloud.etag=etag;safeLocal.setItem(syncedKey(year),etag);
  app.cloud.dirty=localRevision!==revision;
  if(!app.cloud.dirty)safeLocal.removeItem(pendingKey(year));
  if(app.cloud.dirty)queueSave();
 }catch(e){app.cloud.dirty=true;notify(e.message,true);}
 finally{cloudSaving=false;app.cloud.busy=false;syncStatus();}
}
async function logoutCloud(){
 if(cloudSaving){notify('Opslaan is nog bezig. Probeer opnieuw zodra het klaar is.');return;}
 clearTimeout(saveTimer);
 if(app.cloud.dirty&&!app.cloud.conflict)await saveCloud();
 if(app.cloud.dirty&& !confirm('Niet alle wijzigingen staan op STACK. Uitloggen en de lokale versie bij de volgende login negeren?'))return;
 forgetCloudPassword();app.cloud.connected=false;app.cloud.etag='';app.cloud.password='';app.cloud.dirty=hasPending(app.year);app.cloud.conflict=false;pendingLogo=null;app.db=defaultDB(app.year);app.agendaSelected='';closeModal();eventRender();
}
function agendaNavigate(delta){
 if(!window.LAAgenda)return;
 let date=app.agendaDate;
 if(app.agendaMode==='maand'){
  const d=new Date(date+'T12:00:00');d.setDate(1);d.setMonth(d.getMonth()+delta);date=window.LAAgenda.iso(d);
 }else date=window.LAAgenda.shift(date,delta*(app.agendaMode==='dag'?1:7));
 if(yearFromDate(date)!==app.year){notify('Selecteer bovenaan eerst het andere jaar om verder te bladeren.',true);return;}
 app.agendaDate=date;app.agendaSelected='';render();
}
function agendaNew(btn){if(!requireLogin())return;
 const date=btn?.dataset?.date||app.agendaDate||today();
 if(yearFromDate(date)!==app.year){notify('Kies eerst het juiste jaar.',true);return;}
 const start=btn?.dataset?.time||'',requestedEnd=btn?.dataset?.end||'';
 let end='';
 if(start&&window.LAAgenda){
  const selectedDuration=window.LAAgenda.duration(start,requestedEnd);
  if(selectedDuration!==null&&selectedDuration>0)end=requestedEnd;
  else{
   end=window.LAAgenda.slotEnd(start);
  }
 }
 const hours=window.LAAgenda?.duration(start,end)||1;
 openEntryEditor('',{Datum:date,Begintijd:start&&end?start:'',Eindtijd:end,Uren:hours});
}
function clickAction(action,btn){if(!['connect-cloud','close-modal'].includes(action)&&!requireLogin())return;switch(action){
case 'dashboard-month':app.dashboardMonth=app.dashboardMonth===Number(btn.dataset.month)?0:Number(btn.dataset.month);render();break;case 'dashboard-more':app.dashboardMore=!app.dashboardMore;render();break;case 'dashboard-project':openDashboardProject(btn.dataset.id);break;case 'dashboard-project-entries':app.month=app.dashboardMonth||app.month;app.monthProject=btn.dataset.id;app.page='maandoverzicht';closeModal();eventRender();break;case 'dashboard-project-new':{const pr=btn.dataset.id;closeModal();openEntryEditor('',{Projectnummer:pr});break;}case 'dashboard-show-projects':app.page='projecten';eventRender();break;case 'dashboard-show-records':app.month=app.dashboardMonth||app.month;app.showAllEntries=true;app.page='registreren';eventRender();break;case 'new-entry':openEntryEditor('');break;case 'timer-start':case 'timer-pause':case 'timer-resume':case 'timer-register':case 'timer-clear':timerAction(action);break;case 'repeat-entry':repeatEntry(btn.dataset.id);break;case 'agenda-prev':agendaNavigate(-1);break;
case 'agenda-next':agendaNavigate(1);break;
case 'agenda-today':app.agendaDate=yearFromDate(today())===app.year?today():`${app.year}-01-01`;app.agendaSelected='';render();break;
case 'agenda-hours':app.agendaFullDay=!app.agendaFullDay;render();break;
case 'agenda-mode':app.agendaMode=btn.dataset.mode||'week';render();break;
case 'agenda-select-day':app.agendaDate=btn.dataset.date;app.agendaMode='dag';app.agendaSelected='';render();break;
case 'agenda-new':agendaNew(btn);break;
case 'agenda-edit':app.agendaSelected=btn.dataset.id;openEntryEditor(btn.dataset.id);break;
case 'prev-month':app.month=app.month===1?12:app.month-1;app.showAllEntries=false;render();break;case 'next-month':app.month=app.month===12?1:app.month+1;app.showAllEntries=false;render();break;case 'wizard-next':wizardNext();break;case 'wizard-back':wizardBack();break;case 'wizard-skip':wizardNext(false);break;case 'wizard-no-ride':app.wizard.hasRide=false;app.wizard.Km='';saveWithoutRide();break;case 'wizard-yes-ride':app.wizard.hasRide=true;app.wizard.step=6;render();break;case 'wizard-save':saveWizard();break;case 'edit-entry':openEntryEditor(btn.dataset.id);break;case 'delete-entry':deleteEntry(btn.dataset.id);break;case 'toggle-entries':app.showAllEntries=!app.showAllEntries;render();break;
case 'open-first-import':app.page='instellingen';eventRender();$('importFile')?.click();break;case 'open-stack-settings':app.page='instellingen';eventRender();break;case 'new-project':initProjectWizard();break;case 'edit-project':initProjectWizard(btn.dataset.id);break;case 'project-back':app.projectWizard.step=Math.max(0,app.projectWizard.step-1);renderProjectWizard();break;case 'project-next':projectWizardNext();break;case 'save-project-edit':saveProjectEdit(btn.dataset.id);break;case 'save-entry-edit':saveEntryEdit(btn.dataset.id);break;case 'recalculate-edit-km':calculateEditKm();break;case 'new-client':openClientEditor();break;case 'edit-client':openClientEditor(btn.dataset.id);break;case 'save-client':saveClient(btn.dataset.id);break;case 'save-modules':{const clients=$('moduleClients').checked,budgets=$('moduleBudgets').checked,warnings=budgets&&$('moduleWarnings').checked;for(const [key,on] of Object.entries({Klanten:clients,Budgetten:budgets,Waarschuwingen:warnings,Stopwatch:$('moduleTimer').checked,Herhalen:$('moduleRepeat').checked,Donker:$('moduleDark').checked}))setSetting('Module'+key,on?'1':'0');audit('Gewijzigd','Instellingen','Modules','Extra functies');persist();render();notify('Opties bijgewerkt.',false,true);break;}case 'save-brand':saveBrand();break;case 'remove-brand-logo':pendingLogo='';showLogoPreview();break;
case 'billing-bulk-open':case 'billing-bulk-historical':bulkReviewHistory(action==='billing-bulk-historical');break;case 'billing-view':app.billingView=btn.dataset.view;render();break;case 'billing-compare':billingCompareDialog();break;case 'billing-entry-detail':billingEntryDetail(btn.dataset.id);break;case 'billing-claim-detail':billingClaimDetail(btn.dataset.id);break;case 'billing-reverse':billingReversePrompt(btn.dataset.id);break;case 'billing-reverse-confirm':{const reason=$('reverseReason')?.value||'';if(!reverseClaim(btn.dataset.id,reason)){const err=$('reverseError');if(err)err.textContent='Vul een reden in van minimaal 5 tekens.';}break;}case 'billing-restore':restoreClaim(btn.dataset.id);break;case 'toggle-legacy':app.showLegacy=!app.showLegacy;render();break;case 'review-legacy':reviewLegacy(btn.dataset.id);break;case 'save-review':saveReview(btn.dataset.id);break;case 'create-bill':createBill();break;case 'mark-sent':{let d=app.db.Declaraties.find(x=>x.Id===btn.dataset.id);if(d&&d.Status==='concept'){d.Status='verzonden';audit('Status','Declaratie',d.Id,{voor:'concept',na:'verzonden'});persist();render();}break;}case 'delete-bill':cancelConcept(btn.dataset.id);break;
case 'month-overview':app.month=Number(btn.dataset.month);app.monthProject='';app.page='maandoverzicht';eventRender();break;case 'export-excel':exportExcel();break;case 'import-excel':$('importFile')?.click();break;case 'print-report':window.print();break;case 'export-month-csv':{let rows=currentMonthRegs().filter(r=>!app.monthProject||normalizedProject(r.Projectnummer)===normalizedProject(app.monthProject)).map(r=>({Datum:r.Datum,Dag:dateLabel(r.Datum).split(' ')[0],Jaar:r.Datum?.slice(0,4)||'',Projectnummer:r.Projectnummer,Project:projectName(r.Projectnummer),Activiteit:r.Activiteit,Omschrijving:r.Omschrijving,Uren:r.Uren,Km:r.Km}));downloadCSV(rows,['Datum','Dag','Jaar','Projectnummer','Project','Activiteit','Omschrijving','Uren','Km'],`LA-${app.year}-${String(app.month).padStart(2,'0')}-uren.csv`);break;}
case 'export-register-csv':downloadCSV(app.db.Registraties,FIELDS.Registraties,`LA-${app.year}-registraties.csv`);break;case 'export-audit':downloadCSV(app.db.Mutaties,FIELDS.Mutaties,`LA-${app.year}-mutaties.csv`);break;
case 'save-settings':setSetting('StandaardUurtarief',round(num($('defaultRate').value)));setSetting('KilometerTarief',round(num($('kmRate').value)));audit('Bijgewerkt','Instellingen','Tarieven','Tarieven');persist();render();notify('Tarieven bijgewerkt.',false,true);break;
case 'edit-activity':{let i=Number(btn.dataset.index),a=app.db.Activiteiten[i];modal(`Activiteit ${i+1}`,`<div class="field"><label>Naam</label><input id="activityName" value="${E(a.Naam)}"></div><div class="field"><label>Uren</label><select id="activityType"><option ${a.SoortUren==='DIRECT'?'selected':''}>DIRECT</option><option ${a.SoortUren==='INDIRECT'?'selected':''}>INDIRECT</option></select></div>`,`${b('Annuleren','close-modal')}${b('Bewaren','save-activity','primary',`data-index="${i}"`)}`);break;}case 'save-activity':{let i=Number(btn.dataset.index),name=$('activityName').value.trim();if(!name||app.db.Activiteiten.some((a,j)=>j!==i&&a.Naam===name)){notify('Kies een unieke naam.',true);break;}let a=app.db.Activiteiten[i];a.Naam=name;a.SoortUren=$('activityType').value;audit('Gewijzigd','Activiteit',String(i),name);closeModal();persist();render();break;}
case 'connect-cloud':connectCloud();break;case 'disconnect-cloud':void logoutCloud();break;case 'download-recovery':downloadRecovery();break;case 'create-next-year':createNextYear();break;case 'confirm-new-year':confirmNextYear();break;case 'close-modal':closeModal();break;default:break;}}
function saveWithoutRide(){try{app.wizard.Omschrijving=app.wizard.Omschrijving||'';app.wizard.step=8;app.wizard.hasRide=false;app.wizard.Km='';saveWizardNoRide();}catch(e){notify(e.message,true);}}
function saveWizardNoRide(){if(!requireLogin())return;let w=app.wizard;w.step=8;/* saveWizard requires an input on step 8: use a transient skip to avoid mileage validation */let oldStep=w.step;w.step=4;let node=$('wizValue');let saved=node?.value;/* leave read at step 4 harmless */w.step=oldStep;let now=new Date().toISOString();let old=w.id?app.db.Registraties.find(r=>r.Id===w.id):null;let record={Id:old?.Id||uid(),Datum:w.Datum,Begintijd:old?.Begintijd||'',Eindtijd:old?.Eindtijd||'',Projectnummer:w.Projectnummer,Activiteit:w.Activiteit,Omschrijving:w.Omschrijving,Uren:round(num(w.Uren)),SoortUren:w.SoortUren||'DIRECT',VanPostcode:'',NaarPostcode:'',Retour:'',Km:0,ReistijdMinuten:0,KmMethode:'',OdometerBegin:'',OdometerEind:'',WerkelijkVertrek:'',WerkelijkeBestemming:'',RouteOpmerking:'',FacturatieStatus:old?.FacturatieStatus||'open',VroegerGedeclareerdeUren:old?.VroegerGedeclareerdeUren||0,BronMaand:old?.BronMaand||monthOf(w),BronRij:old?.BronRij||'',Aangemaakt:old?.Aangemaakt||now,Gewijzigd:now};if(!w.Datum||!project(w.Projectnummer)||!w.Activiteit||num(w.Uren)<=0){notify('Registratie is niet volledig.',true);return;}if(old&&regHours(record)<num(old.VroegerGedeclareerdeUren)+allocations(old.Id)){notify('Er zijn meer uren gedeclareerd dan het nieuwe totaal.',true);return;}if(old){let prev={...old};Object.assign(old,record);audit('Gewijzigd','Registratie',old.Id,{voor:prev,na:record});}else{app.db.Registraties.push(record);audit('Toegevoegd','Registratie',record.Id,record.Datum);}app.month=monthOf(record);initWizard();app.showAllEntries=false;persist();render();notify('Registratie opgeslagen.',false,true);}
function init(){let y=Number(new Date().getFullYear());if([2026,2027].includes(y))app.year=y;app.agendaDate=app.year===y?today():`${app.year}-01-01`;app.db=initDB(app.year);app.cloud.dirty=hasPending(app.year);app.month=app.year===new Date().getFullYear()?new Date().getMonth()+1:1;app.dashboardMonth=app.year===new Date().getFullYear()?new Date().getMonth()+1:0;initWizard();$('year').innerHTML=Array.from({length:10},(_,i)=>2024+i).map(y=>`<option value="${y}" ${y===app.year?'selected':''}>${y}</option>`).join('');document.querySelector('.tabs').addEventListener('click',e=>{let tab=e.target.closest('[data-page]');if(tab&&app.cloud.connected){app.page=tab.dataset.page;eventRender();}});window.setInterval?.(()=>{const el=$('timerDisplay');if(el&&moduleEnabled('Stopwatch'))el.textContent=timerText(timerElapsed(timerRead()));},1000);document.body.addEventListener('submit',e=>{if(e.target.id==='stackLoginForm'){e.preventDefault();void connectCloud();}});document.body.addEventListener('click',e=>{let el=e.target.closest('[data-action]');if(el){e.preventDefault();clickAction(el.dataset.action,el);}if(e.target.classList.contains('dialog-backdrop'))closeModal();});document.body.addEventListener('change',e=>{let t=e.target;if(t.id!=='year'&&!app.cloud.connected)return;switch(t.id){case 'year':changeYear(Number(t.value));break;case 'moduleBudgets':if(!t.checked&&$('moduleWarnings'))$('moduleWarnings').checked=false;break;case 'moduleWarnings':if(t.checked&&$('moduleBudgets'))$('moduleBudgets').checked=true;break;case 'dashboardMonth':app.dashboardMonth=Number(t.value);render();break;case 'projectFilter':app.projectFilter=t.value;render();break;case 'billingProject':initializeBilling(t.value);render();break;case 'monthProjectFilter':app.monthProject=t.value;render();break;case 'agendaProjectFilter':app.agendaProject=t.value;render();break;case 'agendaKindFilter':app.agendaKind=t.value;render();break;case 'billMethod':app.billMethod=t.value;render();break;case 'importFile':importWorkbook(t.files?.[0]);break;case 'businessLogoFile':prepareLogo(t.files?.[0]).catch(e=>notify(e.message,true));break;case 'editHasRide':toggleEditRide();break;case 'billPercentage':app.billPercentage=num(t.value);render();break;case 'billBase':app.billBase=num(t.value);render();break;case 'billOverride':app.billOverride=t.value;render();break;default:break;}if(['editStartTime','editEndTime'].includes(t.id))syncEditDuration();if(['editFrom','editTo','editReturn'].includes(t.id))scheduleEditRoute();if(t.id==='editKm'){editRouteRun++;t.dataset.method='Handmatig';const msg=$('editRouteStatus');if(msg)msg.textContent='Handmatig aangepast';}if(t.dataset.billCheck){let id=t.dataset.billCheck;app.billHours[id]=t.checked?availableHours(app.db.Registraties.find(r=>r.Id===id)):0;render();}if(t.dataset.billHours){let id=t.dataset.billHours;let r=app.db.Registraties.find(r=>r.Id===id);app.billHours[id]=Math.min(Math.max(0,num(t.value)),availableHours(r));render();}});document.body.addEventListener('input',e=>{if(!app.cloud.connected)return;if(['editStartTime','editEndTime'].includes(e.target.id))syncEditDuration();if(['editFrom','editTo','editReturn'].includes(e.target.id))scheduleEditRoute();if(e.target.id==='editKm'){editRouteRun++;e.target.dataset.method='Handmatig';}if(e.target.id==='billReference')app.billReference=e.target.value;if(e.target.id==='billNote')app.billNote=e.target.value;if(e.target.id==='projectQuery'){let caret=e.target.selectionStart;app.projectQuery=e.target.value;render();let q=$('projectQuery');q?.focus();q?.setSelectionRange(caret,caret);}});document.body.addEventListener('keydown',e=>{if(app.cloud.connected&&e.key==='Enter'&&e.target.closest('.guided-input')&&e.target.tagName!=='TEXTAREA'&&!e.target.closest('button')){e.preventDefault();if(app.wizard.step!==5&&app.wizard.step!==8)wizardNext();else if(app.wizard.step===8)saveWizard();}});$('syncButton').addEventListener('click',()=>{if(app.cloud.connected){app.page='instellingen';eventRender();}else $('cloudPassword')?.focus();});window.addEventListener('beforeunload',e=>{if(app.cloud.connected&&(app.cloud.dirty||app.cloud.busy)){e.preventDefault();e.returnValue='';}});window.LAAgendaDrag?.install?.({element:document.body,onSelect:selection=>{if(app.cloud.connected&&app.page==='agenda')agendaNew({dataset:{date:selection.date,time:selection.start,end:selection.end}});}});eventRender();if(app.cloud.url&&app.cloud.password)void connectCloud({automatic:true});}
window.addEventListener('DOMContentLoaded',init);
})();