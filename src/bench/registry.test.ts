import { expect, it } from "vitest";
import { SOLVERS } from "../solvers/index.ts";
import { verifySolvers } from "./verify.ts";

// registry が空の間は、調べるものがないので必ず通る。step を登録すると、ここで検証の対象になる。
it("registry に登録された対象ソルバーは、一括検証で問題が見つからない", async () => {
	expect(await verifySolvers(SOLVERS)).toEqual([]);
});
