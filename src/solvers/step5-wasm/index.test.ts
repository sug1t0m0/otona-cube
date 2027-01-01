import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";

const wasmUrl = new URL("./pkg/solver_wasm_bg.wasm", import.meta.url);
const encoder = new TextEncoder();

// 公開されている FNV-1a（64bit）の期待値。Rust 側の単体テストと同じ値を使う。
const VECTORS = [
	["", 0xcbf29ce484222325n],
	["a", 0xaf63dc4c8601ec8cn],
	["foobar", 0x85944171f73967e8n],
] as const;

/** 初期化の状態を持ち越さないよう、毎回新しいモジュールとして読み込む。 */
async function loadAdapter() {
	vi.resetModules();
	return import("./index.ts");
}

it("モジュールの評価だけでは Wasm を読み込まない", async () => {
	const adapter = await loadAdapter();
	expect(() => adapter.checksum(new Uint8Array())).toThrow();
});

it("バイト列で初期化でき、バイト列と u64 が境界を正しく渡る", async () => {
	const adapter = await loadAdapter();
	await adapter.initialize(await readFile(wasmUrl));
	for (const [input, expected] of VECTORS) {
		expect(adapter.checksum(encoder.encode(input))).toBe(expected);
	}
});

it("コンパイル済みモジュールで初期化できる", async () => {
	const adapter = await loadAdapter();
	const module = await WebAssembly.compile(await readFile(wasmUrl));
	await adapter.initialize(module);
	expect(adapter.checksum(encoder.encode("a"))).toBe(0xaf63dc4c8601ec8cn);
});
