import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { SOLVED_FACELETS, toFaceletString } from "../../domain/facelet.ts";
import type { SolveResult, StateSolver } from "../../domain/state-solver.ts";
import { DEFAULT_STATE_SOLVER, STATE_SOLVERS } from "../../solvers/index.ts";
import type { HandlerContext } from "./handler.ts";
import { createMessageListener, handleRequest } from "./handler.ts";
import type { SolverScannerRequest } from "./protocol.ts";
import { isSolverScannerResponse } from "./protocol.ts";

/** 完成状態に U を適用した状態（ARCHITECTURE.md 4.3）。 */
const U_TURNED = toFaceletString(
	"UUUUUUUUUBBBRRRRRRRRRFFFFFFDDDDDDDDDFFFLLLLLLLLLBBBBBB",
);

/** 決まった結果を返す解法ソルバー。準備が済んだことと、解法の入力を、順に record に渡す。 */
const createSolver = (
	id: string,
	maxDepthLimit: number,
	result: SolveResult = { kind: "not-found" },
) => {
	const record = vi.fn<(step: unknown) => void>();
	const solver: StateSolver = {
		id,
		maxDepthLimit,
		defaultMaxDepth: 2,
		// 準備が済むのを待たずに解けば、record の順序が変わる。
		prepare: async () => {
			await new Promise((resolve) => setTimeout(resolve));
			record("prepared");
		},
		solve: (facelets, maxDepth) => {
			record({ facelets, maxDepth });
			return result;
		},
	};
	return { solver, record };
};

const contextOf = (...solvers: readonly [StateSolver, ...StateSolver[]]) => ({
	solvers,
	defaultSolver: solvers[0],
});

const solveRequest = (
	solverId: string,
	maxDepth: number,
): SolverScannerRequest => ({
	kind: "solve",
	solverId,
	facelets: SOLVED_FACELETS,
	maxDepth,
});

describe("list-solvers", () => {
	const a = createSolver("a", 8);
	const b = createSolver("b", 30);
	const solvers = [a.solver, b.solver];

	it.each([a, b])(
		"3 つの情報だけを一覧の順に返し、既定の ID は、渡した既定に追従する: $solver.id",
		async ({ solver: defaultSolver }) => {
			expect(
				await handleRequest(
					{ kind: "list-solvers" },
					{ solvers, defaultSolver },
				),
			).toStrictEqual({
				kind: "solvers",
				solvers: [
					{ id: "a", maxDepthLimit: 8, defaultMaxDepth: 2 },
					{ id: "b", maxDepthLimit: 30, defaultMaxDepth: 2 },
				],
				defaultSolverId: defaultSolver.id,
			});
		},
	);

	it("準備も解法も呼ばない", async () => {
		await handleRequest({ kind: "list-solvers" }, contextOf(a.solver));
		expect(a.record).not.toHaveBeenCalled();
	});
});

describe("solve", () => {
	it.each<SolveResult>([
		{ kind: "solved", solution: Uint8Array.of(0, 17) },
		{ kind: "solved", solution: new Uint8Array(0) },
		{ kind: "not-found" },
		{ kind: "invalid-input" },
	])("解法の結果を、そのまま返す: $kind", async (result) => {
		const { solver } = createSolver("a", 8, result);
		expect(
			await handleRequest(solveRequest("a", 3), contextOf(solver)),
		).toStrictEqual(result);
	});

	it("選んだ解法ソルバーだけを使い、依頼のたびに、準備を済ませてから解く", async () => {
		const a = createSolver("a", 8);
		const b = createSolver("b", 8);
		const context = contextOf(a.solver, b.solver);
		await handleRequest(solveRequest("b", 3), context);
		await handleRequest(solveRequest("b", 4), context);
		expect(a.record).not.toHaveBeenCalled();
		expect(b.record.mock.calls).toEqual([
			["prepared"],
			[{ facelets: SOLVED_FACELETS, maxDepth: 3 }],
			["prepared"],
			[{ facelets: SOLVED_FACELETS, maxDepth: 4 }],
		]);
	});

	it.each<[string, Partial<StateSolver>, string]>([
		[
			"準備の失敗",
			{ prepare: () => Promise.reject(new Error("準備できません")) },
			"準備できません",
		],
		[
			"準備が投げた例外",
			{
				prepare: () => {
					throw new Error("読み込めません");
				},
			},
			"読み込めません",
		],
		[
			"解法が投げた例外",
			{
				solve: () => {
					throw new RangeError("計算できません");
				},
			},
			"計算できません",
		],
		[
			"Error ではない例外",
			{
				solve: () => {
					throw "文字列の例外";
				},
			},
			"文字列の例外",
		],
	])(
		"%sは、メッセージを添えて solver-failed にする",
		async (_, broken, message) => {
			const { solver } = createSolver("a", 8);
			expect(
				await handleRequest(
					solveRequest("a", 3),
					contextOf({ ...solver, ...broken }),
				),
			).toStrictEqual({ kind: "solver-failed", message });
		},
	);
});

