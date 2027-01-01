import { describe, expect, it } from "vitest";
import { FACE_NAMES } from "../move.ts";
import { ROTATION_VECTORS } from "../vectors.ts";
import { EDITABLE_CELLS } from "./model.ts";
import type { PieceGroup } from "./pieces.ts";
import { CORNERS, EDGES, placementsMatching } from "./pieces.ts";

/** ARCHITECTURE.md 4.4 の表の、名前とフェイスレットの行。 */
const CORNER_TABLE = [
	"URF: U9 R1 F3",
	"UFL: U7 F1 L3",
	"ULB: U1 L1 B3",
	"UBR: U3 B1 R3",
	"DFR: D3 F9 R7",
	"DLF: D1 L9 F7",
	"DBL: D7 B9 L7",
	"DRB: D9 R9 B7",
];
const EDGE_TABLE = [
	"UR: U6 R2",
	"UF: U8 F2",
	"UL: U4 L2",
	"UB: U2 B2",
	"DR: D6 R8",
	"DF: D2 F8",
	"DL: D4 L8",
	"DB: D8 B8",
	"FR: F6 R4",
	"FL: F4 L6",
	"BL: B6 L4",
	"BR: B4 R6",
];

const nameOfCell = (cell: number): string =>
	`${FACE_NAMES[Math.floor(cell / 9)]}${(cell % 9) + 1}`;

const tableOf = ({ places }: PieceGroup): readonly string[] =>
	places.map(
		({ colors, cells }) =>
			`${colors.join("")}: ${cells.map(nameOfCell).join(" ")}`,
	);

it("ARCHITECTURE.md 4.4 の表と一致する", () => {
	expect(tableOf(CORNERS)).toEqual(CORNER_TABLE);
	expect(tableOf(EDGES)).toEqual(EDGE_TABLE);
});

it("中央以外の 48 マスを、1 回ずつ使う", () => {
	const cells = [...CORNERS.places, ...EDGES.places].flatMap(
		(place) => place.cells,
	);
	expect(cells.toSorted((a, b) => a - b)).toEqual(EDITABLE_CELLS);
});

describe("色の組からの読み取り", () => {
	const read = (group: PieceGroup, facelets: string) =>
		group.places.map(({ cells }) =>
			placementsMatching(
				group,
				cells.map(
					(cell) => FACE_NAMES.find((name) => name === facelets[cell]) ?? null,
				),
			).map(({ piece, orientation }) => ({ piece, orientation })),
		);

	// 期待値は、ARCHITECTURE.md 4.5 の 2 ワードから、スロットごとに取り出す。
	const slots = (word: bigint, count: number, pieceBits: number) =>
		Array.from({ length: count }, (_, position) => {
			const slot = Number((word >> BigInt(5 * position)) & 31n);
			return [
				{
					piece: slot % 2 ** pieceBits,
					orientation: Math.floor(slot / 2 ** pieceBits),
				},
			];
		});

	it.each(ROTATION_VECTORS)(
		"「$scramble」のパーツと向きが、2 ワードの値と一致する",
		({ facelets, words }) => {
			expect(read(CORNERS, facelets)).toEqual(slots(words.corners, 8, 3));
			expect(read(EDGES, facelets)).toEqual(slots(words.edges, 12, 4));
		},
	);

	it("未選択のマスがあれば、食い違わない置き方をすべて返す", () => {
		expect(placementsMatching(CORNERS, [null, null, null])).toHaveLength(24);
		expect(placementsMatching(EDGES, [null, null])).toHaveLength(24);
		expect(
			placementsMatching(EDGES, [null, "U"]).map(({ visible }) =>
				visible.join(""),
			),
		).toEqual(["RU", "FU", "LU", "BU"]);
	});
});
