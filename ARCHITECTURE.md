# ARCHITECTURE

3×3×3 キューブの状態表現とソルバーを、TypeScript の複数の実装と Rust/Wasm の実装で作り分け、同一条件で比較・検証する。そのためのリポジトリ構成、依存境界、言語間で共有するデータ表現を本書で定める。実験の計画と評価の手法は [docs/experiments/README.md](docs/experiments/README.md) で定める。

| 章 | 内容 |
|---|---|
| [2. 全体構成](#2-全体構成) | ディレクトリ構成、各ディレクトリの責務、ソルバーの構成、公開アプリの 2 ビュー、Worker プロトコル |
| [3. 依存境界](#3-依存境界) | 機械検証する依存ルール、Wasm 生成物の配置、Rust クレートの内部構成 |
| [4. 共通データ表現と契約](#4-共通データ表現と契約不変仕様) | すべてのソルバー実装と両言語に共通の不変仕様（Move、共通入出力契約、フェイスレット、キュービー、64bit × 2） |
| [5. 配信ヘッダ方針](#5-配信ヘッダ方針) | 静的ホスティング時の HTTP ヘッダ |

## 1. 本書の位置づけ

- 本書は、ソフトウェアの構成、責務の境界、依存境界、言語間で共有するデータ表現の規範である。実装と依存ルール設定は本書に従う。
- 本書は目標構成を定義する。各ディレクトリは対応する実装が入る時点で作成してよいが、依存ルールは最初から全量を有効にする。
- 境界や不変仕様を変えるときは、先に本書を改訂し、その後に実装とルール設定を変える。
- 開発体制や運用上の規約は本書の対象外とする。

**文書の分担**

同じ内容を 2 か所で保守しないよう、規範を次のように分ける。

| 定める内容 | 正とするもの |
|---|---|
| ソフトウェアの構成、責務の境界、依存境界、言語間で共有するデータ表現、共通契約の原則 | 本書 |
| 実験計画（Step の構成）、評価手法（等価性検証、ベンチマークの種目と計測の規約）、実験サイクルと記録 | [docs/experiments/README.md](docs/experiments/README.md) |
| 実験記録の項目 | `docs/experiments/_template.md` |
| コード上の名前（型、関数、定数、メッセージの定義）と、依存境界に関わらないファイルの分け方 | コード |

- 本書は「どう評価するか」を定めない。定めるのは、評価に使うコードと文書の置き場所と、その依存境界である。
- 「実験の仕様」と「実験サイクルと記録」は、docs/experiments/README.md が定める。「検証の前提」は、データ表現（本書の [4 章](#4-共通データ表現と契約不変仕様)）と評価手法（docs/experiments/README.md）に分かれる。

本書では次の 2 つの段階を区別する。

| 段階 | 内容 |
|---|---|
| Phase 1 | 状態表現と実行基盤の比較実験と、その結果を見せる Benchmark Lab |
| Phase 2 | Kociemba 2-phase ソルバー、3D ガイド、カメラ認識を統合した実用アプリ（3D Solver & Scanner） |

## 2. 全体構成

### 2.1 構成方針

- 複数パッケージのモノレポにはしない。単一の npm パッケージ内のディレクトリ分割と、Rust クレート 1 つ（`crates/solver-wasm`）で構成する。
- 技術スタック: pnpm / Vite / React 19 / TypeScript (strict) / Tailwind CSS v4 / Three.js / Vitest / Rust (`wasm-bindgen`, `wasm-pack`)。
- 静的解析: Biome（TypeScript）、rustfmt と Clippy（Rust）、dependency-cruiser（依存境界）。
- 状態のデータ構造は各 step の実験対象である。共通層（`src/domain/` の共通部。`cube-input/` 以外を指す）は状態表現を持たない。
- 手動入力の入力状態だけは、`src/domain/cube-input/` が持つ。step の状態表現とは別のもので、実験の対象にしない（[2.3](#23-各ディレクトリの責務)）。
- 画面は、画面部品（`src/ui/`）と、結線と進行の制御（`src/app/`）に分ける。判定のロジックは、どちらにも置かない。

### 2.2 ディレクトリ構成

```
.
├── crates/
│   └── solver-wasm/              Rust クレート（step5-wasm と Phase 2 のソルバー）
├── docs/
│   └── experiments/
│       ├── README.md             実験計画と評価手法（規範）
│       ├── _template.md          実験記録の雛形
│       └── <ソルバー ID>/        step ごとの実験記録と証跡
├── src/
│   ├── domain/                   仕様と契約（共通部は状態表現を持たない）
│   │   └── cube-input/           手動入力の入力状態と判定
│   ├── solvers/
│   │   ├── index.ts              実装済みソルバーの一覧（registry）
│   │   ├── step<番号>-<名前>/    ソルバー実装（step ごとに 1 つ）
│   │   │   └── index.ts          step の公開入口（各 step に共通）
│   │   └── step5-wasm/           Rust クレートを呼ぶ薄いアダプタ
│   │       ├── index.ts
│   │       └── pkg/              wasm-pack 生成物（Git 管理外）
│   ├── bench/                    評価と計測（ランナー、入力生成、検証）
│   ├── workers/
│   │   ├── protocol.ts           メッセージプロトコル
│   │   ├── client.ts             Worker の生成と型付き通信
│   │   └── *.worker.ts           Worker エントリポイント
│   ├── renderer/                 3D 描画
│   ├── vision/                   カメラ画像の色分類
│   ├── ui/                       React の画面部品
│   │   ├── benchmark-lab/        Benchmark Lab の画面部品
│   │   └── solver-scanner/       3D Solver & Scanner の画面部品
│   └── app/                      結線と進行の制御（エントリ `main.tsx` を含む）
│       ├── benchmark-lab/        Benchmark Lab ビュー（Phase 1）
│       └── solver-scanner/       3D Solver & Scanner ビュー（Phase 2）
├── public/
│   └── _headers                  配信ヘッダ
├── index.html
├── Cargo.toml                    Cargo workspace（members: crates/*）
└── package.json
```

- `src/` 直下にはモジュールを置かない。すべてのモジュールは上記いずれかのディレクトリに属する。
- `src/domain/` は、共通部（`cube-input/` 以外）と `cube-input/` に分ける。
- `src/solvers/` 直下に置けるのは、`index.ts`、そのテスト（`index.test.ts`）、step のディレクトリだけとする。step ではないもの（配線確認用の代役など）は置かない。
- step のディレクトリ名は `step<番号>-<名前>` の形にする。ソルバー ID はこのディレクトリ名と同一にする。
- `src/ui/` の構成は `src/app/` にそろえる。ビュー別のディレクトリ（`benchmark-lab/`、`solver-scanner/`）と、それ以外の共通部からなる。
- JSX（`.tsx`）は `src/app/` と `src/ui/` にだけ置く。
- 実験計画、評価手法、実験記録は `docs/experiments/` に置く。`src/` 配下のコードは `docs/` 配下を import しない（`B-03`）。

### 2.3 各ディレクトリの責務

| ディレクトリ | 責務 | 持たないもの |
|---|---|---|
| `crates/solver-wasm/` | Rust による 64bit × 2 の状態遷移エンジン、`step5-wasm` が呼ぶ操作（連続回転と IDDFS）、Phase 2 の Kociemba 2-phase。内部構成は [3.7](#37-rust-クレートの内部構成) | DOM や JS API へのアクセス、乱数、時間計測 |
| `docs/experiments/` | 実験計画と評価手法の規範（`README.md`）、実験記録の雛形（`_template.md`）、step ごとの実験記録と証跡 | ソフトウェアの構成と依存境界（本書に書く）、コード |
| `src/domain/`（共通部。`cube-input/` 以外） | 18 種の回転記号（Move）と数値 ID（0..17）の定義。スクランブル表記のパースとフォーマット。テスト用固定スクランブルと期待値の定数（値の規範は本書の 4 章と docs/experiments/README.md）。ソルバー ID の一覧。全 step 共通の入出力契約（型）。フェイスレット文字列の形式（文字数と文字種）の検証 | キューブの状態を表すクラスやデータ構造、回転による状態遷移のロジック、フェイスレット文字列が表す状態の解釈、乱数、`cube-input/`・他ディレクトリ・外部パッケージへの依存 |
| `src/domain/cube-input/` | 手動入力の入力状態（中央の 6 マスは固定。残りの 48 マスは未選択を含む）の表現と、純粋な更新操作。選べる色の絞り込みの判定と、選べない理由の導出。正当性条件（[4.4](#44-キュービーレベルモデル)）の検査。入力が完了し、矛盾がないときの、フェイスレット文字列への確定 | Move の適用（状態遷移）、Move 列の探索、ソルバー。表示の文言と色。乱数。DOM、React。`domain` 以外のディレクトリや外部パッケージへの依存 |
| `src/solvers/index.ts` | 実装済みソルバーの一覧（registry）。各 step の公開入口が公開する契約の値を、step の番号順に並べる（[4.2](#42-共通入出力契約)） | アルゴリズム |
| `src/solvers/step*/` | 各 step の実装。状態表現、Move の適用、IDDFS、フェイスレット文字列への変換を自前で持つ（[2.4](#24-ソルバーの構成)） | 他 step のコード |
| `src/bench/` | 評価と計測のランナー、時間計測、入力の決定的な生成、検証と判定のロジック、配線確認用の代役。何をどう評価するかは docs/experiments/README.md が定める | UI、Worker の制御、状態遷移の実装 |
| `src/workers/` | Web Worker のエントリポイント、メッセージプロトコル、Worker を生成するクライアント | UI、描画 |
| `src/renderer/` | Three.js による 3D キューブ描画、回転アニメーション、手順ガイド表示。表示用の状態は renderer の内部に閉じる | React、ソルバー呼び出し |
| `src/vision/` | カメラフレーム（画素データ）から 6 面の色を分類し、フェイスレット文字列にするロジック | カメラデバイスの取得、React |
| `src/ui/` | React 19 と Tailwind CSS v4 による画面部品。見た目と入力イベントだけを扱う。表示の文言、面と色の対応、表示だけに関わる状態を持つ。`solver-scanner/` は、手動入力の画面部品を持つ。対角ビューの投影の座標計算と、ひし形のマスの描画。表側と裏側の切り替え、並列表示、120° の回転。6 色のパレットと、選べない理由の表示。検査結果と、確定した文字列の表示 | 判定のロジック（パーツの向き、置換の偶奇、到達可能性など）、Worker との結線、外部との入出力 |
| `src/app/` | React 19 による、各層の結線と進行の制御。エントリ（`main.tsx`）、2 つのビュー（[2.6](#26-公開-web-アプリの-2-ビュー)）、ビューの切り替え（どのビューを表示するかの状態と制御）、カメラ取得。`solver-scanner/` は、`domain/cube-input/` と `ui/solver-scanner/` を結び、入力状態、選択中のマス、Undo の履歴、絞り込みの有効・無効を束ねる | 判定のアルゴリズム、描画の細部、重い計算（Worker 経由で行う） |
| `public/_headers` | 静的ホスティング時の HTTP ヘッダ | |

**`src/domain/` に置いてよい計算**

共通部と `cube-input/` で分ける。

- 共通部に置いてよいのは、Move に関する純粋な計算（面と回転量の取得、逆手、逆手順）と、フェイスレット文字列の形式（文字数と文字種）の検証までである。キューブの状態に触れる計算は置かない。形式の検証は、文字列がどの状態を表すかも、実在する状態かどうかも見ない。
- `cube-input/` には、手動入力の入力状態に触れる計算を置いてよい。入力状態の更新、選べる色の絞り込み、正当性条件の検査、フェイスレット文字列への確定である。入力されたフェイスレットから、パーツの位置と向きを読み取ってよい。回転による状態遷移と、Move 列の探索は置かない。
- どちらにも、状態遷移の基準実装（オラクル）は置かない。状態遷移の正しさの基準は [docs/experiments/README.md](docs/experiments/README.md#3-等価性検証) で定める。

**手動入力での分担**

3D Solver & Scanner の手動入力は、`domain/cube-input/`（判定）、`ui/solver-scanner/`（画面部品）、`app/solver-scanner/`（結線）の 3 つに分ける。

- `domain/cube-input/` の判定は、同期の純粋関数にする。`app/solver-scanner/` が、Worker を介さずに呼ぶ。操作のたびに呼んでも、入力を待たせない計算量に収める。
- 判定の結果（選べない理由、矛盾の理由と該当するマス）は、種類と対象を表すデータで返す。表示の文言と、面と色の対応は、`ui` が持つ。
- `ui/solver-scanner/` は判定を呼ばない。結果を部品の入力として受け取る（レビュー規律）。
- 表示だけに関わる状態（表示中の対角ビュー、向き）は、`ui` の部品が持ってよい。それ以外の状態は、`app/solver-scanner/` が束ねる。
- 手動入力の画面は、利用者の操作に応じてだけ計算と描画を行う。動き続ける処理を持たない。
- 正当性の検査は、Rust の `engine` と分担する（[3.7](#37-rust-クレートの内部構成)）。

**`src/ui/` へ移す前の画面部品**

次の 2 つは画面部品だが、`src/ui/` へ移すまで `src/app/` に置く。移すまでは、`src/app/` のその部分が描画の細部を持つ（[6 章](#6-後続の実装で確定する事項)）。これ以外の画面部品は、`src/ui/` に置く。

- Benchmark Lab の画面部品。`src/app/benchmark-lab/` にあり、移す先は `src/ui/benchmark-lab/` である。
- ページの枠と、ビューの切り替えの操作部の見た目。`src/app/` の共通部にあり、移す先は `src/ui/` の共通部である。

### 2.4 ソルバーの構成

`src/solvers/` には、共通契約（`src/domain/`、[4.2](#42-共通入出力契約)）を満たす複数のソルバー実装を並べて置く。

- 実装は step ごとのディレクトリ（`src/solvers/step*/`）に分ける。各 step は、状態表現、Move の適用、探索、フェイスレット文字列への変換を自前で持つ。step の間でコードを共有しない（`B-20`）。
- step には、TypeScript だけで書いた実装群と、`step5-wasm` がある。`step5-wasm` は `crates/solver-wasm` を呼び出す薄いアダプタである。初期化、型変換、エラーの変換だけを行う（[3.5](#35-wasm-生成物の配置と境界)）。
- `src/solvers/index.ts` が、実装済みの step を一覧にする（registry）。
- step は 1 つずつ追加する。依存ルールと契約は、まだ作成していない step も最初からカバーする。
- どの step が何を実験するか（状態表現、基準にする step と、そこから変える変数、検証での扱い）は、[docs/experiments/README.md](docs/experiments/README.md#2-実験計画) で定める。本書は step の一覧を持たない。

### 2.5 レイヤと依存方向

矢印は「import する側 → される側」を表す。主要な方向だけを示す。規範は [3.3](#33-依存マトリクス) のマトリクスである。

```mermaid
flowchart TD
  app["app"]
  ui["ui"]
  renderer["renderer"]
  vision["vision"]
  wpub["workers 公開面"]
  wint["workers 内部"]
  bench["bench"]
  steps["solvers/step*"]
  cubeinput["domain/cube-input"]
  domain["domain 共通部"]
  pkg["step5-wasm/pkg"]
  crate["crates/solver-wasm"]

  app --> ui
  app -->|"solver-scanner のみ"| renderer
  app -->|"solver-scanner のみ"| vision
  app --> wpub
  app -->|"solver-scanner のみ"| cubeinput
  app --> domain
  ui -->|"solver-scanner のみ"| cubeinput
  ui --> domain
  wpub -.->|"Worker を生成"| wint
  wint --> bench
  wint --> steps
  bench --> steps
  bench --> domain
  steps --> domain
  renderer --> domain
  vision --> domain
  cubeinput --> domain
  steps -.->|"step5 のみ"| pkg
  crate -.->|"ビルドで生成"| pkg
```

ソルバーとベンチマークは必ず Worker 内で実行する。`app` は `solvers` と `bench` を直接 import せず、`workers` の公開面だけを窓口にする。`domain` の共通部は、`app` と `ui` から直接 import できる。`domain/cube-input/` の判定は、`app/solver-scanner/` が Worker を介さずに呼ぶ（[2.3](#23-各ディレクトリの責務)）。

### 2.6 公開 Web アプリの 2 ビュー

公開ページは、技術検証と実用アプリの両方を見せる。`src/app/` は次の 2 つのビューを持ち、タブまたはモードで切り替える。

| ビュー | ディレクトリ | 段階 | 内容 | 使う層 |
|---|---|---|---|---|
| Benchmark Lab | `src/app/benchmark-lab/` | Phase 1 | registry に登録されたソルバー実装をブラウザ上で実行し、計測値と検証の結果を比較表示する | `workers` 公開面（その先で `bench` と各 step） |
| 3D Solver & Scanner | `src/app/solver-scanner/` | Phase 2 | キューブの初期状態の手動入力（対角ビューでの色の入力と、正当性の検査）、Kociemba 2-phase ソルバー、Three.js の 3D ガイド、Web カメラによる 6 面認識を統合した実用画面 | `domain/cube-input/`、`ui/solver-scanner/`、`workers` 公開面（その先で `step5-wasm`）、`renderer`、`vision` |

- 各ビューは、`src/app/` のディレクトリ（結線と進行の制御）と、`src/ui/` の同じ名前のディレクトリ（画面部品）からなる。責務の分け方と、`src/ui/` へ移す前の画面部品の扱いは、[2.3](#23-各ディレクトリの責務) で定める。
- 2 つのビューは相互に import しない。`src/app/` でも `src/ui/` でも、ビューのディレクトリどうしは import しない。`src/ui/` のビューのディレクトリを外から import できるのは、`src/app/` の同じビューのディレクトリだけである。
- ビューの切り替え（どのビューを表示するかの状態と制御）と、ビューが共有する結線は、`src/app/` のビュー以外の部分（共通部）に置く。ビューが共有する画面部品は、`src/ui/` の共通部に置く。ページの枠と、切り替えの操作部の見た目は、この画面部品に当たる。
- Benchmark Lab は `renderer` と `vision` を import しない。計測中に 3D 描画を動かさないためである。
- ビューを切り替えても、Benchmark Lab の計測と結果、手動入力の途中の状態は失わない。3D 描画とカメラの取得は、3D Solver & Scanner を表示している間だけ動かす（レビュー規律）。
- `app` は実装済みソルバーの一覧を Worker 経由で取得する。`solvers/index.ts` を直接 import しない。
- Benchmark Lab は、特定のソルバー実装への分岐を持たない。Worker から得た一覧と、`domain` が持つ定数だけから画面を組み立てる。実装ごとの違い（役割、持つ操作など）も一覧から読み取る。step を registry に登録すれば、画面を変えずに対象になる。
- Benchmark Lab は判定のロジックを持たない。判定は Worker の中の `bench` が行い、`app` は受け取った結果をそのまま表示する。負の対照（[4.2](#42-共通入出力契約)）に固有の表示も、一覧の役割と、受け取った結果だけから組み立てる。結果の出し方は、[docs/experiments/README.md の 3.7](docs/experiments/README.md#37-benchmark-lab-での結果の提示) で定める。

実行時の流れは次の 2 系統である。

- 計測（Benchmark Lab）: `app` → `workers/client.ts` → Worker 内の `bench` → 各 step → 結果を `app` へ返す。
- 解法（3D Solver & Scanner）: フェイスレット文字列 → `workers` → Worker 内の `step5-wasm`（Rust 側で正当性検証と 2-phase）→ 解の Move 列 → `renderer`（手順ガイド）。

解法に渡すフェイスレット文字列は、次のどちらかで得る。

- 手動入力: 利用者の操作 → `ui/solver-scanner/`（入力イベント）→ `app/solver-scanner/` → `domain/cube-input/`（更新、絞り込み、検査、確定）→ フェイスレット文字列。Worker を介さない。
- カメラ認識: カメラ画像 → `vision` → フェイスレット文字列。

### 2.7 Worker プロトコル

重い計算と計測は、`src/workers/` の公開面（`protocol.ts` と `client.ts`）を通して Worker に依頼し、Worker の中で実行する。メッセージの定義とクライアントの関数は、`src/workers/protocol.ts` と `src/workers/client.ts` のコードを正とする。W 内部のモジュールの分け方は、[3.3](#33-依存マトリクス) の範囲で実装が決める。

- **受け渡す値**: Worker の境界を越えるのは、構造化複製できる値だけとする。関数は渡さない。
- **届いた値の検証**: 境界を越えて届いた値は、受け取った側が形を確かめてから使う。対象ソルバーの出力は、契約の型のとおりか（フェイスレット文字列の形式を含む）を確かめる。負の対照の出力は、形式を満たさないことがあるので、文字列と `number` であることだけを確かめる（[4.2](#42-共通入出力契約)）。
- **ソルバーの例外**: 準備または操作が投げた例外は、Worker の中で受け止め、失敗の応答として返す。応答は、ソルバーの例外による失敗を、ほかの失敗（依頼の不正など）と区別できる形にする。呼び出した側の扱いは、[docs/experiments/README.md の 4.1](docs/experiments/README.md#41-共通規約) で定める。
- **中止**: 依頼は、呼び出した側から中止できるようにする（`AbortSignal` など）。中止されたら Worker を破棄する。
- **用途ごとの分離**: Benchmark Lab が使う Worker と、3D Solver & Scanner が使う Worker は、別のエントリと別のメッセージにする。互いに混ぜない。
- **テスト**: `*.worker.ts` はテストからも import できない（`B-50`）。テストする処理は Worker エントリの外に置く。実際の Worker を通した実行は、ブラウザ上で確かめる。

計測のために Worker をどう使うか（生成と破棄の単位、実行の順序、入力の渡し方）は、[docs/experiments/README.md](docs/experiments/README.md#41-共通規約) で定める。

## 3. 依存境界

### 3.1 原則

1. 依存は下位層へ向かう一方向とし、循環を作らない。
2. マトリクスで許可していない依存はすべて違反とする（default deny）。
3. 型のみの import も依存として数える。型のみを許可する箇所はマトリクスに `T` と明記する。
4. 動的 `import()` も静的 import と同じ規則に従う。
5. 境界は機械検証する。検証できない規律は「レビュー規律」と明記する。

### 3.2 実行環境区分

モジュール間の import は dependency-cruiser で検証できるが、`document` や `window` のようなグローバルは import を経由しないので検出できない。そこで実行環境を 2 区分に分け、TypeScript の型検査で検証する。

| 区分 | 対象 | 使える実行環境 API | 型検査の条件 |
|---|---|---|---|
| 計算層 | `domain` `solvers` `bench` `workers` | ECMAScript 標準と、Worker で使える API（`WebAssembly`、`performance`、`postMessage` など） | `lib` に DOM を含めない（ECMAScript + `WebWorker`）。アンビエント型（Node.js、Vite クライアントなど）を読み込まない |
| UI 層 | `renderer` `vision` `ui` `app` | 上記に加えて DOM | `lib` に DOM を含める |

- 計算層のコードは、この条件で型検査が通ることをもって DOM 非依存とみなす。`document` や `HTMLElement` への参照は型エラーになる。
- `domain/cube-input/` は `domain` に含まれ、計算層である。UI 層の `ui` と `app` から呼ばれるが、自身は DOM に依存しない。
- 計算層は UI 層を import できない（[3.3](#33-依存マトリクス)）ので、計算層の型検査に DOM 依存のコードが混入することはない。
- テストファイルは環境区分の型検査から除外し、Node.js の型を含む別の設定で型検査する（[3.6](#36-テストコード)）。

### 3.3 依存マトリクス

行が import する側、列が import される側である。

- `✓`: 許可
- `T`: 型のみ許可（文単位の `import type … from` または `export type … from` で書く）
- `✗`: 禁止
- `◎`: 同一グループ内（許可）

グループの定義:

| グループ | 対象 |
|---|---|
| domain 共通部 | `src/domain/` 配下のうち `cube-input/` 以外 |
| 公開入口 | `src/solvers/index.ts` と各 `src/solvers/step*/index.ts` |
| step 内部 | `src/solvers/step*/` 配下のうち `index.ts` 以外（`step5-wasm/pkg/` を含む） |
| W 公開面 | `src/workers/protocol.ts` と `src/workers/client.ts` |
| W 内部 | `src/workers/` 配下の上記以外（`*.worker.ts` とその補助モジュール） |
| ui 共通部 | `src/ui/` 配下のうち、ビュー別のディレクトリ（`benchmark-lab/`、`solver-scanner/`）以外 |
| app 共通部 | `src/app/` 配下のうち、2 つのビューのディレクトリ以外 |

| from ＼ to | domain 共通部 | `domain/cube-input/` | 公開入口 | step 内部 | bench | W 公開面 | W 内部 | renderer | vision | ui 共通部 | `ui/benchmark-lab/` | `ui/solver-scanner/` | app | 外部パッケージ |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `domain` 共通部 | ◎ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | なし |
| `domain/cube-input/` | ✓ | ◎ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | なし |
| `solvers/step*/` | ✓ | ✗ | ✗ | 自 step のみ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | なし |
| `solvers/index.ts` | ✓ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | なし |
| `bench` | ✓ | ✗ | ✓ | ✗ | ◎ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | なし |
| `workers` 内部 | ✓ | ✗ | ✓ | ✗ | ✓ | `protocol.ts` のみ | ◎ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | なし |
| `workers` 公開面 | ✓ | ✗ | ✗ | ✗ | T | ◎ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | なし |
| `renderer` | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ◎ | ✗ | ✗ | ✗ | ✗ | ✗ | `three` のみ |
| `vision` | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ◎ | ✗ | ✗ | ✗ | ✗ | なし |
| `ui` 共通部 | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ◎ | ✗ | ✗ | ✗ | `react` と `react-dom` のみ |
| `ui/benchmark-lab/` | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ◎ | ✗ | ✗ | `react` と `react-dom` のみ |
| `ui/solver-scanner/` | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ◎ | ✗ | `react` と `react-dom` のみ |
| `app` 共通部 | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ◎ と両ビュー | `three` 以外 |
| `app/benchmark-lab/` | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ | ◎ と共通部 | `three` 以外 |
| `app/solver-scanner/` | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✓ | ✓ | ✓ | ✗ | ✓ | ◎ と共通部 | `three` 以外 |

補足:

- 「外部パッケージ」は npm パッケージと Node.js 組み込みモジュール（`node:*`）を指す。「なし」の行はどちらも import しない。
- `solvers/step*/` の行の「公開入口 ✗」は、他 step の `index.ts` と `solvers/index.ts` を指す。自 step の `index.ts` は「自 step」に含む。
- `solvers/index.ts` の行の「公開入口 ✓」は、各 step の `index.ts` を指す。
- `*.worker.ts` はどのモジュールからも import しない。Worker の生成は `new Worker(new URL("./x.worker.ts", import.meta.url), { type: "module" })` の形で行い、`?worker` 付きの import は使わない。
- `app` が `bench` の型を必要とする場合は、`workers/protocol.ts` の再エクスポートを経由する。共通契約の型と定数は `domain` から直接 import できる。
- `app` が使える外部パッケージは `package.json` の `dependencies` に宣言したものに限る。
- `ui` は `workers` を import しない。表示に使う値は、`app` が部品の入力として渡す。
- `ui/solver-scanner/` が `domain/cube-input/` から使うのは、型と定数である。判定は呼ばず、結果を部品の入力として受け取る（レビュー規律）。

### 3.4 規則一覧

依存ルール設定の規則名には次の ID を含め、違反の出力から本書を引けるようにする。マトリクスとこの一覧が食い違う場合はマトリクスを正とする。

| ID | 規則 |
|---|---|
| `B-00` | マトリクスに無い依存は違反とする（default deny）。型のみの import も数える |
| `B-01` | 循環依存を禁止する |
| `B-02` | 解決できない import と、`package.json` に宣言のないパッケージの import を禁止する |
| `B-03` | `src/` 配下のモジュールは `src/` の外（`crates/`、`docs/`、リポジトリ直下のファイルなど）を import しない。`src/` 直下にモジュールを置かない |
| `B-10` | `domain` は `domain` 以外を import しない |
| `B-11` | 計算層（`domain` `solvers` `bench` `workers`）と `vision` は、外部パッケージと Node.js 組み込みモジュールを import しない |
| `B-12` | `domain` 共通部は `domain/cube-input/` を import しない |
| `B-13` | `domain/cube-input/` を import できるのは、自身、`ui/solver-scanner/`、`app/solver-scanner/` だけとする |
| `B-20` | step 間で相互に import しない |
| `B-21` | step が import できるのは `domain` と自 step 内だけとする |
| `B-22` | `solvers` の外から import できるのは `solvers/index.ts` と `step*/index.ts` だけとする（step 内部への deep import の禁止） |
| `B-30` | `step5-wasm/pkg/` を import できるのは、`step5-wasm/` 内の `pkg/` 以外のファイルだけとする |
| `B-40` | `bench` が import できるのは `domain` と `solvers` の公開入口だけとする |
| `B-50` | `*.worker.ts` はどのモジュールからも import しない |
| `B-51` | `workers` の外から import できるのは `workers/protocol.ts` と `workers/client.ts` だけとする |
| `B-52` | `workers` 公開面は、`workers` 内部と `solvers` を import しない。`bench` からは型のみ import できる |
| `B-53` | `workers` は `renderer` `vision` `ui` `app` を import しない |
| `B-60` | `three` を import できるのは `renderer` だけとする。`renderer` が import できるのは `domain` と `three` だけとする |
| `B-61` | `vision` が import できるのは `domain` だけとする |
| `B-70` | `react` と `react-dom` を import できるのは `ui` と `app` だけとする |
| `B-71` | `app` は `solvers`、`bench`、`workers` 内部を import しない |
| `B-72` | `app` を import できるのは `app` だけとする |
| `B-73` | `renderer` と `vision` を import できるのは `app/solver-scanner/` だけとする |
| `B-74` | `app/benchmark-lab/` と `app/solver-scanner/` は相互に import しない |
| `B-75` | `ui` が import できるのは、`domain`、`ui`、`react`、`react-dom` だけとする |
| `B-76` | `ui` を import できるのは `ui` と `app` だけとする |
| `B-77` | `ui` のビュー別のディレクトリを import できるのは、自身と、`app` の同じビューのディレクトリだけとする |
| `B-80` | テストファイル以外のコードは、テストファイルとテスト用パッケージを import しない |

規則は重ねて適用する。`B-21` `B-40` `B-60` `B-61` `B-75` が挙げる `domain` のうち、`domain/cube-input/` を import できるのは、`B-13` が挙げるグループだけである。

**step に関する規則のパス条件**

step の規則は個別のディレクトリ名を列挙せず、正規表現で書く。まだ作成していない step も、追加した時点で同じ規則の対象になる。

| ID | from | to（違反となる対象） |
|---|---|---|
| `B-20` | `^src/solvers/(step[^/]+)/` | `^src/solvers/step[^/]+/` に一致し、`^src/solvers/$1/` に一致しないもの |
| `B-21` | `^src/solvers/(step[^/]+)/` | `^src/domain/` にも `^src/solvers/$1/` にも一致しないもの |
| `B-22` | `^src/solvers/` に一致しないもの | `^src/solvers/` に一致し、`^src/solvers/index\.ts$` にも `^src/solvers/step[^/]+/index\.ts$` にも一致しないもの |
| `B-30` | `^src/solvers/step5-wasm/` に一致しないもの | `^src/solvers/step5-wasm/pkg/` |

`$1` は、from 側のパスで捕捉した step のディレクトリ名を to 側で参照するグループ参照である。

### 3.5 Wasm 生成物の配置と境界

**配置**

| 項目 | 規定 |
|---|---|
| ソース | `crates/solver-wasm/`（クレート種別は `cdylib` と `rlib`） |
| 生成コマンド | `wasm-pack build`（ターゲットは `web`） |
| 出力先 | `src/solvers/step5-wasm/pkg/` |
| 生成物 | JS グルー（ES モジュール）、型定義（`.d.ts`）、`.wasm` バイナリ |
| Git 管理 | しない（`.gitignore` に明記する） |
| フォーマット・静的解析 | 対象外にする |
| 手による編集 | しない |

- 生成物を step5-wasm の内側に置くのは、バインディングが step5-wasm の内部実装だからである。`B-22` により外からは `step5-wasm/index.ts` しか見えず、追加の規則は `B-30` の 1 本で足りる。
- ターゲットを `web` にするのは、ES モジュールと明示的な初期化関数が得られ、Vite（メインスレッドと Worker の両方）で追加プラグインなしに扱え、Node.js 上のテストでもバイト列を渡して初期化できるからである。

**境界**

- TypeScript から Wasm へ至る経路は `step5-wasm/index.ts` → `step5-wasm/pkg/` の 1 本だけとする（`B-22` `B-30`）。
- TypeScript は `crates/` 配下を import しない（`B-03`）。両者をつなぐのは生成物だけである。
- 依存検査では `pkg/` を参照先として認識するが、その内部はたどらない（生成コードを検査対象にしない）。
- Phase 2 の 2-phase ソルバーも同じ Wasm モジュールに含まれる。TypeScript からは `step5-wasm` の公開入口を通じて呼び、Wasm への経路を 1 本に保つ。

**アダプタ（`step5-wasm`）の要件**

- 初期化は明示的な非同期関数で行う。モジュールの評価時には Wasm を読み込まない。
- 初期化関数は Wasm バイナリの供給元（バイト列、コンパイル済みモジュール、URL）を引数で受け取れるようにする。省略時は生成グルーの既定の解決に任せる。
- アダプタ自身は Node.js 組み込みモジュールを import しない。Node.js 上のテストでは、テストコードが `.wasm` を読み込んで渡す。
- アダプタはアルゴリズムを持たない（レビュー規律）。

**ビルド順序の前提**

生成物は Git 管理外なので、クローン直後には存在しない。型検査、依存検査、テスト、開発サーバーの起動はいずれも Wasm ビルドの完了を前提とする。一括検証（[3.8](#38-機械検証の手段)）は Wasm ビルドを先頭で行う。

### 3.6 テストコード

- テストはソースの隣に `*.test.ts`（`app` と `ui` では `*.test.tsx` も可）として置く。
- テストファイルは、置かれたディレクトリと同じ依存規則に従う。追加で `vitest` と Node.js 組み込みモジュールを import できる。
- 各 step のテストは、`domain` が持つ固定スクランブルと期待値（本書と docs/experiments/README.md のテストベクタ）で自分自身を検証する。step のテストから他 step を import することはできない（`B-20`）。
- 複数の step を比較するテストは `src/bench/` に置く。
- TypeScript と Wasm の呼び出し確認テストは `src/solvers/step5-wasm/` に置く。
- Rust のテストはクレート内に置き、ネイティブ（`cargo test`）で実行する。

### 3.7 Rust クレートの内部構成

`crates/solver-wasm` は 1 つのクレートだが、内部を FFI 境界と純粋計算コアに分ける。コアは `wasm-bindgen` に依存しない Rust コードとし、`cargo test` だけでネイティブに検証できるようにする。

**モジュールと責務**

モジュール名は目安である。層の分け方と依存方向を規範とする。

| モジュール | 層 | 責務 | 依存してよいもの |
|---|---|---|---|
| `lib.rs` | FFI 境界 | `wasm-bindgen` による公開関数。引数の受け取り、コアの呼び出し、結果の詰め替えだけを行う | 下の全モジュール、`wasm-bindgen` |
| `step5` | コア | `step5-wasm` が呼ぶ操作。連続回転と IDDFS | `engine`、`moves` |
| `kociemba` | コア | Phase 2 の 2-phase ソルバー（座標、下界表、探索） | `engine`、`moves` |
| `engine` | コア | 64bit × 2 の状態遷移エンジン。`corners: u64` と `edges: u64` からなる 16 バイトの `Copy` 構造体、Move の適用、完成判定、フェイスレット文字列との相互変換と正当性検証 | `moves` |
| `moves` | コア | Move の数値 ID（0..17）、面と回転量、逆手 | なし |

```
lib.rs（FFI 境界）
  ├─→ step5（連続回転・IDDFS）─┐
  └─→ kociemba（Phase 2）──────┴─→ engine（64bit × 2 の状態遷移）─→ moves（Move ID）
```

`engine` は、`step5` と `kociemba` の両方が共有する基盤である。Phase 1 で検証したエンジンを、Phase 2 がそのまま使う。

正当性の検査は、TypeScript の `domain/cube-input/`（[2.3](#23-各ディレクトリの責務)）と分担する。手動入力のときの検査は `domain/cube-input/` が、解法の直前の正当性検証は `engine` が持つ。どちらも [4.4](#44-キュービーレベルモデル) の正当性条件に従う。2 つの結果が一致することの確かめ方は、`engine` の正当性検証を実装するときに定める（[6 章](#6-後続の実装で確定する事項)）。

**規律**

- R1: `wasm-bindgen` に依存するのは FFI 境界だけとする。
- R2: `engine` は `step5`、`kociemba`、FFI 境界に依存しない。
- R3: `step5` と `kociemba` は互いに依存しない。
- R4: FFI 境界が受け渡すのは、バイト列（`&[u8]` の Move ID 列など）とプリミティブ値だけとする。JS のオブジェクトやコールバックを受け取らない。FFI 境界はロジックを持たない。
- R5: 回転列の適用（反復を含む）と探索は、1 回の FFI 呼び出しの中で完結させる。ループの途中で JS と Wasm の境界をまたがない。
- R6: コアは `cargo test` だけで検証できる。
- R7: クレート内で乱数を生成しない。時間も計測しない。入力は呼び出し側が渡し、計測は `bench` が行う（[docs/experiments/README.md](docs/experiments/README.md#41-共通規約)）。
- R8: Clippy の警告はエラーとして扱う。

R6 と R8 は機械検証する。R1〜R5 と R7 はレビュー規律とする。

**FFI 境界が公開する操作**

| 用途 | 入力 | 出力 |
|---|---|---|
| 連続回転 | Move ID 列、反復回数 | 終状態の 54 フェイスレット |
| 64bit × 2 出力 | Move ID 列、反復回数 | 終状態の `corners` と `edges`（`u64`） |
| IDDFS | スクランブルの Move ID 列、`maxDepth` | `found`、解の Move ID 列、`visitedNodes` |
| 2-phase 解法（Phase 2） | 54 フェイスレット | 解の Move ID 列、または入力が不正である旨 |

**TypeScript と Rust の仕様同期**

次の仕様は両言語で同じでなければならない。定義は本書と docs/experiments/README.md に置き、両側がそれに従う。

| 同期する仕様 | 定義 | TypeScript 側 | Rust 側 |
|---|---|---|---|
| Move の数値 ID（0..17） | [4.1](#41-move-と表記) | `src/domain/` | `moves` |
| フェイスレット形式 | [4.3](#43-フェイスレット表現共通出力形式) | 各 step の出力 | `engine` |
| 64bit × 2 のビットレイアウト | [4.5](#45-64bit--2-ビットレイアウト) | このレイアウトを内部表現にする step | `engine` |
| 探索の試行順と枝刈り | [docs/experiments/README.md](docs/experiments/README.md#43-種目-b-iddfs-最短解探索) | 各 step | `step5` |

同期が保たれていることは、テストベクタと実装の間の比較で確かめる。方法は [docs/experiments/README.md](docs/experiments/README.md#3-等価性検証) で定める。

### 3.8 機械検証の手段

| 検証対象 | 手段 |
|---|---|
| モジュール間の依存（マトリクス、循環、未解決） | dependency-cruiser。型のみの import も検出できるよう、コンパイル前の依存を解析する設定（`tsPreCompilationDeps`）を有効にする |
| DOM などの環境グローバルへの非依存 | TypeScript の型検査（[3.2](#32-実行環境区分) の区分ごと） |
| TypeScript のフォーマットと静的解析 | Biome |
| Rust のフォーマットと静的解析 | rustfmt、Clippy |
| 振る舞い | Vitest、`cargo test` |

これらを 1 つのコマンド（`pnpm check`）で一括実行できるようにする。実行順は、Wasm ビルド → 型検査 → 静的解析 → 依存境界検査 → テストとし、いずれかが失敗したら非ゼロで終了する。依存境界に違反したコードがある場合、このコマンドはエラーになる。

## 4. 共通データ表現と契約（不変仕様）

この章の内容は、すべてのソルバー実装（TypeScript の各 step と Rust）と Phase 2 のアプリに共通の不変仕様である。番号、表、ビット配置のいずれも、実装ごとに変えてはならない。

各節の適用範囲は次のとおりである。

| 節 | 内容 | 適用範囲 |
|---|---|---|
| 4.1 | Move と表記 | 全 step、Rust、UI |
| 4.2 | 共通入出力契約 | 全 step |
| 4.3 | フェイスレット表現 | 全 step の出力、`domain/cube-input/`、Phase 2 の入力 |
| 4.4 | キュービーレベルモデル | 状態をパーツ単位で持つ step、Rust、`domain/cube-input/`（正当性条件の検査） |
| 4.5 | 64bit × 2 ビットレイアウト | このレイアウトを内部表現にする step、Rust |

どの step がどの表現を使うかと、評価の手法（等価性検証、ベンチマークの種目、探索の手順）は、[docs/experiments/README.md](docs/experiments/README.md) で定める。

### 4.1 Move と表記

センターは固定とし、持ち替えやスライスの回転はモデルに含めない。

**面の番号**

| 面 | U | R | F | D | L | B |
|---|---|---|---|---|---|---|
| 番号 | 0 | 1 | 2 | 3 | 4 | 5 |

対面は番号の差が 3 の組（U/D、R/L、F/B）である。

**Move の数値 ID**

Move は面 `f`（0..5）と回転量 `k`（1 = 時計回り 90°、2 = 180°、3 = 反時計回り 90°）の組で、ID は `m = 3f + (k − 1)` とする。時計回りは、その面を外側から正面に見たときの向きである。

| 面 | 時計回り 90° | 180° | 反時計回り 90° |
|---|---|---|---|
| U | U = 0 | U2 = 1 | U' = 2 |
| R | R = 3 | R2 = 4 | R' = 5 |
| F | F = 6 | F2 = 7 | F' = 8 |
| D | D = 9 | D2 = 10 | D' = 11 |
| L | L = 12 | L2 = 13 | L' = 14 |
| B | B = 15 | B2 = 16 | B' = 17 |

- 180° は同じ面の時計回り 90° を 2 回、反時計回り 90° は 3 回適用したものと定義する。
- Move `m` の逆手は `3 × (m div 3) + (2 − m mod 3)` である。
- 手数は HTM（180° 回転も 1 手）で数える。
- Move の列は、TypeScript では `Uint8Array`、Rust では `&[u8]` で受け渡す。各要素は 0..17 である。

**スクランブル表記**

- 1 手は、面の文字（`U` `R` `F` `D` `L` `B`）と接尾辞（なし、`2`、`'`）からなる。接尾辞の `'` は ASCII のアポストロフィである。
- 手と手の間は空白で区切る。空文字列は長さ 0 の列を表す。
- フォーマットは、手を半角スペース 1 個で区切って出力する。
- パースは、1 個以上の空白類（半角スペース、タブ、改行）を区切りとし、先頭と末尾の空白類を無視する。
- パースは、上の 18 通り以外のトークンをエラーにする。エラーは例外ではなく値で返し、最初の不正なトークンとその位置（0 始まりの手数）を含める。
- 列は左から順に適用する。`U R` は U の後に R を適用する。

### 4.2 共通入出力契約

すべての step は同じ契約を満たす。契約の型は `src/domain/` が定義し、各 step は公開入口（`index.ts`）で契約を満たす値を公開する。

| 操作 | 入力 | 出力 |
|---|---|---|
| 準備 | なし | なし。非同期でよい |
| 連続回転 | Move ID 列、反復回数 | 終状態のフェイスレット文字列（[4.3](#43-フェイスレット表現共通出力形式)） |
| IDDFS 最短解探索 | スクランブルの Move ID 列、手数上限 `maxDepth` | `found`（解の有無）、`solution`（Move ID 列）、`visitedNodes`（訪問ノード数） |
| 64bit × 2 出力（拡張） | Move ID 列、反復回数 | 終状態の `corners` と `edges`（[4.5](#45-64bit--2-ビットレイアウト)） |

- 入力は、どの操作も Move ID 列と整数だけである。キューブの状態を外から渡すことはない。開始状態は常に完成状態とする。
- 状態を出力するときは 54 フェイスレット文字列にする。内部表現からの変換は各 step が自前で実装する。`domain` の共通部は変換のロジックを持たない。持つのは、文字列の型、形式（文字数と文字種）の検証、完成状態の定数、テストベクタだけである。
- この 2 点により、各 step は内部表現を自由に選べる。状態の入力形式を解釈する必要もない。
- `domain/cube-input/` は、手動入力の入力状態からフェイスレット文字列を作る（[2.3](#23-各ディレクトリの責務)）。これは step の内部表現からの変換ではなく、この契約の外にある。
- 連続回転と拡張操作は、Move ID 列の全体を、反復回数だけ繰り返して適用する。反復は実装の内側で行い、途中の状態は返さない。反復回数が 1 のときは、列を 1 回適用する。
- 反復回数を入力に持つのは、長い手数を、大きな列を渡さずに 1 回の呼び出しで適用するためである。Wasm の境界では、列は線形メモリへコピーされる。
- 準備は、Wasm のインスタンス化や表の構築に使う。準備以外の操作は同期関数とする。
- 拡張操作は、64bit × 2 のビットレイアウトを内部表現にする実装が持つ。
- 上の表の出力は、対象ソルバー（等価性検証で一致を求める実装）のものである。負の対照（正しく動かないことを示す実装）は、出力の型が異なる（下の「契約の形」）。
- 探索の手順（Move の試行順、枝刈り、訪問ノード数の数え方）と、どの step がどの操作を持つかは、[docs/experiments/README.md](docs/experiments/README.md) で定める。

**契約の形**

契約の具体的な型、名前、関数のシグネチャは、`src/domain/` のコードを正とする。本書が定めるのは次の方針である。

- 契約の値は、関数を並べた読み取り専用のレコードである。クラスにしない。関数は `this` に依存させない。
- 受け渡すデータは読み取り専用として扱う。Move ID 列は `Uint8Array`（[4.1](#41-move-と表記)）を、書き換えられない型で受け取る。64bit × 2 出力は、`bigint` 2 個（`corners` と `edges`）の読み取り専用のレコードとする。
- フェイスレット文字列は、形式（54 文字で、各文字が面の文字）を検証した値だけを、その型として扱う。検証していない文字列とは型で区別する。検証が見るのは形式だけで、状態としての正しさは見ない。
- 対象ソルバーと負の対照を、役割の値と型で区別する。負の対照の契約は、次の 3 点が対象ソルバーと異なる。どの実装が負の対照かと、出力の内容は、[docs/experiments/README.md の 2.2](docs/experiments/README.md#22-step-3-の位置づけ) で定める。
  - IDDFS の操作を持たない。
  - 連続回転は、形式を検証していない文字列を返す。破綻した状態は、形式を満たす文字列に変換できないことがあるためである。
  - 64bit × 2 出力は、`number` 2 個（`corners` と `edges`）の読み取り専用のレコードとする。値の範囲は規定しない。負の値にも、2^53 を超えて 1 刻みで表せない値にもなりうる。
- 契約の値は、自分のソルバー ID を持つ。step では、ディレクトリ名と同じ値にする（[2.2](#22-ディレクトリ構成)）。ソルバー ID の一覧は `domain` が持つ。

**操作の規則**

1. 操作は入力列を書き換えない。入力列を保持しない。
2. 戻り値は、呼び出しごとに新しい値にする。内部の作業領域を指すビューを返さない。
3. 同じ入力には同じ出力を返す。呼び出しの間で状態を持ち越さない。同じ操作を続けて呼んでも結果は変わらない。
4. 準備は何度呼んでもよい（冪等）。2 回目以降は何もしない。準備より前にほかの操作を呼んだときの動作は規定しない。
5. 事前条件（Move ID 列の各要素が 0..17、反復回数が 1 以上の整数、`maxDepth` が 0 以上の整数）は、呼び出す側が保証する。違反したときの動作は規定しない。
6. 負の対照の操作は、内部の状態が破綻していても例外を投げず、値を返す。破綻した値を、出力として提示するためである。

**公開と登録**

- 各 step は、公開入口（`index.ts`）で、契約を満たす値を 1 つ公開する。
- `src/solvers/index.ts`（registry）は、実装済みの step の値を、ソルバー ID の一覧の順（step の番号順）に並べて公開する。未実装の step は含めない。
- registry のテスト（`index.test.ts`）は、並べた値のソルバー ID が一覧に含まれ、重複せず、一覧の順に並ぶことを確かめる。

### 4.3 フェイスレット表現（共通出力形式）

キューブの外形を、54 枚のステッカーの色で表す。どの内部表現からも観測できる形であり、全 step の出力の比較に使う。Kociemba の two-phase アルゴリズムの実装で使われる形式と互換である。

**番号付け**

```
          U1 U2 U3
          U4 U5 U6
          U7 U8 U9
L1 L2 L3  F1 F2 F3  R1 R2 R3  B1 B2 B3
L4 L5 L6  F4 F5 F6  R4 R5 R6  B4 B5 B6
L7 L8 L9  F7 F8 F9  R7 R8 R9  B7 B8 B9
          D1 D2 D3
          D4 D5 D6
          D7 D8 D9
```

- 図は立方体の展開図である。U の上辺は B に、D の上辺は F に接する。L・F・R・B の上辺は U に接する。
- 文字列は 54 文字で、面を U、R、F、D、L、B の順に、各面を 1 番から 9 番の順に並べる。フェイスレット `Xn` の位置は `9 × (X の面番号) + (n − 1)` である。
- 各文字は面の文字（`U` `R` `F` `D` `L` `B`）で、そのステッカーの色がどの面のセンターの色かを表す。
- 各面の 5 番はセンターで、動かない。

完成状態は次の文字列である。

```
UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB
```

**基本 6 手のフェイスレット置換**

時計回り 90° の 6 手を、ステッカーの移動で定義する。`(a b c d)` は、a にあったステッカーが b へ、b のものが c へ、c のものが d へ、d のものが a へ移ることを表す。

```
U  (U1 U3 U9 U7) (U2 U6 U8 U4) (R1 F1 L1 B1) (R2 F2 L2 B2) (R3 F3 L3 B3)
R  (U3 B7 D3 F3) (U6 B4 D6 F6) (U9 B1 D9 F9) (R1 R3 R9 R7) (R2 R6 R8 R4)
F  (U7 R1 D3 L9) (U8 R4 D2 L6) (U9 R7 D1 L3) (F1 F3 F9 F7) (F2 F6 F8 F4)
D  (R7 B7 L7 F7) (R8 B8 L8 F8) (R9 B9 L9 F9) (D1 D3 D9 D7) (D2 D6 D8 D4)
L  (U1 F1 D1 B9) (U4 F4 D4 B6) (U7 F7 D7 B3) (L1 L3 L9 L7) (L2 L6 L8 L4)
B  (U1 L7 D9 R3) (U2 L4 D8 R6) (U3 L1 D7 R9) (B1 B3 B9 B7) (B2 B6 B8 B4)
```

**テストベクタ**

完成状態に Move 列を左から順に適用した結果である。各 step はこの値を再現しなければならない。`domain` はこの表を定数として持つ。

| Move 列 | フェイスレット文字列 |
|---|---|
| （なし） | `UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB` |
| U | `UUUUUUUUUBBBRRRRRRRRRFFFFFFDDDDDDDDDFFFLLLLLLLLLBBBBBB` |
| R | `UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB` |
| F | `UUUUUULLLURRURRURRFFFFFFFFFRRRDDDDDDLLDLLDLLDBBBBBBBBB` |
| D | `UUUUUUUUURRRRRRFFFFFFFFFLLLDDDDDDDDDLLLLLLBBBBBBBBBRRR` |
| L | `BUUBUUBUURRRRRRRRRUFFUFFUFFFDDFDDFDDLLLLLLLLLBBDBBDBBD` |
| B | `RRRUUUUUURRDRRDRRDFFFFFFFFFDDDDDDLLLULLULLULLBBBBBBBBB` |
| R U R' U' | `UULUUFUUFRRUBRRURRFFDFFUFFFDDRDDDDDDBLLLLLLLLBRRBBBBBB` |
| U R F D L B | `BBDBUFLLFURRURBDDLUFRUFRLLBFDRFDRUBBRLFULFBDDFUURBLDDL` |
| U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2 | `UBULURUFURURFRBRDRFUFLFRFDFDFDLDRDBDLULBLFLDLBUBRBLBDB` |

最後の行は、全エッジが反転した状態（superflip）である。

### 4.4 キュービーレベルモデル

状態をパーツ単位で持つ step と Rust は、キューブをコーナー 8 個とエッジ 12 個の位置と向きで表す。Kociemba の two-phase アルゴリズムで使われるキュービーレベル表現と互換にする。番号、向きの定義、基本 6 手の表は、これらの実装で共通とする。

`domain/cube-input/` は、入力されたフェイスレットを、この節の番号、向きの定義、正当性条件に従って検査する。フェイスレットの入力では、条件 1 と 2 は、各色の枚数が合うことと、各位置の色の組が実在するパーツで（コーナーは配色の順を含む）、同じパーツが重複しないことに当たる。Move の適用（合成則と基本 6 手の表）は使わない。

**コーナー（位置とキュービーに共通の番号）**

| 番号 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| 名前 | URF | UFL | ULB | UBR | DFR | DLF | DBL | DRB |
| フェイスレット | U9 R1 F3 | U7 F1 L3 | U1 L1 B3 | U3 B1 R3 | D3 F9 R7 | D1 L9 F7 | D7 B9 L7 | D9 R9 B7 |

**エッジ（位置とキュービーに共通の番号）**

| 番号 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 名前 | UR | UF | UL | UB | DR | DF | DL | DB | FR | FL | BL | BR |
| フェイスレット | U6 R2 | U8 F2 | U4 L2 | U2 B2 | D6 R8 | D2 F8 | D4 L8 | D8 B8 | F6 R4 | F4 L6 | B6 L4 | B4 R6 |

「フェイスレット」の行は、その位置を構成するフェイスレットを、名前の文字順に並べたものである。

**状態**

状態は 4 つの配列で表す。添字は位置、値はその位置にあるキュービーの情報である。データ構造としてどう持つかは各 step が決める。

| 配列 | 長さ | 値 | 意味 |
|---|---|---|---|
| `cp` | 8 | 0..7 | 位置 `i` にあるコーナーキュービーの番号 |
| `co` | 8 | 0..2 | 位置 `i` にあるコーナーキュービーの向き |
| `ep` | 12 | 0..11 | 位置 `i` にあるエッジキュービーの番号 |
| `eo` | 12 | 0..1 | 位置 `i` にあるエッジキュービーの向き |

完成状態は `cp[i] = i`、`ep[i] = i`、`co` と `eo` がすべて 0 である。

**向きの定義**

- コーナー: 各コーナーキュービーは U 色または D 色のステッカーをちょうど 1 枚持つ。これを基準ステッカーと呼ぶ。位置 `i` の 3 つのフェイスレットに、上の表の並び順で 0, 1, 2 と番号を付ける。並び順は、U/D 面のフェイスレットから始めて、その頂点を外側から見て時計回りである。`co[i]` は、位置 `i` にあるキュービーの基準ステッカーが載っているフェイスレットの番号である。
- エッジ: 各エッジキュービーの基準ステッカーは、キュービー名の 1 文字目の面の色のステッカーである（U/D 層のエッジは U/D 色、FR・FL・BL・BR は F/B 色）。位置 `i` の基準フェイスレットは、上の表の 1 番目のフェイスレットである。`eo[i]` は、基準ステッカーが基準フェイスレットにあれば 0、なければ 1 である。

**正当性条件（不変量）**

次の 5 条件をすべて満たす状態だけが、完成状態から回転で到達できる。回転はこの 5 条件を保つ。

1. `cp` は 0..7 の置換である。
2. `ep` は 0..11 の置換である。
3. `co` の総和 mod 3 = 0。
4. `eo` の総和 mod 2 = 0。
5. `cp` の置換の偶奇と `ep` の置換の偶奇が一致する。

到達可能な状態の数は 8! × 12! × 3^7 × 2^11 ÷ 2 = 43,252,003,274,489,856,000 である。

**Move の適用（合成則）**

Move `M` も状態と同じ 4 配列で表す。`M.cp[i] = j` は「回転後に位置 `i` へ来るのは、回転前に位置 `j` にあったキュービー」を意味し、`M.co[i]` はその移動で加わるねじれを意味する。状態 `s` に `M` を適用した結果 `s'` は次のとおりである。

```
s'.cp[i] = s.cp[M.cp[i]]
s'.co[i] = (s.co[M.cp[i]] + M.co[i]) mod 3      (i = 0..7)
s'.ep[i] = s.ep[M.ep[i]]
s'.eo[i] = (s.eo[M.ep[i]] + M.eo[i]) mod 2      (i = 0..11)
```

**基本 6 手の表**

```
U  cp = [3, 0, 1, 2, 4, 5, 6, 7]                 co = [0, 0, 0, 0, 0, 0, 0, 0]
   ep = [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11]   eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

R  cp = [4, 1, 2, 0, 7, 5, 6, 3]                 co = [2, 0, 0, 1, 1, 0, 0, 2]
   ep = [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0]   eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

F  cp = [1, 5, 2, 3, 0, 4, 6, 7]                 co = [1, 2, 0, 0, 2, 1, 0, 0]
   ep = [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11]   eo = [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0]

D  cp = [0, 1, 2, 3, 5, 6, 7, 4]                 co = [0, 0, 0, 0, 0, 0, 0, 0]
   ep = [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11]   eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

L  cp = [0, 2, 6, 3, 4, 1, 5, 7]                 co = [0, 1, 2, 0, 0, 2, 1, 0]
   ep = [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11]   eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

B  cp = [0, 1, 3, 7, 4, 5, 2, 6]                 co = [0, 0, 1, 2, 0, 0, 2, 1]
   ep = [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7]   eo = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]
```

この定義では、コーナーの向きを変えるのは R・F・L・B の 90° 回転だけ、エッジの向きを変えるのは F・B の 90° 回転だけである。この表は [4.3](#43-フェイスレット表現共通出力形式) のフェイスレット置換と同じ回転を表す。

**フェイスレット文字列への変換**

- センター（各面の 5 番）には、その面の文字を置く。
- コーナーの位置 `i` にキュービー `j = cp[i]` が向き `o = co[i]` であるとき、`n = 0, 1, 2` について、位置 `i` の `(n + o) mod 3` 番目のフェイスレットに、キュービー `j` の名前の `n` 文字目を置く。
- エッジの位置 `i` にキュービー `j = ep[i]` が向き `o = eo[i]` であるとき、`n = 0, 1` について、位置 `i` の `(n + o) mod 2` 番目のフェイスレットに、キュービー `j` の名前の `n` 文字目を置く。

### 4.5 64bit × 2 ビットレイアウト

キュービーレベルの状態を符号なし 64bit 整数 2 個（`corners`, `edges` の順）に格納するレイアウトを定める。Rust の `engine` と、TypeScript の一部の step が、このレイアウトを内部表現にする。

Rust では `u64`、TypeScript では `bigint`（0 以上 2^64 未満）で表す。Wasm 境界では `u64` と `bigint` が対応する。`bigint` を使うので、TypeScript のコンパイルターゲットは ES2020 以上とする。

実験で負の対照にする実装だけは、2 ワードを `number` で持つ。その値は、このレイアウトの値として正しいとは限らず、下の正準性も成り立たない（[docs/experiments/README.md の 2.2](docs/experiments/README.md#22-step-3-の位置づけ)）。

このレイアウトは一部の step の内部表現であり、全 step に共通の入出力形式ではない。共通の出力形式はフェイスレット文字列（[4.3](#43-フェイスレット表現共通出力形式)）である。

**ビット配置**

どちらのワードも、位置 `i` の情報を 5bit のスロットに入れ、スロット `i` を bit `5i`〜`5i+4` に置く。bit 0 が最下位である。

| ワード | スロット数 | スロット内の下位 | スロット内の上位 | 未使用ビット |
|---|---|---|---|---|
| `corners` | 8 | bit 0〜2: `cp[i]` | bit 3〜4: `co[i]` | bit 40〜63 |
| `edges` | 12 | bit 0〜3: `ep[i]` | bit 4: `eo[i]` | bit 60〜63 |

```
corners = Σ (i = 0..7)   ((co[i] << 3) | cp[i]) << (5 * i)
edges   = Σ (i = 0..11)  ((eo[i] << 4) | ep[i]) << (5 * i)
```

**正準性**

- 未使用ビットは常に 0 とする。
- `corners` のスロット上位 2bit に 3 を入れない。`edges` のスロット下位 4bit に 12〜15 を入れない。
- これにより、2 つの状態が等しいことと、2 ワードの組が等しいことが同値になる。このレイアウトを使う実装どうしの出力は、ビット単位で比較できる。

**テストベクタ**

完成状態に Move 列を左から順に適用した結果である。このレイアウトを内部表現にする実装は、この値を再現しなければならない（実験で負の対照にする実装を除く）。

| Move 列 | Move ID 列 | `corners` | `edges` |
|---|---|---|---|
| （なし） | — | `0x0000_0039_8A41_8820` | `0x05A9_2839_8A41_8820` |
| U | 0 | `0x0000_0039_8A41_0403` | `0x05A9_2839_8A41_0403` |
| R | 3 | `0x0000_0099_8AF4_0834` | `0x0029_2439_8AB1_8828` |
| F | 6 | `0x0000_0039_9901_8AA9` | `0x05AA_B139_B041_8B20` |
| D | 9 | `0x0000_0021_CC51_8820` | `0x05A9_2821_CC51_8820` |
| L | 12 | `0x0000_003B_6241_D940` | `0x0598_483A_4A41_A820` |
| B | 15 | `0x0000_0074_8A4B_AC20` | `0x0BCD_28D1_8A4D_8820` |
| R U R' U' | 3, 0, 5, 2 | `0x0000_0039_8B09_0C34` | `0x05A9_2339_8A40_0828` |
| U R F D L B | 0, 3, 6, 9, 12, 15 | `0x0000_00B0_9B72_4D28` | `0x0DC8_30BD_4D49_AB28` |
| U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2 | 0, 4, 6, 15, 3, 16, 3, 1, 12, 16, 3, 2, 11, 4, 6, 5, 12, 16, 1, 7 | `0x0000_0039_8A41_8820` | `0x0DEB_38BD_AB49_CA30` |

最後の行（superflip）では、`corners` は完成状態と同じになる。

## 5. 配信ヘッダ方針

Cloudflare Pages での静的配信を想定し、`public/_headers` でヘッダを定める。

**方針: 最初からクロスオリジン分離を有効にする**

```
/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  X-Content-Type-Options: nosniff
```

理由は次の 3 点である。

1. クロスオリジン分離の下では `performance.now()` の分解能が上がり、計測の精度が良くなる（程度はブラウザによる）。
2. `SharedArrayBuffer` と Wasm スレッドを将来使えるようにしておく。
3. 後から有効にすると、他オリジンのリソースへの依存が壊れる。最初から制約として課しておく。

**この方針に伴う制約**

- 実行時に他オリジンのリソース（フォント、スクリプト、画像、Wasm）を読み込まない。必要なアセットはすべて同梱する。
- 開発サーバーとプレビューサーバーも同じ 2 ヘッダを返し、本番と条件を揃える。
- 実行時の `crossOriginIsolated` の値は、計測条件として記録する（[docs/experiments/README.md](docs/experiments/README.md#5-実験サイクルと記録)）。
- `SharedArrayBuffer` と Wasm スレッドの利用そのものは、現在の構成に含めない。導入するときは本書を改訂する。

ハッシュ付きアセット（`/assets/*`）に長期キャッシュのヘッダを付けるかどうかは任意とする。

## 6. 後続の実装で確定する事項

次の項目は本書ではまだ定めていない。該当する実装を行うときに確定し、本書へ追記する。

| 項目 | 確定する内容 |
|---|---|
| FFI の戻り値 | 複数の値を返す操作での、結果の詰め方 |
| Phase 2 の仕様 | 2-phase の座標・下界表・打ち切り条件、色分類の方式、3D 表示の構成、計測の実行中に 3D Solver & Scanner へ切り替えたときの 3D 描画とカメラの扱い、`domain/cube-input/` の検査と `engine` の正当性検証が一致することの確かめ方 |
| `src/app/` に残る画面部品の移行 | Benchmark Lab の画面部品を `src/app/benchmark-lab/` から `src/ui/benchmark-lab/` へ移す範囲。ページの枠と、ビューの切り替えの操作部の見た目を、`src/app/` の共通部から `src/ui/` の共通部へ移す範囲。`ui` は `workers` を import できないので、計測結果の型を画面部品へ渡す方法 |

実験に固有の未確定事項は、[docs/experiments/README.md](docs/experiments/README.md#6-後続の-step-で確定する事項) に置く。
