import { describe, expect, it } from "vitest";
import { CELLS } from "../../domain/cube-input/model.ts";
import { FACE_NAMES } from "../../domain/move.ts";
import { cellName } from "./labels.ts";
import type { Point, Position, Side, ViewTurn } from "./projection.ts";
import {
	HALF_HEIGHT,
	HALF_WIDTH,
	rhombiOf,
	SIDES,
	sideOf,
	stickersOf,
	visibleFaces,
} from "./projection.ts";

// ARCHITECTURE.md 4.4 の表。1 つの位置を構成するフェイスレットの組である。
const CORNER_PLACES = [
	["U9", "R1", "F3"],
	["U7", "F1", "L3"],
	["U1", "L1", "B3"],
	["U3", "B1", "R3"],
	["D3", "F9", "R7"],
	["D1", "L9", "F7"],
	["D7", "B9", "L7"],
	["D9", "R9", "B7"],
] as const;
const EDGE_PLACES = [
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
] as const;

const TURNS: readonly ViewTurn[] = [0, 1, 2];
const VIEWS = SIDES.flatMap((side) => TURNS.map((turn) => ({ side, turn })));

const pairName = (a: string, b: string): string => [a, b].toSorted().join("-");

/** 面をまたいで辺を共有する 2 マスの組。立方体の 12 本の辺に 3 組ずつある。 */
const NEIGHBORS: readonly string[] = [
	...CORNER_PLACES.flatMap(([a, b, c]) => [
		pairName(a, b),
		pairName(b, c),
		pairName(c, a),
	]),
	...EDGE_PLACES.map(([a, b]) => pairName(a, b)),
].toSorted();

type Shape = {
	readonly name: string;
	readonly corners: readonly string[];
};
const keyOf = (values: Position | Point): string =>
	values
		.map((value) => value.toFixed(6).replace("-0.000000", "0.000000"))
		.join();

const sharedCorners = (a: Shape, b: Shape): readonly string[] =>
	a.corners.filter((corner) => b.corners.includes(corner));

/** 面の違う 2 マスのうち、角を 2 つ共有する組。 */
const neighborsIn = (shapes: readonly Shape[]): readonly string[] =>
	shapes
		.flatMap((a) =>
			shapes
				.filter((b) => a.name < b.name && a.name.charAt(0) !== b.name.charAt(0))
				.filter((b) => sharedCorners(a, b).length === 2)
				.map((b) => pairName(a.name, b.name)),
		)
		.toSorted();

const CUBE: readonly Shape[] = FACE_NAMES.flatMap(stickersOf).map(
	({ cell, corners }) => ({
		name: cellName(cell),
		corners: corners.map(keyOf),
	}),
);
const shapesOf = (side: Side, turn: ViewTurn): readonly Shape[] =>
	rhombiOf(side, turn).map(({ cell, corners }) => ({
		name: cellName(cell),
		corners: corners.map(keyOf),
	}));

const centersOf = (side: Side, turn: ViewTurn): ReadonlyMap<string, Point> =>
	new Map(
		rhombiOf(side, turn).map(({ cell, center }) => [cellName(cell), center]),
	);

const distance = (a: Point, b: Point): number =>
	Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("立方体の上のマスの位置", () => {
	it("54 マスを、マスの番号順に 1 回ずつ置く", () => {
		expect(
			FACE_NAMES.flatMap(stickersOf).map(({ cell }) => cell),
		).toStrictEqual([...CELLS]);
	});

	it("面をまたいで辺を共有する組が、コーナーとエッジの表と一致する", () => {
		expect(NEIGHBORS).toHaveLength(36);
		expect(neighborsIn(CUBE)).toStrictEqual(NEIGHBORS);
	});

	it("コーナーの 3 マスは、立方体の 1 つの頂点を共有する", () => {
		const vertices = CORNER_PLACES.map((names) => {
			const [a, b, c] = names.map((name) =>
				CUBE.find((shape) => shape.name === name),
			);
			return a?.corners.filter(
				(corner) => b?.corners.includes(corner) && c?.corners.includes(corner),
			);
		});
		expect(vertices.map((shared) => shared?.length)).toStrictEqual(
			CORNER_PLACES.map(() => 1),
		);
		expect(new Set(vertices.flat()).size).toBe(8);
	});
});

