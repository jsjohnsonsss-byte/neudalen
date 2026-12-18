interface FullscreenDoc extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
}

interface FullscreenEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void>;
}

let armed = false;

function once(): void {
  if (armed) return;
  armed = true;

  const doc = document as FullscreenDoc;
  const el = document.documentElement as FullscreenEl;

  const enter = (): void => {
    try {
      const req = el.requestFullscreen ?? el.webkitRequestFullscreen;
      if (!req) return;
      const res = req.call(el) as unknown;
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {
          /* браузер отказал: не считаем ошибкой */
        });
      }
    } catch {
      /* не критично */
    }
  };

  const onFirst = (): void => {
    enter();
    document.removeEventListener('pointerdown', onFirst);
    document.removeEventListener('keydown', onFirst);
  };

  document.addEventListener('pointerdown', onFirst, { once: false });
  document.addEventListener('keydown', onFirst, { once: false });

  void doc;
}

export async function goFullscreen(): Promise<void> {
  once();
}

export function isFullscreen(): boolean {
  const doc = document as FullscreenDoc;
  return Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement);
}

export async function exitFullscreen(): Promise<void> {
  try {
    const doc = document as FullscreenDoc;
    if (document.exitFullscreen) await document.exitFullscreen();
    else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
  } catch {
    /* не критично */
  }
}

export function screenSize(): { w: number; h: number } {
  const g = globalThis as unknown as {
    visualViewport?: { width: number; height: number };
    innerWidth?: number;
    innerHeight?: number;
  };
  return {
    w: Math.round(g.visualViewport?.width ?? g.innerWidth ?? 360),
    h: Math.round(g.visualViewport?.height ?? g.innerHeight ?? 640),
  };
}
