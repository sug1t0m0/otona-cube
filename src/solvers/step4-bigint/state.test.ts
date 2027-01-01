import { describe, expect, it } from "vitest";
import { ROTATION_VECTORS, SOLVED_WORDS } from "../../domain/vectors.ts";
import { applySequence, MOVE_TABLES } from "./moves.ts";
import { applyTable, isSolved, SOLVED_STATE } from "./state.ts";

/** 位置の番号。コーナーは先頭の 8 個を使う。 */
const POSITIONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const CORNER_POSITIONS = POSITIONS.slice(0, 8);

describe("完成状態", () => {
	it("掛け算と足し算で詰めた 2 ワードが、丸められずに期待値と一致する", () => {
		expect(SOLVED_STATE).toEqual(SOLVED_WORDS);
	});
});

describe("1 手の適用", () => {
	it.each(MOVE_TABLES.map((table, id) => ({ table, id })))(
		"Move $id を適用しても、元の状態と手の表を書き換えず、新しい状態を返す",
		({ table }) => {
			const start = applySequence(SOLVED_STATE, Uint8Array.of(3, 6, 0), 1);
			const before = structuredClone({ start, table });
			const next = applyTable(start, table);
			expect({ start, table }).toEqual(before);
			expect(next).not.toBe(start);
		},
	);

	it("superflip では、全エッジの向きだけが完成状態と違う", () => {
		const superflip = ROTATION_VECTORS.filter(
			({ moves }) => moves.length === 20,
		).map(({ moves }) => applySequence(SOLVED_STATE, moves, 1));
		const flips = POSITIONS.reduce(
			(word, position) => word | (1n << BigInt(5 * position + 4)),
			0n,
		);
		expect(superflip).toEqual([
			{ corners: SOLVED_STATE.corners, edges: SOLVED_STATE.edges | flips },
		]);
	});
});

describe("正準性", () => {
	/** 18 手がすべて現れ、周期ごとに並びが変わる列と、その途中の状態。 */
	const moves = Uint8Array.from(
		{ length: 360 },
		(_, i) => (7 * i + Math.floor(i / 18)) % 18,
	);
	const states = Array.from(moves, (_, i) =>
		applySequence(SOLVED_STATE, moves.subarray(0, i + 1), 1),
	);

	const slotsOf = (word: bigint, positions: readonly number[]) =>
		positions.map((position) => Number((word >> BigInt(5 * position)) & 31n));
	const ascending = (values: readonly number[]) =>
		values.toSorted((a, b) => a - b);

	it("未使用ビットは常に 0 で、負の値にもならない", () => {
		expect(new Set(moves).size).toBe(18);
		expect(
			states.filter(
				({ corners, edges }) =>
					corners < 0n ||
					corners >> 40n !== 0n ||
					edges < 0n ||
					edges >> 60n !== 0n,
			),
		).toEqual([]);
	});

	it("番号は、どの状態でも重複せずにそろう", () => {
		expect(
			states.filter(({ corners, edges }) => {
				const cp = slotsOf(corners, CORNER_POSITIONS).map((slot) => slot % 8);
				const ep = slotsOf(edges, POSITIONS).map((slot) => slot % 16);
				return (
					ascending(cp).join() !== CORNER_POSITIONS.join() ||
					ascending(ep).join() !== POSITIONS.join()
				);
			}),
		).toEqual([]);
	});

	it("コーナーの向きに 3 は現れず、向きの総和はコーナーが 3、エッジが 2 で割り切れる", () => {
		const sum = (values: readonly number[]) =>
			values.reduce((total, value) => total + value, 0);
		expect(
			states.filter(({ corners, edges }) => {
				const co = slotsOf(corners, CORNER_POSITIONS).map((slot) => slot >> 3);
				const eo = slotsOf(edges, POSITIONS).map((slot) => slot >> 4);
				return co.includes(3) || sum(co) % 3 !== 0 || sum(eo) % 2 !== 0;
			}),
		).toEqual([]);
	});
});

describe("完成判定", () => {
	it("完成状態と、手を戻して完成状態と同じ値になった状態は、完成とみなす", () => {
		expect(isSolved(SOLVED_STATE)).toBe(true);
		expect(isSolved(applySequence(SOLVED_STATE, Uint8Array.of(6, 8), 1))).toBe(
			true,
		);
	});

	// 探索の検証用の入力では、片方のワードだけが違う葉を通るとは限らないので、直接確かめる。
	it("corners と edges のどちらか 1 bit だけが違っても、完成とみなさない", () => {
		const states = [
			...Array.from({ length: 40 }, (_, bit) => ({
				...SOLVED_STATE,
				corners: SOLVED_STATE.corners ^ (1n << BigInt(bit)),
			})),
			...Array.from({ length: 60 }, (_, bit) => ({
				...SOLVED_STATE,
				edges: SOLVED_STATE.edges ^ (1n << BigInt(bit)),
			})),
		];
		expect(states.filter(isSolved)).toEqual([]);
	});
});
