import { Capacitor } from '@capacitor/core';
import { StatusBar } from '@capacitor/status-bar';

let done = false;

export async function goFullscreen(): Promise<void> {
  if (done) return;
  done = true;

  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.hide();
  } catch {
    /* плагин недоступен — остаётся веб-режим */
  }
}

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}
