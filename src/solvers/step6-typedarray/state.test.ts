import { describe, expect, it } from "vitest";
import { ROTATION_VECTORS } from "../../domain/vectors.ts";
import { applySequence, MOVE_TABLES } from "./moves.ts";
import { applyTable, isSolved, SOLVED_STATE } from "./state.ts";

const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

describe("バイト配置", () => {
	it("完成状態は、コーナーの番号と向き、エッジの番号と向きの順に並ぶ 40 バイトである", () => {
		expect([...SOLVED_STATE]).toEqual([
			...CORNERS,
			...CORNERS.map(() => 0),
			...EDGES,
			...EDGES.map(() => 0),
		]);
	});

	it("superflip では、全エッジの向きだけが完成状態と違う", () => {
		const superflip = ROTATION_VECTORS.filter(
			({ moves }) => moves.length === 20,
		).map(({ moves }) => [...applySequence(moves, 1)]);
		expect(superflip).toEqual([
			[...SOLVED_STATE.slice(0, 28), ...EDGES.map(() => 1)],
		]);
	});
});

describe("1 手の適用", () => {
	/** どの値としても現れない値。書き残したバイトを見つけるために使う。 */
	const UNWRITTEN = 255;

	it.each(MOVE_TABLES.map((table, id) => ({ table, id })))(
		"Move $id を適用しても、元の状態と手の表を書き換えず、書く領域の 40 バイトをすべて上書きする",
		({ table }) => {
			const start = applySequence(Uint8Array.of(3, 6, 0), 1).slice();
			const before = structuredClone({ start, table });
			const next = new Uint8Array(SOLVED_STATE.length).fill(UNWRITTEN);
			applyTable(start, table, next);
			expect({ start, table }).toEqual(before);
			expect(next).not.toContain(UNWRITTEN);
		},
	);
});

describe("完成判定", () => {
	it("完成状態と、手を戻して完成状態と同じ値になった状態は、完成とみなす", () => {
		expect(isSolved(SOLVED_STATE)).toBe(true);
		expect(isSolved(applySequence(Uint8Array.of(6, 8), 1))).toBe(true);
	});

	// 探索の検証用の入力では、一部のバイトだけが違う葉を通るとは限らないので、直接確かめる。
	it("40 バイトのどの 1 か所だけが違っても、完成とみなさない", () => {
		const states = Array.from(SOLVED_STATE, (value, i) =>
			SOLVED_STATE.with(i, value + 1),
		);
		expect(states).toHaveLength(40);
		expect(states.filter(isSolved)).toEqual([]);
	});
});
