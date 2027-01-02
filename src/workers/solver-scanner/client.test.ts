import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type {
	ListOutcome,
	RequestOptions,
	SolveOutcome,
	SolverWorker,
	SolverWorkerEvent,
} from "./client.ts";
import { listStateSolvers, solveState } from "./client.ts";
import type {
	SolverScannerRequest,
	SolverScannerResponse,
} from "./protocol.ts";

/** 偽の Worker。送られた依頼を記録し、Worker からの通知を手で起こせる。 */
const createFakeWorker = () => {
	const listeners = new Map<string, (event: SolverWorkerEvent) => void>();
	const postMessage = vi.fn<SolverWorker["postMessage"]>();
	const terminate = vi.fn<SolverWorker["terminate"]>();
	const worker: SolverWorker = {
		postMessage,
		terminate,
		addEventListener: (type, listener) => {
			listeners.set(type, listener);
		},
	};
	const emit = (
		type: "message" | "error" | "messageerror",
		event: SolverWorkerEvent,
	) => listeners.get(type)?.(event);
	return { worker, postMessage, terminate, emit, spawn: () => worker };
};

const SOLVERS: SolverScannerResponse = {
	kind: "solvers",
	solvers: [
		{ id: "a", maxDepthLimit: 8, defaultMaxDepth: 6 },
		{ id: "b", maxDepthLimit: 30, defaultMaxDepth: 22 },
	],
	defaultSolverId: "b",
};
const SOLVE_RESPONSES: readonly SolverScannerResponse[] = [
	{ kind: "solved", solution: Uint8Array.of(2, 17) },
	{ kind: "solved", solution: new Uint8Array(0) },
	{ kind: "not-found" },
	{ kind: "invalid-input" },
	{ kind: "solver-failed", message: "計算できません" },
];
const FAILED: SolverScannerResponse = {
	kind: "failed",
	message: "一覧にない解法ソルバーです: a",
};

type Case = {
	readonly name: string;
	readonly call: (
		options: RequestOptions,
	) => Promise<ListOutcome | SolveOutcome>;
	readonly request: SolverScannerRequest;
	/** そのまま受け取る応答。 */
	readonly accepted: readonly SolverScannerResponse[];
	/** 依頼に合わない種類の応答。 */
	readonly unexpected: readonly SolverScannerResponse[];
};

const CASES: readonly Case[] = [
	{
		name: "listStateSolvers",
		call: (options) => listStateSolvers(options),
		request: { kind: "list-solvers" },
		accepted: [SOLVERS, FAILED],
		unexpected: SOLVE_RESPONSES,
	},
	{
		name: "solveState",
		call: (options) => solveState("a", SOLVED_FACELETS, 3, options),
		request: {
			kind: "solve",
			solverId: "a",
			facelets: SOLVED_FACELETS,
			maxDepth: 3,
		},
		accepted: [...SOLVE_RESPONSES, FAILED],
		unexpected: [SOLVERS],
	},
];

it("解法の終わり方は、どれも kind で区別できる", () => {
	expectTypeOf<SolveOutcome["kind"]>().toEqualTypeOf<
		| "solved"
		| "not-found"
		| "invalid-input"
		| "solver-failed"
		| "failed"
		| "aborted"
	>();
	expectTypeOf<ListOutcome["kind"]>().toEqualTypeOf<
		"solvers" | "failed" | "aborted"
	>();
});

