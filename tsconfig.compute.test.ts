import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, beforeAll, expect, it } from "vitest";

// 計算層の型検査が、DOM とアンビエント型（ARCHITECTURE.md 3.2）と、
// undefined を確かめない添字アクセスを拒むことを、本物の設定で確かめる。

const LAYERS = ["domain", "domain/cube-input", "solvers", "bench", "workers"];
const FORBIDDEN = {
	"dom-value.ts": 'document.title = "x";\n',
	"dom-window.ts": "window.close();\n",
	"dom-type.ts": "export type Element = HTMLElement;\n",
	"node.ts": "process.exit();\n",
	"vite.ts": "export const mode = import.meta.env.MODE;\n",
	"unchecked-index.ts":
		"export const first = (values: readonly number[]): number => values[0];\n",
};
const ALLOWED = {
	"worker.ts":
		"postMessage(performance.now());\nexport const compile = WebAssembly.compile;\n",
};

let root: string;
let failedFiles: string[];

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), "tsconfig-test-"));
	for (const name of ["tsconfig.base.json", "tsconfig.compute.json"]) {
		await cp(fileURLToPath(new URL(name, import.meta.url)), join(root, name));
	}
	// 型定義パッケージが見える状態にする。見えなければ、設定が緩んでも型エラーになってしまう。
	await symlink(
		fileURLToPath(new URL("./node_modules", import.meta.url)),
		join(root, "node_modules"),
	);
	for (const layer of LAYERS) {
		await mkdir(join(root, "src", layer), { recursive: true });
		for (const [name, code] of Object.entries({ ...FORBIDDEN, ...ALLOWED })) {
			await writeFile(join(root, "src", layer, name), code);
		}
	}

	const parsed = ts.getParsedCommandLineOfConfigFile(
		join(root, "tsconfig.compute.json"),
		{},
		{
			...ts.sys,
			onUnRecoverableConfigFileDiagnostic: ({ messageText }) => {
				throw new Error(ts.flattenDiagnosticMessageText(messageText, "\n"));
			},
		},
	);
	if (!parsed) throw new Error("tsconfig.compute.json を読み込めません");
	const program = ts.createProgram(parsed.fileNames, parsed.options);
	failedFiles = ts
		.getPreEmitDiagnostics(program)
		.map(({ file }) => file?.fileName.split("/src/")[1] ?? "(設定)");
}, 60_000);

afterAll(() => rm(root, { recursive: true, force: true }));

it("計算層の全ディレクトリで、禁止した例だけが型エラーになる", () => {
	const expected = LAYERS.flatMap((layer) =>
		Object.keys(FORBIDDEN).map((name) => `${layer}/${name}`),
	);
	expect([...new Set(failedFiles)].sort()).toEqual(expected.sort());
});
