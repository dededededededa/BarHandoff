# BarHandoff · AI DAW 的 Codex 编曲侧栏

BarHandoff 是给 Windows 版 [AI DAW](https://github.com/heshengtao/ai-daw) 使用的独立扩展。你可以在钢琴卷帘里手动改几颗 MIDI 音符，让右侧的 Codex 读取当前工程，再接着写指定轨道的下一段。过程中不用来回导出 MIDI 文件。

**BarHandoff** is a third-party Codex sidebar for AI DAW on Windows. Edit MIDI notes in the piano roll, then ask Codex to inspect the current project and continue the arrangement on a specific track. The host provides the timeline, instruments and MCP interface. This repository contains the panel and local bridge.

## 试一段四小节的接力编曲

先在测试工程里建一条电钢琴轨，写两小节短句。下面三步可以检查助手是否保留了你手动修改的音符。

1. 选「只读」，发送「列出电钢琴轨第 2 小节最后两颗音符的音高、起拍和时值。先别写入。」
2. 在钢琴卷帘里把最后一个音提高两个半音。再问「重新读取第 2 小节，告诉我最后一个音现在是多少。」核对它是否读到了新值。
3. 选「可编曲」，发送「保留前两小节，只给电钢琴轨续写第 3、4 小节。沿用我刚改过的结尾动机。」试听后检查前两小节。需要还原时，用宿主的撤销功能逐步撤回。

这是一段可复现的操作示例。模型给出的音乐和回答会有差异。写入过程中如果又改了工程，侧栏会在后续写入前检查变更，遇到冲突时可能暂停。停止不会撤回已完成的操作。

## 安装与启动

面向熟悉命令行的试用者。当前针对 **Windows、AI DAW 1.9.2** 开发。安装脚本限制在 1.9.x，其他补丁版本的界面兼容性有待验证。

- 安装 AI DAW，启用本机 MCP。启动器使用 Windows 默认安装位置。
- 准备已登录的 Codex 桌面版或可执行的 `codex.exe`，以及 Node.js 24 和 Python 3.11。使用模型需要自己的账号和可用额度。
- 下载本仓库并解压到可写的固定目录。确认源代码和权限符合预期，先保存自己的工程。
- 启动 AI DAW，在仓库根目录打开 PowerShell。首次安装或更新侧栏时运行第一行，日常启动运行第二行。

```powershell
node setup.cjs
python launch.py
```

在右侧打开「Codex 编曲」。看不到入口时检查宿主的应用扩展与面板菜单。若出现同名扩展冲突，保留原安装，先核对扩展目录。需要停用时，在 AI DAW 的应用扩展设置里关闭该扩展。

## 可选的音频功能

分析参考音频、分离音轨和重演需要额外依赖。只试 MIDI 编辑可以跳过这一步。使用已获授权的素材，准备可从命令行调用的 FFmpeg，然后在启动器使用的 Python 环境运行：

```powershell
python -m pip install -r requirements-audio.txt
```

拆轨调用宿主提供的 HTDemucs，重演还需要 Basic Pitch 模型。模型文件和音色库不随代码分发。分离输出是音频，重演生成可编辑的近似音符，两种结果都可能与原曲有出入。

## 数据与权限

- 本机桥接服务监听回环地址。不要公开端口，也不要将安装后的目录同步到公共仓库。运行时生成的 `data/` 内含配对信息，`sessions/`、`media/`、`work/` 可能包含聊天、工程片段、路径或音频。
- 对话会把指令、相关历史、工程数据和工具结果送给所用模型处理。只读模式限制写入，仍会调用模型。素材检索等联网功能还会访问第三方服务。
- 普通编曲建议从「只读」或「可编曲」开始。「完全访问」可能允许命令执行和工作区外的文件访问，持续授权跨工程生效。不要用敏感工程试验。
- 本项目与 AI DAW、OpenAI 均无官方隶属关系。宿主源码和安装包请从[上游项目](https://github.com/heshengtao/ai-daw)获取。捆绑的 Markdown 解析器 [Marked](vendor/marked/LICENSE.md) 保留其许可和署名。

## 开发与测试

| 模块 | 入口 |
| --- | --- |
| 侧栏与时间轴交互 | [panel.js](panel.js) |
| 本机服务与会话 | [bridge.cjs](bridge.cjs) |
| Codex 会话、模型和工具 | [codex.cjs](codex.cjs) |
| 工程读写与冲突检查 | [workstation.cjs](workstation.cjs) |
| 参考音频处理 | [references.cjs](references.cjs) |

无需真实模型调用即可运行核心测试：

```powershell
node --test tests.cjs access.test.cjs recovery.test.cjs
```

完整测试需要上述音频依赖和模型、AI DAW 1.9.2 的本机前端文件、Playwright 与可用的 Chromium 浏览器。可以用环境变量 `CHROME_BIN` 指定浏览器路径。音频测试会在临时目录生成四小节练习音频。界面测试在隔离的浏览器中运行。

```powershell
npm install --no-save --package-lock=false playwright@1.52.0
npx playwright install chromium
node --test --test-concurrency=2 tests.cjs access.test.cjs recovery.test.cjs media.test.cjs panel.test.cjs hand.test.cjs clock.test.cjs references.test.cjs
```
