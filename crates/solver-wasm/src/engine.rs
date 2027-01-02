//! 64bit × 2 の状態遷移エンジン（ARCHITECTURE.md 4.4、4.5）。
//!
//! 依存するのは `moves` だけである。`step5` と Phase 2 の 2-phase ソルバーが、共通の基盤として使う。

mod facelets;
mod tables;

use tables::{MOVE_TABLES, MoveTable, SLOT_SHIFTS};

/// 2 つのワード。位置 i の番号と向きは、bit 5i から始まる 5 bit のスロットに入る。
///
/// 完成状態から `apply_move` で作った値と、`from_facelets` が返す値は、常に正準である。各スロットに
/// 0..31 の値を重ならないように書くだけなので、値は 2^60 未満に収まり、64bit からあふれるビットはない。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct State {
    /// コーナー 8 個。スロットの下位 3 bit が番号、上位 2 bit が向き。
    pub corners: u64,
    /// エッジ 12 個。スロットの下位 4 bit が番号、上位 1 bit が向き。
    pub edges: u64,
}

/// 位置の順に並べたスロットの値を、上の位置から詰める。32 を掛けるのは、5 bit の左シフトに当たる。
const fn pack<const N: usize>(slots: [u64; N]) -> u64 {
    let mut word = 0;
    let mut position = N;
    while position > 0 {
        position -= 1;
        word = word * 32 + slots[position];
    }
    word
}

