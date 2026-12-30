// 依頼を受けて bench を呼び、応答を作る（ARCHITECTURE.md 2.7）。Worker の外でもテストできる。

import { rotationBenchInputs } from "../bench/input.ts";
import {
	canCrossCheckRotation,
	canCrossCheckSearch,
	crossCheckRotation,
	crossCheckSearch,
} from "../bench/judge.ts";
import { runRotation, runSearch } from "../bench/runner.ts";
import type { Clock } from "../bench/timing.ts";
import { isValidRepeat } from "../bench/timing.ts";
import type { Solver } from "../domain/contract.ts";
import { BENCH_SEARCH_VECTORS } from "../domain/vectors.ts";
import type {
	BenchResponse,
	FailureReason,
	WorkerEnvironment,
} from "./protocol.ts";
import { isBenchRequest } from "./protocol.ts";

/** 依頼の処理に要るもの。Worker エントリが実物を、テストが偽物を渡す。 */
export type HandlerContext = {
	readonly solvers: readonly Solver[];
	readonly clock: Clock;
	readonly environment: WorkerEnvironment;
};

/** registry が空のときだけ、配線確認用の代役を一覧にする。 */
export const selectSolvers = (
	registry: readonly Solver[],
	createStandIn: () => Solver,
): readonly Solver[] => (registry.length === 0 ? [createStandIn()] : registry);

const failed = (reason: FailureReason, message: string): BenchResponse => ({
	kind: "failed",
	reason,
	message,
});

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

/** 準備または操作が投げた例外を、失敗した計測という応答にする。 */
const solverFailed =
	({ id, role }: Solver) =>
	(error: unknown): BenchResponse => ({
		kind: "solver-failed",
		solverId: id,
		role,
		message: messageOf(error),
	});

const invalidRepeat = (repeat: number): BenchResponse =>
	failed(
		"invalid-request",
		`繰り返しの回数は 1 以上の整数にしてください: ${repeat}`,
	);

const unknownSolver = (solverId: string): BenchResponse =>
	failed("unknown-solver", `一覧にないソルバーです: ${solverId}`);

const INCOMPARABLE_REPORTS = failed(
	"invalid-request",
	"同じ入力に対する、重複のないソルバーの結果を渡してください",
);

/**
 * 依頼を処理する。届いた値が依頼の形をしているかは、ここで確かめる。
 * 形の不正な依頼は failed の、ソルバーが例外を投げた計測は solver-failed の応答にする。
 */
export const handleRequest = async (
	request: unknown,
	{ solvers, clock, environment }: HandlerContext,
): Promise<BenchResponse> => {
	if (!isBenchRequest(request)) {
		return failed("invalid-request", "依頼の形式が不正です");
	}
	const find = (solverId: string) =>
		solvers.find((solver) => solver.id === solverId);
	switch (request.kind) {
		case "list-solvers":
			return {
				kind: "solvers",
				solvers: solvers.map((solver) => ({
					id: solver.id,
					role: solver.role,
					hasWords: solver.applyMovesToWords !== undefined,
				})),
			};
		case "run-rotation": {
			const solver = find(request.solverId);
			if (!isValidRepeat(request.repeat)) {
				return invalidRepeat(request.repeat);
			}
			if (solver === undefined) {
				return unknownSolver(request.solverId);
			}
			const { bench } = rotationBenchInputs();
			return runRotation(solver, bench, request.repeat, clock).then(
				(report): BenchResponse => ({ kind: "rotation", report, environment }),
				solverFailed(solver),
			);
		}
		case "run-search": {
			const solver = find(request.solverId);
			const vector = BENCH_SEARCH_VECTORS.find(
				({ scramble }) => scramble === request.scramble,
			);
			if (!isValidRepeat(request.repeat)) {
				return invalidRepeat(request.repeat);
			}
			if (solver === undefined) {
				return unknownSolver(request.solverId);
			}
			if (solver.role !== "target") {
				return failed(
					"unsupported-event",
					`種目 B を持たないソルバーです: ${solver.id}`,
				);
			}
			if (vector === undefined) {
				return failed(
					"unknown-input",
					`計測用の入力集合にないスクランブルです: ${request.scramble}`,
				);
			}
			return runSearch(solver, vector, request.repeat, clock).then(
				(report): BenchResponse => ({ kind: "search", report, environment }),
				solverFailed(solver),
			);
		}
		case "cross-check-rotation":
			return canCrossCheckRotation(request.reports)
				? {
						kind: "rotation-agreement",
						agreement: crossCheckRotation(request.reports),
					}
				: INCOMPARABLE_REPORTS;
		case "cross-check-search":
			return canCrossCheckSearch(request.reports)
				? {
						kind: "search-agreement",
						agreement: crossCheckSearch(request.reports),
					}
				: INCOMPARABLE_REPORTS;
	}
};

/**
 * message イベントの受け手を作る。依頼を処理し、応答を send で送る。
 * 処理の途中の想定外の例外と、送れなかったときの例外は、reportFailure に渡す。
 */
export const createMessageListener =
	(
		context: HandlerContext,
		send: (response: BenchResponse) => void,
		reportFailure: (error: unknown) => void,
	) =>
	({ data }: { readonly data: unknown }): Promise<void> =>
		handleRequest(data, context).then(send).catch(reportFailure);
