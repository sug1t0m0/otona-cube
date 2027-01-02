//! フェイスレット文字列との相互の変換と、正当性検証（ARCHITECTURE.md 3.7、4.3、4.4）。

use super::State;
use super::tables::SLOT_SHIFTS;
use crate::moves::{B, D, F, FACE_COUNT, L, R, U};

/// 面の文字。面の番号順に並べる。
const FACE_NAMES: [char; FACE_COUNT as usize] = ['U', 'R', 'F', 'D', 'L', 'B'];

/// 1 面のマスの数。
const FACELETS_PER_FACE: usize = 9;

/// センターの、面の中の番号。
const CENTER: usize = 5;

/// フェイスレット文字列の長さ。
const FACELET_COUNT: usize = FACE_COUNT as usize * FACELETS_PER_FACE;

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

/// フェイスレット文字列のバイト列。面の文字は 1 バイトなので、1 バイトが 1 マスに当たる。
type Colors = [u8; FACELET_COUNT];

// ここから `State::from_facelets` までは、反復子をつなげず、固定長の配列とループで書く。反復子の型ごとに
// 作られる関数が Wasm のバイナリに増えると、V8 がインライン化に使う予算が減り、`step5` の探索が遅くなる。

/// 1 つの位置から読み取ったパーツ。
#[derive(Clone, Copy)]
struct Cubie {
    number: usize,
    orientation: usize,
}

/// マスに見える色が、面 `color` の色かどうか。面の文字でないバイトは、どの面の色でもない。
fn shows(colors: &Colors, (face, facelet): Facelet, color: u8) -> bool {
    let index = FACELETS_PER_FACE * usize::from(face) + (facelet - 1);
    char::from(colors[index]) == FACE_NAMES[usize::from(color)]
}

/// `place` のマスに見える色がすべて合う、パーツと向きを探す。どのパーツにも当たらなければ、`None` を返す。
fn cubie_at<const N: usize>(
    colors: &Colors,
    place: &[Facelet; N],
    places: &[[Facelet; N]],
) -> Option<Cubie> {
    for (number, names) in places.iter().enumerate() {
        for orientation in 0..N {
            let mut matches = true;
            for n in 0..N {
                let (color, _) = names[n];
                matches &= shows(colors, place[(n + orientation) % N], color);
            }
            if matches {
                return Some(Cubie {
                    number,
                    orientation,
                });
            }
        }
    }
    None
}

/// `paint` の逆。位置の順に、パーツと向きを読み取る。どれかの位置で読み取れなければ、`None` を返す。
fn read_cubies<const N: usize, const COUNT: usize>(
    colors: &Colors,
    places: &[[Facelet; N]; COUNT],
) -> Option<[Cubie; COUNT]> {
    let mut cubies = [Cubie {
        number: 0,
        orientation: 0,
    }; COUNT];
    for (position, place) in places.iter().enumerate() {
        cubies[position] = cubie_at(colors, place, places)?;
    }
    Some(cubies)
}

/// すべての番号が 1 回ずつ現れるかどうか。番号は、`cubies` の長さより小さい。
fn is_permutation(cubies: &[Cubie]) -> bool {
    let mut seen = 0_u32;
    for cubie in cubies {
        seen |= 1 << cubie.number;
    }
    seen == (1 << cubies.len()) - 1
}

fn orientation_sum(cubies: &[Cubie]) -> usize {
    let mut sum = 0;
    for cubie in cubies {
        sum += cubie.orientation;
    }
    sum
}

/// 置換の偶奇。番号の大小が、位置の順と逆になっている組の数で求める。
fn is_odd(cubies: &[Cubie]) -> bool {
    let mut odd = false;
    for j in 0..cubies.len() {
        for i in 0..j {
            odd ^= cubies[i].number > cubies[j].number;
        }
    }
    odd
}

/// 位置の順に、番号と向きをスロットに詰める。`number_bits` の意味は、`paint` と同じである。
fn word_of(cubies: &[Cubie], number_bits: u32) -> u64 {
    let mut word = 0;
    for (position, cubie) in cubies.iter().enumerate() {
        let slot = cubie.orientation << number_bits | cubie.number;
        word |= (slot as u64) << SLOT_SHIFTS[position];
    }
    word
}

impl State {
    /// `to_facelets` の逆。どの文字列も受け付け、完成状態から回転で到達できない入力には `None` を返す。
    pub fn from_facelets(facelets: &str) -> Option<State> {
        // 形式のうち、ここで確かめるのは長さだけである。面の文字でない文字は、どのマスにあっても、
        // 下のセンターかパーツの照合で外れる。
        let colors: &Colors = facelets.as_bytes().try_into().ok()?;
        let corners = read_cubies(colors, &CORNER_PLACES)?;
        let edges = read_cubies(colors, &EDGE_PLACES)?;
        for face in 0..FACE_COUNT {
            if !shows(colors, (face, CENTER), face) {
                return None;
            }
        }
        // 正当性条件の 1 から 5 を順に確かめる。
        let is_valid = is_permutation(&corners)
            && is_permutation(&edges)
            && orientation_sum(&corners).is_multiple_of(3)
            && orientation_sum(&edges).is_multiple_of(2)
            && is_odd(&corners) == is_odd(&edges);
        is_valid.then(|| State {
            corners: word_of(&corners, 3),
            edges: word_of(&edges, 4),
        })
    }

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
    use crate::vectors::{BENCH_SEED, INVALID_STATES, ROTATIONS, generate_moves, ids};

