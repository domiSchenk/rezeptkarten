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
  fetchRepoRecipes, downloadMarkdownFile
} from './markdown.js';
import { captureScaleBase } from './scaler.js';
import { computeCardScale, renderPreview } from './card-renderer.js';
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

async function loadRepoRecipes(notify = false) {
  const loaded = await fetchRepoRecipes();
  state.repoRecipes = loaded;
  renderRepoRecipes();
  updateCollectionCountBadge();
  if (notify) showToast(`${loaded.length} Repo-Rezept${loaded.length === 1 ? '' : 'e'} geladen`);
}

function wireEvents() {
  initDialogFallbacks();
  wireMobileMenu();
  wireServingsControls();
  wirePhotoInteractions();
  initBeforePrintFallback();
  initShoppingList();

  $('inputCollectionSearch')?.addEventListener('input', () => {
    renderRepoRecipes();
    renderCollection();
  });

  // View mode switcher
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.getAttribute('data-view');
      state.settings.view = view;
      document.querySelectorAll('[data-view]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      $('slotFront').hidden = view === 'back';
      $('slotBack').hidden = view === 'front';
      saveStorage();
      requestAnimationFrame(() => computeCardScale($('frontCard'), $('backCard'), state.settings.density));
    });
  });

  // Editor tabs
  const tabs = [
    { btn: 'tabBtnFront', panel: 'panelFront' },
    { btn: 'tabBtnBack', panel: 'panelBack' },
    { btn: 'tabBtnCollection', panel: 'panelCollection' }
  ];
  tabs.forEach(({ btn, panel }) => {
    $(btn).addEventListener('click', () => {
      tabs.forEach((t) => {
        $(t.btn).setAttribute('aria-selected', String(t.btn === btn));
        $(t.panel).hidden = t.panel !== panel;
      });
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

  // Back ingredients toggle & manual edit
  $('chkAutoBackIng').addEventListener('change', (e) => {
    state.recipe.autoBackIngredients = e.target.checked;
    if (!e.target.checked && !state.recipe.manualBackIngredients.trim()) {
      state.recipe.manualBackIngredients = getBackIngredientsList({ ...state.recipe, autoBackIngredients: true })
        .map((i) => (i.divider ? '---' : i.name))
        .join('\n');
      $('inputManualBackIng').value = state.recipe.manualBackIngredients;
    }
    renderPreview();
  });

  $('inputManualBackIng').addEventListener('input', (e) => {
    state.recipe.manualBackIngredients = e.target.value;
    renderPreview();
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
  $('btnNewCard').addEventListener('click', () => {
    state.recipe = createBlankRecipe();
    clearRecipeUrl();
    syncFormFromRecipe();
    showToast('Neues Rezept erstellt');
  });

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

  // Export dialog (Markdown + 300 DPI PNG)
  $('btnOpenExport').addEventListener('click', () => $('exportDialog').showModal());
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
loadRepoRecipes(false);
