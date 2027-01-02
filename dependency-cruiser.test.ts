import { spawn } from "node:child_process";
import {
	mkdir,
	mkdtemp,
	readFile,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path/posix";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// 規則に違反する小さなプロジェクトを一時ディレクトリに作り、本物の設定で検査する。

const repositoryPath = (path: string) =>
	fileURLToPath(new URL(path, import.meta.url));
const CLI = repositoryPath(
	"./node_modules/dependency-cruiser/bin/dependency-cruiser.mjs",
);
const CONFIG = repositoryPath("./.dependency-cruiser.mjs");

type Files = Record<string, string>;

const temporaryDirectories: string[] = [];

async function createProject(files: Files): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), "dependency-cruiser-test-"));
	temporaryDirectories.push(root);
	await Promise.all(
		Object.entries(files).map(async ([path, content]) => {
			await mkdir(join(root, dirname(path)), { recursive: true });
			await writeFile(join(root, path), content);
		}),
	);
	await Promise.all(
		PACKAGE_NAMES.map((name) =>
			symlink(packageStore(name), join(root, "node_modules", name)),
		),
	);
	return root;
}

function runCruiser(cwd: string, outputType: "json" | "err") {
	return new Promise<{ exitCode: number | null; output: string }>(
		(resolve, reject) => {
			const child = spawn(
				process.execPath,
				[CLI, "--config", CONFIG, "--output-type", outputType, "src"],
				{ cwd, stdio: ["ignore", "pipe", "inherit"] },
			);
			let output = "";
			child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
				output += chunk;
			});
			child.on("error", reject);
			child.on("close", (exitCode) => resolve({ exitCode, output }));
		},
	);
}

/** dependency-cruiser の JSON 出力のうち、このテストで使う部分。 */
type CruiseSummary = {
	readonly violations: readonly Violation[];
	readonly ruleSetUsed: { readonly forbidden: readonly NamedRule[] };
};
type NamedRule = { readonly name: string };
type Violation = {
	readonly from: string;
	readonly to: string;
	readonly rule: NamedRule;
};

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null;

const isNamedRule = (value: unknown): value is NamedRule =>
	isRecord(value) && typeof value.name === "string";

const isViolation = (value: unknown): value is Violation =>
	isRecord(value) &&
	typeof value.from === "string" &&
	typeof value.to === "string" &&
	isNamedRule(value.rule);

const isCruiseSummary = (value: unknown): value is CruiseSummary =>
	isRecord(value) &&
	Array.isArray(value.violations) &&
	value.violations.every(isViolation) &&
	isRecord(value.ruleSetUsed) &&
	Array.isArray(value.ruleSetUsed.forbidden) &&
	value.ruleSetUsed.forbidden.every(isNamedRule);

function parseSummary(output: string): CruiseSummary {
	const result: unknown = JSON.parse(output);
	if (!isRecord(result) || !isCruiseSummary(result.summary)) {
		throw new Error("dependency-cruiser の出力を読み取れません");
	}
	return result.summary;
}

/** 検査結果。`violations` は「from → to」ごとの違反規則名を返す。 */
interface Report {
	ruleNames: string[];
	firedRules: string[];
	violations(from: string, to: string): string[];
	allViolations: string[];
}

async function cruise(files: Files): Promise<Report> {
	const { output } = await runCruiser(await createProject(files), "json");
	const summary = parseSummary(output);
	return {
		ruleNames: summary.ruleSetUsed.forbidden.map(({ name }) => name),
		firedRules: summary.violations.map(({ rule }) => rule.name),
		violations: (from, to) =>
			summary.violations
				.filter(
					(violation) =>
						violation.from === from &&
						(violation.to === to || violation.to.includes(`${to}/`)),
				)
				.map(({ rule }) => rule.name),
		allViolations: summary.violations.map(
			({ rule, from, to }) => `${rule.name}: ${from} → ${to}`,
		),
	};
}

/** 規則名の先頭にある ID（B-xx）を、重複なしで返す。 */
const ruleIds = (names: string[]) => [
	...new Set(names.map((name) => name.slice(0, 4))),
];

const MODULE = "export const value = 1;\nexport type Value = number;\n";

const PACKAGE_NAMES = [
	"react",
	"react-dom",
	"three",
	"vitest",
	"dev-tool",
	"undeclared-package",
];

/** pnpm と同じく、実体を `.pnpm/` に置いて `node_modules/` 直下から参照する。 */
const packageStore = (name: string) =>
	`.pnpm/${name}@1.0.0/node_modules/${name}`;

