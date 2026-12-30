// 等価性検証の 4 つの判定（docs/experiments/README.md 3.3）。

import type {
	CubeWords,
	NumberWords,
	SearchResult,
	SolverRole,
	TargetSolver,
} from "../domain/contract.ts";
import { SOLVED_FACELETS } from "../domain/facelet.ts";
import type { MoveSequence } from "../domain/move.ts";
import { isMoveId } from "../domain/move.ts";
import type {
	Agreement,
	Comparison,
	Difference,
	ExpectationReading,
	RotationAgreement,
	RotationExpectation,
	RotationReport,
	SearchReport,
} from "./report.ts";

/** 連続回転の出力。対象ソルバーのものも、負の対照のものも渡せる。 */
export type RotationOutput = {
	readonly facelets: string;
	readonly words: CubeWords | NumberWords | null;
};

export const sameMoves = (a: MoveSequence, b: MoveSequence): boolean =>
	a.length === b.length && a.every((move, index) => move === b[index]);

export const sameWords = (a: CubeWords, b: CubeWords): boolean =>
	a.corners === b.corners && a.edges === b.edges;

export const sameSearchResult = (a: SearchResult, b: SearchResult): boolean =>
	a.found === b.found &&
	a.visitedNodes === b.visitedNodes &&
	sameMoves(a.solution, b.solution);

const toComparison = (
	checks: readonly (readonly [Difference, boolean])[],
): Comparison => {
	const differences = checks
		.filter(([, same]) => !same)
		.map(([difference]) => difference);
	return differences.length === 0
		? { kind: "match" }
		: { kind: "mismatch", differences };
};

/**
 * 出力した値が、期待値の整数と数学的に等しいか。
 * 期待値を number に変換して比べることはしない。2^53 を超える整数は丸められ、異なる値が等しくなりうる。
 */
const equalsInteger = (value: bigint | number, expected: bigint): boolean =>
	typeof value === "bigint"
		? value === expected
		: Number.isInteger(value) && BigInt(value) === expected;

/** 期待値との照合（連続回転）。拡張操作を持たない出力では、2 ワードを比べない。 */
export const compareRotation = (
	output: RotationOutput,
	expected: RotationExpectation | null,
): Comparison =>
	expected === null
		? { kind: "no-expectation" }
		: toComparison([
				["facelets", output.facelets === expected.facelets],
				[
					"corners",
					output.words === null ||
						equalsInteger(output.words.corners, expected.words.corners),
				],
				[
					"edges",
					output.words === null ||
						equalsInteger(output.words.edges, expected.words.edges),
				],
			]);

/** 期待値との照合（IDDFS）。 */
export const compareSearch = (
	result: SearchResult,
	expected: SearchResult | null,
): Comparison =>
	expected === null
		? { kind: "no-expectation" }
		: toComparison([
				["found", result.found === expected.found],
				["solution", sameMoves(result.solution, expected.solution)],
				["visitedNodes", result.visitedNodes === expected.visitedNodes],
			]);

const READINGS = {
	target: {
		match: "as-expected",
		mismatch: "contrary",
		"no-expectation": "undetermined",
	},
	"negative-control": {
		match: "contrary",
		mismatch: "as-expected",
		"no-expectation": "undetermined",
	},
} satisfies Readonly<
	Record<SolverRole, Readonly<Record<Comparison["kind"], ExpectationReading>>>
>;

/** 照合の結果の読み方。負の対照では、不一致が期待どおりになる。 */
export const readComparison = (
	role: SolverRole,
	comparison: Comparison,
): ExpectationReading => READINGS[role][comparison.kind];

type Entry<Output> = { readonly solverId: string; readonly output: Output };

/** 出力が等しい実装ごとにまとめる。2 つに満たないときは比較不能。 */
export const agreementOf = <Output>(
	entries: readonly Entry<Output>[],
	same: (a: Output, b: Output) => boolean,
): Agreement => {
	// 各実装について、同じ出力を最初に出した実装の位置を求める。
	const firsts = entries.map((entry) =>
		entries.findIndex((other) => same(other.output, entry.output)),
	);
	const groups = [...new Set(firsts)].map((first) =>
		entries
			.filter((_, index) => firsts[index] === first)
			.map((entry) => entry.solverId),
	);
	const [group, ...others] = groups;
	return entries.length < 2 || group === undefined
		? { kind: "not-comparable" }
		: others.length === 0
			? { kind: "agree", solverIds: group }
			: { kind: "disagree", groups };
};

const hasUniqueSolvers = (
	reports: readonly { readonly solverId: string }[],
): boolean =>
	new Set(reports.map((report) => report.solverId)).size === reports.length;

/** 報告が、同じ入力に対する、重複のないソルバーのものか（連続回転）。 */
export const canCrossCheckRotation = (
	reports: readonly RotationReport[],
): boolean => {
	const [first] = reports;
	return (
		hasUniqueSolvers(reports) &&
		reports.every(
			(report) =>
				report.seed === first?.seed &&
				report.length === first.length &&
				report.iterations === first.iterations,
		)
	);
};

/** 報告が、同じ入力に対する、重複のないソルバーのものか（IDDFS）。 */
export const canCrossCheckSearch = (
	reports: readonly SearchReport[],
): boolean => {
	const [first] = reports;
	return (
		hasUniqueSolvers(reports) &&
		reports.every(
			(report) =>
				report.scramble === first?.scramble &&
				report.maxDepth === first.maxDepth,
		)
	);
};

/** 相互一致とビット単位比較（連続回転）。対象ソルバーだけを比べる。 */
export const crossCheckRotation = (
	reports: readonly RotationReport[],
): RotationAgreement => {
	const targets = reports.filter((report) => report.role === "target");
	return {
		facelets: agreementOf(
			targets.map(({ solverId, facelets }) => ({ solverId, output: facelets })),
			(a, b) => a === b,
		),
		words: agreementOf(
			targets.flatMap(({ solverId, words }) =>
				words === null ? [] : [{ solverId, output: words }],
			),
			sameWords,
		),
	};
};

/** 相互一致（IDDFS）。 */
export const crossCheckSearch = (reports: readonly SearchReport[]): Agreement =>
	agreementOf(
		reports.map(({ solverId, result }) => ({ solverId, output: result })),
		sameSearchResult,
	);

/**
 * 解の妥当性。スクランブルに解を続けた列を、同じ実装の連続回転に渡す。
 * found が false のときは、確かめる解がないので妥当とする。
 */
export const isSolutionValid = (
	solver: Pick<TargetSolver, "applyMoves">,
	scramble: MoveSequence,
	result: SearchResult,
): boolean =>
	!result.found ||
	(result.solution.every(isMoveId) &&
		solver.applyMoves(Uint8Array.of(...scramble, ...result.solution), 1) ===
			SOLVED_FACELETS);
