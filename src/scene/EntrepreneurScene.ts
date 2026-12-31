// 《洛克王国 / 动森》式第三人称斜俯视 3D 创业小镇场景控制器
// 全程第三人称：可见 Q 版小老板主角 + 蹦跳跟宠胖橘猫 Mochi + 点地行走 + 三人同框演出！
import * as THREE from 'three';
import {
  BusinessState,
  CropId,
  DrinkId,
  EntrepreneurZone,
  FarmPlot,
  getMarketUnitPrice,
  IngredientId,
  INGREDIENTS,
  PlotStage,
} from '../engine/businessEngine';
import { CustomerPersona } from '../data/entrepreneurWorld';
import { NpcActionType, NpcMoodType } from '../types';
import {
  ChibiActor,
  ChubbyMochiRig,
  createChibiCharacter,
  createChubbyMochiCat,
  makeMoodBubbleTexture,
} from './characterBuilder';
import {
  buildCafePatioTable,
  buildDetailedEspressoMachine,
  buildFlowerBox,
  buildStringLights,
  makeCobblestoneTexture,
  makeGrassTexture,
  makeSkyGradientTexture,
  makeWaterRippleTexture,
  makeWoodFloorTexture,
} from './cozyVisuals';
import { placeCc0Model } from './cc0AssetLoader';

export type VillageNpcId =
  | 'customer'
  | 'ben'
  | 'rose'
  | 'leo'
  | 'mia'
  | 'emma'
  | 'gus';

export type WorldTreasureId = 'lost_glasses' | 'compass_charm';

export type NearbyTarget =
  | { kind: 'npc'; npcId: VillageNpcId }
  | { kind: 'farm' }
  | { kind: 'bar' }
  | null;

export interface AnchorPoint2D {
  x: number;
  y: number;
  visible: boolean;
}

export interface DialogueAnchors {
  player: AnchorPoint2D;
  npc: AnchorPoint2D;
  mochi: AnchorPoint2D;
}

export interface EntrepreneurSceneCallbacks {
  onPlotClick: (plotId: number) => void;
  onCrateClick: (ingredientId: IngredientId) => void;
  onNpcClick: (npcId: VillageNpcId) => void;
  onExpansionSignClick: (areaId: 'farm' | 'square' | 'bakery' | 'pier') => void;
  onTreasureClick: (treasureId: WorldTreasureId) => void;
  onMochiClick: () => void;
  onNearbyChange: (target: NearbyTarget) => void;
  onZoneChange: (zone: EntrepreneurZone) => void;
  onDialogueAnchorsUpdate?: (anchors: DialogueAnchors | null) => void;
}

interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface PlotVisual {
  plotId: number;
  group: THREE.Group;
  soilMat: THREE.MeshLambertMaterial;
  ringMat: THREE.MeshBasicMaterial;
  cropGroup: THREE.Group;
  beacon: THREE.Mesh;
  stage: PlotStage;
  cropId: CropId | null;
}

interface SparkleParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  isSteam?: boolean;
}

const ZONE_SPOTS: Record<EntrepreneurZone, { x: number; z: number; faceYaw: number }> = {
  shop: { x: 9.8, z: 1.0, faceYaw: 0 },
  square: { x: 0.0, z: 5.0, faceYaw: Math.PI },
  farm: { x: -9.5, z: 5.6, faceYaw: Math.PI },
  market: { x: 0.0, z: -7.5, faceYaw: Math.PI },
  bakery: { x: 18.8, z: 4.9, faceYaw: Math.PI },
  pier: { x: 0.0, z: 11.4, faceYaw: 0 },
};

function makeCanvasSign(
  title: string,
  subtitle: string,
  bg: string,
  border = '#fef3c7'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 68);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCratePriceTexture(
  emoji: string,
  nameEn: string,
  priceText: string,
  discounted: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = discounted ? '#064e3b' : '#1e293b';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = discounted ? '#34d399' : '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 118);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, Apple Color Emoji, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${emoji} ${nameEn}`, 128, 50);
  ctx.fillStyle = discounted ? '#6ee7b7' : '#fde047';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText(priceText, 128, 102);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeShopMenuBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(0, 0, 640, 240);
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, 624, 224);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNNY BREW  ·  MENU', 320, 58);

  const items = [
    ['☕ Classic Latte', '$7.0'],
    ['🌾 Oat Latte', '$8.5'],
    ['🧊 Iced Americano', '$5.5'],
    ['🌿 Mint Latte', '$9.0'],
  ];
  ctx.textAlign = 'left';
  items.forEach(([label, price], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = col === 0 ? 54 : 344;
    const y = row === 0 ? 136 : 196;
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 26px system-ui, Apple Color Emoji, sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#fcd34d';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(price, x + 208, y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDrinkCupMesh(drinkId: DrinkId, isIced: boolean): THREE.Group {
  const g = new THREE.Group();
  const bodyColor =
    drinkId === 'iced_americano'
      ? 0x451a03
      : drinkId === 'mint_mocha'
      ? 0x6ee7b7
      : drinkId === 'oat_latte'
      ? 0xd6b588
      : 0xfef3c7;

  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.085, 0.24, 12),
    new THREE.MeshLambertMaterial({ color: isIced ? bodyColor : 0xffffff })
  );
  cup.position.y = 0.12;
  g.add(cup);

  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105, 0.095, 0.09, 12),
    new THREE.MeshLambertMaterial({ color: 0x059669 })
  );
  sleeve.position.y = 0.12;
  g.add(sleeve);

  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.115, 0.035, 12),
    new THREE.MeshLambertMaterial({ color: isIced ? 0xe2e8f0 : 0x1e293b })
  );
  lid.position.y = 0.25;
  g.add(lid);

  if (isIced) {
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.18, 8),
      new THREE.MeshLambertMaterial({ color: 0x10b981 })
    );
    straw.position.set(0.02, 0.31, 0);
    straw.rotation.z = -0.15;
    g.add(straw);
  }
  return g;
}

export class EntrepreneurSceneController {
  private container: HTMLElement;
  private callbacks: EntrepreneurSceneCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();
  private rafId = 0;

  // Third-person Boss Avatar + Follow-Pet Mochi state!
  private playerActor!: ChibiActor;
  private playerPos = new THREE.Vector3(ZONE_SPOTS.shop.x, 0.05, ZONE_SPOTS.shop.z);
  private playerYaw = ZONE_SPOTS.shop.faceYaw;
  private walkTarget: THREE.Vector3 | null = null;
  private walkRingMesh!: THREE.Mesh;
  private walkRingUntil = 0;

  private mochi!: ChubbyMochiRig;
  private mochiHopUntil = 0;
  private whisperingToMochi = false;

  // Third-person camera orbit & smooth follow
  private camPos = new THREE.Vector3(9.8, 7.2, 10.2);
  private camLook = new THREE.Vector3(9.8, 1.0, 2.2);
  private cameraOrbitYaw = 0;
  private focusNpcId: VillageNpcId | null = null;
  private controlsLocked = false;

  // Input state
  private keysPressed = new Set<string>();
  private joyInput = { x: 0, y: 0 };
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerX = 0;

  // World entities
  private groundMesh!: THREE.Mesh;
  private obstacles: ObstacleBox[] = [];
  private plotVisuals: PlotVisual[] = [];
  private clickableMeshes: THREE.Object3D[] = [];
  private actors: Record<VillageNpcId, ChibiActor> = {} as Record<VillageNpcId, ChibiActor>;
  private counterDrinkGroup = new THREE.Group();
  private upgradeDecorGroup = new THREE.Group();
  private tutorialBeacon!: THREE.Mesh;
  private tutorialTarget: 'customer' | 'farm' | 'ben' | 'leo' | null = null;
  private particles: SparkleParticle[] = [];

  // Visual atmosphere & expansions
  private sunLight!: THREE.DirectionalLight;
  private skyDomeMat!: THREE.MeshBasicMaterial;
  private pendantBulbMats: THREE.MeshStandardMaterial[] = [];
  private cratePriceMats: Partial<Record<IngredientId, THREE.MeshBasicMaterial>> = {};
  private targetSkyColor = new THREE.Color(0xbae6fd);
  private targetSunColor = new THREE.Color(0xfff7ed);
  private targetLampEmissive = 0.3;
  private customerWalkPhase: 'standing' | 'walking_out' | 'walking_in' = 'standing';
  private customerWalkProgress = 0;

  private unlockedAreas = new Set<EntrepreneurZone>(['shop', 'market', 'square', 'farm']);
  private farmContentGroup = new THREE.Group();
  private farmLockedGroup = new THREE.Group();
  private squareContentGroup = new THREE.Group();
  private squareLockedGroup = new THREE.Group();
  private bakeryContentGroup = new THREE.Group();
  private bakeryLockedGroup = new THREE.Group();
  private pierContentGroup = new THREE.Group();
  private pierLockedGroup = new THREE.Group();
  private boatGroup = new THREE.Group();
  private lakeWaterTex: THREE.CanvasTexture | null = null;
  private lakeFoamRing: THREE.Mesh | null = null;
  private patioGuestActor: ChibiActor | null = null;
  private butterflies: {
    group: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    baseX: number;
    baseZ: number;
    phase: number;
    radius: number;
  }[] = [];
  private lastFountainSplashAt = 0;
  private treasureMeshes: Partial<Record<WorldTreasureId, THREE.Group>> = {};
  private pickedTreasures = new Set<WorldTreasureId>();
  private clouds: THREE.Group[] = [];

