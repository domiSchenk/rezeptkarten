// ================= 3-STEP DUPLEX PRINTER CALIBRATION WIZARD =================
import { $, state, saveStorage, showToast, createDefaultPrinterCalibration } from './state.js';
import {
  FLIP_LABELS,
  getPrinterCalibration,
  clampOffset,
  clampScale,
  formatScalePct,
  formatSignedMm,
  formatCalibrationSummary,
  getBackSlotOrder,
  renderCalibrationSummary,
  renderDuplexDiagram,
  triggerDuplexTestPrint
} from './print.js';

let currentStep = 1;
let draft = createDefaultPrinterCalibration();
let printedCal = createDefaultPrinterCalibration();
let observedBehind1 = null;

function parseOffsetInput(raw, min, max) {
  const normalized = String(raw ?? '').trim().replace(',', '.').replace(/−/g, '-');
  if (normalized === '' || normalized === '-' || normalized === '+') return 0;
  return clampOffset(parseFloat(normalized), min, max);
}

function parseScaleInput(raw) {
  const normalized = String(raw ?? '').trim().replace(',', '.').replace('%', '');
  if (!normalized) return 100;
  return clampScale(parseFloat(normalized));
}

function formatOffsetInput(val) {
  const n = Number(val) || 0;
  if (Math.abs(n) < 0.05) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function formatScaleInput(val) {
  const n = clampScale(val);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function applyDraftToState(notify = false) {
  state.settings.printerCalibration = {
    flip: draft.flip,
    rotateBack180: Boolean(draft.rotateBack180),
    offsetX: clampOffset(draft.offsetX, -20, 20),
    offsetY: clampOffset(draft.offsetY, -15, 15),
    scale: clampScale(draft.scale)
  };
  saveStorage();
  renderCalibrationSummary();
  renderDuplexDiagram();
  if (notify) showToast('Drucker-Kalibrierung gespeichert!');
}

function updateWizardStepUi() {
  [1, 2, 3].forEach((step) => {
    const pane = $(`wizPane${step}`);
    if (pane) pane.hidden = step !== currentStep;
    const pill = $(`wizStepBadge${step}`);
    if (pill) {
      pill.classList.toggle('is-active', step === currentStep);
      pill.classList.toggle('is-done', step < currentStep);
      if (step === currentStep) pill.setAttribute('aria-current', 'step');
      else pill.removeAttribute('aria-current');
    }
  });

  const btnPrev = $('btnWizPrev');
  const btnNext = $('btnWizNext');
  const btnSave = $('btnWizSave');
  if (btnPrev) btnPrev.hidden = currentStep === 1;
  if (btnNext) btnNext.hidden = currentStep === 3;
  if (btnSave) btnSave.hidden = currentStep !== 3;

  syncWizardInputsFromDraft();
}

function renderAlignmentPreview() {
  const backGroup = $('wizPreviewBackRect');
  const backText = $('wizPreviewBackLabel');
  const previewMeta = $('wizPreviewMeta');
  if (!backGroup || !backText) return;

  // Map mm offset onto the SVG preview box, capped so frame stays clear of axis labels
  const dx = Math.max(-16, Math.min(16, draft.offsetX * 0.9));
  const dy = Math.max(-10, Math.min(10, draft.offsetY * 0.8));
  backGroup.setAttribute('transform', `translate(${dx.toFixed(1)}, ${dy.toFixed(1)})`);

  if (draft.rotateBack180) {
    backText.textContent = '↻ Rückseite 180° gedreht';
  } else {
    backText.textContent = '↑ OBEN · Normal (0°)';
  }

  if (previewMeta) {
    const scaleSuffix = clampScale(draft.scale) !== 100 ? ` · Skalierung ${formatScalePct(draft.scale)}` : '';
    previewMeta.textContent = `Versatz Rückseite: X ${formatSignedMm(draft.offsetX)} · Y ${formatSignedMm(draft.offsetY)}${scaleSuffix}`;
  }
}

function syncWizardInputsFromDraft() {
  const step1Summary = $('wizCurrentCalStep1');
  if (step1Summary) step1Summary.textContent = formatCalibrationSummary(draft);

  const flipSel = $('wizFlipSelect');
  if (flipSel) flipSel.value = draft.flip;

  const rotChk = $('wizRotate180');
  if (rotChk) rotChk.checked = Boolean(draft.rotateBack180);

  const inputX = $('wizOffsetX');
  if (inputX && document.activeElement !== inputX) {
    inputX.value = formatOffsetInput(draft.offsetX);
  }
  const inputY = $('wizOffsetY');
  if (inputY && document.activeElement !== inputY) {
    inputY.value = formatOffsetInput(draft.offsetY);
  }
  const inputScale = $('wizScalePct');
  if (inputScale && document.activeElement !== inputScale) {
    inputScale.value = formatScaleInput(draft.scale);
  }

  document.querySelectorAll('[data-wiz-behind1]').forEach((btn) => {
    const n = Number(btn.getAttribute('data-wiz-behind1'));
    btn.setAttribute('aria-pressed', String(observedBehind1 === n));
  });

  const flipHint = $('wizFlipAutoHint');
  if (flipHint) {
    if (observedBehind1) {
      flipHint.textContent = `Automatisch gewählt für «${observedBehind1} hinter Karte 1»: ${FLIP_LABELS[draft.flip] || draft.flip}.`;
      flipHint.hidden = false;
    } else {
      flipHint.hidden = true;
    }
  }

  // Step 3 summary fields
  const sumFlip = $('wizSummaryFlip');
  const sumRot = $('wizSummaryRotate');
  const sumX = $('wizSummaryX');
  const sumY = $('wizSummaryY');
  const sumScale = $('wizSummaryScale');
  if (sumFlip) sumFlip.textContent = FLIP_LABELS[draft.flip] || draft.flip;
  if (sumRot) sumRot.textContent = draft.rotateBack180 ? 'Um 180° gedreht' : 'Normal (0°)';
  if (sumX) sumX.textContent = `${formatSignedMm(draft.offsetX)} (lange Kante)`;
  if (sumY) sumY.textContent = `${formatSignedMm(draft.offsetY)} (kurze Kante)`;
  if (sumScale) sumScale.textContent = formatScalePct(draft.scale);

  renderAlignmentPreview();
}

export function openPrinterWizard() {
  draft = { ...getPrinterCalibration() };
  printedCal = { ...draft };
  observedBehind1 = null;
  currentStep = 1;
  const measuredEl = $('wizMeasuredWidth');
  if (measuredEl) measuredEl.value = '';
  updateWizardStepUi();
  $('printerWizardDialog')?.showModal();
}

export function initPrinterWizard() {
  $('btnOpenPrinterWizard')?.addEventListener('click', () => {
    // Sync flip from printDialog select before opening wizard
    const flipSel = $('duplexFlipSelect');
    if (flipSel) {
      state.settings.printerCalibration.flip = flipSel.value;
    }
    openPrinterWizard();
  });

  // Step 1: Print test sheet and move straight to Step 2
  $('btnWizPrintTest')?.addEventListener('click', () => {
    printedCal = { ...draft };
    observedBehind1 = null;
    applyDraftToState(false);
    currentStep = 2;
    updateWizardStepUi();
    triggerDuplexTestPrint(draft, $('chkPrintCropMarks')?.checked ?? true);
  });

  $('btnWizSkipToStep2')?.addEventListener('click', () => {
    printedCal = { ...draft };
    currentStep = 2;
    updateWizardStepUi();
  });

  // Step 2A: Quick selector "Welche Zahl liegt direkt hinter Karte 1?"
  document.querySelectorAll('[data-wiz-behind1]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const num = Number(btn.getAttribute('data-wiz-behind1'));
      observedBehind1 = num;
      const printedOrder = getBackSlotOrder('a4-duplex', printedCal.flip);
      const physicalPosBehindCard1 = printedOrder.indexOf(num - 1);
      const posToFlip = ['none', 'short', 'long', 'both'];
      if (physicalPosBehindCard1 >= 0 && posToFlip[physicalPosBehindCard1]) {
        draft.flip = posToFlip[physicalPosBehindCard1];
      }
      syncWizardInputsFromDraft();
    });
  });

  $('wizFlipSelect')?.addEventListener('change', (e) => {
    draft.flip = e.target.value;
    observedBehind1 = null;
    syncWizardInputsFromDraft();
  });

  // Step 2B: Rotate back cards 180°
  $('wizRotate180')?.addEventListener('change', (e) => {
    draft.rotateBack180 = e.target.checked;
    syncWizardInputsFromDraft();
  });

  // Step 2C: X & Y mm offset steppers (0.5 mm increments)
  const wireOffsetStepper = (key, inputId, minusId, plusId, min, max) => {
    const inputEl = $(inputId);
    const stepBy = (delta) => {
      draft[key] = clampOffset((draft[key] || 0) + delta, min, max);
      if (inputEl) inputEl.value = formatOffsetInput(draft[key]);
      syncWizardInputsFromDraft();
    };
    $(minusId)?.addEventListener('click', () => stepBy(-0.5));
    $(plusId)?.addEventListener('click', () => stepBy(0.5));
    inputEl?.addEventListener('input', (e) => {
      draft[key] = parseOffsetInput(e.target.value, min, max);
      renderAlignmentPreview();
    });
    inputEl?.addEventListener('blur', (e) => {
      draft[key] = parseOffsetInput(e.target.value, min, max);
      e.target.value = formatOffsetInput(draft[key]);
      syncWizardInputsFromDraft();
    });
  };

  wireOffsetStepper('offsetX', 'wizOffsetX', 'btnWizXMinus', 'btnWizXPlus', -20, 20);
  wireOffsetStepper('offsetY', 'wizOffsetY', 'btnWizYMinus', 'btnWizYPlus', -15, 15);

  // Step 2D: Optional scale correction (%) + measured width calculator (target: 120 mm)
  const scaleInput = $('wizScalePct');
  const stepScale = (delta) => {
    draft.scale = clampScale((draft.scale || 100) + delta);
    if (scaleInput) scaleInput.value = formatScaleInput(draft.scale);
    syncWizardInputsFromDraft();
  };
  $('btnWizScaleMinus')?.addEventListener('click', () => stepScale(-0.5));
  $('btnWizScalePlus')?.addEventListener('click', () => stepScale(0.5));
  scaleInput?.addEventListener('input', (e) => {
    draft.scale = parseScaleInput(e.target.value);
    renderAlignmentPreview();
  });
  scaleInput?.addEventListener('blur', (e) => {
    draft.scale = parseScaleInput(e.target.value);
    e.target.value = formatScaleInput(draft.scale);
    syncWizardInputsFromDraft();
  });

  $('btnWizCalcScale')?.addEventListener('click', () => {
    const raw = String($('wizMeasuredWidth')?.value || '').trim().replace(',', '.');
    const measured = parseFloat(raw);
    if (!Number.isFinite(measured) || measured < 80 || measured > 160) {
      showToast('Bitte gemessene Breite in mm eingeben (z. B. 110)');
      return;
    }
    const baseScale = clampScale(printedCal.scale || 100);
    draft.scale = clampScale(baseScale * (120 / measured));
    if (scaleInput) scaleInput.value = formatScaleInput(draft.scale);
    syncWizardInputsFromDraft();
    showToast(`Skalierung auf ${formatScalePct(draft.scale)} berechnet`);
  });

  // Step 3: Verification test print
  $('btnWizVerifyPrint')?.addEventListener('click', () => {
    applyDraftToState(false);
    printedCal = { ...draft };
    observedBehind1 = null;
    triggerDuplexTestPrint(draft, $('chkPrintCropMarks')?.checked ?? true);
  });

  // Reset calibration
  $('btnWizReset')?.addEventListener('click', () => {
    draft = createDefaultPrinterCalibration();
    printedCal = { ...draft };
    observedBehind1 = null;
    const measuredEl = $('wizMeasuredWidth');
    if (measuredEl) measuredEl.value = '';
    syncWizardInputsFromDraft();
    showToast('Kalibrierung auf Standard zurückgesetzt');
  });

  // Wizard footer navigation
  $('btnWizPrev')?.addEventListener('click', () => {
    if (currentStep > 1) {
      currentStep -= 1;
      updateWizardStepUi();
    }
  });

  $('btnWizNext')?.addEventListener('click', () => {
    if (currentStep < 3) {
      currentStep += 1;
      updateWizardStepUi();
    }
  });

  $('btnWizSave')?.addEventListener('click', () => {
    applyDraftToState(true);
    $('printerWizardDialog')?.close();
  });
}
