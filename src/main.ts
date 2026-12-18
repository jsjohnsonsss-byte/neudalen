import { mountApp } from './ui/app';
import { applyTheme, loadTheme } from './sim/theme';
import { initAnalytics, track } from './sim/analytics';
import { goFullscreen } from './platform/fullscreen';

const root = document.getElementById('app');

if (root) {
  try {
    applyTheme(loadTheme());
  } catch {
    /* тема не критична для запуска */
  }

  try {
    initAnalytics();
    track('app_open');
  } catch {
    /* аналитика не должна ломать запуск */
  }

  void goFullscreen();

  mountApp(root);
}
