import * as THREE from 'three';

export interface ToyPreset {
  emoji: string;
  color: string;
  ribbon: string;
  label: string;
}

export const TOY_PRESETS: ToyPreset[] = [
  { emoji: '🧸', color: '#f59e0b', ribbon: '#dc2626', label: 'Ursinho' },
  { emoji: '🚂', color: '#ef4444', ribbon: '#facc15', label: 'Trenzinho' },
  { emoji: '🤖', color: '#3b82f6', ribbon: '#f8fafc', label: 'Robô' },
  { emoji: '🎮', color: '#8b5cf6', ribbon: '#fde047', label: 'Videogame' },
  { emoji: '⚽', color: '#10b981', ribbon: '#ffffff', label: 'Bola' },
  { emoji: '🎨', color: '#ec4899', ribbon: '#fef08a', label: 'Tintas' },
  { emoji: '🚀', color: '#0ea5e9', ribbon: '#ef4444', label: 'Foguete' },
  { emoji: '🎸', color: '#f97316', ribbon: '#fef3c7', label: 'Guitarra' },
  { emoji: '🧩', color: '#14b8a6', ribbon: '#f43f5e', label: 'Quebra-cabeça' },
  { emoji: '🚲', color: '#22c55e', ribbon: '#dc2626', label: 'Bicicleta' },
  { emoji: '🛹', color: '#6366f1', ribbon: '#fbbf24', label: 'Skate' },
  { emoji: '🪁', color: '#06b6d4', ribbon: '#facc15', label: 'Pipa' },
  { emoji: '🎲', color: '#e11d48', ribbon: '#ffffff', label: 'Dados' },
  { emoji: '🪄', color: '#a855f7', ribbon: '#fde047', label: 'Varinha' },
  { emoji: '🎯', color: '#dc2626', ribbon: '#fef08a', label: 'Alvo' },
  { emoji: '🥁', color: '#eab308', ribbon: '#b91c1c', label: 'Tambor' },
  { emoji: '🚗', color: '#2563eb', ribbon: '#fde047', label: 'Carrinho' },
  { emoji: '🛷', color: '#16a34a', ribbon: '#ef4444', label: 'Trenó' },
];

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options: { repeat?: number; anisotropy?: number; srgb?: boolean } = {},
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
  if (options.srgb !== false) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.needsUpdate = true;
  return texture;
}

export function createWoodTableTexture(
  rnd: () => number,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    512,
    512,
    (c) => {
      c.fillStyle = '#472c1a';
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 128) {
        c.fillStyle = 'rgba(20, 10, 5, 0.36)';
        c.fillRect(0, y, 512, 3);
      }
      for (let i = 0; i < 110; i++) {
        c.fillStyle =
          rnd() < 0.5 ? 'rgba(22, 12, 6, 0.28)' : 'rgba(130, 84, 50, 0.16)';
        c.fillRect(0, rnd() * 512, 512, 1.5 + rnd() * 4.5);
      }
    },
    { repeat: 3, anisotropy },
  );
}

export function createWorkshopCardboardTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = '#8b6337';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 256; i += 5) {
        c.fillStyle = 'rgba(42, 24, 10, 0.16)';
        c.fillRect(i, 0, 2, 256);
      }
      c.strokeStyle = 'rgba(120, 24, 24, 0.16)';
      c.lineWidth = 10;
      c.strokeRect(5, 5, 246, 246);
    },
    { anisotropy },
  );
}

