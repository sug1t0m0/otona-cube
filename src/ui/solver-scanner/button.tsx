// 文字だけの操作ボタン。

import type { ReactNode } from "react";

type ButtonProps = {
	readonly children: ReactNode;
	readonly onClick: () => void;
	readonly disabled?: boolean;
	/** 選ばれている状態を持つボタンで渡す。 */
	readonly pressed?: boolean;
};

export function Button({ children, onClick, disabled, pressed }: ButtonProps) {
	return (
		<button
			type="button"
			disabled={disabled}
			aria-pressed={pressed}
			onClick={onClick}
			className={`min-h-11 min-w-11 rounded-md border px-3 py-2 text-sm disabled:opacity-40 ${
				pressed
					? "border-slate-900 bg-slate-900 text-white"
					: "border-slate-400 bg-white text-slate-900"
			}`}
		>
			{children}
		</button>
	);
}