const PACKAGES: Files = {
	"package.json": JSON.stringify({
		type: "module",
		dependencies: { react: "*", "react-dom": "*", three: "*" },
		devDependencies: { vitest: "*", "dev-tool": "*" },
	}),
	...Object.fromEntries(
		PACKAGE_NAMES.flatMap((name) => [
			[
				`node_modules/${packageStore(name)}/package.json`,
				JSON.stringify({ name, type: "module", exports: "./index.js" }),
			],
			[
				`node_modules/${packageStore(name)}/index.js`,
				"export const value = 1;\n",
			],
		]),
	),
};

/** import 文に書く指定子。ファイルは相対パスに直し、パッケージ名はそのまま使う。 */
function specifier(from: string, to: string): string {
	if (!/\.[jt]sx?$/.test(to)) return to;
	const path = relative(dirname(from), to);
	return path.startsWith(".") ? path : `./${path}`;
}

const SYNTAX = {
	"値の import": (to: string) => `import { value } from "${to}";\n`,
	"型のみの import": (to: string) => `import type { Value } from "${to}";\n`,
	型のみの再エクスポート: (to: string) =>
		`export type { Value } from "${to}";\n`,
	"動的 import": (to: string) => `await import("${to}");\n`,
};
type Syntax = keyof typeof SYNTAX;
const isSyntax = (key: string): key is Syntax => Object.hasOwn(SYNTAX, key);
const TYPE_ONLY: Syntax[] = ["型のみの import", "型のみの再エクスポート"];

const importing = (from: string, targets: string[], syntax: Syntax) =>
	targets.map((to) => SYNTAX[syntax](specifier(from, to))).join("");

// 依存マトリクス（ARCHITECTURE.md 3.3）の列。import される側の代表を 1 つずつ置く。
const DOMAIN = "src/domain/to.ts";
const CUBE_INPUT = "src/domain/cube-input/to.ts";
const SOLVERS_INDEX = "src/solvers/index.ts";
const STEP1_ENTRY = "src/solvers/step1-facelet/index.ts";
const STEP1_INTERNAL = "src/solvers/step1-facelet/to.ts";
const STEP5_ENTRY = "src/solvers/step5-wasm/index.ts";
// Wasm の生成物は、計測用と解法用の 2 つである。
const WASM_PKG = "src/solvers/step5-wasm/pkg/solver_wasm.js";
const WASM_PKG_KOCIEMBA = "src/solvers/step5-wasm/pkg-kociemba/solver_wasm.js";
// 計画にない step。step の規則がディレクトリ名に依存しないことを確かめる。
const NEW_STEP_ENTRY = "src/solvers/step99-not-planned/index.ts";
const NEW_STEP_INTERNAL = "src/solvers/step99-not-planned/to.ts";
const KOCIEMBA = "src/solvers/kociemba/to.ts";
const BENCH = "src/bench/to.ts";
// src/workers/ の直下は計測用、solver-scanner/ は解法用である。
const BENCH_PROTOCOL = "src/workers/protocol.ts";
const BENCH_CLIENT = "src/workers/client.ts";
const BENCH_WORKER_HELPER = "src/workers/to.ts";
const BENCH_WORKER_ENTRY = "src/workers/to.worker.ts";
const SOLVER_PROTOCOL = "src/workers/solver-scanner/protocol.ts";
const SOLVER_CLIENT = "src/workers/solver-scanner/client.ts";
const SOLVER_WORKER_HELPER = "src/workers/solver-scanner/to.ts";
const SOLVER_WORKER_ENTRY = "src/workers/solver-scanner/to.worker.ts";
const RENDERER = "src/renderer/to.ts";
const VISION = "src/vision/to.ts";
const UI_SHARED = "src/ui/to.ts";
const UI_BENCHMARK_LAB = "src/ui/benchmark-lab/to.ts";
const UI_SOLVER_SCANNER = "src/ui/solver-scanner/to.ts";
const APP_SHARED = "src/app/to.ts";
const BENCHMARK_LAB = "src/app/benchmark-lab/to.ts";
const SOLVER_SCANNER = "src/app/solver-scanner/to.ts";

