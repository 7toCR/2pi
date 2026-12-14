<p align="center">
  <img src="docs/images/2pi.png" width="104" alt="2pi 图标">
</p>
<h1 align="center">2pi</h1>
<p align="center">
  <b>帮你写科研论文、发明专利和软著材料的写作助手。</b><br>
  直接读你本地的数据、文稿和代码，改完标出红绿对照，哪处保留、哪处退回你说了算。
</p>
<p align="center">
  <a href="https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/2pi-0.0.6-macOS-arm64.dmg"><b>下载 macOS 版</b></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/2pi-0.0.6-Windows-x64.zip"><b>下载 Windows 版</b></a>
  &nbsp; · &nbsp;
  <a href="#命令行">命令行版</a>
  &nbsp; · &nbsp;
  <a href="https://github.com/7toCR/2pi/releases/tag/desktop-v0.0.6">发行说明</a>
</p>

[![2pi 工作界面：左边是项目文件，中间是 Word 文稿的红绿修订对照，右边是助手的修改说明。](docs/images/review.png)](docs/images/review.png)

*注：截图里的《城市绿地与热环境的空间关系》是虚构的演示项目。*

## 为什么用 2pi，而不是直接问 AI？

平时拿网页版 AI 写论文、转专利、凑软著材料，用起来往往很折腾：

- 实验表、稿件、代码要一遍遍复制粘贴，改完还得手动贴回 Word 或 LaTeX；
- AI 容易脑补结论，手头数据明明没做检验，它也敢直接写“显著提升”；
- 让它润色一段，结果顺手把别的地方改乱了，自己都看不出动了哪儿。

2pi 把 AI 直接挂在你的本地项目文件夹上，专门解决这些麻烦：

- **直接读本地材料**：把数据表、文稿、代码放进项目目录（或者拖进输入框），它自己去翻，不用来回复制粘贴。原始材料默认只读，不怕被改坏。
- **像 Word 修订一样逐段审**：改完会在文稿里用红色删除线和绿色新句标出对比，你可以一段一段点「接受」或「拒绝」，不想改的随时退回原样。
- **每处改动都能查依据**：比如上面截图里，摘要写了“绿地能够显著降低周边温度”，2pi 对照观测表后会提醒你——现有数据只看出周边温度偏低，既不能直接证明因果，也没找到显著性检验，建议改成更稳妥的表述。点开操作记录，它读了哪几个文件、改了哪几句，一清二楚。

<table>
  <tr>
    <td width="50%"><a href="docs/images/home.png"><img src="docs/images/home.png" alt="首页：选择论文、专利、软著模板，或打开已有项目"></a></td>
    <td width="50%"><a href="docs/images/conversation.png"><img src="docs/images/conversation.png" alt="对话页：展开单步操作记录，查看读了哪些文件以及修改前后对照"></a></td>
  </tr>
  <tr>
    <td><b>按任务建项目</b><br>选论文、专利或软著模板新建，也可以直接打开已有文件夹。</td>
    <td><b>展开看它干了啥</b><br>每一步读了什么文件、改了哪几句话，点开就能核对。</td>
  </tr>
</table>

## 能帮你写什么

| 场景 | 你给它什么 | 帮你产出什么 | 可以这样跟它说 |
| --- | --- | --- | --- |
| **科研论文** | 实验记录、数据表、参考文献、已有草稿 | 论文大纲、LaTeX 初稿、参考文献和证据记录（也能直接审改 Word 稿） | “先对照数据表，列出哪些结论证据够、哪些还缺对照。” |
| **发明专利** | 论文、技术方案、草图或附图 | 权利要求书、说明书、摘要、附图草稿 | “把技术问题、方案和实验效果对应起来，先列几个待确认的发明点。” |
| **软件著作权** | 源代码、功能说明、软件截图 | 设计说明书、流程图、源程序文档、信息采集卡 | “照着实际代码把功能模块理一遍，看看说明书里哪些步骤还缺截图。” |

## 安装桌面版

桌面版 **0.0.6** 已经把 Node.js、写作引擎和项目模板都打包进去了，下下来就能开，不用自己配运行环境。第一次用只需要连上你自己的模型（登录账号或填 API Key 都行）。

| 系统 | 下载与安装 |
| --- | --- |
| **macOS**（Apple Silicon，macOS 13 及以上） | [下载 DMG 安装包](https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/2pi-0.0.6-macOS-arm64.dmg)，双击打开，把 2pi 拖进「应用程序」。目前是本地临时签名，还没过 Apple 公证，第一次打开时系统可能会弹安全提示。 |
| **Windows**（x64 便携版） | [下载 ZIP 压缩包](https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/2pi-0.0.6-Windows-x64.zip)，**完整解压后**运行 `2pi.exe`，别把 exe 单独拖出来（同目录的 DLL 和 `engine` 文件夹都要留着）。需要安装 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。目前未签名，也还没在 Windows 真机上测过，遇到问题欢迎提 Issue。 |

