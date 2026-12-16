const ST=['Backlog','To Do','In Progress','Waiting','Blocked','Under Review','Completed','Cancelled'];
const SIMPLE='Pending,Pending,In Progress,Pending,Pending,In Progress,Completed,Pending';
const SOURCES={tasks:['Tasks',ST.join()],worklog:['Daily Work',SIMPLE,'date'],workplan:['Workplan','Planned,Planned,In Progress,On Hold,Blocked,In Review,Completed,On Hold','end'],deadlines:['Admin Deadlines',SIMPLE,'due'],publications:['Publications','Draft,Draft,Revision,Submitted,Draft,Submitted,Published,Draft','submitted'],literature:['Literature',SIMPLE,'deadline']};
const FROM={Pending:'To Do',Planned:'To Do',Draft:'To Do','On Hold':'Waiting','In Review':'Under Review',Submitted:'Under Review',Revision:'In Progress',Accepted:'Completed',Published:'Completed'};
const hs={mode:'List',q:'',status:'',priority:'',source:'',member:'',chip:'',group:'status',month:today().slice(0,7),all:false,sel:new Set()};
const native=(m,s)=>SOURCES[m][1].split(',')[ST.indexOf(s)];
const done=i=>['Completed','Cancelled'].includes(i.s);
const late=i=>i.due&&i.due<today()&&!done(i);
async function items(){
const all=await Promise.all(Object.keys(SOURCES).map(async m=>(await api(m)).map(r=>{
const [src,,key='due']=SOURCES[m];
return{m,r,src,id:m+r.id,title:r.title,s:r.stage&&native(m,r.stage)===r.status?r.stage:FROM[r.status]||r.status||'Backlog',p:r.priority||'Medium',due:r[key]||'',start:r.start||r[key]||'',bucket:r.bucket||r.category||'General',mine:me.user.role!=='student'||r.owner===me.user.id};
})));
return all.flat();
}
const patch=(i,change)=>api(`${i.m}/${i.r.id}`,'PUT',{...i.r,...change});
const setStatus=(i,s)=>patch(i,{status:native(i.m,s),stage:s});
const setDue=(i,d)=>patch(i,{[SOURCES[i.m][2]||'due']:d});
const tag=t=>h('span',{className:'tag '+t.replace(/ /g,'-')},t);
const open_=i=>btn(i.title,()=>edit(i.m,i.r,i.mine),'link');
function statusPick(i){
const s=select('status',ST.filter(s=>s!=='Completed'||i.s===s||me.user.role!=='student'||!i.r.assignedBy),i.s);s.disabled=!i.mine;
s.onchange=run(async()=>{await setStatus(i,s.value);await hub()});return s;
}
function draggable(node,i){if(i.mine){node.draggable=true;node.ondragstart=e=>e.dataTransfer.setData('text',i.id)}return node}
function drop(node,list,fn){node.ondragover=e=>e.preventDefault();node.ondrop=run(async e=>{const i=list.find(x=>x.id===e.dataTransfer.getData('text'));if(i){await fn(i);await hub()}});return node}
const meta=i=>h('div',{className:'bar meta'},tag(i.src),tag(i.p),h('span',{},who(i.r.owner)),i.due?h('span',{className:late(i)?'late':''},'Due '+i.due):null,i.r.subtasks?h('span',{},`${(i.r.subtasks.match(/^\[x\]/gm)||[]).length}/${i.r.subtasks.split('\n').length} subtasks`):null);
const tick=i=>h('input',{type:'checkbox',ariaLabel:'Select '+i.title,checked:hs.sel.has(i.id),disabled:!i.mine,onchange:e=>{hs.sel[e.target.checked?'add':'delete'](i.id);hub()}});
const copy=i=>btn('Duplicate',async()=>{await api(i.m,'POST',{...i.r,title:i.title+' (copy)'});await hub()});
const table=(cols,rows)=>h('table',{},h('thead',{},h('tr',{},cols.map(c=>h('th',{},c)))),h('tbody',{},rows.map(r=>h('tr',{},r.map((c,n)=>{const td=h('td',{},c);td.dataset.label=cols[n];return td})))));
const meter=(t,v,max)=>h('div',{},h('div',{className:'bar between'},h('span',{},t),h('span',{},`${v} / ${max}`)),h('progress',{value:v,max:max||1}));
const card=(t,...c)=>h('div',{className:'card'},h('h4',{},t),c);
const VIEWS={
List:l=>h('div',{},l.map(i=>draggable(h('div',{className:'card row'},tick(i),h('div',{},open_(i),meta(i)),statusPick(i),copy(i)),i))),
Table:l=>table(['','Task','Source','Category','Priority','Assignee','Status','Due'],l.map(i=>[tick(i),open_(i),i.src,i.bucket,tag(i.p),who(i.r.owner),statusPick(i),i.due])),
Kanban:l=>{
const by=hs.group==='status'?'s':'bucket',cols=by==='s'?ST:[...new Set(l.map(i=>i.bucket))];
const g=select('group',[['status','Group by status'],['bucket','Group by bucket']],hs.group);g.onchange=()=>{hs.group=g.value;hub()};
return h('div',{},g,h('div',{className:'board'},cols.map(c=>{const x=l.filter(i=>i[by]===c);return drop(card(`${c} (${x.length})`,x.map(i=>draggable(h('div',{className:'card'},open_(i),meta(i),statusPick(i)),i))),l,i=>by==='s'?setStatus(i,c):patch(i,{bucket:c}))})));
},
Calendar:l=>{
const [y,m]=hs.month.split('-').map(Number),move=n=>{hs.month=new Date(y,m-1+n,15).toLocaleDateString('en-CA').slice(0,7);hub()};
return h('div',{},h('div',{className:'bar'},btn('Previous',()=>move(-1)),h('b',{},new Date(y,m-1).toLocaleString('en',{month:'long',year:'numeric'})),btn('Next',()=>move(1))),h('div',{className:'scroll'},h('div',{className:'cal wide'},'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map(d=>h('b',{},d)),Array.from({length:new Date(y,m-1,1).getDay()},()=>h('span')),Array.from({length:new Date(y,m,0).getDate()},(_,n)=>{
const d=`${hs.month}-${String(n+1).padStart(2,'0')}`;
return drop(h('div',{className:'card day'},String(n+1),l.filter(i=>i.due===d).map(i=>draggable(open_(i),i))),l,i=>setDue(i,d));
}))));
},
Gantt:l=>{
const y=+hs.month.slice(0,4),a=Date.UTC(y,0,1),len=Date.UTC(y+1,0,1)-a,pos=t=>Math.min(100,Math.max(0,(t-a)*100/len));
const step=n=>{hs.month=`${y+n}-01`;hub()};
return h('div',{},h('div',{className:'bar'},btn('Previous year',()=>step(-1)),h('b',{},String(y)),btn('Next year',()=>step(1))),h('div',{className:'scroll'},h('div',{className:'wide'},h('div',{className:'g'},h('span'),h('div',{className:'months'},'JFMAMJJASOND'.split('').map(x=>h('b',{},x)))),l.filter(i=>i.due.startsWith(y)||i.start.startsWith(y)).map(i=>{
const bar=h('i',{title:`${i.start} to ${i.due}`,className:done(i)?'ok':late(i)?'bad':''}),from=pos(Date.parse(i.start<i.due?i.start:i.due));
bar.style.marginLeft=from+'%';bar.style.width=Math.max(1,pos(Date.parse(i.due||i.start)+864e5)-from)+'%';
return h('div',{className:'g'},open_(i),h('div',{className:'gantt'},bar));
}))));
},
Timeline:l=>{
const s=[...l].sort((a,b)=>(a.due||'9').localeCompare(b.due||'9')),months=[...new Set(s.map(i=>i.due.slice(0,7)))];
return h('div',{},months.map(m=>h('div',{className:'line'},h('h3',{},m||'No date'),s.filter(i=>i.due.slice(0,7)===m).map(i=>h('div',{className:'card'},open_(i),meta(i),tag(i.s))))));
},
Overview:(l,att)=>h('div',{className:'stats'},card('Progress by source',Object.values(SOURCES).map(([n])=>{const x=l.filter(i=>i.src===n);return meter(n,x.filter(i=>i.s==='Completed').length,x.length)})),card('Tasks by status',ST.map(s=>meter(s,l.filter(i=>i.s===s).length,l.length))),card('Logged hours',h('b',{},String(att.reduce((n,a)=>n+ +a.hours,0))))),
Workload:(l,att)=>h('div',{className:'stats'},me.users.filter(u=>me.user.role!=='student'||u.id===me.user.id).map(u=>{
const x=l.filter(i=>i.r.owner===u.id);
return card(u.name,h('b',{},`${x.filter(i=>!done(i)).length} open`),meter('Completed',x.filter(i=>i.s==='Completed').length,x.length),h('p',{},`${x.filter(late).length} overdue, ${x.filter(i=>!done(i)&&['High','Urgent'].includes(i.p)).length} high priority, ${att.filter(a=>a.owner===u.id).reduce((n,a)=>n+ +a.hours,0)} hours logged`),btn('Show tasks',()=>{hs.member=u.id;hs.mode='List';hub()}));
}))
};
const CHIPS={'Urgent and high':i=>['Urgent','High'].includes(i.p),'Active work':i=>i.s==='In Progress','Blocked or waiting':i=>['Blocked','Waiting'].includes(i.s),Overdue:late};
async function hub(){
const [all,att]=await Promise.all([items(),api('attendance')]);
const drawFilter=(k,opts,text)=>{const s=select(k,[['','All '+text],...opts],hs[k]);s.onchange=()=>{hs[k]=s.value;hub()};return s};
const list=all.filter(i=>(!hs.status||i.s===hs.status)&&(!hs.priority||i.p===hs.priority)&&(!hs.source||i.src===hs.source)&&(!hs.member||i.r.owner===hs.member)&&(!hs.chip||CHIPS[hs.chip](i))&&`${i.title} ${i.bucket} ${i.r.notes||''}`.toLowerCase().includes(hs.q.toLowerCase()));
const search=h('input',{type:'search',placeholder:'Search tasks',value:hs.q,onchange:e=>{hs.q=e.target.value;hub()}});
const capped=['List','Table','Gantt','Timeline'].includes(hs.mode)&&!hs.all&&list.length>50;
const bulk=select('bulk',[['','Set status of selected'],...ST.map(s=>[s,s])]);
const chosen=()=>all.filter(i=>hs.sel.has(i.id));
const each=async fn=>{for(const i of chosen())await fn(i);hs.sel.clear();await hub()};
bulk.onchange=run(()=>each(i=>setStatus(i,bulk.value)));
const stat=(t,v)=>h('div',{className:'card'},t,h('b',{},String(v)));
main.replaceChildren(
h('div',{className:'stats'},stat('Total tasks',all.length),stat('Awaiting review',all.filter(i=>i.s==='Under Review').length),stat('Completed',all.filter(i=>i.s==='Completed').length),stat('Overdue',all.filter(late).length)),
h('div',{className:'bar tabs'},Object.keys(VIEWS).map(v=>btn(v,()=>{hs.mode=v;hub()},v===hs.mode?'main':'')),btn('New task',()=>edit('tasks',{},true),'main')),
h('div',{className:'bar'},search,drawFilter('status',ST.map(s=>[s,s]),'statuses'),drawFilter('priority',['Low','Medium','High','Urgent'].map(s=>[s,s]),'priorities'),drawFilter('source',Object.values(SOURCES).map(([n])=>[n,n]),'sources'),me.user.role!=='student'?drawFilter('member',me.users.map(u=>[u.id,u.name]),'members'):null),
h('div',{className:'bar'},Object.keys(CHIPS).map(c=>btn(c,()=>{hs.chip=hs.chip===c?'':c;hub()},c===hs.chip?'main':''))),
hs.sel.size?h('div',{className:'bar card'},`${hs.sel.size} selected`,bulk,btn('Delete selected',async()=>{if(confirm('Delete the selected items?'))await each(i=>api(`${i.m}/${i.r.id}`,'DELETE'))}),btn('Clear',()=>{hs.sel.clear();hub()})):'',
list.length?VIEWS[hs.mode](capped?list.slice(0,50):list,att):h('p',{},'No tasks match these filters.'),
capped?btn(`Show all ${list.length}`,()=>{hs.all=true;hub()}):'');
}
function checklist(name,value,mine){
const store=h('input',{type:'hidden',name,value:value||''}),body=h('div');
const sync=()=>store.value=[...body.children].map(r=>[r.children[0].checked,r.children[1].value.trim()]).filter(x=>x[1]).map(([c,t])=>`[${c?'x':' '}] ${t}`).join('\n');
const add=(line='')=>body.append(h('div',{className:'sub'},h('input',{type:'checkbox',checked:line.startsWith('[x]'),onchange:sync,disabled:!mine}),h('input',{value:line.slice(4),placeholder:'Subtask',oninput:sync,disabled:!mine})));
(value||'').split('\n').filter(Boolean).forEach(add);
return h('div',{},'Subtasks',store,body,mine?btn('Add subtask',()=>add()):null);
}
function comments(m,r,mine){
const list=h('div'),draw=c=>list.replaceChildren(...(c||[]).map(x=>h('p',{},h('b',{},x.by+': '),x.text)));
const text=h('input',{placeholder:'Write a comment'});draw(r.comments);
return h('div',{},h('h4',{},'Comments'),list,mine?h('div',{className:'bar'},text,btn('Post comment',async()=>{const x=await api(`${m}/${r.id}/comments`,'POST',{text:text.value});r.comments=x.comments;draw(x.comments);text.value=''})):null);
}
