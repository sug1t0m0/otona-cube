import { describe, expect, it } from "vitest";
import { isFaceletString, SOLVED_FACELETS } from "../facelet.ts";
import { FACE_NAMES } from "../move.ts";
import type { ValidityCondition } from "../vectors.ts";
import { INVALID_STATE_VECTORS, ROTATION_VECTORS } from "../vectors.ts";
import { clearColor, createInput, setColor } from "./edit.ts";
import { confirmInput, inspectInput } from "./inspect.ts";
import type { CheckId, CheckStatus, CubeInput } from "./model.ts";
import { CHECK_IDS, EDITABLE_CELLS } from "./model.ts";
import { CORNERS, EDGES } from "./pieces.ts";

/** 文字列の色を、中央以外のマスに入れる。色の文字でない位置は未選択のままにする。 */
const inputFrom = (facelets: string): CubeInput =>
	EDITABLE_CELLS.reduce((input, cell) => {
		const color = FACE_NAMES.find((name) => name === facelets[cell]);
		return color === undefined ? input : setColor(input, cell, color);
	}, createInput());

/** to[n] のマスに、from[n] のマスの色を移す。 */
const moveColors = (
	facelets: string,
	from: readonly number[],
	to: readonly number[],
): string =>
	[...facelets]
		.map((color, cell) => facelets[from[to.indexOf(cell)] ?? cell] ?? color)
		.join("");

const rotated = <Value>(values: readonly Value[], count: number) => [
	...values.slice(count),
	...values.slice(0, count),
];

/** 位置 a と位置 b のパーツを、向きを保って入れ替える。 */
const swapPieces = (
	facelets: string,
	a: readonly number[],
	b: readonly number[],
): string => moveColors(facelets, [...a, ...b], [...b, ...a]);

const blank = (facelets: string, cells: readonly number[]): string =>
	[...facelets]
		.map((color, cell) => (cells.includes(cell) ? "." : color))
		.join("");

const statusesOf = (facelets: string) =>
	Object.fromEntries(
		inspectInput(inputFrom(facelets)).checks.map(({ id, status }) => [
			id,
			status,
		]),
	);
const conflictsOf = (facelets: string) =>
	inspectInput(inputFrom(facelets)).checks.flatMap(
		({ conflicts }) => conflicts,
	);

const ALL_SATISFIED: Readonly<Record<CheckId, CheckStatus>> = {
	"color-count": "satisfied",
	pieces: "satisfied",
	"edge-orientation": "satisfied",
	"corner-orientation": "satisfied",
	"permutation-parity": "satisfied",
};

const cornerCells = CORNERS.places.map(({ cells }) => cells);
const edgeCells = EDGES.places.map(({ cells }) => cells);
const pairsOf = <Value>(values: readonly Value[]) =>
	values.flatMap((a, index) =>
		values.slice(index + 1).map((b) => [a, b] as const),
	);

