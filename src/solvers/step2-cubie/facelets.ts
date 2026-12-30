// フェイスレット文字列への変換（ARCHITECTURE.md 4.4）。連続回転の最後に 1 回だけ使う。

import type { FaceletString } from "../../domain/facelet.ts";
import { toFaceletString } from "../../domain/facelet.ts";
import type { FaceName } from "../../domain/move.ts";
import { FACE_NAMES } from "../../domain/move.ts";
import type { State } from "./state.ts";

const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
type FaceletName = `${FaceName}${(typeof NUMBERS)[number]}`;

/** 1 つの位置を作るマス。並び順が、向きの番号になる。面の文字をつなぐと、パーツの名前になる。 */
type Place = readonly FaceletName[];

/** コーナーの番号順。 */
const CORNER_PLACES: readonly Place[] = [
	["U9", "R1", "F3"],
	["U7", "F1", "L3"],
	["U1", "L1", "B3"],
	["U3", "B1", "R3"],
	["D3", "F9", "R7"],
	["D1", "L9", "F7"],
	["D7", "B9", "L7"],
	["D9", "R9", "B7"],
];

/** エッジの番号順。 */
const EDGE_PLACES: readonly Place[] = [
	["U6", "R2"],
	["U8", "F2"],
	["U4", "L2"],
	["U2", "B2"],
	["D6", "R8"],
	["D2", "F8"],
	["D4", "L8"],
	["D8", "B8"],
	["F6", "R4"],
	["F4", "L6"],
	["B6", "L4"],
	["B4", "R6"],
];

/** 文字列に並べる順。 */
const FACELET_NAMES = FACE_NAMES.flatMap((face) =>
	NUMBERS.map((number): FaceletName => `${face}${number}`),
);

/** マスと、そこに見える色（面の文字）。 */
type Sticker = readonly [facelet: FaceletName, color: string];

const CENTERS = FACE_NAMES.map((face): Sticker => [`${face}5`, face]);

/** 状態と表の長さはそろっているので、範囲の外を読むことはない。 */
const at = <Value>(values: readonly Value[], index: number): Value => {
	const value = values[index];
	if (value === undefined) {
		throw new RangeError(`範囲の外の添字です: ${index}`);
	}
	return value;
};

/** 向き o のパーツの n 番目の色は、その位置の (n + o) 番目のマスに見える。 */
const stickersOf = (
	places: readonly Place[],
	cubies: readonly number[],
	orientations: readonly number[],
): readonly Sticker[] =>
	places.flatMap((place, position) => {
		const home = at(places, at(cubies, position));
		const orientation = at(orientations, position);
		return home.map(
			(facelet, n): Sticker => [
				at(place, (n + orientation) % place.length),
				facelet.charAt(0),
			],
		);
	});

export const formatState = (state: State): FaceletString => {
	const colors = new Map([
		...CENTERS,
		...stickersOf(CORNER_PLACES, state.cp, state.co),
		...stickersOf(EDGE_PLACES, state.ep, state.eo),
	]);
	return toFaceletString(
		FACELET_NAMES.map((name) => colors.get(name)).join(""),
	);
};
