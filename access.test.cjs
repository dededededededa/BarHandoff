'use strict';
// Fake DAW, isolated preference and mock turn. Never change the installed setting.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {makeServer,HOST}=require('./bridge.cjs');
const {threadOptions}=require('./codex.cjs');

test('persistent access needs explicit opt-in and is reversible across requests, projects and restarts',async t=>{
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'daw-access-test-'));
  const calls=[];
  let server,key='f'.repeat(24);
  const connect=async()=>({snapshot:async()=>({key,score:{name:'simulated',transport:{tempo:88},totals:{tracks:0,notes:0}}})});
  const execute=async o=>{
    calls.push({...threadOptions({...o,writable:o.mode==='edit',tools:[]}),signal:o.signal});
    if(o.text==='wait')await new Promise(resolve=>o.signal.addEventListener('abort',resolve,{once:true}));
    return {text:'done',writes:0};
  };
  const boot=async()=>{
    if(server)await new Promise(r=>server.close(r));
    server=makeServer('test',{connect,execute,dataDir,saveReply:()=>{}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
  };
  t.after(()=>{
    server?.close();
    fs.rmSync(path.join(dataDir,'full-access.json'),{force:true});
    fs.rmdirSync(dataDir);
  });
  const post=(op,body={},code=200)=>new Promise((resolve,reject)=>{
    const req=http.request({host:'127.0.0.1',port:server.address().port,path:'/'+op,method:'POST',
      headers:{Host:HOST,Origin:'http://tauri.localhost','Content-Type':'application/json','X-Daw-Codex':'test'}},res=>{
        let raw='';res.on('data',c=>raw+=c);res.on('end',()=>{
          try{assert.equal(res.statusCode,code);resolve(JSON.parse(raw))}catch(e){reject(e)}
        });
      });
    req.on('error',reject);req.end(JSON.stringify({key,...body}));
  });
  await boot();
  const msg={mode:'edit',text:'test'};
  assert.equal((await post('state')).grantId,null);
  await post('access',{enabled:true},400);
  await post('send',{...msg,grantId:'forged'},409);
  const {grantId}=await post('access',{enabled:true,confirmed:true});
  assert.ok(grantId);
  for(let i=0;i<2;i++){
    assert.equal((await post('send',{...msg,grantId})).approval,undefined);
    assert.equal(calls.at(-1).sandbox,'danger-full-access');
  }
  key='b'.repeat(24);
  await boot();
  assert.equal((await post('state')).grantId,grantId);
  await post('send',{...msg,mode:'read',grantId},409);
  await post('send',msg);
  assert.equal(calls.at(-1).sandbox,'read-only');
  await post('send',{...msg,grantId,text:'wait'});
  assert.equal(calls.at(-1).sandbox,'danger-full-access');
  await post('access',{enabled:false});
  assert.equal(calls.at(-1).signal.aborted,true);
  await boot();
  assert.equal((await post('state')).grantId,null);
  await post('send',{...msg,grantId},409);
  const fresh=await post('access',{enabled:true,confirmed:true});
  assert.notEqual(fresh.grantId,grantId);
  await post('send',{...msg,grantId},409);
  await post('access',{enabled:false});
  const once=await post('send',{...msg,fullOnce:true});
  assert.ok(once.approval);
  await post('approval',{id:once.approval.id,allow:false});
  assert.equal(calls.length,4);
});
