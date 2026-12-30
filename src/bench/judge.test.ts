import { describe, expect, it, vi } from "vitest";
import type { SearchResult, TargetSolver } from "../domain/contract.ts";
import { SOLVED_FACELETS, toFaceletString } from "../domain/facelet.ts";
import { MOVES } from "../domain/move.ts";
import { SOLVED_WORDS } from "../domain/vectors.ts";
import {
	agreementOf,
	canCrossCheckRotation,
	canCrossCheckSearch,
	compareRotation,
	compareSearch,
	crossCheckRotation,
	crossCheckSearch,
	isSolutionValid,
	readComparison,
	sameMoves,
	sameSearchResult,
	sameWords,
} from "./judge.ts";
import type {
	Comparison,
	ExpectationReading,
	NegativeControlRotationReport,
	SearchReport,
	TargetRotationReport,
} from "./report.ts";

const OTHER_FACELETS = toFaceletString("URFDLB".repeat(9));
const OTHER_CORNERS = { ...SOLVED_WORDS, corners: 1n };
const OTHER_EDGES = { ...SOLVED_WORDS, edges: 1n };

const RESULT: SearchResult = {
	found: true,
	solution: Uint8Array.of(5, 2),
	visitedNodes: 105,
};
const NOT_FOUND: SearchResult = {
	found: false,
	solution: Uint8Array.of(),
	visitedNodes: 20,
};

const TIMING = { samplesMs: [1], medianMs: 1, minMs: 1 };

const rotationReport = (
	solverId: string,
	overrides: Partial<TargetRotationReport> = {},
): TargetRotationReport => ({
	solverId,
	role: "target",
	seed: 1,
	length: 10,
	iterations: 2,
	timing: TIMING,
	nsPerMove: 1,
	facelets: SOLVED_FACELETS,
	words: SOLVED_WORDS,
	stable: true,
	expected: null,
	expectation: { kind: "no-expectation" },
	reading: "undetermined",
	...overrides,
});

const searchReport = (
	solverId: string,
	overrides: Partial<SearchReport> = {},
): SearchReport => ({
	solverId,
	scramble: "U R",
	maxDepth: 2,
	timing: TIMING,
	nodesPerSecond: 1,
	result: RESULT,
	stable: true,
	solutionValid: true,
	expectation: { kind: "match" },
	reading: "as-expected",
	...overrides,
});

describe("sameMoves", () => {
	it("長さと全要素が等しいときだけ等しい", () => {
		const moves = Uint8Array.of(1, 2, 3);
		expect(sameMoves(moves, Uint8Array.of(1, 2, 3))).toBe(true);
		expect(sameMoves(Uint8Array.of(), Uint8Array.of())).toBe(true);
		expect(sameMoves(moves, Uint8Array.of(1, 2, 4))).toBe(false);
		expect(sameMoves(moves, Uint8Array.of(1, 2))).toBe(false);
		expect(sameMoves(Uint8Array.of(1, 2), moves)).toBe(false);
	});
});

describe("sameWords", () => {
	it("corners と edges の両方が等しいときだけ等しい", () => {
		expect(sameWords(SOLVED_WORDS, { ...SOLVED_WORDS })).toBe(true);
		expect(sameWords(SOLVED_WORDS, OTHER_CORNERS)).toBe(false);
		expect(sameWords(SOLVED_WORDS, OTHER_EDGES)).toBe(false);
	});
});

describe("sameSearchResult", () => {
	it("found、solution、visitedNodes がすべて等しいときだけ等しい", () => {
		const copy = { ...RESULT, solution: Uint8Array.of(5, 2) };
		expect(sameSearchResult(RESULT, copy)).toBe(true);
		expect(sameSearchResult(RESULT, { ...copy, found: false })).toBe(false);
		expect(sameSearchResult(RESULT, { ...copy, visitedNodes: 106 })).toBe(
			false,
		);
		expect(
			sameSearchResult(RESULT, { ...copy, solution: Uint8Array.of(2, 5) }),
		).toBe(false);
	});
});

