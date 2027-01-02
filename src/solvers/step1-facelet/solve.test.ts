import { beforeAll, describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import {
	INVALID_STATE_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
} from "../../domain/vectors.ts";
import { step1Facelet, step1FaceletStateSolver } from "./index.ts";
import {
	applySequence,
	formatState,
	parseFacelets,
	SOLVED_STATE,
} from "./state.ts";

const { applyMoves } = step1Facelet;
const { prepare, solve, maxDepthLimit } = step1FaceletStateSolver;

beforeAll(() => prepare());

it("ID は step のソルバー ID と同じで、手数上限は最大 8、既定は 6", () => {
	expect(step1FaceletStateSolver).toMatchObject({
		id: "step1-facelet",
		maxDepthLimit: 8,
		defaultMaxDepth: 6,
	});
});

describe("フェイスレット文字列からの変換", () => {
	it.each(ROTATION_VECTORS)(
		"「$scramble」で、フェイスレット文字列への変換の逆になる",
		({ moves, facelets }) => {
			const state = applySequence(SOLVED_STATE, moves, 1);
			expect(formatState(state)).toBe(facelets);
			expect(parseFacelets(facelets)).toEqual(state);
		},
	);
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

	it("手数上限が最短解より大きくても、結果は変わらない", () => {
		const facelets = applyMoves(Uint8Array.of(0, 3), 1);
		expect(solve(facelets, 4)).toEqual(solve(facelets, 2));
	});
});

describe("不正な状態", () => {
	// どの入力もそのまま状態になる。到達できない状態は、何手回しても完成状態にならない。
	it.each(INVALID_STATE_VECTORS)(
		"「$description」は、不正とは判定せず、見つからなかったとする",
		({ facelets }) => {
			expect(solve(facelets, 3)).toEqual({ kind: "not-found" });
		},
	);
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

	it("準備は何度呼んでもよい", async () => {
		const facelets = applyMoves(Uint8Array.of(3, 0), 1);
		const before = solve(facelets, 2);
		await prepare();
		await prepare();
		expect(solve(facelets, 2)).toEqual(before);
	});
});
