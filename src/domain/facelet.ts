// フェイスレット文字列（ARCHITECTURE.md 4.3）。内部表現からの変換は、各 step が持つ。

import { FACE_NAMES } from "./move.ts";

/** 型の上だけの目印。実行時の値は、ただの文字列である。 */
declare const brand: unique symbol;

/**
 * 54 文字で、各文字は U R F D L B のいずれか。
 * 素の string は代入できない。isFaceletString か toFaceletString で確かめて作る。
 */
export type FaceletString = string & { readonly [brand]: "FaceletString" };

const FACELET_PATTERN = new RegExp(`^[${FACE_NAMES.join("")}]{54}$`);

/** 文字数と文字の種類だけを確かめる。色の枚数や、実在する状態かどうかは見ない。 */
export const isFaceletString = (value: string): value is FaceletString =>
	FACELET_PATTERN.test(value);

/** 形が正しい文字列を FaceletString にする。正しくなければ例外にする。 */
export const toFaceletString = (value: string): FaceletString => {
	if (!isFaceletString(value)) {
		throw new RangeError(
			`フェイスレット文字列は ${FACE_NAMES.join(" ")} の 54 文字です: ${JSON.stringify(value)}`,
		);
	}
	return value;
};

/** 完成状態。面を番号順に並べ、各面の 9 枚をその面の文字で埋める。 */
export const SOLVED_FACELETS = toFaceletString(
	FACE_NAMES.map((name) => name.repeat(9)).join(""),
);