describe("compareRotation", () => {
	const expected = { facelets: SOLVED_FACELETS, words: SOLVED_WORDS };

	it("すべて等しければ一致", () => {
		expect(compareRotation({ ...expected }, expected)).toEqual({
			kind: "match",
		});
	});

	it("異なる項目だけを一覧にする", () => {
		expect(
			compareRotation({ ...expected, facelets: OTHER_FACELETS }, expected),
		).toEqual({ kind: "mismatch", differences: ["facelets"] });
		expect(
			compareRotation({ ...expected, words: OTHER_CORNERS }, expected),
		).toEqual({ kind: "mismatch", differences: ["corners"] });
		expect(
			compareRotation({ ...expected, words: OTHER_EDGES }, expected),
		).toEqual({ kind: "mismatch", differences: ["edges"] });
		expect(
			compareRotation(
				{ facelets: OTHER_FACELETS, words: { corners: 1n, edges: 1n } },
				expected,
			),
		).toEqual({
			kind: "mismatch",
			differences: ["facelets", "corners", "edges"],
		});
	});

	it("拡張操作を持たない出力では、2 ワードを比べない", () => {
		expect(compareRotation({ ...expected, words: null }, expected)).toEqual({
			kind: "match",
		});
		expect(
			compareRotation({ facelets: OTHER_FACELETS, words: null }, expected),
		).toEqual({ kind: "mismatch", differences: ["facelets"] });
	});

	it("期待値がなければ「期待値なし」", () => {
		expect(compareRotation(expected, null)).toEqual({ kind: "no-expectation" });
	});
});

describe("compareRotation（負の対照の出力）", () => {
	const MATCH = { kind: "match" };
	const CORNERS = { kind: "mismatch", differences: ["corners"] };
	/** corners だけを変えて照合する。edges とフェイスレットは一致させておく。 */
	const compareCorners = (output: number, expected: bigint) =>
		compareRotation(
			{ facelets: SOLVED_FACELETS, words: { corners: output, edges: 0 } },
			{ facelets: SOLVED_FACELETS, words: { corners: expected, edges: 0n } },
		);

	it("フェイスレットの形式を満たさない文字列も、文字列として比べる", () => {
		expect(
			compareRotation(
				{ facelets: "?".repeat(54), words: null },
				{ facelets: SOLVED_FACELETS, words: SOLVED_WORDS },
			),
		).toEqual({ kind: "mismatch", differences: ["facelets"] });
	});

	it.each<[number, bigint]>([
		[0, 0n],
		[-0, 0n],
		[5, 5n],
		[2 ** 53, 2n ** 53n],
		[2 ** 63, 2n ** 63n],
	])("number の %d は、数学的に等しい整数と一致する", (output, expected) => {
		expect(compareCorners(output, expected)).toEqual(MATCH);
	});

	it("期待値を number に丸めると等しくなる値も、不一致とする", () => {
		const expected = 2n ** 53n + 1n;
		// 期待値を number に変換すると、2^53 に丸められて出力と等しくなってしまう。
		expect(Number(expected)).toBe(2 ** 53);
		expect(compareCorners(2 ** 53, expected)).toEqual(CORNERS);
	});

	it("符号が反転した値を、下位のビットが同じでも不一致とする", () => {
		expect(compareCorners(-1, 2n ** 32n - 1n)).toEqual(CORNERS);
		expect(compareCorners(-1, 2n ** 64n - 1n)).toEqual(CORNERS);
	});

	it.each([
		0.5,
		Number.NaN,
		Number.POSITIVE_INFINITY,
		Number.NEGATIVE_INFINITY,
	])("整数でない %d は、例外にせず不一致とする", (output) => {
		expect(compareCorners(output, 0n)).toEqual(CORNERS);
	});

	it("corners と edges を、取り違えずに比べる", () => {
		expect(
			compareRotation(
				{ facelets: SOLVED_FACELETS, words: { corners: 1, edges: 3 } },
				{ facelets: SOLVED_FACELETS, words: { corners: 1n, edges: 2n } },
			),
		).toEqual({ kind: "mismatch", differences: ["edges"] });
	});
});

