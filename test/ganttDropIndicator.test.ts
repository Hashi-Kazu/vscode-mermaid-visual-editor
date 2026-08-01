import { test } from 'node:test';
import assert from 'node:assert/strict';

// R-G09-01 / R-G09-03: 空/折りたたみセクションへのドラッグ時、ドロップ位置
// インジケータ(青線)がセクション行の下端(＝先頭タスク挿入位置)に描画されること。
//
// media/gantt.js はwebview上でacquireVsCodeApi()/documentへ依存するIIFEのため、
// Node環境向けの最小DOMモックとグローバルスタブを与えてから require し、
// テスト専用フック(module.exports)経由でfindDropTarget()と内部状態を直接検証する。

type Rect = { top: number; left: number; right: number; bottom: number; width: number; height: number; x: number; y: number };

function mockRect(top: number, height: number): Rect {
  return { top, left: 0, right: 200, bottom: top + height, width: 200, height, x: 0, y: top };
}

function makeMockEl(rect: Rect = mockRect(0, 0)): any {
  const styleStore: Record<string, string> = {};
  const classSet = new Set<string>();
  const elLike: any = {
    style: new Proxy(styleStore, {
      get: (t, p: string) => (p in t ? t[p] : ''),
      set: (t, p: string, v) => { t[p] = String(v); return true; },
    }),
    classList: {
      add: (...cls: string[]) => cls.forEach(c => classSet.add(c)),
      remove: (...cls: string[]) => cls.forEach(c => classSet.delete(c)),
      contains: (c: string) => classSet.has(c),
      toggle: (c: string) => (classSet.has(c) ? classSet.delete(c) : classSet.add(c)),
    },
    dataset: {},
    children: [],
    childNodes: [],
    value: '',
    checked: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    parentElement: null,
    getBoundingClientRect: () => rect,
    addEventListener: () => {},
    removeEventListener: () => {},
    appendChild: (c: unknown) => c,
    removeChild: () => {},
    remove: () => {},
    setAttribute: () => {},
    removeAttribute: () => {},
    getAttribute: () => null,
    querySelector: () => makeMockEl(),
    querySelectorAll: () => [],
    closest: () => null,
    focus: () => {},
    blur: () => {},
    click: () => {},
    select: () => {},
    scrollIntoView: () => {},
  };
  return elLike;
}

function installGlobalDomStubs() {
  const g = globalThis as any;
  g.document = {
    body: makeMockEl(),
    documentElement: makeMockEl(),
    getElementById: () => makeMockEl(),
    createElement: () => makeMockEl(),
    createElementNS: () => makeMockEl(),
    querySelector: () => makeMockEl(),
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  g.window = {
    innerWidth: 1024,
    innerHeight: 768,
    devicePixelRatio: 1,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  g.acquireVsCodeApi = () => ({
    postMessage: () => {},
    getState: () => null,
    setState: () => {},
  });
}

function loadGanttModule(): any {
  installGlobalDomStubs();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('../media/gantt.js');
}

test('findDropTarget: 空セクションへのドラッグはセクション行を before/sectionDrop で返す', () => {
  const gantt = loadGanttModule();

  const sectionEl = makeMockEl(mockRect(0, 28)); // セクション見出し行: y 0-28
  const ganttData = { sections: [{ name: 'S1', tasks: [] }] };
  const rowIndex = [{ type: 'section', si: 0, el: sectionEl }];

  gantt.__setTestState({ ganttData, rowIndex, collapsedSections: [] });

  const target = gantt.findDropTarget(14); // セクション行の中央にカーソル
  assert.ok(target);
  assert.equal(target.si, 0);
  assert.equal(target.ti, 0);
  assert.equal(target.position, 'before');
  assert.equal(target.sectionDrop, true);
  assert.equal(target.el, sectionEl);
});

test('findDropTarget: 折りたたみ中セクション(タスクあり)もセクション行を sectionDrop で返す', () => {
  const gantt = loadGanttModule();

  const sectionEl = makeMockEl(mockRect(0, 28));
  const ganttData = { sections: [{ name: 'S1', tasks: [{ id: 't1' }, { id: 't2' }] }] };
  const rowIndex = [{ type: 'section', si: 0, el: sectionEl }];

  gantt.__setTestState({ ganttData, rowIndex, collapsedSections: [0] });

  const target = gantt.findDropTarget(20);
  assert.ok(target);
  assert.equal(target.sectionDrop, true);
  assert.equal(target.ti, 2); // sec.tasks.length
  assert.equal(target.position, 'before');
  assert.equal(target.el, sectionEl);
});

test('青線のtop座標計算: sectionDropはrect.bottomを使う(修正後の分岐)', () => {
  // onReorderMove() 内の実際の計算式(media/gantt.js)と同一の式を用いて検証する。
  // ind.style.top = (target.sectionDrop || target.position === 'after' ? rect.bottom : rect.top) - 1 + 'px';
  const computeTop = (target: { sectionDrop?: boolean; position: string }, rect: Rect) =>
    (target.sectionDrop || target.position === 'after' ? rect.bottom : rect.top) - 1;

  const rect = mockRect(100, 28); // top=100, bottom=128

  // 空/折りたたみセクションへのドロップ: 見出し行の下端(=先頭タスク位置)を指す。
  assert.equal(computeTop({ sectionDrop: true, position: 'before' }, rect), 127);

  // 通常タスクの手前(before): 従来どおり行の上端。
  assert.equal(computeTop({ position: 'before' }, rect), 99);

  // 通常タスクの直後(after): 従来どおり行の下端。
  assert.equal(computeTop({ position: 'after' }, rect), 127);
});

test('media/gantt.js のonReorderMoveがsectionDropを考慮した分岐式になっている', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'media', 'gantt.js'), 'utf8');
  assert.match(
    src,
    /target\.sectionDrop \|\| target\.position === 'after' \? rect\.bottom : rect\.top/,
  );
});
