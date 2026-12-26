# otona-cube

3×3×3 キューブの状態表現とソルバーを、TypeScript と Rust/Wasm の 6 通りの方法で実装し、ブラウザ上で同じ条件で比較するプロジェクトである。1 段階ごとに変数を 1 つだけ変え、速度の違いを V8 と WebAssembly の内部挙動から説明することを目指す。

現在は、リポジトリの基盤（ビルド、検査、TypeScript と Rust/Wasm の呼び出し確認）までを整えた段階である。ソルバーと計測画面はまだない。

- [ARCHITECTURE.md](ARCHITECTURE.md): ディレクトリ構成、依存境界、検証の前提となる仕様
- [AGENTS.md](AGENTS.md): 開発に参加するエージェントの運用規約
- [docs/experiments/](docs/experiments/): 実験記録

## 必要なもの

| ツール | バージョン | 備考 |
|---|---|---|
| Node.js | 24 以上（25 を除く） | |
| pnpm | `package.json` の `packageManager` に記載 | `corepack enable pnpm` で有効にする。Corepack が同梱されていない Node.js では、先に `npm install --global corepack` を実行する |
| Rust | `rust-toolchain.toml` に記載 | [rustup](https://rustup.rs/) が、必要なコンポーネントと Wasm ターゲットも含めて導入する |
| wasm-pack | 0.15 以上 | `cargo install wasm-pack --locked` または `brew install wasm-pack` |

## セットアップと確認

```sh
git clone https://github.com/sug1t0m0/otona-cube.git
cd otona-cube
corepack enable pnpm
pnpm install
pnpm check
```

`pnpm check` は次の検査を順に実行し、どれかが失敗すると非ゼロで終了する。

1. Rust クレートの Wasm ビルド（`src/solvers/step6-wasm/pkg/` に出力する。Git 管理外）
2. TypeScript の型検査（計算層・UI 層・Node.js 上で動くコードの 3 区分）
3. Biome、rustfmt、Clippy
4. dependency-cruiser による依存境界の検査
5. Vitest と `cargo test`

## コマンド

| コマンド | 内容 |
|---|---|
| `pnpm dev` | 開発サーバーを起動する |
| `pnpm build` | 本番用にビルドし、`dist/` に出力する |
| `pnpm preview` | ビルド結果をローカルで配信する |
| `pnpm check` | すべての検査を実行する |
| `pnpm build:wasm` | Wasm だけをビルドする |
| `pnpm typecheck` | 型検査だけを実行する |
| `pnpm lint` | Biome、rustfmt、Clippy だけを実行する |
| `pnpm lint:deps` | 依存境界の検査だけを実行する |
| `pnpm test` | テストだけを実行する |
| `pnpm format` | TypeScript と Rust のコードを整形する |

型検査、依存境界の検査、テストを個別に実行する場合は、先に `pnpm build:wasm` を実行しておく。

## ライセンス

[MIT](LICENSE)
