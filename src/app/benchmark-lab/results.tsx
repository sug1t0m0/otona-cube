// 計測と判定の結果の表示。判定はせず、受け取った結果をそのまま出す。

import type { ReactNode } from "react";
import type { SolverRole } from "../../domain/contract.ts";
import { BENCH_SEARCH_VECTORS } from "../../domain/vectors.ts";
import type {
	Comparison,
	ExpectationReading,
	RotationOutcome,
	RotationReport,
	SearchReport,
	SolverFailedResponse,
	Timing,
} from "../../workers/protocol.ts";
import type { ValuePair, Verdict } from "./format.ts";
import {
	describeAgreement,
	describeComparison,
	describeFlag,
	describeReading,
	formatCount,
	formatMs,
	formatNodesPerSecond,
	formatNsPerMove,
	formatSamples,
	formatSolution,
	pairRotationValues,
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
	footer,
}: {
	readonly title: string;
	readonly children: ReactNode;
	readonly footer?: ReactNode;
}) {
	return (
		<article className="rounded-lg border border-slate-300 p-3">
			<h4 className="break-all font-bold font-mono text-sm">{title}</h4>
			<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
				{children}
			</dl>
			{footer}
		</article>
	);
}

const SEARCH_CARDS = "mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
// フェイスレット文字列の 54 文字を 1 行に出すので、種目 B より列を減らす。
// grid-cols-1 は、長い行が画面の幅を押し広げないようにするために要る。
const ROTATION_CARDS = "mt-2 grid grid-cols-1 gap-3 lg:grid-cols-2";

function TimingRows({ timing }: { readonly timing: Timing }) {
	return (
		<>
			<Row label="中央値">{formatMs(timing.medianMs)}</Row>
			<Row label="最小値">{formatMs(timing.minMs)}</Row>
			<Row label="各回">{formatSamples(timing.samplesMs)}</Row>
		</>
	);
}

function ExpectationRows({
	expectation,
	reading,
}: {
	readonly expectation: Comparison;
	readonly reading: ExpectationReading;
}) {
	return (
		<>
			<Row label="照合">
				<Mark verdict={describeComparison(expectation, reading)} />
			</Row>
			<Row label="読み方">
				<Mark verdict={describeReading(reading)} />
			</Row>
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

/** 出力と期待値を上下に並べる。1 つの表に入れるので、横にスクロールしても縦の位置はずれない。 */
function ValuePairs({ pairs }: { readonly pairs: readonly ValuePair[] }) {
	return pairs.map(({ label, rows }) => (
		<div key={label} className="mt-2 overflow-x-auto">
			<table className="text-left text-xs">
				<caption className="text-left text-slate-500">{label}</caption>
				<tbody>
					{rows.map((row) => (
						<tr key={row.label}>
							<th
								scope="row"
								className="whitespace-nowrap pr-3 font-normal text-slate-500"
							>
								{row.label}
							</th>
							<td className="whitespace-pre font-mono">{row.text}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	));
}

/** 例外で終わった計測。計測値と出力はない。 */
function SolverFailedCard({
	outcome,
}: {
	readonly outcome: SolverFailedResponse;
}) {
	return (
		<Card title={outcome.solverId}>
			<Row label="結果">
				<Mark verdict={{ tone: "ng", text: "例外で終わった" }} />
			</Row>
			<Row label="例外">{outcome.message}</Row>
		</Card>
	);
}

function RotationCard({ report }: { readonly report: RotationReport }) {
	return (
		<Card
			title={report.solverId}
			footer={<ValuePairs pairs={pairRotationValues(report)} />}
		>
			<TimingRows timing={report.timing} />
			<Row label="1 Move">{formatNsPerMove(report.nsPerMove)}</Row>
			<ExpectationRows
				expectation={report.expectation}
				reading={report.reading}
			/>
			<StableRow stable={report.stable} />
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
			<ExpectationRows
				expectation={report.expectation}
				reading={report.reading}
			/>
			<Row label="解の妥当性">
				<Mark verdict={describeFlag(report.solutionValid, "妥当", "不当")} />
			</Row>
			<StableRow stable={report.stable} />
		</Card>
	);
}

/** 種目 A の結果を分ける枠。どちらに入れるかは、結果が持つ役割だけで決める。 */
const ROTATION_FRAMES = [
	{ role: "target", title: "対象ソルバー", note: null },
	{
		role: "negative-control",
		title: "負の対照",
		note: "正しく動かないことを示す実装の結果。計測値は、性能比較に使わない。",
	},
] satisfies readonly {
	readonly role: SolverRole;
	readonly title: string;
	readonly note: string | null;
}[];

const roleOf = (outcome: RotationOutcome): SolverRole =>
	outcome.kind === "rotation" ? outcome.report.role : outcome.role;

type ResultsProps = {
	readonly state: LabState;
	/** ビルドの種別。app が取得して渡す。 */
	readonly buildMode: string;
};

export function Results({ state, buildMode }: ResultsProps) {
	const conditions = conditionsOf(state);
	const frames = ROTATION_FRAMES.map((frame) => ({
		...frame,
		outcomes: state.rotations.filter(
			(outcome) => roleOf(outcome) === frame.role,
		),
		// 相互一致とビット単位比較は、対象ソルバーの間だけで行う。
		agreement: frame.role === "target" ? state.rotationAgreement : null,
	})).filter(({ outcomes }) => outcomes.length > 0);
	const measured = BENCH_SEARCH_VECTORS.map(({ scramble }) => ({
		scramble,
		entries: state.searches.filter((entry) => entry.scramble === scramble),
		agreement: state.searchAgreements.find(
			(entry) => entry.scramble === scramble,
		)?.agreement,
	})).filter(({ entries }) => entries.length > 0);
	return (
		<div className="grid grid-cols-1 gap-6">
			{frames.map(({ role, title, note, outcomes, agreement }) => (
				<section key={role} aria-label={`種目 A: ${title}`}>
					<h3 className="font-bold">種目 A: 連続回転（{title}）</h3>
					{note !== null && (
						<p className="mt-1 text-slate-600 text-sm">{note}</p>
					)}
					<div className={ROTATION_CARDS}>
						{outcomes.map((outcome) =>
							outcome.kind === "rotation" ? (
								<RotationCard
									key={outcome.report.solverId}
									report={outcome.report}
								/>
							) : (
								<SolverFailedCard key={outcome.solverId} outcome={outcome} />
							),
						)}
					</div>
					{agreement !== null && (
						<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
							<Row label="相互一致">
								<Mark verdict={describeAgreement(agreement.facelets)} />
							</Row>
							<Row label="ビット単位比較">
								<Mark verdict={describeAgreement(agreement.words)} />
							</Row>
						</dl>
					)}
				</section>
			))}

			{measured.map(({ scramble, entries, agreement }) => (
				<section key={scramble} aria-label={`種目 B: ${scramble}`}>
					<h3 className="font-bold">
						種目 B: IDDFS
						<span className="ml-2 break-all font-mono font-normal text-slate-600 text-sm">
							{scramble}
						</span>
					</h3>
					<div className={SEARCH_CARDS}>
						{entries.map(({ outcome }) =>
							outcome.kind === "search" ? (
								<SearchCard
									key={outcome.report.solverId}
									report={outcome.report}
								/>
							) : (
								<SolverFailedCard key={outcome.solverId} outcome={outcome} />
							),
						)}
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
