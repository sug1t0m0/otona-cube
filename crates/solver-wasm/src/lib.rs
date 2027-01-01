//! FFI 境界。`wasm-bindgen` に依存するのはこのファイルだけとし、ロジックは持たない。

mod connectivity;
pub mod engine;
pub mod moves;
pub mod step5;
#[cfg(test)]
mod vectors;

use wasm_bindgen::prelude::wasm_bindgen;

/// TypeScript との疎通確認。バイト列を受け取り、64bit 整数を返す。
#[wasm_bindgen]
pub fn checksum(bytes: &[u8]) -> u64 {
    connectivity::fnv1a_64(bytes)
}
