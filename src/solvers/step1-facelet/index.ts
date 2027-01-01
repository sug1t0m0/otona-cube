// Step 1: 54 マスの色配列を、フェイスレットの置換で回す。

import type { TargetSolver } from "../../domain/contract.ts";
import type { StateSolver } from "../../domain/state-solver.ts";
import { solveIddfs } from "./search.ts";
import { solve } from "./solve.ts";
import { applySequence, formatState, SOLVED_STATE } from "./state.ts";

export const step1Facelet: TargetSolver = {
	id: "step1-facelet",
	role: "target",
	// 置換表はモジュールの評価時にできているので、ここですることはない。
	prepare: () => Promise.resolve(),
	applyMoves: (moves, iterations) =>
		formatState(applySequence(SOLVED_STATE, moves, iterations)),
	solveIddfs,
};

/** 解法ソルバー。1 手深くなるごとに時間が約 13 倍になる探索なので、手数上限を小さくとどめる。 */
export const step1FaceletStateSolver: StateSolver = {
	id: step1Facelet.id,
	maxDepthLimit: 8,
	defaultMaxDepth: 6,
	prepare: step1Facelet.prepare,
	solve,
};