export function createWorkshopBackdropTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    1024,
    512,
    (c, w, h) => {
      // Deep starry Christmas night sky backdrop
      const grad = c.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0a1228');
      grad.addColorStop(0.65, '#132247');
      grad.addColorStop(1, '#1d315c');
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);

      // Crescent moon in upper left sky
      c.fillStyle = '#fef3c7';
      c.beginPath();
      c.arc(135, 118, 36, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#0e1834';
      c.beginPath();
      c.arc(152, 108, 32, 0, Math.PI * 2);
      c.fill();

      // Twinkling night stars & soft snowflakes
      for (let i = 0; i < 65; i++) {
        const sx = (i * 173 + 41) % w;
        const sy = 36 + ((i * 89 + 19) % (h - 145));
        const r = i % 5 === 0 ? 3.5 : 1.6 + (i % 3) * 0.7;
        c.fillStyle =
          i % 4 === 0
            ? 'rgba(253, 224, 71, 0.85)'
            : 'rgba(226, 238, 255, 0.65)';
        c.beginPath();
        c.arc(sx, sy, r, 0, Math.PI * 2);
        c.fill();
      }

      // Snowy pine silhouettes along the horizon
      c.fillStyle = '#0f2933';
      for (let x = -20; x < w + 40; x += 68) {
        const treeH = 75 + ((x * 13) % 45);
        c.beginPath();
        c.moveTo(x, h - 54);
        c.lineTo(x + 36, h - 54 - treeH);
        c.lineTo(x + 72, h - 54);
        c.closePath();
        c.fill();
      }

      // Cozy dark workshop wainscoting along bottom
      c.fillStyle = '#2c1c14';
      c.fillRect(0, h - 54, w, 54);
      c.fillStyle = '#4a3121';
      c.fillRect(0, h - 58, w, 6);

      // Pine garland swags along the top edge
      const swags = 5;
      const swW = w / swags;
      for (let s = 0; s < swags; s++) {
        const x0 = s * swW;
        const xMid = x0 + swW * 0.5;
        c.strokeStyle = '#114a2e';
        c.lineWidth = 22;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x0, 18);
        c.quadraticCurveTo(xMid, 78, x0 + swW, 18);
        c.stroke();

        c.strokeStyle = '#1d6b43';
        c.lineWidth = 11;
        c.beginPath();
        c.moveTo(x0, 16);
        c.quadraticCurveTo(xMid, 72, x0 + swW, 16);
        c.stroke();
      }
    },
    { anisotropy },
  );
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  return createCanvasTexture(128, 128, (c) => {
    const grad = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.2)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
  });
}

