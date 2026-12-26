'use strict';
// Exercise the actual local bridge, FFmpeg, analyzer, ONNX and library against
// an isolated host. No test writes to the DAW, the panel history or its library.
const {test}=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const {makeServer,HOST}=require('./bridge.cjs');
const {validateInput,processReference,stage}=require('./references.cjs');
const {Library}=require('./media.cjs');
const model=path.join(process.env.APPDATA,'com.aidaw.app','models','htdemucs.ort');
const audio=require('./test-audio.cjs')();
const key='edecebeae9e8e7e6e5e4e3e2';
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reference-auto-test-'));
  t.after(()=>{if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('reference-auto-test-'))fs.rmSync(dir,{recursive:true,force:true})});
  return dir;
}
function stub(){
  const state={key,version:1,score:{name:'mock',tracks:[],transport:{tempo:110},totals:{tracks:0,notes:0}}};
  const tracks=state.score.tracks;
  return {state,async snapshot(){return structuredClone(state)},async call(name,args){
    if(name==='list_soundfonts')return {libraries:[]};
    if(name==='get_transport')return {playing:false};
    if(name==='open_project'){this.opened=args.path;return {}}
    if(name==='list_models')return [{id:'htdemucs-ort-v1',installed:true,path:model}];
    if(name==='add_track')tracks.push({id:tracks.length+1,name:args.name,clips:[],mixer:{mute:false}});
    else if(name==='import_audio')tracks.find(t=>t.id===args.track).clips.push({kind:'audio',id:args.track,start:args.start,path:args.path});
    else if(name==='set_mute')tracks.find(t=>t.id===args.track).mixer.mute=args.on;
    else throw Error('unexpected '+name);
    state.score.totals.tracks=tracks.length;state.version++;
  }};
}
async function fixture(t){
  const dir=temp(t),daw=stub();
  let reply;
  const server=makeServer('mock',{connect:async()=>daw,dataDir:dir,mediaBase:dir,saveReply:(_,rows)=>{reply=rows.at(-1)}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const post=(route,obj,code=200)=>new Promise((resolve,reject)=>{
    const buf=Buffer.isBuffer(obj)?obj:Buffer.from(JSON.stringify({key,...obj}));
    const req=http.request({host:'127.0.0.1',port:server.address().port,path:'/'+route,method:'POST',headers:{
      Host:HOST,Origin:'http://tauri.localhost','X-Daw-Codex':'mock','Content-Length':buf.length,
      'Content-Type':Buffer.isBuffer(obj)?'application/octet-stream':'application/json'}},res=>{
      let out='';res.setEncoding('utf8');res.on('data',x=>out+=x);res.on('end',()=>{
        try{assert.equal(res.statusCode,code,out);resolve(JSON.parse(out))}catch(e){reject(e)}
      });
    });
    req.on('error',reject);req.end(buf);
  });
  const done=async()=>{for(let i=0;i<700;i++){if(reply)return reply;await delay(200)}throw Error('processing timeout')};
  return {post,done,dir,daw};
}
test('block private endpoints, credentials, unsupported files, stale project and read-only',async t=>{
  for(const url of ['https://127.0.0.1/a.mp4','file:///a.mp4','https://user:pass@example.org/music','http://example.org','https://example.org/song.ncm'])
    assert.throws(()=>validateInput({url,mode:'edit'}));
  assert.throws(()=>validateInput({mode:'edit',native:'\\\\server\\share\\f.wav',title:'f.wav'}));
  const {post,daw}=await fixture(t);
  const url='https://example.org/demo';
  await post('reference',{mode:'read',url},400);
  await post('reference',{mode:'edit',url,downloadsPolicy:'off'},400);
  await post('reference',{mode:'edit',key:'other',url},409);
  await post('reference',{mode:'edit',url,downloadsPolicy:'ask'},202);
  const state=await post('state',{});
  assert.match(state.approval.type,/下载参考曲/);
  await post('approval',{id:state.approval.id,allow:false});
  assert.equal(daw.state.version,1);
});
test('manual changes before separation abort import, preserving the source in library',async t=>{
  const lib=new Library(key,temp(t)),tmp=stage(lib),daw=stub();
  fs.copyFileSync(audio,path.join(tmp,'input'));
  await assert.rejects(processReference({input:{title:'no-clobber.wav',mode:'edit'},lib,tmp,daw,snapshot:await daw.snapshot(),
    signal:new AbortController().signal,report:()=>{},delta:()=>{daw.state.version++}}),/手动编辑/);
  assert.equal(daw.state.score.tracks.length,0);
  assert.equal(lib.list().total,1);
  assert.ok(!fs.existsSync(tmp));
});
test('MP4 → real analysis → real HTDemucs → muted original + 4 independently aligned tracks',async t=>{
  const {dir,daw,post,done}=await fixture(t);
  const video=path.join(dir,'fixture.mp4');
  execFileSync('ffmpeg.exe',['-v','error','-nostdin','-f','lavfi','-i','color=c=black:s=144x96:r=3','-i',audio,
    '-shortest','-c:v','mpeg4','-c:a','aac','-b:a','192k',video],{windowsHide:true});
  const start=await post('reference?'+new URLSearchParams({key,mode:'edit',title:'测试.mp4'}),fs.readFileSync(video),202);
  assert.ok(start.busy);
  await post('reference',{mode:'edit',url:'https://example.org/demo'},409);
  const answer=await done();
  assert.ok(!answer.warning,answer.warning);
  assert.match(answer.text,/8[78](\.\d)? BPM/);
  assert.match(answer.text,/D 小调/);
  assert.equal(answer.writes,11);
  const tracks=daw.state.score.tracks;
  assert.deepEqual(tracks.map(x=>x.name.split(' · ')[0]),['参考曲','鼓','贝斯','人声','其他伴奏']);
  assert.deepEqual(tracks.map(x=>x.mixer.mute),[true,false,false,false,false]);
  assert.ok(tracks.every(t=>t.clips[0].start===0&&fs.existsSync(t.clips[0].path)));
  assert.equal(daw.state.score.transport.tempo,110);
  const scores=JSON.parse(execFileSync('python.exe',['-I','-B','-c',
    'import sys,json,numpy as n;from scipy.io.wavfile import read;v=[read(p)[1].astype(float) for p in sys.argv[1:]];print(json.dumps([n.corrcoef(v[0].flatten(),sum(v[1:]).flatten())[0,1],*[n.std(x) for x in v]]))',
    ...tracks.map(t=>t.clips[0].path)],{windowsHide:true,encoding:'utf8'}));
  t.diagnostic('mix/sum correlation '+scores[0].toFixed(4));
  assert.ok(scores[0]>.90&&scores[2]>5&&scores[3]>5);
  assert.equal((await post('library',{})).total,5);
});
test('template matching skips occupied, ambiguous, mixed, and unrelated lanes',()=>{
  const {emptyReferenceTrack:pick}=require('./references.cjs');
  const drum={id:4,name:'鼓组',instrument:{id:'builtin.drums'},clips:[],mixer:{mute:false}};
  const tracks=[{name:'主旋律',clips:[]},{name:'和弦',clips:[]},drum];
  assert.equal(pick({tracks},'drums'),drum);
  assert.equal(pick({tracks},'other'),undefined);
  assert.equal(pick({tracks:[...tracks,{...drum,id:5}]},'drums'),undefined);
  for(const props of [{clips:[{}]},{effects:[{}]},{mixer:{pan:.5}},{mixer:{solo:true}},{mixer:{mute:true}},{sends:[{}]}])
    assert.equal(pick({tracks:[{...drum,...props}]},'drums'),undefined);
});
test('template imports audio directly into empty drums and bass and keeps the instruments',async t=>{
  const lib=new Library(key,temp(t)),tmp=stage(lib),daw=stub();
  const tracks=daw.state.score.tracks;
  for(const name of ['主旋律','和弦','低音','鼓组','铺底'])
    tracks.push({name,id:tracks.length+1,instrument:{id:'original'},clips:[],mixer:{mute:false}});
  fs.copyFileSync(audio,path.join(tmp,'input'));
  const answer=await processReference({input:{title:'study.wav',mode:'edit'},lib,tmp,daw,snapshot:await daw.snapshot(),
    signal:new AbortController().signal,report:()=>{},delta:()=>{}});
  assert.equal(answer.writes,9);
  assert.match(answer.text,/复用空轨「鼓组、低音」/);
  assert.deepEqual(tracks.map(t=>t.clips.length),[0,0,1,1,0,1,1,1]);
  assert.equal(tracks[3].instrument.id,'original');
  assert.equal(tracks[5].mixer.mute,true);
});
test('replay builds a separate note-only score, validates source and never auto-opens',async t=>{
  const {post,done,daw}=await fixture(t);
  const req={key,mode:'edit',title:'draft.wav',action:'replay',keepVocal:'false'};
  await post('reference?'+new URLSearchParams({...req,bpm:999}),Buffer.from('invalid'),400);
  await post('reference?'+new URLSearchParams(req),fs.readFileSync(audio),202);
  const answer=await done();
  assert.ok(!answer.warning,answer.warning);
  assert.equal(answer.writes,0);
  assert.equal(daw.state.version,1);
  assert.equal(daw.opened,undefined);
  const state=await post('state',{}),id=state.replay.id;
  const request={key,id,mode:'edit'};
  await post('open-replay',{...request,id:'somewhere-else'},409);
  await post('open-replay',{...request,mode:'read'},409);
  daw.state.dirty=true;
  await post('open-replay',request,409);
  assert.equal(daw.opened,undefined);
  daw.state.dirty=false;
  await post('open-replay',request);
  const p=JSON.parse(fs.readFileSync(daw.opened,'utf8'));
  assert.ok(p.tracks.length>0&&p.tracks.every(t=>t.instrument&&t.clips.every(c=>!c.audio&&c.notes.length)));
  assert.match(answer.text,/没有引用录音/);
  assert.equal(fs.readFileSync(path.join(path.dirname(daw.opened),'重演.mid')).subarray(0,4).toString(),'MThd');
  await post('open-replay',request,409);
});
if(process.env.CHECK_PUBLIC_REFERENCE==='1'){
  for(const kind of ['audio','video'])test('public '+kind+' webpage → stems',async t=>{
    const {post,done,daw}=await fixture(t);
    await post('reference',{mode:'edit',url:'https://www.w3schools.com/html/html5_'+kind+'.asp',downloadsPolicy:'auto'},202);
    const reply=await done();
    assert.ok(!reply.warning,reply.warning);
    assert.equal(daw.state.score.tracks.length,5);
    t.diagnostic(reply.text.slice(0,74));
  });
}