const MODULES = [
	DOMAIN,
	CUBE_INPUT,
	SOLVERS_INDEX,
	STEP1_ENTRY,
	STEP1_INTERNAL,
	STEP5_ENTRY,
	WASM_PKG,
	WASM_PKG_KOCIEMBA,
	NEW_STEP_ENTRY,
	NEW_STEP_INTERNAL,
	KOCIEMBA,
	BENCH,
	BENCH_PROTOCOL,
	BENCH_CLIENT,
	BENCH_WORKER_HELPER,
	BENCH_WORKER_ENTRY,
	SOLVER_PROTOCOL,
	SOLVER_CLIENT,
	SOLVER_WORKER_HELPER,
	SOLVER_WORKER_ENTRY,
	RENDERER,
	VISION,
	UI_SHARED,
	UI_BENCHMARK_LAB,
	UI_SOLVER_SCANNER,
	APP_SHARED,
	BENCHMARK_LAB,
	SOLVER_SCANNER,
];
const TARGETS = [
	...MODULES,
	"react",
	"react-dom",
	"three",
	"fs",
	"vitest",
	"dev-tool",
];
const STEP_ENTRIES = [STEP1_ENTRY, STEP5_ENTRY, NEW_STEP_ENTRY];

/**
 * import できる側を限る規則を持つ列と、その ID。
 * 行の規則（`rowId`）はこれらの列を許可することがあるので、代わりにこの ID の違反を確かめる。
 */
const RESTRICTED_TARGETS: Readonly<Record<string, string>> = {
	[CUBE_INPUT]: "B-13",
	[KOCIEMBA]: "B-23",
	[UI_BENCHMARK_LAB]: "B-77",
	[UI_SOLVER_SCANNER]: "B-77",
	[SOLVER_PROTOCOL]: "B-78",
	[SOLVER_CLIENT]: "B-78",
};

/**
 * マトリクスの行。`allowed` 以外の列はすべて B-00 の違反になる。
 * `rowId` は、その行と同じ内容を定める規則の ID である。
 * `denied` は、B-00 に加えて、その行と列の組み合わせを名指しする規則で禁止される列とその ID である。
 * `exceptions` は、グループとしては許可されるが、別の規則で制限される列とその ID である。
 */
interface Row {
	from: string;
	allowed: string[];
	rowId?: string;
	denied?: Record<string, string>;
	exceptions?: Record<string, string>;
}

const TO_BENCH_WORKERS_DENIED = {
	[BENCH_PROTOCOL]: "B-54",
	[BENCH_CLIENT]: "B-54",
	[BENCH_WORKER_HELPER]: "B-54",
	[BENCH_WORKER_ENTRY]: "B-54",
};
const TO_SOLVER_WORKERS_DENIED = {
	[SOLVER_PROTOCOL]: "B-54",
	[SOLVER_CLIENT]: "B-54",
	[SOLVER_WORKER_HELPER]: "B-54",
	[SOLVER_WORKER_ENTRY]: "B-54",
};

