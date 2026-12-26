// 一括検証（docs/experiments/README.md 3.4）。テストから呼ぶ。テストの枠組みには依存しない。

import type { Solver, TargetSolver } from "../domain/contract.ts";
import type { MoveSequence } from "../domain/move.ts";
import {
	IDENTITY_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
} from "../domain/vectors.ts";
import type { RotationExpectation } from "./input.ts";
import { rotationBenchInputs, verificationInputs } from "./input.ts";
import type { RotationOutput } from "./judge.ts";
import {
	agreementOf,
	compareRotation,
	compareSearch,
	isSolutionValid,
	sameSearchResult,
	sameWords,
} from "./judge.ts";
import type { Agreement, Comparison } from "./report.ts";

type RotationCase = {
	readonly name: string;
	readonly moves: MoveSequence;
	readonly iterations: number;
	readonly expected: RotationExpectation | null;
};

const rotationCases = (): readonly RotationCase[] => [
	...[...ROTATION_VECTORS, ...IDENTITY_VECTORS].map((vector) => ({
		name: `連続回転「${vector.scramble}」× ${vector.iterations}`,
		moves: vector.moves,
		iterations: vector.iterations,
		expected: vector,
	})),
	{ name: "種目 A の列 × 1", ...rotationBenchInputs().once },
	...verificationInputs().map((input, k) => ({
		name: `検証用の列 ${k}`,
		...input,
	})),
];

const isTarget = (solver: Solver): solver is TargetSolver =>
	solver.role === "target";

const describeComparison = (comparison: Comparison): readonly string[] =>
	comparison.kind === "mismatch"
		? [`期待値と不一致（${comparison.differences.join("、")}）`]
		: [];

const describeAgreement = (
	label: string,
	agreement: Agreement,
): readonly string[] =>
	agreement.kind === "disagree"
		? [
				`${label}が不一致（${agreement.groups.map((group) => group.join(" = ")).join(" ≠ ")}）`,
			]
		: [];

/**
 * 対象ソルバーを検証し、見つかった問題を文で返す。問題がなければ空の配列を返す。
 * 負の対照は対象にしない。
 */
export const verifySolvers = async (
	solvers: readonly Solver[],
): Promise<readonly string[]> => {
	const targets = solvers.filter(isTarget);
	await Promise.all(targets.map((solver) => solver.prepare()));

	const rotationFindings = rotationCases().flatMap((testCase) => {
		const outputs = targets.map((solver) => {
			const output: RotationOutput = {
				facelets: solver.applyMoves(testCase.moves, testCase.iterations),
				words:
					solver.applyMovesToWords?.(testCase.moves, testCase.iterations) ??
					null,
			};
			return { solverId: solver.id, output };
		});
		const withWords = outputs.flatMap(({ solverId, output }) =>
			output.words === null ? [] : [{ solverId, output: output.words }],
		);
		return [
			...outputs.flatMap(({ solverId, output }) =>
				describeComparison(compareRotation(output, testCase.expected)).map(
					(problem) => `${solverId}: ${problem}`,
				),
			),
			...describeAgreement(
				"相互一致",
				agreementOf(outputs, (a, b) => a.facelets === b.facelets),
			),
			...describeAgreement("ビット単位比較", agreementOf(withWords, sameWords)),
		].map((problem) => `${testCase.name}: ${problem}`);
	});

	const searchFindings = SEARCH_VECTORS.flatMap((vector) => {
		const outputs = targets.map((solver) => ({
			solver,
			solverId: solver.id,
			output: solver.solveIddfs(vector.moves, vector.maxDepth),
		}));
		return [
			...outputs.flatMap(({ solver, solverId, output }) => [
				...describeComparison(compareSearch(output, vector.expected)).map(
					(problem) => `${solverId}: ${problem}`,
				),
				...(isSolutionValid(solver, vector.moves, output)
					? []
					: [`${solverId}: 解が妥当でない`]),
			]),
			...describeAgreement("相互一致", agreementOf(outputs, sameSearchResult)),
		].map(
			(problem) =>
				`IDDFS「${vector.scramble}」上限 ${vector.maxDepth}: ${problem}`,
		);
	});

	return [...rotationFindings, ...searchFindings];
};
