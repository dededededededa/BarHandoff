'use strict';
// AI DAW's official MCP server is the sole interface to the open score.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {Recovery}=require('./recovery.cjs');
const {Library,mediaSpecs,mediaNames,suppliedURLs,quota}=require('./media.cjs');
const READ = new Set(('get_project_overview get_clip_notes what_changed get_transport get_levels get_track_note_stats list_plugins describe_plugin').split(' '));
const WRITE = new Set(('add_notes update_notes remove_notes set_note_velocity add_clip move_clip resize_clip split_clip duplicate_clip add_track rename_track set_track_instrument set_gain set_pan set_solo set_mute set_tempo add_effect set_effect_params set_effect_enabled set_project_sections set_project_harmony').split(' '));
const labels = {
  search_soundfont_store:'搜索音色商店',search_plugin_store:'搜索插件商店',list_soundfonts:'读取本机音色库',
  find_instrument:'查找乐器',analyze_project:'分析工程音频',analyze_harmony:'检查和声',
  analyze_track_overlap:'分析轨道重叠',preview_track_mix:'分析混音',get_midi_events:'读取 MIDI 控制',
  get_project_overview:'读取编排',get_clip_notes:'读取音符',what_changed:'查看操作记录',
  get_transport:'查看播放位置',get_levels:'检查电平',get_track_note_stats:'分析音符',
  list_plugins:'查找音色',describe_plugin:'读取音色信息',add_notes:'添加音符',update_notes:'调整音符',
  remove_notes:'移除音符',set_note_velocity:'调整力度',add_clip:'添加片段',move_clip:'移动片段',
  resize_clip:'改变片段长度',split_clip:'切分片段',duplicate_clip:'复制片段',add_track:'添加轨道',
  rename_track:'命名轨道',set_track_instrument:'设置乐器',set_gain:'调整音量',set_pan:'调整声像',
  set_solo:'调整独奏',set_mute:'调整静音',set_tempo:'调整速度',add_effect:'添加效果器',
  set_effect_params:'调整效果',set_effect_enabled:'切换效果器',set_project_sections:'设置段落',set_project_harmony:'标记和弦'
};
for(const op of ['search_soundfont_store','search_plugin_store','list_soundfonts','find_instrument','analyze_project','analyze_harmony','analyze_track_overlap','preview_track_mix','get_midi_events'])READ.add(op);
const hash = x=>createHash('sha256').update(x).digest('hex').slice(0,24);

