import * as THREE from 'three';

export interface BookPreset {
  cover: string;
  band: string;
  ribbon: string;
  symbol: string;
}

export const BOOK_PRESETS: BookPreset[] = [
  { cover: '#dc2626', band: '#fde047', ribbon: '#facc15', symbol: '★' },
  { cover: '#2563eb', band: '#facc15', ribbon: '#38bdf8', symbol: '☾' },
  { cover: '#16a34a', band: '#fde047', ribbon: '#4ade80', symbol: '❖' },
  { cover: '#7c3aed', band: '#facc15', ribbon: '#e879f9', symbol: '✦' },
  { cover: '#ea580c', band: '#fef08a', ribbon: '#fb923c', symbol: '☀' },
  { cover: '#0d9488', band: '#fde047', ribbon: '#2dd4bf', symbol: '❀' },
  { cover: '#db2777', band: '#fef08a', ribbon: '#f472b6', symbol: '♥' },
  { cover: '#4f46e5', band: '#facc15', ribbon: '#818cf8', symbol: '✧' },
  { cover: '#ca8a04', band: '#ffffff', ribbon: '#dc2626', symbol: '♛' },
  { cover: '#0284c7', band: '#fde047', ribbon: '#7dd3fc', symbol: '❄' },
  { cover: '#65a30d', band: '#fef08a', ribbon: '#facc15', symbol: '♣' },
  { cover: '#be123c', band: '#fde047', ribbon: '#fda4af', symbol: '♦' },
  { cover: '#9333ea', band: '#fef08a', ribbon: '#c084fc', symbol: '✶' },
  { cover: '#0ea5e9', band: '#ffffff', ribbon: '#fde047', symbol: '☁' },
  { cover: '#15803d', band: '#facc15', ribbon: '#ef4444', symbol: '♠' },
  { cover: '#d97706', band: '#fef08a', ribbon: '#38bdf8', symbol: '☼' },
  { cover: '#a21caf', band: '#fde047', ribbon: '#f9a8d4', symbol: '❋' },
  { cover: '#1d4ed8', band: '#fde047', ribbon: '#fbbf24', symbol: '✪' },
];

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options: { repeat?: number; anisotropy?: number } = {},
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (options.repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(options.repeat, options.repeat);
  }
  texture.anisotropy = options.anisotropy ?? 4;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createLibraryTableTexture(
  rnd: () => number,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    512,
    512,
    (c) => {
      c.fillStyle = '#5a3921';
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 128) {
        c.fillStyle = 'rgba(28, 15, 6, 0.35)';
        c.fillRect(0, y, 512, 3);
      }
      for (let i = 0; i < 110; i++) {
        c.fillStyle =
          rnd() < 0.5 ? 'rgba(30, 16, 6, 0.28)' : 'rgba(160, 108, 62, 0.16)';
        c.fillRect(0, rnd() * 512, 512, 1.5 + rnd() * 4.5);
      }
    },
    { repeat: 3, anisotropy },
  );
}

export function createLibraryCardboardTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = '#b4834c';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 256; i += 6) {
        c.fillStyle = 'rgba(84, 52, 20, 0.14)';
        c.fillRect(i, 0, 2, 256);
      }
    },
    { anisotropy },
  );
}

