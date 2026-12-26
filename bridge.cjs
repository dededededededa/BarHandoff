'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {Daw}=require('./workstation.cjs');
const {turn,loadCatalog,selectionFor}=require('./codex.cjs');
const {Library,receive,MAX,downloadPolicy,quota}=require('./media.cjs');
const {processReference,validateInput,stage,upload,cleanup}=require('./references.cjs');
const {randomUUID,createHash}=require('node:crypto');
const PORT=50796;
const HOST='127.0.0.1:'+PORT;
const ORIGINS=new Set(['http://tauri.localhost','https://tauri.localhost','http://127.0.0.1:28430','http://localhost:28430']);
const DIR=path.join(__dirname,'sessions');
const SECRET_FILE=path.join(__dirname,'data','panel-key');
const APP='codex-for-ai-daw/1';
const eventText=e=>String(e.message||'连接异常').replace(/https?:\/\/\S+/g,'[服务]').slice(0,240);
function pathFor(key){if(!/^[a-f0-9]{24}$/.test(key))throw Error('无效的工程标识');return path.join(DIR,key+'.json')}
function history(key){
  const file=pathFor(key);
  if(!fs.existsSync(file))return [];
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!Array.isArray(data))throw Error('对话记录无法读取');
  return data;
}
function persist(key,items){
  fs.mkdirSync(DIR,{recursive:true});
  const dest=pathFor(key);
  fs.writeFileSync(dest+'.new',JSON.stringify(items.slice(-100)),{mode:0o600});
  fs.renameSync(dest+'.new',dest);
}
function trusted(req,secret){
  return req.headers.host===HOST&&ORIGINS.has(req.headers.origin)&&req.headers['x-daw-codex']===secret;
}
function makeServer(secret,{dataDir=path.join(__dirname,'data'),mediaBase,execute=turn,connect=()=>new Daw().start(),saveReply=persist}={}){
  // The preference belongs to this local installation. Never infer a grant from
  // messages, old chat metadata, the model, or a project file.
  const grantFile=path.join(dataDir,'full-access.json');
  let grantId=null;
  try{
    const saved=JSON.parse(fs.readFileSync(grantFile,'utf8'));
    if(saved.enabled===true&&typeof saved.id==='string'&&/^[a-f0-9-]{36}$/.test(saved.id))grantId=saved.id;
  }catch{/* Missing or unreadable preference starts without full access. */}
  function setFullAccess(enabled){
    const id=enabled?randomUUID():null;
    fs.writeFileSync(grantFile+'.new',JSON.stringify({enabled,id}),{mode:0o600});
    fs.renameSync(grantFile+'.new',grantFile);
    grantId=id;
    if(!enabled&&active?.message.persistentFull){
      active.confirmation?.resolve(false);
      active.controller.abort();
    }
  }
  let link=null,pending=null,checked=0,cache=null,active=null,warning='',ready=null,opening=false;
  let catalog=null,loading=null,loadedAt=0;
  async function models(refresh=false){
    if(loading)return loading;
    if(catalog&&!refresh&&Date.now()-loadedAt<15*60000)return catalog;
    loading=loadCatalog().then(list=>{
      catalog=list;loadedAt=Date.now();return list;
    }).finally(()=>{loading=null});
    return loading;
  }
  async function live(now=false){
    if(!now&&cache&&Date.now()-checked<2200)return cache;
    if(pending)return pending;
    pending=(async()=>{
      try{
        link??=await connect();
        cache=await link.snapshot();checked=Date.now();
        return cache;
      }catch(e){link=null;cache=null;throw Error('未能连接 AI DAW，请检查「设置 → AI / MCP」中的本机服务。')}
      finally{pending=null}
    })();
    return pending;
  }
  function view(snap){
    const p=snap.score;
    const job=active&&active.key===snap.key?active:null;
    const data=history(snap.key);
    if(job)data.push(job.message,{role:'assistant',text:job.answer,busy:true,status:job.status,writes:job.writes,...job.used});
    return {app:APP,key:snap.key,score:{name:p.name,tempo:p.transport.tempo,tracks:p.totals.tracks,
      notes:p.totals.notes,bars:p.transport.length_beats,dirty:snap.dirty},
      canReplay:true,replay:ready?{id:ready.id,title:ready.title}:null,
      grantId,busy:!!active||opening,other:!!active&&!job,approval:job?.confirmation?.info,fullPending:!!job?.message.fullOnce,messages:data.slice(-58),warning};
  }
  function errorResult(job,err){
    return {role:'assistant',text:job.answer,warning:eventText(err),writes:err.writes||job.writes};
  }
  function send(snap,text,mode,selection,general,downloadsPolicy,fullOnce,batch,persistentFull,reference,autoContinue=true){
    if(active||opening)throw Error('已有一条消息正在处理');
    const key=snap.key,prior=history(key);
    const job={key,answer:'',status:'正在连接',writes:0,controller:new AbortController(),used:reference?{reference:true}:undefined,
      message:{role:'user',text,mode,general,downloadsPolicy,fullOnce,persistentFull}};
    active=job;warning='';
    let at=prior.findLastIndex(m=>m.role==='divider');
    const context=prior.slice(at+1).filter(m=>m.text&&!m.warning);
    const approve=async info=>{
        if(job!==active||job.confirmation||info.detail.length>16000||job.controller.signal.aborted)return false;
        let expiry;
        const approved=await new Promise(resolve=>{
          job.status='等待你确认';
          job.confirmation={info:{...info,id:randomUUID()},resolve};
          expiry=setTimeout(()=>{job.confirmation=null;resolve(false)},180000);
        });
        clearTimeout(expiry);
        return approved&&job===active&&!job.controller.signal.aborted;
    };
    const start=async()=>{
      if(reference)return processReference({...reference,lib:new Library(key,mediaBase),daw:link,snapshot:snap,approve,signal:job.controller.signal,
        report:(status,n)=>{job.status=status;if(n){job.writes=n;checked=0}},delta:t=>job.answer=t});
      if(fullOnce){
        const granted=await approve({type:'使用完全访问',cwd:'仅本条消息 · 当前 Windows 用户权限',detail:
          '可访问工作区外的文件、运行命令和联网。操作可能修改或删除文件，素材下载设置不能限制系统命令。只对可信任务允许。\n\n'+text});
        if(!granted)throw Error('已取消完全访问，本次任务未执行。');
      }
      return execute({daw:link,snapshot:snap,text,prior:context,mode,selection,general,fullOnce,persistentFull,downloadsPolicy,batch,autoContinue,approve,signal:job.controller.signal,
      report:(status,n)=>{job.status=status;if(n){job.writes=n;checked=0}},
      delta:text=>job.answer=text,model:(model,effort)=>{job.used={model,effort}}});
    };
    start()
      .then(r=>{
        if(r.replay)ready={...r.replay,id:randomUUID()};
        return {role:'assistant',text:r.text,writes:r.writes,recovery:r.recovery||'',warning:r.stale?r.reason||'工程发生变化，已暂停冲突操作。':''};
      },
        err=>errorResult(job,err))
      .then(reply=>saveReply(key,[...prior,job.message,{...reply,...job.used}]))
      .catch(()=>{warning='无法保存本地对话。请检查工作目录的写入权限。'})
      .finally(()=>{job.confirmation?.resolve(false);active=null;checked=0});
  }
  return http.createServer(async(req,res)=>{
    const json=(status,o)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(o))};
    if(req.headers.host!==HOST)return json(403,{});
    if(req.method==='GET'&&req.url==='/ping')return json(200,{app:APP,version:8});
    if(!ORIGINS.has(req.headers.origin))return json(403,{});
    res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
    res.setHeader('Vary','Origin');
    if(req.method==='OPTIONS'){
      res.writeHead(204,{'Access-Control-Allow-Headers':'Content-Type,X-Daw-Codex',
        'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Private-Network':'true','Access-Control-Max-Age':'600'});
      return res.end();
    }
    if(!trusted(req,secret)||req.method!=='POST')return json(403,{});
    try{
      if(req.url.startsWith('/reference?')&&req.headers['content-type']==='application/octet-stream'){
        const {key,title,mode,action,keepVocal,bpm}=Object.fromEntries(new URL(req.url,'http://'+HOST).searchParams);
        const input={title,mode,action,keepVocal:['true','false'].includes(keepVocal)?keepVocal==='true':null,bpm:bpm?Number(bpm):null};
        try{validateInput(input)}catch(e){req.resume();return json(400,{error:eventText(e)})}
        const snap=await live(true);
        if(snap.key!==key||active)return json(409,{error:'工程切换或正在处理，请稍后再试。'});
        const tmp=stage(new Library(key,mediaBase));
        try{
          await upload(req,tmp);
          const now=await live(true);
          if(now.key!==key||now.version!==snap.version||active)throw Error('工程有变化，请重新拖入文件。');
          send(snap,action==='replay'?'用乐器重新演奏参考曲':'导入参考曲并分析、分轨',mode,null,false,'off',false,'normal',false,{input,tmp});
        }catch(e){cleanup(tmp);throw e}
        return json(202,view(snap));
      }
      if(req.url.startsWith('/attach?')&&req.headers['content-type']==='application/octet-stream'){
        const params=new URL(req.url,'http://'+HOST).searchParams;
        const snap=await live(true);
        if(snap.key!==params.get('key')||active)return json(409,{error:'工程已切换或正在回复，请稍后再添加'});
        const bytes=await receive(req,MAX);
        if((await live(true)).key!==snap.key)return json(409,{error:'工程已切换，请重新添加'});
        const result=await new Library(snap.key,mediaBase).save(bytes,{source:'本地添加',title:params.get('title')},AbortSignal.timeout(65000));
        return json(200,result);
      }
      if(req.headers['content-type']!=='application/json')return json(403,{});
      let raw='';req.setEncoding('utf8');
      for await(const b of req){raw+=b;if(raw.length>20000)return json(413,{})}
      const data=JSON.parse(raw);
      if(req.url==='/access'){
        if(data.enabled===true){
          if(data.confirmed!==true)return json(400,{error:'请先确认持续完全访问的范围。'});
          if(active)return json(409,{error:'请等待当前任务结束。'});
          if(!grantId)setFullAccess(true);
        }else if(data.enabled===false)setFullAccess(false);
        else return json(400,{error:'访问设置无效。'});
        return json(200,{grantId});
      }
      if(req.url==='/models')return json(200,await models(data.refresh===true));
      if(req.url==='/stop'){
        active?.confirmation?.resolve(false);
        active?.controller.abort();
        return json(200,{ok:true});
      }
      if(['/library','/listen','/approval'].includes(req.url)){
        const snap=await live(true);
        if(data.key!==snap.key)return json(409,{error:'请核对当前工程'});
        if(req.url==='/approval'){
          const task=active?.confirmation;
          if(!task||active.key!==snap.key||data.id!==task.info.id)return json(409,{error:'本次确认已过期'});
          active.confirmation=null;
          active.status='继续执行';
          task.resolve(data.allow===true);
          return json(200,{ok:true});
        }
        const lib=new Library(snap.key,mediaBase);
        if(req.url==='/library')return json(200,lib.list(data));
        const item=lib.local(data.asset);
        const mime={'.wav':'audio/wav','.mp3':'audio/mpeg','.ogg':'audio/ogg','.flac':'audio/flac','.m4a':'audio/mp4'}[item.format];
        if(!mime)return json(400,{error:'请选择音频试听'});
        const file=fs.createReadStream(item.file);
        file.on('error',()=>res.destroy());
        res.writeHead(200,{'content-type':mime,'cache-control':'no-store','x-content-type-options':'nosniff'});
        file.pipe(res);return;
      }
      if(!['/state','/send','/fresh','/reference','/open-replay'].includes(req.url))return json(404,{});
      let selection;
      if(req.url==='/send'&&('model' in data||'effort' in data)){
        const list=await models();
        try{selection=selectionFor(list,data.model,data.effort)}
        catch(e){return json(400,{error:e.message})}
      }
      const snap=await live(req.url!=='/state');
      if(req.url!=='/state'){
        if(snap.key!==data.key)return json(409,{error:'工程已切换，请核对后重新发送'});
        if(active||opening)return json(409,{error:'请先等待本次回复'});
      }
      if(req.url==='/open-replay'){
        if(data.mode!=='edit'||!ready||ready.id!==data.id)return json(409,{error:'请核对重演工程和编辑权限。'});
        opening=true;
        try{
          const file=ready.project;
          if(fs.lstatSync(file).isSymbolicLink()||createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==ready.hash)
            return json(409,{error:'重演文件已变化，请手动核对。'});
          if((await link.call('get_transport')).playing)return json(409,{error:'请先暂停播放，再打开重演。'});
          const now=await link.snapshot();
          if(snap.dirty||now.dirty||now.version!==snap.version||now.key!==snap.key)
            return json(409,{error:'当前工程有变化。请先保存，再点「打开重演」。'});
          await link.call('open_project',{path:file});
          ready=null;checked=0;
        }finally{opening=false}
        return json(200,view(await live(true)));
      }
      if(req.url==='/reference'){
        const {key,mode,downloadsPolicy,action,keepVocal,bpm}=data;
        const input={mode,downloadsPolicy,action,keepVocal,bpm};
        if(typeof data.url==='string'&&data.url)input.url=data.url;
        else if(typeof data.native==='string'&&data.native){
          input.native=data.native;input.title=path.basename(data.native);
        }else return json(400,{error:'请选择文件或输入公开 HTTPS 网址。'});
        try{validateInput(input)}catch(e){return json(400,{error:eventText(e)})}
        send(snap,action==='replay'?'用乐器重新演奏参考曲':'导入参考曲并分析、分轨',mode,null,false,downloadsPolicy,false,'normal',false,{input});
        return json(202,view(snap));
      }
      if(req.url==='/send'){
        const t=String(data.text??'').trim();
        if(!t||t.length>5000)return json(400,{error:'消息长度应在 1 到 5000 个字之间'});
        const edit=data.mode==='edit',persistentFull=edit&&!!grantId&&data.grantId===grantId;
        if(data.grantId!=null&&!persistentFull)return json(409,{error:'持续完全访问已更改，消息未发送。请核对权限后重发。'});
        const fullOnce=edit&&!persistentFull&&data.fullOnce===true;
        let policy;
        try{policy=edit?downloadPolicy(data.downloadsPolicy):'off';quota(data.batch)}
        catch(e){return json(400,{error:e.message})}
        send(snap,t,edit?'edit':'read',selection,edit&&(data.general===true||fullOnce||persistentFull),policy,fullOnce,data.batch,persistentFull,undefined,data.autoContinue!==false);
      }
      if(req.url==='/fresh')persist(snap.key,[...history(snap.key),{role:'divider',text:'新对话'}]);
      json(200,view(snap));
    }catch(e){json(503,{error:eventText(e)})}
  });
}
if(require.main===module){
  const secret=fs.readFileSync(SECRET_FILE,'utf8').trim();
  if(secret.length!==64)throw Error('Run setup.cjs first');
  const server=makeServer(secret);
  server.on('error',e=>{if(e.code==='EADDRINUSE')process.exit(0);throw e});
  server.listen(PORT,'127.0.0.1');
  // The helper is scoped to this DAW session, never a system service.
  let last=Date.now();
  setInterval(async()=>{
    try{
      const r=await fetch('http://127.0.0.1:28430/health',{redirect:'error',signal:AbortSignal.timeout(2500)});
      if(r.ok)last=Date.now();await r.body?.cancel();
    }catch{}
    if(Date.now()-last>45000){server.close();process.exit(0)}
  },8000).unref();
}
module.exports={trusted,makeServer,HOST,ORIGINS};
