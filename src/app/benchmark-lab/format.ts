// 結果を画面に出す文字列にする。React には依存しない。

import type { SearchResult } from "../../domain/contract.ts";
import { isMoveId } from "../../domain/move.ts";
import { formatScramble } from "../../domain/scramble.ts";
import type {
	Agreement,
	Comparison,
	Difference,
	ExpectationReading,
	RotationReport,
} from "../../workers/protocol.ts";
import type { Job } from "./plan.ts";
import type { RunStatus } from "./state.ts";

/** 判定の結果の表示。tone は色分けに使う。 */
export type Verdict = {
	readonly tone: "ok" | "ng" | "none";
	readonly text: string;
};

const NO_VALUE = "—";

/** 桁区切りを付ける。有限の値でなければ「—」にする。 */
const formatNumber = (value: number, fractionDigits: number): string =>
	Number.isFinite(value)
		? value.toLocaleString("en-US", {
				minimumFractionDigits: fractionDigits,
				maximumFractionDigits: fractionDigits,
			})
		: NO_VALUE;

export const formatCount = (count: number): string => formatNumber(count, 0);

export const formatMs = (ms: number): string => `${formatNumber(ms, 1)} ms`;

/** 各回の経過時間。実行した順に並べる。 */
export const formatSamples = (samplesMs: readonly number[]): string =>
	`${samplesMs.map((ms) => formatNumber(ms, 1)).join(" / ")} ms`;

export const formatNsPerMove = (ns: number): string =>
	`${formatNumber(ns, 2)} ns/Move`;

/** 1 秒あたりの訪問ノード数。100 万単位で出す。 */
export const formatNodesPerSecond = (rate: number): string =>
	`${formatNumber(rate / 1e6, 2)} M nodes/s`;

const DIFFERENCE_LABELS = {
	facelets: "フェイスレット",
	corners: "corners",
	edges: "edges",
	found: "解の有無",
	solution: "解",
	visitedNodes: "訪問ノード数",
} satisfies Readonly<Record<Difference, string>>;

/** 照合の結果の読み方。負の対照の不一致のように、不一致でも「期待どおり」になることがある。 */
const READINGS = {
	"as-expected": { tone: "ok", text: "期待どおり" },
	contrary: { tone: "ng", text: "期待に反する" },
	undetermined: { tone: "none", text: "判断しない" },
} satisfies Readonly<Record<ExpectationReading, Verdict>>;

export const describeReading = (reading: ExpectationReading): Verdict =>
	READINGS[reading];

const comparisonText = (comparison: Comparison): string => {
	switch (comparison.kind) {
		case "match":
			return "期待値と一致";
		case "mismatch":
			return `期待値と不一致（${comparison.differences
				.map((difference) => DIFFERENCE_LABELS[difference])
				.join("、")}）`;
		case "no-expectation":
			return "期待値なし";
	}
};

/** 期待値との照合の結果。色は、一致か不一致かではなく、受け取った読み方に合わせる。 */
export const describeComparison = (
	comparison: Comparison,
	reading: ExpectationReading,
): Verdict => ({
	tone: READINGS[reading].tone,
	text: comparisonText(comparison),
});

export const describeAgreement = (agreement: Agreement): Verdict => {
	switch (agreement.kind) {
		case "agree":
			return { tone: "ok", text: `一致（${agreement.solverIds.join(" = ")}）` };
		case "disagree":
			return {
				tone: "ng",
				text: `不一致（${agreement.groups
					.map((group) => group.join(" = "))
					.join(" ≠ ")}）`,
			};
		case "not-comparable":
			return { tone: "none", text: "比較不能" };
	}
};

export const describeFlag = (
	flag: boolean,
	yes: string,
	no: string,
): Verdict => (flag ? { tone: "ok", text: yes } : { tone: "ng", text: no });

const splitEvery = (text: string, size: number): readonly string[] =>
	Array.from({ length: Math.ceil(text.length / size) }, (_, index) =>
		text.slice(index * size, (index + 1) * size),
	);

