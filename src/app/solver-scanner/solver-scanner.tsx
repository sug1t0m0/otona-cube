// 3D Solver & Scanner ビュー（Phase 2）。手動入力の状態と判定、解法の状態と Worker を、画面部品に結ぶ。

import { useEffect, useReducer } from "react";
import { confirmInput, inspectInput } from "../../domain/cube-input/inspect.ts";
import { SolverScannerScreen } from "../../ui/solver-scanner/screen.tsx";
import { loadSolvers, runSolve } from "./solve.ts";
import type { SolverScannerState } from "./state.ts";
import { choicesOf, INITIAL_STATE, reduce } from "./state.ts";

type SolverScannerProps = {
	readonly initialState?: SolverScannerState;
};

export function SolverScanner({
	initialState = INITIAL_STATE,
}: SolverScannerProps) {
	const [state, dispatch] = useReducer(reduce, initialState);
	const { input, history, selected, narrowingEnabled, selection, run } = state;

	// 解法ソルバーの一覧は、Worker から取得する。
	useEffect(() => loadSolvers(dispatch), []);

	// 実行中の間だけ Worker を動かす。中止などで実行中でなくなるか、このビューを破棄すると、Worker も破棄する。
	useEffect(
		() => (run.kind === "running" ? runSolve(run, dispatch) : undefined),
		[run],
	);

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
			solve={{
				selection,
				run,
				onChooseSolver: ({ id }) =>
					dispatch({ kind: "solver-chosen", solverId: id }),
				onChooseMaxDepth: (maxDepth) =>
					dispatch({ kind: "max-depth-chosen", maxDepth }),
				onRun: () => dispatch({ kind: "solve-started" }),
				onAbort: () =>
					dispatch({ kind: "solve-ended", outcome: { kind: "aborted" } }),
			}}
		/>
	);
}
