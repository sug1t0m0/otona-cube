import { readFile } from "node:fs/promises";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import {
	INVALID_STATE_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
} from "../../domain/vectors.ts";
import { step5Wasm, step5WasmStateSolver } from "./index.ts";

const { applyMoves } = step5Wasm;
const { prepare, solve, maxDepthLimit } = step5WasmStateSolver;

describe("初期化", () => {
	/** 初期化の状態を持ち越さないよう、毎回新しいモジュールとして読み込む。 */
	const loadAdapter = () => {
		vi.resetModules();
		return import("./index.ts");
	};
	type Adapter = Awaited<ReturnType<typeof loadAdapter>>;

	const readWasm = () =>
		readFile(new URL("./pkg/solver_wasm_bg.wasm", import.meta.url));

	/** ブラウザの fetch の代わりに .wasm を返し、取得とインスタンス化の回数を数える。 */
	const observe = async () => {
		const bytes = await readWasm();
		const fetchWasm = vi.fn(
			async () =>
				new Response(bytes, {
					headers: { "Content-Type": "application/wasm" },
				}),
		);
		vi.stubGlobal("fetch", fetchWasm);
		const instantiate = vi.spyOn(WebAssembly, "instantiate");
		const streaming = vi.spyOn(WebAssembly, "instantiateStreaming");
		return () => ({
			fetched: fetchWasm.mock.calls.length,
			instantiated: instantiate.mock.calls.length + streaming.mock.calls.length,
		});
	};

	/** どちらの契約の操作も、同じ Wasm を通して使えることを確かめる。 */
	const expectWorking = (adapter: Adapter) => {
		const facelets = adapter.step5Wasm.applyMoves(Uint8Array.of(0), 1);
		expect(adapter.step5WasmStateSolver.solve(facelets, 1)).toEqual({
			kind: "solved",
			solution: Uint8Array.of(2),
		});
	};

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it("初期化の前の解法の呼び出しは失敗し、Wasm を読み込まない", async () => {
		const effects = await observe();
		const { step5WasmStateSolver: solver } = await loadAdapter();
		expect(() => solver.solve(SOLVED_FACELETS, 0)).toThrow();
		expect(effects()).toEqual({ fetched: 0, instantiated: 0 });
	});

	it.each<[string, number, (adapter: Adapter) => Promise<void>]>([
		[
			"解法の契約の準備",
			1,
			(adapter) => adapter.step5WasmStateSolver.prepare(),
		],
		["共通入出力契約の準備", 1, (adapter) => adapter.step5Wasm.prepare()],
		[
			"供給元を渡した初期化",
			0,
			async (adapter) => adapter.initialize(await readWasm()),
		],
	])(
		"%sが済めば、どちらの契約も使え、初期化し直さない",
		async (_, fetched, first) => {
			const effects = await observe();
			const adapter = await loadAdapter();
			await first(adapter);
			expectWorking(adapter);
			await adapter.step5WasmStateSolver.prepare();
			await adapter.step5Wasm.prepare();
			await adapter.initialize();
			expectWorking(adapter);
			expect(effects()).toEqual({ fetched, instantiated: 1 });
		},
	);

	it("2 つの契約の準備を同時に呼んでも、1 回だけ初期化し、どちらも完了を待つ", async () => {
		const effects = await observe();
		const adapter = await loadAdapter();
		const calls = [
			adapter.step5Wasm.prepare(),
			adapter.step5WasmStateSolver.prepare(),
		];
		await calls.at(-1);
		expectWorking(adapter);
		await Promise.all(calls);
		expect(effects()).toEqual({ fetched: 1, instantiated: 1 });
	});
});

// ここから下は、テストの共通の準備（vitest.setup.ts）が初期化したモジュールを使う。
beforeAll(() => prepare());

it("ID は step のソルバー ID と同じで、手数上限は最大 8、既定は 7", () => {
	expect(step5WasmStateSolver).toMatchObject({
		id: "step5-wasm",
		maxDepthLimit: 8,
		defaultMaxDepth: 7,
	});
});

describe("解法", () => {
	it.each(SEARCH_VECTORS)(
		"「$scramble」を適用した状態を上限 $maxDepth で解くと、期待する解の有無と解になる",
		({ moves, maxDepth, expected }) => {
			expect(solve(applyMoves(moves, 1), maxDepth)).toEqual(
				expected.found
					? { kind: "solved", solution: expected.solution }
					: { kind: "not-found" },
			);
		},
	);

	it("完成状態の解は、手数上限によらず 0 手", () => {
		const solved = { kind: "solved", solution: new Uint8Array(0) };
		expect(solve(SOLVED_FACELETS, 0)).toEqual(solved);
		expect(solve(SOLVED_FACELETS, maxDepthLimit)).toEqual(solved);
	});

	it("手数上限が最短解より大きくても、最短解を返す", () => {
		// U2 D2 R2 の状態には、3 手の解 R2 U2 D2 のほかに、5 手の解もある。
		expect(solve(applyMoves(Uint8Array.of(1, 10, 4), 1), 5)).toEqual({
			kind: "solved",
			solution: Uint8Array.of(4, 1, 10),
		});
	});
});

describe("入力の正当性", () => {
	it.each(ROTATION_VECTORS)(
		"「$scramble」を適用した状態は、不正と判定しない",
		({ moves, facelets }) => {
			expect(solve(facelets, 0)).toEqual(
				moves.length === 0
					? { kind: "solved", solution: new Uint8Array(0) }
					: { kind: "not-found" },
			);
		},
	);

	it.each(INVALID_STATE_VECTORS)(
		"「$description」は、不正と判定する",
		({ facelets }) => {
			expect(solve(facelets, 3)).toEqual({ kind: "invalid-input" });
		},
	);
});

describe("境界での型の変換", () => {
	it.each([2 ** 32, -1, 0.5, Number.NaN])(
		"手数上限 %d は、u32 で表せないので例外にする",
		(maxDepth) => {
			expect(() => solve(SOLVED_FACELETS, maxDepth)).toThrow(RangeError);
		},
	);

	it("線形メモリが伸びても、先に受け取った解は変わらない", () => {
		const result = solve(applyMoves(Uint8Array.of(6, 3, 0), 1), 3);
		// 100 万バイトの列を渡すと、それを置くために線形メモリが伸びる。
		expect(applyMoves(new Uint8Array(1_000_000), 1)).toBe(SOLVED_FACELETS);
		expect(result).toEqual({
			kind: "solved",
			solution: Uint8Array.of(2, 5, 8),
		});
	});
});

describe("契約の規則", () => {
	it("解は呼び出しごとに新しい配列で、同じ入力には同じ結果を返す", () => {
		const facelets = applyMoves(Uint8Array.of(6, 3, 0), 1);
		const solutions = [solve(facelets, 3), solve(facelets, 3)].map((result) =>
			result.kind === "solved" ? result.solution : null,
		);
		expect(solutions).toEqual([Uint8Array.of(2, 5, 8), Uint8Array.of(2, 5, 8)]);
		expect(solutions[1]?.buffer).not.toBe(solutions[0]?.buffer);
	});

	it("呼び出しの間で状態を持ち越さない", () => {
		solve(applyMoves(Uint8Array.of(0, 3), 1), 2);
		solve(applyMoves(Uint8Array.of(0, 3), 1), 1);
		expect(solve(applyMoves(Uint8Array.of(6), 1), 1)).toEqual({
			kind: "solved",
			solution: Uint8Array.of(8),
		});
	});
});
