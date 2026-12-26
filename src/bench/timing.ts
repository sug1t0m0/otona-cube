// 時間の計測（docs/experiments/README.md 4.1）。

import type { Timing } from "./report.ts";

/** 現在の時刻をミリ秒で返す。Worker が performance.now を渡す。 */
export type Clock = () => number;

/** 1 個以上の並び。先頭の要素が必ずある。 */
export type NonEmpty<Item> = readonly [Item, ...Item[]];

export const isValidRepeat = (repeat: number): boolean =>
	Number.isInteger(repeat) && repeat >= 1;

/** 中央値。個数が偶数のときは、中央の 2 つの値の平均。 */
export const median = (values: NonEmpty<number>): number => {
	const half = values.length / 2;
	// 個数が奇数なら中央の 1 つ、偶数なら中央の 2 つ。
	const middle = values
		.toSorted((a, b) => a - b)
		.slice(Math.ceil(half) - 1, Math.floor(half) + 1);
	return middle.reduce((total, value) => total + value, 0) / middle.length;
};

/**
 * 操作を repeat 回（1 以上の整数）続けて呼び、各回の出力と経過時間を返す。
 * 1 回目を別に呼ぶので、出力は必ず 1 個以上ある。
 */
export const measure = <Output>(
	operation: () => Output,
	repeat: number,
	clock: Clock,
): { readonly outputs: NonEmpty<Output>; readonly timing: Timing } => {
	const run = () => {
		const start = clock();
		const output = operation();
		return { output, elapsedMs: clock() - start };
	};
	const first = run();
	const rest = Array.from({ length: repeat - 1 }, run);
	const samplesMs: NonEmpty<number> = [
		first.elapsedMs,
		...rest.map((entry) => entry.elapsedMs),
	];
	return {
		outputs: [first.output, ...rest.map((entry) => entry.output)],
		timing: {
			samplesMs,
			medianMs: median(samplesMs),
			minMs: Math.min(...samplesMs),
		},
	};
};
