import { normalizePath } from "../../core/paths.ts";

export type CheckKind = "design" | "source" | "card" | "flowcharts";

export interface CheckRecord {
	kind: CheckKind;
	errors: number;
	warnings: number;
}

/** What the 软著 pack tracks for the finish gate and <project_state>. */
export class RuanzhuState {
	/** Information cards written or edited since their last check (normalized paths). */
	readonly dirtyCards = new Set<string>();
	/** Flowchart folders with .mmd files changed since their last lint. */
	readonly dirtyFlowcharts = new Set<string>();
	/** Flowchart folders with .mmd files changed since their last render. */
	readonly unrendered = new Set<string>();
	/** content.py files changed since the document was last built from them. */
	readonly staleContent = new Set<string>();
	/** The latest check of each document, by path. */
	readonly lastCheck = new Map<string, CheckRecord>();
	/** Rendered flowchart PNGs the model should look at. */
	flowchartImages: string[] = [];
	/**
	 * Page previews of each built document: contact sheets (every one should be looked at) or,
	 * without Pillow, the page images themselves (looking at some of them is enough).
	 */
	readonly previews = new Map<string, { images: string[]; sheets: boolean }>();

	markCard(path: string): void {
		this.dirtyCards.add(normalizePath(path));
	}

	markFlowchart(dir: string): void {
		this.dirtyFlowcharts.add(normalizePath(dir));
		this.unrendered.add(normalizePath(dir));
	}

	markContent(path: string): void {
		this.staleContent.add(normalizePath(path));
	}

	recordCheck(path: string, record: CheckRecord): void {
		const key = normalizePath(path);
		if (record.kind === "card") this.dirtyCards.delete(key);
		if (record.kind === "flowcharts") this.dirtyFlowcharts.delete(key);
		this.lastCheck.set(key, record);
	}

	recordRender(dir: string, pngs: string[]): void {
		this.unrendered.delete(normalizePath(dir));
		this.flowchartImages = pngs;
	}

	recordPreview(document: string, preview: { images: string[]; sheets: boolean }): void {
		if (preview.images.length > 0) this.previews.set(normalizePath(document), preview);
		else this.previews.delete(normalizePath(document));
	}

	recordBuild(content: string): void {
		this.staleContent.delete(normalizePath(content));
	}
}
