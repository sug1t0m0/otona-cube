// 対角ビューの投影。立方体の頂点を正面に見て、3 面の 27 マスをひし形に写す（ARCHITECTURE.md 4.3）。

import type { Cell } from "../../domain/cube-input/model.ts";
import { CELLS } from "../../domain/cube-input/model.ts";
import type { FaceName } from "../../domain/move.ts";
import { FACES } from "../../domain/move.ts";

/** front は頂点 URF、back は頂点 DBL を正面に見る。 */
export const SIDES = ["front", "back"] as const;
export type Side = (typeof SIDES)[number];

/** 頂点を軸にした向き。画面の右回りに 120° 回した回数で表す。 */
export type ViewTurn = 0 | 1 | 2;

/** 対角ビューに見える 3 面。画面での上、右下、左下の順に並べる。 */
export type VisibleFaces = readonly [
	top: FaceName,
	right: FaceName,
	left: FaceName,
];

/** 回していないときの 3 面。並びは、正面の頂点を外側から見て時計回りになる。 */
const SIDE_FACES = {
	front: ["U", "R", "F"],
	back: ["D", "B", "L"],
} as const satisfies Readonly<Record<Side, VisibleFaces>>;

/** 立方体の中心を原点とする位置。x は R、y は U、z は F の向き。マスの辺の長さは 2 とする。 */
export type Position = readonly [x: number, y: number, z: number];

/** 画面での位置。x は右、y は下の向き。正面の頂点を原点とする。 */
export type Point = readonly [x: number, y: number];

type Quad<Value> = readonly [Value, Value, Value, Value];

/** 展開図での面の置き方。1 番のマスの左上の角と、右と下へ進む向き。 */
type FaceFrame = {
	readonly origin: Position;
	readonly right: Position;
	readonly down: Position;
};

const FACE_FRAMES: Readonly<Record<FaceName, FaceFrame>> = {
	U: { origin: [-3, 3, -3], right: [1, 0, 0], down: [0, 0, 1] },
	R: { origin: [3, 3, 3], right: [0, 0, -1], down: [0, -1, 0] },
	F: { origin: [-3, 3, 3], right: [1, 0, 0], down: [0, -1, 0] },
	D: { origin: [-3, -3, 3], right: [1, 0, 0], down: [0, 0, -1] },
	L: { origin: [-3, 3, -3], right: [0, 0, 1], down: [0, -1, 0] },
	B: { origin: [3, 3, -3], right: [-1, 0, 0], down: [0, -1, 0] },
};

/** 角の順は、展開図での左上、右上、右下、左下。 */
export type Sticker = {
	readonly cell: Cell;
	readonly corners: Quad<Position>;
};

/** 面の 9 マスの、立方体の上での位置。 */
export const stickersOf = (face: FaceName): readonly Sticker[] => {
	const { origin, right, down } = FACE_FRAMES[face];
	const at = (column: number, row: number): Position => [
		origin[0] + 2 * (column * right[0] + row * down[0]),
		origin[1] + 2 * (column * right[1] + row * down[1]),
		origin[2] + 2 * (column * right[2] + row * down[2]),
	];
	return CELLS.filter((cell) => Math.floor(cell / 9) === FACES[face]).map(
		(cell) => {
			const column = cell % 3;
			const row = Math.floor((cell % 9) / 3);
			return {
				cell,
				corners: [
					at(column, row),
					at(column + 1, row),
					at(column + 1, row + 1),
					at(column, row + 1),
				],
			};
		},
	);
};

/** 立方体を半回転し、頂点 DBL を頂点 URF の場所へ移す。D は上、B は右下、L は左下へ来る。 */
const bringBackToFront = ([x, y, z]: Position): Position => [-z, -y, -x];

/** 正面の頂点を軸に、画面の右回りに 120° 回す。上は右下へ、右下は左下へ、左下は上へ移る。 */
const turnPosition = ([x, y, z]: Position): Position => [y, z, x];
const turnFaces = ([top, right, left]: VisibleFaces): VisibleFaces => [
	left,
	top,
	right,
];

const TURN_POSITION = {
	0: (position) => position,
	1: turnPosition,
	2: (position) => turnPosition(turnPosition(position)),
} satisfies Readonly<Record<ViewTurn, (position: Position) => Position>>;

const TURN_FACES = {
	0: (faces) => faces,
	1: turnFaces,
	2: (faces) => turnFaces(turnFaces(faces)),
} satisfies Readonly<Record<ViewTurn, (faces: VisibleFaces) => VisibleFaces>>;

/** 頂点 URF を正面に、U を上に見る等角投影。3 つの軸は、画面の上で 120° ずつ離れる。 */
const project = ([x, y, z]: Position): Point => [
	((x - z) * Math.sqrt(3)) / 2,
	(x + z) / 2 - y,
];

/** 3 面の外形の大きさ。正面の頂点から、左右の端と上下の端までの長さ。 */
export const HALF_WIDTH = 3 * Math.sqrt(3);
export const HALF_HEIGHT = 6;

/** 画面に写した 1 マス。角の順は Sticker と同じ。 */
export type Rhombus = {
	readonly cell: Cell;
	readonly corners: Quad<Point>;
	readonly center: Point;
};

/** 画面での上、右下、左下に見える面。 */
export const visibleFaces = (side: Side, turn: ViewTurn): VisibleFaces =>
	TURN_FACES[turn](SIDE_FACES[side]);

/** 対角ビューに見える 27 マス。マスの番号順に並べる。 */
export const rhombiOf = (side: Side, turn: ViewTurn): readonly Rhombus[] => {
	const toPoint = (position: Position): Point =>
		project(
			TURN_POSITION[turn](
				side === "front" ? position : bringBackToFront(position),
			),
		);
	return SIDE_FACES[side]
		.flatMap(stickersOf)
		.map(({ cell, corners: [a, b, c, d] }): Rhombus => {
			const corners = [toPoint(a), toPoint(b), toPoint(c), toPoint(d)] as const;
			const [start, , opposite] = corners;
			return {
				cell,
				corners,
				center: [(start[0] + opposite[0]) / 2, (start[1] + opposite[1]) / 2],
			};
		})
		.toSorted((a, b) => a.cell - b.cell);
};

/** マスが見える側。 */
export const sideOf = (cell: Cell): Side =>
	SIDE_FACES.front.some((face) => FACES[face] === Math.floor(cell / 9))
		? "front"
		: "back";
