// CC0 开源 3D 模型异步缓存加载器（KayKit Restaurant Bits / City Builder / Medieval Hexagon + Kenney）
// 100% CC0 Public Domain · 自动落地对齐 + 阴影开启 + 缓存复用（同一个模型只下载一次！）
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const templateCache = new Map<string, Promise<THREE.Group | null>>();

function loadTemplate(url: string): Promise<THREE.Group | null> {
  const existing = templateCache.get(url);
  if (existing) return existing;

  const p = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          }
        });
        resolve(root);
      },
      undefined,
      () => {
        // Silent graceful fallback if a model fails to load
        resolve(null);
      }
    );
  });

  templateCache.set(url, p);
  return p;
}

export interface PlaceModelOptions {
  /** 目标放置位置（模型底部会自动对齐到 y） */
  pos: [number, number, number];
  /** 绕 Y 轴旋转角度（弧度） */
  rotY?: number;
  /** 统一缩放倍率（若同时设 targetHeight，则优先按 targetHeight 自适应！） */
  scale?: number;
  /** 自动归一化到指定世界高度（米），最省心不穿帮！ */
  targetHeight?: number;
  /** 可选最大水平宽度上限（米）：防止扁平模型（如长椅/睡莲/圆桌）按高度放大后横向过宽穿模！ */
  maxWidth?: number;
  /** 加载完成回调（可用于后续动画如风车旋转） */
  onLoaded?: (instance: THREE.Group) => void;
}

/**
 * 将 CC0 GLTF/GLB 模型异步克隆并自动贴地放置到指定父容器内。
 * 同一 URL 只会请求一次，多次摆放共享几何体与贴图，帧率丝滑！
 */
export function placeCc0Model(
  parent: THREE.Object3D,
  url: string,
  opts: PlaceModelOptions
): void {
  loadTemplate(url).then((template) => {
    if (!template) return;
    const wrapper = new THREE.Group();
    const clone = template.clone(true);

    // Measure bounding box before scaling so we can auto-normalize height & ground bottom cleanly
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let s = opts.scale ?? 1;
    if (opts.targetHeight && size.y > 0.001) {
      s = opts.targetHeight / size.y;
    }
    const maxHoriz = Math.max(size.x, size.z);
    if (opts.maxWidth && maxHoriz > 0.001) {
      s = Math.min(s, opts.maxWidth / maxHoriz);
    }

    clone.scale.setScalar(s);
    // Center X/Z and snap lowest Y to 0 inside wrapper
    clone.position.set(-center.x * s, -box.min.y * s, -center.z * s);
    wrapper.add(clone);

    wrapper.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
    if (opts.rotY !== undefined) {
      wrapper.rotation.y = opts.rotY;
    }

    parent.add(wrapper);
    opts.onLoaded?.(wrapper);
  });
}
