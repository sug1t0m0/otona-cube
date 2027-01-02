//! 2 つのフェーズの探索（ARCHITECTURE.md 3.7）。どちらも、下界表で枝刈りする反復深化である。

use super::coordinates::{Cubies, Phase1, Phase2};
use super::tables::{PHASE2_MOVES, Tables};
use crate::engine::State;
use crate::moves::{MOVE_COUNT, face_of, move_of, turn_of};

/// 解の長さの上限。フェーズ 1 は 12 手以内、フェーズ 2 は 18 手以内に、必ず解がある。
const LONGEST: usize = 30;

/// 先に探す、短い解の手数の上限。
pub const TARGET_LENGTH: usize = 22;

/// 短い解を探すときに、訪問するノード数の上限。
const NODE_LIMIT: u64 = 500_000;

/// 直前の手がないことを表す。どの面の番号とも、対面の判定の値とも等しくならない。
const NO_FACE: u8 = u8::MAX;

/// 状態の解を求める。短い解が、ノード数の上限までに見つからなければ、手数の上限を `LONGEST` に広げる。
/// このときは、最初に見つかるフェーズ 1 の解に、フェーズ 2 の最短の解が必ず続く。
pub fn solve(tables: &Tables, start: State) -> Vec<u8> {
    Search::new(tables, start, TARGET_LENGTH, NODE_LIMIT)
        .run()
        .or_else(|| Search::new(tables, start, LONGEST, u64::MAX).run())
        .expect("到達できる状態には、30 手以下の解がある")
}

/// 1 回の探索の条件と作業領域。探索を始めた関数の外には出さない。
struct Search<'a> {
    tables: &'a Tables,
    start: State,
    max_length: usize,
    nodes_left: u64,
    path: Vec<u8>,
}

/// 同じ結果になる手順の重複を省く。直前と同じ面は回さず、対面どうしは、番号の小さい面を先に回す。
fn is_redundant(face: u8, last_face: u8) -> bool {
    face == last_face || face + 3 == last_face
}

impl Search<'_> {
    fn new(tables: &Tables, start: State, max_length: usize, node_limit: u64) -> Search<'_> {
        Search {
            tables,
            start,
            max_length,
            nodes_left: node_limit,
            path: Vec::with_capacity(LONGEST),
        }
    }

    /// 最初に見つかった、`max_length` 手以下の解を返す。
    fn run(&mut self) -> Option<Vec<u8>> {
        let at = Phase1::of(&Cubies::of(self.start));
        for bound in self.tables.lower_bound1(at)..=self.max_length {
            if self.phase1(at, bound, NO_FACE) {
                return Some(joined(&self.path));
            }
        }
        None
    }

    /// ノードを 1 つ数える。上限に達していたら false を返す。
    fn visit(&mut self) -> bool {
        let has_nodes = self.nodes_left > 0;
        self.nodes_left -= u64::from(has_nodes);
        has_nodes
    }

    fn phase1(&mut self, at: Phase1, remaining: usize, last_face: u8) -> bool {
        if !self.visit() {
            return false;
        }
        if remaining == 0 {
            return self.start_phase2();
        }
        for mv in 0..MOVE_COUNT {
            let face = face_of(mv);
            if is_redundant(face, last_face) {
                continue;
            }
            let next = self.tables.apply1(at, mv);
            if self.tables.lower_bound1(next) >= remaining {
                continue;
            }
            self.path.push(mv);
            if self.phase1(next, remaining - 1, face) {
                return true;
            }
            self.path.pop();
        }
        false
    }

    /// 見つかったフェーズ 1 の解に、フェーズ 2 の最短の解を続ける。手数の上限を超えるときは、あきらめる。
    fn start_phase2(&mut self) -> bool {
        // 最後がフェーズ 2 の手なら、その前で G1 に入っている。同じ解は、短いフェーズ 1 で調べてある。
        if let Some(mv) = self.path.last()
            && PHASE2_MOVES.contains(mv)
        {
            return false;
        }
        let mut state = self.start;
        for &mv in &self.path {
            state = state.apply_move(mv);
        }
        let at = Phase2::of(&Cubies::of(state));
        for bound in self.tables.lower_bound2(at)..=self.max_length - self.path.len() {
            if self.phase2(at, bound, NO_FACE) {
                return true;
            }
        }
        false
    }

    fn phase2(&mut self, at: Phase2, remaining: usize, last_face: u8) -> bool {
        if !self.visit() {
            return false;
        }
        // 下界が残りの手数以下の状態だけを訪れるので、残りが 0 なら完成している。
        if remaining == 0 {
            return true;
        }
        for (column, &mv) in PHASE2_MOVES.iter().enumerate() {
            let face = face_of(mv);
            if is_redundant(face, last_face) {
                continue;
            }
            let next = self.tables.apply2(at, column);
            if self.tables.lower_bound2(next) >= remaining {
                continue;
            }
            self.path.push(mv);
            if self.phase2(next, remaining - 1, face) {
                return true;
            }
            self.path.pop();
        }
        false
    }
}

