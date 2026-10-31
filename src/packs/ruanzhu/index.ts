import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { AGENT_ROOT, resolvePython, resolveSkillDir } from "../../core/config.ts";
import type { DoctorCheck } from "../../core/doctor.ts";
import { findSoffice, findUnoPython } from "../../core/office.ts";
import { cleanPathArg, isInside, normalizePath, slash } from "../../core/paths.ts";
import { clip } from "../../core/python.ts";
import { loadSkill, referenceIndex } from "../../core/skill.ts";
import type { Pack } from "../types.ts";
import { ruanzhuBlocks } from "./blocks.ts";
import { registerRuanzhuCommands } from "./commands.ts";
import { cardPath, contentPath, flowchartsDir, isCardFile, isContentSource, RUANZHU_DIR, ruanzhuDir, ruanzhuSettings, softwareIdentity } from "./project.ts";
import { ruanzhuRedline } from "./redline.ts";
import { RuanzhuState } from "./state.ts";
import { registerBuildTool } from "./tools/build.ts";
import { registerCardTool } from "./tools/card.ts";
import { registerCheckTool } from "./tools/check.ts";
import { checkAdvice, checkDefaults, findMmdc, findPdftotext, onPath, runCheck } from "./tools/common.ts";
import { MMDC_FIX, registerFlowchartsTool } from "./tools/flowcharts.ts";
import { registerSourceTool } from "./tools/source.ts";

/** When to read each reference, in roughly the order the materials need them. */
const REFERENCE_GUIDE: Record<string, string> = {
	"registration-rules.md": "每次接手都要读：鉴别材料规则、页数与源程序量、2026 年新版申请表、AI 承诺的告知方式（第 4 节）",
	"code-facts.md": "读代码之前必读：确定代码基线、区分自研与第三方代码、事实表 facts.md、措辞不超过代码能证明的范围",
	"flowcharts.md": "画流程图之前必读：图表规划、Mermaid 开头配置、符号约定、踩过的坑、精简已有流程图（restyle）",
	"design-doc-writing.md": "写说明书之前必读：两种版式、章节骨架、每章写法、语言、软件说明书（截图）",
	"document-generation.md": "第一次写 content.py 之前必读：模板选择、content.py 字段契约、目录页码、写回用户文件、restyle 与 --like",
	"source-code-doc.md": "生成源代码文档之前必读：选材与排列、照参考件（--like）、同一申请人的多份软著（--sibling）、源程序量",
	"info-card.md": "起草采集卡之前必读：字段与来源、JSON 格式、源程序量变化后同步",
	"compliance-review.md": "review 模式的流程，以及各检查项代码（H/N/W/F/P/T/S/K）的含义",
	"quality-checklist.md": "交付前逐项核对",
};

