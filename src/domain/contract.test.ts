import { describe, expect, expectTypeOf, it } from "vitest";
import type {
	CubeWords,
	NegativeControlSolver,
	NumberWords,
	Solver,
	SolverId,
	SolverRole,
	TargetSolver,
} from "./contract.ts";
import { SOLVER_IDS } from "./contract.ts";
import type { FaceletString } from "./facelet.ts";
import type { MoveSequence } from "./move.ts";

describe("SOLVER_IDS", () => {
	it("Phase 1 の 8 つの step を、番号順に並べる", () => {
		expect(SOLVER_IDS).toEqual([
			"step1-facelet",
			"step2-cubie",
			"step3-number-bug",
			"step4-bigint",
			"step5-wasm",
			"step6-typedarray",
			"step7-packed32",
			"step8-bitops",
		]);
	});

	it("step<番号>-<名前> の形で、番号は 1 からの連番", () => {
		const numbers = SOLVER_IDS.map(
			(id) => /^step(\d+)-[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/.exec(id)?.[1],
		);
		expect(numbers).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
	});
});

// 型の検証。実行時には何も確かめず、`pnpm typecheck` が不一致をエラーにする。
describe("契約の型", () => {
	it("SolverId は一覧の値の和", () => {
		expectTypeOf<SolverId>().toEqualTypeOf<
			| "step1-facelet"
			| "step2-cubie"
			| "step3-number-bug"
			| "step4-bigint"
			| "step5-wasm"
			| "step6-typedarray"
			| "step7-packed32"
			| "step8-bitops"
		>();
	});

	it("role で、対象ソルバーと負の対照を区別する", () => {
		expectTypeOf<SolverRole>().toEqualTypeOf<"target" | "negative-control">();
		expectTypeOf<
			Extract<Solver, { role: "target" }>
		>().toEqualTypeOf<TargetSolver>();
		expectTypeOf<
			Extract<Solver, { role: "negative-control" }>
		>().toEqualTypeOf<NegativeControlSolver>();
	});

	it("IDDFS を持つのは対象ソルバーだけ", () => {
		expectTypeOf<TargetSolver>().toHaveProperty("solveIddfs");
		expectTypeOf<NegativeControlSolver>().not.toHaveProperty("solveIddfs");
	});

	it("対象ソルバーの連続回転の出力は FaceletString で、素の string は返せない", () => {
		expectTypeOf<
			TargetSolver["applyMoves"]
		>().returns.toEqualTypeOf<FaceletString>();
		expectTypeOf<() => string>().not.toExtend<TargetSolver["applyMoves"]>();
	});

	it("負の対照の連続回転の出力は、形式を検証していない string", () => {
		expectTypeOf<
			NegativeControlSolver["applyMoves"]
		>().returns.toEqualTypeOf<string>();
	});

	it("拡張操作の出力は、対象ソルバーでは bigint 2 個、負の対照では number 2 個", () => {
		expectTypeOf<
			NonNullable<TargetSolver["applyMovesToWords"]>
		>().returns.toEqualTypeOf<CubeWords>();
		expectTypeOf<
			NonNullable<NegativeControlSolver["applyMovesToWords"]>
		>().returns.toEqualTypeOf<NumberWords>();
		expectTypeOf<CubeWords>().toEqualTypeOf<{
			readonly corners: bigint;
			readonly edges: bigint;
		}>();
		expectTypeOf<NumberWords>().toEqualTypeOf<{
			readonly corners: number;
			readonly edges: number;
		}>();
	});

	it("連続回転と拡張操作は、同じ入力（Move ID 列と反復回数）を取る", () => {
		type RotationInput = [moves: MoveSequence, iterations: number];
		expectTypeOf<
			Solver["applyMoves"]
		>().parameters.toEqualTypeOf<RotationInput>();
		expectTypeOf<
			NonNullable<Solver["applyMovesToWords"]>
		>().parameters.toEqualTypeOf<RotationInput>();
	});
});
