import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { slash } from "../../../core/paths.ts";
import { clip, runPython } from "../../../core/python.ts";
import type { SkillKnowledge } from "../../../core/skill.ts";
import { flowchartsDir } from "../project.ts";
import type { RuanzhuState } from "../state.ts";
import { argPath, failure, findMmdc, mmdcEnv, runCheck } from "./common.ts";

export const MMDC_FIX = "npm i -g @mermaid-js/mermaid-cli（或设置环境变量 TWOPI_MMDC 指向 mmdc）";

export function registerFlowchartsTool(pi: ExtensionAPI, skill: SkillKnowledge, state: RuanzhuState): void {
	pi.registerTool({
		name: "ruanzhu_flowcharts",
		label: "Ruanzhu Flowcharts",
		description:
			"检查并渲染软著流程图目录中的 Mermaid 源文件（mmd_check.py）：先 lint（孤立节点、判断框出口少于 2 条；功能流程图超过 10 个节点或 3 个判断框、多余形状、缺少第一行“%% 图号 标题（主要代码依据：…）”给 WARN），再用 mmdc 生成 .svg 与 3 倍 .png，并按插入 Word 的方式报告尺寸和正文字号（目标约 9 pt，不低于 7 pt）。",
		promptSnippet: "检查并渲染软著流程图（.mmd → .svg/.png），报告插入 A4 后的字号",
		promptGuidelines: ["ruanzhu_flowcharts 之后，用 read 逐张查看返回的 PNG，箭头交叉、标签压线、节点重叠都要改到干净"],
		parameters: Type.Object({
			dir: Type.Optional(Type.String({ description: "流程图目录，默认 ruanzhu/flowcharts" })),
			names: Type.Optional(Type.Array(Type.String(), { description: "只渲染这些图（文件名，可省略 .mmd）；默认全部" })),
			scale: Type.Optional(Type.Number({ description: "插入倍数，默认 0.85（与 content.py 的 FIG_SCALE 一致）" })),
			max_h: Type.Optional(Type.Number({ description: "限高（cm），默认 16.5（与 FIG_MAX_H_CM 一致）" })),
		}),
		async execute(_toolCallId, params, signal, onUpdate, ctx) {
			const dir = argPath(ctx.cwd, params.dir) ?? flowchartsDir(ctx.cwd);
			if (!existsSync(dir)) throw new Error(`目录不存在：${dir}`);
			const sources = readdirSync(dir).filter((name) => name.endsWith(".mmd"));
			if (sources.length === 0) throw new Error(`${dir} 中没有 .mmd 文件`);
			const progress = (text: string) => onUpdate?.({ content: [{ type: "text", text }], details: undefined });

			const lint = await runCheck(skill, state, { kind: "flowcharts", path: dir }, signal);
			const lines = ["lint：", clip(lint.report, 4000)];
			if (!findMmdc()) {
				lines.push("", `未渲染：没有找到 mmdc。安装：${MMDC_FIX}。安装软件前先征得用户同意。`);
				return { content: [{ type: "text", text: lines.join("\n") }], details: { dir, errors: lint.errors, rendered: [] }, isError: lint.errors > 0 };
			}

			progress(`渲染 ${params.names?.length ?? sources.length} 张流程图…`);
			const args = ["render", dir, ...(params.names ?? [])];
			if (params.scale) args.push("--scale", String(params.scale));
			if (params.max_h) args.push("--max-h", String(params.max_h));
			const run = await runPython(join(skill.scriptsDir, "mmd_check.py"), args, { cwd: dir, signal, env: mmdcEnv() });
			if (run.code !== 0) throw failure("流程图渲染", run);
			const report = run.stdout.trim();
			const wanted = (params.names ?? sources).map((name) => name.replace(/\.mmd$/, ""));
			const pngs = wanted.map((name) => join(dir, `${name}.png`)).filter((path) => existsSync(path));
			const failed = report.split("\n").filter((line) => line.startsWith("RENDER FAIL"));
			const flagged = report.split("\n").filter((line) => line.includes("<--"));
			if (failed.length === 0) state.recordRender(dir, pngs);
			lines.push("", "渲染（插入 A4 后的尺寸与字号）：", clip(report, 4000));
			if (pngs.length > 0) lines.push("", `PNG ${pngs.length} 张：`, ...pngs.map((path) => `- ${slash(path)}`));
			if (failed.length > 0) lines.push("", `${failed.length} 张渲染失败：按报错修改 .mmd（节点文字加引号、连线标签含括号时加引号）后重跑。`);
			if (flagged.length > 0) lines.push(`${flagged.length} 张字号偏小或比例不合适：先精简节点，再考虑 TB/LR 互换或拆图。`);
			lines.push("下一步：用 read 逐张查看上面的 PNG，图面干净后再写进 content.py 的 FIG。");
			return {
				content: [{ type: "text", text: lines.join("\n") }],
				details: { dir, errors: lint.errors, warnings: lint.warnings, rendered: pngs, failed: failed.length },
				isError: failed.length > 0,
			};
		},
	});
}
