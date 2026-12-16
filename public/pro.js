const theme=t=>{document.documentElement.dataset.theme=t;try{localStorage.theme=t}catch{}};
theme((()=>{try{return localStorage.theme}catch{}})()||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'));
const MON='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const WS=['Planned','In Progress','In Review','Completed','On Hold','Blocked'];
const stat=(t,v)=>h('div',{className:'card'},t,h('b',{},String(v)));
const modal=(title,...c)=>{dlg.replaceChildren(h('div',{className:'bar between'},h('h3',{},title),btn('Close',()=>dlg.close())),...c.flat());if(!dlg.open)dlg.showModal()};
const field=(t,el)=>h('label',{},t,el);
const inp=(type,value='',p={})=>h('input',{type,value,...p});
const save=async()=>{dlg.close();await render();toast('Saved')};
async function render(){
const views={home:['Home',home],admin:['Administration',adminPage],account:['My account',account],dashboard:['Analytics',analytics],reports:['Reports',reports],tasks:['Task Hub',hub],workplan:['Workplan',workplan],team:['Team',team]};
if(!me.project)view='team';
const [title,draw]=views[view]||[me.modules[view].label,()=>list(view)];
const hours=me.project?(await api('attendance')).filter(a=>a.date===today()&&a.owner===me.user.id).reduce((n,a)=>n+ +a.hours,0):0;
document.body.className='in';
const proj=select('project',me.projects.map(p=>[p.id,p.name]),me.project);proj.ariaLabel='Project';
proj.onchange=run(async()=>{document.cookie=`p=${proj.value};path=/;samesite=strict`;await start()});
head.replaceChildren(btn('Menu',()=>document.body.classList.toggle('open'),'menu'),h('h1',{},title),proj,h('div',{className:'bar'},h('span',{className:'pill'},`Today: ${hours.toFixed(1)}h`),btn('Quick log',quickLog,'teal'),btn('Attach file',attach),btn('Log daily work',()=>edit('worklog',{date:today()},true),'main'),btn('Alerts',alerts),btn(document.documentElement.dataset.theme==='dark'?'Day mode':'Night mode',async()=>{theme(document.documentElement.dataset.theme==='dark'?'light':'dark');await render()}),btn('Sign out',async()=>{await api('logout','POST');me=null;auth()})));
const link=(k,t)=>btn(t,async()=>{view=k;await render()},k===view?'on':'');
nav.replaceChildren(h('strong',{},me.app),h('small',{},`${me.user.name}, ${me.user.role}`),link('dashboard','Analytics'),link('reports','Reports'),...Object.entries({...groups,Research:[...groups.research||groups.Research,'documents','experiments']}).flatMap(([g,keys])=>[h('small',{},g),...keys.map(k=>link(k,me.modules[k].label))]),link('team','Team and projects'));
await draw();
}
function team(){
const lead=me.project&&me.user.role!=='student';
main.replaceChildren(
me.account!=='student'?h('div',{className:'card'},h('h4',{},'Create a project'),form(async d=>{const p=await api('projects','POST',d);document.cookie=`p=${p.id};path=/;samesite=strict`;await start()},'Create project',input('name','text',{required:true}))):'',
lead?h('div',{className:'card'},h('h4',{},'Invite a member to this project'),form(async d=>{await api('invite','POST',d);await start();toast('Invitation sent')},'Send invitation',input('email','email',{required:true}),field('Role',select('role',['student','head'])))):'',
me.project?h('div',{className:'stats'},me.users.map(u=>h('div',{className:'card'},h('b',{},u.name),`${u.email}, ${u.role}${u.active?'':', invitation pending'}`,lead&&u.id!==me.user.id?btn('Remove from project',async()=>{if(confirm(`Remove ${u.name}?`)){await api(`users/${u.id}/remove`,'POST');await start()}}):null))):h('p',{},'You are not in a project yet. Create one or ask a head to invite you.'));
}
function attach(){
modal('Attach a file',form(async d=>{
const file=dlg.querySelector('[type=file]').files[0];
const x=await api('documents','POST',{title:d.title}),body=new FormData();body.append('file',file);
await api(`documents/${x.id}/files`,'POST',body);view='documents';await save();
},'Upload',input('title','text',{required:true}),field('File',inp('file','',{required:true}))));
}
function quickLog(){
const date=inp('date',today()),place=inp('text','',{placeholder:'Lab, home'}),day=h('b'),total=h('span',{className:'pill'});
const times=['09:00','13:00','14:00','18:00'].map(v=>inp('time',v)),note=inp('text','',{placeholder:'Attendance remarks'});
const mins=i=>{const [a,b]=times[i].value.split(':');return a*60+ +b};
const hrs=()=>(Math.max(0,mins(1)-mins(0)||0)+Math.max(0,mins(3)-mins(2)||0))/60;
const sync=()=>{total.textContent=hrs().toFixed(2)+' hrs';day.textContent=new Date(date.value+'T00:00').toLocaleDateString('en',{weekday:'long'})};
[date,...times].forEach(x=>x.oninput=sync);sync();
const points=h('div');
const add=()=>points.append(h('div',{className:'point'},inp('text','',{placeholder:'Topic or experiment'}),select('priority',['Medium','Low','High','Urgent']),inp('text','',{placeholder:'Category'}),select('status',['Pending','In Progress','Completed']),inp('text','',{placeholder:'Notes'})));
add();
let logged=false;
modal('Quick log: attendance and daily work',h('div',{className:'trio'},field('Date',date),field('Day',day),field('Location',place)),
h('section',{className:'box teal-box'},h('div',{className:'bar between'},h('b',{},'1. Attendance and shift timings'),total),h('div',{className:'quad'},['AM start','AM left','PM start','PM left'].map((t,i)=>field(t,times[i]))),note),
h('section',{className:'box'},h('div',{className:'bar between'},h('b',{},'2. Daily work progress'),btn('Add point',add)),points),
btn('Save changes',async()=>{
if(!date.value)return toast('Choose a date');
if(!logged&&hrs()>0){await api('attendance','POST',{date:date.value,hours:hrs(),shift:`${times[0].value}-${times[1].value}, ${times[2].value}-${times[3].value}`,remarks:[place.value,note.value].filter(Boolean).join('. ')});logged=true}
for(const row of [...points.children]){const [title,priority,category,status,notes]=[...row.children].map(x=>x.value);if(title)await api('worklog','POST',{date:date.value,title,priority,category,status,notes});row.remove()}
await save();
},'main'));
}
const donut=parts=>{let at=0;const total=parts.reduce((n,p)=>n+p[1],0),colors=['#64748b','#3b82f6','#a855f7','#10b981','#f59e0b','#ef4444'];
const d=h('div',{className:'donut'},h('b',{},String(total)));d.style.background=total?`conic-gradient(${parts.map((p,i)=>`${colors[i]} ${at}% ${at+=p[1]*100/total}%`).join()})`:'var(--line)';
return h('div',{className:'bar'},d,h('div',{},parts.map((p,i)=>{const dot=h('i',{className:'dot'});dot.style.background=colors[i];return h('div',{},dot,`${p[0]}: ${p[1]}`)})))};
const af={year:'',month:'',source:'',priority:'',status:''};
async function analytics(){
const [all,att,dac,pubs]=await Promise.all([items(),api('attendance'),api('committee'),api('publications')]);
const pick=(k,opts)=>{const s=select(k,[['',`${k}: all`],...opts.map(o=>Array.isArray(o)?o:[o,o])],af[k]);s.onchange=run(async()=>{af[k]=s.value;await analytics()});return s};
const when=d=>(!af.year||d.startsWith(af.year))&&(!af.month||d.slice(5,7)===af.month);
const l=all.filter(i=>when(i.due)&&(!af.source||i.src===af.source)&&(!af.priority||i.p===af.priority)&&(!af.status||i.s===af.status));
const n=s=>l.filter(i=>i.s===s).length,years=[...new Set(all.map(i=>i.due.slice(0,4)).filter(Boolean))].sort();
const group=(names,key)=>names.map(x=>{const g=l.filter(i=>key(i)===x);return meter(x||'No date',g.filter(i=>i.s==='Completed').length,g.length)});
main.replaceChildren(h('div',{className:'bar card'},pick('year',years),pick('month',MON.map((m,i)=>[String(i+1).padStart(2,'0'),m])),pick('source',Object.values(SOURCES).map(x=>x[0])),pick('priority',['Low','Medium','High','Urgent']),pick('status',ST)),
h('div',{className:'stats tight'},stat('Total tasks',l.length),stat('Completed',n('Completed')),stat('In progress',n('In Progress')),stat('Pending or waiting',l.filter(i=>['Backlog','To Do','Waiting'].includes(i.s)).length),stat('Overdue',l.filter(late).length),stat('Completion rate',Math.round(n('Completed')*100/(l.length||1))+'%'),stat('Working hours',att.filter(a=>when(a.date)).reduce((s,a)=>s+ +a.hours,0).toFixed(1)),stat('Blocked',n('Blocked')),stat('Committee meetings held',`${dac.filter(d=>d.date&&d.date<=today()).length}/${dac.length}`),stat('Publications',pubs.length)),
h('div',{className:'two'},card('Status breakdown',donut(ST.map(s=>[s,n(s)]).filter(x=>x[1]))),card('Completed against planned, by source',group(Object.values(SOURCES).map(x=>x[0]),i=>i.src)),card('Monthly productivity',group([...new Set(l.map(i=>i.due.slice(0,7)))].sort(),i=>i.due.slice(0,7))),card('Working hours',heatmap(att))));
}
const rf={period:'Daily',date:''};
async function reports(){
rf.date||=today();
const [all,att,work]=await Promise.all([items(),api('attendance'),api('worklog')]);
const d=new Date(rf.date+'T00:00'),y=d.getFullYear(),m=d.getMonth(),iso=x=>x.toLocaleDateString('en-CA'),mon=d.getDate()-(d.getDay()+6)%7;
const [a,b]={Daily:[d,d],Weekly:[new Date(y,m,mon),new Date(y,m,mon+6)],Monthly:[new Date(y,m,1),new Date(y,m+1,0)],Yearly:[new Date(y,0,1),new Date(y,11,31)]}[rf.period].map(iso);
const inR=x=>x>=a&&x<=b,w=work.filter(x=>inR(x.date)),at=att.filter(x=>inR(x.date));
const parts=[['Work logged',w.map(x=>[x.date,x.title,who(x.owner),x.status])],['Tasks completed',all.filter(i=>i.s==='Completed'&&inR(i.due)).map(i=>[i.due,i.title,who(i.r.owner),i.src])],['Pending and overdue',all.filter(i=>!done(i)&&i.due&&i.due<=b).map(i=>[i.due,i.title,who(i.r.owner),i.s])],['Attendance',at.map(x=>[x.date,x.shift||'',who(x.owner),x.hours+'h'])]];
const date=inp('date',rf.date,{onchange:run(async e=>{rf.date=e.target.value||today();await reports()})});
main.replaceChildren(h('div',{className:'bar'},['Daily','Weekly','Monthly','Yearly'].map(p=>btn(p,async()=>{rf.period=p;await reports()},p===rf.period?'main':'')),date,btn('Print or save PDF',()=>print()),btn('Export CSV',()=>{
const c=v=>{v=String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return`"${v.replace(/"/g,'""')}"`};
h('a',{href:URL.createObjectURL(new Blob([parts.flatMap(([t,r])=>r.map(x=>[t,...x].map(c).join())).join('\n')])),download:`${rf.period}-${a}.csv`}).click()})),
h('h3',{},`${rf.period} report, ${a} to ${b}`),h('div',{className:'stats'},stat('Hours',at.reduce((s,x)=>s+ +x.hours,0).toFixed(1)),...parts.slice(0,3).map(([t,r])=>stat(t,r.length))),
...parts.map(([t,r])=>h('section',{},h('h3',{},t),r.length?table(['Date','Detail','Member','Status'],r):h('p',{},'Nothing in this period.'))));
}
const wf={year:'',status:'',q:'',open:new Set()};
function workForm(r={},kind='Package',packages=[]){
const year=inp('number',r.year||new Date().getFullYear(),{required:true,min:2000,max:2100}),title=inp('text',r.title||'',{required:true}),sr=inp('number',r.sr_no||''),note=inp('text',r.remarks||'');
const status=select('status',WS,r.status),parent=select('parent',packages.map(p=>[p.id,p.title]),r.parent);
const on=new Set((r.months||'').split(',').filter(Boolean).map(Number));
const chips=h('div',{className:'months-pick'},MON.map((m,i)=>{const b=btn(m,()=>{on[on.has(i+1)?'delete':'add'](i+1);b.classList.toggle('main')},on.has(i+1)?'main':'');return b}));
kind=r.kind||kind;
modal(`${r.id?'Edit':'Add'} ${kind==='Activity'?'activity':'work package'}`,h('div',{className:'trio'},field('Year',year),field('Sr. no.',sr),field('Status',status)),kind==='Activity'?field('Work package',parent):[],field('Title',title),field('Active months',chips),field('Location or remarks',note),
btn('Save changes',async()=>{
if(!title.value||!year.value||(kind==='Activity'&&!parent.value))return toast('Fill the title, year and package');
const ms=[...on].sort((a,b)=>a-b),iso=(m,d)=>new Date(year.value,m,d).toLocaleDateString('en-CA');
await api(r.id?'workplan/'+r.id:'workplan',r.id?'PUT':'POST',{...r,title:title.value,year:year.value,sr_no:sr.value,remarks:note.value,status:status.value,kind,parent:kind==='Activity'?parent.value:'',months:ms.join(),start:ms.length?iso(ms[0]-1,1):'',end:ms.length?iso(ms.at(-1),0):'',stage:''});
await save();
},'main'),r.id?btn('Delete',async()=>{if(confirm('Delete this entry?')){await api('workplan/'+r.id,'DELETE');await save()}}):[]);
}
async function workplan(){
const rows=await api('workplan'),packs=rows.filter(r=>r.kind!=='Activity').sort((a,b)=>a.sr_no-b.sr_no),acts=rows.filter(r=>r.kind==='Activity');
const hit=r=>(!wf.year||r.year===wf.year)&&(!wf.status||r.status===wf.status)&&r.title.toLowerCase().includes(wf.q.toLowerCase());
const kids=p=>acts.filter(a=>a.parent===p.id);
const re=()=>run(workplan)();
const years=select('year',[['','All years'],...[...new Set(rows.map(r=>r.year).filter(Boolean))].sort().map(y=>[y,y])],wf.year);years.onchange=()=>{wf.year=years.value;re()};
const states=select('status',[['','All statuses'],...WS.map(s=>[s,s])],wf.status);states.onchange=()=>{wf.status=states.value;re()};
const q=inp('search',wf.q,{placeholder:'Search work plan',onchange:e=>{wf.q=e.target.value;re()}});
const line=(r,child)=>{const on=(r.months||'').split(',');return h('div',{className:'wp'+(child?' child':'')},h('div',{className:'name'},child?null:btn(wf.open.has(r.id)?'−':'+',()=>{wf.open[wf.open.has(r.id)?'delete':'add'](r.id);re()},'link'),btn(`${child?'':(r.sr_no||'')+' '}${r.title}`,()=>workForm(r,r.kind,packs),'link')),h('span',{},r.year),MON.map((m,i)=>h('i',{title:m,className:on.includes(String(i+1))?'s-'+(r.status||'Planned').replace(/ /g,'-'):''})),tag(r.status||'Planned'))};
const shown=packs.filter(p=>hit(p)||kids(p).some(hit)),x=acts.filter(hit);
main.replaceChildren(h('div',{className:'bar'},years,states,q,btn('Add work package',()=>workForm({},'Package'),'main'),btn('Add activity',()=>packs.length?workForm({},'Activity',packs):toast('Add a work package first'))),
h('div',{className:'stats tight'},stat('Work packages',packs.length),stat('Activities',acts.length),...WS.slice(0,5).map(s=>stat(s,acts.filter(a=>a.status===s).length))),
h('div',{className:'scroll card'},h('div',{className:'wide'},h('div',{className:'wp head'},h('div',{},'Work package or activity'),h('span',{},'Year'),MON.map(m=>h('b',{},m)),h('span',{},'Status')),shown.flatMap(p=>[line(p),...(wf.open.has(p.id)?kids(p).map(a=>line(a,true)):[])]))),
h('h3',{},'Activity board'),h('div',{className:'board'},WS.map(s=>drop(card(`${s} (${x.filter(a=>a.status===s).length})`,x.filter(a=>a.status===s).map(a=>draggable(h('div',{className:'card'},btn(a.title,()=>workForm(a,'Activity',packs),'link'),h('small',{},packs.find(p=>p.id===a.parent)?.title||'')),{id:a.id,mine:true}))),acts,a=>api('workplan/'+a.id,'PUT',{...a,status:s,stage:''})))),
h('div',{className:'two'},card('Activity status',donut(WS.map(s=>[s,x.filter(a=>a.status===s).length]))),card('Package progress',packs.map(p=>meter(p.title,kids(p).filter(a=>a.status==='Completed').length,kids(p).length)))),
h('div',{className:'bar'},btn('Experiment planning details',async()=>{view='experiments';await render()})));
}


VIEWS.Gantt=l=>{
const y=+hs.month.slice(0,4),a=Date.UTC(y,0,1),len=Date.UTC(y+1,0,1)-a,pos=t=>Math.min(100,Math.max(0,(t-a)*100/len));
const step=n=>{hs.month=`${y+n}-01`;hub()},rows=l.filter(i=>i.due.startsWith(y)||i.start.startsWith(y));
const now=()=>{const t=h('em');t.style.left=pos(Date.parse(today()))+'%';return t};
return h('div',{className:'card'},h('div',{className:'bar'},btn('Previous year',()=>step(-1)),h('b',{},String(y)),btn('Next year',()=>step(1))),h('div',{className:'scroll'},h('div',{className:'wide gt'},h('div',{className:'g head'},h('span',{},'Task'),h('div',{className:'months'},MON.map(m=>h('b',{},m)))),Object.values(SOURCES).map(([src])=>{const g=rows.filter(i=>i.src===src);return g.length?[h('h4',{},src),g.map(i=>{
const bar=h('i',{title:`${i.title}: ${i.start} to ${i.due}, ${i.s}`,className:'s-'+i.s.replace(/ /g,'-')},i.s),from=pos(Date.parse(i.start<i.due?i.start:i.due));
bar.style.left=from+'%';bar.style.width=Math.max(7,pos(Date.parse(i.due||i.start)+864e5)-from)+'%';
const left=Math.min(from,90);bar.style.left=left+'%';bar.style.width=Math.min(100-left,Math.max(10,pos(Date.parse(i.due||i.start)+864e5)-from))+'%';
return h('div',{className:'g'},open_(i),h('div',{className:'track'},now(),bar));
})]:null}))));
};
