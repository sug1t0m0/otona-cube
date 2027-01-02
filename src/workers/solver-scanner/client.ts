// 解法用の Worker を生成して依頼を送る（ARCHITECTURE.md 2.7）。依頼 1 件につき Worker を 1 つ使う。
// どの関数も例外を投げず、終わり方を、kind で区別できる値で返す。

import type { FaceletString } from "../../domain/facelet.ts";
import type { SolveResult } from "../../domain/state-solver.ts";
import type {
	FailedResponse,
	SolverFailedResponse,
	SolverScannerRequest,
	SolverScannerResponse,
	SolversResponse,
} from "./protocol.ts";
import { isSolverScannerResponse, messageOf } from "./protocol.ts";

/** 呼び出した側が中止した。 */
export type Aborted = { readonly kind: "aborted" };

/** 一覧の取得の終わり方。 */
export type ListOutcome = SolversResponse | FailedResponse | Aborted;

/** 解法の終わり方。解法の 3 通りの結果、解法ソルバーの例外、そのほかの失敗、中止を区別する。 */
export type SolveOutcome =
	SolveResult | SolverFailedResponse | FailedResponse | Aborted;

/** Worker からの通知。応答なら data を、実行の失敗なら message を持つ。data の形は、受け取ってから確かめる。 */
export type SolverWorkerEvent = {
	readonly data?: unknown;
	readonly message?: string;
};

/** client が Worker に求める面。実物の Worker も、テスト用の偽物も、この形を満たす。 */
export type SolverWorker = {
	postMessage(request: SolverScannerRequest): void;
	terminate(): void;
	addEventListener(
		type: "message" | "error" | "messageerror",
		listener: (event: SolverWorkerEvent) => void,
	): void;
};

export type RequestOptions = {
	/** 中止の合図。中止されたら Worker を破棄し、aborted で終わる。 */
	readonly signal?: AbortSignal;
	/** Worker の生成を差し替える。テストで使う。 */
	readonly spawn?: () => SolverWorker;
};

const spawnSolverWorker = (): SolverWorker =>
	new Worker(new URL("./solver.worker.ts", import.meta.url), {
		type: "module",
	});

const failed = (message: string): FailedResponse => ({
	kind: "failed",
	message,
});

const unexpected = ({ kind }: SolverScannerResponse): FailedResponse =>
	failed(`想定外の応答です: ${kind}`);

/**
 * 依頼を 1 件送り、応答を 1 件受け取る。
 * 応答、失敗、中止のどれで終わっても、Worker を破棄する。
 */
const request = (
	message: SolverScannerRequest,
	{ signal, spawn = spawnSolverWorker }: RequestOptions = {},
): Promise<SolverScannerResponse | Aborted> =>
	new Promise<SolverScannerResponse | Aborted>((resolve) => {
		if (signal?.aborted) {
			resolve({ kind: "aborted" });
			return;
		}
		const worker = spawn();
		const onAbort = () => finish({ kind: "aborted" });
		const finish = (outcome: SolverScannerResponse | Aborted) => {
			worker.terminate();
			signal?.removeEventListener("abort", onAbort);
			resolve(outcome);
		};
		worker.addEventListener("message", ({ data }) =>
			finish(
				isSolverScannerResponse(data)
					? data
					: failed("Worker の応答の形式が不正です"),
			),
		);
		worker.addEventListener("error", ({ message: reason }) =>
			finish(failed(reason || "Worker の実行に失敗しました")),
		);
		worker.addEventListener("messageerror", () =>
			finish(failed("Worker の応答を読み取れません")),
		);
		signal?.addEventListener("abort", onAbort, { once: true });
		try {
			worker.postMessage(message);
		} catch (error) {
			finish(failed(messageOf(error)));
		}
		// Worker を生成できなかったときだけ、ここに来る。
	}).catch((error) => failed(messageOf(error)));

/** 解法ソルバーの一覧と、既定の解法ソルバーの ID を取得する。 */
export const listStateSolvers = async (
	options?: RequestOptions,
): Promise<ListOutcome> => {
	const outcome = await request({ kind: "list-solvers" }, options);
	switch (outcome.kind) {
		case "solvers":
		case "failed":
		case "aborted":
			return outcome;
		default:
			return unexpected(outcome);
	}
};

/** facelets の状態を、選んだ解法ソルバーで解く。同時に 1 件だけ実行することは、呼び出す側が守る。 */
export const solveState = async (
	solverId: string,
	facelets: FaceletString,
	maxDepth: number,
	options?: RequestOptions,
): Promise<SolveOutcome> => {
	const outcome = await request(
		{ kind: "solve", solverId, facelets, maxDepth },
		options,
	);
	return outcome.kind === "solvers" ? unexpected(outcome) : outcome;
};
