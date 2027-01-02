//! 遷移表と下界表（ARCHITECTURE.md 3.7）。
//!
//! 下界表の幅優先探索は、大きい範囲を半分ずつに分け、自分を呼び直して進める。Wasm の実行エンジンには、
//! 関数の呼び出しを単位に最適化するものがある。1 回だけ呼ばれる大きいループにすると、最適化される前の
//! コードのまま、最後まで実行されてしまう。

use super::coordinates::{
    CORNERS_COUNT, Cubies, FLIP_COUNT, Phase1, Phase2, SLICE_COUNT, SLICE_EDGES_COUNT, TWIST_COUNT,
    UD_EDGES_COUNT, orientations_of, permutation_of, rank_orientations, rank_permutation,
    rank_slice, slice_edges_of, slice_of, ud_edges_of,
};
use crate::engine::State;
use crate::moves::{B, D, F, L, R, U, move_of};
use std::ops::Range;

/// フェーズ 1 の Move。18 種のすべてを、ID の順に並べる。表の列の番号は、ID と等しい。
const PHASE1_MOVES: [u8; 18] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

/// フェーズ 2 の Move。表の列は、この並びの番号で引く。
pub const PHASE2_MOVES: [u8; 10] = [
    move_of(U, 1),
    move_of(U, 2),
    move_of(U, 3),
    move_of(R, 2),
    move_of(F, 2),
    move_of(D, 1),
    move_of(D, 2),
    move_of(D, 3),
    move_of(L, 2),
    move_of(B, 2),
];

/// 遷移表。行は座標、列は Move で、値は Move を適用した後の座標である。
type Transitions<const M: usize> = Vec<[u16; M]>;

/// 下界表。2 つの座標の組を、完成状態の値にそろえるのに要る、最小の手数を持つ。
/// 組 (a, b) の添字は、`a * b の値の数 + b` である。
type Distances = Vec<u8>;

/// 入力によらない、すべての表。
pub struct Tables {
    twist: Transitions<18>,
    flip: Transitions<18>,
    slice: Transitions<18>,
    corners: Transitions<10>,
    ud_edges: Transitions<10>,
    slice_edges: Transitions<10>,
    twist_slice: Distances,
    flip_slice: Distances,
    corners_slice: Distances,
    ud_edges_slice: Distances,
}

impl Tables {
    pub fn generate() -> Tables {
        // 1 手を完成状態に適用すると、移動元の位置と、移動で加わる向きが、そのまま並ぶ。
        let effects = PHASE1_MOVES.map(|mv| Cubies::of(State::SOLVED.apply_move(mv)));
        let (cp, co) = (effects.map(|mv| mv.cp), effects.map(|mv| mv.co));
        let (ep, eo) = (effects.map(|mv| mv.ep), effects.map(|mv| mv.eo));
        let twist = (0..TWIST_COUNT)
            .map(|rank| orientation_row(rank, 3, &cp, &co))
            .collect();
        let flip = (0..FLIP_COUNT)
            .map(|rank| orientation_row(rank, 2, &ep, &eo))
            .collect();
        let slice = (0..SLICE_COUNT).map(|rank| slice_row(rank, &ep)).collect();

        // フェーズ 2 の Move は、位置 0..7 のエッジと、位置 8..11 のエッジを、混ぜない。
        let cp = PHASE2_MOVES.map(|mv| cp[usize::from(mv)]);
        let ud_ep = PHASE2_MOVES.map(|mv| ud_edges_of(&ep[usize::from(mv)]));
        let slice_ep = PHASE2_MOVES.map(|mv| slice_edges_of(&ep[usize::from(mv)]));
        let corners = (0..CORNERS_COUNT)
            .map(|rank| permutation_row(rank, &cp))
            .collect();
        let ud_edges = (0..UD_EDGES_COUNT)
            .map(|rank| permutation_row(rank, &ud_ep))
            .collect();
        let slice_edges = (0..SLICE_EDGES_COUNT)
            .map(|rank| permutation_row(rank, &slice_ep))
            .collect();

        Tables {
            twist_slice: distances::<18, SLICE_COUNT>(&twist, &slice),
            flip_slice: distances::<18, SLICE_COUNT>(&flip, &slice),
            corners_slice: distances::<10, SLICE_EDGES_COUNT>(&corners, &slice_edges),
            ud_edges_slice: distances::<10, SLICE_EDGES_COUNT>(&ud_edges, &slice_edges),
            twist,
            flip,
            slice,
            corners,
            ud_edges,
            slice_edges,
        }
    }

    /// フェーズ 1 の 1 手を適用する。
    pub fn apply1(&self, at: Phase1, mv: u8) -> Phase1 {
        let column = usize::from(mv);
        Phase1 {
            twist: self.twist[usize::from(at.twist)][column],
            flip: self.flip[usize::from(at.flip)][column],
            slice: self.slice[usize::from(at.slice)][column],
        }
    }

