'use strict';
// Use the installed frontend with its built-in demo switch enabled in memory.
// Every request stays inside the test. No live DAW or model connection.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
test('1.9.2 dense view keeps the live beat, ruler and playhead aligned without repainting every event',async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--mute-audio']});
try{const p=await b.newPage({viewport:{width:1280,height:768},locale:'zh-CN'});p.setDefaultTimeout(7500);
const base=path.join(process.env.LOCALAPPDATA,'AI DAW','web');
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route('**/*',async route=>{
 const u=new URL(route.request().url()),name=u.pathname==='/'?'index.html':u.pathname.slice(1);
 if(u.hostname!=='sandbox.test'||!(/^(?:index\.html|logo\.svg|assets\/[a-zA-Z0-9_.-]+\.(?:css|js))$/.test(name)))return route.abort();
 const f=path.join(base,name);
 if(name.startsWith('assets/i18n-')&&name.endsWith('.js')){
   const src=fs.readFileSync(f,'utf8').replace('function F(){return!1}function or(', 'function F(){return!0}function or(');
   return route.fulfill({contentType:'text/javascript; charset=utf-8',body:src});
 }
 return route.fulfill({path:f});
});
await p.goto('http://sandbox.test/#/arrange');
await p.waitForTimeout(750);
await p.getByText("先随便看看",{exact:true}).click();await p.waitForTimeout(160);
if(await p.getByText("知道了",{exact:true}).first().isVisible())await p.getByText("知道了",{exact:true}).first().click();
await p.waitForSelector('.arrange');
await p.addScriptTag({type:'module',content:fs.readFileSync('panel.js','utf8')+'\nwindow.clockTest=installTimelineClock;'});
await p.waitForFunction(()=>!!window.clockTest);
const results=await p.evaluate(async()=>{
 const host=await import('/assets/index-D_E7kyq7.js'),v=await import('/assets/_plugin-vue_export-helper-BNtf1mAD.js');
 const project=(await import('/assets/project-CLKVMLIS.js')).t(),tr=host.G(),line=host.J();
 const raw=()=>Object.getOwnPropertyDescriptor(tr,'positionBeats').value,original=raw();
 const step=()=>new Promise(r=>requestAnimationFrame(r));
 project.stopProjectSync();
 const song=JSON.parse(JSON.stringify(project.project));
 song.tracks[0].clips=Array.from({length:212},(_,i)=>({id:700+i,start:i/2,length:0.5,notes:Array.from({length:6},(_,j)=>({
   pitch:58+j,velocity:80,start:0,duration:0.4,volume:127,id:1000+i*6+j
 }))}));
 await project.replaceWith(song);await step();
 const remove=window.clockTest({vue:{watch:v.N,shallowRef:v.G,markRaw:v.B}});
 await step();await step();
 const active=raw()!==original,clips=document.querySelectorAll('.lanes .clip').length;
 let count=0,wrong=0;
 const off=v.N(()=>tr.positionBeats,()=>count++,{flush:'sync'});
 tr.playing=true;
 for(let i=1;i<=48;i++){tr.positionFrames=i*1000;if(tr.positionBeats!==original.value)wrong++}
 const upfront=count;
 await step();
 const aligned=()=>['.lanes .playhead','.playhead-tick'].every(sel=>Math.abs(parseFloat(document.querySelector(sel)?.style.left)-original.value*line.zoom)<.01);
 const moving=aligned();
 tr.positionFrames=65000;tr.playing=false;
 const stopped=aligned()&&count>upfront,atStop=count;
 await new Promise(r=>setTimeout(r,160));
 const stable=atStop===count;
 off();remove();
 return {active,clips,wrong,upfront,moving,stopped,stable,restored:raw()===original};
});
assert.deepEqual(results,{active:true,clips:212,wrong:0,upfront:0,moving:true,stopped:true,stable:true,restored:true});
assert.deepEqual(errs,[]);
}finally{await b.close()}
});
