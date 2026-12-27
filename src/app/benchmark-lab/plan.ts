// 選んだ内容から、順に実行する依頼を並べる。

import { BENCH_SEARCH_VECTORS } from "../../domain/vectors.ts";
import type { SolverInfo } from "../../workers/protocol.ts";

/** 画面で選んだ内容。 */
export type Selection = {
	readonly solverIds: readonly string[];
	/** 種目 A を実行するか。 */
	readonly rotation: boolean;
	/** 種目 B で実行する入力。計測用の入力集合にあるスクランブル表記。 */
	readonly scrambles: readonly string[];
	/** 繰り返しの回数。 */
	readonly repeat: number;
};

/** Worker への依頼 1 件。 */
export type Job =
	| { readonly kind: "rotation"; readonly solverId: string }
	| { readonly kind: "rotation-agreement" }
	| {
			readonly kind: "search";
			readonly solverId: string;
			readonly scramble: string;
	  }
	| { readonly kind: "search-agreement"; readonly scramble: string };

export const isValidRepeat = (repeat: number): boolean =>
	Number.isInteger(repeat) && repeat >= 1;

/** 計測の後ろに、その結果どうしの相互の比較を続ける。計測がなければ何もしない。 */
const withAgreement = (
	measurements: readonly Job[],
	agreement: Job,
): readonly Job[] =>
	measurements.length === 0 ? [] : [...measurements, agreement];

/**
 * 実行する依頼を、実行する順に並べる。
 * ソルバーは一覧の順、種目 B の入力は入力集合の順にする。
 * 比べる実装の数が足りるかどうかは、ここでは見ない。Worker が「比較不能」と判定する。
 */
export const planJobs = (
	solvers: readonly SolverInfo[],
	selection: Selection,
): readonly Job[] => {
	const selected = solvers.filter(({ id }) => selection.solverIds.includes(id));
	// 種目 B の操作（IDDFS）を持つのは、対象ソルバーだけ。
	const targets = selected.filter(({ role }) => role === "target");
	const rotation = selection.rotation
		? withAgreement(
				selected.map(({ id }) => ({ kind: "rotation", solverId: id })),
				{ kind: "rotation-agreement" },
			)
		: [];
	const search = BENCH_SEARCH_VECTORS.map(({ scramble }) => scramble)
		.filter((scramble) => selection.scrambles.includes(scramble))
		.flatMap((scramble) =>
			withAgreement(
				targets.map(({ id }) => ({ kind: "search", solverId: id, scramble })),
				{ kind: "search-agreement", scramble },
			),
		);
	return [...rotation, ...search];
};

/** いまの選択で実行できるか。 */
export const isRunnable = (
	solvers: readonly SolverInfo[],
	selection: Selection,
): boolean =>
	isValidRepeat(selection.repeat) && planJobs(solvers, selection).length > 0;