const GUIDE = `本领域交付：软著（计算机软件著作权登记）材料草稿——详细设计说明书（或围绕用户截图的软件说明书）DOCX、源代码文档 DOCX（前后各 30 页、每页不少于 50 行）、信息采集卡（Word + Markdown）、流程图目录；以及待确认事项和需要申请人处理的事项。产出是草稿，不是法律意见，登记规则以代理机构和版权保护中心的最新要求为准。

文件（skill 中写到 \`<仓库>/docs/softcopyright/\`、"Claude 的工作区"的内容，在 2pi 中一律写到项目的 ${RUANZHU_DIR}/ 下）：
- ${RUANZHU_DIR}/facts.md：事实表，每条注明出处（文件:函数 或 宏名）。后面所有材料的依据。
- ${RUANZHU_DIR}/flowcharts/：.mmd 源文件、渲染出的 .svg/.png、README.md（代码依据、图表清单、待确认事项）。
- ${RUANZHU_DIR}/content.py：说明书内容（build_docx.py 的字段契约），第一次整体写出，之后用 edit 局部修改。
- ${RUANZHU_DIR}/info_card.json：采集卡字段，未知项写【待填：…】。
- ${RUANZHU_DIR}/files.txt：源代码文档的收录顺序（需要时）。
- ${RUANZHU_DIR}/out/：生成的 DOCX、PDF、源代码统计.json、预览图。
- 截图只来自用户：materials/shots/ 或项目卡的“截图目录”。不得自己截图，不得用流程图或其他软件的截图代替。

项目卡 2PI.md 的“软著”一节：软件全称、版本号、源代码、代码基线、参考软著、参考源代码、目标模板、采集卡模板、截图目录、同申请人软著。工具默认从这里取软件全称、版本号、源代码路径、--like 参考件和 --sibling；用户在对话中给出、而项目卡还没写的，写进 2PI.md，后面的工具调用就不必重复传参。

源代码只读：
- 项目卡“源代码”指向的目录受写入保护。不切换分支，不 checkout、stash、reset，不修改源文件、配置或依赖。
- 需要非当前分支的代码时，用 \`git -C <仓库> archive <ref> | tar -x -C .2pi/scratch/<目录>\` 或 \`git -C <仓库> show <ref>:<路径>\` 取到 .2pi/scratch/ 再读。
- 记录基线：\`git -C <仓库> log -1 --format='%H %ad'\` 和 \`git -C <仓库> status --short\`，写进 flowcharts/README.md 和交付消息。

本机环境（2pi 运行在用户自己的电脑上，没有"云端工作区"）：
- skill 说 mmdc、LibreOffice "只在 Claude 的云端工作区安装"，在 2pi 中改为：缺少 mmdc、LibreOffice、poppler、Pillow 时，告诉用户 /doctor 给出的安装方法，由用户决定是否安装；不要擅自安装全局软件。
- 缺工具时照常推进：没有 mmdc 就写 .mmd 并用 ruanzhu_check flowcharts 检查，交付时说明图未渲染；没有 LibreOffice 时说明书照样生成，目录页码请用户在 Word 中更新，检查退化为文本检查。

工具对应关系（skill 与本 agent 的工具有出入时以此为准）：
- check_ruanzhu.py design/source/card 与 mmd_check.py lint → ruanzhu_check（kind 分别为 design、source、card、flowcharts）。
- mmd_check.py render → ruanzhu_flowcharts（先 lint 再渲染，返回 PNG）。
- build_docx.py → ruanzhu_build（生成后自动检查，并把 PDF 逐页缩略图拼成总览图）；skill 中"pdftoppm -r 60 生成缩略图拼起来看"就是看这些总览图。
- source_code_docx.py stats/build → ruanzhu_source（build 会同步 ${RUANZHU_DIR}/out/源代码统计.json，并自动检查）。
- fill_info_card.py → ruanzhu_card（先检查，有 ERROR 时拒绝填写）。
- docx_to_content.py（restyle 时拆出已有说明书的 content.py）、doc_replace.py（.doc 采集卡等长替换）没有专用工具，用 bash 运行下面知识库目录中的脚本。
- 读参考软著与模板：skill 用 pandoc，没有 pandoc 时用 paper_ingest 解析 DOCX/PDF；看版式用 pdf_preview 或 ruanzhu_build 的总览图。
- 不在用户面前贴大段内部材料（事实表、规划），写在文件里。

AI 承诺：按 skill 第 1 步与 registration-rules.md 第 4 节，开始前用一两句话告知用户一次（交互模式可用 ask_user，与其他必须问的问题一起问），用户决定继续后正常完成、不再反复提醒；交付时在"需要你处理的事项"里再提醒一次。

交付消息：产出了什么（文件路径）、用了哪个模板和代码基线；源程序量与说明书页数；待确认事项（代码确认不了的逻辑）；需要申请人提供或处理的事项（【待填】字段、截图、营业执照、签章与手抄承诺、合同）；AI 承诺提醒；提醒在 Word 中更新目录；本稿是草稿，以代理机构和版权中心的最新要求为准。不粘贴大段内容。`;

function pythonHas(module: string): boolean {
	try {
		const python = resolvePython();
		return spawnSync(python.command, [...python.args, "-c", `import ${module}`], { stdio: "ignore", windowsHide: true }).status === 0;
	} catch {
		return false;
	}
}

