import { describe, expect, it, vi } from "vitest";
import type {
	NegativeControlSolver,
	TargetSolver,
} from "../domain/contract.ts";
import { toFaceletString } from "../domain/facelet.ts";
import { SEARCH_VECTORS, SOLVED_WORDS } from "../domain/vectors.ts";
import { createStandIn } from "./stand-in.ts";
import { verifySolvers } from "./verify.ts";

const OTHER_FACELETS = toFaceletString("URFDLB".repeat(9));
const standIn = createStandIn();
const { applyMovesToWords = () => SOLVED_WORDS } = standIn;

/** 代役の一部を、誤った実装に差し替えたソルバー。 */
const broken = (overrides: Partial<TargetSolver>): TargetSolver => ({
	...standIn,
	id: "broken",
	...overrides,
});

describe("問題のないソルバー", () => {
	it("ソルバーがなければ、問題もない", async () => {
		expect(await verifySolvers([])).toEqual([]);
	});

	it("代役は、単独でも 2 つ並べても問題がない", async () => {
		expect(await verifySolvers([standIn])).toEqual([]);
		expect(
			await verifySolvers([standIn, { ...standIn, id: "another" }]),
		).toEqual([]);
	});

	it("拡張操作を持たないソルバーは、2 ワードを比べない", async () => {
		const { applyMovesToWords: _, ...withoutWords } = standIn;
		expect(
			await verifySolvers([standIn, { ...withoutWords, id: "without-words" }]),
		).toEqual([]);
	});
});

describe("検証の範囲", () => {
	it("準備を終えてから、定めた入力をすべて試す", async () => {
		const prepare = vi.fn(standIn.prepare);
		const applyMoves = vi.fn(standIn.applyMoves);
		const words = vi.fn(applyMovesToWords);
		const solveIddfs = vi.fn(standIn.solveIddfs);
		await verifySolvers([
			broken({ prepare, applyMoves, applyMovesToWords: words, solveIddfs }),
		]);
		expect(prepare).toHaveBeenCalledBefore(applyMoves);
		// テストベクタ 10、完成状態に戻る列 32、種目 A の列 1、検証用の列 256。
		expect(words).toHaveBeenCalledTimes(10 + 32 + 1 + 256);
		// 連続回転は、解が見つかる 9 行の妥当性の確認でも呼ぶ。
		expect(applyMoves).toHaveBeenCalledTimes(10 + 32 + 1 + 256 + 9);
		expect(solveIddfs).toHaveBeenCalledTimes(11);
	});

	it("負の対照は対象にしない", async () => {
		const control: NegativeControlSolver = {
			id: "control",
			role: "negative-control",
			prepare: () => Promise.resolve(),
			applyMoves: vi.fn(() => OTHER_FACELETS),
		};
		expect(await verifySolvers([standIn, control])).toEqual([]);
		expect(control.applyMoves).not.toHaveBeenCalled();
	});
});

describe("連続回転の誤り", () => {
	it("期待値のある 43 本すべてで、フェイスレット文字列の誤りを見つける", async () => {
		const findings = await verifySolvers([
			broken({ applyMoves: () => OTHER_FACELETS }),
		]);
		expect(
			findings.filter((text) => text.includes("期待値と不一致（facelets）")),
		).toHaveLength(10 + 32 + 1);
		expect(findings).toContain(
			"種目 A の列 × 1: broken: 期待値と不一致（facelets）",
		);
	});

	it("反復回数を無視する実装を見つける", async () => {
		const findings = await verifySolvers([
			broken({ applyMoves: (moves) => standIn.applyMoves(moves, 1) }),
		]);
		// 代役は、これらの列を 1 回だけ適用した結果を表に持っている。
		expect(findings).toEqual(
			["U」× 4", "R」× 4", "F」× 4", "D」× 4", "L」× 4", "B」× 4"]
				.concat("R U R' U'」× 6")
				.map(
					(input) => `連続回転「${input}: broken: 期待値と不一致（facelets）`,
				),
		);
	});

	it("2 ワードの誤りを、項目ごとに見つける", async () => {
		const findings = await verifySolvers([
			broken({
				applyMovesToWords: (moves, iterations) => ({
					...applyMovesToWords(moves, iterations),
					edges: 1n,
				}),
			}),
		]);
		expect(findings).toHaveLength(10 + 32 + 1);
		expect(
			findings.every((text) => text.endsWith("期待値と不一致（edges）")),
		).toBe(true);
	});

	it("期待値のない検証用の列での誤りは、相互一致で見つける", async () => {
		const solver = broken({
			applyMoves: (moves, iterations) =>
				moves.length === 200
					? OTHER_FACELETS
					: standIn.applyMoves(moves, iterations),
		});
		expect(await verifySolvers([standIn, solver])).toEqual([
			"検証用の列 200: 相互一致が不一致（stand-in ≠ broken）",
		]);
		// 比べる相手がなければ見つからない。
		expect(await verifySolvers([solver])).toEqual([]);
	});

	it("期待値のない検証用の列での 2 ワードの誤りは、ビット単位比較で見つける", async () => {
		const solver = broken({
			applyMovesToWords: (moves, iterations) =>
				moves.length === 255
					? { corners: 1n, edges: 1n }
					: applyMovesToWords(moves, iterations),
		});
		expect(
			await verifySolvers([standIn, solver, { ...standIn, id: "another" }]),
		).toEqual([
			"検証用の列 255: ビット単位比較が不一致（stand-in = another ≠ broken）",
		]);
	});
});

describe("IDDFS の誤り", () => {
	it("11 行すべてで、訪問ノード数の誤りを見つける", async () => {
		const findings = await verifySolvers([
			broken({
				solveIddfs: (scramble, maxDepth) => ({
					...standIn.solveIddfs(scramble, maxDepth),
					visitedNodes: 0,
				}),
			}),
		]);
		expect(findings).toEqual(
			SEARCH_VECTORS.map(
				({ scramble, maxDepth }) =>
					`IDDFS「${scramble}」上限 ${maxDepth}: broken: 期待値と不一致（visitedNodes）`,
			),
		);
	});

	it("期待値、解の妥当性、相互一致のそれぞれで見つける", async () => {
		const solver = broken({
			// U のときだけ、Move ID でない値を解として返す。
			solveIddfs: (scramble, maxDepth) =>
				scramble.length === 1 && scramble[0] === 0
					? { found: true, solution: Uint8Array.of(18), visitedNodes: 5 }
					: standIn.solveIddfs(scramble, maxDepth),
		});
		expect(await verifySolvers([standIn, solver])).toEqual([
			"IDDFS「U」上限 1: broken: 期待値と不一致（solution）",
			"IDDFS「U」上限 1: broken: 解が妥当でない",
			"IDDFS「U」上限 1: 相互一致が不一致（stand-in ≠ broken）",
		]);
	});
});
