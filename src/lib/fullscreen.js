// Pełny ekran bez paska adresu i ikon systemu. Przeglądarka pozwala na to tylko po dotknięciu
// ekranu, a niektóre urządzenia (iPhone) nie pozwalają wcale – wtedy po prostu nic się nie dzieje.
const current = () => document.fullscreenElement ?? document.webkitFullscreenElement;

export async function enterFullscreen() {
  if (current()) return;
  const page = document.documentElement;
  try {
    if (page.requestFullscreen) await page.requestFullscreen({ navigationUI: 'hide' });
    else page.webkitRequestFullscreen?.();
  } catch { /* odmowa przeglądarki nie może przerwać pracy tabletu */ }
}

export async function leaveFullscreen() {
  if (!current()) return;
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else document.webkitExitFullscreen?.();
  } catch { /* jw. */ }
}
