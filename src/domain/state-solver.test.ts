import { describe, expectTypeOf, it } from "vitest";
import type { Solver } from "./contract.ts";
import type { FaceletString } from "./facelet.ts";
import type { MoveSequence } from "./move.ts";
import type {
	SolveResult,
	StateSolver,
	StateSolverInfo,
} from "./state-solver.ts";

// 型の検証。実行時には何も確かめず、`pnpm typecheck` が不一致をエラーにする。
describe("解法の契約の型", () => {
	it("一覧に載せる情報は、ID、手数上限の最大値、既定値の 3 つ", () => {
		expectTypeOf<StateSolverInfo>().toEqualTypeOf<{
			readonly id: string;
			readonly maxDepthLimit: number;
			readonly defaultMaxDepth: number;
		}>();
	});

	it("契約の値は、一覧に載せる情報に、非同期の準備と同期の解法を加えた、読み取り専用のレコード", () => {
		expectTypeOf<StateSolver>().toExtend<StateSolverInfo>();
		// プロパティの型を 1 つずつ取り出すと readonly が落ちるので、レコードのまま比べる。
		expectTypeOf<Omit<StateSolver, keyof StateSolverInfo>>().toEqualTypeOf<{
			readonly prepare: () => Promise<void>;
			readonly solve: (
				facelets: FaceletString,
				maxDepth: number,
			) => SolveResult;
		}>();
	});

	it("形式を検証していない素の string は、解法に渡せない", () => {
		expectTypeOf<string>().not.toExtend<Parameters<StateSolver["solve"]>[0]>();
	});

	it("3 通りの結果を kind で区別し、解を持つのは「解けた」だけ", () => {
		expectTypeOf<SolveResult["kind"]>().toEqualTypeOf<
			"solved" | "not-found" | "invalid-input"
		>();
		expectTypeOf<Extract<SolveResult, { kind: "solved" }>>().toEqualTypeOf<{
			readonly kind: "solved";
			readonly solution: MoveSequence;
		}>();
		expectTypeOf<Exclude<SolveResult, { kind: "solved" }>>().toEqualTypeOf<
			{ readonly kind: "not-found" } | { readonly kind: "invalid-input" }
		>();
	});

	it("共通入出力契約には、状態を入力に取る操作がない", () => {
		expectTypeOf<Solver>().not.toHaveProperty("solve");
	});
});
