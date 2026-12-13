<p align="center">
  <img src="docs/images/2pi.png" width="104" alt="翻开的书页上写着 2π">
</p>
<h1 align="center">2pi · 科研写作助手</h1>
<p align="center">
  把实验记录写成论文，从论文中提炼发明点，为软件整理登记材料。<br>
  在对话里追问依据，在文稿里逐段决定哪些修改值得保留。
</p>
<p align="center">
  <a href="https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/2pi-0.0.6-macOS-arm64.dmg"><b>下载 macOS 版</b></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/2pi-0.0.6-Windows-x64.zip"><b>下载 Windows 版</b></a>
  &nbsp; · &nbsp;
  <a href="#命令行">使用命令行</a>
  &nbsp; · &nbsp;
  <a href="https://github.com/7toCR/2pi/releases/tag/desktop-v0.0.6">发行说明</a>
</p>

[![2pi 工作页。左侧是项目文件，中间是 Word 摘要的删改对照，右侧是助手的修改依据。](docs/images/review.png)](docs/images/review.png)

*示例项目 · 城市绿地与热环境的空间关系。截图使用虚构文稿、观测记录和模拟对话。*

## 一句话，为什么要改？

> “绿地能够显著降低周边温度。”这句话有足够的证据吗？

假设手头只有不同街区的观测数据。它们能说明温度有差异，却不能单独证明差异由绿地造成。没有统计检验结果时，“显著”也需要核实。

在 2pi 里，把摘要和观测表拖进输入框，让助手核对这句话。打开**对话**，可以看到它读了哪些文件、修改了哪几处。切回**工作**，原句以红色删除线标出，建议写法“绿地周边的观测温度较低”显示在下方。你可以接受这一处，拒绝另一处，再自己补上观测范围。

<table>
  <tr>
    <td width="50%"><a href="docs/images/home.png"><img src="docs/images/home.png" alt="首页的三个项目模板与打开项目入口"></a></td>
    <td width="50%"><a href="docs/images/conversation.png"><img src="docs/images/conversation.png" alt="展开助手的 Word 修改记录，查看原句与建议写法"></a></td>
  </tr>
  <tr>
    <td><b>从项目开始</b><br>选择模板，或打开已有的本地文件夹。</td>
    <td><b>沿着改动找依据</b><br>展开操作记录，查看输入、结果和文字对照。</td>
  </tr>
</table>

## 三种写作任务

| 项目 | 手头的材料 | 可以得到 | 试着这样问 |
| --- | --- | --- | --- |
| **科研论文** | 实验记录、数据表、参考文献 | 论文大纲、LaTeX 初稿、参考文献和证据记录 | “先列出每张表能支持的结论，标出缺少对照的地方。” |
| **发明专利** | 论文、技术方案、附图 | 权利要求书、说明书、摘要及附图草稿 | “把技术问题、解决手段和实验效果逐一对应，先列出待确认的发明点。” |
| **软件著作权** | 源代码、功能说明、界面截图 | 设计说明书、流程图、源程序文档和信息采集卡 | “按实际代码梳理功能模块，找出说明书里缺少截图的步骤。” |

## 安装桌面版

桌面版 **0.0.6** 已包含 Node.js、写作引擎和项目模板。首次使用需要配置模型。

| 平台 | 下载与安装 |
| --- | --- |
| macOS 13 及以上 · Apple Silicon | [下载 DMG](https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/2pi-0.0.6-macOS-arm64.dmg)。打开映像，将 2pi 拖入“应用程序”。此构建使用本地临时签名，未经 Apple 公证。 |
| Windows x64 | [下载便携版 ZIP](https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/2pi-0.0.6-Windows-x64.zip)。完整解压后运行 `2pi.exe`，保留同目录的 DLL 和 `engine` 文件夹。需要 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。此构建未经签名，尚未在 Windows 实机验证。 |

下载后可对照 [SHA-256 校验值](https://github.com/7toCR/2pi/releases/download/desktop-v0.0.6/SHA256SUMS.txt)。发行页上由 GitHub 自动生成的 **Source code** 压缩包只包含公开仓库内容。安装桌面版请选择上表中的文件。

### 开始第一份文稿

1. **打开项目。** 选择模板新建文件夹，或打开含 `2PI.md` 的目录。项目卡里可以填写目标期刊、材料位置和写作要求。
2. **选择模型。** 打开左下角「设置 → 登录与账号」，通过浏览器登录或填写 API Key。在输入框下方切换模型。
3. **添加材料。** 点击「＋」、粘贴图片，或把已有项目文件拖入输入框。外部附件发送时会复制进材料目录，拖入项目文件会直接引用它的路径。
4. **审阅改动。** 工作页支持查看 Word、PDF 和图片，也可以手动编辑 DOCX。安装 Git 并启用检查点后，助手的修改会先写入文件。接受会保留改动，拒绝会恢复相应旧文。部分复杂排版或整份新增的文稿需要按文件审阅。

**数据与隐私**　项目文件保存在本机。使用模型时，对话及任务所需的材料会发送给所选模型服务商。上传未公开的稿件、专利材料或源代码前，请先确认使用权限和服务商的数据处理方式。联网检索可在 `/setup` 中单独配置。

## 命令行

喜欢在终端工作，或希望把写作步骤接入脚本，可以使用开源的 [`@7tocr/2pi`](https://www.npmjs.com/package/@7tocr/2pi)。命令行和桌面版能打开同一个项目。建议避免同时改写同一份文件。

安装 [Node.js](https://nodejs.org/) 22.19 或更新版本后，在终端运行以下命令。

```bash
npm install -g @7tocr/2pi
mkdir my-paper
cd my-paper
2pi init paper
2pi
```

进入交互界面后，用 `/login` 登录、`/model` 选择模型。把材料放进 `materials/`，然后输入你的写作要求。新建专利或软著项目时，将 `paper` 换成 `patent` 或 `ruanzhu`。

| 想做的事 | 在会话中输入 |
| --- | --- |
| 查看计划与本轮修改 | `/plan`、`/changes` |
| 导出修订稿或撤回上一轮 | `/redline`、`/undo` |
| 检查和编译论文 | `/paper check`、`/paper compile` |
| 从论文起草专利 | `/patent paper/build/main.pdf` |
| 整理软著材料 | `/ruanzhu` |

### 环境要求

Git 用于检查点和撤回。解析 PDF、生成附图等任务需要 Python、Pillow 和 PyMuPDF。编译论文 PDF 需要 Tectonic 或 latexmk。运行 `/doctor` 可以检查依赖及检索服务，设置 `TWOPI_OFFLINE=1` 可跳过在线检测。

[命令行与模型配置](docs/cli.md) · [设计说明](DESIGN.md) · [开发计划](ROADMAP.md) · [报告问题](https://github.com/7toCR/2pi/issues)

## 源码与许可

本仓库公开 2pi 命令行、共用写作引擎和相关文档，采用 [MIT 许可证](LICENSE)。**桌面应用通过 [GitHub Releases](https://github.com/7toCR/2pi/releases) 分发编译产物，桌面端专有源码不在本仓库中。** 桌面版的授权说明随安装包提供。第三方组件及此前按开源许可证发布的代码继续适用各自的许可。

2pi 基于 [pi](https://pi.dev) 构建。论文与专利工作流使用 [research2paper](https://github.com/7toCR/research2paper) 和 [paper2patent](https://github.com/7toCR/paper2patent)。使用生成的初稿前，请逐项核对数据、引用和申报材料。