describe.each(ROTATION_VECTORS)(
	"到達可能な状態「$scramble」",
	({ facelets }) => {
		it("矛盾なしと判定し、同じ文字列に確定する", () => {
			expect(inspectInput(inputFrom(facelets))).toEqual({
				complete: true,
				checks: CHECK_IDS.map((id) => ({
					id,
					status: "satisfied",
					conflicts: [],
				})),
			});
			const confirmed = confirmInput(inputFrom(facelets));
			expect(confirmed).toBe(facelets);
			expect(isFaceletString(confirmed ?? "")).toBe(true);
		});

		it("どのエッジ 1 個を反転しても、エッジの向きだけが違反になる", () => {
			for (const cells of edgeCells) {
				const flipped = moveColors(facelets, cells, rotated(cells, 1));
				expect(statusesOf(flipped)).toEqual({
					...ALL_SATISFIED,
					"edge-orientation": "violated",
				});
				expect(conflictsOf(flipped)).toEqual([
					{ kind: "edge-orientation", cells: [] },
				]);
				expect(confirmInput(inputFrom(flipped))).toBeNull();
			}
		});

		it("どのコーナー 1 個をどちらにねじっても、コーナーの向きだけが違反になる", () => {
			for (const cells of cornerCells) {
				for (const count of [1, 2]) {
					const twisted = moveColors(facelets, cells, rotated(cells, count));
					expect(statusesOf(twisted)).toEqual({
						...ALL_SATISFIED,
						"corner-orientation": "violated",
					});
					expect(conflictsOf(twisted)).toEqual([
						{ kind: "corner-orientation", cells: [] },
					]);
					expect(confirmInput(inputFrom(twisted))).toBeNull();
				}
			}
		});

		it("どの 2 パーツを入れ替えても、置換の偶奇だけが違反になる", () => {
			for (const [a, b] of [...pairsOf(cornerCells), ...pairsOf(edgeCells)]) {
				const swapped = swapPieces(facelets, a, b);
				expect(statusesOf(swapped)).toEqual({
					...ALL_SATISFIED,
					"permutation-parity": "violated",
				});
				expect(conflictsOf(swapped)).toEqual([
					{ kind: "permutation-parity", cells: [] },
				]);
				expect(confirmInput(inputFrom(swapped))).toBeNull();
			}
		});
	},
);

// Rust の engine の検査と一致することは、同じベクタとの照合で確かめる（ARCHITECTURE.md 3.7）。
describe("正当性のテストベクタ", () => {
	// センターは入力できないので、センターのベクタは対象にしない。
	const invalidVectors = INVALID_STATE_VECTORS.flatMap(
		({ violates, ...vector }) =>
			violates === "center" ? [] : [{ ...vector, violates }],
	);

	/** 条件に当たる検査の項目（ARCHITECTURE.md 4.4）。 */
	const CHECKS_BY_CONDITION: Readonly<
		Record<ValidityCondition, readonly CheckId[]>
	> = {
		1: ["color-count", "pieces"],
		2: ["color-count", "pieces"],
		3: ["corner-orientation"],
		4: ["edge-orientation"],
		5: ["permutation-parity"],
	};

	it("正当の 10 本と不正の 8 本を対象にする", () => {
		expect(ROTATION_VECTORS).toHaveLength(10);
		expect(invalidVectors).toHaveLength(8);
	});

	it.each(ROTATION_VECTORS)("正当:「$scramble」を確定する", ({ facelets }) => {
		expect(confirmInput(inputFrom(facelets))).toBe(facelets);
	});

	it.each(invalidVectors)(
		"不正: $description は、条件 $violates に当たる項目だけを満たさず、確定しない",
		({ violates, hasUnknownPiece, facelets }) => {
			const input = inputFrom(facelets);
			const violated = inspectInput(input).checks.filter(
				({ status }) => status === "violated",
			);
			expect(violated).not.toHaveLength(0);
			expect(CHECKS_BY_CONDITION[violates]).toEqual(
				expect.arrayContaining(violated.map(({ id }) => id)),
			);
			expect(
				violated
					.flatMap(({ conflicts }) => conflicts)
					.some(({ kind }) => kind === "unknown-piece"),
			).toBe(hasUnknownPiece);
			expect(confirmInput(input)).toBeNull();
		},
	);
});