impl State {
    /// 完成状態。向きがすべて 0 なので、スロットの値は位置の番号と等しい。
    pub const SOLVED: State = State {
        corners: pack([0, 1, 2, 3, 4, 5, 6, 7]),
        edges: pack([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    };

    /// 1 手（Move の ID）を適用した、新しい状態を返す。
    pub fn apply_move(self, mv: u8) -> State {
        self.apply_table(&MOVE_TABLES[usize::from(mv)])
    }

    /// 1 手の表を適用した、新しい状態を返す。2 つのワードは、0 から作り直す。
    /// `step4-bigint` との違いが実行基盤だけになるように、式も、表を添字で読むループの形も、同じにする。
    fn apply_table(self, table: &MoveTable) -> State {
        let mut corners = 0;
        let mut i = 0;
        while i < table.corner_from.len() {
            let from = table.corner_from[i];
            let twist = table.corner_twist[i];
            let to = SLOT_SHIFTS[i];
            let slot = (self.corners >> from) & 31;
            corners |= ((((slot >> 3) + twist) % 3) << 3 | (slot & 7)) << to;
            i += 1;
        }
        let mut edges = 0;
        let mut i = 0;
        while i < table.edge_from.len() {
            let from = table.edge_from[i];
            let twist = table.edge_twist[i];
            let to = SLOT_SHIFTS[i];
            let slot = (self.edges >> from) & 31;
            edges |= ((((slot >> 4) + twist) % 2) << 4 | (slot & 15)) << to;
            i += 1;
        }
        State { corners, edges }
    }

    /// corners、edges の順に比べ、最初の不一致で終える。正準なので、ワードが等しければ状態も等しい。
    pub fn is_solved(self) -> bool {
        self.corners == State::SOLVED.corners && self.edges == State::SOLVED.edges
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moves::{MOVE_COUNT, inverse_of, move_of};
    use crate::vectors::{IDENTITIES, ROTATIONS, ids};

    fn apply_all(start: State, moves: &[u8]) -> State {
        moves.iter().fold(start, |state, &mv| state.apply_move(mv))
    }

    /// 先頭から `count` 個のスロットを、番号（下位 `number_bits` ビット）と向きに分ける。
    fn slots(word: u64, count: u32, number_bits: u32) -> Vec<(u64, u64)> {
        (0..count)
            .map(|position| (word >> (5 * position)) & 31)
            .map(|slot| (slot & ((1 << number_bits) - 1), slot >> number_bits))
            .collect()
    }

    /// 置換の偶奇。番号の大小が逆転した組の数で求める。
    fn is_odd(numbers: &[u64]) -> bool {
        let inversions = (0..numbers.len())
            .flat_map(|j| (0..j).map(move |i| (i, j)))
            .filter(|&(i, j)| numbers[i] > numbers[j])
            .count();
        inversions % 2 == 1
    }

    #[test]
    fn state_is_sixteen_bytes() {
        assert_eq!(size_of::<State>(), 16);
    }

    #[test]
    fn words_match_the_vectors() {
        for vector in &ROTATIONS {
            let state = apply_all(State::SOLVED, &ids(vector.scramble));
            assert_eq!(
                (state.corners, state.edges),
                (vector.corners, vector.edges),
                "「{}」",
                vector.scramble
            );
        }
    }

    #[test]
    fn identities_return_to_solved() {
        for (scramble, iterations) in IDENTITIES {
            let moves = ids(scramble).repeat(iterations);
            let state = apply_all(State::SOLVED, &moves);
            assert!(state.is_solved(), "「{scramble}」× {iterations}");
        }
        for mv in 0..MOVE_COUNT {
            let state = apply_all(State::SOLVED, &[mv, inverse_of(mv)]);
            assert!(state.is_solved(), "Move {mv} と逆手");
        }
    }

    #[test]
    fn half_and_reverse_turns_repeat_the_quarter_turn() {
        // 完成状態だけでなく、向きと番号が混ざった状態からも比べる。
        let start = apply_all(State::SOLVED, &ids("R U2 F' L D2 B"));
        for face in 0..6 {
            let quarter = move_of(face, 1);
            for turn in 2..=3 {
                assert_eq!(
                    start.apply_move(move_of(face, turn)),
                    apply_all(start, &vec![quarter; usize::from(turn)]),
                    "面 {face}、回転量 {turn}"
                );
            }
        }
    }

    #[test]
    fn every_state_is_canonical_and_reachable() {
        // 18 手がすべて現れ、周期ごとに並びが変わる列。途中のすべての状態を確かめる。
        let moves: Vec<u8> = (0..360).map(|i| ((7 * i + i / 18) % 18) as u8).collect();
        assert!((0..MOVE_COUNT).all(|mv| moves.contains(&mv)));
        let mut state = State::SOLVED;
        for (i, &mv) in moves.iter().enumerate() {
            state = state.apply_move(mv);
            assert_eq!(state.corners >> 40, 0, "{i} 手目: corners の未使用ビット");
            assert_eq!(state.edges >> 60, 0, "{i} 手目: edges の未使用ビット");

            let (cp, co): (Vec<_>, Vec<_>) = slots(state.corners, 8, 3).into_iter().unzip();
            let (ep, eo): (Vec<_>, Vec<_>) = slots(state.edges, 12, 4).into_iter().unzip();
            assert!((0..8).all(|cubie| cp.contains(&cubie)), "{i} 手目: cp");
            assert!((0..12).all(|cubie| ep.contains(&cubie)), "{i} 手目: ep");
            assert!(co.iter().all(|&twist| twist < 3), "{i} 手目: co に 3");
            assert_eq!(co.iter().sum::<u64>() % 3, 0, "{i} 手目: co の総和");
            assert_eq!(eo.iter().sum::<u64>() % 2, 0, "{i} 手目: eo の総和");
            assert_eq!(is_odd(&cp), is_odd(&ep), "{i} 手目: 置換の偶奇");
        }
    }

    #[test]
    fn a_single_different_bit_is_not_solved() {
        // 探索の入力では、片方のワードだけが違う葉を通るとは限らないので、直接確かめる。
        let State { corners, edges } = State::SOLVED;
        assert!(State::SOLVED.is_solved());
        for bit in 0..40 {
            let corners = corners ^ (1 << bit);
            assert!(!State { corners, edges }.is_solved(), "corners の {bit}");
        }
        for bit in 0..60 {
            let edges = edges ^ (1 << bit);
            assert!(!State { corners, edges }.is_solved(), "edges の {bit}");
        }
    }
}
