import { describe, expect, it } from "vitest";
import type { FaceName } from "../move.ts";
import { FACE_NAMES } from "../move.ts";
import { ROTATION_VECTORS } from "../vectors.ts";
import { colorChoices } from "./choices.ts";
import { clearColor, createInput, setColor } from "./edit.ts";
import { confirmInput } from "./inspect.ts";
import type { CubeInput, EditableCell } from "./model.ts";
import { CELLS, EDITABLE_CELLS } from "./model.ts";

// 絞り込みの結果を、実装を使わずに求めた答えと照合する。
// 答えは、ARCHITECTURE.md 4.4 の表と正当性条件を、ここで別に書き下して求める。

type Slot = {
	readonly name: string;
	readonly cells: readonly EditableCell[];
};

const cellOf = (facelet: string): EditableCell => {
	const index =
		9 * "URFDLB".indexOf(facelet.charAt(0)) + Number(facelet.charAt(1)) - 1;
	const cell = EDITABLE_CELLS.find((id) => id === index);
	if (cell === undefined) {
		throw new RangeError(`中央以外のマスではありません: ${facelet}`);
	}
	return cell;
};

const slotsOf = (table: readonly string[]): readonly Slot[] =>
	table.map((row) => {
		const [name = "", ...facelets] = row.split(" ");
		return { name, cells: facelets.map(cellOf) };
	});

const CORNER_SLOTS = slotsOf([
	"URF U9 R1 F3",
	"UFL U7 F1 L3",
	"ULB U1 L1 B3",
	"UBR U3 B1 R3",
	"DFR D3 F9 R7",
	"DLF D1 L9 F7",
	"DBL D7 B9 L7",
	"DRB D9 R9 B7",
]);
const EDGE_SLOTS = slotsOf([
	"UR U6 R2",
	"UF U8 F2",
	"UL U4 L2",
	"UB U2 B2",
	"DR D6 R8",
	"DF D2 F8",
	"DL D4 L8",
	"DB D8 B8",
	"FR F6 R4",
	"FL F4 L6",
	"BL B6 L4",
	"BR B4 R6",
]);

/** 位置 slot に置くパーツと向き。 */
type Placed = {
	readonly slot: number;
	readonly piece: number;
	readonly orientation: number;
};

/** パーツ name を向き orientation で置いたときに、位置の index 番目のマスに見える色。 */
const colorAt = (name: string, orientation: number, index: number) => {
	const letter = name.charAt((index - orientation + name.length) % name.length);
	return FACE_NAMES.find((color) => color === letter) ?? null;
};

/** 置換の偶奇。巡回の数から求める。 */
const parityOf = (pieces: readonly number[]): number => {
	const cycleStarts = pieces.filter((_, start) => {
		// start から巡回をたどり、start が最小の番号である巡回だけを数える。
		const visited = pieces.reduce<readonly number[]>(
			(path) => [...path, pieces[path.at(-1) ?? start] ?? start],
			[start],
		);
		return Math.min(...visited) === start;
	});
	return (pieces.length - cycleStarts.length) % 2;
};

/** 向きの総和の余りと、置換の偶奇。 */
const summarize = (placed: readonly Placed[], orientationCount: number) => {
	const inOrder = placed.toSorted((a, b) => a.slot - b.slot);
	const total = inOrder.reduce((sum, { orientation }) => sum + orientation, 0);
	return `${total % orientationCount}/${parityOf(inOrder.map(({ piece }) => piece))}`;
};

/** 向きの総和の条件を満たす結果。偶奇は 2 通りある。 */
const ORIENTED = ["0/0", "0/1"];

/**
 * 入力済みの色に合う置き方を全部試し、向きの総和の条件を満たす「向きの総和の余り/偶奇」を集める。
 * 置き方の残りが少ない位置から順に試す。
 */
const searchOriented = (
	slots: readonly Slot[],
	input: CubeInput,
): ReadonlySet<string> => {
	const orientationCount = slots[0]?.cells.length ?? 0;
	const options = slots.map(({ cells }, slot) =>
		slots.flatMap(({ name }, piece) =>
			cells
				.map((_, orientation): Placed => ({ slot, piece, orientation }))
				.filter(({ orientation }) =>
					cells.every((cell, index) =>
						[null, colorAt(name, orientation, index)].includes(input[cell]),
					),
				),
		),
	);
	const found = new Set<string>();
	const search = (
		placed: readonly Placed[],
		rest: readonly (readonly Placed[])[],
	): void => {
		const [next, ...others] = rest.toSorted((a, b) => a.length - b.length);
		if (next === undefined) {
			found.add(summarize(placed, orientationCount));
			return;
		}
		for (const option of next) {
			// 2 通りともそろえば、残りを試しても答えは変わらない。
			if (ORIENTED.every((key) => found.has(key))) {
				return;
			}
			search(
				[...placed, option],
				others.map((choices) =>
					choices.filter(({ piece }) => piece !== option.piece),
				),
			);
		}
	};
	search([], options);
	return new Set(ORIENTED.filter((key) => found.has(key)));
};

