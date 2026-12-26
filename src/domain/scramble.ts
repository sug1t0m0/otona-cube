// スクランブル表記のパースとフォーマット（ARCHITECTURE.md 4.1）。

import type { MoveId, MoveSequence } from "./move.ts";
import { isMoveName, MOVES, moveNameOf, toMoveId } from "./move.ts";

export type ParseScrambleResult =
	| { readonly ok: true; readonly moves: Uint8Array }
	| {
			readonly ok: false;
			/** 最初の不正なトークンの位置。0 始まりの手数で数える。 */
			readonly index: number;
			readonly token: string;
	  };

/** 区切り（半角スペース、タブ、改行）以外の文字の並び。`\S` は全角スペースなども区切りとみなすので使わない。 */
const TOKEN = /[^ \t\r\n]+/g;

export const parseScramble = (text: string): ParseScrambleResult => {
	const tokens = text.match(TOKEN) ?? [];
	const moves: MoveId[] = [];
	for (const [index, token] of tokens.entries()) {
		if (!isMoveName(token)) {
			return { ok: false, index, token };
		}
		moves.push(MOVES[token]);
	}
	return { ok: true, moves: Uint8Array.from(moves) };
};

/** 範囲外の値を含む列は例外にする。 */
export const formatScramble = (moves: MoveSequence): string =>
	Array.from(moves, (value) => moveNameOf(toMoveId(value))).join(" ");
