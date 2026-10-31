import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { cleanPathArg, splitArgs } from "../../core/paths.ts";

/** The skill's modes, with what each produces (SKILL.md, 模式). */
export const MODES = {
	full: "全套材料：设计说明书、源代码文档、信息采集卡，并逐项检查",
	design: "详细设计说明书（含流程图）",
	manual: "软件说明书 / 用户手册（围绕用户提供的截图）",
	source: "源代码文档与源程序量统计",
	card: "信息采集卡（Word + Markdown）",
	restyle: "照参考软著重排已有材料：正文不动，版式、流程图与源代码每页行数与参考件一致",
	review: "审查已有材料是否合规、还缺哪些材料（只出问题清单，不直接改）",
} as const;
type Mode = keyof typeof MODES;
const NAMES = Object.keys(MODES) as Mode[];

function send(pi: ExtensionAPI, ctx: ExtensionCommandContext, text: string): void {
	pi.sendUserMessage(text, ctx.isIdle() ? undefined : { deliverAs: "followUp" });
}

export function registerRuanzhuCommands(pi: ExtensionAPI): void {
	pi.registerCommand("ruanzhu", {
		description: `撰写软著材料：/ruanzhu [${NAMES.join("|")}] [源代码或材料路径]（不带路径时用 2PI.md 的“源代码”）`,
		getArgumentCompletions: (prefix) =>
			splitArgs(prefix).length <= 1 && !prefix.endsWith(" ")
				? NAMES.filter((mode) => mode.startsWith(prefix.trim())).map((mode) => ({ value: mode, label: `${mode}  ${MODES[mode]}` }))
				: null,
		handler: async (args, ctx) => {
			const parts = splitArgs(args);
			const mode = NAMES.find((value) => value === parts[0]) ?? "full";
			const path = (NAMES.includes(parts[0] as Mode) ? parts.slice(1) : parts).join(" ");
			if (path && !existsSync(resolve(ctx.cwd, cleanPathArg(path)))) {
				ctx.ui.notify(`找不到：${path}`, "error");
				return;
			}
			const where = path ? `（${mode === "review" || mode === "restyle" ? "材料" : "源代码"}：${path}）` : "";
			const ask: Record<Mode, string> = {
				full: `请把这个软件整理成软著登记材料${where}：事实表、流程图、详细设计说明书、源代码文档、信息采集卡，逐项检查后交付。`,
				design: `请为这个软件写软著的详细设计说明书${where}：先建事实表和流程图，再写说明书并检查。`,
				manual: `请根据我提供的截图写软著的软件说明书${where}；没有截图时列出需要哪些界面的截图。`,
				source: `请生成软著的源代码文档${where}，统计自研源程序量，并检查。`,
				card: `请起草软著信息采集卡${where}：技术字段按说明书和代码填写，申请人信息、日期和发表情况标【待填】。`,
				restyle: `请参考项目卡中的参考软著重排已有软著材料${where}：正文不动，版式、流程图繁简和源代码每页行数照参考件。`,
				review: `请以 review 模式审查已有的软著材料${where}：运行检查，核对说明书、源代码、采集卡三者是否一致，列出按严重程度排序的问题清单和缺失材料。除非我要求，不要直接修改材料。`,
			};
			send(pi, ctx, ask[mode]);
		},
	});
}
