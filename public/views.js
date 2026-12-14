const today=()=>new Date().toLocaleDateString('en-CA');
const shift=n=>new Date(Date.now()+n*864e5).toLocaleDateString('en-CA');
const openCard=(m,r)=>btn(r.title||`${r.hours}h`,()=>edit(m,r,me.user.role!=='student'||r.owner===me.user.id));
function kanban(m,rows,states){
return h('div',{className:'board'},states.map(s=>h('div',{className:'card'},h('h4',{},s),rows.filter(r=>r.status===s).map(r=>{
const mine=me.user.role!=='student'||r.owner===me.user.id;
const move=select('status',states,s);move.disabled=!mine;
move.onchange=run(async()=>{await api(`${m}/${r.id}`,'PUT',{...r,status:move.value});await render()});
return h('div',{className:'card'},openCard(m,r),h('div',{},who(r.owner)),move);
}))));
}
function calendar(m,rows,fields){
const key=fields.find(f=>f.t==='date').k,box=h('div');
const month=h('input',{type:'month',value:today().slice(0,7)});
const draw=()=>{
const [y,mo]=month.value.split('-').map(Number);if(!y)return;
const blank=(new Date(y,mo-1,1).getDay()+6)%7,days=new Date(y,mo,0).getDate();
box.replaceChildren(h('div',{className:'cal'},['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>h('b',{},d)),Array.from({length:blank},()=>h('span')),Array.from({length:days},(_,i)=>{
const d=`${month.value}-${String(i+1).padStart(2,'0')}`;
return h('div',{className:'card'},String(i+1),rows.filter(r=>r.from?r.from<=d&&(r.to||r.from)>=d:r[key]===d).map(r=>openCard(m,r)));
})));
};
month.onchange=draw;draw();
return h('div',{},month,box);
}
function gantt(m,rows){
const list=rows.filter(r=>r.start&&r.end&&r.end>=r.start);
if(!list.length)return h('p',{},'Add start and end dates to see the timeline.');
const t=d=>Date.parse(d),min=Math.min(...list.map(r=>t(r.start))),span=Math.max(...list.map(r=>t(r.end)))+864e5-min;
return h('div',{className:'card'},list.map(r=>{
const bar=h('i');bar.style.marginLeft=(t(r.start)-min)*100/span+'%';bar.style.width=(t(r.end)+864e5-t(r.start))*100/span+'%';
return h('div',{},openCard(m,r),` ${r.start} to ${r.end}`,h('div',{className:'gantt'},bar));
}));
}
function heatmap(att){
return h('div',{},h('h3',{},'Working hours, last 28 days'),h('div',{className:'cal'},Array.from({length:28},(_,i)=>{
const d=shift(i-27),n=att.filter(a=>a.date===d).reduce((s,a)=>s+ +a.hours,0);
return h('div',{className:'card'+(n>=8?' main':'')},d.slice(5),h('div',{},n+'h'));
})));
}
let timer,end=0;
function tools(){
const clock=h('b',{},'25:00');
const tick=()=>{const s=end?Math.max(0,Math.round((end-Date.now())/1000)):1500;clock.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;if(end&&!s){end=0;clearInterval(timer);alert('Focus session finished')}};
clearInterval(timer);if(end)timer=setInterval(tick,1000);tick();
const log=form(async d=>{
await api('attendance','POST',{date:today(),hours:d.hours});
await api('worklog','POST',{date:today(),title:d.title,hours:d.hours,status:'Completed'});
await render();
},'Log today',input('title','text',{required:true}),input('hours','number',{required:true,min:0,max:24,step:'any'}));
return h('div',{className:'stats'},h('div',{className:'card'},'Focus timer',clock,btn('Start or reset',()=>{end=end?0:Date.now()+15e5;clearInterval(timer);if(end)timer=setInterval(tick,1000);tick()})),h('div',{className:'card'},'Quick log',log));
}
async function report(){
const [tasks,work]=await Promise.all([api('tasks'),api('worklog')]);
const box=h('div'),period=select('period',[['7','Weekly report'],['30','Monthly report']]);
const draw=()=>{
const from=shift(1-period.value),done=work.filter(w=>w.date>=from&&w.date<=today()),open=tasks.filter(t=>!['Completed','Cancelled'].includes(t.status));
const block=(t,l)=>h('div',{className:'card'},h('h4',{},`${t} (${l.length})`),h('ul',{},l.map(x=>h('li',{},`${x.title} (${who(x.owner)})`))));
box.replaceChildren(h('div',{className:'stats'},block('Work logged',done),block('Pending tasks',open)));
};
period.onchange=draw;draw();
return h('div',{},h('div',{className:'bar'},period,btn('Print',()=>print())),box);
}
async function alerts(){
const [t,d]=await Promise.all([api('tasks'),api('deadlines')]);
const soon=[...t,...d].filter(x=>x.due&&x.due<=shift(3)&&!['Completed','Cancelled'].includes(x.status));
dlg.replaceChildren(h('h3',{},'Due soon and overdue'),h('ul',{},soon.length?soon.map(x=>h('li',{},`${x.title}, ${x.due}, ${who(x.owner)}`)):h('li',{},'Nothing due.')),btn('Close',()=>dlg.close()));
dlg.showModal();
}
function points(name,value,mine){
const store=h('textarea',{name,hidden:true,value:value||''}),body=h('div');
const sync=()=>store.value=[...body.children].map(r=>[...r.querySelectorAll('textarea')].map(i=>i.value.replace(/[|\n]/g,' ')).join('|')).join('\n');
const add=(v=[])=>body.append(h('div',{className:'point'},['Point discussed','Discussed by','Action plan','Remarks'].map((p,i)=>h('textarea',{placeholder:p,rows:2,value:v[i]||'',oninput:sync,disabled:!mine}))));
(value||'').split('\n').filter(Boolean).forEach(l=>add(l.split('|')));
return h('div',{},'Discussion points',store,body,mine?btn('Add point',()=>add()):null);
}
