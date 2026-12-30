// 判定と計測の結果の型。型だけを置く。workers/protocol.ts が app 向けに再エクスポートする。

import type {
	CubeWords,
	NumberWords,
	SearchResult,
} from "../domain/contract.ts";
import type { FaceletString } from "../domain/facelet.ts";
import type { RotationVector } from "../domain/vectors.ts";

/** 連続回転の期待値。domain の RotationVector も、この形を満たす。 */
export type RotationExpectation = Pick<RotationVector, "facelets" | "words">;

/** 期待値と異なっていた項目。 */
export type Difference =
	"facelets" | "corners" | "edges" | "found" | "solution" | "visitedNodes";

/** 期待値との照合の結果。 */
export type Comparison =
	| { readonly kind: "match" }
	| { readonly kind: "mismatch"; readonly differences: readonly Difference[] }
	| { readonly kind: "no-expectation" };

/** 照合の結果の読み方。期待どおり、期待に反する、判断しない（期待値がない）のどれか。 */
export type ExpectationReading = "as-expected" | "contrary" | "undetermined";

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

/** 種目 A の報告のうち、役割によって型が変わらない部分。 */
type RotationReportCommon = {
	readonly solverId: string;
	readonly seed: number;
	readonly length: number;
	readonly iterations: number;
	readonly timing: Timing;
	/** 1 Move あたりの時間（ナノ秒）。中央値 ÷ (length × iterations)。 */
	readonly nsPerMove: number;
	/** 繰り返しの間で出力が変わらなかったか。 */
	readonly stable: boolean;
	/** 入力の期待値。文書に期待値のない入力では null。 */
	readonly expected: RotationExpectation | null;
	/** 期待値との照合の結果と、その読み方。 */
	readonly expectation: Comparison;
	readonly reading: ExpectationReading;
};

/** facelets は 1 回目の出力、words は拡張操作の出力。拡張操作を持たない実装では、words が null。 */
export type TargetRotationReport = RotationReportCommon & {
	readonly role: "target";
	readonly facelets: FaceletString;
	readonly words: CubeWords | null;
};

/** 負の対照の出力は、破綻した値のまま持つ。facelets は、フェイスレット文字列の形式を満たすとは限らない。 */
export type NegativeControlRotationReport = RotationReportCommon & {
	readonly role: "negative-control";
	readonly facelets: string;
	readonly words: NumberWords | null;
};

export type RotationReport =
	TargetRotationReport | NegativeControlRotationReport;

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
	/** 期待値との照合の結果と、その読み方。 */
	readonly expectation: Comparison;
	readonly reading: ExpectationReading;
};