/// フェーズの境目で同じ面の手が続いていれば、1 手にまとめる（R' R2 は R にする）。
/// 間に対面の手が 1 つ挟まっているときも、まとめる（R' L2 R2 は R L2 にする）。
fn joined(path: &[u8]) -> Vec<u8> {
    let mut moves: Vec<u8> = Vec::with_capacity(path.len());
    for &mv in path {
        let face = face_of(mv);
        let mut at = moves.len();
        if at > 0 && face_of(moves[at - 1]).abs_diff(face) == 3 {
            at -= 1;
        }
        if at > 0 && face_of(moves[at - 1]) == face {
            match (turn_of(moves[at - 1]) + turn_of(mv)) % 4 {
                0 => {
                    moves.remove(at - 1);
                }
                turn => moves[at - 1] = move_of(face, turn),
            }
        } else {
            moves.push(mv);
        }
    }
    moves
}

#[cfg(test)]
mod tests {
    use super::super::tables;
    use super::*;
    use crate::vectors::{BENCH_SEED, ROTATIONS, generate_moves, ids};

    fn apply_all(start: State, moves: &[u8]) -> State {
        moves.iter().fold(start, |state, &mv| state.apply_move(mv))
    }

    /// 探索を確かめる状態。テストベクタ、長いスクランブル、フェーズ 2 の手だけのスクランブルを並べる。
    fn states() -> Vec<State> {
        let vectors = ROTATIONS.iter().map(|vector| ids(vector.scramble));
        let scrambles = (0..100).map(|i| generate_moves(BENCH_SEED + i, 50 + i % 51));
        let in_g1 = (0..50).map(|i| {
            let columns = generate_moves(BENCH_SEED + i, 60);
            let moves = columns.iter().map(|&n| PHASE2_MOVES[usize::from(n) % 10]);
            moves.collect()
        });
        vectors
            .chain(scrambles)
            .chain(in_g1)
            .map(|moves| apply_all(State::SOLVED, &moves))
            .collect()
    }

    #[test]
    fn the_fallback_solves_every_state_within_thirty_moves() {
        // 短い解の探索を通さず、予備の探索だけで解く。訪問ノード数は、多くても数百万に収まる。
        for start in states() {
            let mut search = Search::new(tables(), start, LONGEST, u64::MAX);
            let solution = search.run().expect("必ず解がある");
            assert!(apply_all(start, &solution).is_solved(), "{start:?}");
            assert!(solution.len() <= LONGEST, "{start:?}: {solution:?}");
            let visited = u64::MAX - search.nodes_left;
            assert!(visited <= 5_000_000, "{start:?}: {visited}");
        }
    }

    #[test]
    fn short_solutions_keep_the_length_and_the_node_limit() {
        let mut found = 0;
        for start in states() {
            let mut search = Search::new(tables(), start, TARGET_LENGTH, NODE_LIMIT);
            if let Some(solution) = search.run() {
                assert!(apply_all(start, &solution).is_solved(), "{start:?}");
                assert!(solution.len() <= TARGET_LENGTH, "{start:?}: {solution:?}");
                found += 1;
            } else {
                assert_eq!(search.nodes_left, 0, "{start:?}");
            }
        }
        // 予備の探索に頼るのは、まれである。
        assert!(found * 100 >= states().len() * 95, "{found}");
    }

    #[test]
    fn the_search_stops_at_the_node_limit() {
        let superflip = apply_all(State::SOLVED, &ids(ROTATIONS[9].scramble));
        let needed = {
            let mut search = Search::new(tables(), superflip, TARGET_LENGTH, NODE_LIMIT);
            assert!(search.run().is_some());
            NODE_LIMIT - search.nodes_left
        };
        // ちょうど足りれば見つかり、1 つでも足りなければ、使い切って終わる。
        for (limit, is_found) in [(needed, true), (needed - 1, false), (0, false)] {
            let mut search = Search::new(tables(), superflip, TARGET_LENGTH, limit);
            assert_eq!(search.run().is_some(), is_found, "上限 {limit}");
            assert_eq!(search.nodes_left, 0, "上限 {limit}");
        }
    }

    #[test]
    fn moves_of_the_same_face_are_joined() {
        for (path, expected) in [
            ("", ""),
            ("R U R'", "R U R'"),
            ("R L R", "R2 L"),
            ("F R' R2 U", "F R U"),
            ("F R' L2 R2 U", "F R L2 U"),
            ("F R L' R2 L2 U", "F R' L U"),
            ("F R2 R2 F2 U", "F' U"),
        ] {
            let moves = ids(path);
            assert_eq!(joined(&moves), ids(expected), "「{path}」");
            assert_eq!(
                apply_all(State::SOLVED, &ids(expected)),
                apply_all(State::SOLVED, &moves),
                "「{path}」"
            );
        }
    }
}