  private leoAngle = 0.6;
  private leoGreetedRecently = false;
  private lastNearbyKey = '';
  private lastZone: EntrepreneurZone = 'shop';
  private lastAnchorEmitAt = 0;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  constructor(container: HTMLElement, callbacks: EntrepreneurSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xbae6fd);
    this.scene.fog = new THREE.Fog(0xbae6fd, 30, 74);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 150);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.buildVillageGroundAndSquare();
    this.buildFarmZone();
    this.buildMarketZone();
    this.buildCoffeeShopZone();
    this.buildBakeryZone();
    this.buildPierZone();
    this.buildGroundTreasures();
    this.buildForestValleyHorizon();
    this.buildPlayerAndMochi();
    this.buildTutorialBeacon();

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.bindEvents();
    this.animate();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x86efac, 0.96);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.15);
    this.sunLight.position.set(16, 28, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -26;
    this.sunLight.shadow.camera.right = 26;
    this.sunLight.shadow.camera.top = 26;
    this.sunLight.shadow.camera.bottom = -26;
    this.scene.add(this.sunLight);

    // Cozy gradient Sky Dome (transparent sunlit sky -> warm cream horizon)
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      map: makeSkyGradientTexture('#60a5fa', '#e0f2fe'),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(95, 24, 16), this.skyDomeMat);
    this.scene.add(skyDome);
  }

  public setDayProgress(cupsToday: number): void {
    const step = Math.max(0, Math.min(3, cupsToday));
    this.targetSkyColor.setHex([0xbae6fd, 0x7dd3fc, 0xfdba74, 0xfb923c][step]);
    this.targetSunColor.setHex([0xfff7ed, 0xfef9c3, 0xfed7aa, 0xfdba74][step]);
    this.targetLampEmissive = step >= 2 ? 1.35 : 0.45;
    const skyGradients: [string, string][] = [
      ['#60a5fa', '#e0f2fe'],
      ['#38bdf8', '#bae6fd'],
      ['#fb923c', '#fed7aa'],
      ['#f97316', '#fde68a'],
    ];
    if (this.skyDomeMat) {
      this.skyDomeMat.map?.dispose();
      this.skyDomeMat.map = makeSkyGradientTexture(
        skyGradients[step][0],
        skyGradients[step][1]
      );
      this.skyDomeMat.needsUpdate = true;
    }
  }

  private buildVillageGroundAndSquare(): void {
    this.groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshLambertMaterial({ map: makeGrassTexture() })
    );
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Click-to-walk ground ripple ring (Roco Kingdom feel!)
    this.walkRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.46, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.walkRingMesh.rotation.x = -Math.PI / 2;
    this.walkRingMesh.position.y = 0.08;
    this.walkRingMesh.visible = false;
    this.scene.add(this.walkRingMesh);

    // Warm cobblestone paths uniting all 6 zones (staggered Y heights = ZERO z-fighting!)
    const eastWestRoad = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.06, 3.4),
      new THREE.MeshLambertMaterial({ map: makeCobblestoneTexture(12, 2) })
    );
    eastWestRoad.position.set(4.5, 0.026, 2.0);
    eastWestRoad.receiveShadow = true;
    this.scene.add(eastWestRoad);

    // Ends cleanly at z = 11.15 right where the wooden lakeside pier begins!
    const northSouthRoad = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.06, 21.4),
      new THREE.MeshLambertMaterial({ map: makeCobblestoneTexture(2, 8) })
    );
    northSouthRoad.position.set(0, 0.018, 0.45);
    northSouthRoad.receiveShadow = true;
    this.scene.add(northSouthRoad);

    // Fountain Square (unlockable!)
    this.scene.add(this.squareContentGroup);
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.9, 0.08, 24),
      new THREE.MeshLambertMaterial({ color: 0xf5f5f4 })
    );
    plaza.position.set(0, 0.042, 2.0);
    plaza.receiveShadow = true;
    this.squareContentGroup.add(plaza);

    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.3, 0.55, 14),
      new THREE.MeshLambertMaterial({ color: 0xcbd5e1 })
    );
    basin.position.set(0, 0.3, 2.0);
    basin.castShadow = true;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.12, 14),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.25,
      })
    );
    water.position.set(0, 0.56, 2.0);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.3, 1.0, 10),
      new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
    );
    pillar.position.set(0, 0.92, 2.0);
    this.squareContentGroup.add(basin, water, pillar);
    this.obstacles.push({ minX: -1.35, maxX: 1.35, minZ: 0.65, maxZ: 3.35 });

    // Cozy park bench & flower planters framing Fountain Square
    const benchWood = new THREE.MeshLambertMaterial({ color: 0x92400e });
    const benchGroup = new THREE.Group();
    const bSeat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.52), benchWood);
    bSeat.position.y = 0.46;
    bSeat.castShadow = true;
    const bBack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.08), benchWood);
    bBack.position.set(0, 0.72, -0.22);
    for (const bx of [-0.68, 0.68]) {
      const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.46), benchWood);
      bLeg.position.set(bx, 0.22, 0);
      benchGroup.add(bLeg);
    }
    benchGroup.add(bSeat, bBack);
    benchGroup.position.set(-2.9, 0.04, 0.1);
    benchGroup.rotation.y = 0.65;
    this.squareContentGroup.add(benchGroup);
    this.obstacles.push({ minX: -3.7, maxX: -2.1, minZ: -0.6, maxZ: 0.8 });

    const sqFlower1 = buildFlowerBox(1.15);
    sqFlower1.position.set(3.0, 0.05, 0.0);
    sqFlower1.rotation.y = -0.6;
    const sqFlower2 = buildFlowerBox(1.15);
    sqFlower2.position.set(-3.1, 0.05, 4.4);
    sqFlower2.rotation.y = 0.5;
    this.squareContentGroup.add(sqFlower1, sqFlower2);

    // CC0 KayKit streetlamps, shrubs, stone well & properly-scaled outer bench (plaza ring stays 100% clear!)
    placeCc0Model(this.squareContentGroup, '/models/city/bench.gltf', {
      pos: [4.6, 0.05, 5.1],
      rotY: -2.35,
      targetHeight: 0.58,
      maxWidth: 1.45,
    });
    this.obstacles.push({ minX: 3.85, maxX: 5.35, minZ: 4.45, maxZ: 5.75 });
    placeCc0Model(this.squareContentGroup, '/models/city/streetlight.gltf', {
      pos: [-3.9, 0.05, -0.4],
      rotY: 0.8,
      targetHeight: 3.1,
    });
    placeCc0Model(this.squareContentGroup, '/models/city/streetlight.gltf', {
      pos: [3.9, 0.05, -0.4],
      rotY: -0.8,
      targetHeight: 3.1,
    });
    placeCc0Model(this.squareContentGroup, '/models/med/building_well_blue.gltf', {
      pos: [-4.4, 0.05, -2.5],
      rotY: 0.5,
      targetHeight: 2.35,
      maxWidth: 2.2,
    });
    for (const [bx, bz] of [[3.8, 1.4], [-3.8, 1.8], [2.4, -1.6], [-2.2, -1.6]]) {
      placeCc0Model(this.squareContentGroup, '/models/city/bush.gltf', {
        pos: [bx, 0.05, bz],
        targetHeight: 0.82,
        maxWidth: 1.0,
      });
    }

    // Strolling Chibi Neighbor Leo
    const leo = createChibiCharacter({
      id: 'leo',
      shirtHex: 0x38bdf8,
      hairHex: 0x451a03,
      skinHex: 0xf6c9a5,
      hairStyle: 'fluffy',
      scarfHex: 0xfef08a,
      diamondHex: 0x38bdf8,
    });
    leo.group.position.set(2.3, 0.05, 3.2);
    leo.group.traverse((o) => {
      o.userData = { npcId: 'leo' };
    });
    this.actors.leo = leo;
    this.clickableMeshes.push(leo.group);
    this.squareContentGroup.add(leo.group);

    // Mystery Food Blogger Emma hanging out at Fountain Square bench!
    const emma = createChibiCharacter({
      id: 'emma',
      shirtHex: 0xf59e0b,
      hairHex: 0x7c2d12,
      skinHex: 0xf8d4b8,
      hairStyle: 'beret',
      hatColor: 0xec4899,
      scarfHex: 0xfef3c7,
      diamondHex: 0xfacc15,
    });
    emma.group.position.set(-2.7, 0.05, 3.6);
    emma.group.rotation.y = 0.6;
    emma.group.traverse((o) => {
      o.userData = { npcId: 'emma' };
    });
    this.actors.emma = emma;
    this.clickableMeshes.push(emma.group);
    this.squareContentGroup.add(emma.group);

    this.squareLockedGroup.position.set(0, 0, 2.0);
    this.populateLockedWoods(
      this.squareLockedGroup,
      'square',
      'PLAZA WOODS',
      'Clear ($24) → Square & Leo'
    );
    this.scene.add(this.squareLockedGroup);
  }

  /** 软锁精致路牌（不再用松树林遮挡建筑和湖泊！让地标从第 1 秒就完整可见） */
  private populateLockedWoods(
    parent: THREE.Group,
    areaId: 'farm' | 'square' | 'bakery' | 'pier',
    title: string,
    subtitle: string
  ): void {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 0.14), trunkMat);
    post.position.set(0, 0.78, 2.55);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.96, 0.14),
      new THREE.MeshBasicMaterial({
        map: makeCanvasSign(`🔑 ${title}`, subtitle, '#92400e', '#fde047'),
      })
    );
    board.position.set(0, 1.65, 2.55);
    board.userData = { expansionArea: areaId };
    this.clickableMeshes.push(board);

    // Cute miniature wooden barrier ribbon posts flanking the sign
    for (const px of [-1.85, 1.85]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.88, 8), trunkMat);
      bollard.position.set(px, 0.44, 2.55);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 8, 8),
        new THREE.MeshLambertMaterial({ color: 0xfacc15 })
      );
      cap.position.set(px, 0.92, 2.55);
      parent.add(bollard, cap);
    }
    const rope = new THREE.Mesh(
      new THREE.BoxGeometry(3.7, 0.08, 0.06),
      new THREE.MeshLambertMaterial({ color: 0xf59e0b })
    );
    rope.position.set(0, 0.65, 2.55);
    parent.add(post, board, rope);
  }

  private buildFarmZone(): void {
    const farmRoot = new THREE.Group();
    farmRoot.position.set(-9.5, 0, 2.0);
    this.scene.add(farmRoot);

    farmRoot.add(this.farmContentGroup);
    this.populateLockedWoods(
      this.farmLockedGroup,
      'farm',
      'WEST WOODS',
      'Clear ($18) → Farm & Rose'
    );
    farmRoot.add(this.farmLockedGroup);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.08, 6.8),
      new THREE.MeshLambertMaterial({ color: 0xd6d3d1 })
    );
    pad.position.y = 0.042;
    pad.receiveShadow = true;
    this.farmContentGroup.add(pad);

    const woodMat = new THREE.MeshLambertMaterial({ color: 0xa16207 });
    for (const px of [-3.4, -1.1, 1.1, 3.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.92, 0.22), woodMat);
      post.position.set(px, 0.46, -3.2);
      this.farmContentGroup.add(post);
    }
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.14, 0.12), woodMat);
    backRail.position.set(0, 0.64, -3.2);
    this.farmContentGroup.add(backRail);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.95, 0.14),
      new THREE.MeshBasicMaterial({
        map: makeCanvasSign('SUNNY FARM', 'Sow · Water · Harvest', '#15803d'),
      })
    );
    signBoard.position.set(0, 1.85, -3.15);
    this.farmContentGroup.add(signBoard);

    // CC0 KayKit Fairy-Tale Windmill & Farm Props behind Sunny Farm!
    placeCc0Model(this.farmContentGroup, '/models/med/building_windmill_yellow.gltf', {
      pos: [-4.6, 0.04, -5.2],
      rotY: 0.45,
      targetHeight: 7.4,
    });
    placeCc0Model(this.farmContentGroup, '/models/med/barrel.gltf', {
      pos: [-3.2, 0.06, -2.2],
      targetHeight: 0.95,
    });
    placeCc0Model(this.farmContentGroup, '/models/med/bucket_water.gltf', {
      pos: [3.2, 0.06, -2.0],
      targetHeight: 0.65,
    });
    placeCc0Model(this.farmContentGroup, '/models/rest/crate_carrots.gltf', {
      pos: [-3.2, 0.06, -0.9],
      rotY: 0.3,
      targetHeight: 0.72,
    });
    placeCc0Model(this.farmContentGroup, '/models/med/trees_A_medium.gltf', {
      pos: [4.5, 0.04, -4.4],
      rotY: -0.4,
      targetHeight: 4.5,
    });
    placeCc0Model(this.farmContentGroup, '/models/med/fence_wood_straight.gltf', {
      pos: [-3.9, 0.05, 1.2],
      rotY: Math.PI / 2,
      targetHeight: 0.85,
    });

    // Chibi Farm Neighbor Rose (Double buns + sunny hat + garden apron!)
    const rose = createChibiCharacter({
      id: 'rose',
      shirtHex: 0xfb7185,
      hairHex: 0x78350f,
      skinHex: 0xf7ceb0,
      hairStyle: 'buns',
      hatColor: 0xfde047,
      apronHex: 0x16a34a,
      diamondHex: 0x4ade80,
    });
    rose.group.position.set(2.3, 0.05, -2.1);
    rose.group.rotation.y = -0.35;
    rose.group.traverse((o) => {
      o.userData = { npcId: 'rose' };
    });
    this.actors.rose = rose;
    this.clickableMeshes.push(rose.group);
    this.farmContentGroup.add(rose.group);

    // 4 clickable soil plots
    const offsets = [
      [-1.55, -1.0],
      [1.35, -1.0],
      [-1.55, 1.55],
      [1.35, 1.55],
    ];
    offsets.forEach(([ox, oz], idx) => {
      const plotGroup = new THREE.Group();
      plotGroup.position.set(ox, 0.06, oz);

      const soilMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 1.85), soilMat);
      bed.position.y = 0.11;
      bed.receiveShadow = true;
      bed.castShadow = true;
      bed.userData = { plotId: idx };
      this.clickableMeshes.push(bed);
      plotGroup.add(bed);

      const border = new THREE.Mesh(
        new THREE.BoxGeometry(2.38, 0.14, 2.02),
        new THREE.MeshLambertMaterial({ color: 0xb45309 })
      );
      border.position.y = 0.05;
      plotGroup.add(border);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.35,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.95, 22), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.24;
      plotGroup.add(ring);

      const cropGroup = new THREE.Group();
      cropGroup.position.y = 0.23;
      plotGroup.add(cropGroup);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.75,
        })
      );
      beacon.position.y = 1.55;
      beacon.visible = false;
      beacon.userData = { plotId: idx };
      this.clickableMeshes.push(beacon);
      plotGroup.add(beacon);

      this.farmContentGroup.add(plotGroup);
      this.plotVisuals.push({
        plotId: idx,
        group: plotGroup,
        soilMat,
        ringMat,
        cropGroup,
        beacon,
        stage: 'empty',
        cropId: null,
      });
    });
  }

  private buildMarketZone(): void {
    const marketRoot = new THREE.Group();
    marketRoot.position.set(0, 0, -10.5);
    this.scene.add(marketRoot);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 0.1, 4.6),
      new THREE.MeshLambertMaterial({ color: 0xd6d3d1 })
    );
    floor.position.y = 0.03;
    floor.receiveShadow = true;
    marketRoot.add(floor);

    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.98, 1.2),
      new THREE.MeshLambertMaterial({ color: 0xb45309 })
    );
    counter.position.set(0, 0.5, 1.05);
    counter.castShadow = true;
    marketRoot.add(counter);

    this.obstacles.push({ minX: -3.5, maxX: 3.5, minZ: -11.8, maxZ: -8.8 });

    const poleMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    for (const px of [-3.1, 3.1]) {
      for (const pz of [-1.2, 1.4]) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), poleMat);
        pole.position.set(px, 1.55, pz);
        marketRoot.add(pole);
      }
    }

    for (let i = 0; i < 6; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.18, 3.3),
        new THREE.MeshLambertMaterial({
          color: i % 2 === 0 ? 0xdc2626 : 0xfef3c7,
        })
      );
      stripe.position.set(-2.75 + i * 1.1, 3.12, 0.1);
      stripe.rotation.x = 0.12;
      stripe.castShadow = true;
      marketRoot.add(stripe);
    }

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 1.0, 0.14),
      new THREE.MeshBasicMaterial({
        map: makeCanvasSign("BEN'S MARKET", 'Talk to Buy · Fresh Stock', '#b91c1c'),
      })
    );
    sign.position.set(0, 3.85, 1.35);
    marketRoot.add(sign);

    // Cozy market barrels, flower box & warm canopy string lights
    const barrelWood = new THREE.MeshLambertMaterial({ color: 0x92400e });
    const barrelBand = new THREE.MeshLambertMaterial({ color: 0x334155 });
    for (const bx of [-3.75, 3.75]) {
      const barrel = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.85, 12), barrelWood);
      body.position.y = 0.42;
      body.castShadow = true;
      const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.08, 12), barrelBand);
      band1.position.y = 0.24;
      const band2 = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.08, 12), barrelBand);
      band2.position.y = 0.64;
      barrel.add(body, band1, band2);
      barrel.position.set(bx, 0.04, 0.9);
      marketRoot.add(barrel);
    }
    const marketFlowers = buildFlowerBox(1.2);
    marketFlowers.position.set(3.6, 0.05, -0.55);
    marketFlowers.rotation.y = Math.PI / 2;
    marketRoot.add(marketFlowers);
    marketRoot.add(
      buildStringLights(
        new THREE.Vector3(-3.0, 2.96, 1.45),
        new THREE.Vector3(3.0, 2.96, 1.45),
        this.pendantBulbMats,
        0.24
      )
    );

    // CC0 KayKit overflowing market produce crates, neighbor market pavilion & delivery car!
    placeCc0Model(marketRoot, '/models/rest/crate_carrots.gltf', {
      pos: [-4.6, 0.05, 1.3],
      rotY: 0.25,
      targetHeight: 0.72,
      maxWidth: 0.95,
    });
    placeCc0Model(marketRoot, '/models/rest/crate_tomatoes.gltf', {
      pos: [-4.6, 0.05, 0.3],
      rotY: -0.2,
      targetHeight: 0.72,
      maxWidth: 0.95,
    });
    placeCc0Model(marketRoot, '/models/rest/crate_cheese.gltf', {
      pos: [4.6, 0.05, 1.25],
      rotY: -0.35,
      targetHeight: 0.7,
      maxWidth: 0.95,
    });
    placeCc0Model(marketRoot, '/models/med/bucket_water.gltf', {
      pos: [4.5, 0.05, 0.25],
      targetHeight: 0.65,
      maxWidth: 0.7,
    });
    placeCc0Model(marketRoot, '/models/med/building_market_red.gltf', {
      pos: [-7.2, 0.04, -2.0],
      rotY: 0.45,
      targetHeight: 4.8,
      maxWidth: 5.5,
    });
    placeCc0Model(marketRoot, '/models/city/car_hatchback.gltf', {
      pos: [7.4, 0.04, -0.4],
      rotY: -2.25,
      targetHeight: 1.55,
      maxWidth: 3.1,
    });
    placeCc0Model(marketRoot, '/models/city/streetlight.gltf', {
      pos: [4.8, 0.04, 2.3],
      rotY: -0.7,
      targetHeight: 3.1,
    });

    // 5 clickable 3D crates — price signs placed cleanly on FRONT of counter so Ben's face is 100% clear!
    const crateSpecs: { id: IngredientId; shortEn: string; color: number }[] = [
      { id: 'beans', shortEn: 'Beans', color: 0x78350f },
      { id: 'milk', shortEn: 'Milk', color: 0xf8fafc },
      { id: 'oat_milk', shortEn: 'Oat', color: 0xfde68a },
      { id: 'syrup', shortEn: 'Mint', color: 0x34d399 },
      { id: 'cups', shortEn: 'Cups', color: 0xfb7185 },
    ];
    crateSpecs.forEach((item, i) => {
      const crate = new THREE.Group();
      crate.position.set(-2.3 + i * 1.15, 1.16, 1.08);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.32, 0.66),
        new THREE.MeshLambertMaterial({ color: 0xd97706 })
      );
      const goods = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.22, 0.48),
        new THREE.MeshLambertMaterial({ color: item.color })
      );
      goods.position.y = 0.2;

      const priceMat = new THREE.MeshBasicMaterial({
        map: makeCratePriceTexture(
          INGREDIENTS[item.id].emoji,
          item.shortEn,
          `$${INGREDIENTS[item.id].basePrice.toFixed(1)}`,
          false
        ),
      });
      this.cratePriceMats[item.id] = priceMat;
      // Mounted neatly on the front face of the wooden counter below crate top!
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.48), priceMat);
      tag.position.set(0, -0.42, 0.6);

      crate.add(box, goods, tag);
      crate.traverse((o) => {
        o.userData = { crateIngredient: item.id };
      });
      this.clickableMeshes.push(crate);
      marketRoot.add(crate);
    });

    // Chibi Uncle Ben (Straw hat + friendly white beard + denim apron!)
    const ben = createChibiCharacter({
      id: 'ben',
      shirtHex: 0x22c55e,
      hairHex: 0x94a3b8,
      skinHex: 0xf2c29b,
      hairStyle: 'straw_hat',
      hatColor: 0xf59e0b,
      apronHex: 0x1e40af,
      hasBeard: true,
      diamondHex: 0xf97316,
    });
    ben.group.position.set(0, 0.06, -0.1);
    ben.group.traverse((o) => {
      o.userData = { npcId: 'ben' };
    });
    this.actors.ben = ben;
    this.clickableMeshes.push(ben.group);
    marketRoot.add(ben.group);
  }

  private buildCoffeeShopZone(): void {
    const shopRoot = new THREE.Group();
    shopRoot.position.set(9.5, 0, 2.0);
    this.scene.add(shopRoot);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 0.12, 7.6),
      new THREE.MeshLambertMaterial({ map: makeWoodFloorTexture() })
    );
    deck.position.y = 0.04;
    deck.receiveShadow = true;
    shopRoot.add(deck);

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 3.5, 0.3),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
    );
    backWall.position.set(0, 1.75, -3.5);
    backWall.receiveShadow = true;
    shopRoot.add(backWall);

    // Warm timber wainscoting trim along bottom of backWall
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(8.26, 0.92, 0.34),
      new THREE.MeshLambertMaterial({ color: 0xb45309 })
    );
    trim.position.set(0, 0.5, -3.48);
    shopRoot.add(trim);

    // Twin framed café glass windows + blooming flower boxes flanking Menu Chalkboard
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.18,
      roughness: 0.15,
    });
    for (const wx of [-2.85, 3.15]) {
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.3, 0.12), frameMat);
      winFrame.position.set(wx, 2.25, -3.32);
      const winGlass = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.06, 0.15), glassMat);
      winGlass.position.set(wx, 2.25, -3.31);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 0.24), frameMat);
      sill.position.set(wx, 1.56, -3.26);
      const winFlowers = buildFlowerBox(1.3);
      winFlowers.position.set(wx, 1.0, -3.14);
      shopRoot.add(winFrame, winGlass, sill, winFlowers);
    }

    // High-res Menu Chalkboard on the back wall (clearly visible in 3rd-person oblique view!)
    const menuBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.45, 0.12),
      new THREE.MeshBasicMaterial({ map: makeShopMenuBoardTexture() })
    );
    menuBoard.position.set(0.18, 2.28, -3.28);
    shopRoot.add(menuBoard);

    // Open-front canopy beam + charming emerald & cream striped café awning!
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 0.24, 2.4),
      new THREE.MeshLambertMaterial({ color: 0x78350f })
    );
    canopy.position.set(0, 3.55, -2.55);
    canopy.castShadow = true;
    shopRoot.add(canopy);

    for (let i = 0; i < 8; i++) {
      const awningStripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.04, 0.12, 0.78),
        new THREE.MeshLambertMaterial({
          color: i % 2 === 0 ? 0x059669 : 0xfef3c7,
        })
      );
      awningStripe.position.set(-3.64 + i * 1.04, 3.45, -1.16);
      awningStripe.rotation.x = 0.28;
      awningStripe.castShadow = true;
      shopRoot.add(awningStripe);
    }

    // Warm draped string lights across the café canopy front!
    shopRoot.add(
      buildStringLights(
        new THREE.Vector3(-4.0, 3.35, -0.9),
        new THREE.Vector3(4.0, 3.35, -0.9),
        this.pendantBulbMats,
        0.28
      )
    );

    // Warm hanging pendant lamps under the rear canopy
    for (const lx of [-1.7, 2.3]) {
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6),
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );
      cord.position.set(lx, 3.15, -1.9);
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 0.26, 10),
        new THREE.MeshLambertMaterial({ color: 0xb45309 })
      );
      shade.position.set(lx, 2.84, -1.9);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
      });
      this.pendantBulbMats.push(bulbMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), bulbMat);
      bulb.position.set(lx, 2.72, -1.9);
      shopRoot.add(cord, shade, bulb);
    }

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 0.98, 0.16),
      new THREE.MeshBasicMaterial({
        map: makeCanvasSign('SUNNY BREW', 'Your Coffee Shop', '#065f46'),
      })
    );
    sign.position.set(0.2, 4.18, -1.45);
    shopRoot.add(sign);

    // Espresso Counter (cozy timber bar)
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.96, 1.05),
      new THREE.MeshLambertMaterial({ color: 0x78350f })
    );
    counter.position.set(0.55, 0.5, 0.45);
    counter.castShadow = true;
    shopRoot.add(counter);

    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.12, 1.2),
      new THREE.MeshLambertMaterial({ color: 0xfef9c3 })
    );
    counterTop.position.set(0.55, 1.02, 0.45);
    shopRoot.add(counterTop);

    this.obstacles.push({ minX: 7.7, maxX: 12.6, minZ: 1.85, maxZ: 3.15 });

    // Vintage crimson & chrome twin-grouphead espresso machine (goodbye plain red cube!)
    const espressoMachine = buildDetailedEspressoMachine();
    espressoMachine.position.set(-1.26, 1.08, 0.48);
    espressoMachine.rotation.y = 0.14;
    shopRoot.add(espressoMachine);

    // Cute glass pastry dome with a golden croissant on the counter!
    const domeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.28, 0.04, 14),
      new THREE.MeshLambertMaterial({ color: 0xd97706 })
    );
    domeBase.position.set(1.56, 1.1, 0.5);
    const miniCroissant = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.048, 8, 12, Math.PI * 1.35),
      new THREE.MeshLambertMaterial({ color: 0xf59e0b })
    );
    miniCroissant.rotation.x = Math.PI / 2;
    miniCroissant.position.set(1.56, 1.17, 0.5);
    const glassDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.34,
        roughness: 0.1,
      })
    );
    glassDome.position.set(1.56, 1.12, 0.5);
    shopRoot.add(domeBase, miniCroissant, glassDome);

    // Outdoor café patio umbrella table + cozy entrance flower box!
    const patioTable = buildCafePatioTable(0x10b981);
    patioTable.position.set(5.4, 0.04, 3.6);
    shopRoot.add(patioTable);
    this.obstacles.push({ minX: 13.8, maxX: 16.0, minZ: 4.6, maxZ: 6.6 });

    // Live patio café regular enjoying coffee at the outdoor umbrella table!
    const patioCup = buildDrinkCupMesh('latte', false);
    patioCup.position.set(5.1, 0.84, 3.55);
    shopRoot.add(patioCup);
    const patioGuest = createChibiCharacter({
      id: 'patio_guest',
      shirtHex: 0x60a5fa,
      hairHex: 0x713f12,
      skinHex: 0xf8d4b8,
      hairStyle: 'fluffy',
      scarfHex: 0xfde047,
    });
    patioGuest.group.position.set(6.35, 0.06, 3.65);
    patioGuest.group.rotation.y = -Math.PI / 2;
    this.patioGuestActor = patioGuest;
    shopRoot.add(patioGuest.group);

    const doorFlowers = buildFlowerBox(1.3);
    doorFlowers.position.set(-3.4, 0.08, 3.3);
    shopRoot.add(doorFlowers);

    // CC0 KayKit Café Interior & Bistro Props (Fridge, Cabinet, Menu Board, Outdoor Bistro Table, Bushes, Lamp!)
    placeCc0Model(shopRoot, '/models/rest/fridge_A_decorated.gltf', {
      pos: [-3.25, 0.1, -2.75],
      rotY: 0.05,
      targetHeight: 2.05,
    });
    placeCc0Model(shopRoot, '/models/rest/kitchencabinet.gltf', {
      pos: [3.2, 0.1, -2.75],
      rotY: 0,
      targetHeight: 1.05,
    });
    placeCc0Model(shopRoot, '/models/rest/dishrack_plates.gltf', {
      pos: [3.15, 1.15, -2.75],
      rotY: 0.2,
      targetHeight: 0.42,
    });
    placeCc0Model(shopRoot, '/models/rest/jar_A_large.gltf', {
      pos: [-2.1, 1.08, 0.42],
      targetHeight: 0.34,
    });
    placeCc0Model(shopRoot, '/models/rest/menu.gltf', {
      pos: [-3.55, 0.1, 2.2],
      rotY: 0.45,
      targetHeight: 1.25,
    });
    placeCc0Model(shopRoot, '/models/rest/table_round_A_decorated.gltf', {
      pos: [-5.3, 0.04, 1.3],
      targetHeight: 0.88,
      maxWidth: 1.25,
    });
    placeCc0Model(shopRoot, '/models/rest/chair_A.gltf', {
      pos: [-6.15, 0.04, 1.3],
      rotY: Math.PI / 2,
      targetHeight: 0.88,
      maxWidth: 0.72,
    });
    placeCc0Model(shopRoot, '/models/rest/chair_A.gltf', {
      pos: [-4.45, 0.04, 1.3],
      rotY: -Math.PI / 2,
      targetHeight: 0.88,
      maxWidth: 0.72,
    });
    this.obstacles.push({ minX: 3.1, maxX: 5.3, minZ: 2.5, maxZ: 4.1 });
    placeCc0Model(shopRoot, '/models/city/bush.gltf', {
      pos: [4.55, 0.05, -2.8],
      targetHeight: 0.95,
    });
    placeCc0Model(shopRoot, '/models/city/bush.gltf', {
      pos: [-4.55, 0.05, -2.8],
      targetHeight: 0.95,
    });
    placeCc0Model(shopRoot, '/models/city/streetlight.gltf', {
      pos: [-4.7, 0.05, 3.85],
      rotY: 0.6,
      targetHeight: 3.15,
    });

    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.075, 0.16, 10),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      c.position.set(2.2, 1.16 + i * 0.12, 0.45);
      shopRoot.add(c);
    }

    this.counterDrinkGroup.position.set(0.35, 1.09, 0.45);
    shopRoot.add(this.counterDrinkGroup);
    shopRoot.add(this.upgradeDecorGroup);

    // Chibi Customer standing across the counter facing Boss (-Z)
    const customer = createChibiCharacter({
      id: 'customer',
      shirtHex: 0xf472b6,
      hairHex: 0x3b2314,
      skinHex: 0xf7ceb0,
      hairStyle: 'buns',
      diamondHex: 0xfacc15,
    });
    customer.group.position.set(0.35, 0.06, 2.05);
    customer.group.rotation.y = Math.PI;
    customer.group.traverse((o) => {
      o.userData = { npcId: 'customer' };
    });
    this.actors.customer = customer;
    this.clickableMeshes.push(customer.group);
    shopRoot.add(customer.group);
  }

  /** 第 5 区域（东边 x=+19.5, z=2.0）：🥐 Mia 的街角烘焙坊 */
  private buildBakeryZone(): void {
    const root = new THREE.Group();
    root.position.set(19.5, 0, 2.0);
    this.scene.add(root);

    root.add(this.bakeryContentGroup);
    this.populateLockedWoods(
      this.bakeryLockedGroup,
      'bakery',
      'EAST WOODS',
      'Key or $32 → Bakery & Mia'
    );
    root.add(this.bakeryLockedGroup);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.12, 6.2),
      new THREE.MeshLambertMaterial({ color: 0xfce7f3 })
    );
    floor.position.y = 0.04;
    floor.receiveShadow = true;
    this.bakeryContentGroup.add(floor);

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 3.2, 0.28),
      new THREE.MeshLambertMaterial({ color: 0xfbcfe8 })
    );
    backWall.position.set(0, 1.6, -2.8);
    this.bakeryContentGroup.add(backWall);

    // Pink & cream striped bakery awning
    for (let i = 0; i < 6; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.08, 0.16, 2.4),
        new THREE.MeshLambertMaterial({
          color: i % 2 === 0 ? 0xec4899 : 0xfff1f2,
        })
      );
      stripe.position.set(-2.7 + i * 1.08, 3.25, -1.6);
      stripe.rotation.x = 0.14;
      this.bakeryContentGroup.add(stripe);
    }

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.95, 0.16),
      new THREE.MeshBasicMaterial({
        map: makeCanvasSign("MIA'S BAKERY", 'Fresh Croissants & Rolls', '#be185d'),
      })
    );
    sign.position.set(0, 3.92, -1.2);
    this.bakeryContentGroup.add(sign);

    // Pastry counter + golden croissants!
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.95, 1.0),
      new THREE.MeshLambertMaterial({ color: 0x9d174d })
    );
    counter.position.set(0, 0.48, 0.35);
    this.bakeryContentGroup.add(counter);
    this.obstacles.push({ minX: 17.2, maxX: 21.8, minZ: 1.75, maxZ: 2.95 });

    const pastryMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
    for (const px of [-1.2, 0, 1.2]) {
      const croissant = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.08, 8, 12, Math.PI * 1.3), pastryMat);
      croissant.rotation.x = Math.PI / 2;
      croissant.position.set(px, 1.06, 0.35);
      this.bakeryContentGroup.add(croissant);
    }

    const mia = createChibiCharacter({
      id: 'mia',
      shirtHex: 0xfff1f2,
      hairHex: 0x92400e,
      skinHex: 0xf8d4b8,
      hairStyle: 'beret',
      hatColor: 0xffffff,
      apronHex: 0xec4899,
      diamondHex: 0xf472b6,
    });
    mia.group.position.set(0, 0.06, -0.75);
    mia.group.traverse((o) => {
      o.userData = { npcId: 'mia' };
    });
    this.actors.mia = mia;
    this.clickableMeshes.push(mia.group);
    this.bakeryContentGroup.add(mia.group);

    // CC0 KayKit Bakery Oven, Bistro Table, Buns Crates & Cozy Neighbor Cottage!
    placeCc0Model(this.bakeryContentGroup, '/models/rest/oven.gltf', {
      pos: [-2.1, 0.1, -2.1],
      rotY: 0,
      targetHeight: 1.55,
    });
    placeCc0Model(this.bakeryContentGroup, '/models/rest/crate_buns.gltf', {
      pos: [2.2, 0.1, -2.0],
      rotY: -0.3,
      targetHeight: 0.78,
    });
    placeCc0Model(this.bakeryContentGroup, '/models/rest/table_round_A_decorated.gltf', {
      pos: [-2.3, 0.1, 2.0],
      targetHeight: 0.9,
    });
    placeCc0Model(this.bakeryContentGroup, '/models/rest/chair_A.gltf', {
      pos: [-1.45, 0.1, 2.0],
      rotY: -Math.PI / 2,
      targetHeight: 0.9,
    });
    placeCc0Model(this.bakeryContentGroup, '/models/city/bush.gltf', {
      pos: [3.6, 0.05, 2.5],
      targetHeight: 0.9,
    });
    placeCc0Model(this.bakeryContentGroup, '/models/med/building_tavern_green.gltf', {
      pos: [5.4, 0.04, -3.5],
      rotY: -0.6,
      targetHeight: 5.6,
    });
  }

  /** 第 6 区域（南边 x=0, z=+13.5）：🌊 阳光湖畔码头 & 老船长 Gus */
  private buildPierZone(): void {
    const root = new THREE.Group();
    root.position.set(0, 0, 13.5);
    this.scene.add(root);

    root.add(this.pierContentGroup);
    this.populateLockedWoods(
      this.pierLockedGroup,
      'pier',
      'SOUTH PIER',
      'Key or $36 → Lake & Gus'
    );
    // Positioned cleanly on dry land right at the entrance of the wooden pier (z = -2.5 local / 11.0 world)
    this.pierLockedGroup.position.set(0, 0.02, -5.05);
    root.add(this.pierLockedGroup);

    // 1. Warm Golden Sandy Shoreline Beach Bank (soft natural transition from meadow grass -> sand -> lake!)
    const lakeCenterZ = 9.8;
    const sandBank = new THREE.Mesh(
      new THREE.CylinderGeometry(11.0, 11.6, 0.06, 42),
      new THREE.MeshLambertMaterial({ color: 0xfde68a })
    );
    sandBank.position.set(0, 0.014, lakeCenterZ);
    sandBank.receiveShadow = true;
    this.pierContentGroup.add(sandBank);

    // 2. Animated Shimmering Turquoise Lake Water (scrolling ripple texture + ZERO road z-fighting!)
    this.lakeWaterTex = makeWaterRippleTexture();
    const lake = new THREE.Mesh(
      new THREE.CylinderGeometry(9.7, 9.7, 0.08, 42),
      new THREE.MeshStandardMaterial({
        map: this.lakeWaterTex,
        color: 0x38bdf8,
        emissive: 0x0369a1,
        emissiveIntensity: 0.16,
        roughness: 0.18,
        metalness: 0.08,
      })
    );
    lake.position.set(0, 0.036, lakeCenterZ);
    lake.receiveShadow = true;
    this.pierContentGroup.add(lake);

    // 3. Soft White Shoreline Foam Ring (gently breathes like lapping lakeside waves!)
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(9.2, 9.76, 42),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.62,
      })
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.082, lakeCenterZ);
    this.lakeFoamRing = foam;
    this.pierContentGroup.add(foam);

    // 4. Smooth River Pebbles & Coastal Rocks lining the sandy shoreline!
    const rockMat1 = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const rockMat2 = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const rockAngles = [-2.55, -2.25, -1.95, -1.78, -1.36, -1.16, -0.88, -0.62];
    rockAngles.forEach((ang, idx) => {
      const r = 10.1 + (idx % 2) * 0.45;
      const rx = Math.cos(ang) * r;
      const rz = lakeCenterZ + Math.sin(ang) * r;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.32 + (idx % 3) * 0.12, 0),
        idx % 2 === 0 ? rockMat1 : rockMat2
      );
      rock.scale.set(1.25, 0.65, 1.0);
      rock.position.set(rx, 0.12, rz);
      rock.rotation.y = idx * 1.1;
      rock.castShadow = true;
      this.pierContentGroup.add(rock);
    });

    // 5. Timber Wooden Pier extending smoothly from dry stone road out over the shimmering lake!
    const plankMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
    const pierDeck = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.22, 6.4),
      new THREE.MeshLambertMaterial({ map: makeWoodFloorTexture() })
    );
    pierDeck.position.set(0, 0.23, 0.85);
    pierDeck.receiveShadow = true;
    pierDeck.castShadow = true;
    this.pierContentGroup.add(pierDeck);

    // Pier side timber frame rails + pilings
    const railMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    for (const px of [-1.78, 1.78]) {
      for (const pz of [-1.9, 0.85, 3.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.1, 8), plankMat);
        post.position.set(px, 0.46, pz);
        post.castShadow = true;
        this.pierContentGroup.add(post);
      }
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 5.5), railMat);
      sideRail.position.set(px, 0.86, 0.85);
      this.pierContentGroup.add(sideRail);
    }

    // Properly posted SUNNY LAKE wooden sign standing firmly on the dry west shore!
    const signPostL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 0.14), railMat);
    signPostL.position.set(-4.3, 0.82, -2.2);
    const signPostR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 0.14), railMat);
    signPostR.position.set(-2.5, 0.82, -2.2);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.86, 0.14),
      new THREE.MeshBasicMaterial({
        map: makeCanvasSign('SUNNY LAKE', 'Pier · Captain Gus', '#0369a1'),
      })
    );
    sign.position.set(-3.4, 1.72, -2.2);
    this.pierContentGroup.add(signPostL, signPostR, sign);

    // Cute bobbing white-sail wooden boat floating out on open lake water!
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.5, 3.0),
      new THREE.MeshLambertMaterial({ color: 0xb45309 })
    );
    hull.position.y = 0.28;
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 2.5, 8),
      plankMat
    );
    mast.position.y = 1.5;
    const sail = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 1.9, 3),
      new THREE.MeshLambertMaterial({ color: 0xffffff })
    );
    sail.position.set(0, 1.65, 0.35);
    this.boatGroup.add(hull, mast, sail);
    this.boatGroup.position.set(4.6, 0.1, 6.2);
    this.boatGroup.rotation.y = -0.45;
    this.pierContentGroup.add(this.boatGroup);

    // Chibi Sailor Captain Gus standing cleanly on the wooden pier deck!
    const gus = createChibiCharacter({
      id: 'gus',
      shirtHex: 0x1d4ed8,
      hairHex: 0xe2e8f0,
      skinHex: 0xebb995,
      hairStyle: 'beret',
      hatColor: 0x0f172a,
      scarfHex: 0xef4444,
      hasBeard: true,
      diamondHex: 0x38bdf8,
    });
    gus.group.position.set(0, 0.35, 2.4);
    gus.group.rotation.y = Math.PI;
    gus.group.traverse((o) => {
      o.userData = { npcId: 'gus' };
    });
    this.actors.gus = gus;
    this.clickableMeshes.push(gus.group);
    this.pierContentGroup.add(gus.group);

    // CC0 KayKit Floating Water Lilies on the water, Lakeside Reeds on the beach, Pier Barrels & Dry-Shore Lantern!
    for (const [lx, lz, s] of [
      [-3.8, 4.2, 0.32],
      [-5.6, 6.4, 0.36],
      [2.8, 3.8, 0.3],
      [6.0, 5.2, 0.35],
      [-2.2, 7.6, 0.34],
    ]) {
      placeCc0Model(this.pierContentGroup, '/models/med/waterlily_A.gltf', {
        pos: [lx, 0.085, lz],
        rotY: lx,
        targetHeight: s,
        maxWidth: 1.05,
      });
    }
    for (const [rx, rz] of [
      [-5.2, 1.4],
      [-6.8, 2.8],
      [5.1, 1.5],
      [6.6, 2.9],
      [-3.2, 0.4],
      [3.3, 0.5],
    ]) {
      placeCc0Model(this.pierContentGroup, '/models/med/waterplant_A.gltf', {
        pos: [rx, 0.04, rz],
        rotY: rx,
        targetHeight: 1.2,
      });
    }
    placeCc0Model(this.pierContentGroup, '/models/med/barrel.gltf', {
      pos: [-1.25, 0.34, 1.1],
      targetHeight: 0.88,
    });
    placeCc0Model(this.pierContentGroup, '/models/med/bucket_water.gltf', {
      pos: [1.3, 0.34, 1.75],
      targetHeight: 0.62,
    });
    placeCc0Model(this.pierContentGroup, '/models/city/streetlight.gltf', {
      pos: [2.85, 0.05, -2.2],
      rotY: -0.4,
      targetHeight: 3.1,
    });
  }

  /** 3D 发光地面寻宝物件（Leo 丢失的眼镜 & 老船长的黄铜罗盘） */
  private buildGroundTreasures(): void {
    const buildSparkleItem = (
      id: WorldTreasureId,
      emoji: string,
      colorHex: number,
      pos: [number, number, number]
    ) => {
      const g = new THREE.Group();
      g.position.set(pos[0], pos[1], pos[2]);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.62, 24),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.8,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;

      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.65,
        })
      );
      gem.position.y = 0.65;

      const icon = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: makeMoodBubbleTexture(emoji, '#facc15'),
          transparent: true,
          depthTest: false,
        })
      );
      icon.scale.set(0.75, 0.75, 1);
      icon.position.y = 1.35;

      g.add(ring, gem, icon);
      g.traverse((o) => {
        o.userData = { treasureId: id };
      });
      g.visible = false;
      this.clickableMeshes.push(g);
      this.treasureMeshes[id] = g;
      this.scene.add(g);
    };

    buildSparkleItem('lost_glasses', '👓', 0xfacc15, [-6.2, 0.02, -4.2]);
    buildSparkleItem('compass_charm', '🧭', 0x38bdf8, [4.2, 0.02, 11.2]);
  }

  public syncQuestTreasures(picked: WorldTreasureId[]): void {
    this.pickedTreasures = new Set(picked);
    const glasses = this.treasureMeshes.lost_glasses;
    if (glasses) {
      glasses.visible =
        this.unlockedAreas.has('square') && !this.pickedTreasures.has('lost_glasses');
    }
    const compass = this.treasureMeshes.compass_charm;
    if (compass) {
      compass.visible =
        this.unlockedAreas.has('pier') && !this.pickedTreasures.has('compass_charm');
    }
  }

  private buildForestValleyHorizon(): void {
    const hillColors = [0x4ade80, 0x22c55e, 0x16a34a, 0x15803d];
    for (let i = 0; i < 20; i++) {
      const angle = (Math.PI * 2 * i) / 20;
      const dist = 40 + (i % 3) * 5;
      const radius = 9 + (i % 4) * 3.0;
      const height = 7.5 + (i % 3) * 4.0;
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 7),
        new THREE.MeshLambertMaterial({ color: hillColors[i % hillColors.length] })
      );
      hill.position.set(Math.cos(angle) * dist + 2, height * 0.42, Math.sin(angle) * dist + 2);
      hill.rotation.y = i * 0.7;
      this.scene.add(hill);
    }

    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    const leafMats = [
      new THREE.MeshLambertMaterial({ color: 0x15803d }),
      new THREE.MeshLambertMaterial({ color: 0x166534 }),
      new THREE.MeshLambertMaterial({ color: 0x22c55e }),
    ];

    for (let i = 0; i < 56; i++) {
      const angle = (Math.PI * 2 * i) / 56 + (i % 2) * 0.04;
      const dist = 25.5 + (i % 4) * 3.4;
      const tx = Math.cos(angle) * dist + 2.5;
      const tz = Math.sin(angle) * dist + 1.5;
      if (Math.abs(tx) < 11 && tz > 13) continue; // Keep south azure lake view open!
      if (Math.abs(tx) < 6 && tz < -10 && tz > -16) continue;

      const tree = new THREE.Group();
      const scale = 0.85 + (i % 3) * 0.28;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.6, 7), trunkMat);
      trunk.position.y = 0.8;
      trunk.castShadow = true;
      tree.add(trunk);

      const mat = leafMats[i % leafMats.length];
      if (i % 3 === 0) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), mat);
        crown.position.y = 2.4;
        crown.castShadow = true;
        tree.add(crown);
      } else {
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.3, 7), mat);
        c1.position.y = 2.1;
        c1.castShadow = true;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.8, 7), leafMats[(i + 1) % 3]);
        c2.position.y = 3.35;
        tree.add(c1, c2);
      }
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(scale);
      this.scene.add(tree);
    }

    const flowerColors = [0xfef08a, 0xf472b6, 0xffffff, 0x60a5fa];
    [
      [4.5, 4.4], [5.8, -0.8], [-4.8, 4.3], [-5.2, -0.7],
      [2.6, -5.2], [-2.8, -5.4], [6.2, 6.0], [-6.5, 6.2],
    ].forEach(([fx, fz], idx) => {
      const tuft = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.22, 0),
        new THREE.MeshLambertMaterial({ color: flowerColors[idx % flowerColors.length] })
      );
      tuft.position.set(fx, 0.16, fz);
      this.scene.add(tuft);
    });

    for (const [lx, lz] of [[4.8, 3.8], [-4.8, 3.8], [2.4, -6.2]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), trunkMat);
      post.position.set(lx, 1.1, lz);
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
      });
      this.pendantBulbMats.push(lampMat);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), lampMat);
      lamp.position.set(lx, 2.32, lz);
      this.scene.add(post, lamp);
    }

    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    for (let i = 0; i < 6; i++) {
      const cloud = new THREE.Group();
      for (let b = 0; b < 3; b++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 - b * 0.25, 0), cloudMat);
        puff.position.set((b - 1) * 1.35, b === 1 ? 0.3 : 0, (b % 2) * 0.3);
        cloud.add(puff);
      }
      cloud.position.set(-28 + i * 11, 13.5 + (i % 3) * 1.8, -18 + (i % 2) * 14);
      this.clouds.push(cloud);
      this.scene.add(cloud);
    }

    // ==================== CC0 FAIRY-TALE VILLAGE SKYLINE (Cottages + Sculpted Trees!) ====================
    const skylineCottages: { url: string; pos: [number, number, number]; rotY: number; h: number }[] = [
      { url: '/models/med/building_home_A_yellow.gltf', pos: [15.5, 0.02, -9.8], rotY: -0.6, h: 5.2 },
      { url: '/models/med/building_home_B_blue.gltf', pos: [9.2, 0.02, -12.6], rotY: -0.25, h: 5.4 },
      { url: '/models/med/building_home_A_red.gltf', pos: [-11.5, 0.02, -10.8], rotY: 0.5, h: 5.1 },
      { url: '/models/med/building_home_B_green.gltf', pos: [-17.5, 0.02, -3.2], rotY: 1.15, h: 5.3 },
      { url: '/models/med/building_home_A_yellow.gltf', pos: [-16.0, 0.02, 8.8], rotY: 1.9, h: 5.0 },
      { url: '/models/med/building_home_B_blue.gltf', pos: [14.8, 0.02, 11.4], rotY: -2.2, h: 5.2 },
      { url: '/models/med/building_home_A_red.gltf', pos: [25.8, 0.02, 7.2], rotY: -1.7, h: 5.1 },
    ];
    for (const c of skylineCottages) {
      placeCc0Model(this.scene, c.url, { pos: c.pos, rotY: c.rotY, targetHeight: c.h });
    }

    const sculptedTreeSpots: [number, number, number, string][] = [
      [18.2, -5.8, 4.6, '/models/med/trees_A_large.gltf'],
      [4.5, -15.6, 5.0, '/models/med/trees_A_large.gltf'],
      [-5.8, -15.2, 4.8, '/models/med/trees_A_medium.gltf'],
      [-16.8, -7.8, 4.9, '/models/med/trees_A_large.gltf'],
      [-18.2, 3.2, 4.6, '/models/med/trees_A_medium.gltf'],
      [-11.8, 11.5, 4.8, '/models/med/trees_A_large.gltf'],
      [10.2, 10.6, 4.5, '/models/med/trees_A_medium.gltf'],
      [25.5, -3.8, 5.0, '/models/med/trees_A_large.gltf'],
      [6.4, -4.8, 3.6, '/models/med/tree_single_A.gltf'],
      [-5.4, -4.6, 3.5, '/models/med/tree_single_A.gltf'],
      [15.2, -3.2, 3.8, '/models/med/tree_single_A.gltf'],
    ];
    for (const [tx, tz, h, url] of sculptedTreeSpots) {
      placeCc0Model(this.scene, url, { pos: [tx, 0.02, tz], rotY: tx * 0.7, targetHeight: h });
    }

    // ==================== FLUTTERING COLORFUL 3D BUTTERFLIES ====================
    const butterflyColors = [0xfde047, 0xf472b6, 0x38bdf8, 0xfb923c, 0xa78bfa, 0x4ade80];
    const butterflyCenters: [number, number][] = [
      [8.2, 4.8],
      [13.4, 5.2],
      [1.8, 3.6],
      [-2.6, 1.2],
      [-8.5, 3.2],
      [3.5, -5.8],
    ];
    butterflyCenters.forEach(([bx, bz], i) => {
      const g = new THREE.Group();
      const wingMat = new THREE.MeshBasicMaterial({
        color: butterflyColors[i % butterflyColors.length],
        side: THREE.DoubleSide,
      });
      const wingGeo = new THREE.PlaneGeometry(0.16, 0.12);
      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.position.x = -0.08;
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.x = 0.08;
      g.add(leftWing, rightWing);
      g.position.set(bx, 1.2, bz);
      this.scene.add(g);
      this.butterflies.push({
        group: g,
        leftWing,
        rightWing,
        baseX: bx,
        baseZ: bz,
        phase: i * 1.4,
        radius: 1.1 + (i % 3) * 0.45,
      });
    });
  }

  /** 构建 Q 版小老板主角 + 蹦跳跟宠胖橘猫 Mochi！ */
  private buildPlayerAndMochi(): void {
    this.playerActor = createChibiCharacter({
      id: 'player',
      shirtHex: 0xfef3c7,
      hairHex: 0x451a03,
      skinHex: 0xf7ceb0,
      hairStyle: 'beret',
      hatColor: 0x92400e,
      apronHex: 0x059669,
      isPlayer: true,
    });
    this.playerActor.group.position.copy(this.playerPos);
    this.playerActor.group.rotation.y = this.playerYaw;
    this.scene.add(this.playerActor.group);

    this.mochi = createChubbyMochiCat();
    this.mochi.group.position.set(this.playerPos.x + 1.1, 0.08, this.playerPos.z + 0.3);
    this.mochi.group.traverse((o) => {
      o.userData = { mochiBuddy: true };
    });
    this.clickableMeshes.push(this.mochi.group);
    this.scene.add(this.mochi.group);
  }

  private buildTutorialBeacon(): void {
    this.tutorialBeacon = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.38, 6),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85,
      })
    );
    this.tutorialBeacon.rotation.x = Math.PI;
    this.tutorialBeacon.visible = false;
    this.scene.add(this.tutorialBeacon);
  }

  public setTutorialTarget(target: 'customer' | 'farm' | 'ben' | 'leo' | null): void {
    this.tutorialTarget = target;
    this.tutorialBeacon.visible = target !== null;
  }

  public setControlsLocked(locked: boolean): void {
    this.controlsLocked = locked;
    if (locked) {
      this.keysPressed.clear();
      this.joyInput = { x: 0, y: 0 };
      this.walkTarget = null;
    }
  }

  public setJoystick(x: number, y: number): void {
    this.joyInput = { x, y };
  }

  public walkToZone(zone: EntrepreneurZone): void {
    this.focusNpcId = null;
    this.whisperingToMochi = false;
    const spot = ZONE_SPOTS[zone];
    this.walkTarget = new THREE.Vector3(spot.x, 0.05, spot.z);
    this.showWalkRing(spot.x, spot.z);
  }

  /** 第三人称同框镜头聚焦：让小老板、跟宠 Mochi 和 NPC 全部有爱同框！ */
  public setFocusNpc(npcId: VillageNpcId | null): void {
    this.focusNpcId = npcId;
    this.walkTarget = null;
    if (!npcId) {
      this.whisperingToMochi = false;
      this.callbacks.onDialogueAnchorsUpdate?.(null);
      return;
    }

    if (npcId === 'customer') {
      this.playerPos.set(9.8, 0.05, 1.0);
      this.playerYaw = 0; // Face +Z Customer across bar!
    } else if (npcId === 'ben') {
      this.playerPos.set(0.0, 0.05, -7.5);
      this.playerYaw = Math.PI; // Face -Z Uncle Ben!
    } else if (npcId === 'rose') {
      this.playerPos.set(-7.2, 0.05, 1.9);
      this.playerYaw = Math.PI;
    } else if (npcId === 'mia') {
      this.playerPos.set(19.5, 0.05, 4.1);
      this.playerYaw = Math.PI;
    } else if (npcId === 'emma') {
      this.playerPos.set(-1.3, 0.05, 4.6);
      this.playerYaw = Math.atan2(-2.7 - -1.3, 3.6 - 4.6);
    } else if (npcId === 'gus') {
      this.playerPos.set(0.0, 0.35, 14.1);
      this.playerYaw = 0;
    } else if (npcId === 'leo') {
      const lp = new THREE.Vector3();
      this.actors.leo.group.getWorldPosition(lp);
      // Place Boss cleanly along the open circular plaza ring beside Leo (ZERO clipping into fountain or benches!)
      const angle = Math.atan2(lp.z - 2.0, lp.x);
      const standAngle = angle + 0.65;
      const sx = Math.cos(standAngle) * 2.65;
      const sz = 2.0 + Math.sin(standAngle) * 2.65;
      this.playerPos.set(sx, 0.05, sz);
      this.playerYaw = Math.atan2(lp.x - sx, lp.z - sz);
    }
  }

  /** 偷偷问猫演出：主角转身歪头看向身边的 Mochi，Mochi 跳起冒爱心，顾客冒等待泡泡！ */
  public setWhisperingToMochi(active: boolean): void {
    this.whisperingToMochi = active;
    if (active) {
      this.triggerMochiReaction('💕', '#f472b6');
      if (this.focusNpcId) {
        this.triggerActorReaction(this.focusNpcId, 'idle', 'thinking');
      }
    }
  }

  public triggerMochiReaction(emoji = '🐱', ringColor = '#fb923c'): void {
    this.mochiHopUntil = performance.now() + 1800;
    const mat = this.mochi.emojiSprite.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.map = makeMoodBubbleTexture(emoji, ringColor);
    mat.needsUpdate = true;
    this.mochi.emojiSprite.visible = true;
    this.mochi.emojiHideAt = performance.now() + 2800;
    const p = this.mochi.group.position.clone();
    p.y += 0.7;
    this.emitSparkles(p, 0xfb923c, 12);
  }

  public triggerExpansionBurst(areaId: 'farm' | 'square' | 'bakery' | 'pier'): void {
    const center =
      areaId === 'farm'
        ? new THREE.Vector3(-9.5, 1.6, 2.0)
        : areaId === 'bakery'
        ? new THREE.Vector3(19.5, 1.6, 2.0)
        : areaId === 'pier'
        ? new THREE.Vector3(0, 1.6, 13.5)
        : new THREE.Vector3(0, 1.6, 2.0);
    this.emitSparkles(center, 0x22c55e, 26);
    this.emitSparkles(center, 0xfacc15, 18);
  }

  private showWalkRing(x: number, z: number): void {
    this.walkRingMesh.position.set(x, 0.08, z);
    this.walkRingMesh.visible = true;
    this.walkRingUntil = performance.now() + 1200;
  }

  private rebuildPlotCropMesh(pv: PlotVisual, plot: FarmPlot): void {
    while (pv.cropGroup.children.length > 0) {
      pv.cropGroup.remove(pv.cropGroup.children[0]);
    }
    pv.stage = plot.stage;
    pv.cropId = plot.cropId;

    if (plot.stage === 'empty') {
      pv.soilMat.color.setHex(0x92400e);
      pv.ringMat.color.setHex(0xfacc15);
      pv.ringMat.opacity = 0.25;
      pv.beacon.visible = false;
      return;
    }

    if (plot.stage === 'sown') {
      pv.soilMat.color.setHex(0x78350f);
      pv.ringMat.color.setHex(0x38bdf8);
      pv.ringMat.opacity = 0.55;
      pv.beacon.visible = false;
      const seedMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
      for (let i = 0; i < 4; i++) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), seedMat);
        mound.position.set(i % 2 === 0 ? -0.4 : 0.4, 0.05, i < 2 ? -0.32 : 0.32);
        pv.cropGroup.add(mound);
      }
      return;
    }

    pv.soilMat.color.setHex(0x451a03);
    pv.ringMat.color.setHex(plot.stage === 'ready' ? 0x22c55e : 0x38bdf8);
    pv.ringMat.opacity = plot.stage === 'ready' ? 0.85 : 0.5;
    pv.beacon.visible = plot.stage === 'ready';

    const stemColor =
      plot.cropId === 'oats' ? 0xeab308 : plot.cropId === 'mint' ? 0x10b981 : 0x15803d;
    const fruitColor =
      plot.cropId === 'oats' ? 0xfef08a : plot.cropId === 'mint' ? 0x6ee7b7 : 0xdc2626;

    for (const [px, pz] of [[-0.48, -0.34], [0.48, -0.34], [-0.48, 0.34], [0.48, 0.34], [0, 0]]) {
      const plant = new THREE.Group();
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.085, 0.55, 7),
        new THREE.MeshLambertMaterial({ color: stemColor })
      );
      stem.position.y = 0.28;
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.25, 0),
        new THREE.MeshLambertMaterial({ color: stemColor })
      );
      bush.position.y = 0.58;
      plant.add(stem, bush);
      if (plot.stage === 'ready') {
        const fruit = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 8, 8),
          new THREE.MeshStandardMaterial({
            color: fruitColor,
            emissive: fruitColor,
            emissiveIntensity: 0.25,
          })
        );
        fruit.position.set(0.1, 0.74, 0.08);
        plant.add(fruit);
      }
      plant.position.set(px, 0, pz);
      pv.cropGroup.add(plant);
    }
  }

  public syncBusinessState(state: BusinessState): void {
    this.unlockedAreas = new Set(state.unlockedAreas);
    const farmOpen = this.unlockedAreas.has('farm');
    const squareOpen = this.unlockedAreas.has('square');
    const bakeryOpen = this.unlockedAreas.has('bakery');
    const pierOpen = this.unlockedAreas.has('pier');
    // 地标建筑与湖泊从第 1 秒始终可见！未解锁区域只显示精致的软锁木牌与礼宾绳，不藏风景！
    this.farmContentGroup.visible = true;
    this.farmLockedGroup.visible = !farmOpen;
    this.squareContentGroup.visible = true;
    this.squareLockedGroup.visible = !squareOpen;
    this.bakeryContentGroup.visible = true;
    this.bakeryLockedGroup.visible = !bakeryOpen;
    this.pierContentGroup.visible = true;
    this.pierLockedGroup.visible = !pierOpen;
    this.syncQuestTreasures(Array.from(this.pickedTreasures));

    const now = Date.now();
    for (const plot of state.plots) {
      const pv = this.plotVisuals[plot.id];
      if (!pv) continue;
      if (pv.stage !== plot.stage || pv.cropId !== plot.cropId) {
        this.rebuildPlotCropMesh(pv, plot);
      }
      if (plot.stage === 'watered' && plot.wateredAt && plot.readyAt) {
        const ratio = Math.max(
          0.25,
          Math.min(1, (now - plot.wateredAt) / Math.max(1, plot.readyAt - plot.wateredAt))
        );
        pv.cropGroup.scale.set(0.6 + ratio * 0.4, ratio, 0.6 + ratio * 0.4);
      } else {
        pv.cropGroup.scale.set(1, 1, 1);
      }
    }

    while (this.upgradeDecorGroup.children.length > 0) {
      this.upgradeDecorGroup.remove(this.upgradeDecorGroup.children[0]);
    }
    if (state.unlockedUpgrades.includes('cozy_patio')) {
      for (const px of [-2.9, 3.0]) {
        const pot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.2, 0.42, 8),
          new THREE.MeshLambertMaterial({ color: 0xb45309 })
        );
        pot.position.set(px, 0.3, 2.7);
        const leaf = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 8, 8),
          new THREE.MeshLambertMaterial({ color: 0x22c55e })
        );
        leaf.position.y = 0.55;
        pot.add(leaf);
        this.upgradeDecorGroup.add(pot);
      }
    }
    if (state.unlockedUpgrades.includes('roastery_sign')) {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.9,
        })
      );
      star.position.set(0.4, 3.2, -1.4);
      this.upgradeDecorGroup.add(star);
    }

    const shortLabels: Record<IngredientId, string> = {
      beans: 'Beans',
      milk: 'Milk',
      oat_milk: 'Oat',
      syrup: 'Mint',
      cups: 'Cups',
    };
    for (const id of Object.keys(INGREDIENTS) as IngredientId[]) {
      const mat = this.cratePriceMats[id];
      if (!mat) continue;
      const { listPrice, finalPrice } = getMarketUnitPrice(state, id);
      const discounted = finalPrice < listPrice;
      mat.map?.dispose();
      mat.map = makeCratePriceTexture(
        INGREDIENTS[id].emoji,
        shortLabels[id],
        `$${finalPrice.toFixed(1)}`,
        discounted
      );
      mat.needsUpdate = true;
    }
  }

  public setCustomerPersona(persona: CustomerPersona, walkIn = false): void {
    const c = this.actors.customer;
    c.shirtMat.color.setHex(persona.shirtHex);
    c.hairMat.color.setHex(persona.hairHex);
    c.skinMat.color.setHex(persona.skinHex);
    while (c.heldCupGroup.children.length > 0) {
      c.heldCupGroup.remove(c.heldCupGroup.children[0]);
    }
    if (walkIn) {
      this.customerWalkPhase = 'walking_in';
      this.customerWalkProgress = 0;
      c.group.position.set(-4.6, 0.06, 2.05);
      c.group.rotation.y = Math.PI / 2;
    } else {
      this.customerWalkPhase = 'standing';
      c.group.position.set(0.35, 0.06, 2.05);
      c.group.rotation.y = Math.PI;
      this.triggerActorReaction('customer', 'wave', 'happy');
    }
  }

  public updateCraftStage(step: number, drinkId: DrinkId, isIced: boolean): void {
    while (this.counterDrinkGroup.children.length > 0) {
      this.counterDrinkGroup.remove(this.counterDrinkGroup.children[0]);
    }
    const cupOrigin = new THREE.Vector3(9.85, 1.32, 2.45);
    if (step === 1) {
      const baseCup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.085, 0.24, 12),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      baseCup.position.y = 0.12;
      this.counterDrinkGroup.add(baseCup);
      this.emitSparkles(cupOrigin, 0x92400e, 8);
    } else if (step === 2) {
      const baseCup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.085, 0.24, 12),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      baseCup.position.y = 0.12;
      const liquid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.095, 0.04, 12),
        new THREE.MeshLambertMaterial({ color: 0x451a03 })
      );
      liquid.position.y = 0.22;
      this.counterDrinkGroup.add(baseCup, liquid);
      this.emitSteam(cupOrigin, 7);
    } else if (step >= 3) {
      this.counterDrinkGroup.add(buildDrinkCupMesh(drinkId, isIced));
      const readyRing = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.24, 20),
        new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
      );
      readyRing.rotation.x = -Math.PI / 2;
      readyRing.position.y = 0.01;
      this.counterDrinkGroup.add(readyRing);
      if (isIced) this.emitSparkles(cupOrigin, 0x38bdf8, 10);
      else this.emitSteam(cupOrigin, 9);
    }
  }

  public showCounterCup(drinkId: DrinkId | null, isIced = false): void {
    while (this.counterDrinkGroup.children.length > 0) {
      this.counterDrinkGroup.remove(this.counterDrinkGroup.children[0]);
    }
    if (drinkId) {
      this.counterDrinkGroup.add(buildDrinkCupMesh(drinkId, isIced));
    }
  }

  public celebrateServe(drinkId: DrinkId, isIced: boolean, isPerfect: boolean): void {
    this.showCounterCup(null);
    const c = this.actors.customer;
    while (c.heldCupGroup.children.length > 0) {
      c.heldCupGroup.remove(c.heldCupGroup.children[0]);
    }
    c.heldCupGroup.add(buildDrinkCupMesh(drinkId, isIced));
    this.triggerActorReaction(
      'customer',
      isPerfect ? 'jump_happy' : 'hold_item',
      isPerfect ? 'love' : 'happy'
    );
    this.triggerMochiReaction('🎉', '#facc15');
    this.emitSparkles(new THREE.Vector3(9.85, 2.0, 4.05), isPerfect ? 0xfacc15 : 0x34d399, 18);
    this.customerWalkPhase = 'walking_out';
    this.customerWalkProgress = 0;
  }

  public triggerPlotBurst(plotId: number, colorHex: number): void {
    const pv = this.plotVisuals[plotId];
    if (!pv) return;
    const w = new THREE.Vector3();
    pv.group.getWorldPosition(w);
    w.y += 0.8;
    this.emitSparkles(w, colorHex, 14);
  }

  public setActorSpeaking(who: VillageNpcId, speaking: boolean): void {
    this.actors[who].isSpeaking = speaking;
  }

  public triggerActorReaction(
    who: VillageNpcId,
    action: NpcActionType,
    mood: NpcMoodType
  ): void {
    const actor = this.actors[who];
    actor.action = action;
    actor.actionUntil = performance.now() + 2600;
    const moodMap: Record<NpcMoodType, [string, string]> = {
      neutral: ['💬', '#94a3b8'],
      happy: ['😊', '#22c55e'],
      love: ['🤩', '#f59e0b'],
      thinking: ['🤔', '#38bdf8'],
      impressed: ['👍', '#a855f7'],
    };
    const [emoji, ring] = moodMap[mood] ?? moodMap.happy;
    const mat = actor.emojiSprite.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.map = makeMoodBubbleTexture(emoji, ring);
    mat.needsUpdate = true;
    actor.emojiSprite.visible = true;
    actor.emojiHideAt = performance.now() + 3000;
  }

  private emitSparkles(origin: THREE.Vector3, colorHex: number, count: number): void {
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 })
      );
      mesh.position.copy(origin);
      this.scene.add(mesh);
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 1.4 + Math.random() * 2.2;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * speed, 2.2 + Math.random() * 2.2, Math.sin(angle) * speed),
        life: 0,
        maxLife: 0.75 + Math.random() * 0.35,
      });
    }
  }

  private emitSteam(origin: THREE.Vector3, count: number): void {
    const geo = new THREE.SphereGeometry(0.08, 7, 7);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 })
      );
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.16,
        origin.y + Math.random() * 0.12,
        origin.z + (Math.random() - 0.5) * 0.16
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.75 + Math.random() * 0.5, (Math.random() - 0.5) * 0.22),
        life: 0,
        maxLife: 1.0 + Math.random() * 0.45,
        isSteam: true,
      });
    }
  }

  private isBlocked(x: number, z: number): boolean {
    if (x < -15.5 || x > 22.8 || z < -13.0 || z > 15.8) return true;
    for (const b of this.obstacles) {
      if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) return true;
    }
    return false;
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.controlsLocked) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.keysPressed.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointerX = e.clientX;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging || this.focusNpcId) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.cameraOrbitYaw = Math.max(-0.55, Math.min(0.55, this.cameraOrbitYaw - dx * 0.004));
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dist > 8) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // 1. Check interactive objects first (NPC, Mochi, Farm plots, Market crates, Expansion signs)
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, true);
    if (hits.length > 0) {
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj) {
        if (typeof obj.userData?.plotId === 'number') {
          this.callbacks.onPlotClick(obj.userData.plotId);
          return;
        }
        if (obj.userData?.crateIngredient) {
          this.callbacks.onCrateClick(obj.userData.crateIngredient as IngredientId);
          return;
        }
        if (obj.userData?.expansionArea) {
          this.callbacks.onExpansionSignClick(
            obj.userData.expansionArea as 'farm' | 'square' | 'bakery' | 'pier'
          );
          return;
        }
        if (obj.userData?.treasureId) {
          const tid = obj.userData.treasureId as WorldTreasureId;
          const mesh = this.treasureMeshes[tid];
          if (mesh && mesh.visible) {
            this.emitSparkles(mesh.position.clone().add(new THREE.Vector3(0, 0.7, 0)), 0xfacc15, 18);
            this.callbacks.onTreasureClick(tid);
          }
          return;
        }
        if (obj.userData?.mochiBuddy) {
          this.callbacks.onMochiClick();
          return;
        }
        if (obj.userData?.npcId) {
          const nid = obj.userData.npcId as VillageNpcId;
          if (nid === 'rose' && !this.unlockedAreas.has('farm')) return;
          if ((nid === 'leo' || nid === 'emma') && !this.unlockedAreas.has('square')) return;
          if (nid === 'mia' && !this.unlockedAreas.has('bakery')) return;
          if (nid === 'gus' && !this.unlockedAreas.has('pier')) return;
          this.callbacks.onNpcClick(nid);
          return;
        }
        obj = obj.parent;
      }
    }

    // 2. Otherwise click-on-ground to walk (classic Roco Kingdom feel!)
    if (!this.controlsLocked && !this.focusNpcId) {
      const groundHits = this.raycaster.intersectObject(this.groundMesh, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const gx = Math.max(-14.8, Math.min(22.0, pt.x));
        const gz = Math.max(-12.2, Math.min(15.2, pt.z));
        this.walkTarget = new THREE.Vector3(gx, 0.05, gz);
        this.showWalkRing(gx, gz);
      }
    }
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private shortestAngleLerp(cur: number, target: number, alpha: number): number {
    let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * alpha;
  }

  private animateChibiActor(
    actor: ChibiActor,
    nowMs: number,
    elapsed: number,
    isWalking: boolean
  ): void {
    const active = nowMs < actor.actionUntil;
    if (!active) actor.action = 'idle';

    // Natural cute eye blinking every ~4 seconds!
    const blinkCycle = (elapsed + actor.blinkOffset) % 4.2;
    actor.eyesGroup.scale.y = blinkCycle > 4.06 ? 0.12 : 1.0;

    if (actor.diamond) {
      actor.diamond.rotation.y = elapsed * 2.2;
      actor.diamond.position.y = 2.25 + Math.sin(elapsed * 3.5) * 0.08;
    }

    actor.mouthMesh.scale.y = actor.isSpeaking
      ? 0.55 + Math.abs(Math.sin(elapsed * 16)) * 1.45
      : 0.42;

    if (isWalking) {
      const swing = Math.sin(elapsed * 12) * 0.65;
      actor.leftLegPivot.rotation.x = swing;
      actor.rightLegPivot.rotation.x = -swing;
      actor.leftArmPivot.rotation.x = -swing * 0.8;
      actor.rightArmPivot.rotation.x = swing * 0.8;
      actor.group.position.y = actor.baseY + Math.abs(Math.sin(elapsed * 12)) * 0.07;
    } else if (actor.action === 'jump_happy') {
      actor.group.position.y = actor.baseY + Math.abs(Math.sin(elapsed * 10)) * 0.28;
      actor.rightArmPivot.rotation.x = -2.1;
      actor.leftArmPivot.rotation.x = -2.0;
      actor.leftLegPivot.rotation.x = 0;
      actor.rightLegPivot.rotation.x = 0;
    } else if (actor.action === 'wave') {
      actor.group.position.y = actor.baseY;
      actor.rightArmPivot.rotation.x = -2.1;
      actor.rightArmPivot.rotation.z = Math.sin(elapsed * 11) * 0.32;
      actor.leftArmPivot.rotation.x = 0;
      actor.leftLegPivot.rotation.x = 0;
      actor.rightLegPivot.rotation.x = 0;
    } else {
      actor.group.position.y = actor.baseY + Math.sin(elapsed * 2.3) * 0.025;
      actor.leftLegPivot.rotation.x *= 0.85;
      actor.rightLegPivot.rotation.x *= 0.85;
      actor.leftArmPivot.rotation.x *= 0.85;
      actor.rightArmPivot.rotation.x =
        actor.heldCupGroup.children.length > 0 ? -0.95 : actor.rightArmPivot.rotation.x * 0.85;
      actor.rightArmPivot.rotation.z = 0;
    }

    if (actor.emojiSprite.visible && nowMs > actor.emojiHideAt) {
      actor.emojiSprite.visible = false;
    }
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const nowMs = performance.now();

    // 1. Third-person Boss movement (WASD / Joystick / Click-to-Walk!)
    let dx = 0;
    let dz = 0;
    if (!this.controlsLocked && !this.focusNpcId) {
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) dz -= 1;
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) dz += 1;
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) dx -= 1;
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) dx += 1;
      dx += this.joyInput.x;
      dz += this.joyInput.y;
    }

    let playerMoving = false;
    if (Math.hypot(dx, dz) > 0.1) {
      this.walkTarget = null;
      const len = Math.hypot(dx, dz);
      const step = 5.6 * dt;
      const nx = this.playerPos.x + (dx / len) * step;
      const nz = this.playerPos.z + (dz / len) * step;
      if (!this.isBlocked(nx, this.playerPos.z)) this.playerPos.x = nx;
      if (!this.isBlocked(this.playerPos.x, nz)) this.playerPos.z = nz;
      this.playerYaw = this.shortestAngleLerp(this.playerYaw, Math.atan2(dx, dz), dt * 10);
      playerMoving = true;
    } else if (this.walkTarget && !this.controlsLocked && !this.focusNpcId) {
      const toX = this.walkTarget.x - this.playerPos.x;
      const toZ = this.walkTarget.z - this.playerPos.z;
      const dist = Math.hypot(toX, toZ);
      if (dist > 0.22) {
        const step = Math.min(dist, 6.0 * dt);
        const nx = this.playerPos.x + (toX / dist) * step;
        const nz = this.playerPos.z + (toZ / dist) * step;
        if (!this.isBlocked(nx, this.playerPos.z)) this.playerPos.x = nx;
        if (!this.isBlocked(this.playerPos.x, nz)) this.playerPos.z = nz;
        this.playerYaw = this.shortestAngleLerp(this.playerYaw, Math.atan2(toX, toZ), dt * 10);
        playerMoving = true;
      } else {
        this.walkTarget = null;
      }
    }

    // Whisper choreography: Boss physically turns to face cute Mochi beside them!
    let targetBossYaw = this.playerYaw;
    if (this.whisperingToMochi) {
      const mp = this.mochi.group.position;
      targetBossYaw = Math.atan2(mp.x - this.playerPos.x, mp.z - this.playerPos.z);
      this.playerActor.headPivot.rotation.z = Math.sin(elapsed * 4) * 0.08;
    } else {
      this.playerActor.headPivot.rotation.z *= 0.88;
    }

    this.playerActor.group.position.x = this.playerPos.x;
    this.playerActor.group.position.z = this.playerPos.z;
    this.playerActor.group.rotation.y = this.shortestAngleLerp(
      this.playerActor.group.rotation.y,
      targetBossYaw,
      dt * 9
    );
    this.animateChibiActor(this.playerActor, nowMs, elapsed, playerMoving);

    // Click-to-walk ground ripple
    if (this.walkRingMesh.visible) {
      if (nowMs > this.walkRingUntil) {
        this.walkRingMesh.visible = false;
      } else {
        const s = 1 + Math.sin(elapsed * 10) * 0.14;
        this.walkRingMesh.scale.set(s, s, 1);
      }
    }

    // 2. Follow-Pet Chubby Orange Cat Mochi (bouncing right beside Boss like Roco Kingdom!)
    const curZone: EntrepreneurZone =
      this.playerPos.z < -5.2
        ? 'market'
        : this.playerPos.z > 8.6
        ? 'pier'
        : this.playerPos.x > 14.5
        ? 'bakery'
        : this.playerPos.x > 4.6
        ? 'shop'
        : this.playerPos.x < -4.6
        ? 'farm'
        : 'square';
    if (curZone !== this.lastZone) {
      this.lastZone = curZone;
      this.callbacks.onZoneChange(curZone);
    }

    const mochiBlink = (elapsed + 1.3) % 3.8;
    this.mochi.eyesGroup.scale.y = mochiBlink > 3.68 ? 0.12 : 1.0;
    this.mochi.tailPivot.rotation.z = Math.sin(elapsed * 5.6) * 0.4;
    this.mochi.headPivot.rotation.z = this.whisperingToMochi
      ? Math.sin(elapsed * 7) * 0.16
      : Math.sin(elapsed * 1.8) * 0.06;

    const hopOffset =
      nowMs < this.mochiHopUntil ? Math.abs(Math.sin(elapsed * 14)) * 0.34 : 0;

    let mochiTarget: THREE.Vector3;
    if (curZone === 'shop' && (this.focusNpcId === 'customer' || !playerMoving)) {
      // Sits right next to Boss on the counter corner so Boss + Mochi + Customer form a heartwarming trio!
      mochiTarget = new THREE.Vector3(11.15, 1.08 + hopOffset, 2.38);
    } else {
      // Trails happily behind/beside Boss at ground level!
      const behindX = this.playerPos.x - Math.sin(this.playerYaw) * 1.05 + Math.cos(this.playerYaw) * 0.95;
      const behindZ = this.playerPos.z - Math.cos(this.playerYaw) * 1.05 - Math.sin(this.playerYaw) * 0.95;
      const distM = Math.hypot(
        behindX - this.mochi.group.position.x,
        behindZ - this.mochi.group.position.z
      );
      const bounce = distM > 0.25 ? Math.abs(Math.sin(elapsed * 13)) * 0.18 : 0;
      mochiTarget = new THREE.Vector3(behindX, 0.05 + bounce + hopOffset, behindZ);
    }
    this.mochi.group.position.lerp(mochiTarget, Math.min(1, dt * 5.2));
    const mochiLookX = this.whisperingToMochi
      ? this.playerPos.x
      : this.focusNpcId
      ? this.actors[this.focusNpcId].group.getWorldPosition(new THREE.Vector3()).x
      : this.playerPos.x;
    const mochiLookZ = this.whisperingToMochi
      ? this.playerPos.z
      : this.focusNpcId
      ? this.actors[this.focusNpcId].group.getWorldPosition(new THREE.Vector3()).z
      : this.playerPos.z;
    this.mochi.group.rotation.y = this.shortestAngleLerp(
      this.mochi.group.rotation.y,
      Math.atan2(
        mochiLookX - this.mochi.group.position.x,
        mochiLookZ - this.mochi.group.position.z
      ),
      dt * 6
    );
    if (this.mochi.emojiSprite.visible && nowMs > this.mochi.emojiHideAt) {
      this.mochi.emojiSprite.visible = false;
    }

    // 3. Cozy Third-Person Oblique Camera Framing (Trio framing in dialogue, smooth follow when exploring!)
    let desiredCamPos: THREE.Vector3;
    let desiredLook: THREE.Vector3;
    if (this.focusNpcId) {
      const npcWorld = new THREE.Vector3();
      this.actors[this.focusNpcId].group.getWorldPosition(npcWorld);
      const mid = this.playerPos.clone().add(npcWorld).multiplyScalar(0.5);
      // Offset slightly downward in look target so characters sit cleanly ABOVE the bottom dialogue bar!
      desiredLook = new THREE.Vector3(mid.x, 0.65, mid.z);
      if (this.focusNpcId === 'customer') {
        desiredCamPos = new THREE.Vector3(mid.x - 3.6, 4.3, mid.z + 4.8);
      } else if (this.focusNpcId === 'ben') {
        desiredCamPos = new THREE.Vector3(mid.x + 1.8, 4.1, mid.z + 5.6);
      } else {
        desiredCamPos = new THREE.Vector3(mid.x + 2.4, 4.2, mid.z + 5.2);
      }
    } else {
      const offset = new THREE.Vector3(0, 7.6, 8.8);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.cameraOrbitYaw);
      desiredCamPos = this.playerPos.clone().add(offset);
      desiredLook = new THREE.Vector3(this.playerPos.x, 0.9, this.playerPos.z);
    }

    this.camPos.lerp(desiredCamPos, Math.min(1, dt * 4.8));
    this.camLook.lerp(desiredLook, Math.min(1, dt * 5.2));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // 4. Strolling Leo in Square
    const leo = this.actors.leo;
    const leoWorld = new THREE.Vector3();
    leo.group.getWorldPosition(leoWorld);
    const distToLeo = Math.hypot(
      this.playerPos.x - leoWorld.x,
      this.playerPos.z - leoWorld.z
    );
    let leoWalking = false;
    if (this.unlockedAreas.has('square') && distToLeo > 3.8 && this.focusNpcId !== 'leo') {
      this.leoAngle += dt * 0.34;
      leo.group.position.set(Math.cos(this.leoAngle) * 2.55, 0.05, 2.0 + Math.sin(this.leoAngle) * 2.55);
      leo.group.rotation.y = -this.leoAngle;
      this.leoGreetedRecently = false;
      leoWalking = true;
    } else if (this.unlockedAreas.has('square')) {
      leo.group.rotation.y = this.shortestAngleLerp(
        leo.group.rotation.y,
        Math.atan2(this.playerPos.x - leo.group.position.x, this.playerPos.z - leo.group.position.z),
        dt * 6
      );
      if (!this.leoGreetedRecently && this.focusNpcId !== 'leo') {
        this.leoGreetedRecently = true;
        this.triggerActorReaction('leo', 'wave', 'happy');
      }
    }

    // 5. Proximity detection across ALL 7 village NPCs!
    let nearby: NearbyTarget = null;
    let bestDist = 4.6;
    for (const id of ['customer', 'ben', 'rose', 'leo', 'emma', 'mia', 'gus'] as VillageNpcId[]) {
      if (id === 'rose' && !this.unlockedAreas.has('farm')) continue;
      if ((id === 'leo' || id === 'emma') && !this.unlockedAreas.has('square')) continue;
      if (id === 'mia' && !this.unlockedAreas.has('bakery')) continue;
      if (id === 'gus' && !this.unlockedAreas.has('pier')) continue;
      const wp = new THREE.Vector3();
      this.actors[id].group.getWorldPosition(wp);
      const d = Math.hypot(this.playerPos.x - wp.x, this.playerPos.z - wp.z);
      const maxD = id === 'ben' || id === 'customer' ? 5.0 : 4.4;
      if (d < maxD && d < bestDist) {
        bestDist = d;
        nearby = { kind: 'npc', npcId: id };
      }
    }
    if (!nearby && curZone === 'farm' && this.unlockedAreas.has('farm')) {
      nearby = { kind: 'farm' };
    }
    const key = nearby ? (nearby.kind === 'npc' ? `npc:${nearby.npcId}` : nearby.kind) : 'none';
    if (key !== this.lastNearbyKey) {
      this.lastNearbyKey = key;
      this.callbacks.onNearbyChange(nearby);
    }

    // 6. Sky sunset, lamps, customer walk-in/out, clouds & particles
    (this.scene.background as THREE.Color).lerp(this.targetSkyColor, dt * 1.8);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.lerp(this.targetSkyColor, dt * 1.8);
    }
    this.sunLight.color.lerp(this.targetSunColor, dt * 1.8);
    for (const mat of this.pendantBulbMats) {
      mat.emissiveIntensity += (this.targetLampEmissive - mat.emissiveIntensity) * dt * 2.5;
    }

    const cust = this.actors.customer;
    let custWalking = false;
    if (this.customerWalkPhase === 'walking_out') {
      this.customerWalkProgress += dt;
      if (this.customerWalkProgress > 0.65) {
        const walkT = Math.min(1, (this.customerWalkProgress - 0.65) / 1.3);
        cust.group.position.x = 0.35 - walkT * 5.2;
        cust.group.rotation.y = this.shortestAngleLerp(cust.group.rotation.y, -Math.PI / 2, dt * 8);
        custWalking = true;
      }
    } else if (this.customerWalkPhase === 'walking_in') {
      this.customerWalkProgress += dt;
      const walkT = Math.min(1, this.customerWalkProgress / 1.35);
      cust.group.position.x = -4.6 + walkT * 4.95;
      custWalking = true;
      if (walkT >= 1) {
        this.customerWalkPhase = 'standing';
        cust.group.position.set(0.35, 0.06, 2.05);
        cust.group.rotation.y = Math.PI;
        this.triggerActorReaction('customer', 'wave', 'happy');
        custWalking = false;
      } else {
        cust.group.rotation.y = Math.PI / 2;
      }
    }

    if (this.tutorialTarget && this.tutorialBeacon.visible) {
      const pos = new THREE.Vector3();
      if (this.tutorialTarget === 'farm') pos.set(-9.5, 2.75, 2.0);
      else {
        this.actors[this.tutorialTarget].group.getWorldPosition(pos);
        pos.y += 2.9;
      }
      this.tutorialBeacon.position.set(pos.x, pos.y + Math.sin(elapsed * 4.5) * 0.22, pos.z);
      this.tutorialBeacon.rotation.y = elapsed * 2.5;
    }

    for (const cloud of this.clouds) {
      cloud.position.x += dt * 0.45;
      if (cloud.position.x > 36) cloud.position.x = -36;
    }
    for (const pv of this.plotVisuals) {
      if (pv.beacon.visible) {
        pv.beacon.rotation.y = elapsed * 2.2;
        pv.beacon.position.y = 1.55 + Math.sin(elapsed * 4 + pv.plotId) * 0.14;
      }
    }

    // Gentle bobbing sailboat + animated shimmering lake ripples + breathing shoreline foam!
    if (this.lakeWaterTex) {
      this.lakeWaterTex.offset.x = (elapsed * 0.045) % 1;
      this.lakeWaterTex.offset.y = Math.sin(elapsed * 0.35) * 0.06;
    }
    if (this.lakeFoamRing) {
      const fScale = 1 + Math.sin(elapsed * 1.9) * 0.012;
      this.lakeFoamRing.scale.set(fScale, fScale, 1);
    }
    if (this.patioGuestActor) {
      this.animateChibiActor(this.patioGuestActor, nowMs, elapsed + 1.2, false);
    }

    // Living fluttering butterflies around flowers & café patio
    for (const bf of this.butterflies) {
      const a = elapsed * 0.85 + bf.phase;
      const nx = bf.baseX + Math.cos(a) * bf.radius;
      const nz = bf.baseZ + Math.sin(a * 1.3) * bf.radius;
      const ny = 1.05 + Math.sin(elapsed * 3.2 + bf.phase) * 0.35;
      bf.group.rotation.y = Math.atan2(nx - bf.group.position.x, nz - bf.group.position.z);
      bf.group.position.set(nx, ny, nz);
      const flap = Math.sin(elapsed * 18 + bf.phase) * 0.72;
      bf.leftWing.rotation.z = flap;
      bf.rightWing.rotation.z = -flap;
    }

    // Live sparkling water droplets arcing from Fountain Square!
    if (nowMs - this.lastFountainSplashAt > 260) {
      this.lastFountainSplashAt = nowMs;
      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.9 })
      );
      drop.position.set(0, 1.48, 2.0);
      this.scene.add(drop);
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.55 + Math.random() * 0.45;
      this.particles.push({
        mesh: drop,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.1 + Math.random() * 0.5, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.62,
      });
    }
    this.boatGroup.position.y = 0.08 + Math.sin(elapsed * 2.0) * 0.09;
    this.boatGroup.rotation.z = Math.sin(elapsed * 1.6) * 0.06;
    for (const tid of ['lost_glasses', 'compass_charm'] as WorldTreasureId[]) {
      const tMesh = this.treasureMeshes[tid];
      if (tMesh && tMesh.visible) {
        tMesh.rotation.y = elapsed * 2.0;
      }
    }

    this.animateChibiActor(this.actors.customer, nowMs, elapsed, custWalking);
    this.animateChibiActor(this.actors.ben, nowMs, elapsed, false);
    this.animateChibiActor(this.actors.rose, nowMs, elapsed, false);
    this.animateChibiActor(this.actors.leo, nowMs, elapsed, leoWalking);
    this.animateChibiActor(this.actors.emma, nowMs, elapsed, false);
    this.animateChibiActor(this.actors.mia, nowMs, elapsed, false);
    this.animateChibiActor(this.actors.gus, nowMs, elapsed, false);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      if (p.isSteam) {
        p.mesh.position.addScaledVector(p.vel, dt);
        const s = 1 + (p.life / p.maxLife) * 1.4;
        p.mesh.scale.set(s, s, s);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - p.life / p.maxLife);
      } else {
        p.vel.y -= 6.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - p.life / p.maxLife;
      }
    }

    this.renderer.render(this.scene, this.camera);

    // Project 3D head positions to 2D screen coordinates for floating game speech bubbles!
    if (this.focusNpcId && this.callbacks.onDialogueAnchorsUpdate && nowMs - this.lastAnchorEmitAt > 65) {
      this.lastAnchorEmitAt = nowMs;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const project = (worldPos: THREE.Vector3): AnchorPoint2D => {
        const v = worldPos.clone().project(this.camera);
        return {
          x: ((v.x + 1) / 2) * w,
          y: ((-v.y + 1) / 2) * h,
          visible: v.z < 1 && v.z > -1,
        };
      };

      const pHead = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.85, this.playerPos.z);
      const nHead = new THREE.Vector3();
      this.actors[this.focusNpcId].group.getWorldPosition(nHead);
      nHead.y += 1.85;
      const mHead = this.mochi.group.position.clone();
      mHead.y += 1.15;

      this.callbacks.onDialogueAnchorsUpdate({
        player: project(pHead),
        npc: project(nHead),
        mochi: project(mHead),
      });
    }
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