const ROWS: Row[] = [
	{ from: "src/domain/from.ts", allowed: [DOMAIN], rowId: "B-10" },
	{
		from: "src/domain/cube-input/from.ts",
		allowed: [DOMAIN, CUBE_INPUT],
		rowId: "B-10",
	},
	{
		from: "src/solvers/step1-facelet/from.ts",
		allowed: [DOMAIN, STEP1_ENTRY, STEP1_INTERNAL],
		rowId: "B-21",
	},
	{
		from: "src/solvers/step5-wasm/from.ts",
		allowed: [DOMAIN, STEP5_ENTRY, WASM_PKG, WASM_PKG_KOCIEMBA],
		rowId: "B-21",
	},
	{
		from: "src/solvers/step99-not-planned/from.ts",
		allowed: [DOMAIN, NEW_STEP_ENTRY, NEW_STEP_INTERNAL],
		rowId: "B-21",
	},
	{
		from: "src/solvers/kociemba/from.ts",
		allowed: [DOMAIN, KOCIEMBA],
		rowId: "B-23",
	},
	{ from: SOLVERS_INDEX, allowed: [DOMAIN, ...STEP_ENTRIES, KOCIEMBA] },
	{
		from: "src/bench/from.ts",
		allowed: [DOMAIN, SOLVERS_INDEX, ...STEP_ENTRIES, BENCH],
		rowId: "B-40",
	},
	{
		from: "src/workers/from.worker.ts",
		allowed: [
			DOMAIN,
			SOLVERS_INDEX,
			...STEP_ENTRIES,
			BENCH,
			BENCH_PROTOCOL,
			BENCH_WORKER_HELPER,
		],
		denied: TO_SOLVER_WORKERS_DENIED,
		exceptions: { [BENCH_WORKER_ENTRY]: "B-50" },
	},
	{
		from: BENCH_PROTOCOL,
		allowed: [DOMAIN, BENCH_CLIENT],
		denied: TO_SOLVER_WORKERS_DENIED,
		exceptions: { [BENCH]: "B-52" },
	},
	{
		from: BENCH_CLIENT,
		allowed: [DOMAIN, BENCH_PROTOCOL],
		denied: TO_SOLVER_WORKERS_DENIED,
		exceptions: { [BENCH]: "B-52" },
	},
	{
		from: "src/workers/solver-scanner/from.worker.ts",
		allowed: [
			DOMAIN,
			SOLVERS_INDEX,
			...STEP_ENTRIES,
			SOLVER_PROTOCOL,
			SOLVER_WORKER_HELPER,
		],
		denied: {
			...TO_BENCH_WORKERS_DENIED,
			[BENCH]: "B-54",
			// B-78 は workers の外からの import を限る。内部からの import を禁止するのは B-00 だけである。
			[SOLVER_CLIENT]: "B-00",
		},
		exceptions: { [SOLVER_WORKER_ENTRY]: "B-50" },
	},
	{
		from: SOLVER_PROTOCOL,
		allowed: [DOMAIN, SOLVER_CLIENT],
		denied: { ...TO_BENCH_WORKERS_DENIED, [BENCH]: "B-54" },
	},
	{
		from: SOLVER_CLIENT,
		allowed: [DOMAIN, SOLVER_PROTOCOL],
		denied: { ...TO_BENCH_WORKERS_DENIED, [BENCH]: "B-54" },
	},
	{
		from: "src/renderer/from.ts",
		allowed: [DOMAIN, RENDERER, "three"],
		rowId: "B-60",
	},
	{
		from: "src/vision/from.ts",
		allowed: [DOMAIN, VISION],
		rowId: "B-61",
	},
	{
		from: "src/ui/from.ts",
		allowed: [DOMAIN, UI_SHARED, "react", "react-dom"],
		rowId: "B-75",
	},
	{
		from: "src/ui/benchmark-lab/from.ts",
		allowed: [DOMAIN, UI_SHARED, UI_BENCHMARK_LAB, "react", "react-dom"],
		rowId: "B-75",
	},
	{
		from: "src/ui/solver-scanner/from.ts",
		allowed: [
			DOMAIN,
			CUBE_INPUT,
			UI_SHARED,
			UI_SOLVER_SCANNER,
			"react",
			"react-dom",
		],
		rowId: "B-75",
	},
	{
		from: "src/app/from.ts",
		allowed: [
			DOMAIN,
			BENCH_PROTOCOL,
			BENCH_CLIENT,
			UI_SHARED,
			APP_SHARED,
			BENCHMARK_LAB,
			SOLVER_SCANNER,
			"react",
			"react-dom",
		],
	},
	{
		from: "src/app/benchmark-lab/from.ts",
		allowed: [
			DOMAIN,
			BENCH_PROTOCOL,
			BENCH_CLIENT,
			UI_SHARED,
			UI_BENCHMARK_LAB,
			APP_SHARED,
			BENCHMARK_LAB,
			"react",
			"react-dom",
		],
	},
	{
		from: "src/app/solver-scanner/from.ts",
		allowed: [
			DOMAIN,
			CUBE_INPUT,
			SOLVER_PROTOCOL,
			SOLVER_CLIENT,
			RENDERER,
			VISION,
			UI_SHARED,
			UI_SOLVER_SCANNER,
			APP_SHARED,
			SOLVER_SCANNER,
			"react",
			"react-dom",
		],
		denied: { [BENCH_PROTOCOL]: "B-78", [BENCH_CLIENT]: "B-78" },
	},
];

/** テストファイルの行。対象モジュールの行に、対象自身と vitest、Node.js 組み込みモジュールが加わる。 */
const TEST_ROWS: Row[] = ROWS.map(({ from, allowed, ...row }) => ({
	...row,
	from: from.replace(/\.ts$/, ".test.ts"),
	allowed: [
		...allowed,
		...(MODULES.includes(from) ? [from] : []),
		"vitest",
		"fs",
	],
}));

function matrixProject(rows: Row[], syntax: Syntax): Files {
	const files: Files = {
		...PACKAGES,
		...Object.fromEntries(MODULES.map((path) => [path, MODULE])),
	};
	for (const { from } of rows) {
		const targets = TARGETS.filter((to) => to !== from);
		files[from] = (files[from] ?? "") + importing(from, targets, syntax);
	}
	return files;
}

