import { beforeAll, describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type { MoveId } from "../../domain/move.ts";
import { FACES, moveOf } from "../../domain/move.ts";
import {
	IDENTITY_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
	SOLVED_WORDS,
} from "../../domain/vectors.ts";
import { step4Bigint } from "./index.ts";

const { applyMoves, applyMovesToWords, solveIddfs } = step4Bigint;

const rotate = (...moves: readonly MoveId[]) => {
	const sequence = Uint8Array.from(moves);
	return {
		facelets: applyMoves(sequence, 1),
		words: applyMovesToWords?.(sequence, 1),
	};
};

beforeAll(() => step4Bigint.prepare());

it("ディレクトリ名と同じ ID の対象ソルバーで、拡張操作を持つ", () => {
	expect(step4Bigint.id).toBe("step4-bigint");
	expect(step4Bigint.role).toBe("target");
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

	it("準備は何度呼んでもよい", async () => {
		const before = rotate(3, 0);
		await step4Bigint.prepare();
		await step4Bigint.prepare();
		expect(rotate(3, 0)).toEqual(before);
	});
});
