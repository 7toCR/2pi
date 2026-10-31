import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { type PythonCommand, resolvePython } from "./config.ts";

/** Same search as the skill's export script, so the agent and the script agree on LibreOffice. */
export function findSoffice(): string | undefined {
	const candidates = [
		process.env.SOFFICE,
		"C:\\Program Files\\LibreOffice\\program\\soffice.exe",
		"C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
		"/Applications/LibreOffice.app/Contents/MacOS/soffice",
	].filter((value): value is string => !!value);
	for (const candidate of candidates) if (existsSync(candidate)) return candidate;
	for (const name of ["soffice", "libreoffice"]) {
		const probe = spawnSync(process.platform === "win32" ? "where" : "which", [name], { encoding: "utf8", windowsHide: true });
		const hit = probe.status === 0 ? probe.stdout.split(/\r?\n/)[0]?.trim() : undefined;
		if (hit) return hit;
	}
	return undefined;
}

/**
 * A Python that can `import uno` (LibreOffice's API), for scripts that fill Word forms in place.
 * LibreOffice ships its own on macOS and Windows; on Linux the system Python has it with python3-uno.
 */
export function findUnoPython(soffice = findSoffice()): PythonCommand | undefined {
	const bundled = soffice
		? process.platform === "darwin"
			? join(dirname(soffice), "..", "Resources", "python")
			: join(dirname(soffice), process.platform === "win32" ? "python.exe" : "python")
		: undefined;
	const candidates: PythonCommand[] = [
		...(bundled && existsSync(bundled) ? [{ command: bundled, args: [] }] : []),
		...(() => {
			try {
				return [resolvePython()];
			} catch {
				return [];
			}
		})(),
	];
	return candidates.find(
		(python) => spawnSync(python.command, [...python.args, "-c", "import uno"], { stdio: "ignore", windowsHide: true }).status === 0,
	);
}

/**
 * Convert a document to PDF with LibreOffice in a throwaway profile, so a LibreOffice window the
 * user has open does not block the conversion. Returns the PDF path.
 */
export function convertToPdf(source: string, outDir: string, signal?: AbortSignal): Promise<string> {
	const soffice = findSoffice();
	if (!soffice) return Promise.reject(new Error("没有找到 LibreOffice（soffice），无法转换 PDF"));
	mkdirSync(outDir, { recursive: true });
	const profile = mkdtempSync(join(tmpdir(), "2pi-soffice-"));
	const pdf = join(outDir, `${basename(source, extname(source))}.pdf`);
	return new Promise((resolvePromise, reject) => {
		const child = spawn(
			soffice,
			[`-env:UserInstallation=${pathToFileURL(profile).href}`, "--headless", "--convert-to", "pdf", "--outdir", outDir, source],
			{ windowsHide: true },
		);
		let output = "";
		child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
			output += chunk;
		});
		child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
			output += chunk;
		});
		const kill = () => child.kill();
		signal?.addEventListener("abort", kill, { once: true });
		const timer = setTimeout(kill, 300_000);
		const done = (error?: Error) => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", kill);
			rmSync(profile, { recursive: true, force: true });
			if (error) reject(error);
			else resolvePromise(pdf);
		};
		child.on("error", (error) => done(error));
		child.on("close", (code) => {
			if (signal?.aborted) done(new Error("已取消"));
			else if (code === 0 && existsSync(pdf)) done();
			else done(new Error(`LibreOffice 转换失败（退出码 ${code}）：${output.trim().slice(-600)}`));
		});
	});
}

const WORD_EXPORT = `
$ErrorActionPreference = 'Stop'
$word = $null; $doc = $null
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $doc = $word.Documents.Open($env:TWOPI_DOCX, $false, $true, $false)
  $doc.Repaginate()
  $pages = $doc.ComputeStatistics(2)
  $doc.ExportAsFixedFormat($env:TWOPI_PDF, 17)
  Write-Output "pages=$pages"
} finally {
  if ($null -ne $doc) { $doc.Close(0); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) }
  if ($null -ne $word) { $word.Quit(); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) }
  [GC]::Collect(); [GC]::WaitForPendingFinalizers()
}`;

/**
 * Export a DOCX to a text PDF with Microsoft Word (Windows only). Used when LibreOffice is
 * missing, so the deliverable is a searchable PDF rather than the image-based review copy.
 */
export function exportWithWord(
	docx: string,
	pdf: string,
	signal?: AbortSignal,
): Promise<{ ok: boolean; pages?: number; error?: string }> {
	if (process.platform !== "win32") return Promise.resolve({ ok: false, error: "仅 Windows 支持 Word 导出" });
	return new Promise((resolvePromise) => {
		const child = spawn(
			"powershell.exe",
			["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", WORD_EXPORT],
			{ env: { ...process.env, TWOPI_DOCX: docx, TWOPI_PDF: pdf }, windowsHide: true },
		);
		let output = "";
		child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
			output += chunk;
		});
		child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
			output += chunk;
		});
		const kill = () => child.kill();
		signal?.addEventListener("abort", kill, { once: true });
		const timer = setTimeout(kill, 180_000);
		const done = (result: { ok: boolean; pages?: number; error?: string }) => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", kill);
			resolvePromise(result);
		};
		child.on("error", (error) => done({ ok: false, error: error.message }));
		child.on("close", (code) => {
			const pages = Number(/pages=(\d+)/.exec(output)?.[1]);
			if (code === 0 && existsSync(pdf)) done({ ok: true, pages: Number.isFinite(pages) ? pages : undefined });
			else done({ ok: false, error: output.trim().slice(-600) || `退出码 ${code}` });
		});
	});
}

/** Page images (`page-NN.png`) already in a directory, in page order. */
export function listPageImages(dir: string): string[] {
	if (!existsSync(dir)) return [];
	return readdirSync(dir)
		.filter((name) => /^page-\d+\.png$/.test(name))
		.sort()
		.map((name) => join(dir, name));
}

/** Render every PDF page to PNG (pdftoppm, else PyMuPDF). Returns the image paths in page order. */
export function renderPdfPages(pdf: string, outDir: string, dpi = 60): string[] {
	mkdirSync(outDir, { recursive: true });
	const pages = () => listPageImages(outDir);
	if (spawnSync("pdftoppm", ["-v"], { stdio: "ignore", windowsHide: true }).error === undefined) {
		const result = spawnSync("pdftoppm", ["-r", String(dpi), "-png", pdf, join(outDir, "page")], { windowsHide: true });
		if (result.status === 0) return pages();
	}
	try {
		const python = resolvePython();
		const script =
			"import sys, fitz\nd = fitz.open(sys.argv[1])\nfor i, p in enumerate(d, 1): p.get_pixmap(dpi=int(sys.argv[3])).save(f'{sys.argv[2]}/page-{i:02d}.png')";
		const result = spawnSync(python.command, [...python.args, "-c", script, pdf, outDir, String(dpi)], { windowsHide: true });
		if (result.status === 0) return pages();
	} catch {
		// No Python: no previews.
	}
	return [];
}
