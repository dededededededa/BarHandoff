'use strict';
const fs=require('node:fs'),path=require('node:path');
const {pipeline}=require('node:stream/promises');
const {createHash}=require('node:crypto');
const {execFile}=require('node:child_process');
const {Library,webURL,downloadPolicy}=require('./media.cjs');
const {EditSession}=require('./workstation.cjs');

const LIMIT=2*1024**3;
const parts=[['drums','鼓'],['bass','贝斯'],['vocals','人声'],['other','其他伴奏']];
const formats=/\.(mp4|mov|m4v|mkv|avi|webm|flv|ts|wmv|mpg|mpeg|wav|aif|aiff|m4a|mp3|flac|ogg|oga|opus|aac|wma|amr|caf)$/i;
const clean=s=>String(s).replace(/[\x00-\x1f\\/:*?"<>|[\]\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,34);
function validateInput(input){
  if(input.mode!=='edit')throw Error('请切换至「可编曲」后再添加参考曲。');
  if(![undefined,'split','replay'].includes(input.action))throw Error('请选择拆轨或重演。');
  if(input.action==='replay'){
    if(typeof input.keepVocal!=='boolean')throw Error('请选择是否保留原唱。');
    if(input.bpm!=null&&!(Number.isFinite(input.bpm)&&input.bpm>=30&&input.bpm<=260))
      throw Error('重演速度可留空，或输入 30 到 260 BPM。');
  }
  if(input.url){
    const u=webURL(input.url);
    if(downloadPolicy(input.downloadsPolicy)==='off')throw Error('已关闭下载。请在「权限」中开启，或添加本机文件。');
    if(/\.(ncm|qmc\w*|mflac)$/i.test(u.pathname))throw Error('无法处理加密会员文件，请使用可导入的普通音频。');
    return;
  }
  if(!formats.test(input.title))throw Error('请拖入普通视频或音频文件。暂不支持 NCM 等加密文件。');
  if(input.native){
    const file=input.native;
    if(typeof file!=='string'||!/^[a-z]:[\\/][^:]+$/i.test(file)||path.basename(file)!==input.title||
       !fs.lstatSync(file).isFile()||fs.statSync(file).size>LIMIT)throw Error('请选择本机不超过 2 GB 的音视频文件。');
  }
}
function stage(lib){
  fs.mkdirSync(lib.dir,{recursive:true});
  return fs.mkdtempSync(path.join(lib.dir,'reference-'));
}
function cleanup(tmp){
  for(const f of fs.readdirSync(tmp,{withFileTypes:true}))if(f.isFile())fs.unlinkSync(path.join(tmp,f.name));
  fs.rmdirSync(tmp);
}
async function upload(req,tmp){
  const size=Number(req.headers['content-length']);
  if(size>LIMIT){req.resume();throw Error('文件超过 2 GB。')}
  let total=0;
  await pipeline(req,async function* (body){
    for await(const chunk of body){
      total+=chunk.length;
      if(total>LIMIT)throw Error('文件超过 2 GB。');
      yield chunk;
    }
  },fs.createWriteStream(path.join(tmp,'input'),{flags:'wx'}));
  if(!total||Number.isFinite(size)&&total!==size)throw Error('文件为空或传输中断。');
}
function run(exe,args,{signal,timeout,stdin='',progress,reason}){
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const p=execFile(exe,args,{windowsHide:true,encoding:'utf8',timeout,maxBuffer:1024*1024},(e,out)=>{
      signal.removeEventListener('abort',stop);
      if(signal.aborted)return reject(Error('已停止处理。'));
      if(e)return reject(Error(e.code==='ENOENT'?'未找到 '+exe:e.killed?'处理超时，请换短一些的文件。':reason));
      resolve(out);
    });
    function stop(){p.kill()}
    signal.addEventListener('abort',stop,{once:true});
    p.stdin.on('error',()=>{});p.stdin.end(stdin);
    if(progress)p.stdout.on('data',b=>{
      const n=Number(String(b).trim().split(/\s+/).pop());
      if(n>=0&&n<=100)progress(n);
    });
  });
}
async function download(input,tmp,signal,approve,report){
  const u=webURL(input.url);
  if(input.downloadsPolicy!=='auto'&&!await approve({type:'下载参考曲',cwd:u.hostname,
    detail:(input.action==='replay'?'提取音频并生成独立 MIDI 重演工程。':'提取音频后写入参考曲和四条分轨。')+'\n'+u.origin+u.pathname.slice(0,250)}))throw Error('已取消下载。');
  report('解析公开网页并下载音频 · '+u.hostname);
  const out=await run('python.exe',['-I','-B',path.join(__dirname,'public_media.py'),path.join(tmp,'input')],
    {signal,timeout:12*60000,stdin:u.href,reason:'网页提取失败，请换本机视频或公开媒体直链。'});
  const result=JSON.parse(out);
  if(result.error)throw Error(result.error);
  return result.title;
}
async function extract(source,tmp,signal){
  const out=path.join(tmp,'mix.wav');
  await run('ffmpeg.exe',['-hide_banner','-nostdin','-v','error','-xerror','-n',
    '-protocol_whitelist','file','-format_whitelist','mov,matroska,webm,mp3,wav,ogg,aac,flac,avi,flv,mpegts,mpeg,asf,aiff,amr,caf',
    '-i',source,'-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1','-ac','2','-ar','44100','-t','601',
    '-c:a','pcm_s16le',out],{signal,timeout:240000,reason:'无法提取音频，请检查文件是否有声音、损坏或受保护。'});
  const size=fs.statSync(out).size;
  if(size>600*176400+1024)throw Error('参考曲超过 10 分钟，请先截取要学习的部分。');
  if(size<17640)throw Error('音频太短，请选择至少 0.1 秒的素材。');
  return out;
}
async function separate(source,model,tmp,signal,report){
  report('本机四分轨 · 准备模型');
  await run('python.exe',['-I','-B',path.join(__dirname,'split_reference.py'),source,model,tmp],{
    signal,timeout:45*60000,progress:n=>report('分离鼓、贝斯、人声和其他伴奏 · '+n+'%'),
    reason:'分轨失败，请检查 AI DAW 的 HTDemucs 模型、可用内存和磁盘空间。'});
}
async function keep(lib,files,signal){
  // Only PCM WAVs created by this job can enter the project this way.
  const rows=[];
  for(const [src,title,kind] of files){
    const hash=createHash('sha256');
    for await(const chunk of fs.createReadStream(src,{signal}))hash.update(chunk);
    const id='a'+hash.digest('hex').slice(0,20),file=id+'.wav';
    const dest=path.join(lib.dir,file);
    const bytes=fs.statSync(src).size;
    if(!fs.existsSync(dest))fs.renameSync(src,dest);
    else if(fs.lstatSync(dest).isSymbolicLink()||fs.statSync(dest).size!==bytes)throw Error('已保存的素材异常，请检查本地素材库。');
    rows.push({title,source:kind,format:'.wav',bytes,id,file});
  }
  lib.update(rows);
  return rows;
}
function summary(a){
  const tempo=a.tempo_estimate,key=a.key_candidates_correlation?.[0]?.[1]?.replace(' minor',' 小调').replace(' major',' 大调');
  const chords=a.triad_estimates_seconds?.slice(0,8).map(p=>p[1]).join(' → ');
  const bands=a.energy_percent_25_125_350_2000_6000_11025Hz;
  return [a.analyzed_seconds+' 秒 · '+(tempo?tempo.bpm+' BPM':'节拍不明显')+' · '+(key||'调性不确定'),
    chords?'开头和弦估计  '+chords:'',a.warning||'',
    bands?'低频能量占比（25–125 Hz）约 '+bands[0]+'%':''].filter(Boolean).join('\n');
}
// A template's instrument can coexist with audio. Never overwrite notes, route a
// reference through a custom mix, or label a whole 'other' stem as one instrument.
function emptyReferenceTrack(score,part){
  const names={
    mix:['参考曲','原曲'],drums:['鼓组','鼓','Drums'],bass:['低音','贝斯','Bass'],
    vocals:['人声','主唱','Vocals'],other:['其他伴奏','其他','Other']
  }[part];
  const matches=score.tracks.filter(t=>names?.includes(t.name.trim())&&
    t.clips?.length===0&&!t.note_count&&!t.effects?.length&&!t.sends?.length&&t.output==null&&
    !t.mixer?.mute&&!t.mixer?.solo&&!t.mixer?.gain_db&&!t.mixer?.pan);
  if(matches.length===1)return matches[0];
}
async function makeReplay({input,daw,tmp,lib,signal,report,analysis,title}){
  const bpm=input.bpm??analysis.tempo_estimate?.bpm;
  if(!bpm)throw Error('没有识别出稳定速度。请在「重演」里填入 BPM 再试。');
  const fonts=await daw.call('list_soundfonts');
  const bank=!!fonts.libraries?.some(f=>f.id==='32841f39'&&f.presets?.length===6);
  const folder=fs.mkdtempSync(path.join(lib.dir,'replay-'));
  const stems=Object.fromEntries(parts.map(([p])=>[p,path.join(tmp,p+'.wav')]));
  const project=path.join(folder,'重演.json'),midi=path.join(folder,'重演.mid');
  const spec={stems,bpm,title,keepVocal:input.keepVocal,bank};
  report('检测节奏与和声音高');
  await run('python.exe',['-I','-B',path.join(__dirname,'replay.py'),folder],{signal,timeout:15*60000,
    stdin:JSON.stringify(spec),progress:n=>report(n<30?'识别打击乐与重音':n<55?'提取低音音高':n<90?'转写旋律与和声':'生成独立工程和 MIDI'),
    reason:'没有生成重演工程，请检查 Basic Pitch、本机 Python 和音频中是否有清晰的伴奏。'});
  const raw=fs.readFileSync(project),score=JSON.parse(raw);
  const instruments=score.tracks.filter(t=>t.instrument);
  const vocals=score.tracks.filter(t=>!t.instrument);
  const count=instruments.reduce((sum,t)=>sum+t.clips.reduce((n,c)=>n+c.notes.length,0),0);
  if(!count||!fs.statSync(midi).size||instruments.some(t=>t.clips.some(c=>c.audio))||
    vocals.length>Number(input.keepVocal)||vocals.some(t=>t.id!==7||t.clips.some(c=>c.audio?.path!==path.join(folder,'原唱.wav'))))
    throw Error('重演音轨校验失败，请保留当前工程。');
  return {project,title,hash:createHash('sha256').update(raw).digest('hex'),
    summary:'独立重演草稿 · '+bpm+' BPM · '+instruments.length+' 轨乐器 · '+count+' 个音符\n'+
      instruments.map(t=>t.name).join('、')+'由'+(bank?'本地 Ice Room 音色库':'内置乐器')+'演奏。'+
      (vocals.length?'原唱可单独静音。':'没有引用录音。')+'\n速度、音高和乐器分工为估计。当前工程未修改。\n'+project+'\n'+midi};
}
async function processReference({input,daw,snapshot,signal,report,approve,delta,tmp,lib=new Library(snapshot.key)}){
  tmp??=stage(lib);
  const session=new EditSession(daw,snapshot,true,signal,report,'',lib);
  let completed=0;
  try{
    validateInput(input);
    const model=(await daw.call('list_models')).find(m=>m.id==='htdemucs-ort-v1');
    if(!model?.installed||!model.path||!fs.existsSync(model.path))
      throw Error('请先在 AI DAW 管理器的「可下载」中安装 HTDemucs 四分轨模型。');
    const name=input.url?await download(input,tmp,signal,approve,report):input.title;
    const title=clean(path.parse(name).name)||'参考曲';
    report('提取第一条音轨 · 44.1 kHz 立体声');
    const wav=await extract(input.native||path.join(tmp,'input'),tmp,signal);
    const [mix]=await keep(lib,[[wav,title,'参考曲']],signal);
    const source=lib.local(mix.id).file;
    report('分析速度、调性与和弦');
    const analysis=await session.exec('analyze_reference',{asset:mix.id,seconds:600});
    const result='「'+title+'」· 本机分析估计\n'+summary(analysis)+'\n原曲素材 ID  '+mix.id;
    delta(result);
    if(analysis.warning)throw Error('音频近乎静音，已保留在素材库，未写入工程。');
    await session.guard();
    const disk=fs.statfsSync(tmp);
    if(disk.bsize*disk.bavail<(input.action==='replay'?6:4)*mix.bytes+8*1024**2)throw Error('本机剩余空间不足以处理分轨，请先释放磁盘空间。');
    await separate(source,model.path,tmp,signal,report);
    if(input.action==='replay'){
      await session.guard();
      const replay=await makeReplay({input,daw,tmp,lib,signal,report,analysis,title});
      signal.throwIfAborted();
      return {text:result+'\n\n'+replay.summary,replay,writes:0};
    }
    const stems=await keep(lib,parts.map(([file,tag])=>[path.join(tmp,file+'.wav'),tag+' · '+title,'HTDemucs 分轨']),signal);
    await session.guard();
    const tracks=[],reused=[];
    for(const [index,row] of [mix,...stems].entries()){
      const name=index?row.title:'参考曲 · '+title;
      const target=emptyReferenceTrack(session.snap.score,index?parts[index-1][0]:'mix');
      const item=await session.exec('import_asset',{asset:row.id,name,start:0,track:target?.id});
      if(target)reused.push(target.name);
      completed++;
      tracks.push(item.track);
      if(index===0)await session.exec('set_mute',{track:item.track,on:true});
    }
    if(!tracks.every(id=>session.snap.score.tracks.find(t=>t.id===id)?.clips.some(c=>c.kind==='audio'&&c.start===0))||
      !session.snap.score.tracks.find(t=>t.id===tracks[0])?.mixer.mute)throw Error('请在编排区核对导入的轨道和静音状态。');
    return {text:result+'\n\n已从第 1 小节对齐原曲和四条音频分轨。原曲已静音，分轨可分别独奏。'+
      (reused.length?'\n已复用空轨「'+reused.join('、')+'」。':'')+
      '\n轨道 ID（原曲、鼓、贝斯、人声、其他）  '+tracks.join(' / '),writes:session.writes};
  }catch(e){
    const msg=signal.aborted?'已停止处理。':e.message;
    throw Object.assign(Error(msg+(session.writes?' 已导入 '+completed+' 条音轨，请先核对编排区，可逐步撤销。':'')),{writes:session.writes});
  }finally{cleanup(tmp)}
}
module.exports={processReference,validateInput,stage,upload,cleanup,extract,separate,summary,emptyReferenceTrack};
