import * as THREE from 'three';
import {
  CampaignTheme,
  CounterProp,
  NpcActionType,
  NpcMoodType,
  NpcScenario,
  PropVisualType,
} from '../types';

interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface ColorTransition {
  material: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
  grayColor: THREE.Color;
  litColor: THREE.Color;
}

interface ShopVisual {
  scenarioId: string;
  transitions: ColorTransition[];
  windowMat: THREE.MeshStandardMaterial;
  lampBulbMats: THREE.MeshStandardMaterial[];
  ovenGlowMat?: THREE.MeshStandardMaterial;
  ovenHotUntil: number;
  signMat: THREE.MeshBasicMaterial;
  graySignTex: THREE.CanvasTexture;
  litSignTex: THREE.CanvasTexture;
  posScreenMat: THREE.MeshStandardMaterial;
  posWorldPos: THREE.Vector3;
  litProgress: number;
  targetLit: number;
  center: THREE.Vector3;
}

interface PropEntity {
  prop: CounterProp;
  group: THREE.Group;
  ring: THREE.Mesh;
  baseY: number;
}

interface CelebrationParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  isSteam?: boolean;
}

interface FlyingLoot {
  mesh: THREE.Group;
  startPos: THREE.Vector3;
  progress: number;
  duration: number;
}

interface PaySequenceState {
  npcId: string;
  propType: PropVisualType;
  posWorld: THREE.Vector3;
  elapsed: number;
  tapFired: boolean;
  lootFired: boolean;
  handGroup: THREE.Group;
  onCardTapHit: () => void;
  onLootLaunch: () => void;
}

interface NpcEntity {
  scenario: NpcScenario;
  group: THREE.Group;
  diamond: THREE.Mesh;
  ring: THREE.Mesh;
  outfitMat: THREE.MeshLambertMaterial;
  grayOutfitColor: THREE.Color;
  litOutfitColor: THREE.Color;
  baseY: number;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  headPivot: THREE.Group;
  mouthMesh: THREE.Mesh;
  heldPropAnchor: THREE.Group;
  heldPropMesh: THREE.Group | null;
  emojiSprite: THREE.Sprite;
  emojiHideAt: number;
  currentAction: NpcActionType;
  actionStartedAt: number;
  actionUntil: number;
  steamUntil: number;
  lastSteamEmitAt: number;
  isSpeaking: boolean;
}

export interface ScreenAnchorPos {
  x: number;
  y: number;
  visible: boolean;
}

export interface TownSceneCallbacks {
  onNearbyNpcChange: (npc: NpcScenario | null) => void;
  onNpcClick: (npc: NpcScenario) => void;
  onPropClick: (prop: CounterProp) => void;
  onPosClick: (scenarioId: string) => void;
  onPosAnchorUpdate: (pos: ScreenAnchorPos | null) => void;
  onPortalClick: () => void;
}

function makeSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  textColor = '#ffffff',
  dimmed = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = dimmed ? '#64748b' : bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = dimmed ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  ctx.fillStyle = dimmed ? '#f1f5f9' : textColor;
  ctx.font = 'bold 52px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 76);

  ctx.fillStyle = dimmed ? '#cbd5e1' : 'rgba(255,255,255,0.94)';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 店内背景高清菜单黑板（参考原视频 SUNDAY HOUSE / MENU 构图！）
 */
