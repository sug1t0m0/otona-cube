// 計測と判定の結果の表示。判定はせず、受け取った結果をそのまま出す。

import type { ReactNode } from "react";
import { BENCH_SEARCH_VECTORS } from "../../domain/vectors.ts";
import type {
	RotationReport,
	SearchReport,
	Timing,
} from "../../workers/protocol.ts";
import type { Verdict } from "./format.ts";
import {
	describeAgreement,
	describeComparison,
	describeFlag,
	formatCount,
	formatMs,
	formatNodesPerSecond,
	formatNsPerMove,
	formatSamples,
	formatSolution,
} from "./format.ts";
import type { LabState } from "./state.ts";
import { conditionsOf } from "./state.ts";

const TONES = {
	ok: "text-emerald-700",
	ng: "font-bold text-red-700",
	none: "text-slate-500",
} satisfies Readonly<Record<Verdict["tone"], string>>;

function Mark({ verdict }: { readonly verdict: Verdict }) {
	return <span className={TONES[verdict.tone]}>{verdict.text}</span>;
}

function Row({
	label,
	children,
}: {
	readonly label: string;
	readonly children: ReactNode;
}) {
	return (
		<>
			<dt className="text-slate-500">{label}</dt>
			<dd className="break-words">{children}</dd>
		</>
	);
}

function Card({
	title,
	children,
}: {
	readonly title: string;
	readonly children: ReactNode;
}) {
	return (
		<article className="rounded-lg border border-slate-300 p-3">
			<h4 className="break-all font-bold font-mono text-sm">{title}</h4>
			<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
				{children}
			</dl>
		</article>
	);
}

const CARDS = "mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

function TimingRows({ timing }: { readonly timing: Timing }) {
	return (
		<>
			<Row label="中央値">{formatMs(timing.medianMs)}</Row>
			<Row label="最小値">{formatMs(timing.minMs)}</Row>
			<Row label="各回">{formatSamples(timing.samplesMs)}</Row>
		</>
	);
}

function StableRow({ stable }: { readonly stable: boolean }) {
	return (
		<Row label="出力">
			<Mark
				verdict={describeFlag(
					stable,
					"繰り返しで変わらない",
					"繰り返しで変わった",
				)}
			/>
		</Row>
	);
}

function RotationCard({ report }: { readonly report: RotationReport }) {
	return (
		<Card title={report.solverId}>
			<TimingRows timing={report.timing} />
			<Row label="1 Move">{formatNsPerMove(report.nsPerMove)}</Row>
			<Row label="照合">
				<Mark verdict={describeComparison(report.expectation)} />
			</Row>
			<StableRow stable={report.stable} />
			<Row label="64bit × 2">{report.words === null ? "なし" : "あり"}</Row>
		</Card>
	);
}

function SearchCard({ report }: { readonly report: SearchReport }) {
	return (
		<Card title={report.solverId}>
			<TimingRows timing={report.timing} />
			<Row label="探索速度">{formatNodesPerSecond(report.nodesPerSecond)}</Row>
			<Row label="訪問ノード数">{formatCount(report.result.visitedNodes)}</Row>
			<Row label="解">
				<span className="font-mono">{formatSolution(report.result)}</span>
			</Row>
			<Row label="照合">
				<Mark verdict={describeComparison(report.expectation)} />
			</Row>
			<Row label="解の妥当性">
				<Mark verdict={describeFlag(report.solutionValid, "妥当", "不当")} />
			</Row>
			<StableRow stable={report.stable} />
		</Card>
	);
}

type ResultsProps = {
	readonly state: LabState;
	/** ビルドの種別。app が取得して渡す。 */
	readonly buildMode: string;
};

export function Results({ state, buildMode }: ResultsProps) {
	const conditions = conditionsOf(state);
	const measured = BENCH_SEARCH_VECTORS.map(({ scramble }) => ({
		scramble,
		responses: state.searches.filter(
			({ report }) => report.scramble === scramble,
		),
		agreement: state.searchAgreements.find(
			(entry) => entry.scramble === scramble,
		)?.agreement,
	})).filter(({ responses }) => responses.length > 0);
	return (
		<div className="grid gap-6">
			{state.rotations.length > 0 && (
				<section aria-labelledby="rotation-results">
					<h3 id="rotation-results" className="font-bold">
						種目 A: 連続回転
					</h3>
					<div className={CARDS}>
						{state.rotations.map(({ report }) => (
							<RotationCard key={report.solverId} report={report} />
						))}
					</div>
					{state.rotationAgreement !== null && (
						<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
							<Row label="相互一致">
								<Mark
									verdict={describeAgreement(state.rotationAgreement.facelets)}
								/>
							</Row>
							<Row label="ビット単位比較">
								<Mark
									verdict={describeAgreement(state.rotationAgreement.words)}
								/>
							</Row>
						</dl>
					)}
				</section>
			)}

			{measured.map(({ scramble, responses, agreement }) => (
				<section key={scramble} aria-label={`種目 B: ${scramble}`}>
					<h3 className="font-bold">
						種目 B: IDDFS
						<span className="ml-2 break-all font-mono font-normal text-slate-600 text-sm">
							{scramble}
						</span>
					</h3>
					<div className={CARDS}>
						{responses.map(({ report }) => (
							<SearchCard key={report.solverId} report={report} />
						))}
					</div>
					{agreement !== undefined && (
						<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
							<Row label="相互一致">
								<Mark verdict={describeAgreement(agreement)} />
							</Row>
						</dl>
					)}
				</section>
			))}

			{conditions !== null && (
				<section aria-labelledby="conditions">
					<h3 id="conditions" className="font-bold">
						計測条件
					</h3>
					<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
						<Row label="繰り返しの回数">{formatCount(conditions.repeat)}</Row>
						<Row label="ビルド">{buildMode}</Row>
						<Row label="crossOriginIsolated">
							{String(conditions.crossOriginIsolated)}
						</Row>
						<Row label="ブラウザ">{conditions.userAgent}</Row>
					</dl>
				</section>
			)}
		</div>
	);
}
