// コーナー 8 個とエッジ 12 個の表と、色の組からパーツと向きを読み取る処理（ARCHITECTURE.md 4.4）。

import type { FaceName } from "../move.ts";
import type { EditableCell, PieceColors } from "./model.ts";

/** 番号は、位置と、そこを定位置とするパーツに共通である。 */
type Place = {
	/** パーツの色。名前の文字の順。 */
	readonly colors: PieceColors;
	/** 位置を作るマス。colors と同じ順に並び、並び順が向きの番号になる。 */
	readonly cells: readonly EditableCell[];
};

/** コーナーの番号順。 */
const CORNER_PLACES: readonly Place[] = [
	{ colors: ["U", "R", "F"], cells: [8, 9, 20] },
	{ colors: ["U", "F", "L"], cells: [6, 18, 38] },
	{ colors: ["U", "L", "B"], cells: [0, 36, 47] },
	{ colors: ["U", "B", "R"], cells: [2, 45, 11] },
	{ colors: ["D", "F", "R"], cells: [29, 26, 15] },
	{ colors: ["D", "L", "F"], cells: [27, 44, 24] },
	{ colors: ["D", "B", "L"], cells: [33, 53, 42] },
	{ colors: ["D", "R", "B"], cells: [35, 17, 51] },
];

/** エッジの番号順。 */
const EDGE_PLACES: readonly Place[] = [
	{ colors: ["U", "R"], cells: [5, 10] },
	{ colors: ["U", "F"], cells: [7, 19] },
	{ colors: ["U", "L"], cells: [3, 37] },
	{ colors: ["U", "B"], cells: [1, 46] },
	{ colors: ["D", "R"], cells: [32, 16] },
	{ colors: ["D", "F"], cells: [28, 25] },
	{ colors: ["D", "L"], cells: [30, 43] },
	{ colors: ["D", "B"], cells: [34, 52] },
	{ colors: ["F", "R"], cells: [23, 12] },
	{ colors: ["F", "L"], cells: [21, 41] },
	{ colors: ["B", "L"], cells: [50, 39] },
	{ colors: ["B", "R"], cells: [48, 14] },
];

/** 1 つの位置への、パーツの置き方。 */
export type Placement = {
	readonly piece: number;
	readonly orientation: number;
	/** 位置のマスの順に見える色。 */
	readonly visible: PieceColors;
};

/** コーナーとエッジのどちらか一方。 */
export type PieceGroup = {
	readonly places: readonly Place[];
	/** 1 個のパーツが取れる向きの数。向きの総和は、これを法として数える。 */
	readonly orientationCount: number;
	/** 1 つの位置への置き方のすべて。どの位置でも同じである。 */
	readonly placements: readonly Placement[];
};

const groupOf = (
	places: readonly Place[],
	orientationCount: number,
): PieceGroup => ({
	places,
	orientationCount,
	placements: places.flatMap(({ colors }, piece) =>
		// 向き o のパーツの n 番目の色は、位置の (n + o) 番目のマスに見える。
		colors.map((_, orientation) => ({
			piece,
			orientation,
			visible: [
				...colors.slice(orientationCount - orientation),
				...colors.slice(0, orientationCount - orientation),
			],
		})),
	),
});

export const CORNERS = groupOf(CORNER_PLACES, 3);
export const EDGES = groupOf(EDGE_PLACES, 2);

/** 1 つの位置の入力。位置のマスの順に並べる。未選択は null。 */
export type Entry = readonly (FaceName | null)[];

/** 入力済みの色と食い違わない置き方。 */
export const placementsMatching = (
	group: PieceGroup,
	entry: Entry,
): readonly Placement[] =>
	group.placements.filter(({ visible }) =>
		visible.every((color, n) => entry[n] === null || entry[n] === color),
	);
