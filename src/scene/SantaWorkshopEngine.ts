import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { type ArenaMode, SantaAudioEngine } from './audioEngine';
import {
  BOOK_PRESETS,
  createBookPagesTexture,
  createBookSpineTexture,
  createLibraryBackdropTexture,
  createLibraryCardboardTexture,
  createLibraryTableTexture,
  createWiseElfCutoutTexture,
} from './elfTextures';
import {
  createBananaSkinTexture,
  createJungleBackdropTexture,
  createJungleCardboardTexture,
  createJungleTableTexture,
  createMonkeyCutoutTexture,
  createTreeBarkTexture,
} from './monkeyTextures';
import {
  createCarrotSkinTexture,
  createGardenBackdropTexture,
  createGardenCardboardTexture,
  createGardenTableTexture,
  createRabbitCutoutTexture,
} from './rabbitTextures';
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
  arena: ArenaMode;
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

  private arena: ArenaMode = 'santa';
  private arenaGroup: THREE.Group;
  private arenaDisposables: Array<{ dispose: () => void }> = [];

  private stick!: THREE.Group;
  private heroMesh!: THREE.Mesh;
  private elfMeshes: THREE.Mesh[] = [];
  private treeGroup: THREE.Group | null = null;
  private platformGroup: THREE.Group | null = null;
  private shelfGroup: THREE.Group | null = null;
  private balls: THREE.Group[] = [];
  private targetRotations: THREE.Euler[] = [];
  private targetQuats: THREE.Quaternion[] = [];
  private monkeySlots: Array<{
    branchPt: THREE.Vector3;
    baseQuat: THREE.Quaternion;
    axisX: THREE.Vector3;
    axisY: THREE.Vector3;
    dy: number;
    restTiltZ: number;
    swingDir: number;
  }> = [];
  private rabbitSlots: Array<{
    localPos: THREE.Vector3;
    restTiltX: number;
    restTiltZ: number;
    swingDir: number;
  }> = [];
  private elfSlots: Array<{
    localPos: THREE.Vector3;
    restTiltZ: number;
    swingDir: number;
  }> = [];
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
  private activeBookPresets = BOOK_PRESETS.slice();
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

  private readonly santaWords = [
    'Ho ho ho!',
    'Obrigado!',
    'Lindo!',
    'Feliz Natal!',
    'Mais um!',
    'Oba!',
  ];

  private readonly monkeyWords = [
    'Uh uh ah!',
    'Presa no galho!',
    'Na mosca!',
    'Que delícia!',
    'Mais uma!',
    'Oba!',
  ];

  private readonly rabbitWords = [
    'Nham nham!',
    'No buraco!',
    'Que delícia!',
    'Cenoura!',
    'Mais uma!',
    'Oba!',
  ];

  private readonly elfWords = [
    'Sabedoria!',
    'Na estante!',
    'Magia!',
    'Livro lindo!',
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
    this.arenaGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();

    this.camera = new THREE.PerspectiveCamera(
      44,
      SantaWorkshopEngine.VIEW_W / SantaWorkshopEngine.HEIGHT,
      1,
      400,
    );
    this.camera.position.set(0, 46, 80);

    this.rebuildActiveArena();
    this.emitSnapshot();
    this.scheduleNextFrame();
  }

  private track<T extends { dispose: () => void }>(item: T): T {
    this.arenaDisposables.push(item);
    return item;
  }

  private clearArena(): void {
    this.scene.remove(this.arenaGroup);
    for (const d of this.arenaDisposables) {
      d.dispose();
    }
    this.arenaDisposables = [];
    this.fairyBulbs = [];
    this.arenaLights = [];
    this.elfMeshes = [];
    this.balls = [];
    this.tgtPositions = [];
    this.targetRotations = [];
    this.targetQuats = [];
    this.monkeySlots = [];
    this.rabbitSlots = [];
    this.elfSlots = [];
    this.velocities = [];
    this.treeGroup = null;
    this.platformGroup = null;
    this.shelfGroup = null;

    this.arenaGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);
  }

  private rebuildActiveArena(): void {
    this.clearArena();
    this.audio.setMode(this.arena);
    if (this.arena === 'santa') {
      this.buildSantaArena();
    } else if (this.arena === 'monkey') {
      this.buildMonkeyArena();
    } else if (this.arena === 'rabbit') {
      this.buildRabbitArena();
    } else {
      this.buildElfArena();
    }
  }

  private createHelpers(rnd: () => number) {
    const N = SantaWorkshopEngine.N;
    let s = 7;
    const order = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const j = s % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }

    const anisotropy = Math.min(
      4,
      this.renderer.capabilities.getMaxAnisotropy() || 1,
    );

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
      (parent || this.arenaGroup).add(mesh);
      return mesh;
    };

    const buildCatapult = (capColor: string, capInner: string) => {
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
      this.arenaGroup.add(this.stick);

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
        makeStdMat(capColor, 0.42),
        0,
        0.62,
        -5.2,
        this.stick,
      );
      const capBottom = addMesh(
        new THREE.CircleGeometry(2.55, 28),
        makeStdMat(capInner, 0.45),
        0,
        0.2,
        -5.2,
        this.stick,
      );
      capBottom.rotation.x = -Math.PI / 2;
    };

    const finalizeBallistics = () => {
      const TF = SantaWorkshopEngine.FLIGHT_DUR;
      const G = new THREE.Vector3(0, -60, 0);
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
    };

    void rnd;
    return {
      order,
      anisotropy,
      makeStdMat,
      addMesh,
      buildCatapult,
      finalizeBallistics,
    };
  }

  private buildSantaArena(): void {
    let seed = 3;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };

    const {
      order,
      anisotropy,
      makeStdMat,
      addMesh,
      buildCatapult,
      finalizeBallistics,
    } = this.createHelpers(rnd);

    this.scene.background = new THREE.Color('#090f22');
    this.scene.fog = new THREE.FogExp2(0x090f22, 0.0022);
    this.scene.environmentIntensity = 0.25;
    this.capLocalPoint.set(0, 1.95, -5.2);

    // Nocturnal moonlight + warm workshop key + twinkling arena pisca-pisca lights
    const hemi = new THREE.HemisphereLight(0x4f72b8, 0x0f1628, 0.45);
    this.arenaGroup.add(hemi);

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
    this.arenaGroup.add(moonLight);

    const rimLight = new THREE.DirectionalLight(0x7aa2f7, 0.28);
    rimLight.position.set(32, 40, -35);
    this.arenaGroup.add(rimLight);

    const warmCenter = new THREE.PointLight(0xffd28a, 34, 95, 1.15);
    warmCenter.position.set(0, 31, -6);
    this.arenaGroup.add(warmCenter);

    const arenaLightSpecs: Array<[number, number, number, number, number]> = [
      [-23, 21, -21, 0xff4d4d, 22],
      [23, 21, -21, 0x22c55e, 22],
      [-24, 20, 14, 0xfacc15, 22],
      [24, 20, 14, 0x38bdf8, 22],
    ];
    this.arenaLights = arenaLightSpecs.map(([lx, ly, lz, hex, base], idx) => {
      const pt = new THREE.PointLight(hex, base, 75, 1.15);
      pt.position.set(lx, ly, lz);
      this.arenaGroup.add(pt);
      return { light: pt, baseIntensity: base, phase: idx * 1.55 };
    });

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

    const redTrimMat = makeStdMat('#b91c1c', 0.65);
    const greenTrimMat = makeStdMat('#15803d', 0.65);
    addMesh(new THREE.BoxGeometry(54.4, 1.2, 0.9), redTrimMat, 0, 26.2, -25);
    addMesh(new THREE.BoxGeometry(0.9, 1.2, 50.4), greenTrimMat, -27, 24.2, 0);
    addMesh(new THREE.BoxGeometry(0.9, 1.2, 50.4), greenTrimMat, 27, 24.2, 0);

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
    this.heroMesh = new THREE.Mesh(santaGeo, santaMat);
    this.heroMesh.position.set(0, 30, -24.2);
    this.heroMesh.castShadow = !this.isSoftwareGl;
    this.arenaGroup.add(this.heroMesh);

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

    // Mini 3D wrapped gift boxes & paper rolls beside the elves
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

    // Festive confetti/wrapping-paper shreds on diorama floor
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
      this.arenaGroup.add(inst);
    }

    // Tilted 3x6 Sleigh Gift Packing Tray
    const tray = new THREE.Group();
    tray.position.set(0, 13, -11);
    tray.rotation.x = 0.38;
    this.arenaGroup.add(tray);

    addMesh(
      new THREE.BoxGeometry(32, 0.5, 16.6),
      makeStdMat('#b91c1c', 0.65),
      0,
      0,
      0,
      tray,
    );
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
    this.targetRotations = order.map(() => new THREE.Euler(0.38, 0, 0));
    this.targetQuats = this.targetRotations.map((e) =>
      new THREE.Quaternion().setFromEuler(e),
    );

    buildCatapult('#dc2626', '#b91c1c');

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
      this.arenaGroup.add(giftGroup);

      addMesh(boxGeo, mat, 0, 0, 0, giftGroup);

      const loopL = addMesh(bowLoopGeo, ribMat, -0.45, 1.85, 0, giftGroup);
      loopL.rotation.set(0.25, 0, 0.45);
      const loopR = addMesh(bowLoopGeo, ribMat, 0.45, 1.85, 0, giftGroup);
      loopR.rotation.set(0.25, 0, -0.45);
      addMesh(bowKnotGeo, ribMat, 0, 1.75, 0, giftGroup);

      return giftGroup;
    });

    const spareBoxes: Array<[number, number, number, string, string]> = [
      [-36, 2.2, 16, '#dc2626', '#facc15'],
      [-33, 1.9, 24, '#16a34a', '#ffffff'],
      [38, 2.1, 21, '#2563eb', '#fde047'],
    ];
    for (const [x, y, z, col, rib] of spareBoxes) {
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
        const wireGeo = this.track(
          new THREE.TubeGeometry(curve, 64, 0.11, 5, false),
        );
        const wire = new THREE.Mesh(wireGeo, wireMat);
        this.arenaGroup.add(wire);

        const totalBulbs = (anchors.length - 1) * bulbsPerSpan;
        for (let b = 0; b <= totalBulbs; b++) {
          const u = b / totalBulbs;
          const pos = curve.getPoint(u);
          const hex =
            bulbPalette[(b + this.fairyBulbs.length) % bulbPalette.length];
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
          this.arenaGroup.add(bulbMesh);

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
          this.arenaGroup.add(halo);

          this.fairyBulbs.push({
            mat: bulbMat,
            halo,
            haloMat,
            phase: this.fairyBulbs.length * 0.72,
            baseScale,
          });
        }
      };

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

      const trayFrontLeft = tray.localToWorld(new THREE.Vector3(-15.5, 0.5, 8.5));
      const trayFrontMid = tray.localToWorld(new THREE.Vector3(0, 0.5, 8.5));
      const trayFrontRight = tray.localToWorld(new THREE.Vector3(15.5, 0.5, 8.5));
      addFairyGarland([trayFrontLeft, trayFrontMid, trayFrontRight], 0.45, 5, 2.3);
    }

    finalizeBallistics();
  }

  private buildMonkeyArena(): void {
    let seed = 17;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };

    const {
      order,
      anisotropy,
      makeStdMat,
      addMesh,
      buildCatapult,
      finalizeBallistics,
    } = this.createHelpers(rnd);

    this.scene.background = new THREE.Color('#5a3921');
    this.scene.fog = null;
    this.scene.environmentIntensity = 0.72;
    this.capLocalPoint.set(0, 1.7, -5.2);

    // Warm tropical daylight illumination
    const hemi = new THREE.HemisphereLight(0xfffcf2, 0x4d321c, 0.76);
    this.arenaGroup.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff4dc, 1.05);
    sunLight.position.set(-28, 72, 46);
    sunLight.castShadow = !this.isSoftwareGl;
    sunLight.shadow.mapSize.set(2048, 2048);
    Object.assign(sunLight.shadow.camera, {
      left: -70,
      right: 70,
      top: 70,
      bottom: -70,
      near: 1,
      far: 200,
    });
    sunLight.shadow.bias = -0.0004;
    this.arenaGroup.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xd9f99d, 0.3);
    rimLight.position.set(34, 42, -32);
    this.arenaGroup.add(rimLight);

    // Wooden craft table
    const woodTex = this.track(createJungleTableTexture(rnd, anisotropy));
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

    // Diorama jungle box
    const cardTex = this.track(createJungleCardboardTexture(anisotropy));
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

    const vineTrim = makeStdMat('#15803d', 0.72);
    addMesh(new THREE.BoxGeometry(54.4, 1.1, 0.9), vineTrim, 0, 26.2, -25);
    addMesh(new THREE.BoxGeometry(0.9, 1.1, 50.4), vineTrim, -27, 24.2, 0);
    addMesh(new THREE.BoxGeometry(0.9, 1.1, 50.4), vineTrim, 27, 24.2, 0);

    // Sunny jungle backdrop
    const wallTex = this.track(createJungleBackdropTexture(anisotropy));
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

    // Lush jungle moss & grass blades on the floor (InstancedMesh)
    {
      const count = 950;
      const grassGeo = this.track(new THREE.CylinderGeometry(0.11, 0.11, 1, 5));
      const grassMat = this.track(
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }),
      );
      const inst = new THREE.InstancedMesh(grassGeo, grassMat, count);
      const dummy = new THREE.Object3D();
      const palette = ['#16a34a', '#22c55e', '#4ade80', '#84cc16', '#a16207'];
      const col = new THREE.Color();
      dummy.rotation.order = 'YXZ';

      let placed = 0;
      for (let i = 0; placed < count && i < 5000; i++) {
        const len = 3.2 + rnd() * 4.2;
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

        if (Math.abs(x) < 4.5 && z > 6.5 && z < 21.5) continue;

        dummy.position.set(x, 0.68 + rnd() * 0.42, z);
        dummy.rotation.set(0, yaw, Math.PI / 2 + (rnd() - 0.5) * 0.35);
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
      this.arenaGroup.add(inst);
    }

    // Craft Monkey sitting cheerfully next to the big tree
    const monkeyTex = this.track(createMonkeyCutoutTexture(anisotropy));
    const monkeyMat = this.track(
      new THREE.MeshStandardMaterial({
        map: monkeyTex,
        transparent: true,
        alphaTest: 0.45,
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    const monkeyGeo = new THREE.PlaneGeometry(14, 16.4);
    monkeyGeo.translate(0, 8.2, 0);
    this.heroMesh = addMesh(monkeyGeo, monkeyMat, -18.5, 0.6, -9);
    this.heroMesh.rotation.y = 0.25;

    // Small wooden fruit crate beside the monkey
    addMesh(
      new THREE.BoxGeometry(4.2, 2.6, 3.6),
      makeStdMat('#925b2d', 0.85),
      -13.5,
      1.9,
      -3.5,
    );

    // Big 3D Jungle Tree with visible branches where bananas get stuck!
    const tree = new THREE.Group();
    tree.position.set(4, 0.6, -12.5);
    this.arenaGroup.add(tree);
    this.treeGroup = tree;

    const barkTex = this.track(createTreeBarkTexture(anisotropy));
    const barkMat = this.track(
      new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.88 }),
    );
    const leafDark = makeStdMat('#15803d', 0.78);
    const leafMid = makeStdMat('#16a34a', 0.75);
    const leafBright = makeStdMat('#22c55e', 0.72);

    // Main tree trunk + roots
    addMesh(new THREE.CylinderGeometry(1.7, 2.7, 16, 14), barkMat, 0, 8, 0, tree);
    addMesh(
      new THREE.CylinderGeometry(2.7, 3.6, 2.2, 12),
      barkMat,
      0,
      1.1,
      0,
      tree,
    );

    // 6 sturdy visible branches reaching outward & slightly forward
    const branchSpecs: Array<{
      start: THREE.Vector3;
      end: THREE.Vector3;
      rTop: number;
      rBot: number;
    }> = [
      {
        start: new THREE.Vector3(-0.6, 8.2, 0.3),
        end: new THREE.Vector3(-12.5, 11.4, 3.0),
        rTop: 0.55,
        rBot: 0.95,
      },
      {
        start: new THREE.Vector3(0.6, 8.6, 0.3),
        end: new THREE.Vector3(12.5, 11.8, 2.8),
        rTop: 0.55,
        rBot: 0.95,
      },
      {
        start: new THREE.Vector3(-0.7, 11.8, 0.2),
        end: new THREE.Vector3(-13.8, 17.6, 2.4),
        rTop: 0.5,
        rBot: 0.85,
      },
      {
        start: new THREE.Vector3(0.7, 12.2, 0.2),
        end: new THREE.Vector3(13.8, 18.0, 2.4),
        rTop: 0.5,
        rBot: 0.85,
      },
      {
        start: new THREE.Vector3(-0.3, 14.5, 0.2),
        end: new THREE.Vector3(-6.4, 23.0, 2.8),
        rTop: 0.45,
        rBot: 0.78,
      },
      {
        start: new THREE.Vector3(0.3, 14.7, 0.2),
        end: new THREE.Vector3(6.6, 23.2, 2.8),
        rTop: 0.45,
        rBot: 0.78,
      },
    ];

    const upVec = new THREE.Vector3(0, 1, 0);
    const bananaR = 1.52;
    const bananaTubeR = 0.38;
    const bananaInnerR = bananaR - bananaTubeR; // 1.14 clearance over branch radius

    const rawSlots: Array<{
      branchPt: THREE.Vector3;
      baseQuat: THREE.Quaternion;
      axisX: THREE.Vector3;
      axisY: THREE.Vector3;
      dy: number;
      restTiltZ: number;
      swingDir: number;
    }> = [];

    branchSpecs.forEach((b, bIdx) => {
      const dir = b.end.clone().sub(b.start);
      const len = dir.length();
      const mid = b.start.clone().addScaledVector(dir, 0.5);
      const branchCyl = addMesh(
        new THREE.CylinderGeometry(b.rTop, b.rBot, len, 12),
        barkMat,
        mid.x,
        mid.y,
        mid.z,
        tree,
      );
      const axisZ = dir.clone().normalize();
      branchCyl.quaternion.setFromUnitVectors(upVec, axisZ);

      // Orthonormal branch basis: local Z = branch axis, local Y = perpendicular up,
      // local X = across branch (so half-ring banana in XY straddles the branch!).
      const axisX = new THREE.Vector3().crossVectors(upVec, axisZ).normalize();
      const axisY = new THREE.Vector3().crossVectors(axisZ, axisX).normalize();
      const baseQuat = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(axisX, axisY, axisZ),
      );

      // Leaf tuft at branch tip
      const tipMat = bIdx % 2 === 0 ? leafMid : leafBright;
      const tipLeaf = addMesh(
        new THREE.DodecahedronGeometry(2.6, 1),
        tipMat,
        b.end.x,
        b.end.y + 1.1,
        b.end.z - 0.8,
        tree,
      );
      tipLeaf.scale.set(1.25, 0.85, 0.95);

      // Subtle leaf twigs placed BETWEEN banana hook slots so bark stays clear inside each ring
      for (const tFrac of [0.22, 0.5, 0.77]) {
        const tp = b.start.clone().lerp(b.end, tFrac);
        const twig = addMesh(
          new THREE.SphereGeometry(0.4, 8, 6),
          leafDark,
          tp.x,
          tp.y + 0.75,
          tp.z - 0.35,
          tree,
        );
        twig.scale.set(1.15, 0.65, 0.85);
      }

      // 3 banana half-ring hook slots along each branch (6 * 3 = 18 slots!)
      const fracs = [0.36, 0.64, 0.9];
      for (let k = 0; k < fracs.length; k++) {
        const frac = fracs[k];
        const branchPt = b.start.clone().lerp(b.end, frac);
        const branchRadius = b.rBot + (b.rTop - b.rBot) * frac;
        // Seat the inside top of the half-ring snug against the branch bark surface
        const dy = branchRadius - bananaInnerR;
        rawSlots.push({
          branchPt,
          baseQuat: baseQuat.clone(),
          axisX: axisX.clone(),
          axisY: axisY.clone(),
          dy,
          restTiltZ: ((k + bIdx) % 3 - 1) * 0.14,
          swingDir: (bIdx + k) % 2 === 0 ? 1 : -1,
        });
      }
    });

    // Lush background foliage canopy behind & above the branches (never blocking front view of bananas)
    const canopyClusters: Array<[number, number, number, number, THREE.Material]> = [
      [0, 25.5, -2.5, 6.2, leafDark],
      [-9.5, 22.8, -2.4, 5.4, leafMid],
      [9.5, 23.0, -2.4, 5.4, leafMid],
      [-15.0, 17.5, -2.0, 4.4, leafBright],
      [15.0, 17.5, -2.0, 4.4, leafBright],
      [-5.5, 27.0, -2.2, 4.6, leafBright],
      [5.5, 27.2, -2.2, 4.6, leafDark],
      [0, 18.8, -3.0, 5.8, leafDark],
    ];
    for (const [cx, cy, cz, cr, cMat] of canopyClusters) {
      const puff = addMesh(
        new THREE.DodecahedronGeometry(cr, 1),
        cMat,
        cx,
        cy,
        cz,
        tree,
      );
      puff.scale.set(1.18, 0.85, 0.82);
    }

    tree.updateMatrixWorld(true);
    this.monkeySlots = order.map((idx) => rawSlots[idx]);
    this.tgtPositions = this.monkeySlots.map((slot) => {
      const restLocal = slot.branchPt
        .clone()
        .addScaledVector(slot.axisY, slot.dy);
      return tree.localToWorld(restLocal);
    });
    this.targetQuats = this.monkeySlots.map((slot) => slot.baseQuat.clone());
    this.targetRotations = this.targetQuats.map((q) =>
      new THREE.Euler().setFromQuaternion(q),
    );

    buildCatapult('#16a34a', '#15803d');

    // Half-ring ("meia argola") 3D banana mesh factory centered around local origin (0,0,0)
    const curvePts: THREE.Vector3[] = [];
    for (let s = 0; s <= 8; s++) {
      const theta = THREE.MathUtils.lerp(
        1.02 * Math.PI,
        -0.02 * Math.PI,
        s / 8,
      );
      curvePts.push(
        new THREE.Vector3(
          bananaR * Math.cos(theta),
          bananaR * Math.sin(theta),
          0,
        ),
      );
    }
    const bananaCurve = new THREE.CatmullRomCurve3(curvePts);
    const bananaBodyGeo = this.track(
      new THREE.TubeGeometry(bananaCurve, 24, bananaTubeR, 12, false),
    );
    const stemGeo = this.track(
      new THREE.CylinderGeometry(0.36, 0.14, 0.54, 10),
    );
    const tipGeo = this.track(new THREE.SphereGeometry(0.36, 10, 8));
    const brownTipMat = makeStdMat('#5c3614', 0.82);

    const bananaShades = ['#facc15', '#fde047', '#fbbf24', '#f5d020'];
    const bananaSkinMats = bananaShades.map((hex) => {
      const tex = this.track(createBananaSkinTexture(hex, anisotropy));
      return this.track(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.38,
          metalness: 0.04,
        }),
      );
    });

    const createBanana = (idx: number, x: number, y: number, z: number) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      this.arenaGroup.add(group);

      const skinMat = bananaSkinMats[idx % bananaSkinMats.length];
      addMesh(bananaBodyGeo, skinMat, 0, 0, 0, group);

      const startPt = curvePts[0];
      const endPt = curvePts[curvePts.length - 1];
      addMesh(tipGeo, brownTipMat, startPt.x, startPt.y, 0, group);
      const stem = addMesh(
        stemGeo,
        brownTipMat,
        endPt.x + 0.04,
        endPt.y - 0.2,
        0,
        group,
      );
      stem.rotation.z = 0.12;
      return group;
    };

    // 18 Half-Ring Bananas to launch & hook onto tree branches
    this.balls = Array.from({ length: SantaWorkshopEngine.N }, (_, i) =>
      createBanana(i, 0, -50, 0),
    );

    // Spare half-ring bananas resting flat on the wooden workshop table
    const sparePositions: Array<[number, number, number, number]> = [
      [-35, 0.45, 16, 0.4],
      [-32, 0.45, 24, -0.5],
      [37, 0.45, 21, 0.8],
    ];
    sparePositions.forEach(([bx, by, bz, ry], idx) => {
      const b = createBanana(idx, bx, by, bz);
      b.rotation.set(Math.PI / 2, ry, 0);
    });

    finalizeBallistics();
  }

  private buildRabbitArena(): void {
    let seed = 29;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };

    const {
      order,
      anisotropy,
      makeStdMat,
      addMesh,
      buildCatapult,
      finalizeBallistics,
    } = this.createHelpers(rnd);

    this.scene.background = new THREE.Color('#664326');
    this.scene.fog = null;
    this.scene.environmentIntensity = 0.72;
    this.capLocalPoint.set(0, 1.7, -5.2);

    // Bright spring morning illumination
    const hemi = new THREE.HemisphereLight(0xfcfdff, 0x4f351e, 0.78);
    this.arenaGroup.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff6e0, 1.08);
    sunLight.position.set(-28, 72, 46);
    sunLight.castShadow = !this.isSoftwareGl;
    sunLight.shadow.mapSize.set(2048, 2048);
    Object.assign(sunLight.shadow.camera, {
      left: -70,
      right: 70,
      top: 70,
      bottom: -70,
      near: 1,
      far: 200,
    });
    sunLight.shadow.bias = -0.0004;
    this.arenaGroup.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xbbf7d0, 0.32);
    rimLight.position.set(34, 42, -32);
    this.arenaGroup.add(rimLight);

    // Sunlit garden craft table
    const woodTex = this.track(createGardenTableTexture(rnd, anisotropy));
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

    // Diorama garden box
    const cardTex = this.track(createGardenCardboardTexture(anisotropy));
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

    const grassTrim = makeStdMat('#22c55e', 0.72);
    addMesh(new THREE.BoxGeometry(54.4, 1.1, 0.9), grassTrim, 0, 26.2, -25);
    addMesh(new THREE.BoxGeometry(0.9, 1.1, 50.4), grassTrim, -27, 24.2, 0);
    addMesh(new THREE.BoxGeometry(0.9, 1.1, 50.4), grassTrim, 27, 24.2, 0);

    // Sunny garden meadow backdrop
    const wallTex = this.track(createGardenBackdropTexture(anisotropy));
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

    // Meadow grass & tiny spring clover blades on the floor (InstancedMesh)
    {
      const count = 950;
      const grassGeo = this.track(new THREE.CylinderGeometry(0.11, 0.11, 1, 5));
      const grassMat = this.track(
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86 }),
      );
      const inst = new THREE.InstancedMesh(grassGeo, grassMat, count);
      const dummy = new THREE.Object3D();
      const palette = ['#22c55e', '#4ade80', '#84cc16', '#16a34a', '#fde047'];
      const col = new THREE.Color();
      dummy.rotation.order = 'YXZ';

      let placed = 0;
      for (let i = 0; placed < count && i < 5000; i++) {
        const len = 3.0 + rnd() * 4.0;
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

        if (Math.abs(x) < 4.5 && z > 6.5 && z < 21.5) continue;

        dummy.position.set(x, 0.68 + rnd() * 0.42, z);
        dummy.rotation.set(0, yaw, Math.PI / 2 + (rnd() - 0.5) * 0.35);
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
      this.arenaGroup.add(inst);
    }

    // Cheerful Craft Rabbit sitting beside the suspended carrot platform
    const rabbitTex = this.track(createRabbitCutoutTexture(anisotropy));
    const rabbitMat = this.track(
      new THREE.MeshStandardMaterial({
        map: rabbitTex,
        transparent: true,
        alphaTest: 0.45,
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    const rabbitGeo = new THREE.PlaneGeometry(14, 16.4);
    rabbitGeo.translate(0, 8.2, 0);
    this.heroMesh = addMesh(rabbitGeo, rabbitMat, -19.2, 0.6, -4.5);
    this.heroMesh.rotation.y = 0.28;

    // Small wooden garden crate beside the rabbit
    addMesh(
      new THREE.BoxGeometry(4.2, 2.6, 3.6),
      makeStdMat('#a1622f', 0.84),
      -17.8,
      1.9,
      3.8,
    );

    // Open wooden pergola frame holding the suspended platform in mid-air
    const postMat = makeStdMat('#7c4a24', 0.84);
    const beamMat = makeStdMat('#925b2d', 0.82);
    const platCenterZ = -10.5;
    const postCorners: Array<[number, number]> = [
      [-17.4, platCenterZ - 9.0],
      [17.4, platCenterZ - 9.0],
      [-17.4, platCenterZ + 9.0],
      [17.4, platCenterZ + 9.0],
    ];
    for (const [px, pz] of postCorners) {
      addMesh(new THREE.BoxGeometry(1.15, 24.4, 1.15), postMat, px, 12.8, pz);
    }
    addMesh(
      new THREE.BoxGeometry(36.0, 1.0, 1.1),
      beamMat,
      0,
      24.6,
      platCenterZ - 9.0,
    );
    addMesh(
      new THREE.BoxGeometry(36.0, 1.0, 1.1),
      beamMat,
      0,
      24.6,
      platCenterZ + 9.0,
    );
    addMesh(
      new THREE.BoxGeometry(1.1, 1.0, 19.2),
      beamMat,
      -17.4,
      24.6,
      platCenterZ,
    );
    addMesh(
      new THREE.BoxGeometry(1.1, 1.0, 19.2),
      beamMat,
      17.4,
      24.6,
      platCenterZ,
    );

    // Suspended perforated platform (open underside so carrot tips visibly poke down!)
    const platform = new THREE.Group();
    platform.position.set(0, 15.2, platCenterZ);
    platform.rotation.x = 0.22;
    this.arenaGroup.add(platform);
    this.platformGroup = platform;

    const pw = 16.4;
    const pd = 8.9;
    const cr = 1.2;
    const boardShape = new THREE.Shape();
    boardShape.moveTo(-pw + cr, -pd);
    boardShape.lineTo(pw - cr, -pd);
    boardShape.quadraticCurveTo(pw, -pd, pw, -pd + cr);
    boardShape.lineTo(pw, pd - cr);
    boardShape.quadraticCurveTo(pw, pd, pw - cr, pd);
    boardShape.lineTo(-pw + cr, pd);
    boardShape.quadraticCurveTo(-pw, pd, -pw, pd - cr);
    boardShape.lineTo(-pw, -pd + cr);
    boardShape.quadraticCurveTo(-pw, -pd, -pw + cr, -pd);

    const holeRadius = 1.15;
    const rawRabbitSlots: Array<{
      localPos: THREE.Vector3;
      restTiltX: number;
      restTiltZ: number;
      swingDir: number;
    }> = [];

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 6; c++) {
        const cx = (c - 2.5) * 5.2;
        const cz = (r - 1) * 5.2;
        const hole = new THREE.Path();
        hole.absarc(cx, cz, holeRadius, 0, Math.PI * 2, true);
        boardShape.holes.push(hole);
        rawRabbitSlots.push({
          localPos: new THREE.Vector3(cx, 0.36, cz),
          restTiltX: ((r + c) % 3 - 1) * 0.04,
          restTiltZ: ((c * 2 + r) % 3 - 1) * 0.05,
          swingDir: (r + c) % 2 === 0 ? 1 : -1,
        });
      }
    }

    const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
      depth: 0.64,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
      curveSegments: 20,
    });
    boardGeo.rotateX(Math.PI / 2);
    boardGeo.translate(0, 0.32, 0);

    const boardMat = makeStdMat('#d9a464', 0.72);
    addMesh(boardGeo, boardMat, 0, 0, 0, platform);

    // Raised rim rings around each of the 18 suspended holes
    const collarGeo = this.track(new THREE.TorusGeometry(1.18, 0.14, 10, 24));
    const collarMat = makeStdMat('#15803d', 0.62);
    for (const slot of rawRabbitSlots) {
      const collar = addMesh(
        collarGeo,
        collarMat,
        slot.localPos.x,
        0.41,
        slot.localPos.z,
        platform,
      );
      collar.rotation.x = Math.PI / 2;
    }

    // 4 Corner hemp suspension ropes hanging from top pergola frame down to platform corners
    platform.updateMatrixWorld(true);
    const ropeMat = makeStdMat('#e5c687', 0.88);
    const ringMat = makeStdMat('#b45309', 0.45, 0.4);
    const upVec = new THREE.Vector3(0, 1, 0);
    const ropeAnchors: Array<[THREE.Vector3, THREE.Vector3]> = [
      [
        new THREE.Vector3(-17.0, 24.3, platCenterZ - 8.6),
        new THREE.Vector3(-15.5, 0.36, -8.0),
      ],
      [
        new THREE.Vector3(17.0, 24.3, platCenterZ - 8.6),
        new THREE.Vector3(15.5, 0.36, -8.0),
      ],
      [
        new THREE.Vector3(-17.0, 24.3, platCenterZ + 8.6),
        new THREE.Vector3(-15.5, 0.36, 8.0),
      ],
      [
        new THREE.Vector3(17.0, 24.3, platCenterZ + 8.6),
        new THREE.Vector3(15.5, 0.36, 8.0),
      ],
    ];
    for (const [topAnchor, platLocalCorner] of ropeAnchors) {
      addMesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        ringMat,
        platLocalCorner.x,
        platLocalCorner.y + 0.08,
        platLocalCorner.z,
        platform,
      );
      const bottomWorld = platform.localToWorld(platLocalCorner.clone());
      const ropeVec = bottomWorld.clone().sub(topAnchor);
      const ropeMid = topAnchor.clone().addScaledVector(ropeVec, 0.5);
      const ropeMesh = addMesh(
        new THREE.CylinderGeometry(0.14, 0.14, ropeVec.length(), 8),
        ropeMat,
        ropeMid.x,
        ropeMid.y,
        ropeMid.z,
      );
      ropeMesh.quaternion.setFromUnitVectors(upVec, ropeVec.normalize());
    }

    this.rabbitSlots = order.map((idx) => rawRabbitSlots[idx]);
    this.tgtPositions = this.rabbitSlots.map((slot) =>
      platform.localToWorld(slot.localPos.clone()),
    );
    this.targetQuats = this.rabbitSlots.map(() => platform.quaternion.clone());
    this.targetRotations = this.targetQuats.map((q) =>
      new THREE.Euler().setFromQuaternion(q),
    );

    buildCatapult('#f97316', '#c2410c');

    // Composite 3D Carrot factory: tip pointing DOWN (-Y), plump body & green leaves UP (+Y)
    const carrotProfile = [
      new THREE.Vector2(0.0, -2.05),
      new THREE.Vector2(0.24, -1.65),
      new THREE.Vector2(0.52, -1.1),
      new THREE.Vector2(0.84, -0.45),
      new THREE.Vector2(1.06, 0.0),
      new THREE.Vector2(1.26, 0.62),
      new THREE.Vector2(1.34, 1.35),
      new THREE.Vector2(1.2, 1.98),
      new THREE.Vector2(0.76, 2.3),
      new THREE.Vector2(0.0, 2.38),
    ];
    const carrotBodyGeo = this.track(new THREE.LatheGeometry(carrotProfile, 22));
    const leafStemGeo = this.track(
      new THREE.ConeGeometry(0.32, 1.65, 8),
    );
    const leafCollarGeo = this.track(
      new THREE.CylinderGeometry(0.34, 0.44, 0.35, 10),
    );
    const leafMatDark = makeStdMat('#15803d', 0.72);
    const leafMatBright = makeStdMat('#22c55e', 0.68);

    const carrotShades = ['#f97316', '#fb923c', '#ea580c', '#f57c16'];
    const carrotBodyMats = carrotShades.map((hex) => {
      const tex = this.track(createCarrotSkinTexture(hex, anisotropy));
      return this.track(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.44,
          metalness: 0.03,
        }),
      );
    });

    const createCarrot = (idx: number, x: number, y: number, z: number) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      this.arenaGroup.add(group);

      const bodyMat = carrotBodyMats[idx % carrotBodyMats.length];
      addMesh(carrotBodyGeo, bodyMat, 0, 0, 0, group);
      addMesh(leafCollarGeo, leafMatDark, 0, 2.42, 0, group);

      // 5 fanning green leafy stems sticking upward (+Y)
      const fronds: Array<[number, number, number, number]> = [
        [0, 3.22, 0, 0],
        [0.32, 3.12, 0.1, -0.34],
        [-0.32, 3.12, -0.1, 0.34],
        [0.08, 3.1, 0.34, 0.3],
        [-0.08, 3.1, -0.34, -0.3],
      ];
      fronds.forEach(([fx, fy, fz, tilt], fIdx) => {
        const frond = addMesh(
          leafStemGeo,
          fIdx % 2 === 0 ? leafMatBright : leafMatDark,
          fx,
          fy,
          fz,
          group,
        );
        frond.rotation.set(fz * 0.9, fIdx * 0.7, tilt);
      });

      return group;
    };

    // 18 Carrots to launch tip-down into the suspended platform holes
    this.balls = Array.from({ length: SantaWorkshopEngine.N }, (_, i) =>
      createCarrot(i, 0, -50, 0),
    );

    // Spare carrots resting on the outer wooden workbench
    const sparePositions: Array<[number, number, number, number]> = [
      [-35, 1.35, 16, 0.4],
      [-32, 1.35, 24, -0.5],
      [37, 1.35, 21, 0.8],
    ];
    sparePositions.forEach(([cx, cy, cz, ry], idx) => {
      const c = createCarrot(idx, cx, cy, cz);
      c.rotation.set(Math.PI / 2, ry, 0.25);
    });

    finalizeBallistics();
  }

  private buildElfArena(): void {
    let seed = 43;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };

    const {
      order,
      anisotropy,
      makeStdMat,
      addMesh,
      buildCatapult,
      finalizeBallistics,
    } = this.createHelpers(rnd);

    this.scene.background = new THREE.Color('#231b38');
    this.scene.fog = null;
    this.scene.environmentIntensity = 0.72;
    this.capLocalPoint.set(0, 1.7, -5.2);

    // Warm enchanted library illumination
    const hemi = new THREE.HemisphereLight(0xf3e8ff, 0x3b2416, 0.72);
    this.arenaGroup.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.05);
    keyLight.position.set(-28, 72, 46);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    Object.assign(keyLight.shadow.camera, {
      left: -70,
      right: 70,
      top: 70,
      bottom: -70,
      near: 1,
      far: 200,
    });
    keyLight.shadow.bias = -0.0004;
    this.arenaGroup.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc4b5fd, 0.36);
    rimLight.position.set(34, 42, -32);
    this.arenaGroup.add(rimLight);

    // Warm study candle point lights illuminating the colorful bookshelf
    const lanternLeft = new THREE.PointLight('#fbbf24', 18, 45, 1.6);
    lanternLeft.position.set(-14.5, 22.8, -8.5);
    this.arenaGroup.add(lanternLeft);
    this.arenaLights.push({ light: lanternLeft, baseIntensity: 18, phase: 0 });

    const lanternRight = new THREE.PointLight('#fde047', 18, 45, 1.6);
    lanternRight.position.set(14.5, 22.8, -8.5);
    this.arenaGroup.add(lanternRight);
    this.arenaLights.push({
      light: lanternRight,
      baseIntensity: 18,
      phase: 2.1,
    });

    // Rich walnut library workbench
    const woodTex = this.track(createLibraryTableTexture(rnd, anisotropy));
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

    // Diorama study box
    const cardTex = this.track(createLibraryCardboardTexture(anisotropy));
    const cardMat = this.track(
      new THREE.MeshStandardMaterial({
        map: cardTex,
        roughness: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    addMesh(new THREE.BoxGeometry(54, 0.6, 50), cardMat, 0, 0.3, 0);
    addMesh(new THREE.BoxGeometry(54, 26, 0.6), cardMat, 0, 13, -25);
    addMesh(new THREE.BoxGeometry(0.6, 24, 50), cardMat, -27, 12, 0);
    addMesh(new THREE.BoxGeometry(0.6, 24, 50), cardMat, 27, 12, 0);

    const trimMat = makeStdMat('#6d28d9', 0.65);
    addMesh(new THREE.BoxGeometry(54.4, 1.1, 0.9), trimMat, 0, 26.2, -25);
    addMesh(new THREE.BoxGeometry(0.9, 1.1, 50.4), trimMat, -27, 24.2, 0);
    addMesh(new THREE.BoxGeometry(0.9, 1.1, 50.4), trimMat, 27, 24.2, 0);

    // Enchanted library arched-window backdrop
    const wallTex = this.track(createLibraryBackdropTexture(anisotropy));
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

    // Colorful bookmark ribbons & parchment scraps on the study floor (InstancedMesh)
    {
      const count = 900;
      const scrapGeo = this.track(new THREE.CylinderGeometry(0.11, 0.11, 1, 5));
      const scrapMat = this.track(
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
      );
      const inst = new THREE.InstancedMesh(scrapGeo, scrapMat, count);
      const dummy = new THREE.Object3D();
      const palette = ['#a855f7', '#facc15', '#38bdf8', '#ec4899', '#fef3c7'];
      const col = new THREE.Color();
      dummy.rotation.order = 'YXZ';

      let placed = 0;
      for (let i = 0; placed < count && i < 5000; i++) {
        const len = 3.2 + rnd() * 4.0;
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

        if (Math.abs(x) < 4.5 && z > 6.5 && z < 21.5) continue;

        dummy.position.set(x, 0.68 + rnd() * 0.42, z);
        dummy.rotation.set(0, yaw, Math.PI / 2 + (rnd() - 0.5) * 0.35);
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
      this.arenaGroup.add(inst);
    }

    // Wise Elf scholar standing proudly beside the bookshelf
    const elfTex = this.track(createWiseElfCutoutTexture(anisotropy));
    const elfMat = this.track(
      new THREE.MeshStandardMaterial({
        map: elfTex,
        transparent: true,
        alphaTest: 0.45,
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    const elfGeo = new THREE.PlaneGeometry(13.8, 16.2);
    elfGeo.translate(0, 8.1, 0);
    this.heroMesh = addMesh(elfGeo, elfMat, -20.2, 0.6, -5.5);
    this.heroMesh.rotation.y = 0.28;

    // Small reading stool beside the Wise Elf
    addMesh(
      new THREE.BoxGeometry(4.0, 2.4, 3.4),
      makeStdMat('#7c4a24', 0.82),
      -18.6,
      1.8,
      2.6,
    );

    // Ornate 3-Shelf Oak Bookshelf ("Estante do Sábio Elfo")
    const shelf = new THREE.Group();
    shelf.position.set(0, 0.6, -12.6);
    this.arenaGroup.add(shelf);
    this.shelfGroup = shelf;

    const oakDark = makeStdMat('#6b3f1d', 0.78);
    const oakMid = makeStdMat('#8a5228', 0.74);
    const oakTrim = makeStdMat('#b0723b', 0.65);
    const brassMat = makeStdMat('#f59e0b', 0.3, 0.78);

    // Cabinet base plinth, back panel, side walls & crown top
    addMesh(new THREE.BoxGeometry(33.6, 3.0, 6.0), oakDark, 0, 1.5, 0, shelf);
    addMesh(new THREE.BoxGeometry(32.8, 18.4, 0.55), oakDark, 0, 12.1, -2.55, shelf);
    addMesh(new THREE.BoxGeometry(0.95, 18.4, 5.8), oakMid, -16.1, 12.1, 0, shelf);
    addMesh(new THREE.BoxGeometry(0.95, 18.4, 5.8), oakMid, 16.1, 12.1, 0, shelf);
    addMesh(new THREE.BoxGeometry(34.6, 0.95, 6.4), oakTrim, 0, 20.9, 0.1, shelf);
    // Decorative top crest arch
    addMesh(new THREE.BoxGeometry(14.0, 1.6, 1.2), oakTrim, 0, 22.0, 2.3, shelf);
    const crestOrb = addMesh(
      new THREE.SphereGeometry(0.75, 14, 10),
      brassMat,
      0,
      22.1,
      2.7,
      shelf,
    );
    crestOrb.scale.set(1.1, 1.1, 0.6);

    // 2 Warm glowing study lanterns on top corners of the bookcase
    const flameMat = this.track(
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#fbbf24',
        emissiveIntensity: 2.2,
        roughness: 0.25,
      }),
    );
    for (const lx of [-14.2, 14.2]) {
      addMesh(
        new THREE.CylinderGeometry(0.75, 0.9, 0.45, 10),
        brassMat,
        lx,
        21.6,
        1.6,
        shelf,
      );
      addMesh(
        new THREE.SphereGeometry(0.62, 12, 10),
        flameMat,
        lx,
        22.2,
        1.6,
        shelf,
      );
    }

    // 3 Shelf Planks + Vertical Cubby Dividers
    const shelfPlankYs = [3.2, 9.0, 14.8];
    for (const sy of shelfPlankYs) {
      addMesh(new THREE.BoxGeometry(32.2, 0.55, 5.6), oakTrim, 0, sy, 0.05, shelf);
      for (let d = 0; d < 5; d++) {
        const dx = (d - 2) * 5.2;
        addMesh(
          new THREE.BoxGeometry(0.32, 5.25, 4.3),
          oakMid,
          dx,
          sy + 2.9,
          -0.35,
          shelf,
        );
      }
    }

    // 3x6 Shelf Slots (row 0 = top shelf, row 2 = bottom shelf)
    const rawElfSlots: Array<{
      localPos: THREE.Vector3;
      restTiltZ: number;
      swingDir: number;
    }> = [];
    for (let r = 0; r < 3; r++) {
      const shelfFloorY = shelfPlankYs[2 - r] + 0.275;
      const bookCenterY = shelfFloorY + 2.15;
      for (let c = 0; c < 6; c++) {
        const cx = (c - 2.5) * 5.2;
        rawElfSlots.push({
          localPos: new THREE.Vector3(cx, bookCenterY, 0.85),
          restTiltZ: ((r + c) % 3 - 1) * 0.065,
          swingDir: (r + c) % 2 === 0 ? 1 : -1,
        });
      }
    }

    shelf.updateMatrixWorld(true);
    this.elfSlots = order.map((idx) => rawElfSlots[idx]);
    this.tgtPositions = this.elfSlots.map((slot) =>
      shelf.localToWorld(slot.localPos.clone()),
    );
    this.targetQuats = this.elfSlots.map(() => new THREE.Quaternion());
    this.targetRotations = this.targetQuats.map((q) =>
      new THREE.Euler().setFromQuaternion(q),
    );

    buildCatapult('#7c3aed', '#5b21b6');

    const bookPresets = BOOK_PRESETS.slice();
    for (let i = bookPresets.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [bookPresets[i], bookPresets[j]] = [bookPresets[j], bookPresets[i]];
    }
    this.activeBookPresets = bookPresets;

    // 6-part Composite 3D Colorful Books (cream pages + front/back boards + decorated spine + gold bands + ribbon)
    const pagesTex = this.track(createBookPagesTexture(anisotropy));
    const pagesMat = this.track(
      new THREE.MeshStandardMaterial({ map: pagesTex, roughness: 0.9 }),
    );
    const pagesGeo = this.track(new THREE.BoxGeometry(1.9, 4.05, 2.75));
    const coverBoardGeo = this.track(new THREE.BoxGeometry(0.18, 4.3, 3.0));
    const spineGeo = this.track(new THREE.BoxGeometry(2.26, 4.3, 0.28));
    const spineBandGeo = this.track(new THREE.BoxGeometry(2.3, 0.16, 0.34));
    const ribbonGeo = this.track(new THREE.BoxGeometry(0.28, 0.78, 0.08));

    const createBook = (
      presetIdx: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const preset = bookPresets[presetIdx % bookPresets.length];
      const group = new THREE.Group();
      group.position.set(x, y, z);
      this.arenaGroup.add(group);

      const coverMat = makeStdMat(preset.cover, 0.52, 0.08);
      const spineTex = this.track(createBookSpineTexture(preset, anisotropy));
      const spineMat = this.track(
        new THREE.MeshStandardMaterial({
          map: spineTex,
          roughness: 0.45,
          metalness: 0.12,
        }),
      );
      const bandMat = makeStdMat(preset.band, 0.28, 0.72);
      const ribbonMat = makeStdMat(preset.ribbon, 0.65);

      addMesh(pagesGeo, pagesMat, 0, 0, -0.06, group);
      addMesh(coverBoardGeo, coverMat, -1.04, 0, 0, group);
      addMesh(coverBoardGeo, coverMat, 1.04, 0, 0, group);
      addMesh(spineGeo, spineMat, 0, 0, 1.42, group);
      addMesh(spineBandGeo, bandMat, 0, 1.44, 1.44, group);
      addMesh(spineBandGeo, bandMat, 0, -1.44, 1.44, group);
      const ribbon = addMesh(ribbonGeo, ribbonMat, 0.18, 2.24, 0.35, group);
      ribbon.rotation.x = 0.25;

      return group;
    };

    // 18 Colorful Books to launch onto the Wise Elf's bookshelf
    this.balls = Array.from({ length: SantaWorkshopEngine.N }, (_, i) =>
      createBook(i, 0, -50, 0),
    );

    // Spare colorful books stacked on the outer library table
    const spareBooks: Array<[number, number, number, number]> = [
      [-35, 1.15, 16, 0.45],
      [-32, 1.15, 24, -0.4],
      [37, 1.15, 21, 0.7],
    ];
    spareBooks.forEach(([bx, by, bz, ry], idx) => {
      const b = createBook(idx, bx, by, bz);
      b.rotation.set(Math.PI / 2, 0, ry);
    });

    finalizeBallistics();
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

    // Character celebration & branch sway (computed early so hooked bananas lock onto moving tree!)
    let jump = 0;
    let glad = false;
    let bouncePhase = 0;
    if (cnt > 0) {
      const lt = done
        ? t - (T0 + N * T)
        : t - T0 - (cnt - 1) * T - 2.2;
      if (lt >= 0 && lt < 0.6) {
        jump = Math.abs(Math.sin((lt / 0.6) * Math.PI * 2)) * 4;
        glad = true;
        bouncePhase = lt;
      }
    }
    if (done) {
      jump = Math.abs(Math.sin((t - T0 - N * T) * 5)) * 3.5;
      glad = true;
    }

    if (this.arena === 'monkey' && this.treeGroup) {
      this.treeGroup.rotation.z =
        glad && !done
          ? Math.sin(bouncePhase * 28) * 0.028 * Math.exp(-bouncePhase * 4)
          : Math.sin(t * 1.4) * 0.008;
      this.treeGroup.updateMatrixWorld(true);
    } else if (this.arena === 'rabbit' && this.platformGroup) {
      let bobY = Math.sin(t * 1.5) * 0.08;
      let swayZ = Math.sin(t * 1.2) * 0.008;
      if (cnt > 0 && !done) {
        const lt = t - T0 - (cnt - 1) * T - 2.2;
        if (lt >= 0 && lt < 0.85) {
          bobY -= Math.sin(lt * 22) * 0.36 * Math.exp(-lt * 4.5);
          swayZ += Math.sin(lt * 18) * 0.022 * Math.exp(-lt * 4.2);
        }
      }
      this.platformGroup.position.y = 15.2 + bobY;
      this.platformGroup.rotation.z = swayZ;
      this.platformGroup.updateMatrixWorld(true);
    } else if (this.arena === 'elf' && this.shelfGroup) {
      let swayZ = 0;
      if (cnt > 0 && !done) {
        const lt = t - T0 - (cnt - 1) * T - 2.2;
        if (lt >= 0 && lt < 0.65) {
          swayZ = Math.sin(lt * 28) * 0.014 * Math.exp(-lt * 5.2);
        }
      }
      this.shelfGroup.rotation.z = swayZ;
      this.shelfGroup.updateMatrixWorld(true);
    }

    // Reusable temp objects for flight & half-ring / socket / shelf physics
    const launchQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.5, 0, 0),
    );
    const spinQuat = new THREE.Quaternion();
    const spinEuler = new THREE.Euler();
    const swingQuat = new THREE.Quaternion();
    const swingEuler = new THREE.Euler();
    const localPos = new THREE.Vector3();

    // Update 18 projectiles (square presents, half-ring bananas, tip-down carrots, or colorful books)
    for (let i = 0; i < N; i++) {
      const item = this.balls[i];
      const targetRot = this.targetRotations[i];
      const targetQuat = this.targetQuats[i];
      const isLanded = i < n || done || (i === n && p >= 2.2);

      if (isLanded) {
        if (this.arena === 'monkey' && this.treeGroup && this.monkeySlots[i]) {
          const slot = this.monkeySlots[i];
          const landTime = T0 + i * T + 2.2;
          const tau = Math.max(0, t - landTime);

          // Damped pendulum swing around the branch cylinder axis + gentle breeze sway
          const swingFreq = 8.4 + (i % 3) * 0.65;
          const impactSwing =
            (0.68 + (i % 2) * 0.12) *
            slot.swingDir *
            Math.sin(tau * swingFreq) *
            Math.exp(-tau * 1.38);
          const settleTilt = slot.restTiltZ * (1 - Math.exp(-tau * 3.2));
          const breezeZ = Math.sin(t * 1.85 + i * 1.37) * 0.06;
          const swingZ = settleTilt + impactSwing + breezeZ;

          // Subtle lateral & roll wobble right after hooking onto the branch
          const wobbleX =
            Math.sin(tau * 11.2) * 0.14 * Math.exp(-tau * 2.1) +
            Math.cos(t * 1.45 + i * 0.91) * 0.025;
          const wobbleY = Math.cos(tau * 9.0) * 0.07 * Math.exp(-tau * 2.4);

          // Keep the inside curve of the half-ring seated snugly on the branch surface as it swings
          localPos
            .copy(slot.branchPt)
            .addScaledVector(slot.axisX, -slot.dy * Math.sin(swingZ))
            .addScaledVector(slot.axisY, slot.dy * Math.cos(swingZ));
          item.position.copy(localPos).applyMatrix4(this.treeGroup.matrixWorld);

          swingEuler.set(wobbleX, wobbleY, swingZ);
          swingQuat.setFromEuler(swingEuler);
          item.quaternion
            .copy(this.treeGroup.quaternion)
            .multiply(slot.baseQuat)
            .multiply(swingQuat);
        } else if (
          this.arena === 'rabbit' &&
          this.platformGroup &&
          this.rabbitSlots[i]
        ) {
          const slot = this.rabbitSlots[i];
          const landTime = T0 + i * T + 2.2;
          const tau = Math.max(0, t - landTime);

          // Plunge & wedge bounce into the suspended hole, tip pointing down!
          const plungeY =
            -0.34 * Math.sin(Math.min(tau, 0.45) * 16) * Math.exp(-tau * 6.5);
          localPos.copy(slot.localPos);
          localPos.y += plungeY;
          item.position
            .copy(localPos)
            .applyMatrix4(this.platformGroup.matrixWorld);

          const wobbleX =
            slot.restTiltX * (1 - Math.exp(-tau * 3.5)) +
            Math.sin(tau * 14.5) * 0.24 * Math.exp(-tau * 2.5) +
            Math.sin(t * 1.9 + i * 1.1) * 0.025;
          const wobbleZ =
            slot.restTiltZ * (1 - Math.exp(-tau * 3.5)) +
            slot.swingDir * Math.cos(tau * 13.0) * 0.2 * Math.exp(-tau * 2.5) +
            Math.cos(t * 1.6 + i * 0.85) * 0.025;
          swingEuler.set(wobbleX, 0, wobbleZ);
          swingQuat.setFromEuler(swingEuler);
          item.quaternion
            .copy(this.platformGroup.quaternion)
            .multiply(swingQuat);
        } else if (
          this.arena === 'elf' &&
          this.shelfGroup &&
          this.elfSlots[i]
        ) {
          const slot = this.elfSlots[i];
          const landTime = T0 + i * T + 2.2;
          const tau = Math.max(0, t - landTime);

          // Shelf settle hop + slight inward slide & side lean inside cubby
          const hopY =
            Math.abs(Math.sin(Math.min(tau, 0.45) * 14)) *
            0.42 *
            Math.exp(-tau * 6.2);
          const nudgeZ =
            0.45 * Math.sin(Math.min(tau, 0.45) * 12) * Math.exp(-tau * 5.8);
          localPos.copy(slot.localPos);
          localPos.y += hopY;
          localPos.z += nudgeZ;
          item.position.copy(localPos).applyMatrix4(this.shelfGroup.matrixWorld);

          const tiltZ =
            slot.restTiltZ * (1 - Math.exp(-tau * 3.0)) +
            slot.swingDir * Math.sin(tau * 13.5) * 0.16 * Math.exp(-tau * 3.2);
          const tiltX = Math.cos(tau * 11.0) * 0.09 * Math.exp(-tau * 3.6);
          swingEuler.set(tiltX, 0, tiltZ);
          swingQuat.setFromEuler(swingEuler);
          item.quaternion.copy(this.shelfGroup.quaternion).multiply(swingQuat);
        } else if (i === n && p >= 2.2 && !done) {
          const q = (p - 2.2) / 0.4;
          const clamped = Math.min(q, 1);
          item.position.copy(this.tgtPositions[i]);
          item.position.y +=
            Math.abs(Math.sin(clamped * Math.PI * 1.5)) * 2.5 * (1 - clamped);
          item.rotation.copy(targetRot);
        } else {
          item.position.copy(this.tgtPositions[i]);
          item.rotation.copy(targetRot);
        }
      } else if (i === n && p >= 0) {
        if (p < 0.5) {
          item.position.copy(cupWorld);
          const q = 1 - p / 0.5;
          item.position.y += q * q * 24;
          item.rotation.set(0.15, (i % 4) * 0.2, 0);
        } else if (p < 1.3) {
          item.position.copy(cupWorld);
          item.rotation.set(armAngle, 0, 0);
        } else {
          // Flight phase (1.3 <= p < 2.2)
          const u = p - 1.3;
          const frac = u / SantaWorkshopEngine.FLIGHT_DUR;
          item.position
            .copy(this.launchStart)
            .addScaledVector(this.velocities[i], u)
            .addScaledVector(G, 0.5 * u * u);

          if (
            this.arena === 'monkey' ||
            this.arena === 'rabbit' ||
            this.arena === 'elf'
          ) {
            item.quaternion.copy(launchQuat).slerp(targetQuat, frac);
            spinEuler.set(frac * Math.PI * 2, 0, 0);
            spinQuat.setFromEuler(spinEuler);
            item.quaternion.multiply(spinQuat);
          } else {
            item.rotation.set(
              targetRot.x + frac * Math.PI * 2,
              targetRot.y + frac * Math.PI * 2,
              targetRot.z,
            );
          }
        }
      } else {
        item.position.set(0, -50, 0);
      }
    }

    if (this.arena === 'santa') {
      this.elfMeshes.forEach((elf, idx) => {
        elf.rotation.z = glad
          ? Math.sin(t * 14 + idx * 0.6) * 0.22
          : Math.sin(t * 2.4 + idx) * 0.05;
        elf.position.y =
          0.6 +
          (glad ? jump * 0.55 : Math.abs(Math.sin(t * 3 + idx)) * 0.25);
      });

      this.heroMesh.position.y = 30 + jump;
      this.heroMesh.rotation.z = glad ? Math.sin(t * 14) * 0.055 : 0;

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
    } else {
      this.heroMesh.position.y = 0.6 + jump;
      this.heroMesh.rotation.z = glad
        ? Math.sin(t * 14) * 0.08
        : Math.sin(t * 2.2) * 0.025;
      for (let i = 0; i < this.arenaLights.length; i++) {
        const al = this.arenaLights[i];
        const flicker =
          0.86 + 0.18 * Math.sin(t * (glad ? 6.5 : 3.4) + al.phase);
        al.light.intensity = al.baseIntensity * flicker;
      }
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

    const isSanta = this.arena === 'santa';
    const isMonkey = this.arena === 'monkey';
    const isRabbit = this.arena === 'rabbit';
    g.fillStyle = isSanta ? '#090f22' : isMonkey || isRabbit ? '#e6f2ea' : '#1e1833';
    g.fillRect(0, 0, W, H);
    if (!this.contextLost) {
      g.drawImage(this.renderer.domElement, 0, 0, VW, H);
    }

    // Speech bubble
    if (glad && !done && cnt > 0) {
      const bubbleAnchor = isSanta
        ? new THREE.Vector3(0, 40, -24)
        : isMonkey
          ? new THREE.Vector3(-18.5, 19, -8.5)
          : isRabbit
            ? new THREE.Vector3(-19.2, 18.5, -4.5)
            : new THREE.Vector3(-20.2, 18.5, -5.5);
      const projected = bubbleAnchor.project(this.camera);
      const bx = (projected.x * 0.5 + 0.5) * VW;
      const by = (-projected.y * 0.5 + 0.5) * H;
      const boxX = isSanta ? bx + 130 : Math.max(24, bx - 140);
      const boxY = isSanta ? by - 32 : Math.max(24, by - 96);
      const words = isSanta
        ? this.santaWords
        : isMonkey
          ? this.monkeyWords
          : isRabbit
            ? this.rabbitWords
            : this.elfWords;
      rr(boxX, boxY, 280, 78, 39, '#ffffff');
      g.strokeStyle = isSanta
        ? '#d62828'
        : isMonkey
          ? '#15803d'
          : isRabbit
            ? '#ea580c'
            : '#6d28d9';
      g.lineWidth = 4;
      g.stroke();
      txt(
        words[(cnt - 1) % words.length],
        boxX + 140,
        boxY + 54,
        36,
        isSanta
          ? '#c8232c'
          : isMonkey
            ? '#15803d'
            : isRabbit
              ? '#c2410c'
              : '#5b21b6',
      );
    }

    // Finale banner + falling confetti
    if (done) {
      rr(VW / 2 - 400, 28, 800, 92, 46, '#ffffff');
      g.strokeStyle = isSanta || isMonkey || isRabbit ? '#15803d' : '#6d28d9';
      g.lineWidth = 5;
      g.stroke();
      txt(
        isSanta
          ? 'PARABÉNS! Trenó carregado!'
          : isMonkey
            ? 'PARABÉNS! Árvore cheia de bananas!'
            : isRabbit
              ? 'PARABÉNS! Horta cheia de cenouras!'
              : 'PARABÉNS! Estante cheia de livros!',
        VW / 2,
        91,
        42,
        isSanta || isMonkey || isRabbit ? '#15803d' : '#5b21b6',
      );

      const ct = t - (T0 + N * T);
      const confPalette = isSanta
        ? ['#dc2626', '#facc15', '#16a34a', '#ffffff', '#38bdf8']
        : isMonkey
          ? ['#facc15', '#22c55e', '#f97316', '#ffffff', '#38bdf8']
          : isRabbit
            ? ['#f97316', '#22c55e', '#facc15', '#ffffff', '#fb7185']
            : ['#a855f7', '#facc15', '#38bdf8', '#ec4899', '#22c55e'];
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
      rr(VW / 2 - 480, 128, 960, 162, 42, 'rgba(255,255,255,0.95)');
      g.strokeStyle = isSanta
        ? '#d62828'
        : isMonkey
          ? '#15803d'
          : isRabbit
            ? '#ea580c'
            : '#6d28d9';
      g.lineWidth = 5;
      g.stroke();
      txt(
        isSanta
          ? 'O Papai Noel precisa embalar os presentes!'
          : isMonkey
            ? 'O macaco quer encher a árvore de bananas!'
            : isRabbit
              ? 'O coelho quer colher todas as cenouras!'
              : 'O sábio elfo precisa guardar os livros!',
        VW / 2,
        200,
        42,
        isSanta
          ? '#c8232c'
          : isMonkey
            ? '#15803d'
            : isRabbit
              ? '#c2410c'
              : '#5b21b6',
      );
      txt(
        isSanta
          ? 'Vamos ajudar os duendes?'
          : isMonkey
            ? 'Vamos jogar nos galhos?'
            : isRabbit
              ? 'Vamos acertar os buracos?'
              : 'Vamos organizar a estante?',
        VW / 2,
        260,
        40,
        isSanta
          ? '#15803d'
          : isMonkey
            ? '#b45309'
            : isRabbit
              ? '#15803d'
              : '#b45309',
      );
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
    rr(
      1480,
      60,
      380,
      124,
      28,
      isSanta
        ? '#d62828'
        : isMonkey
          ? '#15803d'
          : isRabbit
            ? '#ea580c'
            : '#6d28d9',
    );
    txt(
      isSanta
        ? 'PRESENTES'
        : isMonkey
          ? 'BANANAS NA'
          : isRabbit
            ? 'CENOURAS'
            : 'LIVROS DO',
      1670,
      114,
      38,
      '#ffffff',
    );
    txt(
      isSanta
        ? 'DO NOEL'
        : isMonkey
          ? 'ÁRVORE'
          : isRabbit
            ? 'DO COELHO'
            : 'SÁBIO ELFO',
      1670,
      162,
      46,
      '#fde047',
    );

    txt(
      `${cnt}/${N}`,
      1670,
      344,
      138,
      isSanta
        ? '#c8232c'
        : isMonkey
          ? '#15803d'
          : isRabbit
            ? '#ea580c'
            : '#6d28d9',
    );

    // 3x6 Progress Grid
    for (let i = 0; i < N; i++) {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const cx = 1510 + col * 64;
      const cy = 468 + row * 86;
      const bw = 52;
      const bh = 58;
      const packed = i < cnt;

      if (isSanta) {
        const preset = this.activePresets[i];
        rr(
          cx - bw / 2,
          cy - bh / 2,
          bw,
          bh,
          12,
          packed ? preset.color : '#edf1ee',
        );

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
      } else if (isMonkey || isRabbit) {
        rr(
          cx - bw / 2,
          cy - bh / 2,
          bw,
          bh,
          14,
          packed ? (isMonkey ? '#fef08a' : '#ffedd5') : '#edf1ee',
        );
        g.strokeStyle = packed
          ? isMonkey
            ? '#ca8a04'
            : '#ea580c'
          : '#cfd5d1';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 14);
        g.stroke();

        if (packed) {
          g.save();
          g.font =
            '30px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#000000';
          g.fillText(isMonkey ? '🍌' : '🥕', cx, cy + 2);
          g.restore();
        }
      } else {
        const bp = this.activeBookPresets[i];
        rr(
          cx - bw / 2,
          cy - bh / 2,
          bw,
          bh,
          10,
          packed ? bp.cover : '#edf1ee',
        );
        g.fillStyle = packed ? bp.band : '#dde3df';
        g.fillRect(cx - bw / 2 + 4, cy - bh / 2 + 8, bw - 8, 5);
        g.fillRect(cx - bw / 2 + 4, cy + bh / 2 - 13, bw - 8, 5);

        g.strokeStyle = packed ? bp.band : '#cfd5d1';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 10);
        g.stroke();

        if (packed) {
          g.save();
          g.font = 'bold 26px serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = bp.band;
          g.fillText(bp.symbol, cx, cy + 1);
          g.restore();
        }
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
      arena: this.arena,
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

  public setArena(next: ArenaMode): void {
    if (this.recording || next === this.arena) return;
    this.arena = next;
    this.elapsed = 0;
    this.playing = true;
    this.lastTickMs = performance.now();
    this.lastNotifiedCount = -1;
    this.lastNotifiedProgressBucket = -1;
    this.rebuildActiveArena();
    this.emitSnapshot();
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

    const downloadName =
      this.arena === 'santa'
        ? 'presentes-papai-noel-youtube-1920x1080.webm'
        : this.arena === 'monkey'
          ? 'bananas-na-arvore-macaco-youtube-1920x1080.webm'
          : this.arena === 'rabbit'
            ? 'cenouras-do-coelho-youtube-1920x1080.webm'
            : 'livros-do-sabio-elfo-youtube-1920x1080.webm';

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
        link.download = downloadName;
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

    this.clearArena();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
