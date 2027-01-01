// Step 4: 状態を 64bit × 2 のビットレイアウトに詰め、bigint とビット演算子で扱う。

import type { TargetSolver } from "../../domain/contract.ts";
import type { StateSolver } from "../../domain/state-solver.ts";
import { formatState } from "./facelets.ts";
import { applySequence } from "./moves.ts";
import { solveIddfs } from "./search.ts";
import { solve } from "./solve.ts";
import { SOLVED_STATE } from "./state.ts";

export const step4Bigint: TargetSolver = {
	id: "step4-bigint",
	role: "target",
	// 全 18 手の表はモジュールの評価時にできているので、ここですることはない。
	prepare: () => Promise.resolve(),
	applyMoves: (moves, iterations) =>
		formatState(applySequence(SOLVED_STATE, moves, iterations)),
	solveIddfs,
	// 手がない列でも完成状態そのものを渡さず、呼び出しごとに新しい値にする。
	applyMovesToWords: (moves, iterations) => ({
		...applySequence(SOLVED_STATE, moves, iterations),
	}),
};

/** 解法ソルバー。1 手深くなるごとに時間が約 13 倍になる探索なので、手数上限を小さくとどめる。 */
export const step4BigintStateSolver: StateSolver = {
	id: step4Bigint.id,
	maxDepthLimit: 8,
	defaultMaxDepth: 6,
	prepare: step4Bigint.prepare,
	solve,
};
