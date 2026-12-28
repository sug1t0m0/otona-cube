import { describe, expect, it } from "vitest";
import type { Agreement, Comparison } from "../../workers/protocol.ts";
import type { Verdict } from "./format.ts";
import {
	describeAgreement,
	describeComparison,
	describeError,
	describeFlag,
	describeJob,
	describeStatus,
	formatCount,
	formatMs,
	formatNodesPerSecond,
	formatNsPerMove,
	formatSamples,
	formatSolution,
} from "./format.ts";
import type { Job } from "./plan.ts";
import type { RunStatus } from "./state.ts";

describe("数値", () => {
	it("桁区切りと単位を付け、決まった桁数に丸める", () => {
		expect(formatCount(15_674_741)).toBe("15,674,741");
		expect(formatMs(1234.56)).toBe("1,234.6 ms");
		expect(formatMs(2)).toBe("2.0 ms");
		expect(formatSamples([1234.56, 2, 0.04])).toBe("1,234.6 / 2.0 / 0.0 ms");
		expect(formatNsPerMove(4.567)).toBe("4.57 ns/Move");
		expect(formatNodesPerSecond(31_349_482)).toBe("31.35 M nodes/s");
	});

	it("有限の値でなければ「—」にする", () => {
		expect(formatNodesPerSecond(Number.POSITIVE_INFINITY)).toBe("— M nodes/s");
		expect(formatNodesPerSecond(Number.NaN)).toBe("— M nodes/s");
	});
});

describe("判定", () => {
	it.each<[Comparison, Verdict]>([
		[{ kind: "match" }, { tone: "ok", text: "期待値と一致" }],
		[
			{ kind: "mismatch", differences: ["facelets", "corners", "edges"] },
			{
				tone: "ng",
				text: "期待値と不一致（フェイスレット、corners、edges）",
			},
		],
		[
			{ kind: "mismatch", differences: ["found", "solution", "visitedNodes"] },
			{ tone: "ng", text: "期待値と不一致（解の有無、解、訪問ノード数）" },
		],
		[{ kind: "no-expectation" }, { tone: "none", text: "期待値なし" }],
	])("期待値との照合: $kind", (comparison, verdict) => {
		expect(describeComparison(comparison)).toEqual(verdict);
	});

	it.each<[Agreement, Verdict]>([
		[
			{ kind: "agree", solverIds: ["a", "b"] },
			{ tone: "ok", text: "一致（a = b）" },
		],
		[
			{ kind: "disagree", groups: [["a", "c"], ["b"]] },
			{ tone: "ng", text: "不一致（a = c ≠ b）" },
		],
		[{ kind: "not-comparable" }, { tone: "none", text: "比較不能" }],
	])("相互一致: $kind", (agreement, verdict) => {
		expect(describeAgreement(agreement)).toEqual(verdict);
	});

	it("真偽の結果に、それぞれの文言を付ける", () => {
		expect(describeFlag(true, "妥当", "不当")).toEqual({
			tone: "ok",
			text: "妥当",
		});
		expect(describeFlag(false, "妥当", "不当")).toEqual({
			tone: "ng",
			text: "不当",
		});
	});
});

describe("formatSolution", () => {
	it("解を回転記号で書く", () => {
		expect(
			formatSolution({
				found: true,
				solution: Uint8Array.of(5, 2),
				visitedNodes: 105,
			}),
		).toBe("R' U'");
	});

	it("手数が 0 の解と、解が見つからないことを区別する", () => {
		const solution = new Uint8Array(0);
		expect(formatSolution({ found: true, solution, visitedNodes: 1 })).toBe(
			"（空）",
		);
		expect(formatSolution({ found: false, solution, visitedNodes: 1 })).toBe(
			"（見つからない）",
		);
	});

	it("Move ID の範囲の外の値を含む解は、数値のまま書く", () => {
		expect(
			formatSolution({
				found: true,
				solution: Uint8Array.of(5, 99),
				visitedNodes: 1,
			}),
		).toBe("5 99");
	});
});

describe("実行の状況", () => {
	const JOBS: readonly Job[] = [
		{ kind: "rotation", solverId: "a" },
		{ kind: "search", solverId: "a", scramble: "U" },
	];

	it.each<[Job, string]>([
		[{ kind: "rotation", solverId: "a" }, "a: 種目 A"],
		[{ kind: "rotation-agreement" }, "種目 A の相互比較"],
		[{ kind: "search", solverId: "a", scramble: "U" }, "a: 種目 B（U）"],
		[{ kind: "search-agreement", scramble: "U" }, "種目 B の相互比較（U）"],
	])("依頼: $kind", (job, text) => {
		expect(describeJob(job)).toBe(text);
	});

	it.each<[RunStatus, string]>([
		[{ kind: "idle" }, ""],
		[
			{ kind: "running", jobs: JOBS, current: 1 },
			"実行中 2 / 2: a: 種目 B（U）",
		],
		[{ kind: "finished" }, "完了"],
		[{ kind: "aborted" }, "中止した"],
		[{ kind: "failed", message: "理由" }, "失敗: 理由"],
	])("状況: $kind", (status, text) => {
		expect(describeStatus(status)).toBe(text);
	});

	it("例外から理由の文言を取り出す", () => {
		expect(describeError(new Error("理由"))).toBe("理由");
		expect(describeError("文字列の例外")).toBe("文字列の例外");
	});
});