- 想验证安装包完整性可以对照 [SHA-256 校验值](https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/SHA256SUMS.txt)。
- **注意别下错**：Release 页面底部 GitHub 自动生成的 `Source code` 只是公开仓库源码，里面没有桌面客户端，装软件请直接下上面表格里的文件。

### 四步上手

1. **建个项目**：在首页选一个模板新建文件夹，或者打开带 `2PI.md` 的已有目录。在项目卡里填好目标期刊、材料位置和写作要求，助手后面都会按这个来。
2. **配好模型**：点左下角「设置 → 登录与账号」，用浏览器登录已有订阅账号，或者直接填 API Key。配完在输入框下方随时切换模型。
3. **扔进材料**：点输入框的「＋」、粘贴图片，或者直接把文件拖进去。从电脑别处拖进来的外部文件，发送时会自动拷一份到材料目录；拖项目里已有的文件，则会直接引用它的路径，不会重复拷贝。
4. **审阅改动**：工作区可以直接看 Word、PDF 和图片，也能手动编辑 `.docx`。装了 Git 并开启检查点后，助手的修改会先写入文件并标出对比，你可以逐段点「接受」留着，或者点「拒绝」恢复原句（遇到复杂排版或整篇新生成的文件，会按整个文件来确认）。

> **数据与隐私提醒**：项目文件全存在你自己电脑上，但让 AI 干活时，对话和任务用到的材料会发给你所选的模型服务商。上传还没发表的论文、保密专利或公司源代码前，记得先确认权限和服务商的数据处理政策。联网检索和模型调用是分开管的，可以在 `/setup` 里单独配置。

## 命令行

习惯在终端里干活，或者想把写作流程接进脚本，可以直接装开源的命令行版 [`@7tocr/2pi`](https://www.npmjs.com/package/@7tocr/2pi)。它和桌面版能打开同一个项目目录，不过记得别两边同时改同一份文件。

装好 [Node.js](https://nodejs.org/) 22.19 或更新版本后，在终端跑这几行：

```bash
npm install -g @7tocr/2pi
mkdir my-paper
cd my-paper
2pi init paper
2pi
```

进去后用 `/login` 登录、`/model` 选模型，把材料放进 `materials/`，然后直接打字提要求就行。建专利或软著项目时，把上面的 `paper` 换成 `patent` 或 `ruanzhu`。

常用命令：

| 想干嘛 | 直接输入 |
| --- | --- |
| 看任务计划 / 这一轮改了哪儿 | `/plan`、`/changes` |
| 导出修订稿 / 撤回上一轮全部改动 | `/redline`、`/undo` |
| 检查论文 / 编译论文 PDF | `/paper check`、`/paper compile` |
| 照着论文起草专利 | `/patent paper/build/main.pdf` |
| 整理软著材料 | `/ruanzhu` |

### 环境要求

基础写作功能直接能用，下面几个本地工具按需安装（桌面版和命令行版通用）：

- **Git**：用来做检查点、看改动对比和一键撤回（建议装上）
- **Python（加 Pillow、PyMuPDF）**：用来解析 PDF 和生成附图
- **Tectonic 或 latexmk**：用来把 LaTeX 论文编译成 PDF

不确定电脑缺了啥，在 2pi 里跑一下 `/doctor` 就能检查依赖和检索服务；不想发在线检测请求，设置 `TWOPI_OFFLINE=1` 即可跳过。

更多文档：[命令行与模型配置](docs/cli.md) · [设计说明](DESIGN.md) · [开发计划](ROADMAP.md) · [报告问题](https://github.com/7toCR/2pi/issues)

## 开源范围与说明

- **开源部分**：本仓库公开 2pi 命令行、共用写作引擎和相关文档，采用 [MIT 许可证](LICENSE)。
- **桌面版**：**桌面应用通过 [GitHub Releases](https://github.com/7toCR/2pi/releases) 提供编译好的安装包，桌面端专有源码不在这个仓库里。** 具体授权说明随安装包附带；第三方组件以及此前按开源协议发布的代码继续适用各自的许可。
- **底层依赖**：2pi 基于 [pi](https://pi.dev) 构建，论文和专利工作流使用 [research2paper](https://github.com/7toCR/research2paper) 和 [paper2patent](https://github.com/7toCR/paper2patent)。

最后提醒一下：2pi 生成的始终是**初稿**。投稿、申请专利或登记软著之前，里面的数据、文献引用和申报材料请务必逐项核对。
