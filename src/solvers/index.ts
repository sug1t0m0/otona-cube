// 実装済みソルバーの一覧（registry）。ARCHITECTURE.md 4.2。

import type { Solver } from "../domain/contract.ts";
import { step1Facelet } from "./step1-facelet/index.ts";
import { step2Cubie } from "./step2-cubie/index.ts";

/** 実装済みの step の契約の値を、SOLVER_IDS の順に並べる。未実装の step は含めない。 */
export const SOLVERS: readonly Solver[] = [step1Facelet, step2Cubie];
