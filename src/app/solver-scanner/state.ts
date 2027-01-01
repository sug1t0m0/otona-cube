// 手動入力の状態と、その遷移。React には依存しない。
// 入力状態を作るのも更新するのも、domain/cube-input/ の操作だけで行う。

import { colorChoices } from "../../domain/cube-input/choices.ts";
import {
	clearColor,
	createInput,
	setColor,
} from "../../domain/cube-input/edit.ts";
import type {
	ColorChoice,
	CubeInput,
	EditableCell,
} from "../../domain/cube-input/model.ts";
import { EDITABLE_CELLS } from "../../domain/cube-input/model.ts";
import type { FaceName } from "../../domain/move.ts";

export type SolverScannerState = {
	readonly input: CubeInput;
	/** 取り消しで戻る入力状態。古い順に並べる。 */
	readonly history: readonly CubeInput[];
	readonly selected: EditableCell | null;
	readonly narrowingEnabled: boolean;
};

export type SolverScannerAction =
	| { readonly kind: "cell-selected"; readonly cell: EditableCell }
	| { readonly kind: "color-set"; readonly color: FaceName }
	| { readonly kind: "color-cleared" }
	| { readonly kind: "undone" }
	| { readonly kind: "reset" }
	| { readonly kind: "narrowing-changed"; readonly enabled: boolean };

export const INITIAL_STATE: SolverScannerState = {
	input: createInput(),
	history: [],
	selected: null,
	narrowingEnabled: true,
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
export const reduce = (
	state: SolverScannerState,
	action: SolverScannerAction,
): SolverScannerState => {
	const { input, history, selected } = state;
	switch (action.kind) {
		case "cell-selected":
			return { ...state, selected: action.cell };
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
