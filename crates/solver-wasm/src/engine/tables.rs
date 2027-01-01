//! 全 18 手の表（ARCHITECTURE.md 4.4）。コンパイル時に計算し、バイナリのデータとして持つ。

use crate::moves::{FACE_COUNT, MOVE_COUNT, face_of, turn_of};

/// 位置ごとの、スロットの先頭ビット。コーナーは、先頭の 8 個を使う。
pub(super) const SLOT_SHIFTS: [u64; 12] = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

/// 1 手の表。添字は、手を適用した後の位置。ビットパックはせず、配列のまま持つ。
#[derive(Clone, Copy)]
pub(super) struct MoveTable {
    /// 移動元の位置のスロットの先頭ビット。
    pub corner_from: [u64; 8],
    /// 移動で加わる向き（0..2）。
    pub corner_twist: [u64; 8],
    /// 移動元の位置のスロットの先頭ビット。
    pub edge_from: [u64; 12],
    /// 移動で加わる向き（0..1）。
    pub edge_twist: [u64; 12],
}

/// ビットパックする前の 1 手。`cp` と `ep` は移動元の位置、`co` と `eo` は移動で加わる向きを表す。
#[derive(Clone, Copy)]
struct CubieMove {
    cp: [u8; 8],
    co: [u8; 8],
    ep: [u8; 12],
    eo: [u8; 12],
}

/// 基本 6 手（時計回り 90°）。面の番号順（U、R、F、D、L、B）に並べる。
const CLOCKWISE_MOVES: [CubieMove; FACE_COUNT as usize] = [
    CubieMove {
        cp: [3, 0, 1, 2, 4, 5, 6, 7],
        co: [0, 0, 0, 0, 0, 0, 0, 0],
        ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    CubieMove {
        cp: [4, 1, 2, 0, 7, 5, 6, 3],
        co: [2, 0, 0, 1, 1, 0, 0, 2],
        ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    CubieMove {
        cp: [1, 5, 2, 3, 0, 4, 6, 7],
        co: [1, 2, 0, 0, 2, 1, 0, 0],
        ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
        eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
    },
    CubieMove {
        cp: [0, 1, 2, 3, 5, 6, 7, 4],
        co: [0, 0, 0, 0, 0, 0, 0, 0],
        ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    CubieMove {
        cp: [0, 2, 6, 3, 4, 1, 5, 7],
        co: [0, 1, 2, 0, 0, 2, 1, 0],
        ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    CubieMove {
        cp: [0, 1, 3, 7, 4, 5, 2, 6],
        co: [0, 0, 1, 2, 0, 0, 2, 1],
        ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
        eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
    },
];

/// `first` に続けて `second` を行う 1 手を、配列のまま合成する。
const fn compose(first: &CubieMove, second: &CubieMove) -> CubieMove {
    let mut both = *second;
    let mut i = 0;
    while i < both.cp.len() {
        let from = second.cp[i] as usize;
        both.cp[i] = first.cp[from];
        both.co[i] = (first.co[from] + second.co[i]) % 3;
        i += 1;
    }
    let mut i = 0;
    while i < both.ep.len() {
        let from = second.ep[i] as usize;
        both.ep[i] = first.ep[from];
        both.eo[i] = (first.eo[from] + second.eo[i]) % 2;
        i += 1;
    }
    both
}

/// 時計回り 90° に、同じ 90° を残りの回数だけ合成し、ワードと一緒に計算できる形にそろえる。
const fn table_of(mv: u8) -> MoveTable {
    let quarter = &CLOCKWISE_MOVES[face_of(mv) as usize];
    let mut total = *quarter;
    let mut turn = 1;
    while turn < turn_of(mv) {
        total = compose(&total, quarter);
        turn += 1;
    }
    let mut table = MoveTable {
        corner_from: [0; 8],
        corner_twist: [0; 8],
        edge_from: [0; 12],
        edge_twist: [0; 12],
    };
    let mut i = 0;
    while i < total.cp.len() {
        table.corner_from[i] = SLOT_SHIFTS[total.cp[i] as usize];
        table.corner_twist[i] = total.co[i] as u64;
        i += 1;
    }
    let mut i = 0;
    while i < total.ep.len() {
        table.edge_from[i] = SLOT_SHIFTS[total.ep[i] as usize];
        table.edge_twist[i] = total.eo[i] as u64;
        i += 1;
    }
    table
}

const fn all_tables() -> [MoveTable; MOVE_COUNT as usize] {
    let mut tables = [table_of(0); MOVE_COUNT as usize];
    let mut mv = 1;
    while mv < MOVE_COUNT {
        tables[mv as usize] = table_of(mv);
        mv += 1;
    }
    tables
}

/// Move ID 順の表。
pub(super) static MOVE_TABLES: [MoveTable; MOVE_COUNT as usize] = all_tables();

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tables_keep_four_unpacked_arrays_per_move() {
        // 18 手 × 40 要素 × 8 バイト。
        assert_eq!(size_of_val(&MOVE_TABLES), 5_760);
    }
}
