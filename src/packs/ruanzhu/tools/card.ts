import { existsSync, mkdirSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { convertToPdf, findSoffice, findUnoPython } from "../../../core/office.ts";
import { slash } from "../../../core/paths.ts";
import { clip, runPython } from "../../../core/python.ts";
import type { SkillKnowledge } from "../../../core/skill.ts";
import { cardPath, outDir, ruanzhuSettings, safeName, softwareIdentity } from "../project.ts";
import type { RuanzhuState } from "../state.ts";
import { argPath, checkAdvice, checkDefaults, failure, previewPdf, runCheck } from "./common.ts";

export function registerCardTool(pi: ExtensionAPI, skill: SkillKnowledge, state: RuanzhuState): void {
	pi.registerTool({
		name: "ruanzhu_card",
		label: "Ruanzhu Card",
		description:
			"把采集卡 JSON 填进信息采集卡模板（fill_info_card.py）：按标签单元格定位字段，选择题用 ⊙/○ 标记，【待填】标红；另写一份 Markdown 版填写内容（含各字段字数），方便对照在线申请表粘贴。先自动运行 card 检查，有 ERROR 时拒绝填写（force=true 可生成审阅版）。Word 版需要 LibreOffice（及其 Python UNO 接口）；没有时只生成 Markdown 版。",
		promptSnippet: "把采集卡 JSON 填进信息采集卡模板（Word + Markdown）",
		parameters: Type.Object({
			json: Type.Optional(Type.String({ description: "采集卡 JSON，默认 ruanzhu/info_card.json" })),
			template: Type.Optional(Type.String({ description: "代理机构的采集卡模板（.doc/.docx）；默认项目卡的采集卡模板，没有时用 skill 自带模板" })),
			out: Type.Optional(Type.String({ description: "输出文件（扩展名决定格式），默认 ruanzhu/out/<软件全称>_信息采集卡.docx（模板为 .doc 时输出 .doc）" })),
			force: Type.Optional(Type.Boolean({ description: "检查有 ERROR 时仍然填写（仅供审阅）" })),
		}),
		async execute(_toolCallId, params, signal, onUpdate, ctx) {
			const json = argPath(ctx.cwd, params.json) ?? cardPath(ctx.cwd);
			if (!existsSync(json)) throw new Error(`文件不存在：${json}`);
			const settings = ruanzhuSettings(ctx.cwd);
			const template =
				argPath(ctx.cwd, params.template) ??
				(settings.cardTemplate && existsSync(settings.cardTemplate) ? settings.cardTemplate : join(skill.assetsDir, "template_info_card.docx"));
			if (!existsSync(template)) throw new Error(`模板不存在：${template}`);
			const progress = (text: string) => onUpdate?.({ content: [{ type: "text", text }], details: undefined });

			const defaults = checkDefaults(ctx.cwd, "card");
			const check = await runCheck(skill, state, { kind: "card", path: json, design: defaults.design, stats: defaults.stats }, signal);
			if (check.errors > 0 && !params.force) {
				return {
					content: [{ type: "text", text: `未填写：${checkAdvice(check)}\n\n${clip(check.report)}` }],
					details: { filled: false, errors: check.errors },
					isError: true,
				};
			}
			const lines: string[] = [];
			if (check.errors > 0) lines.push(`注意：检查仍有 ${check.errors} 个 ERROR，本次输出仅供审阅。`);

			const ext = extname(template).toLowerCase() === ".doc" ? ".doc" : ".docx";
			const out = argPath(ctx.cwd, params.out) ?? join(outDir(ctx.cwd), `${safeName(softwareIdentity(ctx.cwd).name, "软件")}_信息采集卡${ext}`);
			mkdirSync(dirname(out), { recursive: true });
			const uno = findUnoPython();
			progress(uno ? "填写信息采集卡…" : "生成 Markdown 版填写内容…");
			const run = await runPython(join(skill.scriptsDir, "fill_info_card.py"), [template, json, "-o", out], { cwd: dirname(json), signal, python: uno });
			// Exit 2: this Python has no UNO, so only the Markdown version was written.
			if (run.code !== 0 && run.code !== 2) throw failure("采集卡填写", run);
			const markdown = out.replace(/\.(docx?|odt)$/i, "_填写内容.md");
			lines.push(clip(run.stdout.trim(), 6000));
			const filled = run.code === 0 && existsSync(out);
			if (!filled) {
				lines.push(
					"",
					`只生成了 Markdown 版：${slash(markdown)}。Word 版需要 LibreOffice${findSoffice() ? " 自带的 Python（UNO 接口）" : ""}；告诉用户可对照 Markdown 版在申请系统中逐项填写。`,
				);
			} else if (findSoffice()) {
				progress("渲染采集卡预览…");
				try {
					const pdf = await convertToPdf(out, join(dirname(out), "pdf"), signal);
					const preview = await previewPdf(pdf, join(dirname(out), "preview_信息采集卡"), signal);
					state.recordPreview(out, preview);
					if (preview.images.length > 0) {
						lines.push("", "预览：", ...preview.images.map((path) => `- ${slash(path)}`), "用 read 查看：选中项、换行、红色【待填】都要正确。");
					}
				} catch (error) {
					lines.push(`预览失败：${error instanceof Error ? error.message : String(error)}`);
				}
			}
			lines.push("", `检查：${check.errors} 个 ERROR，${check.warnings} 个 WARN（${checkAdvice(check)}）`);
			lines.push("交付时列出所有【待填】项，说明每项需要什么信息、为什么只能由申请人提供。");
			return { content: [{ type: "text", text: lines.join("\n") }], details: { filled, out, markdown, errors: check.errors, warnings: check.warnings } };
		},
	});
}
