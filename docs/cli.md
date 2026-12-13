# 2pi 命令行指南

[返回首页](../README.md) · [下载桌面版](https://github.com/7toCR/2pi/releases/latest)

## 安装与更新

命令行需要 Node.js 22.19 或更新版本。可用 `npm install -g @7tocr/2pi@latest` 安装或升级，运行 `2pi --version` 查看本机版本。仅更新模型目录时可用 `2pi update --models`。

从本仓库运行公开的命令行工具也很简单。

```bash
git clone https://github.com/7toCR/2pi.git
cd 2pi
npm ci --ignore-scripts
python3 -m pip install -r python/requirements.txt
node bin/2pi.mjs --help
```

推荐在 Python 虚拟环境中安装依赖。可用 `TWOPI_PYTHON` 指定解释器。编译论文需要 Tectonic 或 latexmk，导出专利 PDF 可使用 LibreOffice 或 Word。检查点和撤回依赖 Git。

## 登录与模型

在项目目录运行 `2pi`，输入 `/login` 选择服务商并按提示登录。用 `/model` 切换模型，用 `/thinking` 调整推理强度。`2pi auth check --provider <id>` 可检查凭据配置。

默认配置保存在 `~/.2pi/agent`，Windows 下为 `%USERPROFILE%\.2pi\agent`。使用 `2pi import-pi` 可导入已有 pi 配置，使用 `2pi import-codex --model <模型名>` 可读取 Codex 的模型配置。`TWOPI_USE_PI_CONFIG=1` 会直接共用 pi 的配置目录，此时更换凭据和退出登录也会影响 pi。

### 自定义模型服务

使用兼容接口时，可按下面的格式编辑 `~/.2pi/agent/models.json`。替换地址和模型标识，在运行 2pi 的环境中设置 `MY_API_KEY`。不要把密钥写入项目目录。

```json
{
  "providers": {
    "my-api": {
      "baseUrl": "https://api.example.com/v1",
      "api": "openai-completions",
      "apiKey": "$MY_API_KEY",
      "models": [
        { "id": "model-id", "input": ["text"], "contextWindow": 128000 }
      ]
    }
  }
}
```

## 项目与会话

在空目录运行 `2pi init paper`、`2pi init patent` 或 `2pi init ruanzhu`。如需复用论文证据撰写专利，命令行也支持 `2pi init both`。打开 `2PI.md` 补充目标、限制和材料说明。

| 路径 | 用途 |
| --- | --- |
| `materials/` | 原始材料，默认只读 |
| `notes/evidence.json` | 记录论据与来源 |
| `paper/` | 论文、章节、参考文献、图表和编译结果 |
| `patent/` | 专利内容、申请文件和附图 |
| `ruanzhu/out/` | 说明书、源程序文档与采集卡 |
| `.2pi/` | 检查点、修订记录和检查报告 |

进入交互界面后，按 F2 开关流程面板，按 F3 切换步骤与树状视图。用 `/resume` 切换会话，或在下次启动时执行 `2pi -c` 继续最近一次对话。

### 三个常见工作流

- **论文**　把原始记录放进 `materials/`，先请助手列出数据缺口。写完初稿后用 `/paper check` 检查，用 `/paper compile` 编译。
- **专利**　用 `/patent materials/paper.pdf` 读取已有论文，或用 `/review <草稿>` 检查申请初稿。对照原始材料核实发明点、附图和技术效果。
- **软著**　在项目卡中填写软件名、版本和只读源码路径。`/ruanzhu design` 生成设计说明，`/ruanzhu source` 整理源程序，`/ruanzhu card` 生成采集卡。

每次运行后，`/changes` 可查看修改，`/checkpoints` 可查看检查点，`/redline` 可导出修订稿。确认要撤回整轮文件改动时再执行 `/undo`。

### 脚本调用

配置好模型后，在项目目录运行以下命令。`-p` 模式会在任务完成后退出。

```bash
2pi -p "根据 materials/ 中的实验记录列出方法与结果提纲，缺失的数据标为待核对"
```

`/setup` 管理检索服务设置，`/research` 查看调研记录。联网权限与模型调用是两项独立设置。发送前请检查材料是否适合交给所选服务商。

## 参与开发

公开仓库包含命令行和共用引擎。运行 `npm run check`、`npm test` 和 `npm run build` 检查改动。提交问题或补丁时，请移除真实项目、会话记录及访问凭据。
