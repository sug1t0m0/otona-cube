// 判定と計測の結果の型。型だけを置く。workers/protocol.ts が app 向けに再エクスポートする。

import type {
	CubeWords,
	SearchResult,
	SolverRole,
} from "../domain/contract.ts";
import type { FaceletString } from "../domain/facelet.ts";

/** 期待値と異なっていた項目。 */
export type Difference =
	"facelets" | "corners" | "edges" | "found" | "solution" | "visitedNodes";

/** 期待値との照合の結果。 */
export type Comparison =
	| { readonly kind: "match" }
	| { readonly kind: "mismatch"; readonly differences: readonly Difference[] }
	| { readonly kind: "no-expectation" };

/** 相互一致とビット単位比較の結果。solverIds と groups は、渡した順に並べる。 */
export type Agreement =
	| { readonly kind: "agree"; readonly solverIds: readonly string[] }
	| {
			readonly kind: "disagree";
			readonly groups: readonly (readonly string[])[];
	  }
	| { readonly kind: "not-comparable" };

export type RotationAgreement = {
	/** 相互一致（フェイスレット文字列）。 */
	readonly facelets: Agreement;
	/** ビット単位比較（corners と edges）。 */
	readonly words: Agreement;
};

export type Timing = {
	/** 各回の経過時間（ミリ秒）。実行した順。 */
	readonly samplesMs: readonly number[];
	readonly medianMs: number;
	readonly minMs: number;
};

export type RotationReport = {
	readonly solverId: string;
	readonly role: SolverRole;
	readonly seed: number;
	readonly length: number;
	readonly iterations: number;
	readonly timing: Timing;
	/** 1 Move あたりの時間（ナノ秒）。中央値 ÷ (length × iterations)。 */
	readonly nsPerMove: number;
	/** 1 回目の出力。 */
	readonly facelets: FaceletString;
	/** 拡張操作の出力。持たない実装では null。 */
	readonly words: CubeWords | null;
	/** 繰り返しの間で出力が変わらなかったか。 */
	readonly stable: boolean;
	readonly expectation: Comparison;
};

export type SearchReport = {
	readonly solverId: string;
	readonly scramble: string;
	readonly maxDepth: number;
	readonly timing: Timing;
	/** 1 秒あたりの訪問ノード数。中央値が 0 のときは有限の値にならない。 */
	readonly nodesPerSecond: number;
	/** 1 回目の出力。 */
	readonly result: SearchResult;
	readonly stable: boolean;
	readonly solutionValid: boolean;
	readonly expectation: Comparison;
};
