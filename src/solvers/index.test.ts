import { expect, it } from "vitest";
import { SOLVER_IDS } from "../domain/contract.ts";
import { SOLVERS } from "./index.ts";

it("登録された ID は、SOLVER_IDS にあり、重複せず、SOLVER_IDS と同じ順に並ぶ", () => {
	const ids = SOLVERS.map(({ id }) => id);
	// 知らない ID、重複、順序の違いのどれがあっても、一覧から抜き出した列とは等しくならない。
	expect(ids).toEqual(SOLVER_IDS.filter((id) => ids.includes(id)));
});
