import { describe, expect, it } from "vitest";
import { colorChoices } from "../../domain/cube-input/choices.ts";
import { createInput, setColor } from "../../domain/cube-input/edit.ts";
import { confirmInput } from "../../domain/cube-input/inspect.ts";
import type { EditableCell } from "../../domain/cube-input/model.ts";
import {
	CELLS,
	CENTER_COLORS,
	EDITABLE_CELLS,
} from "../../domain/cube-input/model.ts";
import type { FaceName } from "../../domain/move.ts";
import { FACE_NAMES } from "../../domain/move.ts";
import { ROTATION_VECTORS } from "../../domain/vectors.ts";
import type { SolverScannerAction, SolverScannerState } from "./state.ts";
import { choicesOf, INITIAL_STATE, reduce } from "./state.ts";

// マスの番号。U9、R1、F3 は、1 つのコーナーの 3 マスである。
const U9 = 8;
const R1 = 9;
const F3 = 20;

/** U9 だけに白を入れた入力状態。 */
const ONLY_U9 = setColor(createInput(), U9, "U");

const after = (
	actions: readonly SolverScannerAction[],
	state: SolverScannerState = INITIAL_STATE,
): SolverScannerState => actions.reduce(reduce, state);

const paint = (
	cell: EditableCell,
	color: FaceName,
): readonly SolverScannerAction[] => [
	{ kind: "cell-selected", cell },
	{ kind: "color-set", color },
];
const UNDO: SolverScannerAction = { kind: "undone" };
const RESET: SolverScannerAction = { kind: "reset" };
const CLEAR: SolverScannerAction = { kind: "color-cleared" };
const RELEASE: SolverScannerAction = {
	kind: "narrowing-changed",
	enabled: false,
};
const NARROW: SolverScannerAction = {
	kind: "narrowing-changed",
	enabled: true,
};

describe("最初の状態", () => {
	it("中央の 6 マスだけに色があり、残りの 48 マスは未選択である", () => {
		const { input } = INITIAL_STATE;
		expect(CELLS.filter((cell) => input[cell] !== null)).toStrictEqual(
			Object.keys(CENTER_COLORS).map(Number),
		);
		expect(EDITABLE_CELLS.every((cell) => input[cell] === null)).toBe(true);
	});

	it("マスを選んでおらず、絞り込みが有効で、取り消せる操作がない", () => {
		const { selected, narrowingEnabled, history } = INITIAL_STATE;
		expect({ selected, narrowingEnabled, history }).toStrictEqual({
			selected: null,
			narrowingEnabled: true,
			history: [],
		});
	});
});

describe("色の入力", () => {
	it("選んだマスに色を入れ、前の入力状態を履歴に積む", () => {
		const state = after([...paint(U9, "U"), ...paint(R1, "R")]);
		expect(state).toStrictEqual({
			input: setColor(ONLY_U9, R1, "R"),
			history: [createInput(), ONLY_U9],
			selected: R1,
			narrowingEnabled: true,
		});
	});

	it("色を別の色に置き換え、未選択に戻せる", () => {
		const replaced = after([...paint(U9, "U"), ...paint(U9, "D")]);
		expect(replaced.input[U9]).toBe("D");
		const cleared = after([CLEAR], replaced);
		expect(cleared.input[U9]).toBeNull();
		expect(cleared.history).toHaveLength(3);
	});

	it("マスを選んでいなければ、色の操作は何もしない", () => {
		expect(after([{ kind: "color-set", color: "U" }])).toBe(INITIAL_STATE);
		expect(after([CLEAR])).toBe(INITIAL_STATE);
	});

	it("マスの選択と絞り込みの切り替えは、入力状態も履歴も変えない", () => {
		const before = after(paint(U9, "U"));
		const state = after([{ kind: "cell-selected", cell: F3 }, RELEASE], before);
		expect(state).toStrictEqual({
			...before,
			selected: F3,
			narrowingEnabled: false,
		});
		expect(after([NARROW], state).narrowingEnabled).toBe(true);
	});

	it("入力状態が変わらない操作は、履歴に積まない", () => {
		const painted = after(paint(U9, "U"));
		expect(after([{ kind: "color-set", color: "U" }], painted)).toBe(painted);
		const blank = after([{ kind: "cell-selected", cell: F3 }], painted);
		expect(after([CLEAR], blank)).toBe(blank);
	});
});

