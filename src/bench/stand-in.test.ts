import { describe, expect, it } from "vitest";
import { SOLVER_IDS } from "../domain/contract.ts";
import { SOLVED_FACELETS } from "../domain/facelet.ts";
import {
	BENCH_SEARCH_VECTORS,
	IDENTITY_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
	SOLVED_WORDS,
} from "../domain/vectors.ts";
import { ROTATION_EXPECTED, rotationBenchInputs } from "./input.ts";
import { createStandIn, STAND_IN_ID } from "./stand-in.ts";

const standIn = createStandIn();
const { once, bench } = rotationBenchInputs();

it("ID は SOLVER_IDS にない", () => {
	expect(standIn.id).toBe(STAND_IN_ID);
	expect(SOLVER_IDS).not.toContain(STAND_IN_ID);
});

it("準備は何度呼んでもよい", async () => {
	await expect(standIn.prepare()).resolves.toBeUndefined();
	await expect(standIn.prepare()).resolves.toBeUndefined();
});

describe("連続回転", () => {
	it.each([...ROTATION_VECTORS, ...IDENTITY_VECTORS])(
		"「$scramble」× $iterations は、テストベクタの値を答える",
		({ moves, iterations, facelets, words }) => {
			expect(standIn.applyMoves(moves, iterations)).toBe(facelets);
			expect(standIn.applyMovesToWords?.(moves, iterations)).toEqual(words);
		},
	);

	it("種目 A の計測入力の列は、反復回数に応じた期待値を答える", () => {
		expect(standIn.applyMoves(once.moves, 1)).toBe(
			ROTATION_EXPECTED.once.facelets,
		);
		expect(standIn.applyMovesToWords?.(once.moves, 1)).toEqual(
			ROTATION_EXPECTED.once.words,
		);
		expect(standIn.applyMoves(bench.moves, 100)).toBe(
			ROTATION_EXPECTED.bench.facelets,
		);
		expect(standIn.applyMovesToWords?.(bench.moves, 100)).toEqual(
			ROTATION_EXPECTED.bench.words,
		);
	});

	it("表にない列や反復回数には、完成状態を答える", () => {
		const unknown = Uint8Array.of(0, 0, 0);
		expect(standIn.applyMoves(unknown, 1)).toBe(SOLVED_FACELETS);
		expect(standIn.applyMovesToWords?.(unknown, 1)).toEqual(SOLVED_WORDS);
		expect(standIn.applyMoves(bench.moves, 2)).toBe(SOLVED_FACELETS);
	});
});

describe("IDDFS", () => {
	it.each([...SEARCH_VECTORS, ...BENCH_SEARCH_VECTORS])(
		"「$scramble」上限 $maxDepth は、入力集合の期待値を答える",
		({ moves, maxDepth, expected }) => {
			expect(standIn.solveIddfs(moves, maxDepth)).toEqual(expected);
		},
	);

	it("表にないスクランブルや上限には、解なしを答える", () => {
		const none = { found: false, solution: Uint8Array.of(), visitedNodes: 0 };
		expect(standIn.solveIddfs(Uint8Array.of(0, 0, 0), 1)).toEqual(none);
		expect(standIn.solveIddfs(Uint8Array.of(0), 2)).toEqual(none);
	});
});

it("戻り値は、呼び出しごとに新しい値にする", () => {
	const moves = Uint8Array.of(0);
	const first = standIn.solveIddfs(moves, 1);
	const second = standIn.solveIddfs(moves, 1);
	expect(first.solution).toEqual(second.solution);
	expect(first.solution).not.toBe(second.solution);
	expect(standIn.applyMovesToWords?.(moves, 1)).not.toBe(
		standIn.applyMovesToWords?.(moves, 1),
	);
});