    /// フェーズ 1 を終えるのに要る手数の下界。終えているときだけ 0 になる。
    pub fn lower_bound1(&self, at: Phase1) -> usize {
        let slice = usize::from(at.slice);
        let by_twist = self.twist_slice[usize::from(at.twist) * SLICE_COUNT + slice];
        let by_flip = self.flip_slice[usize::from(at.flip) * SLICE_COUNT + slice];
        usize::from(by_twist.max(by_flip))
    }

    /// フェーズ 2 の 1 手を適用する。`column` は、`PHASE2_MOVES` の中の番号。
    pub fn apply2(&self, at: Phase2, column: usize) -> Phase2 {
        Phase2 {
            corners: self.corners[usize::from(at.corners)][column],
            ud_edges: self.ud_edges[usize::from(at.ud_edges)][column],
            slice_edges: self.slice_edges[usize::from(at.slice_edges)][column],
        }
    }

    /// フェーズ 2 を終えるのに要る手数の下界。完成状態のときだけ 0 になる。
    pub fn lower_bound2(&self, at: Phase2) -> usize {
        let slice = usize::from(at.slice_edges);
        let by_corners = self.corners_slice[usize::from(at.corners) * SLICE_EDGES_COUNT + slice];
        let by_edges = self.ud_edges_slice[usize::from(at.ud_edges) * SLICE_EDGES_COUNT + slice];
        usize::from(by_corners.max(by_edges))
    }
}

/// 向きの座標の 1 行。`from` は移動元の位置、`twist` は移動で加わる向きで、どちらも Move ごとに持つ。
fn orientation_row<const N: usize, const M: usize>(
    rank: usize,
    base: u8,
    from: &[[u8; N]; M],
    twist: &[[u8; N]; M],
) -> [u16; M] {
    let orientations = orientations_of::<N>(rank, base);
    let mut row = [0; M];
    for m in 0..M {
        let mut moved = [0; N];
        for i in 0..N {
            moved[i] = (orientations[usize::from(from[m][i])] + twist[m][i]) % base;
        }
        row[m] = rank_orientations(&moved, base) as u16;
    }
    row
}

/// スライスの位置の座標の 1 行。
fn slice_row<const M: usize>(rank: usize, from: &[[u8; 12]; M]) -> [u16; M] {
    let edges = slice_of(rank);
    let mut row = [0; M];
    for m in 0..M {
        row[m] = rank_slice(&from[m].map(|i| edges[usize::from(i)])) as u16;
    }
    row
}

/// 置換の座標の 1 行。
fn permutation_row<const N: usize, const M: usize>(rank: usize, from: &[[u8; N]; M]) -> [u16; M] {
    let permutation = permutation_of::<N>(rank);
    let mut row = [0; M];
    for m in 0..M {
        row[m] = rank_permutation(&from[m].map(|i| permutation[usize::from(i)])) as u16;
    }
    row
}

/// まだ見つけていない状態の距離。
const UNREACHED: u8 = u8::MAX;

/// 1 回の呼び出しで進める状態の数の上限。これより大きい範囲は、半分に分ける。
const CHUNK: usize = 4_096;

/// 2 つの座標の組を状態とする、完成状態からの幅優先探索。
struct Bfs<'a, const M: usize, const WIDTH: usize> {
    rows: &'a Transitions<M>,
    columns: &'a Transitions<M>,
    distances: Distances,
    /// 見つけた状態を、見つけた順に並べる。有効なのは、先頭の `found` 個である。
    queue: Vec<u32>,
    found: usize,
}

/// 2 つの座標の組の、下界表を作る。`WIDTH` は、`columns` の座標の値の数。
fn distances<const M: usize, const WIDTH: usize>(
    rows: &Transitions<M>,
    columns: &Transitions<M>,
) -> Distances {
    let count = rows.len() * WIDTH;
    let mut bfs = Bfs::<M, WIDTH> {
        rows,
        columns,
        distances: vec![UNREACHED; count],
        // 積む場所は、状態が残っていないときも読み書きするので、1 つ余分に持つ。
        queue: vec![0; count + 1],
        found: 1,
    };
    bfs.distances[0] = 0;

    // 距離が `depth` の状態は、キューの `head..bfs.found` に並んでいる。
    let mut depth = 0;
    let mut head = 0;
    while count - bfs.found > bfs.found - head {
        let end = bfs.found;
        bfs.expand(head..end, depth + 1);
        head = end;
        depth += 1;
    }
    // 残りが、最後に見つけた層より少なくなったら、残りの側から隣を調べるほうが速い。
    while bfs.found < count {
        bfs.fill(0..rows.len(), depth);
        depth += 1;
    }
    bfs.distances
}

