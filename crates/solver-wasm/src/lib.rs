//! FFI 境界。`wasm-bindgen` に依存するのはこのファイルだけとし、ロジックは持たない。
//!
//! 公開する操作と、戻り値の詰め方は、ARCHITECTURE.md 3.7 に従う。

pub mod engine;
pub mod moves;
pub mod step5;
#[cfg(test)]
mod vectors;

use wasm_bindgen::prelude::wasm_bindgen;

/// 連続回転。終状態の 54 文字のフェイスレット文字列を返す。
#[wasm_bindgen]
pub fn apply_moves(moves: &[u8], iterations: u32) -> String {
    step5::apply_moves(moves, iterations)
}

/// 64bit × 2 出力。`corners`、`edges` の順に、8 バイトのリトルエンディアンで詰めた 16 バイトを返す。
#[wasm_bindgen]
pub fn apply_moves_to_words(moves: &[u8], iterations: u32) -> Vec<u8> {
    let state = step5::apply_moves_to_words(moves, iterations);
    [state.corners.to_le_bytes(), state.edges.to_le_bytes()].concat()
}

/// IDDFS 最短解探索。`found` の 1 バイト、`visitedNodes` の 8 バイト（リトルエンディアン）、
/// 解の Move ID 列（1 手 1 バイト）の順に詰めて返す。
#[wasm_bindgen]
pub fn solve_iddfs(scramble: &[u8], max_depth: u32) -> Vec<u8> {
    let result = step5::solve_iddfs(scramble, max_depth);
    let mut bytes = vec![u8::from(result.found)];
    bytes.extend(result.visited_nodes.to_le_bytes());
    bytes.extend(result.solution);
    bytes
}
