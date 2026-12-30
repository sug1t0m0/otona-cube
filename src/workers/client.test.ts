import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { SOLVED_FACELETS } from "../domain/facelet.ts";
import type {
	BenchWorker,
	BenchWorkerEvent,
	RequestOptions,
} from "./client.ts";
import {
	checkRotationAgreement,
	checkSearchAgreement,
	listSolvers,
	measureRotation,
	measureSearch,
} from "./client.ts";
import type {
	BenchRequest,
	BenchResponse,
	RotationAgreementResponse,
	RotationResponse,
	SearchAgreementResponse,
	SearchResponse,
	SolverFailedResponse,
	SolversResponse,
} from "./protocol.ts";

/** 偽の Worker。送られた依頼を記録し、Worker からの通知を手で起こせる。 */
const createFakeWorker = () => {
	const listeners = new Map<string, (event: BenchWorkerEvent) => void>();
	const postMessage = vi.fn<BenchWorker["postMessage"]>();
	const terminate = vi.fn<BenchWorker["terminate"]>();
	const worker: BenchWorker = {
		postMessage,
		terminate,
		addEventListener: (type, listener) => {
			listeners.set(type, listener);
		},
	};
	const emit = (
		type: "message" | "error" | "messageerror",
		event: BenchWorkerEvent,
	) => listeners.get(type)?.(event);
	return { worker, postMessage, terminate, emit, spawn: () => worker };
};

const TIMING = { samplesMs: [1], medianMs: 1, minMs: 1 };
const ENVIRONMENT = { crossOriginIsolated: true, userAgent: "test" };

const SOLVERS: SolversResponse = {
	kind: "solvers",
	solvers: [{ id: "a", role: "target", hasWords: true }],
};
const ROTATION: RotationResponse = {
	kind: "rotation",
	report: {
		solverId: "a",
		role: "target",
		seed: 1,
		length: 10,
		iterations: 2,
		timing: TIMING,
		nsPerMove: 50_000,
		facelets: SOLVED_FACELETS,
		words: null,
		stable: true,
		expected: null,
		expectation: { kind: "no-expectation" },
		reading: "undetermined",
	},
	environment: ENVIRONMENT,
};
const SEARCH: SearchResponse = {
	kind: "search",
	report: {
		solverId: "a",
		scramble: "U",
		maxDepth: 1,
		timing: TIMING,
		nodesPerSecond: 5000,
		result: { found: true, solution: Uint8Array.of(2), visitedNodes: 5 },
		stable: true,
		solutionValid: true,
		expectation: { kind: "match" },
		reading: "as-expected",
	},
	environment: ENVIRONMENT,
};
const ROTATION_AGREEMENT: RotationAgreementResponse = {
	kind: "rotation-agreement",
	agreement: {
		facelets: { kind: "agree", solverIds: ["a", "b"] },
		words: { kind: "not-comparable" },
	},
};
const SEARCH_AGREEMENT: SearchAgreementResponse = {
	kind: "search-agreement",
	agreement: { kind: "disagree", groups: [["a"], ["b"]] },
};

const SOLVER_FAILED: SolverFailedResponse = {
	kind: "solver-failed",
	solverId: "a",
	role: "target",
	message: "計算できません",
};

type Case = {
	readonly name: string;
	readonly call: (options: RequestOptions) => Promise<unknown>;
	readonly request: BenchRequest;
	readonly response: BenchResponse;
	readonly result: unknown;
};

/** 5 つの関数それぞれの、送る依頼、返ってくる応答、呼び出し側が受け取る値。 */
const CASES: readonly Case[] = [
	{
		name: "listSolvers",
		call: (options) => listSolvers(options),
		request: { kind: "list-solvers" },
		response: SOLVERS,
		result: SOLVERS.solvers,
	},
	{
		name: "measureRotation",
		call: (options) => measureRotation("a", 3, options),
		request: { kind: "run-rotation", solverId: "a", repeat: 3 },
		response: ROTATION,
		result: ROTATION,
	},
	{
		name: "measureSearch",
		call: (options) => measureSearch("a", "U", 3, options),
		request: { kind: "run-search", solverId: "a", scramble: "U", repeat: 3 },
		response: SEARCH,
		result: SEARCH,
	},
	{
		name: "checkRotationAgreement",
		call: (options) => checkRotationAgreement([ROTATION.report], options),
		request: { kind: "cross-check-rotation", reports: [ROTATION.report] },
		response: ROTATION_AGREEMENT,
		result: ROTATION_AGREEMENT.agreement,
	},
	{
		name: "checkSearchAgreement",
		call: (options) => checkSearchAgreement([SEARCH.report], options),
		request: { kind: "cross-check-search", reports: [SEARCH.report] },
		response: SEARCH_AGREEMENT,
		result: SEARCH_AGREEMENT.agreement,
	},
];

