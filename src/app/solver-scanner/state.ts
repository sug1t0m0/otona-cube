// 手動入力と解法の状態と、その遷移。React には依存しない。
// 入力状態を作るのも更新するのも、domain/cube-input/ の操作だけで行う。
// 実行中に受け付けない操作と、実行できる条件は、画面部品の無効化に頼らず、ここで決める。

import { colorChoices } from "../../domain/cube-input/choices.ts";
import {
	clearColor,
	createInput,
	setColor,
} from "../../domain/cube-input/edit.ts";
import { confirmInput } from "../../domain/cube-input/inspect.ts";
import type {
	ColorChoice,
	CubeInput,
	EditableCell,
} from "../../domain/cube-input/model.ts";
import { EDITABLE_CELLS } from "../../domain/cube-input/model.ts";
import type { FaceletString } from "../../domain/facelet.ts";
import type { FaceName } from "../../domain/move.ts";
import type { StateSolverInfo } from "../../domain/state-solver.ts";
import type {
	FinishedRun,
	SolveOutcome,
	SolverSelection,
} from "../../ui/solver-scanner/solve.ts";

/** 実行中の解法。Worker への依頼の内容を持つ。 */
export type RunningSolve = {
	readonly kind: "running";
	readonly solverId: string;
	readonly facelets: FaceletString;
	/** 解法の契約が手数上限を入力に取る間だけ持つ。利用者には選ばせず、解法ソルバーの既定値を渡す。 */
	readonly maxDepth: number;
};

export type SolveState = { readonly kind: "idle" } | RunningSolve | FinishedRun;

export type SolverScannerState = {
	readonly input: CubeInput;
	/** 取り消しで戻る入力状態。古い順に並べる。 */
	readonly history: readonly CubeInput[];
	readonly selected: EditableCell | null;
	readonly narrowingEnabled: boolean;
	readonly selection: SolverSelection;
	readonly run: SolveState;
};

/** 初期状態の編集。実行中は受け付けない。 */
type EditAction =
	| { readonly kind: "color-set"; readonly color: FaceName }
	| { readonly kind: "color-cleared" }
	| { readonly kind: "undone" }
	| { readonly kind: "reset" }
	| { readonly kind: "narrowing-changed"; readonly enabled: boolean };

export type SolverScannerAction =
	| { readonly kind: "cell-selected"; readonly cell: EditableCell }
	| EditAction
	| {
			readonly kind: "solvers-loaded";
			readonly solvers: readonly StateSolverInfo[];
			readonly defaultSolverId: string;
	  }
	| { readonly kind: "solvers-failed"; readonly message: string }
	| { readonly kind: "solver-chosen"; readonly solverId: string }
	| { readonly kind: "solve-started" }
	/** 実行が終わったか、利用者が中止した。 */
	| { readonly kind: "solve-ended"; readonly outcome: SolveOutcome };

export const INITIAL_STATE: SolverScannerState = {
	input: createInput(),
	history: [],
	selected: null,
	narrowingEnabled: true,
	selection: { kind: "loading" },
	run: { kind: "idle" },
};

/** 選択中のマスに入れる色の絞り込み。マスを選んでいないときと、絞り込みの解除中は空になる。 */
export const choicesOf = ({
	input,
	selected,
	narrowingEnabled,
}: SolverScannerState): readonly ColorChoice[] =>
	selected !== null && narrowingEnabled ? colorChoices(input, selected) : [];

const isSameInput = (a: CubeInput, b: CubeInput): boolean =>
	EDITABLE_CELLS.every((cell) => a[cell] === b[cell]);

/** 入力状態を input にし、前の入力状態を履歴に積む。入力状態が変わらなければ、何もしない。 */
const updateInput = (
	state: SolverScannerState,
	input: CubeInput,
): SolverScannerState =>
	isSameInput(state.input, input)
		? state
		: { ...state, input, history: [...state.history, state.input] };

/** 取り消しと初期状態に戻す操作が変えるのは、入力状態だけである。選択中のマスと絞り込みは変えない。 */
const edit = (
	state: SolverScannerState,
	action: EditAction,
): SolverScannerState => {
	const { input, history, selected } = state;
	switch (action.kind) {
		case "color-set": {
			const { color } = action;
			const isBlocked = choicesOf(state).some(
				(choice) => choice.color === color && !choice.selectable,
			);
			return selected === null || isBlocked
				? state
				: updateInput(state, setColor(input, selected, color));
		}
		case "color-cleared":
			return selected === null
				? state
				: updateInput(state, clearColor(input, selected));
		case "undone": {
			const previous = history.at(-1);
			return previous === undefined
				? state
				: { ...state, input: previous, history: history.slice(0, -1) };
		}
		case "reset":
			return updateInput(state, createInput());
		case "narrowing-changed":
			return { ...state, narrowingEnabled: action.enabled };
	}
};

/** solverId の解法ソルバーを選ぶ。一覧になければ null を返す。 */
const select = (
	solvers: readonly StateSolverInfo[],
	solverId: string,
): SolverSelection | null => {
	const solver = solvers.find(({ id }) => id === solverId);
	return solver === undefined ? null : { kind: "ready", solvers, solver };
};

/** 実行を始める。初期状態が確定していないか、一覧がなければ、何もしない。 */
const start = (state: SolverScannerState): SolverScannerState => {
	const { input, selection } = state;
	const facelets = confirmInput(input);
	if (facelets === null || selection.kind !== "ready") {
		return state;
	}
	const { id, defaultMaxDepth } = selection.solver;
	return {
		...state,
		run: {
			kind: "running",
			solverId: id,
			facelets,
			maxDepth: defaultMaxDepth,
		},
	};
};

export const reduce = (
	state: SolverScannerState,
	action: SolverScannerAction,
): SolverScannerState => {
	const { selection, run } = state;
	const running = run.kind === "running";
	switch (action.kind) {
		case "cell-selected":
			return { ...state, selected: action.cell };
		case "color-set":
		case "color-cleared":
		case "undone":
		case "reset":
		case "narrowing-changed": {
			if (running) {
				return state;
			}
			const edited = edit(state, action);
			// 前の結果は、前の初期状態のものなので、初期状態が変わったら消す。
			return edited.input === state.input
				? edited
				: { ...edited, run: { kind: "idle" } };
		}
		case "solvers-loaded":
			return {
				...state,
				selection: select(action.solvers, action.defaultSolverId) ?? {
					kind: "failed",
					message: `既定の解法ソルバーが一覧にない: ${action.defaultSolverId}`,
				},
			};
		case "solvers-failed":
			return {
				...state,
				selection: { kind: "failed", message: action.message },
			};
		case "solver-chosen":
			return running || selection.kind !== "ready"
				? state
				: {
						...state,
						selection: select(selection.solvers, action.solverId) ?? selection,
					};
		case "solve-started":
			return running ? state : start(state);
		case "solve-ended":
			return running
				? {
						...state,
						run: {
							kind: "finished",
							solverId: run.solverId,
							outcome: action.outcome,
						},
					}
				: state;
	}
};
