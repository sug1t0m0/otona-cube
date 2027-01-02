//! Kociemba の 2-phase 解法（ARCHITECTURE.md 3.7）。完成状態から回転で到達できる、任意の状態を解く。
//!
//! feature `kociemba` を有効にしたビルド（解法用のバイナリ）だけに入る。

mod coordinates;
mod search;
mod tables;

use crate::engine::State;
use std::sync::OnceLock;
use tables::Tables;

/// 遷移表と下界表。入力によらない定数で、1 回だけ作り、その後は書き換えない。
static TABLES: OnceLock<Tables> = OnceLock::new();

fn tables() -> &'static Tables {
    TABLES.get_or_init(Tables::generate)
}

/// 2-phase の準備。表を作る。2 回目からは、何もしない。
pub fn prepare() {
    tables();
}

/// 2-phase 解法。フェイスレット文字列が表す状態の解を、Move ID 列で返す。完成状態の解は、空になる。
/// `None` は、入力が不正であることを表す。正当な入力には、必ず 30 手以下の解を返す。
pub fn solve(facelets: &str) -> Option<Vec<u8>> {
    let start = State::from_facelets(facelets)?;
    Some(search::solve(tables(), start))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moves::face_of;
    use crate::vectors::{BENCH_SEED, INVALID_STATES, ROTATIONS, generate_moves, ids};

    fn apply_all(start: State, moves: &[u8]) -> State {
        moves.iter().fold(start, |state, &mv| state.apply_move(mv))
    }

    /// スクランブルを適用した状態を解き、解が妥当であることを確かめて、解を返す。
    fn assert_solved(scramble: &[u8]) -> Vec<u8> {
        let start = apply_all(State::SOLVED, scramble);
        let solution = solve(&start.to_facelets()).expect("到達できる状態である");
        assert!(
            apply_all(start, &solution).is_solved(),
            "{scramble:?}: {solution:?}"
        );
        assert!(solution.len() <= 30, "{scramble:?}: {solution:?}");
        // 同じ面の手は続かない。
        for pair in solution.windows(2) {
            assert_ne!(face_of(pair[0]), face_of(pair[1]), "{solution:?}");
        }
        solution
    }

    #[test]
    fn solved_needs_no_moves() {
        assert_eq!(solve(ROTATIONS[0].facelets), Some(Vec::new()));
    }

    #[test]
    fn every_vector_is_solved() {
        for vector in &ROTATIONS {
            let solution = assert_solved(&ids(vector.scramble));
            assert_eq!(solve(vector.facelets), Some(solution));
        }
    }

    #[test]
    fn long_scrambles_are_solved() {
        for i in 0..300 {
            assert_solved(&generate_moves(BENCH_SEED + 1_000 * i, 50 + i % 51));
        }
    }

    #[test]
    fn a_state_without_a_short_solution_in_reach_is_solved() {
        // 短い解がノード数の上限までに見つからず、予備の探索で解く、まれな状態。
        let solution = assert_solved(&generate_moves(BENCH_SEED + 2_541, 80));
        assert!(solution.len() > search::TARGET_LENGTH, "{solution:?}");
    }

    #[test]
    fn the_same_input_gives_the_same_solution() {
        let states: Vec<String> = (0..20)
            .map(|i| apply_all(State::SOLVED, &generate_moves(BENCH_SEED + i, 80)).to_facelets())
            .collect();
        let solve_all = || -> Vec<_> { states.iter().map(|facelets| solve(facelets)).collect() };
        let first = solve_all();
        // 間に、ほかの状態と不正な入力の解法を挟む。
        solve(ROTATIONS[9].facelets);
        solve(INVALID_STATES[0].1);
        assert_eq!(solve_all(), first);
    }

    #[test]
    fn tables_are_generated_only_once() {
        prepare();
        let first = tables();
        prepare();
        solve(ROTATIONS[9].facelets);
        assert!(std::ptr::eq(tables(), first));
    }

    #[test]
    fn invalid_inputs_are_reported() {
        let solved = ROTATIONS[0].facelets;
        let malformed = [
            ("空の文字列", String::new()),
            ("53 文字", solved[1..].to_owned()),
            ("55 文字", format!("{solved}B")),
            ("小文字", solved.to_lowercase()),
            ("面の文字ではない文字", solved.replacen('U', "X", 1)),
            (
                "54 バイトだが 54 文字ではない",
                format!("あ{}", &solved[3..]),
            ),
        ];
        for (description, facelets) in INVALID_STATES {
            assert_eq!(solve(facelets), None, "{description}");
        }
        for (description, facelets) in malformed {
            assert_eq!(solve(&facelets), None, "{description}");
        }
    }
}
