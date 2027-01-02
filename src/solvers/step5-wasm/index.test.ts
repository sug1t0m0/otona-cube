import { readFile } from "node:fs/promises";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type { MoveId } from "../../domain/move.ts";
import { FACES, moveOf } from "../../domain/move.ts";
import {
	IDENTITY_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
	SOLVED_WORDS,
} from "../../domain/vectors.ts";
import { step5Wasm } from "./index.ts";

const { applyMoves, applyMovesToWords, solveIddfs } = step5Wasm;

const readWasm = () =>
	readFile(new URL("./pkg/solver_wasm_bg.wasm", import.meta.url));

const rotate = (...moves: readonly MoveId[]) => {
	const sequence = Uint8Array.from(moves);
	return {
		facelets: applyMoves(sequence, 1),
		words: applyMovesToWords?.(sequence, 1),
	};
};

describe("初期化", () => {
	/** 初期化の状態を持ち越さないよう、毎回新しいモジュールとして読み込む。 */
	const loadAdapter = () => {
		vi.resetModules();
		return import("./index.ts");
	};
	type Adapter = Awaited<ReturnType<typeof loadAdapter>>;

	/** 3 つの操作が、Wasm を通して正しい値を返すことを、小さな入力で確かめる。 */
	const expectWorking = ({ step5Wasm: solver }: Adapter) => {
		const scramble = Uint8Array.of(0);
		expect(solver.applyMoves(scramble, 4)).toBe(SOLVED_FACELETS);
		expect(solver.applyMovesToWords?.(scramble, 4)).toEqual(SOLVED_WORDS);
		expect(solver.solveIddfs(scramble, 1)).toEqual({
			found: true,
			solution: Uint8Array.of(2),
			visitedNodes: 5,
		});
	};

	/** ブラウザの fetch の代わりに、.wasm を返す。生成グルーの既定の解決を、Node.js で動かすために使う。 */
	const serveWasm = async () => {
		const bytes = await readWasm();
		const fetchWasm = vi.fn(
			async (_source: unknown) =>
				new Response(bytes, {
					headers: { "Content-Type": "application/wasm" },
				}),
		);
		vi.stubGlobal("fetch", fetchWasm);
		return fetchWasm;
	};

	/** 初期化の副作用を記録する。返す関数は、それまでの警告と、.wasm の取得とインスタンス化の回数を返す。 */
	const observe = async () => {
		const fetchWasm = await serveWasm();
		const warn = vi.spyOn(console, "warn");
		const instantiate = vi.spyOn(WebAssembly, "instantiate");
		const streaming = vi.spyOn(WebAssembly, "instantiateStreaming");
		return () => ({
			warnings: warn.mock.calls,
			fetched: fetchWasm.mock.calls.map(([source]) => String(source)),
			instantiated: instantiate.mock.calls.length + streaming.mock.calls.length,
		});
	};

	const WASM_URL = new URL("https://example.com/solver.wasm");

	/** 読み込めば必ず失敗するバイト列。 */
	const BROKEN_WASM = new Uint8Array(0);

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it("公開するのは、2 つの契約の値と初期化関数だけである", async () => {
		expect(Object.keys(await loadAdapter()).sort()).toEqual([
			"initialize",
			"step5Wasm",
			"step5WasmStateSolver",
		]);
	});

	it("モジュールの評価だけでは Wasm を読み込まず、どの操作も失敗する", async () => {
		const effects = await observe();
		const { step5Wasm: solver } = await loadAdapter();
		const moves = Uint8Array.of(0);
		expect(() => solver.applyMoves(moves, 1)).toThrow();
		expect(() => solver.applyMovesToWords?.(moves, 1)).toThrow();
		expect(() => solver.solveIddfs(moves, 1)).toThrow();
		expect(effects()).toEqual({ warnings: [], fetched: [], instantiated: 0 });
	});

	it("バイト列で、警告を出さずに初期化できる", async () => {
		const effects = await observe();
		const adapter = await loadAdapter();
		await adapter.initialize(await readWasm());
		expectWorking(adapter);
		expect(effects()).toEqual({ warnings: [], fetched: [], instantiated: 1 });
	});

	it("コンパイル済みモジュールで、警告を出さずに初期化できる", async () => {
		const effects = await observe();
		const adapter = await loadAdapter();
		await adapter.initialize(await WebAssembly.compile(await readWasm()));
		expectWorking(adapter);
		expect(effects()).toEqual({ warnings: [], fetched: [], instantiated: 1 });
	});

	it("URL で、警告を出さずに初期化できる", async () => {
		const effects = await observe();
		const adapter = await loadAdapter();
		await adapter.initialize(WASM_URL);
		expectWorking(adapter);
		expect(effects()).toEqual({
			warnings: [],
			fetched: [WASM_URL.href],
			instantiated: 1,
		});
	});

	it("契約の準備は、供給元を省略した初期化で、警告を出さない", async () => {
		const effects = await observe();
		const adapter = await loadAdapter();
		await adapter.step5Wasm.prepare();
		expectWorking(adapter);
		expect(effects()).toEqual({
			warnings: [],
			fetched: [expect.stringMatching(/\/solver_wasm_bg\.wasm$/)],
			instantiated: 1,
		});
	});

	it("同時に呼んでも、最初の呼び出しの 1 回だけ初期化し、どの呼び出しも完了を待つ", async () => {
		const effects = await observe();
		const adapter = await loadAdapter();
		const calls = [
			adapter.step5Wasm.prepare(),
			adapter.step5Wasm.prepare(),
			adapter.initialize(WASM_URL),
			adapter.initialize(BROKEN_WASM),
		];
		// 最後の呼び出しだけを待っても、初期化は済んでいる。
		await calls.at(-1);
		expectWorking(adapter);
		await Promise.all(calls);
		expect(effects()).toEqual({
			warnings: [],
			fetched: [expect.stringMatching(/\/solver_wasm_bg\.wasm$/)],
			instantiated: 1,
		});
	});

	it("供給元を渡した初期化の途中で契約の準備を呼んでも、取得も初期化もし直さない", async () => {
		const effects = await observe();
		const bytes = await readWasm();
		const adapter = await loadAdapter();
		const calls = [adapter.initialize(bytes), adapter.step5Wasm.prepare()];
		await calls.at(-1);
		expectWorking(adapter);
		await Promise.all(calls);
		expect(effects()).toEqual({ warnings: [], fetched: [], instantiated: 1 });
	});

	it.each<[string, (adapter: Adapter) => Promise<void>]>([
		["契約の準備", ({ step5Wasm: solver }) => solver.prepare()],
		[
			"供給元を渡した初期化",
			async ({ initialize }) => initialize(await readWasm()),
		],
	])("%sが済んだ後は、どちらを呼んでも何もしない", async (_, first) => {
		const adapter = await loadAdapter();
		await serveWasm();
		await first(adapter);
		const effects = await observe();
		await adapter.step5Wasm.prepare();
		await adapter.initialize();
		await adapter.initialize(WASM_URL);
		await adapter.initialize(BROKEN_WASM);
		expect(effects()).toEqual({ warnings: [], fetched: [], instantiated: 0 });
		expectWorking(adapter);
	});
});

