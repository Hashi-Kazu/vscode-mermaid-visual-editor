// Pure, VS Code API-independent registry for tracking one panel instance per
// document. Kept separate from editorPanel.ts (like conflictDetection.ts /
// svgExport.ts / backupNaming.ts) so the identity/lifecycle rules can be unit
// tested without a vscode host.

/** Stable per-document key derived from a URI's string representation. */
export function documentKey(uri: { toString(): string }): string {
  return uri.toString();
}

/**
 * Tracks at most one value (panel instance) per document key. `deleteIf` is
 * the important primitive here: it only removes an entry when the caller's
 * instance is still the one registered, so a stale/late `dispose()` from an
 * old panel (e.g. during a fast reopen) can never evict a newer panel that
 * has already taken its place in the registry.
 */
export class PanelRegistry<T> {
  private readonly _map = new Map<string, T>();

  get(key: string): T | undefined {
    return this._map.get(key);
  }

  set(key: string, value: T): void {
    this._map.set(key, value);
  }

  has(key: string): boolean {
    return this._map.has(key);
  }

  /**
   * Removes the entry at `key` only if it is currently `value`. Returns true
   * if it removed the entry, false if the key was absent or held a different
   * value (in which case the registry is left untouched).
   */
  deleteIf(key: string, value: T): boolean {
    if (this._map.get(key) !== value) return false;
    this._map.delete(key);
    return true;
  }

  get size(): number {
    return this._map.size;
  }

  values(): T[] {
    return Array.from(this._map.values());
  }
}
