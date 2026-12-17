export interface SpriteCheck {
  code: string;
  ok: boolean;
  message: string;
}

export interface SpriteInspection {
  dataUrl: string;
  ok: boolean;
  checks: SpriteCheck[];
  width: number;
  height: number;
}

const MAX_BYTES = 400 * 1024;
const CANVAS = 256;
const SAFE = 0.8;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('E_READ'));
    r.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('E_IMAGE'));
    img.src = src;
  });
}

export async function inspectSprite(file: File): Promise<SpriteInspection> {
  const checks: SpriteCheck[] = [];
  const dataUrl = await readAsDataUrl(file);
  const img = await loadImage(dataUrl);

  const w = img.naturalWidth;
  const h = img.naturalHeight;

  checks.push({
    code: 'E_SIZE',
    ok: w === CANVAS && h === CANVAS,
    message: `холст ${w}×${h}, нужен ${CANVAS}×${CANVAS}`,
  });

  checks.push({
    code: 'E_WEIGHT',
    ok: file.size <= MAX_BYTES,
    message: `${Math.round(file.size / 1024)} КБ, предел ${Math.round(MAX_BYTES / 1024)} КБ`,
  });

  const c = document.createElement('canvas');
  c.width = CANVAS;
  c.height = CANVAS;
  const g = c.getContext('2d');
  if (!g) throw new Error('E_CANVAS');
  g.clearRect(0, 0, CANVAS, CANVAS);
  g.drawImage(img, 0, 0, CANVAS, CANVAS);

  const data = g.getImageData(0, 0, CANVAS, CANVAS).data;
  let total = 0;
  let transparent = 0;
  let minX = CANVAS;
  let minY = CANVAS;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < CANVAS; y++) {
    for (let x = 0; x < CANVAS; x++) {
      const a = data[(y * CANVAS + x) * 4 + 3] ?? 0;
      total += 1;
      if (a <= 8) {
        transparent += 1;
        continue;
      }
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  const transparentK = total > 0 ? transparent / total : 1;
  checks.push({
    code: 'E_ALPHA',
    ok: transparentK > 0.01,
    message: transparentK > 0.01 ? 'фон прозрачный' : 'нет прозрачных пикселей: фон не удалён',
  });

  checks.push({
    code: 'E_EMPTY',
    ok: transparentK < 0.97,
    message: transparentK < 0.97 ? 'кадр не пустой' : 'кадр почти пустой',
  });

  if (maxX >= 0) {
    const margin = Math.round((CANVAS * (1 - SAFE)) / 2);
    const safeOk = minX >= margin && minY >= margin && maxX <= CANVAS - margin && maxY <= CANVAS - margin;
    checks.push({
      code: 'E_SAFE',
      ok: safeOk,
      message: safeOk
        ? 'персонаж внутри безопасной зоны'
        : `выход за безопасную зону: bbox ${minX},${minY}–${maxX},${maxY}`,
    });
  } else {
    checks.push({ code: 'E_SAFE', ok: false, message: 'нечего проверять: кадр пустой' });
  }

  return { dataUrl, ok: checks.every((x) => x.ok), checks, width: w, height: h };
}
