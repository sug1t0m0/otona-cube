//! 状態の座標（ARCHITECTURE.md 3.7）。パーツの並びと、整数の間の変換を行う。
//!
//! どの座標も、完成状態の値が 0 になるように番号を付ける。

use crate::engine::State;

/// フェーズ 1 の座標の、値の数。
pub const TWIST_COUNT: usize = 2_187;
pub const FLIP_COUNT: usize = 2_048;
pub const SLICE_COUNT: usize = 495;

/// フェーズ 2 の座標の、値の数。
pub const CORNERS_COUNT: usize = 40_320;
pub const UD_EDGES_COUNT: usize = 40_320;
pub const SLICE_EDGES_COUNT: usize = 24;

/// スライスのエッジの、最初の番号。スライスの位置も、この番号から始まる。
pub const SLICE_START: u8 = 8;

/// パーツの並び（ARCHITECTURE.md 4.4）。添字は位置、値はその位置にあるパーツの番号と向きである。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Cubies {
    pub cp: [u8; 8],
    pub co: [u8; 8],
    pub ep: [u8; 12],
    pub eo: [u8; 12],
}

impl Cubies {
    /// 2 つのワードの 5 bit のスロットを、番号と向きに分ける。
    pub fn of(state: State) -> Cubies {
        let mut cubies = Cubies {
            cp: [0; 8],
            co: [0; 8],
            ep: [0; 12],
            eo: [0; 12],
        };
        for i in 0..8 {
            let slot = (state.corners >> (5 * i)) as u8 & 31;
            cubies.cp[i] = slot & 7;
            cubies.co[i] = slot >> 3;
        }
        for i in 0..12 {
            let slot = (state.edges >> (5 * i)) as u8 & 31;
            cubies.ep[i] = slot & 15;
            cubies.eo[i] = slot >> 4;
        }
        cubies
    }
}

/// 向きの列を、`base` 進数として読む。総和が決まっているので、最後の 1 個は読まない。
pub fn rank_orientations<const N: usize>(orientations: &[u8; N], base: u8) -> usize {
    let mut rank = 0;
    for &orientation in &orientations[..N - 1] {
        rank = rank * usize::from(base) + usize::from(orientation);
    }
    rank
}

/// `rank_orientations` の逆。最後の 1 個は、総和が `base` の倍数になるように決める。
pub fn orientations_of<const N: usize>(rank: usize, base: u8) -> [u8; N] {
    let mut orientations = [0; N];
    let mut rest = rank;
    let mut sum = 0;
    for i in (0..N - 1).rev() {
        orientations[i] = (rest % usize::from(base)) as u8;
        rest /= usize::from(base);
        sum += orientations[i];
    }
    orientations[N - 1] = (base - sum % base) % base;
    orientations
}

/// n 個から k 個を選ぶ組み合わせの数。`BINOMIAL[n][k]`。
const BINOMIAL: [[usize; 5]; 12] = binomial();

const fn binomial() -> [[usize; 5]; 12] {
    let mut table = [[0; 5]; 12];
    let mut n = 0;
    while n < 12 {
        table[n][0] = 1;
        let mut k = 1;
        while k < 5 && n > 0 {
            table[n][k] = table[n - 1][k - 1] + table[n - 1][k];
            k += 1;
        }
        n += 1;
    }
    table
}

/// スライスのエッジ 4 個がある位置の組み合わせの番号。上の位置から数え、8〜11 にそろえば 0 になる。
pub fn rank_slice(ep: &[u8; 12]) -> usize {
    let mut rank = 0;
    let mut found = 0;
    for above in 0..12 {
        if ep[11 - above] >= SLICE_START {
            found += 1;
            rank += BINOMIAL[above][found];
        }
    }
    rank
}

/// `rank_slice` の逆。エッジの番号のうち、スライスのものかどうかだけに意味がある。
pub fn slice_of(rank: usize) -> [u8; 12] {
    let mut ep = [0; 12];
    let mut rest = rank;
    let mut left = 4;
    for above in (0..12).rev() {
        if left > 0 && rest >= BINOMIAL[above][left] {
            rest -= BINOMIAL[above][left];
            left -= 1;
            ep[11 - above] = SLICE_START;
        }
    }
    ep
}

/// 0 から N - 1 までの置換の、辞書順の番号。
pub fn rank_permutation<const N: usize>(permutation: &[u8; N]) -> usize {
    let mut rank = 0;
    let mut unused = (1_u32 << N) - 1;
    for (i, &value) in permutation.iter().enumerate() {
        // まだ使っていない、より小さい値の数。
        let smaller = (unused & ((1 << value) - 1)).count_ones();
        rank = rank * (N - i) + smaller as usize;
        unused &= !(1 << value);
    }
    rank
}