const MATRICES = [
	...Object.keys(SYNTAX)
		.filter(isSyntax)
		.map((syntax) => ({ label: syntax, rows: ROWS, syntax })),
	{
		label: "テストファイル",
		rows: TEST_ROWS,
		syntax: "値の import" as const,
	},
];

/** 規則 ID ごとの違反例（ARCHITECTURE.md 3.4）。 */
const EXAMPLES: { id: string; from: string; code: string; to: string }[] = [
	...(
		[
			["B-00", "src/domain/a.ts", BENCH],
			["B-00", "src/unknown/a.ts", DOMAIN],
			["B-00", "src/solvers/shared.ts", DOMAIN],
			["B-00", "src/solvers/kociemba.ts", DOMAIN],
			["B-00", "src/bench/e.ts", "src/unknown/to.ts"],
			["B-00", "src/bench/view.tsx", DOMAIN],
			["B-00", "src/bench/f.ts", "src/bench/to.tsx"],
			["B-00", "src/workers/script.worker.js", DOMAIN],
			["B-00", "src/workers/e.ts", "src/workers/to.js"],
			["B-00", "src/workers/unknown/a.ts", DOMAIN],
			["B-00", "src/app/dev.ts", "dev-tool"],
			["B-02", "src/app/a.ts", "undeclared-package"],
			["B-03", "src/domain/c.ts", "crates/solver-wasm/glue.ts"],
			["B-03", "src/app/b.ts", "docs/experiments/data.ts"],
			["B-03", "src/app/c.ts", "root.ts"],
			["B-03", "src/top-level.ts", DOMAIN],
			["B-03", "src/domain/h.ts", "src/to.ts"],
			["B-10", "src/domain/d.ts", STEP1_ENTRY],
			["B-11", "src/domain/e.ts", "three"],
			["B-11", "src/solvers/step1-facelet/a.ts", "react"],
			["B-11", "src/bench/a.ts", "fs"],
			["B-11", "src/workers/a.ts", "react"],
			["B-11", "src/vision/a.ts", "three"],
			["B-12", "src/domain/i.ts", CUBE_INPUT],
			["B-13", "src/solvers/step1-facelet/e.ts", CUBE_INPUT],
			["B-13", "src/bench/g.ts", CUBE_INPUT],
			["B-13", "src/workers/f.ts", CUBE_INPUT],
			["B-13", "src/ui/a.ts", CUBE_INPUT],
			["B-13", "src/app/benchmark-lab/d.ts", CUBE_INPUT],
			["B-20", "src/solvers/step1-facelet/b.ts", NEW_STEP_ENTRY],
			["B-20", "src/solvers/step99-not-planned/a.ts", STEP1_INTERNAL],
			["B-21", "src/solvers/step1-facelet/c.ts", SOLVERS_INDEX],
			["B-21", "src/solvers/step99-not-planned/b.ts", BENCH],
			["B-22", "src/bench/b.ts", STEP1_INTERNAL],
			["B-22", "src/app/d.ts", NEW_STEP_INTERNAL],
			["B-23", "src/solvers/kociemba/a.ts", STEP1_ENTRY],
			["B-23", "src/solvers/kociemba/b.ts", SOLVERS_INDEX],
			["B-23", "src/solvers/kociemba/c.ts", CUBE_INPUT],
			["B-23", "src/solvers/kociemba/a.test.ts", STEP1_ENTRY],
			["B-23", "src/solvers/step1-facelet/g.ts", KOCIEMBA],
			["B-23", "src/bench/i.ts", KOCIEMBA],
			["B-23", "src/workers/solver-scanner/e.ts", KOCIEMBA],
			["B-23", "src/app/solver-scanner/h.ts", KOCIEMBA],
			["B-30", "src/solvers/step1-facelet/d.ts", WASM_PKG],
			["B-30", "src/solvers/step1-facelet/f.ts", WASM_PKG_KOCIEMBA],
			["B-30", "src/bench/c.ts", WASM_PKG],
			["B-30", "src/bench/h.ts", WASM_PKG_KOCIEMBA],
			["B-40", "src/bench/d.ts", BENCH_PROTOCOL],
			["B-50", "src/workers/b.ts", BENCH_WORKER_ENTRY],
			["B-50", "src/workers/solver-scanner/a.ts", SOLVER_WORKER_ENTRY],
			["B-50", "src/app/e.ts", BENCH_WORKER_ENTRY],
			["B-51", "src/app/f.ts", BENCH_WORKER_HELPER],
			["B-51", "src/app/solver-scanner/d.ts", SOLVER_WORKER_HELPER],
			["B-52", BENCH_PROTOCOL, BENCH_WORKER_HELPER],
			["B-52", BENCH_PROTOCOL, STEP1_ENTRY],
			["B-52", BENCH_PROTOCOL, BENCH],
			["B-52", SOLVER_PROTOCOL, SOLVER_WORKER_HELPER],
			["B-52", SOLVER_PROTOCOL, SOLVERS_INDEX],
			["B-52", SOLVER_PROTOCOL, BENCH],
			["B-53", "src/workers/c.ts", RENDERER],
			["B-53", "src/workers/g.ts", UI_SHARED],
			["B-53", "src/workers/solver-scanner/b.ts", UI_SOLVER_SCANNER],
			["B-54", "src/workers/h.ts", SOLVER_PROTOCOL],
			["B-54", BENCH_CLIENT, SOLVER_WORKER_HELPER],
			["B-54", "src/workers/solver-scanner/c.ts", BENCH_WORKER_HELPER],
			["B-54", SOLVER_CLIENT, BENCH_PROTOCOL],
			["B-54", "src/workers/solver-scanner/d.ts", BENCH],
			["B-60", "src/app/solver-scanner/a.ts", "three"],
			["B-60", "src/renderer/a.ts", VISION],
			["B-61", "src/vision/b.ts", RENDERER],
			["B-70", "src/renderer/b.ts", "react"],
			["B-70", "src/renderer/c.ts", "react-dom"],
			["B-71", "src/app/g.ts", SOLVERS_INDEX],
			["B-71", "src/app/h.ts", BENCH],
			["B-71", "src/app/i.ts", BENCH_WORKER_HELPER],
			["B-71", "src/app/solver-scanner/e.ts", SOLVER_WORKER_HELPER],
			["B-72", "src/renderer/d.ts", APP_SHARED],
			["B-73", "src/app/j.ts", RENDERER],
			["B-73", "src/app/benchmark-lab/a.ts", RENDERER],
			["B-73", "src/app/benchmark-lab/b.ts", VISION],
			["B-74", "src/app/benchmark-lab/c.ts", SOLVER_SCANNER],
			["B-74", "src/app/solver-scanner/b.ts", BENCHMARK_LAB],
			["B-75", "src/ui/b.ts", BENCH_CLIENT],
			["B-75", "src/ui/benchmark-lab/a.ts", APP_SHARED],
			["B-75", "src/ui/solver-scanner/a.ts", "three"],
			["B-76", "src/domain/j.ts", UI_SHARED],
			["B-76", "src/renderer/e.ts", UI_SHARED],
			["B-77", "src/ui/c.ts", UI_BENCHMARK_LAB],
			["B-77", "src/ui/benchmark-lab/b.ts", UI_SOLVER_SCANNER],
			["B-77", "src/app/k.ts", UI_SOLVER_SCANNER],
			["B-77", "src/app/benchmark-lab/e.ts", UI_SOLVER_SCANNER],
			["B-77", "src/app/solver-scanner/c.ts", UI_BENCHMARK_LAB],
			["B-78", "src/app/solver-scanner/f.ts", BENCH_PROTOCOL],
			["B-78", "src/app/solver-scanner/g.ts", BENCH_CLIENT],
			["B-78", "src/app/l.ts", SOLVER_CLIENT],
			["B-78", "src/app/benchmark-lab/f.ts", SOLVER_PROTOCOL],
			["B-78", "src/ui/solver-scanner/b.ts", SOLVER_PROTOCOL],
			["B-80", "src/domain/f.ts", "src/domain/helper.test.ts"],
			["B-80", "src/domain/g.ts", "vitest"],
		] as const
	).map(([id, from, to]) => ({
		id,
		from,
		to,
		code: SYNTAX["値の import"](specifier(from, to)),
	})),
	{
		// 解決できない import は、書かれた指定子のまま報告される。
		id: "B-02",
		from: "src/domain/b.ts",
		to: "./missing.ts",
		code: 'import "./missing.ts";\n',
	},
	{
		id: "B-01",
		from: "src/domain/cycle-a.ts",
		to: "src/domain/cycle-b.ts",
		code: 'import type { Value } from "./cycle-b.ts";\n',
	},
	{
		id: "B-50",
		from: "src/workers/d.ts",
		to: BENCH_WORKER_ENTRY,
		code: 'import W from "./to.worker.ts?worker";\n',
	},
	{
		// 型のみの import と値の import が併存しても、値の側を見逃さない。
		id: "B-52",
		from: BENCH_CLIENT,
		to: BENCH,
		code: 'import type { Value } from "../bench/to.ts";\nimport { value } from "../bench/to.ts";\n',
	},
	{
		// 解法用の公開面には、型のみの import も許可しない。
		id: "B-52",
		from: SOLVER_CLIENT,
		to: BENCH,
		code: 'import type { Value } from "../../bench/to.ts";\n',
	},
	{
		id: "B-52",
		from: "src/workers/client.test.ts",
		to: BENCH_WORKER_HELPER,
		code: 'import { value } from "./to.ts";\n',
	},
	{
		id: "B-52",
		from: "src/workers/solver-scanner/client.test.ts",
		to: SOLVER_WORKER_HELPER,
		code: 'import { value } from "./to.ts";\n',
	},
	{
		id: "B-52",
		from: "src/workers/solver-scanner/client.test.ts",
		to: BENCH,
		code: 'import type { Value } from "../../bench/to.ts";\n',
	},
	{
		// テストに許可するのは vitest と Node.js 組み込みモジュールだけである。
		id: "B-11",
		from: "src/domain/extra.test.ts",
		to: "dev-tool",
		code: 'import { value } from "dev-tool";\n',
	},
	{
		id: "B-20",
		from: "src/solvers/step1-facelet/cross.test.ts",
		to: STEP5_ENTRY,
		code: 'import { value } from "../step5-wasm/index.ts";\n',
	},
];

