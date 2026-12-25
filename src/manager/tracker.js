import { detectFaces } from './faceDetector';

const GREEN = '52, 210, 123';
const WHITE = '255, 255, 255';
const FACE_EVERY_MS = 90;
const FACE_LOST_MS = 450;
const QR_LOST_MS = 500;
const MAX_FACES = 3;

const mix = (a, b, k) => a + (b - a) * k;
const center = (points) => ({
  x: points.reduce((s, p) => s + p.x, 0) / points.length,
  y: points.reduce((s, p) => s + p.y, 0) / points.length,
});

/** Rogi zawsze w tej samej kolejności: od lewego górnego, zgodnie z ruchem wskazówek zegara. */
function sortCorners(points) {
  const c = center(points);
  const sorted = [...points].sort((a, b) => Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x));
  const first = sorted.reduce((best, p, i) => (p.x + p.y < sorted[best].x + sorted[best].y ? i : best), 0);
  return sorted.map((_, i) => sorted[(i + first) % sorted.length]);
}

/** Zaokrąglone narożniki czworokąta; reach 0.5 zamyka je w pełną ramkę. */
function strokeCorners(ctx, points, reach) {
  points.forEach((p, i) => {
    const prev = points[(i + 3) % 4];
    const next = points[(i + 1) % 4];
    const side = Math.min(Math.hypot(prev.x - p.x, prev.y - p.y), Math.hypot(next.x - p.x, next.y - p.y));
    ctx.beginPath();
    ctx.moveTo(mix(p.x, prev.x, reach), mix(p.y, prev.y, reach));
    ctx.arcTo(p.x, p.y, next.x, next.y, side * 0.17);
    ctx.lineTo(mix(p.x, next.x, reach), mix(p.y, next.y, reach));
    ctx.stroke();
  });
}

