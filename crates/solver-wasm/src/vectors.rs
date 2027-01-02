//! テストで使う期待値。値の規範は、ARCHITECTURE.md の 4.3、4.4、4.5 と、docs/experiments/README.md の 3.2、4.2、4.4 である。

use crate::moves::{B, D, F, L, R, U, move_of};

/// スクランブル表記を Move ID 列にする。テストの入力を、文書と同じ表記で書くために使う。
pub fn ids(notation: &str) -> Vec<u8> {
    notation
        .split_whitespace()
        .map(|token| {
            let (name, suffix) = token.split_at(1);
            let face = match name {
                "U" => U,
                "R" => R,
                "F" => F,
                "D" => D,
                "L" => L,
                "B" => B,
                _ => panic!("面の文字が不正: {token}"),
            };
            let turn = match suffix {
                "" => 1,
                "2" => 2,
                "'" => 3,
                _ => panic!("接尾辞が不正: {token}"),
            };
            move_of(face, turn)
        })
        .collect()
}

/// 完成状態にスクランブルを 1 回適用した結果。
pub struct RotationVector {
    pub scramble: &'static str,
    pub facelets: &'static str,
    pub corners: u64,
    pub edges: u64,
}

pub const ROTATIONS: [RotationVector; 10] = [
    RotationVector {
        scramble: "",
        facelets: "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
        corners: 0x0000_0039_8A41_8820,
        edges: 0x05A9_2839_8A41_8820,
    },
    RotationVector {
        scramble: "U",
        facelets: "UUUUUUUUUBBBRRRRRRRRRFFFFFFDDDDDDDDDFFFLLLLLLLLLBBBBBB",
        corners: 0x0000_0039_8A41_0403,
        edges: 0x05A9_2839_8A41_0403,
    },
    RotationVector {
        scramble: "R",
        facelets: "UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB",
        corners: 0x0000_0099_8AF4_0834,
        edges: 0x0029_2439_8AB1_8828,
    },
    RotationVector {
        scramble: "F",
        facelets: "UUUUUULLLURRURRURRFFFFFFFFFRRRDDDDDDLLDLLDLLDBBBBBBBBB",
        corners: 0x0000_0039_9901_8AA9,
        edges: 0x05AA_B139_B041_8B20,
    },
    RotationVector {
        scramble: "D",
        facelets: "UUUUUUUUURRRRRRFFFFFFFFFLLLDDDDDDDDDLLLLLLBBBBBBBBBRRR",
        corners: 0x0000_0021_CC51_8820,
        edges: 0x05A9_2821_CC51_8820,
    },
    RotationVector {
        scramble: "L",
        facelets: "BUUBUUBUURRRRRRRRRUFFUFFUFFFDDFDDFDDLLLLLLLLLBBDBBDBBD",
        corners: 0x0000_003B_6241_D940,
        edges: 0x0598_483A_4A41_A820,
    },
    RotationVector {
        scramble: "B",
        facelets: "RRRUUUUUURRDRRDRRDFFFFFFFFFDDDDDDLLLULLULLULLBBBBBBBBB",
        corners: 0x0000_0074_8A4B_AC20,
        edges: 0x0BCD_28D1_8A4D_8820,
    },
    RotationVector {
        scramble: "R U R' U'",
        facelets: "UULUUFUUFRRUBRRURRFFDFFUFFFDDRDDDDDDBLLLLLLLLBRRBBBBBB",
        corners: 0x0000_0039_8B09_0C34,
        edges: 0x05A9_2339_8A40_0828,
    },
    RotationVector {
        scramble: "U R F D L B",
        facelets: "BBDBUFLLFURRURBDDLUFRUFRLLBFDRFDRUBBRLFULFBDDFUURBLDDL",
        corners: 0x0000_00B0_9B72_4D28,
        edges: 0x0DC8_30BD_4D49_AB28,
    },
    // superflip。全エッジが反転する。
    RotationVector {
        scramble: "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2",
        facelets: "UBULURUFURURFRBRDRFUFLFRFDFDFDLDRDBDLULBLFLDLBUBRBLBDB",
        corners: 0x0000_0039_8A41_8820,
        edges: 0x0DEB_38BD_AB49_CA30,
    },
];

