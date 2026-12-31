// 《动物森友会 / 洛克王国》风格 Q 版二头身软萌角色 + 圆滚滚胖橘猫 Mochi 3D 构建器
import * as THREE from 'three';
import { NpcActionType } from '../types';

export type ChibiHairStyle = 'beret' | 'buns' | 'fluffy' | 'straw_hat' | 'bob';

export interface ChibiCharacterSpec {
  id: string;
  shirtHex: number;
  hairHex: number;
  skinHex: number;
  hairStyle: ChibiHairStyle;
  hatColor?: number;
  apronHex?: number;
  scarfHex?: number;
  hasBeard?: boolean;
  diamondHex?: number;
  isPlayer?: boolean;
}

export interface ChibiActor {
  id: string;
  group: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  eyesGroup: THREE.Group;
  mouthMesh: THREE.Mesh;
  shirtMat: THREE.MeshLambertMaterial;
  hairMat: THREE.MeshLambertMaterial;
  skinMat: THREE.MeshLambertMaterial;
  emojiSprite: THREE.Sprite;
  emojiHideAt: number;
  diamond?: THREE.Mesh;
  heldCupGroup: THREE.Group;
  action: NpcActionType;
  actionUntil: number;
  isSpeaking: boolean;
  baseY: number;
  blinkOffset: number;
}

export interface ChubbyMochiRig {
  group: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  eyesGroup: THREE.Group;
  emojiSprite: THREE.Sprite;
  emojiHideAt: number;
}

