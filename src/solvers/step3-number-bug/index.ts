// Step 3: 状態を 64bit × 2 のビットレイアウトに詰め、number とビット演算子で扱う。正しく動かない負の対照である。

import type { NegativeControlSolver } from "../../domain/contract.ts";
import { formatState } from "./facelets.ts";
import { applySequence } from "./moves.ts";
import { SOLVED_STATE } from "./state.ts";

export const step3NumberBug: NegativeControlSolver = {
	id: "step3-number-bug",
	role: "negative-control",
	// 全 18 手の表はモジュールの評価時にできているので、ここですることはない。
	prepare: () => Promise.resolve(),
	applyMoves: (moves, iterations) =>
		formatState(applySequence(SOLVED_STATE, moves, iterations)),
	// 破綻した値を、変換せずに返す。手がない列でも、呼び出しごとに新しい値にする。
	applyMovesToWords: (moves, iterations) => ({
		...applySequence(SOLVED_STATE, moves, iterations),
	}),
};
