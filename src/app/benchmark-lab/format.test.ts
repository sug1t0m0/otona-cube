import { describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type {
	Agreement,
	Comparison,
	ExpectationReading,
} from "../../workers/protocol.ts";
import type { Verdict } from "./format.ts";
import {
	describeAgreement,
	describeComparison,
	describeError,
	describeFlag,
	describeJob,
	describeReading,
	describeStatus,
	formatCount,
	formatFacelets,
	formatMs,
	formatNodesPerSecond,
	formatNsPerMove,
	formatSamples,
	formatSolution,
	pairRotationValues,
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
	it.each<[Comparison, string]>([
		[{ kind: "match" }, "期待値と一致"],
		[
			{ kind: "mismatch", differences: ["facelets", "corners", "edges"] },
			"期待値と不一致（フェイスレット、corners、edges）",
		],
		[
			{ kind: "mismatch", differences: ["found", "solution", "visitedNodes"] },
			"期待値と不一致（解の有無、解、訪問ノード数）",
		],
		[{ kind: "no-expectation" }, "期待値なし"],
	])("期待値との照合: $kind", (comparison, text) => {
		expect(describeComparison(comparison, "undetermined").text).toBe(text);
	});

	it.each<[ExpectationReading, Verdict]>([
		["as-expected", { tone: "ok", text: "期待どおり" }],
		["contrary", { tone: "ng", text: "期待に反する" }],
		["undetermined", { tone: "none", text: "判断しない" }],
	])("照合の読み方: %s", (reading, verdict) => {
		expect(describeReading(reading)).toEqual(verdict);
	});

	it("照合の強調は、一致か不一致かではなく、読み方に合わせる", () => {
		const match: Comparison = { kind: "match" };
		const mismatch: Comparison = { kind: "mismatch", differences: ["edges"] };
		expect(describeComparison(match, "as-expected").tone).toBe("ok");
		expect(describeComparison(match, "contrary").tone).toBe("ng");
		expect(describeComparison(mismatch, "as-expected").tone).toBe("ok");
		expect(describeComparison(mismatch, "contrary").tone).toBe("ng");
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

describe("出力と期待値の見比べ", () => {
	const expected = {
		facelets: SOLVED_FACELETS,
		words: { corners: 0x0123_4567_89ab_cdefn, edges: 0n },
	};
	const cornersOf = (corners: bigint | number) =>
		pairRotationValues({
			facelets: SOLVED_FACELETS,
			words:
				typeof corners === "bigint"
					? { corners, edges: 0n }
					: { corners, edges: 0 },
			expected,
		}).find(({ label }) => label === "corners")?.rows;
	const EXPECTED_ROW = { label: "期待値", text: "0x0123_4567_89AB_CDEF" };

	it("フェイスレットを、面ごとに 9 文字ずつ区切る", () => {
		expect(formatFacelets(SOLVED_FACELETS)).toBe(
			"UUUUUUUUU RRRRRRRRR FFFFFFFFF DDDDDDDDD LLLLLLLLL BBBBBBBBB",
		);
	});

	it("「?」もそのまま出し、同じ位置の文字を同じ桁に置く", () => {
		const text = formatFacelets(`U?${"?".repeat(52)}`);
		expect(text).toBe(
			"U???????? ????????? ????????? ????????? ????????? ?????????",
		);
		expect(text).toHaveLength(formatFacelets(SOLVED_FACELETS).length);
	});

	it("フェイスレット、corners、edges の順に、出力と期待値を上下に並べる", () => {
		expect(
			pairRotationValues({
				facelets: "?".repeat(54),
				words: { corners: 1n, edges: 2n ** 64n - 1n },
				expected,
			}),
		).toEqual([
			{
				label: "フェイスレット",
				rows: [
					{
						label: "出力",
						text: "????????? ????????? ????????? ????????? ????????? ?????????",
					},
					{
						label: "期待値",
						text: "UUUUUUUUU RRRRRRRRR FFFFFFFFF DDDDDDDDD LLLLLLLLL BBBBBBBBB",
					},
				],
			},
			{
				label: "corners",
				rows: [{ label: "出力", text: "0x0000_0000_0000_0001" }, EXPECTED_ROW],
			},
			{
				label: "edges",
				rows: [
					{ label: "出力", text: "0xFFFF_FFFF_FFFF_FFFF" },
					{ label: "期待値", text: "0x0000_0000_0000_0000" },
				],
			},
		]);
	});

	it.each<[number, string, string]>([
		[0, "0", "0x0000_0000_0000_0000"],
		[-1, "-1", "0xFFFF_FFFF_FFFF_FFFF"],
		[-545_800_449, "-545800449", "0xFFFF_FFFF_DF77_BEFF"],
		// 2^53 を超える値は、10 進では丸めて表示されるが、16 進では正確に書く。
		[2 ** 60, "1152921504606847000", "0x1000_0000_0000_0000"],
		[-(2 ** 63), "-9223372036854776000", "0x8000_0000_0000_0000"],
		// 2^64 より小さい最大の number。
		[2 ** 64 - 2 ** 11, "18446744073709550000", "0xFFFF_FFFF_FFFF_F800"],
	])(
		"number の %d には、10 進の表記に 16 進を添える",
		(value, decimal, hex) => {
			expect(cornersOf(value)).toEqual([
				{ label: "出力（10 進）", text: decimal },
				{ label: "出力（16 進）", text: hex },
				EXPECTED_ROW,
			]);
		},
	);

	it.each<[number, string]>([
		[0.5, "0.5"],
		[Number.NaN, "NaN"],
		[Number.POSITIVE_INFINITY, "Infinity"],
		[2 ** 64, "18446744073709552000"],
		// −2^63 より小さい最大の number。
		[-(2 ** 63) - 2 ** 11, "-9223372036854778000"],
	])(
		"整数でない値と、64bit で表せない %d には、16 進を添えない",
		(value, decimal) => {
			expect(cornersOf(value)).toEqual([
				{ label: "出力（10 進）", text: decimal },
				EXPECTED_ROW,
			]);
		},
	);

	it("契約の範囲の外の bigint は、桁を隠さずに 10 進で書く", () => {
		expect(cornersOf(2n ** 64n)?.[0]?.text).toBe("18446744073709551616");
		expect(cornersOf(-1n)?.[0]?.text).toBe("-1");
	});

	it("拡張操作を持たない実装の出力と、期待値のない入力の期待値は「なし」にする", () => {
		const rowsOf = (pairs: ReturnType<typeof pairRotationValues>) =>
			pairs.map(({ rows }) => rows.map(({ text }) => text));
		const facelets = formatFacelets(SOLVED_FACELETS);
		expect(
			rowsOf(
				pairRotationValues({
					facelets: SOLVED_FACELETS,
					words: null,
					expected,
				}),
			),
		).toEqual([
			[facelets, facelets],
			["なし", "0x0123_4567_89AB_CDEF"],
			["なし", "0x0000_0000_0000_0000"],
		]);
		expect(
			rowsOf(
				pairRotationValues({
					facelets: SOLVED_FACELETS,
					words: null,
					expected: null,
				}),
			),
		).toEqual([
			[facelets, "なし"],
			["なし", "なし"],
			["なし", "なし"],
		]);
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
