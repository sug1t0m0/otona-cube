// 依存境界の規則。規範は ARCHITECTURE.md の 3.3（マトリクス）と 3.4（規則一覧）である。
// 規則名の先頭に B-xx を付け、違反の出力から 3.4 の表を引けるようにする。

/** @typedef {import("dependency-cruiser").IRegularForbiddenRuleType} Rule */
/** @typedef {{ path?: string, pathNot?: string[] }} From */

const TEST_FILE = "\\.test\\.tsx?$";
const NON_TEST_FILE = "^(?!.*\\.test\\.tsx?$)";

const DOMAIN = "^src/domain/";
const DOMAIN_SHARED = "^src/domain/(?!cube-input/)";
const CUBE_INPUT = "^src/domain/cube-input/";
const SOLVERS_INDEX = "^src/solvers/index\\.ts$";
const STEP = "^src/solvers/(step[^/]+)/";
const STEP_ENTRY = "^src/solvers/step[^/]+/index\\.ts$";
const OWN_STEP = "^src/solvers/$1/";
// Wasm の生成物。pkg/ は計測用、pkg-kociemba/ は解法用のバイナリを持つ。
const WASM_PKG = "^src/solvers/step5-wasm/pkg(-kociemba)?/";
// TypeScript の 2-phase 解法のうち、step によらない部分。
const KOCIEMBA = "^src/solvers/kociemba/";
const BENCH = "^src/bench/";
const WORKERS = "^src/workers/";
// 直下は計測用（Benchmark Lab）、solver-scanner/ は解法用（3D Solver & Scanner）である。
const WORKERS_BENCH = "^src/workers/[^/]+$";
const WORKERS_BENCH_PUBLIC = "^src/workers/(protocol|client)\\.ts$";
const WORKERS_SOLVER_SCANNER = "^src/workers/solver-scanner/";
const WORKERS_SOLVER_SCANNER_PUBLIC =
	"^src/workers/solver-scanner/(protocol|client)\\.ts$";
const WORKERS_PUBLIC = [WORKERS_BENCH_PUBLIC, WORKERS_SOLVER_SCANNER_PUBLIC];
const RENDERER = "^src/renderer/";
const VISION = "^src/vision/";
const COMPUTE_AND_VISION = "^src/(domain|solvers|bench|workers|vision)/";
const UI = "^src/ui/";
const UI_SHARED = "^src/ui/(?!(benchmark-lab|solver-scanner)/)";
const UI_BENCHMARK_LAB = "^src/ui/benchmark-lab/";
const UI_SOLVER_SCANNER = "^src/ui/solver-scanner/";
const APP = "^src/app/";
const BENCHMARK_LAB = "^src/app/benchmark-lab/";
const SOLVER_SCANNER = "^src/app/solver-scanner/";

// テストは、テスト対象のモジュールと同じ行の規則に従う（ARCHITECTURE.md 3.6）。
const FROM_SOLVERS_INDEX = "^src/solvers/index(\\.test)?\\.ts$";
const FROM_WORKERS_BENCH_PUBLIC =
	"^src/workers/(protocol|client)(\\.test)?\\.ts$";
const FROM_WORKERS_SOLVER_SCANNER_PUBLIC =
	"^src/workers/solver-scanner/(protocol|client)(\\.test)?\\.ts$";
const FROM_WORKERS_PUBLIC = [
	FROM_WORKERS_BENCH_PUBLIC,
	FROM_WORKERS_SOLVER_SCANNER_PUBLIC,
];

const NPM = "(^|/)node_modules/";
const THREE = "(^|/)node_modules/(@types/)?three/";
const REACT = "(^|/)node_modules/(@types/)?react(-dom)?/";
const VITEST = "(^|/)node_modules/vitest/";
const TEST_PACKAGES = "(^|/)node_modules/(vitest|@vitest/[^/]+)/";
const NPM_EXCEPT_THREE = "(^|/)node_modules/(?!\\.pnpm/|(@types/)?three/)";