/** 面ごとに 9 文字ずつ区切る。面の文字ではない文字も、そのまま出す。 */
export const formatFacelets = (facelets: string): string =>
	splitEvery(facelets, 9).join(" ");

const MIN_INT64 = -(2n ** 63n);
const UINT64_LIMIT = 2n ** 64n;

/** 64bit のビット列として読んだ 16 進 16 桁。4 桁ごとに区切る。負の値は 2 の補数になる。 */
const toHex = (word: bigint): string => {
	const digits = BigInt.asUintN(64, word).toString(16).toUpperCase();
	return `0x${splitEvery(digits.padStart(16, "0"), 4).join("_")}`;
};

/** 0 以上 2^64 未満の値を 16 進で書く。範囲の外の値は、上位の桁を隠さないよう 10 進で書く。 */
const formatWord = (word: bigint): string =>
	word >= 0n && word < UINT64_LIMIT ? toHex(word) : String(word);

/** 見比べる値の 1 行。 */
export type ValueRow = { readonly label: string; readonly text: string };

/**
 * ワードの出力の行。負の対照の number は、JS の 10 進表記をそのまま出す。
 * 64bit で表せる整数なら、期待値とビットの位置で見比べられるよう、16 進も添える。
 */
const wordRows = (word: bigint | number | undefined): readonly ValueRow[] => {
	if (word === undefined) {
		return [{ label: "出力", text: "なし" }];
	}
	if (typeof word === "bigint") {
		return [{ label: "出力", text: formatWord(word) }];
	}
	const integer = Number.isInteger(word) ? BigInt(word) : null;
	const decimal = { label: "出力（10 進）", text: String(word) };
	return integer !== null && integer >= MIN_INT64 && integer < UINT64_LIMIT
		? [decimal, { label: "出力（16 進）", text: toHex(integer) }]
		: [decimal];
};

/** 出力と期待値の見比べ。1 つの値について、出力と期待値の行を上下に並べる。 */
export type ValuePair = {
	readonly label: string;
	readonly rows: readonly ValueRow[];
};

/** 種目 A の出力と期待値。値は受け取ったまま書き、ここでは比べない。 */
export const pairRotationValues = ({
	facelets,
	words,
	expected,
}: Pick<
	RotationReport,
	"facelets" | "words" | "expected"
>): readonly ValuePair[] => [
	{
		label: "フェイスレット",
		rows: [
			{ label: "出力", text: formatFacelets(facelets) },
			{
				label: "期待値",
				text: expected === null ? "なし" : formatFacelets(expected.facelets),
			},
		],
	},
	...(["corners", "edges"] as const).map((key) => ({
		label: key,
		rows: [
			...wordRows(words?.[key]),
			{
				label: "期待値",
				text: expected === null ? "なし" : formatWord(expected.words[key]),
			},
		],
	})),
];

/** 解の表記。範囲外の値を含む解は、数値のまま出す。 */
export const formatSolution = ({ found, solution }: SearchResult): string =>
	!found
		? "（見つからない）"
		: solution.length === 0
			? "（空）"
			: solution.every(isMoveId)
				? formatScramble(solution)
				: Array.from(solution).join(" ");

export const describeJob = (job: Job): string => {
	switch (job.kind) {
		case "rotation":
			return `${job.solverId}: 種目 A`;
		case "rotation-agreement":
			return "種目 A の相互比較";
		case "search":
			return `${job.solverId}: 種目 B（${job.scramble}）`;
		case "search-agreement":
			return `種目 B の相互比較（${job.scramble}）`;
	}
};

export const describeError = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

/** 実行の状況。実行中は、何件目の何を実行しているかを出す。 */
export const describeStatus = (status: RunStatus): string => {
	switch (status.kind) {
		case "idle":
			return "";
		case "running": {
			const job = status.jobs[status.current];
			return `実行中 ${status.current + 1} / ${status.jobs.length}${
				job === undefined ? "" : `: ${describeJob(job)}`
			}`;
		}
		case "finished":
			return "完了";
		case "aborted":
			return "中止した";
		case "failed":
			return `失敗: ${status.message}`;
	}
};
