// ================= APP ENTRY POINT, EVENT WIRING & BOOT =================
import {
  $, state, clone, createBlankRecipe, clearRecipeUrl,
  loadStorage, saveStorage, showToast, triggerDownload, copyText
} from './state.js';
import {
  ingredientsToBulkText, parseBulkIngredients, getBackIngredientsList,
  parseRecipeFromSearchOrHash, buildShareQueryUrl, buildAiPrompt
} from './parser.js';
import {
  recipeToMarkdown, parseMarkdownRecipe, parseRawRecipeText,
  fetchRepoRecipes, downloadMarkdownFile, getBulkExportRecipes, exportRecipesZip
} from './markdown.js';
import { captureScaleBase } from './scaler.js';
import { computeCardScale, renderPreview, getAutoBackIngredientsText } from './card-renderer.js';
import { downloadPng } from './canvas-export.js';
import {
  renderPrintDialogOptions, renderDuplexDiagram, renderCalibrationSummary,
  executePrint, initBeforePrintFallback
} from './print.js';
import { initPrinterWizard } from './printer-wizard.js';
import { buildBookmarkletCode } from './bookmarklet.js';
import { RELEASE_NOTES, renderReleaseNotes } from './releases.js';
import { cleanRefreshParamOnBoot, checkForUpdates, initUpdater } from './updater.js';
import {
  syncFormFromRecipe, renderIngredientEditor, renderStepsEditor,
  renderRepoRecipes, renderCollection, updateCollectionCountBadge, saveCurrentToCollection,
  wireServingsControls, wirePhotoInteractions
} from './editor.js';
import { initShoppingList } from './shopping-list.js';

function initDialogFallbacks() {
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
      dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
    }
  }
  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-close-dialog');
      $(id)?.close();
    });
  });
}

function syncTopbarHeight() {
  const topbar = $('appTopbar');
  if (!topbar) return;
  const update = () => {
    document.documentElement.style.setProperty('--topbar-height', `${Math.ceil(topbar.offsetHeight)}px`);
  };
  update();
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(update).observe(topbar);
  }
}

function wireMobileMenu() {
  const btnMobileMenu = $('btnMobileMenu');
  const topbarActions = $('topbarActions');
  const mobileMenuBackdrop = $('mobileMenuBackdrop');
  if (!btnMobileMenu || !topbarActions) return;

  const setMobileMenuOpen = (open) => {
    topbarActions.classList.toggle('is-open', open);
    if (mobileMenuBackdrop) mobileMenuBackdrop.classList.toggle('is-open', open);
    btnMobileMenu.setAttribute('aria-expanded', String(open));
    btnMobileMenu.setAttribute('aria-label', open ? 'Menü schliessen' : 'Menü öffnen');
    const hIcon = btnMobileMenu.querySelector('.icon-hamburger');
    const cIcon = btnMobileMenu.querySelector('.icon-close');
    if (hIcon) hIcon.toggleAttribute('hidden', open);
    if (cIcon) cIcon.toggleAttribute('hidden', !open);
  };

  btnMobileMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    setMobileMenuOpen(!topbarActions.classList.contains('is-open'));
  });
  if (mobileMenuBackdrop) {
    mobileMenuBackdrop.addEventListener('click', () => setMobileMenuOpen(false));
  }
  topbarActions.querySelectorAll('button').forEach((b) => {
    if (b.id === 'btnMoreMenu') return;
    b.addEventListener('click', () => setMobileMenuOpen(false));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && topbarActions.classList.contains('is-open')) {
      setMobileMenuOpen(false);
    }
  });

  // Prevent iOS Safari pinch-zoom on the page itself (allow gestures inside photo pane)
  document.addEventListener('gesturestart', (e) => {
    if (!e.target?.closest?.('#photoDropTarget')) e.preventDefault();
  }, { passive: false });
}

