import { describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type {
	SolverScannerRequest,
	SolverScannerResponse,
} from "./protocol.ts";
import {
	isSolverScannerRequest,
	isSolverScannerResponse,
	messageOf,
} from "./protocol.ts";

// 種類を型に足したら、ここにも足すまで型エラーになる。
const REQUESTS: {
	readonly [Kind in SolverScannerRequest["kind"]]: SolverScannerRequest & {
		readonly kind: Kind;
	};
} = {
	"list-solvers": { kind: "list-solvers" },
	solve: {
		kind: "solve",
		solverId: "a",
		facelets: SOLVED_FACELETS,
		maxDepth: 3,
	},
};
const RESPONSES: {
	readonly [Kind in SolverScannerResponse["kind"]]: SolverScannerResponse & {
		readonly kind: Kind;
	};
} = {
	solvers: {
		kind: "solvers",
		solvers: [
			{ id: "a", maxDepthLimit: 8, defaultMaxDepth: 6 },
			{ id: "b", maxDepthLimit: 30, defaultMaxDepth: 22 },
		],
		defaultSolverId: "b",
	},
	solved: { kind: "solved", solution: Uint8Array.of(0, 17) },
	"not-found": { kind: "not-found" },
	"invalid-input": { kind: "invalid-input" },
	"solver-failed": { kind: "solver-failed", message: "計算できません" },
	failed: { kind: "failed", message: "依頼の形式が不正です" },
};

const NOT_MESSAGES: readonly unknown[] = [
	undefined,
	null,
	"list-solvers",
	"not-found",
	0,
	[],
	{},
	{ kind: null },
	{ kind: "unknown" },
];

/** message から項目を 1 つずつ除いたもの。 */
const withoutEachField = (message: object): readonly object[] =>
	Object.keys(message).map((omitted) =>
		Object.fromEntries(
			Object.entries(message).filter(([key]) => key !== omitted),
		),
	);

describe("isSolverScannerRequest", () => {
	it.each(Object.values(REQUESTS))(
		"$kind の依頼を受け入れ、構造化複製でも変わらない",
		(request) => {
			expect(isSolverScannerRequest(request)).toBe(true);
			expect(structuredClone(request)).toEqual(request);
		},
	);

	it("項目が 1 つでも欠けていれば、受け入れない", () => {
		const broken = Object.values(REQUESTS).flatMap(withoutEachField);
		expect(broken).toHaveLength(5);
		expect(broken.filter(isSolverScannerRequest)).toEqual([]);
	});

	it.each<[string, object]>([
		["文字列ではない ID", { solverId: 1 }],
		["文字列ではないフェイスレット", { facelets: [SOLVED_FACELETS] }],
		["短いフェイスレット文字列", { facelets: SOLVED_FACELETS.slice(1) }],
		["長いフェイスレット文字列", { facelets: `${SOLVED_FACELETS}B` }],
		["面の文字ではない文字", { facelets: SOLVED_FACELETS.replace("U", "X") }],
		["数ではない手数上限", { maxDepth: "3" }],
	])("解法の依頼の、%s を受け入れない", (_, change) => {
		expect(isSolverScannerRequest({ ...REQUESTS.solve, ...change })).toBe(
			false,
		);
	});

	it("依頼ではない値と、応答は受け入れない", () => {
		expect(
			[...NOT_MESSAGES, ...Object.values(RESPONSES)].filter(
				isSolverScannerRequest,
			),
		).toEqual([]);
	});
});

describe("isSolverScannerResponse", () => {
	it.each(Object.values(RESPONSES))(
		"$kind の応答を受け入れ、構造化複製でも変わらない",
		(response) => {
			expect(isSolverScannerResponse(response)).toBe(true);
			expect(structuredClone(response)).toEqual(response);
		},
	);

	it("項目が 1 つでも欠けていれば、受け入れない", () => {
		const broken = Object.values(RESPONSES).flatMap(withoutEachField);
		expect(broken).toHaveLength(11);
		expect(broken.filter(isSolverScannerResponse)).toEqual([]);
	});

	it.each<[string, unknown]>([
		["空の一覧", []],
		["配列ではない一覧", { 0: RESPONSES.solvers, length: 1 }],
		[
			"null を含む一覧",
			[{ id: "b", maxDepthLimit: 8, defaultMaxDepth: 6 }, null],
		],
		[
			"抜けた要素のある一覧",
			Object.assign(new Array(2), {
				0: { id: "b", maxDepthLimit: 8, defaultMaxDepth: 6 },
			}),
		],
		[
			"ID が文字列ではない項目",
			[
				{ id: "b", maxDepthLimit: 8, defaultMaxDepth: 6 },
				{ id: 1, maxDepthLimit: 8, defaultMaxDepth: 6 },
			],
		],
		["最大値の欠落", [{ id: "b", defaultMaxDepth: 6 }]],
		["数ではない既定値", [{ id: "b", maxDepthLimit: 8, defaultMaxDepth: "6" }]],
	])("一覧の応答の、%s を受け入れない", (_, solvers) => {
		expect(isSolverScannerResponse({ ...RESPONSES.solvers, solvers })).toBe(
			false,
		);
	});

	it.each([["c"], [""], [null], [1]])(
		"既定の ID が %j で、一覧になければ、受け入れない",
		(defaultSolverId) => {
			expect(
				isSolverScannerResponse({ ...RESPONSES.solvers, defaultSolverId }),
			).toBe(false);
		},
	);

	it("0 手の解を受け入れる", () => {
		expect(
			isSolverScannerResponse({ kind: "solved", solution: new Uint8Array(0) }),
		).toBe(true);
	});

	it.each<[string, unknown]>([
		["Move ID ではない 18", Uint8Array.of(0, 18)],
		["Move ID ではない 255", Uint8Array.of(255, 0)],
		["ただの配列", [0, 1]],
		["別の型の配列", Int8Array.of(0, 1)],
		["null", null],
	])("解が %s なら、受け入れない", (_, solution) => {
		expect(isSolverScannerResponse({ kind: "solved", solution })).toBe(false);
	});

	it.each(["solver-failed", "failed"])(
		"%s の応答の、文字列ではないメッセージを受け入れない",
		(kind) => {
			expect(isSolverScannerResponse({ kind, message: null })).toBe(false);
		},
	);

	it("応答ではない値と、依頼は受け入れない", () => {
		expect(
			[...NOT_MESSAGES, ...Object.values(REQUESTS)].filter(
				isSolverScannerResponse,
			),
		).toEqual([]);
	});
});

it("messageOf は、Error ならメッセージを、ほかの値なら文字列にしたものを返す", () => {
	expect(messageOf(new RangeError("範囲外です"))).toBe("範囲外です");
	expect(messageOf("文字列の例外")).toBe("文字列の例外");
	expect(messageOf(undefined)).toBe("undefined");
});