function endpoint(){
  const url=fs.readFileSync(path.join(process.env.APPDATA,'com.aidaw.app','mcp-url'),'utf8').trim();
  if(!/^http:\/\/127\.0\.0\.1:\d{1,5}\/mcp$/.test(url))throw Error('AI DAW 需要启用本机 MCP');
  return url;
}
class Daw {
  constructor(){this.seq=0;this.headers={'content-type':'application/json',accept:'application/json, text/event-stream'}}
  async rpc(method,params={}){
    const id=++this.seq, notify=method.startsWith('notifications/');
    const longCall=['import_audio','import_soundfont','install_soundfont','analyze_project','search_soundfont_store','search_plugin_store','preview_track_mix'].includes(params.name);
    const offlineRender=['export_wav','export_stems'].includes(params.name);
    const res=await fetch(this.url,{method:'POST',headers:this.headers,redirect:'error',signal:AbortSignal.timeout(offlineRender?600000:longCall?90000:12000),
      body:JSON.stringify({jsonrpc:'2.0',id:notify?undefined:id,method,params})});
    if (!res.ok)throw Error('AI DAW 本机连接失败 '+res.status);
    if(res.headers.has('mcp-session-id'))this.headers['mcp-session-id']=res.headers.get('mcp-session-id');
    if(notify){await res.body?.cancel();return}
    let answer;
    if(res.headers.get('content-type')?.includes('text/event-stream')){
      let buf='';const decoder=new TextDecoder();
      outer:for await(const chunk of res.body){
        buf+=decoder.decode(chunk,{stream:true});
        let lines=buf.split('\n');buf=lines.pop();
        for(const line of lines){
          if(!line.startsWith('data:')||!line.slice(5).trim())continue;
          const msg=JSON.parse(line.slice(5));
          if(msg.id===id){answer=msg;break outer}
        }
      }
    }else answer=await res.json();
    if(!answer||answer.id!==id)throw Error('无法核对 AI DAW 返回的操作');
    if(answer.error)throw Error(String(answer.error.message).slice(0,220));
    return answer.result;
  }
  async start(){
    this.url=endpoint();
    const hello=await this.rpc('initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'ai-daw-codex-pane',version:'1.0.0'}});
    this.headers['mcp-protocol-version']=hello.protocolVersion;
    await this.rpc('notifications/initialized');
    this.tools=(await this.rpc('tools/list')).tools;
    if(!this.tools.some(t=>t.name==='get_project_overview'))throw Error('请在 AI DAW 中启用 MCP');
    return this;
  }
  async call(name,args={}){
    const result=await this.rpc('tools/call',{name,arguments:args});
    const text=result.content?.[0]?.text??'';
    if(result.isError)throw Error(text.slice(0,230));
    try{return JSON.parse(text)}catch{return text}
  }
  async snapshot(){
    const [score,location,recent]=await Promise.all([this.call('get_project_overview'),this.call('get_project_path'),this.call('what_changed',{limit:2})]);
    const key=hash(location.path||('unsaved:'+score.name));
    const version=hash(JSON.stringify([key,score,recent.currentOpId,recent.ops]));
    return {key,version,score,dirty:location.dirty,opId:recent.currentOpId,recent};
  }
  specs(writable){
    return this.tools.filter(t=>READ.has(t.name)||(writable&&WRITE.has(t.name))).map(t=>{
      const inputSchema=schema(t.inputSchema,t.inputSchema);
      if(t.name==='add_notes'||t.name==='update_notes'){
        const item=inputSchema.properties[t.name==='add_notes'?'notes':'updates'].items;
        for(const key of Object.keys(item.properties))if(!['pitch','id','velocity','duration','start','offset','volume'].includes(key))delete item.properties[key];
      }
      return {type:'function',name:t.name,description:t.description.slice(0,220),inputSchema,deferLoading:false};
    }).concat(mediaSpecs(writable));
  }
}
function schema(s,root){
  if(!s||typeof s!=='object')return s;
  if(s.$ref)return schema(root.$defs[s.$ref.split('/').pop()],root);
  if(Array.isArray(s))return s.map(x=>schema(x,root));
  if(s.anyOf)return schema(s.anyOf.find(x=>x.type!=='null'),root);
  const out={};
  for(const [k,v] of Object.entries(s)){
    if(['$schema','$defs','default','format','title'].includes(k))continue;
    if(k==='type'&&Array.isArray(v))out[k]=v.find(a=>a!=='null');
    else if(k==='description')out[k]=v.slice(0,150);
    else out[k]=schema(v,root);
  }
  return out;
}
function requireEdit(op,args,edit){
  if(READ.has(op))return;
  if(!edit||!WRITE.has(op))throw Error('当前不允许这个操作');
  if(!args||typeof args!=='object'||JSON.stringify(args).length>90000)throw Error('请缩小修改范围');
  if(args.plugin_id&&!/^(builtin\.|sf2\.user\.)[\w.-]+$/.test(args.plugin_id))throw Error('仅限本机内置乐器与已导入的音色库');
  if(op==='set_gain'&&!(args.gain_db<=10&&args.gain_db>=-96))throw Error('推子超出范围');
  if(op==='set_tempo'&&!(args.bpm>=30&&args.bpm<=260))throw Error('速度超出范围');
  for(const list of [args.notes,args.updates,args.ids])if(list&&list.length>512)throw Error('单次最多改 512 个音符，请分段');
}
class EditSession {
  constructor(daw,snap,edit,signal,report,text='',library){
    Object.assign(this,{daw,snap,edit,signal,report,writes:0,calls:0,stale:false});
    this.library=library;
    this.urls=suppliedURLs(text);
    this.chain=Promise.resolve();
    this.recovery=new Recovery(this);
  }
  run(op,args){
    const work=this.chain.then(()=>this.exec(op,args));
    this.chain=work.catch(()=>{});
    return work;
  }
  async guard(){
    this.signal.throwIfAborted();
    if(this.stale)throw Error(this.stopReason||'写入已停止');
    const live=await this.recovery.read(()=>this.daw.snapshot());
    await this.recovery.reconcile(live);
    this.signal.throwIfAborted();
  }
  async commit(op,args,status){
    if(!this.edit)throw Error('当前是只读模式');
    this.report(status);
    return this.recovery.write(op,args);
  }
  async exec(op,args){
    this.signal.throwIfAborted();
    if(this.stale)throw Error(this.stopReason||'写入已停止');
    await this.recovery.batch(quota(this.batch).calls);
    if(mediaNames.has(op)){
      this.library??=new Library(this.snap.key);
      return this.library.execute(op,args,this);
    }
    requireEdit(op,args,this.edit);
    const status=labels[op]+(args.track?' · 轨道 '+args.track:'');
    if(WRITE.has(op))return this.commit(op,args,status);
    if(op==='get_project_overview')await this.guard();
    this.signal.throwIfAborted();
    this.report(status);
    let result=await this.recovery.read(()=>this.daw.call(op,args));
    if(op==='get_clip_notes')this.recovery.reads.add([args.track,args.clip,args.offset||0].join('/'));
    if(op==='search_soundfont_store'){
      this.store??=new Map();
      for(const entry of result?.matches||[])this.store.set(entry.slug,entry);
    }
    if(op==='list_plugins'){
      const items=[...(result.instruments||[]),...(result.effects||[])];
      result=items.slice(0,80).map(x=>[x.id,x.name,x.kind]);
    }
    if(op==='get_clip_notes'&&result.notes?.length>160){
      result.notes=result.notes.slice(0,160);result.truncated=true;result.next_offset=(args.offset||0)+160;
    }
    return result;
  }
}
module.exports={Daw,EditSession,READ,WRITE,requireEdit};
