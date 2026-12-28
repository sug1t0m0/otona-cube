// 結果を画面に出す文字列にする。React には依存しない。

import type { SearchResult } from "../../domain/contract.ts";
import { isMoveId } from "../../domain/move.ts";
import { formatScramble } from "../../domain/scramble.ts";
import type {
	Agreement,
	Comparison,
	Difference,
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

export const describeComparison = (comparison: Comparison): Verdict => {
	switch (comparison.kind) {
		case "match":
			return { tone: "ok", text: "期待値と一致" };
		case "mismatch":
			return {
				tone: "ng",
				text: `期待値と不一致（${comparison.differences
					.map((difference) => DIFFERENCE_LABELS[difference])
					.join("、")}）`,
			};
		case "no-expectation":
			return { tone: "none", text: "期待値なし" };
	}
};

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
