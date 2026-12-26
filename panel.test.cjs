'use strict';
// A standalone, unpaired copy of the UI. No DAW or model requests leave this test.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {chromium}=require('playwright');
const list={model:'base',models:[
  {id:'base',label:'GPT-6.3-Astra',effort:'medium',efforts:['low','medium','high','xhigh','persistent']},
  {id:'mini',label:'Model B',effort:'low',efforts:['low','medium']},
  {id:'fixed',label:'Model C',effort:null,efforts:[null]}
]};
test('choices persist across panel reloads, follow supported levels and reach the send payload',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
  try{
    const page=await browser.newPage({viewport:{width:320,height:620}});
    page.setDefaultTimeout(4500);
    const errors=[],sends=[],refs=[];
    const state={key:'demo',score:{name:'练习',tempo:88,tracks:5,notes:105},messages:[],busy:false,canReplay:true};
    let fail=false,decision=null;
    const files={items:[{id:'abc',title:'示例.wav',format:'.wav',bytes:300,source:'本地添加'}],total:1};
    page.on('pageerror',e=>errors.push(e.message));
    const source=require('./client-source.cjs')();
    await page.route('**/*',async route=>{
      const r=route.request(),url=new URL(r.url());
      if(url.hostname==='mock.test')return route.fulfill({contentType:'text/html; charset=utf-8',body:
        '<body style="margin:0;background:#25242a"><div style="display:flex;height:100vh"></div><script type="module">'+source+
        '\nwindow.events={};mount(document.querySelector("div"),undefined,{on:(name,cb)=>{window.events[name]=cb;return ()=>{}}})</script></body>'});
      const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Private-Network':'true'};
      if(r.method()==='OPTIONS')return route.fulfill({headers,status:204});
      if(url.pathname==='/models')return route.fulfill({headers,status:fail?503:200,json:list});
      if(url.pathname==='/reference'){
        refs.push(url.search?Object.fromEntries(url.searchParams):r.postDataJSON());
        return route.fulfill({headers,json:state});
      }
      if(url.pathname==='/access'){
        const body=r.postDataJSON();
        if(body.enabled&&!body.confirmed)return route.fulfill({headers,status:400,json:{error:'missing confirmation'}});
        state.grantId=body.enabled?'mock-approval':null;
        if(!state.grantId)state.busy=false;
        return route.fulfill({headers,json:{grantId:state.grantId}});
      }
      if(url.pathname==='/attach'||url.pathname==='/library')return route.fulfill({headers,json:files});
      if(url.pathname==='/approval'){decision=r.postDataJSON();delete state.approval;state.busy=false}
      if(url.pathname==='/send'){
        const body=r.postDataJSON();sends.push(body);
        state.messages=[{role:'assistant',model:body.model,effort:body.effort,text:'收到'}];state.busy=true;
        if(body.general||body.fullOnce)state.approval={id:'test',type:body.fullOnce?'使用完全访问':'修改文件',cwd:'studio',detail:'测试.txt'};
      }
      if(url.pathname==='/stop')state.busy=false;
      return route.fulfill({headers,json:state});
    });
    await page.goto('http://mock.test');
    const model=page.locator('#model'),effort=page.locator('#effort'),input=page.locator('#prompt');
    await page.waitForSelector('#model:enabled');
    assert.equal(await model.inputValue(),'base');assert.equal(await effort.inputValue(),'medium');
    await effort.selectOption('persistent');await model.selectOption('mini');
    assert.equal(await effort.inputValue(),'low');assert.equal(await effort.locator('option').count(),2);
    await effort.selectOption('medium');await page.reload();
    await page.waitForSelector('#model:enabled');
    assert.equal(await model.inputValue(),'mini');assert.equal(await effort.inputValue(),'medium');
    await model.selectOption('fixed');assert.ok(await effort.isDisabled());
    await model.selectOption('base');assert.equal(await effort.inputValue(),'persistent');
    await effort.selectOption('high');await page.click('#mode');
    await input.fill('只读核对');await input.press('Enter');
    await page.waitForSelector('.used');
    assert.deepEqual(sends,[{model:'base',effort:'high',key:'demo',text:'只读核对',mode:'read',batch:'batch'}]);
    assert.ok(await model.isDisabled());assert.ok(await effort.isDisabled());
    assert.match(await page.innerText('.used'),/base · 高/);
    // Even without full access, settings stay open over successive busy polls.
    state.messages=[
      {role:'user',text:'**保留输入**'},
      {role:'assistant',text:'### 三、现在工程的问题\n\n- **和弦**：第33–36小节\n- **低音**：Round Sub\n\n**先不用花钱买插件。**这轮只查资料。\n\n|轨道|说明|\n|---|---|\n|鼓|**逐击**|\n\n[来源](https://example.com) \u0060*.wav\u0060 C#4\n\n<img src="https://example.com/x" onerror="throw Error()">'},
      {role:'assistant',busy:true,text:'面板的本轮工具额度已用完。**下一步'}
    ];
    await page.waitForSelector('.quotaJump');
    assert.equal(await page.innerText('.user .body'),'**保留输入**');
    assert.equal(await page.innerText('.answer h3'),'三、现在工程的问题');
    assert.deepEqual(await page.locator('.answer li strong').allTextContents(),['和弦','低音']);
    assert.equal(await page.innerText('.answer td strong'),'逐击');
    assert.equal(await page.innerText('.answer code'),'*.wav');
    assert.equal(await page.locator('.answer img,.answer script').count(),0);
    assert.equal(await page.locator('.answer .link').count(),1);
    assert.doesNotMatch((await page.locator('.answer').allTextContents()).join(''),/\*\*|###/);
    await page.click('.quotaJump');await page.waitForTimeout(550);
    assert.equal(await page.isVisible('#batch'),true);
    assert.equal(await page.isVisible('#accessOptions'),false);
    await page.selectOption('#batch','normal');
    assert.match(await page.innerText('#quotaHint'),/已保存/);
    await page.click('#cancelAccess');
    assert.equal(sends[0].batch,'batch');
    state.messages[2].text+='**';
    await page.waitForSelector('.assistant:last-child strong');
    await page.click('#send');await page.waitForSelector('#model:enabled');
    fail=true;await page.reload();await page.waitForSelector('#settingsNote:not(:empty)');
    await input.fill('不要丢失我的草稿');await input.press('Enter');assert.equal(sends.length,1);
    fail=false;await page.click('#access');await page.click('#reload');await page.waitForSelector('#model:enabled');
    await page.click('#cancelAccess');
    assert.equal(await input.inputValue(),'不要丢失我的草稿');
    await page.click('#showUrl');
    await page.fill('#refLink','分享 https://media.example.org/watch?v=123 试听');
    await page.press('#refLink','Enter');
    await page.waitForSelector('#urlRef',{state:'hidden'});
    assert.equal(refs.at(-1).url,'https://media.example.org/watch?v=123');
    await page.evaluate(()=>{
      const d=new DataTransfer();d.setData('text/uri-list','# video\nhttps://media.example.org/song');
      document.querySelector('body>div').shadowRoot.getElementById('dropRef').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:d}));
    });
    await page.waitForSelector('#pickRef:enabled');
    assert.equal(refs.at(-1).url,'https://media.example.org/song');
    await page.evaluate(()=>{
      const d=new DataTransfer();d.items.add(new File(['mock'],'视频.mp4',{type:'video/mp4'}));
      document.querySelector('body>div').shadowRoot.getElementById('dropRef').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:d}));
    });
    await page.waitForSelector('#pickRef:enabled');
    assert.equal(refs.at(-1).title,'视频.mp4');
    await page.evaluate(()=>{
      const drop=window.events['tauri://drag-drop'];
      drop({payload:{position:{x:900,y:10},paths:['D:\\other.mp3']}});
      drop({payload:{position:{x:100,y:45},paths:['D:\\本机.mp3']}});
    });
    await page.waitForSelector('#pickRef:enabled');
    assert.equal(refs.at(-1).native,'D:\\本机.mp3');
    assert.equal(refs.length,4);
    assert.ok(refs.every(q=>q.action==='split'));
    await page.click('#replay');
    await page.waitForSelector('#replayOptions');
    await page.uncheck('#keepVocal');
    await page.fill('#replayBpm','155');
    await page.fill('#refLink','https://media.example.org/remake');
    await page.click('#getRef');
    await page.waitForSelector('#replayOptions',{state:'hidden'});
    assert.equal(refs.at(-1).action,'replay');
    assert.equal(refs.at(-1).keepVocal,false);
    assert.equal(refs.at(-1).bpm,155);
    await page.click('#replay');
    await page.check('#keepVocal');
    await page.fill('#replayBpm','');
    await page.setInputFiles('#refFile',{name:'新曲.wav',mimeType:'audio/wav',buffer:Buffer.from('fixture')});
    await page.waitForSelector('#replayOptions',{state:'hidden'});
    assert.equal(refs.at(-1).keepVocal,'true');
    assert.equal(refs.at(-1).bpm,undefined);
    assert.equal(refs.at(-1).action,'replay');
    assert.equal(await input.inputValue(),'不要丢失我的草稿');
    assert.equal(sends.length,1);
    assert.equal(await effort.inputValue(),'high');
    const checkLayout=async()=>{
      for(const width of [260,320,370,380,480]){
        await page.setViewportSize({width,height:570});
        for(const selector of ['.choices','.bottom','#dropRef','.wrap']){
          assert.ok(await page.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth),selector+' width '+width);
        }
        const [history,tools,prompt,modelBox,effortBox,send]=await Promise.all(
          ['#chat','#dropRef','#prompt','#model','#effort','#send'].map(s=>page.locator(s).boundingBox()));
        assert.ok(history.height>=310&&tools.height<=50,'compact toolbar leaves room for chat');
        assert.ok(modelBox.y>=prompt.y+prompt.height&&modelBox.x+modelBox.width<=effortBox.x);
        assert.ok(effortBox.x+effortBox.width<=send.x&&send.x+send.width>width-40);
        assert.ok(Math.abs(effortBox.y-send.y)<4&&Math.abs(modelBox.y-send.y)<4);
      }
    };
    await checkLayout();
    await input.fill('');
    await page.setInputFiles('#file',{name:'示例.wav',mimeType:'audio/wav',buffer:Buffer.from('test')});
    await page.waitForFunction(()=>document.querySelector('body>div').shadowRoot.querySelector('textarea').value.includes('abc'));
    assert.equal(sends.length,1);
    await input.fill('');await page.click('#assets');
    await page.getByText('导入',{exact:true}).click();
    assert.match(await input.inputValue(),/abc.*独立新轨/);
    await input.fill('工作区测试');await page.click('#access');
    await page.check('input[name=scope][value=workspace]');await page.click('#applyAccess');
    assert.equal(await page.innerText('#mode'),'工作区');await page.click('#send');
    await page.getByText('拒绝',{exact:true}).click();
    await page.waitForSelector('#model:enabled');
    assert.equal(sends[1].general,true);assert.deepEqual(decision,{id:'test',key:'demo',allow:false});
    await page.click('#mode');assert.equal(await page.innerText('#mode'),'只读');
    assert.equal(sends[1].downloadsPolicy,'auto');
    await page.click('#access');
    await page.check('input[name=downloads][value=ask]');
    await page.selectOption('#batch','unlimited');
    await page.check('input[name=scope][value=music]');
    await page.click('#applyAccess');
    await page.reload();await page.waitForSelector('#model:enabled');
    await page.click('#access');
    assert.ok(await page.isChecked('input[name=downloads][value=ask]'));
    await page.check('input[name=scope][value=full]');
    await page.click('#cancelAccess');await page.click('#access');
    assert.ok(await page.isChecked('input[name=downloads][value=ask]'));
    assert.ok(await page.isChecked('input[name=scope][value=music]'));
    await page.check('input[name=scope][value=full]');
    await page.click('#applyAccess');assert.match(await page.innerText('#generalNote'),/下一条消息将请求完全访问/);
    await input.fill('模拟请求');await page.click('#send');
    await page.getByText('拒绝',{exact:true}).click();await page.waitForSelector('#model:enabled');
    assert.equal(sends[2].fullOnce,true);assert.equal(sends[2].downloadsPolicy,'ask');
    assert.equal(sends[2].batch,'unlimited');
    await page.click('#access');assert.ok(await page.isChecked('input[name=downloads][value=ask]'));
    await page.click('#cancelAccess');
    await input.fill('已恢复');await page.click('#send');await page.waitForSelector('#send.running');
    assert.equal(sends[3].fullOnce,undefined);assert.equal(sends[3].general,undefined);
    assert.equal(sends[3].downloadsPolicy,'ask');
    await page.click('#send');await page.waitForSelector('#model:enabled');
    await page.click('#access');await page.check('input[name=scope][value=always]');
    assert.ok(await page.isDisabled('#applyAccess'));
    await page.check('#ackFull');await page.click('#applyAccess');
    await page.waitForSelector('#permissions',{state:'hidden'});
    const cleanComposer=async()=>{
      assert.equal(await page.isVisible('#persistBar'),false);
      assert.equal(await page.isVisible('#disableFull'),false);
      assert.doesNotMatch(await page.innerText('.wrap'),/完全访问|持续授权|极高强度可能/);
      assert.equal(await page.isVisible('#access'),true);
    };
    await effort.selectOption('xhigh');await cleanComposer();await checkLayout();
    await input.fill('保留我的草稿');
    await page.getByRole('button',{name:'侧栏设置与权限'}).click();
    assert.ok(await page.isVisible('#disableFull'));
    assert.ok(await page.isChecked('input[name=scope][value=always]'));
    await page.keyboard.press('Escape');await cleanComposer();
    assert.equal(await input.inputValue(),'保留我的草稿');
    for(const key of ['demo','demo2']){
      state.key=key;
      await page.reload();await page.waitForSelector('#model:enabled');
      await cleanComposer();
      assert.equal(await effort.inputValue(),'xhigh');
      await input.fill('测试保持授权');await page.click('#send');
      await page.waitForSelector('#send.running');
      assert.equal(sends.at(-1).grantId,'mock-approval');
      assert.equal(sends.at(-1).fullOnce,undefined);
      if(key==='demo'){await page.click('#send');await page.waitForSelector('#model:enabled')}
    }
    await page.click('#access');
    await page.waitForSelector('#busyAccess');
    assert.equal(await page.isVisible('#applyAccess'),false);
    assert.equal(await page.isVisible('#batch'),true);
    await page.selectOption('#batch','batch');
    await page.keyboard.press('Escape');
    await page.reload();await page.waitForSelector('#send.running');
    await page.click('#access');
    assert.equal(await page.inputValue('#batch'),'batch');
    assert.equal(state.grantId,'mock-approval');
    await page.waitForTimeout(520);
    assert.ok(await page.isVisible('#disableFull'));
    await page.click('#disableFull');await page.waitForSelector('#model:enabled');
    assert.equal(state.grantId,null);
    await cleanComposer();
    await page.reload();await page.waitForSelector('#model:enabled');
    await page.click('#access');assert.equal(await page.isVisible('#disableFull'),false);
    assert.ok(await page.isChecked('input[name=scope][value=music]'));
    await page.click('#cancelAccess');
    await input.fill('确认已恢复');await page.click('#send');await page.waitForSelector('#send.running');
    assert.equal(sends.at(-1).batch,'batch');
    assert.equal(sends.at(-1).grantId,undefined);assert.equal(sends.at(-1).general,undefined);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
});