// ここから下は、テストの共通の準備（vitest.setup.ts）が初期化したモジュールを使う。
beforeAll(() => step5Wasm.prepare());

it("ディレクトリ名と同じ ID の対象ソルバーで、拡張操作を持つ", () => {
	expect(step5Wasm.id).toBe("step5-wasm");
	expect(step5Wasm.role).toBe("target");
	expect(applyMovesToWords).toBeDefined();
});

describe("連続回転と 64bit × 2 出力", () => {
	it.each(ROTATION_VECTORS)(
		"「$scramble」は、文字列も 2 ワードも期待値と一致する",
		({ moves, iterations, facelets, words }) => {
			expect(applyMoves(moves, iterations)).toBe(facelets);
			expect(applyMovesToWords?.(moves, iterations)).toEqual(words);
		},
	);

	it("完成状態に戻る列は 32 本ある", () => {
		expect(IDENTITY_VECTORS).toHaveLength(32);
	});

	it.each(IDENTITY_VECTORS)(
		"「$scramble」× $iterations は、文字列も 2 ワードも完成状態に戻る",
		({ moves, iterations, facelets, words }) => {
			expect(applyMoves(moves, iterations)).toBe(facelets);
			expect(applyMovesToWords?.(moves, iterations)).toEqual(words);
		},
	);

	it.each(Object.entries(FACES))(
		"%s 面の 180° は 90° を 2 回、反時計回り 90° は 3 回と等しい",
		(_, face) => {
			const quarter = moveOf(face, 1);
			expect(rotate(moveOf(face, 2))).toEqual(rotate(quarter, quarter));
			expect(rotate(moveOf(face, 3))).toEqual(
				rotate(quarter, quarter, quarter),
			);
		},
	);

	it("反復は、列をその回数だけつないだものと等しい", () => {
		const moves = Uint8Array.of(0, 4, 8, 9, 13, 17);
		const joined = Uint8Array.of(...moves, ...moves, ...moves);
		expect(applyMoves(moves, 3)).toBe(applyMoves(joined, 1));
		expect(applyMovesToWords?.(moves, 3)).toEqual(
			applyMovesToWords?.(joined, 1),
		);
	});
});

