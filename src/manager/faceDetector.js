// Wykrywanie twarzy (MediaPipe) działa w całości na tablecie: obraz nigdzie nie jest wysyłany
// ani zapisywany, a program nie rozpoznaje, kto to jest – zna tylko położenie twarzy.
const BASE = '/face/';
let ready;
let listener = () => {};

const loadScript = (src) => new Promise((resolve, reject) => {
  document.head.append(Object.assign(document.createElement('script'), { src, onload: resolve, onerror: reject }));
});

function load() {
  ready ??= (async () => {
    if (!window.FaceDetection) await loadScript(`${BASE}face_detection.js`);
    const detector = new window.FaceDetection({ locateFile: (file) => BASE + file });
    detector.setOptions({ model: 'short', minDetectionConfidence: 0.6 });
    detector.onResults((r) => listener(r.detections.map((d) => d.boundingBox)));
    await detector.initialize();
    return detector;
  })();
  return ready;
}

/** Zwraca twarze jako { xCenter, yCenter, width, height } w ułamkach obrazu. */
export async function detectFaces(video) {
  const detector = await load();
  let faces = [];
  listener = (found) => { faces = found; };
  await detector.send({ image: video });
  return faces;
}
