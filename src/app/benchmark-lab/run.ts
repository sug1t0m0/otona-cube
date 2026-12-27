// 依頼を 1 件ずつ順に実行する（docs/experiments/README.md 4.1 の 8）。

import type * as client from "../../workers/client.ts";
import type {
	Agreement,
	RotationAgreement,
	RotationReport,
	RotationResponse,
	SearchReport,
	SearchResponse,
} from "../../workers/protocol.ts";
import type { Job } from "./plan.ts";

/** 実行に使う client の関数。テストでは偽物を渡す。 */
export type LabClient = Pick<
	typeof client,
	| "measureRotation"
	| "measureSearch"
	| "checkRotationAgreement"
	| "checkSearchAgreement"
>;

/** 実行の途中経過。画面の状態を更新するのに使う。 */
export type RunEvent =
	| { readonly kind: "job-started"; readonly index: number }
	| { readonly kind: "rotation-measured"; readonly response: RotationResponse }
	| { readonly kind: "search-measured"; readonly response: SearchResponse }
	| { readonly kind: "rotation-agreed"; readonly agreement: RotationAgreement }
	| {
			readonly kind: "search-agreed";
			readonly scramble: string;
			readonly agreement: Agreement;
	  };

/** 相互の比較に渡すために、計測の結果を集めておく。 */
type Collected = {
	readonly rotations: readonly RotationReport[];
	readonly searches: readonly SearchReport[];
};

/**
 * 依頼を先頭から順に、1 件ずつ実行する。前の依頼が終わるまで、次を送らない。
 * 失敗または中止で、残りを実行せずに終わる（Promise は失敗する）。
 */
export const runJobs = (
	jobs: readonly Job[],
	repeat: number,
	lab: LabClient,
	signal: AbortSignal,
	notify: (event: RunEvent) => void,
): Promise<void> => {
	const options = { signal };
	const execute = async (
		job: Job,
		collected: Collected,
	): Promise<Collected> => {
		switch (job.kind) {
			case "rotation": {
				const response = await lab.measureRotation(
					job.solverId,
					repeat,
					options,
				);
				notify({ kind: "rotation-measured", response });
				return {
					...collected,
					rotations: [...collected.rotations, response.report],
				};
			}
			case "rotation-agreement": {
				const agreement = await lab.checkRotationAgreement(
					collected.rotations,
					options,
				);
				notify({ kind: "rotation-agreed", agreement });
				return collected;
			}
			case "search": {
				const response = await lab.measureSearch(
					job.solverId,
					job.scramble,
					repeat,
					options,
				);
				notify({ kind: "search-measured", response });
				return {
					...collected,
					searches: [...collected.searches, response.report],
				};
			}
			case "search-agreement": {
				const agreement = await lab.checkSearchAgreement(
					collected.searches.filter(
						({ scramble }) => scramble === job.scramble,
					),
					options,
				);
				notify({ kind: "search-agreed", scramble: job.scramble, agreement });
				return collected;
			}
		}
	};
	const step = async (index: number, collected: Collected): Promise<void> => {
		const job = jobs[index];
		if (job === undefined) {
			return;
		}
		notify({ kind: "job-started", index });
		return step(index + 1, await execute(job, collected));
	};
	return step(0, { rotations: [], searches: [] });
};