describe.each(CASES)("$name", ({ call, request, response, result }) => {
	it("依頼を 1 回送り、応答を受け取ってから Worker を破棄する", async () => {
		const { spawn, postMessage, terminate, emit } = createFakeWorker();
		const promise = call({ spawn });
		expect(postMessage.mock.calls).toEqual([[request]]);
		expect(terminate).not.toHaveBeenCalled();
		emit("message", { data: response });
		await expect(promise).resolves.toEqual(result);
		expect(terminate).toHaveBeenCalledTimes(1);
	});

	it("failed の応答は、理由を cause に残して失敗にする", async () => {
		const { spawn, terminate, emit } = createFakeWorker();
		const promise = call({ spawn });
		const failed: BenchResponse = {
			kind: "failed",
			reason: "unknown-solver",
			message: "一覧にないソルバーです",
		};
		emit("message", { data: failed });
		await expect(promise).rejects.toMatchObject({
			message: "一覧にないソルバーです",
			cause: failed,
		});
		expect(terminate).toHaveBeenCalledTimes(1);
	});

	it("依頼に合わない種類の応答は、すべて失敗にする", async () => {
		const others = CASES.map((other) => other.response).filter(
			({ kind }) => kind !== response.kind,
		);
		expect(others).toHaveLength(4);
		await Promise.all(
			others.map(async (other) => {
				const { spawn, terminate, emit } = createFakeWorker();
				const promise = call({ spawn });
				emit("message", { data: other });
				await expect(promise).rejects.toMatchObject({
					message: `想定外の応答です: ${other.kind}`,
					cause: other,
				});
				expect(terminate).toHaveBeenCalledTimes(1);
			}),
		);
	});
});

describe("ソルバーの例外で終わった計測", () => {
	const measures = CASES.filter(({ name }) => name.startsWith("measure"));
	const others = CASES.filter(({ name }) => !name.startsWith("measure"));

	it("計測の関数では、失敗にせず、結果として返す", async () => {
		expect(measures).toHaveLength(2);
		for (const { call } of measures) {
			const { spawn, terminate, emit } = createFakeWorker();
			const promise = call({ spawn });
			emit("message", { data: SOLVER_FAILED });
			await expect(promise).resolves.toEqual(SOLVER_FAILED);
			expect(terminate).toHaveBeenCalledTimes(1);
		}
	});

	it("計測ではない依頼への応答としては、失敗にする", async () => {
		expect(others).toHaveLength(3);
		for (const { call } of others) {
			const { spawn, emit } = createFakeWorker();
			const promise = call({ spawn });
			emit("message", { data: SOLVER_FAILED });
			await expect(promise).rejects.toMatchObject({
				message: "計算できません",
				cause: SOLVER_FAILED,
			});
		}
	});
});

describe("形の不正な応答", () => {
	it("Worker から届いた data を、型のわからない値として受け取る", () => {
		expectTypeOf<BenchWorkerEvent["data"]>().toBeUnknown();
	});

	it.each<[string, unknown]>([
		["null", null],
		["文字列", "solvers"],
		["数", 0],
		["配列", []],
		["空のオブジェクト", {}],
		["未知の種類", { ...ROTATION, kind: "unknown" }],
		["報告の欠落", { kind: "rotation", environment: ENVIRONMENT }],
		["実行環境の欠落", { kind: "rotation", report: ROTATION.report }],
		[
			"不正なフェイスレット文字列",
			{ ...ROTATION, report: { ...ROTATION.report, facelets: "UUU" } },
		],
		[
			"壊れた計測時間",
			{ ...ROTATION, report: { ...ROTATION.report, timing: null } },
		],
		["未知の理由の失敗", { kind: "failed", reason: "unknown", message: "" }],
	])("%s は、値を cause に残して失敗にする", async (_, data) => {
		const { spawn, terminate, emit } = createFakeWorker();
		const promise = measureRotation("a", 3, { spawn });
		emit("message", { data });
		await expect(promise).rejects.toMatchObject({
			message: "Worker の応答の形式が不正です",
			cause: data,
		});
		expect(terminate).toHaveBeenCalledTimes(1);
	});
});

