// 公開ページのビュー（ARCHITECTURE.md 2.6）。

export const VIEWS = [
	{ id: "benchmark-lab", label: "Benchmark Lab", phase: "Phase 1" },
	{ id: "solver-scanner", label: "3D Solver & Scanner", phase: "Phase 2" },
] as const;

export type ViewId = (typeof VIEWS)[number]["id"];

export const DEFAULT_VIEW: ViewId = "benchmark-lab";