/**
 * 禁止規則を 1 つ作る。
 *
 * @param {string} name
 * @param {Rule["from"]} from
 * @param {Rule["to"]} to
 * @returns {Rule}
 */
const forbid = (name, from, to) => ({ name, severity: "error", from, to });

/**
 * `from` が import できる対象を `allowed` だけに限る。
 * テストファイルには、vitest と Node.js 組み込みモジュールも許可する。
 *
 * @param {string} name
 * @param {From} from
 * @param {string[]} allowed
 * @returns {Rule[]}
 */
const allowOnly = (name, { path, pathNot = [] }, allowed) => [
	forbid(
		name,
		{ path, pathNot: [...pathNot, TEST_FILE] },
		{ pathNot: allowed },
	),
	forbid(
		`${name}-in-test`,
		{ path, pathNot: [...pathNot, NON_TEST_FILE] },
		{ pathNot: [...allowed, VITEST], dependencyTypesNot: ["core"] },
	),
];

/**
 * 指定した場所にモジュールを置くことを禁止する。
 * 依存を持つもの、参照されるもの、孤立したものの 3 つで、すべての場合を検出する。
 *
 * @param {string} name
 * @param {From} location
 * @returns {Rule[]}
 */
const forbidLocation = (name, location) => [
	forbid(`${name}-importing`, location, {}),
	forbid(`${name}-imported`, {}, location),
	forbid(`${name}-orphan`, { ...location, orphan: true }, {}),
];

/**
 * 依存マトリクス（ARCHITECTURE.md 3.3）。1 要素が 1 行に対応する。
 *
 * @type {{ row: string, from: From, allowed: string[] }[]}
 */
const MATRIX = [
	{
		row: "domain-shared",
		from: { path: DOMAIN_SHARED },
		allowed: [DOMAIN_SHARED],
	},
	{
		row: "cube-input",
		from: { path: CUBE_INPUT },
		allowed: [DOMAIN_SHARED, CUBE_INPUT],
	},
	{ row: "step", from: { path: STEP }, allowed: [DOMAIN_SHARED, OWN_STEP] },
	{
		row: "kociemba",
		from: { path: KOCIEMBA },
		allowed: [DOMAIN_SHARED, KOCIEMBA],
	},
	{
		row: "solvers-index",
		from: { path: FROM_SOLVERS_INDEX },
		allowed: [DOMAIN_SHARED, STEP_ENTRY, KOCIEMBA, SOLVERS_INDEX],
	},
	{
		row: "bench",
		from: { path: BENCH },
		allowed: [DOMAIN_SHARED, SOLVERS_INDEX, STEP_ENTRY, BENCH],
	},
	{
		row: "workers-bench-internal",
		from: { path: WORKERS_BENCH, pathNot: [FROM_WORKERS_BENCH_PUBLIC] },
		allowed: [
			DOMAIN_SHARED,
			SOLVERS_INDEX,
			STEP_ENTRY,
			BENCH,
			"^src/workers/(?!client\\.ts$)[^/]+$",
		],
	},
	{
		// bench は型のみ許可する。その制限は B-52 が担う。
		row: "workers-bench-public",
		from: { path: FROM_WORKERS_BENCH_PUBLIC },
		allowed: [DOMAIN_SHARED, BENCH, WORKERS_BENCH_PUBLIC],
	},
	{
		row: "workers-solver-scanner-internal",
		from: {
			path: WORKERS_SOLVER_SCANNER,
			pathNot: [FROM_WORKERS_SOLVER_SCANNER_PUBLIC],
		},
		allowed: [
			DOMAIN_SHARED,
			SOLVERS_INDEX,
			STEP_ENTRY,
			"^src/workers/solver-scanner/(?!client\\.ts$)",
		],
	},
	{
		row: "workers-solver-scanner-public",
		from: { path: FROM_WORKERS_SOLVER_SCANNER_PUBLIC },
		allowed: [DOMAIN_SHARED, WORKERS_SOLVER_SCANNER_PUBLIC],
	},
	{
		row: "renderer",
		from: { path: RENDERER },
		allowed: [DOMAIN_SHARED, RENDERER, THREE],
	},
	{ row: "vision", from: { path: VISION }, allowed: [DOMAIN_SHARED, VISION] },
	{
		row: "ui-shared",
		from: { path: UI_SHARED },
		allowed: [DOMAIN_SHARED, UI_SHARED, REACT],
	},
	{
		row: "ui-benchmark-lab",
		from: { path: UI_BENCHMARK_LAB },
		allowed: [DOMAIN_SHARED, UI_SHARED, UI_BENCHMARK_LAB, REACT],
	},
	{
		row: "ui-solver-scanner",
		from: { path: UI_SOLVER_SCANNER },
		allowed: [DOMAIN_SHARED, CUBE_INPUT, UI_SHARED, UI_SOLVER_SCANNER, REACT],
	},
	{
		row: "app-shared",
		from: { path: APP, pathNot: [BENCHMARK_LAB, SOLVER_SCANNER] },
		allowed: [
			DOMAIN_SHARED,
			WORKERS_BENCH_PUBLIC,
			UI_SHARED,
			APP,
			NPM_EXCEPT_THREE,
		],
	},
	{
		row: "benchmark-lab",
		from: { path: BENCHMARK_LAB },
		allowed: [
			DOMAIN_SHARED,
			WORKERS_BENCH_PUBLIC,
			UI_SHARED,
			UI_BENCHMARK_LAB,
			"^src/app/(?!solver-scanner/)",
			NPM_EXCEPT_THREE,
		],
	},
	{
		row: "solver-scanner",
		from: { path: SOLVER_SCANNER },
		allowed: [
			DOMAIN_SHARED,
			CUBE_INPUT,
			WORKERS_SOLVER_SCANNER_PUBLIC,
			RENDERER,
			VISION,
			UI_SHARED,
			UI_SOLVER_SCANNER,
			"^src/app/(?!benchmark-lab/)",
			NPM_EXCEPT_THREE,
		],
	},
];

