import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import limit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import mailer from 'nodemailer';
import crypto from 'crypto';
import fs from 'fs';
import * as db from './drive.js';
import seed from './seed.js';
const e=process.env;
const prod=e.NODE_ENV==='production';
if(prod){for(const k of ['APP_URL','JWT_SECRET','ADMIN_EMAIL','GOOGLE_REFRESH_TOKEN','SMTP_HOST','SMTP_FROM'])if(!e[k])throw new Error('Missing '+k)}
e.APP_NAME||='Research Tracker';e.APP_URL||='http://localhost:3000';e.ADMIN_EMAIL||='';e.REMIND_DAYS||=3;e.MAX_UPLOAD_MB||=25;e.SMTP_PORT||=587;
e.JWT_SECRET||=crypto.randomBytes(32).toString('hex');
const STUDENT={id:'test-student',email:'student@app'};
const TEST={id:'test-admin',email:'admin@app',password:'Password@123'};
if(e.JWT_SECRET.length<32)throw new Error('JWT_SECRET too short');
const M=JSON.parse(fs.readFileSync(new URL('./modules.json',import.meta.url)));
const https=e.APP_URL.startsWith('https');
const smtp=mailer.createTransport(!e.SMTP_HOST?{jsonTransport:true}:{host:e.SMTP_HOST,port:+e.SMTP_PORT,secure:+e.SMTP_PORT===465,requireTLS:+e.SMTP_PORT!==465,auth:e.SMTP_USER?{user:e.SMTP_USER,pass:e.SMTP_PASS}:undefined});
const mail=async(to,subject,text)=>{
if(to===TEST.email||to===STUDENT.email)return;
if(!e.SMTP_HOST)return console.log(`MAIL to ${to}: ${subject}\n${text}`);
await smtp.sendMail({from:e.SMTP_FROM,to,subject:`${e.APP_NAME}: ${subject}`,text});
};
const notify=(...a)=>mail(...a).catch(x=>console.error(x.message));
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const fail=(s,m)=>{throw Object.assign(new Error(m),{status:s})};
const pub=({id,name,email,role,active})=>({id,name,email,role,active});
const mailOk=s=>typeof s==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
async function sendLink(email,role,subject){
const token=crypto.randomBytes(32).toString('hex');
await db.update('users',u=>{
let x=u.find(v=>v.email===email);
if(!x)u.push(x={id:crypto.randomUUID(),email,role,name:email.split('@')[0],active:false,v:0});
Object.assign(x,{token:hash(token),exp:Date.now()+864e5*2});
});
notify(
    email,
    subject,
    `Open this link within 48 hours to set your password:\n${e.APP_URL}/#token=${token}`
);
}
const app=express();
app.set('trust proxy',1);
app.use(helmet({contentSecurityPolicy:{directives:{upgradeInsecureRequests:https?[]:null}}}));
app.use(express.static('public'));
app.use('/api',limit({windowMs:6e4,limit:3000,message:{error:'Too many requests, wait a minute'}}),express.json({limit:'200kb'}),(q,r,n)=>{
if(q.method!=='GET'&&q.get('x-app')!=='1')fail(403,'Request blocked');n();
});
const strict=limit({windowMs:9e5,limit:20});
const session=(r,u)=>r.cookie('s',jwt.sign({id:u.id,v:u.v},e.JWT_SECRET,{expiresIn:'8h'}),{httpOnly:true,sameSite:'strict',secure:https,maxAge:288e5}).json(pub(u));
const dummy=bcrypt.hashSync(crypto.randomUUID(),12);
app.post('/api/login',strict,async(q,r)=>{
const u=(await db.load('users')).find(x=>x.email===String(q.body.email).toLowerCase());
const ok=await bcrypt.compare(String(q.body.password),u?.password||dummy);
if(!ok||!u?.active)fail(401,'Wrong email or password');
session(r,u);
});
app.post('/api/password',strict,async(q,r)=>{
const {token,password,name}=q.body;
if(typeof password!=='string'||password.length<10||Buffer.byteLength(password)>72)fail(400,'Use 10 to 72 characters');
const pw=await bcrypt.hash(password,12),t=hash(String(token));
const u=await db.update('users',l=>{
const x=l.find(v=>v.token===t&&v.exp>Date.now());
if(!x)fail(400,'Link expired or already used');
Object.assign(x,{password:pw,active:true,v:x.v+1,token:null,name:String(name||x.name).slice(0,80)});return x;
});
session(r,u);
});
app.post('/api/forgot',strict,async(q,r)=>{
const u=(await db.load('users')).find(x=>x.email===String(q.body.email).toLowerCase());
if(u?.active)sendLink(u.email,u.role,'Reset your password').catch(x=>console.error(x.message));
r.json({});
});
app.use('/api',async(q,r,n)=>{
let t;
try{t=jwt.verify(q.headers.cookie?.match(/(?:^|; )s=([^;]+)/)?.[1],e.JWT_SECRET,{algorithms:['HS256']})}catch{fail(401,'Please sign in')}
q.user=(await db.load('users')).find(u=>u.id===t.id&&u.v===t.v&&u.active);
if(!q.user)fail(401,'Please sign in');
q.account=q.user.role;
q.mine=(await db.load('projects')).filter(p=>q.account==='admin'||p.members[q.user.id]);
const want=q.headers.cookie?.match(/(?:^|; )p=([^;]+)/)?.[1];
q.project=q.mine.find(p=>p.id===want)||q.mine[0];
q.user={...q.user,role:q.account==='admin'?'admin':q.project?.members[q.user.id]||'student'};n();
});
const head=q=>{if(q.user.role==='student')fail(403,'Only the head can do this')};
app.post('/api/logout',(q,r)=>r.clearCookie('s').json({}));
const members=async q=>(await db.load('users')).filter(u=>q.project?.members[u.id]);
app.get('/api/me',async(q,r)=>r.json({app:e.APP_NAME,account:q.account,user:pub(q.user),modules:M,projects:q.mine.map(({id,name})=>({id,name})),project:q.project?.id,users:(await members(q)).map(u=>({...pub(u),role:q.project.members[u.id]}))}));
app.post('/api/projects',async(q,r)=>{
if(q.account==='student')fail(403,'Only a head can create projects');
const name=String(q.body.name||'').trim().slice(0,100);if(!name)fail(400,'Enter a project name');
const p={id:crypto.randomUUID(),name,members:{[q.user.id]:'head'}};
await db.update('projects',l=>l.push(p));r.json(p);
});
app.post('/api/invite',async(q,r)=>{
head(q);if(!q.project)fail(400,'Create a project first');
const email=String(q.body.email).toLowerCase(),role=q.body.role==='head'?'head':'student';
let u=(await db.load('users')).find(x=>x.email===email);
if(!u&&!mailOk(email))fail(400,'Enter a valid email');
if(!u?.password){await sendLink(email,role,`You are invited to ${q.project.name}`);u=(await db.load('users')).find(x=>x.email===email)}
else notify(email,'Added to a project',`You are now a ${role} in ${q.project.name}.\n${e.APP_URL}`);
await db.update('projects',l=>{l.find(p=>p.id===q.project.id).members[u.id]=role});r.json({});
});
app.post('/api/users/:id/remove',async(q,r)=>{
head(q);if(q.params.id===q.user.id)fail(400,'You cannot remove yourself');
await db.update('projects',l=>{delete l.find(p=>p.id===q.project.id).members[q.params.id]});r.json({});
});
const mod=q=>!q.project?fail(400,'Create a project first'):Object.hasOwn(M,q.params.m)?(M[q.params.m].lead&&q.method!=='GET'&&q.user.role==='student'?fail(403,'Only the head can change this'):M[q.params.m]):fail(404,'Unknown section');
const own=(q,x)=>x&&x.project===q.project.id&&(q.user.role!=='student'||x.owner===q.user.id)?x:fail(404,'Not found or not yours');
function clean(def,body){
const o={};
for(const f of def.fields){
const [, key,req,type,opts]=f.match(/^(\w+)(\*)?(?::(\w+))?(?:=(.*))?$/);
let v=String(body[key]??'').trim().slice(0,type==='rows'?20000:type==='area'?5000:300);
if(req&&!v)fail(400,key+' is required');
if(v&&((opts&&!opts.split('|').includes(v))||(type==='number'&&!Number.isFinite(+v))||(type==='date'&&!/^\d{4}-\d\d-\d\d$/.test(v))||(type==='url'&&!/^https?:\/\//i.test(v))||(type==='email'&&!mailOk(v))))fail(400,'Invalid '+key);
o[key]=v;
}
return o;
}
app.get('/api/:m',async(q,r)=>{const d=mod(q);r.json((await db.load(q.params.m)).filter(x=>x.project===q.project.id&&(d.shared||q.user.role!=='student'||x.owner===q.user.id)))});
async function save(q,r){
const data=clean(mod(q),q.body);
const users=await db.load('users');
const to=q.user.role!=='student'&&users.find(u=>u.id===q.body.owner&&u.active&&q.project.members[u.id]);
const row=await db.update(q.params.m,l=>{
let x;
if(q.params.id)x=own(q,l.find(v=>v.id===q.params.id));
else l.push(x={id:crypto.randomUUID(),owner:q.user.id,project:q.project.id,files:[]});
const was=x.owner,student=q.user.role==='student';
if(student&&x.assignedBy&&data.status!==x.status&&['Completed','Published','Accepted'].includes(data.status))fail(403,'Submit this for review. The head approves completion.');
if(student)delete x.approval;
Object.assign(x,data,{owner:to?to.id:x.owner,updated:new Date().toISOString()});
x.assigned=x.owner!==q.user.id&&(!q.params.id||was!==x.owner);
if(x.assigned)x.assignedBy=q.user.id;
return x;
});
await log(q,q.params.id?'updated':'added',row);
if(q.params.m==='announcements'&&!q.params.id)for(const u of await members(q))if(u.active&&u.id!==q.user.id)notify(u.email,row.title,`${row.message}\n${e.APP_URL}`);
if(row.assigned)notify(to.email,'New item assigned',`${q.user.name} assigned you "${row.title||row.date}" in ${M[q.params.m].label}.\n${e.APP_URL}`);
r.json(row);
}
const log=(q,action,x)=>db.update('activity',l=>{l.unshift({project:q.project.id,by:q.user.name,action,section:M[q.params.m].label,title:x.title||x.date||'',at:new Date().toISOString()});l.length=Math.min(l.length,500)});
app.get('/api/x/activity',async(q,r)=>{head(q);r.json((await db.load('activity')).filter(x=>x.project===q.project?.id).slice(0,30))});
app.post('/api/account',strict,async(q,r)=>{
const {name,current,password}=q.body;let pw;
if(password){
if(q.user.id===TEST.id||q.user.id===STUDENT.id)fail(400,'Test account passwords are fixed');
if(typeof password!=='string'||password.length<10||Buffer.byteLength(password)>72)fail(400,'Use 10 to 72 characters');
if(!await bcrypt.compare(String(current),q.user.password||(await db.load('users')).find(u=>u.id===q.user.id).password))fail(400,'Current password is wrong');
pw=await bcrypt.hash(password,12);
}
const u=await db.update('users',l=>{const x=l.find(v=>v.id===q.user.id);x.name=String(name||x.name).trim().slice(0,80);if(pw){x.password=pw;x.v++}return x});
session(r,u);
});
const admin_=q=>{if(q.account!=='admin')fail(403,'Administrator only')};
app.get('/api/x/admin',async(q,r)=>{admin_(q);r.json({users:(await db.load('users')).map(pub),projects:(await db.load('projects')).map(p=>({id:p.id,name:p.name,count:Object.keys(p.members).length}))})});
app.post('/api/admin/users/:id',async(q,r)=>{admin_(q);
if(q.params.id===q.user.id)fail(400,'You cannot disable yourself');
await db.update('users',l=>{const x=l.find(u=>u.id===q.params.id&&u.password);if(!x)fail(400,'This invitation is still pending');x.active=!x.active;x.v++;x.token=null});r.json({});
});
app.post('/api/admin/projects/:id',async(q,r)=>{admin_(q);
await db.update('projects',l=>{const i=l.findIndex(p=>p.id===q.params.id);if(i<0)fail(404,'No project');const name=String(q.body.name||'').trim().slice(0,100);if(q.body.remove)l.splice(i,1);else if(name)l[i].name=name});r.json({});
});
app.post('/api/:m/:id/review',async(q,r)=>{
head(q);mod(q);const ok=q.body.decision==='approve',m=q.params.m;
const x=await db.update(m,l=>{const v=own(q,l.find(y=>y.id===q.params.id));
if(m==='leaves')v.approval=ok?'Approved':'Declined';
else Object.assign(v,{status:ok?(m==='publications'?'Published':'Completed'):(m==='publications'?'Revision':m==='workplan'?'In Progress':'In Progress'),stage:ok?'Completed':'In Progress',updated:new Date().toISOString()});
(v.comments||=[]).push({by:q.user.name,text:(ok?'Approved. ':'Sent back. ')+String(q.body.note||'').slice(0,500),at:new Date().toISOString()});return v});
await log(q,ok?'approved':'sent back',x);
const u=(await db.load('users')).find(v=>v.id===x.owner&&v.active);
if(u)notify(u.email,ok?'Approved':'Changes requested',`${x.title}\n${q.body.note||''}\n${e.APP_URL}`);
r.json(x);
});
app.post('/api/:m',save);
app.put('/api/:m/:id',save);
app.delete('/api/:m/:id',async(q,r)=>{
mod(q);
const x=await db.update(q.params.m,l=>{const i=l.findIndex(v=>v.id===q.params.id);own(q,l[i]);if(q.user.role==='student'&&l[i].assignedBy)fail(403,'Only the head can delete assigned work');return l.splice(i,1)[0]});
await log(q,'deleted',x);
await Promise.all(x.files.map(f=>db.trash(f.id)));r.json({});
});
app.post('/api/:m/:id/comments',async(q,r)=>{
mod(q);const text=String(q.body.text||'').trim().slice(0,1000);if(!text)fail(400,'Write a comment');
const x=await db.update(q.params.m,l=>{const v=own(q,l.find(y=>y.id===q.params.id));(v.comments||=[]).push({by:q.user.name,text,at:new Date().toISOString()});return v});
const u=(await db.load('users')).find(v=>v.id===x.owner&&v.active);
if(u&&u.id!==q.user.id)notify(u.email,'New comment',`${q.user.name} on "${x.title}": ${text}\n${e.APP_URL}`);
r.json(x);
});
const upload=multer({limits:{fileSize:e.MAX_UPLOAD_MB*1048576,files:1},defParamCharset:'utf8'}).single('file');
app.post('/api/:m/:id/files',upload,async(q,r)=>{
mod(q);own(q,(await db.load(q.params.m)).find(v=>v.id===q.params.id));
if(!q.file)fail(400,'Choose a file');
const id=await db.putFile(q.file);
await db.update(q.params.m,l=>own(q,l.find(v=>v.id===q.params.id)).files.push({id,name:q.file.originalname}));
r.json({});
});
app.get('/api/:m/:id/files/:f',async(q,r)=>{
const d=mod(q),x=(await db.load(q.params.m)).find(v=>v.id===q.params.id);
if(!d.shared||x?.project!==q.project.id)own(q,x);
const f=x?.files.find(v=>v.id===q.params.f)||fail(404,'No file');
const s=await db.getFile(f.id);r.attachment(f.name);s.on('error',()=>r.destroy()).pipe(r);
});
app.use((x,q,r,n)=>{const s=x.status||(x.code==='LIMIT_FILE_SIZE'?413:500);if(s===500)console.error(x);r.status(s).json({error:s===500?'Something went wrong':x.message})});
async function remind(){
const users=await db.load('users'),today=new Date().toISOString().slice(0,10),end=new Date(Date.now()+864e5*e.REMIND_DAYS).toISOString().slice(0,10);
for(const m of ['tasks','deadlines'])for(const x of await db.load(m)){
const u=users.find(v=>v.id===x.owner&&v.active);
if(!u||!x.due||x.due>end||['Completed','Cancelled'].includes(x.status)||x.reminded===today)continue;
await mail(u.email,'Deadline reminder',`"${x.title}" is due ${x.due}.\n${e.APP_URL}`);
await db.update(m,l=>{const y=l.find(v=>v.id===x.id);if(y)y.reminded=today});
}
}
await db.init();
const admin=e.ADMIN_EMAIL.toLowerCase();
const testHash=await bcrypt.hash(TEST.password,12);
await db.update('users',l=>{
const i=l.findIndex(u=>u.id===TEST.id);if(i>=0)l.splice(i,1);
if(!prod)l.push({id:TEST.id,email:TEST.email,password:testHash,name:'Super Admin',role:'admin',active:true,v:0});
});
if(!prod){
await db.update('users',l=>{const i=l.findIndex(u=>u.id===STUDENT.id);if(i>=0)l.splice(i,1);l.push({...STUDENT,password:testHash,name:'Demo Student',role:'student',active:true,v:0})});
await db.update('projects',l=>{if(!l.some(p=>p.id==='demo'))l.push({id:'demo',name:'Demo research project',members:{[TEST.id]:'head',[STUDENT.id]:'student'}})});
await seed(db,M,STUDENT.id);
}else {
    await db.update('users',l=>{
        const accounts = [
            {
                ...TEST,
                password: testHash,
                name: 'Super Admin',
                role: 'admin',
                active: true,
                v: 0
            },
            {
                ...STUDENT,
                password: testHash,
                name: 'Demo Student',
                role: 'student',
                active: true,
                v: 0
            }
        ];

        for (const account of accounts) {
            const existing = l.find(u => u.id === account.id);

            if (existing) {
                Object.assign(existing, account);
            } else {
                l.push(account);
            }
        }
    });
}
if(admin&&!(await db.load('users')).some(u=>u.password&&u.id!==TEST.id&&u.id!==STUDENT.id))await sendLink(admin,'head','Set up your head account');
const tick=()=>remind().catch(x=>console.error(x.message));
setInterval(tick,36e5);tick();
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});
