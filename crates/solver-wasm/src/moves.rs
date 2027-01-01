//! Move の数値 ID（ARCHITECTURE.md 4.1）。ほかのモジュールには依存しない。
//!
//! Move は面（0..5）と回転量（1 = 時計回り 90°、2 = 180°、3 = 反時計回り 90°）の組で、
//! ID は `3 * 面 + (回転量 - 1)`（0..17）である。

/// 面の番号。対面どうしは、番号の差が 3 になる。
pub const U: u8 = 0;
pub const R: u8 = 1;
pub const F: u8 = 2;
pub const D: u8 = 3;
pub const L: u8 = 4;
pub const B: u8 = 5;

/// 面の数。
pub const FACE_COUNT: u8 = 6;

/// Move の数。ID は 0 からこの数の手前まで。
pub const MOVE_COUNT: u8 = 18;

/// 面と回転量（1..3）から、Move の ID を求める。
pub const fn move_of(face: u8, turn: u8) -> u8 {
    3 * face + (turn - 1)
}

/// 回す面の番号。
pub const fn face_of(mv: u8) -> u8 {
    mv / 3
}

/// 回転量（1..3）。時計回り 90° を何回続けたものかを表す。
pub const fn turn_of(mv: u8) -> u8 {
    mv % 3 + 1
}

/// 逆手。180° の逆手は、同じ手になる。
pub const fn inverse_of(mv: u8) -> u8 {
    3 * (mv / 3) + (2 - mv % 3)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_follow_the_table() {
        // 面の番号順に、時計回り 90°、180°、反時計回り 90° が並ぶ。
        let ids: Vec<u8> = [U, R, F, D, L, B]
            .iter()
            .flat_map(|&face| [1, 2, 3].map(|turn| move_of(face, turn)))
            .collect();
        assert_eq!(ids, (0..MOVE_COUNT).collect::<Vec<_>>());
        assert_eq!(MOVE_COUNT, 3 * FACE_COUNT);
    }

    #[test]
    fn face_and_turn_restore_the_id() {
        for mv in 0..MOVE_COUNT {
            assert_eq!(move_of(face_of(mv), turn_of(mv)), mv);
        }
    }

    #[test]
    fn inverse_turns_the_same_face_back() {
        for mv in 0..MOVE_COUNT {
            let inverse = inverse_of(mv);
            assert_eq!(face_of(inverse), face_of(mv));
            assert_eq!((turn_of(inverse) + turn_of(mv)) % 4, 0);
            assert_eq!(inverse_of(inverse), mv);
        }
    }
}
