// アプリケーション状態の管理（保存・読込・購読）
// State management for the booth designer.

const STORAGE_KEY = 'booth-designer-state-v1';

export function defaultState() {
  return {
    booth: {
      width: 6,        // 間口 W (m, X axis)
      depth: 3,        // 奥行 D (m, Z axis)
      wallHeight: 2.5, // 壁高さ (m, Y axis)
      wallThickness: 0.08,
      wallColor: '#f2f2f0',
      floorColor: '#b9c2cc',
    },
    walls: {
      back: true,
      left: true,
      right: false,
      front: false,
    },
    corners: {
      backLeft: false,
      backRight: false,
      frontLeft: false,
      frontRight: false,
      inset: 0.8, // 各辺のカット幅 (m)
    },
    furniture: [], // { id, type, x, z, rotation(deg), color }
    ui: {
      grid: true,
      dims: true,
    },
  };
}

let state = load() || defaultState();
let nextId = computeNextId(state);
const listeners = new Set();

function computeNextId(s) {
  return s.furniture.reduce((m, f) => Math.max(m, f.id), 0) + 1;
}

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// type: 'booth' | 'walls' | 'corners' | 'furniture' | 'ui' — どの領域が変わったか
export function emit(type, detail) {
  for (const fn of listeners) fn(type, detail);
  persist();
}

export function newFurnitureId() {
  return nextId++;
}

// ---- 保存・永続化 -------------------------------------------------
function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {
    /* ストレージ不可の環境では黙って無視 */
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return migrate(JSON.parse(raw));
  } catch (_) {
    return null;
  }
}

// 旧データに新しいキーが無くても落ちないよう既定値で補完する
function migrate(s) {
  const d = defaultState();
  return {
    booth: { ...d.booth, ...(s.booth || {}) },
    walls: { ...d.walls, ...(s.walls || {}) },
    corners: { ...d.corners, ...(s.corners || {}) },
    furniture: Array.isArray(s.furniture) ? s.furniture : [],
    ui: { ...d.ui, ...(s.ui || {}) },
  };
}

export function replaceState(next) {
  state = migrate(next);
  nextId = computeNextId(state);
  emit('all');
}

export function resetState() {
  state = defaultState();
  nextId = 1;
  emit('all');
}

export function exportJSON() {
  return JSON.stringify(state, null, 2);
}
