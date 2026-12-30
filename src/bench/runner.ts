// 種目 A と種目 B の計測（docs/experiments/README.md 4.1）。

import type {
	CubeWords,
	NumberWords,
	Solver,
	SolverCommon,
	SolverRole,
	TargetSolver,
} from "../domain/contract.ts";
import type { SearchVector } from "../domain/vectors.ts";
import type { RotationInput } from "./input.ts";
import {
	compareRotation,
	compareSearch,
	isSolutionValid,
	readComparison,
	sameSearchResult,
} from "./judge.ts";
import type { RotationReport, SearchReport } from "./report.ts";
import type { Clock } from "./timing.ts";
import { measure } from "./timing.ts";

/** 種目 A の計測の本体。出力の型は、渡したソルバーの契約のままにする。 */
const measureRotation = async <
	Role extends SolverRole,
	Facelets extends string,
	Words extends CubeWords | NumberWords,
>(
	solver: SolverCommon<Facelets, Words> & { readonly role: Role },
	input: RotationInput,
	repeat: number,
	clock: Clock,
) => {
	await solver.prepare();
	const { moves, iterations } = input;
	const { outputs, timing } = measure(
		() => solver.applyMoves(moves, iterations),
		repeat,
		clock,
	);
	const facelets = outputs[0];
	const words = solver.applyMovesToWords?.(moves, iterations) ?? null;
	const { expected } = input;
	const expectation = compareRotation({ facelets, words }, expected);
	return {
		solverId: solver.id,
		role: solver.role,
		seed: input.seed,
		length: moves.length,
		iterations,
		timing,
		nsPerMove: (timing.medianMs * 1e6) / (moves.length * iterations),
		facelets,
		words,
		stable: outputs.every((output) => output === facelets),
		expected,
		expectation,
		reading: readComparison(solver.role, expectation),
	};
};

/** 種目 A。準備、拡張操作、判定は計測区間の外で行う。 */
export const runRotation = (
	solver: Solver,
	input: RotationInput,
	repeat: number,
	clock: Clock,
): Promise<RotationReport> =>
	// 呼び出しは同じだが、分けて書くと、役割ごとに出力の型が決まる。
	solver.role === "target"
		? measureRotation(solver, input, repeat, clock)
		: measureRotation(solver, input, repeat, clock);

/** 種目 B。IDDFS を持つ対象ソルバーだけを受け取る。 */
export const runSearch = async (
	solver: TargetSolver,
	vector: SearchVector,
	repeat: number,
	clock: Clock,
): Promise<SearchReport> => {
	await solver.prepare();
	const { outputs, timing } = measure(
		() => solver.solveIddfs(vector.moves, vector.maxDepth),
		repeat,
		clock,
	);
	const result = outputs[0];
	const solutionValid = isSolutionValid(solver, vector.moves, result);
	const expectation = compareSearch(result, vector.expected);
	return {
		solverId: solver.id,
		scramble: vector.scramble,
		maxDepth: vector.maxDepth,
		timing,
		nodesPerSecond: result.visitedNodes / (timing.medianMs / 1000),
		result,
		stable: outputs.every((output) => sameSearchResult(output, result)),
		solutionValid,
		expectation,
		reading: readComparison(solver.role, expectation),
	};
};
