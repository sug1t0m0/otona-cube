// 54 文字の文字列への変換（ARCHITECTURE.md 4.4、docs/experiments/README.md 2.2）。連続回転の最後に 1 回だけ使う。

import type { FaceName } from "../../domain/move.ts";
import { FACE_NAMES } from "../../domain/move.ts";
import { at } from "./at.ts";
import type { State } from "./state.ts";
import { SLOT_SHIFTS } from "./state.ts";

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

/** マスと、そこに置く文字。 */
type Sticker = readonly [facelet: FaceletName, letter: string];

const CENTERS = FACE_NAMES.map((face): Sticker => [`${face}5`, face]);

/** 置く文字が定まらないマスに置く。 */
const UNKNOWN = "?";

/**
 * 先頭から count 個の位置のスロットを読む。
 * applyTable と同じ式を使う。ここだけ正しく読むと、適用が見ている値と、出力が食い違う。
 */
export const readSlots = (word: number, count: number): readonly number[] =>
	SLOT_SHIFTS.slice(0, count).map((shift) => (word >> shift) & 31);

/** スロットから取り出した番号と向き。どちらも、正準な範囲に収まるとは限らない。 */
type Cubie = { readonly number: number; readonly orientation: number };

/**
 * 向き o のパーツの n 番目の色は、その位置の (n + o) 番目のマスに見える。
 * 番号か向きが正準でなければ、その位置のマスのすべてに UNKNOWN を置く。
 */
const stickersOf = (
	places: readonly Place[],
	cubies: readonly Cubie[],
): readonly Sticker[] =>
	places.flatMap((place, position) => {
		const { number, orientation } = at(cubies, position);
		const home = places[number];
		if (home === undefined || orientation >= place.length) {
			return place.map((facelet): Sticker => [facelet, UNKNOWN]);
		}
		return home.map(
			(facelet, n): Sticker => [
				at(place, (n + orientation) % place.length),
				facelet.charAt(0),
			],
		);
	});

/** 常に 54 文字で、各文字は面の文字か UNKNOWN である。例外は投げない。 */
export const formatState = ({ corners, edges }: State): string => {
	const letters = new Map([
		...CENTERS,
		...stickersOf(
			CORNER_PLACES,
			readSlots(corners, CORNER_PLACES.length).map((slot) => ({
				number: slot & 7,
				orientation: slot >> 3,
			})),
		),
		...stickersOf(
			EDGE_PLACES,
			readSlots(edges, EDGE_PLACES.length).map((slot) => ({
				number: slot & 15,
				orientation: slot >> 4,
			})),
		),
	]);
	return FACELET_NAMES.map((name) => letters.get(name)).join("");
};
