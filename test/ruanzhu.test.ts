/** The 软著 pack: project card, identity, blocks, tools, gate and guard. */
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fauxAssistantMessage, fauxToolCall, getCurrentSystemMessage, getSystemMessageText } from "@earendil-works/pi-ai";
import { GATE_MESSAGE } from "../src/core/gate.ts";
import { commandRisk } from "../src/core/guard.ts";
import { initProject, parseProjectCard, readProjectCard } from "../src/core/project.ts";
import { cardBlocks, contentBlocks, contentChapter, pythonListTuples, ruanzhuBlocks } from "../src/packs/ruanzhu/blocks.ts";
import { createRuanzhuPack } from "../src/packs/ruanzhu/index.ts";
import { contentTitle, ruanzhuSettings, softwareIdentity } from "../src/packs/ruanzhu/project.ts";
import { gateHeadline } from "../src/ui/gate-message.ts";
import { nodeForTool } from "../src/ui/flow.ts";
import { createTestAgent, customMessages, type TestAgent, textOf, toolResults } from "./helpers.ts";

const call = (name: string, args: Parameters<typeof fauxToolCall>[1]) =>
	fauxAssistantMessage([fauxToolCall(name, args)], { stopReason: "toolUse" });
const say = (text: string) => fauxAssistantMessage(text);

const skillDir = createRuanzhuPack().skill.dir;
const example = join(skillDir, "assets", "example");
const NAME = "示例温控终端嵌入式软件";

function tempProject(card: string): string {
	const cwd = mkdtempSync(join(tmpdir(), "2pi-rz-"));
	writeFileSync(join(cwd, "2PI.md"), card);
	return cwd;
}

