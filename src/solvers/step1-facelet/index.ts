// Step 1: 54 マスの色配列を、フェイスレットの置換で回す。

import type { TargetSolver } from "../../domain/contract.ts";
import { solveIddfs } from "./search.ts";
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
