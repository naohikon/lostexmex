// 3Dシーン: ブース構築・什器描画・カメラ操作・什器のドラッグ配置
// 3D scene: booth geometry, furniture rendering, camera views, drag-to-place.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getState, emit, newFurnitureId } from './state.js';
import { buildFurniture, defaultColor } from './furniture.js';

const T = THREE;

export class BoothScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.onSelect = null; // (id|null) -> void コールバック
    this.onChange = null; // (id) -> void ドラッグ中の変更通知

    this.renderer = new T.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;

    this.scene = new T.Scene();
    this.scene.background = new T.Color('#0c0f14');

    this.camera = new T.PerspectiveCamera(50, 1, 0.05, 500);
    this.camera.position.set(8, 7, 9);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2.02; // 地面より下に回り込まない

    this._setupLights();

    // 環境（外側の地面とグリッド）
    this.groundDisc = new T.Mesh(
      new T.CircleGeometry(60, 64),
      new T.MeshStandardMaterial({ color: '#10141b', roughness: 1 })
    );
    this.groundDisc.rotation.x = -Math.PI / 2;
    this.groundDisc.position.y = -0.01;
    this.groundDisc.receiveShadow = true;
    this.scene.add(this.groundDisc);

    this.grid = new T.GridHelper(60, 60, '#2a3340', '#1a2027');
    this.scene.add(this.grid);

    // ブース・什器・寸法を入れるグループ
    this.boothGroup = new T.Group();
    this.furnitureGroup = new T.Group();
    this.dimGroup = new T.Group();
    this.scene.add(this.boothGroup, this.furnitureGroup, this.dimGroup);

    this.furnitureMap = new Map(); // id -> THREE.Group

    // 選択ハイライト
    this.selectedId = null;
    this.boxHelper = new T.BoxHelper(new T.Object3D(), 0x4f9cff);
    this.boxHelper.visible = false;
    this.scene.add(this.boxHelper);

    // 什器ドラッグ用
    this.raycaster = new T.Raycaster();
    this.pointer = new T.Vector2();
    this.dragPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    this.dragging = null; // { id, offset:Vector3 }

    this._bindPointer();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this._animate();
  }

  _setupLights() {
    this.scene.add(new T.HemisphereLight('#ffffff', '#404652', 0.65));
    const amb = new T.AmbientLight('#ffffff', 0.25);
    this.scene.add(amb);

    const key = new T.DirectionalLight('#ffffff', 1.5);
    key.position.set(9, 14, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const s = 18;
    key.shadow.camera.left = -s; key.shadow.camera.right = s;
    key.shadow.camera.top = s; key.shadow.camera.bottom = -s;
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 60;
    key.shadow.bias = -0.0004;
    this.scene.add(key);

    const fill = new T.DirectionalLight('#cfe0ff', 0.4);
    fill.position.set(-8, 6, -6);
    this.scene.add(fill);
  }

  // ============ ブース（床・壁・コーナーパネル）構築 ============
  rebuildBooth() {
    const { booth, walls, corners } = getState();
    disposeGroup(this.boothGroup);

    const W = booth.width, D = booth.depth, H = booth.wallHeight, t = booth.wallThickness;

    // 床
    const floor = new T.Mesh(
      new T.BoxGeometry(W, 0.04, D),
      new T.MeshStandardMaterial({ color: booth.floorColor, roughness: 0.85 })
    );
    floor.position.y = 0.02;
    floor.receiveShadow = true;
    this.boothGroup.add(floor);

    const wallMat = () => new T.MeshStandardMaterial({ color: booth.wallColor, roughness: 0.75, side: T.DoubleSide });

    // 各辺の壁。コーナーパネルが付く側は壁を内側に短縮して隙間を作る。
    const insetBack = (corners.backLeft ? corners.inset : 0) + (corners.backRight ? corners.inset : 0);
    const insetFront = (corners.frontLeft ? corners.inset : 0) + (corners.frontRight ? corners.inset : 0);
    const insetLeft = (corners.backLeft ? corners.inset : 0) + (corners.frontLeft ? corners.inset : 0);
    const insetRight = (corners.backRight ? corners.inset : 0) + (corners.frontRight ? corners.inset : 0);

    const offBack = ((corners.backLeft ? corners.inset : 0) - (corners.backRight ? corners.inset : 0)) / 2;
    const offFront = ((corners.frontLeft ? corners.inset : 0) - (corners.frontRight ? corners.inset : 0)) / 2;
    const offLeft = ((corners.backLeft ? corners.inset : 0) - (corners.frontLeft ? corners.inset : 0)) / 2;
    const offRight = ((corners.backRight ? corners.inset : 0) - (corners.frontRight ? corners.inset : 0)) / 2;

    if (walls.back) {
      const w = Math.max(0.01, W - insetBack);
      const m = new T.Mesh(new T.BoxGeometry(w, H, t), wallMat());
      m.position.set(offBack, H / 2, -D / 2);
      this._addWall(m);
    }
    if (walls.front) {
      const w = Math.max(0.01, W - insetFront);
      const m = new T.Mesh(new T.BoxGeometry(w, H, t), wallMat());
      m.position.set(offFront, H / 2, D / 2);
      this._addWall(m);
    }
    if (walls.left) {
      const d = Math.max(0.01, D - insetLeft);
      const m = new T.Mesh(new T.BoxGeometry(t, H, d), wallMat());
      m.position.set(-W / 2, H / 2, offLeft);
      this._addWall(m);
    }
    if (walls.right) {
      const d = Math.max(0.01, D - insetRight);
      const m = new T.Mesh(new T.BoxGeometry(t, H, d), wallMat());
      m.position.set(W / 2, H / 2, offRight);
      this._addWall(m);
    }

    // 45°コーナーパネル
    const a = corners.inset;
    const cornerDefs = {
      backLeft:   [[-W / 2 + a, -D / 2], [-W / 2, -D / 2 + a]],
      backRight:  [[ W / 2 - a, -D / 2], [ W / 2, -D / 2 + a]],
      frontLeft:  [[-W / 2 + a,  D / 2], [-W / 2,  D / 2 - a]],
      frontRight: [[ W / 2 - a,  D / 2], [ W / 2,  D / 2 - a]],
    };
    for (const key of Object.keys(cornerDefs)) {
      if (!corners[key]) continue;
      const [[x1, z1], [x2, z2]] = cornerDefs[key];
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      const m = new T.Mesh(new T.BoxGeometry(len, H, t), wallMat());
      m.position.set(mx, H / 2, mz);
      m.rotation.y = Math.atan2(-dz, dx);
      this._addWall(m);
    }

    this.rebuildDims();
    if (this.selectedId != null) this._refreshBoxHelper();
  }

  _addWall(mesh) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.boothGroup.add(mesh);
  }

  // ============ 寸法表示 ============
  rebuildDims() {
    disposeGroup(this.dimGroup);
    const { booth, ui } = getState();
    this.dimGroup.visible = ui.dims;
    if (!ui.dims) return;

    const W = booth.width, D = booth.depth;
    const col = 0x6fb0ff;
    const y = 0.05;
    const line = (x1, z1, x2, z2) => {
      const g = new T.BufferGeometry().setFromPoints([
        new T.Vector3(x1, y, z1), new T.Vector3(x2, y, z2),
      ]);
      return new T.Line(g, new T.LineBasicMaterial({ color: col }));
    };
    const off = 0.5;
    this.dimGroup.add(line(-W / 2, D / 2 + off, W / 2, D / 2 + off));
    this.dimGroup.add(line(W / 2 + off, -D / 2, W / 2 + off, D / 2));

    this.dimGroup.add(this._makeLabel(`W ${W.toFixed(1)}m`, 0, y, D / 2 + off + 0.3));
    this.dimGroup.add(this._makeLabel(`D ${D.toFixed(1)}m`, W / 2 + off + 0.4, y, 0));
  }

  _makeLabel(text, x, y, z) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#cfe2ff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
    const tex = new T.CanvasTexture(canvas);
    tex.anisotropy = 4;
    const spr = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    spr.scale.set(1.4, 0.35, 1);
    spr.position.set(x, y + 0.05, z);
    return spr;
  }

  // ============ 什器の同期 ============
  syncFurniture() {
    const { furniture } = getState();
    const seen = new Set();

    for (const f of furniture) {
      seen.add(f.id);
      let grp = this.furnitureMap.get(f.id);
      if (!grp || grp.userData.type !== f.type || grp.userData.color !== f.color) {
        if (grp) { this.furnitureGroup.remove(grp); disposeObject(grp); }
        grp = buildFurniture(f.type, f.color);
        grp.userData.id = f.id;
        grp.userData.color = f.color;
        grp.traverse((o) => { if (o.isMesh) o.userData.id = f.id; });
        this.furnitureGroup.add(grp);
        this.furnitureMap.set(f.id, grp);
      }
      grp.position.set(f.x, 0, f.z);
      grp.rotation.y = T.MathUtils.degToRad(f.rotation || 0);
    }

    // 削除された什器を破棄
    for (const [id, grp] of this.furnitureMap) {
      if (!seen.has(id)) {
        this.furnitureGroup.remove(grp);
        disposeObject(grp);
        this.furnitureMap.delete(id);
        if (this.selectedId === id) this.select(null);
      }
    }
    if (this.selectedId != null) this._refreshBoxHelper();
  }

  addFurniture(type) {
    const id = newFurnitureId();
    const item = { id, type, x: 0, z: 0, rotation: 0, color: defaultColor(type) };
    getState().furniture.push(item);
    emit('furniture', { added: id });
    this.select(id);
    return id;
  }

  // ============ 選択 ============
  select(id) {
    this.selectedId = id;
    if (id == null) {
      this.boxHelper.visible = false;
    } else {
      this._refreshBoxHelper();
    }
    if (this.onSelect) this.onSelect(id);
  }

  _refreshBoxHelper() {
    const grp = this.furnitureMap.get(this.selectedId);
    if (!grp) { this.boxHelper.visible = false; return; }
    this.boxHelper.setFromObject(grp);
    this.boxHelper.visible = true;
  }

  // ============ ポインタ操作（選択・ドラッグ） ============
  _bindPointer() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this._onDown(e));
    c.addEventListener('pointermove', (e) => this._onMove(e));
    window.addEventListener('pointerup', () => this._onUp());
  }

  _updatePointer(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  _onDown(e) {
    if (e.button !== 0) return; // 左クリックのみ什器操作
    this._updatePointer(e);
    const hits = this.raycaster.intersectObjects(this.furnitureGroup.children, true);
    if (hits.length > 0) {
      let o = hits[0].object;
      while (o && o.userData.id == null) o = o.parent;
      if (!o) return;
      const id = o.userData.id;
      this.select(id);
      const hitPoint = new T.Vector3();
      this.raycaster.ray.intersectPlane(this.dragPlane, hitPoint);
      const grp = this.furnitureMap.get(id);
      this.dragging = { id, offset: new T.Vector3().subVectors(grp.position, hitPoint) };
      this.controls.enabled = false;
    } else {
      this.select(null);
    }
  }

  _onMove(e) {
    if (!this.dragging) return;
    this._updatePointer(e);
    const p = new T.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, p)) return;
    p.add(this.dragging.offset);

    const { booth } = getState();
    const halfW = booth.width / 2, halfD = booth.depth / 2;
    p.x = T.MathUtils.clamp(p.x, -halfW, halfW);
    p.z = T.MathUtils.clamp(p.z, -halfD, halfD);

    const item = getState().furniture.find((f) => f.id === this.dragging.id);
    if (item) {
      item.x = round2(p.x);
      item.z = round2(p.z);
      const grp = this.furnitureMap.get(this.dragging.id);
      grp.position.set(item.x, 0, item.z);
      this._refreshBoxHelper();
      emit('furniture', { moved: this.dragging.id, live: true });
      if (this.onChange) this.onChange(this.dragging.id);
    }
  }

  _onUp() {
    if (this.dragging) {
      this.dragging = null;
      this.controls.enabled = true;
    }
  }

  // ============ カメラ視点プリセット ============
  setView(kind) {
    const { booth } = getState();
    const W = booth.width, D = booth.depth;
    const r = Math.max(W, D);
    const target = new T.Vector3(0, booth.wallHeight / 2, 0);
    const positions = {
      persp: new T.Vector3(W * 0.9 + 3, r * 1.1 + 3, D * 0.9 + 4),
      top:   new T.Vector3(0.001, r * 2.2 + 6, 0.001),
      front: new T.Vector3(0, booth.wallHeight * 0.8, D * 1.4 + 6),
      side:  new T.Vector3(W * 1.4 + 6, booth.wallHeight * 0.8, 0),
    };
    const pos = positions[kind] || positions.persp;
    if (kind === 'top') target.y = 0;
    this.camera.position.copy(pos);
    this.controls.target.copy(target);
    this.controls.update();
  }

  setGrid(on) { this.grid.visible = on; }

  screenshot() {
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

// ---- ユーティリティ ----
function round2(v) { return Math.round(v * 100) / 100; }

function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    }
  });
}

function disposeGroup(group) {
  for (let i = group.children.length - 1; i >= 0; i--) {
    const child = group.children[i];
    group.remove(child);
    disposeObject(child);
  }
}