function wireMoreMenu() {
  const trigger = $('btnMoreMenu');
  const popover = $('moreMenuPopover');
  if (!trigger || !popover) return;

  const mobileMq = window.matchMedia('(max-width: 820px)');
  const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  const supportsAnchor = typeof CSS !== 'undefined' && CSS.supports('position-area', 'block-end');

  const positionFallback = () => {
    if (mobileMq.matches || supportsAnchor) return;
    const rect = trigger.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    const margin = 8;
    const gap = 6;
    let top = rect.bottom + gap;
    if (top + popRect.height > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - popRect.height - gap);
    }
    let left = rect.right - popRect.width;
    left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));
    popover.style.top = `${Math.round(top)}px`;
    popover.style.left = `${Math.round(left)}px`;
  };

  const closeMenu = () => {
    if (supportsPopover) {
      if (popover.hasAttribute('popover') && popover.matches(':popover-open')) {
        popover.hidePopover();
      }
    } else if (popover.classList.contains('is-open')) {
      popover.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
    }
  };

  const syncPopoverMode = () => {
    if (mobileMq.matches) {
      closeMenu();
      popover.removeAttribute('popover');
      popover.style.top = '';
      popover.style.left = '';
      trigger.setAttribute('aria-expanded', 'false');
    } else {
      if (!popover.hasAttribute('popover')) {
        popover.setAttribute('popover', 'auto');
      }
    }
  };

  syncPopoverMode();
  if (typeof mobileMq.addEventListener === 'function') {
    mobileMq.addEventListener('change', syncPopoverMode);
  } else if (typeof mobileMq.addListener === 'function') {
    mobileMq.addListener(syncPopoverMode);
  }

  if (supportsPopover) {
    popover.addEventListener('toggle', (e) => {
      const open = e.newState === 'open';
      trigger.setAttribute('aria-expanded', String(open));
      if (open && !supportsAnchor) {
        requestAnimationFrame(positionFallback);
      }
    });
  } else {
    trigger.addEventListener('click', (e) => {
      if (mobileMq.matches) return;
      e.stopPropagation();
      const willOpen = !popover.classList.contains('is-open');
      popover.classList.toggle('is-open', willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) requestAnimationFrame(positionFallback);
    });
    document.addEventListener('click', (e) => {
      if (popover.classList.contains('is-open') && !popover.contains(e.target) && e.target !== trigger) {
        closeMenu();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && popover.classList.contains('is-open')) {
        closeMenu();
        trigger.focus();
      }
    });
  }

  popover.querySelectorAll('button').forEach((item) => {
    item.addEventListener('click', () => {
      closeMenu();
    });
  });

  window.addEventListener('resize', () => {
    if (!supportsAnchor && !mobileMq.matches) {
      const isOpen = supportsPopover
        ? (popover.hasAttribute('popover') && popover.matches(':popover-open'))
        : popover.classList.contains('is-open');
      if (isOpen) positionFallback();
    }
  });
}

async function loadRepoRecipes(notify = false) {
  const loaded = await fetchRepoRecipes();
  state.repoRecipes = loaded;
  renderRepoRecipes();
  updateCollectionCountBadge();
  if (notify) showToast(`${loaded.length} Repo-Rezept${loaded.length === 1 ? '' : 'e'} geladen`);
}

const EDITOR_TABS = [
  { key: 'front', btn: 'tabBtnFront', panel: 'panelFront' },
  { key: 'back', btn: 'tabBtnBack', panel: 'panelBack' }
];

function setEditorTab(tabKey, { syncPreview = true, focusTab = false } = {}) {
  const normalized = tabKey === 'back' ? 'back' : 'front';
  EDITOR_TABS.forEach((t) => {
    const active = t.key === normalized;
    const btnEl = $(t.btn);
    if (btnEl) {
      btnEl.setAttribute('aria-selected', String(active));
      btnEl.tabIndex = active ? 0 : -1;
      if (active && focusTab) btnEl.focus();
    }
    const panelEl = $(t.panel);
    if (panelEl) panelEl.hidden = !active;
  });

  // Keep preview in sync whenever not showing both sides simultaneously
  if (syncPreview && state.settings.view !== 'both' && state.settings.view !== normalized) {
    setPreviewView(normalized, { syncEditor: false, persist: true });
  }
}

