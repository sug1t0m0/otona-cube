//! `step5-wasm` が呼ぶ 4 つの操作。連続回転、64bit × 2 出力、IDDFS 最短解探索、IDDFS による解法。
//!
//! 事前条件（Move ID が 0..17、反復回数が 1 以上）は、呼び出す側が保証する（ARCHITECTURE.md 4.2）。

use crate::engine::State;
use crate::moves::{MOVE_COUNT, face_of};

/// 列の全体を、`iterations` 回繰り返して適用する。
fn apply_sequence(start: State, moves: &[u8], iterations: u32) -> State {
    let mut state = start;
    for _ in 0..iterations {
        for &mv in moves {
            state = state.apply_move(mv);
        }
    }
    state
}

/// 連続回転。完成状態から列を繰り返し適用した終状態を、フェイスレット文字列で返す。
pub fn apply_moves(moves: &[u8], iterations: u32) -> String {
    apply_sequence(State::SOLVED, moves, iterations).to_facelets()
}

/// 64bit × 2 出力。`apply_moves` と同じ終状態を、2 つのワードのまま返す。
pub fn apply_moves_to_words(moves: &[u8], iterations: u32) -> State {
    apply_sequence(State::SOLVED, moves, iterations)
}

/// 探索の結果。
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SearchResult {
    pub found: bool,
    /// 解の Move ID 列。見つからなければ空。
    pub solution: Vec<u8>,
    pub visited_nodes: u64,
}

/// 直前の手がないことを表す。どの面の番号とも、対面の判定の値とも等しくならない。
const NO_FACE: u8 = u8::MAX;

/// 1 回の探索の作業領域。探索を始めた関数の外には出さない。
struct Progress {
    visited_nodes: u64,
    path: Vec<u8>,
}

fn search(progress: &mut Progress, state: State, remaining: u32, last_face: u8) -> bool {
    progress.visited_nodes += 1;
    if remaining == 0 {
        return state.is_solved();
    }
    for mv in 0..MOVE_COUNT {
        let face = face_of(mv);
        // P1: 直前と同じ面は回さない。P2: 対面どうしは、番号の小さい面を先に回す。
        if face == last_face || face + 3 == last_face {
            continue;
        }
        progress.path.push(mv);
        if search(progress, state.apply_move(mv), remaining - 1, face) {
            return true;
        }
        progress.path.pop();
    }
    false
}

/// IDDFS 最短解探索（docs/experiments/README.md 4.3、4.4）。手数が `max_depth` 以下の解を探す。
pub fn solve_iddfs(scramble: &[u8], max_depth: u32) -> SearchResult {
    let start = apply_sequence(State::SOLVED, scramble, 1);
    let mut progress = Progress {
        visited_nodes: 0,
        path: Vec::new(),
    };
    for bound in 0..=max_depth {
        if search(&mut progress, start, bound, NO_FACE) {
            return SearchResult {
                found: true,
                solution: progress.path,
                visited_nodes: progress.visited_nodes,
            };
        }
    }
    SearchResult {
        found: false,
        solution: Vec::new(),
        visited_nodes: progress.visited_nodes,
    }
}

/// 解法の結果（ARCHITECTURE.md 4.6）。
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SolveResult {
    /// 解けた。解の Move ID 列を持つ。完成状態の解は、空になる。
    Solved(Vec<u8>),
    /// 手数の上限までに見つからなかった。
    NotFound,
    /// 入力が不正である。
    InvalidInput,
}