/// 不正な状態の、内容とフェイスレット文字列。どれも、完成状態の 1 か所だけを変えたものである。
pub const INVALID_STATES: [(&str, &str); 9] = [
    (
        "コーナー 1 個をねじる（URF の向きを 1 にする）",
        "UUUUUUUUFURRRRRRRRFFRFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
    ),
    (
        "エッジ 1 個を反転する（UF の向きを 1 にする）",
        "UUUUUUUFURRRRRRRRRFUFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
    ),
    (
        "コーナー 2 個を入れ替える（URF と UFL）",
        "UUUUUUUUUFRRRRRRRRRFLFFFFFFDDDDDDDDDLLFLLLLLLBBBBBBBBB",
    ),
    (
        "エッジ 2 個を入れ替える（UR と UF）",
        "UUUUUUUUURFRRRRRRRFRFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
    ),
    (
        "同じコーナーが 2 つある（UFL の位置にも URF を置く）",
        "UUUUUUUUURRRRRRRRRRFFFFFFFFDDDDDDDDDLLFLLLLLLBBBBBBBBB",
    ),
    (
        "同じエッジが 2 つある（UF の位置にも UR を置く）",
        "UUUUUUUUURRRRRRRRRFRFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
    ),
    (
        "コーナーの配色の順が逆である（R1 と F3 のステッカーを貼り替える）",
        "UUUUUUUUUFRRRRRRRRFFRFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
    ),
    (
        "実在しない色の組のエッジがある（F2 と D2 のステッカーを貼り替える）",
        "UUUUUUUUURRRRRRRRRFDFFFFFFFDFDDDDDDDLLLLLLLLLBBBBBBBBB",
    ),
    (
        "センターが面の文字と違う（U5 と D5 のステッカーを貼り替える）",
        "UUUUDUUUURRRRRRRRRFFFFFFFFFDDDDUDDDDLLLLLLLLLBBBBBBBBB",
    ),
];

/// 完成状態に戻る列と、反復回数。残りの 18 本（手と逆手の 2 手）は、engine のテストが作る。
pub const IDENTITIES: [(&str, usize); 14] = [
    ("U", 4),
    ("U'", 4),
    ("R", 4),
    ("R'", 4),
    ("F", 4),
    ("F'", 4),
    ("D", 4),
    ("D'", 4),
    ("L", 4),
    ("L'", 4),
    ("B", 4),
    ("B'", 4),
    ("R U R' U'", 6),
    ("R U", 105),
];

/// 種目 A の計測入力の、シードと長さ。
pub const BENCH_SEED: u32 = 0x4355_4245;
pub const BENCH_LENGTH: u32 = 100_000;

/// 種目 A の計測入力を 1 回適用した終状態（フェイスレット文字列、`corners`、`edges`）。
pub const BENCH_ONCE: (&str, u64, u64) = (
    "RDURUFBFULRLBRUFUFRDBRFLDRLBBDFDBRLRBDUDLUFLLFBDFBLUUD",
    0x0000_0083_2C50_DE62,
    0x08DA_1A92_5733_D2A8,
);

/// 種目 A の計測入力を 100 回繰り返して適用した終状態。
pub const BENCH_REPEATED: (&str, u64, u64) = (
    "RBRLUULFULRBRRUFDFUDBFFFDRLBBDDDRRBRBUFLLLFLLUUDFBBUDD",
    0x0000_0083_2C55_DD22,
    0x08A9_28B9_9749_CAA0,
);

/// Mulberry32 で、種目 A の入力の列を生成する。
pub fn generate_moves(seed: u32, length: u32) -> Vec<u8> {
    (0..length)
        .map(|i| {
            let a = seed.wrapping_add((i + 1).wrapping_mul(0x6D2B_79F5));
            let t = (a ^ (a >> 15)).wrapping_mul(a | 1);
            let u = t ^ t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
            ((u ^ (u >> 14)) % 18) as u8
        })
        .collect()
}