function examplesProject(): Files {
	const files: Files = {
		...PACKAGES,
		...Object.fromEntries(MODULES.map((path) => [path, MODULE])),
		"src/domain/helper.test.ts": MODULE,
		"src/domain/cycle-b.ts":
			'import type { Value } from "./cycle-a.ts";\nexport type { Value };\n',
		"crates/solver-wasm/glue.ts": MODULE,
		"docs/experiments/data.ts": MODULE,
		"root.ts": MODULE,
		"src/to.ts": MODULE,
		"src/unknown/to.ts": MODULE,
		"src/bench/to.tsx": MODULE,
		"src/workers/to.js": "export const value = 1;\n",
		// 依存も参照元も持たないモジュール。
		"src/orphan.ts": MODULE,
		"src/unknown/orphan.ts": MODULE,
		"src/bench/orphan.tsx": MODULE,
		"src/workers/orphan.worker.js": 'document.title = "x";\n',
	};
	for (const { from, code } of EXAMPLES) {
		files[from] = (files[from] ?? "") + code;
	}
	return files;
}

const VALID_PROJECT: Files = {
	...PACKAGES,
	...Object.fromEntries(MODULES.map((path) => [path, MODULE])),
	// 生成物の内部はたどらない。
	[WASM_PKG]: 'import "./missing.js";\nexport const value = 1;\n',
	[WASM_PKG_KOCIEMBA]: 'import "./missing.js";\nexport const value = 1;\n',
	[STEP5_ENTRY]:
		'export { value } from "./pkg/solver_wasm.js";\nexport { value as kociemba } from "./pkg-kociemba/solver_wasm.js";\n',
	// Worker の生成は import に数えない。
	[BENCH_CLIENT]:
		'export const create = () => new Worker(new URL("./to.worker.ts", import.meta.url), { type: "module" });\n',
	[BENCH_PROTOCOL]: 'export type { Value } from "../bench/to.ts";\n',
	// テストは、対象と同じ規則に加えて vitest と Node.js 組み込みモジュールを使える。
	"src/domain/to.test.ts":
		'import "node:fs/promises";\nimport "vitest";\nimport "./to.ts";\n',
	"src/workers/client.test.ts": 'import "vitest";\nimport "./client.ts";\n',
	"src/solvers/index.test.ts": 'import "vitest";\nimport "./index.ts";\n',
	"src/app/to.test.tsx": 'import "vitest";\nimport "react";\n',
	// JSX は app と ui に置ける。
	"src/app/view.tsx": 'import "react";\nimport "./to.ts";\n',
	"src/ui/view.tsx": 'import "react";\nimport "./to.ts";\n',
	"src/ui/view.test.tsx": 'import "vitest";\nimport "./view.tsx";\n',
};

