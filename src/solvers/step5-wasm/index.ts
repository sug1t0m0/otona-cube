import init, { checksum as wasmChecksum } from "./pkg/solver_wasm.js";

/** Wasm バイナリの供給元。バイト列、コンパイル済みモジュール、URL のいずれか。 */
export type WasmSource = BufferSource | WebAssembly.Module | URL;

/**
 * Wasm を初期化する。ほかの関数より先に一度だけ呼ぶ。
 *
 * @param source 省略時は、生成グルーの既定の解決に任せる。
 */
export async function initialize(source?: WasmSource): Promise<void> {
	await init(source && { module_or_path: source });
}

/** Rust 側との疎通確認。バイト列の 64bit FNV-1a ハッシュを返す。 */
export function checksum(bytes: Uint8Array): bigint {
	return wasmChecksum(bytes);
}