function setPreviewView(view, { syncEditor = true, persist = true } = {}) {
  const normalized = (view === 'front' || view === 'back') ? view : 'both';
  state.settings.view = normalized;
  document.querySelectorAll('[data-view]').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === normalized))
  );
  $('slotFront').hidden = normalized === 'back';
  $('slotBack').hidden = normalized === 'front';

  if (syncEditor && normalized !== 'both') {
    setEditorTab(normalized, { syncPreview: false });
  }

  if (persist) saveStorage();
  requestAnimationFrame(() => computeCardScale($('frontCard'), $('backCard'), state.settings.density));
}

function wireEvents() {
  initDialogFallbacks();
  syncTopbarHeight();
  wireMobileMenu();
  wireMoreMenu();
  wireServingsControls();
  wirePhotoInteractions();
  initBeforePrintFallback();
  initShoppingList();

  $('btnOpenRecipes')?.addEventListener('click', () => {
    renderRepoRecipes();
    renderCollection();
    $('recipesDialog')?.showModal();
  });

  $('inputCollectionSearch')?.addEventListener('input', () => {
    renderRepoRecipes();
    renderCollection();
  });

  // View mode switcher (syncs editor tab unless "Beide Seiten" is selected)
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.getAttribute('data-view');
      setPreviewView(view, { syncEditor: view !== 'both', persist: true });
    });
  });

  // Editor tabs (syncs preview side unless "Beide Seiten" is active)
  EDITOR_TABS.forEach(({ key, btn }, idx) => {
    const btnEl = $(btn);
    if (!btnEl) return;
    btnEl.addEventListener('click', () => {
      setEditorTab(key, { syncPreview: state.settings.view !== 'both' });
    });
    btnEl.addEventListener('keydown', (e) => {
      let nextIdx = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % EDITOR_TABS.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + EDITOR_TABS.length) % EDITOR_TABS.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = EDITOR_TABS.length - 1;
      if (nextIdx !== null) {
        e.preventDefault();
        setEditorTab(EDITOR_TABS[nextIdx].key, {
          syncPreview: state.settings.view !== 'both',
          focusTab: true
        });
      }
    });
  });

  // Card styling controls
  $('densitySelect').addEventListener('change', (e) => {
    state.settings.density = e.target.value;
    renderPreview();
  });
  $('minimalInkToggle').addEventListener('change', (e) => {
    state.settings.minimalInk = e.target.checked;
    renderPreview();
  });
  $('frameToggle').addEventListener('change', (e) => {
    state.settings.showFrame = e.target.checked;
    renderPreview();
  });

  // Core recipe text inputs
  $('inputTitle').addEventListener('input', (e) => { state.recipe.title = e.target.value; renderPreview(); });
  $('inputTip').addEventListener('input', (e) => { state.recipe.tip = e.target.value; renderPreview(); });

  // Ingredients add / divider / bulk toggle
  $('btnAddIng').addEventListener('click', () => {
    state.recipe.ingredients.push({ amount: '', name: '' });
    renderIngredientEditor();
    captureScaleBase();
    renderPreview();
    const inputs = $('ingEditorList').querySelectorAll('input');
    if (inputs.length >= 2) inputs[inputs.length - 2].focus();
  });

  $('btnAddDivider').addEventListener('click', () => {
    state.recipe.ingredients.push({ divider: true });
    renderIngredientEditor();
    captureScaleBase();
    renderPreview();
  });

  $('btnToggleBulkIng').addEventListener('click', () => {
    const isBulk = !$('ingBulkWrap').hidden;
    if (!isBulk) {
      $('inputBulkIng').value = ingredientsToBulkText(state.recipe.ingredients);
      $('ingStructuredWrap').hidden = true;
      $('ingBulkWrap').hidden = false;
      $('btnToggleBulkIng').textContent = 'Zur Listenansicht';
    } else {
      $('ingStructuredWrap').hidden = false;
      $('ingBulkWrap').hidden = true;
      $('btnToggleBulkIng').textContent = 'Als Text bearbeiten';
    }
  });

  $('btnApplyBulkIng').addEventListener('click', () => {
    state.recipe.ingredients = parseBulkIngredients($('inputBulkIng').value);
    $('ingStructuredWrap').hidden = false;
    $('ingBulkWrap').hidden = true;
    $('btnToggleBulkIng').textContent = 'Als Text bearbeiten';
    renderIngredientEditor();
    captureScaleBase();
    renderPreview();
    showToast('Zutaten übernommen');
  });

  // Back ingredients toggle, manual edit & reset to automatic
  $('chkAutoBackIng').addEventListener('change', (e) => {
    state.recipe.autoBackIngredients = e.target.checked;
    if (!e.target.checked && !state.recipe.manualBackIngredients.trim()) {
      state.recipe.manualBackIngredients = getAutoBackIngredientsText(state.recipe);
      $('inputManualBackIng').value = state.recipe.manualBackIngredients;
    }
    renderPreview();
  });

  $('inputManualBackIng').addEventListener('input', (e) => {
    state.recipe.manualBackIngredients = e.target.value;
    renderPreview();
  });

  $('btnResetBackIng')?.addEventListener('click', () => {
    state.recipe.autoBackIngredients = true;
    state.recipe.manualBackIngredients = '';
    $('chkAutoBackIng').checked = true;
    $('inputManualBackIng').value = '';
    renderPreview();
    showToast('Zutatenliste wieder auf «Automatisch» zurückgesetzt');
  });

  $('btnReloadBackIngFromFront')?.addEventListener('click', () => {
    state.recipe.manualBackIngredients = getAutoBackIngredientsText(state.recipe);
    $('inputManualBackIng').value = state.recipe.manualBackIngredients;
    renderPreview();
    showToast('Zutatenliste auf Stand «Automatisch» geladen');
  });

  // Steps add
  $('btnAddStep').addEventListener('click', () => {
    state.recipe.steps.push('');
    renderStepsEditor();
    renderPreview();
    const tas = $('stepEditorList').querySelectorAll('textarea');
    if (tas.length) tas[tas.length - 1].focus();
  });

  // New / Save card
  const startNewRecipe = () => {
    state.recipe = createBlankRecipe();
    clearRecipeUrl();
    syncFormFromRecipe();
    $('recipesDialog')?.close();
    showToast('Neues Rezept erstellt');
  };
  $('btnNewCard').addEventListener('click', startNewRecipe);
  $('btnNewCardFromDialog')?.addEventListener('click', startNewRecipe);

  $('btnSaveCard').addEventListener('click', () => saveCurrentToCollection(true));

  // Repo reload & .md file import
  $('btnReloadRepo').addEventListener('click', () => loadRepoRecipes(true));
  $('btnImportMd').addEventListener('click', () => $('inputMdFile').click());
  $('inputMdFile').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.recipe = parseMarkdownRecipe(String(reader.result || ''), file.name);
      clearRecipeUrl();
      syncFormFromRecipe();
      $('recipesDialog')?.close();
      showToast(`«${state.recipe.title}» aus ${file.name} geladen`);
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // JSON backup export/import
  $('btnExportJson').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.collection, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'rezeptkarten-sammlung.json');
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Sammlung als JSON exportiert');
  });

  $('btnImportJson').addEventListener('click', () => $('inputJsonFile').click());
  $('inputJsonFile').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const arr = JSON.parse(reader.result);
        if (Array.isArray(arr) && arr.length) {
          state.collection = arr;
          state.recipe = clone(arr[0]);
          clearRecipeUrl();
          saveStorage();
          syncFormFromRecipe();
          $('recipesDialog')?.close();
          showToast(`${arr.length} Karten geladen`);
        }
      } catch (_) {
        showToast('Ungültige JSON-Datei');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // Import modal (100% static / GitHub Pages)
  const refreshAiPreview = () => {
    $('aiPromptPreview').textContent = buildAiPrompt($('inputBaseUrlForAi').value, $('inputAiRecipeUrl').value);
  };

  const refreshBookmarklet = () => {
    const code = buildBookmarkletCode($('inputBookmarkletBaseUrl').value);
    $('bookmarkletLink').setAttribute('href', code);
  };

  $('btnOpenImport').addEventListener('click', () => {
    const cleanHref = window.location.href.split('?')[0].split('#')[0];
    if (!$('inputBaseUrlForAi').value) $('inputBaseUrlForAi').value = cleanHref;
    if (!$('inputBookmarkletBaseUrl').value) $('inputBookmarkletBaseUrl').value = cleanHref;
    refreshAiPreview();
    refreshBookmarklet();
    $('importDialog').showModal();
  });

  $('inputBaseUrlForAi').addEventListener('input', () => {
    $('inputBookmarkletBaseUrl').value = $('inputBaseUrlForAi').value;
    refreshAiPreview();
    refreshBookmarklet();
  });
  $('inputAiRecipeUrl').addEventListener('input', refreshAiPreview);
  $('inputBookmarkletBaseUrl').addEventListener('input', () => {
    $('inputBaseUrlForAi').value = $('inputBookmarkletBaseUrl').value;
    refreshBookmarklet();
    refreshAiPreview();
  });

  document.querySelectorAll('[data-import-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-import-tab');
      document.querySelectorAll('[data-import-tab]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      $('importPaneAi').hidden = tab !== 'ai';
      $('importPaneBookmarklet').hidden = tab !== 'bookmarklet';
      $('importPaneText').hidden = tab !== 'text';
      if (tab === 'ai') refreshAiPreview();
      if (tab === 'bookmarklet') refreshBookmarklet();
    });
  });

  $('bookmarkletLink').addEventListener('click', (e) => {
    e.preventDefault();
    showToast('Ziehe diesen Button in deine Lesezeichenleiste!');
  });

  $('btnCopyBookmarklet').addEventListener('click', async () => {
    const code = buildBookmarkletCode($('inputBookmarkletBaseUrl').value);
    await copyText(code, 'Bookmarklet-Code kopiert! Als neue Lesezeichen-URL speichern.');
  });

  $('btnCopyAiPrompt').addEventListener('click', async () => {
    await copyText($('aiPromptPreview').textContent, 'AI-Prompt kopiert!');
  });

  $('btnCopyShareLink').addEventListener('click', async () => {
    const link = buildShareQueryUrl(state.recipe, $('inputBaseUrlForAi').value);
    await copyText(link, 'Query-Link für diese Karte kopiert!');
  });

  $('btnLoadQueryUrl').addEventListener('click', () => {
    const raw = $('inputPasteQueryUrl').value.trim();
    const parsed = parseRecipeFromSearchOrHash(raw);
    if (!parsed) {
      showToast('Keine gültigen Query-Parameter gefunden');
      return;
    }
    state.recipe = parsed;
    clearRecipeUrl();
    syncFormFromRecipe();
    $('importDialog').close();
    showToast(`«${parsed.title}» aus Query-Link geladen!`);
  });

  $('btnParseRawText').addEventListener('click', () => {
    const raw = $('inputRawPaste').value.trim();
    if (!raw) { showToast('Bitte zuerst Text, Markdown oder HTML einfügen'); return; }
    state.recipe = parseRawRecipeText(raw);
    clearRecipeUrl();
    syncFormFromRecipe();
    $('importDialog').close();
    showToast(`«${state.recipe.title}» übernommen!`);
  });

  // Print dialog with per-slot recipe selection, live duplex preview & calibration wizard
  initPrinterWizard();
  $('btnOpenPrint').addEventListener('click', () => {
    renderCalibrationSummary();
    renderPrintDialogOptions();
    $('printDialog').showModal();
  });
  document.querySelectorAll('input[name="printMode"]').forEach((radio) => {
    radio.addEventListener('change', renderPrintDialogOptions);
  });
  $('duplexFlipSelect').addEventListener('change', (e) => {
    state.settings.printerCalibration.flip = e.target.value;
    saveStorage();
    renderCalibrationSummary();
    renderDuplexDiagram();
  });
  $('btnFillAllCurrent').addEventListener('click', () => {
    state.printSlots = ['current', 'current', 'current', 'current'];
    renderPrintDialogOptions();
  });
  $('btnConfirmPrint').addEventListener('click', executePrint);

  // Share Recipe dialog
  const refreshShareDialog = () => {
    const includeCrop = $('chkSharePhotoCrop').checked;
    const link = buildShareQueryUrl(state.recipe, undefined, { includeCrop });
    $('shareLinkInput').value = link;
    $('btnTestShareLink').href = link;
    $('sharePhotoWarning').hidden = !(state.recipe.image && state.recipe.image.startsWith('data:'));
    $('btnNativeShare').hidden = !navigator.share;
  };

  $('btnOpenShare').addEventListener('click', () => {
    refreshShareDialog();
    $('shareDialog').showModal();
  });
  $('chkSharePhotoCrop').addEventListener('change', refreshShareDialog);
  $('btnCopyGeneratedShareLink').addEventListener('click', () => {
    copyText($('shareLinkInput').value, 'Rezept-Link in Zwischenablage kopiert!');
  });
  $('btnNativeShare').addEventListener('click', async () => {
    const url = $('shareLinkInput').value;
    try {
      await navigator.share({
        title: state.recipe.title || 'Rezeptkarte',
        text: `Rezeptkarte: ${state.recipe.title || 'Rezept'}`,
        url
      });
    } catch (_) {}
  });

  // Release Notes & Updates dialog
  const versionBtn = $('appVersion');
  if (versionBtn && RELEASE_NOTES.length) {
    versionBtn.textContent = RELEASE_NOTES[0].version;
    versionBtn.addEventListener('click', () => {
      renderReleaseNotes();
      $('releaseNotesDialog').showModal();
      checkForUpdates({ manual: false });
    });
  }

  // Export dialog (Bulk Repo ZIP, Markdown & 300 DPI PNG)
  const refreshZipExportSummary = () => {
    const summaryEl = $('zipExportSummary');
    if (!summaryEl) return;
    const includeRepo = $('chkZipIncludeRepo')?.checked !== false;
    const list = getBulkExportRecipes({ includeRepo });
    const withPhoto = list.filter(({ card }) => Boolean((card?.image || '').trim())).length;
    summaryEl.textContent = `${list.length} Rezept${list.length === 1 ? '' : 'e'} (${withPhoto} mit Bild) + recipes/index.json`;
  };

  const runZipExport = async (btn, includeRepo) => {
    if (!btn || btn.disabled) return;
    const labelEl = btn.querySelector('span') || btn;
    const origText = labelEl.textContent;
    btn.disabled = true;
    labelEl.textContent = 'Erstelle ZIP…';
    try {
      await exportRecipesZip({ includeRepo });
    } finally {
      btn.disabled = false;
      labelEl.textContent = origText;
    }
  };

  $('btnOpenExport').addEventListener('click', () => {
    refreshZipExportSummary();
    $('exportDialog').showModal();
  });
  $('chkZipIncludeRepo')?.addEventListener('change', refreshZipExportSummary);
  $('btnDownloadZipAll')?.addEventListener('click', () => {
    const includeRepo = $('chkZipIncludeRepo')?.checked !== false;
    runZipExport($('btnDownloadZipAll'), includeRepo);
  });
  $('btnRecipesExportZip')?.addEventListener('click', () => {
    runZipExport($('btnRecipesExportZip'), true);
  });
  $('btnDownloadMd').addEventListener('click', () => downloadMarkdownFile(false));
  $('btnDownloadMdAndImg').addEventListener('click', () => downloadMarkdownFile(true));
  $('btnCopyMd').addEventListener('click', () => copyText(recipeToMarkdown(state.recipe), 'Markdown kopiert!'));
  $('btnDownloadBothPng').addEventListener('click', () => downloadPng('both'));
  $('btnDownloadFrontPng').addEventListener('click', () => downloadPng('front'));
  $('btnDownloadBackPng').addEventListener('click', () => downloadPng('back'));

  // Re-check auto-fit on resize
  const ro = new ResizeObserver(() => {
    computeCardScale($('frontCard'), $('backCard'), state.settings.density);
  });
  ro.observe($('frontCard'));
  ro.observe($('backCard'));
}

// ================= BOOT =================
const wasRefreshed = cleanRefreshParamOnBoot();
loadStorage();

// Check URL query params or hash on startup!
const fromUrl = parseRecipeFromSearchOrHash(window.location.search) || parseRecipeFromSearchOrHash(window.location.hash);
if (fromUrl) {
  state.recipe = fromUrl;
  state.importedFromUrl = true;
  setTimeout(() => showToast(`«${fromUrl.title}» aus URL-Parametern geladen`), 300);
}

wireEvents();
initUpdater(wasRefreshed);
syncFormFromRecipe();
setPreviewView(state.settings.view || 'both', {
  syncEditor: state.settings.view !== 'both',
  persist: false
});
loadRepoRecipes(false);
