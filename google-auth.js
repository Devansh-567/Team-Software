import 'dotenv/config';
import http from 'http';
import crypto from 'crypto';
import {google} from 'googleapis';
const redirect='http://127.0.0.1:53682';
const auth=new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID,process.env.GOOGLE_CLIENT_SECRET,redirect);
const state=crypto.randomUUID();
const s=http.createServer(async(q,r)=>{
const u=new URL(q.url,redirect);
if(u.searchParams.get('state')!==state)return r.end();
const {tokens}=await auth.getToken(u.searchParams.get('code'));
console.log('GOOGLE_REFRESH_TOKEN='+tokens.refresh_token);
r.end('Done. Return to the terminal.');s.close();
}).listen(53682,'127.0.0.1',()=>console.log(auth.generateAuthUrl({access_type:'offline',prompt:'consent',state,scope:['https://www.googleapis.com/auth/drive.file']})));
