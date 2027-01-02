// 実行の状態と、終わった実行の結果の表示。

import type { MoveSequence } from "../../domain/move.ts";
import { toMoveId } from "../../domain/move.ts";
import { formatScramble } from "../../domain/scramble.ts";
import { COLORS, describeMove, describeOutcome } from "./labels.ts";
import type { FinishedRun, SolveOutcome, SolveRun } from "./solve.ts";

const OUTCOME_TONES = {
	solved: "font-bold text-emerald-700",
	"not-found": "font-bold",
	"invalid-input": "font-bold text-red-700",
	"solver-failed": "font-bold text-red-700",
	failed: "font-bold text-red-700",
	aborted: "font-bold",
} satisfies Readonly<Record<SolveOutcome["kind"], string>>;

const CELL = "py-2 pr-3";

/** 手順の一覧と、1 行の表記。回す向きを取り違えないよう、前提になる持ち方を先に示す。 */
function Steps({ solution }: { readonly solution: MoveSequence }) {
	const steps = Array.from(solution, (value, index) => ({
		order: index + 1,
		...describeMove(toMoveId(value)),
	}));
	return (
		<>
			<ul className="mt-3 grid list-disc gap-1 pl-5 text-sm">
				<li>
					中央が{COLORS.U.name}（U）の面を上、{COLORS.F.name}
					（F）の面を手前にして持つ。手順の途中で持ち替えない。
				</li>
				<li>
					時計回りと反時計回りは、回す面を外側から正面に見たときの向きである。
				</li>
			</ul>
			<table className="mt-3 w-full text-left text-sm">
				<thead className="border-slate-400 border-b">
					<tr>
						<th scope="col" className={CELL}>
							順番
						</th>
						<th scope="col" className={CELL}>
							回転記号
						</th>
						<th scope="col" className={CELL}>
							回す面
						</th>
						<th scope="col" className={CELL}>
							向きと角度
						</th>
					</tr>
				</thead>
				<tbody>
					{steps.map(({ order, name, face, turn }) => (
						<tr key={order} className="border-slate-200 border-b">
							<td className={CELL}>{order}</td>
							<td className={`${CELL} font-bold font-mono`}>{name}</td>
							<td className={CELL}>
								<span
									className={`inline-grid size-7 place-items-center rounded border border-slate-900 font-bold ${COLORS[face].swatch}`}
								>
									{face}
								</span>{" "}
								{COLORS[face].name}
							</td>
							<td className={CELL}>{turn}</td>
						</tr>
					))}
				</tbody>
			</table>
			<h5 className="mt-4 font-bold text-sm">1 行の表記</h5>
			<p className="mt-1 select-all break-words rounded-lg border border-emerald-700 p-3 font-mono text-sm">
				{formatScramble(solution)}
			</p>
		</>
	);
}

function Finished({ solverId, maxDepth, outcome }: FinishedRun) {
	return (
		<>
			{"message" in outcome && (
				<p className="mt-1 break-words font-mono text-sm">{outcome.message}</p>
			)}
			<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				<dt>解法ソルバー</dt>
				<dd className="break-all font-mono">{solverId}</dd>
				<dt>手数上限</dt>
				<dd>{maxDepth} 手</dd>
				{outcome.kind === "solved" && (
					<>
						<dt>総手数（HTM）</dt>
						<dd>{outcome.solution.length} 手</dd>
					</>
				)}
			</dl>
			{outcome.kind === "solved" && outcome.solution.length > 0 && (
				<Steps solution={outcome.solution} />
			)}
		</>
	);
}

const statusText = (run: SolveRun): string => {
	switch (run.kind) {
		case "idle":
			return "実行すると、ここに結果を出す。";
		case "running":
			return "実行中。終わるか中止するまで、色の入力と設定は変えられない。";
		case "finished":
			return describeOutcome(run.outcome, run.maxDepth);
	}
};

export function SolveResultView({ run }: { readonly run: SolveRun }) {
	return (
		<section aria-labelledby="solve-result-title" className="min-w-0">
			<h4 id="solve-result-title" className="font-bold text-sm">
				結果
			</h4>
			{/* 実行の状態が変わったことを、読み上げでも伝える。 */}
			<p
				aria-live="polite"
				className={`mt-2 text-sm ${run.kind === "finished" ? OUTCOME_TONES[run.outcome.kind] : ""}`}
			>
				{statusText(run)}
			</p>
			{run.kind === "finished" && <Finished {...run} />}
		</section>
	);
}
