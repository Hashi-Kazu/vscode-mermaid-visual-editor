# ADR 0010: EditorPanel の一意性スコープを拡張機能全体からドキュメント単位へ改定

**日付**: 2026-07-28（v2.18.0）
**ステータス**: 採用済み
**確信度**: 高

---

## コンテキスト

ADR 0003 で `GanttPanel`/`FlowchartPanel` を単一の `EditorPanel` へ統合した際、その一意性スコープは「拡張機能全体で1枚」だった（`static currentPanel`）。そのため、複数の Mermaid ファイルを開いて `mermaid.openGantt` / `openFlowchart` / `openEditor` を実行すると、新しいパネルは作られず既存パネルの対象文書が差し替わるだけだった。ユーザーが複数ファイルを並行編集したい場合、常に最後に開いたファイルしか表示できず、ファイルを切り替えるたびに手動で `createOrShow` を呼び直す必要があった。

## 決定

`EditorPanel` の一意性スコープを「拡張機能全体で1枚」から「対象ドキュメント（URI）ごとに1枚」へ変更する。ファイルごとのインスタンス管理は VS Code API に依存しない純粋な台帳 `src/panelRegistry.ts`（`documentKey` / `PanelRegistry<T>`）に分離し、ユニットテスト（`test/panelRegistry.test.ts`）で検証する。

- `createOrShow` は対象ファイルの既存パネルがあれば reveal のみ行う。`preferredType` が既存の種別と異なる場合のみ、既存の安全な文書内種別切替経路（`_requestDocumentSwitch`、R-C10-05/06）を使って種別を切り替える。既存パネルが無ければ新規作成して台帳に登録する。
- `followActiveDocument` は対応するパネルが存在する場合のみそれを前面表示（`preserveFocus`）し、存在しない場合は何もしない（新規パネルを作らず、他ファイルのパネルの対象文書も奪わない）。
- `dispose()` は台帳から自分自身のインスタンスだけを条件付きで削除する（`PanelRegistry.deleteIf`）。これにより、同一ファイルに対する古いパネルの遅延 dispose が、既に登録済みの新しいパネルのエントリを誤って消す事故を防ぐ。

Gantt と Flowchart が1つの `EditorPanel`（1つの `WebviewPanel`）を共有するという ADR 0003 の核心（ダイアグラム種別ごとに別パネルを作らない）は維持する。今回変更するのは「同一ファイルに対して1パネル」という一意性の"スコープ"であり、"Gantt/Flowchart 統合"という構造そのものではない。

## 理由

複数の Mermaid ファイルを同時に開いて編集したいという要求（US-C11）に対し、拡張機能全体で1枚のパネルという制約はユーザー体験上のボトルネックだった。ファイルごとの独立パネルにすることで、ADR 0006 の楽観的同時実行制御・ADR 0005 の遅延分離ポリシーは各パネル内でそれぞれ独立に機能し、異なるファイル間の書き込み競合という新しい問題も生じない（各パネルは自分の対象文書だけを監視・書き込みするため）。

## 捨てた選択肢

- **現状維持（拡張機能全体で1枚）**: 複数ファイル同時編集ができないままとなり、US-C11 の要求を満たせない。
- **パネルをファイルごとに完全に独立したクラスとして再実装**: 状態管理・HTML構築・メッセージハンドリングの大部分が同一のため、既存の `EditorPanel` クラスをそのままインスタンス化する方が変更が最小で、ADR 0003 の統合構造を維持できる。

## 影響

- `EditorPanel.currentPanel`（`static`）を廃止し、`EditorPanel._panels`（`PanelRegistry<EditorPanel>`、`static`）へ置換。
- 新規ファイル `src/panelRegistry.ts` を追加（`documentKey` / `PanelRegistry<T>`）。VS Code API に依存しないため `conflictDetection.ts` 等と同じ方針でユニットテスト可能。
- ADR 0003 の「影響」に、一意性スコープの改定について本 ADR への参照を追記。
- `docs/requirements-usdm.md` に R-C11（ファイル単位ビューアパネル）を新設し、R-G01-02・R-F01-02・R-C10 を「同一ファイルに対して」の条件を明示する形へ改訂。