/** @type {Rule[]} */
const forbidden = [
	...MATRIX.flatMap(({ row, from, allowed }) =>
		allowOnly(`B-00-default-deny-${row}`, from, allowed),
	),
	// マトリクスのどのグループにも属さないモジュールと、app と ui の外の JSX（ARCHITECTURE.md 2.2）。
	...forbidLocation("B-00-ungrouped-module", {
		path: "^src/[^/]+/",
		pathNot: MATRIX.map(({ from }) => /** @type {string} */ (from.path)),
	}),
	...forbidLocation("B-00-jsx-outside-app-and-ui", {
		path: "^src/(?!(app|ui)/).*\\.[jt]sx$",
	}),
	// JS は型検査の対象にならず、DOM 非依存（ARCHITECTURE.md 3.2）を保証できない。
	// checkJs で検査しても、`document.x = …` が宣言とみなされて素通りする。
	...forbidLocation("B-00-javascript-in-src", {
		path: "^src/.*\\.[cm]?jsx?$",
		pathNot: [WASM_PKG],
	}),
	forbid(
		"B-00-app-runtime-dependencies-only",
		{ path: APP, pathNot: [TEST_FILE] },
		{ path: NPM, dependencyTypesNot: ["npm"] },
	),
	forbid(
		"B-00-app-runtime-dependencies-only-in-test",
		{ path: APP, pathNot: [NON_TEST_FILE] },
		{ path: NPM, pathNot: [VITEST], dependencyTypesNot: ["npm"] },
	),

	forbid("B-01-no-circular", {}, { circular: true }),

	forbid("B-02-no-unresolvable", {}, { couldNotResolve: true }),
	forbid(
		"B-02-no-undeclared-package",
		{},
		{ dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
	),

	forbid(
		"B-03-no-import-outside-src",
		{ path: "^src/" },
		{
			pathNot: ["^src/", NPM],
			dependencyTypesNot: ["core"],
			couldNotResolve: false,
		},
	),
	...forbidLocation("B-03-no-module-in-src-root", { path: "^src/[^/]+$" }),

	// 以下の規則で DOMAIN を許可していても、cube-input/ への依存は B-12 と B-13 が別に禁止する。
	...allowOnly("B-10-domain-is-self-contained", { path: DOMAIN }, [DOMAIN]),

	forbid(
		"B-11-no-external-package",
		{ path: COMPUTE_AND_VISION, pathNot: [TEST_FILE] },
		{ path: NPM },
	),
	forbid(
		"B-11-no-external-package-in-test",
		{ path: COMPUTE_AND_VISION, pathNot: [NON_TEST_FILE] },
		{ path: NPM, pathNot: [VITEST] },
	),
	forbid(
		"B-11-no-node-builtin",
		{ path: COMPUTE_AND_VISION, pathNot: [TEST_FILE] },
		{ dependencyTypes: ["core"] },
	),
	forbid(
		"B-12-domain-shared-not-to-cube-input",
		{ path: DOMAIN_SHARED },
		{ path: CUBE_INPUT },
	),
	forbid(
		"B-13-cube-input-only-from-solver-scanner",
		{ pathNot: [CUBE_INPUT, UI_SOLVER_SCANNER, SOLVER_SCANNER] },
		{ path: CUBE_INPUT },
	),

	forbid(
		"B-20-no-cross-step",
		{ path: STEP },
		{ path: "^src/solvers/step[^/]+/", pathNot: [OWN_STEP] },
	),
	...allowOnly("B-21-step-imports-domain-only", { path: STEP }, [
		DOMAIN,
		OWN_STEP,
	]),
	forbid(
		"B-22-no-deep-import-into-solvers",
		{ pathNot: ["^src/solvers/"] },
		{ path: "^src/solvers/", pathNot: [SOLVERS_INDEX, STEP_ENTRY] },
	),
	...allowOnly("B-23-kociemba-imports-domain-shared-only", { path: KOCIEMBA }, [
		DOMAIN_SHARED,
		KOCIEMBA,
	]),
	forbid(
		"B-23-kociemba-only-from-solvers-index",
		{ pathNot: [KOCIEMBA, FROM_SOLVERS_INDEX] },
		{ path: KOCIEMBA },
	),
	forbid(
		"B-30-wasm-pkg-is-private",
		{ pathNot: ["^src/solvers/step5-wasm/"] },
		{ path: WASM_PKG },
	),

	...allowOnly("B-40-bench-imports-solver-entries-only", { path: BENCH }, [
		DOMAIN,
		SOLVERS_INDEX,
		STEP_ENTRY,
		BENCH,
	]),

	forbid("B-50-no-worker-entry-import", {}, { path: "\\.worker\\.ts$" }),
	forbid(
		"B-51-workers-public-surface-only",
		{ pathNot: [WORKERS] },
		{ path: WORKERS, pathNot: WORKERS_PUBLIC },
	),
	forbid(
		"B-52-workers-public-not-to-internal",
		{ path: FROM_WORKERS_PUBLIC },
		{ path: WORKERS, pathNot: WORKERS_PUBLIC },
	),
	forbid(
		"B-52-workers-public-not-to-solvers",
		{ path: FROM_WORKERS_PUBLIC },
		{ path: "^src/solvers/" },
	),
	forbid(
		"B-52-workers-bench-public-to-bench-type-only",
		{ path: FROM_WORKERS_BENCH_PUBLIC },
		{ path: BENCH, dependencyTypesNot: ["type-only"] },
	),
	forbid(
		"B-52-workers-solver-scanner-public-not-to-bench",
		{ path: FROM_WORKERS_SOLVER_SCANNER_PUBLIC },
		{ path: BENCH },
	),
	forbid(
		"B-53-workers-not-to-ui-layer",
		{ path: WORKERS },
		{ path: "^src/(renderer|vision|ui|app)/" },
	),
	forbid(
		"B-54-workers-bench-not-to-solver-scanner",
		{ path: WORKERS_BENCH },
		{ path: WORKERS_SOLVER_SCANNER },
	),
	forbid(
		"B-54-workers-solver-scanner-not-to-workers-bench",
		{ path: WORKERS_SOLVER_SCANNER },
		{ path: WORKERS_BENCH },
	),
	forbid(
		"B-54-workers-solver-scanner-not-to-bench",
		{ path: WORKERS_SOLVER_SCANNER },
		{ path: BENCH },
	),

	forbid(
		"B-60-three-only-in-renderer",
		{ pathNot: [RENDERER] },
		{ path: THREE },
	),
	...allowOnly(
		"B-60-renderer-imports-domain-and-three-only",
		{ path: RENDERER },
		[DOMAIN, RENDERER, THREE],
	),
	...allowOnly("B-61-vision-imports-domain-only", { path: VISION }, [
		DOMAIN,
		VISION,
	]),

	forbid(
		"B-70-react-only-in-ui-and-app",
		{ pathNot: [UI, APP] },
		{ path: REACT },
	),
	forbid(
		"B-71-app-not-to-compute",
		{ path: APP },
		{ path: "^src/(solvers|bench)/" },
	),
	forbid(
		"B-71-app-not-to-workers-internal",
		{ path: APP },
		{ path: WORKERS, pathNot: WORKERS_PUBLIC },
	),
	forbid("B-72-app-is-top-level", { pathNot: [APP] }, { path: APP }),
	forbid(
		"B-73-renderer-only-from-solver-scanner",
		{ pathNot: [SOLVER_SCANNER, RENDERER] },
		{ path: RENDERER },
	),
	forbid(
		"B-73-vision-only-from-solver-scanner",
		{ pathNot: [SOLVER_SCANNER, VISION] },
		{ path: VISION },
	),
	forbid(
		"B-74-no-cross-view",
		{ path: "^src/app/(benchmark-lab|solver-scanner)/" },
		{
			path: "^src/app/(benchmark-lab|solver-scanner)/",
			pathNot: ["^src/app/$1/"],
		},
	),
	...allowOnly("B-75-ui-imports-domain-and-react-only", { path: UI }, [
		DOMAIN,
		UI,
		REACT,
	]),
	forbid("B-76-ui-only-from-ui-and-app", { pathNot: [UI, APP] }, { path: UI }),
	forbid(
		"B-77-ui-benchmark-lab-only-from-same-view",
		{ pathNot: [UI_BENCHMARK_LAB, BENCHMARK_LAB] },
		{ path: UI_BENCHMARK_LAB },
	),
	forbid(
		"B-77-ui-solver-scanner-only-from-same-view",
		{ pathNot: [UI_SOLVER_SCANNER, SOLVER_SCANNER] },
		{ path: UI_SOLVER_SCANNER },
	),
	forbid(
		"B-78-solver-scanner-not-to-workers-bench-public",
		{ path: SOLVER_SCANNER },
		{ path: WORKERS_BENCH_PUBLIC },
	),
	forbid(
		"B-78-workers-solver-scanner-public-only-from-solver-scanner",
		{ pathNot: [WORKERS, SOLVER_SCANNER] },
		{ path: WORKERS_SOLVER_SCANNER_PUBLIC },
	),

	forbid(
		"B-80-no-test-file-import",
		{ pathNot: [TEST_FILE] },
		{ path: TEST_FILE },
	),
	forbid(
		"B-80-no-test-package-import",
		{ pathNot: [TEST_FILE] },
		{ path: TEST_PACKAGES },
	),
];

/** @type {import("dependency-cruiser").IConfiguration} */
export default {
	forbidden,
	options: {
		// 型のみの import も依存として数える。
		tsPreCompilationDeps: true,
		// 参照先としては認識するが、内部はたどらない。
		doNotFollow: { path: [NPM, WASM_PKG] },
		enhancedResolveOptions: {
			exportsFields: ["exports"],
			conditionNames: ["import", "require", "node", "default", "types"],
		},
	},
};