    /// 番号と向きが混ざった、到達できる状態。
    fn scrambled() -> State {
        ids("R U2 F' L D2 B")
            .iter()
            .fold(State::SOLVED, |state, &mv| state.apply_move(mv))
    }

    fn slot_of(word: u64, position: usize) -> u64 {
        (word >> SLOT_SHIFTS[position]) & 31
    }

    fn with_slot(word: u64, position: usize, slot: u64) -> u64 {
        word - (slot_of(word, position) << SLOT_SHIFTS[position]) + (slot << SLOT_SHIFTS[position])
    }

    /// `count` 個の位置のうちの 2 か所の値を、入れ替えたワード。
    fn swapped_words(word: u64, count: usize) -> Vec<u64> {
        (0..count)
            .flat_map(|j| (0..j).map(move |i| (i, j)))
            .map(|(i, j)| with_slot(with_slot(word, i, slot_of(word, j)), j, slot_of(word, i)))
            .collect()
    }

    /// `count` 個の位置のうちの 1 か所を、ほかのパーツか、ほかの向きに変えたワード。
    fn replaced_words(word: u64, count: usize, number_bits: u32, turns: u64) -> Vec<u64> {
        (0..count)
            .flat_map(|position| {
                (0..count as u64)
                    .flat_map(move |number| {
                        (0..turns).map(move |orientation| orientation << number_bits | number)
                    })
                    .map(move |slot| with_slot(word, position, slot))
            })
            .filter(|&changed| changed != word)
            .collect()
    }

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
    fn parsed_states_match_the_vectors() {
        for vector in &ROTATIONS {
            let (corners, edges) = (vector.corners, vector.edges);
            assert_eq!(
                State::from_facelets(vector.facelets),
                Some(State { corners, edges }),
                "「{}」",
                vector.scramble
            );
        }
    }

    #[test]
    fn parsing_reverses_the_conversion() {
        // 途中のすべての状態を確かめる。
        let mut state = State::SOLVED;
        for (i, &mv) in generate_moves(BENCH_SEED, 2_000).iter().enumerate() {
            state = state.apply_move(mv);
            let facelets = state.to_facelets();
            assert_eq!(
                State::from_facelets(&facelets),
                Some(state),
                "{i} 手目: {facelets}"
            );
        }
    }

    #[test]
    fn invalid_vectors_are_rejected() {
        for (description, facelets) in INVALID_STATES {
            assert_eq!(State::from_facelets(facelets), None, "{description}");
        }
    }

    #[test]
    fn a_change_in_one_kind_of_cubies_is_rejected() {
        // ベクタが変えるのは、決まった 1 か所だけである。ここでは、すべての位置で変える。
        let State { corners, edges } = scrambled();
        let assert_rejected = |state: State| {
            let facelets = state.to_facelets();
            assert_eq!(State::from_facelets(&facelets), None, "{facelets}");
        };

        let replaced = replaced_words(corners, 8, 3, 3);
        assert_eq!(replaced.len(), 8 * 23);
        for corners in [replaced, swapped_words(corners, 8)].concat() {
            assert_rejected(State { corners, edges });
        }

        let replaced = replaced_words(edges, 12, 4, 2);
        assert_eq!(replaced.len(), 12 * 23);
        for edges in [replaced, swapped_words(edges, 12)].concat() {
            assert_rejected(State { corners, edges });
        }
    }

    #[test]
    fn a_wrong_sticker_is_rejected_at_every_place() {
        let facelets = scrambled().to_facelets();
        for index in 0..facelets.len() {
            let (before, rest) = facelets.split_at(index);
            let (original, after) = rest.split_at(1);
            for wrong in ["U", "R", "F", "D", "L", "B", "u", "X", "5", " ", "\0"] {
                if wrong != original {
                    let changed = format!("{before}{wrong}{after}");
                    assert_eq!(State::from_facelets(&changed), None, "{changed:?}");
                }
            }
        }
    }

    #[test]
    fn malformed_strings_are_rejected() {
        let solved = ROTATIONS[0].facelets;
        let malformed = [
            String::new(),
            solved[1..].to_string(),
            solved[..53].to_string(),
            format!("{solved}B"),
            format!("{solved}\n"),
            format!(" {solved}"),
            solved.repeat(2),
            solved.to_lowercase(),
            // 54 文字だが、54 バイトではない。
            "あ".repeat(54),
            solved.replace('U', "Ｕ"),
            // 文字コードの下位 8 bit が、U と同じ文字。
            solved.replace('U', "\u{155}"),
            solved.replacen('B', "é", 1),
            // 54 バイトだが、54 文字ではない。
            "é".repeat(27),
            "あ".repeat(18),
            format!("{}é", &solved[..52]),
            format!("🧊{}", &solved[4..]),
        ];
        for facelets in &malformed {
            assert_eq!(State::from_facelets(facelets), None, "{facelets:?}");
        }
        // マルチバイト文字が、どの 2 マスにまたがっても、パニックしない。
        for index in 0..=solved.len() - 2 {
            let changed = format!("{}é{}", &solved[..index], &solved[index + 2..]);
            assert_eq!(changed.len(), solved.len());
            assert_eq!(State::from_facelets(&changed), None, "{changed:?}");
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
