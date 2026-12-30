// Step 2: コーナー 8 個とエッジ 12 個の位置と向きを、1 つのオブジェクトと 4 本の配列で持つ。

import type { TargetSolver } from "../../domain/contract.ts";
import { formatState } from "./facelets.ts";
import { applySequence } from "./moves.ts";
import { solveIddfs } from "./search.ts";
import { SOLVED_STATE } from "./state.ts";

export const step2Cubie: TargetSolver = {
	id: "step2-cubie",
	role: "target",
	// 全 18 手の表はモジュールの評価時にできているので、ここですることはない。
	prepare: () => Promise.resolve(),
	applyMoves: (moves, iterations) =>
		formatState(applySequence(SOLVED_STATE, moves, iterations)),
	solveIddfs,
};
