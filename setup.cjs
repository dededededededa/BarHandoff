'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const dir=path.join(__dirname,'data'), name='local-codex-music';
async function extensions(op,args={}){
  const r=await fetch('http://127.0.0.1:28430/rpc/extensions_rpc',{method:'POST',redirect:'error',
    headers:{'content-type':'application/json'},body:JSON.stringify({op,args}),signal:AbortSignal.timeout(15000)});
  const result=await r.json();
  if(!r.ok)throw Error(String(result.error||r.status).slice(0,340));
  return result;
}
async function setup(){
  const state=await extensions('list');
  if(!state.appVersion.startsWith('1.9.'))throw Error('Check this version of AI DAW for extension compatibility first.');
  const prior=state.installed.find(p=>p.name===name);
  fs.mkdirSync(dir,{recursive:true});
  const keyFile=path.join(dir,'panel-key');
  if(!fs.existsSync(keyFile))fs.writeFileSync(keyFile,crypto.randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
  const key=fs.readFileSync(keyFile,'utf8').trim();
  if(!/^[0-9a-f]{64}$/.test(key))throw Error('Bad local pairing data');
  const client=require('./client-source.cjs')().replace('__INSTALL_KEY__',key);
  const version='1.0.'+parseInt(crypto.createHash('sha256').update(client).digest('hex').slice(0,7),16);
  const folder=path.join(dir,'package');
  fs.mkdirSync(folder,{recursive:true});
  const write=(file,obj)=>fs.writeFileSync(path.join(folder,file),JSON.stringify(obj,null,2));
  const title={zh:'Codex 编曲',en:'Codex Studio'};
  if(prior&&prior.version!==version){
    const orig=prior.source?.path;
    if(!orig||path.resolve(orig)!==folder)throw Error('An unrelated package uses this name');
  }
  write('package.json',{name,version,aidaw:{manifest:'./aidaw.json'},engines:{aidaw:'>=1.9.0 <2.0.0'}});
  write('aidaw.json',{apiVersion:1,id:name,title,description:{zh:'用已登录的 Codex 讨论或调整当前工程。'},client:'./client.js',
    capabilities:['ui'],panes:[{id:'codex-music',title,icon:'puzzle',order:5}]});
  fs.writeFileSync(path.join(folder,'client.js'),client);
  if(!prior||prior.version!==version)console.log(await extensions('install_local',{path:folder}));
  const out=await extensions('list');
  const installed=out.installed.find(x=>x.name===name);
  console.log(installed?.name,installed?.version,installed?.state,installed?.error,installed?.panes);
  if(installed?.state!=='loaded')throw Error('Extension failed to load');
}
setup().catch(e=>{console.error(e.message);process.exitCode=1});
