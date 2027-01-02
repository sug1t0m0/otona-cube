import { beforeAll, describe, expect, it } from "vitest";
import { SOLVER_IDS } from "../domain/contract.ts";
import { SOLVED_FACELETS } from "../domain/facelet.ts";
import { INVALID_STATE_VECTORS, SEARCH_VECTORS } from "../domain/vectors.ts";
import { DEFAULT_STATE_SOLVER, SOLVERS, STATE_SOLVERS } from "./index.ts";
import { step1Facelet } from "./step1-facelet/index.ts";

it("登録された ID は、SOLVER_IDS にあり、重複せず、SOLVER_IDS と同じ順に並ぶ", () => {
	const ids = SOLVERS.map(({ id }) => id);
	// 知らない ID、重複、順序の違いのどれがあっても、一覧から抜き出した列とは等しくならない。
	expect(ids).toEqual(SOLVER_IDS.filter((id) => ids.includes(id)));
});

describe("解法ソルバーの一覧", () => {
	const ids = STATE_SOLVERS.map(({ id }) => id);

	it("IDDFS を使う 4 つの step が載っている", () => {
		expect(ids).toEqual(
			expect.arrayContaining([
				"step1-facelet",
				"step2-cubie",
				"step4-bigint",
				"step5-wasm",
			]),
		);
	});

	it("ID は重複しない", () => {
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("step のソルバー ID を持つものは、step の番号順に並ぶ", () => {
		// step の IDDFS を使わない解法ソルバーは、SOLVER_IDS にない ID を持つ。
		const stepIds: readonly string[] = SOLVER_IDS;
		expect(ids.filter((id) => stepIds.includes(id))).toEqual(
			stepIds.filter((id) => ids.includes(id)),
		);
	});

	it("負の対照は載っていない", () => {
		const controls = SOLVERS.filter(({ role }) => role === "negative-control");
		expect(controls.filter(({ id }) => ids.includes(id))).toEqual([]);
	});

	it("既定の解法ソルバーは、一覧の中にある", () => {
		expect(STATE_SOLVERS).toContain(DEFAULT_STATE_SOLVER);
	});
});

// 解法ソルバーを登録すれば、ここで検証の対象になる。最短解や、不正をどこまで検出するかは、求めない。
describe.each(STATE_SOLVERS)(
	"解法ソルバー $id",
	({ prepare, solve, maxDepthLimit, defaultMaxDepth }) => {
		beforeAll(() => prepare());

		it("手数上限の既定値は、0 以上で、最大値以下の整数である", () => {
			expect(Number.isInteger(maxDepthLimit)).toBe(true);
			expect(Number.isInteger(defaultMaxDepth)).toBe(true);
			expect(defaultMaxDepth).toBeGreaterThanOrEqual(0);
			expect(defaultMaxDepth).toBeLessThanOrEqual(maxDepthLimit);
		});

		it.each(SEARCH_VECTORS)(
			"「$scramble」の解は、続けて回すと完成状態になり、長さが手数上限以下である",
			({ moves, maxDepth }) => {
				const facelets = step1Facelet.applyMoves(moves, 1);
				const expectValid = (limit: number) => {
					const result = solve(facelets, limit);
					if (result.kind === "solved") {
						const { solution } = result;
						expect(solution.length).toBeLessThanOrEqual(limit);
						expect(
							step1Facelet.applyMoves(Uint8Array.of(...moves, ...solution), 1),
						).toBe(SOLVED_FACELETS);
					}
					return result.kind;
				};
				expect(expectValid(maxDepth)).not.toBe("invalid-input");
				// 短いスクランブルなので、既定の手数上限では必ず解ける。
				expect(expectValid(defaultMaxDepth)).toBe("solved");
			},
		);

		it.each(INVALID_STATE_VECTORS)(
			"「$description」に、「解けた」を返さない",
			({ facelets }) => {
				// 見つからないと分かるまで探す実装があるので、手数上限を小さくする。
				expect(solve(facelets, 3).kind).not.toBe("solved");
			},
		);
	},
);