describe("Worker の失敗", () => {
	it.each<
		[string, "message" | "error" | "messageerror", BenchWorkerEvent, string]
	>([
		["実行時の例外", "error", { message: "壊れた" }, "壊れた"],
		["理由のない失敗", "error", {}, "Worker の実行に失敗しました"],
		["読み取れない応答", "messageerror", {}, "Worker の応答を読み取れません"],
		["中身のない応答", "message", {}, "Worker の応答にデータがありません"],
	])("%sは、Worker を破棄して失敗にする", async (_, type, event, message) => {
		const { spawn, terminate, emit } = createFakeWorker();
		const promise = listSolvers({ spawn });
		emit(type, event);
		await expect(promise).rejects.toThrow(message);
		expect(terminate).toHaveBeenCalledTimes(1);
	});

	it("依頼を送れなければ、Worker を破棄して、その例外で失敗する", async () => {
		const { spawn, postMessage, terminate } = createFakeWorker();
		const error = new Error("複製できません");
		postMessage.mockImplementation(() => {
			throw error;
		});
		await expect(listSolvers({ spawn })).rejects.toBe(error);
		expect(terminate).toHaveBeenCalledTimes(1);
	});

	it("Worker を生成できなければ、その例外で失敗する", async () => {
		const error = new Error("生成できません");
		const spawn = () => {
			throw error;
		};
		await expect(listSolvers({ spawn })).rejects.toBe(error);
	});
});

describe("中止", () => {
	it("すでに中止されていれば、Worker を生成せずに signal.reason で失敗する", async () => {
		const spawn = vi.fn(createFakeWorker().spawn);
		const reason = new Error("中止");
		await expect(
			listSolvers({ spawn, signal: AbortSignal.abort(reason) }),
		).rejects.toBe(reason);
		expect(spawn).not.toHaveBeenCalled();
	});

	it("途中で中止されたら、Worker を破棄して signal.reason で失敗する", async () => {
		const { spawn, terminate } = createFakeWorker();
		const controller = new AbortController();
		const promise = listSolvers({ spawn, signal: controller.signal });
		expect(terminate).not.toHaveBeenCalled();
		const reason = new Error("中止");
		controller.abort(reason);
		await expect(promise).rejects.toBe(reason);
		expect(terminate).toHaveBeenCalledTimes(1);
	});

	it("応答を受け取った後の中止は、結果にも Worker にも影響しない", async () => {
		const { spawn, terminate, emit } = createFakeWorker();
		const controller = new AbortController();
		const promise = listSolvers({ spawn, signal: controller.signal });
		emit("message", { data: SOLVERS });
		controller.abort(new Error("中止"));
		await expect(promise).resolves.toEqual(SOLVERS.solvers);
		expect(terminate).toHaveBeenCalledTimes(1);
	});
});

describe("Worker の生成", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("依頼 1 件ごとに、新しい Worker を 1 つ生成する", async () => {
		const workers = [createFakeWorker(), createFakeWorker()];
		const spawn = workers.reduce(
			(mock, { worker }) => mock.mockReturnValueOnce(worker),
			vi.fn<() => BenchWorker>(),
		);
		const promises = workers.map(() => listSolvers({ spawn }));
		expect(spawn).toHaveBeenCalledTimes(2);
		for (const { postMessage, emit } of workers) {
			expect(postMessage).toHaveBeenCalledTimes(1);
			emit("message", { data: SOLVERS });
		}
		await Promise.all(promises);
	});

	it("既定では、Benchmark Lab 用のエントリをモジュールとして生成する", async () => {
		const { worker, emit } = createFakeWorker();
		function FakeWorker() {
			return worker;
		}
		const createWorker = vi.fn(FakeWorker);
		vi.stubGlobal("Worker", createWorker);
		const promise = listSolvers();
		expect(createWorker.mock.calls).toEqual([
			[new URL("./bench.worker.ts", import.meta.url), { type: "module" }],
		]);
		emit("message", { data: SOLVERS });
		await promise;
	});
});
