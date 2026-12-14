import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SantaAudioEngine } from './audioEngine';
import {
  createElfCutoutTexture,
  createGiftBoxTexture,
  createGlowSpriteTexture,
  createPresentCubeTexture,
  createSantaCutoutTexture,
  createWoodTableTexture,
  createWorkshopBackdropTexture,
  createWorkshopCardboardTexture,
  TOY_PRESETS,
} from './santaTextures';

export interface WorkshopSnapshot {
  playing: boolean;
  soundOn: boolean;
  recording: boolean;
  packedCount: number;
  totalCount: number;
  progress: number;
  contextLost: boolean;
  unsupportedRecording: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer)) {
        return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

export class SantaWorkshopEngine {
  public static readonly WIDTH = 1920;
  public static readonly HEIGHT = 1080;
  private static readonly VIEW_W = 1440;
  private static readonly N = 18;
  private static readonly INTRO_DUR = 3.0;
  private static readonly CYCLE_DUR = 2.6;
  private static readonly FINALE_DUR = 7.0;
  private static readonly FLIGHT_DUR = 0.9;
  private static readonly TOTAL_DUR =
    SantaWorkshopEngine.INTRO_DUR +
    SantaWorkshopEngine.N * SantaWorkshopEngine.CYCLE_DUR +
    SantaWorkshopEngine.FINALE_DUR;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly audio: SantaAudioEngine;
  private readonly isSoftwareGl: boolean;
  private readonly onStateChange: (snap: WorkshopSnapshot) => void;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  private stick!: THREE.Group;
  private santaMesh!: THREE.Mesh;
  private elfMeshes: THREE.Mesh[] = [];
  private balls: THREE.Group[] = [];
  private fairyBulbs: Array<{
    mat: THREE.MeshStandardMaterial;
    halo: THREE.Sprite;
    haloMat: THREE.SpriteMaterial;
    phase: number;
    baseScale: number;
  }> = [];
  private arenaLights: Array<{
    light: THREE.PointLight;
    baseIntensity: number;
    phase: number;
  }> = [];
  private tgtPositions: THREE.Vector3[] = [];
  private launchStart = new THREE.Vector3();
  private velocities: THREE.Vector3[] = [];
  private activePresets = TOY_PRESETS.slice();
  private capLocalPoint = new THREE.Vector3(0, 1.95, -5.2);

  private rafId: number | null = null;
  private timerId: number | null = null;
  private disposed = false;
  private contextLost = false;

  private playing = true;
  private recording = false;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];

  private elapsed = 0;
  private lastTickMs = performance.now();
  private lastNotifiedCount = -1;
  private lastNotifiedProgressBucket = -1;

  private readonly words = [
    'Ho ho ho!',
    'Obrigado!',
    'Lindo!',
    'Feliz Natal!',
    'Mais um!',
    'Oba!',
  ];

  private readonly handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.emitSnapshot();
  };

  private readonly handleContextRestored = () => {
    this.contextLost = false;
    this.emitSnapshot();
  };

  constructor(
    canvas: HTMLCanvasElement,
    onStateChange: (snap: WorkshopSnapshot) => void,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Falha ao inicializar contexto 2D do compositor.');
    }
    this.ctx = ctx;
    this.onStateChange = onStateChange;
    this.audio = new SantaAudioEngine();
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(
      SantaWorkshopEngine.VIEW_W,
      SantaWorkshopEngine.HEIGHT,
      false,
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLost,
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090f22');
    this.scene.fog = new THREE.FogExp2(0x090f22, 0.0022);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.25;
    roomEnv.dispose();

    this.camera = new THREE.PerspectiveCamera(
      44,
      SantaWorkshopEngine.VIEW_W / SantaWorkshopEngine.HEIGHT,
      1,
      400,
    );
    this.camera.position.set(0, 46, 80);

    this.buildWorkshopScene();
    this.emitSnapshot();
    this.scheduleNextFrame();
  }

  private track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildWorkshopScene(): void {
    const N = SantaWorkshopEngine.N;
    const TF = SantaWorkshopEngine.FLIGHT_DUR;
    const G = new THREE.Vector3(0, -60, 0);

    let s = 7;
    const order = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const j = s % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }

    let seed = 3;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };

    const anisotropy = Math.min(
      4,
      this.renderer.capabilities.getMaxAnisotropy() || 1,
    );

    // Nocturnal moonlight + warm workshop key + twinkling arena pisca-pisca lights
    const hemi = new THREE.HemisphereLight(0x4f72b8, 0x0f1628, 0.45);
    this.scene.add(hemi);

    const moonLight = new THREE.DirectionalLight(0xa5c4ff, 0.55);
    moonLight.position.set(-30, 72, 46);
    moonLight.castShadow = !this.isSoftwareGl;
    moonLight.shadow.mapSize.set(2048, 2048);
    Object.assign(moonLight.shadow.camera, {
      left: -70,
      right: 70,
      top: 70,
      bottom: -70,
      near: 1,
      far: 200,
    });
    moonLight.shadow.bias = -0.0004;
    this.scene.add(moonLight);

    const rimLight = new THREE.DirectionalLight(0x7aa2f7, 0.28);
    rimLight.position.set(32, 40, -35);
    this.scene.add(rimLight);

    // Warm golden workshop lantern over Santa & gift tray
    const warmCenter = new THREE.PointLight(0xffd28a, 34, 95, 1.15);
    warmCenter.position.set(0, 31, -6);
    this.scene.add(warmCenter);

    // 4 colored twinkling PointLights around the arena walls
    const arenaLightSpecs: Array<[number, number, number, number, number]> = [
      [-23, 21, -21, 0xff4d4d, 22],
      [23, 21, -21, 0x22c55e, 22],
      [-24, 20, 14, 0xfacc15, 22],
      [24, 20, 14, 0x38bdf8, 22],
    ];
    this.arenaLights = arenaLightSpecs.map(([lx, ly, lz, hex, base], idx) => {
      const pt = new THREE.PointLight(hex, base, 75, 1.15);
      pt.position.set(lx, ly, lz);
      this.scene.add(pt);
      return { light: pt, baseIntensity: base, phase: idx * 1.55 };
    });

    const makeStdMat = (
      color: THREE.ColorRepresentation,
      roughness = 0.82,
      metalness = 0.04,
    ) =>
      this.track(
        new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          side: THREE.DoubleSide,
        }),
      );

    const addMesh = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      parent?: THREE.Object3D,
    ) => {
      this.track(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = !this.isSoftwareGl;
      (parent || this.scene).add(mesh);
      return mesh;
    };

    // Wooden workshop table
    const woodTex = this.track(createWoodTableTexture(rnd, anisotropy));
    const tableMat = this.track(
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72 }),
    );
    const table = addMesh(
      new THREE.PlaneGeometry(400, 400),
      tableMat,
      0,
      -0.01,
      0,
    );
    table.rotation.x = -Math.PI / 2;
    table.castShadow = false;

    // Diorama workshop crate
    const cardTex = this.track(createWorkshopCardboardTexture(anisotropy));
    const cardMat = this.track(
      new THREE.MeshStandardMaterial({
        map: cardTex,
        roughness: 0.92,
        side: THREE.DoubleSide,
      }),
    );
    addMesh(new THREE.BoxGeometry(54, 0.6, 50), cardMat, 0, 0.3, 0);
    addMesh(new THREE.BoxGeometry(54, 26, 0.6), cardMat, 0, 13, -25);
    addMesh(new THREE.BoxGeometry(0.6, 24, 50), cardMat, -27, 12, 0);
    addMesh(new THREE.BoxGeometry(0.6, 24, 50), cardMat, 27, 12, 0);

    // Festive red & green craft trim strips on side rims
    const redTrimMat = makeStdMat('#b91c1c', 0.65);
    const greenTrimMat = makeStdMat('#15803d', 0.65);
    addMesh(new THREE.BoxGeometry(54.4, 1.2, 0.9), redTrimMat, 0, 26.2, -25);
    addMesh(new THREE.BoxGeometry(0.9, 1.2, 50.4), greenTrimMat, -27, 24.2, 0);
    addMesh(new THREE.BoxGeometry(0.9, 1.2, 50.4), greenTrimMat, 27, 24.2, 0);

    // Cozy holiday backdrop inside diorama
    const wallTex = this.track(createWorkshopBackdropTexture(anisotropy));
    const wallMat = this.track(
      new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88 }),
    );
    const wall = addMesh(
      new THREE.PlaneGeometry(46, 22),
      wallMat,
      0,
      15,
      -24.6,
    );
    wall.castShadow = false;

    // Santa Claus paper-cutout craft figure at the back
    const santaTex = this.track(createSantaCutoutTexture(anisotropy));
    const santaMat = this.track(
      new THREE.MeshStandardMaterial({
        map: santaTex,
        transparent: true,
        alphaTest: 0.45,
        roughness: 0.78,
        side: THREE.DoubleSide,
      }),
    );
    const santaGeo = this.track(new THREE.PlaneGeometry(25, 31));
    this.santaMesh = new THREE.Mesh(santaGeo, santaMat);
    this.santaMesh.position.set(0, 30, -24.2);
    this.santaMesh.castShadow = !this.isSoftwareGl;
    this.scene.add(this.santaMesh);

    // 4 Helper Elves ("Duendes") around the workshop packing gifts
    const elfPositions: Array<[number, number, number, 0 | 1 | 2 | 3]> = [
      [-21, 8, 0.22, 0],
      [-11, 2, -0.14, 1],
      [11, 2, 0.14, 2],
      [21, 8, -0.22, 3],
    ];
    this.elfMeshes = elfPositions.map(([ex, ez, ry, variant]) => {
      const elfTex = this.track(createElfCutoutTexture(variant, anisotropy));
      const elfMat = this.track(
        new THREE.MeshStandardMaterial({
          map: elfTex,
          transparent: true,
          alphaTest: 0.48,
          roughness: 0.8,
          side: THREE.DoubleSide,
        }),
      );
      const elfGeo = new THREE.PlaneGeometry(9.2, 10.8);
      elfGeo.translate(0, 5.4, 0);
      const m = addMesh(elfGeo, elfMat, ex, 0.6, ez);
      m.rotation.y = ry;
      return m;
    });

    // Mini 3D wrapped gift boxes & paper rolls beside the elves (toy-packing stations)
    const boxPalette: Array<[string, string, number, number, number]> = [
      ['#dc2626', '#facc15', -17.5, 1.85, 11.8],
      ['#16a34a', '#ef4444', -8.0, 1.65, 5.6],
      ['#2563eb', '#fde047', 8.0, 1.65, 5.6],
      ['#f59e0b', '#dc2626', 17.5, 1.85, 11.8],
    ];
    for (const [col, rib, bx, by, bz] of boxPalette) {
      const tex = this.track(createGiftBoxTexture(col, rib, anisotropy));
      const mat = this.track(
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }),
      );
      const box = addMesh(new THREE.BoxGeometry(2.8, 2.4, 2.8), mat, bx, by, bz);
      box.rotation.y = (rnd() - 0.5) * 0.7;
    }

    // Wrapping paper rolls on the floor near two elves
    const rollMat1 = makeStdMat('#ef4444', 0.55);
    const rollMat2 = makeStdMat('#22c55e', 0.55);
    const r1 = addMesh(
      new THREE.CylinderGeometry(0.55, 0.55, 4.2, 14),
      rollMat1,
      -21.5,
      1.2,
      13.2,
    );
    r1.rotation.set(Math.PI / 2, 0.4, 0);
    const r2 = addMesh(
      new THREE.CylinderGeometry(0.55, 0.55, 4.2, 14),
      rollMat2,
      21.5,
      1.2,
      13.2,
    );
    r2.rotation.set(Math.PI / 2, -0.45, 0);

    // Festive confetti/wrapping-paper shreds on diorama floor (InstancedMesh)
    {
      const count = 1100;
      const shredGeo = this.track(new THREE.CylinderGeometry(0.11, 0.11, 1, 5));
      const shredMat = this.track(
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
      );
      const inst = new THREE.InstancedMesh(shredGeo, shredMat, count);
      const dummy = new THREE.Object3D();
      const palette = ['#dc2626', '#16a34a', '#facc15', '#f8fafc', '#fb923c'];
      const col = new THREE.Color();
      dummy.rotation.order = 'YXZ';

      let placed = 0;
      for (let i = 0; placed < count && i < 5500; i++) {
        const len = 3.6 + rnd() * 4.5;
        const yaw = rnd() * Math.PI;
        const hx = (len / 2) * Math.abs(Math.cos(yaw));
        const hz = (len / 2) * Math.abs(Math.sin(yaw));
        let x =
          rnd() < 0.45
            ? (rnd() < 0.5 ? -1 : 1) * (17 + rnd() * 9)
            : (rnd() * 2 - 1) * 26;
        let z = (rnd() * 2 - 1) * 24;
        x = Math.max(-26.3 + hx, Math.min(26.3 - hx, x));
        z = Math.max(-24.3 + hz, Math.min(24.3 - hz, z));

        // Keep catapult lane and gift station boxes clear
        if (Math.abs(x) < 4.4 && z > 6.5 && z < 21.5) continue;

        dummy.position.set(x, 0.68 + rnd() * 0.45, z);
        dummy.rotation.set(0, yaw, Math.PI / 2 + (rnd() - 0.5) * 0.3);
        dummy.scale.set(1, len, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
        col.set(palette[Math.floor(rnd() * palette.length)]);
        inst.setColorAt(placed, col);
        placed++;
      }
      inst.count = placed;
      inst.castShadow = !this.isSoftwareGl;
      inst.receiveShadow = !this.isSoftwareGl;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.scene.add(inst);
    }

    // Tilted 3x6 Sleigh Gift Packing Tray
    const tray = new THREE.Group();
    tray.position.set(0, 13, -11);
    tray.rotation.x = 0.38;
    this.scene.add(tray);

    addMesh(
      new THREE.BoxGeometry(32, 0.5, 16.6),
      makeStdMat('#b91c1c', 0.65),
      0,
      0,
      0,
      tray,
    );
    // Gold sleigh rim accent
    addMesh(
      new THREE.BoxGeometry(32.5, 0.35, 0.5),
      makeStdMat('#f59e0b', 0.4, 0.35),
      0,
      0.3,
      8.3,
      tray,
    );
    addMesh(
      new THREE.BoxGeometry(32.5, 0.35, 0.5),
      makeStdMat('#f59e0b', 0.4, 0.35),
      0,
      0.3,
      -8.3,
      tray,
    );

    const cellGeo = this.track(
      new THREE.CylinderGeometry(2.9, 2.4, 1.4, 4, 1, true),
    );
    const cellMat = makeStdMat('#15803d', 0.72);
    const diskGeo = this.track(new THREE.PlaneGeometry(3.4, 3.4));
    const diskMat = makeStdMat('#0f5a2b', 0.8);

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        const x = (c - 2.5) * 5.2;
        const z = (r - 1) * 5.2;
        const cell = addMesh(cellGeo, cellMat, x, 0.85, z, tray);
        cell.rotation.y = Math.PI / 4;
        const d = addMesh(diskGeo, diskMat, x, 0.28, z, tray);
        d.rotation.x = -Math.PI / 2;
      }
    }
    tray.updateMatrixWorld(true);

    this.tgtPositions = order.map((k) => {
      const r = Math.floor(k / 6);
      const c = k % 6;
      return tray.localToWorld(
        new THREE.Vector3((c - 2.5) * 5.2, 2.0, (r - 1) * 5.2),
      );
    });

    // Craft Catapult (clothespin + popsicle stick + red holiday bottlecap)
    addMesh(
      new THREE.BoxGeometry(2.4, 2.6, 9),
      makeStdMat('#c99b52', 0.82),
      0,
      1.9,
      14,
    );
    addMesh(
      new THREE.BoxGeometry(2.4, 0.5, 9),
      makeStdMat('#8a6a2c', 0.85),
      0,
      0.85,
      14,
    );
    const springCyl = addMesh(
      new THREE.CylinderGeometry(0.5, 0.5, 2.8, 12),
      makeStdMat('#9ca3af', 0.35, 0.75),
      0,
      2.4,
      14,
    );
    springCyl.rotation.z = Math.PI / 2;

    this.stick = new THREE.Group();
    this.stick.position.set(0, 3.4, 14);
    this.scene.add(this.stick);

    addMesh(
      new THREE.BoxGeometry(1.7, 0.3, 12.5),
      makeStdMat('#e6c88f', 0.78),
      0,
      0,
      0,
      this.stick,
    );
    addMesh(
      new THREE.CylinderGeometry(2.85, 2.55, 0.95, 28, 1, true),
      makeStdMat('#dc2626', 0.42),
      0,
      0.62,
      -5.2,
      this.stick,
    );
    const capBottom = addMesh(
      new THREE.CircleGeometry(2.55, 28),
      makeStdMat('#b91c1c', 0.45),
      0,
      0.2,
      -5.2,
      this.stick,
    );
    capBottom.rotation.x = -Math.PI / 2;

    // Shuffle toy presets deterministically
    const presets = TOY_PRESETS.slice();
    for (let i = presets.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [presets[i], presets[j]] = [presets[j], presets[i]];
    }
    this.activePresets = presets;

    // 18 Wrapped Square Present Boxes with 3D Satin Bows
    const boxGeo = this.track(new THREE.BoxGeometry(3.2, 3.2, 3.2));
    const bowLoopGeo = this.track(new THREE.TorusGeometry(0.55, 0.16, 10, 18));
    const bowKnotGeo = this.track(new THREE.SphereGeometry(0.28, 12, 10));

    this.balls = presets.map((preset, idx) => {
      const tex = this.track(
        createPresentCubeTexture(preset, idx, anisotropy),
      );
      const mat = this.track(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.36,
          metalness: 0.06,
        }),
      );
      const ribMat = makeStdMat(preset.ribbon, 0.35, 0.15);

      const giftGroup = new THREE.Group();
      giftGroup.position.set(0, -50, 0);
      this.scene.add(giftGroup);

      addMesh(boxGeo, mat, 0, 0, 0, giftGroup);

      const loopL = addMesh(bowLoopGeo, ribMat, -0.45, 1.85, 0, giftGroup);
      loopL.rotation.set(0.25, 0, 0.45);
      const loopR = addMesh(bowLoopGeo, ribMat, 0.45, 1.85, 0, giftGroup);
      loopR.rotation.set(0.25, 0, -0.45);
      addMesh(bowKnotGeo, ribMat, 0, 1.75, 0, giftGroup);

      return giftGroup;
    });

    // Spare gift boxes and wrapped toy balls on the wooden workshop table
    const spareBalls: Array<[number, number, number, string, string]> = [
      [-36, 2.2, 16, '#dc2626', '#facc15'],
      [-33, 1.9, 24, '#16a34a', '#ffffff'],
      [38, 2.1, 21, '#2563eb', '#fde047'],
    ];
    for (const [x, y, z, col, rib] of spareBalls) {
      const bTex = this.track(createGiftBoxTexture(col, rib, anisotropy));
      const bMat = this.track(
        new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.5 }),
      );
      const box = addMesh(new THREE.BoxGeometry(4.2, 4.2, 4.2), bMat, x, y, z);
      box.rotation.y = (rnd() - 0.5) * 0.8;
    }

    // 3D Pisca-Pisca (Twinkling Fairy Light Garlands) around the arena walls & tray
    {
      const glowTex = this.track(createGlowSpriteTexture());
      const wireMat = makeStdMat('#143322', 0.85);
      const bulbGeo = this.track(new THREE.SphereGeometry(0.46, 10, 8));
      const bulbPalette = [
        '#ff3b30',
        '#facc15',
        '#22c55e',
        '#38bdf8',
        '#fb923c',
      ];

      const addFairyGarland = (
        anchors: THREE.Vector3[],
        sagDepth: number,
        bulbsPerSpan: number,
        baseScale: number,
      ) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i < anchors.length - 1; i++) {
          const a = anchors[i];
          const b = anchors[i + 1];
          const mid = a.clone().lerp(b, 0.5);
          mid.y -= sagDepth;
          pts.push(a.clone(), mid);
        }
        pts.push(anchors[anchors.length - 1].clone());

        const curve = new THREE.CatmullRomCurve3(pts);
        const wireGeo = this.track(new THREE.TubeGeometry(curve, 64, 0.11, 5, false));
        const wire = new THREE.Mesh(wireGeo, wireMat);
        this.scene.add(wire);

        const totalBulbs = (anchors.length - 1) * bulbsPerSpan;
        for (let b = 0; b <= totalBulbs; b++) {
          const u = b / totalBulbs;
          const pos = curve.getPoint(u);
          const hex = bulbPalette[(b + this.fairyBulbs.length) % bulbPalette.length];
          const bulbMat = this.track(
            new THREE.MeshStandardMaterial({
              color: hex,
              emissive: hex,
              emissiveIntensity: 1.6,
              roughness: 0.2,
            }),
          );
          const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
          bulbMesh.position.copy(pos);
          bulbMesh.position.y -= 0.28;
          this.scene.add(bulbMesh);

          const haloMat = this.track(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: hex,
              transparent: true,
              opacity: 0.75,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          const halo = new THREE.Sprite(haloMat);
          halo.position.copy(bulbMesh.position);
          halo.scale.set(baseScale, baseScale, 1);
          this.scene.add(halo);

          this.fairyBulbs.push({
            mat: bulbMat,
            halo,
            haloMat,
            phase: this.fairyBulbs.length * 0.72,
            baseScale,
          });
        }
      };

      // Back wall garland above Santa's workshop backdrop
      addFairyGarland(
        [
          new THREE.Vector3(-26.3, 25.4, -24.1),
          new THREE.Vector3(-13.2, 25.4, -24.1),
          new THREE.Vector3(0, 25.4, -24.1),
          new THREE.Vector3(13.2, 25.4, -24.1),
          new THREE.Vector3(26.3, 25.4, -24.1),
        ],
        2.5,
        4,
        3.4,
      );

      // Left arena wall garland
      addFairyGarland(
        [
          new THREE.Vector3(-26.3, 23.6, -24),
          new THREE.Vector3(-26.3, 23.6, -8),
          new THREE.Vector3(-26.3, 23.6, 8),
          new THREE.Vector3(-26.3, 23.6, 24),
        ],
        2.6,
        4,
        3.2,
      );

      // Right arena wall garland
      addFairyGarland(
        [
          new THREE.Vector3(26.3, 23.6, -24),
          new THREE.Vector3(26.3, 23.6, -8),
          new THREE.Vector3(26.3, 23.6, 8),
          new THREE.Vector3(26.3, 23.6, 24),
        ],
        2.6,
        4,
        3.2,
      );

      // Festive mini fairy lights along the front rim of the sleigh tray
      const trayFrontLeft = tray.localToWorld(new THREE.Vector3(-15.5, 0.5, 8.5));
      const trayFrontMid = tray.localToWorld(new THREE.Vector3(0, 0.5, 8.5));
      const trayFrontRight = tray.localToWorld(new THREE.Vector3(15.5, 0.5, 8.5));
      addFairyGarland([trayFrontLeft, trayFrontMid, trayFrontRight], 0.45, 5, 2.3);
    }

    // Precompute ballistic launch velocities
    this.stick.rotation.x = 0.5;
    this.stick.updateMatrixWorld(true);
    this.launchStart.copy(
      this.stick.localToWorld(this.capLocalPoint.clone()),
    );
    this.stick.rotation.x = 0;

    this.velocities = this.tgtPositions.map((tgt) =>
      tgt
        .clone()
        .sub(this.launchStart)
        .sub(G.clone().multiplyScalar(0.5 * TF * TF))
        .multiplyScalar(1 / TF),
    );
  }

  private renderFrame(t: number): void {
    const W = SantaWorkshopEngine.WIDTH;
    const H = SantaWorkshopEngine.HEIGHT;
    const VW = SantaWorkshopEngine.VIEW_W;
    const N = SantaWorkshopEngine.N;
    const T0 = SantaWorkshopEngine.INTRO_DUR;
    const T = SantaWorkshopEngine.CYCLE_DUR;
    const G = new THREE.Vector3(0, -60, 0);

    let n = 0;
    let p = -1;
    if (t >= T0) {
      const q = (t - T0) / T;
      n = Math.min(N, Math.floor(q));
      p = q >= N ? -1 : (t - T0) % T;
    }

    const done = t >= T0 + N * T;
    const landed = p >= 2.2 ? n + 1 : n;
    const cnt = done ? N : Math.min(N, landed);

    // Catapult arm animation
    let armAngle = 0;
    if (p >= 0) {
      if (p < 0.5) {
        armAngle = 0;
      } else if (p < 1.2) {
        const u = (p - 0.5) / 0.7;
        armAngle = -0.12 * u * u * (3 - 2 * u);
      } else if (p < 1.3) {
        const u = (p - 1.2) / 0.1;
        armAngle = -0.12 + 0.62 * u;
      } else {
        const d = p - 1.3;
        armAngle = 0.5 * Math.exp(-d * 7) * Math.cos(d * 30);
      }
    }
    this.stick.rotation.x = armAngle;
    this.stick.updateMatrixWorld(true);
    const cupWorld = this.stick.localToWorld(this.capLocalPoint.clone());

    // Update 18 wrapped square toy presents
    for (let i = 0; i < N; i++) {
      const present = this.balls[i];

      if (i < n || done) {
        present.position.copy(this.tgtPositions[i]);
        present.rotation.set(0.38, 0, 0);
      } else if (i === n && p >= 0) {
        if (p < 0.5) {
          present.position.copy(cupWorld);
          const q = 1 - p / 0.5;
          present.position.y += q * q * 24;
          present.rotation.set(0.15, (i % 4) * 0.2, 0);
        } else if (p < 1.3) {
          present.position.copy(cupWorld);
          present.rotation.set(armAngle, 0, 0);
        } else if (p < 2.2) {
          const u = p - 1.3;
          const frac = u / SantaWorkshopEngine.FLIGHT_DUR;
          present.position
            .copy(this.launchStart)
            .addScaledVector(this.velocities[i], u)
            .addScaledVector(G, 0.5 * u * u);
          present.rotation.set(
            0.38 + frac * Math.PI * 2,
            frac * Math.PI * 2,
            0,
          );
        } else {
          const q = (p - 2.2) / 0.4;
          const clamped = Math.min(q, 1);
          present.position.copy(this.tgtPositions[i]);
          present.position.y +=
            Math.abs(Math.sin(clamped * Math.PI * 1.5)) * 2.5 * (1 - clamped);
          present.rotation.set(0.38, 0, 0);
        }
      } else {
        present.position.set(0, -50, 0);
      }
    }

    // Santa & helper elves celebrate
    let jump = 0;
    let glad = false;
    if (cnt > 0) {
      const lt = done
        ? t - (T0 + N * T)
        : t - T0 - (cnt - 1) * T - 2.2;
      if (lt >= 0 && lt < 0.6) {
        jump = Math.abs(Math.sin((lt / 0.6) * Math.PI * 2)) * 4;
        glad = true;
      }
    }
    if (done) {
      jump = Math.abs(Math.sin((t - T0 - N * T) * 5)) * 3.5;
      glad = true;
    }

    this.elfMeshes.forEach((elf, idx) => {
      elf.rotation.z = glad
        ? Math.sin(t * 14 + idx * 0.6) * 0.22
        : Math.sin(t * 2.4 + idx) * 0.05;
      elf.position.y = 0.6 + (glad ? jump * 0.55 : Math.abs(Math.sin(t * 3 + idx)) * 0.25);
    });

    this.santaMesh.position.y = 30 + jump;
    this.santaMesh.rotation.z = glad ? Math.sin(t * 14) * 0.055 : 0;

    // Animate twinkling pisca-pisca bulbs & arena PointLights
    const twinkleSpeed = glad ? 9.5 : 4.2;
    for (let i = 0; i < this.fairyBulbs.length; i++) {
      const b = this.fairyBulbs[i];
      const wave = 0.5 + 0.5 * Math.sin(t * twinkleSpeed - b.phase);
      const shimmer = 0.5 + 0.5 * Math.cos(t * 6.8 + b.phase * 2.1);
      const glow = 0.25 + 0.75 * (0.65 * wave + 0.35 * shimmer);
      b.mat.emissiveIntensity = 0.35 + glow * 2.4;
      b.haloMat.opacity = 0.18 + glow * 0.76;
      const sc = b.baseScale * (0.72 + glow * 0.58);
      b.halo.scale.set(sc, sc, 1);
    }
    for (let i = 0; i < this.arenaLights.length; i++) {
      const al = this.arenaLights[i];
      const pulse = 0.68 + 0.48 * Math.sin(t * (glad ? 7.5 : 3.2) + al.phase);
      al.light.intensity = al.baseIntensity * pulse;
    }

    this.camera.position.x = Math.sin(t * 0.35) * 3;
    this.camera.lookAt(0, 19, 0);

    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    // 2D Compositor (1920x1080)
    const g = this.ctx;
    const ell = (
      x: number,
      y: number,
      rx: number,
      ry: number,
      col: string,
      rot = 0,
    ) => {
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      g.fill();
    };
    const rr = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
      col: string,
    ) => {
      g.fillStyle = col;
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fill();
    };
    const txt = (
      text: string,
      x: number,
      y: number,
      sz: number,
      col: string,
      align: CanvasTextAlign = 'center',
    ) => {
      g.font = `700 ${sz}px Fredoka,"Trebuchet MS",sans-serif`;
      g.textAlign = align;
      g.fillStyle = col;
      g.fillText(text, x, y);
    };

    g.fillStyle = '#090f22';
    g.fillRect(0, 0, W, H);
    if (!this.contextLost) {
      g.drawImage(this.renderer.domElement, 0, 0, VW, H);
    }

    // Santa cheerful speech bubble
    if (glad && !done && cnt > 0) {
      const projected = new THREE.Vector3(0, 40, -24).project(this.camera);
      const bx = (projected.x * 0.5 + 0.5) * VW;
      const by = (-projected.y * 0.5 + 0.5) * H;
      rr(bx + 130, by - 32, 270, 78, 39, '#ffffff');
      g.strokeStyle = '#d62828';
      g.lineWidth = 4;
      g.stroke();
      txt(
        this.words[(cnt - 1) % this.words.length],
        bx + 265,
        by + 24,
        40,
        '#c8232c',
      );
    }

    // Finale banner + falling holiday confetti
    if (done) {
      rr(VW / 2 - 360, 28, 720, 92, 46, '#ffffff');
      g.strokeStyle = '#15803d';
      g.lineWidth = 5;
      g.stroke();
      txt('PARABÉNS! Trenó carregado!', VW / 2, 91, 44, '#15803d');

      const ct = t - (T0 + N * T);
      const confPalette = [
        '#dc2626',
        '#facc15',
        '#16a34a',
        '#ffffff',
        '#38bdf8',
      ];
      for (let i = 0; i < 60; i++) {
        ell(
          (i * 137) % VW,
          (i * 83 + ct * 260) % H,
          10,
          5.5,
          confPalette[i % confPalette.length],
          ct * 3 + i,
        );
      }
    }

    // Intro title banner
    if (t < T0) {
      rr(VW / 2 - 470, 128, 940, 162, 42, 'rgba(255,255,255,0.95)');
      g.strokeStyle = '#d62828';
      g.lineWidth = 5;
      g.stroke();
      txt('O Papai Noel precisa embalar os presentes!', VW / 2, 200, 44, '#c8232c');
      txt('Vamos ajudar os duendes?', VW / 2, 260, 42, '#15803d');
    }

    // Floating landing count number
    if (p >= 2.2 && p < 2.6 && n < N) {
      const slotPos = this.tgtPositions[n].clone().project(this.camera);
      const px = (slotPos.x * 0.5 + 0.5) * VW;
      const py = (-slotPos.y * 0.5 + 0.5) * H - 52 - (p - 2.2) * 80;
      g.save();
      g.font = '700 74px Fredoka,"Trebuchet MS",sans-serif';
      g.textAlign = 'center';
      g.lineWidth = 10;
      g.strokeStyle = 'rgba(25, 25, 25, 0.55)';
      g.strokeText(String(n + 1), px, py);
      g.fillStyle = '#ffffff';
      g.fillText(String(n + 1), px, py);
      g.restore();
    }

    // Right Dashboard Panel (420x1000)
    rr(1460, 40, 420, 1000, 36, '#ffffff');
    rr(1480, 60, 380, 124, 28, '#d62828');
    txt('PRESENTES', 1670, 114, 38, '#ffffff');
    txt('DO NOEL', 1670, 162, 46, '#fde047');

    txt(`${cnt}/${N}`, 1670, 344, 138, '#c8232c');

    // 3x6 Gift Box Slot Grid
    for (let i = 0; i < N; i++) {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const cx = 1510 + col * 64;
      const cy = 468 + row * 86;
      const bw = 52;
      const bh = 58;
      const packed = i < cnt;
      const preset = this.activePresets[i];

      rr(
        cx - bw / 2,
        cy - bh / 2,
        bw,
        bh,
        12,
        packed ? preset.color : '#edf1ee',
      );

      // Gift ribbon cross inside empty/filled box
      g.fillStyle = packed ? 'rgba(255,255,255,0.28)' : '#dde3df';
      g.fillRect(cx - 4, cy - bh / 2, 8, bh);
      g.fillRect(cx - bw / 2, cy - 4, bw, 8);

      g.strokeStyle = packed ? preset.ribbon : '#cfd5d1';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 12);
      g.stroke();

      if (packed) {
        g.save();
        g.fillStyle = 'rgba(255,255,255,0.88)';
        g.beginPath();
        g.arc(cx, cy, 19, 0, Math.PI * 2);
        g.fill();
        g.font =
          '28px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#000000';
        g.fillText(preset.emoji, cx, cy + 2);
        g.restore();
      }
    }

    rr(1480, 778, 380, 112, 28, '#e8f5ee');
    txt('Conte junto', 1670, 828, 36, '#15803d');
    txt('com a gente!', 1670, 872, 36, '#15803d');

    rr(1480, 908, 380, 112, 28, '#d62828');
    txt('SE INSCREVA!', 1670, 982, 44, '#ffffff');

    // Audio synthesizer cues
    this.audio.tick(t, T0, T, N, n, p);

    const progressBucket = Math.floor((t / SantaWorkshopEngine.TOTAL_DUR) * 100);
    if (
      cnt !== this.lastNotifiedCount ||
      progressBucket !== this.lastNotifiedProgressBucket
    ) {
      this.lastNotifiedCount = cnt;
      this.lastNotifiedProgressBucket = progressBucket;
      this.emitSnapshot();
    }
  }

  private readonly tickLoop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTickMs) / 1000);
    this.lastTickMs = now;

    if (this.playing || this.recording) {
      this.elapsed += dt;
    }

    if (this.recording && this.elapsed >= SantaWorkshopEngine.TOTAL_DUR) {
      this.stopRecording();
      this.elapsed = 0;
      this.audio.resetCues();
    } else if (!this.recording) {
      this.elapsed = this.elapsed % SantaWorkshopEngine.TOTAL_DUR;
    }

    this.renderFrame(this.elapsed);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.timerId = window.setTimeout(this.tickLoop, 16);
    } else {
      this.rafId = requestAnimationFrame(this.tickLoop);
    }
  }

  private emitSnapshot(): void {
    const T0 = SantaWorkshopEngine.INTRO_DUR;
    const T = SantaWorkshopEngine.CYCLE_DUR;
    const N = SantaWorkshopEngine.N;
    const t = this.elapsed;
    let packedCount = 0;
    if (t >= T0 + N * T) {
      packedCount = N;
    } else if (t >= T0) {
      const n = Math.min(N, Math.floor((t - T0) / T));
      const p = (t - T0) % T;
      packedCount = Math.min(N, p >= 2.2 ? n + 1 : n);
    }

    this.onStateChange({
      playing: this.playing,
      soundOn: this.audio.isEnabled(),
      recording: this.recording,
      packedCount,
      totalCount: N,
      progress: Math.min(1, t / SantaWorkshopEngine.TOTAL_DUR),
      contextLost: this.contextLost,
      unsupportedRecording:
        typeof this.canvas.captureStream !== 'function' ||
        typeof window.MediaRecorder === 'undefined',
    });
  }

  public togglePlay(): boolean {
    this.playing = !this.playing;
    this.lastTickMs = performance.now();
    this.emitSnapshot();
    return this.playing;
  }

  public restart(): void {
    this.elapsed = 0;
    this.playing = true;
    this.lastTickMs = performance.now();
    this.audio.resetCues();
    this.emitSnapshot();
  }

  public toggleSound(): boolean {
    const next = this.audio.toggle();
    this.emitSnapshot();
    return next;
  }

  public startRecording(): boolean {
    if (
      this.recording ||
      typeof this.canvas.captureStream !== 'function' ||
      typeof window.MediaRecorder === 'undefined'
    ) {
      return false;
    }
    this.audio.setEnabled(true);
    this.audio.resetCues();

    const stream = this.canvas.captureStream(30);
    for (const track of this.audio.getAudioTracks()) {
      stream.addTrack(track);
    }

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : 'video/webm';

    this.recordedChunks = [];
    this.mediaRecorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 8_000_000,
    });
    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.recordedChunks.push(ev.data);
      }
    };
    this.mediaRecorder.onstop = () => {
      if (this.recordedChunks.length > 0) {
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'presentes-papai-noel-youtube-1920x1080.webm';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
      this.recording = false;
      this.emitSnapshot();
    };

    this.elapsed = 0;
    this.playing = true;
    this.recording = true;
    this.lastTickMs = performance.now();
    this.mediaRecorder.start();
    this.emitSnapshot();
    return true;
  }

  public stopRecording(): void {
    if (!this.recording) return;
    this.recording = false;
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    } catch {
      // Ignore stop errors if stream closed early
    }
    this.emitSnapshot();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.timerId !== null) clearTimeout(this.timerId);
    this.stopRecording();
    this.audio.dispose();

    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLost,
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );

    for (const d of this.disposables) {
      d.dispose();
    }
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
