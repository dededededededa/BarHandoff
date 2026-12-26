'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {Library,webURL,publicV4,detect,mediaSpecs,suppliedURLs}=require('./media.cjs');
const {threadOptions}=require('./codex.cjs');
const {authorizeDownload,downloadPolicy,saveStream}=require('./media.cjs');
const {Readable}=require('node:stream');
const {EditSession}=require('./workstation.cjs');
const audio=require('./test-audio.cjs')();
const key='0123456789abcdef01234567';
const signal=new AbortController().signal,report=()=>{};
const temporary=()=>fs.mkdtempSync(path.join(os.tmpdir(),'music-audit-'));
test('batch settings change the actual music tool quota without relaxing read-only',async()=>{
  const {quota}=require('./media.cjs');
  for(const [level,limit,files] of [['normal',75,12],['batch',300,50],['unlimited',Infinity,Infinity]]){
    assert.equal(quota(level).files,files);
    const session=new EditSession({call:async()=>true},{key},false,signal,report);
    session.batch=level;
    await assert.rejects(session.run('download_file',{}),/只读/);
    session.calls=Math.min(500,limit-1);
    assert.equal(await session.run('get_transport',{}),true);
    if(isFinite(limit))await assert.rejects(session.run('get_transport',{}),/次数上限/);
    else assert.equal(await session.run('get_transport',{}),true);
  }
  assert.throws(()=>quota('invalid'));
});
test('policy is explicit and read-only always wins over downloads or native access',async()=>{
  for(const policy of ['standard','auto','ask','off']){
    for(const trusted of [true,false])for(const raw of [true,false]){
      let prompted=0;
      const s={edit:true,downloadsPolicy:policy,approve:async()=>{prompted++;return true}};
      const run=()=>authorizeDownload(s,{title:'test',url:'https://example.org/audio.wav'},trusted,raw);
      if(policy==='off')await assert.rejects(run(),/关闭下载/);else await run();
      assert.equal(prompted,Number(policy==='ask'||(policy==='standard'&&(!trusted||raw))));
      s.edit=false;await assert.rejects(run(),/关闭下载/);
    }
  }
  assert.throws(()=>downloadPolicy('unknown'));
  const config={writable:true,general:true,fullOnce:true,tools:[]};
  assert.equal(threadOptions(config).sandbox,'danger-full-access');
  assert.equal(threadOptions({...config,writable:false}).sandbox,'read-only');
  assert.equal(threadOptions({...config,fullOnce:false}).sandbox,'workspace-write');
});
test('binary files stay in the download folder, no execution, page or partial files',async()=>{
  const dir=temporary();
  const stream=(headers={})=>Object.assign(Readable.from([Buffer.from('MThd')]),{headers});
  const first=await saveStream(stream(),dir,'../beat.mid',signal);
  assert.equal(path.dirname(first.saved),dir);
  assert.equal(first.imported,false);
  assert.equal(fs.readFileSync(first.saved,'utf8'),'MThd');
  await assert.rejects(saveStream(stream({'content-type':'text/html'}),dir,'wrong.mid',signal),/网页/);
  await assert.rejects(saveStream(stream({'content-length':'700'}),dir,'bad.mid',signal),/不完整/);
  const cancel=new AbortController();cancel.abort();
  await assert.rejects(saveStream(stream(),dir,'abort.mid',cancel.signal));
  assert.equal(fs.readdirSync(dir).length,1);
});
test('restrict formats and downloads, expose no raw import paths',()=>{
  for(const url of ['file:///x','http://example.net/a','https://u:p@example.com','https://localhost','https://10.0.0.1','https://foo.local:1234/a'])assert.throws(()=>webURL(url));
  for(const ip of ['127.0.0.1','169.254.0.1','192.168.1.1','172.16.0.2','10.0.0.1','::1'])assert.equal(publicV4(ip),false);
  assert.equal(suppliedURLs('下载 https://example.com/test.wav，导入。').has('https://example.com/test.wav'),true);
  assert.throws(()=>detect(Buffer.from('<html>redirect')));
  assert.throws(()=>new Library('../unauthorized'));
  assert.equal(mediaSpecs(false).some(x=>x.name==='download_asset'||x.name==='import_asset'),false);
  assert.ok(mediaSpecs(true).every(x=>!x.inputSchema.properties.path));
  const limited=threadOptions({writable:false,general:true,tools:[]});
  assert.equal(limited.sandbox,'read-only');assert.deepEqual(limited.environments,[]);
  const standard=threadOptions({writable:true,general:true,tools:[]});
  assert.equal(standard.approvalPolicy,'untrusted');assert.equal(standard.config.web_search,'live');
});
test('read-only, cancellation and concurrent edits protect the score',async()=>{
  const library=new Library(key,temporary()),snap={key,version:'before',score:{tracks:[]}};
  const daw={snapshot:async()=>({...snap,version:'manual'}),call(){throw Error('should not run')}};
  const readonly=new EditSession(daw,snap,false,signal,report,'',library);
  await assert.rejects(readonly.run('download_asset',{source:'s1'}),/只读/);
  await assert.rejects(readonly.run('import_asset',{asset:'a1'}),/只读/);
  const session=new EditSession(daw,snap,true,signal,report,'',library);
  await assert.rejects(session.run('download_asset',{source:'https://example.com/a.wav'}),/未批准外部直链/);
  session.store=new Map([['piano',{slug:'piano',installable:true,size:120000}]]);
  await assert.rejects(session.run('install_store_soundfont',{slug:'piano'}),/未批准安装/);
  session.approve=async()=>true;
  await assert.rejects(session.run('install_store_soundfont',{slug:'piano'}),/手动编辑/);
  assert.equal(session.stale,true);
  const clean=new EditSession(daw,snap,true,signal,report,'',library);
  await assert.rejects(clean.run('import_audio',{path:'file'}),/不允许/);
  const result=await library.save(fs.readFileSync(audio),{title:'example.wav'},signal);
  await assert.rejects(clean.run('import_asset',{asset:result.items[0].id}),/手动/);
  assert.equal(clean.writes,0);
  assert.equal(session.writes,0);
});
test('ZIP ignores non-audio and archive paths, analysis detects known 88 BPM D minor test piece',async()=>{
  const tmp=temporary(),zip=path.join(tmp,'test.zip');
  execFileSync('python.exe',['-I','-B','-c',
    'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1],"w",compression=8);z.write(sys.argv[2],"../outside.wav");z.writestr("../ignore.exe","not audio");z.close()',
    zip,audio],{windowsHide:true});
  const library=new Library(key,tmp);
  const saved=await library.save(fs.readFileSync(zip),{title:'test.zip'},signal);
  assert.equal(saved.total,1);
  assert.equal(fs.existsSync(path.join(tmp,'outside.wav')),false);
  const asset=saved.items[0].id;
  assert.equal(library.list({query:saved.pack}).items[0].id,asset);
  assert.ok(library.local(asset).file.startsWith(library.dir+path.sep));
  const result=await library.execute('analyze_reference',{asset},{signal,report,edit:false});
  assert.ok(Math.abs(result.tempo_estimate.bpm-88)<1);
  assert.equal(result.key_candidates_correlation[0][1],'D minor');
  assert.deepEqual(result.triad_estimates_seconds.map(c=>c[1]),['Dm','A#','Gm','A']);
  await assert.rejects(library.execute('analyze_reference',{asset,seconds:800},{signal,report,edit:false}));
});
