import * as THREE from 'three';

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

export function createJungleTableTexture(
  rnd: () => number,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    512,
    512,
    (c) => {
      c.fillStyle = '#8b5a34';
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 128) {
        c.fillStyle = 'rgba(55, 30, 12, 0.25)';
        c.fillRect(0, y, 512, 3);
      }
      for (let i = 0; i < 100; i++) {
        c.fillStyle =
          rnd() < 0.5 ? 'rgba(60, 35, 15, 0.22)' : 'rgba(215, 168, 108, 0.18)';
        c.fillRect(0, rnd() * 512, 512, 1.5 + rnd() * 4.5);
      }
    },
    { repeat: 3, anisotropy },
  );
}

export function createJungleCardboardTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = '#c8995a';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 256; i += 5) {
        c.fillStyle = 'rgba(115, 76, 28, 0.12)';
        c.fillRect(i, 0, 2, 256);
      }
    },
    { anisotropy },
  );
}

export function createJungleBackdropTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    1024,
    512,
    (c, w, h) => {
      const grad = c.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#c6eef7');
      grad.addColorStop(0.55, '#e8f9ee');
      grad.addColorStop(1, '#bce8c8');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);

      // Warm sun glow
      c.fillStyle = 'rgba(254, 240, 138, 0.78)';
      c.beginPath();
      c.arc(855, 102, 54, 0, Math.PI * 2);
      c.fill();

      // Soft puffy clouds
      c.fillStyle = 'rgba(255, 255, 255, 0.8)';
      const drawCloud = (cx: number, cy: number, s: number) => {
        c.beginPath();
        c.arc(cx, cy, 28 * s, 0, Math.PI * 2);
        c.arc(cx + 28 * s, cy - 10 * s, 32 * s, 0, Math.PI * 2);
        c.arc(cx + 60 * s, cy, 26 * s, 0, Math.PI * 2);
        c.fill();
      };
      drawCloud(150, 115, 1.0);
      drawCloud(505, 86, 0.82);

      // Distant tropical hills
      c.fillStyle = '#86cf9e';
      c.beginPath();
      c.moveTo(0, h);
      c.quadraticCurveTo(250, h - 190, 540, h - 120);
      c.quadraticCurveTo(800, h - 55, w, h - 165);
      c.lineTo(w, h);
      c.closePath();
      c.fill();

      c.fillStyle = '#5ab57a';
      c.beginPath();
      c.moveTo(0, h);
      c.quadraticCurveTo(280, h - 110, 620, h - 85);
      c.quadraticCurveTo(860, h - 65, w, h - 105);
      c.lineTo(w, h);
      c.closePath();
      c.fill();

      // Hanging jungle vines & tropical leaves along the top
      const swags = 4;
      const swW = w / swags;
      for (let s = 0; s < swags; s++) {
        const x0 = s * swW;
        const xMid = x0 + swW * 0.5;
        c.strokeStyle = '#15803d';
        c.lineWidth = 10;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x0, 12);
        c.quadraticCurveTo(xMid, 72, x0 + swW, 12);
        c.stroke();

        for (let l = 1; l <= 4; l++) {
          const u = l / 5;
          const lx = x0 + swW * u;
          const ly = 14 + 4 * u * (1 - u) * 54;
          c.fillStyle = l % 2 === 0 ? '#22c55e' : '#16a34a';
          c.beginPath();
          c.ellipse(lx, ly + 14, 14, 24, (l % 2 ? 1 : -1) * 0.4, 0, Math.PI * 2);
          c.fill();
        }
      }
    },
    { anisotropy },
  );
}

export function createTreeBarkTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = '#6d4526';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 65; i++) {
        const x = (i * 29) % 256;
        c.fillStyle =
          i % 2 === 0 ? 'rgba(42, 24, 10, 0.32)' : 'rgba(145, 98, 56, 0.22)';
        c.fillRect(x, 0, 4 + (i % 5), 256);
      }
    },
    { repeat: 2, anisotropy },
  );
}

export function createBananaSkinTexture(
  baseHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    128,
    (c) => {
      c.fillStyle = baseHex;
      c.fillRect(0, 0, 256, 128);

      // Subtle vertical banana ridges
      c.fillStyle = 'rgba(255, 255, 255, 0.16)';
      c.fillRect(0, 24, 256, 14);
      c.fillStyle = 'rgba(180, 120, 10, 0.14)';
      c.fillRect(0, 84, 256, 12);

      // Cute subtle ripe spots
      c.fillStyle = 'rgba(120, 68, 16, 0.28)';
      const spots = [
        [44, 48, 4],
        [92, 74, 5],
        [152, 42, 3.5],
        [204, 68, 4.5],
      ];
      for (const [sx, sy, sr] of spots) {
        c.beginPath();
        c.arc(sx, sy, sr, 0, Math.PI * 2);
        c.fill();
      }
    },
    { anisotropy },
  );
}