/** 入力済みのマスをすべて満たす、到達可能な状態があるか。 */
const isReachable = (input: CubeInput): boolean => {
	const corners = searchOriented(CORNER_SLOTS, input);
	const edges = searchOriented(EDGE_SLOTS, input);
	return ORIENTED.some((key) => corners.has(key) && edges.has(key));
};

/** 未選択のマスのすべての塗り方を試す。定義のとおりの判定だが、残りが数マスのときだけ使える。 */
const isReachableByFilling = (input: CubeInput): boolean => {
	const cell = EDITABLE_CELLS.find((id) => input[id] === null);
	return cell === undefined
		? isReachable(input)
		: FACE_NAMES.some((color) =>
				isReachableByFilling(setColor(input, cell, color)),
			);
};

const selectableColors = (
	input: CubeInput,
	cell: EditableCell,
): readonly FaceName[] =>
	colorChoices(input, cell)
		.filter(({ selectable }) => selectable)
		.map(({ color }) => color);

const reasonKinds = (input: CubeInput, cell: EditableCell) =>
	Object.fromEntries(
		colorChoices(input, cell).map((choice) => [
			choice.color,
			choice.selectable ? [] : choice.reasons.map(({ kind }) => kind),
		]),
	);

/** seed と index で決まる、0 以上 2^32 未満の値。実行のたびに同じ入力を作る。 */
const hash = (seed: number, index: number): number => {
	const mixed = Math.imul(seed * 1_000 + index + 1, 0x9e37_79b1);
	const again = Math.imul(mixed ^ (mixed >>> 15), 0x85eb_ca77);
	return (again ^ (again >>> 13)) >>> 0;
};

const shuffled = <Value>(
	values: readonly Value[],
	seed: number,
): readonly Value[] =>
	values
		.map((value, index) => ({ value, key: hash(seed, index) }))
		.toSorted((a, b) => a.key - b.key)
		.map(({ value }) => value);

/** 文字列の色を、cells のマスに入れる。 */
const inputFrom = (
	facelets: string,
	cells: readonly EditableCell[] = EDITABLE_CELLS,
): CubeInput =>
	cells.reduce((input, cell) => {
		const color = FACE_NAMES.find((name) => name === facelets[cell]);
		return color === undefined ? input : setColor(input, cell, color);
	}, createInput());

const SOLVED = inputFrom(ROTATION_VECTORS[0]?.facelets ?? "");

it("6 色を、面の番号順に 1 回ずつ返す", () => {
	expect(colorChoices(createInput(), 0).map(({ color }) => color)).toEqual(
		FACE_NAMES,
	);
});

describe("選べる色が決まる例", () => {
	it("初期状態では、どのマスにも 6 色とも入れられる", () => {
		for (const cell of EDITABLE_CELLS) {
			expect(selectableColors(createInput(), cell)).toEqual(FACE_NAMES);
		}
	});

	it.each(ROTATION_VECTORS)(
		"「$scramble」のどの 1 マスが未選択でも、元の 1 色だけを選べる",
		({ facelets }) => {
			const input = inputFrom(facelets);
			for (const cell of EDITABLE_CELLS) {
				expect(selectableColors(clearColor(input, cell), cell)).toEqual([
					facelets[cell],
				]);
			}
		},
	);

	it("色が入っているマスは、その色を置き換えた場合で判定する", () => {
		expect(selectableColors(SOLVED, 8)).toEqual(["U"]);
		expect(colorChoices(SOLVED, 8)).toEqual(
			colorChoices(clearColor(SOLVED, 8), 8),
		);
	});

	it("置換の偶奇だけで、1 色に決まる", () => {
		// UR と UF の位置に U だけが残る。2 つのパーツは入れ替えても色と向きが合う。
		const input = clearColor(clearColor(SOLVED, 10), 19);
		expect(selectableColors(input, 10)).toEqual(["R"]);
		expect(reasonKinds(input, 10)).toMatchObject({
			R: [],
			F: ["permutation-parity"],
		});
	});

	it("エッジの向きの総和だけで、1 色に決まる", () => {
		const input = clearColor(clearColor(SOLVED, 5), 10);
		expect(selectableColors(input, 5)).toEqual(["U"]);
		expect(reasonKinds(input, 5)).toMatchObject({
			U: [],
			R: ["edge-orientation"],
		});
	});

	it("コーナーの向きの総和だけで、1 色に決まる", () => {
		const input = clearColor(clearColor(clearColor(SOLVED, 8), 9), 20);
		expect(selectableColors(input, 8)).toEqual(["U"]);
		expect(reasonKinds(input, 8)).toMatchObject({
			U: [],
			R: ["corner-orientation"],
			F: ["corner-orientation"],
		});
	});
});