describe("対角ビューへの投影", () => {
	it("表側は U・R・F、裏側は D・L・B の 27 マスで、合わせて 54 マスを 1 回ずつ扱う", () => {
		const [front, back] = SIDES.map((side) =>
			rhombiOf(side, 0).map(({ cell }) => cell),
		);
		expect(front).toStrictEqual(CELLS.slice(0, 27));
		expect(back).toStrictEqual(CELLS.slice(27));
	});

	it("マスが見える側を返す", () => {
		for (const side of SIDES) {
			expect(rhombiOf(side, 0).every(({ cell }) => sideOf(cell) === side)).toBe(
				true,
			);
		}
	});

	it.each(VIEWS)(
		"$side を $turn 回回しても、同じ 27 マスが、辺の隣接を保つ",
		({ side, turn }) => {
			const shapes = shapesOf(side, turn);
			expect(shapes.map(({ name }) => name)).toStrictEqual(
				shapesOf(side, 0).map(({ name }) => name),
			);
			const names = shapes.map(({ name }) => name);
			const visible = NEIGHBORS.filter((pair) =>
				pair.split("-").every((name) => names.includes(name)),
			);
			// 見える辺は 3 本で、それぞれに 3 組ある。
			expect(visible).toHaveLength(9);
			expect(neighborsIn(shapes)).toStrictEqual(visible);
		},
	);

	it.each(VIEWS)(
		"$side を $turn 回回しても、正面の頂点には同じ 3 マスだけが集まる",
		({ side, turn }) => {
			const atCenter = shapesOf(side, turn)
				.filter(({ corners }) => corners.includes(keyOf([0, 0])))
				.map(({ name }) => name);
			expect(atCenter).toStrictEqual(
				side === "front" ? ["U9", "R1", "F3"] : ["D7", "L7", "B9"],
			);
		},
	);

	it.each(VIEWS)(
		"$side の $turn 回の向きで、どのマスも、裏返らずに、同じ大きさのひし形になる",
		({ side, turn }) => {
			for (const { corners } of rhombiOf(side, turn)) {
				const [a, b, c, d] = corners;
				for (const length of [
					distance(a, b),
					distance(b, c),
					distance(c, d),
					distance(d, a),
				]) {
					expect(length).toBeCloseTo(2);
				}
				const diagonals = [distance(a, c), distance(b, d)];
				expect(Math.min(...diagonals)).toBeCloseTo(2);
				expect(Math.max(...diagonals)).toBeCloseTo(2 * Math.sqrt(3));
				// y が下向きなので、左上、右上、右下の順が時計回りなら正になる。
				const winding =
					(b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
				expect(winding).toBeGreaterThan(0);
			}
		},
	);

	it.each(SIDES)("%s は、1 回ごとに、画面の右回りに 120° 回る", (side) => {
		const angle = (2 * Math.PI) / 3;
		const turned = ([x, y]: Point): Point => [
			x * Math.cos(angle) - y * Math.sin(angle),
			x * Math.sin(angle) + y * Math.cos(angle),
		];
		for (const [before, after] of [
			[0, 1],
			[1, 2],
			[2, 0],
		] as const) {
			const next = centersOf(side, after);
			for (const [name, center] of centersOf(side, before)) {
				expect(distance(turned(center), next.get(name) ?? [9, 9])).toBeCloseTo(
					0,
				);
			}
		}
	});

	it.each(VIEWS)(
		"$side の $turn 回の向きで、3 面の並びが、中央のマスの位置と一致する",
		({ side, turn }) => {
			const centers = centersOf(side, turn);
			const [top, right, left] = visibleFaces(side, turn).map(
				(face) => centers.get(`${face}5`) ?? [0, 0],
			);
			expect(top?.[0]).toBeCloseTo(0);
			expect(top?.[1]).toBeLessThan(0);
			expect(right?.[0]).toBeGreaterThan(0);
			expect(right?.[1]).toBeGreaterThan(0);
			expect(left?.[0]).toBeLessThan(0);
			expect(left?.[1]).toBeGreaterThan(0);
		},
	);

	it("回していないとき、表側は U、裏側は D が上に見える", () => {
		expect(visibleFaces("front", 0)).toStrictEqual(["U", "R", "F"]);
		expect(visibleFaces("back", 0)).toStrictEqual(["D", "B", "L"]);
	});

	it.each(VIEWS)(
		"$side の $turn 回の向きで、外形の端までの長さが定数と一致する",
		({ side, turn }) => {
			const points = rhombiOf(side, turn).flatMap(({ corners }) => corners);
			const xs = points.map(([x]) => x);
			const ys = points.map(([, y]) => y);
			expect(Math.max(...xs)).toBeCloseTo(HALF_WIDTH);
			expect(Math.min(...xs)).toBeCloseTo(-HALF_WIDTH);
			expect(Math.max(...ys)).toBeCloseTo(HALF_HEIGHT);
			expect(Math.min(...ys)).toBeCloseTo(-HALF_HEIGHT);
		},
	);
});
