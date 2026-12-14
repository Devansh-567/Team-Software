const $=s=>document.querySelector(s),head=$('header'),nav=$('nav'),main=$('main'),dlg=$('dialog');
let me,view='dashboard',mode='Table';
const h=(t,p={},...c)=>{const n=Object.assign(document.createElement(t),p);n.append(...c.flat(Infinity).filter(x=>x!=null));return n};
const label=s=>s.replace(/_/g,' ');
const parse=f=>{const [,k,r,t,o]=f.match(/^(\w+)(\*)?(?::(\w+))?(?:=(.*))?$/);return{k,r:!!r,t:t||'text',o:o?.split('|')}};
async function api(path,method='GET',body){
const file=body instanceof FormData;
const r=await fetch('/api/'+path,{method,headers:{'x-app':'1',...(body&&!file&&{'content-type':'application/json'})},body:file?body:body&&JSON.stringify(body)});
const d=await r.json().catch(()=>({error:'Request failed'}));
if(!r.ok){if(r.status===401&&me){me=null;auth()}throw new Error(d.error)}
return d;
}
const toast=t=>{const n=h('div',{className:'toast',role:'status'},t);(dlg.open?dlg:document.body).append(n);setTimeout(()=>n.remove(),3500)};
const run=f=>async ev=>{ev?.preventDefault();try{await f(ev)}catch(x){toast(x.message)}};
const btn=(t,f,c='')=>h('button',{type:'button',className:c,onclick:run(f)},t);
const input=(name,type='text',p={})=>h('label',{},label(name),h(type==='area'?'textarea':'input',{name,...(type!=='area'&&{type}),...p}));
const select=(name,opts,value)=>{const s=h('select',{name},opts.map(o=>Array.isArray(o)?h('option',{value:o[0]},o[1]):h('option',{},o)));if(value)s.value=value;return s};
const form=(submit,text,...kids)=>h('form',{onsubmit:run(ev=>submit(Object.fromEntries(new FormData(ev.target))))},kids,h('button',{className:'main'},text));
function auth(){
document.body.className='';dlg.close();head.replaceChildren();nav.replaceChildren();
const token=new URLSearchParams(location.hash.slice(1)).get('token');
const done=async()=>{history.replaceState(null,'','/');await start()};
const f=token?form(async d=>{await api('password','POST',{...d,token});await done()},'Save password',input('name'),input('password','password',{required:true,minLength:10}))
:form(async d=>{await api('login','POST',d);await done()},'Sign in',input('email','email',{required:true}),input('password','password',{required:true}),btn('Forgot password',async()=>{const email=f.elements.email.value;if(!email)return toast('Enter your email first');await api('forgot','POST',{email});toast('If the account exists, a reset link has been sent')}));
f.className='auth';main.replaceChildren(f);
}
async function start(){me=await api('me');document.title=me.app;await render()}
const who=id=>me.users.find(u=>u.id===id)?.name||'';
const groups={Work:['tasks','worklog','attendance','workplan','leaves'],Research:['publications','presentations','conferences','literature','skills','resources','directory'],Academic:['committee','meetings','coursework','quizzes','deadlines','fellowships'],International:['profile','collaboration','travel']};
async function render(){
const title=view==='dashboard'?'Overview':view==='team'?'Team':me.modules[view].label;
document.body.className='in';
head.replaceChildren(btn('Menu',()=>document.body.classList.toggle('open'),'menu'),h('h1',{},title),h('div',{className:'bar'},h('span',{className:'who'},`${me.user.name}, ${me.user.role}`),btn('Alerts',alerts),btn('Sign out',async()=>{await api('logout','POST');me=null;auth()})));
const link=(k,t)=>btn(t,async()=>{view=k;await render()},k===view?'on':'');
nav.replaceChildren(h('strong',{},me.app),link('dashboard','Overview'),...Object.entries(groups).map(([g,keys])=>[h('small',{},g),keys.map(k=>link(k,me.modules[k].label))]).flat(Infinity),link('team','Team'));
if(view==='tasks')return hub();
if(view==='team')return team();
if(view==='dashboard')return dashboard();
await list(view);
}
async function dashboard(){
const [tasks,att,pubs,dead,dac,skills,plan,leaves]=await Promise.all(['tasks','attendance','publications','deadlines','committee','skills','workplan','leaves'].map(m=>api(m)));
const today=new Date().toLocaleDateString('en-CA'),done=tasks.filter(t=>t.status==='Completed').length;
const open=x=>x.due&&x.due<today&&!['Completed','Cancelled'].includes(x.status);
const bar=(t,v,max)=>h('div',{},`${t}: ${v}`,h('progress',{value:v,max:max||1}));
const card=(t,v)=>h('div',{className:'card'},t,h('b',{},String(v)));
const statuses=parse(me.modules.tasks.fields[1]).o;
main.replaceChildren(tools(),h('div',{className:'stats'},card('Total tasks',tasks.length),card('Completed',done),card('Completion rate',Math.round(done*100/(tasks.length||1))+'%'),card('Overdue',[...tasks,...dead].filter(open).length),card('Working hours',att.reduce((s,a)=>s+ +a.hours,0)),card('Publications',pubs.length),card("Today's hours",att.filter(a=>a.date===today).reduce((s,a)=>s+ +a.hours,0)),card('Deadlines completed',`${dead.filter(d=>d.status==='Completed').length} / ${dead.length}`),card('Committee meetings held',`${dac.filter(d=>d.date&&d.date<=today).length} / ${dac.length}`),card('Instruments and skills',skills.length),card('Research progress',Math.round(plan.filter(p=>p.status==='Completed').length*100/(plan.length||1))+'%'),card('Leave entries',leaves.length)),
h('h3',{},'Task status'),h('div',{className:'card'},statuses.map(s=>bar(s,tasks.filter(t=>t.status===s).length,tasks.length))),
h('h3',{},'Completed tasks by member'),h('div',{className:'card'},me.users.filter(u=>me.user.role!=='student'||u.id===me.user.id).map(u=>{const t=tasks.filter(x=>x.owner===u.id);return bar(u.name,t.filter(x=>x.status==='Completed').length,t.length)})),heatmap(att),await report());
}
async function list(m){
const def=me.modules[m],rows=await api(m),fields=def.fields.map(parse),cols=fields.filter(f=>!['area','rows','hidden'].includes(f.t)).slice(0,5);
const body=h('tbody'),search=h('input',{placeholder:'Search',type:'search'});
const states=fields.find(f=>f.k==='status')?.o||[],filter=select('filter',[['','All statuses'],...states.map(s=>[s,s])]);
let shown=rows;
const member=select('member',[['','All members'],...me.users.map(u=>[u.id,u.name])]);
const has=k=>fields.some(f=>f.k===k);
const modes=['Table',states.length&&'Kanban',fields.some(f=>f.t==='date')&&'Calendar',has('start')&&'Gantt'].filter(Boolean);
if(!modes.includes(mode))mode='Table';
const alt=h('div'),pick=select('mode',modes,mode);
const show=()=>{table.hidden=mode!=='Table';alt.replaceChildren(mode==='Kanban'?kanban(m,shown,states):mode==='Calendar'?calendar(m,shown,fields):mode==='Gantt'?gantt(m,shown):'')};
pick.onchange=()=>{mode=pick.value;show()};
const draw=()=>{
const q=search.value.toLowerCase();
shown=rows.filter(r=>(!filter.value||r.status===filter.value)&&(!member.value||r.owner===member.value)&&(JSON.stringify(r)+who(r.owner)).toLowerCase().includes(q)).sort((a,b)=>b.updated.localeCompare(a.updated));
show();
body.replaceChildren(...shown.map(r=>{
const mine=me.user.role!=='student'||r.owner===me.user.id;
const cell=(k,...c)=>{const td=h('td',{},c);td.dataset.label=k;return td};
return h('tr',{},cols.map(f=>cell(label(f.k),f.o?h('span',{className:'tag '+String(r[f.k]).replace(/ /g,'-')},r[f.k]):r[f.k])),cell('owner',who(r.owner)),cell('files',r.files.map(f=>h('div',{},h('a',{href:`/api/${m}/${r.id}/files/${f.id}`},f.name)))),cell('',btn(mine?'Open':'View',()=>edit(m,r,mine))));
}));
if(!shown.length)body.append(h('tr',{},h('td',{colSpan:cols.length+3},'Nothing here yet. Use Add to create the first entry.')));
};
const csv=()=>{
const keys=fields.map(f=>f.k),c=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return`"${v.replace(/"/g,'""')}"`};
const text=[[...keys,'owner'],...shown.map(r=>[...keys.map(k=>r[k]),who(r.owner)])].map(l=>l.map(c).join()).join('\n');
h('a',{href:URL.createObjectURL(new Blob([text],{type:'text/csv'})),download:m+'.csv'}).click();
};
search.oninput=filter.onchange=member.onchange=draw;
const table=h('table',{},h('thead',{},h('tr',{},[...cols.map(f=>label(f.k)),'owner','files',''].map(t=>h('th',{},t)))),body);
main.replaceChildren(h('div',{className:'bar'},btn('Add',()=>edit(m,{},true),'main'),search,states.length?filter:null,me.user.role!=='student'?member:null,pick,btn('Export report',csv)),table,alt);
draw();
}
function edit(m,r,mine){
const kids=me.modules[m].fields.map(parse).map(f=>{
if(f.t==='hidden')return h('input',{type:'hidden',name:f.k,value:r[f.k]||''});
if(f.k==='subtasks')return checklist(f.k,r[f.k],mine);
if(f.t==='rows')return points(f.k,r[f.k],mine);
if(f.o)return h('label',{},label(f.k),select(f.k,f.o,r[f.k]));
return input(f.k,f.t,{required:f.r,value:r[f.k]||'',...(f.t==='number'&&{step:'any'})});
});
if(me.user.role!=='student')kids.push(h('label',{},'owner',select('owner',me.users.filter(u=>u.active).map(u=>[u.id,u.name]),r.owner||me.user.id)));
const close=async()=>{dlg.close();await render()};
const f=form(async d=>{await api(r.id?`${m}/${r.id}`:m,r.id?'PUT':'POST',d);await close()},'Save',kids);
if(!mine)f.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true);
const file=h('input',{type:'file',onchange:run(async()=>{const d=new FormData();d.append('file',file.files[0]);await api(`${m}/${r.id}/files`,'POST',d);await close()})});
dlg.replaceChildren(f,h('div',{className:'bar'},r.id&&mine?[h('label',{},'Attach file',file),btn('Delete',async()=>{if(confirm('Delete this entry and its files?')){await api(`${m}/${r.id}`,'DELETE');await close()}})]:null,btn('Close',()=>dlg.close())));
if(r.id)dlg.append(comments(m,r,mine));
dlg.showModal();
}
function team(){
const invite=me.user.role!=='student'?form(async d=>{await api('invite','POST',d);toast('Invitation sent');await start()},'Send invitation',input('email','email',{required:true}),select('role',['student','head'])):null;
main.replaceChildren(invite||'',h('div',{className:'stats'},me.users.map(u=>h('div',{className:'card'},h('b',{},u.name),`${u.email}, ${u.role}, ${u.active?'active':'inactive'}`,me.user.role!=='student'&&u.id!==me.user.id?btn('Enable or disable',async()=>{await api(`users/${u.id}/toggle`,'POST');await start()}):null))));
}