export function createSantaCutoutTexture(
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    512,
    640,
    (c) => {
      c.clearRect(0, 0, 512, 640);

      const drawSilhouette = (outline: boolean) => {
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

        const rr = (
          x: number,
          y: number,
          w: number,
          h: number,
          r: number,
          fill: string,
        ) => {
          c.beginPath();
          c.roundRect(x, y, w, h, r);
          c.fillStyle = pick(fill);
          c.fill();
          if (outline) c.stroke();
        };

        // Boots
        ell(185, 578, 44, 24, '#241b17');
        ell(327, 578, 44, 24, '#241b17');

        // Waving arms (left waving up, right holding ribbon/gift)
        ell(105, 345, 38, 86, '#c8232c', 0.65);
        ell(407, 360, 38, 86, '#c8232c', -0.52);

        // Mittens
        ell(74, 282, 28, 28, '#16794b');
        ell(436, 424, 28, 28, '#16794b');

        // Cozy Santa belly / coat
        ell(256, 422, 146, 146, '#d62828');
        // Fur hem
        rr(112, 520, 288, 46, 23, '#f8fafc');

        // Head
        ell(256, 206, 86, 82, '#ffd6b8');

        // Fluffy beard & cheeks base
        ell(256, 294, 96, 86, '#ffffff');
        ell(198, 272, 46, 42, '#ffffff');
        ell(314, 272, 46, 42, '#ffffff');

        // Santa hat (tilted cheerfully)
        c.beginPath();
        c.moveTo(168, 166);
        c.quadraticCurveTo(246, 26, 364, 96);
        c.quadraticCurveTo(395, 118, 388, 152);
        c.lineTo(344, 166);
        c.closePath();
        c.fillStyle = pick('#d62828');
        c.fill();
        if (outline) c.stroke();

        // Hat pom-pom & white fur trim
        ell(392, 154, 28, 28, '#ffffff');
        rr(156, 138, 200, 42, 21, '#ffffff');
      };

      drawSilhouette(true);
      drawSilhouette(false);

      // Coat vertical fur trim
      c.fillStyle = '#f8fafc';
      c.beginPath();
      c.roundRect(236, 330, 40, 208, 18);
      c.fill();

      // Wide black belt + gold buckle
      c.fillStyle = '#1f2937';
      c.beginPath();
      c.roundRect(114, 428, 284, 38, 10);
      c.fill();
      c.strokeStyle = '#f59e0b';
      c.lineWidth = 10;
      c.beginPath();
      c.roundRect(222, 422, 68, 50, 10);
      c.stroke();
      c.fillStyle = '#fef08a';
      c.fillRect(252, 443, 24, 8);

      // Mini wrapped gift held by right mitten
      c.save();
      c.translate(432, 434);
      c.rotate(-0.18);
      c.fillStyle = '#f59e0b';
      c.strokeStyle = '#ffffff';
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(-34, -30, 68, 60, 10);
      c.fill();
      c.stroke();
      c.fillStyle = '#dc2626';
      c.fillRect(-7, -30, 14, 60);
      c.fillRect(-34, -7, 68, 14);
      c.restore();

      // Santa facial details
      // Rosy cheeks
      c.fillStyle = 'rgba(244, 114, 128, 0.55)';
      c.beginPath();
      c.ellipse(202, 222, 20, 13, 0, 0, Math.PI * 2);
      c.ellipse(310, 222, 20, 13, 0, 0, Math.PI * 2);
      c.fill();

      // Eyes + round glasses
      c.fillStyle = '#1f1612';
      c.beginPath();
      c.arc(222, 198, 9, 0, Math.PI * 2);
      c.arc(290, 198, 9, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(225, 194, 3, 0, Math.PI * 2);
      c.arc(293, 194, 3, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = '#d97706';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(222, 198, 22, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(290, 198, 22, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(244, 198);
      c.lineTo(268, 198);
      c.stroke();

      // Nose
      c.fillStyle = '#f28482';
      c.beginPath();
      c.ellipse(256, 220, 17, 13, 0, 0, Math.PI * 2);
      c.fill();

      // Mustache & jolly smile
      c.fillStyle = '#ffffff';
      c.strokeStyle = '#e2e8f0';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(224, 244, 38, 18, -0.2, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.beginPath();
      c.ellipse(288, 244, 38, 18, 0.2, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = '#991b1b';
      c.beginPath();
      c.arc(256, 256, 15, 0, Math.PI);
      c.fill();
    },
    { anisotropy },
  );
}

export function createElfCutoutTexture(
  variant: 0 | 1 | 2 | 3,
  anisotropy: number,
): THREE.CanvasTexture {
  const hatColors = ['#d62828', '#15803d', '#d97706', '#2563eb'];
  const tunicColors = ['#15803d', '#16a34a', '#0f766e', '#15803d'];
  const scarfColors = ['#ef4444', '#facc15', '#ef4444', '#f59e0b'];

  return createCanvasTexture(
    256,
    300,
    (c) => {
      c.clearRect(0, 0, 256, 300);

      const drawBody = (outline: boolean) => {
        const pick = (col: string) => (outline ? '#ffffff' : col);
        c.lineJoin = 'round';
        c.lineCap = 'round';
        c.lineWidth = 22;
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

        // Pointed elf shoes
        ell(94, 274, 24, 12, '#991b1b', -0.15);
        ell(162, 274, 24, 12, '#991b1b', 0.15);

        // Striped legs
        ell(102, 248, 12, 24, '#f8fafc');
        ell(154, 248, 12, 24, '#f8fafc');

        // Arms helping pack toys
        ell(64, 186, 17, 36, tunicColors[variant], 0.55);
        ell(192, 186, 17, 36, tunicColors[variant], -0.55);

        // Tunic body
        ell(128, 198, 56, 56, tunicColors[variant]);

        // Pointy ears
        c.beginPath();
        c.moveTo(74, 108);
        c.lineTo(44, 92);
        c.lineTo(74, 128);
        c.closePath();
        c.fillStyle = pick('#ffd6b8');
        c.fill();
        if (outline) c.stroke();

        c.beginPath();
        c.moveTo(182, 108);
        c.lineTo(212, 92);
        c.lineTo(182, 128);
        c.closePath();
        c.fillStyle = pick('#ffd6b8');
        c.fill();
        if (outline) c.stroke();

        // Head
        ell(128, 114, 48, 44, '#ffd6b8');

        // Pointed elf hat with jingle bell
        c.beginPath();
        c.moveTo(76, 92);
        c.quadraticCurveTo(116, 10, 174, 30);
        c.lineTo(180, 92);
        c.closePath();
        c.fillStyle = pick(hatColors[variant]);
        c.fill();
        if (outline) c.stroke();

        // Bell
        ell(178, 34, 13, 13, '#facc15');
        // Hat trim
        c.beginPath();
        c.roundRect(72, 74, 112, 22, 11);
        c.fillStyle = pick('#ffffff');
        c.fill();
        if (outline) c.stroke();
      };

      drawBody(true);
      drawBody(false);

      // Tunic belt & collar
      c.fillStyle = scarfColors[variant];
      c.beginPath();
      c.roundRect(88, 146, 80, 18, 9);
      c.fill();

      c.fillStyle = '#1f2937';
      c.fillRect(76, 198, 104, 16);
      c.fillStyle = '#facc15';
      c.beginPath();
      c.roundRect(116, 195, 24, 22, 4);
      c.fill();

      // Happy eyes & rosy cheeks
      c.fillStyle = '#1f1612';
      c.beginPath();
      c.arc(108, 110, 5.5, 0, Math.PI * 2);
      c.arc(148, 110, 5.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(110, 108, 2, 0, Math.PI * 2);
      c.arc(150, 108, 2, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = 'rgba(244, 114, 128, 0.55)';
      c.beginPath();
      c.arc(92, 124, 9, 0, Math.PI * 2);
      c.arc(164, 124, 9, 0, Math.PI * 2);
      c.fill();

      // Cheerful smile
      c.strokeStyle = '#991b1b';
      c.lineWidth = 4;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(128, 122, 14, 0.2, Math.PI - 0.2);
      c.stroke();

      // Red mittens
      c.fillStyle = '#dc2626';
      c.beginPath();
      c.arc(52, 206, 12, 0, Math.PI * 2);
      c.arc(204, 206, 12, 0, Math.PI * 2);
      c.fill();

      // Distinct toy-packing props held by each elf!
      if (variant === 0) {
        // Striped wrapping paper roll
        c.save();
        c.translate(58, 205);
        c.rotate(-0.45);
        c.fillStyle = '#fef08a';
        c.strokeStyle = '#dc2626';
        c.lineWidth = 4;
        c.beginPath();
        c.roundRect(-14, -34, 28, 68, 8);
        c.fill();
        c.stroke();
        c.restore();
      } else if (variant === 1) {
        // Wrapped mini gift in hands
        c.fillStyle = '#ef4444';
        c.strokeStyle = '#ffffff';
        c.lineWidth = 3;
        c.beginPath();
        c.roundRect(102, 202, 52, 42, 7);
        c.fill();
        c.stroke();
        c.fillStyle = '#fde047';
        c.fillRect(124, 202, 8, 42);
        c.fillRect(102, 219, 52, 8);
      } else if (variant === 2) {
        // Big golden satin bow
        c.fillStyle = '#facc15';
        c.strokeStyle = '#b45309';
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(115, 216, 16, 10, -0.3, 0, Math.PI * 2);
        c.ellipse(141, 216, 16, 10, 0.3, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.beginPath();
        c.arc(128, 216, 7, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      } else {
        // Toy teddy/box ready to wrap
        c.fillStyle = '#3b82f6';
        c.strokeStyle = '#ffffff';
        c.lineWidth = 3;
        c.beginPath();
        c.roundRect(104, 204, 48, 38, 7);
        c.fill();
        c.stroke();
        c.fillStyle = '#f43f5e';
        c.fillRect(124, 204, 8, 38);
        c.fillRect(104, 219, 48, 8);
      }
    },
    { anisotropy },
  );
}

export function createPresentCubeTexture(
  preset: ToyPreset,
  index: number,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = preset.color;
      c.fillRect(0, 0, 256, 256);

      // Subtle wrapping paper pattern (polka dots or diagonal stripes)
      if (index % 2 === 0) {
        c.fillStyle = 'rgba(255, 255, 255, 0.22)';
        for (let x = 20; x < 256; x += 40) {
          for (let y = 20; y < 256; y += 40) {
            c.beginPath();
            c.arc(x + ((y / 40) % 2) * 20, y, 6, 0, Math.PI * 2);
            c.fill();
          }
        }
      } else {
        c.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        c.lineWidth = 10;
        for (let x = -256; x < 512; x += 38) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x + 256, 256);
          c.stroke();
        }
      }

      // Satin cross-ribbon on every square face
      c.fillStyle = preset.ribbon;
      c.fillRect(108, 0, 40, 256);
      c.fillRect(0, 108, 256, 40);

      c.fillStyle = 'rgba(255, 255, 255, 0.28)';
      c.fillRect(114, 0, 6, 256);
      c.fillRect(0, 114, 256, 6);

      // Centered crisp circular toy sticker badge with emoji
      c.fillStyle = 'rgba(255, 255, 255, 0.94)';
      c.beginPath();
      c.arc(128, 128, 52, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = preset.ribbon;
      c.lineWidth = 5;
      c.stroke();

      c.font =
        '66px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#111827';
      c.fillText(preset.emoji, 128, 132);
    },
    { anisotropy },
  );
}

export function createGiftBoxTexture(
  baseColor: string,
  ribbonColor: string,
  anisotropy: number,
): THREE.CanvasTexture {
  return createCanvasTexture(
    256,
    256,
    (c) => {
      c.fillStyle = baseColor;
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = 'rgba(255,255,255,0.16)';
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 6; j++) {
          c.beginPath();
          c.arc(22 + i * 42, 22 + j * 42, 5, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.fillStyle = ribbonColor;
      c.fillRect(106, 0, 44, 256);
      c.fillRect(0, 106, 256, 44);
    },
    { anisotropy },
  );
}
