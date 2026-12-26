'use strict';
// No write tests against the user's open project. Only the tool schemas come from AI DAW.
const assert=require('node:assert/strict');
const {Daw,EditSession,READ,requireEdit}=require('./workstation.cjs');
const {turn,catalogFor,selectionFor,loadCatalog}=require('./codex.cjs');
const {trusted,HOST}=require('./bridge.cjs');
const {mediaSpecs}=require('./media.cjs');
const {test}=require('node:test');

function simulated(){
  const daw={
    edits:0, notes:[{id:1,start:0,pitch:60,velocity:72,duration:1}],
    async snapshot(){
      const score={name:'Sandbox',totals:{clips:1,notes:this.notes.length,tracks:1},
        transport:{tempo:88,time_sig:'4/4',length_beats:8},tracks:[{id:8,name:'电钢琴',clips:[{id:29,kind:'midi',start:0,length:8,notes:this.notes.length}]}]};
      return {score,key:'test',version:'revision-'+this.edits};
    },
    async call(name,args){
      switch(name){
        case 'get_project_overview':return (await this.snapshot()).score;
        case 'what_changed':return {ops:[]};
        case 'get_clip_notes':return {notes:this.notes,note_count:this.notes.length};
        case 'add_notes':
          assert.equal(args.track,8);assert.equal(args.clip,29);
          this.notes.push(...args.notes.map((n,i)=>({...n,id:i+this.notes.length+1})));this.edits++;
          return {added:args.notes.length};
        default: throw Error('Not supported in test');
      }
    }
  };
  return daw;
}
const noop=()=>{};
test('catalog honors the client default and restricts each model to its own levels',()=>{
  const item=(model,levels,attrs={})=>({model,displayName:model,defaultReasoningEffort:levels[0],
    supportedReasoningEfforts:levels.map(reasoningEffort=>({reasoningEffort})),...attrs});
  const rows=[item('one',['low','medium'],{isDefault:true}),item('two',['high','max','high']),
    item('private',['medium'],{hidden:true}),item('fixed',[]),item('one',['low'])];
  const list=catalogFor(rows,{model:'two',reasoningEffort:'max'});
  assert.equal(list.model,'two');
  assert.deepEqual(list.models.map(m=>m.id),['one','two','fixed']);
  assert.equal(list.models[1].effort,'max');
  assert.deepEqual(list.models[1].efforts,['high','max']);
  assert.deepEqual(selectionFor(list,'fixed',null),{model:'fixed',effort:null});
  assert.equal(catalogFor(rows,{model:'unknown'}).model,'one');
  assert.equal(catalogFor(rows,{model:'two',reasoningEffort:'invalid'}).models[1].effort,'high');
  for(const [id,effort] of [['one','max'],['private','medium'],['bad','low'],['fixed','max'],['two',null],['two',undefined]]){
    assert.throws(()=>selectionFor(list,id,effort));
  }
  assert.throws(()=>catalogFor([],{}));
});
test('origin, host and local pairing are required',()=>{
  let req={headers:{origin:'http://tauri.localhost',host:HOST,'x-daw-codex':'abc'}};
  assert.equal(trusted(req,'abc'),true);
  assert.equal(trusted(req,'other'),false);
  for(const change of [{origin:'null'},{origin:'https://example.invalid'},{host:'foreign.invalid'}]){
    assert.equal(trusted({headers:{...req.headers,...change}},'abc'),false);
  }
});
test('no system tools, external plugins or file operations',()=>{
  for(const tool of ['open_project','export_wav','install_extension','aidaw_call','save_project','shell','new_project','__proto__']){
    assert.throws(()=>requireEdit(tool,{},true));
  }
  assert.throws(()=>requireEdit('set_track_instrument',{plugin_id:'some.external'},true));
  assert.throws(()=>requireEdit('add_notes',{notes:Array(513).fill({})},true));
  assert.throws(()=>requireEdit('update_notes',{},false));
  assert.throws(()=>requireEdit('set_gain',{gain_db:40},true));
});
test('independent edits stop the next write',async()=>{
  let d=simulated();const s=new EditSession(d,await d.snapshot(),true,new AbortController().signal,noop);
  const data={track:8,clip:29,notes:[{pitch:69,start:3,duration:1}]};
  await s.run('add_notes',data);assert.equal(s.writes,1);
  d.edits++;
  await assert.rejects(s.run('add_notes',data),/手动编辑/);
  assert.equal(d.notes.length,2);assert.equal(s.stale,true);
});
test('cancel and read-only block edits',async()=>{
  const d=simulated(),cancel=new AbortController();
  const s=new EditSession(d,await d.snapshot(),false,cancel.signal,noop);
  await assert.rejects(s.run('add_notes',{}));
  assert.equal((await s.run('get_clip_notes',{})).notes.length,1);
  cancel.abort();await assert.rejects(s.run('get_project_overview',{}));
  assert.equal(d.edits,0);
});
if(process.argv.includes('--codex')){
  test('Codex calls the live tool schema against an isolated piece of music',async()=>{
    const templates=await new Daw().start(), d=simulated();
    const list=await loadCatalog();
    const m=list.models.find(m=>m.id!==list.model&&m.efforts.includes('high'))||list.models[0];
    const selection=selectionFor(list,m.id,m.efforts.includes('high')?'high':m.effort);
    let used;
    d.specs=w=>templates.specs(w);
    assert.ok(d.specs(false).every(t=>READ.has(t.name)||mediaSpecs(false).some(m=>m.name===t.name)));
    const res=await turn({daw:d,snapshot:await d.snapshot(),prior:[],mode:'edit',
      text:'编辑测试乐句的电钢琴。保留已有的音符，只在第 1 小节第 3 拍加一颗 MIDI 64，持续半拍，力度 78。请直接操作并核对，然后用一句话回答。',
      selection,signal:new AbortController().signal,report:console.log,model:(model,effort)=>{used={model,effort}},delta:noop});
    console.log('Codex confirmed',used);
    assert.equal(used.model,selection.model);
    if(selection.effort)assert.equal(used.effort,selection.effort);
    console.log(res.text);
    assert.equal(res.writes,1);assert.equal(d.notes.length,2);
    assert.deepEqual(d.notes[0],{id:1,start:0,pitch:60,velocity:72,duration:1});
    const n=d.notes[1];
    assert.deepEqual([n.pitch,n.start,n.duration,n.velocity],[64,2,.5,78]);
  });
}
