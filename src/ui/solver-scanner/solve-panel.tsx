// 確定した初期状態を解く欄。解法ソルバーを選び、実行と中止を親へ伝える。

import type { StateSolverInfo } from "../../domain/state-solver.ts";
import { Button } from "./button.tsx";
import type { SolveRun, SolverSelection } from "./solve.ts";
import { SolveResultView } from "./solve-result.tsx";

export type SolveProps = {
	readonly selection: SolverSelection;
	readonly run: SolveRun;
	readonly onChooseSolver: (solver: StateSolverInfo) => void;
	readonly onRun: () => void;
	readonly onAbort: () => void;
};

type SelectionFieldsProps = Pick<SolveProps, "selection" | "onChooseSolver"> & {
	readonly locked: boolean;
};

function SelectionFields({
	selection,
	locked,
	onChooseSolver,
}: SelectionFieldsProps) {
	switch (selection.kind) {
		case "loading":
			return <p className="text-sm">解法ソルバーの一覧を取得している。</p>;
		case "failed":
			return (
				<div className="text-sm">
					<p className="font-bold text-red-700">
						解法ソルバーの一覧を取得できなかった。
					</p>
					<p className="mt-1 break-words font-mono">{selection.message}</p>
				</div>
			);
		case "ready": {
			const { solvers, solver } = selection;
			return (
				<fieldset className="min-w-0 rounded-lg border border-slate-300 p-3">
					<legend className="px-1 font-bold text-sm">解法ソルバー</legend>
					{solvers.map((choice) => (
						<label key={choice.id} className="flex min-h-11 items-center gap-3">
							<input
								type="radio"
								name="state-solver"
								className="size-5 shrink-0"
								disabled={locked}
								checked={choice.id === solver.id}
								onChange={() => onChooseSolver(choice)}
							/>
							<span className="break-all font-mono text-sm">{choice.id}</span>
						</label>
					))}
				</fieldset>
			);
		}
	}
}

type SolvePanelProps = SolveProps & {
	/** 初期状態が確定しているか。確定するまでは、実行できない。 */
	readonly confirmed: boolean;
};

export function SolvePanel({
	confirmed,
	selection,
	run,
	onChooseSolver,
	onRun,
	onAbort,
}: SolvePanelProps) {
	const running = run.kind === "running";
	return (
		<section aria-labelledby="solve-title" className="mt-8">
			<h3 id="solve-title" className="font-bold">
				解法
			</h3>
			<div className="mt-2 grid gap-8 md:grid-cols-2">
				<div className="min-w-0">
					<SelectionFields
						selection={selection}
						locked={running}
						onChooseSolver={onChooseSolver}
					/>
					<div className="mt-3 flex flex-wrap gap-2">
						<Button
							disabled={!confirmed || running || selection.kind !== "ready"}
							onClick={onRun}
						>
							実行
						</Button>
						<Button disabled={!running} onClick={onAbort}>
							中止
						</Button>
					</div>
					{!confirmed && (
						<p className="mt-2 text-slate-600 text-sm">
							48 マスがすべて埋まり、矛盾がなければ、実行できる。
						</p>
					)}
				</div>
				<SolveResultView run={run} />
			</div>
		</section>
	);
}
