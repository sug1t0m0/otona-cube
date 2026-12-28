// 配線確認用の代役（docs/experiments/README.md 3.6）。状態遷移を実装せず、表を引いて答える。

import type { TargetSolver } from "../domain/contract.ts";
import { SOLVED_FACELETS } from "../domain/facelet.ts";
import type { MoveSequence } from "../domain/move.ts";
import type { RotationVector } from "../domain/vectors.ts";
import {
	BENCH_SEARCH_VECTORS,
	IDENTITY_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
	SOLVED_WORDS,
} from "../domain/vectors.ts";
import { rotationBenchInputs } from "./input.ts";
import { sameMoves } from "./judge.ts";

/** ソルバー ID の一覧（SOLVER_IDS）にない ID。 */
export const STAND_IN_ID = "stand-in";

type RotationRow = Pick<
	RotationVector,
	"moves" | "iterations" | "facelets" | "words"
>;

/** 代役を作る。種目 A の計測入力の列も、ここで生成する。 */
export const createStandIn = (): TargetSolver => {
	const rotations: readonly RotationRow[] = [
		...ROTATION_VECTORS,
		...IDENTITY_VECTORS,
		...Object.values(rotationBenchInputs()).flatMap(
			({ moves, iterations, expected }) =>
				expected === null ? [] : [{ moves, iterations, ...expected }],
		),
	];
	const searches = [...SEARCH_VECTORS, ...BENCH_SEARCH_VECTORS];
	const findRotation = (moves: MoveSequence, iterations: number) =>
		rotations.find(
			(row) => row.iterations === iterations && sameMoves(row.moves, moves),
		);
	return {
		id: STAND_IN_ID,
		role: "target",
		prepare: () => Promise.resolve(),
		applyMoves: (moves, iterations) =>
			findRotation(moves, iterations)?.facelets ?? SOLVED_FACELETS,
		applyMovesToWords: (moves, iterations) => ({
			...(findRotation(moves, iterations)?.words ?? SOLVED_WORDS),
		}),
		solveIddfs: (scramble, maxDepth) => {
			const expected = searches.find(
				(vector) =>
					vector.maxDepth === maxDepth && sameMoves(vector.moves, scramble),
			)?.expected;
			return expected === undefined
				? { found: false, solution: new Uint8Array(0), visitedNodes: 0 }
				: { ...expected, solution: expected.solution.slice() };
		},
	};
};
