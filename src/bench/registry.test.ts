import { describe, expect, it, vi } from "vitest";
import type { NegativeControlSolver, Solver } from "../domain/contract.ts";
import { SOLVERS } from "../solvers/index.ts";
import { rotationBenchInputs } from "./input.ts";
import { runRotation } from "./runner.ts";
import { verifySolvers } from "./verify.ts";

const isNegativeControl = (solver: Solver): solver is NegativeControlSolver =>
	solver.role === "negative-control";

// registry が空の間は、調べるものがないので必ず通る。step を登録すると、ここで検証の対象になる。
it("registry に登録された対象ソルバーは、一括検証で問題が見つからない", async () => {
	expect(await verifySolvers(SOLVERS)).toEqual([]);
});

// 登録から漏れたソルバーは、上の検証では見つからない。相互一致とビット単位比較に加わる顔ぶれを確かめる。
it("相互一致を求める対象ソルバーは 5 つで、そのうち 2 つをビット単位で比べる", () => {
	const targets = SOLVERS.filter((solver) => !isNegativeControl(solver));
	expect(targets.map(({ id }) => id)).toEqual([
		"step1-facelet",
		"step2-cubie",
		"step4-bigint",
		"step5-wasm",
		"step6-typedarray",
	]);
	expect(
		targets
			.filter(({ applyMovesToWords }) => applyMovesToWords !== undefined)
			.map(({ id }) => id),
	).toEqual(["step4-bigint", "step5-wasm"]);
});

describe("registry に登録された負の対照", () => {
	it("step3-number-bug だけである", () => {
		expect(SOLVERS.filter(isNegativeControl).map(({ id }) => id)).toEqual([
			"step3-number-bug",
		]);
	});

	it("一括検証では一度も呼ばれず、相互一致にもビット単位比較にも混ざらない", async () => {
		const applyMoves = vi.fn(() => "");
		const applyMovesToWords = vi.fn(() => ({ corners: 0, edges: 0 }));
		const solvers = SOLVERS.map((solver) =>
			isNegativeControl(solver)
				? { ...solver, applyMoves, applyMovesToWords }
				: solver,
		);
		expect(await verifySolvers(solvers)).toEqual([]);
		expect(applyMoves).not.toHaveBeenCalled();
		expect(applyMovesToWords).not.toHaveBeenCalled();
	});

	// 値は、事前仮説（docs/experiments/step3-number-bug/README.md 1 章）の「種目 A の終状態」の予測である。
	// 最初の状態の情報が消えるので、反復回数 1 と 100 で同じ値になる。正しい値は、1 と 100 で異なる。
	it.each(Object.entries(rotationBenchInputs()))(
		"種目 A の計測入力（%s）で、予測した値に壊れ、期待どおりの不一致になる",
		async (_, input) => {
			const reports = await Promise.all(
				SOLVERS.filter(isNegativeControl).map((solver) =>
					runRotation(solver, input, 1, () => performance.now()),
				),
			);
			expect(reports).toMatchObject([
				{
					role: "negative-control",
					facelets: "B?B?U?R????R?R?D??B???F?R?BB?R?D????D?D?L???DD?R?B????",
					words: { corners: -545_800_449, edges: -536_870_913 },
					expected: input.expected,
					expectation: {
						kind: "mismatch",
						differences: ["facelets", "corners", "edges"],
					},
					reading: "as-expected",
				},
			]);
		},
	);
});
