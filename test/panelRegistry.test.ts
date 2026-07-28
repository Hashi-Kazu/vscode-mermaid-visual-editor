import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentKey, PanelRegistry } from '../src/panelRegistry';

// R-C11-01/02/04: ファイル単位ビューアパネルの台帳ロジック

test('documentKey returns distinct keys per file', () => {
  const uriA = { toString: () => 'file:///a/gantt.md' };
  const uriB = { toString: () => 'file:///b/flowchart.md' };
  assert.equal(documentKey(uriA), 'file:///a/gantt.md');
  assert.equal(documentKey(uriB), 'file:///b/flowchart.md');
  assert.notEqual(documentKey(uriA), documentKey(uriB));
});

test('registry keeps independent entries per document key', () => {
  const registry = new PanelRegistry<{ id: string }>();
  const panelA = { id: 'panelA' };
  const panelB = { id: 'panelB' };

  registry.set('key-a', panelA);
  registry.set('key-b', panelB);

  assert.equal(registry.size, 2);
  assert.equal(registry.get('key-a'), panelA);
  assert.equal(registry.get('key-b'), panelB);
});

test('registry returns existing entry for same key', () => {
  const registry = new PanelRegistry<{ id: string }>();
  const panel = { id: 'panel' };
  registry.set('key-a', panel);

  const existing = registry.get('key-a');
  assert.equal(existing, panel);
  assert.equal(registry.has('key-a'), true);
  // Re-fetching for the same key must not require creating a new instance.
  assert.equal(registry.get('key-a'), panel);
});

test('deleteIf removes only the registered instance', () => {
  const registry = new PanelRegistry<{ id: string }>();
  const original = { id: 'original' };
  const other = { id: 'other' };
  registry.set('key-a', original);

  // A stale/late dispose from a different instance must not evict the
  // currently registered one.
  assert.equal(registry.deleteIf('key-a', other), false);
  assert.equal(registry.get('key-a'), original);
  assert.equal(registry.size, 1);

  // Deleting with the actual registered instance succeeds and removes it.
  assert.equal(registry.deleteIf('key-a', original), true);
  assert.equal(registry.has('key-a'), false);
  assert.equal(registry.size, 0);
});
