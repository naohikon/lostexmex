// 什器（じゅうき）カタログとメッシュ生成
// Furniture catalog + 3D mesh builders.
import * as THREE from 'three';

// カタログ定義: icon は UI 用、size は概寸(m)、color は既定色
export const CATALOG = {
  counter:   { label: '受付カウンター', icon: '🛎️', color: '#d9d2c5' },
  table:     { label: '商談テーブル',   icon: '🪑', color: '#caa472' },
  chair:     { label: '椅子',           icon: '💺', color: '#3a4654' },
  sofa:      { label: 'ソファ',         icon: '🛋️', color: '#5b6b7a' },
  shelf:     { label: '展示棚',         icon: '🗄️', color: '#e8e8e8' },
  stand:     { label: '展示台',         icon: '🟦', color: '#ffffff' },
  poster:    { label: 'パネルスタンド', icon: '🖼️', color: '#1f6feb' },
  monitor:   { label: 'モニター',       icon: '📺', color: '#101418' },
  plant:     { label: '観葉植物',       icon: '🪴', color: '#2f7d4f' },
  spotlight: { label: 'スポット照明',   icon: '💡', color: '#2b2b2b' },
};

export function catalogList() {
  return Object.entries(CATALOG).map(([type, v]) => ({ type, ...v }));
}

export function defaultColor(type) {
  return CATALOG[type]?.color ?? '#cccccc';
}

export function label(type) {
  return CATALOG[type]?.label ?? type;
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.65,
    metalness: opts.metalness ?? 0.05,
    ...opts,
  });
}

function box(w, h, d, color, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// 各什器を THREE.Group として構築。原点は床面(y=0)中央。
export function buildFurniture(type, color) {
  const c = color || defaultColor(type);
  const g = new THREE.Group();

  switch (type) {
    case 'counter': {
      const body = box(1.2, 1.0, 0.5, c);
      body.position.y = 0.5;
      const top = box(1.3, 0.05, 0.6, '#ffffff', { roughness: 0.3 });
      top.position.y = 1.02;
      g.add(body, top);
      break;
    }
    case 'table': {
      const top = box(1.2, 0.06, 0.7, c, { roughness: 0.4 });
      top.position.y = 0.72;
      g.add(top);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const leg = box(0.06, 0.72, 0.06, '#5a4a32');
        leg.position.set(sx * 0.52, 0.36, sz * 0.28);
        g.add(leg);
      }
      break;
    }
    case 'chair': {
      const seat = box(0.45, 0.06, 0.45, c);
      seat.position.y = 0.45;
      const back = box(0.45, 0.5, 0.06, c);
      back.position.set(0, 0.7, -0.2);
      g.add(seat, back);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const leg = box(0.05, 0.45, 0.05, '#2c343d');
        leg.position.set(sx * 0.18, 0.225, sz * 0.18);
        g.add(leg);
      }
      break;
    }
    case 'sofa': {
      const base = box(1.6, 0.4, 0.7, c);
      base.position.y = 0.2;
      const back = box(1.6, 0.5, 0.18, c);
      back.position.set(0, 0.55, -0.26);
      const armL = box(0.18, 0.55, 0.7, c); armL.position.set(-0.71, 0.42, 0);
      const armR = armL.clone(); armR.position.x = 0.71;
      g.add(base, back, armL, armR);
      break;
    }
    case 'shelf': {
      const frame = box(1.0, 1.8, 0.4, c);
      frame.position.y = 0.9;
      g.add(frame);
      for (let i = 1; i <= 4; i++) {
        const sh = box(0.94, 0.03, 0.36, '#cfcfcf', { roughness: 0.4 });
        sh.position.y = i * 0.36;
        g.add(sh);
      }
      break;
    }
    case 'stand': {
      const body = box(0.5, 1.0, 0.5, c);
      body.position.y = 0.5;
      const top = box(0.6, 0.04, 0.6, '#eeeeee', { roughness: 0.3 });
      top.position.y = 1.02;
      g.add(body, top);
      break;
    }
    case 'poster': {
      const panel = box(0.9, 1.6, 0.05, c, { roughness: 0.5 });
      panel.position.y = 1.2;
      const footL = box(0.05, 0.4, 0.4, '#2a2a2a'); footL.position.set(-0.4, 0.2, 0);
      const footR = footL.clone(); footR.position.x = 0.4;
      g.add(panel, footL, footR);
      break;
    }
    case 'monitor': {
      const stand = box(0.1, 1.2, 0.1, '#333');
      stand.position.y = 0.6;
      const baseP = box(0.5, 0.04, 0.3, '#333'); baseP.position.y = 0.02;
      const screen = box(0.95, 0.55, 0.06, c, { metalness: 0.4, roughness: 0.3 });
      screen.position.y = 1.45;
      const glass = box(0.88, 0.48, 0.01, '#3b7bd6', { emissive: '#15407a', emissiveIntensity: 0.5 });
      glass.position.set(0, 1.45, 0.035);
      g.add(stand, baseP, screen, glass);
      break;
    }
    case 'plant': {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.35, 16), mat('#8a5a3c'));
      pot.position.y = 0.175; pot.castShadow = true;
      const foliage = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), mat(c, { roughness: 0.9 }));
      foliage.position.y = 0.85; foliage.scale.y = 1.25; foliage.castShadow = true;
      g.add(pot, foliage);
      break;
    }
    case 'spotlight': {
      const pole = box(0.05, 2.4, 0.05, '#2b2b2b');
      pole.position.y = 1.2;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.22, 12), mat(c));
      head.position.set(0, 2.35, 0.1); head.rotation.x = Math.PI / 3; head.castShadow = true;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12),
        new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#fff1b0', emissiveIntensity: 1.2 }));
      lens.position.set(0, 2.28, 0.2); lens.rotation.x = Math.PI / 3;
      g.add(pole, head, lens);
      break;
    }
    default: {
      const b = box(0.5, 0.5, 0.5, c); b.position.y = 0.25; g.add(b);
    }
  }

  g.userData.type = type;
  return g;
}