export function makeMoodBubbleTexture(
  emoji: string,
  ringColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  ctx.beginPath();
  ctx.arc(80, 74, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.font = '66px system-ui, Apple Color Emoji, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 80, 78);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 创建软萌 Q 版二头身角色（圆润脑袋 + 星星眼 + 眨眼 + 粉腮红 + 走路摆腿） */
export function createChibiCharacter(spec: ChibiCharacterSpec): ChibiActor {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshLambertMaterial({ color: spec.skinHex });
  const shirtMat = new THREE.MeshLambertMaterial({ color: spec.shirtHex });
  const hairMat = new THREE.MeshLambertMaterial({ color: spec.hairHex });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const shoeMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const eyeMat = new THREE.MeshLambertMaterial({ color: 0x1e1b4b });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xfda4af,
    transparent: true,
    opacity: 0.72,
  });

  // 1. 萌系小短腿（可摆动行走）
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.16, 0.44, 0);
  const legGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.34, 10);
  const shoeGeo = new THREE.SphereGeometry(0.12, 10, 8);

  const lLeg = new THREE.Mesh(legGeo, pantsMat);
  lLeg.position.y = -0.16;
  const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
  lShoe.scale.set(1.0, 0.7, 1.3);
  lShoe.position.set(0, -0.35, 0.04);
  leftLegPivot.add(lLeg, lShoe);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.16, 0.44, 0);
  const rLeg = new THREE.Mesh(legGeo, pantsMat);
  rLeg.position.y = -0.16;
  const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
  rShoe.scale.set(1.0, 0.7, 1.3);
  rShoe.position.set(0, -0.35, 0.04);
  rightLegPivot.add(rLeg, rShoe);
  group.add(leftLegPivot, rightLegPivot);

  // 2. 圆润小巧身躯（动森梨形软糯胶囊感）
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.36, 0.62, 14),
    shirtMat
  );
  torso.position.y = 0.74;
  torso.castShadow = true;
  group.add(torso);

  if (spec.apronHex !== undefined) {
    const apronMat = new THREE.MeshLambertMaterial({ color: spec.apronHex });
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.295, 0.375, 0.54, 14, 1, false, -0.9, 1.8),
      apronMat
    );
    apron.position.set(0, 0.7, 0.01);
    group.add(apron);

    // 围裙前小口袋
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.05),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
    );
    pocket.position.set(0, 0.66, 0.35);
    group.add(pocket);
  }

  if (spec.scarfHex !== undefined) {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.075, 8, 16),
      new THREE.MeshLambertMaterial({ color: spec.scarfHex })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.03;
    group.add(scarf);
  }

  // 3. 圆润小手臂
  const armGeo = new THREE.CapsuleGeometry(0.095, 0.28, 6, 10);
  const handGeo = new THREE.SphereGeometry(0.1, 10, 8);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.36, 0.96, 0);
  const lArm = new THREE.Mesh(armGeo, shirtMat);
  lArm.position.y = -0.18;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.y = -0.35;
  leftArmPivot.add(lArm, lHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.36, 0.96, 0);
  const rArm = new THREE.Mesh(armGeo, shirtMat);
  rArm.position.y = -0.18;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.y = -0.35;
  const heldCupGroup = new THREE.Group();
  heldCupGroup.position.set(0, -0.36, 0.24);
  rightArmPivot.add(rArm, rHand, heldCupGroup);
  group.add(leftArmPivot, rightArmPivot);

  // 4. Q 版大圆头（二头身萌感核心！）
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.06, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 16), skinMat);
  head.scale.set(1.04, 0.96, 0.98);
  head.position.y = 0.36;
  head.castShadow = true;
  headPivot.add(head);

  // 会眨眼的星星大眼 + 白色高光点
  const eyesGroup = new THREE.Group();
  eyesGroup.position.set(0, 0.38, 0.37);
  for (const sx of [-0.15, 0.15]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), eyeMat);
    eye.scale.set(0.95, 1.15, 0.55);
    eye.position.set(sx, 0, 0);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), shineMat);
    shine.position.set(sx + 0.022, 0.026, 0.032);
    eyesGroup.add(eye, shine);
  }
  headPivot.add(eyesGroup);

  // 粉嫩小腮红（可爱度 +300%！）
  for (const sx of [-0.24, 0.24]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), blushMat);
    cheek.scale.set(1.25, 0.7, 0.35);
    cheek.position.set(sx, 0.28, 0.35);
    headPivot.add(cheek);
  }

  // 微笑小嘴（说话时自然张合）
  const mouthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0xe11d48 })
  );
  mouthMesh.scale.set(1.2, 0.45, 0.4);
  mouthMesh.position.set(0, 0.21, 0.39);
  headPivot.add(mouthMesh);

  // Ben 大叔专属慈祥大胡子
  if (spec.hasBeard) {
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
    );
    beard.scale.set(1.3, 0.7, 0.7);
    beard.position.set(0, 0.16, 0.26);
    headPivot.add(beard);
  }

  // 立体蓬松发型 & 帽子（刘海位置调高，完整露出亮晶晶的星星眼！）
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.445, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
    hairMat
  );
  hairCap.position.set(0, 0.42, -0.03);
  hairCap.rotation.x = -0.04;
  headPivot.add(hairCap);

  if (spec.hairStyle === 'buns') {
    for (const sx of [-0.36, 0.36]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), hairMat);
      bun.position.set(sx, 0.64, -0.04);
      headPivot.add(bun);
    }
  } else if (spec.hairStyle === 'fluffy') {
    for (const [fx, fy, fz] of [[-0.18, 0.74, 0.12], [0.02, 0.78, 0.16], [0.2, 0.73, 0.1]]) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), hairMat);
      tuft.position.set(fx, fy, fz);
      headPivot.add(tuft);
    }
  } else if (spec.hairStyle === 'beret') {
    const beretMat = new THREE.MeshLambertMaterial({
      color: spec.hatColor ?? 0x92400e,
    });
    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 10), beretMat);
    beret.scale.set(1.18, 0.42, 1.15);
    beret.position.set(0.06, 0.76, -0.02);
    beret.rotation.z = -0.14;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6), beretMat);
    stem.position.set(0.08, 0.92, -0.02);
    headPivot.add(beret, stem);
  }

  if (spec.hairStyle === 'straw_hat' || spec.hatColor !== undefined && spec.hairStyle !== 'beret') {
    const hatMat = new THREE.MeshLambertMaterial({
      color: spec.hatColor ?? 0xfde047,
    });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.06, 18), hatMat);
    brim.position.y = 0.7;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.39, 0.24, 16), hatMat);
    crown.position.y = 0.84;
    const ribbon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.395, 0.4, 0.07, 16),
      new THREE.MeshLambertMaterial({ color: 0xdc2626 })
    );
    ribbon.position.y = 0.75;
    headPivot.add(brim, crown, ribbon);
  }

  group.add(headPivot);

  // NPC 头顶指示小菱形（主角不加）
  let diamond: THREE.Mesh | undefined;
  if (!spec.isPlayer) {
    diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({
        color: spec.diamondHex ?? 0xfacc15,
        emissive: spec.diamondHex ?? 0xf59e0b,
        emissiveIntensity: 0.45,
      })
    );
    diamond.position.set(0, 2.25, 0);
    group.add(diamond);
  }

  const emojiSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ transparent: true, depthTest: false })
  );
  emojiSprite.scale.set(0.75, 0.75, 1);
  emojiSprite.position.set(0, 2.58, 0);
  emojiSprite.visible = false;
  group.add(emojiSprite);

  return {
    id: spec.id,
    group,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    eyesGroup,
    mouthMesh,
    shirtMat,
    hairMat,
    skinMat,
    emojiSprite,
    emojiHideAt: 0,
    diamond,
    heldCupGroup,
    action: 'idle',
    actionUntil: 0,
    isSpeaking: false,
    baseY: 0,
    blinkOffset: Math.random() * 5,
  };
}

