// Move と数値 ID（ARCHITECTURE.md 4.1）。
// 3 つの表（FACES、TURNS、MOVES）を唯一の定義とし、型と逆引きはここから導く。

/** 面の文字から面の番号へ。 */
export const FACES = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 } as const;
export type FaceName = keyof typeof FACES;
export type Face = (typeof FACES)[FaceName];

/** 表記の接尾辞から回転量へ。1 = 時計回り 90°、2 = 180°、3 = 反時計回り 90°。 */
export const TURNS = { "": 1, "2": 2, "'": 3 } as const;
export type TurnSuffix = keyof typeof TURNS;
export type Turn = (typeof TURNS)[TurnSuffix];

/** 手の表記から Move ID へ。ID は 3 × 面の番号 + (回転量 − 1)。 */
export const MOVES = {
	U: 0,
	U2: 1,
	"U'": 2,
	R: 3,
	R2: 4,
	"R'": 5,
	F: 6,
	F2: 7,
	"F'": 8,
	D: 9,
	D2: 10,
	"D'": 11,
	L: 12,
	L2: 13,
	"L'": 14,
	B: 15,
	B2: 16,
	"B'": 17,
} as const satisfies Readonly<Record<`${FaceName}${TurnSuffix}`, number>>;
export type MoveName = keyof typeof MOVES;
export type MoveId = (typeof MOVES)[MoveName];

/** Move ID 列。各要素は 0..17。 */
export type MoveSequence = Readonly<Uint8Array>;

const isFaceName = (text: string): text is FaceName =>
	Object.hasOwn(FACES, text);
const isTurnSuffix = (text: string): text is TurnSuffix =>
	Object.hasOwn(TURNS, text);
export const isMoveName = (text: string): text is MoveName =>
	Object.hasOwn(MOVES, text);

/**
 * 表のキーを、値の昇順に並べる。
 * `Object.keys` は整数に見えるキー（TURNS の "2"）を先頭に出すので、定義順には頼らない。
 */
const keysByValue = <Key extends string>(
	table: Readonly<Record<Key, number>>,
	isKey: (text: string) => text is Key,
): readonly Key[] =>
	Object.keys(table)
		.filter(isKey)
		.toSorted((a, b) => table[a] - table[b]);

/** 面の番号順。 */
export const FACE_NAMES = keysByValue(FACES, isFaceName);
/** Move ID 順。 */
export const MOVE_NAMES = keysByValue(MOVES, isMoveName);
export const MOVE_COUNT = MOVE_NAMES.length;
/** 回転量の順。 */
const TURN_SUFFIXES = keysByValue(TURNS, isTurnSuffix);

/**
 * 番号をキーにした表を作る。
 * numbers にあるすべての番号に値があることを確かめるので、番号の型で引けば undefined にならない。
 */
const tableByNumber = <Id extends number, Value>(
	numbers: Readonly<Record<string, Id>>,
	entries: readonly (readonly [Id, Value])[],
): Readonly<Record<Id, Value>> => {
	const isComplete = (table: object): table is Readonly<Record<Id, Value>> =>
		Object.values(numbers).every((id) => Object.hasOwn(table, id));
	const table = Object.fromEntries(entries);
	if (!isComplete(table)) {
		throw new Error("値のない番号があります");
	}
	return table;
};

const NAME_OF_FACE = tableByNumber(
	FACES,
	FACE_NAMES.map((name) => [FACES[name], name]),
);
const SUFFIX_OF_TURN = tableByNumber(
	TURNS,
	TURN_SUFFIXES.map((suffix) => [TURNS[suffix], suffix]),
);
const NAME_OF_MOVE = tableByNumber(
	MOVES,
	MOVE_NAMES.map((name) => [MOVES[name], name]),
);
export const moveNameOf = (move: MoveId): MoveName => NAME_OF_MOVE[move];

/** 番号の表にある値だけを Move ID とみなす。 */
export const isMoveId = (value: number): value is MoveId =>
	Object.hasOwn(NAME_OF_MOVE, value);

/** Move ID 列から取り出した値を Move ID にする。Move ID でない値は例外にする。 */
export const toMoveId = (value: number): MoveId => {
	if (!isMoveId(value)) {
		throw new RangeError(`Move ID ではない値です: ${value}`);
	}
	return value;
};

export const moveOf = (face: Face, turn: Turn): MoveId => {
	const name: MoveName = `${NAME_OF_FACE[face]}${SUFFIX_OF_TURN[turn]}`;
	return MOVES[name];
};

const FACE_AND_TURN_OF_MOVE = tableByNumber(
	MOVES,
	Object.values(FACES).flatMap((face) =>
		Object.values(TURNS).map((turn) => [moveOf(face, turn), { face, turn }]),
	),
);
export const faceOf = (move: MoveId): Face => FACE_AND_TURN_OF_MOVE[move].face;
export const turnOf = (move: MoveId): Turn => FACE_AND_TURN_OF_MOVE[move].turn;

/** 回転量から、逆向きの回転量へ。 */
const INVERSE_TURNS = { 1: 3, 2: 2, 3: 1 } as const satisfies Readonly<
	Record<Turn, Turn>
>;
export const inverseMove = (move: MoveId): MoveId =>
	moveOf(faceOf(move), INVERSE_TURNS[turnOf(move)]);

/**
 * 逆手順。列を逆順にし、各手を逆手にする。元の列は変えない。
 * 範囲外の値を含む列は例外にする。
 */
export const invertMoves = (moves: MoveSequence): Uint8Array =>
	moves.toReversed().map((value) => inverseMove(toMoveId(value)));
