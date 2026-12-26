'use strict';
// Use the installed frontend with its built-in demo switch enabled in memory.
// Every request stays inside the test. No live DAW or model connection.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
test('hand pans clips, empty lanes and piano without editing, even during playback',async()=>{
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
await p.addScriptTag({type:'module',content:fs.readFileSync('panel.js','utf8')+'\nwindow.releaseHand=installTimelineHand();'});
await p.waitForSelector('.ll-hand');


await p.getByText("先随便看看",{exact:true}).click();await p.waitForTimeout(200);
if(await p.getByText("知道了",{exact:true}).first().isVisible())await p.getByText("知道了",{exact:true}).first().click();
const hand=p.locator('.ll-hand');
const drag=async(x,y,xx,yy)=>{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(xx,yy,{steps:9});await p.mouse.up();await p.waitForTimeout(140)};
const stat=()=>p.evaluate(()=>({...Object.fromEntries(['.arrange','.piano','.ll-hand','.dock-pill'].map(s=>{let e=document.querySelector(s);return [s,e&&[e.scrollLeft,e.getBoundingClientRect().left,e.getAttribute('aria-pressed')]]})),clips:[...document.querySelectorAll('.clip')].map(e=>[e.style.left,e.style.width]),notes:document.querySelectorAll('.roll-note').length}));

// Draw one clip with the native brush for comparison.
await drag(335,120,575,120);
const original=(await stat()).clips;
assert.equal(original.length,1);
await hand.click();
await drag(532,120,312,150);
assert.equal((await stat())['.arrange'][0],220);
await drag(752,208,453,209);
assert.equal((await stat())['.arrange'][0],519);
await drag(300,263,920,260);
assert.equal((await stat())['.arrange'][0],0);
await p.mouse.dblclick(370,120);
assert.deepEqual((await stat()).clips,original);
await p.keyboard.press('Escape');
assert.equal(await hand.getAttribute('aria-pressed'),'false');
await hand.click();
await hand.click();
assert.equal(await hand.getAttribute('aria-pressed'),'false');
await hand.click();
await p.locator('.dock-tools .dock-btn').first().click();
assert.equal(await hand.getAttribute('aria-pressed'),'false');
await p.mouse.dblclick(370,120);
await p.waitForSelector('.piano');
const notes=(await stat()).notes;
await hand.click();
await p.keyboard.press('Space');
await p.waitForTimeout(240);
await drag(751,245,320,255);
const frames=await p.evaluate(async()=>{
  const samples=[],view=document.querySelector('.piano'),ruler=document.querySelector('.ruler-inner');
  for(let i=0;i<12;i++){
    await new Promise(resolve=>requestAnimationFrame(resolve));
    samples.push([view.scrollLeft,new DOMMatrix(getComputedStyle(ruler).transform).m41]);
  }
  return samples;
});
for(const frame of frames)assert.deepEqual(frame,[431,-431]);
await drag(751,245,320,255);
await p.keyboard.press('Space');
await p.waitForTimeout(350);
assert.equal((await stat())['.piano'][0],862);
assert.equal((await stat()).notes,notes);
await p.evaluate(()=>window.releaseHand());
assert.equal(await p.locator('.ll-hand,.ll-pan-mode,.ll-pan-pinned').count(),0);
assert.deepEqual(errs,[]);
}finally{await b.close()}
});
