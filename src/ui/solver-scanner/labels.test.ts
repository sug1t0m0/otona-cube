import { describe, expect, it } from "vitest";
import type { Conflict } from "../../domain/cube-input/model.ts";
import { CELLS } from "../../domain/cube-input/model.ts";
import { FACE_NAMES, MOVES } from "../../domain/move.ts";
import {
	COLORS,
	cellName,
	cellNames,
	describeConflict,
	describeMove,
} from "./labels.ts";

describe("表示の文言", () => {
	it("面と色の対応は、U 白、R 赤、F 緑、D 黄、L 橙、B 青である", () => {
		expect(
			FACE_NAMES.map((face) => `${face} ${COLORS[face].name}`),
		).toStrictEqual(["U 白", "R 赤", "F 緑", "D 黄", "L 橙", "B 青"]);
	});

	it("マスを、面の文字と 1 から 9 の番号で呼ぶ", () => {
		expect(CELLS.map(cellName)).toStrictEqual(
			FACE_NAMES.flatMap((face) =>
				[1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => `${face}${number}`),
			),
		);
		expect(cellNames([8, 9, 20])).toBe("U9・R1・F3");
	});

	it.each<[string, Conflict]>([
		[
			"白が 10 枚ある。1 つの色は 9 枚までである。",
			{
				kind: "color-excess",
				color: "U",
				cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
			},
		],
		[
			"この色の組み合わせのパーツは存在しない。",
			{ kind: "unknown-piece", mismatch: "colors", cells: [8, 9] },
		],
		[
			"色の組み合わせは合うが、並ぶ順が逆である。この並びのパーツは存在しない。",
			{ kind: "unknown-piece", mismatch: "order", cells: [8, 9, 20] },
		],
		[
			"コーナー（白・赤・緑）は 1 個しかないのに、2 つ以上の位置に要る。",
			{ kind: "piece-shortage", pieces: [["U", "R", "F"]], cells: [8, 9, 20] },
		],
		[
			"該当する位置に入るパーツはエッジ（白・赤）、エッジ（白・青）の 2 個だけで、位置の数に足りない。",
			{
				kind: "piece-shortage",
				pieces: [
					["U", "R"],
					["U", "B"],
				],
				cells: [1, 3, 5],
			},
		],
		[
			"エッジの向きの合計が合わない。エッジが 1 個だけ裏返ったような状態で、正しいキューブを回しても作れない。",
			{ kind: "edge-orientation", cells: [] },
		],
		[
			"コーナーの向きの合計が合わない。コーナーが 1 個だけねじれたような状態で、正しいキューブを回しても作れない。",
			{ kind: "corner-orientation", cells: [] },
		],
		[
			"コーナーとエッジの並びの偶奇が合わない。2 個のパーツだけが入れ替わったような状態で、正しいキューブを回しても作れない。",
			{ kind: "permutation-parity", cells: [] },
		],
	])("矛盾の理由を日本語にする: %s", (text, conflict) => {
		expect(describeConflict(conflict)).toBe(text);
	});

	it("18 種の回転を、回転記号、回す面、向きと角度で表す", () => {
		expect(Object.values(MOVES).map(describeMove)).toStrictEqual(
			FACE_NAMES.flatMap((face) => [
				{ name: face, face, turn: "時計回りに 90°" },
				{ name: `${face}2`, face, turn: "180°" },
				{ name: `${face}'`, face, turn: "反時計回りに 90°" },
			]),
		);
	});
});
