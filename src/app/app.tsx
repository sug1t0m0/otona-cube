import { useState } from "react";
import { BenchmarkLab } from "./benchmark-lab/benchmark-lab.tsx";
import { SolverScanner } from "./solver-scanner/solver-scanner.tsx";
import type { ViewId } from "./views.ts";
import { DEFAULT_VIEW, VIEWS } from "./views.ts";

export function App() {
	const [view, setView] = useState<ViewId>(DEFAULT_VIEW);
	return (
		<div className="mx-auto max-w-5xl p-4 text-slate-900 sm:p-8">
			<header className="flex flex-wrap items-center justify-between gap-3">
				<h1 className="font-bold text-2xl">otona-cube</h1>
				<nav aria-label="ビューの切り替え" className="flex flex-wrap gap-2">
					{VIEWS.map(({ id, label, phase }) => (
						<button
							key={id}
							type="button"
							aria-pressed={view === id}
							onClick={() => setView(id)}
							className={`min-h-11 rounded-md border px-3 py-2 text-sm ${
								view === id
									? "border-slate-900 bg-slate-900 text-white"
									: "border-slate-300 bg-white text-slate-700"
							}`}
						>
							{label}
							<span className="ml-2 text-xs opacity-70">{phase}</span>
						</button>
					))}
				</nav>
			</header>
			<main className="mt-6">
				{/* 計測の途中でビューを切り替えても結果を失わないよう、両方を描画したまま隠す。 */}
				<div hidden={view !== "benchmark-lab"}>
					<BenchmarkLab />
				</div>
				<div hidden={view !== "solver-scanner"}>
					<SolverScanner />
				</div>
			</main>
		</div>
	);
}