describe("絞り込み", () => {
	it("有効な間だけ、選択中のマスの判定を返す", () => {
		const state = after([
			...paint(U9, "U"),
			{ kind: "cell-selected", cell: R1 },
		]);
		expect(choicesOf(state)).toStrictEqual(colorChoices(state.input, R1));
		expect(choicesOf(after([RELEASE], state))).toStrictEqual([]);
		expect(choicesOf(INITIAL_STATE)).toStrictEqual([]);
	});

	it("有効な間は、選べない色を受け付けず、選べる色だけを受け付ける", () => {
		const state = after([
			...paint(U9, "U"),
			{ kind: "cell-selected", cell: R1 },
		]);
		const accepted = FACE_NAMES.filter(
			(color) => after([{ kind: "color-set", color }], state) !== state,
		);
		const selectable = colorChoices(state.input, R1)
			.filter((choice) => choice.selectable)
			.map(({ color }) => color);
		expect(accepted).toStrictEqual(selectable);
		// 白の隣に、白と、対面の黄は入らない。
		expect(accepted).toStrictEqual(["R", "F", "L", "B"]);
	});

	it("解除している間は、矛盾する色も受け付ける", () => {
		const state = after([...paint(U9, "U"), RELEASE, ...paint(R1, "D")]);
		expect(state.input[R1]).toBe("D");
		expect(state.history).toHaveLength(2);
	});

	it("6 色とも選べないマスでも、選び直しと、未選択に戻す操作で直せる", () => {
		const stuck = after([
			RELEASE,
			...paint(U9, "U"),
			...paint(R1, "D"),
			NARROW,
			{ kind: "cell-selected", cell: F3 },
		]);
		expect(choicesOf(stuck).some(({ selectable }) => selectable)).toBe(false);
		const fixed = after([{ kind: "cell-selected", cell: R1 }, CLEAR], stuck);
		expect(
			choicesOf(after([{ kind: "cell-selected", cell: F3 }], fixed)).some(
				({ selectable }) => selectable,
			),
		).toBe(true);
	});
});

describe("取り消しと、初期状態に戻す操作", () => {
	it("取り消すたびに、1 つ前の入力状態へ戻る", () => {
		const first = after(paint(U9, "U"));
		const second = after(paint(R1, "R"), first);
		const third = after([CLEAR], second);
		const undone = after([UNDO], third);
		expect(undone.input).toStrictEqual(second.input);
		expect(after([UNDO], undone).input).toStrictEqual(first.input);
		const initial = after([UNDO, UNDO], undone);
		expect(initial.input).toStrictEqual(createInput());
		expect(initial.history).toStrictEqual([]);
	});

	it("取り消せる操作がなければ、何もしない", () => {
		expect(after([UNDO])).toBe(INITIAL_STATE);
	});

	it("取り消しは、選択中のマスと絞り込みを変えない", () => {
		const state = after([
			...paint(U9, "U"),
			RELEASE,
			{ kind: "cell-selected", cell: F3 },
			UNDO,
		]);
		expect(state).toStrictEqual({
			...INITIAL_STATE,
			selected: F3,
			narrowingEnabled: false,
		});
	});

	it("取り消した後に入力すると、そこから履歴を積み直す", () => {
		const state = after([
			...paint(U9, "U"),
			...paint(R1, "R"),
			UNDO,
			...paint(F3, "F"),
		]);
		expect(state.input).toStrictEqual(setColor(ONLY_U9, F3, "F"));
		expect(after([UNDO], state).input).toStrictEqual(ONLY_U9);
	});

	it("初期状態に戻しても、取り消せば、すべての入力が戻る", () => {
		const painted = after([...paint(U9, "U"), ...paint(R1, "R"), RELEASE]);
		const reset = after([RESET], painted);
		expect(reset.input).toStrictEqual(createInput());
		expect({
			selected: reset.selected,
			narrowingEnabled: reset.narrowingEnabled,
		}).toStrictEqual({ selected: R1, narrowingEnabled: false });
		expect(after([UNDO], reset)).toStrictEqual(painted);
	});

	it("すでに初期状態と同じ入力なら、初期状態に戻しても何もしない", () => {
		expect(after([RESET])).toBe(INITIAL_STATE);
		const cleared = after([...paint(U9, "U"), CLEAR]);
		expect(after([RESET], cleared)).toBe(cleared);
	});
});

it.each(ROTATION_VECTORS)(
	"絞り込みを有効にしたまま全マスを入力すると確定でき、すべて取り消せる: $scramble",
	({ facelets }) => {
		const full = EDITABLE_CELLS.reduce<SolverScannerState>((state, cell) => {
			const color = FACE_NAMES.find((name) => name === facelets.charAt(cell));
			return color === undefined ? state : after(paint(cell, color), state);
		}, INITIAL_STATE);
		expect(confirmInput(full.input)).toBe(facelets);
		expect(full.history).toHaveLength(48);
		const undone = after(
			EDITABLE_CELLS.map(() => UNDO),
			full,
		);
		expect(undone.input).toStrictEqual(createInput());
		expect(undone.history).toStrictEqual([]);
	},
);
