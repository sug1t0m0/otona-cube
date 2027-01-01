//! フェイスレット文字列への変換（ARCHITECTURE.md 4.3、4.4）。

use super::State;
use super::tables::SLOT_SHIFTS;
use crate::moves::{B, D, F, FACE_COUNT, L, R, U};

/// 面の文字。面の番号順に並べる。
const FACE_NAMES: [char; FACE_COUNT as usize] = ['U', 'R', 'F', 'D', 'L', 'B'];

/// 1 面のマスの数。
const FACELETS_PER_FACE: usize = 9;

/// マス。面の番号と、面の中の番号（1..9）で表す。
type Facelet = (u8, usize);

/// コーナーの番号順。1 つの位置を作るマスの並び順が、向きの番号になる。
/// 面の文字をつなぐと、パーツの名前になる。
const CORNER_PLACES: [[Facelet; 3]; 8] = [
    [(U, 9), (R, 1), (F, 3)],
    [(U, 7), (F, 1), (L, 3)],
    [(U, 1), (L, 1), (B, 3)],
    [(U, 3), (B, 1), (R, 3)],
    [(D, 3), (F, 9), (R, 7)],
    [(D, 1), (L, 9), (F, 7)],
    [(D, 7), (B, 9), (L, 7)],
    [(D, 9), (R, 9), (B, 7)],
];

/// エッジの番号順。
const EDGE_PLACES: [[Facelet; 2]; 12] = [
    [(U, 6), (R, 2)],
    [(U, 8), (F, 2)],
    [(U, 4), (L, 2)],
    [(U, 2), (B, 2)],
    [(D, 6), (R, 8)],
    [(D, 2), (F, 8)],
    [(D, 4), (L, 8)],
    [(D, 8), (B, 8)],
    [(F, 6), (R, 4)],
    [(F, 4), (L, 6)],
    [(B, 6), (L, 4)],
    [(B, 4), (R, 6)],
];

/// 1 つのワードのスロットを `apply_table` と同じ式で読み、見える色を書き込む。
/// スロットの下位 `number_bits` ビットが番号、その上が向きである。
fn paint<const N: usize>(
    colors: &mut [char],
    places: &[[Facelet; N]],
    word: u64,
    number_bits: u32,
) {
    for (place, shift) in places.iter().zip(SLOT_SHIFTS) {
        let slot = (word >> shift) & 31;
        let number = (slot & ((1 << number_bits) - 1)) as usize;
        let orientation = (slot >> number_bits) as usize;
        // 向き o のパーツの n 番目の色は、その位置の (n + o) 番目のマスに見える。
        for (n, &(color, _)) in places[number].iter().enumerate() {
            let (face, facelet) = place[(n + orientation) % N];
            let index = FACELETS_PER_FACE * usize::from(face) + (facelet - 1);
            colors[index] = FACE_NAMES[usize::from(color)];
        }
    }
}

impl State {
    /// 54 文字のフェイスレット文字列を返す。正準な状態だけを受け付ける。
    pub fn to_facelets(self) -> String {
        // すべてのマスをその面の色で埋める。センターは、そのまま残る。
        let mut colors = FACE_NAMES.map(|name| [name; FACELETS_PER_FACE]);
        let colors = colors.as_flattened_mut();
        paint(colors, &CORNER_PLACES, self.corners, 3);
        paint(colors, &EDGE_PLACES, self.edges, 4);
        colors.iter().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vectors::{ROTATIONS, ids};

    #[test]
    fn strings_match_the_vectors() {
        for vector in &ROTATIONS {
            let state = ids(vector.scramble)
                .iter()
                .fold(State::SOLVED, |state, &mv| state.apply_move(mv));
            assert_eq!(
                state.to_facelets(),
                vector.facelets,
                "「{}」",
                vector.scramble
            );
        }
    }

    #[test]
    fn every_sticker_belongs_to_exactly_one_place() {
        // 位置の表の書き誤りを、期待値とは別に確かめる。残る 6 枚はセンターである。
        let mut facelets: Vec<Facelet> = CORNER_PLACES
            .as_flattened()
            .iter()
            .chain(EDGE_PLACES.as_flattened())
            .copied()
            .chain((0..FACE_COUNT).map(|face| (face, 5)))
            .collect();
        facelets.sort_unstable();
        let all: Vec<Facelet> = (0..FACE_COUNT)
            .flat_map(|face| (1..=FACELETS_PER_FACE).map(move |number| (face, number)))
            .collect();
        assert_eq!(facelets, all);
    }
}
