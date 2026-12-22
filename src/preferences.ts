/** Settings and unlocks kept in this browser between visits. */
export function readPreference(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null; // storage can be blocked, or hold something unreadable
  }
}

export function savePreference(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // the choice still holds for this visit
  }
}
