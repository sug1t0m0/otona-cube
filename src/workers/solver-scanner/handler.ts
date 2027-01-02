// 依頼を受けて解法ソルバーを呼び、応答を作る（ARCHITECTURE.md 2.7）。Worker の外でもテストできる。

import type { StateSolver } from "../../domain/state-solver.ts";
import type { FailedResponse, SolverScannerResponse } from "./protocol.ts";
import { isSolverScannerRequest, messageOf } from "./protocol.ts";

/** 依頼の処理に要るもの。Worker エントリが registry の値を、テストが偽物を渡す。 */
export type HandlerContext = {
	readonly solvers: readonly StateSolver[];
	/** 既定の解法ソルバー。solvers の中の 1 つ。 */
	readonly defaultSolver: StateSolver;
};

const failed = (message: string): FailedResponse => ({
	kind: "failed",
	message,
});

/**
 * 依頼を処理する。届いた値が正しい依頼かどうかは、ここで確かめる。
 * 不正な依頼は failed の、解法ソルバーが投げた例外は solver-failed の応答にする。
 */
export const handleRequest = async (
	request: unknown,
	{ solvers, defaultSolver }: HandlerContext,
): Promise<SolverScannerResponse> => {
	if (!isSolverScannerRequest(request)) {
		return failed("依頼の形式が不正です");
	}
	switch (request.kind) {
		case "list-solvers":
			return {
				kind: "solvers",
				// 関数は境界を越えられないので、情報だけを取り出す。
				solvers: solvers.map(({ id, maxDepthLimit, defaultMaxDepth }) => ({
					id,
					maxDepthLimit,
					defaultMaxDepth,
				})),
				defaultSolverId: defaultSolver.id,
			};
		case "solve": {
			const { solverId, facelets, maxDepth } = request;
			const solver = solvers.find(({ id }) => id === solverId);
			if (solver === undefined) {
				return failed(`一覧にない解法ソルバーです: ${solverId}`);
			}
			const { maxDepthLimit } = solver;
			if (
				!Number.isInteger(maxDepth) ||
				maxDepth < 0 ||
				maxDepth > maxDepthLimit
			) {
				return failed(
					`手数上限は 0 以上 ${maxDepthLimit} 以下の整数にしてください: ${maxDepth}`,
				);
			}
			try {
				await solver.prepare();
				return solver.solve(facelets, maxDepth);
			} catch (error) {
				return { kind: "solver-failed", message: messageOf(error) };
			}
		}
	}
};

/**
 * message イベントの受け手を作る。依頼を処理し、応答を send で送る。
 * 送れなかったときなどの想定外の例外は、reportFailure に渡す。
 */
export const createMessageListener =
	(
		context: HandlerContext,
		send: (response: SolverScannerResponse) => void,
		reportFailure: (error: unknown) => void,
	) =>
	({ data }: { readonly data: unknown }): Promise<void> =>
		handleRequest(data, context).then(send).catch(reportFailure);
