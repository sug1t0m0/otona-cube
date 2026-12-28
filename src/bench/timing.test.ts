import { describe, expect, expectTypeOf, it, vi } from "vitest";
import type { Clock, NonEmpty } from "./timing.ts";
import { isValidRepeat, measure, median } from "./timing.ts";

/** 呼ばれるたびに、ticks を先頭から 1 つずつ返す時計。 */
const clockOf = (ticks: readonly number[]) =>
	ticks.reduce(
		(clock, tick) => clock.mockReturnValueOnce(tick),
		vi.fn<Clock>(),
	);

describe("isValidRepeat", () => {
	it("1 以上の整数だけを受け入れる", () => {
		const values = [-1, 0, 0.5, 1, 1.5, 2, 100, Number.NaN, Infinity];
		expect(values.filter(isValidRepeat)).toEqual([1, 2, 100]);
	});
});

describe("median", () => {
	it.each<[NonEmpty<number>, number]>([
		[[7], 7],
		[[5, 1, 3], 3],
		[[9, 1, 8, 2, 7], 7],
	])("個数が奇数の %j では、中央の値 %d", (values, expected) => {
		expect(median(values)).toBe(expected);
	});

	it.each<[NonEmpty<number>, number]>([
		[[2, 1], 1.5],
		[[4, 1, 3, 2], 2.5],
		[[100, 0, 10, 20, 0, 90], 15],
	])("個数が偶数の %j では、中央の 2 つの平均 %d", (values, expected) => {
		expect(median(values)).toBe(expected);
	});

	it("文字列順ではなく、数の大きさで並べる", () => {
		expect(median([10, 9, 100])).toBe(10);
	});

	it("渡した配列を並べ替えない", () => {
		const values: NonEmpty<number> = [3, 1, 2];
		median(values);
		expect(values).toEqual([3, 1, 2]);
	});
});

describe("measure", () => {
	it("各回の出力と経過時間を、実行した順に返す", () => {
		const operation = vi
			.fn<() => string>()
			.mockReturnValueOnce("a")
			.mockReturnValueOnce("b")
			.mockReturnValueOnce("c")
			.mockReturnValueOnce("d");
		const clock = clockOf([0, 4, 10, 12, 20, 21, 30, 38]);
		expect(measure(operation, 4, clock)).toEqual({
			outputs: ["a", "b", "c", "d"],
			timing: { samplesMs: [4, 2, 1, 8], medianMs: 3, minMs: 1 },
		});
	});

	it.each([1, 2, 5])(
		"%d 回なら、操作をその回数だけ、時計をその 2 倍だけ呼ぶ",
		(repeat) => {
			const operation = vi.fn(() => null);
			const clock = vi.fn<Clock>(() => 0);
			const { outputs, timing } = measure(operation, repeat, clock);
			expect(operation).toHaveBeenCalledTimes(repeat);
			expect(clock).toHaveBeenCalledTimes(2 * repeat);
			expect(outputs).toHaveLength(repeat);
			expect(timing.samplesMs).toHaveLength(repeat);
		},
	);

	it("先頭の出力は、undefined の確認なしで使える", () => {
		const { outputs } = measure(
			() => 1,
			1,
			() => 0,
		);
		expectTypeOf(outputs[0]).toEqualTypeOf<number>();
		expect(outputs[0]).toBe(1);
	});
});
