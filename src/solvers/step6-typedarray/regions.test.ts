import { describe, expect, it, vi } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";

// 探索で試す手を、先頭の 4 つ（U、U2、U'、R）に絞る。
// 18 手のすべてを試すと、深さ 9 に届くまでに 16 億ノードを超える。絞れば、8 より深い領域まで実際に使える。
// 手の表は 18 手のままなので、スクランブルと連続回転には、どの手も使える。
vi.mock("../../domain/move.ts", async (importOriginal) => ({
	...(await importOriginal<typeof import("../../domain/move.ts")>()),
	MOVE_COUNT: 4,
}));

/** (R' U) を 5 回。戻す手順は (U' R) を 5 回で、絞った手だけで表せる。 */
const DEEP_SCRAMBLE = Uint8Array.of(5, 0, 5, 0, 5, 0, 5, 0, 5, 0);
const DEEP_SOLUTION = Uint8Array.of(2, 3, 2, 3, 2, 3, 2, 3, 2, 3);
/** R' U。戻す手順は U' R。 */
const SHALLOW_SCRAMBLE = Uint8Array.of(5, 0);
const SHALLOW_SOLUTION = Uint8Array.of(2, 3);

/** 加えた領域を持ち越さないよう、毎回新しいモジュールとして読み込む。 */
const load = async () => {
	vi.resetModules();
	const { step6Typedarray } = await import("./index.ts");
	const { ROTATION_REGIONS, SEARCH_REGIONS } = await import("./regions.ts");
	const { SOLVED_STATE } = await import("./state.ts");
	return {
		applyMoves: step6Typedarray.applyMoves,
		solveIddfs: step6Typedarray.solveIddfs,
		solved: SOLVED_STATE,
		searchRegions: SEARCH_REGIONS,
		/** いまある領域のすべて。 */
		allRegions: () => [SOLVED_STATE, ...ROTATION_REGIONS, ...SEARCH_REGIONS],
	};
};

/** 同じ領域が、同じ順に並んでいるか。値ではなく、参照を比べる。 */
const sameRegions = (
	actual: readonly unknown[],
	expected: readonly unknown[],
): boolean =>
	actual.length === expected.length &&
	actual.every((region, i) => region === expected[i]);

describe("評価時に確保する領域", () => {
	it("互いに重ならない 40 バイトの領域が、完成状態 1 本、連続回転用 2 本、探索用 9 本ある", async () => {
		const { allRegions, searchRegions } = await load();
		const regions = allRegions();
		expect(regions).toHaveLength(1 + 2 + 9);
		expect(searchRegions).toHaveLength(9);
		expect(regions.map(({ length }) => length)).toEqual(regions.map(() => 40));
		expect(new Set(regions.map(({ buffer }) => buffer)).size).toBe(12);
	});

	it("手数上限が 8 までなら、どの操作も領域を加えない。完成状態の領域も書き換えない", async () => {
		const { applyMoves, solveIddfs, solved, allRegions } = await load();
		const before = allRegions();
		const solvedBefore = solved.slice();
		applyMoves(Uint8Array.of(0, 3, 6), 5);
		expect(solveIddfs(SHALLOW_SCRAMBLE, 8).solution).toEqual(SHALLOW_SOLUTION);
		expect(solveIddfs(DEEP_SCRAMBLE, 8).found).toBe(false);
		expect(sameRegions(allRegions(), before)).toBe(true);
		expect(solved).toEqual(solvedBefore);
	});

	it("解は、内部の領域を指すビューではない", async () => {
		const { solveIddfs, allRegions } = await load();
		const results = [
			solveIddfs(SHALLOW_SCRAMBLE, 2),
			solveIddfs(SHALLOW_SCRAMBLE, 1),
		];
		expect(results.map(({ found }) => found)).toEqual([true, false]);
		const buffers = new Set(allRegions().map(({ buffer }) => buffer));
		for (const { solution } of results) {
			expect(buffers.has(solution.buffer)).toBe(false);
			// より大きな領域の一部でもない。
			expect(solution.buffer.byteLength).toBe(solution.length);
		}
	});
});

describe("手数上限が 8 を超える探索", () => {
	it("足りない本数だけを加え、以後の呼び出しで使い回す", async () => {
		const { solveIddfs, searchRegions } = await load();
		const initial = [...searchRegions];
		expect(initial).toHaveLength(9);
		solveIddfs(DEEP_SCRAMBLE, 9);
		expect(searchRegions).toHaveLength(10);
		solveIddfs(DEEP_SCRAMBLE, 12);
		const grown = [...searchRegions];
		expect(grown).toHaveLength(13);
		expect(sameRegions(grown.slice(0, 9), initial)).toBe(true);
		expect(grown.map(({ length }) => length)).toEqual(grown.map(() => 40));
		expect(new Set(grown.map(({ buffer }) => buffer)).size).toBe(13);

		for (const maxDepth of [12, 10, 3, 12]) {
			solveIddfs(DEEP_SCRAMBLE, maxDepth);
			expect(sameRegions(searchRegions, grown)).toBe(true);
		}
	});

	it("加えた領域まで届く探索でも正しい解を返し、使い回しても結果は変わらない", async () => {
		const { applyMoves, solveIddfs, solved, searchRegions } = await load();
		const first = solveIddfs(DEEP_SCRAMBLE, 10);
		expect(first.found).toBe(true);
		expect(first.solution).toEqual(DEEP_SOLUTION);
		expect(
			applyMoves(Uint8Array.of(...DEEP_SCRAMBLE, ...DEEP_SOLUTION), 1),
		).toBe(SOLVED_FACELETS);
		// 加えた深さ 10 の領域に、解き終えた完成状態が書かれている。
		expect(searchRegions).toHaveLength(11);
		expect(searchRegions[10]).toEqual(solved);

		// 別の入力と上限で領域の中身を変えてから、もう一度解く。
		expect(solveIddfs(DEEP_SCRAMBLE, 9).found).toBe(false);
		expect(solveIddfs(SHALLOW_SCRAMBLE, 12).solution).toEqual(SHALLOW_SOLUTION);
		expect(solveIddfs(DEEP_SCRAMBLE, 10)).toEqual(first);
		expect(solveIddfs(DEEP_SCRAMBLE, 12)).toEqual(first);
	});
});
