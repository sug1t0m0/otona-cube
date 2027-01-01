// テストの共通の準備（ARCHITECTURE.md 3.6）。Vitest が、各テストファイルより前に実行する。
// Node.js の fetch はファイルの URL を読めないので、ここで .wasm を読み、先に初期化しておく。

import { readFile } from "node:fs/promises";
import { initialize } from "./src/solvers/step5-wasm/index.ts";

await initialize(
	await readFile(
		new URL(
			"./src/solvers/step5-wasm/pkg/solver_wasm_bg.wasm",
			import.meta.url,
		),
	),
);
