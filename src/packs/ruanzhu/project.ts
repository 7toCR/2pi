import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";
import { readProjectFields } from "../../core/project.ts";

/** Where a 软著 project keeps its working files and deliverables. */
export const RUANZHU_DIR = "ruanzhu";

export const ruanzhuDir = (cwd: string): string => join(cwd, RUANZHU_DIR);
export const contentPath = (cwd: string): string => join(cwd, RUANZHU_DIR, "content.py");
export const cardPath = (cwd: string): string => join(cwd, RUANZHU_DIR, "info_card.json");
export const flowchartsDir = (cwd: string): string => join(cwd, RUANZHU_DIR, "flowcharts");
export const outDir = (cwd: string): string => join(cwd, RUANZHU_DIR, "out");
/** The source line count the card's 源程序量 must match (written by ruanzhu_source). */
export const statsPath = (cwd: string): string => join(cwd, RUANZHU_DIR, "out", "源代码统计.json");

/** What the project card says about the software (2PI.md, 软著 section). Paths are absolute. */
export interface RuanzhuSettings {
	name?: string;
	version?: string;
	/** Source directories or files the materials are written from (read-only). */
	sources: string[];
	baseline?: string;
	/** An approved 软著's design document, to lay the new one out like it (--like). */
	likeDesign?: string;
	/** An approved 软著's source-code document (--like for the source document). */
	likeSource?: string;
	/** The agency's design-document template (cover, header, revision table). */
	template?: string;
	cardTemplate?: string;
	screenshots?: string;
	/** Source documents of the same applicant's other 软著 from the same code base (--sibling). */
	siblings: string[];
}

const paths = (cwd: string, value: string | undefined): string[] =>
	(value ?? "")
		.split(/[;；,，、]/)
		.map((part) => part.trim().replace(/^`(.*)`$/, "$1"))
		.filter(Boolean)
		.map((part) => (isAbsolute(part) ? part : resolve(cwd, part)));

export function ruanzhuSettings(cwd: string): RuanzhuSettings {
	const fields = readProjectFields(cwd);
	const one = (key: string) => paths(cwd, fields[key])[0];
	return {
		name: fields["software name"],
		version: fields["software version"],
		sources: paths(cwd, fields["source code"]),
		baseline: fields["code baseline"],
		likeDesign: one("reference design"),
		likeSource: one("reference source"),
		template: one("design template"),
		cardTemplate: one("card template"),
		screenshots: one("screenshots"),
		siblings: paths(cwd, fields["sibling source"]),
	};
}

/** The string literals of a Python list (`TITLE = ['全称', 'V1.0', '详细设计说明书']`). */
export function contentTitle(text: string): string[] | undefined {
	const match = /^TITLE\s*=\s*\[([^\]]*)\]/m.exec(text);
	if (!match) return undefined;
	const items = [...(match[1] ?? "").matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)].map((m) => (m[1] ?? m[2] ?? "").trim());
	return items.length > 0 ? items : undefined;
}

function readJson(path: string): Record<string, unknown> | undefined {
	try {
		const data = JSON.parse(readFileSync(path, "utf8")) as unknown;
		return data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : undefined;
	} catch {
		return undefined;
	}
}

const VERSION = /^V?\d+(\.\d+)*$/i;

/**
 * 软件全称 and 版本号, which every header, cover and card must spell the same way: the project
 * card first, then the information card, then the design document's cover (content.py TITLE).
 */
export function softwareIdentity(cwd: string, content = contentPath(cwd)): { name?: string; version?: string; from?: string } {
	const settings = ruanzhuSettings(cwd);
	if (settings.name && settings.version) return { name: settings.name, version: settings.version, from: "项目卡 2PI.md" };
	const card = readJson(cardPath(cwd));
	const cardName = typeof card?.软件名称 === "string" && !card.软件名称.includes("【") ? card.软件名称 : undefined;
	const cardVersion = typeof card?.版本号 === "string" && !card.版本号.includes("【") ? card.版本号 : undefined;
	let title: string[] | undefined;
	try {
		title = existsSync(content) ? contentTitle(readFileSync(content, "utf8")) : undefined;
	} catch {
		title = undefined;
	}
	// TITLE is ['全称', 'V1.0', '说明书'] or ['全称 V1.0', '说明书'].
	const first = title?.[0] ?? "";
	const split = /^(.*?)\s+(V?\d+(?:\.\d+)+)$/i.exec(first);
	const titleName = split ? split[1] : first || undefined;
	const titleVersion = split ? split[2] : title?.find((line) => VERSION.test(line));
	const name = settings.name ?? cardName ?? titleName;
	const version = settings.version ?? cardVersion ?? titleVersion;
	const from = settings.name || settings.version ? "项目卡 2PI.md" : cardName ? "信息采集卡" : title ? "content.py 的 TITLE" : undefined;
	return { name, version, from };
}

/** The last cover line names the document: 详细设计说明书, 软件说明书, 用户手册. */
export function documentKind(content: string): string {
	try {
		const title = contentTitle(readFileSync(content, "utf8"));
		const last = title?.at(-1);
		if (last && /说明书|手册|设计/.test(last)) return last;
	} catch {
		// fall through
	}
	return "详细设计说明书";
}

/** A file-system-safe name for deliverables. */
export function safeName(name: string | undefined, fallback: string): string {
	const clean = (name ?? "")
		.replace(/[\\/:*?"<>|\r\n\t]/g, "")
		.replace(/\s+/g, "")
		.slice(0, 40);
	return clean || fallback;
}

/** The newest file in out/ whose name matches, e.g. the latest built design document. */
export function latestOutput(cwd: string, pattern: RegExp): string | undefined {
	const dir = outDir(cwd);
	if (!existsSync(dir)) return undefined;
	const files = readdirSync(dir)
		.filter((name) => pattern.test(name) && !name.startsWith("~$") && !/原版备份/.test(name))
		.map((name) => join(dir, name));
	return files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

export const DESIGN_DOC = /(说明书|手册)\.docx$/i;
export const SOURCE_DOC = /_源代码\.docx$/i;

export function isCardData(data: unknown): data is Record<string, unknown> {
	return !!data && typeof data === "object" && !Array.isArray(data) && ("软件名称" in data || "软件的主要功能" in data);
}

export function isCardFile(path: string): boolean {
	if (!path.toLowerCase().endsWith(".json") || /源代码统计|_报告\.json$/.test(basename(path))) return false;
	try {
		return isCardData(JSON.parse(readFileSync(path, "utf8")));
	} catch {
		return /"(软件名称|软件的主要功能)"\s*:/.test(readFileSync(path, "utf8"));
	}
}

/** A content.py for build_docx.py: a Python file defining BLOCKS (and TITLE or FIG). */
export function isContentSource(path: string, text: string): boolean {
	return path.toLowerCase().endsWith(".py") && /^BLOCKS\s*=/m.test(text) && /^(TITLE|FIG)\s*=/m.test(text);
}
