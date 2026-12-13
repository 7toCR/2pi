import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Type } from "typebox";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { slash } from "../../../core/paths.ts";
import { clip, runPython } from "../../../core/python.ts";
import type { SkillKnowledge } from "../../../core/skill.ts";
import { outDir, ruanzhuSettings, safeName, softwareIdentity, statsPath } from "../project.ts";
import type { RuanzhuState } from "../state.ts";
import { argPath, canRender, checkAdvice, failure, likeArg, runCheck } from "./common.ts";

export function registerSourceTool(pi: ExtensionAPI, skill: SkillKnowledge, state: RuanzhuState): void {
	pi.registerTool({
		name: "ruanzhu_source",
		label: "Ruanzhu Source",
		description:
			"软著源代码文档（source_code_docx.py）。stats：统计自研代码量（自动排除芯片厂商库、RTOS、协议栈、node_modules、带第三方版权或“自动生成”标记的文件并列出原因），写出 ruanzhu/out/源代码统计.json，即采集卡的源程序量。build：生成“前 30 页 + 后 30 页、每页不少于 50 行、页眉为软件全称与版本号”的源代码文档 DOCX（可照参考件 --like 排版、用 --sibling 避开同一申请人另一份软著的重复代码），同步更新统计 JSON，有 LibreOffice 时导出 PDF 逐页核对行数，并自动运行 source 检查。dry_run 只打印前后 30 页各收录哪些文件。源代码只读，脚本不会改动它。",
		promptSnippet: "统计自研源程序量（stats），或生成前后各 30 页的源代码文档（build）",
		parameters: Type.Object({
			action: Type.Enum(["stats", "build"] as const, { type: "string", description: "stats 统计；build 生成源代码文档" }),
			paths: Type.Optional(Type.Array(Type.String(), { description: "自研代码目录或文件（可多个）；默认取项目卡的“源代码”" })),
			files_from: Type.Optional(Type.String({ description: "按此文件逐行列出的顺序收录（每行一个路径，# 开头为注释），覆盖自动选择" })),
			first: Type.Optional(Type.String({ description: "放在最前面的入口文件" })),
			last: Type.Optional(Type.String({ description: "放在最后、以完整结尾结束的文件" })),
			exclude: Type.Optional(Type.Array(Type.String(), { description: "额外排除的路径模式" })),
			owner: Type.Optional(Type.Array(Type.String(), { description: "著作权人名称或代码前缀：版权行含此名称时不算第三方" })),
			allow: Type.Optional(Type.Array(Type.String(), { description: "强制收录的文件（确属自研、只是带了公司版权行）" })),
			name: Type.Optional(Type.String({ description: "软件全称（build；默认取自项目卡或采集卡）" })),
			version: Type.Optional(Type.String({ description: "版本号（build）" })),
			out: Type.Optional(Type.String({ description: "输出 DOCX，默认 ruanzhu/out/<软件全称>_源代码.docx" })),
			like: Type.Optional(Type.String({ description: "参考源代码文档 DOCX：照它的字体、行距、每页行数、行号排版；默认项目卡的参考源代码，传空字符串则不照参考件" })),
			sibling: Type.Optional(Type.Array(Type.String(), { description: "同一申请人另一份软著的源代码文档：报告提交页的重合度；默认项目卡的“同申请人软著”" })),
			lines_per_page: Type.Optional(Type.Number({ description: "每页行数，默认 50（--like 时取参考件）" })),
			line_numbers: Type.Optional(Type.Enum(["page", "continuous", "none"] as const, { type: "string", description: "行号：每页重新编号（默认）、连续、不加" })),
			strip_comments: Type.Optional(Type.Boolean({ description: "去掉注释" })),
			collapse_ws: Type.Optional(Type.Boolean({ description: "压缩行内对齐空格" })),
			scrub: Type.Optional(Type.Boolean({ description: "删除含网址、邮箱、版权字样的整行注释（删除内容写入报告）" })),
			keep_blank: Type.Optional(Type.Boolean({ description: "保留空行" })),
			dry_run: Type.Optional(Type.Boolean({ description: "build 时只打印收录计划和重合度，不生成文档" })),
		}),
		async execute(_toolCallId, params, signal, onUpdate, ctx) {
			const settings = ruanzhuSettings(ctx.cwd);
			const paths = params.paths?.length ? params.paths.map((path) => argPath(ctx.cwd, path) ?? path) : settings.sources;
			if (paths.length === 0 && !params.files_from) {
				throw new Error("没有源代码路径：在 2PI.md 的“源代码”中填写自研代码目录，或传入 paths。");
			}
			const missing = paths.filter((path) => !existsSync(path));
			if (missing.length > 0) throw new Error(`源代码路径不存在：${missing.join("、")}`);
			const progress = (text: string) => onUpdate?.({ content: [{ type: "text", text }], details: undefined });
			const selection: string[] = [];
			const filesFrom = argPath(ctx.cwd, params.files_from);
			if (filesFrom) selection.push("--files-from", filesFrom);
			if (params.exclude?.length) selection.push("--exclude", ...params.exclude);
			if (params.owner?.length) selection.push("--owner", ...params.owner);
			if (params.allow?.length) selection.push("--allow", ...params.allow.map((path) => argPath(ctx.cwd, path) ?? path));
			// files_from lists every file itself; the positional paths are still required by the script.
			const positional = paths.length > 0 ? paths : [ctx.cwd];
			const script = join(skill.scriptsDir, "source_code_docx.py");
			const stats = statsPath(ctx.cwd);
			mkdirSync(dirname(stats), { recursive: true });

			if (params.action === "stats") {
				progress("统计自研代码…");
				const run = await runPython(script, ["stats", ...positional, ...selection, "--json", stats], { cwd: ctx.cwd, signal });
				if (run.code !== 0) throw failure("代码统计", run);
				return {
					content: [{ type: "text", text: `${clip(run.stdout.trim(), 8000)}\n\n统计已写入 ${slash(stats)}；采集卡的“源程序量”填其中的总行数。` }],
					details: { stats },
				};
			}

			const identity = softwareIdentity(ctx.cwd);
			const name = params.name ?? identity.name;
			const version = params.version ?? identity.version;
			if (!name || !version) throw new Error("需要软件全称和版本号：在 2PI.md 的“软件全称”“版本号”中填写，或传入 name、version。");
			const out = argPath(ctx.cwd, params.out) ?? join(outDir(ctx.cwd), `${safeName(name, "软件")}_源代码.docx`);
			const like = likeArg(ctx.cwd, params.like, settings.likeSource);
			const siblings = params.sibling ? params.sibling.map((path) => argPath(ctx.cwd, path) ?? path) : settings.siblings.filter((path) => existsSync(path));
			const render = canRender();
			const args = ["build", ...positional, ...selection, "--name", name, "--version", version, "-o", out];
			if (params.first) args.push("--first", argPath(ctx.cwd, params.first) ?? params.first);
			if (params.last) args.push("--last", argPath(ctx.cwd, params.last) ?? params.last);
			if (like) args.push("--like", like);
			if (siblings.length > 0) args.push("--sibling", ...siblings);
			if (params.lines_per_page) args.push("--lines-per-page", String(params.lines_per_page));
			if (params.line_numbers) args.push("--line-numbers", params.line_numbers);
			if (params.strip_comments) args.push("--strip-comments");
			if (params.collapse_ws) args.push("--collapse-ws");
			if (params.scrub) args.push("--scrub");
			if (params.keep_blank) args.push("--keep-blank");
			if (params.dry_run) args.push("--dry-run");
			else if (render) args.push("--pdf");
			mkdirSync(dirname(out), { recursive: true });
			progress(params.dry_run ? "计算收录计划…" : "生成源代码文档…");
			const run = await runPython(script, args, { cwd: ctx.cwd, signal });
			if (run.code !== 0) throw failure("源代码文档生成", run);
			const lines = [clip(run.stdout.trim(), 8000)];
			if (params.dry_run) {
				lines.push("", "这是收录计划，没有生成文档。调整 files_from 的顺序后再 build。");
				return { content: [{ type: "text", text: lines.join("\n") }], details: { dryRun: true } };
			}

			// The card's 源程序量 must count exactly the files this document was made from.
			const reportPath = out.replace(/\.docx$/i, "_报告.json");
			let pdf: string | undefined;
			try {
				const report = JSON.parse(readFileSync(reportPath, "utf8")) as Record<string, unknown> & { pdf_check?: { pdf?: string } };
				writeFileSync(stats, `${JSON.stringify({ totals: report.totals, files: report.files, third_party_excluded: report.third_party_excluded }, null, 1)}\n`, "utf8");
				lines.push(`统计已同步到 ${slash(stats)}。`);
				pdf = report.pdf_check?.pdf;
			} catch {
				lines.push(`注意：没有读到报告 ${slash(reportPath)}，统计 JSON 未同步；请运行 ruanzhu_source stats。`);
			}
			progress("检查源代码文档…");
			const check = await runCheck(skill, state, { kind: "source", path: out, name, version, like, siblings, pdf, render: render && !!pdf }, signal);
			lines.push("", clip(check.report, 4000), checkAdvice(check));
			if (!render) lines.push("注意：没有 LibreOffice 或 pdftotext，未导出 PDF、未逐页核对行数（/doctor 查看如何安装）。");
			lines.push("源程序量变了的话，同步采集卡的“源程序量”，并用 ruanzhu_check design 复核说明书页数是否够。");
			return {
				content: [{ type: "text", text: lines.join("\n") }],
				details: { out, stats, pdf, errors: check.errors, warnings: check.warnings },
			};
		},
	});
}
