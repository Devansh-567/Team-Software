groups.Work.unshift('announcements');
const avatar=n=>{const a=h('span',{className:'avatar'},n.split(' ').map(w=>w[0]).slice(0,2).join(''));a.style.background=`hsl(${[...n].reduce((s,c)=>s+c.charCodeAt(0),0)%360} 55% 45%)`;return a};
const go=v=>async()=>{view=v;await render()};
const tile=(t,v,tone,target)=>h('button',{type:'button',className:'tile '+tone,onclick:run(go(target))},h('span',{},t),h('b',{},String(v)));
const empty=t=>h('p',{className:'empty'},t);
async function home(){
const lead=me.user.role!=='student';
const [all,att,leaves,news,feed]=await Promise.all([items(),api('attendance'),api('leaves'),api('announcements'),lead?api('x/activity'):[]]);
const mine=lead?all:all.filter(i=>i.r.owner===me.user.id),open=mine.filter(i=>!done(i)),review=all.filter(i=>i.s==='Under Review'),asks=leaves.filter(l=>!l.approval);
const decide=(m,r)=>lead?h('div',{className:'bar'},['approve','return'].map(d=>btn(d==='approve'?'Approve':'Send back',async()=>{await api(`${m}/${r.id}/review`,'POST',{decision:d});await render()},d==='approve'?'teal':''))):tag(r.approval||'Pending');
const line=(title,sub,end,who_)=>h('div',{className:'item'},avatar(who_),h('div',{},title,h('small',{},sub)),end);
const hour=new Date().getHours(),due=[...open].filter(i=>i.due).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,6);
main.replaceChildren(
h('section',{className:'hero'},h('h2',{},`Good ${hour<12?'morning':hour<17?'afternoon':'evening'}, ${me.user.name}`),h('p',{},lead?`${review.length+asks.length} requests are waiting for your decision.`:`You have ${open.length} open items and ${open.filter(late).length} overdue.`),h('div',{className:'bar'},btn('Quick log',quickLog),btn(lead?'Assign a task':'New task',()=>edit('tasks',{},true)),btn(lead?'Post announcement':'Request leave',()=>edit(lead?'announcements':'leaves',{date:today()},true)))),
h('div',{className:'stats tight'},tile('Open work',open.length,'blue','tasks'),tile('Overdue',open.filter(late).length,'red','tasks'),tile('Awaiting review',review.length,'violet','tasks'),tile('Hours this month',att.filter(a=>a.date.startsWith(today().slice(0,7))&&(lead||a.owner===me.user.id)).reduce((n,a)=>n+ +a.hours,0),'green','attendance')),
h('div',{className:'two'},
card(lead?'Approvals':'My requests and reviews',[...review.filter(i=>lead||i.r.owner===me.user.id).map(i=>line(open_(i),`${who(i.r.owner)}, ${i.src}`,lead?decide(i.m,i.r):tag(i.s),who(i.r.owner))),...(lead?asks:leaves.filter(l=>l.owner===me.user.id)).map(l=>line(h('b',{},l.title),`Leave ${l.from} ${l.to?'to '+l.to:''}`,decide('leaves',l),who(l.owner)))].slice(0,10)),
card('Coming up',due.length?due.map(i=>line(open_(i),(late(i)?'Overdue since ':'Due ')+i.due,tag(i.p),who(i.r.owner))):empty('Nothing with a due date.')),
card('Announcements',news.length?news.slice(-4).reverse().map(n=>h('div',{className:'news'},h('b',{},n.title),h('p',{},n.message))):empty('No announcements yet.')),
lead?card('Team today',me.users.map(u=>line(h('b',{},u.name),`${all.filter(i=>i.r.owner===u.id&&!done(i)).length} open, ${all.filter(i=>i.r.owner===u.id&&late(i)).length} overdue`,h('span',{className:'pill'},att.filter(a=>a.owner===u.id&&a.date===today()).reduce((n,a)=>n+ +a.hours,0)+'h'),u.name))):card('My week',heatmap(att.filter(a=>a.owner===me.user.id))),
lead?card('Recent activity',feed.length?feed.slice(0,8).map(f=>line(h('span',{},`${f.by} ${f.action} ${f.title}`),`${f.section}, ${new Date(f.at).toLocaleString()}`,'',f.by)):empty('Changes made by your team show up here.')):''));
}
async function adminPage(){
const d=await api('x/admin');
main.replaceChildren(h('div',{className:'stats'},stat('Accounts',d.users.length),stat('Active',d.users.filter(u=>u.active).length),stat('Projects',d.projects.length)),
h('h3',{},'Accounts'),table(['Name','Email','Role','State','Action'],d.users.map(u=>[u.name,u.email,u.role,tag(u.active?'Completed':'Pending'),u.id===me.user.id?'':btn(u.active?'Disable':'Enable',async()=>{await api('admin/users/'+u.id,'POST',{});await adminPage()})])),
h('h3',{},'Projects'),table(['Name','Members','Actions'],d.projects.map(p=>{const n=inp('text',p.name,{ariaLabel:'Project name'});return[n,p.count,h('div',{className:'bar'},btn('Rename',async()=>{await api('admin/projects/'+p.id,'POST',{name:n.value});await start()}),btn('Delete',async()=>{if(confirm(`Delete ${p.name}? Members lose access to its data.`)){await api('admin/projects/'+p.id,'POST',{remove:true});await start()}}))]})));
}
function account(){
main.replaceChildren(card('Profile and password',h('p',{},me.user.email),form(async d=>{await api('account','POST',d);await start();toast('Saved')},'Save',input('name','text',{value:me.user.name,required:true}),field('Current password',inp('password','',{name:'current'})),field('New password, optional',inp('password','',{name:'password'})))));
}
async function search(){
const all=await items(),box=inp('search','',{placeholder:'Search work, people and pages'}),out=h('div');
const pages=[['Home','home'],['Task Hub','tasks'],['Analytics','dashboard'],['Reports','reports'],...Object.entries(me.modules).map(([k,m])=>[m.label,k])];
const draw=()=>{const q=box.value.toLowerCase();out.replaceChildren(...[...all.filter(i=>q&&i.title.toLowerCase().includes(q)).map(i=>open_(i)),...pages.filter(p=>p[0].toLowerCase().includes(q)).map(([t,k])=>btn('Go to '+t,async()=>{dlg.close();await go(k)()},'link'))].slice(0,10).map(x=>h('div',{},x)))};
box.oninput=draw;draw();modal('Search',box,out);box.focus();
}
addEventListener('keydown',e=>{if(me&&(e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();search()}});
const ICON={Home:'⌂',Analytics:'▲',Reports:'▤','Task Hub':'✓',Announcements:'✦',Attendance:'◷',Workplan:'▦','My account':'◉',Administration:'⚙','Team and projects':'⚭'};
const basic=render;
render=async()=>{
main.classList.add('loading');
try{await basic()}finally{main.classList.remove('loading')}
const link=(k,t)=>btn(t,go(k),k===view?'on':'');
nav.querySelector('small').after(link('home','Home'));
nav.append(link('account','My account'),...(me.account==='admin'?[link('admin','Administration')]:[]));
for(const b of nav.querySelectorAll('button'))b.dataset.icon=ICON[b.textContent]||'•';
nav.querySelector('small').prepend(avatar(me.user.name));
head.querySelector('.bar').prepend(btn('Search',search));
document.querySelector('.dock')?.remove();
document.body.append(h('div',{className:'dock'},link('home','Home'),link('tasks','Tasks'),btn('Log',quickLog,'main'),link('reports','Reports'),btn('Menu',()=>document.body.classList.toggle('open'))));
nav.onclick=()=>document.body.classList.remove('open');
};
const signIn=auth;
auth=()=>{signIn();document.querySelector('.dock')?.remove()};
