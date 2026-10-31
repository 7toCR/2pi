import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { blockSegments } from "../../core/blockdiff.ts";
import { AGENT_ROOT } from "../../core/config.ts";
import { runPython } from "../../core/python.ts";
import type { RedlineContext, RedlineOutput } from "../../core/redline.ts";
import { contentChapter } from "./blocks.ts";

/**
 * A tracked-changes DOCX for every changed content.py and information card: the document in
 * order, grouped by chapter (or as one card), changed text as Word revisions, the model's reasons
 * as Word comments.
 */
export async function ruanzhuRedline(context: RedlineContext): Promise<RedlineOutput[]> {
	const outputs: RedlineOutput[] = [];
	const reasons = new Map<string, string[]>();
	for (const turn of context.turns) {
		for (const block of turn.blocks ?? []) {
			if (!block.why) continue;
			const key = `${block.file}\u0000${block.block}`;
			reasons.set(key, [...(reasons.get(key) ?? []), block.why]);
		}
	}
	for (const diff of context.diffs) {
		const isCard = diff.blocks.some((b) => b.block.startsWith("card/"));
		const isContent = diff.blocks.some((b) => b.title.startsWith("说明书·"));
		if (diff.binary || !(isCard || isContent) || !diff.blocks.some((b) => b.status !== "unchanged")) continue;
		const sections = new Map<string, Array<{ segments: unknown[]; comment?: string }>>();
		for (const block of diff.blocks) {
			const heading = isCard ? "信息采集卡" : contentChapter(block.title);
			const why = reasons.get(`${diff.path}\u0000${block.block}`);
			const list = sections.get(heading) ?? [];
			list.push({ segments: blockSegments(block), ...(why ? { comment: why.join("；") } : {}) });
			sections.set(heading, list);
		}
		const cover = diff.blocks.find((b) => b.block === "title" || b.block === "card/软件名称");
		const name = (cover?.after ?? cover?.before ?? basename(diff.path)).split(" / ")[0];
		const data = {
			title: `${name}${isCard ? " 信息采集卡" : " 说明书"} —— 修订稿（${context.label}）`,
			author: "2pi",
			date: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
			sections: [...sections].map(([heading, paragraphs]) => ({ heading, paragraphs })),
		};
		const stem = basename(diff.path).replace(/\.(py|json)$/i, "");
		const output = join(context.outDir, `ruanzhu-${stem}-redline.docx`);
		const tmp = mkdtempSync(join(tmpdir(), "2pi-redline-"));
		const label = `软著${isCard ? "采集卡" : "说明书"}修订稿`;
		try {
			const input = join(tmp, "redline.json");
			writeFileSync(input, JSON.stringify(data), "utf8");
			const run = await runPython(join(AGENT_ROOT, "python", "redline_docx.py"), [input, output], { cwd: context.cwd, signal: context.signal });
			if (run.code !== 0) {
				outputs.push({ label: `${label}（${diff.path}）`, note: `生成失败：${(run.stderr || run.stdout).trim().slice(-300)}` });
				continue;
			}
		} finally {
			rmSync(tmp, { recursive: true, force: true });
		}
		outputs.push({ label: `${label} DOCX（Word 修订模式，${diff.path}）`, path: output });
	}
	return outputs;
}