describe("違反の組み合わせ", () => {
	const [cornerA = [], cornerB = []] = cornerCells;
	const [edgeA = [], edgeB = []] = edgeCells;
	const flip = (facelets: string, cells: readonly number[]) =>
		moveColors(facelets, cells, rotated(cells, 1));

	it("向きと置換の違反を、それぞれ検出する", () => {
		const broken = flip(
			flip(swapPieces(SOLVED_FACELETS, edgeA, edgeB), edgeA),
			cornerA,
		);
		expect(statusesOf(broken)).toEqual({
			...ALL_SATISFIED,
			"edge-orientation": "violated",
			"corner-orientation": "violated",
			"permutation-parity": "violated",
		});
	});

	it.each([
		["エッジ 2 個の反転", flip(flip(SOLVED_FACELETS, edgeA), edgeB)],
		[
			"コーナー 2 個の逆向きのねじれ",
			flip(flip(flip(SOLVED_FACELETS, cornerA), cornerB), cornerB),
		],
		[
			"コーナー 2 個とエッジ 2 個の入れ替え",
			swapPieces(swapPieces(SOLVED_FACELETS, edgeA, edgeB), cornerA, cornerB),
		],
	])("%s は、打ち消し合うので矛盾にならない", (_, facelets) => {
		expect(statusesOf(facelets)).toEqual(ALL_SATISFIED);
		expect(confirmInput(inputFrom(facelets))).toBe(facelets);
	});
});

describe("枚数とパーツの矛盾", () => {
	it("9 枚を超えた色と、中央を含むその色のマスを示す", () => {
		// U9 の色を D にする。
		const facelets = `${SOLVED_FACELETS.slice(0, 8)}D${SOLVED_FACELETS.slice(9)}`;
		expect(statusesOf(facelets)).toMatchObject({
			"color-count": "violated",
			pieces: "violated",
		});
		expect(conflictsOf(facelets)[0]).toEqual({
			kind: "color-excess",
			color: "D",
			cells: [8, 27, 28, 29, 30, 31, 32, 33, 34, 35],
		});
	});

	it.each([
		["向かい合う面の色", { 5: "U", 10: "D" }, [5, 10]],
		["同じ色", { 5: "U", 10: "U" }, [5, 10]],
		[
			"コーナーの 2 マスだけでも、向かい合う面の色",
			{ 8: "U", 20: "D" },
			[8, 20],
		],
	] as const)(
		"実在しない色の組（%s）と、その位置の入力済みのマスを示す",
		(_, colors, cells) => {
			const input: CubeInput = { ...createInput(), ...colors };
			expect(inspectInput(input).checks[1]).toEqual({
				id: "pieces",
				status: "violated",
				conflicts: [{ kind: "unknown-piece", mismatch: "colors", cells }],
			});
		},
	);

	it("コーナーの配色の順が逆なら、色の組の間違いと区別する", () => {
		// URF の R1 と F3 の色を入れ替える。各色の枚数は変わらない。
		const mirrored = moveColors(SOLVED_FACELETS, [9, 20], [20, 9]);
		expect(statusesOf(mirrored)).toEqual({
			"color-count": "satisfied",
			pieces: "violated",
			"edge-orientation": "satisfied",
			"corner-orientation": "undetermined",
			"permutation-parity": "undetermined",
		});
		expect(conflictsOf(mirrored)).toEqual([
			{ kind: "unknown-piece", mismatch: "order", cells: [8, 9, 20] },
		]);
	});

	it("枚数が合っていても、同じパーツの重複を、組ごとに示す", () => {
		// UF を UR に、DR を DF に変える。R と F の枚数は打ち消し合う。
		const duplicated = moveColors(SOLVED_FACELETS, [10, 25], [19, 16]);
		expect(statusesOf(duplicated)).toEqual({
			"color-count": "satisfied",
			pieces: "violated",
			"edge-orientation": "undetermined",
			"corner-orientation": "satisfied",
			"permutation-parity": "undetermined",
		});
		expect(conflictsOf(duplicated)).toEqual([
			{ kind: "piece-shortage", pieces: [["U", "R"]], cells: [5, 10, 7, 19] },
			{ kind: "piece-shortage", pieces: [["D", "F"]], cells: [32, 16, 28, 25] },
		]);
	});

	it("入力の途中でも、パーツが足りなくなれば、候補のパーツと該当するマスを示す", () => {
		// U の色を持つコーナーは 4 個なのに、5 つの位置に U を入れる。
		const input: CubeInput = {
			...createInput(),
			8: "U",
			6: "U",
			0: "U",
			2: "U",
			29: "U",
		};
		expect(inspectInput(input).checks[1]?.conflicts).toEqual([
			{
				kind: "piece-shortage",
				pieces: [
					["U", "R", "F"],
					["U", "F", "L"],
					["U", "L", "B"],
					["U", "B", "R"],
				],
				cells: [8, 6, 0, 2, 29],
			},
		]);
	});

	it("実在しない色の組と、ほかの位置での重複を、両方示す", () => {
		const input: CubeInput = {
			...createInput(),
			5: "U",
			10: "D",
			7: "U",
			19: "F",
			3: "F",
			37: "U",
		};
		expect(inspectInput(input).checks[1]?.conflicts).toEqual([
			{ kind: "unknown-piece", mismatch: "colors", cells: [5, 10] },
			{ kind: "piece-shortage", pieces: [["U", "F"]], cells: [7, 19, 3, 37] },
		]);
	});
});

