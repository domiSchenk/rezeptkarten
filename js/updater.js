// ================= SAFARI-SAFE UPDATE CHECKER & CACHE-BUSTING RELOAD =================
import { $, showToast } from './state.js';
import { RELEASE_NOTES } from './releases.js';

export const APP_VERSION = RELEASE_NOTES[0]?.version || 'v1.8.5';
const REFRESH_PARAM = '_refresh';
const MIN_AUTO_CHECK_INTERVAL_MS = 60_000;

let lastCheckAt = 0;
let availableVersion = null;
let bannerDismissedFor = null;

function parseSemver(ver) {
  const m = String(ver || '').trim().match(/^v?(\d+)\.(\d+)\.(\d+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function isNewerVersion(remoteVer, localVer) {
  const r = String(remoteVer || '').trim();
  const l = String(localVer || '').trim();
  if (!r || r === l) return false;
  const rp = parseSemver(r);
  const lp = parseSemver(l);
  if (rp && lp) {
    for (let i = 0; i < 3; i++) {
      if (rp[i] > lp[i]) return true;
      if (rp[i] < lp[i]) return false;
    }
    return false;
  }
  return r !== l;
}

/**
 * Strips the temporary ?_refresh=... query parameter added during a forced
 * Safari cache-busting reload while keeping any recipe share params and hash intact.
 * Returns true if the page was just freshly reloaded via the updater.
 */
export function cleanRefreshParamOnBoot() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(REFRESH_PARAM)) return false;
    url.searchParams.delete(REFRESH_PARAM);
    window.history.replaceState(window.history.state, '', url.toString());
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Forces Safari (iOS & macOS) to bypass its HTTP cache for index.html,
 * while preserving localStorage recipes and any active share query/hash.
 */
export async function forceAppReload(targetVersion = '') {
  try {
    if ('caches' in window && typeof caches.keys === 'function') {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (_) {}

  try {
    if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch (_) {}

  try {
    const url = new URL(window.location.href);
    const token = targetVersion ? `${targetVersion}-${Date.now()}` : String(Date.now());
    url.searchParams.set(REFRESH_PARAM, token);
    window.location.replace(url.toString());
  } catch (_) {
    window.location.reload();
  }
}

function syncUpdateUi(statusMessage = '') {
  const banner = $('updateBanner');
  const bannerText = $('updateBannerText');
  const versionBtn = $('appVersion');
  const statusEl = $('updateStatusText');
  const dialogApplyBtn = $('btnApplyUpdateDialog');

  const hasUpdate = Boolean(availableVersion);

  if (versionBtn) {
    versionBtn.classList.toggle('has-update', hasUpdate);
    versionBtn.title = hasUpdate
      ? `Update verfügbar: ${availableVersion} (klicken für Details)`
      : 'Release Notes & Updates anzeigen';
  }

  if (banner) {
    const showBanner = hasUpdate && bannerDismissedFor !== availableVersion;
    banner.hidden = !showBanner;
    if (showBanner && bannerText) {
      bannerText.textContent = `Neue Version ${availableVersion} verfügbar (aktuell ${APP_VERSION}).`;
    }
  }

  if (dialogApplyBtn) {
    dialogApplyBtn.hidden = !hasUpdate;
    if (hasUpdate) {
      dialogApplyBtn.textContent = `Jetzt auf ${availableVersion} aktualisieren`;
    }
  }

  if (statusEl && statusMessage) {
    statusEl.textContent = statusMessage;
  }
}

export async function checkForUpdates({ manual = false } = {}) {
  const now = Date.now();
  if (!manual && now - lastCheckAt < MIN_AUTO_CHECK_INTERVAL_MS) return null;

  if (window.location.protocol === 'file:') {
    if (manual) {
      syncUpdateUi('Lokale Datei geöffnet – Online-Update-Prüfung nicht verfügbar.');
      showToast('Update-Prüfung nur über HTTP/GitHub Pages verfügbar');
    }
    return null;
  }

  lastCheckAt = now;
  const checkBtn = $('btnCheckUpdates');
  if (manual && checkBtn) {
    checkBtn.disabled = true;
    syncUpdateUi('Prüfe auf neue Version…');
  }

  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const remoteVersion = String(data?.version || '').trim();

    if (isNewerVersion(remoteVersion, APP_VERSION)) {
      availableVersion = remoteVersion;
      syncUpdateUi(`Neue Version ${remoteVersion} verfügbar (installiert: ${APP_VERSION}).`);
      if (manual) showToast(`Neue Version ${remoteVersion} gefunden!`);
      return { updateAvailable: true, remoteVersion };
    }

    availableVersion = null;
    syncUpdateUi(`Alles aktuell (${APP_VERSION}).`);
    if (manual) showToast(`App ist auf dem neuesten Stand (${APP_VERSION})`);
    return { updateAvailable: false, remoteVersion: remoteVersion || APP_VERSION };
  } catch (_) {
    if (manual) {
      syncUpdateUi(`Prüfung fehlgeschlagen (offline?). Installiert: ${APP_VERSION}.`);
      showToast('Update-Prüfung fehlgeschlagen');
    }
    return null;
  } finally {
    if (manual && checkBtn) {
      checkBtn.disabled = false;
    }
  }
}

export function initUpdater(preCleanedRefresh = false) {
  const wasRefreshed = preCleanedRefresh || cleanRefreshParamOnBoot();
  if (wasRefreshed) {
    setTimeout(() => showToast(`App frisch geladen (${APP_VERSION})`), 350);
  }

  syncUpdateUi(`Installierte Version: ${APP_VERSION}`);

  $('btnApplyUpdateBanner')?.addEventListener('click', () => {
    forceAppReload(availableVersion || '');
  });

  $('btnDismissUpdateBanner')?.addEventListener('click', () => {
    bannerDismissedFor = availableVersion;
    syncUpdateUi();
  });

  $('btnCheckUpdates')?.addEventListener('click', () => {
    checkForUpdates({ manual: true });
  });

  $('btnApplyUpdateDialog')?.addEventListener('click', () => {
    forceAppReload(availableVersion || '');
  });

  $('btnForceReloadApp')?.addEventListener('click', () => {
    forceAppReload(availableVersion || APP_VERSION);
  });

  // Automatically check when returning to the Safari tab / app
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForUpdates({ manual: false });
    }
  });

  // Initial background check shortly after boot
  setTimeout(() => {
    checkForUpdates({ manual: false });
  }, 1500);
}
