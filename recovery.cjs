'use strict';
const {setTimeout:delay}=require('node:timers/promises');
const {isDeepStrictEqual:equal}=require('node:util');
const controls={set_mute:'mute',set_solo:'solo',set_gain:'gain_db',set_pan:'pan'};
const localTrackOps=new Set(['add_notes','remove_notes','update_notes','set_note_velocity','add_clip','move_clip','resize_clip','split_clip','duplicate_clip','add_effect','set_effect_params','set_effect_enabled','set_track_instrument']);
const transient=e=>/TimeoutError|ECONNRESET|ECONNREFUSED|ETIMEDOUT|fetch failed|timed out|连接失败 (?:429|50[0234])|暂时不可用|稍后重试|超时/i.test(e.name+' '+e.message);

class Recovery {
  constructor(session){
    this.s=session;this.messages=[];this.protected=new Map();this.round=1;
    this.reads=new Set();this.progress=0;this.unverified=new Set();
  }
  note(msg){
    const safe=String(msg).replace(/https?:\/\/\S+/g,'[服务]').slice(0,170);
    if(this.messages.at(-1)!==safe)this.messages.push(safe);
    if(this.messages.length>6)this.messages.shift();
    this.s.report(safe);
  }
  summary(){return [...new Set(this.messages)].join(' · ')}
  async read(fn){
    for(let i=0;;i++){
      this.s.signal.throwIfAborted();
      try{return await fn()}catch(e){
        if(i>=2||!transient(e))throw e;
        this.note('读取临时失败，自动重试 '+(i+1)+'/2');
        await delay(160*(i+1),undefined,{signal:this.s.signal});
      }
    }
  }
  async batch(limit){
    const s=this.s;
    if(++s.calls<=limit)return;
    const progress=s.writes+this.reads.size;
    if(!s.autoContinue||!s.edit||s.stale||this.round>=8||progress<=this.progress)
      throw Error('已达到本轮工具次数上限，请说明已完成的步骤和剩余任务。');
    await s.guard();
    this.progress=progress;s.calls=1;this.round++;
    this.note('已核对工程，自动进入第 '+this.round+' 批，已完成 '+s.writes+' 次编辑');
  }
  stop(reason){
    this.s.stale=true;this.s.stopReason=reason;throw Error(reason);
  }
  protect(id,field){
    if(!this.protected.has(id))this.protected.set(id,new Set());
    this.protected.get(id).add(field);
  }
  async reconcile(live){
    const s=this.s, old=s.snap;
    if(live.key!==old.key)this.stop('已切换工程，停止向原工程写入。');
    if(live.version===old.version)return;
    const refuse=()=>this.stop('检测到手动编辑或版本不一致，无法确认变动范围，已保护现有编辑。');
    const count=live.opId-old.opId;
    if(!Number.isSafeInteger(count)||count<=0||count>200)return refuse();
    const log=await this.read(()=>s.daw.call('what_changed',{since_op_id:old.opId,limit:200}));
    if(log.currentOpId!==live.opId||log.ops.length!==count)return refuse();
    const {tracks:a,...left}=old.score,{tracks:b,...right}=live.score;
    if(!equal(left.transport,right.transport)||!equal(a.map(t=>t.id),b.map(t=>t.id)))return refuse();
    const changed=new Map();
    for(const [i,o] of log.ops.entries()){
      if(o.id!==old.opId+i+1||!o.applied||o.actor!=='Human')return refuse();
      const match=a.filter(t=>t.name===o.target);
      if(match.length!==1)return refuse();
      const id=match[0].id,field=controls[o.kind]||(localTrackOps.has(o.kind)?'*':null);
      if(!field)return refuse();
      if(!changed.has(id))changed.set(id,new Set());
      changed.get(id).add(field);
    }
    for(const [i,t] of a.entries()){
      const u=b[i],mask=changed.get(t.id);
      if(!mask){if(!equal(t,u))return refuse();continue}
      if(!mask.has('*')){
        const copy={...t,mixer:{...t.mixer}};
        for(const field of mask)copy.mixer[field]=u.mixer[field];
        if(!equal(copy,u))return refuse();
      }
      for(const field of mask)this.protect(t.id,field);
    }
    s.snap=live;
    this.note('已同步手动调整，保留改动并继续其余步骤');
  }
  allow(op,args){
    const id=args.track,mask=this.protected.get(id);
    if(mask&&(mask.has('*')||mask.has(controls[op]))){
      const msg='保留你刚修改的第 '+id+' 轨的对应设置，本轮跳过冲突项。';
      this.note(msg);throw Error(msg+'继续处理其他轨道。');
    }
    if(this.unverified.has(op+'|'+(id??'')))throw Error('上次写入结果待核对，禁止重复提交，继续其他步骤。');
  }
  async write(op,args){
    const s=this.s;
    const token=op+'|'+(args.track??'');
    for(let i=0;;i++){
      await s.guard();this.allow(op,args);
      let value;
      try{value=await s.daw.call(op,args)}
      catch(err){
        s.signal.throwIfAborted();
        let live;
        try{live=await this.read(()=>s.daw.snapshot())}
        catch(e){this.unverified.add(token);throw Error('无法核对'+op+'的写入结果，禁止重发。'+e.message)}
        if(live.key!==s.snap.key)this.stop('已切换工程，不再向原工程写入。');
        const field=controls[op],track=live.score.tracks.find(t=>t.id===args.track);
        const expected=field==='mute'||field==='solo'?args.on:args[field];
        if(field&&track&&expected!=null&&Math.abs(Number(track.mixer?.[field])-Number(expected))<.0001){
          s.writes++;
          await this.accept(live,op,args);
          this.note('已回读确认'+op+'生效，未重复写入');
          return {verified:true};
        }
        if(live.version!==s.snap.version){
          this.unverified.add(token);
          await this.reconcile(live);
          throw Error('操作期间有编辑，跳过本项，先核对当前结果。');
        }
        if(transient(err)&&field&&i<2){
          this.note('混音控制暂时不可用，已核对状态并重试 '+(i+1)+'/2');
          await delay(200*(i+1),undefined,{signal:s.signal});continue;
        }
        if(transient(err)&&!field)this.unverified.add(token);
        throw err;
      }
      // Never call the edit again if only the verification read failed.
      s.writes++;
      let after;
      try{after=await this.read(()=>s.daw.snapshot())}
      catch(e){this.unverified.add(token);throw Error(op+'已执行，回读失败。不要重复写入。'+e.message)}
      await this.accept(after,op,args);
      return value;
    }
  }
  async accept(after,op,args){
    const s=this.s;
    if(after.key!==s.snap.key)this.stop('工程已切换，后续写入已停止。');
    if(after.opId>s.snap.opId){
      const log=after.recent?.ops||[];
      if(after.opId>s.snap.opId+1||log.some(x=>x.id>s.snap.opId&&x.actor==='Human')){
        const history=await this.read(()=>s.daw.call('what_changed',{since_op_id:s.snap.opId,limit:200}));
        if(history.currentOpId!==after.opId||history.ops.length!==after.opId-s.snap.opId)
          this.stop('写入期间出现并发编辑，无法完整核对记录。');
        for(const o of history.ops.filter(x=>x.actor==='Human')){
          const matches=after.score.tracks.filter(t=>t.name===o.target);
          if(matches.length!==1||!o.applied||!(controls[o.kind]||localTrackOps.has(o.kind)))this.stop('写入期间检测到手动编辑，无法安全合并。');
          this.protect(matches[0].id,controls[o.kind]||'*');
          this.note('同时检测到手动调整，已保护对应轨道');
        }
      }
    }
    s.snap=after;s.report('已更新工程',s.writes);
  }
}
module.exports={Recovery};