describe("入力の途中の検査", () => {
	it("初期状態では、どの項目もまだ決まらない", () => {
		expect(inspectInput(createInput())).toEqual({
			complete: false,
			checks: CHECK_IDS.map((id) => ({
				id,
				status: "undetermined",
				conflicts: [],
			})),
		});
	});

	it("コーナーが未選択でも、そろったエッジの向きは判定する", () => {
		const edgesOnly = blank(SOLVED_FACELETS, cornerCells.flat());
		expect(statusesOf(edgesOnly)).toEqual({
			"color-count": "undetermined",
			pieces: "undetermined",
			"edge-orientation": "satisfied",
			"corner-orientation": "undetermined",
			"permutation-parity": "undetermined",
		});
		const [edge = []] = edgeCells;
		expect(
			statusesOf(moveColors(edgesOnly, edge, rotated(edge, 1))),
		).toMatchObject({ "edge-orientation": "violated" });
	});

	it("最後の 1 マスが未選択でも、残りで決まる矛盾は検出する", () => {
		const [cornerA = [], cornerB = []] = cornerCells;
		const swapped = swapPieces(SOLVED_FACELETS, cornerA, cornerB);
		expect(statusesOf(blank(swapped, [5]))).toEqual({
			"color-count": "undetermined",
			pieces: "undetermined",
			"edge-orientation": "satisfied",
			"corner-orientation": "satisfied",
			"permutation-parity": "violated",
		});
	});

	it("向きの条件と合わせて初めて決まる偶奇の矛盾も検出する", () => {
		// ULB の位置は L だけ、DBL の位置は B だけを残す。2 つのパーツは入れ替えても色が合うが、
		// 入れ替えると向きの総和が 1 になる。向きの条件を満たす埋め方は、入れ替えないものだけである。
		const facelets = blank(SOLVED_FACELETS, [0, 47, 33, 42]);
		expect(statusesOf(facelets)).toMatchObject({
			"corner-orientation": "undetermined",
			"permutation-parity": "satisfied",
		});
		const [edgeA = [], edgeB = []] = edgeCells;
		const swapped = swapPieces(facelets, edgeA, edgeB);
		expect(statusesOf(swapped)).toMatchObject({
			"corner-orientation": "undetermined",
			"permutation-parity": "violated",
		});
		expect(conflictsOf(swapped)).toEqual([
			{ kind: "permutation-parity", cells: [] },
		]);
	});
});

describe("確定", () => {
	it.each(EDITABLE_CELLS)("マス %i だけが未選択なら確定しない", (cell) => {
		const input = clearColor(inputFrom(SOLVED_FACELETS), cell);
		expect(inspectInput(input).complete).toBe(false);
		expect(confirmInput(input)).toBeNull();
	});

	it("初期状態と、1 色で埋めた状態は確定しない", () => {
		expect(confirmInput(createInput())).toBeNull();
		expect(confirmInput(inputFrom("U".repeat(54)))).toBeNull();
	});
});