export function createRuanzhuPack(skillDir?: string): Pack {
	const skill = loadSkill(
		skillDir ??
			resolveSkillDir("ruanzhu-docs", "RUANZHU_SKILL_DIR", [
				join(AGENT_ROOT, "..", "skills", "ruanzhu-docs"),
				join(AGENT_ROOT, "skills", "ruanzhu-docs"),
			]),
		REFERENCE_GUIDE,
	);
	const state = new RuanzhuState();
	const example = `${skill.assetsDir}/example`;

	return {
		id: "ruanzhu",
		title: "源代码 → 软件著作权登记材料（说明书、源代码文档、信息采集卡）",
		skill,
		blocks: ruanzhuBlocks,
		redline: ruanzhuRedline,

		detect(cwd) {
			return [contentPath(cwd), cardPath(cwd), join(ruanzhuDir(cwd), "facts.md"), flowchartsDir(cwd)].some((path) => existsSync(path));
		},

		init(cwd) {
			const dir = ruanzhuDir(cwd);
			if (existsSync(dir)) return [];
			mkdirSync(dir, { recursive: true });
			return [`${RUANZHU_DIR}/`];
		},

		register(pi, core) {
			registerCheckTool(pi, skill, state);
			registerFlowchartsTool(pi, skill, state);
			registerSourceTool(pi, skill, state);
			registerBuildTool(pi, skill, state);
			registerCardTool(pi, skill, state);
			registerRuanzhuCommands(pi);
			// Track what this turn changed, for the end-of-turn checks and reminders.
			pi.on("tool_result", (event, ctx) => {
				if (event.isError || (event.toolName !== "write" && event.toolName !== "edit")) return undefined;
				const raw = typeof event.input.path === "string" ? event.input.path : "";
				const path = resolve(ctx.cwd, cleanPathArg(raw));
				if (!isInside(path, ruanzhuDir(ctx.cwd)) && !core.activePacks(ctx.cwd).includes("ruanzhu")) return undefined;
				if (isInside(path, join(ruanzhuDir(ctx.cwd), "out"))) return undefined;
				try {
					if (path.toLowerCase().endsWith(".mmd")) state.markFlowchart(dirname(path));
					else if (isCardFile(path)) state.markCard(path);
					else if (path.toLowerCase().endsWith(".py") && isContentSource(path, readFileSync(path, "utf8"))) state.markContent(path);
				} catch {
					// Unreadable file: nothing to track.
				}
				return undefined;
			});
		},

		guide() {
			return `${GUIDE}\n\n${referenceIndex(skill, [
				{
					path: example,
					guide: "完整示例（虚构的嵌入式软件）：content.py、info_card.json、flowcharts/*.mmd 与 src/ 源代码，可照着写；只示范字段、写法与粒度",
				},
			])}`;
		},

		stateLines(cwd, core) {
			const rel = (path: string) => slash(relative(normalizePath(cwd), path)) || path;
			const lines: string[] = [];
			if (core.activePacks(cwd).includes("ruanzhu")) {
				const identity = softwareIdentity(cwd);
				lines.push(
					identity.name && identity.version
						? `软著：${identity.name} ${identity.version}（取自${identity.from}）。`
						: "软著：还不知道软件全称或版本号；能从模板封面、页眉或代码中读到就写进 2PI.md，读不到再问用户。",
				);
				const settings = ruanzhuSettings(cwd);
				lines.push(
					settings.sources.length > 0
						? `软著源代码（只读）：${settings.sources.map(rel).join("、")}${settings.baseline ? `；代码基线 ${settings.baseline}` : "；代码基线未记录"}。`
						: "软著源代码：项目卡没有写“源代码”路径。",
				);
			}
			for (const [path, record] of state.lastCheck) {
				const dirty = state.dirtyCards.has(path) || state.dirtyFlowcharts.has(path);
				if (!dirty) lines.push(`软著 ${record.kind} ${rel(path)}：最近一次检查 ${record.errors} 个 ERROR、${record.warnings} 个 WARN。`);
			}
			if (state.dirtyCards.size > 0) lines.push(`采集卡改动后未检查：${[...state.dirtyCards].map(rel).join("、")}。`);
			if (state.dirtyFlowcharts.size > 0) lines.push(`流程图改动后未检查：${[...state.dirtyFlowcharts].map(rel).join("、")}。`);
			if (state.staleContent.size > 0) lines.push(`说明书内容改动后未重新生成：${[...state.staleContent].map(rel).join("、")}。`);
			return lines;
		},

		agentAreas(cwd) {
			return [ruanzhuDir(cwd)];
		},

		/** The source code the materials describe; the project folder itself is protected file by file instead. */
		readOnlyAreas(cwd) {
			return ruanzhuSettings(cwd).sources.filter((path) => !isInside(cwd, path));
		},

		/** Check the cards and flowcharts changed in this turn; keep reporting documents that still have ERRORs. */
		async autoCheck(cwd, _core, signal) {
			const parts: string[] = [];
			const checked = new Set<string>();
			let needsFix = false;
			const run = async (kind: "card" | "flowcharts", path: string) => {
				checked.add(path);
				try {
					const defaults = kind === "card" ? checkDefaults(cwd, "card") : {};
					const outcome = await runCheck(skill, state, { ...defaults, kind, path }, signal);
					parts.push([`${slash(path)}（${kind === "card" ? "采集卡" : "流程图"}）`, clip(outcome.report, 3000), checkAdvice(outcome)].join("\n"));
					needsFix ||= outcome.errors > 0;
				} catch (error) {
					(kind === "card" ? state.dirtyCards : state.dirtyFlowcharts).delete(path);
					parts.push(`${slash(path)} 检查未能运行：${error instanceof Error ? error.message : String(error)}`);
				}
			};
			for (const path of [...state.dirtyCards]) await run("card", path);
			for (const dir of [...state.dirtyFlowcharts]) await run("flowcharts", dir);
			for (const [path, record] of state.lastCheck) {
				if (record.errors > 0 && !checked.has(path)) {
					parts.push(`${slash(path)} 最近一次 ${record.kind} 检查仍有 ${record.errors} 个 ERROR，运行 ruanzhu_check 查看并修复。`);
					needsFix = true;
				}
			}
			if (parts.length === 0) return undefined;
			return { text: ["软著：本轮修改后的自动检查", ...parts].join("\n\n"), needsFix };
		},

		doctor() {
			const group = "软著材料";
			const soffice = findSoffice();
			const checks: DoctorCheck[] = [
				soffice
					? { group, name: "LibreOffice", status: "ok", detail: soffice }
					: {
							group,
							name: "LibreOffice",
							status: "warn",
							detail: "没有找到：说明书目录页码无法回填，页数、每页行数无法渲染核对，Word 版采集卡无法填写",
							fix: "安装 LibreOffice，或设置环境变量 SOFFICE 指向 soffice",
						},
				findPdftotext()
					? { group, name: "poppler", status: "ok", detail: "pdftotext 可用（核对页数与每页行数）" }
					: { group, name: "poppler", status: "warn", detail: "没有 pdftotext：页数、每页行数、目录页码无法核对", fix: "macOS：brew install poppler；Linux：安装 poppler-utils" },
				findMmdc()
					? { group, name: "Mermaid（mmdc）", status: "ok", detail: findMmdc() ?? "" }
					: { group, name: "Mermaid（mmdc）", status: "warn", detail: "没有 mmdc：流程图只能写 .mmd 并检查，无法渲染成 PNG 插入说明书", fix: MMDC_FIX },
				pythonHas("PIL")
					? { group, name: "Pillow", status: "ok", detail: "说明书插图与页面总览图可用" }
					: { group, name: "Pillow", status: "fail", detail: "没有 Pillow：说明书无法生成（build_docx.py 用它处理插图）", fix: "python3 -m pip install Pillow" },
			];
			if (!onPath("zip")) {
				checks.push({ group, name: "zip", status: "fail", detail: "没有 zip 命令：说明书无法打包成 DOCX", fix: "安装 zip（Windows 可用 Git for Windows 自带的 zip 或 Cygwin）" });
			}
			if (soffice) {
				checks.push(
					findUnoPython(soffice)
						? { group, name: "LibreOffice UNO", status: "ok", detail: "可以填写 Word 版采集卡" }
						: { group, name: "LibreOffice UNO", status: "warn", detail: "没有可导入 uno 的 Python：采集卡只生成 Markdown 版", fix: "Linux 安装 python3-uno；macOS/Windows 使用 LibreOffice 自带的 Python" },
				);
			}
			return checks;
		},

		pendingWork(core) {
			const items: string[] = [];
			const unseen = state.flowchartImages.filter((path) => !core.hasViewed(path));
			if (unseen.length > 0) items.push(`还有 ${unseen.length} 张流程图没有查看：${unseen.map(slash).join("、")}`);
			for (const [document, preview] of state.previews) {
				const missing = preview.images.filter((path) => !core.hasViewed(path));
				if (preview.sheets && missing.length > 0) items.push(`${slash(document)} 的页面总览图还有 ${missing.length} 张没有查看：${missing.map(slash).join("、")}`);
				if (!preview.sheets && missing.length === preview.images.length) items.push(`${slash(document)} 的预览页一张都没有查看（${slash(preview.images[0] ?? "")} 等）。`);
			}
			if (state.unrendered.size > 0 && findMmdc()) items.push(`流程图改动后没有重新渲染（ruanzhu_flowcharts）：${[...state.unrendered].map(slash).join("、")}`);
			if (state.staleContent.size > 0) items.push(`说明书内容改动后没有重新生成（ruanzhu_build）：${[...state.staleContent].map(slash).join("、")}`);
			return items;
		},
	};
}
