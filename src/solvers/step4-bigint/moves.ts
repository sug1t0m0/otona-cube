// 全 18 手の表（ARCHITECTURE.md 4.4）と、Move の適用。

import type { Face, MoveSequence, Turn } from "../../domain/move.ts";
import { FACES, faceOf, MOVE_NAMES, MOVES, turnOf } from "../../domain/move.ts";
import { at } from "./at.ts";
import type { MoveTable, State } from "./state.ts";
import { applyTable, SLOT_SHIFTS } from "./state.ts";

/** ビットパックする前の 1 手。cp と ep は移動元の位置、co と eo は移動で加わる向きを表す。 */
type CubieMove = {
	readonly cp: readonly number[];
	readonly co: readonly number[];
	readonly ep: readonly number[];
	readonly eo: readonly number[];
};

/** 基本 6 手（時計回り 90°）。 */
const CLOCKWISE_MOVES: Readonly<Record<Face, CubieMove>> = {
	[FACES.U]: {
		cp: [3, 0, 1, 2, 4, 5, 6, 7],
		co: [0, 0, 0, 0, 0, 0, 0, 0],
		ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
		eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
	},
	[FACES.R]: {
		cp: [4, 1, 2, 0, 7, 5, 6, 3],
		co: [2, 0, 0, 1, 1, 0, 0, 2],
		ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
		eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
	},
	[FACES.F]: {
		cp: [1, 5, 2, 3, 0, 4, 6, 7],
		co: [1, 2, 0, 0, 2, 1, 0, 0],
		ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
		eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
	},
	[FACES.D]: {
		cp: [0, 1, 2, 3, 5, 6, 7, 4],
		co: [0, 0, 0, 0, 0, 0, 0, 0],
		ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
		eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
	},
	[FACES.L]: {
		cp: [0, 2, 6, 3, 4, 1, 5, 7],
		co: [0, 1, 2, 0, 0, 2, 1, 0],
		ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
		eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
	},
	[FACES.B]: {
		cp: [0, 1, 3, 7, 4, 5, 2, 6],
		co: [0, 0, 1, 2, 0, 0, 2, 1],
		ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
		eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
	},
};

/** first に続けて second を行う 1 手を、number の配列のまま合成する。 */
const compose = (first: CubieMove, second: CubieMove): CubieMove => ({
	cp: second.cp.map((from) => at(first.cp, from)),
	co: second.cp.map((from, i) => (at(first.co, from) + at(second.co, i)) % 3),
	ep: second.ep.map((from) => at(first.ep, from)),
	eo: second.ep.map((from, i) => (at(first.eo, from) + at(second.eo, i)) % 2),
});

/** 合成を終えてから、ワードと一緒に計算できるように、値を bigint にそろえる。 */
const tableOf = (face: Face, turn: Turn): MoveTable => {
	const quarter = CLOCKWISE_MOVES[face];
	// 時計回り 90° に、同じ 90° を、残りの回数だけ合成する。
	const { cp, co, ep, eo } = Array.from(
		{ length: turn - 1 },
		() => quarter,
	).reduce(compose, quarter);
	return {
		cornerFrom: cp.map((position) => at(SLOT_SHIFTS, position)),
		cornerTwist: co.map((twist) => BigInt(twist)),
		edgeFrom: ep.map((position) => at(SLOT_SHIFTS, position)),
		edgeTwist: eo.map((twist) => BigInt(twist)),
	};
};

/** Move ID 順の表。モジュールの評価時に作るので、計測区間には入らない。 */
export const MOVE_TABLES: readonly MoveTable[] = MOVE_NAMES.map((name) =>
	tableOf(faceOf(MOVES[name]), turnOf(MOVES[name])),
);

/** 1 手を適用した、新しい状態を返す。 */
export const applyMove = (state: State, move: number): State => {
	const table = MOVE_TABLES[move];
	if (table === undefined) {
		return state;
	}
	return applyTable(state, table);
};

/** 列の全体を、iterations 回繰り返して適用する。 */
export const applySequence = (
	start: State,
	moves: MoveSequence,
	iterations: number,
): State => {
	let state = start;
	for (let round = 0; round < iterations; round += 1) {
		for (let i = 0; i < moves.length; i += 1) {
			const move = moves[i];
			if (move === undefined) {
				continue;
			}
			state = applyMove(state, move);
		}
	}
	return state;
};