/// `rank_permutation` の逆。
pub fn permutation_of<const N: usize>(rank: usize) -> [u8; N] {
    let mut permutation = [0; N];
    let mut rest = rank;
    for i in (0..N).rev() {
        let digit = (rest % (N - i)) as u8;
        rest /= N - i;
        permutation[i] = digit;
        // 後ろにある値のうち、この値以上のものを 1 つずつずらす。
        for later in &mut permutation[i + 1..] {
            if *later >= digit {
                *later += 1;
            }
        }
    }
    permutation
}

/// フェーズ 1 の座標。3 つとも 0 であることが、部分群 G1 に入っていることと同じである。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Phase1 {
    pub twist: u16,
    pub flip: u16,
    pub slice: u16,
}

impl Phase1 {
    pub fn of(cubies: &Cubies) -> Phase1 {
        Phase1 {
            twist: rank_orientations(&cubies.co, 3) as u16,
            flip: rank_orientations(&cubies.eo, 2) as u16,
            slice: rank_slice(&cubies.ep) as u16,
        }
    }
}

/// フェーズ 2 の座標。G1 に入っている状態だけが持つ。3 つとも 0 であることが、完成状態であることと同じである。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Phase2 {
    pub corners: u16,
    pub ud_edges: u16,
    pub slice_edges: u16,
}

impl Phase2 {
    pub fn of(cubies: &Cubies) -> Phase2 {
        Phase2 {
            corners: rank_permutation(&cubies.cp) as u16,
            ud_edges: rank_permutation(&ud_edges_of(&cubies.ep)) as u16,
            slice_edges: rank_permutation(&slice_edges_of(&cubies.ep)) as u16,
        }
    }
}

/// 位置 0..7 のエッジ。G1 に入っていれば、0..7 の置換になる。
pub fn ud_edges_of(ep: &[u8; 12]) -> [u8; 8] {
    let mut edges = [0; 8];
    edges.copy_from_slice(&ep[..8]);
    edges
}

/// 位置 8..11 のエッジ。番号を 0 から付け直すので、G1 に入っていれば、0..3 の置換になる。
pub fn slice_edges_of(ep: &[u8; 12]) -> [u8; 4] {
    let mut edges = [0; 4];
    for (edge, &number) in edges.iter_mut().zip(&ep[8..]) {
        *edge = number - SLICE_START;
    }
    edges
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solved_is_the_goal_of_both_phases() {
        let solved = Cubies::of(State::SOLVED);
        assert_eq!(
            solved,
            Cubies {
                cp: [0, 1, 2, 3, 4, 5, 6, 7],
                co: [0; 8],
                ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
                eo: [0; 12],
            }
        );
        assert_eq!(
            Phase1::of(&solved),
            Phase1 {
                twist: 0,
                flip: 0,
                slice: 0
            }
        );
        assert_eq!(
            Phase2::of(&solved),
            Phase2 {
                corners: 0,
                ud_edges: 0,
                slice_edges: 0
            }
        );
    }

    // どの座標も、番号から並びを作って番号に戻すと、元の番号になる。番号が違えば、並びも違うことになる。

    #[test]
    fn orientations_are_numbered_without_gaps() {
        for rank in 0..TWIST_COUNT {
            let co = orientations_of::<8>(rank, 3);
            assert!(co.iter().all(|&twist| twist < 3));
            assert_eq!(co.iter().sum::<u8>() % 3, 0);
            assert_eq!(rank_orientations(&co, 3), rank);
        }
        for rank in 0..FLIP_COUNT {
            let eo = orientations_of::<12>(rank, 2);
            assert!(eo.iter().all(|&flip| flip < 2));
            assert_eq!(eo.iter().sum::<u8>() % 2, 0);
            assert_eq!(rank_orientations(&eo, 2), rank);
        }
        // 最後の 1 個は、残りで決まる。
        assert_eq!((TWIST_COUNT, FLIP_COUNT), (3_usize.pow(7), 2_usize.pow(11)));
    }

    #[test]
    fn slice_positions_are_numbered_without_gaps() {
        for rank in 0..SLICE_COUNT {
            let ep = slice_of(rank);
            assert_eq!(ep.iter().filter(|&&edge| edge >= SLICE_START).count(), 4);
            assert_eq!(rank_slice(&ep), rank);
        }
        // 12 個から 4 個を選ぶ。
        assert_eq!(SLICE_COUNT, 12 * 11 * 10 * 9 / (4 * 3 * 2));
    }

    #[test]
    fn permutations_are_numbered_without_gaps() {
        fn assert_ranks<const N: usize>(count: usize) {
            assert_eq!(count, (1..=N).product());
            for rank in 0..count {
                let permutation = permutation_of::<N>(rank);
                let mut sorted = permutation;
                sorted.sort();
                assert!(sorted.iter().enumerate().all(|(i, &n)| i == usize::from(n)));
                assert_eq!(rank_permutation(&permutation), rank);
            }
        }
        assert_ranks::<8>(CORNERS_COUNT);
        assert_ranks::<8>(UD_EDGES_COUNT);
        assert_ranks::<4>(SLICE_EDGES_COUNT);
    }
}