describe.each(CASES)("$name", ({ call, request, accepted, unexpected }) => {
	it("依頼を 1 回送り、応答を受け取るまで Worker を破棄しない", async () => {
		const { spawn, postMessage, terminate } = createFakeWorker();
		call({ spawn });
		expect(postMessage.mock.calls).toEqual([[request]]);
		expect(terminate).not.toHaveBeenCalled();
	});

	it.each(accepted)(
		"$kind の応答を、そのまま返して Worker を破棄する",
		async (response) => {
			const { spawn, terminate, emit } = createFakeWorker();
			const promise = call({ spawn });
			emit("message", { data: response });
			expect(await promise).toEqual(response);
			expect(terminate).toHaveBeenCalledTimes(1);
		},
	);

	it.each(unexpected)(
		"依頼に合わない $kind の応答は、失敗にする",
		async (response) => {
			const { spawn, terminate, emit } = createFakeWorker();
			const promise = call({ spawn });
			emit("message", { data: response });
			expect(await promise).toEqual({
				kind: "failed",
				message: `想定外の応答です: ${response.kind}`,
			});
			expect(terminate).toHaveBeenCalledTimes(1);
		},
	);

	it.each<[string, unknown]>([
		["データがない", undefined],
		["オブジェクトではない", "solved"],
		["未知の種類", { kind: "unknown" }],
		["項目の欠落", { kind: "solved" }],
		[
			"Move ID ではない 18 を含む解",
			{ kind: "solved", solution: Uint8Array.of(0, 18) },
		],
		["既定の ID が一覧にない", { ...SOLVERS, defaultSolverId: "c" }],
		["空の一覧", { ...SOLVERS, solvers: [] }],
	])("形の不正な応答は、拒否して失敗にする: %s", async (_, data) => {
		const { spawn, terminate, emit } = createFakeWorker();
		const promise = call({ spawn });
		emit("message", { data });
		expect(await promise).toEqual({
			kind: "failed",
			message: "Worker の応答の形式が不正です",
		});
		expect(terminate).toHaveBeenCalledTimes(1);
	});

	it.each<[string, "error" | "messageerror", SolverWorkerEvent, string]>([
		["実行時の例外", "error", { message: "壊れた" }, "壊れた"],
		["理由のない失敗", "error", {}, "Worker の実行に失敗しました"],
		["理由が空の失敗", "error", { message: "" }, "Worker の実行に失敗しました"],
		["読み取れない応答", "messageerror", {}, "Worker の応答を読み取れません"],
	])("%sは、Worker を破棄して失敗にする", async (_, type, event, message) => {
		const { spawn, terminate, emit } = createFakeWorker();
		const promise = call({ spawn });
		emit(type, event);
		expect(await promise).toEqual({ kind: "failed", message });
		expect(terminate).toHaveBeenCalledTimes(1);
	});

	it("依頼を送れなければ、Worker を破棄して失敗にする", async () => {
		const { spawn, postMessage, terminate } = createFakeWorker();
		postMessage.mockImplementation(() => {
			throw new Error("複製できません");
		});
		expect(await call({ spawn })).toEqual({
			kind: "failed",
			message: "複製できません",
		});
		expect(terminate).toHaveBeenCalledTimes(1);
	});

	it("Worker を生成できなければ、失敗にする", async () => {
		const spawn = () => {
			throw new Error("生成できません");
		};
		expect(await call({ spawn })).toEqual({
			kind: "failed",
			message: "生成できません",
		});
	});

	it("途中で中止されたら、Worker を破棄して中止で終わる", async () => {
		const { spawn, terminate, emit } = createFakeWorker();
		const controller = new AbortController();
		const promise = call({ spawn, signal: controller.signal });
		expect(terminate).not.toHaveBeenCalled();
		controller.abort();
		expect(terminate).toHaveBeenCalledTimes(1);
		// 入れ違いで届いた応答は、結果にしない。
		emit("message", { data: accepted[0] });
		expect(await promise).toEqual({ kind: "aborted" });
	});

	it("すでに中止されていれば、Worker を生成せずに中止で終わる", async () => {
		const spawn = vi.fn(createFakeWorker().spawn);
		expect(await call({ spawn, signal: AbortSignal.abort() })).toEqual({
			kind: "aborted",
		});
		expect(spawn).not.toHaveBeenCalled();
	});

	it("応答を受け取った後の中止は、結果にも Worker にも影響しない", async () => {
		const { spawn, terminate, emit } = createFakeWorker();
		const controller = new AbortController();
		const promise = call({ spawn, signal: controller.signal });
		emit("message", { data: accepted[0] });
		controller.abort();
		expect(await promise).toEqual(accepted[0]);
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
			vi.fn<() => SolverWorker>(),
		);
		const promises = workers.map(() => listStateSolvers({ spawn }));
		expect(spawn).toHaveBeenCalledTimes(2);
		for (const { postMessage, emit } of workers) {
			expect(postMessage).toHaveBeenCalledTimes(1);
			emit("message", { data: SOLVERS });
		}
		expect(await Promise.all(promises)).toEqual([SOLVERS, SOLVERS]);
	});

	it("既定では、解法用のエントリをモジュールとして生成する", async () => {
		const { worker, emit } = createFakeWorker();
		function FakeWorker() {
			return worker;
		}
		const createWorker = vi.fn(FakeWorker);
		vi.stubGlobal("Worker", createWorker);
		const promise = listStateSolvers();
		expect(createWorker.mock.calls).toEqual([
			[new URL("./solver.worker.ts", import.meta.url), { type: "module" }],
		]);
		emit("message", { data: SOLVERS });
		await promise;
	});
});
