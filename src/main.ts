import { mountApp } from './ui/app';
import { applyTheme, loadTheme, validateTheme, THEME_DEFAULT, saveTheme } from './render/theme';
import { initAnalytics, track } from './sim/analytics';
import { goFullscreen } from './platform/fullscreen';

const root = document.getElementById('app');

if (root) {
  const theme = loadTheme();
  try {
    applyTheme(validateTheme(theme).length === 0 ? theme : THEME_DEFAULT);
    if (validateTheme(theme).length > 0) saveTheme(THEME_DEFAULT);
  } catch {
    /* тема не должна ломать старт */
  }

  try {
    initAnalytics();
    track('app_open');
  } catch {
    /* аналитика не критична */
  }

  void goFullscreen();
  mountApp(root);
}
