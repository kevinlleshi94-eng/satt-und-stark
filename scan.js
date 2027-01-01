// Kamera und Barcode-Erkennung. Die Bibliothek (rund 1 MB) wird erst beim ersten Scan geladen.
import { cleanCode } from './products.js';

let engine;
const load = () => (engine ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'vendor/zxing/reader.js'; s.onload = ok; s.onerror = () => no(new Error('Bibliothek nicht geladen'));
  document.head.append(s);
}).then(async () => {
  await ZXingWASM.prepareZXingModule({ overrides: { locateFile: (f) => new URL(`vendor/zxing/${f}`, document.baseURI).href }, fireImmediately: true });
  return ZXingWASM;
}).catch((e) => { engine = undefined; throw e; }));

const canvas = document.createElement('canvas');
async function read(source, w, h, max) {
  const scale = Math.min(1, max / Math.max(w, h));
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const zx = await load();
  const found = await zx.readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), { formats: ['EAN13', 'EAN8', 'UPCA'], tryHarder: true, maxNumberOfSymbols: 1 });
  return found.length ? cleanCode(found[0].text) : null;
}

export async function scanPhoto(file) {
  const img = await createImageBitmap(file);
  try { return await read(img, img.width, img.height, 1600) ?? await read(img, img.width, img.height, 900); } finally { img.close(); }
}

// Startet die Kamera und ruft onCode genau einmal auf. Gibt { stop, torch } zurück.
export function startCamera(video, { onCode, onReady, onError }) {
  let stream, timer, stopped = false, last = null;
  const stop = () => {
    stopped = true; clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
  const tick = async () => {
    try {
      if (video.readyState >= 2 && video.videoWidth) {
        const code = await read(video, video.videoWidth, video.videoHeight, 1280);
        if (stopped) return;
        if (code && code === last) { stop(); onCode(code); return; } // zweimal gleich gelesen = sicher
        last = code ?? last;
      }
    } catch (e) { if (!stopped) { stop(); onError(e); } return; }
    if (!stopped) timer = setTimeout(tick, 120);
  };
  (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotSupportedError' });
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; video.srcObject = s;
      // Kamera bricht von außen ab, z. B. durch einen Anruf oder eine andere App
      s.getVideoTracks()[0].addEventListener('ended', () => { if (!stopped) { stop(); onError({ name: 'NotReadableError' }); } });
      await video.play().catch(() => {});
      await load();
      if (stopped) return;
      onReady(!!s.getVideoTracks()[0].getCapabilities?.().torch);
      tick();
    } catch (e) { if (!stopped) { stop(); onError(e); } }
  })();
  return { stop, torch: (on) => stream?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}) };
}

export const cameraError = (e) => ({
  NotAllowedError: 'Die App darf die Kamera nicht benutzen. Erlaube den Zugriff in den Einstellungen deines Browsers oder Handys und öffne den Scanner neu.',
  NotFoundError: 'Hier wurde keine Kamera gefunden.',
  NotReadableError: 'Die Kamera ist gerade nicht verfügbar, vielleicht benutzt sie eine andere App. Öffne den Scanner noch einmal.',
  NotSupportedError: 'Dieser Browser gibt die Kamera nicht frei.',
}[e.name] || 'Der Scanner konnte nicht gestartet werden. Prüfe deine Internetverbindung und versuche es noch einmal.');