impl<const M: usize, const WIDTH: usize> Bfs<'_, M, WIDTH> {
    /// キューの `range` にある状態から 1 手で移れる、新しい状態を、距離 `next` でキューに積む。
    fn expand(&mut self, range: Range<usize>, next: u8) {
        if range.len() > CHUNK {
            let middle = range.start + range.len() / 2;
            self.expand(range.start..middle, next);
            self.expand(middle..range.end, next);
            return;
        }
        let distances = self.distances.as_mut_slice();
        let queue = self.queue.as_mut_slice();
        let mut found = self.found;
        for head in range {
            let index = queue[head] as usize;
            let (row, column) = (&self.rows[index / WIDTH], &self.columns[index % WIDTH]);
            for m in 0..M {
                let to = usize::from(row[m]) * WIDTH + usize::from(column[m]);
                // 分岐の予測が外れやすいので、いつも積み、新しい状態のときだけ数を進める。
                queue[found] = to as u32;
                found += usize::from(distances[to] == UNREACHED);
                distances[to] = distances[to].min(next);
            }
        }
        self.found = found;
    }

    /// 行の範囲 `rows` に残っている状態のうち、距離 `depth` の状態と 1 手で移れるものの距離を、
    /// `depth + 1` に決める。逆手も同じ Move の集合に入っているので、移る向きはどちらでもよい。
    fn fill(&mut self, rows: Range<usize>, depth: u8) {
        if rows.len() * WIDTH > CHUNK {
            let middle = rows.start + rows.len() / 2;
            self.fill(rows.start..middle, depth);
            self.fill(middle..rows.end, depth);
            return;
        }
        let distances = self.distances.as_mut_slice();
        for row in rows {
            for column in 0..WIDTH {
                let index = row * WIDTH + column;
                if distances[index] != UNREACHED {
                    continue;
                }
                for m in 0..M {
                    let to_row = usize::from(self.rows[row][m]);
                    let to_column = usize::from(self.columns[column][m]);
                    if distances[to_row * WIDTH + to_column] == depth {
                        distances[index] = depth + 1;
                        self.found += 1;
                        break;
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::tables;
    use super::*;
    use crate::moves::MOVE_COUNT;
    use crate::vectors::{BENCH_SEED, generate_moves};

    #[test]
    fn phase1_transitions_follow_the_engine() {
        assert_eq!(PHASE1_MOVES.to_vec(), (0..MOVE_COUNT).collect::<Vec<_>>());
        let mut state = State::SOLVED;
        for next in generate_moves(BENCH_SEED, 2_000) {
            let at = Phase1::of(&Cubies::of(state));
            for mv in PHASE1_MOVES {
                let moved = Phase1::of(&Cubies::of(state.apply_move(mv)));
                assert_eq!(tables().apply1(at, mv), moved, "{state:?} に Move {mv}");
            }
            state = state.apply_move(next);
        }
    }

    #[test]
    fn phase2_transitions_follow_the_engine() {
        let mut state = State::SOLVED;
        for next in generate_moves(BENCH_SEED, 2_000) {
            let at = Phase2::of(&Cubies::of(state));
            for (column, mv) in PHASE2_MOVES.into_iter().enumerate() {
                let moved = Phase2::of(&Cubies::of(state.apply_move(mv)));
                assert_eq!(tables().apply2(at, column), moved, "{state:?} に Move {mv}");
            }
            // フェーズ 2 の Move だけで進め、G1 の中にとどまる。
            state = state.apply_move(PHASE2_MOVES[usize::from(next) % PHASE2_MOVES.len()]);
        }
    }

    /// 値が、目標までの最小の手数そのものであることを確かめる。目標だけが 0 で、ほかの状態では、
    /// 1 手で移れる状態の値の最小が、ちょうど 1 だけ小さい。埋まっていない要素があれば、成り立たない。
    fn assert_exact<const M: usize>(
        distances: &Distances,
        rows: &Transitions<M>,
        columns: &Transitions<M>,
    ) {
        let width = columns.len();
        assert_eq!(distances.len(), rows.len() * width);
        assert_eq!(distances[0], 0);
        for (index, &distance) in distances.iter().enumerate().skip(1) {
            let (row, column) = (&rows[index / width], &columns[index % width]);
            let mut nearest = UNREACHED;
            for (&to_row, &to_column) in row.iter().zip(column) {
                let to = usize::from(to_row) * width + usize::from(to_column);
                nearest = nearest.min(distances[to]);
            }
            assert!(
                distance > 0 && nearest == distance - 1,
                "{index}: {distance}"
            );
        }
    }

    #[test]
    fn phase1_lower_bounds_are_the_shortest_distances() {
        let tables = tables();
        assert_exact(&tables.twist_slice, &tables.twist, &tables.slice);
        assert_exact(&tables.flip_slice, &tables.flip, &tables.slice);
    }

    #[test]
    fn phase2_lower_bounds_are_the_shortest_distances() {
        let tables = tables();
        assert_exact(&tables.corners_slice, &tables.corners, &tables.slice_edges);
        assert_exact(
            &tables.ud_edges_slice,
            &tables.ud_edges,
            &tables.slice_edges,
        );
    }

    #[test]
    fn tables_fit_in_eight_mebibytes() {
        let tables = tables();
        let transitions = size_of_val(&tables.twist[..])
            + size_of_val(&tables.flip[..])
            + size_of_val(&tables.slice[..])
            + size_of_val(&tables.corners[..])
            + size_of_val(&tables.ud_edges[..])
            + size_of_val(&tables.slice_edges[..]);
        let distances = tables.twist_slice.len()
            + tables.flip_slice.len()
            + tables.corners_slice.len()
            + tables.ud_edges_slice.len();
        assert!(transitions + distances <= 8 * 1_024 * 1_024);
    }
}