/// IDDFS による解法。フェイスレット文字列が表す状態から、手数が `max_depth` 以下の解を探す。
/// 探索は `solve_iddfs` と同じだが、計測の対象にしない。
pub fn solve(facelets: &str, max_depth: u32) -> SolveResult {
    let Some(start) = State::from_facelets(facelets) else {
        return SolveResult::InvalidInput;
    };
    let mut progress = Progress {
        visited_nodes: 0,
        path: Vec::new(),
    };
    for bound in 0..=max_depth {
        if search(&mut progress, start, bound, NO_FACE) {
            return SolveResult::Solved(progress.path);
        }
    }
    SolveResult::NotFound
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vectors::{
        BENCH_LENGTH, BENCH_ONCE, BENCH_REPEATED, BENCH_SEARCHES, BENCH_SEED, FAILED_BOUND_NODES,
        IDENTITIES, INVALID_STATES, ROTATIONS, SEARCHES, SearchVector, generate_moves, ids,
    };

    fn assert_rotation(moves: &[u8], iterations: u32, facelets: &str, corners: u64, edges: u64) {
        assert_eq!(apply_moves(moves, iterations), facelets);
        assert_eq!(
            apply_moves_to_words(moves, iterations),
            State { corners, edges }
        );
    }

    fn assert_search(vector: &SearchVector) {
        let max_depth = vector.nodes_by_bound.len() as u32 - 1;
        assert_eq!(
            solve_iddfs(&ids(vector.scramble), max_depth),
            SearchResult {
                found: true,
                solution: ids(vector.solution),
                visited_nodes: vector.nodes_by_bound.iter().sum(),
            },
            "「{}」",
            vector.scramble
        );
    }

    #[test]
    fn rotations_match_the_vectors() {
        for vector in &ROTATIONS {
            let moves = ids(vector.scramble);
            assert_rotation(&moves, 1, vector.facelets, vector.corners, vector.edges);
        }
    }

    #[test]
    fn iterations_are_applied_inside() {
        let solved = &ROTATIONS[0];
        for (scramble, iterations) in IDENTITIES {
            let (facelets, corners, edges) = (solved.facelets, solved.corners, solved.edges);
            assert_rotation(&ids(scramble), iterations as u32, facelets, corners, edges);
        }
        let moves = ids("U R2 F' D L2 B'");
        assert_eq!(
            apply_moves_to_words(&moves, 3),
            apply_moves_to_words(&moves.repeat(3), 1)
        );
    }

    #[test]
    fn bench_sequence_matches_once() {
        let moves = generate_moves(BENCH_SEED, BENCH_LENGTH);
        let (facelets, corners, edges) = BENCH_ONCE;
        assert_rotation(&moves, 1, facelets, corners, edges);
    }

    #[test]
    fn searches_match_the_vectors() {
        SEARCHES.iter().for_each(assert_search);
    }

    #[test]
    fn nodes_match_for_every_bound() {
        // 上限を 1 ずつ増やした結果の差が、その bound の訪問ノード数になる。
        for vector in &SEARCHES {
            let scramble = ids(vector.scramble);
            let totals: Vec<u64> = (0..vector.nodes_by_bound.len() as u32)
                .map(|max_depth| solve_iddfs(&scramble, max_depth).visited_nodes)
                .collect();
            let nodes: Vec<u64> = totals
                .iter()
                .scan(0, |previous, &total| {
                    Some(total - std::mem::replace(previous, total))
                })
                .collect();
            assert_eq!(nodes, vector.nodes_by_bound, "「{}」", vector.scramble);
            // 解が見つからない bound の値は、開始状態によらない。
            let (_, failed) = nodes.split_last().expect("bound は 0 から始まる");
            assert_eq!(failed, &FAILED_BOUND_NODES[..failed.len()]);
        }
    }

    #[test]
    fn unsolved_searches_visit_every_bound() {
        for (scramble, max_depth, visited_nodes) in [("R U", 1, 20), ("R U R' U'", 3, 3_784)] {
            assert_eq!(
                solve_iddfs(&ids(scramble), max_depth),
                SearchResult {
                    found: false,
                    solution: Vec::new(),
                    visited_nodes,
                },
                "「{scramble}」上限 {max_depth}"
            );
        }
    }

    #[test]
    fn a_larger_limit_does_not_change_the_result() {
        let scramble = ids("U R");
        assert_eq!(solve_iddfs(&scramble, 4), solve_iddfs(&scramble, 2));
    }

    /// 完成状態にスクランブルを適用した状態を、解法の操作で解く。
    fn solve_scramble(scramble: &str, max_depth: u32) -> SolveResult {
        solve(&apply_moves(&ids(scramble), 1), max_depth)
    }

    #[test]
    fn solutions_match_the_vectors() {
        for vector in &SEARCHES {
            let max_depth = vector.nodes_by_bound.len() as u32 - 1;
            assert_eq!(
                solve_scramble(vector.scramble, max_depth),
                SolveResult::Solved(ids(vector.solution)),
                "「{}」",
                vector.scramble
            );
        }
    }

    #[test]
    fn states_beyond_the_limit_are_not_found() {
        for (scramble, max_depth) in [("R U", 1), ("R U R' U'", 3)] {
            assert_eq!(
                solve_scramble(scramble, max_depth),
                SolveResult::NotFound,
                "「{scramble}」上限 {max_depth}"
            );
        }
    }

    #[test]
    fn the_shortest_solution_is_returned_under_a_larger_limit() {
        assert_eq!(solve_scramble("", 4), SolveResult::Solved(Vec::new()));
        // この状態には、5 手の解（L2 U2 D2 R2 L2）もある。
        assert_eq!(
            solve_scramble("U2 D2 R2", 5),
            SolveResult::Solved(ids("R2 U2 D2"))
        );
    }

    #[test]
    fn invalid_inputs_are_reported() {
        let malformed = [("空の文字列", ""), ("54 文字でない文字列", "UUU")];
        for (description, facelets) in INVALID_STATES.into_iter().chain(malformed) {
            assert_eq!(
                solve(facelets, 2),
                SolveResult::InvalidInput,
                "{description}"
            );
        }
    }

    #[test]
    #[ignore = "計測規模なので、release ビルドで実行する"]
    fn bench_sequence_matches_repeated() {
        let moves = generate_moves(BENCH_SEED, BENCH_LENGTH);
        let (facelets, corners, edges) = BENCH_REPEATED;
        assert_rotation(&moves, 100, facelets, corners, edges);
    }

    #[test]
    #[ignore = "計測規模なので、release ビルドで実行する"]
    fn bench_searches_match_the_vectors() {
        BENCH_SEARCHES.iter().for_each(assert_search);
    }
}
