// 解法の画面部品が、入力として受け取る値。

import type {
	SolveResult,
	StateSolverInfo,
} from "../../domain/state-solver.ts";

/** 解法ソルバーの一覧と、今の選択。一覧を取得するまでは、選択を持たない。 */
export type SolverSelection =
	| { readonly kind: "loading" }
	| { readonly kind: "failed"; readonly message: string }
	| {
			readonly kind: "ready";
			readonly solvers: readonly StateSolverInfo[];
			/** 選んでいる解法ソルバー。solvers の中の 1 つ。 */
			readonly solver: StateSolverInfo;
	  };

/** 実行の終わり方。 */
export type SolveOutcome =
	| SolveResult
	/** 解法ソルバーが例外を投げた。message は、例外のメッセージ。 */
	| { readonly kind: "solver-failed"; readonly message: string }
	/** そのほかの失敗。 */
	| { readonly kind: "failed"; readonly message: string }
	| { readonly kind: "aborted" };

/** 終わった実行。使った解法ソルバーを持つので、後から選択を変えても、表示は変わらない。 */
export type FinishedRun = {
	readonly kind: "finished";
	readonly solverId: string;
	readonly outcome: SolveOutcome;
};

export type SolveRun =
	{ readonly kind: "idle" } | { readonly kind: "running" } | FinishedRun;