/** 创建《洛克王国》跟宠级圆滚滚胖橘猫「Mochi」（星星眼 + 粉内耳 + 粉腮红 + 绿色小围裙领结） */
export function createChubbyMochiCat(): ChubbyMochiRig {
  const group = new THREE.Group();
  const orangeMat = new THREE.MeshLambertMaterial({ color: 0xfb923c });
  const stripeMat = new THREE.MeshLambertMaterial({ color: 0xea580c });
  const creamMat = new THREE.MeshLambertMaterial({ color: 0xfff7ed });
  const pinkMat = new THREE.MeshLambertMaterial({ color: 0xfda4af });
  const apronMat = new THREE.MeshLambertMaterial({ color: 0x10b981 });
  const eyeMat = new THREE.MeshLambertMaterial({ color: 0x1e1b4b });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // 圆滚滚胖橘身体
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), orangeMat);
  body.scale.set(1.05, 0.92, 1.18);
  body.position.set(0, 0.3, 0);
  body.castShadow = true;

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), creamMat);
  belly.scale.set(0.95, 0.85, 0.85);
  belly.position.set(0, 0.27, 0.16);

  // 小奶爪（4 只圆白爪）
  const pawGeo = new THREE.SphereGeometry(0.085, 10, 8);
  for (const [px, pz] of [[-0.16, 0.2], [0.16, 0.2], [-0.17, -0.18], [0.17, -0.18]]) {
    const paw = new THREE.Mesh(pawGeo, creamMat);
    paw.scale.set(1, 0.72, 1.15);
    paw.position.set(px, 0.06, pz);
    group.add(paw);
  }

  // 绿色咖啡师小领结 + 迷你围裙
  const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), apronMat);
  bowCenter.position.set(0, 0.38, 0.34);
  const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.11, 4), apronMat);
  bowL.rotation.z = -Math.PI / 2;
  bowL.position.set(-0.075, 0.38, 0.34);
  const bowR = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.11, 4), apronMat);
  bowR.rotation.z = Math.PI / 2;
  bowR.position.set(0.075, 0.38, 0.34);
  const miniApron = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.19, 0.04), apronMat);
  miniApron.position.set(0, 0.22, 0.34);
  group.add(body, belly, bowCenter, bowL, bowR, miniApron);

  // 圆圆猫头（可歪头卖萌！）
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.14);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 16), orangeMat);
  head.scale.set(1.12, 0.94, 0.98);
  head.position.y = 0.16;
  head.castShadow = true;
  headPivot.add(head);

  // 额头三道萌橘猫纹
  for (const sx of [-0.07, 0, 0.07]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.09, 0.04), stripeMat);
    stripe.position.set(sx, 0.36, 0.23);
    headPivot.add(stripe);
  }

  // 尖尖猫耳 + 粉色内耳
  for (const sx of [-0.18, 0.18]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.21, 5), orangeMat);
    ear.position.set(sx, 0.42, 0.02);
    ear.rotation.z = sx < 0 ? 0.24 : -0.24;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.13, 5), pinkMat);
    inner.position.set(sx, 0.41, 0.06);
    inner.rotation.z = sx < 0 ? 0.24 : -0.24;
    headPivot.add(ear, inner);
  }

  // 星星大猫眼（会眨眼）
  const eyesGroup = new THREE.Group();
  eyesGroup.position.set(0, 0.18, 0.27);
  for (const sx of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), eyeMat);
    eye.scale.set(0.95, 1.12, 0.55);
    eye.position.set(sx, 0, 0);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), shineMat);
    shine.position.set(sx + 0.018, 0.022, 0.028);
    eyesGroup.add(eye, shine);
  }
  headPivot.add(eyesGroup);

  // 小粉鼻 + 粉腮红
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), pinkMat);
  nose.position.set(0, 0.11, 0.3);
  headPivot.add(nose);
  for (const sx of [-0.19, 0.19]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), pinkMat);
    cheek.scale.set(1.2, 0.65, 0.35);
    cheek.position.set(sx, 0.1, 0.25);
    headPivot.add(cheek);
  }
  group.add(headPivot);

  // 蓬松摇摆圆尾巴
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.32, -0.32);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.32, 6, 10), orangeMat);
  tail.position.set(0, 0.18, -0.06);
  tail.rotation.x = -0.45;
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), creamMat);
  tailTip.position.set(0, 0.36, -0.15);
  tailPivot.add(tail, tailTip);
  group.add(tailPivot);

  // 头顶可爱气泡（爱心 / 悄悄话灯泡）
  const emojiSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ transparent: true, depthTest: false })
  );
  emojiSprite.scale.set(0.68, 0.68, 1);
  emojiSprite.position.set(0, 1.38, 0);
  emojiSprite.visible = false;
  group.add(emojiSprite);

  return {
    group,
    headPivot,
    tailPivot,
    eyesGroup,
    emojiSprite,
    emojiHideAt: 0,
  };
}
