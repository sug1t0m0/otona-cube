// Worker を生成して依頼を送る（ARCHITECTURE.md 2.7）。依頼 1 件につき Worker を 1 つ使う。

import type {
	Agreement,
	BenchRequest,
	BenchResponse,
	RotationAgreement,
	RotationOutcome,
	RotationReport,
	SearchOutcome,
	SearchReport,
	SolverInfo,
} from "./protocol.ts";
import { isBenchResponse } from "./protocol.ts";

/** Worker からの通知。応答なら data を、実行の失敗なら message を持つ。data の形は、受け取ってから確かめる。 */
export type BenchWorkerEvent = {
	readonly data?: unknown;
	readonly message?: string;
};

/** client が Worker に求める面。実物の Worker も、テスト用の偽物も、この形を満たす。 */
export type BenchWorker = {
	postMessage(request: BenchRequest): void;
	terminate(): void;
	addEventListener(
		type: "message" | "error" | "messageerror",
		listener: (event: BenchWorkerEvent) => void,
	): void;
};

export type RequestOptions = {
	/** 中止の合図。中止されたら Worker を破棄し、signal.reason で失敗する。 */
	readonly signal?: AbortSignal;
	/** Worker の生成を差し替える。テストで使う。 */
	readonly spawn?: () => BenchWorker;
};

const spawnBenchWorker = (): BenchWorker =>
	new Worker(new URL("./bench.worker.ts", import.meta.url), { type: "module" });

/**
 * 依頼を 1 件送り、応答を 1 件受け取る。
 * 応答、失敗、中止のどれで終わっても、Worker を破棄する。
 */
const request = (
	message: BenchRequest,
	{ signal, spawn = spawnBenchWorker }: RequestOptions = {},
): Promise<BenchResponse> =>
	new Promise((resolve, reject) => {
		if (signal?.aborted) {
			reject(signal.reason);
			return;
		}
		const worker = spawn();
		const onAbort = () => finish(() => reject(signal?.reason));
		const finish = (settle: () => void) => {
			worker.terminate();
			signal?.removeEventListener("abort", onAbort);
			settle();
		};
		worker.addEventListener("message", ({ data }) =>
			finish(() =>
				data === undefined
					? reject(new Error("Worker の応答にデータがありません"))
					: isBenchResponse(data)
						? resolve(data)
						: reject(
								new Error("Worker の応答の形式が不正です", { cause: data }),
							),
			),
		);
		worker.addEventListener("error", ({ message }) =>
			finish(() => reject(new Error(message ?? "Worker の実行に失敗しました"))),
		);
		worker.addEventListener("messageerror", () =>
			finish(() => reject(new Error("Worker の応答を読み取れません"))),
		);
		signal?.addEventListener("abort", onAbort, { once: true });
		try {
			worker.postMessage(message);
		} catch (error) {
			finish(() => reject(error));
		}
	});

/** 失敗の応答と、依頼に合わない種類の応答を、失敗にする。応答は cause に残す。 */
const fail = (response: BenchResponse): never => {
	throw new Error(
		response.kind === "failed" || response.kind === "solver-failed"
			? response.message
			: `想定外の応答です: ${response.kind}`,
		{ cause: response },
	);
};

export const listSolvers = async (
	options?: RequestOptions,
): Promise<readonly SolverInfo[]> => {
	const response = await request({ kind: "list-solvers" }, options);
	return response.kind === "solvers" ? response.solvers : fail(response);
};

/** 種目 A を計測する。ソルバーが例外を投げた計測は、失敗にせず、結果として返す。 */
export const measureRotation = async (
	solverId: string,
	repeat: number,
	options?: RequestOptions,
): Promise<RotationOutcome> => {
	const response = await request(
		{ kind: "run-rotation", solverId, repeat },
		options,
	);
	return response.kind === "rotation" || response.kind === "solver-failed"
		? response
		: fail(response);
};

/**
 * 種目 B を計測する。scramble は、計測用の入力集合にある表記。
 * ソルバーが例外を投げた計測は、失敗にせず、結果として返す。
 */
export const measureSearch = async (
	solverId: string,
	scramble: string,
	repeat: number,
	options?: RequestOptions,
): Promise<SearchOutcome> => {
	const response = await request(
		{ kind: "run-search", solverId, scramble, repeat },
		options,
	);
	return response.kind === "search" || response.kind === "solver-failed"
		? response
		: fail(response);
};

/** 種目 A の計測結果どうしの、相互一致とビット単位比較。 */
export const checkRotationAgreement = async (
	reports: readonly RotationReport[],
	options?: RequestOptions,
): Promise<RotationAgreement> => {
	const response = await request(
		{ kind: "cross-check-rotation", reports },
		options,
	);
	return response.kind === "rotation-agreement"
		? response.agreement
		: fail(response);
};

/** 種目 B の計測結果どうしの、相互一致。 */
export const checkSearchAgreement = async (
	reports: readonly SearchReport[],
	options?: RequestOptions,
): Promise<Agreement> => {
	const response = await request(
		{ kind: "cross-check-search", reports },
		options,
	);
	return response.kind === "search-agreement"
		? response.agreement
		: fail(response);
};
