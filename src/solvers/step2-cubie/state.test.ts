import { describe, expect, it } from "vitest";
import { ROTATION_VECTORS } from "../../domain/vectors.ts";
import { applySequence, MOVE_TABLES } from "./moves.ts";
import type { State } from "./state.ts";
import { compose, isSolved, SOLVED_STATE } from "./state.ts";

const KEYS = ["cp", "co", "ep", "eo"] as const;

describe("合成", () => {
	// 向きを変えない手もある。値が変わらない配列も、新しく作ることを確かめる。
	it.each(MOVE_TABLES.map((move, id) => ({ move, id })))(
		"Move $id を合成しても、元の状態と手の表を書き換えず、4 本とも新しい配列を返す",
		({ move }) => {
			const start = applySequence(SOLVED_STATE, Uint8Array.of(3, 6, 0), 1);
			const before = structuredClone({ start, move });
			const next = compose(start, move);
			expect({ start, move }).toEqual(before);
			for (const key of KEYS) {
				expect(next[key]).not.toBe(start[key]);
				expect(next[key]).not.toBe(move[key]);
			}
		},
	);

	it("superflip では、全エッジの向きだけが完成状態と違う", () => {
		const superflip = ROTATION_VECTORS.filter(
			({ moves }) => moves.length === 20,
		).map(({ moves }) => applySequence(SOLVED_STATE, moves, 1));
		expect(superflip).toEqual([
			{ ...SOLVED_STATE, eo: SOLVED_STATE.eo.map(() => 1) },
		]);
	});
});

describe("完成判定", () => {
	it("完成状態と、手を戻して完成状態と同じ値になった状態は、完成とみなす", () => {
		expect(isSolved(SOLVED_STATE)).toBe(true);
		expect(isSolved(applySequence(SOLVED_STATE, Uint8Array.of(6, 8), 1))).toBe(
			true,
		);
	});

	// 探索の検証用の入力では、一部の配列だけが違う葉を通るとは限らないので、直接確かめる。
	it.each(KEYS)("%s の 1 か所だけが違っても、完成とみなさない", (key) => {
		const states = SOLVED_STATE[key].map(
			(value, position): State => ({
				...SOLVED_STATE,
				[key]: SOLVED_STATE[key].with(position, value + 1),
			}),
		);
		expect(states.map(isSolved)).toEqual(states.map(() => false));
	});
});