export function createMonkeyCutoutTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    512,
    600,
    (c) => {
      c.clearRect(0, 0, 512, 600);

      const drawMonkey = (outline: boolean) => {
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

        // Curly happy monkey tail
        c.beginPath();
        c.moveTo(155, 455);
        c.bezierCurveTo(38, 430, 34, 260, 102, 232);
        c.bezierCurveTo(138, 218, 152, 252, 126, 268);
        c.lineWidth = outline ? 54 : 24;
        c.strokeStyle = pick('#7c4a24');
        c.stroke();

        c.lineWidth = 34;
        c.strokeStyle = '#ffffff';

        // Feet & legs
        ell(190, 535, 36, 22, '#7c4a24', -0.2);
        ell(322, 535, 36, 22, '#7c4a24', 0.2);

        // Arms (left waving up happily, right reaching toward tree)
        ell(136, 330, 30, 80, '#7c4a24', 0.65);
        ell(378, 340, 30, 80, '#7c4a24', -0.58);

        // Hands
        ell(92, 274, 24, 24, '#f5cfa0');
        ell(420, 392, 24, 24, '#f5cfa0');

        // Body
        ell(256, 408, 106, 124, '#8b5229');

        // Rounded monkey ears
        ell(142, 186, 42, 44, '#8b5229');
        ell(370, 186, 42, 44, '#8b5229');

        // Head
        ell(256, 198, 98, 90, '#8b5229');
      };

      drawMonkey(true);
      drawMonkey(false);

      // Inner ears
      c.fillStyle = '#f5cfa0';
      c.beginPath();
      c.ellipse(142, 186, 24, 26, 0, 0, Math.PI * 2);
      c.ellipse(370, 186, 24, 26, 0, 0, Math.PI * 2);
      c.fill();

      // Tan cozy belly patch
      c.fillStyle = '#f5cfa0';
      c.beginPath();
      c.ellipse(256, 418, 70, 86, 0, 0, Math.PI * 2);
      c.fill();

      // Face mask & tan muzzle
      c.fillStyle = '#f5cfa0';
      c.beginPath();
      c.ellipse(222, 178, 40, 42, 0, 0, Math.PI * 2);
      c.ellipse(290, 178, 40, 42, 0, 0, Math.PI * 2);
      c.ellipse(256, 224, 72, 52, 0, 0, Math.PI * 2);
      c.fill();

      // Fluffy tuft on top of head
      c.fillStyle = '#6d3e1d';
      c.beginPath();
      c.ellipse(256, 108, 18, 28, -0.2, 0, Math.PI * 2);
      c.ellipse(274, 114, 14, 22, 0.3, 0, Math.PI * 2);
      c.fill();

      // Shiny expressive eyes
      c.fillStyle = '#1f1612';
      c.beginPath();
      c.arc(224, 174, 12, 0, Math.PI * 2);
      c.arc(288, 174, 12, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(228, 169, 4, 0, Math.PI * 2);
      c.arc(292, 169, 4, 0, Math.PI * 2);
      c.fill();

      // Rosy cheeks
      c.fillStyle = 'rgba(244, 114, 128, 0.45)';
      c.beginPath();
      c.ellipse(194, 206, 16, 10, 0, 0, Math.PI * 2);
      c.ellipse(318, 206, 16, 10, 0, 0, Math.PI * 2);
      c.fill();

      // Nostrils & wide happy grin
      c.fillStyle = '#5c3317';
      c.beginPath();
      c.arc(245, 208, 4.5, 0, Math.PI * 2);
      c.arc(267, 208, 4.5, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = '#5c3317';
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(256, 222, 32, 0.18, Math.PI - 0.18);
      c.stroke();

      // Mini yellow banana held in right paw
      c.save();
      c.translate(425, 378);
      c.rotate(0.45);
      c.strokeStyle = '#78350f';
      c.lineWidth = 5;
      c.fillStyle = '#facc15';
      c.beginPath();
      c.moveTo(-24, -18);
      c.quadraticCurveTo(10, 26, 30, -14);
      c.quadraticCurveTo(8, 8, -24, -18);
      c.fill();
      c.stroke();
      c.restore();
    },
    { anisotropy },
  );
}
