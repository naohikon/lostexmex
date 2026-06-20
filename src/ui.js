// UI配線: DOM操作パネルと状態・3Dシーンを接続する
// Wires the DOM control panel to state and the 3D scene.
import { getState, emit, subscribe, replaceState, resetState, exportJSON } from './state.js';
import { catalogList, label } from './furniture.js';

const $ = (id) => document.getElementById(id);

const WALL_SWATCHES = ['#f2f2f0', '#ffffff', '#1f2937', '#0f4c81', '#b3261e', '#c79a3a', '#2f7d4f'];

export function initUI(scene) {
  bindSceneForRefresh(scene);
  setupAccordion();
  setupBoothSize();
  setupWalls();
  setupCorners();
  setupColors();
  setupCatalog(scene);
  setupSelected(scene);
  setupViewToolbar(scene);
  setupFooter(scene);

  scene.onSelect = (id) => renderSelected(id);
  scene.onChange = (id) => { if (id === currentSelId) renderSelected(id); };

  // 状態 → 3D 再描画
  scene.rebuildBooth();
  scene.syncFurniture();
  syncAllInputs();
  scene.setView('persp');

  // 什器の増減などに合わせて HUD を更新
  subscribe(() => updateHud());

  // 状態変更を購読して必要な部分だけ再描画
  // (UI入力ハンドラ内から emit するので、ここでは描画反映のみ担う)
}

// ---- アコーディオン開閉 ----
function setupAccordion() {
  document.querySelectorAll('.panel__title').forEach((t) => {
    t.addEventListener('click', () => {
      const p = t.parentElement;
      p.setAttribute('data-open', p.getAttribute('data-open') === 'true' ? 'false' : 'true');
    });
  });
}

// ---- 双方向バインド（range ⇄ number）----
function bindNumber(rangeId, numId, get, set, after) {
  const range = $(rangeId), num = $(numId);
  const apply = (v) => {
    const val = clampToInput(range, parseFloat(v));
    set(val);
    range.value = val;
    num.value = val;
    after && after();
  };
  range.addEventListener('input', (e) => apply(e.target.value));
  num.addEventListener('input', (e) => apply(e.target.value));
  return { range, num, set: (v) => { range.value = v; num.value = v; } };
}

function clampToInput(el, v) {
  if (Number.isNaN(v)) v = parseFloat(el.min) || 0;
  const min = parseFloat(el.min), max = parseFloat(el.max);
  if (!Number.isNaN(min)) v = Math.max(min, v);
  if (!Number.isNaN(max)) v = Math.min(max, v);
  return v;
}

// ---- ① ブースサイズ ----
let sizeBinders = {};
function setupBoothSize() {
  sizeBinders.width = bindNumber('boothWidth', 'boothWidthNum',
    () => getState().booth.width, (v) => { getState().booth.width = v; },
    () => { emit('booth'); refreshBooth(); });
  sizeBinders.depth = bindNumber('boothDepth', 'boothDepthNum',
    () => getState().booth.depth, (v) => { getState().booth.depth = v; },
    () => { emit('booth'); refreshBooth(); });

  document.querySelectorAll('.chip[data-size]').forEach((b) => {
    b.addEventListener('click', () => {
      const [w, d] = b.dataset.size.split(',').map(Number);
      getState().booth.width = w;
      getState().booth.depth = d;
      sizeBinders.width.set(w);
      sizeBinders.depth.set(d);
      emit('booth'); refreshBooth();
    });
  });
}

// ---- ② 外周壁面 ----
let wallBinders = {};
function setupWalls() {
  document.querySelectorAll('#wallGrid input[data-wall]').forEach((cb) => {
    cb.addEventListener('change', () => {
      getState().walls[cb.dataset.wall] = cb.checked;
      emit('walls'); refreshBooth();
    });
  });
  wallBinders.height = bindNumber('wallHeight', 'wallHeightNum',
    () => getState().booth.wallHeight, (v) => { getState().booth.wallHeight = v; },
    () => { emit('booth'); refreshBooth(); });
  wallBinders.thick = bindNumber('wallThickness', 'wallThicknessNum',
    () => getState().booth.wallThickness, (v) => { getState().booth.wallThickness = v; },
    () => { emit('booth'); refreshBooth(); });
}