function makeMenuBoardTexture(scenario: NpcScenario): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 220;
  const ctx = canvas.getContext('2d')!;

  // 温暖深炭黑板 + 木框
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);

  // 店名标题
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${scenario.shopName}  /  MENU`, canvas.width / 2, 58);

  // 分隔线
  ctx.strokeStyle = 'rgba(254,243,199,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 82);
  ctx.lineTo(canvas.width - 48, 82);
  ctx.stroke();

  // 菜品/议题列表（横向排开，对话镜头里清晰可读！）
  const count = Math.min(3, scenario.menu.length);
  const colW = (canvas.width - 64) / Math.max(1, count);
  const isOffice = scenario.campaignId === 'pm_office';

  if (isOffice && scenario.id === 'pm-day4-metrics') {
    // Day 4 数据复盘室：在墙上真实绘制留存折线图 + 82% 成功率看板！
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(28, 92, 340, 108);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 92, 340, 108);

    // 留存折线
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(46, 118);
    ctx.lineTo(118, 124);
    ctx.lineTo(190, 146);
    ctx.lineTo(265, 166);
    ctx.lineTo(348, 174);
    ctx.stroke();

    ctx.fillStyle = '#fda4af';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('D1 Retention: -5% (6s wait drop-off)', 42, 114);

    // 右侧 KPI 卡
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(386, 92, 224, 108);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('82%', 498, 145);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText('Agent Task Success', 498, 180);
  } else {
    scenario.menu.slice(0, 3).forEach((item, idx) => {
      const cx = 32 + colW * idx + colW / 2;
      ctx.fillStyle = '#ffffff';
      ctx.font = isOffice
        ? 'bold 21px system-ui, -apple-system, sans-serif'
        : 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.fillText(item.name, cx, 134);

      ctx.fillStyle = '#34d399';
      ctx.font = isOffice
        ? '600 20px system-ui, -apple-system, sans-serif'
        : 'bold 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(item.price > 0 ? `$${item.price.toFixed(2)}` : item.zh, cx, 178);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLabelTexture(
  text: string,
  bg: string,
  fg: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = fg;
  ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeEmojiBubbleTexture(emoji: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath();
  ctx.arc(96, 88, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath();
  ctx.moveTo(78, 148);
  ctx.lineTo(96, 178);
  ctx.lineTo(114, 148);
  ctx.closePath();
  ctx.fill();

  ctx.font = '76px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 96, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 精雕版 Low-Poly 3D 实物（带瓷盘/砧板、糖霜花纹、包装标签！）
 */
function buildPropMeshGroup(visualType: PropVisualType): THREE.Group {
  const group = new THREE.Group();

  const addSaucer = (radius = 0.24, color = 0xf8fafc) => {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 0.82, 0.035, 16),
      new THREE.MeshLambertMaterial({ color })
    );
    plate.position.y = 0.018;
    plate.receiveShadow = true;
    group.add(plate);
  };

  switch (visualType) {
    case 'cup': {
      addSaucer(0.2, 0xf1f5f9);
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.105, 0.3, 14),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      cup.position.y = 0.18;
      cup.castShadow = true;
      group.add(cup);
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.136, 0.118, 0.13, 14),
        new THREE.MeshLambertMaterial({ color: 0x059669 })
      );
      sleeve.position.y = 0.18;
      group.add(sleeve);
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.15, 0.05, 14),
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );
      lid.position.y = 0.35;
      group.add(lid);
      break;
    }
    case 'iced_cup': {
      addSaucer(0.19, 0xe2e8f0);
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.108, 0.34, 14),
        new THREE.MeshLambertMaterial({ color: 0xc68b59 })
      );
      cup.position.y = 0.2;
      cup.castShadow = true;
      group.add(cup);
      const milkBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.147, 0.132, 0.11, 14),
        new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
      );
      milkBand.position.y = 0.28;
      group.add(milkBand);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshLambertMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.7 })
      );
      dome.position.y = 0.36;
      group.add(dome);
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.26, 8),
        new THREE.MeshLambertMaterial({ color: 0x10b981 })
      );
      straw.position.set(0.03, 0.46, 0);
      straw.rotation.z = -0.18;
      group.add(straw);
      break;
    }
    case 'oat_milk': {
      const carton = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.38, 0.22),
        new THREE.MeshLambertMaterial({ color: 0x38bdf8 })
      );
      carton.position.y = 0.19;
      carton.castShadow = true;
      group.add(carton);
      // 屋顶形奶盒顶部
      const gable = new THREE.Mesh(
        new THREE.ConeGeometry(0.155, 0.12, 4),
        new THREE.MeshLambertMaterial({ color: 0xe0f2fe })
      );
      gable.rotation.y = Math.PI / 4;
      gable.position.y = 0.44;
      group.add(gable);
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(0.19, 0.11),
        new THREE.MeshBasicMaterial({ map: makeLabelTexture('OAT', '#ffffff', '#0284c7') })
      );
      label.position.set(0, 0.22, 0.113);
      group.add(label);
      const labelBack = label.clone();
      labelBack.position.z = -0.113;
      labelBack.rotation.y = Math.PI;
      group.add(labelBack);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8),
        new THREE.MeshLambertMaterial({ color: 0x0369a1 })
      );
      cap.position.set(0.04, 0.46, 0.04);
      group.add(cap);
      break;
    }
    case 'croissant': {
      addSaucer(0.25, 0xffffff);
      // 5 节层叠渐变椭圆拼出真正饱满的法式牛角可颂！
      const pastryMat = new THREE.MeshLambertMaterial({ color: 0xe08e36, flatShading: true });
      const pastryDark = new THREE.MeshLambertMaterial({ color: 0xc26e1f, flatShading: true });
      const segs: { x: number; z: number; s: number; rot: number; dark?: boolean }[] = [
        { x: -0.16, z: 0.05, s: 0.55, rot: 0.55, dark: true },
        { x: -0.09, z: -0.02, s: 0.82, rot: 0.28 },
        { x: 0.0, z: -0.05, s: 1.0, rot: 0.0, dark: true },
        { x: 0.09, z: -0.02, s: 0.82, rot: -0.28 },
        { x: 0.16, z: 0.05, s: 0.55, rot: -0.55, dark: true },
      ];
      segs.forEach((seg) => {
        const piece = new THREE.Mesh(
          new THREE.SphereGeometry(0.095 * seg.s, 10, 8),
          seg.dark ? pastryDark : pastryMat
        );
        piece.scale.set(0.95, 0.82, 1.18);
        piece.position.set(seg.x, 0.085 + seg.s * 0.025, seg.z);
        piece.rotation.y = seg.rot;
        piece.castShadow = true;
        group.add(piece);
      });
      break;
    }
    case 'cinnamon_roll': {
      addSaucer(0.24, 0xfef3c7);
      const bun = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.175, 0.15, 14),
        new THREE.MeshLambertMaterial({ color: 0xc26d2d })
      );
      bun.position.y = 0.11;
      bun.castShadow = true;
      group.add(bun);
      // 肉桂卷顶面螺旋糖霜环
      const ring1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.105, 0.026, 8, 18),
        new THREE.MeshLambertMaterial({ color: 0xfffbeb })
      );
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = 0.19;
      group.add(ring1);
      const ring2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.048, 0.022, 8, 14),
        new THREE.MeshLambertMaterial({ color: 0xfffbeb })
      );
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = 0.196;
      group.add(ring2);
      break;
    }
    case 'bread_loaf': {
      // 木质小砧板
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.035, 0.32),
        new THREE.MeshLambertMaterial({ color: 0x9a643b })
      );
      board.position.y = 0.018;
      group.add(board);
      const loaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 10),
        new THREE.MeshLambertMaterial({ color: 0xc47b35, flatShading: true })
      );
      loaf.scale.set(1.3, 0.72, 0.88);
      loaf.position.y = 0.13;
      loaf.castShadow = true;
      group.add(loaf);
      // 3 条白色斜切欧包面粉纹（scoring cuts）
      const flourMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
      [-0.08, 0, 0.08].forEach((ox) => {
        const cut = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.015, 0.16), flourMat);
        cut.position.set(ox, 0.245, 0);
        cut.rotation.y = 0.35;
        group.add(cut);
      });
      break;
    }
    case 'lozenge_box': {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.2, 0.14),
        new THREE.MeshLambertMaterial({ color: 0xfbbf24 })
      );
      box.position.y = 0.1;
      box.castShadow = true;
      group.add(box);
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.14),
        new THREE.MeshBasicMaterial({ map: makeLabelTexture('+ MINT', '#ffffff', '#059669') })
      );
      label.position.set(0, 0.1, 0.072);
      group.add(label);
      break;
    }
    case 'pill_bottle': {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.3, 14),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      bottle.position.y = 0.15;
      bottle.castShadow = true;
      group.add(bottle);
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.113, 0.113, 0.13, 14),
        new THREE.MeshLambertMaterial({ color: 0x0284c7 })
      );
      band.position.y = 0.15;
      group.add(band);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125, 0.125, 0.07, 14),
        new THREE.MeshLambertMaterial({ color: 0x0369a1 })
      );
      cap.position.y = 0.33;
      group.add(cap);
      break;
    }
    case 'vit_c': {
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.095, 0.36, 14),
        new THREE.MeshLambertMaterial({ color: 0xf97316 })
      );
      tube.position.y = 0.18;
      tube.castShadow = true;
      group.add(tube);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.065, 14),
        new THREE.MeshLambertMaterial({ color: 0xfef08a })
      );
      cap.position.y = 0.38;
      group.add(cap);
      break;
    }
    case 'laptop': {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.03, 0.28),
        new THREE.MeshLambertMaterial({ color: 0xcbd5e1 })
      );
      base.position.y = 0.015;
      base.castShadow = true;
      group.add(base);
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.28, 0.025),
        new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
      );
      lid.position.set(0, 0.15, -0.13);
      lid.rotation.x = -0.18;
      group.add(lid);
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.37, 0.23),
        new THREE.MeshBasicMaterial({ map: makeLabelTexture('AI AGENT', '#0f172a', '#38bdf8') })
      );
      screen.position.set(0, 0.15, -0.115);
      screen.rotation.x = -0.18;
      group.add(screen);
      break;
    }
    case 'prd_doc': {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.03, 0.36),
        new THREE.MeshLambertMaterial({ color: 0x92400e })
      );
      board.position.y = 0.015;
      board.castShadow = true;
      group.add(board);
      const paper = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.035, 0.31),
        new THREE.MeshLambertMaterial({ color: 0xf8fafc })
      );
      paper.position.y = 0.02;
      group.add(paper);
      const tag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.12),
        new THREE.MeshBasicMaterial({ map: makeLabelTexture('PRD', '#ffffff', '#0f172a') })
      );
      tag.rotation.x = -Math.PI / 2;
      tag.position.y = 0.04;
      group.add(tag);
      break;
    }
    case 'chart_tablet': {
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.24, 0.03),
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );
      stand.position.set(0, 0.12, 0);
      stand.rotation.x = -0.35;
      stand.castShadow = true;
      group.add(stand);
      const display = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.19),
        new THREE.MeshBasicMaterial({ map: makeLabelTexture('82% KPI', '#0f172a', '#34d399') })
      );
      display.position.set(0, 0.125, 0.018);
      display.rotation.x = -0.35;
      group.add(display);
      break;
    }
    case 'sticky_notes': {
      const colors = [0xfef08a, 0xfbcfe8, 0xbae6fd];
      colors.forEach((c, idx) => {
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.04, 0.18),
          new THREE.MeshLambertMaterial({ color: c })
        );
        pad.position.set((idx - 1) * 0.05, 0.02 + idx * 0.038, (idx - 1) * 0.03);
        pad.rotation.y = (idx - 1) * 0.25;
        pad.castShadow = true;
        group.add(pad);
      });
      break;
    }
    case 'offer_folder': {
      const folder = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.045, 0.26),
        new THREE.MeshLambertMaterial({ color: 0x1e3a8a })
      );
      folder.position.y = 0.023;
      folder.castShadow = true;
      group.add(folder);
      const seal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.05, 14),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xd97706,
          emissiveIntensity: 0.35,
        })
      );
      seal.position.set(0.06, 0.026, 0.04);
      group.add(seal);
      break;
    }
  }

  return group;
}

/**
 * 构建主角第一人称刷卡的 3D 手 + 发光银行卡（LINGO PAY）
 */
function buildPlayerCardHand(): THREE.Group {
  const group = new THREE.Group();

  const arm = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.12, 0.42),
    new THREE.MeshLambertMaterial({ color: 0x334155 })
  );
  arm.position.set(0, -0.02, 0.28);
  group.add(arm);

  const hand = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.09, 0.15),
    new THREE.MeshLambertMaterial({ color: 0xf4c7a1 })
  );
  hand.position.set(0, 0, 0.04);
  group.add(hand);

  const card = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.015, 0.24),
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.4,
    })
  );
  card.position.set(0, 0.02, -0.1);
  group.add(card);

  const chip = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.018, 0.045),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  chip.position.set(-0.03, 0.022, -0.13);
  group.add(chip);

  return group;
}

const MOOD_EMOJI_MAP: Record<NpcMoodType, string> = {
  neutral: '💬',
  happy: '😄',
  love: '❤️',
  thinking: '💭',
  impressed: '🤩',
};

export class TownSceneController {
  private container: HTMLElement;
  private theme: CampaignTheme;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private animId = 0;
  private clock = new THREE.Clock();

  private playerPos = new THREE.Vector3(0, 1.65, 2.5);
  private yaw = 0;
  private pitch = -0.04;
  private keys = new Set<string>();
  private joyVec = { x: 0, y: 0 };
  private controlsLocked = false;

  private obstacles: ObstacleBox[] = [];
  private npcs: NpcEntity[] = [];
  private props: PropEntity[] = [];
  private posMeshes: THREE.Object3D[] = [];
  private portalGroup: THREE.Group | null = null;
  private portalRingInner: THREE.Mesh | null = null;
  private portalRingOuter: THREE.Mesh | null = null;

  private shopVisuals = new Map<string, ShopVisual>();
  private particles: CelebrationParticle[] = [];
  private flyingLoots: FlyingLoot[] = [];
  private paySequence: PaySequenceState | null = null;

  private completedIds = new Set<string>();
  private activeNpcId: string | null = null;
  private payReadyNpcId: string | null = null;
  private dialogueCamTarget: { pos: THREE.Vector3; yaw: number; pitch: number } | null = null;
  private pointedPropId: string | null = null;
  private lastNearbyId: string | null = null;
  private lastAnchorSent: { x: number; y: number; visible: boolean } | null = null;
  private callbacks: TownSceneCallbacks;

  private isPointerLooking = false;
  private lookPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private raycaster = new THREE.Raycaster();

  constructor(
    container: HTMLElement,
    scenarios: NpcScenario[],
    callbacks: TownSceneCallbacks,
    theme: CampaignTheme = 'outdoor_town'
  ) {
    this.container = container;
    this.theme = theme;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    const bgHex = theme === 'tech_office' ? 0xdbeafe : 0x9bd2f5;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 30, 80);

    this.camera = new THREE.PerspectiveCamera(
      60,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      120
    );
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    container.appendChild(this.renderer.domElement);

    this.setupLights();
    if (theme === 'tech_office') {
      this.buildTechOfficeEnvironment();
    } else {
      this.buildTownEnvironment();
    }
    this.buildShopsAndNpcs(scenarios);
    this.buildAnywherePortal();
    this.bindEvents();
    this.animate();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x8da97e, 1.05);
    hemi.position.set(0, 30, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff6e5, 1.35);
    sun.position.set(18, 28, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 75;
    sun.shadow.camera.left = -26;
    sun.shadow.camera.right = 26;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  private addObstacle(cx: number, cz: number, w: number, d: number): void {
    this.obstacles.push({
      minX: cx - w / 2 - 0.55,
      maxX: cx + w / 2 + 0.55,
      minZ: cz - d / 2 - 0.55,
      maxZ: cz + d / 2 + 0.55,
    });
  }

  private buildTownEnvironment(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshLambertMaterial({ color: 0x8bc379 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(9.6, 54),
      new THREE.MeshLambertMaterial({ color: 0x7c756c })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.015, -14);
    road.receiveShadow = true;
    this.scene.add(road);

    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe7e2d5 });
    for (let z = 6; z >= -34; z -= 4) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 1.8), stripeMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.025, z);
      this.scene.add(dash);
    }
    for (let x = -3.4; x <= 3.4; x += 1.13) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 2.2), stripeMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(x, 0.025, -1.5);
      this.scene.add(bar);
    }

    const sidewalkMat = new THREE.MeshLambertMaterial({ color: 0xd9cbb8 });
    [-6.6, 6.6].forEach((x) => {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 54), sidewalkMat);
      walk.position.set(x, 0.08, -14);
      walk.receiveShadow = true;
      this.scene.add(walk);
    });

    const farBuilding = new THREE.Mesh(
      new THREE.BoxGeometry(16, 11, 7),
      new THREE.MeshLambertMaterial({ color: 0xdccbb5 })
    );
    farBuilding.position.set(0, 5.5, -37);
    farBuilding.castShadow = true;
    farBuilding.receiveShadow = true;
    this.scene.add(farBuilding);
    this.addObstacle(0, -37, 16, 7);

    const winMat = new THREE.MeshLambertMaterial({ color: 0x5c7c99 });
    for (let row = 0; row < 3; row++) {
      for (let col = -2; col <= 2; col++) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 0.2), winMat);
        w.position.set(col * 2.7, 2.6 + row * 2.8, -33.45);
        this.scene.add(w);
      }
    }

    this.addFillerBuilding(12.2, -3.5, 6.5, 7.2, 6.2, 0xcab9a4, 'MARKET', 'FRESH DAILY', '#b45309');
    this.addFillerBuilding(12.2, -23.5, 6.5, 8.2, 7.0, 0x94a3b8, 'SALE 40% OFF', 'BOOKSTORE', '#1d4ed8');
    this.addFillerBuilding(-12.2, -14, 6.5, 6.4, 5.6, 0xe2d4c0, 'CITY POST', 'OPEN 9 - 6', '#475569');

    const treePositions: [number, number][] = [
      [-5.3, 1.8],
      [5.3, 1.8],
      [-5.3, -10.5],
      [5.3, -8.2],
      [-5.3, -18.0],
      [5.3, -18.5],
      [-5.3, -27.5],
      [5.3, -28.0],
    ];
    treePositions.forEach(([x, z]) => this.addLowPolyTree(x, z));

    const lampPositions: [number, number][] = [
      [-4.9, -2.5],
      [4.9, -4.5],
      [-4.9, -15.5],
      [4.9, -16.0],
      [-4.9, -25.5],
      [4.9, -25.5],
    ];
    lampPositions.forEach(([x, z]) => this.addStreetLamp(x, z));

    this.addBench(5.3, -1.0, -Math.PI / 2);
    this.addBench(-5.3, -14.2, Math.PI / 2);
  }

  /**
   * 副本 02 专属：四面封闭、暖光落地窗、带玻璃隔断与完整家具的阳光硅谷 AI 科技办公室！
   */
  private buildTechOfficeEnvironment(): void {
    // 1. 浅橡木地板 + 中央地毯走道 + 地脚线
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 48),
      new THREE.MeshLambertMaterial({ color: 0xe8d8c0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -13);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 43),
      new THREE.MeshLambertMaterial({ color: 0xdbe3ec })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.015, -13);
    carpet.receiveShadow = true;
    this.scene.add(carpet);

    // 2. 完整白色声学吊顶 + 橡木装饰梁 + 暖白长条 LED 灯带（彻底封闭室内空间，无天空漏洞！）
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 48),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 6.0, -13);
    this.scene.add(ceiling);

    const beamMat = new THREE.MeshLambertMaterial({ color: 0xd4b996 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    for (let z = 6; z >= -32; z -= 5.5) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(32, 0.22, 0.36), beamMat);
      beam.position.set(0, 5.88, z);
      this.scene.add(beam);

      const led = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.07, 0.16), ledMat);
      led.position.set(0, 5.75, z);
      this.scene.add(led);
    }

    // 3. 左右两侧完整封闭外墙 + 原木格栅立柱（消除任何虚空缝隙！）
    const wallMat = new THREE.MeshLambertMaterial({ color: 0xf3eee6 });
    const woodSlatMat = new THREE.MeshLambertMaterial({ color: 0xb6895b });
    [-15.2, 15.2].forEach((wx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 48), wallMat);
      sideWall.position.set(wx, 3.0, -13);
      sideWall.receiveShadow = true;
      this.scene.add(sideWall);

      for (let z = 6; z >= -32; z -= 6) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.0, 0.45), woodSlatMat);
        col.position.set(wx > 0 ? wx - 0.3 : wx + 0.3, 3.0, z);
        this.scene.add(col);
      }
    });

    // 4. 后方封闭前台墙（z = +9.5）+ 迎宾 Logo
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(32, 6.2, 0.5), wallMat);
    backWall.position.set(0, 3.0, 9.5);
    this.scene.add(backWall);

    // 5. 前方全景落地玻璃幕墙（z = -34.5）+ 深灰铝合金窗框 + 窗外蓝天硅谷天际线！
    const mullionMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const glassCurtain = new THREE.Mesh(
      new THREE.PlaneGeometry(31, 5.8),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    glassCurtain.position.set(0, 3.0, -34.4);
    this.scene.add(glassCurtain);

    for (let mx = -14; mx <= 14; mx += 4) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 6.0, 0.22), mullionMat);
      vBar.position.set(mx, 3.0, -34.4);
      this.scene.add(vBar);
    }
    [0.2, 3.1, 5.85].forEach((my) => {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(31, 0.16, 0.22), mullionMat);
      hBar.position.set(0, my, -34.4);
      this.scene.add(hBar);
    });

    const skylineMat = new THREE.MeshLambertMaterial({ color: 0x93c5fd });
    [-12, -7, -2, 3, 8, 13].forEach((bx, idx) => {
      const bh = 10 + (idx % 3) * 4.5;
      const b = new THREE.Mesh(new THREE.BoxGeometry(3.8, bh, 3), skylineMat);
      b.position.set(bx, bh / 2 - 2, -42);
      this.scene.add(b);
    });

    const logoSign = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.65),
      new THREE.MeshBasicMaterial({
        map: makeSignTexture(
          'NOVA AI LABS',
          'AI PRODUCT INTERNSHIP · WEEK 1',
          '#1e293b',
          '#38bdf8'
        ),
      })
    );
    logoSign.position.set(0, 4.75, -34.15);
    this.scene.add(logoSign);

    // 6. 室内休闲沙发区 + 原木书架 + 对侧开放工位（极大提升真实办公室丰富度！）
    this.addOfficeLounge(6.6, -2.5);
    this.addOfficeBookshelf(-13.8, -9.5, Math.PI / 2);
    this.addOfficeBookshelf(13.8, -15.5, -Math.PI / 2);
    this.addBackgroundWorkstation(-10.2, -9.5, Math.PI / 2);
    this.addBackgroundWorkstation(10.2, -15.5, -Math.PI / 2);
    this.addBackgroundWorkstation(-10.2, -21.5, Math.PI / 2);
    this.addBackgroundWorkstation(10.2, -27.5, -Math.PI / 2);

    // 7. 玻璃会议室隔断（分隔每个工作区，打造真正的多房间格局）
    const glassPartMat = new THREE.MeshLambertMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.28,
    });
    const dividerSpecs: [number, number][] = [
      [-10.2, -6.5],
      [10.2, -6.5],
      [-10.2, -12.5],
      [10.2, -12.5],
      [-10.2, -18.5],
      [10.2, -18.5],
      [-10.2, -24.5],
      [10.2, -24.5],
    ];
    dividerSpecs.forEach(([dx, dz]) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.6, 0.08), glassPartMat);
      panel.position.set(dx, 1.85, dz);
      this.scene.add(panel);
      const topFrame = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.12, 0.14), mullionMat);
      topFrame.position.set(dx, 3.65, dz);
      this.scene.add(topFrame);
    });

    // 8. 室内大型琴叶榕绿植
    const plantCoords: [number, number][] = [
      [-3.8, 1.2],
      [3.8, 1.2],
      [-3.8, -6.5],
      [3.8, -12.5],
      [-3.8, -18.5],
      [3.8, -24.5],
    ];
    plantCoords.forEach(([px, pz]) => {
      const pGroup = new THREE.Group();
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.22, 0.55, 10),
        new THREE.MeshLambertMaterial({ color: 0xf8fafc })
      );
      pot.position.y = 0.28;
      pot.castShadow = true;
      pGroup.add(pot);

      const leafMat = new THREE.MeshLambertMaterial({ color: 0x16a34a, flatShading: true });
      const foliage1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), leafMat);
      foliage1.position.y = 0.92;
      foliage1.castShadow = true;
      pGroup.add(foliage1);
      const foliage2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), leafMat);
      foliage2.position.set(0.2, 1.32, -0.1);
      pGroup.add(foliage2);

      pGroup.position.set(px, 0, pz);
      this.scene.add(pGroup);
      this.addObstacle(px, pz, 0.65, 0.65);
    });
  }

  private addOfficeLounge(x: number, z: number): void {
    const group = new THREE.Group();
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 2.8),
      new THREE.MeshLambertMaterial({ color: 0xf1f5f9 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.02;
    group.add(rug);

    const sofaMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.9), sofaMat);
    seat.position.set(0.4, 0.25, -0.7);
    seat.castShadow = true;
    group.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.22), sofaMat);
    back.position.set(0.4, 0.65, -1.08);
    back.castShadow = true;
    group.add(back);

    const table = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.38, 0.65),
      new THREE.MeshLambertMaterial({ color: 0xb6895b })
    );
    table.position.set(0.4, 0.2, 0.25);
    table.castShadow = true;
    group.add(table);

    group.position.set(x, 0, z);
    this.scene.add(group);
    this.addObstacle(x + 0.4, z - 0.2, 2.4, 2.2);
  }

  private addOfficeBookshelf(x: number, z: number, rotY: number): void {
    const group = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 2.4, 0.45),
      new THREE.MeshLambertMaterial({ color: 0x9a643b })
    );
    frame.position.y = 1.2;
    frame.castShadow = true;
    group.add(frame);

    const bookColors = [0x38bdf8, 0xfbbf24, 0xf43f5e, 0x34d399, 0x818cf8];
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 5; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.34, 0.34),
          new THREE.MeshLambertMaterial({ color: bookColors[(row + b) % bookColors.length] })
        );
        book.position.set(-0.62 + b * 0.31, 0.55 + row * 0.68, 0.08);
        group.add(book);
      }
    }
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    this.scene.add(group);
  }

  private addBackgroundWorkstation(x: number, z: number, rotY: number): void {
    const group = new THREE.Group();
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.08, 0.95),
      new THREE.MeshLambertMaterial({ color: 0xf8fafc })
    );
    desk.position.y = 0.76;
    desk.castShadow = true;
    group.add(desk);

    const legMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    [-0.82, 0.82].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 0.8), legMat);
      leg.position.set(lx, 0.38, 0);
      group.add(leg);
    });

    // 双屏显示器
    [-0.36, 0.36].forEach((mx) => {
      const mon = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.36, 0.04),
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );
      mon.position.set(mx, 1.08, -0.22);
      group.add(mon);
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.52, 0.3),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      scr.position.set(mx, 1.08, -0.195);
      group.add(scr);
    });

    // 人体工学办公椅
    const chairSeat = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.1, 0.55),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    chairSeat.position.set(0, 0.48, 0.55);
    group.add(chairSeat);
    const chairBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.65, 0.1),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    chairBack.position.set(0, 0.82, 0.8);
    group.add(chairBack);

    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    this.scene.add(group);
    this.addObstacle(x, z, 1.9, 1.6);
  }

  private buildAnywherePortal(): void {
    const group = new THREE.Group();
    group.userData.isPortal = true;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.35,
    });

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.3, 0.25, 16),
      new THREE.MeshLambertMaterial({ color: 0x1e293b })
    );
    base.position.y = 0.14;
    group.add(base);

    const archOuter = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.16, 12, 32), frameMat);
    archOuter.position.y = 2.15;
    group.add(archOuter);
    this.portalRingOuter = archOuter;

    const archInner = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.08, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    archInner.position.y = 2.15;
    group.add(archInner);
    this.portalRingInner = archInner;

    const energyCore = new THREE.Mesh(
      new THREE.CircleGeometry(1.32, 28),
      new THREE.MeshBasicMaterial({
        color: 0x818cf8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    energyCore.position.y = 2.15;
    group.add(energyCore);

    const signTex = makeSignTexture(
      'ANYWHERE DOOR',
      '✨ 任意门 · 一句话定制现实场景',
      '#4f46e5'
    );
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 1.25),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    sign.position.set(0, 4.45, 0.1);
    group.add(sign);

    const baseZ = this.theme === 'tech_office' ? -33.5 : -29.5;
    group.position.set(0, 0, baseZ);
    this.scene.add(group);
    this.portalGroup = group;
  }

  private addFillerBuilding(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    title: string,
    sub: string,
    signBg: string
  ): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.addObstacle(x, z, w, d);

    const signTex = makeSignTexture(title, sub, signBg);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 1.3),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    const facingDir = x > 0 ? -1 : 1;
    sign.position.set(x + facingDir * (w / 2 + 0.06), 3.3, z);
    sign.rotation.y = facingDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.scene.add(sign);
  }

  private addLowPolyTree(x: number, z: number): void {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.26, 1.5, 6),
      new THREE.MeshLambertMaterial({ color: 0x7c5338 })
    );
    trunk.position.y = 0.85;
    trunk.castShadow = true;
    group.add(trunk);

    const foliageMat = new THREE.MeshLambertMaterial({ color: 0x439c58, flatShading: true });
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), foliageMat);
    crown1.position.set(0, 2.35, 0);
    crown1.castShadow = true;
    group.add(crown1);

    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), foliageMat);
    crown2.position.set(0.4, 3.1, -0.2);
    crown2.castShadow = true;
    group.add(crown2);

    const pot = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.35, 1.25),
      new THREE.MeshLambertMaterial({ color: 0x9b8f82 })
    );
    pot.position.y = 0.25;
    pot.receiveShadow = true;
    group.add(pot);

    group.position.set(x, 0, z);
    this.scene.add(group);
    this.addObstacle(x, z, 1.1, 1.1);
  }

  private addStreetLamp(x: number, z: number): void {
    const group = new THREE.Group();
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 6), poleMat);
    pole.position.y = 2.1;
    pole.castShadow = true;
    group.add(pole);

    const dir = x < 0 ? 1 : -1;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.08), poleMat);
    arm.position.set(dir * 0.4, 4.1, 0);
    group.add(arm);

    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    bulb.position.set(dir * 0.72, 3.98, 0);
    group.add(bulb);

    group.position.set(x, 0, z);
    this.scene.add(group);
  }

  private addBench(x: number, z: number, rotY: number): void {
    const group = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x9a643b });
    const metal = new THREE.MeshLambertMaterial({ color: 0x334155 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.55), wood);
    seat.position.y = 0.58;
    seat.castShadow = true;
    group.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 0.08), wood);
    back.position.set(0, 0.9, -0.24);
    back.castShadow = true;
    group.add(back);

    [-0.7, 0.7].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.48), metal);
      leg.position.set(lx, 0.32, 0);
      group.add(leg);
    });

    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    this.scene.add(group);
  }

  private createCounterPropMesh(prop: CounterProp, x: number, z: number): PropEntity {
    const group = buildPropMeshGroup(prop.visualType);
    group.userData.propId = prop.id;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.3, 18),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    group.add(ring);

    const baseY = 1.13;
    group.position.set(x, baseY, z);
    this.scene.add(group);

    return { prop, group, ring, baseY };
  }

  /**
   * 打造每家店独特的背景精装（菜单黑板 + 暖色吊灯 + 咖啡机/发光烤箱/药柜）
   */
  private buildShopInteriorProps(
    shopGroup: THREE.Group,
    sc: NpcScenario,
    wallX: number,
    facingDir: number
  ): {
    lampBulbMats: THREE.MeshStandardMaterial[];
    ovenGlowMat?: THREE.MeshStandardMaterial;
  } {
    const rotY = facingDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const lampBulbMats: THREE.MeshStandardMaterial[] = [];
    let ovenGlowMat: THREE.MeshStandardMaterial | undefined;

    // 1. 温暖木质护墙板背景（彻底告别冷冰冰深灰墙！）
    const backdrop = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 2.9, 5.2),
      new THREE.MeshLambertMaterial({ color: 0xe7dcc9 })
    );
    backdrop.position.set(wallX + facingDir * 0.08, 1.6, sc.position.z);
    backdrop.receiveShadow = true;
    shopGroup.add(backdrop);

    // 2. 高清 3D 菜单黑板（正挂在 NPC 背后上方，对话时直接可读！）
    const menuBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.24),
      new THREE.MeshBasicMaterial({ map: makeMenuBoardTexture(sc) })
    );
    menuBoard.position.set(wallX + facingDir * 0.2, 2.48, sc.position.z);
    menuBoard.rotation.y = rotY;
    shopGroup.add(menuBoard);

    // 3. 两盏温暖吊灯
    [-1.4, 1.4].forEach((oz) => {
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.55, 6),
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );
      cord.position.set(wallX + facingDir * 1.15, 2.9, sc.position.z + oz);
      shopGroup.add(cord);

      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.22, 12),
        new THREE.MeshLambertMaterial({ color: 0x334155 })
      );
      shade.position.set(wallX + facingDir * 1.15, 2.6, sc.position.z + oz);
      shopGroup.add(shade);

      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
      });
      lampBulbMats.push(bulbMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bulbMat);
      bulb.position.set(wallX + facingDir * 1.15, 2.48, sc.position.z + oz);
      shopGroup.add(bulb);
    });

    // 4. 专属店铺后吧台道具（咖啡机 / 发光烤炉 / 整齐药架）
    const shelfWood = new THREE.MeshLambertMaterial({ color: 0x8d5b3e });
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 4.4), shelfWood);
    shelf.position.set(wallX + facingDir * 0.42, 1.28, sc.position.z);
    shopGroup.add(shelf);

    if (sc.campaignId === 'pm_office') {
      // 科技办公室后墙：双屏显示器 / 玻璃白板便签 / 咖啡机
      const screenFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.52, 0.95),
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );
      screenFrame.position.set(wallX + facingDir * 0.42, 1.62, sc.position.z - 1.35);
      shopGroup.add(screenFrame);

      const glowScreen = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.42, 0.84),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      glowScreen.position.set(wallX + facingDir * 0.44, 1.62, sc.position.z - 1.35);
      shopGroup.add(glowScreen);

      // 右侧彩色便利贴白板区
      const noteColors = [0xfef08a, 0x6ee7b7, 0xfda4af, 0x93c5fd];
      noteColors.forEach((nc, idx) => {
        const note = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.22, 0.22),
          new THREE.MeshBasicMaterial({ color: nc })
        );
        note.position.set(
          wallX + facingDir * 0.22,
          1.5 + (idx % 2) * 0.28,
          sc.position.z + 1.15 + Math.floor(idx / 2) * 0.3
        );
        shopGroup.add(note);
      });
    } else if (sc.id === 'coffee') {
      // 复古意式双头咖啡机
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.55, 0.9),
        new THREE.MeshLambertMaterial({ color: 0xd97706 })
      );
      body.position.set(wallX + facingDir * 0.45, 1.6, sc.position.z - 1.35);
      shopGroup.add(body);
      const chrome = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.35, 0.72),
        new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
      );
      chrome.position.set(wallX + facingDir * 0.68, 1.56, sc.position.z - 1.35);
      shopGroup.add(chrome);

      // 右侧咖啡豆罐子
      [1.1, 1.55].forEach((oz) => {
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.13, 0.34, 10),
          new THREE.MeshLambertMaterial({ color: 0x78350f })
        );
        jar.position.set(wallX + facingDir * 0.45, 1.5, sc.position.z + oz);
        shopGroup.add(jar);
      });
    } else if (sc.id === 'bakery') {
      // 暖光烘焙烤箱（说到 warm it up 会亮起暖橙灯！）
      const oven = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.68, 1.05),
        new THREE.MeshLambertMaterial({ color: 0x475569 })
      );
      oven.position.set(wallX + facingDir * 0.45, 1.66, sc.position.z - 1.3);
      shopGroup.add(oven);

      ovenGlowMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xea580c,
        emissiveIntensity: 0.4,
      });
      const ovenWindow = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.38, 0.74),
        ovenGlowMat
      );
      ovenWindow.position.set(wallX + facingDir * 0.7, 1.66, sc.position.z - 1.3);
      shopGroup.add(ovenWindow);

      // 右侧叠放面包托盘
      [1.15, 1.65].forEach((oz) => {
        const miniLoaf = buildPropMeshGroup('croissant');
        miniLoaf.scale.setScalar(0.8);
        miniLoaf.position.set(wallX + facingDir * 0.45, 1.34, sc.position.z + oz);
        shopGroup.add(miniLoaf);
      });
    } else {
      // 药房整齐药盒货架 + 绿十字灯箱
      const colors = [0x38bdf8, 0x34d399, 0xfbbf24, 0xfb7185, 0xa78bfa];
      for (let i = 0; i < 6; i++) {
        const oz = i < 3 ? -1.7 + i * 0.32 : 1.05 + (i - 3) * 0.32;
        const med = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.28, 0.22),
          new THREE.MeshLambertMaterial({ color: colors[i % colors.length] })
        );
        med.position.set(wallX + facingDir * 0.45, 1.47, sc.position.z + oz);
        shopGroup.add(med);
      }
    }

    return { lampBulbMats, ovenGlowMat };
  }

  private buildShopsAndNpcs(scenarios: NpcScenario[]): void {
    const isOfficeTheme = this.theme === 'tech_office';

    scenarios.forEach((sc) => {
      const isLeftSide = sc.position.x < 0;
      const shopX = isLeftSide ? -12.3 : 12.3;
      const facingDir = isLeftSide ? 1 : -1;
      const frontWallX = isOfficeTheme ? shopX + facingDir * 3.1 : shopX + facingDir * 3.4;

      const shopGroup = new THREE.Group();

      const bodyMat = new THREE.MeshLambertMaterial({
        color: isOfficeTheme ? 0xe9e4dc : 0xcbd5e1,
      });
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(isOfficeTheme ? 6.2 : 6.8, 5.8, isOfficeTheme ? 5.6 : 6.8),
        bodyMat
      );
      body.position.set(shopX, 2.9, sc.position.z);
      body.castShadow = true;
      body.receiveShadow = true;
      shopGroup.add(body);
      this.addObstacle(shopX, sc.position.z, isOfficeTheme ? 6.2 : 6.8, isOfficeTheme ? 5.6 : 6.8);

      const trimMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 5.8), trimMat);
      roofTrim.position.set(shopX, isOfficeTheme ? 5.65 : 5.85, sc.position.z);
      shopGroup.add(roofTrim);

      // 室外小镇保留雨棚，室内办公室改为现代平直灯光挑檐
      const awningMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(isOfficeTheme ? 1.8 : 2.2, 0.16, 5.4),
        awningMat
      );
      awning.position.set(
        isOfficeTheme ? frontWallX + facingDir * 0.85 : shopX + facingDir * 4.35,
        isOfficeTheme ? 3.45 : 3.22,
        sc.position.z
      );
      if (!isOfficeTheme) {
        awning.rotation.z = facingDir * -0.18;
      }
      awning.castShadow = true;
      shopGroup.add(awning);

      const graySignTex = makeSignTexture(
        sc.shopName,
        `${sc.shopNameZh} · 待通关点亮`,
        sc.themeColor,
        '#ffffff',
        true
      );
      const litSignTex = makeSignTexture(
        sc.shopName,
        `${sc.shopNameZh} · ★ 已点亮`,
        sc.themeColor,
        '#ffffff',
        false
      );
      const signMat = new THREE.MeshBasicMaterial({ map: graySignTex });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.45), signMat);
      sign.position.set(frontWallX + facingDir * 0.08, 4.5, sc.position.z);
      sign.rotation.y = facingDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      shopGroup.add(sign);

      // 店内精装背景（菜单黑板 + 吊灯 + 咖啡机/烤炉/药架）
      const { lampBulbMats, ovenGlowMat } = this.buildShopInteriorProps(
        shopGroup,
        sc,
        frontWallX,
        facingDir
      );

      // 两侧点缀橱窗玻璃条
      const windowMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        emissive: 0xfef08a,
        emissiveIntensity: 0.0,
        transparent: true,
        opacity: 0.35,
      });

      // 木纹台面 + 柜台主体
      const counterX = sc.position.x + facingDir * 0.98;
      const counterMat = new THREE.MeshLambertMaterial({ color: 0x94897c });
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.02, 3.7), counterMat);
      counter.position.set(counterX, 0.56, sc.position.z);
      counter.castShadow = true;
      counter.receiveShadow = true;
      shopGroup.add(counter);

      const counterTop = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.09, 3.82),
        new THREE.MeshLambertMaterial({ color: 0xd6b894 })
      );
      counterTop.position.set(counterX, 1.09, sc.position.z);
      counterTop.receiveShadow = true;
      shopGroup.add(counterTop);

      // 摆上可点击 3D 实物（稍微左偏给右侧 POS 机留出黄金位）
      sc.counterProps.forEach((cp, idx) => {
        const zShift = (idx - 1) * 0.84 - facingDir * 0.35;
        const entity = this.createCounterPropMesh(cp, counterX, sc.position.z + zShift);
        this.props.push(entity);
      });

      // 柜台右侧摆上真实「3D POS 刷卡机」（玩家视角的右侧，极其顺眼！）
      const posZ = sc.position.z + facingDir * 1.42;
      const posGroup = new THREE.Group();
      posGroup.userData.posScenarioId = sc.id;

      const posBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.16, 0.28),
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );
      posBase.position.y = 0.08;
      posBase.castShadow = true;
      posGroup.add(posBase);

      const posHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.26, 0.22),
        new THREE.MeshLambertMaterial({ color: 0x0f172a })
      );
      posHead.position.set(0, 0.22, 0);
      posHead.rotation.z = facingDir * -0.45;
      posGroup.add(posHead);

      const posScreenMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x10b981,
        emissiveIntensity: 0.08,
      });
      const posScreen = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.2, 0.18),
        posScreenMat
      );
      posScreen.position.set(facingDir * 0.13, 0.24, 0);
      posScreen.rotation.z = facingDir * -0.45;
      posGroup.add(posScreen);

      posGroup.position.set(counterX + facingDir * 0.08, 1.13, posZ);
      shopGroup.add(posGroup);
      this.posMeshes.push(posGroup);

      this.scene.add(shopGroup);

      this.shopVisuals.set(sc.id, {
        scenarioId: sc.id,
        transitions: [
          {
            material: bodyMat,
            grayColor: new THREE.Color(0xcbd5e1),
            litColor: new THREE.Color(0xfbf1de),
          },
          {
            material: trimMat,
            grayColor: new THREE.Color(0x94a3b8),
            litColor: new THREE.Color(sc.accentHex),
          },
          {
            material: awningMat,
            grayColor: new THREE.Color(0x94a3b8),
            litColor: new THREE.Color(sc.accentHex),
          },
          {
            material: counterMat,
            grayColor: new THREE.Color(0x94897c),
            litColor: new THREE.Color(0x8d5534),
          },
        ],
        windowMat,
        lampBulbMats,
        ovenGlowMat,
        ovenHotUntil: 0,
        signMat,
        graySignTex,
        litSignTex,
        posScreenMat,
        posWorldPos: new THREE.Vector3(counterX + facingDir * 0.1, 1.52, posZ),
        litProgress: 0,
        targetLit: 0,
        center: new THREE.Vector3(sc.position.x, 2.2, sc.position.z),
      });

      const npcEntity = this.createNpcCharacter(sc, facingDir);
      this.npcs.push(npcEntity);
    });
  }

  /**
   * 重塑 3 个有辨识度、带脖子/腮红/动嘴/围裙帽子眼镜的精致角色！
   */
  private createNpcCharacter(scenario: NpcScenario, facingDir: number): NpcEntity {
    const group = new THREE.Group();
    group.userData.npcId = scenario.id;

    const isLeftSide = scenario.position.x < 0;
    const isOffice = scenario.campaignId === 'pm_office';
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xf6cba6 });
    const baseShirtColor = isOffice
      ? scenario.id === 'pm-day2-standup'
        ? 0x1e293b
        : scenario.id === 'pm-day3-prd'
          ? 0xf59e0b
          : scenario.id === 'pm-day4-metrics'
            ? 0x1e3a8a
            : scenario.id === 'pm-day5-demo'
              ? 0x881337
              : 0xfb7185
      : scenario.id === 'pharmacy'
        ? 0xf8fafc
        : scenario.id === 'bakery'
          ? 0xfef3c7
          : 0xf1f5f9;
    const baseShirtMat = new THREE.MeshLambertMaterial({ color: baseShirtColor });
    const outfitMat = new THREE.MeshLambertMaterial({ color: isOffice ? baseShirtColor : 0x64748b });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x263244 });
    const hairColor =
      scenario.id === 'bakery' || scenario.id === 'pm-day1-pantry'
        ? 0x7c3f1d
        : scenario.id === 'pm-day3-prd'
          ? 0x92400e
          : scenario.id === 'pharmacy' || scenario.id === 'pm-day2-standup'
            ? 0x1e293b
            : 0x452613;
    const hairMat = new THREE.MeshLambertMaterial({ color: hairColor });
    void isLeftSide;

    // 腿
    [-0.14, 0.14].forEach((ox) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.24), pantsMat);
      leg.position.set(ox, 0.36, 0);
      leg.castShadow = true;
      group.add(leg);
    });

    // 躯干衬衣 + 职业围裙/白大褂前片
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.74, 0.32), baseShirtMat);
    torso.position.y = 1.08;
    torso.castShadow = true;
    group.add(torso);

    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.64, 0.35),
      scenario.id === 'pharmacy' ? baseShirtMat : outfitMat
    );
    apron.position.set(0, 1.02, 0.01);
    group.add(apron);

    // 药剂师蓝色领带/胸牌
    if (scenario.id === 'pharmacy') {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.36), outfitMat);
      tie.position.set(0, 1.18, 0.01);
      group.add(tie);
      const badge = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.08, 0.37),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      badge.position.set(0.15, 1.24, 0.01);
      group.add(badge);
    }

    // 脖子（歪头不再断开悬空！）
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.16, 10), skinMat);
    neck.position.y = 1.49;
    group.add(neck);

    // 左臂 + 手掌
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.37, 1.38, 0);
    const leftArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.17), baseShirtMat);
    leftArmMesh.position.y = -0.22;
    leftArmMesh.castShadow = true;
    leftArmPivot.add(leftArmMesh);
    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), skinMat);
    leftHand.position.y = -0.5;
    leftArmPivot.add(leftHand);
    group.add(leftArmPivot);

    // 右臂 + 手掌 + 托盘锚点（举起食物稳稳托住不穿模！）
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.37, 1.38, 0);
    const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.17), baseShirtMat);
    rightArmMesh.position.y = -0.22;
    rightArmMesh.castShadow = true;
    rightArmPivot.add(rightArmMesh);
    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), skinMat);
    rightHand.position.y = -0.5;
    rightArmPivot.add(rightHand);

    const heldPropAnchor = new THREE.Group();
    heldPropAnchor.position.set(0, -0.54, 0.14);
    rightArmPivot.add(heldPropAnchor);
    group.add(rightArmPivot);

    // 头部枢轴 + 丰富五官（眉毛 + 腮红 + 说话会张合的嘴！）
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.54, 0);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), skinMat);
    head.position.y = 0.22;
    head.castShadow = true;
    headPivot.add(head);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.15, 0.48), hairMat);
    hair.position.y = 0.44;
    headPivot.add(hair);

    // 后脑勺头发
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.34, 0.14), hairMat);
    backHair.position.set(0, 0.28, -0.19);
    headPivot.add(backHair);

    // 眼睛 + 眉毛 + 粉嫩腮红 + 动嘴
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xfda4af });
    [-0.1, 0.1].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 0.04), darkMat);
      eye.position.set(ex, 0.24, 0.22);
      headPivot.add(eye);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.03), hairMat);
      brow.position.set(ex, 0.31, 0.225);
      headPivot.add(brow);

      const blush = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.02), blushMat);
      blush.position.set(ex * 1.45, 0.17, 0.222);
      headPivot.add(blush);
    });

    const mouthMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.035, 0.03),
      new THREE.MeshBasicMaterial({ color: 0x9f1239 })
    );
    mouthMesh.position.set(0, 0.12, 0.225);
    headPivot.add(mouthMesh);

    // 专属职业头饰（一眼辨识！）
    if (scenario.id === 'coffee') {
      // 咖啡师鸭舌帽
      const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.48), outfitMat);
      capTop.position.set(0, 0.51, 0.02);
      headPivot.add(capTop);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.22), outfitMat);
      brim.position.set(0, 0.46, 0.29);
      headPivot.add(brim);
    } else if (scenario.id === 'bakery') {
      // 面包师蓬松白色厨师帽
      const chefBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.23, 0.12, 12),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      chefBand.position.y = 0.54;
      headPivot.add(chefBand);
      const chefPuff = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 12, 8),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      chefPuff.scale.set(1.05, 0.68, 1.05);
      chefPuff.position.y = 0.68;
      headPivot.add(chefPuff);
    } else if (
      scenario.id === 'pharmacy' ||
      scenario.id === 'pm-day2-standup' ||
      scenario.id === 'pm-day4-metrics' ||
      scenario.id === 'pm-day5-demo'
    ) {
      // 眼镜（药剂师 / 研发 Kevin / 总监 Marcus / VP Elena）
      const glassMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
      [-0.1, 0.1].forEach((gx) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 6, 14), glassMat);
        rim.position.set(gx, 0.24, 0.235);
        headPivot.add(rim);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 0.015), glassMat);
      bridge.position.set(0, 0.24, 0.235);
      headPivot.add(bridge);
    }

    group.add(headPivot);

    // 头顶 3D 表情气泡 Sprite
    const emojiSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeEmojiBubbleTexture('😄'),
        transparent: true,
        depthTest: false,
      })
    );
    emojiSprite.position.set(0.62, 2.38, 0.1);
    emojiSprite.scale.set(0.72, 0.72, 1);
    emojiSprite.visible = false;
    group.add(emojiSprite);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        flatShading: true,
      })
    );
    diamond.position.y = 2.68;
    group.add(diamond);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.85, 24),
      new THREE.MeshBasicMaterial({
        color: scenario.accentHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.18;
    group.add(ring);

    group.position.set(scenario.position.x, 0.16, scenario.position.z);
    group.rotation.y = facingDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.scene.add(group);

    return {
      scenario,
      group,
      diamond,
      ring,
      outfitMat,
      grayOutfitColor: new THREE.Color(0x64748b),
      litOutfitColor: new THREE.Color(scenario.accentHex),
      baseY: 0.16,
      rightArmPivot,
      leftArmPivot,
      headPivot,
      mouthMesh,
      heldPropAnchor,
      heldPropMesh: null,
      emojiSprite,
      emojiHideAt: 0,
      currentAction: 'idle',
      actionStartedAt: 0,
      actionUntil: 0,
      steamUntil: 0,
      lastSteamEmitAt: 0,
      isSpeaking: false,
    };
  }

  public setNpcSpeaking(npcId: string, speaking: boolean): void {
    const npc = this.npcs.find((n) => n.scenario.id === npcId);
    if (npc) npc.isSpeaking = speaking;
  }

  public setPayReadyNpc(npcId: string | null): void {
    this.payReadyNpcId = npcId;
    if (!npcId) {
      this.lastAnchorSent = null;
      this.callbacks.onPosAnchorUpdate(null);
    }
  }

  public triggerNpcPerformance(
    npcId: string,
    opts: {
      action: NpcActionType;
      propType?: PropVisualType | 'none';
      mood?: NpcMoodType;
    }
  ): void {
    const npc = this.npcs.find((n) => n.scenario.id === npcId);
    if (!npc) return;

    const now = this.clock.elapsedTime;
    npc.currentAction = opts.action;
    npc.actionStartedAt = now;
    npc.actionUntil =
      now +
      (opts.action === 'hold_item' ||
      opts.action === 'hand_over' ||
      opts.action === 'warm_oven'
        ? 5.2
        : 2.6);

    if (npc.heldPropMesh) {
      npc.heldPropAnchor.remove(npc.heldPropMesh);
      npc.heldPropMesh = null;
    }

    if (opts.propType && opts.propType !== 'none') {
      const holder = new THREE.Group();
      // 小木托盘让手持更自然不悬空
      const tray = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.21, 0.03, 14),
        new THREE.MeshLambertMaterial({ color: 0x78350f })
      );
      holder.add(tray);

      const propObj = buildPropMeshGroup(opts.propType);
      propObj.position.y = 0.02;
      holder.add(propObj);

      holder.scale.setScalar(1.18);
      npc.heldPropAnchor.add(holder);
      npc.heldPropMesh = holder;
    }

    if (
      opts.action === 'warm_oven' ||
      opts.propType === 'cup' ||
      opts.propType === 'croissant' ||
      opts.propType === 'cinnamon_roll'
    ) {
      npc.steamUntil = now + (opts.action === 'warm_oven' ? 5.5 : 3.6);
      const shop = this.shopVisuals.get(npcId);
      if (shop && opts.action === 'warm_oven') {
        shop.ovenHotUntil = now + 4.5;
      }
    }

    const mood = opts.mood ?? (opts.action === 'think' ? 'thinking' : 'happy');
    const emoji =
      opts.action === 'warm_oven'
        ? '🔥'
        : opts.action === 'jump_happy'
          ? '🎉'
          : MOOD_EMOJI_MAP[mood] ?? '😄';

    const mat = npc.emojiSprite.material as THREE.SpriteMaterial;
    if (mat.map) mat.map.dispose();
    mat.map = makeEmojiBubbleTexture(emoji);
    mat.needsUpdate = true;
    npc.emojiSprite.visible = true;
    npc.emojiHideAt = now + 3.8;
  }

  /**
   * V0.4.5 核心：主角上前迈近柜台 + 伸出 3D 手刷卡（贴向 POS 机）→ 叮咚 → 战利品飞入背包！
   */
  public triggerFirstPersonPaySequence(
    npcId: string,
    propType: PropVisualType,
    callbacks: { onCardTapHit: () => void; onLootLaunch: () => void }
  ): void {
    const shop = this.shopVisuals.get(npcId);
    if (!shop) {
      callbacks.onCardTapHit();
      callbacks.onLootLaunch();
      this.triggerLootFlyToPlayer(npcId, propType);
      return;
    }

    if (this.paySequence) {
      this.scene.remove(this.paySequence.handGroup);
      this.paySequence = null;
    }

    const handGroup = buildPlayerCardHand();
    this.scene.add(handGroup);

    this.paySequence = {
      npcId,
      propType,
      posWorld: shop.posWorldPos.clone(),
      elapsed: 0,
      tapFired: false,
      lootFired: false,
      handGroup,
      onCardTapHit: callbacks.onCardTapHit,
      onLootLaunch: callbacks.onLootLaunch,
    };
  }

  public triggerLootFlyToPlayer(npcId: string, propType: PropVisualType): void {
    const npc = this.npcs.find((n) => n.scenario.id === npcId);
    const startPos = npc
      ? new THREE.Vector3(npc.scenario.position.x, 1.55, npc.scenario.position.z)
      : new THREE.Vector3(this.playerPos.x, 1.5, this.playerPos.z - 2.5);

    const mesh = buildPropMeshGroup(propType);
    mesh.scale.setScalar(1.32);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.flyingLoots.push({
      mesh,
      startPos: startPos.clone(),
      progress: 0,
      duration: 0.92,
    });

    if (npc) {
      this.triggerNpcPerformance(npcId, {
        action: 'jump_happy',
        propType: 'none',
        mood: 'love',
      });
    }
  }

  private spawnSteamPuff(worldPos: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.075 + Math.random() * 0.05, 7, 7),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
      })
    );
    mesh.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.16,
      worldPos.y + 0.25,
      worldPos.z + (Math.random() - 0.5) * 0.16
    );
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 0.22,
        0.75 + Math.random() * 0.45,
        (Math.random() - 0.5) * 0.22
      ),
      life: 0,
      maxLife: 1.15,
      isSteam: true,
    });
  }

  private spawnCelebrationBurst(center: THREE.Vector3, accentHex: number): void {
    const palette = [accentHex, 0xfbbf24, 0x34d399, 0x38bdf8, 0xf472b6];
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11 + Math.random() * 0.08, 0),
        new THREE.MeshBasicMaterial({ color: palette[i % palette.length] })
      );
      mesh.position.set(
        center.x + (Math.random() - 0.5) * 2.4,
        center.y + (Math.random() - 0.5) * 1.2,
        center.z + (Math.random() - 0.5) * 2.8
      );
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 2.5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.6 + Math.random() * 2.8,
          Math.sin(angle) * speed
        ),
        life: 0,
        maxLife: 1.5 + Math.random() * 0.9,
      });
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.controlsLocked) return;
    if (
      document.activeElement instanceof HTMLInputElement ||
      document.activeElement instanceof HTMLTextAreaElement
    ) {
      return;
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lookPointerId = e.pointerId;
    if (this.controlsLocked) return;
    this.isPointerLooking = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isPointerLooking || e.pointerId !== this.lookPointerId || this.controlsLocked) {
      return;
    }
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    this.yaw -= dx * 0.0042;
    this.pitch = Math.max(-0.55, Math.min(0.45, this.pitch - dy * 0.0034));
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.lookPointerId) return;
    this.isPointerLooking = false;
    this.lookPointerId = null;

    const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (moved >= 8) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    // 0. 优先检测是否直接点击了柜台上的 3D POS 刷卡机！
    const posHits = this.raycaster.intersectObjects(this.posMeshes, true);
    if (posHits.length > 0) {
      let obj: THREE.Object3D | null = posHits[0].object;
      while (obj && !obj.userData.posScenarioId) {
        obj = obj.parent;
      }
      if (obj?.userData.posScenarioId) {
        this.callbacks.onPosClick(String(obj.userData.posScenarioId));
        return;
      }
    }

    // 1. 柜台 3D 实物点击
    const propHits = this.raycaster.intersectObjects(
      this.props.map((p) => p.group),
      true
    );
    if (propHits.length > 0) {
      let obj: THREE.Object3D | null = propHits[0].object;
      while (obj && !obj.userData.propId) {
        obj = obj.parent;
      }
      const found = this.props.find((p) => p.prop.id === obj?.userData.propId);
      if (found) {
        this.callbacks.onPropClick(found.prop);
        return;
      }
    }

    if (this.controlsLocked) return;

    // 2. 任意门
    if (this.portalGroup) {
      const portalHits = this.raycaster.intersectObject(this.portalGroup, true);
      if (portalHits.length > 0) {
        this.callbacks.onPortalClick();
        return;
      }
    }

    // 3. NPC
    const npcHits = this.raycaster.intersectObjects(
      this.npcs.map((n) => n.group),
      true
    );
    if (npcHits.length > 0) {
      let obj: THREE.Object3D | null = npcHits[0].object;
      while (obj && !obj.userData.npcId) {
        obj = obj.parent;
      }
      const npc = this.npcs.find((n) => n.scenario.id === obj?.userData.npcId);
      if (npc) {
        this.teleportToScenario(npc.scenario);
        this.callbacks.onNpcClick(npc.scenario);
      }
    }
  };

  public setJoystick(x: number, y: number): void {
    this.joyVec.x = x;
    this.joyVec.y = y;
  }

  public setControlsLocked(locked: boolean): void {
    this.controlsLocked = locked;
    if (locked) {
      this.keys.clear();
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    }
  }

  public setPointedPropId(propId: string | null): void {
    this.pointedPropId = propId;
  }

  public setCompletedIds(ids: string[]): void {
    const nextSet = new Set(ids);

    this.npcs.forEach((n) => {
      const wasDone = this.completedIds.has(n.scenario.id);
      const isDone = nextSet.has(n.scenario.id);

      const mat = n.diamond.material as THREE.MeshStandardMaterial;
      if (isDone) {
        mat.color.setHex(0x22c55e);
        mat.emissive.setHex(0x15803d);
      } else {
        mat.color.setHex(0xfbbf24);
        mat.emissive.setHex(0xd97706);
      }

      const shop = this.shopVisuals.get(n.scenario.id);
      if (shop) {
        shop.targetLit = isDone ? 1 : 0;
        if (isDone && !wasDone) {
          shop.signMat.map = shop.litSignTex;
          shop.signMat.needsUpdate = true;
          this.spawnCelebrationBurst(shop.center, n.scenario.accentHex);
        } else if (!isDone && wasDone) {
          shop.signMat.map = shop.graySignTex;
          shop.signMat.needsUpdate = true;
        }
      }
    });

    this.completedIds = nextSet;
  }

  public setActiveNpc(id: string | null): void {
    this.activeNpcId = id;
    if (!id) {
      this.dialogueCamTarget = null;
      this.pitch = -0.05;
      this.playerPos.y = 1.65;
      return;
    }
    const npc = this.npcs.find((n) => n.scenario.id === id);
    if (!npc) return;
    const isLeftSide = npc.scenario.position.x < 0;
    const facingDir = isLeftSide ? 1 : -1;
    const camX = npc.scenario.position.x + facingDir * 4.55;
    const camZ = npc.scenario.position.z;
    const targetYaw = isLeftSide ? Math.PI / 2 : -Math.PI / 2;
    this.dialogueCamTarget = {
      pos: new THREE.Vector3(camX, 1.92, camZ),
      yaw: targetYaw,
      pitch: -0.22,
    };
  }

  public teleportToScenario(scenario: NpcScenario): void {
    this.playerPos.set(scenario.teleportPos.x, 1.65, scenario.teleportPos.z);
    this.yaw = scenario.teleportPos.yaw;
    this.pitch = -0.06;
  }

  public teleportToPortal(): void {
    this.playerPos.set(0, 1.65, -23.5);
    this.yaw = 0;
    this.pitch = 0.04;
  }

  private isBlocked(x: number, z: number): boolean {
    const minZ = this.theme === 'tech_office' ? -31.2 : -27.2;
    if (x < -8.2 || x > 8.2 || z > 9.0 || z < minZ) return true;
    for (const o of this.obstacles) {
      if (x >= o.minX && x <= o.maxX && z >= o.minZ && z <= o.maxZ) {
        return true;
      }
    }
    return false;
  }

  private updateMovement(dt: number): void {
    if (this.controlsLocked) return;

    if (this.keys.has('KeyQ')) this.yaw += 1.8 * dt;
    if (this.keys.has('KeyE')) this.yaw -= 1.8 * dt;

    let forwardInput = 0;
    let rightInput = 0;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rightInput += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rightInput -= 1;

    forwardInput += -this.joyVec.y;
    rightInput += this.joyVec.x;

    const mag = Math.hypot(forwardInput, rightInput);
    if (mag > 0.04) {
      const clampedMag = Math.min(mag, 1);
      const nf = (forwardInput / mag) * clampedMag;
      const nr = (rightInput / mag) * clampedMag;

      const speed = 5.4 * dt;
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);

      const moveX = (-sinY * nf + cosY * nr) * speed;
      const moveZ = (-cosY * nf - sinY * nr) * speed;

      const nextX = this.playerPos.x + moveX;
      const nextZ = this.playerPos.z + moveZ;

      if (!this.isBlocked(nextX, this.playerPos.z)) {
        this.playerPos.x = nextX;
      }
      if (!this.isBlocked(this.playerPos.x, nextZ)) {
        this.playerPos.z = nextZ;
      }
    }
  }

  private updateNpcAnimations(dt: number, elapsed: number): void {
    const tmpWorld = new THREE.Vector3();

    for (const npc of this.npcs) {
      npc.diamond.rotation.y = elapsed * 2.1;
      npc.diamond.position.y = 2.68 + Math.sin(elapsed * 3.2) * 0.09;

      // 说话时自然张合的小嘴！
      const targetMouthScaleY = npc.isSpeaking
        ? 1.0 + Math.abs(Math.sin(elapsed * 18)) * 2.2
        : 0.7;
      npc.mouthMesh.scale.y +=
        (targetMouthScaleY - npc.mouthMesh.scale.y) * Math.min(1, dt * 18);

      const active = elapsed < npc.actionUntil ? npc.currentAction : 'idle';
      if (elapsed >= npc.actionUntil && npc.currentAction !== 'idle') {
        npc.currentAction = 'idle';
        if (npc.heldPropMesh) {
          npc.heldPropAnchor.remove(npc.heldPropMesh);
          npc.heldPropMesh = null;
        }
      }

      if (npc.emojiSprite.visible) {
        npc.emojiSprite.position.y = 2.34 + Math.sin(elapsed * 5.2) * 0.07;
        if (elapsed > npc.emojiHideAt) {
          npc.emojiSprite.visible = false;
        }
      }

      let targetJumpY = Math.sin(elapsed * 2.0) * 0.014;
      let rightArmX = 0;
      let rightArmZ = 0;
      let leftArmX = 0;
      let leftArmZ = 0;
      let headZ = 0;
      let headX = 0;

      const t = elapsed - npc.actionStartedAt;

      if (active === 'wave') {
        rightArmX = -2.4;
        rightArmZ = -0.35 + Math.sin(t * 11) * 0.35;
        headZ = Math.sin(t * 5) * 0.07;
      } else if (active === 'hold_item' || active === 'warm_oven') {
        rightArmX = -1.55 + Math.sin(t * 3.2) * 0.07;
        rightArmZ = -0.14;
        if (active === 'warm_oven') {
          leftArmX = -0.7 + Math.sin(t * 6) * 0.14;
        }
      } else if (active === 'hand_over') {
        rightArmX = -1.2;
        leftArmX = -1.05;
      } else if (active === 'jump_happy') {
        targetJumpY = Math.abs(Math.sin(t * 8.5)) * 0.38;
        rightArmX = -2.5;
        leftArmX = -2.5;
        rightArmZ = -0.25;
        leftArmZ = 0.25;
      } else if (active === 'think') {
        headZ = 0.16;
        headX = 0.08;
        rightArmX = -1.35;
        rightArmZ = 0.3;
      }

      const lerpFactor = Math.min(1, dt * 10);
      npc.group.position.y += (npc.baseY + targetJumpY - npc.group.position.y) * lerpFactor;
      npc.rightArmPivot.rotation.x += (rightArmX - npc.rightArmPivot.rotation.x) * lerpFactor;
      npc.rightArmPivot.rotation.z += (rightArmZ - npc.rightArmPivot.rotation.z) * lerpFactor;
      npc.leftArmPivot.rotation.x += (leftArmX - npc.leftArmPivot.rotation.x) * lerpFactor;
      npc.leftArmPivot.rotation.z += (leftArmZ - npc.leftArmPivot.rotation.z) * lerpFactor;
      npc.headPivot.rotation.z += (headZ - npc.headPivot.rotation.z) * lerpFactor;
      npc.headPivot.rotation.x += (headX - npc.headPivot.rotation.x) * lerpFactor;

      if (npc.heldPropMesh) {
        npc.heldPropMesh.rotation.y += dt * 1.4;
        npc.heldPropMesh.rotation.x = -npc.rightArmPivot.rotation.x;

        if (elapsed < npc.steamUntil && elapsed - npc.lastSteamEmitAt > 0.16) {
          npc.lastSteamEmitAt = elapsed;
          npc.heldPropMesh.getWorldPosition(tmpWorld);
          this.spawnSteamPuff(tmpWorld);
        }
      }
    }
  }

  private updatePaySequence(dt: number): void {
    const seq = this.paySequence;
    if (!seq) return;
    seq.elapsed += dt;

    const restOffset = new THREE.Vector3(0.42, -0.45, -0.55).applyEuler(this.camera.rotation);
    const restWorld = this.camera.position.clone().add(restOffset);
    const tapTarget = seq.posWorld.clone().add(new THREE.Vector3(0, 0.04, 0));

    if (seq.elapsed < 0.45) {
      // 主角迈近半步 + 伸手把发光银行卡贴向 POS 机
      const t = seq.elapsed / 0.45;
      const ease = 1 - Math.pow(1 - t, 3);
      seq.handGroup.position.lerpVectors(restWorld, tapTarget, ease);
      seq.handGroup.lookAt(tapTarget);
    } else if (seq.elapsed < 0.72) {
      // 贴合瞬间触发刷卡音效 + 闪亮波纹
      seq.handGroup.position.copy(tapTarget);
      if (!seq.tapFired) {
        seq.tapFired = true;
        seq.onCardTapHit();
        this.spawnCelebrationBurst(tapTarget, 0x10b981);
      }
    } else if (seq.elapsed < 1.15) {
      // 收回手 + 战利品飞入背包
      if (!seq.lootFired) {
        seq.lootFired = true;
        seq.onLootLaunch();
        this.triggerLootFlyToPlayer(seq.npcId, seq.propType);
      }
      const t = (seq.elapsed - 0.72) / 0.43;
      const ease = t * t;
      seq.handGroup.position.lerpVectors(tapTarget, restWorld, ease);
    } else {
      this.scene.remove(seq.handGroup);
      this.paySequence = null;
    }
  }

  private updateEffects(dt: number, elapsed: number): void {
    this.shopVisuals.forEach((shop) => {
      if (Math.abs(shop.litProgress - shop.targetLit) > 0.002) {
        const dir = shop.targetLit > shop.litProgress ? 1 : -1;
        shop.litProgress = Math.max(0, Math.min(1, shop.litProgress + dir * dt * 1.15));
        const t = shop.litProgress;

        shop.transitions.forEach((tr) => {
          tr.material.color.lerpColors(tr.grayColor, tr.litColor, t);
        });
        shop.lampBulbMats.forEach((bm) => {
          bm.emissiveIntensity = 0.45 + t * 0.95;
        });
      }

      // 烤箱加热发光
      if (shop.ovenGlowMat) {
        const isHot = elapsed < shop.ovenHotUntil;
        shop.ovenGlowMat.emissiveIntensity = isHot
          ? 1.2 + Math.sin(elapsed * 12) * 0.3
          : 0.35;
      }

      // POS 刷卡机待付款时脉冲亮绿光！
      const isPayReady = this.payReadyNpcId === shop.scenarioId;
      shop.posScreenMat.color.setHex(isPayReady ? 0x10b981 : 0x334155);
      shop.posScreenMat.emissiveIntensity = isPayReady
        ? 0.75 + Math.sin(elapsed * 7) * 0.35
        : 0.08;
    });

    this.npcs.forEach((npc) => {
      const shop = this.shopVisuals.get(npc.scenario.id);
      if (shop) {
        npc.outfitMat.color.lerpColors(
          npc.grayOutfitColor,
          npc.litOutfitColor,
          shop.litProgress
        );
      }
    });

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      if (p.isSteam) {
        p.mesh.position.addScaledVector(p.vel, dt);
        const ratio = p.life / p.maxLife;
        p.mesh.scale.setScalar(1 + ratio * 1.4);
        const m = p.mesh.material as THREE.MeshBasicMaterial;
        m.opacity = (1 - ratio) * 0.55;
      } else {
        p.vel.y -= 4.2 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += 5 * dt;
        p.mesh.rotation.y += 4 * dt;
        const scale = Math.max(0.01, 1 - p.life / p.maxLife);
        p.mesh.scale.setScalar(scale);
      }
    }

    for (let i = this.flyingLoots.length - 1; i >= 0; i--) {
      const loot = this.flyingLoots[i];
      loot.progress += dt / loot.duration;
      if (loot.progress >= 1) {
        this.scene.remove(loot.mesh);
        this.flyingLoots.splice(i, 1);
        continue;
      }
      const t = loot.progress;
      const ease = 1 - Math.pow(1 - t, 3);
      const target = this.camera.position
        .clone()
        .add(new THREE.Vector3(0.45, -0.35, -0.4).applyEuler(this.camera.rotation));
      loot.mesh.position.lerpVectors(loot.startPos, target, ease);
      loot.mesh.position.y += Math.sin(t * Math.PI) * 1.1;
      loot.mesh.rotation.y += dt * 7;
      loot.mesh.scale.setScalar(1.32 * (1 - t * 0.65));
    }
  }

  /**
   * 将当前店铺的 3D POS 刷卡机坐标投影到屏幕，让 TAP TO PAY 精准悬浮在 NPC 身旁的刷卡机正上方！
   */
  private updateProjectedPayAnchor(): void {
    if (!this.payReadyNpcId) return;
    const shop = this.shopVisuals.get(this.payReadyNpcId);
    if (!shop) return;

    const proj = shop.posWorldPos.clone().add(new THREE.Vector3(0, 0.36, 0));
    proj.project(this.camera);

    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const x = Math.round((proj.x * 0.5 + 0.5) * w);
    const y = Math.round((-proj.y * 0.5 + 0.5) * h);
    const visible = proj.z > -1 && proj.z < 1 && x > 60 && x < w - 60 && y > 60 && y < h - 180;

    if (
      !this.lastAnchorSent ||
      Math.abs(this.lastAnchorSent.x - x) > 3 ||
      Math.abs(this.lastAnchorSent.y - y) > 3 ||
      this.lastAnchorSent.visible !== visible
    ) {
      this.lastAnchorSent = { x, y, visible };
      this.callbacks.onPosAnchorUpdate({ x, y, visible });
    }
  }

  private animate = (): void => {
    this.animId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.updateMovement(dt);
    this.updateNpcAnimations(dt, elapsed);
    this.updateEffects(dt, elapsed);

    if (this.dialogueCamTarget) {
      // 付款瞬间镜头顺势向前迈进 0.95m 凑近刷卡机，结束后优雅回退！
      const targetPos = this.dialogueCamTarget.pos.clone();
      if (this.paySequence && this.paySequence.elapsed < 0.8) {
        const lean = Math.sin(Math.min(1, this.paySequence.elapsed / 0.45) * Math.PI * 0.5);
        const dirToPos = this.paySequence.posWorld
          .clone()
          .sub(targetPos)
          .setY(0)
          .normalize();
        targetPos.addScaledVector(dirToPos, lean * 0.95);
        targetPos.y -= lean * 0.12;
      }

      const k = Math.min(1, dt * 6.5);
      this.playerPos.lerp(targetPos, k);
      this.pitch += (this.dialogueCamTarget.pitch - this.pitch) * k;
      let diff = this.dialogueCamTarget.yaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * k;
    }

    this.camera.position.copy(this.playerPos);
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    this.updatePaySequence(dt);
    this.updateProjectedPayAnchor();

    if (this.portalRingInner && this.portalRingOuter) {
      this.portalRingInner.rotation.z = elapsed * 1.4;
      this.portalRingOuter.rotation.z = -elapsed * 0.45;
    }

    for (const p of this.props) {
      const isPointed = p.prop.id === this.pointedPropId;
      p.group.position.y =
        p.baseY +
        (isPointed ? 0.12 + Math.sin(elapsed * 7) * 0.04 : Math.sin(elapsed * 2.2) * 0.012);
      p.group.scale.setScalar(isPointed ? 1.24 : 1.0);
      const rMat = p.ring.material as THREE.MeshBasicMaterial;
      rMat.color.setHex(isPointed ? 0x34d399 : 0xfbbf24);
      rMat.opacity = isPointed ? 0.95 : 0.45 + Math.sin(elapsed * 3) * 0.18;
    }

    let closestNpc: NpcScenario | null = null;
    let closestDist = 5.2;

    for (const npc of this.npcs) {
      const dist = Math.hypot(
        this.playerPos.x - npc.scenario.position.x,
        this.playerPos.z - npc.scenario.position.z
      );

      if (dist < 7.0) {
        const targetAngle = Math.atan2(
          this.playerPos.x - npc.scenario.position.x,
          this.playerPos.z - npc.scenario.position.z
        );
        npc.group.rotation.y = targetAngle;
      }

      const ringMat = npc.ring.material as THREE.MeshBasicMaterial;
      const isHighlighted = dist < 5.2 || this.activeNpcId === npc.scenario.id;
      ringMat.opacity = isHighlighted ? 0.65 + Math.sin(elapsed * 5) * 0.25 : 0.35;

      if (dist < closestDist) {
        closestDist = dist;
        closestNpc = npc.scenario;
      }
    }

    const nextNearbyId = closestNpc?.id ?? null;
    if (nextNearbyId !== this.lastNearbyId) {
      this.lastNearbyId = nextNearbyId;
      this.callbacks.onNearbyNpcChange(closestNpc);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.animId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
