// 全 18 手の表（ARCHITECTURE.md 4.4）と、Move の適用。

import type { Face, MoveSequence, Turn } from "../../domain/move.ts";
import { FACES, faceOf, MOVE_NAMES, MOVES, turnOf } from "../../domain/move.ts";
import { at } from "./at.ts";
import { ROTATION_REGIONS } from "./regions.ts";
import type { MoveTable, State } from "./state.ts";
import { applyTable, SOLVED_STATE } from "./state.ts";

/** 基本 6 手（時計回り 90°）。 */
const CLOCKWISE_TABLES: Readonly<Record<Face, MoveTable>> = {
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

/** 何も動かさない手。 */
const IDENTITY_TABLE: MoveTable = {
	cp: [0, 1, 2, 3, 4, 5, 6, 7],
	co: [0, 0, 0, 0, 0, 0, 0, 0],
	ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
	eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

/** first に続けて second を行う 1 手の表を作る。計測する 1 手の適用（applyTable）とは別に持つ。 */
const compose = (first: MoveTable, second: MoveTable): MoveTable => ({
	cp: second.cp.map((from) => at(first.cp, from)),
	co: second.cp.map((from, i) => (at(first.co, from) + at(second.co, i)) % 3),
	ep: second.ep.map((from) => at(first.ep, from)),
	eo: second.ep.map((from, i) => (at(first.eo, from) + at(second.eo, i)) % 2),
});

/** 何も動かさない手に、時計回り 90° を回転量の回数だけ合成する。 */
const tableOf = (face: Face, turn: Turn): MoveTable =>
	Array.from({ length: turn }, () => CLOCKWISE_TABLES[face]).reduce(
		compose,
		IDENTITY_TABLE,
	);

/** Move ID 順の表。モジュールの評価時に作るので、計測区間には入らない。 */
export const MOVE_TABLES: readonly MoveTable[] = MOVE_NAMES.map((name) =>
	tableOf(faceOf(MOVES[name]), turnOf(MOVES[name])),
);

/** state に 1 手を適用した結果を、別の領域 next に書く。 */
export const applyMove = (
	state: State,
	move: number,
	next: Uint8Array,
): void => {
	const table = MOVE_TABLES[move];
	if (table === undefined) {
		return;
	}
	applyTable(state, table, next);
};

/**
 * 完成状態に、列の全体を iterations 回繰り返して適用する。
 * 返すのは連続回転用の領域そのもので、次に呼ぶと上書きされる。呼んだ側は、すぐに読み終える。
 */
export const applySequence = (
	moves: MoveSequence,
	iterations: number,
): State => {
	let state = ROTATION_REGIONS[0];
	let next = ROTATION_REGIONS[1];
	state.set(SOLVED_STATE);
	for (let round = 0; round < iterations; round += 1) {
		for (let i = 0; i < moves.length; i += 1) {
			const move = moves[i];
			if (move === undefined) {
				continue;
			}
			applyMove(state, move, next);
			const written = next;
			next = state;
			state = written;
		}
	}
	return state;
};