// ---- ③ 45°コーナーパネル ----
let cornerBinder;
function setupCorners() {
  document.querySelectorAll('#cornerGrid input[data-corner]').forEach((cb) => {
    cb.addEventListener('change', () => {
      getState().corners[cb.dataset.corner] = cb.checked;
      emit('corners'); refreshBooth();
    });
  });
  cornerBinder = bindNumber('cornerInset', 'cornerInsetNum',
    () => getState().corners.inset, (v) => { getState().corners.inset = v; },
    () => { emit('corners'); refreshBooth(); });
}

// ---- ④ カラー ----
function setupColors() {
  $('wallColor').addEventListener('input', (e) => {
    getState().booth.wallColor = e.target.value; emit('booth'); refreshBooth();
  });
  $('floorColor').addEventListener('input', (e) => {
    getState().booth.floorColor = e.target.value; emit('booth'); refreshBooth();
  });
  const sw = $('wallSwatches');
  WALL_SWATCHES.forEach((c) => {
    const d = document.createElement('div');
    d.className = 'swatch';
    d.style.background = c;
    d.title = c;
    d.addEventListener('click', () => {
      getState().booth.wallColor = c;
      $('wallColor').value = c;
      emit('booth'); refreshBooth();
    });
    sw.appendChild(d);
  });
}

// ---- ⑤ 什器カタログ ----
function setupCatalog(scene) {
  const root = $('catalog');
  catalogList().forEach((item) => {
    const b = document.createElement('button');
    b.className = 'cat-item';
    b.innerHTML = `<span class="ic">${item.icon}</span><span>${item.label}</span>`;
    b.addEventListener('click', () => {
      scene.addFurniture(item.type);
      scene.syncFurniture();
    });
    root.appendChild(b);
  });
}

// ---- 選択中の什器 ----
let selBinders = {};
let currentSelId = null;
function setupSelected(scene) {
  const set = (key, v) => {
    const item = getState().furniture.find((f) => f.id === currentSelId);
    if (!item) return;
    item[key] = v;
    emit('furniture', { moved: currentSelId });
    scene.syncFurniture();
  };
  selBinders.x = bindNumber('selX', 'selXNum', null, (v) => set('x', v));
  selBinders.z = bindNumber('selZ', 'selZNum', null, (v) => set('z', v));
  selBinders.rot = bindNumber('selRot', 'selRotNum', null, (v) => set('rotation', v));
  $('selColor').addEventListener('input', (e) => set('color', e.target.value));

  $('deleteBtn').addEventListener('click', () => {
    if (currentSelId == null) return;
    const st = getState();
    st.furniture = st.furniture.filter((f) => f.id !== currentSelId);
    emit('furniture', { removed: currentSelId });
    scene.select(null);
    scene.syncFurniture();
  });

  $('duplicateBtn').addEventListener('click', () => {
    const src = getState().furniture.find((f) => f.id === currentSelId);
    if (!src) return;
    const id = scene.addFurniture(src.type);
    const copy = getState().furniture.find((f) => f.id === id);
    Object.assign(copy, { x: src.x + 0.4, z: src.z + 0.4, rotation: src.rotation, color: src.color });
    emit('furniture', { added: id });
    scene.syncFurniture();
    renderSelected(id);
  });
}

function renderSelected(id) {
  currentSelId = id;
  const panel = $('selectedPanel');
  if (id == null) { panel.hidden = true; return; }
  const item = getState().furniture.find((f) => f.id === id);
  if (!item) { panel.hidden = true; return; }

  panel.hidden = false;
  panel.setAttribute('data-open', 'true');
  $('selName').textContent = label(item.type);

  const { booth } = getState();
  configRange($('selX'), -booth.width / 2, booth.width / 2);
  configRange($('selXNum'), -booth.width / 2, booth.width / 2);
  configRange($('selZ'), -booth.depth / 2, booth.depth / 2);
  configRange($('selZNum'), -booth.depth / 2, booth.depth / 2);

  selBinders.x.set(item.x);
  selBinders.z.set(item.z);
  selBinders.rot.set(item.rotation);
  $('selColor').value = item.color;
}