function fillQuad(ctx, points) {
  const side = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  const start = { x: mix(points[0].x, points[1].x, 0.5), y: mix(points[0].y, points[1].y, 0.5) };
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  for (let i = 1; i <= 4; i += 1) {
    const p = points[i % 4];
    const next = points[(i + 1) % 4];
    ctx.arcTo(p.x, p.y, next.x, next.y, side * 0.17);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Rysuje na obrazie z kamery ramkę twarzy i celownik QR, który po znalezieniu
 * kodu płynnie na niego „najeżdża” i zamyka się w zieloną ramkę.
 */
export function createTracker(video, canvas, isPaused) {
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let faces = [];
  let frame = null;
  let qr = null;
  let locked = false;
  let green = 0;
  let check = 0;
  let last = performance.now();
  let alive = true;
  let raf;
  let timer;

  const view = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight) || 1;
    const left = (w - video.videoWidth * scale) / 2;
    const top = (h - video.videoHeight * scale) / 2;
    const mirrored = video.style.transform.includes('-1');
    return { w, h, scale, point: (x, y) => ({ x: mirrored ? w - (x * scale + left) : x * scale + left, y: y * scale + top }) };
  };

  const updateFaces = (found, now) => {
    const { scale, point } = view();
    const free = new Set(faces);
    for (const f of [...found].sort((a, b) => b.width - a.width).slice(0, MAX_FACES)) {
      const c = point(f.xCenter * video.videoWidth, (f.yCenter - f.height * 0.1) * video.videoHeight);
      const size = Math.max(f.width * video.videoWidth, f.height * video.videoHeight) * scale * 1.3;
      const target = { x: c.x, y: c.y, size };
      const known = [...free].find((o) => Math.hypot(o.x - c.x, o.y - c.y) < size);
      if (known) {
        free.delete(known);
        Object.assign(known, { target, seen: now });
      } else {
        faces.push({ ...target, size: size * 1.25, target, seen: now, alpha: 0 });
      }
    }
  };

  const look = async () => {
    try {
      if (!isPaused() && !document.hidden && video.readyState >= 2) {
        const found = await detectFaces(video);
        if (alive) updateFaces(found, performance.now());
      }
    } catch (e) {
      // Ramka twarzy to tylko dodatek – bez niej skanowanie działa normalnie
      console.warn('Wykrywanie twarzy niedostępne', e);
      return;
    }
    if (alive) timer = setTimeout(look, FACE_EVERY_MS);
  };

  const draw = (now) => {
    raf = requestAnimationFrame(draw);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const ease = (speed) => (still ? 1 : 1 - Math.exp(-dt * speed));
    const { w, h } = view();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!w || !h) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Twarze
    for (const f of faces) {
      const visible = now - f.seen < FACE_LOST_MS;
      f.alpha = mix(f.alpha, visible ? 1 : 0, ease(9));
      for (const k of ['x', 'y', 'size']) f[k] = mix(f[k], f.target[k], ease(12));
      const r = f.size / 2;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = `rgba(${GREEN}, ${f.alpha})`;
      ctx.fillStyle = `rgba(${GREEN}, ${f.alpha * 0.07})`;
      ctx.beginPath();
      ctx.roundRect(f.x - r, f.y - r, f.size, f.size, f.size * 0.2);
      ctx.fill();
      ctx.stroke();
    }
    faces = faces.filter((f) => f.alpha > 0.02 || now - f.seen < FACE_LOST_MS);

    // Celownik / kod QR
    if (qr && !locked && now - qr.seen > QR_LOST_MS) qr = null;
    const breath = still ? 1 : 1 + Math.sin(now / 1100) * 0.018;
    const half = Math.min(w, h) * 0.3 * breath;
    const idle = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: w / 2 + x * half, y: h / 2 + y * half }));
    const target = qr ? qr.points : idle;
    frame = frame ? frame.map((p, i) => ({ x: mix(p.x, target[i].x, ease(13)), y: mix(p.y, target[i].y, ease(13)) })) : idle;
    green = mix(green, qr ? 1 : 0, ease(12));
    check = mix(check, qr && locked ? 1 : 0, ease(9));
    // Celownik blednie, gdy uwagę przejmuje ramka twarzy
    const rest = faces.some((f) => f.alpha > 0.5) ? 0.35 : 0.75;
    const color = [0, 1, 2].map((i) => Math.round(mix(255, Number(GREEN.split(', ')[i]), green))).join(', ');
    ctx.fillStyle = `rgba(${GREEN}, ${green * 0.2})`;
    if (green > 0.02) fillQuad(ctx, frame);
    ctx.lineWidth = mix(4, 5.5, green);
    ctx.strokeStyle = `rgba(${color}, ${mix(rest, 1, green)})`;
    strokeCorners(ctx, frame, mix(0.2, 0.5, green));

    if (check > 0.02) {
      const c = center(frame);
      const r = Math.max(26, Math.hypot(frame[1].x - frame[0].x, frame[1].y - frame[0].y) * 0.2) * mix(0.6, 1, check);
      ctx.fillStyle = `rgba(${GREEN}, ${check})`;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${WHITE}, ${check})`;
      ctx.lineWidth = r * 0.17;
      ctx.beginPath();
      ctx.moveTo(c.x - r * 0.4, c.y + r * 0.03);
      ctx.lineTo(c.x - r * 0.1, c.y + r * 0.33);
      ctx.lineTo(c.x + r * 0.43, c.y - r * 0.3);
      ctx.stroke();
    }
  };

  raf = requestAnimationFrame(draw);
  look();

  return {
    /** Położenie kodu widocznego w kadrze (punkty w pikselach wideo). */
    seeQr(cornerPoints) {
      if (locked || cornerPoints?.length !== 4) return;
      const { point } = view();
      qr = { points: sortCorners(cornerPoints.map((p) => point(p.x, p.y))), seen: performance.now() };
    },
    /** Kod przyjęty: ramka zostaje i pojawia się znacznik. */
    lock(on) { locked = on && Boolean(qr); if (!on) qr = null; },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
