'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {EditSession}=require('./workstation.cjs');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const {turn}=require('./codex.cjs');
const noop=()=>{};
const temporary=()=>Object.assign(new Error('timeout'),{name:'TimeoutError'});
function sim(){
  const live={key:'a'.repeat(24),version:0,opId:0,recent:{ops:[]},score:{tracks:[1,2].map(id=>({id,name:'part'+id,mixer:{mute:false,solo:false,gain_db:0}}))}};
  const log=(kind,id,human=true)=>{
    live.version++;live.recent.ops.push({id:++live.opId,target:'part'+id,actor:human?'Human':{Agent:'mcp'},kind,applied:true});
  };
  const daw={
    snapshot:async()=>structuredClone(live),specs:()=>[],
    call:async(op,args)=>{
      if(op==='what_changed')return {currentOpId:live.opId,ops:live.recent.ops.filter(x=>x.id>args.since_op_id)};
      if(op==='set_gain'){live.score.tracks[args.track-1].mixer.gain_db=args.gain_db;log(op,args.track,false);return 'ok'}
      if(op==='get_clip_notes')return {notes:[]};
      if(op==='get_project_overview')return live.score;
      if(op==='get_transport')return {};
      throw Error('模拟音色不存在');
    }
  };
  const controller=new AbortController();
  const s=new EditSession(daw,structuredClone(live),true,controller.signal,noop);
  return {live,s,daw,log,controller};
}
test('bad preset does not poison subsequent commands; manual mixer changes are retained',async()=>{
 const {s,live,log}=sim();
 await assert.rejects(s.run('set_track_instrument',{track:1,plugin_id:'sf2.user.missing'}),/模拟音色/);
 assert.equal(s.stale,false);
 live.score.tracks[0].mixer.solo=true;log('set_solo',1);
 assert.equal(await s.run('set_gain',{track:1,gain_db:-1}),'ok');
 await assert.rejects(s.run('set_solo',{track:1,on:false}),/冲突/);
 assert.equal(await s.run('set_gain',{track:2,gain_db:-4}),'ok');
 assert.equal(live.score.tracks[0].mixer.solo,true);
 log('update_notes',1);
 await assert.rejects(s.run('add_notes',{track:1}),/冲突/);
 assert.equal(await s.run('set_gain',{track:2,gain_db:-2}),'ok');
 live.key='other';
 await assert.rejects(s.run('set_gain',{track:2,gain_db:0}),/切换工程/);
 assert.equal(s.stale,true);
});
test('timeout retries only safe operations; lost success and verification retry never replay a committed edit',async()=>{
 const {s,daw}=sim();let calls=0;
 const call=daw.call,snap=daw.snapshot;
 daw.call=async(op,a)=>{calls++;if(calls===1)throw temporary();await call(op,a);throw temporary()};
 assert.equal((await s.run('set_gain',{track:1,gain_db:-3})).verified,true);
 assert.equal(calls,2);
 let once=true;
 daw.call=async()=>{calls++;daw.snapshot=async()=>{if(once){once=false;throw temporary()}return snap()};return 'done'};
 await s.run('add_notes',{track:2,notes:[]});assert.equal(calls,3);
 daw.call=async()=>{calls++;throw temporary()};
 await assert.rejects(s.run('add_clip',{track:2}),/timeout/);
 await assert.rejects(s.run('add_clip',{track:2}),/禁止重复/);
 assert.equal(calls,4);
});
test('automatic batches carry progress, stop on no progress or cancellation and preserve download counters',async()=>{
 const {s,controller}=sim();s.autoContinue=true;s.batch='normal';s.files=7;
 await s.run('get_clip_notes',{track:1,clip:3});s.calls=75;
 await s.run('get_transport',{});assert.equal(s.recovery.round,2);assert.equal(s.files,7);
 s.calls=75;await assert.rejects(s.run('get_transport',{}),/次数上限/);
 controller.abort();await assert.rejects(s.run('get_transport',{}),/abort/i);
});
test('workspace SoundFont rejects paths outside studio and read-only callers',async()=>{
 const {s}=sim();
 await assert.rejects(s.run('import_studio_soundfont',{file:'C:/file.sf2'}),/相对路径/);
  await assert.rejects(s.run('import_studio_soundfont',{file:'../../../outside/test-bank.sf2'}),/仅可导入/);
 s.edit=false;await assert.rejects(s.run('import_studio_soundfont',{file:'test.sf2'}),/只读/);
});
test('same-thread automatic follow-up after a recoverable tool error with no manual reply',async()=>{
 const {s,daw,controller}=sim();let rounds=0;
 const mock=()=>{
   const p=Object.assign(new EventEmitter(),{exitCode:0,stdout:new PassThrough(),stderr:new PassThrough(),stdin:new PassThrough()});
   const emit=m=>setImmediate(()=>p.stdout.write(JSON.stringify(m)+'\n'));
   p.stdin.on('data',buf=>{
     const m=JSON.parse(buf);
     if(m.method==='initialize')emit({id:1,result:{}});
     if(m.method==='thread/start')emit({id:2,result:{thread:{id:'t'}}});
     if(m.method==='turn/start'){
       rounds++;assert.equal(m.params.threadId,'t');
       emit({id:m.id,result:{turn:{id:'r'+rounds}}});
       emit({id:77,method:'item/tool/call',params:{threadId:'t',tool:rounds===1?'set_track_instrument':'set_gain',arguments:{track:1,gain_db:-3}}});
     }
     if(m.id===77){
       emit({method:'item/completed',params:{item:{type:'agentMessage',phase:'final_answer',text:m.result.success?'已完成':'请回复继续'}}});
       emit({method:'turn/completed',params:{turn:{status:'completed'}}});
     }
   });return p;
 };
 const r=await turn({daw,snapshot:s.snap,prior:[],text:'测试',signal:controller.signal,mode:'edit',report:noop,model:noop,delta:noop,createClient:mock});
 assert.equal(rounds,2);assert.equal(r.writes,1);assert.match(r.recovery,/模拟音色/);assert.equal(r.text,'已完成');
});
