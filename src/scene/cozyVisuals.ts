// 零外部素材高质量治愈系程序化材质 + 精致 3D 网红咖啡馆/街区布景道具库
import * as THREE from 'three';

/** 1. 手绘感柔和草地纹理（告别死板单色大绿片！） */
export function makeGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#86dc82';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle dappled sunlit patches
  for (let i = 0; i < 28; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const r = 18 + (i % 4) * 10;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(167, 243, 150, 0.34)' : 'rgba(74, 195, 102, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute tiny grass blade strokes & clover dots
  for (let i = 0; i < 110; i++) {
    const x = (i * 37 + 11) % 256;
    const y = (i * 71 + 19) % 256;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(34, 139, 68, 0.32)' : 'rgba(190, 242, 100, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (i % 2 === 0 ? 3 : -3), y - 6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

/** 2. 暖色鹅卵石/拼花石板路纹理 */
export function makeCobblestoneTexture(repeatX = 10, repeatY = 2): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d6cfc2';
  ctx.fillRect(0, 0, 256, 256);

  const stoneColors = ['#f5efe6', '#ede4d5', '#e7dcc8', '#f8f4ec'];
  const rows = 4;
  const cols = 4;
  const cellW = 256 / cols;
  const cellH = 256 / rows;

  for (let r = 0; r < rows; r++) {
    const offsetX = r % 2 === 1 ? cellW * 0.45 : 0;
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offsetX + 4;
      const y = r * cellH + 4;
      const w = cellW - 8;
      const h = cellH - 8;
      ctx.fillStyle = stoneColors[(r * 3 + c + 4) % stoneColors.length];
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 113, 108, 0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/** 3. 咖啡店温馨蜂蜜橡木地板纹理 */
export function makeWoodFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const plankShades = ['#f3d5a5', '#ecc78e', '#f5dca8', '#e7be82'];
  const plankH = 32;
  for (let row = 0; row < 8; row++) {
    ctx.fillStyle = plankShades[row % plankShades.length];
    ctx.fillRect(0, row * plankH, 256, plankH);

    // Soft wood grain line
    ctx.strokeStyle = 'rgba(146, 64, 14, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, row * plankH + 14);
    ctx.bezierCurveTo(80, row * plankH + 10, 180, row * plankH + 18, 256, row * plankH + 13);
    ctx.stroke();

    // Plank seam
    ctx.fillStyle = 'rgba(120, 53, 15, 0.22)';
    ctx.fillRect(0, row * plankH, 256, 2);
    const jointX = ((row * 89 + 40) % 220) + 16;
    ctx.fillRect(jointX, row * plankH, 2, plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

/** 4. 渐变更通透的天空穹顶纹理（清晨天蓝→地平线暖奶油白，支持黄昏切换） */
export function makeSkyGradientTexture(topHex: string, bottomHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, bottomHex);
  grad.addColorStop(1, '#fff7ed');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 5. 精致复古双头意式咖啡机（彻底取代之前的红色大方块！） */
export function buildDetailedEspressoMachine(): THREE.Group {
  const g = new THREE.Group();

  const redBodyMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.3,
    roughness: 0.32,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.72,
    roughness: 0.2,
  });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  // Main machine housing
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.36), redBodyMat);
  back.position.set(0, 0.28, -0.08);
  back.castShadow = true;
  g.add(back);

  // Top overhang grouphead hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.24), redBodyMat);
  hood.position.set(0, 0.46, 0.16);
  g.add(hood);

  // Chrome drip tray base
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 0.48), chromeMat);
  tray.position.set(0, 0.04, 0.04);
  g.add(tray);

  // Chrome backplate
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.04), chromeMat);
  plate.position.set(0, 0.24, 0.1);
  g.add(plate);

  // Twin portafilters with dark handles!
  for (const px of [-0.18, 0.18]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.08, 12), chromeMat);
    head.position.set(px, 0.35, 0.2);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.18, 8), darkMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(px, 0.33, 0.31);
    g.add(head, handle);
  }

  // Chrome steam wand on side
  const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), chromeMat);
  wand.position.set(0.32, 0.24, 0.2);
  wand.rotation.z = -0.25;
  g.add(wand);

  // Glass bean hopper with coffee beans on top!
  const hopper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.06, 0.18, 12),
    new THREE.MeshStandardMaterial({
      color: 0x451a03,
      roughness: 0.2,
      metalness: 0.1,
    })
  );
  hopper.position.set(-0.22, 0.63, -0.05);
  const hopperLid = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.025, 12), darkMat);
  hopperLid.position.set(-0.22, 0.73, -0.05);
  g.add(hopper, hopperLid);

  // Stacked white ceramic cups on top warmer rail
  for (const cx of [0.1, 0.24]) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.045, 0.09, 10),
      new THREE.MeshLambertMaterial({ color: 0xffffff })
    );
    cup.position.set(cx, 0.59, -0.06);
    g.add(cup);
  }

  // Tiny glowing green power LED
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 })
  );
  led.position.set(-0.3, 0.46, 0.29);
  g.add(led);

  return g;
}

