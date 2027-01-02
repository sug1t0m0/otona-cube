import { beforeAll, describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type { MoveId } from "../../domain/move.ts";
import { FACES, moveOf } from "../../domain/move.ts";
import {
	IDENTITY_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
} from "../../domain/vectors.ts";
import { step6Typedarray } from "./index.ts";

const { applyMoves, solveIddfs } = step6Typedarray;

const rotate = (...moves: readonly MoveId[]) =>
	applyMoves(Uint8Array.from(moves), 1);

beforeAll(() => step6Typedarray.prepare());

it("ディレクトリ名と同じ ID の対象ソルバーで、拡張操作を持たない", () => {
	expect(step6Typedarray.id).toBe("step6-typedarray");
	expect(step6Typedarray.role).toBe("target");
	expect(step6Typedarray.applyMovesToWords).toBeUndefined();
});

describe("連続回転", () => {
	it.each(ROTATION_VECTORS)(
		"「$scramble」は期待値と一致する",
		({ moves, iterations, facelets }) => {
			expect(applyMoves(moves, iterations)).toBe(facelets);
		},
	);

	it("完成状態に戻る列は 32 本ある", () => {
		expect(IDENTITY_VECTORS).toHaveLength(32);
	});

	it.each(IDENTITY_VECTORS)(
		"「$scramble」× $iterations は完成状態に戻る",
		({ moves, iterations, facelets }) => {
			expect(applyMoves(moves, iterations)).toBe(facelets);
		},
	);

	it.each(Object.entries(FACES))(
		"%s 面の 180° は 90° を 2 回、反時計回り 90° は 3 回と等しい",
		(_, face) => {
			const quarter = moveOf(face, 1);
			expect(rotate(moveOf(face, 2))).toBe(rotate(quarter, quarter));
			expect(rotate(moveOf(face, 3))).toBe(rotate(quarter, quarter, quarter));
		},
	);

	it("反復は、列をその回数だけつないだものと等しい", () => {
		const moves = Uint8Array.of(0, 4, 8, 9, 13, 17);
		expect(applyMoves(moves, 3)).toBe(
			applyMoves(Uint8Array.of(...moves, ...moves, ...moves), 1),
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
		solveIddfs(moves, 4);
		expect(moves).toEqual(Uint8Array.of(3, 0, 5, 2));
	});

	it("入力列を保持しない。渡した後に書き換えても、次の結果に影響しない", () => {
		const moves = Uint8Array.of(3, 0);
		const facelets = applyMoves(moves, 1);
		const result = solveIddfs(moves, 2);
		moves.fill(17);
		expect(applyMoves(Uint8Array.of(3, 0), 1)).toBe(facelets);
		expect(solveIddfs(Uint8Array.of(3, 0), 2)).toEqual(result);
	});

	it("続けて呼んでも、別の操作や別の入力を挟んでも、結果は変わらない", () => {
		// 連続回転と IDDFS を交互に呼ぶ。逆順に折り返すので、最後の呼び出しは 2 回続き、挟まる操作と入力も変わる。
		const calls = SEARCH_VECTORS.flatMap((search, i) => [
			...ROTATION_VECTORS.slice(i, i + 1).map((rotation) => ({
				run: () => applyMoves(rotation.moves, rotation.iterations),
				expected: rotation.facelets,
			})),
			{
				run: () => solveIddfs(search.moves, search.maxDepth),
				expected: search.expected,
			},
		]);
		expect(calls).toHaveLength(ROTATION_VECTORS.length + SEARCH_VECTORS.length);
		const order = [...calls, ...calls.toReversed()];
		const outputs = order.map(({ run }) => run());
		// すべて呼び終えてから比べる。先に返した解が後の呼び出しで書き換わっていれば、ここで見つかる。
		expect(outputs).toEqual(order.map(({ expected }) => expected));
	});

	it("解は呼び出しごとに新しい配列で、書き換えても次の結果に影響しない", () => {
		const scramble = Uint8Array.of(6, 3, 0);
		const first = solveIddfs(scramble, 3);
		const second = solveIddfs(scramble, 3);
		expect(second).toEqual(first);
		expect(second.solution).not.toBe(first.solution);
		expect(second.solution.buffer).not.toBe(first.solution.buffer);
		first.solution.fill(17);
		expect(solveIddfs(scramble, 3)).toEqual(second);
	});

	it("手のない列では完成状態を返し、前の呼び出しの状態を持ち越さない", () => {
		applyMoves(Uint8Array.of(0, 3, 6), 5);
		solveIddfs(Uint8Array.of(0, 3), 1);
		expect(applyMoves(new Uint8Array(0), 1)).toBe(SOLVED_FACELETS);
		expect(solveIddfs(new Uint8Array(0), 0)).toEqual({
			found: true,
			solution: new Uint8Array(0),
			visitedNodes: 1,
		});
	});

	it("準備は何度呼んでもよい", async () => {
		const scramble = Uint8Array.of(3, 0);
		const facelets = applyMoves(scramble, 1);
		const result = solveIddfs(scramble, 2);
		await step6Typedarray.prepare();
		await step6Typedarray.prepare();
		expect(applyMoves(scramble, 1)).toBe(facelets);
		expect(solveIddfs(scramble, 2)).toEqual(result);
	});
});