const matrixReports: Record<string, Report> = {};
let examples: Report;
let valid: Report;
let exitCodes: { valid: number | null; violating: number | null };
let documentedIds: string[];

beforeAll(async () => {
	const exitCode = async (files: Files) =>
		(await runCruiser(await createProject(files), "err")).exitCode;
	const [architecture, validExit, violatingExit] = await Promise.all([
		readFile(repositoryPath("./ARCHITECTURE.md"), "utf8"),
		exitCode(VALID_PROJECT),
		exitCode(examplesProject()),
		cruise(examplesProject()).then((report) => {
			examples = report;
		}),
		cruise(VALID_PROJECT).then((report) => {
			valid = report;
		}),
		...MATRICES.map(async ({ label, rows, syntax }) => {
			matrixReports[label] = await cruise(matrixProject(rows, syntax));
		}),
	]);
	exitCodes = { valid: validExit, violating: violatingExit };
	documentedIds = [
		...new Set(
			[...architecture.matchAll(/^\| `(B-\d\d)` \|/gm)].map(
				([, id = ""]) => id,
			),
		),
	].sort();
}, 60_000);

afterAll(() =>
	Promise.all(
		temporaryDirectories.map((path) =>
			rm(path, { recursive: true, force: true }),
		),
	),
);

describe("終了コード", () => {
	it("違反があれば非ゼロ、なければゼロになる", () => {
		expect(valid.allViolations).toEqual([]);
		expect(exitCodes.valid).toBe(0);
		expect(exitCodes.violating).not.toBe(0);
	});
});