function configRange(el, min, max) {
  el.min = round1(min); el.max = round1(max);
}

// ---- 視点ツールバー ----
function setupViewToolbar(scene) {
  const vbtns = document.querySelectorAll('.vbtn[data-view]');
  vbtns.forEach((b) => {
    b.addEventListener('click', () => {
      vbtns.forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      scene.setView(b.dataset.view);
    });
  });
  document.querySelector('.vbtn[data-view="persp"]').classList.add('active');

  $('gridToggle').addEventListener('click', (e) => {
    const ui = getState().ui;
    ui.grid = !ui.grid;
    scene.setGrid(ui.grid);
    e.target.classList.toggle('active', ui.grid);
    emit('ui');
  });
  $('dimToggle').addEventListener('click', (e) => {
    const ui = getState().ui;
    ui.dims = !ui.dims;
    scene.rebuildDims();
    e.target.classList.toggle('active', ui.dims);
    emit('ui');
  });
}

// ---- フッター（保存・読込・画像・リセット）----
function setupFooter(scene) {
  $('saveBtn').addEventListener('click', () => {
    download('booth-design.json', exportJSON(), 'application/json');
  });
  $('loadBtn').addEventListener('click', () => $('loadInput').click());
  $('loadInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        replaceState(JSON.parse(reader.result));
        refreshBooth();
        scene.syncFurniture();
        scene.select(null);
        syncAllInputs();
      } catch (err) {
        alert('読込に失敗しました: ' + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
  $('shotBtn').addEventListener('click', () => {
    download('booth-view.png', scene.screenshot(), null, true);
  });
  $('resetBtn').addEventListener('click', () => {
    if (!confirm('設計を初期状態に戻します。よろしいですか？')) return;
    resetState();
    refreshBooth();
    scene.syncFurniture();
    scene.select(null);
    syncAllInputs();
  });
}

// ---- 共通: 全入力欄を現在の状態へ同期 ----
function syncAllInputs() {
  const st = getState();
  sizeBinders.width.set(st.booth.width);
  sizeBinders.depth.set(st.booth.depth);
  wallBinders.height.set(st.booth.wallHeight);
  wallBinders.thick.set(st.booth.wallThickness);
  cornerBinder.set(st.corners.inset);
  $('wallColor').value = st.booth.wallColor;
  $('floorColor').value = st.booth.floorColor;
  document.querySelectorAll('#wallGrid input[data-wall]').forEach((cb) => {
    cb.checked = !!st.walls[cb.dataset.wall];
  });
  document.querySelectorAll('#cornerGrid input[data-corner]').forEach((cb) => {
    cb.checked = !!st.corners[cb.dataset.corner];
  });
  $('gridToggle').classList.toggle('active', st.ui.grid);
  $('dimToggle').classList.toggle('active', st.ui.dims);
  updateHud();
}

// ブース更新時の共通処理
let _scene = null;
function refreshBooth() {
  if (_scene) { _scene.rebuildBooth(); }
  updateHud();
}

export function bindSceneForRefresh(scene) { _scene = scene; }

function updateHud() {
  const { booth, furniture } = getState();
  $('hudSize').textContent =
    `間口 ${booth.width.toFixed(1)}m × 奥行 ${booth.depth.toFixed(1)}m × 高さ ${booth.wallHeight.toFixed(1)}m ｜ 什器 ${furniture.length}点`;
}

// ---- ファイルダウンロード ----
function download(filename, data, mime, isDataUrl) {
  const a = document.createElement('a');
  a.download = filename;
  a.href = isDataUrl ? data : URL.createObjectURL(new Blob([data], { type: mime }));
  a.click();
  if (!isDataUrl) setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function round1(v) { return Math.round(v * 10) / 10; }
