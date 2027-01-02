// 3D Solver & Scanner 用の Worker エントリ。結線だけを行う。処理は handler.ts にある。

import { DEFAULT_STATE_SOLVER, STATE_SOLVERS } from "../../solvers/index.ts";
import { createMessageListener } from "./handler.ts";

// reportError に渡した例外は、error イベントとして依頼側に届く。
addEventListener(
	"message",
	createMessageListener(
		{ solvers: STATE_SOLVERS, defaultSolver: DEFAULT_STATE_SOLVER },
		(response) => postMessage(response),
		reportError,
	),
);
