// Step 2: コーナー 8 個とエッジ 12 個の位置と向きを、1 つのオブジェクトと 4 本の配列で持つ。

import type { TargetSolver } from "../../domain/contract.ts";
import type { StateSolver } from "../../domain/state-solver.ts";
import { formatState } from "./facelets.ts";
import { applySequence } from "./moves.ts";
import { solveIddfs } from "./search.ts";
import { solve } from "./solve.ts";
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

/** 解法ソルバー。1 手深くなるごとに時間が約 13 倍になる探索なので、手数上限を小さくとどめる。 */
export const step2CubieStateSolver: StateSolver = {
	id: step2Cubie.id,
	maxDepthLimit: 8,
	defaultMaxDepth: 6,
	prepare: step2Cubie.prepare,
	solve,
};
