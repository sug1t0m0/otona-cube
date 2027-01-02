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
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type { FaceName } from "../../domain/move.ts";
import { FACE_NAMES } from "../../domain/move.ts";
import type { StateSolverInfo } from "../../domain/state-solver.ts";
import { ROTATION_VECTORS } from "../../domain/vectors.ts";
import type { SolveOutcome } from "../../ui/solver-scanner/solve.ts";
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
			...INITIAL_STATE,
			input: setColor(ONLY_U9, R1, "R"),
			history: [createInput(), ONLY_U9],
			selected: R1,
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

/** 文字列のとおりに、全マスを入力する操作。 */
const paintAll = (facelets: string): readonly SolverScannerAction[] =>
	EDITABLE_CELLS.flatMap((cell) =>
		FACE_NAMES.filter((name) => name === facelets.charAt(cell)).flatMap(
			(color) => paint(cell, color),
		),
	);

describe("解法", () => {
	const SHALLOW: StateSolverInfo = {
		id: "shallow",
		maxDepthLimit: 3,
		defaultMaxDepth: 2,
	};
	const DEEP: StateSolverInfo = {
		id: "deep",
		maxDepthLimit: 12,
		defaultMaxDepth: 9,
	};
	const SOLVERS = [SHALLOW, DEEP];
	/** 一覧の先頭ではない解法ソルバーを、既定にした応答。 */
	const LOADED: SolverScannerAction = {
		kind: "solvers-loaded",
		solvers: SOLVERS,
		defaultSolverId: "deep",
	};
	const START: SolverScannerAction = { kind: "solve-started" };
	const choose = (solverId: string): SolverScannerAction => ({
		kind: "solver-chosen",
		solverId,
	});
	const limit = (maxDepth: number): SolverScannerAction => ({
		kind: "max-depth-chosen",
		maxDepth,
	});
	const end = (outcome: SolveOutcome): SolverScannerAction => ({
		kind: "solve-ended",
		outcome,
	});
	const NOT_FOUND = end({ kind: "not-found" });

	// 最後に選んでいるマスは B9 で、色は青である。
	const filled = after(paintAll(SOLVED_FACELETS));
	const ready = after([LOADED], filled);
	const running = after([START], ready);
	const finished = after([NOT_FOUND], running);

	describe("解法ソルバーと手数上限の選択", () => {
		it("最初は一覧を取得していて、まだ実行していない", () => {
			expect(INITIAL_STATE.selection).toStrictEqual({ kind: "loading" });
			expect(INITIAL_STATE.run).toStrictEqual({ kind: "idle" });
		});

		it.each([SHALLOW, DEEP])(
			"一覧が届くと、位置によらず、応答が示す既定の解法ソルバーと、その既定値を選ぶ: $id",
			(solver) => {
				const state = after([{ ...LOADED, defaultSolverId: solver.id }]);
				expect(state.selection).toStrictEqual({
					kind: "ready",
					solvers: SOLVERS,
					solver,
					maxDepth: solver.defaultMaxDepth,
				});
			},
		);

		it("一覧を取得できなければ、理由を残す。既定が一覧にないときも、同じに扱う", () => {
			expect(
				after([{ kind: "solvers-failed", message: "読めません" }]).selection,
			).toStrictEqual({ kind: "failed", message: "読めません" });
			expect(
				after([{ ...LOADED, defaultSolverId: "none" }]).selection,
			).toStrictEqual({
				kind: "failed",
				message: "既定の解法ソルバーが一覧にない: none",
			});
		});

		it("選び直すと、手数上限が、選んだ解法ソルバーの既定値になる", () => {
			const state = after([LOADED, limit(12), choose("shallow")]);
			expect(state.selection).toMatchObject({ solver: SHALLOW, maxDepth: 2 });
			expect(after([choose("deep")], state).selection).toMatchObject({
				solver: DEEP,
				maxDepth: 9,
			});
		});

		it("手数上限は、0 から、選んだ解法ソルバーの最大値までの整数だけを受け付ける", () => {
			const state = after([choose("shallow")], ready);
			for (const maxDepth of [0, 1, 3]) {
				expect(after([limit(maxDepth)], state).selection).toMatchObject({
					solver: SHALLOW,
					maxDepth,
				});
			}
			for (const maxDepth of [-1, 4, 12, 1.5, Number.NaN]) {
				expect(after([limit(maxDepth)], state)).toBe(state);
			}
		});

		it("一覧がないときと、一覧にない解法ソルバーでは、選択を変えない", () => {
			expect(after([choose("deep"), limit(1)])).toBe(INITIAL_STATE);
			expect(after([choose("none")], ready)).toStrictEqual(ready);
		});
	});

	describe("実行", () => {
		it("確定した初期状態を、選んだ解法ソルバーと手数上限で解き始める", () => {
			expect(after([limit(4), START], ready).run).toStrictEqual({
				kind: "running",
				solverId: "deep",
				facelets: SOLVED_FACELETS,
				maxDepth: 4,
			});
		});

		it("初期状態が確定していないか、一覧がなければ、始めない", () => {
			const unfilled = after([CLEAR], ready);
			expect(after([START], unfilled)).toBe(unfilled);
			// B9 だけが赤い。48 マスは埋まっているが、矛盾がある。
			const broken = after([RELEASE, { kind: "color-set", color: "R" }], ready);
			expect(after([START], broken)).toBe(broken);
			expect(after([START], filled)).toBe(filled);
			const failed = after(
				[{ kind: "solvers-failed", message: "読めません" }],
				filled,
			);
			expect(after([START], failed)).toBe(failed);
		});

		it.each<[string, SolverScannerAction]>([
			["色を入れる", { kind: "color-set", color: "B" }],
			["別の色を入れる", { kind: "color-set", color: "R" }],
			["未選択に戻す", CLEAR],
			["取り消す", UNDO],
			["初期状態に戻す", RESET],
			["絞り込みを解除する", RELEASE],
			["解法ソルバーを選び直す", choose("shallow")],
			["手数上限を変える", limit(1)],
			["重ねて実行する", START],
		])("実行中は受け付けない: %s", (_, action) => {
			expect(after([action], running)).toBe(running);
		});

		it("絞り込みを解除した後の実行中も、色の入力と、絞り込みの変更を受け付けない", () => {
			const released = after([RELEASE, START], ready);
			expect(released.run.kind).toBe("running");
			expect(after([{ kind: "color-set", color: "R" }], released)).toBe(
				released,
			);
			expect(after([NARROW], released)).toBe(released);
		});

		it("実行中のマスの選択は、同じ実行を続けたまま受け付ける", () => {
			const state = after([{ kind: "cell-selected", cell: U9 }], running);
			expect(state.selected).toBe(U9);
			// 実行の値が別のものになると、Worker を作り直してしまう。
			expect(state.run).toBe(running.run);
		});

		it.each<SolveOutcome>([
			{ kind: "solved", solution: Uint8Array.of(0, 17) },
			{ kind: "not-found" },
			{ kind: "invalid-input" },
			{ kind: "solver-failed", message: "計算できません" },
			{ kind: "failed", message: "応答がありません" },
			{ kind: "aborted" },
		])("終わり方を、使った設定とともに残す: $kind", (outcome) => {
			expect(after([end(outcome)], running)).toStrictEqual({
				...running,
				run: { kind: "finished", solverId: "deep", maxDepth: 9, outcome },
			});
		});

		it("実行していなければ、終わりの知らせを無視する", () => {
			expect(after([NOT_FOUND], ready)).toBe(ready);
			const aborted = after([end({ kind: "aborted" })], running);
			expect(after([NOT_FOUND], aborted)).toBe(aborted);
		});

		it("終わった後は、選択を変えても結果を残し、もう一度実行できる", () => {
			const changed = after([choose("shallow"), limit(1)], finished);
			expect(changed.run).toBe(finished.run);
			expect(after([START], changed).run).toMatchObject({
				kind: "running",
				solverId: "shallow",
				maxDepth: 1,
			});
		});
	});

	describe("前の結果", () => {
		it.each<[string, readonly SolverScannerAction[]]>([
			["別の色を入れる", [RELEASE, { kind: "color-set", color: "R" }]],
			["未選択に戻す", [CLEAR]],
			["取り消す", [UNDO]],
			["初期状態に戻す", [RESET]],
		])("初期状態が変わったら消す: %s", (_, actions) => {
			const state = after(actions, finished);
			expect(state.input).not.toStrictEqual(finished.input);
			expect(state.run).toStrictEqual({ kind: "idle" });
		});

		it.each<[string, SolverScannerAction]>([
			["同じ色を入れる", { kind: "color-set", color: "B" }],
			["絞り込みで選べない色を入れる", { kind: "color-set", color: "R" }],
			["絞り込みを解除する", RELEASE],
			["別のマスを選ぶ", { kind: "cell-selected", cell: U9 }],
		])("初期状態が変わらなければ残す: %s", (_, action) => {
			const state = after([action], finished);
			expect(state.input).toBe(finished.input);
			expect(state.run).toBe(finished.run);
		});
	});
});

it.each(ROTATION_VECTORS)(
	"絞り込みを有効にしたまま全マスを入力すると確定でき、すべて取り消せる: $scramble",
	({ facelets }) => {
		const full = after(paintAll(facelets));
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
