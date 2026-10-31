import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { AGENT_ROOT, env } from "../../../core/config.ts";
import { findSoffice, renderPdfPages } from "../../../core/office.ts";
import { cleanPathArg } from "../../../core/paths.ts";
import { clip, type PythonResult, runPython } from "../../../core/python.ts";
import type { SkillKnowledge } from "../../../core/skill.ts";
import { cardPath, DESIGN_DOC, flowchartsDir, latestOutput, ruanzhuSettings, SOURCE_DOC, softwareIdentity, statsPath } from "../project.ts";
import type { CheckKind, RuanzhuState } from "../state.ts";

export interface CheckOutcome {
	errors: number;
	warnings: number;
	report: string;
}

export function failure(stage: string, run: PythonResult): Error {
	return new Error(`${stage}失败（退出码 ${run.code}）：\n${clip(`${run.stdout}\n${run.stderr}`.trim(), 6000)}`);
}

/** A path argument resolved against the project, or undefined when not given. */
export function argPath(cwd: string, value: string | undefined): string | undefined {
	return value?.trim() ? resolve(cwd, cleanPathArg(value)) : undefined;
}

/**
 * A `like` argument: an explicit path, an empty string to compare against nothing, or (left out)
 * the reference 软著 named in the project card.
 */
export function likeArg(cwd: string, value: string | undefined, fallback: string | undefined): string | undefined {
	if (value === undefined) return fallback && existsSync(fallback) ? fallback : undefined;
	return argPath(cwd, value);
}

export function onPath(name: string): string | undefined {
	const probe = spawnSync(process.platform === "win32" ? "where" : "which", [name], { encoding: "utf8", windowsHide: true });
	return probe.status === 0 ? probe.stdout.split(/\r?\n/)[0]?.trim() || undefined : undefined;
}

/** poppler's pdftotext, which the checks use to count pages and lines. */
export const findPdftotext = (): string | undefined => onPath("pdftotext");

/** Page, line and table-of-contents checks need LibreOffice to render and pdftotext to read the PDF. */
export const canRender = (): boolean => !!findSoffice() && !!findPdftotext();

/** mmdc (@mermaid-js/mermaid-cli): TWOPI_MMDC, else on PATH. */
export function findMmdc(): string | undefined {
	const explicit = env("MMDC");
	if (explicit && existsSync(explicit)) return explicit;
	return onPath("mmdc");
}

/** The environment for mmd_check.py: an explicit mmdc's folder goes first on PATH. */
export function mmdcEnv(): Record<string, string> | undefined {
	const mmdc = findMmdc();
	return mmdc ? { PATH: `${dirname(mmdc)}${delimiter}${process.env.PATH ?? ""}` } : undefined;
}

/** "合计：2 个 ERROR，5 个 WARN" from check_ruanzhu.py. */
export function parseTotals(text: string): { errors: number; warnings: number } | undefined {
	const match = /合计：(\d+) 个 ERROR，(\d+) 个 WARN/.exec(text);
	return match ? { errors: Number(match[1]), warnings: Number(match[2]) } : undefined;
}

export function checkAdvice(outcome: CheckOutcome, tool = "ruanzhu_check"): string {
	if (outcome.errors > 0) return `存在 ${outcome.errors} 个 ERROR：逐条修复后重新运行 ${tool}。`;
	if (outcome.warnings > 0) return "没有 ERROR。逐条判断 WARN：能修改的修改；有理由保留的，在交付说明中写明理由。";
	return "检查通过。";
}

export interface CheckOptions {
	kind: CheckKind;
	path: string;
	name?: string;
	version?: string;
	codeLines?: number;
	like?: string;
	siblings?: string[];
	/** For the card: the design document whose header must match, and the source statistics. */
	design?: string;
	stats?: string;
	/** An existing PDF of the document (saves a LibreOffice render). */
	pdf?: string;
	/** false: text checks only, no LibreOffice render. */
	render?: boolean;
}

/** The source line count from the statistics JSON ruanzhu_source writes. */
export function codeLinesFrom(stats: string): number | undefined {
	try {
		const lines = (JSON.parse(readFileSync(stats, "utf8")) as { totals?: { lines?: unknown } }).totals?.lines;
		return typeof lines === "number" && lines > 0 ? lines : undefined;
	} catch {
		return undefined;
	}
}

