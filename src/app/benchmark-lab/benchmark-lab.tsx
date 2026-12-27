// Benchmark Lab ビュー（Phase 1）。Worker の公開面と domain だけを使う。

import { useEffect, useReducer, useState } from "react";
import {
	checkRotationAgreement,
	checkSearchAgreement,
	listSolvers,
	measureRotation,
	measureSearch,
} from "../../workers/client.ts";
import { Controls } from "./controls.tsx";
import { describeError, describeStatus } from "./format.ts";
import { isRunnable, planJobs } from "./plan.ts";
import { Results } from "./results.tsx";
import type { LabClient } from "./run.ts";
import { runJobs } from "./run.ts";
import { INITIAL_STATE, reduce } from "./state.ts";

const LAB_CLIENT: LabClient = {
	measureRotation,
	measureSearch,
	checkRotationAgreement,
	checkSearchAgreement,
};

const BUTTON =
	"min-h-11 rounded-md px-4 py-2 font-bold text-sm disabled:opacity-40";

export function BenchmarkLab() {
	const [state, dispatch] = useReducer(reduce, INITIAL_STATE);
	const [controller, setController] = useState<AbortController | null>(null);

	// ソルバーの一覧は、Worker から取得する。
	useEffect(() => {
		const loading = new AbortController();
		listSolvers({ signal: loading.signal }).then(
			(solvers) => dispatch({ kind: "solvers-loaded", solvers }),
			(error: unknown) => {
				if (!loading.signal.aborted) {
					dispatch({ kind: "solvers-failed", message: describeError(error) });
				}
			},
		);
		return () => loading.abort();
	}, []);

	// controller を差し替えるときと、このビューを破棄するときに、それまでの controller を中止する。
	// 差し替えの時点で前の計測は終わっているので、実際に止まるのは破棄のときだけである。
	useEffect(() => () => controller?.abort(), [controller]);

	const solvers = state.solvers.kind === "loaded" ? state.solvers.solvers : [];
	const running = state.status.kind === "running";

	const start = () => {
		const jobs = planJobs(solvers, state.selection);
		const next = new AbortController();
		setController(next);
		dispatch({ kind: "run-started", jobs });
		runJobs(
			jobs,
			state.selection.repeat,
			LAB_CLIENT,
			next.signal,
			dispatch,
		).then(
			() => dispatch({ kind: "run-finished" }),
			(error: unknown) =>
				dispatch(
					next.signal.aborted
						? { kind: "run-aborted" }
						: { kind: "run-failed", message: describeError(error) },
				),
		);
	};

	return (
		<section aria-labelledby="benchmark-lab-title" className="grid gap-6">
			<div>
				<h2 id="benchmark-lab-title" className="font-bold text-xl">
					Benchmark Lab
				</h2>
				<p className="mt-1 text-slate-600 text-sm">
					ソルバーと種目を選んで「実行」を押すと、1 件ずつ順に計測する。
				</p>
			</div>

			{state.solvers.kind === "loading" && (
				<p className="text-slate-600">ソルバーの一覧を取得している。</p>
			)}
			{state.solvers.kind === "failed" && (
				<p role="alert" className="text-red-700">
					ソルバーの一覧を取得できない: {state.solvers.message}
				</p>
			)}
			{state.solvers.kind === "loaded" && (
				<>
					<Controls
						solvers={solvers}
						selection={state.selection}
						disabled={running}
						dispatch={dispatch}
					/>
					<div className="flex flex-wrap items-center gap-3">
						<button
							type="button"
							className={`${BUTTON} bg-slate-900 text-white`}
							disabled={running || !isRunnable(solvers, state.selection)}
							onClick={start}
						>
							実行
						</button>
						<button
							type="button"
							className={`${BUTTON} border border-slate-400 bg-white`}
							disabled={!running}
							onClick={() => controller?.abort()}
						>
							中止
						</button>
						<p aria-live="polite" className="text-sm">
							{describeStatus(state.status)}
						</p>
					</div>
					<Results state={state} buildMode={import.meta.env.MODE} />
				</>
			)}
		</section>
	);
}
