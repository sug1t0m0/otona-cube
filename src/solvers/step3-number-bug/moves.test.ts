// 18 手の表が正しいことを確かめる。表が正しければ、壊れる原因は、number で持つ状態の側にある。

import { describe, expect, it } from "vitest";
import type { Face, MoveSequence } from "../../domain/move.ts";
import { FACES, moveOf } from "../../domain/move.ts";
import { IDENTITY_VECTORS, ROTATION_VECTORS } from "../../domain/vectors.ts";
import { at } from "./at.ts";
import { MOVE_TABLES } from "./moves.ts";

/** 位置ごとの、番号と向き。ビットに詰めずに持つので、桁の制限で壊れない。 */
type Cubies = readonly {
	readonly number: number;
	readonly orientation: number;
}[];

const solved = (count: number): Cubies =>
	Array.from({ length: count }, (_, number) => ({ number, orientation: 0 }));

/** 表の先頭ビットを位置に戻して、1 手ぶん動かす。 */
const follow = (
	cubies: Cubies,
	from: readonly number[],
	twist: readonly number[],
	orientations: number,
): Cubies =>
	from.map((bit, i) => {
		const { number, orientation } = at(cubies, bit / 5);
		return {
			number,
			orientation: (orientation + at(twist, i)) % orientations,
		};
	});

/** 期待値と比べるため、桁の制限がない整数で、2 ワードの形に詰める。 */
const wordOf = (cubies: Cubies, numbers: number): bigint =>
	cubies.reduceRight(
		(word, { number, orientation }) =>
			word * 32n + BigInt(orientation * numbers + number),
		0n,
	);

const followAll = (moves: MoveSequence, iterations: number) => {
	const sequence = Array.from({ length: iterations }, () => [...moves]).flat();
	const { corners, edges } = sequence.reduce(
		(state, move) => {
			const table = at(MOVE_TABLES, move);
			return {
				corners: follow(state.corners, table.cornerFrom, table.cornerTwist, 3),
				edges: follow(state.edges, table.edgeFrom, table.edgeTwist, 2),
			};
		},
		{ corners: solved(8), edges: solved(12) },
	);
	return { corners: wordOf(corners, 8), edges: wordOf(edges, 16) };
};

describe("18 手の表", () => {
	it.each([...ROTATION_VECTORS, ...IDENTITY_VECTORS])(
		"「$scramble」× $iterations を、ビットに詰めずに表でたどると、期待値と一致する",
		({ moves, iterations, words }) => {
			expect(followAll(moves, iterations)).toEqual(words);
		},
	);

	it.each(Object.entries(FACES))(
		"%s 面の 180° は 90° を 2 回、反時計回り 90° は 3 回と等しい",
		(_, face: Face) => {
			const quarter = moveOf(face, 1);
			expect(followAll(Uint8Array.of(moveOf(face, 2)), 1)).toEqual(
				followAll(Uint8Array.of(quarter), 2),
			);
			expect(followAll(Uint8Array.of(moveOf(face, 3)), 1)).toEqual(
				followAll(Uint8Array.of(quarter), 3),
			);
		},
	);
});
