/**
 * MemoryAtlasStage —— 3D「活体脑」场景（three.js / WebGL）。
 *
 * 唯一的挂载方是语音板块的脑球（voice/components/VoiceMemoryBrainLayer：
 * 相位 / 音频脉冲通道）。记忆中枢的「旧星图」2026-11-29 随记忆体系从零重建
 * 退役，中枢改用神经网络视图；旧星图的记忆节点层（大光点 / 关系线 / 选中环 /
 * 悬浮提示）、atlasTypes / atlasConfig 与近两千行页面样式已于 2026-12-06 审计
 * FE3-01 清掉——本文件现在只有脑壳本身。
 *
 * 中间不是贴图、不是 2D 剪影，也不是 Canvas 伪 3D：它加载的是 NIH 3D
 * 「Detailed Human Brain Model」的 18,511 顶点真实脑网格（CC BY 4.0），
 * 用 GPU 渲染成「发光脑壳 + 脑回线框 + 顶点粒子」三层，任何角度旋转都是
 * 同一个 3D 脑，左右半球按 x<0 / x>0 分色。可拖拽旋转、滚轮缩放。
 *
 * 性能：26,265 三角面 + 43k 棱 + 18.5k 粒子全部走 GPU；DPR 上限 1.5，
 * 页面不可见时停画。3D 依赖只在挂载方懒加载。
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { resolveThemeColor } from "../../../utils/theme";
import { decodeBrainMesh } from "./brainMeshDecoder";

interface VoiceVisuals {
  pointMat: THREE.PointsMaterial;
  wireMat: THREE.LineBasicMaterial;
  fiberMat: THREE.LineBasicMaterial;
  haloGold: THREE.SpriteMaterial;
  haloViolet: THREE.SpriteMaterial;
  beam: THREE.SpriteMaterial;
  pulseGold: THREE.Sprite;
  pulseViolet: THREE.Sprite;
}

interface SceneState {
  renderer: THREE.WebGLRenderer | null;
  scene: THREE.Scene | null;
  camera: THREE.PerspectiveCamera | null;
  brainGroup: THREE.Group | null;
  platformGroup: THREE.Group | null;
  orbitGroup: THREE.Group | null;
  points: THREE.Points | null;
  paused: boolean;
  autoRotate: boolean;
  showRings: boolean;
  showDust: boolean;
  visible: boolean;
  dragging: boolean;
  lastX: number;
  lastY: number;
  voiceVisuals: VoiceVisuals | null;
}

const GOLD_HEX = "var(--gaea-chart-3)";
const VIOLET_HEX = "var(--gaea-chart-5)";

function makeGlowTexture(size = 64): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  const ink = resolveThemeColor("var(--gaea-ink-primary)");
  grad.addColorStop(0, ink);
  grad.addColorStop(0.16, `color-mix(in srgb, ${ink} 90%, transparent)`);
  grad.addColorStop(0.4, `color-mix(in srgb, ${ink} 35%, transparent)`);
  grad.addColorStop(0.72, `color-mix(in srgb, ${ink} 8%, transparent)`);
  grad.addColorStop(1, "transparent");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRadialTexture(rgb: string, alpha = 0.5): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  const [r, gValue, b, a] = rgb.split(",").map((part) => Number.parseFloat(part));
  const alphaScale = Number.isFinite(a) ? a : 1;
  grad.addColorStop(0, `rgba(${r},${gValue},${b},${alpha * alphaScale})`);
  grad.addColorStop(0.35, `rgba(${r},${gValue},${b},${alpha * alphaScale * 0.42})`);
  grad.addColorStop(0.7, `rgba(${r},${gValue},${b},${alpha * alphaScale * 0.12})`);
  grad.addColorStop(1, `rgba(${r},${gValue},${b},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBeamTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const horiz = g.createLinearGradient(0, 0, w, 0);
  const ink = resolveThemeColor("var(--gaea-ink-primary)");
  const accent = resolveThemeColor("var(--gaea-accent)");
  horiz.addColorStop(0, accent);
  horiz.addColorStop(0.4, accent);
  horiz.addColorStop(0.5, ink);
  horiz.addColorStop(0.6, accent);
  horiz.addColorStop(1, accent);
  g.fillStyle = horiz;
  g.fillRect(0, 0, w, h);
  const vert = g.createLinearGradient(0, 0, 0, h);
  vert.addColorStop(0, "transparent");
  vert.addColorStop(0.18, ink);
  vert.addColorStop(0.82, ink);
  vert.addColorStop(1, "transparent");
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = vert;
  g.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface MemoryAtlasStageProps {
  paused?: boolean;
  autoRotate?: boolean;
  showRings?: boolean;
  showDust?: boolean;
  voicePhase?: "idle" | "listening" | "thinking" | "speaking" | "interrupted" | "error";
  voiceConnected?: boolean;
  voiceLevelRef?: { current: number };
  voicePlayLevelRef?: { current: number };
  onReady?: () => void;
}

export function MemoryAtlasStage(p: MemoryAtlasStageProps) {
  const {
    paused = false,
    autoRotate = true,
    showRings = true,
    showDust = true,
    voicePhase,
    voiceConnected = false,
    voiceLevelRef,
    voicePlayLevelRef,
    onReady,
  } = p;

  const wrapRef = useRef<HTMLDivElement>(null);
  const voiceInputRef = useRef({
    phase: voicePhase,
    connected: voiceConnected,
    levelRef: voiceLevelRef,
    playLevelRef: voicePlayLevelRef,
  });
  voiceInputRef.current = {
    phase: voicePhase,
    connected: voiceConnected,
    levelRef: voiceLevelRef,
    playLevelRef: voicePlayLevelRef,
  };
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const stateRef = useRef<SceneState>({
    renderer: null,
    scene: null,
    camera: null,
    brainGroup: null,
    platformGroup: null,
    orbitGroup: null,
    points: null,
    paused,
    autoRotate,
    showRings,
    showDust,
    visible: true,
    dragging: false,
    lastX: 0,
    lastY: 0,
    voiceVisuals: null,
  });

  // 开关同步
  useEffect(() => {
    const s = stateRef.current;
    s.paused = paused;
    s.autoRotate = autoRotate;
    s.showRings = showRings;
    s.showDust = showDust;
    if (s.orbitGroup) s.orbitGroup.visible = showRings;
    if (s.points) s.points.visible = showDust;
  }, [paused, autoRotate, showRings, showDust]);

  // 场景构建（只做一次）
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const s = stateRef.current;

    const renderer = (() => {
      try {
        return new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
      } catch {
        // jsdom / 无 WebGL 环境：退化为空舞台，页面其余部分照常可用。
        return null;
      }
    })();
    if (!renderer) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "atlas-canvas";
    wrap.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 30);
    const voiceMode = Boolean(voiceInputRef.current.phase);
    const baseCameraZ = voiceMode ? 2.82 : 3.9;
    camera.position.set(0, 0.28, baseCameraZ);
    camera.lookAt(0, 0.02, 0);
    s.renderer = renderer;
    s.scene = scene;
    s.camera = camera;

    const resize = () => {
      const w = Math.max(1, wrap.clientWidth);
      const h = Math.max(1, wrap.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(wrap);
    window.addEventListener("resize", resize);
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver((entries) => {
          s.visible = entries.some((e) => e.isIntersecting);
        }, { threshold: 0.01 })
      : null;
    io?.observe(wrap);

    // 数据与几何
    const mesh = decodeBrainMesh();
    const V = mesh.pos.length / 3;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(mesh.pos, 3));
    geo.setIndex(new THREE.BufferAttribute(mesh.tri, 1));
    geo.computeVertexNormals();
    const vColors = new Float32Array(V * 3);
    const gold = new THREE.Color(resolveThemeColor(GOLD_HEX));
    const violet = new THREE.Color(resolveThemeColor(VIOLET_HEX));
    for (let i = 0; i < V; i++) {
      const c = (mesh.pos[i * 3] < 0 ? gold : violet).clone();
      c.multiplyScalar(0.5 + mesh.shade[i] * 0.72);
      vColors[i * 3] = c.r;
      vColors[i * 3 + 1] = c.g;
      vColors[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(vColors, 3));

    const surfaceMat = new THREE.ShaderMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec3 color;
        varying vec3 vColor;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vColor = color;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.1);
          float diff = 0.55 + 0.45 * max(dot(normalize(vNormal), normalize(vec3(0.3, 0.5, 0.82))), 0.0);
          vec3 col = vColor * diff * (0.55 + 1.5 * fres);
          gl_FragColor = vec4(col, 0.09 + 0.58 * fres);
        }
      `,
    });
    const surface = new THREE.Mesh(geo, surfaceMat);

    // 唯一棱 → 线框（脑回结构）
    const edgeKeys = new Set<number>();
    const eA: number[] = [];
    const eB: number[] = [];
    for (let t = 0; t < mesh.tri.length; t += 3) {
      const a = mesh.tri[t], b = mesh.tri[t + 1], c = mesh.tri[t + 2];
      for (const [u, v] of [[a, b], [b, c], [c, a]] as const) {
        const key = u < v ? u * V + v : v * V + u;
        if (edgeKeys.has(key)) continue;
        edgeKeys.add(key);
        eA.push(u);
        eB.push(v);
      }
    }
    const wirePos = new Float32Array(eA.length * 6);
    const wireCol = new Float32Array(eA.length * 6);
    for (let i = 0; i < eA.length; i++) {
      const a = eA[i], b = eB[i];
      wirePos[i * 6] = mesh.pos[a * 3];
      wirePos[i * 6 + 1] = mesh.pos[a * 3 + 1];
      wirePos[i * 6 + 2] = mesh.pos[a * 3 + 2];
      wirePos[i * 6 + 3] = mesh.pos[b * 3];
      wirePos[i * 6 + 4] = mesh.pos[b * 3 + 1];
      wirePos[i * 6 + 5] = mesh.pos[b * 3 + 2];
      const c = (mesh.pos[a * 3] + mesh.pos[b * 3]) / 2 < 0 ? gold : violet;
      for (let k = 0; k < 2; k++) {
        wireCol[i * 6 + k * 3] = c.r * 0.55;
        wireCol[i * 6 + k * 3 + 1] = c.g * 0.55;
        wireCol[i * 6 + k * 3 + 2] = c.b * 0.55;
      }
    }
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute("position", new THREE.BufferAttribute(wirePos, 3));
    wireGeo.setAttribute("color", new THREE.BufferAttribute(wireCol, 3));
    const wireMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wire = new THREE.LineSegments(wireGeo, wireMat);

    // 脑回纤维（沿网格边的随机游走）
    const fiberSegs: number[] = [];
    const fiberColors: number[] = [];
    for (const path of mesh.fibers) {
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i], b = path[i + 1];
        fiberSegs.push(mesh.pos[a * 3], mesh.pos[a * 3 + 1], mesh.pos[a * 3 + 2]);
        fiberSegs.push(mesh.pos[b * 3], mesh.pos[b * 3 + 1], mesh.pos[b * 3 + 2]);
        const c = (mesh.pos[a * 3] + mesh.pos[b * 3]) / 2 < 0 ? gold : violet;
        fiberColors.push(c.r * 0.7, c.g * 0.7, c.b * 0.7);
        fiberColors.push(c.r * 0.7, c.g * 0.7, c.b * 0.7);
      }
    }
    const fiberGeo = new THREE.BufferGeometry();
    fiberGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(fiberSegs), 3));
    fiberGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(fiberColors), 3));
    const fiberMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fibers = new THREE.LineSegments(fiberGeo, fiberMat);

    // 顶点粒子
    const glowTex = makeGlowTexture();
    const pointMat = new THREE.PointsMaterial({
      size: 0.012,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      alphaTest: 0.01,
    });
    const points = new THREE.Points(geo, pointMat);
    s.points = points;

    const brainGroup = new THREE.Group();
    if (voiceMode) brainGroup.scale.setScalar(1.14);
    brainGroup.add(surface, wire, fibers, points);
    scene.add(brainGroup);
    s.brainGroup = brainGroup;

    // 背景星点
    const starPos = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 9;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 5.5;
      starPos[i * 3 + 2] = -Math.random() * 5 - 0.5;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      size: 0.012, map: glowTex, color: 0x9cc8ff, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    scene.add(stars);

    // 双色光晕
    const haloGold = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeRadialTexture("255,180,90", 0.42), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffb45c,
    }));
    haloGold.scale.set(2.4, 2.4, 1);
    haloGold.position.set(-0.45, 0.08, -0.45);
    const haloViolet = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeRadialTexture("180,110,255", 0.45), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, color: 0xb46bff,
    }));
    haloViolet.scale.set(2.4, 2.4, 1);
    haloViolet.position.set(0.45, 0.08, -0.45);
    scene.add(haloGold, haloViolet);

    const pulseTexture = makeRadialTexture("255,255,255", 0.7);
    const pulseGold = new THREE.Sprite(new THREE.SpriteMaterial({
      map: pulseTexture,
      color: 0xffb454,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    }));
    pulseGold.position.set(-0.46, 0.06, 0.3);
    pulseGold.scale.set(1.1, 1.1, 1);
    pulseGold.renderOrder = 9;
    scene.add(pulseGold);

    const pulseViolet = new THREE.Sprite(new THREE.SpriteMaterial({
      map: pulseTexture,
      color: 0xb86dff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    }));
    pulseViolet.position.set(0.46, 0.06, 0.3);
    pulseViolet.scale.set(1.1, 1.1, 1);
    pulseViolet.renderOrder = 9;
    scene.add(pulseViolet);

    // 平台
    const platformGroup = new THREE.Group();
    platformGroup.position.y = -1.05;
    const ringDefs = [
      [0.36, 0.55], [0.5, 0.42], [0.66, 0.3], [0.84, 0.2], [1.04, 0.12], [1.2, 0.07],
    ] as const;
    for (const [radius, opacity] of ringDefs) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 128; i++) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius * 0.3));
      }
      const rg = new THREE.BufferGeometry().setFromPoints(pts);
      const rm = new THREE.LineBasicMaterial({
        color: 0x6ee7ff, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      platformGroup.add(new THREE.LineLoop(rg, rm));
    }
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({
        map: makeRadialTexture("110,225,255", 0.4), transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.002;
    platformGroup.add(disc);
    scene.add(platformGroup);
    platformGroup.visible = !voiceMode;
    s.platformGroup = platformGroup;

    const beam = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeBeamTexture(), transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, color: 0xbdf3ff, opacity: 0.6,
    }));
    beam.scale.set(0.42, 1.75, 1);
    beam.position.set(0, -0.38, -0.1);
    scene.add(beam);

    // 轨道环
    const orbitGroup = new THREE.Group();
    const orbitDefs = [
      [1.24, 0.46, 0.18, 0.2],
      [1.48, -0.4, -0.22, 0.12],
      [1.7, 0.62, 0.1, 0.07],
    ] as const;
    for (const [radius, rx, rz, opacity] of orbitDefs) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
      }
      const og = new THREE.BufferGeometry().setFromPoints(pts);
      const om = new THREE.LineBasicMaterial({
        color: 0xffcf88, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const ring = new THREE.LineLoop(og, om);
      ring.rotation.x = rx;
      ring.rotation.z = rz;
      ring.position.y = 0.08;
      orbitGroup.add(ring);
    }
    scene.add(orbitGroup);
    s.orbitGroup = orbitGroup;

    s.voiceVisuals = {
      pointMat,
      wireMat,
      fiberMat,
      haloGold: haloGold.material,
      haloViolet: haloViolet.material,
      beam: beam.material,
      pulseGold,
      pulseViolet,
    };
    const ownedTextures = [
      pulseTexture,
      haloGold.material.map,
      haloViolet.material.map,
      disc.material.map,
      beam.material.map,
    ].filter((texture): texture is THREE.Texture => Boolean(texture));
    onReadyRef.current?.();

    // ── 交互：拖拽旋转 / 滚轮缩放（光标形态由 .atlas-canvas / :active 两条规则给）──
    const canvas = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      s.dragging = true;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!s.dragging) return;
      const dx = e.clientX - s.lastX;
      const dy = e.clientY - s.lastY;
      if (s.brainGroup) {
        s.brainGroup.rotation.y += dx * 0.006;
        s.brainGroup.rotation.x = Math.max(-0.55, Math.min(0.55, s.brainGroup.rotation.x + dy * 0.004));
      }
      s.lastX = e.clientX;
      s.lastY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!s.dragging) return;
      s.dragging = false;
      try { canvas.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camera.position.z = Math.max(2.65, Math.min(5.6, camera.position.z + e.deltaY * 0.0016));
      camera.lookAt(0, 0.02, 0);
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    // ── 渲染循环 ──────────────────────────────────────────
    let raf = 0;
    let last = performance.now();
    const render = () => {
      raf = requestAnimationFrame(render);
      const now = performance.now();
      const dt = Math.min(50, now - last);
      last = now;
      if (!s.visible) return;

      if (!s.paused) {
        if (s.autoRotate && !s.dragging && s.brainGroup) s.brainGroup.rotation.y += dt * 0.00008;
        if (s.platformGroup) s.platformGroup.rotation.y += dt * 0.00003;
        if (s.orbitGroup) s.orbitGroup.rotation.y += dt * 0.00002;
      }
      if (s.voiceVisuals) {
        const voice = voiceInputRef.current;
        const visuals = s.voiceVisuals;
        if (!voice.phase) {
          visuals.pulseGold.material.opacity = 0;
          visuals.pulseViolet.material.opacity = 0;
        } else {
          const micLevel = Math.max(0, Math.min(1, voice.levelRef?.current ?? 0));
          const playLevel = Math.max(0, Math.min(1, voice.playLevelRef?.current ?? 0));
          const perceptual = (value: number) => Math.pow(
            Math.max(0, Math.min(1, (value - 0.012) / 0.27)),
            0.58,
          );
          const micEnergy = perceptual(micLevel);
          const playEnergy = perceptual(playLevel);
          const live = voice.phase === "speaking" ? Math.max(micEnergy, playEnergy) : micEnergy;
          const connected = voice.connected ? 1 : 0.58;
          const thoughtWave = 0.5 + 0.5 * Math.sin(now * 0.0026);
          const leftEnergy = voice.phase === "listening"
            ? 0.14 + live * 0.86
            : voice.phase === "thinking"
              ? 0.16 + thoughtWave * 0.64
              : voice.phase === "error" || voice.phase === "interrupted"
                ? 0.18
                : 0.045;
          const rightEnergy = voice.phase === "speaking"
            ? 0.14 + live * 0.86
            : voice.phase === "thinking"
              ? 0.16 + (1 - thoughtWave) * 0.64
              : voice.phase === "error" || voice.phase === "interrupted"
                ? 0.18
                : 0.045;
          const peakEnergy = Math.max(leftEnergy, rightEnergy);
          const breathe = 1 + Math.sin(now * 0.0042) * 0.035;

          visuals.pulseGold.material.opacity = connected * leftEnergy * 0.64;
          visuals.pulseViolet.material.opacity = connected * rightEnergy * 0.64;
          visuals.pulseGold.scale.set(
            1.1 * breathe * (1 + leftEnergy * 0.28),
            1.1 * breathe * (1 + leftEnergy * 0.22),
            1,
          );
          visuals.pulseViolet.scale.set(
            1.1 * breathe * (1 + rightEnergy * 0.28),
            1.1 * breathe * (1 + rightEnergy * 0.22),
            1,
          );
          visuals.haloGold.opacity = 0.34 + leftEnergy * 0.28;
          visuals.haloViolet.opacity = 0.36 + rightEnergy * 0.3;
          visuals.pointMat.opacity = Math.min(1, 0.86 + peakEnergy * 0.16);
          visuals.wireMat.opacity = 0.13 + peakEnergy * 0.1;
          visuals.fiberMat.opacity = 0.09 + peakEnergy * 0.13;
          visuals.beam.opacity = 0.42 + peakEnergy * 0.34;
        }
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
      glowTex.dispose();
      for (const texture of ownedTextures) texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      s.renderer = null;
      s.scene = null;
      s.camera = null;
      s.brainGroup = null;
      s.platformGroup = null;
      s.orbitGroup = null;
      s.points = null;
      s.voiceVisuals = null;
    };
  }, []);

  return <div className="atlas-stage" ref={wrapRef} aria-hidden="true" />;
}
