import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import { loadSolvers, runSolve } from "./solve.ts";
import type { RunningSolve, SolverScannerAction } from "./state.ts";

type Listener = (event: {
	readonly data?: unknown;
	readonly message?: string;
}) => void;

/** 偽の Worker。送られた依頼と破棄を記録し、Worker からの通知を手で起こせる。 */
const createFakeWorker = () => {
	const listeners = new Map<string, Listener>();
	const postMessage = vi.fn<(request: unknown) => void>();
	const terminate = vi.fn<() => void>();
	const addEventListener = (type: string, listener: Listener): void => {
		listeners.set(type, listener);
	};
	return {
		worker: { postMessage, terminate, addEventListener },
		postMessage,
		terminate,
		respond: (data: unknown) => listeners.get("message")?.({ data }),
		fail: (message: string) => listeners.get("error")?.({ message }),
	};
};

/** 生成された Worker を、生成した順に記録する。 */
const workers: ReturnType<typeof createFakeWorker>[] = [];
const workerAt = (index: number): ReturnType<typeof createFakeWorker> => {
	const worker = workers[index];
	if (worker === undefined) {
		throw new Error(`Worker を生成していない: ${index}`);
	}
	return worker;
};

const dispatch = vi.fn<(action: SolverScannerAction) => void>();
const actions = (): readonly SolverScannerAction[] =>
	dispatch.mock.calls.map(([action]) => action);
/** 応答が dispatch に届くまで待つ。 */
const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
	function FakeWorker() {
		const created = createFakeWorker();
		workers.push(created);
		return created.worker;
	}
	vi.stubGlobal("Worker", vi.fn(FakeWorker));
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.clearAllMocks();
	workers.length = 0;
});

describe("loadSolvers", () => {
	const SOLVERS = [
		{ id: "a", maxDepthLimit: 3, defaultMaxDepth: 2 },
		{ id: "b", maxDepthLimit: 12, defaultMaxDepth: 9 },
	];

	it("一覧を依頼し、応答の一覧と既定を伝える", async () => {
		loadSolvers(dispatch);
		expect(workers).toHaveLength(1);
		expect(workerAt(0).postMessage.mock.calls).toStrictEqual([
			[{ kind: "list-solvers" }],
		]);
		workerAt(0).respond({
			kind: "solvers",
			solvers: SOLVERS,
			defaultSolverId: "b",
		});
		await settle();
		expect(actions()).toStrictEqual([
			{ kind: "solvers-loaded", solvers: SOLVERS, defaultSolverId: "b" },
		]);
		expect(workerAt(0).terminate).toHaveBeenCalledTimes(1);
	});

	it("取得できなければ、理由を伝える", async () => {
		loadSolvers(dispatch);
		workerAt(0).fail("読み込めません");
		await settle();
		expect(actions()).toStrictEqual([
			{ kind: "solvers-failed", message: "読み込めません" },
		]);
	});

	it("取り消すと、Worker を破棄して、何も伝えない", async () => {
		const cancel = loadSolvers(dispatch);
		expect(workerAt(0).terminate).not.toHaveBeenCalled();
		cancel();
		expect(workerAt(0).terminate).toHaveBeenCalledTimes(1);
		await settle();
		expect(dispatch).not.toHaveBeenCalled();
	});
});

describe("runSolve", () => {
	const RUN: RunningSolve = {
		kind: "running",
		solverId: "b",
		facelets: SOLVED_FACELETS,
		maxDepth: 5,
	};

	it("選んだ解法ソルバー、初期状態、手数上限を、1 つの Worker に 1 回だけ渡す", () => {
		runSolve(RUN, dispatch);
		expect(workers).toHaveLength(1);
		expect(workerAt(0).postMessage.mock.calls).toStrictEqual([
			[
				{
					kind: "solve",
					solverId: "b",
					facelets: SOLVED_FACELETS,
					maxDepth: 5,
				},
			],
		]);
		expect(dispatch).not.toHaveBeenCalled();
	});

	it.each([
		{ kind: "solved", solution: Uint8Array.of(0, 17) },
		{ kind: "not-found" },
		{ kind: "invalid-input" },
		{ kind: "solver-failed", message: "計算できません" },
		{ kind: "failed", message: "一覧にない解法ソルバーです" },
	])("応答を終わり方として伝え、Worker を破棄する: $kind", async (outcome) => {
		runSolve(RUN, dispatch);
		workerAt(0).respond(outcome);
		await settle();
		expect(actions()).toStrictEqual([{ kind: "solve-ended", outcome }]);
		expect(workerAt(0).terminate).toHaveBeenCalledTimes(1);
	});

	it("Worker が失敗したら、そのほかの失敗として伝える", async () => {
		runSolve(RUN, dispatch);
		workerAt(0).fail("壊れた");
		await settle();
		expect(actions()).toStrictEqual([
			{ kind: "solve-ended", outcome: { kind: "failed", message: "壊れた" } },
		]);
	});

	it("取り消すと、すぐに Worker を破棄して、何も伝えない", async () => {
		const cancel = runSolve(RUN, dispatch);
		expect(workerAt(0).terminate).not.toHaveBeenCalled();
		cancel();
		expect(workerAt(0).terminate).toHaveBeenCalledTimes(1);
		await settle();
		expect(dispatch).not.toHaveBeenCalled();
	});

	it("応答と入れ違いで取り消したときも、次の実行の結果だけを伝える", async () => {
		const cancel = runSolve(RUN, dispatch);
		workerAt(0).respond({ kind: "not-found" });
		cancel();
		runSolve(RUN, dispatch);
		await settle();
		expect(dispatch).not.toHaveBeenCalled();
		workerAt(1).respond({ kind: "invalid-input" });
		await settle();
		expect(actions()).toStrictEqual([
			{ kind: "solve-ended", outcome: { kind: "invalid-input" } },
		]);
	});
});
