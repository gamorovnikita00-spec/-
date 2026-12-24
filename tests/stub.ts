// Minimal browser stubs so the game engine can run headless in Node.
// Canvas 2D calls are no-ops, DOM is faked — this is enough to simulate whole runs
// and to exercise the render code path without a real browser.

export const noop: any = () => {};

export function ctxStub(): any {
  const grad = { addColorStop: noop };
  return new Proxy({}, {
    get(_t, k) {
      if (k === 'canvas') return cvStub();
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => grad;
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (k === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      return noop;
    },
    set() { return true; },
  });
}

export function cvStub(): any {
  return {
    width: 800, height: 600, style: {},
    getContext: () => ctxStub(),
    addEventListener: noop, removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
  };
}

(globalThis as any).window = { innerWidth: 1280, innerHeight: 720, addEventListener: noop, removeEventListener: noop, devicePixelRatio: 1 };
(globalThis as any).document = { createElement: () => cvStub(), addEventListener: noop, removeEventListener: noop, fonts: { load: () => Promise.resolve() } };
(globalThis as any).performance = { now: () => Date.now() };
(globalThis as any).requestAnimationFrame = () => 0;
(globalThis as any).cancelAnimationFrame = noop;
(globalThis as any).localStorage = { getItem: () => null, setItem: noop };

export let failed = 0;
export let passed = 0;

export function check(name: string, ok: boolean, info: any = '') {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (info === '' ? '' : ' ' + JSON.stringify(info)));
}

export function done(label: string) {
  console.log(`${label}: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