describe("readComparison", () => {
	const MISMATCH: Comparison = { kind: "mismatch", differences: ["facelets"] };

	it.each<[Comparison, ExpectationReading, ExpectationReading]>([
		[{ kind: "match" }, "as-expected", "contrary"],
		[MISMATCH, "contrary", "as-expected"],
		[{ kind: "no-expectation" }, "undetermined", "undetermined"],
	])("$kind の読み方は、役割によって決まる", (comparison, target, control) => {
		expect(readComparison("target", comparison)).toBe(target);
		expect(readComparison("negative-control", comparison)).toBe(control);
	});
});

describe("compareSearch", () => {
	it("すべて等しければ一致", () => {
		expect(
			compareSearch({ ...RESULT, solution: Uint8Array.of(5, 2) }, RESULT),
		).toEqual({ kind: "match" });
	});

	it("異なる項目だけを一覧にする", () => {
		expect(
			compareSearch({ ...RESULT, solution: Uint8Array.of(5) }, RESULT),
		).toEqual({ kind: "mismatch", differences: ["solution"] });
		expect(compareSearch({ ...RESULT, visitedNodes: 1 }, RESULT)).toEqual({
			kind: "mismatch",
			differences: ["visitedNodes"],
		});
		expect(compareSearch(NOT_FOUND, RESULT)).toEqual({
			kind: "mismatch",
			differences: ["found", "solution", "visitedNodes"],
		});
	});

	it("期待値がなければ「期待値なし」", () => {
		expect(compareSearch(RESULT, null)).toEqual({ kind: "no-expectation" });
	});
});

describe("agreementOf", () => {
	const agreement = (outputs: Readonly<Record<string, number>>) =>
		agreementOf(
			Object.entries(outputs).map(([solverId, output]) => ({
				solverId,
				output,
			})),
			(a, b) => a === b,
		);

	it("比べる出力が 2 つに満たなければ比較不能", () => {
		expect(agreement({})).toEqual({ kind: "not-comparable" });
		expect(agreement({ a: 1 })).toEqual({ kind: "not-comparable" });
	});

	it("すべて等しければ一致", () => {
		expect(agreement({ a: 1, b: 1, c: 1 })).toEqual({
			kind: "agree",
			solverIds: ["a", "b", "c"],
		});
	});

	it("等しくなければ、出力が等しい実装ごとに、渡した順でまとめる", () => {
		expect(agreement({ a: 1, b: 2 })).toEqual({
			kind: "disagree",
			groups: [["a"], ["b"]],
		});
		expect(agreement({ a: 1, b: 2, c: 1, d: 3, e: 2 })).toEqual({
			kind: "disagree",
			groups: [["a", "c"], ["b", "e"], ["d"]],
		});
	});
});

describe("crossCheckRotation", () => {
	it("フェイスレット文字列と 2 ワードを、別々に比べる", () => {
		expect(
			crossCheckRotation([
				rotationReport("a"),
				rotationReport("b", { words: OTHER_EDGES }),
			]),
		).toEqual({
			facelets: { kind: "agree", solverIds: ["a", "b"] },
			words: { kind: "disagree", groups: [["a"], ["b"]] },
		});
		expect(
			crossCheckRotation([
				rotationReport("a"),
				rotationReport("b", { facelets: OTHER_FACELETS }),
			]),
		).toEqual({
			facelets: { kind: "disagree", groups: [["a"], ["b"]] },
			words: { kind: "agree", solverIds: ["a", "b"] },
		});
	});

	it("負の対照は比べない", () => {
		const control: NegativeControlRotationReport = {
			...rotationReport("control"),
			role: "negative-control",
			facelets: "?".repeat(54),
			words: { corners: -1, edges: 0.5 },
		};
		expect(
			crossCheckRotation([rotationReport("a"), control, rotationReport("b")]),
		).toEqual({
			facelets: { kind: "agree", solverIds: ["a", "b"] },
			words: { kind: "agree", solverIds: ["a", "b"] },
		});
		expect(crossCheckRotation([rotationReport("a"), control])).toEqual({
			facelets: { kind: "not-comparable" },
			words: { kind: "not-comparable" },
		});
	});

	it("ビット単位比較は、2 ワードを持つ報告だけを比べる", () => {
		const without = rotationReport("c", { words: null });
		expect(
			crossCheckRotation([rotationReport("a"), rotationReport("b"), without])
				.words,
		).toEqual({ kind: "agree", solverIds: ["a", "b"] });
		expect(crossCheckRotation([rotationReport("a"), without])).toEqual({
			facelets: { kind: "agree", solverIds: ["a", "c"] },
			words: { kind: "not-comparable" },
		});
	});
});

