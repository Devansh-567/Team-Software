import {google} from 'googleapis';
import {Readable} from 'stream';
import fs from 'fs';
import crypto from 'crypto';
const local=!process.env.GOOGLE_REFRESH_TOKEN;
const path=n=>'data/'+n;
const e=process.env;
const auth=new google.auth.OAuth2(e.GOOGLE_CLIENT_ID,e.GOOGLE_CLIENT_SECRET);
auth.setCredentials({refresh_token:e.GOOGLE_REFRESH_TOKEN});
const api=google.drive({version:'v3',auth});
const cache=new Map(),queue=new Map(),ids=new Map();
let root;
const esc=s=>s.replace(/\\/g,'\\\\').replace(/'/g,"\\'");
const find=async q=>(await api.files.list({q:q+' and trashed=false',fields:'files(id)'})).data.files[0]?.id;
export async function init(){
if(local){fs.mkdirSync('data',{recursive:true});return console.log('Test mode: saving to ./data, not Google Drive')}
const name=e.DRIVE_FOLDER,mimeType='application/vnd.google-apps.folder';
root=await find(`name='${esc(name)}' and mimeType='${mimeType}'`)||(await api.files.create({requestBody:{name,mimeType},fields:'id'})).data.id;
}
export async function load(n){
if(!cache.has(n)&&local)cache.set(n,fs.existsSync(path(n+'.json'))?JSON.parse(fs.readFileSync(path(n+'.json'))):[]);
if(!cache.has(n)){
const id=await find(`name='${n}.json' and '${root}' in parents`);
let rows=[];
if(id){ids.set(n,id);rows=JSON.parse((await api.files.get({fileId:id,alt:'media'},{responseType:'text'})).data);}
if(!cache.has(n))cache.set(n,rows);
}
return cache.get(n);
}
export function update(n,fn){
const run=(queue.get(n)||Promise.resolve()).then(async()=>{
const rows=structuredClone(await load(n)),out=fn(rows);
const media={mimeType:'application/json',body:JSON.stringify(rows)};
if(local)fs.writeFileSync(path(n+'.json'),media.body);
else if(ids.has(n))await api.files.update({fileId:ids.get(n),media});
else ids.set(n,(await api.files.create({requestBody:{name:n+'.json',parents:[root]},media,fields:'id'})).data.id);
cache.set(n,rows);return out;
});
queue.set(n,run.catch(()=>{}));
return run;
}
export const putFile=async f=>{
if(local){const id=crypto.randomUUID();fs.writeFileSync(path(id),f.buffer);return id}
return (await api.files.create({requestBody:{name:f.originalname,parents:[root]},media:{mimeType:f.mimetype,body:Readable.from(f.buffer)},fields:'id'})).data.id};
export const getFile=async id=>local?fs.createReadStream(path(id)):(await api.files.get({fileId:id,alt:'media'},{responseType:'stream'})).data;
export const trash=async id=>local?fs.rmSync(path(id),{force:true}):api.files.update({fileId:id,requestBody:{trashed:true}});