describe("依頼の検証", () => {
	/** 準備も解法も呼ばずに、failed の応答にすることを確かめる。 */
	const expectFailed = async (request: unknown, message: string) => {
		const [a, b] = [createSolver("a", 8), createSolver("b", 30)];
		expect(
			await handleRequest(request, contextOf(a.solver, b.solver)),
		).toStrictEqual({ kind: "failed", message });
		expect(a.record).not.toHaveBeenCalled();
		expect(b.record).not.toHaveBeenCalled();
	};

	it("入口は、届いた値を型のわからない値として受け取る", () => {
		expectTypeOf(handleRequest).parameter(0).toBeUnknown();
	});

	it.each<[string, unknown]>([
		["undefined", undefined],
		["未知の種類", { ...solveRequest("a", 3), kind: "unknown" }],
		[
			"短いフェイスレット文字列",
			{ ...solveRequest("a", 3), facelets: SOLVED_FACELETS.slice(1) },
		],
		[
			"面の文字ではない文字を含む文字列",
			{ ...solveRequest("a", 3), facelets: SOLVED_FACELETS.toLowerCase() },
		],
		["文字列の手数上限", { ...solveRequest("a", 3), maxDepth: "3" }],
	])("形の不正な依頼は failed にする: %s", (_, request) =>
		expectFailed(request, "依頼の形式が不正です"),
	);

	it("一覧にない ID は failed にする", () =>
		expectFailed(solveRequest("c", 3), "一覧にない解法ソルバーです: c"));

	it.each([-1, 9, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
		"最大値 8 の解法ソルバーに、手数上限 %d は failed にする",
		(maxDepth) =>
			expectFailed(
				solveRequest("a", maxDepth),
				`手数上限は 0 以上 8 以下の整数にしてください: ${maxDepth}`,
			),
	);

	it.each([
		["a", 0],
		["a", 8],
		["b", 9],
		["b", 30],
	])(
		"手数上限の範囲は、選んだ解法ソルバーで決まる: %s に %d",
		async (id, maxDepth) => {
			const context = contextOf(
				createSolver("a", 8).solver,
				createSolver("b", 30).solver,
			);
			expect(await handleRequest(solveRequest(id, maxDepth), context)).toEqual({
				kind: "not-found",
			});
		},
	);
});

describe("createMessageListener", () => {
	const { solver } = createSolver("a", 8);
	const context = contextOf(solver);

	it.each<[string, unknown]>([
		["一覧の依頼", { kind: "list-solvers" }],
		["解法の依頼", solveRequest("a", 3)],
		["形の不正な依頼", undefined],
	])("%sを処理し、応答を 1 回送る", async (_, data) => {
		const send = vi.fn();
		const reportFailure = vi.fn();
		await createMessageListener(context, send, reportFailure)({ data });
		expect(send.mock.calls).toEqual([[await handleRequest(data, context)]]);
		expect(reportFailure).not.toHaveBeenCalled();
	});

	it("応答を送れなければ、その例外を伝える", async () => {
		const error = new Error("複製できません");
		const send = vi.fn(() => {
			throw error;
		});
		const reportFailure = vi.fn();
		await createMessageListener(
			context,
			send,
			reportFailure,
		)({ data: { kind: "list-solvers" } });
		expect(reportFailure.mock.calls).toEqual([[error]]);
	});
});

// Worker エントリと同じく registry の値を渡す。解法ソルバーを登録すれば、ここで対象になる。
describe("registry の解法ソルバー", () => {
	const context: HandlerContext = {
		solvers: STATE_SOLVERS,
		defaultSolver: DEFAULT_STATE_SOLVER,
	};

	it("一覧の応答は、クライアントの検証を通る", async () => {
		const response = await handleRequest({ kind: "list-solvers" }, context);
		expect(isSolverScannerResponse(structuredClone(response))).toBe(true);
		expect(response).toMatchObject({
			solvers: STATE_SOLVERS.map(({ id }) => ({ id })),
			defaultSolverId: DEFAULT_STATE_SOLVER.id,
		});
	});

	it.each(STATE_SOLVERS)(
		"$id で、U を回した状態を解いた応答は、クライアントの検証を通る",
		async ({ id, defaultMaxDepth }) => {
			const response = await handleRequest(
				{
					kind: "solve",
					solverId: id,
					facelets: U_TURNED,
					maxDepth: defaultMaxDepth,
				},
				context,
			);
			expect(isSolverScannerResponse(structuredClone(response))).toBe(true);
			expect(response).toEqual({ kind: "solved", solution: Uint8Array.of(2) });
		},
	);
});
