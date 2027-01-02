// 実装済みソルバーの一覧（registry）。ARCHITECTURE.md 4.2。

import type { Solver } from "../domain/contract.ts";
import { step1Facelet } from "./step1-facelet/index.ts";
import { step2Cubie } from "./step2-cubie/index.ts";
import { step3NumberBug } from "./step3-number-bug/index.ts";
import { step4Bigint } from "./step4-bigint/index.ts";
import { step5Wasm } from "./step5-wasm/index.ts";
import { step6Typedarray } from "./step6-typedarray/index.ts";

/** 実装済みの step の契約の値を、SOLVER_IDS の順に並べる。未実装の step は含めない。 */
export const SOLVERS: readonly Solver[] = [
	step1Facelet,
	step2Cubie,
	step3NumberBug,
	step4Bigint,
	step5Wasm,
	step6Typedarray,
];
