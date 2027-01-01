// フェイスレット文字列との相互の変換（ARCHITECTURE.md 4.4）。
// 文字列への変換は連続回転の最後に 1 回だけ、文字列からの変換は解法の最初に 1 回だけ使う。

import type { FaceletString } from "../../domain/facelet.ts";
import { toFaceletString } from "../../domain/facelet.ts";
import type { FaceName } from "../../domain/move.ts";
import { FACE_NAMES } from "../../domain/move.ts";
import { at } from "./at.ts";
import type { State } from "./state.ts";
import { pack, SLOT_SHIFTS } from "./state.ts";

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

/** 先頭から count 個の位置のスロットを、applyTable と同じ式で読む。 */
const readSlots = (word: bigint, count: number): readonly bigint[] =>
	SLOT_SHIFTS.slice(0, count).map((shift) => (word >> shift) & 31n);

/** 1 つの位置にあるパーツの番号と向き。配列の添字に使うので、number で持つ。 */
type Cubie = { readonly number: number; readonly orientation: number };

/** 向き o のパーツの n 番目の色は、その位置の (n + o) 番目のマスに見える。 */
const stickersOf = (
	places: readonly Place[],
	cubies: readonly Cubie[],
): readonly Sticker[] =>
	places.flatMap((place, position) => {
		const { number, orientation } = at(cubies, position);
		return at(places, number).map(
			(facelet, n): Sticker => [
				at(place, (n + orientation) % place.length),
				facelet.charAt(0),
			],
		);
	});

export const formatState = ({ corners, edges }: State): FaceletString => {
	const colors = new Map([
		...CENTERS,
		...stickersOf(
			CORNER_PLACES,
			readSlots(corners, CORNER_PLACES.length).map((slot) => ({
				number: Number(slot & 7n),
				orientation: Number(slot >> 3n),
			})),
		),
		...stickersOf(
			EDGE_PLACES,
			readSlots(edges, EDGE_PLACES.length).map((slot) => ({
				number: Number(slot & 15n),
				orientation: Number(slot >> 4n),
			})),
		),
	]);
	return toFaceletString(
		FACELET_NAMES.map((name) => colors.get(name)).join(""),
	);
};

/** 位置に見える色の並びから、そこにあるパーツを引く表。stickersOf と同じ規則で、全パーツの全向きを並べる。 */
const cubiesByColors = (places: readonly Place[]): ReadonlyMap<string, Cubie> =>
	new Map(
		places.flatMap((home, number) =>
			home.map((_, orientation) => {
				const colors = home.map((_, n) =>
					at(home, (n - orientation + home.length) % home.length).charAt(0),
				);
				return [colors.join(""), { number, orientation }] as const;
			}),
		),
	);

const CORNERS_BY_COLORS = cubiesByColors(CORNER_PLACES);
const EDGES_BY_COLORS = cubiesByColors(EDGE_PLACES);

/** 位置の順に、パーツを読み取る。どのパーツにも当たらない位置があれば null を返す。 */
const readCubies = (
	places: readonly Place[],
	cubies: ReadonlyMap<string, Cubie>,
	colorOf: (facelet: FaceletName) => string,
): readonly Cubie[] | null => {
	const read = places.map((place) =>
		cubies.get(place.map((facelet) => colorOf(facelet)).join("")),
	);
	return read.every((cubie) => cubie !== undefined) ? read : null;
};

/**
 * formatState の逆。センターがその面の文字でないか、パーツとして読めない位置があれば null を返す。
 * それ以外の正当性条件（パーツの重複、向きの総和、置換の偶奇）は見ない。
 */
export const parseFacelets = (facelets: FaceletString): State | null => {
	const colorOf = (facelet: FaceletName): string =>
		facelets.charAt(FACELET_NAMES.indexOf(facelet));
	if (CENTERS.some(([facelet, color]) => colorOf(facelet) !== color)) {
		return null;
	}
	const corners = readCubies(CORNER_PLACES, CORNERS_BY_COLORS, colorOf);
	const edges = readCubies(EDGE_PLACES, EDGES_BY_COLORS, colorOf);
	if (corners === null || edges === null) {
		return null;
	}
	return {
		corners: pack(
			corners.map(({ number, orientation }) =>
				BigInt(orientation * 8 + number),
			),
		),
		edges: pack(
			edges.map(({ number, orientation }) => BigInt(orientation * 16 + number)),
		),
	};
};