describe("IDDFS", () => {
	it.each(SEARCH_VECTORS)(
		"「$scramble」上限 $maxDepth は期待値と一致する",
		({ moves, maxDepth, expected }) => {
			expect(solveIddfs(moves, maxDepth)).toEqual(expected);
		},
	);

	it("手数上限が最短解より大きくても、結果は変わらない", () => {
		const scramble = Uint8Array.of(0, 3);
		expect(solveIddfs(scramble, 4)).toEqual(solveIddfs(scramble, 2));
	});
});

describe("境界での型の変換", () => {
	it("反復回数と手数上限は、32bit に収まらなければ例外にする", () => {
		const moves = Uint8Array.of(0);
		expect(() => applyMoves(moves, 2 ** 32)).toThrow(RangeError);
		expect(() => applyMovesToWords?.(moves, 2 ** 32)).toThrow(RangeError);
		expect(() => solveIddfs(moves, 2 ** 32)).toThrow(RangeError);
	});

	it("手数上限は、32bit の最大値でも負の数にならずに渡る", () => {
		expect(solveIddfs(Uint8Array.of(0), 2 ** 32 - 1)).toEqual(
			solveIddfs(Uint8Array.of(0), 1),
		);
	});

	it("線形メモリが伸びても、先に受け取った結果は変わらない", () => {
		const scramble = Uint8Array.of(6, 3, 0);
		const words = applyMovesToWords?.(scramble, 1);
		const result = solveIddfs(scramble, 3);
		// 100 万バイトの列を渡すと、それを置くために線形メモリが伸びる。
		const long = new Uint8Array(1_000_000);
		expect(applyMoves(long, 1)).toBe(SOLVED_FACELETS);
		expect(result.solution).toEqual(Uint8Array.of(2, 5, 8));
		expect(words).toEqual(applyMovesToWords?.(scramble, 1));
	});
});

describe("契約の規則", () => {
	it("入力列を書き換えない", () => {
		const moves = Uint8Array.of(3, 0, 5, 2);
		applyMoves(moves, 2);
		applyMovesToWords?.(moves, 2);
		solveIddfs(moves, 4);
		expect(moves).toEqual(Uint8Array.of(3, 0, 5, 2));
	});

	it("入力列を保持しない。渡した後に書き換えても、次の結果に影響しない", () => {
		const moves = Uint8Array.of(3, 0);
		const facelets = applyMoves(moves, 1);
		const words = applyMovesToWords?.(moves, 1);
		const result = solveIddfs(moves, 2);
		moves.fill(17);
		expect(applyMoves(Uint8Array.of(3, 0), 1)).toBe(facelets);
		expect(applyMovesToWords?.(Uint8Array.of(3, 0), 1)).toEqual(words);
		expect(solveIddfs(Uint8Array.of(3, 0), 2)).toEqual(result);
	});

	it("解は呼び出しごとに新しい配列で、同じ入力には同じ結果を返す", () => {
		const scramble = Uint8Array.of(6, 3, 0);
		const first = solveIddfs(scramble, 3);
		const second = solveIddfs(scramble, 3);
		expect(second).toEqual(first);
		expect(second.solution).not.toBe(first.solution);
		expect(second.solution.buffer).not.toBe(first.solution.buffer);
	});

	it("2 ワードは、手がない列でも、呼び出しごとに新しい値である", () => {
		const first = applyMovesToWords?.(new Uint8Array(0), 1);
		const second = applyMovesToWords?.(new Uint8Array(0), 1);
		expect(second).toEqual(first);
		expect(second).not.toBe(first);
	});

	it("呼び出しの間で状態を持ち越さない", () => {
		applyMoves(Uint8Array.of(0, 3, 6), 5);
		applyMovesToWords?.(Uint8Array.of(0, 3, 6), 5);
		solveIddfs(Uint8Array.of(0, 3), 1);
		expect(applyMoves(new Uint8Array(0), 1)).toBe(SOLVED_FACELETS);
		expect(applyMovesToWords?.(new Uint8Array(0), 1)).toEqual(SOLVED_WORDS);
		expect(solveIddfs(new Uint8Array(0), 0)).toEqual({
			found: true,
			solution: new Uint8Array(0),
			visitedNodes: 1,
		});
	});
});