/// 解が見つかる探索。手数の上限は、解の手数とする。
pub struct SearchVector {
    pub scramble: &'static str,
    pub solution: &'static str,
    /// 反復（bound = 0, 1, …）ごとの訪問ノード数。
    pub nodes_by_bound: &'static [u64],
}

/// 検証用の入力集合のうち、解が見つかる 9 件。
pub const SEARCHES: [SearchVector; 9] = [
    SearchVector {
        scramble: "",
        solution: "",
        nodes_by_bound: &[1],
    },
    SearchVector {
        scramble: "U",
        solution: "U'",
        nodes_by_bound: &[1, 4],
    },
    SearchVector {
        scramble: "R",
        solution: "R'",
        nodes_by_bound: &[1, 7],
    },
    SearchVector {
        scramble: "B'",
        solution: "B",
        nodes_by_bound: &[1, 17],
    },
    SearchVector {
        scramble: "U R",
        solution: "R' U'",
        nodes_by_bound: &[1, 19, 85],
    },
    SearchVector {
        scramble: "D U",
        solution: "U' D'",
        nodes_by_bound: &[1, 19, 43],
    },
    SearchVector {
        scramble: "F R U",
        solution: "U' R' F'",
        nodes_by_bound: &[1, 19, 262, 469],
    },
    SearchVector {
        scramble: "R U R' U'",
        solution: "U R U' R'",
        nodes_by_bound: &[1, 19, 262, 3_502, 39],
    },
    SearchVector {
        scramble: "R U R' U' F",
        solution: "F' U R U' R'",
        nodes_by_bound: &[1, 19, 262, 3_502, 46_756, 305_448],
    },
];

/// 計測用の入力集合（6〜8 手）。
pub const BENCH_SEARCHES: [SearchVector; 3] = [
    SearchVector {
        scramble: "R U2 F' L D2 B",
        solution: "B' D2 L' F U2 R'",
        nodes_by_bound: &[1, 19, 262, 3_502, 46_756, 624_124, 8_197_752],
    },
    SearchVector {
        scramble: "R U2 F' L D2 B U'",
        solution: "U B' D2 L' F U2 R'",
        nodes_by_bound: &[1, 19, 262, 3_502, 46_756, 624_124, 8_331_112, 6_668_965],
    },
    SearchVector {
        scramble: "R U2 F' L D2 B U' R2",
        solution: "R2 U B' D2 L' F U2 R'",
        nodes_by_bound: &[
            1,
            19,
            262,
            3_502,
            46_756,
            624_124,
            8_331_112,
            111_207_592,
            369_871_446,
        ],
    },
];

/// 解が見つからない反復の訪問ノード数。添字は bound。
pub const FAILED_BOUND_NODES: [u64; 9] = [
    1,
    19,
    262,
    3_502,
    46_756,
    624_124,
    8_331_112,
    111_207_592,
    1_484_451_136,
];

mod tests {
    use super::*;

    #[test]
    fn notation_matches_the_listed_ids() {
        // ARCHITECTURE.md の 4.5 に、表記と並べて載せた ID 列。
        assert_eq!(ids("R U R' U'"), [3, 0, 5, 2]);
        assert_eq!(ids("U R F D L B"), [0, 3, 6, 9, 12, 15]);
        assert_eq!(
            ids(ROTATIONS[9].scramble),
            [
                0, 4, 6, 15, 3, 16, 3, 1, 12, 16, 3, 2, 11, 4, 6, 5, 12, 16, 1, 7
            ]
        );
    }

    #[test]
    fn generated_moves_match_the_vectors() {
        let moves = generate_moves(BENCH_SEED, BENCH_LENGTH);
        assert_eq!(
            moves[..20],
            [
                15, 17, 9, 14, 8, 3, 2, 8, 5, 8, 3, 14, 2, 14, 13, 8, 7, 6, 12, 12
            ]
        );
        assert_eq!(moves[moves.len() - 5..], [7, 8, 12, 2, 17]);
        assert_eq!(moves.iter().map(|&mv| u64::from(mv)).sum::<u64>(), 849_409);
        assert_eq!(
            generate_moves(BENCH_SEED + 9, 8),
            [0, 7, 16, 14, 2, 4, 13, 1]
        );
    }
}
