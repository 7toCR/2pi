import type { Block } from "../../core/blocks.ts";
import { isCardData, isContentSource } from "./project.ts";

/**
 * The string literals of each top-level tuple in a Python list assigned to `name` (content.py's
 * BLOCKS): adjacent literals are joined as Python joins them, comments are skipped. Undefined when
 * the list is not there. Enough for the change view; build_docx.py stays the real parser.
 */
export function pythonListTuples(text: string, name: string): string[][] | undefined {
	const start = new RegExp(`^${name}\\s*=\\s*\\[`, "m").exec(text);
	if (!start) return undefined;
	const tuples: string[][] = [];
	let current: string[] | undefined;
	let depth = 0;
	/** Inside a {…} option dict (e.g. a table's widths): its keys are not text. */
	let dicts = 0;
	let joinNext = false;
	let i = start.index + start[0].length;
	while (i < text.length) {
		const ch = text[i] ?? "";
		if (ch === "#") {
			while (i < text.length && text[i] !== "\n") i++;
			continue;
		}
		const literal = /^[rRbBuUfF]{0,2}('''|"""|'|")/.exec(text.slice(i, i + 5));
		if (literal) {
			const quote = literal[1] ?? "'";
			const raw = /r/i.test(literal[0].slice(0, -quote.length));
			let j = i + literal[0].length;
			let value = "";
			while (j < text.length && !text.startsWith(quote, j)) {
				if (text[j] === "\\" && !raw) {
					const next = text[j + 1] ?? "";
					value += next === "n" ? "\n" : next === "t" ? "\t" : next === "\n" ? "" : next;
					j += 2;
				} else {
					value += text[j];
					j += 1;
				}
			}
			i = j + quote.length;
			if (current && dicts === 0) {
				if (joinNext && current.length > 0) current[current.length - 1] += value;
				else current.push(value);
			}
			joinNext = true;
			continue;
		}
		if (/\s/.test(ch)) {
			i++;
			continue;
		}
		joinNext = false;
		if (ch === "(" || ch === "[" || ch === "{") {
			if (depth === 0 && ch === "(") current = [];
			if (ch === "{") dicts++;
			depth++;
		} else if (ch === ")" || ch === "]" || ch === "}") {
			if (depth === 0) break;
			if (ch === "}") dicts = Math.max(0, dicts - 1);
			depth--;
			if (depth === 0 && current) {
				tuples.push(current);
				current = undefined;
			}
		}
		i++;
	}
	return tuples;
}

/** FIG = {'00': ('flowcharts/00_….png', '软件总体结构图', …)}: key → caption. */
function figureCaptions(text: string): Map<string, string> {
	const captions = new Map<string, string>();
	for (const match of text.matchAll(/^\s*['"]([^'"]+)['"]\s*:\s*\(\s*['"][^'"]*['"]\s*,\s*['"]([^'"]*)['"]/gm)) {
		captions.set(match[1] ?? "", match[2] ?? "");
	}
	return captions;
}

const HEADING = /^h([123])c?$/;

/**
 * content.py in document order: the cover lines, then one block per heading, paragraph, list,
 * table and figure, titled by the headings above it ("说明书·软件总体设计·软件运行流程 第2段").
 */
export function contentBlocks(text: string): Block[] {
	const blocks: Block[] = [];
	const title = /^TITLE\s*=\s*\[([^\]]*)\]/m.exec(text);
	if (title) blocks.push({ id: "title", title: "封面", text: [...(title[1] ?? "").matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2]).join(" / ") });
	const captions = figureCaptions(text);
	const path: string[] = [];
	let count = 0;
	for (const [kind = "", ...rest] of pythonListTuples(text, "BLOCKS") ?? []) {
		if (kind === "pb") continue;
		const level = HEADING.exec(kind);
		if (level) {
			const depth = Number(level[1]);
			// Reference-layout documents use h2c / h2 for every chapter.
			path.splice(kind === "h2c" ? 0 : depth - 1, Infinity, rest[0] ?? "");
			count = 0;
			blocks.push({ id: `b${blocks.length}`, title: `说明书·${path.join("·")}`, text: rest[0] ?? "" });
			continue;
		}
		const where = `说明书·${path.join("·") || "正文"}`;
		if (kind === "fig") {
			const key = rest[0] ?? "";
			blocks.push({ id: `b${blocks.length}`, title: `${where}·图 ${key}`, text: `图 ${key}：${captions.get(key) ?? ""}` });
			continue;
		}
		count += 1;
		let joined: string;
		if (kind === "fields") {
			// ('fields', 引导句, [(名称, 说明), …]): one line per field.
			const lines = [rest[0] ?? ""];
			for (let k = 1; k < rest.length; k += 2) lines.push(`${rest[k]}${rest[k + 1] ?? ""}`);
			joined = lines.join("\n");
		} else if (kind === "table") {
			joined = rest.join(" | ");
		} else {
			joined = rest[0] ?? "";
		}
		blocks.push({ id: `b${blocks.length}`, title: `${where} 第${count}段`, text: joined });
	}
	return blocks;
}

function cardValue(value: unknown): string {
	if (typeof value === "string") return value;
	if (Array.isArray(value)) return value.map(cardValue).join("\n");
	if (value && typeof value === "object") {
		return Object.entries(value as Record<string, unknown>)
			.map(([key, item]) => `${key}：${cardValue(item)}`)
			.join("；");
	}
	return value === undefined || value === null ? "" : String(value);
}

/** The information card: one block per field. */
export function cardBlocks(data: Record<string, unknown>): Block[] {
	return Object.entries(data).map(([key, value]) => ({ id: `card/${key}`, title: `采集卡·${key}`, text: cardValue(value) }));
}

/** 软著 documents for change views: content.py and the information card. */
export function ruanzhuBlocks(path: string, content: string): Block[] | undefined {
	if (path.toLowerCase().endsWith(".json")) {
		try {
			const data = JSON.parse(content) as unknown;
			return isCardData(data) ? cardBlocks(data) : undefined;
		} catch {
			return undefined;
		}
	}
	return isContentSource(path, content) ? contentBlocks(content) : undefined;
}

/** The chapter a content.py block belongs to, from its title, for documents that group blocks. */
export function contentChapter(title: string): string {
	if (!title.startsWith("说明书·")) return title;
	return title.slice("说明书·".length).split(/·| 第\d+段$/)[0] ?? "";
}
