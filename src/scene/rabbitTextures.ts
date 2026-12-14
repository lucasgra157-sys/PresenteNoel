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

export function createGardenTableTexture(
  rnd: () => number,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    512,
    512,
    (c) => {
      c.fillStyle = '#9a683f';
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 128) {
        c.fillStyle = 'rgba(65, 36, 15, 0.24)';
        c.fillRect(0, y, 512, 3);
      }
      for (let i = 0; i < 100; i++) {
        c.fillStyle =
          rnd() < 0.5 ? 'rgba(65, 38, 16, 0.2)' : 'rgba(225, 180, 125, 0.18)';
        c.fillRect(0, rnd() * 512, 512, 1.5 + rnd() * 4.5);
      }
    },
    { repeat: 3, anisotropy },
  );
}

export function createGardenCardboardTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = '#cfa366';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 256; i += 5) {
        c.fillStyle = 'rgba(115, 76, 28, 0.11)';
        c.fillRect(i, 0, 2, 256);
      }
    },
    { anisotropy },
  );
}

export function createGardenBackdropTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    1024,
    512,
    (c, w, h) => {
      const grad = c.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#bae6fd');
      grad.addColorStop(0.55, '#e0f7ea');
      grad.addColorStop(1, '#bbf7d0');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);

      // Warm morning sun
      c.fillStyle = 'rgba(254, 240, 138, 0.85)';
      c.beginPath();
      c.arc(165, 98, 52, 0, Math.PI * 2);
      c.fill();

      // Fluffy spring clouds
      c.fillStyle = 'rgba(255, 255, 255, 0.88)';
      const drawCloud = (cx: number, cy: number, s: number) => {
        c.beginPath();
        c.arc(cx, cy, 26 * s, 0, Math.PI * 2);
        c.arc(cx + 28 * s, cy - 10 * s, 31 * s, 0, Math.PI * 2);
        c.arc(cx + 58 * s, cy, 25 * s, 0, Math.PI * 2);
        c.fill();
      };
      drawCloud(410, 108, 1.05);
      drawCloud(760, 82, 0.9);

      // Distant meadow hills
      c.fillStyle = '#86efac';
      c.beginPath();
      c.moveTo(0, h);
      c.quadraticCurveTo(260, h - 185, 560, h - 115);
      c.quadraticCurveTo(820, h - 60, w, h - 160);
      c.lineTo(w, h);
      c.closePath();
      c.fill();

      c.fillStyle = '#4ade80';
      c.beginPath();
      c.moveTo(0, h);
      c.quadraticCurveTo(300, h - 110, 640, h - 82);
      c.quadraticCurveTo(860, h - 60, w, h - 105);
      c.lineTo(w, h);
      c.closePath();
      c.fill();

      // Cute white garden picket fence silhouette near bottom
      c.fillStyle = 'rgba(255, 255, 255, 0.78)';
      c.fillRect(0, h - 54, w, 10);
      c.fillRect(0, h - 28, w, 10);
      for (let x = 18; x < w; x += 48) {
        c.beginPath();
        c.moveTo(x, h);
        c.lineTo(x, h - 72);
        c.lineTo(x + 12, h - 88);
        c.lineTo(x + 24, h - 72);
        c.lineTo(x + 24, h);
        c.closePath();
        c.fill();
      }
    },
    { anisotropy },
  );
}

export function createCarrotSkinTexture(
  baseHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = baseHex;
      c.fillRect(0, 0, 256, 256);

      // Subtle vertical glossy highlight
      c.fillStyle = 'rgba(255, 235, 190, 0.18)';
      c.fillRect(42, 0, 32, 256);

      // Characteristic horizontal botanical carrot ridges
      for (let y = 14; y < 250; y += 22) {
        const len = 38 + ((y * 13) % 52);
        const startX = (y * 37) % (256 - len);
        c.fillStyle = 'rgba(154, 52, 18, 0.34)';
        c.beginPath();
        c.roundRect(startX, y, len, 4.5, 2);
        c.fill();
      }
    },
    { anisotropy },
  );
}

export function createRabbitCutoutTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    512,
    600,
    (c) => {
      c.clearRect(0, 0, 512, 600);

      const drawRabbit = (outline: boolean) => {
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

        // Fluffy cottontail on left
        ell(136, 470, 38, 38, '#f8fafc');

        // Tall perky rabbit ears
        ell(204, 108, 32, 92, '#f8fafc', -0.18);
        ell(308, 108, 32, 92, '#f8fafc', 0.18);

        // Feet
        ell(196, 542, 46, 22, '#f1f5f9', -0.1);
        ell(316, 542, 46, 22, '#f1f5f9', 0.1);

        // Arms
        ell(148, 378, 28, 72, '#f8fafc', 0.55);
        ell(366, 372, 28, 72, '#f8fafc', -0.62);

        // Plump bunny body
        ell(256, 428, 102, 118, '#f8fafc');

        // Fluffy cheeks & round head
        ell(256, 248, 96, 84, '#ffffff');
      };

      drawRabbit(true);
      drawRabbit(false);

      // Soft pink inner ears
      c.fillStyle = '#fda4af';
      c.beginPath();
      c.ellipse(204, 112, 17, 62, -0.18, 0, Math.PI * 2);
      c.ellipse(308, 112, 17, 62, 0.18, 0, Math.PI * 2);
      c.fill();

      // Cozy cream tummy patch
      c.fillStyle = '#fef3c7';
      c.beginPath();
      c.ellipse(256, 434, 62, 82, 0, 0, Math.PI * 2);
      c.fill();

      // Bright sparkling eyes
      c.fillStyle = '#1e293b';
      c.beginPath();
      c.arc(218, 236, 12, 0, Math.PI * 2);
      c.arc(294, 236, 12, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(222, 231, 4.2, 0, Math.PI * 2);
      c.arc(298, 231, 4.2, 0, Math.PI * 2);
      c.fill();

      // Rosy cheeks
      c.fillStyle = 'rgba(251, 113, 133, 0.42)';
      c.beginPath();
      c.ellipse(186, 266, 18, 11, 0, 0, Math.PI * 2);
      c.ellipse(326, 266, 18, 11, 0, 0, Math.PI * 2);
      c.fill();

      // Cute pink triangle nose & bunny smile + buck teeth
      c.fillStyle = '#fb7185';
      c.beginPath();
      c.ellipse(256, 262, 12, 9, 0, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = '#475569';
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(256, 271);
      c.lineTo(256, 286);
      c.arc(240, 286, 16, 0, Math.PI * 0.85);
      c.moveTo(256, 286);
      c.arc(272, 286, 16, Math.PI * 0.15, Math.PI);
      c.stroke();

      // Whiskers
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 3.5;
      for (const side of [-1, 1]) {
        for (const dy of [-8, 6]) {
          c.beginPath();
          c.moveTo(256 + side * 44, 268 + dy);
          c.lineTo(256 + side * 96, 262 + dy * 1.6);
          c.stroke();
        }
      }

      // Mini bright carrot held in right paw (tip pointing down!)
      c.save();
      c.translate(394, 398);
      c.rotate(0.28);
      c.fillStyle = '#16a34a';
      c.beginPath();
      c.ellipse(-8, -34, 8, 18, -0.35, 0, Math.PI * 2);
      c.ellipse(0, -38, 7, 20, 0, 0, Math.PI * 2);
      c.ellipse(8, -34, 8, 18, 0.35, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#f97316';
      c.strokeStyle = '#9a3412';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-18, -22);
      c.quadraticCurveTo(0, -28, 18, -22);
      c.lineTo(0, 32);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    },
    { anisotropy },
  );
}
