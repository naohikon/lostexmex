// エントリーポイント
import { BoothScene } from './scene.js';
import { initUI } from './ui.js';

const canvas = document.getElementById('scene');
const scene = new BoothScene(canvas);
initUI(scene);

// デバッグ用にグローバル公開
window.__booth = scene;
