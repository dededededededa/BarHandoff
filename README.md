# BarHandoff · AI DAW 的 Codex 右侧栏扩展

**BarHandoff 为 Windows 版 [AI DAW（heshengtao/ai-daw）](https://github.com/heshengtao/ai-daw) 添加「Codex 编曲」面板。** 在右侧用中文聊天，Codex 通过宿主的本机 MCP 读取当前工程。你可以在钢琴卷帘里手动改几颗 MIDI 音符，再让它读回改动，在同一轨道续写下一段。无需来回导出和导入 MIDI。

[中文文档](https://dededededededa.github.io/BarHandoff/) · [安装与首次只读检查](https://dededededededa.github.io/BarHandoff/quickstart/) · [四小节练习：手动改音后让 AI 续写](https://dededededededa.github.io/BarHandoff/examples/)

**从哪里安装？** 已经装好 AI DAW 1.9.2 的用户，在本仓库点 **Code → Download ZIP**，按[安装步骤](#安装与启动)加载第三方应用扩展 `local-codex-music`。安装成功后，在 AI DAW 的面板菜单找「Codex 编曲」（Codex Studio）。需要可用的 Codex 账号，无需安装 VS Code。

**能只改指定小节吗？** 在消息中写清轨名和起止小节，例如「只给电钢琴轨的第 3、4 小节续写」。这是一条给模型的指令，其余小节仍可写入。先用「只读」核对目标片段，再用「可编曲」写入，最后比较修改前后的音符。

**BarHandoff** is a third-party Codex sidebar for AI DAW on Windows. Edit MIDI notes by hand in the piano roll, then ask Codex to read the changes and continue the phrase in the same project. Specify the track and bar numbers in chat. Codex cannot see your mouse selection.

[English documentation](https://dededededededa.github.io/BarHandoff/en/) · [Install the sidebar](https://dededededededa.github.io/BarHandoff/en/quickstart/) · [Continue a four-bar MIDI phrase after a manual edit](https://dededededededa.github.io/BarHandoff/en/examples/)

## 适合我的编曲环境吗？

- **已有 AI DAW 工程，想在写旋律和手动改音之间来回切换。** 可以直接用侧栏读写当前工程，保留原来的时间轴和钢琴卷帘。
- **想在其他宿主里直接加载 VST3，或只用浏览器编曲。** 本仓库只提供 AI DAW 应用扩展，不能当作通用插件或网页版工作站安装。
- **只想先试 MIDI，是否要装音频模型？** 不需要。音轨分离和重演是可选功能。侧栏仍需可用的 Codex 账号和额度。

## 手动改了音符，怎样让 AI 从第 3 小节接着写？

先用「只读」确认它看到了你刚改的音，再切到「可编曲」续写。**小节范围靠文字指定，侧栏看不到鼠标选区，也没有给其余小节加写保护。** 写入前请先保存工程。

在一个 4/4 拍的练习工程里，建一条名为「电钢琴」的轨道，准备四小节 MIDI 片段。先写两小节单音旋律，留空后两小节。

| 步骤 | 操作或可直接发送的指令 | 怎样检查 |
| --- | --- | --- |
| 1 · 只读 | 列出电钢琴轨第 1、2 小节各音符的 MIDI 音高、起拍和时值。先别写入。 | 记下最后一个音的音高。 |
| 2 · 手动修改 | 等回复结束，在钢琴卷帘里把最后一个音向上拖两个半音，起拍和时值保持不变。 | 记下修改后的音高，先别告诉 Codex。 |
| 3 · 再次只读 | 点侧栏顶部「＋」新建对话，保持工程打开。问「重新读取电钢琴轨第 2 小节，最后一个音的 MIDI 音高、起拍和时值是多少？」 | 音高应比第 1 步高 2。例如原来是 62，现在应读到 64。起拍和时值应不变。数值不符就先停下。 |
| 4 · 可编曲 | 保留电钢琴轨前两小节，沿用刚改过的结尾动机，只续写第 3、4 小节。不要动其他轨。完成后读回核对。 | 检查新音符的位置，并核对前两小节，尤其是自己拖过的那个音。 |

上表是练习步骤，示例音高取决于你写的旋律。若结果超出范围，用宿主的撤销功能逐步还原。点击「停止」只中断后续操作，已写入的音符仍在工程里。

### 如何只读核对手改的音符？

在已连接 AI DAW 的 Codex 中，可以参考可选的 [barhandoff-midi-check 只读 Skill](skills/barhandoff-midi-check/SKILL.md)。它说明如何按轨道和小节读取 MIDI、比较音高和时值。先在「只读」模式问「电钢琴第 2 小节最后两个音分别在哪一拍，音高是多少？」手动拖动末音后再问一次。新对话没有修改前的读数时，自己对照两次回复。

这份 Skill 只提供文字步骤。使用侧栏时仍需自行选择「只读」模式。

### 新对话如何读到手动改过的 MIDI？

在同一工程中点[新对话](panel.js#L158)时，桥接服务会[标记对话分界](bridge.cjs#L258)。下一次普通编曲请求[只带分界后的聊天内容](bridge.cjs#L91-L96)，旧记录仍可能保存在本机。轨道和片段来自[当前工程概览](workstation.cjs#L74-L78)，具体音高通过[读取片段音符](workstation.cjs#L147-L154)获得。

想再核对一次，可以在第 3 步结束后自行选择另一个音高，只上下拖动同一颗音符。另开对话，原样再问一次。两次读出的音高应该跟着变化，起拍和时值应该保持一致。确认无误后，再决定从哪个版本接着写。

| 你要确认的事 | 可以检查的实现 |
| --- | --- |
| 如何找到刚才改过的音？ | [编曲指令](codex.cjs#L12-L14)要求先查工程和操作记录，再按片段读取音符。 |
| 「只读」能写音符吗？ | [读写检查](workstation.cjs#L104-L114)限制可用操作。[只读测试](tests.cjs#L77-L84)验证能读音符、不能添加音符。 |
| 生成中我又动了工程会怎样？ | [冲突处理](recovery.cjs#L45-L85)会检查变更，无法安全合并时停止后续写入。[冲突测试](tests.cjs#L69-L76)展示了这种情况。 |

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

**如何确认装对了？** [安装脚本](setup.cjs#L12-L39)注册的本地扩展 ID 是 `local-codex-music`，中文面板叫「Codex 编曲」，英文叫「Codex Studio」。确认安装输出显示 `loaded`，在 AI DAW 右侧打开面板，选「只读」询问当前工程的轨道名称，和时间轴逐条核对。

| 遇到的问题 | 先检查这里 |
| --- | --- |
| 找不到侧栏 | 检查宿主版本、应用扩展设置和面板菜单。若同名扩展来自其他目录，保留原安装，先核对来源。 |
| 能聊天但读不到音符 | 检查本机 MCP 是否启用、工程是否正确，以及目标片段是否为 MIDI。音频波形没有可直接读取的 MIDI 音符。 |
| 能读到但没有写入 | 先确认上一轮已经结束，再查看是否仍处于「只读」或出现工程冲突提示。核对最新内容后再发起操作。 |

需要停用时，在 AI DAW 的应用扩展设置里关闭该扩展。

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

下面的核心测试使用隔离的测试数据，检查权限、冲突和恢复逻辑。它们不会调用真实模型，也不能证明某一次续写遵守了小节范围。实际编曲请按上面的四小节练习核对。

```powershell
node --test tests.cjs access.test.cjs recovery.test.cjs
```

完整测试需要上述音频依赖和模型、AI DAW 1.9.2 的本机前端文件、Playwright 与可用的 Chromium 浏览器。可以用环境变量 `CHROME_BIN` 指定浏览器路径。音频测试会在临时目录生成四小节练习音频。界面测试在隔离的浏览器中运行。

```powershell
npm install --no-save --package-lock=false playwright@1.52.0
npx playwright install chromium
node --test --test-concurrency=2 tests.cjs access.test.cjs recovery.test.cjs media.test.cjs panel.test.cjs hand.test.cjs clock.test.cjs references.test.cjs
```
