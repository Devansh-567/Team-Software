const T={tasks:'Porosimeter data analysis|Waveguide crystal analysis|Revise fuel cell paper',worklog:'Imaged junction samples|Coated PMMA on wafer|COMSOL results check',attendance:'',workplan:'Photodetector fabrication|Optical waveguiding|Simulation study',publications:'Photoresponse of a single crystal|Hybrid electrocatalyst study|Oxygen sensing composite',presentations:'Workplan presentation|Crystal waveguides|Progress talk',conferences:'Optics and photonics meet|COMSOL workshop|Students conference',deadlines:'Proposal submission|Poster preparation|Second milestone',committee:'DAC 1|DAC 2|DAC 3',meetings:'Group discussion|Instrument queries|Planning review',coursework:'Research methodology|Numerical methods|Surface techniques',fellowships:'Doctoral fellowship|Travel grant|Research award',skills:'Raman spectrometer|Confocal microscope|Optical simulation',collaboration:'Progress review|Thesis outline|Data sharing',leaves:'Casual leave|Conference travel|Public holiday',resources:'Silicon wafers|Gold etchant|Objective lens',directory:'Photonics faculty|Optics supplier|Partner lab',literature:'Sensor paper revision|Ultrafast spectroscopy|Crystal review',travel:'Student visa|Health insurance|Outbound flight',quizzes:'Fitting quiz|Probability quiz|Methods quiz',profile:'Demo Student'};
const day=n=>new Date(Date.now()+n*864e5).toLocaleDateString('en-CA');
export default async function seed(db,M,owner){
for(const [m,d] of Object.entries(M)){
if((await db.load(m)).length)continue;
const titles=m==='attendance'?Array(20).fill(''):(T[m]||d.label).split('|');
await db.update(m,l=>titles.forEach((title,i)=>{
const x={id:`demo-${m}-${i}`,owner,project:'demo',files:[],updated:new Date().toISOString()};
for(const f of d.fields){
const [,k,,type,o]=f.match(/^(\w+)(\*)?(?::(\w+))?(?:=(.*))?$/),opts=o?.split('|');
x[k]=k==='title'?title:type==='hidden'?'':k==='subtasks'?'[x] Plan the work\n[ ] Collect data':k==='bucket'?['Experiment','Review','Writing'][i%3]:opts?(i===0&&opts.includes('Completed')?'Completed':opts[i%opts.length]):type==='date'?day(m==='attendance'?-i:['due','deadline','end','to'].includes(k)?i*6+2:m==='leaves'?i*6:-i*9):type==='number'?(k==='hours'?8+i%3:k==='year'?+day(0).slice(0,4):i+3):type==='url'?'https://example.com':type==='email'?'contact@example.com':type==='rows'?'Sample preparation|Supervisor|Repeat the measurement|Due next week':`Sample ${k.replace(/_/g,' ')}`;
}
if(m==='workplan'){const n=i*3+1;Object.assign(x,{kind:'Package',parent:'',sr_no:i+1,months:[n,n+1,n+2].join()});l.push({...x,id:x.id+'a',kind:'Activity',parent:x.id,title:title+' trials'})}
if(m==='tasks'){x.assignedBy='test-admin';if(i===1)x.status='Under Review'}
l.push(x);
}));
}
}
