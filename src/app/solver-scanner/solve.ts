// 解法用の Worker への依頼と、応答の状態への反映。React には依存しない。
// どちらの関数も、依頼を取り消して Worker を破棄する関数を返す。useEffect の後始末に使う。

import {
	listStateSolvers,
	solveState,
} from "../../workers/solver-scanner/client.ts";
import type { RunningSolve, SolverScannerAction } from "./state.ts";

type Dispatch = (action: SolverScannerAction) => void;

/** 解法ソルバーの一覧と、既定の解法ソルバーを取得する。 */
export const loadSolvers = (dispatch: Dispatch): (() => void) => {
	const controller = new AbortController();
	listStateSolvers({ signal: controller.signal }).then((outcome) => {
		switch (outcome.kind) {
			case "solvers":
				dispatch({
					kind: "solvers-loaded",
					solvers: outcome.solvers,
					defaultSolverId: outcome.defaultSolverId,
				});
				break;
			case "failed":
				dispatch({ kind: "solvers-failed", message: outcome.message });
				break;
			case "aborted":
				// 取り消すのはビューを破棄するときだけなので、反映する先がない。
				break;
		}
	});
	return () => controller.abort();
};

/** 解法を実行する。取り消した後は、応答が入れ違いで届いていても、次の実行の結果と取り違えないように捨てる。 */
export const runSolve = (
	{ solverId, facelets, maxDepth }: RunningSolve,
	dispatch: Dispatch,
): (() => void) => {
	const controller = new AbortController();
	const { signal } = controller;
	solveState(solverId, facelets, maxDepth, { signal }).then((outcome) => {
		if (!signal.aborted) {
			dispatch({ kind: "solve-ended", outcome });
		}
	});
	return () => controller.abort();
};
