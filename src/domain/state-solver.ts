// 解法の契約（ARCHITECTURE.md 4.6）。フェイスレット文字列で与えた状態を解く。
// 完成状態からの Move ID 列だけを入力に取る共通入出力契約（contract.ts）とは、別の契約である。

import type { FaceletString } from "./facelet.ts";
import type { MoveSequence } from "./move.ts";

/** 一覧に載せる解法ソルバーの情報。画面は、解法ソルバーごとの違いをこれだけから知る。 */
export type StateSolverInfo = {
	/** 解法ソルバー ID。一覧の中で重複しない。step の IDDFS を使うものは、step のソルバー ID と同じにする。 */
	readonly id: string;
	/** 受け取れる手数上限の最大値。 */
	readonly maxDepthLimit: number;
	/** 手数上限の既定値。0 以上で、maxDepthLimit 以下。 */
	readonly defaultMaxDepth: number;
};

/** 解法の結果。 */
export type SolveResult =
	| {
			readonly kind: "solved";
			/** 初期状態に左から順に適用すると、完成状態になる Move ID 列。完成状態の解は長さ 0。 */
			readonly solution: MoveSequence;
	  }
	/** 手数上限までに見つからなかった。 */
	| { readonly kind: "not-found" }
	/** 入力が、完成状態から回転で到達できる状態ではない。どこまで検出するかは、実装による。 */
	| { readonly kind: "invalid-input" };

/** 解法ソルバー。 */
export type StateSolver = StateSolverInfo & {
	/** 準備。何度呼んでもよい。 */
	readonly prepare: () => Promise<void>;
	/**
	 * 解法。手数が maxDepth（0 以上 maxDepthLimit 以下の整数）以下の解を探す。最短かどうかは、実装による。
	 * 到達できない状態を渡しても、solved は返さない。
	 */
	readonly solve: (facelets: FaceletString, maxDepth: number) => SolveResult;
};
