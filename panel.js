// Self-contained AI DAW client extension. The native pane also works without the 1.9.x shortcut.
const URL='http://127.0.0.1:50796';
const KEY='__INSTALL_KEY__';
const CSS=`*{box-sizing:border-box} :host{font:13px/1.55 "Segoe UI","Microsoft YaHei UI",sans-serif;--base:rgb(var(--md-surface,37 36 42));--ink:rgb(var(--md-on-surface,235 232 244));--purple:rgb(var(--md-primary,203 186 255));--faint:color-mix(in srgb,var(--ink) 64%,transparent);--edge:color-mix(in srgb,var(--ink) 12%,transparent);--tile:color-mix(in srgb,var(--ink) 5%,transparent);color:var(--ink);user-select:text}
.wrap{display:flex;flex-direction:column;min-width:0;min-height:0;flex:1;width:100%;overflow:hidden;position:relative;container-type:inline-size}
header,.topic,.bottom,.compose,.idea,.name{display:flex;align-items:center;gap:8px}
header{padding:10px 13px 7px}header strong{font-size:15px;letter-spacing:.1px}header strong span{font-size:13px;font-weight:500}
button,textarea{font:inherit;color:inherit;background:none;outline:none;border:none}
button{cursor:pointer;border-radius:9px;font-size:12px;padding:5px 8px;line-height:1.45;user-select:none}
button:hover,button:focus-visible{background:var(--tile);color:var(--purple)}
button:disabled{opacity:.4;cursor:default}
#online{width:7px;height:7px;border-radius:50%;background:#ca9b68;flex-shrink:0}
#online.live{background:#5bcc9f;box-shadow:0 0 0 3px #5bcc9f1a}
svg{display:block;flex:none;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
#origin{color:var(--faint);margin-left:auto}
#access,#fresh{display:grid;place-items:center;padding:0;width:28px;height:28px;color:var(--ink)}
#origin[hidden]+#access{margin-left:auto}
#access:hover,#fresh:hover{color:var(--purple)}
#fresh svg{width:18px;height:18px}
.topic{padding:3px 13px 11px;border-bottom:1px solid var(--edge);font-size:11px;justify-content:space-between;flex-wrap:wrap}
#project{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--purple)}
#metrics{white-space:nowrap;color:var(--faint);font-variant-numeric:tabular-nums}
#chat{flex:1;overflow-y:auto;overflow-x:hidden;padding:0 14px 12px;scrollbar-width:thin;scrollbar-color:var(--edge) transparent;overscroll-behavior:contain}
.welcome{margin:auto;min-height:100%;max-width:285px;display:flex;flex-direction:column;justify-content:center;padding:24px 4px 12px}
h2{font-size:19px;font-weight:600;margin:10px 0 6px;letter-spacing:.6px}
p{font-size:13px;line-height:1.8;color:var(--faint);margin:0 0 16px}
.idea{color:var(--ink);font-size:13px;padding:10px 13px;justify-content:space-between;width:100%;margin-bottom:7px;border:1px solid var(--edge);border-radius:11px;text-align:left}
.idea:hover,.idea span{border-color:var(--purple);color:var(--purple)}
.wave{display:flex;align-items:center;gap:3px;height:32px}.wave b{height:10px;width:4px;border-radius:6px;background:var(--purple)}.wave b:nth-child(2){height:19px}.wave b:nth-child(3){height:31px}.wave b:nth-child(4){height:14px}.wave b:nth-child(5){height:23px}.wave b:nth-child(6){height:15px}
article{margin:16px 0;overflow-wrap:anywhere}.user{border-radius:14px 14px 3px 14px;background:color-mix(in srgb,var(--purple) 14%,transparent);padding:9px 13px;width:fit-content;max-width:93%;margin-left:auto}
article label{display:block;font-size:12px;color:var(--purple);font-weight:600;margin:0 0 6px}
.body{white-space:pre-wrap;line-height:1.7;font-size:13px}.writes{display:block;color:var(--faint);font-size:11px;margin-top:8px}
.answer{white-space:normal;line-height:1.68;min-width:0}
.answer p{margin:0 0 .7em;color:inherit;font:inherit}
.answer :is(h1,h2,h3,h4,h5,h6){margin:1em 0 .45em;font-size:14px;line-height:1.45;letter-spacing:0;font-weight:650}
.answer :is(h1,h2){font-size:15px}
.answer strong{font-weight:700}
.answer :is(ul,ol){margin:.4em 0 .9em;padding-left:1.45em}
.answer li{margin:.32em 0}.answer li::marker{color:var(--purple)}
.answer :is(li,blockquote)>:last-child,.answer>:last-child{margin-bottom:0}
.answer>:first-child{margin-top:0}
.answer blockquote{padding:.25em .8em;border-left:3px solid var(--purple);color:var(--faint);margin:.65em 0}
.answer code{font:12px/1.55 Consolas,monospace;background:var(--tile);border-radius:4px;padding:.08em .26em;white-space:pre-wrap}
.answer pre,.answer .grid-scroll{max-width:100%;overflow-x:auto;margin:8px 0;scrollbar-width:thin}
.answer pre{padding:9px 11px;background:var(--tile);border-radius:9px}
.answer pre code{padding:0;background:none;white-space:pre}
.answer table{border-collapse:collapse;font-size:12px;min-width:100%}
.answer :is(td,th){padding:5px 7px;border:1px solid var(--edge);text-align:left;min-width:4em}
.answer th{background:var(--tile)}.answer hr{border:0;border-top:1px solid var(--edge);margin:13px 0}
.answer button.link{display:inline;padding:0 3px;font:inherit;word-break:normal;overflow-wrap:anywhere}
.quotaJump{color:var(--purple);border:1px solid var(--edge);margin-top:9px}
#notice,.warn{color:var(--ink);font-size:12px;line-height:1.6;padding:9px 10px;background:#dba43920;border-radius:8px;overflow-wrap:anywhere}
#notice{margin:4px 12px}#notice:empty{display:none}
.pulse{background:var(--purple);height:4px;width:23px;border-radius:5px;animation:glow .8s ease-in-out infinite alternate}
@keyframes glow{to{opacity:.22}}.compose{margin:0 10px 10px;background:var(--tile);border:1px solid var(--edge);border-radius:16px;flex-direction:column;gap:0;align-items:stretch;flex:none}
.compose:focus-within{border-color:var(--purple)}
.choices{display:flex;align-items:center;justify-content:flex-end;margin-left:auto;min-width:0;gap:2px}
.choice{display:grid;gap:3px;min-width:0;font-size:11px;color:var(--faint);position:relative}
.choice:after{content:'';position:absolute;right:11px;bottom:14px;width:5px;height:5px;border:solid var(--purple);border-width:0 1.5px 1.5px 0;transform:rotate(45deg);pointer-events:none}
select{display:block;font:500 12px/1.4 "Segoe UI","Microsoft YaHei UI",sans-serif;appearance:none;min-width:0;width:100%;height:32px;padding:0 22px 0 9px;cursor:pointer;background:var(--tile);color:var(--ink);border-radius:9px;border:1px solid var(--edge);text-overflow:ellipsis}
select:enabled:hover,select:focus-visible{border-color:var(--purple);outline:none}
select:disabled{opacity:.7;cursor:default}
option{color:var(--ink);background:var(--base)}
.choices .choice{display:flex;max-width:100%;flex:0 1 auto}
.choices .choice:last-child{flex:none}
.choices .choice:after{right:8px;bottom:13px;width:4px;height:4px;border-color:var(--faint)}
.choices select{height:29px;padding:0 19px 0 7px;border:0;background:transparent;field-sizing:content;width:auto;max-width:100%;font-weight:500}
.choices select:is(:enabled:hover,:focus-visible){background:var(--tile);color:var(--purple)}
.choices select:focus-visible{outline:1px solid var(--purple)}
#reload{color:var(--purple);background:var(--tile);margin-top:6px}
#settingsNote{margin:0 13px 6px;color:var(--faint);font-size:11px;overflow-wrap:anywhere}
#settingsNote:empty{display:none}
.used{color:var(--faint);font-size:11px;font-weight:400;margin-left:7px}
.resources{display:flex;align-items:center;justify-content:space-between;gap:1px;flex:none;padding:7px 10px;border-top:1px solid var(--edge)}
.resources button,#attach{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:6px;color:var(--ink);font-size:12px}
.resources button svg,#attach svg{color:var(--purple)}
.resources button:hover,.resources button.active,.resources button[aria-expanded=true],#attach:hover{color:var(--purple);background:var(--tile)}
#attach{color:var(--faint);flex:none}
#attach svg{width:17px;height:17px}
#generalNote{font-size:11px;color:var(--faint);margin:0 13px 6px}
#library,#confirm{overflow:auto;max-height:43%;background:var(--tile);margin:5px 10px 0;border-radius:11px;flex-shrink:0;padding:9px 11px;scrollbar-width:thin}
#library:empty,#confirm:empty,#generalNote:empty{display:none}
#library .entry{border-bottom:1px solid var(--edge);padding:8px 0;overflow-wrap:anywhere}
.entry strong,.entry small{display:block}.entry small,#library small{color:var(--faint);font-size:11px}
.entry button,#library>button,#confirm button,.link{color:var(--purple);padding:4px 6px}
.link{white-space:normal;text-align:left;word-break:break-all;text-decoration:underline;background:var(--tile)}
.entry audio{display:block;width:100%;height:36px;margin:4px 0}
#confirm{border:1px solid #dfaf68}#confirm pre{white-space:pre-wrap;word-break:break-all;user-select:text;font:12px/1.5 Consolas,monospace}
#dropRef.over:after{content:'松开以导入参考曲\\A 自动提取音频、分析并分成四轨';white-space:pre-line;line-height:2;text-align:center;position:absolute;inset:9px;z-index:3;pointer-events:none;display:grid;place-content:center;border:2px dashed var(--purple);border-radius:16px;background:color-mix(in srgb,var(--base) 95%,transparent);color:var(--purple);font-size:14px;font-weight:600}
#urlRef:not([hidden]){flex:none;display:flex;align-items:center;margin:0 10px 7px;gap:3px}
#urlRef input{flex:1;min-width:0;padding:6px 8px;background:var(--tile);color:var(--ink);border:1px solid var(--edge);border-radius:8px;font:inherit}
#getRef{color:var(--purple)}
#refStatus:not(:empty){padding:0 13px 6px;font-size:12px;color:var(--purple);overflow-wrap:anywhere}
#dropRef.over.replay:after{content:'松开以重新演奏 · 生成独立 MIDI 工程'}
#replayOptions{flex:none;margin:0 10px 7px;padding:7px 9px;background:var(--tile);border-radius:10px;font-size:12px;line-height:1.6}
#replayOptions>div{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap}
#replayOptions label{display:inline-flex;align-items:center;white-space:nowrap;gap:4px}
#replayBpm{width:64px;min-width:0;padding:3px;background:var(--base);border:1px solid var(--edge);border-radius:6px;color:var(--ink);font:inherit}
#keepVocal{accent-color:var(--purple)}
#replayFile,#openReplay{background:var(--purple);color:var(--base);font-weight:600}
#openReplay{flex:none;margin:0 10px 7px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
@container (max-width:410px){.resources .long{display:none}.resources button{padding:5px 4px;gap:3px}}
@container (max-width:300px){.resources button svg{display:none}}
#persistBar:not([hidden]){display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;border-radius:10px;margin:12px 0;padding:8px 10px;background:#e79e3b20;font-size:12px}
#disableFull{color:var(--ink);border:1px solid #e79e3b88;font-weight:600}
#persistWarning{margin-top:8px;padding:9px 11px;font-size:12px;background:#e79e3b20;border-radius:9px}
#persistWarning input{accent-color:var(--purple);vertical-align:middle;margin-right:6px}
#accessError{font-size:12px;color:var(--ink);padding:7px 4px}
#accessError:empty{display:none}
#permissions{position:absolute;inset:0;z-index:4;overflow:auto;background:var(--base);padding:15px 16px;scrollbar-width:thin}
#permissions[hidden]{display:none}
#permissions h2{margin:0;font-size:17px;display:flex;align-items:center;justify-content:space-between}
#cancelAccess{color:var(--faint);font-size:20px;line-height:1.2}
#permissions h3{font-size:13px;margin:18px 0 8px;color:var(--purple)}
#permissions p{font-size:11px;margin:8px 0;line-height:1.6}
#quotaBox{margin-top:14px;padding:12px;border:1px solid var(--edge);border-radius:12px;background:var(--tile)}
#quotaBox label{font-size:13px;font-weight:600;color:var(--ink);gap:8px}
#quotaBox select{background:var(--base);height:36px;padding-right:27px}
#quotaBox p{margin:6px 0 0}
#quotaBox:focus-within{border-color:var(--purple)}
#quotaBox .resumeChoice{display:flex;align-items:center;margin-top:10px;font-size:12px}
#autoContinue{accent-color:var(--purple);margin:0}.recovery{font-size:12px;color:var(--faint);margin-top:8px;line-height:1.6}
.group{border:1px solid var(--edge);border-radius:13px;overflow:hidden}
.group label{display:flex;align-items:center;gap:10px;cursor:pointer;padding:9px 11px;line-height:1.5}
.group label+label{border-top:1px solid var(--edge)}
.group label:has(input:checked){background:color-mix(in srgb,var(--purple) 12%,transparent)}
.group input{margin:0;accent-color:var(--purple);width:15px;height:15px;flex-shrink:0}
.group small{display:block;font-size:11px;color:var(--faint);margin-top:1px}
.group label:hover{background:var(--tile)}
.permissionActions{display:flex;justify-content:space-between;padding:12px 0;gap:8px;position:sticky;bottom:-15px;background:var(--base)}
#applyAccess{padding:7px 24px;background:var(--purple);color:rgb(var(--md-on-primary,36 24 66));font-weight:600}
textarea{width:100%;resize:none;line-height:1.55;padding:11px 12px 4px;font-size:13px;display:block;user-select:text}
textarea::placeholder{color:var(--faint)}.bottom{gap:4px;padding:4px 7px 7px}
#mode{flex:none;color:var(--purple);padding:4px 6px}
#mode.view{background:var(--edge);color:var(--ink)}
#send{flex:none;width:31px;height:31px;border-radius:50%;background:var(--purple);color:rgb(var(--md-on-primary,36 24 66));font-weight:bold;display:grid;place-items:center;padding:0}
#send svg{width:18px;height:18px;stroke-width:2.2}
#send.running svg{display:none}#send.running:before{content:'';width:10px;height:10px;background:currentColor;border-radius:2px}
@container (max-width:365px){#attach:has(+ #mode:not([hidden])) span{display:none}}
@container (max-width:319px){
  .resources button{padding:6px 4px;gap:4px}
  .resources .long,#attach span{display:none}
  .bottom,.choices{gap:1px}
  .choices select{padding-left:3px;padding-right:14px}
  .choices .choice:after{right:6px}
  #mode{font-size:11px;padding:4px 3px}
}
@container (max-width:259px){
  .resources button svg{display:none}
  .bottom{flex-wrap:wrap}
  .choices{flex:1 1 105px}
}`;
const template=`<div class="wrap">
<header><div id="online"></div><strong>Codex <span>编曲</span></strong>
<button id="origin" title="切回原来的写歌智能体">原面板</button>
<button id="access" title="侧栏设置与权限" aria-label="侧栏设置与权限" aria-controls="permissions" aria-expanded="false">
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l.7-2h4.6l.7 2 2 1.2 2.2-.4 2.3 4-1.6 1.6v1.2l1.6 1.6-2.3 4-2.2-.4-2 1.2-.7 2H9.7L9 19l-2-1.2-2.2.4-2.3-4 1.6-1.6v-1.2L2.5 9.8l2.3-4 2.2.4z"/><circle cx="12" cy="12" r="3.4"/></svg></button>
<button id="fresh" title="另开对话，音乐工程保持不变" aria-label="新对话"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg></button></header>
<div class="topic"><span id="project">连接当前工程…</span><span id="metrics"></span></div>
<div id="chat"></div><div id="notice" role="status"></div>
<div id="confirm"></div>
<div id="library"></div>
<div class="resources" id="dropRef" role="group" aria-label="参考曲和素材">
<button id="pickRef" title="点击选择或拖入音视频，自动提取、分析并分成四轨。最多 2 GB、10 分钟。">
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4"/></svg>拆轨</button>
<button id="replay" title="提取音符，用乐器重新演奏，另建独立工程" aria-expanded="false" aria-controls="replayOptions">
<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="M9 4v16m6-16v16"/><path fill="currentColor" d="M7.7 5h2.6v8H7.7zm6 0h2.6v8h-2.6z"/></svg>重演</button>
<button id="showUrl" title="粘贴网页或音视频链接，自动分析和分轨" aria-label="粘贴链接" aria-expanded="false" aria-controls="urlRef">
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.6.5l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7M14 11a5 5 0 0 0-7.6-.5l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7"/></svg><span><span class="long">粘贴</span>链接</span></button>
<button id="assets" title="试听、分析或导入本工程的素材" aria-controls="library" aria-expanded="false">
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18"/></svg>素材库</button>
<button id="web" title="填写联网检索示例，编辑后发送" aria-label="联网搜索">
<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5"/><path d="M2.5 12h19"/></svg><span><span class="long">联网</span>搜索</span></button>
</div>
<div id="replayOptions" hidden>
<div><button id="replayFile">选文件</button><label><input id="keepVocal" type="checkbox" checked>保留原唱</label><label>BPM<input id="replayBpm" type="number" min="30" max="260" step="0.1" placeholder="自动"></label></div>
也可拖入音视频或粘贴链接。用乐器演奏，另存 MIDI 和独立工程。</div>
<div id="urlRef" hidden><input id="refLink" aria-label="参考曲链接" placeholder="公开网页或音视频直链" autocomplete="off" spellcheck="false"><button id="getRef">导入分轨</button></div>
<button id="openReplay" hidden></button>
<input id="refFile" type="file" hidden accept="video/*,audio/*,.mkv,.mov,.webm,.flac,.m4a,.aiff,.opus,.avi,.ts">
<div id="refStatus" role="status"></div>
<input id="file" type="file" hidden accept=".mp3,.wav,.m4a,.ogg,.flac,.sf2,.sf3,.zip">
<div id="generalNote"></div>
<div id="settingsNote" role="status"></div>
<div class="compose"><textarea id="prompt" rows="2" maxlength="5000" aria-label="给 Codex 发送消息" title="Enter 发送 · Shift + Enter 换行" placeholder="描述想改的地方…"></textarea>
<div class="bottom">
<button id="attach" title="添加素材到本机素材库，暂不导入或分轨" aria-label="添加素材">
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20.5 11.5-8.9 8.9a6 6 0 0 1-8.5-8.5l9.3-9.3a4 4 0 0 1 5.7 5.7l-9.3 9.3a2 2 0 0 1-2.8-2.8l8.5-8.5"/></svg><span>添加素材</span></button>
<button id="mode" title="点击切换只读和可编曲模式">可编曲</button>
<div class="choices">
<label class="choice"><select id="model" aria-label="模型" disabled><option>正在读取…</option></select></label>
<label class="choice"><select id="effort" aria-label="思考强度" disabled><option>强度</option></select></label>
</div>
<button id="send" disabled aria-label="发送"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg></button>
</div></div>
<section id="permissions" hidden aria-label="侧栏设置与权限">
<h2>侧栏设置<button id="cancelAccess" aria-label="取消并返回">×</button></h2>
<div id="quotaBox">
<label class="choice">任务额度<select id="batch" aria-describedby="quotaHint">
<option value="normal">标准 · 75 次音乐工具 / 12 次下载</option>
<option value="batch">批量 · 300 次音乐工具 / 50 次下载</option>
<option value="unlimited">不限次数</option>
</select></label>
<label class="resumeChoice"><input id="autoContinue" type="checkbox" checked>编曲时自动分批继续</label>
<p>有进展时自动接续，最多 8 批音乐工具。下载额度不重置，仍有超时和文件大小限制。</p>
<p id="quotaHint" role="status">自动保存，下条消息生效。</p>
</div>
<div id="persistBar" hidden><strong>持续完全访问已开启</strong><button id="disableFull" title="关闭持续授权并停止正在使用它的任务">关闭完全访问</button></div>
<div id="accessError" role="alert"></div>
<p id="busyAccess" hidden>当前任务沿用原额度。访问权限和下载偏好可在任务结束后修改。</p>
<div id="accessOptions">
<h3>访问权限</h3>
<div class="group">
<label><input type="radio" name="scope" value="always"><span>持续完全访问 · 直到手动关闭<small>所有工程共用。换工程、重开面板和重启软件后仍然有效。</small></span></label>
<label><input type="radio" name="scope" value="full"><span>完全访问 · 仅下一条消息<small>可读写工作区外的文件、运行系统命令和联网。发送后需再确认。</small></span></label>
<label><input type="radio" name="scope" value="read"><span>只读<small>暂停下载和工程编辑。</small></span></label>
<label><input type="radio" name="scope" value="music"><span>可编曲<small>编辑轨道、管理素材，无需开放电脑文件权限。</small></span></label>
<label><input type="radio" name="scope" value="workspace"><span>常规 Codex<small>增加工作区文件和命令工具，按请求确认。</small></span></label>
</div>
<div id="persistWarning" hidden><label><input type="checkbox" id="ackFull">我确认持续授权。Codex 可以用当前 Windows 用户的权限读写或删除工作区外的文件、运行命令和联网，无需逐条授权。下载偏好无法限制系统命令。</label></div>
<h3>下载文件</h3>
<div class="group">
<label><input type="radio" name="downloads" value="auto"><span>自动下载<small>按你的要求从公开 HTTPS 直链下载，免逐次确认。</small></span></label>
<label><input type="radio" name="downloads" value="standard"><span>确认外链和普通文件<small>素材库候选和你发的素材直链可直接下载。</small></span></label>
<label><input type="radio" name="downloads" value="ask"><span>每次下载前确认</span></label>
<label><input type="radio" name="downloads" value="off"><span>关闭下载<small>仍可联网搜索、分析和使用本地素材。</small></span></label>
</div>
<p>下载偏好会保留。素材导入上限 128 MB，其他格式或大文件可直接保存，单文件上限 2 GB。商店安装仍需确认。</p>
<button id="reload" title="重新读取 Codex 可用模型">↻ 刷新模型列表</button>
<p id="reloadStatus" role="status"></p>
<div class="permissionActions"><button id="resetAccess">恢复保守设置</button><button id="applyAccess">应用</button></div>
</div></section></div>`;
const presets=[
  ['找素材并导入','联网找一颗带 CC0 许可的深沉 808 底鼓，允许使用试听样本，下载后放在独立的新轨上，从第 1 小节开始。告诉我作者和来源。'],
  ['看我刚改了什么','先查我最近的手动操作，告诉我改了哪一轨，再给一句编曲建议。先不要改。'],
  ['给鼓加点变化','保留其他轨道，给第 8 小节最后一拍的踩镲加一个轻巧的收尾。先检查已有音符，别叠在一起。']
];
const prefKey='aidaw.codex.music.selection.v1';
const effortNames=new Map(Object.entries({none:'关闭',minimal:'最低',low:'低',medium:'中',high:'高',xhigh:'极高',max:'最大',ultra:'超强',persistent:'持续'}));
const effortName=e=>effortNames.get(e)||e||'模型默认';
const effortNotes={
  xhigh:'极高强度可能等待更久，单次最多 15 分钟。',
  max:'最大强度适合复杂编曲，单次最多 15 分钟。',
  ultra:'超强模式可能自动分派子任务，单次最多 15 分钟。',
  persistent:'持续模式适合长任务，本面板单次最多 15 分钟。'
};
async function post(path,data={}){
  const r=await fetch(URL+'/'+path,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
    headers:{'Content-Type':'application/json','X-Daw-Codex':KEY},body:JSON.stringify(data),
    signal:AbortSignal.timeout(path==='state'?12000:19000)});
  const result=await r.json();
  if(!r.ok)throw Error(result.error||'面板版本已变化，请重新打开 AI DAW。');
  return result;
}
function mount(host,original,api){
  const root=host.attachShadow({mode:'open'});
  root.innerHTML='<style>'+CSS+'</style>'+template;
  const $=id=>root.getElementById(id), input=$('prompt'), chat=$('chat');
  let data=null,mode='edit',timer=null,prev='',stopped=false,doing=false,online=false,n=0,lastN=0;
  let general=false,mediaURL,approvalId,libraryRev=0;
  const policyKey='aidaw.codex.downloads.v1';
  let downloadsPolicy='auto',batch='batch',fullOnce=false;
  try{$('autoContinue').checked=localStorage.getItem(policyKey+'.continue')!=='off'}catch{}
  try{const v=localStorage.getItem(policyKey+'.batch');if(['normal','batch','unlimited'].includes(v))batch=v}catch{}
  try{const v=localStorage.getItem(policyKey);if(['auto','standard','ask','off'].includes(v))downloadsPolicy=v}catch{}
  const modelBox=$('model'),effortBox=$('effort');
  let catalog=null,loading=false,prefs={},settingsWarning='',actionWarning='';
  try{const saved=JSON.parse(localStorage.getItem(prefKey));if(typeof saved?.id==='string')prefs=saved}catch{}
  const drafts=new Map();
  function element(tag,cls,txt,parent){
    const x=document.createElement(tag);x.className=cls;x.textContent=txt;parent.append(x);return x
  }
  function setText(s){input.value=s;resize();input.focus()}
  function suggest(s){setText(input.value.trim()?input.value.trim()+'\n'+s:s)}
  function closeLibrary(){
    libraryRev++;$('library').replaceChildren();$('assets').classList.remove('active');
    $('assets').setAttribute('aria-expanded','false');
    if(mediaURL){window.URL.revokeObjectURL(mediaURL);mediaURL=null}
  }
  function notify(s){actionWarning=s;$('notice').textContent=s}
  async function fileRequest(path,file){
    const r=await fetch(URL+'/'+path,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',
      headers:{'Content-Type':file?'application/octet-stream':'application/json','X-Daw-Codex':KEY},
      body:file||JSON.stringify({}),signal:AbortSignal.timeout(path.startsWith('reference?')?600000:90000)});
    if(!r.ok)throw Error((await r.json()).error||'读取失败');
    return r.json();
  }
  $('attach').onclick=()=>$('file').click();
  const drop=$('dropRef'),link=$('refLink'),file=$('refFile'),listeners=[];
  const options=$('replayOptions'),bpm=$('replayBpm');
  function replayMode(on){
    options.hidden=!on;
    drop.classList.toggle('replay',on);
    $('replay').setAttribute('aria-expanded',String(on));
    $('getRef').textContent=on?'生成重演':'导入分轨';
    $('showUrl').title=on?'粘贴链接，生成 MIDI 重演工程':'粘贴链接，分析和分轨';
  }
  function showLink(open){
    $('urlRef').hidden=!open;
    $('showUrl').setAttribute('aria-expanded',String(open));
    if(open){closeLibrary();link.focus()}
  }
  function sourceURL(value){
    return String(value||'').match(/https:\/\/[^\s<>"'，。；、！？）】]+/i)?.[0];
  }
  async function importReference({local,url,native}){
    drop.classList.remove('over');
    if(stopped||!permissions.hidden)return;
    if(!data||!online)return notify('请先连接 AI DAW。');
    if(data.busy||doing)return notify('请等当前任务结束后再导入。');
    if(mode!=='edit')return notify('请将只读模式切换为可编曲。');
    if(local?.size>2147483648)return notify('文件超过 2 GB，请选择短片。');
    if(!local&&!native&&!url)return notify('请拖入一个文件，或粘贴公开 HTTPS 链接。');
    if(url&&downloadsPolicy==='off')return notify('请点右上角齿轮开启下载，或选择本地文件。');
    const key=data.key,replay=!options.hidden;
    if(replay&&!data.canReplay)return notify('重演服务未加载，请关闭 AI DAW 一分钟后从「AI DAW + Codex」重新打开。');
    if(replay&&!bpm.checkValidity())return notify('BPM 可留空，或输入 30 到 260 之间的速度。');
    const request={key,mode,action:replay?'replay':'split'};
    if(replay){
      request.keepVocal=$('keepVocal').checked;
      if(bpm.value)request.bpm=bpm.valueAsNumber;
    }
    closeLibrary();doing=true;lastN=++n;buttons();notify(replay?'准备重演工程…':'准备参考曲…');
    try{
      const next=local?await fileRequest('reference?'+new URLSearchParams({...request,title:local.name}),local)
        :await post('reference',{...request,url,native,downloadsPolicy});
      if(url)link.value='';
      replayMode(false);showLink(false);notify('');render(next);chat.scrollTop=chat.scrollHeight;
    }catch(e){notify(e.message)}
    finally{doing=false;buttons();schedule(240)}
  }
  $('pickRef').onclick=()=>{replayMode(false);showLink(false);file.click()};
  $('replay').onclick=()=>{replayMode(options.hidden);showLink(!options.hidden)};
  $('replayFile').onclick=()=>file.click();
  $('openReplay').onclick=async()=>{
    if(doing||data?.busy||!data?.replay||mode!=='edit')return;
    doing=true;lastN=++n;buttons();
    try{render(await post('open-replay',{key:data.key,id:data.replay.id,mode}))}
    catch(e){notify(e.message)}
    finally{doing=false;buttons();schedule(250)}
  };
  file.onchange=()=>{const local=file.files[0];file.value='';if(local)importReference({local})};
  $('showUrl').onclick=()=>showLink($('urlRef').hidden);
  $('getRef').onclick=()=>importReference({url:sourceURL(link.value)});
  link.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('getRef').click()}
    if(e.key==='Escape'){showLink(false);$('showUrl').focus()}
  };
  for(const type of ['dragenter','dragover','dragleave','drop'])root.addEventListener(type,e=>{
    e.stopPropagation();e.preventDefault();
    if(type==='dragleave'){if(!root.contains(e.relatedTarget))drop.classList.remove('over');return}
    const d=e.dataTransfer;
    if(type!=='drop'){drop.classList.toggle('over',permissions.hidden);d.dropEffect='copy';return}
    drop.classList.remove('over');
    if(d.files.length>1)return notify('每次请拖入一个文件。');
    if(d.files.length)return importReference({local:d.files[0]});
    importReference({url:sourceURL(d.getData('text/uri-list').split(/\r?\n/).find(s=>s&&!s.startsWith('#'))||d.getData('text/plain'))});
  });
  // On Windows the native WebView may handle file drops before Chromium.
  const inPane=p=>{
    const r=host.getBoundingClientRect(),x=p?.x/window.devicePixelRatio,y=p?.y/window.devicePixelRatio;
    return !stopped&&!document.hidden&&r.width>0&&r.height>0&&x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;
  };
  if(api?.on){
    for(const kind of ['enter','over','leave','drop']){
      listeners.push(api.on('tauri://drag-'+kind,e=>{
        const p=e?.payload??e,inside=inPane(p?.position);
        drop.classList.toggle('over',permissions.hidden&&inside&&(kind==='enter'||kind==='over'));
        if(kind!=='drop'||!inside||!p.paths?.length||doing||data?.busy)return;
        if(p.paths.length!==1)return notify('每次请拖入一个文件。');
        importReference({native:p.paths[0]});
      }));
    }
  }
  $('file').onchange=async()=>{
    const f=$('file').files[0];$('file').value='';
    if(!f||doing||!online||data?.busy)return;
    if(f.size>128*1024*1024)return notify('一次最多添加 128 MB。');
    const key=data.key;
    doing=true;lastN=++n;buttons();notify('正在复制到本机素材库…');
    try{
      const res=await fileRequest('attach?'+new URLSearchParams({key,title:f.name}),f);
      const a=res.items[0];
      closeLibrary();
      if(res.pack||a.format.startsWith('.sf')){
        notify('已添加 '+res.total+' 件素材。点素材库选择要导入的文件。');
        await showLibrary(0);
      }else{
        notify('参考曲已放入本机素材库。核对下方要求后发送。');
        const ref='参考曲「'+a.title+'」 素材 ID '+a.id;
        suggest(input.value.trim()?ref:'请用本机分析'+ref+'，给我 BPM、调性、和弦和分段配器建议，先别改工程。');
      }
    }catch(e){notify(e.message)}
    finally{doing=false;buttons();schedule(400)}
  };
  function addLink(parent,href,label){
    const btn=element('button','link',label+' ↗',parent);
    btn.title='点击复制来源地址 · '+href;
    btn.onclick=async()=>{
      try{await navigator.clipboard.writeText(href);btn.textContent='已复制链接'}
      catch{btn.replaceWith(document.createTextNode(href))}
    };
  }
  // Only create known DOM nodes. Neither raw HTML nor remote media is loaded.
  function drawTokens(parent,tokens,busy){
    for(const t of tokens){
      const add=(tag,value='')=>element(tag,'',value,parent);
      const nest=tag=>drawTokens(add(tag),t.tokens||[],busy);
      switch(t.type){
        case 'space':break;
        case 'heading':nest('h'+Math.max(1,Math.min(6,t.depth)));break;
        case 'paragraph':nest('p');break;
        case 'blockquote':nest('blockquote');break;
        case 'strong':case 'em':case 'del':nest(t.type);break;
        case 'br':case 'hr':add(t.type);break;
        case 'codespan':add('code',t.text);break;
        case 'code':element('code','',t.text,add('pre'));break;
        case 'list':{
          const list=add(t.ordered?'ol':'ul');
          if(t.ordered)list.start=t.start;
          for(const item of t.items)drawTokens(element('li','','',list),item.tokens,busy);
          break;
        }
        case 'checkbox':parent.append(t.checked?'☑ ':'☐ ');break;
        case 'table':{
          const table=element('table','','',element('div','grid-scroll','',parent));
          const row=(group,cells,tag)=>{
            const tr=element('tr','','',group);
            for(const c of cells)drawTokens(element(tag,'','',tr),c.tokens,busy);
          };
          row(element('thead','','',table),t.header,'th');
          const tbody=element('tbody','','',table);
          for(const cells of t.rows)row(tbody,cells,'td');
          break;
        }
        case 'image':case 'link':{
          const title=(t.tokens||[]).map(x=>x.text??x.raw).join('')||t.text||t.href;
          if(/^https:\/\/[^\s<>]+$/i.test(t.href))addLink(parent,t.href,title);
          else if(t.tokens?.length)drawTokens(parent,t.tokens,busy);
          else parent.append(title);
          break;
        }
        case 'text':{
          if(t.tokens){drawTokens(parent,t.tokens,busy);break}
          // Chinese punctuation next to a word can prevent CommonMark from
          // recognizing closing emphasis. Handle that only in plain text.
          let pos=0;
          for(const m of t.text.matchAll(/\*\*([^*\n]+)\*\*/g)){
            parent.append(t.text.slice(pos,m.index));add('strong',m[1]);pos=m.index+m[0].length;
          }
          let rest=t.text.slice(pos);
          if(busy)rest=rest.replace(/\*\*(?=[^*\n]*$)/g,'');
          parent.append(rest);break;
        }
        default:parent.append(t.text??t.raw??'');
      }
    }
  }
  function rich(row,text,busy){
    const body=element('div','body answer','',row);
    try{drawTokens(body,markdown.lexer(text,{gfm:true,breaks:true}),busy)}
    catch{body.className='body';body.textContent=text}
    if(/工具(?:额度|次数|调用次数).{0,15}(?:已用完|上限|耗尽)|达到本轮工具次数/.test(text)){
      const jump=element('button','quotaJump','调整下一条消息的额度',row);
      jump.onclick=()=>{$('access').click();$('batch').focus()};
    }
  }
  async function showLibrary(offset=0){
    showLink(false);closeLibrary();const rev=libraryRev,key=data.key;
    const box=$('library');$('assets').classList.add('active');
    $('assets').setAttribute('aria-expanded','true');
    box.textContent='读取素材…';
    try{
      const {items,total}=await post('library',{key,offset});
      if(rev!==libraryRev||key!==data.key)return;
      box.replaceChildren();
      element('strong','','本工程素材 · '+total,box);
      if(offset>0)element('button','','上一页',box).onclick=()=>showLibrary(offset-32);
      if(total>offset+items.length)element('button','','下一页',box).onclick=()=>showLibrary(offset+32);
      element('button','','收起 ×',box).onclick=closeLibrary;
      if(!items.length)element('p','','点输入框左下角的回形针添加素材，或发消息让我找音频并下载。支持 WAV、MP3、FLAC、OGG、M4A、SF2、SF3、ZIP。',box);
      for(const item of items){
        const row=element('div','entry','',box);
        element('strong','',item.title,row);
        element('small','',[item.creator||item.source,item.license,item.preview?'预览音频':'',Math.ceil(item.bytes/1024)+' KB'].filter(Boolean).join(' · '),row);
        if(!item.format.startsWith('.sf')){
          element('button','','试听',row).onclick=async()=>{
            try{
              const r=await fetch(URL+'/listen',{method:'POST',credentials:'omit',redirect:'error',
                headers:{'Content-Type':'application/json','X-Daw-Codex':KEY},body:JSON.stringify({key,asset:item.id})});
              if(!r.ok)throw Error('读取失败');
              const blob=await r.blob();if(rev!==libraryRev)return;
              box.querySelector('audio')?.remove();if(mediaURL)window.URL.revokeObjectURL(mediaURL);
              const audio=element('audio','','',row);audio.controls=true;mediaURL=window.URL.createObjectURL(blob);audio.src=mediaURL;
              await audio.play();
            }catch{notify('当前音频无法直接试听，可导入轨道播放。')}
          };
          element('button','','分析',row).onclick=()=>{closeLibrary();suggest('分析参考曲 '+item.id+' 的速度、调性、和弦、节奏和音色特征，不改工程。')};
        }
        element('button','','导入',row).onclick=()=>{
          if(mode==='read')return notify('先切换到「可编曲」再导入。');
          closeLibrary();suggest('把素材 '+item.id+(item.format.startsWith('.sf')?' 导入本机音色库。':' 导入独立新轨，从第 1 小节开始，保留其他轨。'));
        };
        if(item.page)addLink(row,item.page,'复制来源');
      }
      box.scrollTop=0;
    }catch(e){if(rev===libraryRev){closeLibrary();notify(e.message)}}
  }
  $('assets').onclick=()=>$('library').childNodes.length?closeLibrary():showLibrary();
  $('web').onclick=()=>{
    showLink(false);closeLibrary();
    suggest('请联网搜索相关的制作资料，并列出可下载的开放许可音频、作者和来源。关键词是 ');
  };
  const permissions=$('permissions');
  const scopeValue=()=>permissions.querySelector('input[name="scope"]:checked')?.value;
  function permissionHint(){
    const enabling=scopeValue()==='always'&&!data?.grantId;
    $('persistWarning').hidden=!enabling;
    $('applyAccess').textContent=enabling?'确认开启':data?.grantId&&scopeValue()!=='always'?'关闭并应用':'应用';
    $('applyAccess').disabled=doing||(enabling&&!$('ackFull').checked);
  }
  permissions.onchange=()=>{
    permissionHint();
    if(!$('persistWarning').hidden)$('persistWarning').scrollIntoView({block:'center'});
  };
  function setRadios(policy,scope){
    permissions.querySelector('input[name="downloads"][value="'+policy+'"]').checked=true;
    permissions.querySelector('input[name="scope"][value="'+scope+'"]').checked=true;
    $('accessError').textContent='';$('ackFull').checked=false;permissionHint();
  }
  function closeAccess(){
    permissions.hidden=true;$('access').setAttribute('aria-expanded','false');
    for(const child of permissions.parentNode.children)child.inert=false;
  }
  $('access').onclick=()=>{
    closeLibrary();
    setRadios(downloadsPolicy,data?.grantId?'always':mode==='read'?'read':fullOnce?'full':general?'workspace':'music');
    $('batch').value=batch;
    $('access').setAttribute('aria-expanded','true');
    $('reloadStatus').textContent=settingsWarning;
    for(const child of permissions.parentNode.children)child.inert=child!==permissions;
    permissions.hidden=false;permissions.scrollTop=0;$('cancelAccess').focus();
  };
  $('cancelAccess').onclick=()=>{if(!doing){closeAccess();$('access').focus()}};
  permissions.onkeydown=e=>{if(e.key==='Escape')$('cancelAccess').click()};
  function saveQuota(){
    batch=$('batch').value;
    try{
      localStorage.setItem(policyKey+'.batch',batch);
      localStorage.setItem(policyKey+'.continue',$('autoContinue').checked?'on':'off');
      $('quotaHint').textContent='已保存，下条消息生效。';
    }catch{$('quotaHint').textContent='无法长期保存。新额度仅在本次打开的面板生效。'}
  }
  $('batch').onchange=saveQuota;
  $('autoContinue').onchange=saveQuota;
  $('resetAccess').onclick=()=>{setRadios('ask','music');$('batch').value='normal';saveQuota()};
  async function changePersistent(enabled){
    doing=true;lastN=++n;buttons();permissionHint();
    permissions.inert=true;
    try{
      const result=await post('access',{enabled,confirmed:enabled&&$('ackFull').checked});
      if(!!result.grantId!==enabled)throw Error('未能核对授权状态，请刷新面板。');
      data.grantId=result.grantId;
      fullOnce=false;general=false;mode='edit';
      return true;
    }catch(e){
      const msg='更改权限失败，请检查本机连接。'+e.message;
      if(permissions.hidden)notify(msg);
      else{$('accessError').textContent=msg;permissions.scrollTop=0}
      return false;
    }finally{permissions.inert=false;doing=false;buttons();permissionHint();schedule(100)}
  }
  $('disableFull').onclick=async()=>{
    if(!doing&&await changePersistent(false)){
      closeAccess();notify('');$('access').focus();
    }
  };
  $('applyAccess').onclick=async()=>{
    if(data?.busy||doing)return;
    const scope=scopeValue(),enabled=scope==='always';
    if(enabled&&!data?.grantId&&!$('ackFull').checked)return;
    if(enabled!==!!data?.grantId&&!await changePersistent(enabled))return;
    downloadsPolicy=permissions.querySelector('input[name="downloads"]:checked').value;
    mode=scope==='read'?'read':'edit';fullOnce=scope==='full';general=scope==='workspace';
    closeAccess();buttons();notify('');
    try{localStorage.setItem(policyKey,downloadsPolicy)}catch{notify('下载偏好仅对本次面板有效。')}
    input.focus();
  };
  function confirmTask(info){
    if(info?.id===approvalId)return;
    approvalId=info?.id;
    const box=$('confirm');box.replaceChildren();if(!info)return;
    closeLibrary();
    element('strong','','允许这一次'+info.type+'吗？',box);
    element('pre','',info.cwd+'\n'+info.detail,box);
    for(const allow of [false,true]){
      element('button','',allow?'允许一次':'拒绝',box).onclick=async()=>{
        try{await post('approval',{id:info.id,key:data.key,allow});confirmTask(null);schedule(100)}
        catch(e){notify(e.message)}
      };
    }
  }
  function resize(){input.style.height='auto';input.style.height=Math.min(138,Math.max(input.scrollHeight,54))+'px';buttons()}
  function selected(){return catalog?.models.find(m=>m.id===modelBox.value)}
  function choice(){
    const m=selected();
    if(!m)return null;
    const effort=effortBox.value||null;
    return m.efforts.includes(effort)?{model:m.id,effort}:null;
  }
  function updateNote(){
    $('settingsNote').textContent=settingsWarning;
    modelBox.title='模型 · '+(selected()?.label||'选择模型');
    effortBox.title='思考强度 · '+effortName(effortBox.value)+(effortNotes[effortBox.value]?'\n'+effortNotes[effortBox.value]:'');
  }
  function showEfforts(){
    const m=selected();
    effortBox.replaceChildren();
    if(!m)return;
    for(const level of m.efforts){
      const opt=element('option','',effortName(level),effortBox);opt.value=level||'';
      opt.title=effortNotes[level]||level||'该模型没有单独的强度选项';
    }
    const old=prefs.levels?.[m.id];
    effortBox.value=(m.efforts.includes(old)?old:m.effort)||'';
    updateNote();
  }
  function saveChoice(){
    const c=choice();if(!c)return;
    prefs={id:c.model,levels:{...prefs.levels,[c.model]:c.effort}};
    settingsWarning='';actionWarning='';
    try{localStorage.setItem(prefKey,JSON.stringify(prefs))}
    catch{settingsWarning='这次选择仅在当前面板生效，未能记住设置。'}
    window.dispatchEvent(new CustomEvent(prefKey,{detail:prefs}));
    updateNote();buttons();
  }
  function syncChoice(event){
    if(event.detail===prefs||!catalog||doing||data?.busy)return;
    const m=catalog.models.find(x=>x.id===event.detail?.id);
    if(!m||!m.efforts.includes(event.detail.levels?.[m.id]))return;
    prefs=event.detail;modelBox.value=m.id;showEfforts();buttons();
  }
  window.addEventListener(prefKey,syncChoice);
  async function loadChoices(refresh=false){
    if(stopped||loading||doing||data?.busy)return;
    loading=true;settingsWarning=refresh?'正在刷新模型列表…':'';updateNote();buttons();
    try{
      const list=await post('models',{refresh});
      if(stopped)return;
      if(!list.models?.length)throw Error('暂时没有可用模型');
      catalog=list;settingsWarning='';
      modelBox.replaceChildren();
      for(const m of list.models)element('option','',m.label,modelBox).value=m.id;
      const remembered=list.models.find(m=>m.id===prefs.id);
      modelBox.value=remembered?.id||list.model;
      if(prefs.id&&(!remembered||!remembered.efforts.includes(prefs.levels?.[prefs.id])))
        settingsWarning='上次的选择已不可用，请确认当前模型和思考强度。';
      showEfforts();
    }catch{
      if(!catalog){
        modelBox.replaceChildren(new Option('读取失败',''));
        effortBox.replaceChildren(new Option('待刷新',''));
      }
      settingsWarning='模型列表读取失败，请检查 Codex 登录后在右上角设置中刷新。';
    }finally{loading=false;updateNote();buttons()}
  }
  modelBox.onchange=()=>{showEfforts();saveChoice()};
  effortBox.onchange=saveChoice;
  $('reload').onclick=async()=>{
    $('reloadStatus').textContent='正在读取模型列表…';
    await loadChoices(true);
    $('reloadStatus').textContent=settingsWarning||'模型列表已刷新';
  };
  function buttons(){
    const locked=doing||!!data?.busy||loading;
    modelBox.disabled=locked||!catalog;
    effortBox.disabled=locked||!selected()||selected().efforts.length<2;
    $('reload').disabled=locked||!online;
    const persistent=!!data?.grantId;
    $('persistBar').hidden=!persistent;
    $('disableFull').disabled=doing;
    $('busyAccess').hidden=!data?.busy;
    $('accessOptions').hidden=!!data?.busy;
    $('mode').hidden=persistent;
    $('mode').disabled=doing||!!data?.busy||persistent;
    $('attach').disabled=$('assets').disabled=!online||doing||!!data?.busy;
    $('pickRef').disabled=$('showUrl').disabled=$('getRef').disabled=!online||doing||!!data?.busy;
    $('replay').disabled=$('replayFile').disabled=$('pickRef').disabled;
    $('openReplay').hidden=!data?.replay||!!data?.busy;
    $('openReplay').disabled=!online||doing||mode!=='edit';
    if(data?.replay)$('openReplay').textContent='打开重演 · '+data.replay.title;
    const ref=data?.busy&&data.messages?.at(-1);
    $('refStatus').textContent=ref?.reference?ref.status:'';
    $('access').disabled=doing||!data;
    $('generalNote').textContent=data?.fullPending?'本次授权仅对当前消息有效，结束后自动恢复。':fullOnce?'下一条消息将请求完全访问，确认后可读写电脑文件并执行命令。':'';
    $('send').disabled=doing||!online||(!data?.busy&&(!input.value.trim()||loading||!choice()));
    $('send').classList.toggle('running',!!data?.busy);
    $('send').title=data?.busy?'停止此轮':'发送 · Enter';
    $('send').setAttribute('aria-label',$('send').title);
    $('fresh').disabled=!online||doing||!!data?.busy;
    $('mode').textContent=general?'工作区':mode==='edit'?'可编曲':'只读';
    $('mode').title=general?'常规 Codex 已启用，点击切换到只读':'点击切换只读和可编曲模式';
    $('mode').classList.toggle('view',mode==='read');
    input.placeholder=!online?'等待连接…':mode==='edit'?'说说想改哪几小节，或拖入参考曲…':'问问当前编排，不会修改…';
  }
  function renderMessages(rows,force){
    const sig=JSON.stringify(rows);
    if(prev===sig&&!force)return;prev=sig;
    const follow=force||chat.scrollHeight-chat.scrollTop-chat.clientHeight<60;
    const pos=chat.scrollTop;
    const current=rows.slice(rows.findLastIndex(m=>m.role==='divider')+1);
    if(force||!current.length||!chat.firstElementChild?.matches('article'))chat.replaceChildren();
    while(chat.children.length>current.length)chat.lastElementChild.remove();
    if(!current.length){
      const welcome=element('section','welcome','',chat);
      welcome.insertAdjacentHTML('beforeend','<div class="wave"><b></b><b></b><b></b><b></b><b></b><b></b><b></b></div><h2>一起写这首歌</h2><p>直接读写你打开的工程。<br>先聊想法，或指定一轨让我改。</p>');
      for(const [label,t] of presets){
        const btn=element('button','idea',label,welcome);element('span','','↗',btn);
        btn.onclick=()=>setText(t);
      }
    }
    for(const [index,m] of current.entries()){
      const row=chat.children[index]||element('article',m.role,'',chat);
      const key=JSON.stringify(m);
      if(row.messageKey===key)continue;
      row.messageKey=key;row.className=m.role;row.replaceChildren();
      row.ondblclick=null;row.removeAttribute('title');
      if(m.role==='assistant'){
        const label=element('label','',m.reference?'参考曲 · 本机处理':m.busy?'Codex  ·  '+m.status:'Codex',row);
        if(m.model)element('span','used',m.model+' · '+effortName(m.effort),label);
      }
      if(m.text&&m.role==='assistant')rich(row,m.text,m.busy);
      else if(m.text)element('div','body',m.text,row);
      if(m.warning)element('div','warn',m.warning,row);
      if(m.recovery)element('div','recovery','处理记录 · '+m.recovery,row);
      if(m.writes)element('small','writes','已执行 '+m.writes+' 次编辑  ·  在编排区用 Ctrl + Z 逐步撤销',row);
      if(m.busy)element('div','pulse','',row);
      if(m.role==='user'){
        row.title='双击将内容放回输入框';
        row.ondblclick=()=>{if(!input.value)setText(m.text)};
      }
    }
    chat.scrollTop=follow?chat.scrollHeight:pos;
  }
  function render(next){
    const switched=data?.key!==next.key,reconnected=!online,finished=data?.busy&&!next.busy;
    const grantChanged=(data?.grantId||null)!==(next.grantId||null);
    if(switched&&data){drafts.set(data.key,input.value);input.value=drafts.get(next.key)||''}
    data=next;online=true;
    $('online').className='live';
    $('online').title='已连到 AI DAW';
    $('project').textContent=data.score.name;
    $('project').title=data.score.name;
    $('metrics').textContent=Number(data.score.tempo.toFixed(2))+' BPM  ·  '+data.score.tracks+' 轨  ·  '+data.score.notes+' 音符';
    if(switched){actionWarning='';closeLibrary();general=false;fullOnce=false;link.value='';showLink(false);replayMode(false)}
    if(grantChanged){mode='edit';fullOnce=false;general=false}
    if(switched||grantChanged||(next.approval&&next.approval.id!==approvalId))closeAccess();
    confirmTask(next.approval);
    $('notice').textContent=data.other?'另一个工程正在回复，等待完成后可继续。':actionWarning||data.warning;
    if(reconnected||(!catalog&&finished))loadChoices();
    renderMessages(data.messages,switched);
    buttons();
  }
  function schedule(delay){
    if(stopped)return;
    clearTimeout(timer);timer=setTimeout(poll,delay)
  }
  async function poll(){
    if(stopped)return;
    if(!host.isConnected||host.getBoundingClientRect().width<4||document.hidden){schedule(1500);return}
    if(doing){schedule(500);return}
    const req=++n;
    try{
      const next=await post('state');
      if(!doing&&req>lastN){lastN=req;render(next)}
    }catch(e){
      if(!doing&&req>lastN){
        online=false;$('online').className='';$('online').title='连接中';
        $('notice').textContent=e instanceof TypeError?'请双击桌面「AI DAW + Codex」连接，当前工程会保留。':e.message;
        buttons();
      }
    }
    schedule(data?.busy?380:online?2900:1800)
  }
  async function action(kind){
    if(doing||!online||stopped||!permissions.hidden)return;
    const text=input.value.trim();
    const selection=choice();
    if(kind==='send'&&(!text||loading||!selection||data?.busy))return;
    actionWarning='';
    doing=true;lastN=++n;buttons();
    try{
      if(kind==='send'){showLink(false);closeLibrary()}
      const access=mode==='edit'?{downloadsPolicy,batch,...(general?{general:true}:{}),...(fullOnce?{fullOnce:true}:{}),...(data.grantId?{grantId:data.grantId}:{})}:{batch};
      if(mode==='edit'&&!$('autoContinue').checked)access.autoContinue=false;
      if(kind==='send'||kind==='fresh')fullOnce=false;
      const result=await post(kind,kind==='send'?{key:data.key,text,mode,...selection,...access}:{key:data.key});
      if(kind==='send'){if(text===input.value.trim())input.value='';resize();input.focus()}
      if(kind!=='stop')render(result);
      chat.scrollTop=chat.scrollHeight;
    }catch(e){actionWarning=e.message;$('notice').textContent=actionWarning}
    finally{doing=false;buttons();schedule(370)}
  }
  $('mode').onclick=()=>{mode=mode==='edit'?'read':'edit';general=false;fullOnce=false;buttons()};
  $('send').onclick=()=>action(data?.busy?'stop':'send');
  $('fresh').onclick=()=>action('fresh');
  if(original)$('origin').onclick=original;else $('origin').hidden=true;
  input.oninput=resize;
  for(const k of ['keydown','keyup','keypress','pointerdown','paste'])root.addEventListener(k,e=>{
    e.stopPropagation();
    if(e.target===input&&k==='keydown'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
      e.preventDefault();if(!e.repeat&&!data?.busy)action('send')
    }
  });
  root.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
  resize();poll();
  return ()=>{stopped=true;for(const off of listeners)off?.();closeLibrary();clearTimeout(timer);window.removeEventListener(prefKey,syncChoice);root.replaceChildren()}
}
// A local view tool for both of AI DAW's timeline editors. It never calls an
// edit command. The native dock keeps its last tool for when the hand exits.
function installTimelineHand(){
  const hand=document.createElement('button');
  hand.type='button';
  hand.className='dock-btn ll-hand';
  hand.setAttribute('aria-label','小手平移时间轴');
  hand.setAttribute('aria-pressed','false');
  hand.title='小手平移 · 按住左键左右拖动，Esc 退出';
  hand.innerHTML='<svg class="dock-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.8 13V6a1.7 1.7 0 0 1 3.4 0v4.5-6.6a1.7 1.7 0 0 1 3.4 0v6.6-5a1.7 1.7 0 0 1 3.4 0v6-3a1.7 1.7 0 0 1 3.4 0V14a7.8 7.8 0 0 1-7.8 7.8c-3.1 0-5.2-1.5-6.8-4L2.6 13a1.8 1.8 0 0 1 2.8-2.2L6.8 13Z"/></svg>';
  const style=document.createElement('style');
  style.textContent=`
    .ll-pan-mode .dock-tools{--idx:var(--ll-hand-index) !important}
    .ll-pan-mode .dock-tools .dock-btn.on:not(.ll-hand){color:rgb(var(--md-on-surface-variant))}
    .ll-pan-mode .dock-tools .ll-hand{color:rgb(var(--md-on-secondary-container));border-radius:12px}
    .ll-pan-mode :is(.arrange,.lanes,.piano,.roll,.lanes *,.roll *):not(button,input,textarea,select,[contenteditable]){cursor:grab!important}
    .ll-pan-mode :is(.lanes,.roll){touch-action:pan-y}
    .ll-pan-mode.ll-grabbing :is(.arrange,.piano,.lanes *,.roll *){cursor:grabbing!important}
    .ll-pan-pinned :is(.editor .ruler-inner,.editor .lane-body>.canvas,.auto-body>.auto-canvas){transform:translateX(var(--ll-pan-x))!important}
  `;
  document.head.append(style);
  const controller=new AbortController();
  const listen=(name,fn)=>window.addEventListener(name,fn,{capture:true,signal:controller.signal});
  let main=null,tools=null,previous=null,active=false,drag=null,anchor=null,syncFrame=0;
  function unpin(){
    anchor=null;cancelAnimationFrame(syncFrame);syncFrame=0;
    main?.classList.remove('ll-pan-pinned');
    main?.style.removeProperty('--ll-pan-x');
  }
  function pin(view){
    anchor={view,left:view.scrollLeft};
    main.style.setProperty('--ll-pan-x',-anchor.left+'px');
    main.classList.add('ll-pan-pinned');
  }
  function release(){
    const d=drag;
    drag=null;main?.classList.remove('ll-grabbing');
    if(d?.view.hasPointerCapture(d.id))d.view.releasePointerCapture(d.id);
  }
  function select(enabled){
    if(active===enabled)return;
    active=enabled;
    release();unpin();
    main?.classList.toggle('ll-pan-mode',enabled);
    hand.setAttribute('aria-pressed',String(enabled));
    if(enabled){
      previous=tools.querySelector('.dock-btn.on:not(.ll-hand)');
      previous?.setAttribute('aria-pressed','false');
    }else{
      if(previous?.classList.contains('on'))previous.setAttribute('aria-pressed','true');
      previous=null;
    }
  }
  hand.onclick=()=>select(!active);
  function attach(){
    const next=document.querySelector('.app-main .tool-dock .dock-tools');
    if(tools===next&&(!next||hand.parentNode===next))return;
    select(false);
    tools?.style.removeProperty('--ll-hand-index');hand.remove();
    tools=next;main=tools?.closest('.app-main');
    const buttons=tools?.querySelectorAll('button.dock-btn');
    if(!buttons?.length)return;
    // Match the current build's scoped Vue button styles without a version hash.
    for(const name of buttons[0].getAttributeNames())if(name.startsWith('data-v-'))hand.setAttribute(name,'');
    tools.style.setProperty('--ll-hand-index',String(buttons.length));
    tools.append(hand);
  }
  const observer=new MutationObserver(()=>{
    if(!hand.isConnected)attach();
    if(anchor&&!anchor.view.isConnected){release();unpin()}
  });
  observer.observe(document.body,{childList:true,subtree:true});
  attach();
  function surface(event){
    const target=event.target;
    if(!(target instanceof Element)||!main?.contains(target))return null;
    if(target.closest('.ruler-wrap,.ruler-row,button,input,textarea,select,[contenteditable]'))return null;
    const view=target.closest('.arrange-root .arrange,.editor .piano');
    if(!view)return null;
    // Keep the native scrollbars operable.
    const rect=view.getBoundingClientRect();
    if(event.clientX>=rect.left+view.clientLeft+view.clientWidth||
       event.clientY>=rect.top+view.clientTop+view.clientHeight)return null;
    return view;
  }
  function consume(event){event.preventDefault();event.stopImmediatePropagation()}
  function move(event){
    const {view,left,x}=drag;
    view.scrollLeft=left+x-event.clientX;
    pin(view);
  }
  listen('pointerdown',event=>{
    if(!active)return;
    if(tools.contains(event.target)&&!hand.contains(event.target)){select(false);return}
    const view=surface(event);
    if(!view){if(!drag&&!hand.contains(event.target))unpin();return}
    if(event.button===2){consume(event);return}
    if(event.button!==0)return;
    consume(event);
    if(drag)return;
    const left=anchor?.view===view?anchor.left:view.scrollLeft;
    unpin();
    drag={view,id:event.pointerId,x:event.clientX,left};
    move(event);
    main.classList.add('ll-grabbing');
    view.setPointerCapture(event.pointerId);
  });
  listen('pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    consume(event);move(event);
  });
  listen('pointerup',event=>{
    if(drag?.id!==event.pointerId)return;
    consume(event);move(event);release();
  });
  for(const name of ['pointercancel','lostpointercapture']){
    listen(name,event=>{if(event.pointerId===drag?.id)release()});
  }
  listen('blur',event=>{if(event.target===window)release()});
  for(const name of ['click','dblclick','contextmenu']){
    listen(name,event=>{
      if(!active)return;
      if(tools.contains(event.target)&&!hand.contains(event.target)){select(false);return}
      if(surface(event))consume(event);
    });
  }
  listen('keydown',event=>{
    if(!active||event.target?.closest?.('input,textarea,select,[contenteditable]'))return;
    if(event.key==='Escape'){consume(event);select(false)}
    else if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&/^[1-5]$/.test(event.key))select(false);
  });
  listen('wheel',event=>{
    if(!drag&&anchor&&(event.shiftKey||event.ctrlKey||event.metaKey||event.deltaX))unpin();
  });
  // Playback can auto-scroll back to the playhead. Hold a manually dragged
  // view until the next navigation action and resync the native ruler.
  listen('scroll',event=>{
    if(!anchor||event.target!==anchor.view)return;
    const view=anchor.view;
    if(Math.abs(view.scrollLeft-anchor.left)<1)return;
    view.scrollLeft=anchor.left;
    if(view.scrollLeft!==anchor.left)pin(view);
    if(!syncFrame)syncFrame=requestAnimationFrame(()=>{
      syncFrame=0;
      if(anchor?.view===view)view.dispatchEvent(new Event('scroll'));
    });
  });
  return ()=>{
    observer.disconnect();controller.abort();select(false);
    tools?.style.removeProperty('--ll-hand-index');
    hand.remove();style.remove();
  };
}
// 1.9.2 renders the entire clip/note list for each transport event. On dense
// timelines keep the live beat available synchronously to tools, paint just
// the playhead per animation frame and coalesce reactive view refreshes.
// This is only for the exact host bundle below. Nothing in the host is written.
function installTimelineClock(api){
  let disposed=false,restore=()=>{};
  const script=document.querySelector('script[type="module"][src$="/assets/index-D_E7kyq7.js"]');
  if(!script||!api.vue?.watch)return restore;
  import(script.src).then(host=>{
    if(disposed||typeof host.G!=='function'||typeof host.J!=='function')return;
    const transport=host.G(),timeline=host.J(),key='positionBeats';
    const original=Object.getOwnPropertyDescriptor(transport,key)?.value;
    if(transport.$id!=='transport'||timeline.$id!=='timeline'||!original?.__v_isRef||
       !original.__v_isReadonly||!Number.isFinite(original.value)||!(timeline.zoom>0))return;
    let latest=original.value,frame=0,timer=0,lastCheck=-Infinity,dense=false;
    const pulse=api.vue.shallowRef(0);
    // Pinia unwraps refs. Reads by clip split, recording and seek commands
    // must always see the current beat even between two screen refreshes.
    const visible=api.vue.markRaw({__v_isRef:true,__v_isReadonly:true,
      get value(){void pulse.value;return latest}});
    const blips=document.getElementsByClassName('note-blip');
    const clips=document.getElementsByClassName('clip');
    const notes=document.getElementsByClassName('roll-note');
    const cursors=['playhead','playhead-tick','auto-playhead'].map(name=>document.getElementsByClassName(name));
    function paint(){
      frame=0;
      const left=(latest*timeline.zoom)+'px';
      for(const group of cursors)for(const el of group){
        if(el.closest('.arrange-root,.editor'))el.style.left=left;
      }
    }
    function flush(){
      clearTimeout(timer);timer=0;
      cancelAnimationFrame(frame);frame=0;
      pulse.value++;
    }
    const stop=api.vue.watch(()=>[original.value,transport.playing,transport.recording],([beat,playing,recording])=>{
      latest=beat;
      if(!playing||recording){
        lastCheck=-Infinity;flush();
        if(dense)paint();
        dense=false;return;
      }
      const now=performance.now();
      if(now-lastCheck>900){
        lastCheck=now;
        dense=clips.length>=200||blips.length>=1200||notes.length>=500;
      }
      if(!dense){flush();return}
      if(!frame)frame=requestAnimationFrame(paint);
      if(!timer)timer=setTimeout(()=>{timer=0;pulse.value++},110);
    },{flush:'sync'});
    const current=()=>Object.getOwnPropertyDescriptor(transport,key)?.value;
    restore=()=>{
      stop();flush();
      if(current()===visible)transport[key]=original;
    };
    transport[key]=visible;
    if(current()!==visible)restore();
  }).catch(()=>restore());
  return ()=>{disposed=true;restore()};
}
export default function install(api){
  const id='codex-music';
  const globalKey=Symbol.for('local.codex.music.unmount');
  // Preserve an unsent draft in the same visible editor during a local hot update.
  const previous=document.querySelector('.agent.ll-active > .ll-codex')?.shadowRoot;
  const draft=previous?.getElementById('prompt')?.value;
  const handSelected=document.querySelector('.ll-hand')?.getAttribute('aria-pressed')==='true';
  window[globalKey]?.();
  const {h,ref,onMounted,onUnmounted}=api.vue;
  api.registerPane({id,component:{setup(){
    const refDiv=ref(null);
    let cleanup;
    onMounted(()=>{cleanup=mount(refDiv.value,undefined,api)});
    onUnmounted(()=>cleanup?.());
    return ()=>h('div',{ref:refDiv,style:'display:flex;flex:1;min-width:0;min-height:0;overflow:hidden;height:100%'});
  }}});
  // Reuse the unused composer slot only when the original panel has no provider.
  // Do not touch its model settings, header actions or any existing conversations.
  const removeHand=installTimelineHand();
  if(handSelected)document.querySelector('.ll-hand[aria-pressed="false"]')?.click();
  const removeClock=installTimelineClock(api);
  const style=document.createElement('style');
  style.textContent='.agent.ll-active > .head,.agent.ll-active > .empty{display:none!important}.agent > .ll-codex{display:flex;flex:1;min-height:0;min-width:0;overflow:hidden}.agent .ll-return{font:inherit;font-size:12px;color:inherit;background:transparent;cursor:pointer;padding:6px 10px;border:1px solid currentColor;border-radius:14px}';
  document.head.append(style);
  let refPanel,holder,returnBtn,release,skip=false;
  function remove(){
    release?.();release=null;
    refPanel?.classList.remove('ll-active');holder?.remove();returnBtn?.remove();
    refPanel=holder=returnBtn=null;
  }
  function refresh(){
    const agent=document.querySelector('.agent:has(> .empty .empty-title):has(> .head .head-actions)');
    if(agent===refPanel&&holder?.isConnected)return;
    if(refPanel)remove();
    if(!agent)return;
    refPanel=agent;holder=document.createElement('div');holder.className='ll-codex';
    returnBtn=document.createElement('button');returnBtn.className='ll-return';returnBtn.textContent='返回 Codex';
    returnBtn.onclick=()=>{skip=false;remove();refresh()};
    if(skip){agent.querySelector('.empty').append(returnBtn);return}
    agent.classList.add('ll-active');agent.append(holder);
    release=mount(holder,()=>{skip=true;remove();refresh()},api)
  }
  const observer=new MutationObserver(changes=>{
    if(!refPanel?.isConnected||(!skip&&!holder?.isConnected)||(skip&&!returnBtn?.isConnected)||
       changes.some(c=>c.target===refPanel))refresh()
  });
  observer.observe(document.body,{childList:true,subtree:true});refresh();
  if(draft&&holder){
    const prompt=holder.shadowRoot.getElementById('prompt');
    prompt.value=draft;prompt.dispatchEvent(new Event('input'));
  }
  const off=api.on('extensions://changed',async()=>{
    try{
      const snapshot=await fetch('http://127.0.0.1:28430/rpc/extensions_rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'client_manifest',args:{}})}).then(r=>r.json());
      if(!snapshot.items.some(x=>x.name===api.extension.name))window[globalKey]?.();
    }catch{}
  });
  window[globalKey]=()=>{observer.disconnect();off?.();removeClock();removeHand();remove();style.remove();delete window[globalKey]};
}
