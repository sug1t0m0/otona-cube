# otona-cube

3×3×3 キューブの状態表現とソルバーを、TypeScript と Rust/Wasm の 6 通りの方法で実装し、ブラウザ上で同じ条件で比較するプロジェクトである。1 段階ごとに変数を 1 つだけ変え、速度の違いを V8 と WebAssembly の内部挙動から説明することを目指す。

現在は、比較の土台と、5 つ目の Step までを終えた段階である。全実装に共通の契約、計測と等価性検証のハーネス、Web Worker の配線、計測画面（Benchmark Lab）の最小の形、実験計画がある。Step 1（`step1-facelet`）、Step 2（`step2-cubie`）、Step 3（`step3-number-bug`）、Step 4（`step4-bigint`）、Step 5（`step5-wasm`）は実装を終え、計測値と考察を実験記録（[Step 1](docs/experiments/step1-facelet/README.md)、[Step 2](docs/experiments/step2-cubie/README.md)、[Step 3](docs/experiments/step3-number-bug/README.md)、[Step 4](docs/experiments/step4-bigint/README.md)、[Step 5](docs/experiments/step5-wasm/README.md)）にまとめた。Step 3 は、正しく動かないことを実証するための負の対照で、誤った結果を出すのが期待どおりの動作である。6 つの Step のうち、ソルバー本体がまだないのは、Step 6（`step6-typedarray`）だけである。

公開ページには、切り替えて使う 2 つのビューがある。

| ビュー | できること |
|---|---|
| Benchmark Lab | 実装済みのソルバーを、同じ入力と同じ条件で計測し、速度と検証の結果を比べる |
| 3D Solver & Scanner | キューブの 48 マスの色を図に入力し、正しい状態かどうかを検査する。確定した状態を、選んだ解法ソルバーで解き、回す手順を一覧で示す。途中で中止できる |

解法ソルバーは、`step1-facelet`、`step2-cubie`、`step4-bigint`、`step5-wasm` の 4 つから選ぶ。最初に選ばれているのは `step5-wasm` である。どれも手数を 1 手ずつ増やしながら総当たりで探す IDDFS（反復深化深さ優先探索）なので、手数上限は 8 手までとしている。解けるのは、8 手以内で完成する状態だけである。任意の状態を解く Kociemba 2-phase、Three.js による 3D の表示、カメラによる色の認識は、まだない。

- [ARCHITECTURE.md](ARCHITECTURE.md): ディレクトリ構成、依存境界、検証の前提となる仕様
- [AGENTS.md](AGENTS.md): 開発に参加するエージェントの運用規約
- [docs/coding-style.md](docs/coding-style.md): TypeScript の実装スタイル
- [docs/experiments/README.md](docs/experiments/README.md): 実験計画、評価手法、計測の規約、実験サイクル
- [docs/experiments/_template.md](docs/experiments/_template.md): 実験記録の雛形。Step ごとの記録は、これを写して `docs/experiments/<ソルバー ID>/` に置く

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

1. Rust クレートの Wasm ビルド（`src/solvers/step5-wasm/pkg/` に出力する。Git 管理外）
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
