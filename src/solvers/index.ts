// 実装済みソルバーと解法ソルバーの一覧（registry）。ARCHITECTURE.md 4.2、4.6。

import type { Solver } from "../domain/contract.ts";
import type { StateSolver } from "../domain/state-solver.ts";
import {
	step1Facelet,
	step1FaceletStateSolver,
} from "./step1-facelet/index.ts";
import { step2Cubie, step2CubieStateSolver } from "./step2-cubie/index.ts";
import { step3NumberBug } from "./step3-number-bug/index.ts";
import { step4Bigint, step4BigintStateSolver } from "./step4-bigint/index.ts";
import { step5Wasm, step5WasmStateSolver } from "./step5-wasm/index.ts";

/** 実装済みの step の契約の値を、SOLVER_IDS の順に並べる。未実装の step は含めない。 */
export const SOLVERS: readonly Solver[] = [
	step1Facelet,
	step2Cubie,
	step3NumberBug,
	step4Bigint,
	step5Wasm,
];

/** 解法ソルバーの一覧。解法の契約の値を、step の番号順に並べる。 */
export const STATE_SOLVERS: readonly StateSolver[] = [
	step1FaceletStateSolver,
	step2CubieStateSolver,
	step4BigintStateSolver,
	step5WasmStateSolver,
];

/** 既定の解法ソルバー。画面が最初に選ぶ。一覧の中の 1 つにする。 */
export const DEFAULT_STATE_SOLVER: StateSolver = step5WasmStateSolver;