/** 6. 咖啡店室外网红圆桌 + 条纹遮阳伞 + 双木凳 */
export function buildCafePatioTable(umbrellaAccent = 0x10b981): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
  const creamMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 16), creamMat);
  tableTop.position.y = 0.76;
  tableTop.castShadow = true;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.74, 10), woodMat);
  leg.position.y = 0.37;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.06, 12), woodMat);
  foot.position.y = 0.03;
  g.add(tableTop, leg, foot);

  // Umbrella pole & cozy striped canopy
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.25, 8), woodMat);
  pole.position.y = 1.4;
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.35, 0.48, 8),
    new THREE.MeshLambertMaterial({ color: umbrellaAccent })
  );
  canopy.position.y = 2.48;
  canopy.castShadow = true;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), creamMat);
  finial.position.y = 2.75;
  g.add(pole, canopy, finial);

  // Two cute round stools
  for (const sx of [-0.95, 0.95]) {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 12), creamMat);
    seat.position.set(sx, 0.46, 0.1);
    const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.44, 8), woodMat);
    sLeg.position.set(sx, 0.22, 0.1);
    g.add(seat, sLeg);
  }

  return g;
}

/** 7. 木质窗台/门口鲜花盆栽箱 */
export function buildFlowerBox(width = 1.25): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.32, 0.36),
    new THREE.MeshLambertMaterial({ color: 0xa16207 })
  );
  box.position.y = 0.16;
  box.castShadow = true;
  g.add(box);

  const leafMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });
  const flowerColors = [0xf472b6, 0xfef08a, 0xffffff, 0xfb7185];
  const count = Math.max(3, Math.floor(width * 3));
  for (let i = 0; i < count; i++) {
    const x = -width / 2 + 0.2 + (i / (count - 1)) * (width - 0.4);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), leafMat);
    bush.position.set(x, 0.36, (i % 2 === 0 ? 1 : -1) * 0.04);
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 8),
      new THREE.MeshLambertMaterial({ color: flowerColors[i % flowerColors.length] })
    );
    flower.position.set(x, 0.49, (i % 2 === 0 ? 1 : -1) * 0.04);
    g.add(bush, flower);
  }
  return g;
}

/** 8. 温暖治愈的咖啡馆串灯（沿着自然下垂曲线挂 5 颗暖黄灯泡） */
export function buildStringLights(
  start: THREE.Vector3,
  end: THREE.Vector3,
  bulbMats: THREE.MeshStandardMaterial[],
  sag = 0.35
): THREE.Group {
  const g = new THREE.Group();
  const count = 6;
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const p = start.clone().lerp(end, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.75,
    });
    bulbMats.push(mat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mat);
    bulb.position.copy(p);
    g.add(bulb);
  }
  return g;
}

/** 9. 手绘治愈系湖水波光纹理（带柔和焦散波纹与微光，支持在动画循环中缓慢流动！） */
export function makeWaterRippleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rich sunlit turquoise-azure base
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, 256, 256);

  // Soft dappled depth pools
  for (let i = 0; i < 18; i++) {
    const x = (i * 67 + 23) % 256;
    const y = (i * 89 + 41) % 256;
    const r = 24 + (i % 4) * 12;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(2, 132, 199, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized Animal-Crossing curved sunlit wave ripples
  ctx.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const x = (i * 43 + 12) % 240;
    const y = (i * 59 + 18) % 240;
    const w = 18 + (i % 3) * 10;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(224, 242, 254, 0.55)' : 'rgba(186, 230, 253, 0.38)';
    ctx.lineWidth = i % 3 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.5, y - 5, x + w, y);
    ctx.stroke();
  }

  // Tiny sunlit water sparkles
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  for (let i = 0; i < 20; i++) {
    const x = (i * 73 + 31) % 256;
    const y = (i * 47 + 19) % 256;
    ctx.beginPath();
    ctx.arc(x, y, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}
