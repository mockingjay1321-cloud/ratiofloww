'use strict';
// Local operational workspace. Forecasts and confirmed observations remain separate.
const RF = (() => {
 const key='ratioflow-v9-workspace'; const today=()=>new Date().toLocaleDateString('en-CA');
 $('rfStatus').setAttribute('role','status');$('rfStatus').setAttribute('aria-live','polite');
 const blank=()=>({profiles:[],days:{},interval:30,templates:{}}); let db=blank(),loadError=null;
 const profileRooms=[...rooms,'Break staff'];
 const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const isTime=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
 function validateWorkspaceBackup(p){
  if(!isRecord(p)||!Array.isArray(p.profiles)||!isRecord(p.days)||![15,30,60].includes(p.interval)||!isRecord(p.templates))throw Error('This is not a valid RatioFlow workspace backup.');
  if(!p.profiles.every(x=>isRecord(x)&&typeof x.id==='string'&&x.id!==''&&typeof x.name==='string'&&x.name.trim()!==''&&typeof x.room==='string'&&profileRooms.includes(x.room)&&typeof x.qual==='string'&&Number.isFinite(x.hours)&&x.hours>=0&&x.hours<=60&&Number.isFinite(x.due)&&x.due>=0&&x.due%5===0&&isTime(x.start)&&isTime(x.end)&&mins(x.end)>mins(x.start)))throw Error('Workspace backup contains an invalid educator profile.');
  for(const d of Object.values(p.days)){
   if(!isRecord(d)||!Array.isArray(d.checks)||!Array.isArray(d.activities)||!Array.isArray(d.decisions)||!Array.isArray(d.roster)||typeof d.closed!=='boolean')throw Error('Workspace backup contains an invalid day record.');
   if(!d.checks.every(x=>isRecord(x)&&isTime(x.time)&&Number.isFinite(x.stamp)&&Array.isArray(x.counts)&&x.counts.length===12&&x.counts.every(n=>Number.isInteger(n)&&n>=0)&&Array.isArray(x.ratios)&&x.ratios.length===2&&x.ratios.every(n=>Number.isFinite(n)&&n>0)))throw Error('Workspace backup contains an invalid attendance snapshot.');
   if(d.forecasts!==undefined&&(!Array.isArray(d.forecasts)||!d.forecasts.every(x=>isRecord(x)&&isTime(x.time)&&Array.isArray(x.counts)&&x.counts.length===8&&x.counts.every(n=>Number.isInteger(n)&&n>=0)&&Array.isArray(x.ratios)&&x.ratios.length===2&&x.ratios.every(n=>Number.isFinite(n)&&n>0))))throw Error('Workspace backup contains an invalid attendance forecast.');
   if(!d.activities.every(x=>isRecord(x)&&typeof x.id==='string'&&x.id!==''&&typeof x.person==='string'&&typeof x.type==='string'&&isTime(x.start)&&isTime(x.end)&&mins(x.end)>mins(x.start)&&typeof x.notes==='string'))throw Error('Workspace backup contains an invalid activity.');
   if(!d.decisions.every(x=>isRecord(x)&&isTime(x.time)&&typeof x.type==='string'&&typeof x.reason==='string'))throw Error('Workspace backup contains an invalid management decision.');
   if(!d.roster.every(x=>Array.isArray(x)&&x.length>=5&&x.slice(0,5).every(v=>typeof v==='string')))throw Error('Workspace backup contains an invalid roster.');
  }
  if(!Object.values(p.templates).every(rows=>Array.isArray(rows)&&rows.every(x=>Array.isArray(x)&&x.length>=5&&x.slice(0,5).every(v=>typeof v==='string'))))throw Error('Workspace backup contains an invalid roster template.');
  return p;
 }
 try {const raw=RatioFlowStorage.getItem(key);if(raw)db=validateWorkspaceBackup(JSON.parse(raw))}catch(e){loadError=e}
 let date=today(), page='Today', editingProfile=null;
 const drafts=new Map();
 try{const saved=JSON.parse(RatioFlowStorage.getItem('ratioflow-v9-drafts')||'{}');Object.entries(saved).forEach(([name,values])=>drafts.set(name,values))}catch(e){$('rfStatus').textContent='Saved draft could not be restored; existing workspace data is unchanged.'}
 const draftKey=()=>date+':'+page;
 const captureDraft=()=>{if(!$('rfContent'))return;let values={};[$('rfContent'),$('todayManagementContent')].filter(Boolean).forEach(root=>root.querySelectorAll('[id]').forEach(el=>{if(el.id==='rfImport'||el.type==='file')return;if(el.type==='checkbox')values[el.id]=el.checked;else values[el.id]=el.value}));drafts.set(draftKey(),values);try{RatioFlowStorage.setItem('ratioflow-v9-drafts',JSON.stringify(Object.fromEntries(drafts)))}catch(e){$('rfStatus').textContent='Draft could not be saved; export a backup before leaving this page.'}};
 const restoreDraft=()=>{let values=drafts.get(draftKey())||drafts.get(page)||{};Object.entries(values).forEach(([id,value])=>{let el=$(id);if(!el)return;if(el.type==='checkbox')el.checked=!!value;else el.value=value})};
 const day=()=>db.days[date]??=( {checks:[],forecasts:[],activities:[],decisions:[],roster:[],closed:false});
 const save=()=>{try{if(loadError)throw loadError;RatioFlowStorage.setItem(key,JSON.stringify(db));$('rfStatus').textContent='Saved on this device';return true}catch(e){$('rfStatus').textContent=loadError?'Saved workspace could not be loaded; restore a verified backup.':'Storage failed — export a backup';return false}};
 const id=()=>crypto.randomUUID?.()||String(Date.now()+Math.random());
 const time=()=>new Date().toTimeString().slice(0,5);
 const field=(label,html)=>`<label>${label}${html}</label>`;
 const input=(id,type,value='',extra='')=>`<input id="${id}" type="${type}" value="${esc(value)}" ${extra}>`;
 const select=(id,values)=>`<select id="${id}">${values.map(v=>`<option>${esc(v)}</option>`).join('')}</select>`;
 const button=(label,action,primary=false)=>`<button type="button" ${primary?'class="primary"':''} data-act="${action}">${label}</button>`;
 const table=(heads,rows)=>`<div class="rf-scroll"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 const card=(title,body)=>`<section class="card rf-card"><h2>${title}</h2>${body}</section>`;
 const sum=a=>a.reduce((s,n)=>s+n,0); const latest=()=>day().checks.at(-1);
 const duration=a=>Math.max(0,mins(a.end)-mins(a.start));
 const activity=(type)=>day().activities.filter(a=>a.type===type);
 const roster=()=>day().roster;
 function demoInsights(){
  const end=new Date(date+'T12:00:00');end.setDate(end.getDate()-1);
  const start=new Date(end);start.setDate(start.getDate()-27);
  const startKey=start.toLocaleDateString('en-CA'),endKey=end.toLocaleDateString('en-CA');
  const entries=Object.entries(db.days).filter(([key])=>key>=startKey&&key<=endKey).sort(([a],[b])=>a.localeCompare(b));
  const checks=entries.flatMap(([key,value])=>value.checks.map(check=>({...check,date:key})));
  const activities=entries.flatMap(([,value])=>value.activities);
  const forecasts=entries.flatMap(([key,value])=>(value.forecasts||[]).map(forecast=>({...forecast,date:key})));
  const actualByTime=new Map(checks.map(check=>[check.date+':'+check.time,check]));
  const forecastPairs=forecasts.map(forecast=>({forecast,actual:actualByTime.get(forecast.date+':'+forecast.time)})).filter(item=>item.actual);
  const differences=forecastPairs.map(({forecast,actual})=>Math.abs(forecast.counts.reduce((a,n)=>a+n,0)-actual.counts.reduce((a,n,i)=>a+(i%3===2?0:n),0)));
  const expectedBreaks=entries.reduce((total,[,value])=>total+value.roster.filter(row=>row[10]!==true).reduce((n,row)=>n+(row[5]==='Both'?2:['20 only','30 only'].includes(row[5])?1:0),0),0);
  const breakActivities=activities.filter(item=>item.type==='Paid break'||item.type==='Lunch');
  const programActivities=activities.filter(item=>item.type==='Programming');
  const due=entries.reduce((total,[,value])=>total+value.roster.filter(row=>row[10]!==true).reduce((n,row)=>n+(Number(row[6])||0),0),0);
  const programmed=sum(programActivities.map(duration));
  const reliefMinutes=sum(activities.filter(item=>item.type==='Management floor coverage').map(duration));
  const earlyFinishMinutes=sum(activities.filter(item=>item.type==='Early finish').map(duration));
  const pressure=checks.map(check=>({time:check.time,shortfall:rooms.reduce((total,_,i)=>total+Math.max(0,mixedNeed(check.counts[i*3],check.counts[i*3+1],check.ratios[0],check.ratios[1])-check.counts[i*3+2]),0)}));
  const hourly=Array.from({length:13},(_,index)=>index+6).map(hour=>{
   const samples=pressure.filter(item=>Number(item.time.slice(0,2))===hour);
   return [String(hour).padStart(2,'0')+':00',samples.filter(item=>item.shortfall>0).length,samples.reduce((total,item)=>total+item.shortfall,0)];
  });
  const daily=entries.map(([key,value])=>{
   const snapshots=value.checks;
   const children=snapshots.map(check=>sum(check.counts.filter((_,index)=>index%3!==2)));
   return [key,children.length?(sum(children)/children.length).toFixed(1):'—',children.length?Math.max(...children):'—'];
  });
  return card('Demonstration history · previous 28 days',`<p>${startKey} to ${endKey} · ${entries.length} recorded days. Figures below are calculated from the fictional attendance checks, forecasts, rosters and activity records.</p>${table(['Operational measure','Calculated result'],[
   ['Attendance snapshots',checks.length],
   ['Average absolute forecast variance',forecastPairs.length?(sum(differences)/forecastPairs.length).toFixed(1)+' children across '+forecastPairs.length+' matched snapshots':'No matched snapshots'],
   ['Break completion',expectedBreaks?`${breakActivities.length} of ${expectedBreaks} expected (${Math.round(breakActivities.length/expectedBreaks*100)}%)`:'No break entitlements recorded'],
   ['Programming completed',`${programmed} of ${due} minutes (${due?Math.round(programmed/due*100):0}%) · ${programActivities.filter(item=>duration(item)===120).length} whole two-hour blocks`],
   ['Management relief',`${(reliefMinutes/60).toFixed(1)} hours recorded`],
   ['Early finishes',`${activities.filter(item=>item.type==='Early finish').length} recorded · ${earlyFinishMinutes} minutes before rostered finish`],
   ['Room staffing shortfalls',pressure.filter(item=>item.shortfall>0).length+' of '+pressure.length+' attendance checks']
  ])}`)+card('Four-week attendance trend',table(['Date','Average children present','Peak snapshot'],daily))+
  card('Common staffing pressure periods',table(['Hour','Checks below a room minimum','Educator shortfalls observed'],hourly));
 }
 const live=()=>{let c=latest();if(!c)return '<p>No confirmed attendance yet.</p>';return table(['Room','Under 3','3+','Working','Numerical minimum','Difference'],rooms.map((r,i)=>{let n=mixedNeed(c.counts[i*3],c.counts[i*3+1],+ $('ratioU').value,+$('ratioO').value);return [r,c.counts[i*3],c.counts[i*3+1],c.counts[i*3+2],n,c.counts[i*3+2]-n]}))+'<p>Independent room counts only; no automatic pooling. Verify supervision, qualifications and current counts before any change.</p>'};
 const capture=()=>[...$('staff').rows].map(r=>[...r.querySelectorAll('input,select')].map(x=>x.type==='checkbox'?x.checked:x.value));
 const restore=rows=>{$('staff').replaceChildren();rows.forEach(values=>{let a=normalizeStaffRow(values),r=addStaff(a.slice(0,7));[...r.querySelectorAll('input,select')].forEach((x,i)=>{if(x.type==='checkbox')x.checked=!!a[i];else if(a[i]!=null)x.value=a[i]})});markDirty()};
 function render(){
  const isToday=page==='Today';
  document.querySelectorAll('[data-page]').forEach(b=>{b.classList.toggle('selected',b.dataset.page===page);if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  $('todayWorkflow').hidden=!isToday;$('workspaceView').hidden=isToday;$('configurationContent').hidden=page!=='Settings';
  if(isToday){$('workflowAttendance').append($('rfContent'));if($('rulesHome'))$('rulesHome').append($('rulesCard'))}
  else{$('workspaceContent').append($('rfContent'));$('configurationContent').append($('rulesCard'))}
  let d=day(), c=latest(), out='';
 if(page==='Today') {let bookings=window.RatioFlowPlanner?.getBookings()||[], bookingComplete=bookings.length===8&&bookings.every(Number.isInteger), bookingTotal=bookingComplete?bookings.reduce((a,n)=>a+n,0):'Not entered';let attendanceRows=rooms.map((r,i)=>{let pair=bookings.slice(i*2,i*2+2),expected=pair.length===2&&pair.every(Number.isInteger)?pair.reduce((a,n)=>a+n,0):'Not entered',actual=c?c.counts[i*3]+c.counts[i*3+1]:null,remaining=c&&Number.isInteger(expected)?Math.max(0,expected-actual):null;return [r,expected,actual===null?'Not confirmed':actual,remaining===null?'—':remaining]});out=`<div class="rf-metrics">${[['Expected children',bookingTotal],['Confirmed present',c?sum(c.counts.filter((_,i)=>i%3!==2)):'Not confirmed'],['Attendance checks',d.checks.length],['Programming recorded',sum(activity('Programming').map(duration))+' min']].map(([a,b])=>`<div class="card"><small>${a}</small><strong>${b}</strong></div>`).join('')}</div>`+card('Bookings compared with confirmed attendance',`<p>${c?'Last verified '+new Date(c.stamp).toLocaleTimeString():'No confirmed attendance yet — projected coverage uses bookings or forecasts.'}</p>${table(['Room','Expected','Present','Expected arrivals remaining'],attendanceRows).replace('<tbody>','<tbody id="expectedAttendanceRows">')}`)+card('Confirm actual room counts',`<p id="rfDue"></p><p>Enter children physically present and educators currently working with children. Nothing is treated as present until you confirm the snapshot.</p><div class="rf-scroll">${table(['Room','Under 3','3+','Working educators'],rooms.map((r,i)=>[r,...[0,1,2].map(j=>input('rfC'+(i*3+j),'number',c?.counts[i*3+j]??'','min="0" step="1" aria-label="'+r+' '+['under 3','3 plus','working educators'][j]+'"'))]))}</div><p id="rfLiveAttendance" class="attendance-preview" role="status" aria-live="polite">Complete all room counts for a live coverage preview.</p>${button('Confirm attendance snapshot','check',true)} ${button('Snooze reminder 5 minutes','snooze')}`)+card('Current numerical room coverage',live())+card('Today at a glance',`<p>${roster().length} saved shifts · ${db.profiles.length} educator profiles · ${db.interval}-minute attendance reminder.</p><p>Coverage and schedule recommendations are planning aids, not release authorisations.</p>`);}
 if(page==='Educators')out=card('Educator profiles',`<div class="rf-form">${field('Name',input('rfName','text'))}${field('Usual room',`<select id="rfRoom" aria-describedby="rfRoomHelp">${profileRooms.map(room=>`<option>${esc(room)}</option>`).join('')}</select><small id="rfRoomHelp">Choose Break staff for educators who provide break-list cover.</small>`)}${field('Qualification',select('rfQual',['Not recorded','Certificate III','Diploma','ECT','Other']))}${field('Contracted weekly hours',input('rfHours','number',38,'min="0" max="60" step="0.5"'))}${field('Weekly programming minutes',input('rfProg','number',120,'min="0" step="5"'))}${field('Usual start',input('rfStart','time','08:00'))}${field('Usual finish',input('rfEnd','time','16:00'))}</div>${button(editingProfile?'Update educator':'Save educator','profile',true)}`)+card('Saved educators',table(['Name','Room','Qualification','Hours','Programming',''],db.profiles.map(p=>[esc(p.name),esc(p.room),esc(p.qual),p.hours,p.due,button('Edit','edit:'+p.id)+' '+button('Remove','remove:'+p.id)])));
 if(page==='Roster')out=card('Daily roster',`<p>Choose a date above. Capture the current planner shifts or load a saved day into the planner. Completed activity records are retained separately.</p>${button('Capture planner shifts','capture',true)} ${button('Load saved shifts','restore')} ${button('Save weekday template','template')} ${button('Apply weekday template','applyTemplate')}`+table(['Educator','Room','Start','Finish','Role'],roster().map(a=>a.slice(0,5).map(esc))))+card('Week overview',table(['Date','Shifts','Gross shift hours'],Array.from({length:7},(_,i)=>{let t=new Date(date+'T12:00:00');t.setDate(t.getDate()-((t.getDay()+6)%7)+i);let k=t.toLocaleDateString('en-CA'),r=db.days[k]?.roster||[];return [k,r.length,(sum(r.map(a=>mins(a[3])-mins(a[2])))/60).toFixed(1)]})))+card('Emergency staffing',field('Educator',select('rfAbsent',roster().map(a=>a[0])))+field('New finish (or start time for absence)',input('rfFinish','time',time()))+button('Update saved shift and load planner','absence')+'<p>Re-run planner manually. Completed activities remain in the log; they are not automatically reconciled with regenerated breaks.</p>');
 if(page==='Activities')out=card('Record actual activity',`<div class="rf-form">${field('Educator / manager',input('rfPerson','text'))}${field('Activity',select('rfType',['Paid break','Lunch','Programming','Management floor coverage','Early finish','Room reassignment','Other']))}${field('Start',input('rfAStart','time',time()))}${field('Finish',input('rfAEnd','time',time()))}${field('Notes',input('rfNotes','text'))}</div>${button('Record completed activity','activity',true)}`)+card('Actual activity register',table(['Person','Activity','Time','Minutes','Notes',''],d.activities.map(a=>[esc(a.person),esc(a.type),esc(a.start+'–'+a.end),duration(a),esc(a.notes),button('Remove','removeActivity:'+a.id)])))+card('Weekly programming bank',table(['Educator','Allocation','Delivered','Outstanding'],db.profiles.map(p=>{let t=new Date(date+'T12:00:00');t.setDate(t.getDate()-((t.getDay()+6)%7));let total=0;for(let i=0;i<7;i++){let k=t.toLocaleDateString('en-CA');total+=sum((db.days[k]?.activities||[]).filter(a=>a.type==='Programming'&&a.person===p.name).map(duration));t.setDate(t.getDate()+1)}return [esc(p.name),p.due,total,Math.max(0,p.due-total)]})));
 if(page==='Insights'){let month=date.slice(0,7), entries=Object.entries(db.days).filter(([k])=>k.startsWith(month)), checks=entries.flatMap(([k,d])=>d.checks.map(c=>({...c,date:k}))), acts=entries.flatMap(([k,d])=>d.activities);out=card('Monthly operational insights',`<p>${month} · ${entries.length} recorded days · ${checks.length} confirmed snapshots</p>`+table(['Metric','Recorded result'],[['Programming minutes',sum(acts.filter(a=>a.type==='Programming').map(duration))],['Leadership floor minutes',sum(acts.filter(a=>a.type==='Management floor coverage').map(duration))],['Paid breaks recorded',acts.filter(a=>a.type==='Paid break').length],['Lunches recorded',acts.filter(a=>a.type==='Lunch').length],['Management decisions',sum(entries.map(([k,d])=>d.decisions.length))]]))+card('Historical attendance by hour',table(['Hour','Average children','Samples'],Array.from({length:13},(_,i)=>i+6).map(h=>{let a=checks.filter(c=>+c.time.slice(0,2)===h);return [h+':00',a.length?(sum(a.map(c=>sum(c.counts.filter((_,i)=>i%3!==2))))/a.length).toFixed(1):'No data',a.length]}))+'<p>Observed averages only; not a prediction or staffing authorisation. Missing snapshots are excluded.</p>')+card('Staffing pressure observations',table(['Room','Below numerical minimum','At minimum','Above minimum'],rooms.map((r,i)=>{let a=checks.map(c=>c.counts[i*3+2]-mixedNeed(c.counts[i*3],c.counts[i*3+1],c.ratios?.[0]||4,c.ratios?.[1]||11));return [r,a.filter(n=>n<0).length,a.filter(n=>n===0).length,a.filter(n=>n>0).length]})));}
 if(page==='Insights'&&RatioFlowStorage.isDemo())out+=demoInsights();
 if(page==='Settings')out=card('Workspace settings',field('Attendance reminder interval',select('rfInterval',['15','30','60']))+button('Save interval','interval')+'<p>Reminders work while this page is open. No background notifications or cloud accounts.</p>')+card('Data and privacy',button('Export workspace backup','backup')+' <label>Restore workspace JSON<input id="rfImport" type="file" accept="application/json,.json"></label>'+button('Export planner backup','backupPlanner')+' <label>Restore planner JSON<input id="rfPlannerImport" type="file" accept="application/json,.json"></label><p id="rfImportStatus" role="status" aria-live="polite">Local browser storage only. Back up regularly.</p><p>Do not enter child names or sensitive records.</p>'+card('Explore RatioFlow',RatioFlowStorage.isDemo()?button('Reset demonstration data','demoReset'):'<p>Load a separate, editable fictional workspace with five scenarios and four weeks of operational history. Your workplace data and drafts stay untouched.</p>'+button('Load demonstration data','demo',true)));
 $('rfContent').innerHTML=out;
 const tryDemo=$('tryDemoToday');
 if(tryDemo){let bookings=window.RatioFlowPlanner?.getBookings()||[];tryDemo.hidden=!isToday||RatioFlowStorage.isDemo()||db.profiles.length>0||$('staff').rows.length>0||bookings.some(value=>value!==null);$('workflowDemoCta').hidden=tryDemo.hidden;}
 if(page==='Settings')$('rfInterval').value=String(db.interval);
 if(page==='Today'){
  const management=$('todayManagementContent');
  management.innerHTML=card('Record a completed activity',`<div class="rf-form">${field('Educator / manager',input('rfPerson','text'))}${field('Activity',select('rfType',['Paid break','Lunch','Programming','Management floor coverage','Room reassignment','Other']))}${field('Start',input('rfAStart','time',time()))}${field('Finish',input('rfAEnd','time',time()))}${field('Notes',input('rfNotes','text'))}</div>${button('Record completed activity','activity',true)}`)+card('Completed activities',table(['Person','Activity','Time','Minutes','Notes',''],d.activities.map(a=>[esc(a.person),esc(a.type),esc(a.start+'–'+a.end),duration(a),esc(a.notes),button('Remove','removeActivity:'+a.id)])));
  const decision=[...$('rfContent').querySelectorAll('.rf-card')].find(el=>el.querySelector('h2')?.textContent==='Decision log');
  const endOfDay=[...$('rfContent').querySelectorAll('.rf-card')].find(el=>el.querySelector('h2')?.textContent==='End of day');
  if(decision)management.append(decision);
  if(endOfDay)management.append(endOfDay);
 }
 restoreDraft();updateDue();updateExpectedAttendance();updateAttendanceDraft();window.dispatchEvent(new CustomEvent('ratioflow:workspace-updated'));window.dispatchEvent(new CustomEvent('ratioflow:profiles-updated'));
 }
 function updateExpectedAttendance(){
  if(page!=='Today')return;
  let bookings=window.RatioFlowPlanner?.getBookings()||[],body=$('expectedAttendanceRows');
  if(bookings.length!==8||!body)return;
  body.innerHTML=rooms.map((room,i)=>{let pair=bookings.slice(i*2,i*2+2),expected=pair.every(Number.isInteger)?pair.reduce((total,value)=>total+value,0):'Not entered',snapshot=latest(),present=snapshot?snapshot.counts[i*3]+snapshot.counts[i*3+1]:null,remaining=Number.isInteger(expected)&&present!==null?Math.max(0,expected-present):null;return `<tr><td>${esc(room)}</td><td>${expected}</td><td>${present===null?'Not confirmed':present}</td><td>${remaining===null?'—':remaining}</td></tr>`}).join('');
  let metric=$('rfContent').querySelector('.rf-metrics .card strong');if(metric)metric.textContent=bookings.every(Number.isInteger)?String(bookings.reduce((total,value)=>total+value,0)):'Not entered';
 }
 function updateAttendanceDraft(){
  let summary=$('rfLiveAttendance');if(!summary)return;
  let fields=Array.from({length:12},(_,i)=>$('rfC'+i));
  if(fields.some(field=>!field?.value.trim())){summary.textContent='Complete all room counts for a live coverage preview. Unentered counts are not treated as zero.';return}
  let counts=fields.map(field=>Number(field.value));
  if(counts.some(value=>!Number.isInteger(value)||value<0)){summary.textContent='Use nonnegative whole numbers for a live coverage preview.';return}
  let children=rooms.map((_,i)=>counts[i*3]+counts[i*3+1]),required=rooms.map((_,i)=>mixedNeed(counts[i*3],counts[i*3+1],+$('ratioU').value,+$('ratioO').value)),working=rooms.map((_,i)=>counts[i*3+2]);
  let shortfalls=rooms.flatMap((room,i)=>working[i]<required[i]?[`${room}: ${required[i]-working[i]} below numerical minimum`]:[]);
  summary.textContent=`Draft attendance: ${children.reduce((a,b)=>a+b,0)} children present · ${required.reduce((a,b)=>a+b,0)} educators indicated · ${shortfalls.length?shortfalls.join('; '):'no numerical shortfall indicated'}. Confirm to save this as an observed snapshot.`;
 }
 window.addEventListener('ratioflow:bookings-updated',updateExpectedAttendance);
 let snooze=0;function updateDue(){let el=$('rfDue');if(!el)return;let c=latest(), age=c?Math.floor((Date.now()-c.stamp)/60000):Infinity;el.textContent=date!==today()?'Historical date — reminders paused':Date.now()<snooze?'Reminder snoozed':age>=db.interval?'Attendance confirmation due':`Last confirmed ${age} minutes ago`;}
 function download(name,body,type){let u=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
 function act(a){if(a==='demo'){window.RatioFlowDemo?.enter();return}if(a==='demoReset'){window.RatioFlowDemo?.reset();return}let before=JSON.stringify(db),d=day(),plannerSnapshot=null;if(a==='check'){let fields=Array.from({length:12},(_,i)=>$('rfC'+i)),n=fields.map(x=>+x.value);if(fields.some(x=>!x.value.trim())||n.some(x=>!Number.isInteger(x)||x<0))throw Error('Enter all counts as nonnegative whole numbers.');plannerSnapshot={time:time(),stamp:Date.now(),counts:n,ratios:[+$('ratioU').value,+$('ratioO').value]};d.checks.push(plannerSnapshot);snooze=0;}
 else if(a==='snooze'){snooze=Date.now()+300000;updateDue();return}
 else if(a==='decision'){if(!$('rfReason').value.trim())throw Error('Enter a decision reason.');d.decisions.push({time:time(),type:$('rfDecision').value,reason:$('rfReason').value})}
 else if(a==='close')d.closed=true;
 else if(a==='profile'){let name=$('rfName').value.trim(),hours=+$('rfHours').value,due=+$('rfProg').value,existing=db.profiles.find(p=>p.id===editingProfile);if(!name||db.profiles.some(p=>p.name===name&&p.id!==editingProfile)||!$('rfHours').value||!$('rfProg').value||hours<0||hours>60||due<0||due%5||mins($('rfEnd').value)<=mins($('rfStart').value))throw Error('Enter a unique name and valid hours, programming and shift.');let profile={id:editingProfile||id(),name,room:$('rfRoom').value,qual:$('rfQual').value,hours,due,start:$('rfStart').value,end:$('rfEnd').value};if(existing)Object.assign(existing,profile);else db.profiles.push(profile);editingProfile=null;drafts.delete('Educators')}
 else if(a.startsWith('edit:')){let p=db.profiles.find(p=>p.id===a.slice(5));if(!p)throw Error('Educator profile was not found.');editingProfile=p.id;$('rfName').value=p.name;$('rfRoom').value=p.room;$('rfQual').value=p.qual;$('rfHours').value=p.hours;$('rfProg').value=p.due;$('rfStart').value=p.start;$('rfEnd').value=p.end;$('rfStatus').textContent='Editing '+p.name;return}
 else if(a.startsWith('remove:')){let removed=a.slice(7);db.profiles=db.profiles.filter(p=>p.id!==removed);if(editingProfile===removed)editingProfile=null;drafts.delete('Educators')}
 else if(a==='profilesToPlanner'){if(!confirm('Replace current planner shifts with saved profiles?'))return;restore(db.profiles.map(p=>[p.name,p.room,p.start,p.end,'Room','Both',Math.min(120,p.due)]));page='Today'}
 else if(a==='capture')d.roster=capture();else if(a==='restore'){if(!confirm('Replace planner shifts?'))return;restore(d.roster);page='Today'}
 else if(a==='template')db.templates[new Date(date+'T12:00:00').getDay()]=capture();else if(a==='applyTemplate'){let t=db.templates[new Date(date+'T12:00:00').getDay()];if(!t)throw Error('No template for this weekday.');d.roster=structuredClone(t)}
 else if(a==='absence'){let name=$('rfAbsent').value,finish=$('rfFinish').value;if(!finish)throw Error('Enter finish time.');d.roster=d.roster.flatMap(r=>r[0]!==name?[r]:finish<=r[2]?[]:[[...r.slice(0,3),finish,...r.slice(4)]]);restore(d.roster);page='Today'}
 else if(a==='activity'){let person=$('rfPerson').value.trim(),start=$('rfAStart').value,end=$('rfAEnd').value;if(!person||!start||!end||mins(end)<=mins(start))throw Error('Enter a name and valid activity times.');if(d.activities.some(x=>x.person===person&&start<x.end&&end>x.start))throw Error('Overlapping activity already recorded for this person.');d.activities.push({id:id(),person,type:$('rfType').value,start,end,notes:$('rfNotes').value})}
 else if(a.startsWith('removeActivity:')){if(!confirm('Remove this actual activity record?'))return;d.activities=d.activities.filter(x=>x.id!==a.split(':')[1])}
 else if(a==='interval')db.interval=+$('rfInterval').value;
 else if(a==='backup'){if(loadError)throw Error('Saved workspace could not be loaded; the original data was left untouched.');download('ratioflow-workspace.json',JSON.stringify(db,null,2),'application/json');return}
 else if(a==='backupPlanner'){if(!window.RatioFlowPlanner?.exportBackup)throw Error('Planner export is unavailable.');let p=window.RatioFlowPlanner.exportBackup();download('ratioflow-planner.json',JSON.stringify(p,null,2),'application/json');$('rfImportStatus').textContent='Planner backup exported.';return}
 else if(a==='csv'){let rows=[['Date','Person','Activity','Start','End','Notes'],...d.activities.map(x=>[date,x.person,x.type,x.start,x.end,x.notes])];download('ratioflow-'+date+'.csv',rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\n'),'text/csv');return}if(!save()){db=JSON.parse(before);throw Error('Storage write failed; previous data was restored.')}if(plannerSnapshot)window.RatioFlowPlanner?.setActualAttendance(plannerSnapshot);if(a==='activity'||a.startsWith('removeActivity:'))window.RatioFlowPlanner?.syncCompletedActivities();render();}
 document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{captureDraft();page=b.dataset.page;render()});
 $('rfDate').value=date;
 $('rfDate').onchange=()=>{window.RatioFlowPlanner?.flush?.();captureDraft();date=$('rfDate').value||today();render();window.RatioFlowPlanner?.loadDate(date,db.days[date]?.roster||[],true)};
 const handleAction=e=>{
  let b=e.target.closest('[data-act]');
  if(!b)return;
  try{act(b.dataset.act)}
  catch(err){let status=$('rfImportStatus');if(status)status.textContent='Error: '+err.message;else $('rfStatus').textContent='Could not save: '+err.message}
 };
 $('rfContent').onclick=handleAction;$('todayManagementContent').onclick=handleAction;
 const captureVisibleDraft=()=>{
  let values=drafts.get(draftKey())||{};
  [$('rfContent'),$('todayManagementContent')].forEach(root=>root.querySelectorAll('[id]').forEach(el=>{if(el.type==='file')return;if(el.type==='checkbox')values[el.id]=el.checked;else values[el.id]=el.value}));
  drafts.set(draftKey(),values);
  try{RatioFlowStorage.setItem('ratioflow-v9-drafts',JSON.stringify(Object.fromEntries(drafts)))}catch(e){$('rfStatus').textContent='Draft could not be saved; export a backup before leaving this page.'}
  if($('rfStatus').textContent!=='Saved on this device')$('rfStatus').textContent='Unsaved draft — switching tabs is safe';
 };
 $('rfContent').oninput=e=>{captureVisibleDraft();if(e.target.id?.startsWith('rfC'))updateAttendanceDraft()};$('todayManagementContent').oninput=captureVisibleDraft;
 $('rfContent').onchange=async e=>{
  if(e.target.id!=='rfImport'&&e.target.id!=='rfPlannerImport')return;
  let status=$('rfImportStatus');
  try{
   if(!e.target.files?.length)return;
   let file=e.target.files[0];
   if(file.size>5*1024*1024)throw Error('Backup is larger than 5 MB.');
   let p=JSON.parse(await file.text());
   if(e.target.id==='rfImport'){
    validateWorkspaceBackup(p);
    if(!confirm('Replace the local workspace with "'+file.name+'"?')){status.textContent='Restore cancelled. Current workspace was kept.';e.target.value='';return}
    RatioFlowStorage.setItem(key,JSON.stringify(p));db=p;loadError=null;$('rfStatus').textContent='Saved on this device';drafts.clear();RatioFlowStorage.removeItem('ratioflow-v9-drafts');render();$('rfImportStatus').textContent='Workspace restored successfully from '+file.name+'.';
   }else{
    if(!window.RatioFlowPlanner?.validateBackup)throw Error('Planner backup validation is unavailable.');
    window.RatioFlowPlanner.validateBackup(p);
    if(!confirm('Replace the saved planner with "'+file.name+'"?')){status.textContent='Restore cancelled. Current planner was kept.';e.target.value='';return}
    if(window.RatioFlowPlanner?.restoreBackup)window.RatioFlowPlanner.restoreBackup(p);
    else{RatioFlowStorage.setItem('ratioflow-v7',JSON.stringify(p));status.textContent='Planner restored successfully. Reloading…';location.reload()}
   }
  }catch(err){status.textContent='Restore failed: '+err.message;e.target.value=''}
 };
 if(loadError)$('rfStatus').textContent='Saved workspace could not be loaded; existing data remains untouched.';
 setInterval(updateDue,15000);render();
 return {render,prepareForDemo:captureDraft,profiles:()=>structuredClone(db.profiles),latestAttendance:()=>latest()?structuredClone(latest()):null,completedActivities:()=>structuredClone(day().activities),rosterForDate:value=>structuredClone(db.days[value]?.roster||[]),date:()=>date,isDayClosed:()=>Boolean(day().closed)};
})();
window.RatioFlowWorkspace=RF;
window.dispatchEvent(new CustomEvent('ratioflow:profiles-updated'));
window.RatioFlowPlanner?.loadDate(RF.date(), RF.rosterForDate(RF.date()));