describe("規則一覧（ARCHITECTURE.md 3.4）", () => {
	it("すべての ID が設定にあり、違反例で検証されている", () => {
		expect(documentedIds).toHaveLength(31);
		expect(ruleIds(valid.ruleNames).sort()).toEqual(documentedIds);
		expect(ruleIds(EXAMPLES.map(({ id }) => id)).sort()).toEqual(documentedIds);
	});

	it("発火しない規則がない", () => {
		const fired = [examples, ...Object.values(matrixReports)].flatMap(
			({ firedRules }) => firedRules,
		);
		expect(valid.ruleNames.filter((name) => !fired.includes(name))).toEqual([]);
	});

	it.each(EXAMPLES)("$id: $from → $to を検出する", ({ id, from, to }) => {
		expect(ruleIds(examples.violations(from, to))).toContain(id);
	});

	it("置き場所の違反は、依存の有無によらず検出する", () => {
		expect(examples.allViolations).toEqual(
			expect.arrayContaining([
				"B-03-no-module-in-src-root-importing: src/top-level.ts → src/domain/to.ts",
				"B-03-no-module-in-src-root-imported: src/domain/h.ts → src/to.ts",
				"B-03-no-module-in-src-root-orphan: src/orphan.ts → src/orphan.ts",
				"B-00-ungrouped-module-importing: src/unknown/a.ts → src/domain/to.ts",
				"B-00-ungrouped-module-imported: src/bench/e.ts → src/unknown/to.ts",
				"B-00-ungrouped-module-orphan: src/unknown/orphan.ts → src/unknown/orphan.ts",
				"B-00-jsx-outside-app-and-ui-importing: src/bench/view.tsx → src/domain/to.ts",
				"B-00-jsx-outside-app-and-ui-imported: src/bench/f.ts → src/bench/to.tsx",
				"B-00-jsx-outside-app-and-ui-orphan: src/bench/orphan.tsx → src/bench/orphan.tsx",
				"B-00-javascript-in-src-importing: src/workers/script.worker.js → src/domain/to.ts",
				"B-00-javascript-in-src-imported: src/workers/e.ts → src/workers/to.js",
				"B-00-javascript-in-src-orphan: src/workers/orphan.worker.js → src/workers/orphan.worker.js",
			]),
		);
	});
});

describe.each(MATRICES)(
	"依存マトリクス（ARCHITECTURE.md 3.3）: $label",
	({ label, rows, syntax }) => {
		it.each(rows)("$from", (row) => {
			const { from, allowed, rowId, denied = {}, exceptions = {} } = row;
			for (const to of TARGETS.filter((target) => target !== from)) {
				// 全組み合わせを import すると必ず循環ができるので、B-01 は別に検証する。
				const ids = ruleIds(
					matrixReports[label]?.violations(from, to) ?? [],
				).filter((id) => id !== "B-01");
				const exception = exceptions[to];
				if (
					allowed.includes(to) ||
					(exception === "B-52" && TYPE_ONLY.includes(syntax))
				) {
					expect(ids, to).toEqual([]);
				} else if (exception) {
					expect(ids, to).toEqual([exception]);
				} else {
					const ruleId = denied[to] ?? RESTRICTED_TARGETS[to] ?? rowId;
					expect(ids, to).toEqual(
						expect.arrayContaining(ruleId ? ["B-00", ruleId] : ["B-00"]),
					);
				}
			}
		});
	},
);
