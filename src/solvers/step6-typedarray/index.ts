// Step 6: コーナー 8 個とエッジ 12 個の位置と向きを、先に確保した Uint8Array に置き、1 手ごとに上書きする。

import type { TargetSolver } from "../../domain/contract.ts";
import { formatState } from "./facelets.ts";
import { applySequence } from "./moves.ts";
import { solveIddfs } from "./search.ts";

export const step6Typedarray: TargetSolver = {
	id: "step6-typedarray",
	role: "target",
	// 領域も全 18 手の表もモジュールの評価時にできているので、ここですることはない。
	prepare: () => Promise.resolve(),
	applyMoves: (moves, iterations) =>
		formatState(applySequence(moves, iterations)),
	solveIddfs,
};