/** Defaults for a check from the project's conventional files. */
export function checkDefaults(cwd: string, kind: CheckKind): Partial<CheckOptions> & { path?: string } {
	const settings = ruanzhuSettings(cwd);
	const identity = softwareIdentity(cwd);
	const stats = existsSync(statsPath(cwd)) ? statsPath(cwd) : undefined;
	switch (kind) {
		case "design":
			return {
				path: latestOutput(cwd, DESIGN_DOC),
				name: identity.name,
				version: identity.version,
				codeLines: stats ? codeLinesFrom(stats) : undefined,
				like: likeArg(cwd, undefined, settings.likeDesign),
			};
		case "source":
			return {
				path: latestOutput(cwd, SOURCE_DOC),
				name: identity.name,
				version: identity.version,
				like: likeArg(cwd, undefined, settings.likeSource),
				siblings: settings.siblings.filter((path) => existsSync(path)),
			};
		case "card":
			return { path: existsSync(cardPath(cwd)) ? cardPath(cwd) : undefined, design: latestOutput(cwd, DESIGN_DOC), stats };
		case "flowcharts":
			return { path: flowchartsDir(cwd) };
	}
}

/** Run one check (check_ruanzhu.py, or mmd_check.py lint for flowcharts) and record the result. */
export async function runCheck(
	skill: SkillKnowledge,
	state: RuanzhuState,
	options: CheckOptions,
	signal: AbortSignal | undefined,
): Promise<CheckOutcome> {
	const { kind, path } = options;
	if (!existsSync(path)) throw new Error(`文件不存在：${path}`);
	if (kind === "flowcharts") {
		const run = await runPython(join(skill.scriptsDir, "mmd_check.py"), ["lint", path], { cwd: path, signal });
		const report = `${run.stdout}\n${run.stderr}`.trim();
		if (run.code !== 0 && !/ALL OK|有问题/.test(report)) throw failure("流程图检查", run);
		const errors = report.split("\n").filter((line) => /孤立节点=|判断框出口<2=/.test(line)).length;
		const warnings = report.split("\n").filter((line) => /^\s*WARN\b/.test(line)).length;
		// The same totals line as check_ruanzhu.py, so every 软著 check reads alike.
		const outcome = { errors, warnings, report: `${report || "目录中没有 .mmd 文件。"}\n合计：${errors} 个 ERROR，${warnings} 个 WARN` };
		state.recordCheck(path, { kind, errors, warnings });
		return outcome;
	}
	const args: string[] = [kind, path];
	if (kind === "card") {
		if (options.design && existsSync(options.design)) args.push("--design", options.design);
		if (options.stats && existsSync(options.stats)) args.push("--stats", options.stats);
	} else {
		if (!options.name || !options.version) {
			throw new Error("需要软件全称和版本号：在 2PI.md 的“软件全称”“版本号”中填写，或作为参数传入 name、version。");
		}
		args.push("--name", options.name, "--version", options.version);
		if (options.like) args.push("--like", options.like);
		if (options.pdf && existsSync(options.pdf)) args.push("--pdf", options.pdf);
		else if (options.render === false) args.push("--no-render");
		if (kind === "design" && options.codeLines) args.push("--code-lines", String(options.codeLines));
		if (kind === "source" && options.siblings?.length) args.push("--sibling", ...options.siblings);
	}
	const reportPath = join(tmpdir(), `2pi-rz-check-${process.pid}-${Date.now()}.json`);
	try {
		const run = await runPython(join(skill.scriptsDir, "check_ruanzhu.py"), [...args, "--json", reportPath], {
			cwd: dirname(path),
			signal,
		});
		const report = run.stdout.trim();
		const totals = parseTotals(report);
		if (!totals || !existsSync(reportPath)) throw failure("检查脚本运行", run);
		state.recordCheck(path, { kind, ...totals });
		return { ...totals, report };
	} finally {
		rmSync(reportPath, { force: true });
	}
}

/**
 * Page previews of a PDF for looking the document over: the pages at 60 dpi tiled into contact
 * sheets (12 pages each), or the page images themselves when Pillow is missing.
 */
export async function previewPdf(pdf: string, dir: string, signal: AbortSignal | undefined): Promise<{ images: string[]; sheets: boolean }> {
	rmSync(dir, { recursive: true, force: true });
	const pages = renderPdfPages(pdf, join(dir, "pages"));
	if (pages.length === 0) return { images: [], sheets: false };
	const run = await runPython(join(AGENT_ROOT, "python", "contact_sheet.py"), [dir, ...pages], { cwd: dir, signal });
	const sheets = run.code === 0 ? run.stdout.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && existsSync(line)) : [];
	return sheets.length > 0 ? { images: sheets, sheets: true } : { images: pages, sheets: false };
}
