import { existsSync, mkdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { Type } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { convertToPdf, findSoffice } from "../../../core/office.ts";
import { slash } from "../../../core/paths.ts";
import { clip, runPython } from "../../../core/python.ts";
import type { SkillKnowledge } from "../../../core/skill.ts";
import { contentPath, documentKind, outDir, ruanzhuSettings, safeName, softwareIdentity, statsPath } from "../project.ts";
import type { RuanzhuState } from "../state.ts";
import { argPath, canRender, checkAdvice, codeLinesFrom, failure, likeArg, previewPdf, runCheck } from "./common.ts";

export function registerBuildTool(pi: ExtensionAPI, skill: SkillKnowledge, state: RuanzhuState): void {
	pi.registerTool({
		name: "ruanzhu_build",
		label: "Ruanzhu Build",
		description:
			"由 content.py 生成软著说明书 DOCX（详细设计说明书或软件说明书，build_docx.py）：套用目标模板的封面、页眉页脚与样式（默认用 skill 自带模板，页眉为“软件全称 版本号”加页码），有参考软著时照它的段落版式排（--like），有 LibreOffice 时渲染 PDF 回填目录页码直到稳定。生成后自动运行 design 检查，并把 PDF 逐页缩略图拼成几张总览图供查看。",
		promptSnippet: "由 content.py 生成软著说明书 DOCX（回填目录页码），自动检查并生成页面总览图",
		promptGuidelines: ["ruanzhu_build 之后，用 read 查看返回的页面总览图：封面、目录、正文、大图页都要看，图文清楚、图题与图同页、标题没有意外折行"],
		parameters: Type.Object({
			content: Type.Optional(Type.String({ description: "content.py 路径，默认 ruanzhu/content.py" })),
			out: Type.Optional(Type.String({ description: "输出 DOCX，默认 ruanzhu/out/<软件全称>_<封面最后一行>.docx" })),
			template: Type.Optional(Type.String({ description: "目标模板 DOCX（保留其封面、修订记录、页眉页脚与样式）；默认项目卡的目标模板，没有时用 skill 自带模板" })),
			like: Type.Optional(Type.String({ description: "参考软著 DOCX：照它的段落版式排；默认项目卡的参考软著，传空字符串则不照参考件" })),
			code_lines: Type.Optional(Type.Number({ description: "源程序量，用于检查页数是否够；默认取自 ruanzhu/out/源代码统计.json" })),
			auto_toc: Type.Optional(Type.Boolean({ description: "用 LibreOffice 回填目录页码，默认有 LibreOffice 时开启" })),
		}),
		async execute(_toolCallId, params, signal, onUpdate, ctx) {
			const content = argPath(ctx.cwd, params.content) ?? contentPath(ctx.cwd);
			if (!existsSync(content)) throw new Error(`文件不存在：${content}`);
			const settings = ruanzhuSettings(ctx.cwd);
			const identity = softwareIdentity(ctx.cwd, content);
			const kind = documentKind(content);
			const out = argPath(ctx.cwd, params.out) ?? join(outDir(ctx.cwd), `${safeName(identity.name, "软件")}_${kind}.docx`);
			const template = argPath(ctx.cwd, params.template) ?? (settings.template && existsSync(settings.template) ? settings.template : undefined);
			const like = likeArg(ctx.cwd, params.like, settings.likeDesign);
			const soffice = !!findSoffice();
			const autoToc = params.auto_toc ?? soffice;
			const progress = (text: string) => onUpdate?.({ content: [{ type: "text", text }], details: undefined });
			const lines: string[] = [];

			const args = ["--content", content, "--out", out];
			if (template) args.push("--template", template);
			if (like) args.push("--like", like);
			if (autoToc) args.push("--auto-toc");
			mkdirSync(dirname(out), { recursive: true });
			progress(autoToc ? "生成说明书并回填目录页码…" : "生成说明书…");
			const run = await runPython(join(skill.scriptsDir, "build_docx.py"), args, { cwd: dirname(content), signal });
			if (run.code !== 0) throw failure("说明书生成", run);
			state.recordBuild(content);
			const output = `${run.stdout}\n${run.stderr}`.trim();
			const warnings = output.split("\n").filter((line) => /WARN|警告|提示/.test(line));
			lines.push(`说明书：${slash(out)}（模板：${template ? slash(template) : "skill 自带模板"}${like ? `；照参考件 ${basename(like)} 排版` : ""}）`);
			if (warnings.length > 0) lines.push(...warnings.slice(0, 20));

			// auto-toc leaves the PDF it measured in out/pdf/; otherwise convert once for checks and previews.
			let pdf: string | undefined = join(dirname(out), "pdf", `${basename(out, ".docx")}.pdf`);
			if (!autoToc || !existsSync(pdf)) {
				pdf = undefined;
				if (soffice) {
					progress("导出 PDF…");
					try {
						pdf = await convertToPdf(out, join(dirname(out), "pdf"), signal);
					} catch (error) {
						lines.push(`PDF 导出失败：${error instanceof Error ? error.message : String(error)}`);
					}
				}
			}
			if (pdf) lines.push(`PDF：${slash(pdf)}${autoToc ? "（目录页码已回填；Word 与 LibreOffice 分页可能差一两页，交付时提醒用户在 Word 中更新目录）" : ""}`);
			else lines.push("没有 LibreOffice：目录页码未回填，也无法预览版面。告诉用户在 Word 中打开后右键目录 → 更新域，并自己逐页目检（/doctor 查看如何安装）。");

			progress("检查说明书…");
			const stats = statsPath(ctx.cwd);
			const codeLines = params.code_lines ?? (existsSync(stats) ? codeLinesFrom(stats) : undefined);
			if (identity.name && identity.version) {
				const check = await runCheck(
					skill,
					state,
					{ kind: "design", path: out, name: identity.name, version: identity.version, codeLines, like, pdf, render: canRender() && !!pdf },
					signal,
				);
				lines.push("", clip(check.report, 5000), checkAdvice(check));
				if (!codeLines) lines.push("尚未统计源程序量，页数要求（P01）没有核对：先运行 ruanzhu_source stats。");
			} else {
				lines.push("", "未检查：不知道软件全称或版本号。在 2PI.md 填写“软件全称”“版本号”，或在 content.py 的 TITLE 中写明。");
			}

			if (pdf) {
				progress("生成页面总览图…");
				const preview = await previewPdf(pdf, join(dirname(out), `preview_${basename(out, ".docx")}`), signal);
				state.recordPreview(out, preview);
				if (preview.images.length > 0) {
					lines.push(
						"",
						preview.sheets ? `页面总览图 ${preview.images.length} 张（每张 12 页）：` : `预览页 ${preview.images.length} 张：`,
						...preview.images.map((path) => `- ${slash(path)}`),
						"下一步：用 read 查看上面的图，有问题就改 content.py 或流程图后重新构建。",
					);
				}
			}
			return { content: [{ type: "text", text: lines.join("\n") }], details: { out, pdf, content } };
		},
	});
}
