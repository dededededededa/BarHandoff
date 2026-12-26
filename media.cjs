'use strict';
const fs=require('node:fs'),path=require('node:path'),https=require('node:https');
const dns=require('node:dns').promises,net=require('node:net');
const {createHash,randomUUID}=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {promisify}=require('node:util'),exec=promisify(require('node:child_process').execFile);
const MB=1024**2,MAX=128*MB;
const root=path.join(__dirname,'media');
const extPattern=/^\.(wav|mp3|m4a|ogg|flac|sf2|sf3)$/;
const fields=(type,description)=>({type,description});
const str=d=>fields('string',d),num=d=>fields('number',d);
const asset=str('素材库里的本地素材 id。来自添加参考曲、list_assets 或 download_asset。');
function spec(name,description,properties,required=[]){
  return {type:'function',name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},deferLoading:false};
}
const read=[
  spec('search_audio','联网搜索开放许可音频。用简短英文关键词，鼓包拆成多个关键词分别搜索。返回候选 id、作者、许可与来源。',{query:str('例如 808 kick 或 ambient pad'),limit:num('1 到 12，默认 6'),source:{type:'string',enum:['openverse','commons']},license:{type:'string',enum:['cc0','open']}},['query']),
  spec('list_assets','列出本工程已添加或下载的音频、参考曲和音色。可按标题或素材包过滤。',{query:str('部分文件名或素材包 id'),offset:num('从 0 开始')}),
  spec('analyze_reference','本机分析提供的参考曲或已下载音频，返回时间、节拍、调性和三和弦候选、瞬态和频谱能量。',{asset,offset:num('起点秒，默认 0'),seconds:num('分析长度，默认 240 秒，最长 600 秒')},['asset'])
];
const write=[
  spec('import_studio_soundfont','将本机编曲工作区中生成的 SF2/SF3 导入当前音色库。先查 list_soundfonts，已有相同库就直接使用。',{file:str('相对工作区的路径，如 instruments/example.sf2')},['file']),
  spec('download_asset','用户要求时按下载权限下载 search_audio 候选或公开 HTTPS 音频、SoundFont、ZIP 直链，最大 128 MB，返回可导入素材 id。',{source:str('候选 id 或 HTTPS 素材直链'),license:str('网页来源声明的许可，未知就写未确认'),page:str('原发布页地址')},['source']),
  spec('download_file','将用户要求的公开 HTTPS 文件直接保存到本机下载目录，适合 MIDI、RAR、7z、其他格式和大包。最大 2 GB。不执行、不解压、不自动导入。返回保存路径。',{source:str('公开 HTTPS 文件直链'),license:str('可选的许可信息')},['source']),
  spec('install_store_soundfont','从 AI DAW 音色商店安装已查询到的可下载 SoundFont，会在面板显示来源、体积和许可，等待用户确认。',{slug:str('先查询 search_soundfont_store 取得 slug')},['slug']),
  spec('import_asset','自动导入本地素材。音频省略 track 时新建独立轨道，start 是从 0 开始的绝对拍。sf2/sf3 导入音色库。',{asset,track:fields('integer','现有轨道 id，省略则新增'),name:str('新增轨道或音色名'),start:num('起始拍，默认 0')},['asset'])
];
const mediaSpecs=writable=>writable?[...read,...write]:read;
const mediaNames=new Set(mediaSpecs(true).map(t=>t.name));
const idOf=s=>createHash('sha256').update(s).digest('hex').slice(0,20);
const safeText=s=>String(s||'').replace(/<[^>]*>|[\u0000-\u001f]/g,' ').trim().slice(0,160);
const clean=s=>safeText(s).replace(/[\\/:*?"<>|]/g,'_').slice(0,80);
function webURL(value){
  const u=new URL(value);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.href.length>3200||
     net.isIP(u.hostname)||!/^[a-z0-9][-a-z0-9.]*\.[a-z]{2,}$/i.test(u.hostname)||
     /\.(?:local|localhost|internal|home|lan|test|invalid)$/i.test(u.hostname))throw Error('仅支持公开 HTTPS 素材直链');
  return u;
}
function publicV4(address){
  if(!net.isIPv4(address))return false;
  const [a,b]=address.split('.').map(Number);
  return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||
    a===192&&[0,168].includes(b)||a===100&&b>=64&&b<128);
}
async function receive(stream,limit){
  const chunks=[];let size=0;
  if(Number(stream.headers['content-length'])>limit){stream.resume();throw Error('文件过大')}
  for await(const part of stream){
    if((size+=part.length)>limit)throw Error('文件过大');
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}
async function openStream(value,signal,depth=0){
  const u=webURL(value);
  if(depth>4)throw Error('下载跳转过多');
  signal.throwIfAborted();
  const address=(await dns.lookup(u.hostname,{family:4})).address;
  if(!publicV4(address))throw Error('地址不属于可访问的公网素材站');
  const stream=await new Promise((resolve,reject)=>{
    https.get(u,{signal,agent:false,family:4,lookup:(_host,_opts,cb)=>cb(null,address,4),
      headers:{'User-Agent':'AI-DAW-CodexPanel/1.0 (music sample search)'}},resolve).on('error',reject);
  });
  if(stream.statusCode>=300&&stream.statusCode<400&&stream.headers.location){
    stream.destroy();return openStream(new URL(stream.headers.location,u),signal,depth+1);
  }
  if(stream.statusCode!==200){stream.destroy();throw Error(u.hostname+' 返回 '+stream.statusCode+'，请换来源或稍后重试')}
  return stream;
}
async function get(value,signal,limit=2*MB){
  return receive(await openStream(value,signal),limit);
}
const policies=['standard','ask','auto','off'];
const quotas=Object.freeze({
  normal:{files:12,calls:75},batch:{files:50,calls:300},unlimited:{files:Infinity,calls:Infinity}
});
function quota(value='normal'){
  if(typeof value!=='string'||!Object.hasOwn(quotas,value))throw Error('任务额度无效，请重新选择');
  return quotas[value];
}
function downloadPolicy(value){
  if(value===undefined)return 'standard';
  if(!policies.includes(value))throw Error('下载权限无效，请重新选择');
  return value;
}
async function authorizeDownload(session,data,trusted,raw=false){
  const level=downloadPolicy(session.downloadsPolicy);
  if(level==='off'||!session.edit)throw Error('当前已关闭下载。请用户在权限中修改。');
  if(level==='auto'||(level==='standard'&&trusted&&!raw))return;
  const detail=[data.title,data.url,data.page,data.license].filter(Boolean).join('\n');
  if(!await session.approve?.({type:raw?'下载文件到磁盘':'下载外部素材',cwd:raw?'仅保存，不自动运行或解压':'核对公开直链和来源后再允许',detail}))
    throw Error('未批准外部直链，本轮不要重试。');
}
const FILE_LIMIT=2048*MB;
async function saveStream(stream,folder,name,signal){
  if(Number(stream.headers['content-length'])>FILE_LIMIT){stream.destroy();throw Error('直接保存单个文件上限为 2 GB')}
  if(/^text\/html/i.test(stream.headers['content-type']||'')){stream.destroy();throw Error('这个链接返回了网页，请改用直接文件地址')}
  const safe=clean(name).replace(/[\u202a-\u202e\u2066-\u2069]/g,'').replace(/^[. ]+|[. ]+$/g,'')||'file';
  fs.mkdirSync(folder,{recursive:true});
  const dest=path.join(folder,randomUUID().slice(0,12)+'-'+safe);
  const part=dest+'.part';
  let size=0;
  try{
    await pipeline(stream,async function* (source){
      for await(const chunk of source){
        size+=chunk.length;
        if(size>FILE_LIMIT)throw Error('文件超出 2 GB');
        yield chunk;
      }
    },fs.createWriteStream(part,{flags:'wx'}),{signal});
    if(!size||stream.headers['content-length']&&size!==Number(stream.headers['content-length']))throw Error('下载文件为空或传输不完整');
    signal.throwIfAborted();
    if(process.platform==='win32')fs.writeFileSync(part+':Zone.Identifier','[ZoneTransfer]\r\nZoneId=3\r\n');
    fs.renameSync(part,dest);
    return {saved:dest,bytes:size,imported:false};
  }catch(e){
    fs.rmSync(part,{force:true});
    throw e;
  }
}
async function search({query,source,license,limit},signal){
  const q=safeText(query).slice(0,100);if(!q)throw Error('请提供关键词');
  const n=Math.max(1,Math.min(Math.trunc(limit)||6,12));
  const fetchList=async(base,params)=>{
    const timeout=AbortSignal.any([signal,AbortSignal.timeout(14000)]);
    const raw=await get(base+'?'+new URLSearchParams(params),timeout,4*MB);
    return JSON.parse(raw.toString());
  };
  const commons=async()=>{
    const data=await fetchList('https://commons.wikimedia.org/w/api.php',{action:'query',format:'json',generator:'search',gsrnamespace:'6',
      gsrsearch:q+' filetype:audio',gsrlimit:Math.min(36,n*3),prop:'imageinfo',iiprop:'url|size|extmetadata',
      iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl'});
    return Object.values(data.query?.pages||{}).map(p=>{
      const i=p.imageinfo?.[0]||{},m=i.extmetadata||{};
      return {title:p.title.replace(/^File:/,''),creator:m.Artist?.value,url:i.url,source:'commons',
        license:m.LicenseShortName?.value,license_url:m.LicenseUrl?.value,foreign_landing_url:i.descriptionurl,filesize:i.size};
    }).filter(a=>/CC0|public domain/i.test(a.license)||license==='open'&&/CC BY/i.test(a.license));
  };
  const open=async()=>{
    const data=await fetchList('https://api.openverse.org/v1/audio/',{q,page_size:n,license:license==='open'?'cc0,by,by-sa,pdm':'cc0'});
    return data.results||[];
  };
  let rows=[],error;
  for(const engine of source==='commons'?[commons]:source==='openverse'?[open]:[open,commons]){
    try{
      const data=await engine();
      for(const a of data){
        if(!a.url||a.filesize>MAX)continue;
        let u;try{u=webURL(a.url)}catch{continue}
        if(!extPattern.test(path.extname(u.pathname).toLowerCase()))continue;
        rows.push({id:'s'+idOf(u.href),title:safeText(a.title),creator:safeText(a.creator),
          license:safeText(a.license)+' '+safeText(a.license_version),license_url:a.license_url,
          page:a.foreign_landing_url,source:a.source,preview:u.pathname.includes('/previews/'),bytes:a.filesize,
          duration_ms:a.duration,url:u.href});
      }
      if(rows.length)break;
    }catch(e){error=e}
  }
  if(!rows.length&&error)throw error;
  return rows.slice(0,n);
}
async function helper(op,file,args,signal){
  try{
    const r=await exec('python.exe',['-I','-B',path.join(__dirname,'reference.py'),op,file,...args.map(String)],
      {windowsHide:true,timeout:105000,signal,maxBuffer:2*MB,encoding:'utf8'});
    return JSON.parse(r.stdout);
  }catch(e){
    if(signal.aborted)signal.throwIfAborted();
    const why=e.stderr?.match(/ValueError: (.{1,120})/)?.[1];
    throw Error(why||'音频解码或分析失败，请检查文件格式、FFmpeg 与 Python 环境。');
  }
}
function detect(buf){
  const magic=buf.toString('latin1',0,4),next=buf.toString('latin1',8,12);
  if(magic==='RIFF'&&next==='WAVE')return '.wav';
  if(magic==='RIFF'&&next==='sfbk'&&buf.length>=64&&buf.readUInt32LE(4)+8<=buf.length)return '.sf2';
  if(magic==='PK\x03\x04')return '.zip';
  if(magic==='fLaC')return '.flac';
  if(magic==='OggS')return '.ogg';
  if(buf.toString('ascii',4,8)==='ftyp')return '.m4a';
  if(magic.startsWith('ID3')||(buf[0]===255&&(buf[1]&0xe0)===0xe0))return '.mp3';
  throw Error('收到的内容不是支持的音频、SoundFont 或 ZIP，请用媒体直链，不能用登录页或分享页。');
}
const publicItem=({file,url,...fields})=>fields;
function directory(key,base=root){
  if(!/^[0-9a-f]{24}$/.test(key))throw Error('未知工程');
  return path.join(base,key);
}
class Library{
  constructor(key,base){
    this.dir=directory(key,base);
    this.index=path.join(this.dir,'library.json');
  }
  all(){
    if(!fs.existsSync(this.index))return [];
    return JSON.parse(fs.readFileSync(this.index,'utf8'));
  }
  update(rows){
    fs.mkdirSync(this.dir,{recursive:true});
    const map=new Map(this.all().map(a=>[a.id,a]));
    for(const a of rows)map.set(a.id,a);
    const items=Array.from(map.values());
    const kept=[...items.filter(x=>x.file),...items.filter(x=>!x.file).slice(-150)];
    fs.writeFileSync(this.index+'.new',JSON.stringify(kept,null,2));
    fs.renameSync(this.index+'.new',this.index);
  }
  local(id){
    const a=this.all().find(i=>i.id===id&&i.file);
    if(!a||path.basename(a.file)!==a.file||!extPattern.test(path.extname(a.file)))throw Error('未找到素材，请重新添加参考曲或列出素材');
    const file=path.join(this.dir,a.file);
    if(!fs.existsSync(file)||fs.lstatSync(file).isSymbolicLink())throw Error('素材文件不可用');
    return {...a,file};
  }
  list({query,offset}={}){
    const q=safeText(query).toLowerCase(),start=Math.max(0,Math.trunc(offset)||0);
    const items=this.all().filter(x=>x.file&&[x.id,x.title,x.pack].join(' ').toLowerCase().includes(q)).reverse();
    return {total:items.length,items:items.slice(start,start+32).map(publicItem)};
  }
  async save(buffer,meta,signal){
    if(buffer.length>MAX)throw Error('单个文件不能超过 128 MB');
    const ext=detect(buffer);
    fs.mkdirSync(this.dir,{recursive:true});
    const tmp=fs.mkdtempSync(path.join(this.dir,'incoming-'));
    const pack=ext==='.zip'?'z'+idOf(buffer):undefined;
    try{
      const raw=path.join(tmp,'source'+ext);
      fs.writeFileSync(raw,buffer,{flag:'wx'});
      const files=pack?await helper('unpack',raw,[tmp],signal):[{file:path.basename(raw),title:meta.title}];
      const prepared=[];
      for(const item of files){
        signal.throwIfAborted();
        const src=path.join(tmp,item.file);
        const bytes=pack?fs.readFileSync(src):buffer;
        let format;
        try{format=detect(bytes)}catch(e){if(pack)continue;throw e}
        if(format==='.zip')continue;
        if(format==='.sf2'&&/\.sf3$/i.test(item.title))format='.sf3';
        if(!pack&&!format.startsWith('.sf'))await helper('check',src,[],signal);
        const id='a'+idOf(bytes);
        const obj={...meta,id,pack,title:clean(item.title)||'素材',format,bytes:bytes.length};
        obj.file=id+format;prepared.push({obj,src});
      }
      signal.throwIfAborted();
      if(!prepared.length)throw Error('未发现支持的音频文件');
      for(const {src,obj} of prepared){
        const dest=path.join(this.dir,obj.file);
        if(!fs.existsSync(dest))fs.copyFileSync(src,dest,fs.constants.COPYFILE_EXCL);
      }
      this.update(prepared.map(p=>p.obj));
      return {pack,total:prepared.length,items:prepared.slice(0,32).map(p=>publicItem(p.obj))};
    }finally{
      // Only remove this call's generated staging directory and its own flat files.
      for(const file of fs.readdirSync(tmp))fs.unlinkSync(path.join(tmp,file));
      fs.rmdirSync(tmp);
    }
  }
  async execute(op,args,session){
    const {signal}=session;
    const write=writePermitted(op,session.edit);
    if(['download_asset','download_file','install_store_soundfont'].includes(op)&&downloadPolicy(session.downloadsPolicy)==='off')
      throw Error('当前已关闭下载。请用户在权限中修改。');
    if(op==='list_assets')return this.list(args);
    if(op==='import_studio_soundfont'&&write){
      const root=fs.realpathSync(path.join(__dirname,'work','studio'));
      if(typeof args.file!=='string'||path.isAbsolute(args.file)||args.file.includes(':')||!/^.+\.sf[23]$/i.test(args.file))
        throw Error('需要工作区内的 SF2 或 SF3 相对路径');
      if(args.file.split(/[\\/]/).includes('..'))throw Error('仅可导入工作区中的音色包');
      const file=fs.realpathSync(path.resolve(root,args.file));
      const rel=path.relative(root,file);
      if(rel.startsWith('..')||path.isAbsolute(rel)||!(/\.sf[23]$/i.test(file)))throw Error('仅可导入工作区中的音色包');
      const st=fs.statSync(file);
      if(!st.isFile()||st.size>MAX||st.nlink!==1)throw Error('需要普通音色文件，最大 128 MB');
      const bytes=fs.readFileSync(file);
      if(detect(bytes)!=='.sf2')throw Error('音色文件内容不正确');
      const name=clean(path.parse(file).name).slice(0,48);
      const found=(await session.daw.call('list_soundfonts')).libraries.find(x=>x.name===name);
      if(found){
        if(!found.file||!fs.readFileSync(found.file).equals(bytes))throw Error('已有同名不同内容的音色库，请先核对或重命名新文件');
        return {installed:true,id:found.id,presets:found.presets};
      }
      return session.commit('import_soundfont',{name,path:file},'导入工作区音色库 · '+name);
    }
    if(op==='search_audio'){
      session.report('搜索开放许可音频');
      const rows=await search(args,signal);
      if(rows.length)this.update(rows);
      return rows.map(publicItem);
    }
    if(op==='install_store_soundfont'&&write){
      const match=session.store?.get(args.slug);
      if(!match?.installable||match.blocked)throw Error('请先查询商店中能安装的音色，核对 slug');
      if(match.installed)return {installed:true,slug:match.slug};
      const size=match.size?(match.size/MB).toFixed(1)+' MB':'体积未知';
      if(!await session.approve?.({type:'下载并安装音色库',cwd:'AI DAW 音色商店',detail:[match.name,match.slug,size,match.license,match.homepage].join('\n')}))throw Error('未批准安装，本轮请勿重试');
      return session.commit('install_soundfont',{slug:match.slug,confirm:true},'安装音色库 · '+match.name);
    }
    if((op==='download_asset'||op==='download_file')&&write){
      const {source}=args;
      const hit=this.all().find(x=>x.id===source&&!x.file);
      let data=hit;
      let trusted=!!hit;
      if(!data){
        const u=webURL(source);
        const supplied=session.urls?.has(u.href);
        trusted=supplied;
        const license=supplied?'用户直链，许可待核对':safeText(args.license)||'许可待核对';
        const page=args.page?webURL(args.page).href:undefined;
        data={title:clean(decodeURIComponent(path.basename(u.pathname))),source:u.hostname,license,page,url:u.href};
      }
      await authorizeDownload(session,data,trusted,op==='download_file');
      const limit=quota(session.batch).files;
      if((session.downloads=(session.downloads||0)+1)>limit)throw Error('已达到本轮 '+limit+' 次下载额度。可在「权限」中调整下一轮额度。');
      session.report('下载素材 · '+data.title);
      if(op==='download_file'){
        const timeout=AbortSignal.any([signal,AbortSignal.timeout(12*60000)]);
        const stream=await openStream(data.url,timeout);
        return saveStream(stream,path.join(path.dirname(this.dir),'Downloads'),data.title,timeout);
      }
      const bytes=await get(data.url,AbortSignal.any([signal,AbortSignal.timeout(65000)]),MAX);
      return this.save(bytes,publicItem(data),signal);
    }
    const a=this.local(args.asset);
    if(op==='analyze_reference'){
      if(a.format.startsWith('.sf'))throw Error('请选择录音或歌曲进行分析');
      const offset=Number(args.offset??0),seconds=Number(args.seconds??240);
      if(!Number.isFinite(offset)||offset<0||offset>86400||!Number.isFinite(seconds)||seconds<=0||seconds>600)throw Error('请在 600 秒内分段分析');
      session.report('本机分析参考曲 · '+a.title);
      return {asset:a.id,title:a.title,...await helper('analyze',a.file,[offset,seconds],signal)};
    }
    if(op!=='import_asset'||!write)throw Error('无效的素材操作');
    const name=clean(args.name||a.title).slice(0,48);
    if(a.format.startsWith('.sf')){
      return session.commit('import_soundfont',{name,path:a.file},'导入音色库');
    }
    const start=Number(args.start??0);
    if(!Number.isFinite(start)||start<0||start>100000)throw Error('起始拍超出范围');
    const track=args.track;
    if(track!=null&&!session.snap.score.tracks.some(t=>t.id===track))throw Error('找不到目标轨道');
    if(a.pack)await helper('check',a.file,[],signal);
    let id=track;
    if(id==null){
      const old=new Set(session.snap.score.tracks.map(t=>t.id));
      await session.exec('add_track',{name});
      const added=session.snap.score.tracks.filter(t=>!old.has(t.id)&&t.name===name);
      if(added.length!==1)throw Error('无法确认新增轨道，请检查工程');
      id=added[0].id;
    }
    const before=new Set(session.snap.score.tracks.find(t=>t.id===id).clips.map(c=>c.id));
    await session.commit('import_audio',{track:id,start,path:a.file},'导入音频 · '+name);
    const clip=session.snap.score.tracks.find(t=>t.id===id)?.clips.find(c=>!before.has(c.id)&&c.kind==='audio');
    if(!clip)throw Error('未能核对新音频片段，请先读回工程，不要重复导入');
    return {title:a.title,asset:a.id,track:id,clip:clip.id,start:clip.start,length:clip.length};
  }
}
function writePermitted(op,edit){
  if(read.some(x=>x.name===op))return false;
  if(!edit||!write.some(x=>x.name===op))throw Error('只读模式不会下载或导入，请切换到可编曲');
  return true;
}
function suppliedURLs(text){
  const urls=new Set();
  for(const token of String(text).match(/https:\/\/[^\s<>"'，。；、！？）】]+/g)||[]){
    try{urls.add(webURL(token).href)}catch{}
  }
  return urls;
}
module.exports={Library,mediaSpecs,mediaNames,receive,MAX,detect,publicV4,webURL,suppliedURLs,search,downloadPolicy,authorizeDownload,saveStream,quota};
