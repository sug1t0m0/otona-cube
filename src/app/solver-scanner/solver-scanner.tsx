// 3D Solver & Scanner ビュー（Phase 2）。いまは切り替え先の枠だけを置く。

export function SolverScanner() {
	return (
		<section aria-labelledby="solver-scanner-title">
			<h2 id="solver-scanner-title" className="font-bold text-xl">
				3D Solver & Scanner
			</h2>
			<p className="mt-3 text-slate-600">
				Phase 2 で実装する。カメラで読み取ったキューブを解き、手順を 3D
				で案内する。
			</p>
		</section>
	);
}