describe("软著 project card and identity", () => {
	test("the card's type accepts ruanzhu and its Chinese names", () => {
		assert.equal(parseProjectCard("- 类型：软著").type, "ruanzhu");
		assert.equal(parseProjectCard("- 类型：ruanzhu").type, "ruanzhu");
		assert.equal(parseProjectCard("- 类型：软件著作权").type, "ruanzhu");
	});

	test("/init ruanzhu makes ruanzhu/, not patent/; a later /init paper keeps the 软著 type", () => {
		const cwd = mkdtempSync(join(tmpdir(), "2pi-rz-init-"));
		try {
			initProject(cwd, "ruanzhu");
			createRuanzhuPack().init?.(cwd);
			assert.ok(existsSync(join(cwd, "ruanzhu")));
			assert.ok(!existsSync(join(cwd, "patent")));
			assert.match(readFileSync(join(cwd, "materials", "README.md"), "utf8"), /参考软著/);
			assert.equal(readProjectCard(cwd).type, "ruanzhu");
			initProject(cwd, "paper");
			assert.equal(readProjectCard(cwd).type, "ruanzhu", "paper + 软著 has no combined type");
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	});

	test("settings come from the card; identity falls back to the information card, then content.py", () => {
		const cwd = tempProject("- 类型：ruanzhu\n- 源代码：src, lib/core\n- 参考软著：materials/ref.docx\n");
		try {
			const settings = ruanzhuSettings(cwd);
			assert.deepEqual(settings.sources, [join(cwd, "src"), join(cwd, "lib/core")]);
			assert.equal(settings.likeDesign, join(cwd, "materials/ref.docx"));
			mkdirSync(join(cwd, "ruanzhu"));
			cpSync(join(example, "content.py"), join(cwd, "ruanzhu", "content.py"));
			assert.deepEqual(softwareIdentity(cwd), { name: NAME, version: "V1.0", from: "content.py 的 TITLE" });
			writeFileSync(join(cwd, "ruanzhu", "info_card.json"), JSON.stringify({ 软件名称: "卡上的系统", 版本号: "V2.0" }));
			assert.equal(softwareIdentity(cwd).name, "卡上的系统");
			writeFileSync(join(cwd, "2PI.md"), "- 类型：ruanzhu\n- 软件全称：项目卡平台\n- 版本号：V3.0\n");
			assert.deepEqual(softwareIdentity(cwd), { name: "项目卡平台", version: "V3.0", from: "项目卡 2PI.md" });
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
		assert.deepEqual(contentTitle("TITLE = ['某某系统 V1.0', '软件说明书']"), ["某某系统 V1.0", "软件说明书"]);
	});
});

describe("软著 blocks", () => {
	test("content.py splits into the cover, headings, paragraphs and figures, titled by chapter", () => {
		const blocks = contentBlocks(readFileSync(join(example, "content.py"), "utf8"));
		assert.equal(blocks[0]?.title, "封面");
		assert.match(blocks[0]?.text ?? "", new RegExp(NAME));
		const figure = blocks.find((block) => block.text.startsWith("图 03"));
		assert.equal(figure?.text, "图 03：温度控制流程图");
		assert.equal(contentChapter(figure?.title ?? ""), "软件模块详细设计");
		assert.ok(blocks.some((block) => block.title === "说明书·软件总体设计·软件运行流程 第1段"));
		// Adjacent string literals join as in Python; the table's option dict is not text.
		const table = blocks.find((block) => block.text.startsWith("命令字"));
		assert.ok(table && !table.text.includes("widths"));
	});

	test("the list parser handles comments, escapes and nested tuples", () => {
		const tuples = pythonListTuples(
			"BLOCKS = [\n  ('p', '甲' # 注释\n   '乙\\'丙'),\n  ('fields', '如下：', [('A：', '一'), ('B：', '二')]),\n  ('pb',),\n]\nOTHER = 1",
			"BLOCKS",
		);
		assert.deepEqual(tuples, [["p", "甲乙'丙"], ["fields", "如下：", "A：", "一", "B：", "二"], ["pb"]]);
	});

	test("the information card is one block per field; other JSON is not claimed", () => {
		const card = JSON.parse(readFileSync(join(example, "info_card.json"), "utf8")) as Record<string, unknown>;
		const blocks = cardBlocks(card);
		assert.equal(blocks[0]?.id, "card/软件名称");
		assert.match(blocks.find((block) => block.id === "card/著作权人")?.text ?? "", /证件类型：营业执照/);
		assert.equal(ruanzhuBlocks("ruanzhu/out/源代码统计.json", JSON.stringify({ totals: {} })), undefined);
		assert.equal(ruanzhuBlocks("notes/a.py", "print(1)"), undefined);
	});
});

describe("软著 in the core", () => {
	test("tool calls light the 软著 steps", () => {
		assert.equal(nodeForTool("ruanzhu_check", { kind: "card" }), "rz_check");
		assert.equal(nodeForTool("ruanzhu_flowcharts", {}), "rz_flow");
		assert.equal(nodeForTool("write", { path: "ruanzhu/flowcharts/02_采集.mmd" }), "rz_flow");
		assert.equal(nodeForTool("edit", { path: "ruanzhu/content.py" }), "rz_doc");
		assert.equal(nodeForTool("write", { path: "ruanzhu/facts.md" }), "rz_facts");
		assert.equal(nodeForTool("read", { path: "ruanzhu/out/preview_x/contact-1.png" }), "rz_review");
		assert.equal(nodeForTool("read", { path: "patent/out/fig1.png" }), "review");
	});

	test("the gate headline counts 软著 checks", () => {
		const { parts } = gateHeadline("软著：本轮修改后的自动检查\n\na.json\n合计：1 个 ERROR，2 个 WARN\n\nflow\n合计：0 个 ERROR，1 个 WARN");
		assert.deepEqual(parts, ["软著 1 错误 3 警告"]);
	});

	test("switching branches or discarding changes needs a yes", () => {
		assert.ok(commandRisk("git -C ../fw checkout dev", "/w"));
		assert.ok(commandRisk("git stash", "/w"));
		assert.equal(commandRisk("git -C ../fw log -1 --format='%H %ad'", "/w"), undefined);
		assert.equal(commandRisk("git -C ../fw archive v1.2 | tar -x -C .2pi/scratch/fw", "/w"), undefined);
	});

	test("the source code is read-only unless it is the project folder itself", () => {
		const pack = createRuanzhuPack();
		const cwd = tempProject("- 类型：ruanzhu\n- 源代码：../firmware/User, .\n");
		try {
			assert.deepEqual(pack.readOnlyAreas?.(cwd), [join(cwd, "..", "firmware", "User")]);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	});
});

describe("2pi agent in a 软著 project", () => {
	let agent: TestAgent;
	before(async () => {
		agent = await createTestAgent({
			files: { "2PI.md": `# 2pi 项目卡\n\n- 类型：ruanzhu\n- 软件全称：${NAME}\n- 版本号：V1.0\n- 源代码：firmware\n` },
		});
		cpSync(join(example, "src"), join(agent.cwd, "firmware"), { recursive: true });
		mkdirSync(join(agent.cwd, "ruanzhu"), { recursive: true });
		cpSync(join(example, "flowcharts"), join(agent.cwd, "ruanzhu", "flowcharts"), { recursive: true });
		cpSync(join(example, "content.py"), join(agent.cwd, "ruanzhu", "content.py"));
	});
	after(() => agent.cleanup());

	test("the prompt inlines the 软著 skill and guide; the tools are registered", async () => {
		agent.setResponses([say("好的")]);
		await agent.session.prompt("你好");
		const head = getCurrentSystemMessage(agent.session.messages);
		assert.ok(head);
		const sections = Object.keys(head.sections ?? {});
		for (const name of ["skill_ruanzhu", "guide_ruanzhu"]) assert.ok(sections.includes(name), `missing section ${name}`);
		assert.ok(!sections.includes("skill_patent"));
		const prompt = getSystemMessageText(head);
		assert.ok(prompt.includes(`${skillDir}/references/registration-rules.md`));
		assert.match(prompt, new RegExp(`软著：${NAME} V1\\.0（取自项目卡 2PI\\.md）`));
		assert.match(prompt, /软著源代码（只读）：firmware/);
		const tools = agent.session.getActiveToolNames();
		for (const name of ["ruanzhu_check", "ruanzhu_flowcharts", "ruanzhu_source", "ruanzhu_build", "ruanzhu_card"]) {
			assert.ok(tools.includes(name), `missing tool ${name}`);
		}
	});

	test("ruanzhu_source counts the code, builds the document, syncs the statistics and checks it", async () => {
		agent.setResponses([call("ruanzhu_source", { action: "stats" }), call("ruanzhu_source", { action: "build" }), say("好了")]);
		await agent.session.prompt("生成源代码文档");
		const [stats, build] = toolResults(agent.session, "ruanzhu_source").slice(-2);
		assert.ok(stats && !stats.isError, textOf(stats));
		assert.match(textOf(stats), /收录 10 个文件，共 363 行/);
		assert.ok(build && !build.isError, textOf(build));
		assert.ok(existsSync(join(agent.cwd, "ruanzhu", "out", `${NAME}_源代码.docx`)));
		assert.match(textOf(build), /统计已同步/);
		assert.match(textOf(build), /合计：0 个 ERROR/);
		const synced = JSON.parse(readFileSync(join(agent.cwd, "ruanzhu", "out", "源代码统计.json"), "utf8")) as { totals: { lines: number } };
		assert.equal(synced.totals.lines, 363);
	});

	test("ruanzhu_check lints the flowcharts", async () => {
		agent.setResponses([call("ruanzhu_check", { kind: "flowcharts" }), say("好了")]);
		await agent.session.prompt("检查流程图");
		const result = toolResults(agent.session, "ruanzhu_check").at(-1);
		assert.ok(result && !result.isError, textOf(result));
		assert.match(textOf(result), /ALL OK/);
		assert.match(textOf(result), /合计：0 个 ERROR/);
	});

	test("the gate checks a written information card itself", async () => {
		const card = readFileSync(join(example, "info_card.json"), "utf8").replace(/"源程序量": \d+/, '"源程序量": 12000');
		const before = customMessages(agent.session, GATE_MESSAGE).length;
		agent.setResponses([call("write", { path: "ruanzhu/info_card.json", content: card }), say("采集卡已起草")]);
		await agent.session.prompt("起草采集卡");
		const reports = customMessages(agent.session, GATE_MESSAGE).slice(before);
		assert.equal(reports.length, 1);
		assert.match(textOf(reports[0]), /软著：本轮修改后的自动检查/);
		assert.match(textOf(reports[0]), /K02/);
		// The card's 源程序量 is compared with the statistics ruanzhu_source just wrote (363 lines).
		assert.match(textOf(reports[0]), /K14\s+源程序量 12000 与统计结果 363 行不一致/);
	});

	test("editing content.py without rebuilding is reported as open work", async () => {
		const before = customMessages(agent.session, GATE_MESSAGE).length;
		agent.setResponses([
			call("edit", { path: "ruanzhu/content.py", edits: [{ oldText: "NUMBERED = True", newText: "NUMBERED = True  # 编号版式" }] }),
			say("改好了"),
			say("还没有生成，等你确认后再构建"),
		]);
		await agent.session.prompt("把版式注释一下");
		const reports = customMessages(agent.session, GATE_MESSAGE).slice(before);
		assert.ok(reports.some((report) => /说明书内容改动后没有重新生成（ruanzhu_build）/.test(textOf(report))));
	});

	test("writing into the registered source code is refused without a yes", async () => {
		agent.setResponses([call("write", { path: "firmware/new.c", content: "int x;" }), say("已停止")]);
		await agent.session.prompt("改一下源代码");
		const result = toolResults(agent.session, "write").at(-1);
		assert.ok(result?.isError);
		assert.match(textOf(result), /源代码中，只读/);
		assert.ok(!existsSync(join(agent.cwd, "firmware", "new.c")));
	});
});
