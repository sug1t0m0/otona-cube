/** 添字の要素を読む。状態と表の長さ、表が指す位置はそろっているので、範囲の外を読むことはない。 */
export const at = <Value>(values: ArrayLike<Value>, index: number): Value => {
	const value = values[index];
	if (value === undefined) {
		throw new RangeError(`範囲の外の添字です: ${index}`);
	}
	return value;
};
