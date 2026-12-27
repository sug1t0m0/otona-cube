// Benchmark Lab 用の Worker エントリ。結線だけを行う。処理は handler.ts にある。

import { createStandIn } from "../bench/stand-in.ts";
import { SOLVERS } from "../solvers/index.ts";
import type { HandlerContext } from "./handler.ts";
import { createMessageListener, selectSolvers } from "./handler.ts";

const context: HandlerContext = {
	solvers: selectSolvers(SOLVERS, createStandIn),
	clock: () => performance.now(),
	environment: {
		crossOriginIsolated,
		userAgent: navigator.userAgent,
	},
};

// reportError に渡した例外は、error イベントとして依頼側に届く。
addEventListener(
	"message",
	createMessageListener(
		context,
		(response) => postMessage(response),
		reportError,
	),
);
