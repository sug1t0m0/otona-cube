// 全 18 手の置換表（ARCHITECTURE.md 4.3）。

import type { Face, FaceName, Turn } from "../../domain/move.ts";
import {
	FACE_NAMES,
	FACES,
	faceOf,
	MOVE_NAMES,
	MOVES,
	turnOf,
} from "../../domain/move.ts";

/** 長さ 54。添字が移動先の位置、値が移動元の位置。 */
export type Permutation = readonly number[];

const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
type FaceletName = `${FaceName}${(typeof NUMBERS)[number]}`;

/** a のステッカーが b へ、b が c へ、c が d へ、d が a へ移る。 */
type Cycle = readonly [
	a: FaceletName,
	b: FaceletName,
	c: FaceletName,
	d: FaceletName,
];

/** 時計回り 90° で移るステッカー。 */
const CLOCKWISE_CYCLES: Readonly<Record<Face, readonly Cycle[]>> = {
	[FACES.U]: [
		["U1", "U3", "U9", "U7"],
		["U2", "U6", "U8", "U4"],
		["R1", "F1", "L1", "B1"],
		["R2", "F2", "L2", "B2"],
		["R3", "F3", "L3", "B3"],
	],
	[FACES.R]: [
		["U3", "B7", "D3", "F3"],
		["U6", "B4", "D6", "F6"],
		["U9", "B1", "D9", "F9"],
		["R1", "R3", "R9", "R7"],
		["R2", "R6", "R8", "R4"],
	],
	[FACES.F]: [
		["U7", "R1", "D3", "L9"],
		["U8", "R4", "D2", "L6"],
		["U9", "R7", "D1", "L3"],
		["F1", "F3", "F9", "F7"],
		["F2", "F6", "F8", "F4"],
	],
	[FACES.D]: [
		["R7", "B7", "L7", "F7"],
		["R8", "B8", "L8", "F8"],
		["R9", "B9", "L9", "F9"],
		["D1", "D3", "D9", "D7"],
		["D2", "D6", "D8", "D4"],
	],
	[FACES.L]: [
		["U1", "F1", "D1", "B9"],
		["U4", "F4", "D4", "B6"],
		["U7", "F7", "D7", "B3"],
		["L1", "L3", "L9", "L7"],
		["L2", "L6", "L8", "L4"],
	],
	[FACES.B]: [
		["U1", "L7", "D9", "R3"],
		["U2", "L4", "D8", "R6"],
		["U3", "L1", "D7", "R9"],
		["B1", "B3", "B9", "B7"],
		["B2", "B6", "B8", "B4"],
	],
};

type Transfer = readonly [to: FaceletName, from: FaceletName];

/** 回転量ごとの、1 つの巡回での移動先と移動元。180° は 2 つ先、反時計回り 90° は 3 つ先へ移る。 */
const TRANSFERS_BY_TURN: Readonly<
	Record<Turn, (cycle: Cycle) => readonly Transfer[]>
> = {
	1: ([a, b, c, d]) => [
		[b, a],
		[c, b],
		[d, c],
		[a, d],
	],
	2: ([a, b, c, d]) => [
		[c, a],
		[d, b],
		[a, c],
		[b, d],
	],
	3: ([a, b, c, d]) => [
		[d, a],
		[a, b],
		[b, c],
		[c, d],
	],
};

/** フェイスレットの名前。並びの位置が、9 × 面の番号 + (マスの番号 − 1) になる。 */
const FACELET_NAMES = FACE_NAMES.flatMap((face) =>
	NUMBERS.map((number): FaceletName => `${face}${number}`),
);

const permutationOf = (face: Face, turn: Turn): Permutation => {
	const sources = new Map(
		CLOCKWISE_CYCLES[face].flatMap(TRANSFERS_BY_TURN[turn]),
	);
	return FACELET_NAMES.map((name) =>
		FACELET_NAMES.indexOf(sources.get(name) ?? name),
	);
};

/** Move ID 順の置換表。モジュールの評価時に作るので、計測区間には入らない。 */
export const PERMUTATIONS: readonly Permutation[] = MOVE_NAMES.map((name) =>
	permutationOf(faceOf(MOVES[name]), turnOf(MOVES[name])),
);