export function createLibraryBackdropTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    1024,
    512,
    (c, w, h) => {
      // Cozy oak-paneled enchanted study wall
      const wallGrad = c.createLinearGradient(0, 0, 0, h);
      wallGrad.addColorStop(0, '#3e2759');
      wallGrad.addColorStop(0.55, '#523474');
      wallGrad.addColorStop(1, '#312046');
      c.fillStyle = wallGrad;
      c.fillRect(0, 0, w, h);

      // Subtle enchanted wallpaper diamond pattern
      c.strokeStyle = 'rgba(253, 224, 71, 0.08)';
      c.lineWidth = 2;
      for (let x = 0; x < w; x += 64) {
        for (let y = 0; y < h; y += 64) {
          c.strokeRect(x + 16, y + 16, 32, 32);
        }
      }

      // Arched starry window in upper center-left
      const drawWindow = (wx: number, wy: number, ww: number, wh: number) => {
        c.save();
        c.beginPath();
        c.arc(wx, wy + ww / 2, ww / 2, Math.PI, 0);
        c.lineTo(wx + ww / 2, wy + wh);
        c.lineTo(wx - ww / 2, wy + wh);
        c.closePath();
        c.clip();

        const sky = c.createLinearGradient(0, wy, 0, wy + wh);
        sky.addColorStop(0, '#0f172a');
        sky.addColorStop(1, '#1e3a8a');
        c.fillStyle = sky;
        c.fillRect(wx - ww / 2, wy, ww, wh);

        // Crescent moon & stars
        c.fillStyle = '#fde047';
        c.beginPath();
        c.arc(wx - 22, wy + 70, 26, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#142048';
        c.beginPath();
        c.arc(wx - 11, wy + 64, 22, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = '#ffffff';
        const stars = [
          [wx + 32, wy + 52, 3.5],
          [wx + 48, wy + 108, 2.8],
          [wx - 46, wy + 135, 3],
          [wx + 12, wy + 150, 2.5],
        ];
        for (const [sx, sy, sr] of stars) {
          c.beginPath();
          c.arc(sx, sy, sr, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();

        // Wooden window mullions & arch frame
        c.strokeStyle = '#d9a464';
        c.lineWidth = 10;
        c.beginPath();
        c.arc(wx, wy + ww / 2, ww / 2, Math.PI, 0);
        c.lineTo(wx + ww / 2, wy + wh);
        c.lineTo(wx - ww / 2, wy + wh);
        c.closePath();
        c.stroke();

        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(wx, wy);
        c.lineTo(wx, wy + wh);
        c.moveTo(wx - ww / 2, wy + wh * 0.56);
        c.lineTo(wx + ww / 2, wy + wh * 0.56);
        c.stroke();
      };

      drawWindow(190, 56, 170, 250);
      drawWindow(834, 56, 170, 250);

      // Warm golden glowing sconces between windows
      const drawSconce = (lx: number, ly: number) => {
        const glow = c.createRadialGradient(lx, ly, 4, lx, ly, 78);
        glow.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
        glow.addColorStop(0.45, 'rgba(251, 191, 36, 0.35)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        c.fillStyle = glow;
        c.beginPath();
        c.arc(lx, ly, 78, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = '#fde047';
        c.beginPath();
        c.arc(lx, ly, 12, 0, Math.PI * 2);
        c.fill();
      };
      drawSconce(365, 165);
      drawSconce(659, 165);

      // Lower wooden wainscoting trim
      c.fillStyle = '#6b4226';
      c.fillRect(0, h - 105, w, 105);
      c.fillStyle = '#8b5a34';
      c.fillRect(0, h - 108, w, 12);
    },
    { anisotropy },
  );
}

export function createBookPagesTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    128,
    256,
    (c) => {
      c.fillStyle = '#fef6e4';
      c.fillRect(0, 0, 128, 256);
      for (let x = 6; x < 128; x += 8) {
        c.fillStyle = 'rgba(180, 145, 95, 0.25)';
        c.fillRect(x, 0, 2, 256);
      }
      for (let y = 8; y < 256; y += 16) {
        c.fillStyle = 'rgba(160, 125, 80, 0.14)';
        c.fillRect(0, y, 128, 2);
      }
    },
    { anisotropy },
  );
}

export function createBookSpineTexture(
  preset: BookPreset,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    512,
    (c) => {
      c.fillStyle = preset.cover;
      c.fillRect(0, 0, 256, 512);

      // Subtle leather spine highlight & edge shading
      const sheen = c.createLinearGradient(0, 0, 256, 0);
      sheen.addColorStop(0, 'rgba(0,0,0,0.22)');
      sheen.addColorStop(0.28, 'rgba(255,255,255,0.22)');
      sheen.addColorStop(0.72, 'rgba(255,255,255,0.06)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.26)');
      c.fillStyle = sheen;
      c.fillRect(0, 0, 256, 512);

      // Decorative gold-foil top and bottom bands
      c.fillStyle = preset.band;
      c.fillRect(14, 52, 228, 22);
      c.fillRect(14, 88, 228, 10);
      c.fillRect(14, 414, 228, 10);
      c.fillRect(14, 438, 228, 22);

      // Central framed crest + glowing symbol
      c.strokeStyle = preset.band;
      c.lineWidth = 8;
      c.beginPath();
      c.roundRect(38, 178, 180, 156, 22);
      c.stroke();

      c.fillStyle = 'rgba(255,255,255,0.14)';
      c.fill();

      c.font = 'bold 92px serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = preset.band;
      c.fillText(preset.symbol, 128, 258);
    },
    { anisotropy },
  );
}

export function createWiseElfCutoutTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    512,
    600,
    (c) => {
      c.clearRect(0, 0, 512, 600);

      const drawWiseElf = (outline: boolean) => {
        const pick = (col: string) => (outline ? '#ffffff' : col);
        c.lineJoin = 'round';
        c.lineCap = 'round';
        c.lineWidth = 34;
        c.strokeStyle = '#ffffff';

        const ell = (
          x: number,
          y: number,
          rx: number,
          ry: number,
          fill: string,
          rot = 0,
        ) => {
          c.beginPath();
          c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
          c.fillStyle = pick(fill);
          c.fill();
          if (outline) c.stroke();
        };

        // Boots
        ell(204, 548, 36, 22, '#5c3317', -0.1);
        ell(308, 548, 36, 22, '#5c3317', 0.1);

        // Scholarly emerald & indigo robe body
        c.beginPath();
        c.moveTo(162, 534);
        c.quadraticCurveTo(175, 326, 256, 314);
        c.quadraticCurveTo(337, 326, 350, 534);
        c.closePath();
        c.fillStyle = pick('#4c1d95');
        c.fill();
        if (outline) c.stroke();

        // Arms (left holding staff/book, right pointing cheerfully toward shelf)
        ell(144, 396, 26, 66, '#5b21b6', 0.48);
        ell(370, 386, 26, 66, '#5b21b6', -0.58);

        // Hands
        ell(104, 444, 22, 22, '#ffd3b0');
        ell(408, 342, 22, 22, '#ffd3b0');

        // Pointy elf ears
        c.beginPath();
        c.moveTo(162, 212);
        c.lineTo(100, 178);
        c.lineTo(168, 248);
        c.closePath();
        c.fillStyle = pick('#ffd3b0');
        c.fill();
        if (outline) c.stroke();

        c.beginPath();
        c.moveTo(350, 212);
        c.lineTo(412, 178);
        c.lineTo(344, 248);
        c.closePath();
        c.fillStyle = pick('#ffd3b0');
        c.fill();
        if (outline) c.stroke();

        // Head
        ell(256, 226, 84, 78, '#ffd3b0');

        // Tall starry wizard/scholar elf hat
        c.beginPath();
        c.moveTo(156, 176);
        c.quadraticCurveTo(256, 126, 356, 176);
        c.lineTo(298, 42);
        c.quadraticCurveTo(240, 26, 156, 176);
        c.closePath();
        c.fillStyle = pick('#15803d');
        c.fill();
        if (outline) c.stroke();

        // Hat rim
        ell(256, 176, 108, 22, '#facc15');
      };

      drawWiseElf(true);
      drawWiseElf(false);

      // Gold stars on scholar hat
      c.fillStyle = '#fde047';
      c.font = 'bold 34px serif';
      c.textAlign = 'center';
      c.fillText('★', 248, 118);
      c.font = 'bold 22px serif';
      c.fillText('✦', 284, 144);

      // Gold belt & collar trim on robe
      c.fillStyle = '#facc15';
      c.fillRect(184, 426, 144, 18);
      c.beginPath();
      c.moveTo(212, 326);
      c.lineTo(256, 370);
      c.lineTo(300, 326);
      c.closePath();
      c.fillStyle = '#fde047';
      c.fill();

      // Long fluffy silver-white wise beard & mustache
      c.fillStyle = '#f8fafc';
      c.beginPath();
      c.moveTo(186, 250);
      c.quadraticCurveTo(188, 368, 256, 396);
      c.quadraticCurveTo(324, 368, 326, 250);
      c.quadraticCurveTo(256, 278, 186, 250);
      c.fill();

      // Rosy cheeks
      c.fillStyle = 'rgba(244, 114, 128, 0.42)';
      c.beginPath();
      c.ellipse(198, 240, 15, 9, 0, 0, Math.PI * 2);
      c.ellipse(314, 240, 15, 9, 0, 0, Math.PI * 2);
      c.fill();

      // Shiny wise eyes & round golden spectacles
      c.fillStyle = '#1e293b';
      c.beginPath();
      c.arc(224, 218, 9.5, 0, Math.PI * 2);
      c.arc(288, 218, 9.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(227, 214, 3.2, 0, Math.PI * 2);
      c.arc(291, 214, 3.2, 0, Math.PI * 2);
      c.fill();

      // Round gold glasses
      c.strokeStyle = '#d97706';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(224, 218, 22, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(288, 218, 22, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(246, 218);
      c.lineTo(266, 218);
      c.stroke();

      // Bushy white eyebrows
      c.strokeStyle = '#f8fafc';
      c.lineWidth = 10;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(202, 192);
      c.quadraticCurveTo(224, 184, 242, 194);
      c.moveTo(270, 194);
      c.quadraticCurveTo(288, 184, 310, 192);
      c.stroke();

      // Cute bulbous nose & cheerful smile
      c.fillStyle = '#f4a288';
      c.beginPath();
      c.ellipse(256, 236, 12, 9, 0, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = '#9a3412';
      c.lineWidth = 4.5;
      c.beginPath();
      c.arc(256, 250, 16, 0.2, Math.PI - 0.2);
      c.stroke();

      // Open colorful storybook held in right hand
      c.save();
      c.translate(414, 320);
      c.rotate(-0.22);
      c.fillStyle = '#dc2626';
      c.strokeStyle = '#fde047';
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(-34, -26, 68, 52, 6);
      c.fill();
      c.stroke();
      c.fillStyle = '#fef3c7';
      c.fillRect(-26, -18, 24, 36);
      c.fillRect(2, -18, 24, 36);
      c.restore();
    },
    { anisotropy },
  );
}