describe("crossCheckSearch", () => {
	it("結果の全項目で比べる", () => {
		expect(
			crossCheckSearch([
				searchReport("a"),
				searchReport("b", {
					result: { ...RESULT, solution: Uint8Array.of(5, 2) },
				}),
			]),
		).toEqual({ kind: "agree", solverIds: ["a", "b"] });
		expect(
			crossCheckSearch([
				searchReport("a"),
				searchReport("b", { result: { ...RESULT, visitedNodes: 1 } }),
			]),
		).toEqual({ kind: "disagree", groups: [["a"], ["b"]] });
	});
});

describe("canCrossCheckRotation", () => {
	const first = rotationReport("a");

	it("入力が等しく、ソルバーが重複しなければ比べられる", () => {
		expect(canCrossCheckRotation([first, rotationReport("b")])).toBe(true);
	});

	it.each<[string, TargetRotationReport]>([
		["シードが違う", rotationReport("b", { seed: 2 })],
		["長さが違う", rotationReport("b", { length: 11 })],
		["反復回数が違う", rotationReport("b", { iterations: 3 })],
		["同じソルバー", rotationReport("a")],
	])("%s報告とは比べられない", (_, second) => {
		expect(canCrossCheckRotation([first, second])).toBe(false);
	});
});

describe("canCrossCheckSearch", () => {
	const first = searchReport("a");

	it("入力が等しく、ソルバーが重複しなければ比べられる", () => {
		expect(canCrossCheckSearch([first, searchReport("b")])).toBe(true);
	});

	it.each<[string, SearchReport]>([
		["スクランブルが違う", searchReport("b", { scramble: "R U" })],
		["maxDepth が違う", searchReport("b", { maxDepth: 3 })],
		["同じソルバー", searchReport("a")],
	])("%s報告とは比べられない", (_, second) => {
		expect(canCrossCheckSearch([first, second])).toBe(false);
	});
});

describe("isSolutionValid", () => {
	const scramble = Uint8Array.of(MOVES.U, MOVES.R);
	const solverReturning = (facelets: typeof SOLVED_FACELETS) => ({
		applyMoves: vi.fn<TargetSolver["applyMoves"]>(() => facelets),
	});

	it("スクランブルに解を続けた列を 1 回適用し、完成状態になれば妥当", () => {
		const solver = solverReturning(SOLVED_FACELETS);
		expect(isSolutionValid(solver, scramble, RESULT)).toBe(true);
		expect(solver.applyMoves.mock.calls).toEqual([
			[Uint8Array.of(MOVES.U, MOVES.R, MOVES["R'"], MOVES["U'"]), 1],
		]);
	});

	it("完成状態にならなければ不当", () => {
		const solver = solverReturning(OTHER_FACELETS);
		expect(isSolutionValid(solver, scramble, RESULT)).toBe(false);
	});

	it("解が見つからなかった結果は、確かめる解がないので妥当", () => {
		const solver = solverReturning(OTHER_FACELETS);
		expect(isSolutionValid(solver, scramble, NOT_FOUND)).toBe(true);
		expect(solver.applyMoves).not.toHaveBeenCalled();
	});

	it("Move ID でない値を含む解は、適用せずに不当とする", () => {
		const solver = solverReturning(SOLVED_FACELETS);
		const result = { ...RESULT, solution: Uint8Array.of(5, 18) };
		expect(isSolutionValid(solver, scramble, result)).toBe(false);
		expect(solver.applyMoves).not.toHaveBeenCalled();
	});
});