describe("選べない理由", () => {
	it("実在しない色の組と、使い終えたパーツを区別する", () => {
		// URF の位置だけを埋めた後、隣の UFL の位置に U を入れ、F1 の色を選ぶ。
		const input: CubeInput = {
			...createInput(),
			8: "U",
			9: "R",
			20: "F",
			6: "U",
		};
		const unknown = {
			selectable: false,
			reasons: [{ kind: "unknown-piece", mismatch: "colors", cells: [6, 18] }],
		};
		expect(colorChoices(input, 18)).toEqual([
			{ color: "U", ...unknown },
			{
				color: "R",
				selectable: false,
				reasons: [
					{
						kind: "piece-shortage",
						pieces: [["U", "R", "F"]],
						cells: [8, 9, 20, 6, 18],
					},
				],
			},
			{ color: "F", selectable: true },
			{ color: "D", ...unknown },
			{ color: "L", selectable: true },
			{ color: "B", selectable: true },
		]);
	});

	it("コーナーの配色の順が逆になる色は、順の違いとして示す", () => {
		const input: CubeInput = { ...createInput(), 8: "U", 9: "F" };
		expect(selectableColors(input, 20)).toEqual(["L"]);
		expect(colorChoices(input, 20)[1]).toEqual({
			color: "R",
			selectable: false,
			reasons: [
				{ kind: "unknown-piece", mismatch: "order", cells: [8, 9, 20] },
			],
		});
	});

	it("9 枚を使い切った色は、枚数の超過を理由に含める", () => {
		expect(reasonKinds(clearColor(SOLVED, 8), 8).D).toContain("color-excess");
	});

	it("ほかのマスだけで矛盾していれば、どの色も選べず、その矛盾を理由に含める", () => {
		// UR の位置を、実在しない U と D の組にする。
		const input = clearColor(setColor(SOLVED, 10, "D"), 8);
		expect(selectableColors(input, 8)).toEqual([]);
		for (const kinds of Object.values(reasonKinds(input, 8))) {
			expect(kinds).toContain("unknown-piece");
		}
	});
});

describe("別の方法で求めた答えとの照合", () => {
	const expectedColors = (
		input: CubeInput,
		cell: EditableCell,
		judge: (input: CubeInput) => boolean,
	) => FACE_NAMES.filter((color) => judge(setColor(input, cell, color)));

	const seeds = Array.from({ length: 10 }, (_, seed) => seed);
	const faceletsOf = (seed: number): string =>
		ROTATION_VECTORS[seed % ROTATION_VECTORS.length]?.facelets ?? "";

	it.each(seeds)(
		"残りが 4 マス以下のとき、全部の塗り方を試した答えと一致する（%i）",
		(seed) => {
			const order = shuffled(EDITABLE_CELLS, seed);
			for (const count of [1, 2, 3, 4]) {
				const input = inputFrom(faceletsOf(seed), order.slice(count));
				for (const cell of order.slice(0, count)) {
					expect(selectableColors(input, cell)).toEqual(
						expectedColors(input, cell, isReachableByFilling),
					);
				}
			}
		},
	);

	it.each(seeds)(
		"入力のどの段階でも、置き方を全部試した答えと一致する（%i）",
		(seed) => {
			const order = shuffled(EDITABLE_CELLS, seed + 100);
			for (const [filled, cell] of order.entries()) {
				const input = inputFrom(faceletsOf(seed), order.slice(0, filled));
				expect(selectableColors(input, cell), `${filled} マス`).toEqual(
					expectedColors(input, cell, isReachable),
				);
			}
		},
	);

	it.each(seeds)(
		"誤った色が混ざっていても、置き方を全部試した答えと一致する（%i）",
		(seed) => {
			const order = shuffled(EDITABLE_CELLS, seed + 200);
			for (const filled of [6, 12, 18, 24, 30, 36, 42, 48]) {
				const correct = inputFrom(faceletsOf(seed), order.slice(0, filled));
				const wrong = order
					.slice(0, 2)
					.reduce(
						(input, cell, index) =>
							setColor(
								input,
								cell,
								FACE_NAMES[hash(seed + filled, index) % 6] ?? "U",
							),
						correct,
					);
				for (const cell of order.slice(0, 4)) {
					expect(selectableColors(wrong, cell), `${filled} マス`).toEqual(
						expectedColors(wrong, cell, isReachable),
					);
				}
			}
		},
	);

	it.each(seeds)(
		"選べる色だけを選んでいけば、行き詰まらずに 48 マスが埋まり、確定できる（%i）",
		(seed) => {
			const filled = shuffled(EDITABLE_CELLS, seed + 300).reduce(
				(input, cell, index) => {
					const colors = selectableColors(input, cell);
					const color = colors[hash(seed, index) % colors.length];
					if (color === undefined) {
						throw new Error(`${index} マス目で選べる色がなくなった`);
					}
					return setColor(input, cell, color);
				},
				createInput(),
			);
			expect(isReachable(filled)).toBe(true);
			expect(confirmInput(filled)).toBe(
				CELLS.map((cell) => filled[cell]).join(""),
			);
		},
	);
});
