// 3D Solver & Scanner ビュー（Phase 2）。手動入力の状態と判定を、画面部品に結ぶ。

import { useReducer } from "react";
import { confirmInput, inspectInput } from "../../domain/cube-input/inspect.ts";
import { SolverScannerScreen } from "../../ui/solver-scanner/screen.tsx";
import type { SolverScannerState } from "./state.ts";
import { choicesOf, INITIAL_STATE, reduce } from "./state.ts";

type SolverScannerProps = {
	readonly initialState?: SolverScannerState;
};

export function SolverScanner({
	initialState = INITIAL_STATE,
}: SolverScannerProps) {
	const [state, dispatch] = useReducer(reduce, initialState);
	const { input, history, selected, narrowingEnabled } = state;
	return (
		<SolverScannerScreen
			input={input}
			selected={selected}
			narrowingEnabled={narrowingEnabled}
			choices={choicesOf(state)}
			canUndo={history.length > 0}
			inspection={inspectInput(input)}
			facelets={confirmInput(input)}
			onSelect={(cell) => dispatch({ kind: "cell-selected", cell })}
			onSetColor={(color) => dispatch({ kind: "color-set", color })}
			onClearColor={() => dispatch({ kind: "color-cleared" })}
			onUndo={() => dispatch({ kind: "undone" })}
			onReset={() => dispatch({ kind: "reset" })}
			onNarrowingChange={(enabled) =>
				dispatch({ kind: "narrowing-changed", enabled })
			}
		/>
	);
}
