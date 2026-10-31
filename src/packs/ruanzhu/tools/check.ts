import { StringEnum, Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { slash } from "../../../core/paths.ts";
import { clip } from "../../../core/python.ts";
import type { SkillKnowledge } from "../../../core/skill.ts";
import type { RuanzhuState } from "../state.ts";
import { argPath, canRender, checkAdvice, checkDefaults, likeArg, runCheck } from "./common.ts";

const KINDS = ["design", "source", "card", "flowcharts"] as const;

const WHERE: Record<(typeof KINDS)[number], string> = {
	design: "说明书 DOCX（默认 ruanzhu/out/ 下最新的 *说明书.docx）",
	source: "源代码文档 DOCX（默认 ruanzhu/out/ 下最新的 *_源代码.docx）",
	card: "采集卡 JSON（默认 ruanzhu/info_card.json）",
	flowcharts: "流程图目录（默认 ruanzhu/flowcharts）",
};

export function registerCheckTool(pi: ExtensionAPI, skill: SkillKnowledge, state: RuanzhuState): void {
	pi.registerTool({
		name: "ruanzhu_check",
		label: "Ruanzhu Check",
		description:
			"软著材料形式检查。design：页眉“软件全称 版本号”与页码域、未定稿字样、网址公司名、每个功能章节有无流程图、图号、页数与源程序量、无图页行数、目录页码（H/N/W/F/P/T 检查项）；source：页眉页码、60 页、每页不少于 50 行、首行末行、可疑行、注释空行占比、与同申请人另一份软著的重合（S 检查项）；card：采集卡字段、【待填】项、主要功能 500–1300 字、日期顺序、源程序量、与说明书页眉一致（K 检查项）；flowcharts：Mermaid 流程图的孤立节点、判断框出口、节点数与形状。项目卡写了参考软著时自动照它比较版式（--like）。软件全称、版本号、源程序量默认取自项目卡、采集卡与源代码统计。",
		promptSnippet: "软著材料形式检查：design 说明书、source 源代码文档、card 采集卡、flowcharts 流程图",
		parameters: Type.Object({
			kind: StringEnum(KINDS, { description: "检查对象：design、source、card、flowcharts" }),
			path: Type.Optional(Type.String({ description: `要检查的文件或目录。${Object.values(WHERE).join("；")}` })),
			name: Type.Optional(Type.String({ description: "软件全称（design/source；默认取自项目卡或采集卡）" })),
			version: Type.Optional(Type.String({ description: "版本号，如 V1.0（design/source）" })),
			code_lines: Type.Optional(Type.Number({ description: "源程序量（design；默认取自 ruanzhu/out/源代码统计.json）" })),
			like: Type.Optional(Type.String({ description: "参考件 DOCX（design/source），逐项比较版式；默认用项目卡的参考软著，传空字符串则不比较" })),
			sibling: Type.Optional(Type.Array(Type.String(), { description: "同一申请人另一份软著的源代码文档（source）" })),
			design: Type.Optional(Type.String({ description: "说明书 DOCX（card：核对页眉中的名称与版本号）" })),
			stats: Type.Optional(Type.String({ description: "源代码统计 JSON（card：核对源程序量）" })),
			pdf: Type.Optional(Type.String({ description: "该文档已有的 PDF（design/source），省去一次 LibreOffice 渲染" })),
		}),
		async execute(_toolCallId, params, signal, _onUpdate, ctx) {
			const defaults = checkDefaults(ctx.cwd, params.kind);
			const path = argPath(ctx.cwd, params.path) ?? defaults.path;
			if (!path) throw new Error(`没有找到要检查的${WHERE[params.kind]}，请传入 path。`);
			const render = canRender();
			const outcome = await runCheck(
				skill,
				state,
				{
					kind: params.kind,
					path,
					name: params.name ?? defaults.name,
					version: params.version ?? defaults.version,
					codeLines: params.code_lines ?? defaults.codeLines,
					like: params.like === undefined ? defaults.like : likeArg(ctx.cwd, params.like, undefined),
					siblings: params.sibling?.map((item) => argPath(ctx.cwd, item) ?? item) ?? defaults.siblings,
					design: argPath(ctx.cwd, params.design) ?? defaults.design,
					stats: argPath(ctx.cwd, params.stats) ?? defaults.stats,
					pdf: argPath(ctx.cwd, params.pdf),
					render,
				},
				signal,
			);
			const notes: string[] = [];
			if ((params.kind === "design" || params.kind === "source") && !render && !params.pdf) {
				notes.push("注意：没有 LibreOffice 或 pdftotext，只做了文本检查；页数、每页行数、目录页码未核对（/doctor 查看如何安装）。");
			}
			return {
				content: [{ type: "text", text: [`${slash(path)}`, clip(outcome.report), checkAdvice(outcome), ...notes].join("\n\n") }],
				details: { kind: params.kind, path, errors: outcome.errors, warnings: outcome.warnings },
			};
		},
	});
}
