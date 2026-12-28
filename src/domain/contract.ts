// 全 step に共通の入出力契約（ARCHITECTURE.md 4.2）。

import type { FaceletString } from "./facelet.ts";
import type { MoveSequence } from "./move.ts";

/** ソルバー ID の一覧。step のディレクトリ名と同じ値を、step の番号順に並べる。 */
export const SOLVER_IDS = [
	"step1-facelet",
	"step2-cubie",
	"step3-number-bug",
	"step4-bigint",
	"step5-typedarray",
	"step6-wasm",
] as const;
export type SolverId = (typeof SOLVER_IDS)[number];

/** 64bit × 2 出力（ARCHITECTURE.md 4.5）。各値は 0 以上 2^64 未満。 */
export type CubeWords = { readonly corners: bigint; readonly edges: bigint };

export type SearchResult = {
	readonly found: boolean;
	/** 解の Move ID 列。found が false のときは長さ 0。 */
	readonly solution: MoveSequence;
	readonly visitedNodes: number;
};

type SolverCommon = {
	/** step では SolverId のいずれか。step ではない代役は、一覧にない ID を名乗る。 */
	readonly id: string;
	/** 準備。何度呼んでもよい。 */
	readonly prepare: () => Promise<void>;
	/** 連続回転。完成状態から、列の全体を iterations 回（1 以上の整数）繰り返して適用する。 */
	readonly applyMoves: (
		moves: MoveSequence,
		iterations: number,
	) => FaceletString;
	/** 64bit × 2 出力（拡張）。適用のしかたは applyMoves と同じ。 */
	readonly applyMovesToWords?: (
		moves: MoveSequence,
		iterations: number,
	) => CubeWords;
};

/** 対象ソルバー。等価性検証で一致を求める実装。 */
export type TargetSolver = SolverCommon & {
	readonly role: "target";
	/** IDDFS 最短解探索。手数が maxDepth（0 以上の整数）以下の解を探す。 */
	readonly solveIddfs: (
		scramble: MoveSequence,
		maxDepth: number,
	) => SearchResult;
};

/** 負の対照。正しく動かないことを示す実装で、IDDFS を持たない。 */
export type NegativeControlSolver = SolverCommon & {
	readonly role: "negative-control";
};

export type Solver = TargetSolver | NegativeControlSolver;
export type SolverRole = Solver["role"];
