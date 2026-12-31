// ================= PRINT BUILDER, DUPLEX DIAGRAM, CALIBRATION & RECIPE SLOT PICKER =================
import { $, state, clone, saveStorage, createDefaultPrinterCalibration } from './state.js';
import { renderCardDataIntoDom } from './card-renderer.js';

export const FLIP_LABELS = {
  short: 'Kurze Kante',
  long: 'Lange Kante',
  none: 'Nicht gespiegelt (1:1)',
  both: 'Diagonal (beide Achsen)'
};

export function getPrinterCalibration() {
  const base = createDefaultPrinterCalibration();
  const cur = state.settings?.printerCalibration || {};
  const flip = Object.prototype.hasOwnProperty.call(FLIP_LABELS, cur.flip) ? cur.flip : base.flip;
  return {
    flip,
    rotateBack180: Boolean(cur.rotateBack180),
    offsetX: clampOffset(cur.offsetX, -20, 20),
    offsetY: clampOffset(cur.offsetY, -15, 15),
    scale: clampScale(cur.scale)
  };
}

export function clampOffset(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.max(min, Math.min(max, n));
  return Math.round(clamped * 2) / 2; // 0.5 mm precision
}

export function clampScale(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 100;
  const clamped = Math.max(85, Math.min(120, n));
  return Math.round(clamped * 10) / 10; // 0.1 % precision
}

export function formatScalePct(val) {
  const n = clampScale(val);
  return `${Number.isInteger(n) ? n : n.toFixed(1)} %`;
}

export function formatSignedMm(val) {
  const n = Number(val) || 0;
  if (Math.abs(n) < 0.05) return '0 mm';
  const sign = n > 0 ? '+' : '−';
  const abs = Math.abs(n);
  const str = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return `${sign}${str} mm`;
}

export function formatCalibrationSummary(cal = getPrinterCalibration()) {
  const flipTxt = FLIP_LABELS[cal.flip] || cal.flip;
  const rotTxt = cal.rotateBack180 ? '180° gedreht' : '0°';
  const scale = clampScale(cal.scale);
  const isDefault = cal.flip === 'short' && !cal.rotateBack180 && cal.offsetX === 0 && cal.offsetY === 0 && scale === 100;
  if (isDefault) {
    return 'Standard (Kurze Kante · 0° · 0 mm · 100 %)';
  }
  const scalePart = scale !== 100 ? ` · ${formatScalePct(scale)}` : '';
  return `${flipTxt} · ${rotTxt} · X ${formatSignedMm(cal.offsetX)} · Y ${formatSignedMm(cal.offsetY)}${scalePart}`;
}

export function renderCalibrationSummary() {
  const cal = getPrinterCalibration();
  const summaryEl = $('calibrationSummaryText');
  if (summaryEl) {
    summaryEl.textContent = formatCalibrationSummary(cal);
  }
  const flipSel = $('duplexFlipSelect');
  if (flipSel && flipSel.value !== cal.flip) {
    flipSel.value = cal.flip;
  }
}

export function getAllSelectableRecipes() {
  const options = [
    { key: 'current', label: `Aktuelle Karte: ${state.recipe.title || 'Ohne Titel'}`, recipe: state.recipe }
  ];
  state.repoRecipes.forEach((r, i) => {
    options.push({ key: `repo:${i}`, label: `[Repo] ${r.title || 'Ohne Titel'}`, recipe: r });
  });
  state.collection.forEach((r, i) => {
    options.push({ key: `local:${i}`, label: `[Lokal] ${r.title || 'Ohne Titel'}`, recipe: r });
  });
  return options;
}

export function resolvePrintSlotRecipe(slotKey) {
  if (!slotKey || slotKey === 'empty') return null;
  const found = getAllSelectableRecipes().find((o) => o.key === slotKey);
  return found ? clone(found.recipe) : clone(state.recipe);
}

export function getBackSlotOrder(mode, flip) {
  if (mode === 'a4-portrait-duplex') {
    // Centered 1x3 on A4 Portrait: standard Long-Edge duplex maps [0,1,2] -> [0,1,2] directly!
    return [0, 1, 2];
  }
  // 2x2 on A4 Landscape: Front is [0, 1] / [2, 3]
  if (flip === 'short') return [1, 0, 3, 2]; // Left <-> Right (book flip)
  if (flip === 'long') return [2, 3, 0, 1];  // Top <-> Bottom (calendar flip)
  if (flip === 'both') return [3, 2, 1, 0];  // Diagonal 180° slot swap
  return [0, 1, 2, 3];                       // 1:1 no mirroring
}

export function renderPrintDialogOptions() {
  const mode = document.querySelector('input[name="printMode"]:checked')?.value || 'single-card';
  const isTest = mode === 'a4-duplex-test';
  const isMulti = mode === 'a4-duplex' || mode === 'a4-portrait-duplex' || isTest;
  $('duplexOptions').hidden = !isMulti;

  const confirmBtn = $('btnConfirmPrint');
  if (confirmBtn) {
    confirmBtn.textContent = isTest ? 'Testdruck starten / PDF sichern' : 'Jetzt drucken / PDF sichern';
  }

  if (!isMulti) return;

  const isPortrait3 = mode === 'a4-portrait-duplex';
  $('duplexFlipField').hidden = isPortrait3;
  const slotsSection = $('printSlotsSection');
  if (slotsSection) slotsSection.hidden = isTest;

  renderCalibrationSummary();

  if (!isTest) {
    const slotLabels = isPortrait3
      ? ['Platz 1 (Oben)', 'Platz 2 (Mitte)', 'Platz 3 (Unten)']
      : ['Platz 1 (Oben links)', 'Platz 2 (Oben rechts)', 'Platz 3 (Unten links)', 'Platz 4 (Unten rechts)'];

    const options = getAllSelectableRecipes();
    const grid = $('printSlotsGrid');
    grid.className = 'print-slots-grid' + (isPortrait3 ? ' cols-1' : '');
    grid.innerHTML = '';

    slotLabels.forEach((lbl, idx) => {
      const field = document.createElement('div');
      field.className = 'field';
      field.style.marginBlockEnd = '0';

      const labelEl = document.createElement('label');
      labelEl.setAttribute('for', `printSlot_${idx}`);
      labelEl.textContent = lbl;

      const sel = document.createElement('select');
      sel.id = `printSlot_${idx}`;
      sel.className = 'input';
      sel.style.padding = '0.38rem 0.55rem';
      sel.style.fontSize = '0.82rem';

      options.forEach((opt) => {
        const o = document.createElement('option');
        o.value = opt.key;
        o.textContent = opt.label;
        sel.appendChild(o);
      });
      const emptyOpt = document.createElement('option');
      emptyOpt.value = 'empty';
      emptyOpt.textContent = '— Leer lassen —';
      sel.appendChild(emptyOpt);

      const currentKey = state.printSlots[idx] || 'current';
      sel.value = (currentKey === 'empty' || options.some((o) => o.key === currentKey)) ? currentKey : 'current';
      state.printSlots[idx] = sel.value;

      sel.addEventListener('change', (e) => {
        state.printSlots[idx] = e.target.value;
        renderDuplexDiagram();
      });

      field.append(labelEl, sel);
      grid.appendChild(field);
    });
  }

  renderDuplexDiagram();
}

export function renderDuplexDiagram() {
  const mode = document.querySelector('input[name="printMode"]:checked')?.value || 'a4-duplex';
  const isPortrait3 = mode === 'a4-portrait-duplex';
  const isTest = mode === 'a4-duplex-test';
  const flip = $('duplexFlipSelect').value;
  const cal = getPrinterCalibration();
  const count = isPortrait3 ? 3 : 4;
  const backOrder = getBackSlotOrder(mode, flip);
  const rotSuffix = (!isPortrait3 && cal.rotateBack180) ? ' ↻180°' : '';

  const mkGrid = (title, items) => {
    const box = document.createElement('div');
    box.className = 'duplex-diagram-box';
    const h = document.createElement('div');
    h.className = 'duplex-diagram-title';
    h.textContent = title;
    const g = document.createElement('div');
    g.className = 'duplex-mini-grid' + (isPortrait3 ? ' cols-1' : '');
    items.forEach(({ label, isEmpty, isOutline }) => {
      const cell = document.createElement('div');
      cell.className = 'duplex-mini-cell' + (isEmpty ? ' empty' : '') + (isOutline ? ' test-outline' : '');
      cell.textContent = label;
      g.appendChild(cell);
    });
    box.append(h, g);
    return box;
  };

  const diagram = $('duplexDiagram');
  diagram.innerHTML = '';

  if (isTest) {
    diagram.append(
      mkGrid('Seite 1 · Vorderseiten', [0, 1, 2, 3].map((i) => ({
        label: `${i + 1} · Vorderseite`,
        isEmpty: false,
        isOutline: true
      }))),
      mkGrid(`Seite 2 · Rückseiten${rotSuffix}`, backOrder.map((idx) => ({
        label: `${idx + 1} · Rückseite`,
        isEmpty: false,
        isOutline: true
      })))
    );
    return;
  }

  const slots = Array.from({ length: count }, (_, i) => resolvePrintSlotRecipe(state.printSlots[i]));
  diagram.append(
    mkGrid('Seite 1 · Vorderseiten', slots.map((rec, i) => ({
      label: rec ? `${i + 1}: ${rec.title || 'Rezept'}` : `${i + 1}: Leer`,
      isEmpty: !rec,
      isOutline: false
    }))),
    mkGrid(`Seite 2 · Rückseiten${rotSuffix}`, backOrder.map((idx) => {
      const rec = slots[idx];
      return {
        label: rec ? `${idx + 1}: ${rec.title || 'Rezept'}` : `${idx + 1}: Leer`,
        isEmpty: !rec,
        isOutline: false
      };
    }))
  );
}

export function createPrintCardPair(recipe) {
  const clonedFront = $('frontCard').cloneNode(true);
  const clonedBack = $('backCard').cloneNode(true);
  clonedFront.removeAttribute('id');
  clonedBack.removeAttribute('id');
  clonedFront.querySelectorAll('.photo-hover-hint').forEach((el) => el.remove());

  // Mount temporarily in an off-screen 120x80mm host so auto-fit measures true print dimensions
  const host = $('printMeasureHost');
  host.innerHTML = '';
  host.append(clonedFront, clonedBack);
  renderCardDataIntoDom(clonedFront, clonedBack, recipe, state.settings, { forPrint: true });
  clonedFront.remove();
  clonedBack.remove();

  return { front: clonedFront, back: clonedBack };
}

export function createTestPrintCard(cardNumber, sideLabel, metaLabel) {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, text = null) => {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    if (text !== null) node.textContent = text;
    return node;
  };

  const card = document.createElement('div');
  card.className = 'test-print-card';

  const svg = el('svg', {
    class: 'test-print-svg',
    viewBox: '0 0 120 80',
    width: '120mm',
    height: '80mm',
    xmlns: SVG_NS
  });

  // Exact 120 x 80 mm card outer outline (pure stroke, zero fill)
  svg.appendChild(el('rect', {
    x: '0.15', y: '0.15', width: '119.7', height: '79.7',
    fill: 'none', stroke: '#222222', 'stroke-width': '0.3'
  }));

  // Subtle dashed inner margin matching the 2.1cqi (~2.52 mm) card frame
  svg.appendChild(el('rect', {
    x: '2.52', y: '2.52', width: '114.96', height: '74.96',
    fill: 'none', stroke: '#999999', 'stroke-width': '0.2', 'stroke-dasharray': '1.5 1.5'
  }));

  // Symmetric edge-midpoint alignment ticks for front-to-back light check
  const ticks = [
    { x1: 60, y1: 0, x2: 60, y2: 3.2 },
    { x1: 60, y1: 76.8, x2: 60, y2: 80 },
    { x1: 0, y1: 40, x2: 3.2, y2: 40 },
    { x1: 116.8, y1: 40, x2: 120, y2: 40 }
  ];
  ticks.forEach((t) => {
    svg.appendChild(el('line', { ...t, stroke: '#444444', 'stroke-width': '0.25' }));
  });

  const fontStack = 'Inter, system-ui, -apple-system, sans-serif';

  // Top orientation marker to immediately detect upside-down duplex flips
  svg.appendChild(el('text', {
    x: '60', y: '9.5',
    'text-anchor': 'middle',
    'font-family': fontStack,
    'font-size': '3.1',
    'font-weight': '500',
    'letter-spacing': '0.4',
    fill: '#333333'
  }, '↑ OBEN'));

  // Large hollow outline number 1-4 (paint-order hides variable-font overlap lines; white fill uses zero toner/ink)
  svg.appendChild(el('text', {
    x: '60', y: '48.5',
    'text-anchor': 'middle',
    'font-family': fontStack,
    'font-size': '35',
    'font-weight': '700',
    fill: '#ffffff',
    stroke: '#222222',
    'stroke-width': '0.9',
    'paint-order': 'stroke fill',
    'stroke-linejoin': 'round'
  }, String(cardNumber)));

  // Side & card number label
  svg.appendChild(el('text', {
    x: '60', y: '61.5',
    'text-anchor': 'middle',
    'font-family': fontStack,
    'font-size': '4',
    'font-weight': '500',
    'letter-spacing': '0.3',
    fill: '#222222'
  }, sideLabel));

  // Dimensions & flip setting footer
  svg.appendChild(el('text', {
    x: '60', y: '72.5',
    'text-anchor': 'middle',
    'font-family': fontStack,
    'font-size': '2.6',
    'font-weight': '400',
    fill: '#555555'
  }, metaLabel));

  card.appendChild(svg);
  return card;
}

export function wrapPrintCell(cardEl, withCropMarks, rotate180 = false) {
  if (!cardEl) {
    const empty = document.createElement('div');
    empty.className = 'print-sheet-cell-empty';
    return empty;
  }
  if (rotate180) {
    cardEl.classList.add('is-rotated-180');
  }
  const cell = document.createElement('div');
  cell.className = 'print-sheet-cell';
  cell.appendChild(cardEl);
  if (withCropMarks) {
    ['tl', 'tr', 'bl', 'br'].forEach((pos) => {
      const m = document.createElement('div');
      m.className = `crop-mark crop-${pos}`;
      cell.appendChild(m);
    });
  }
  return cell;
}

function createLandscapeSheet(cardElements, { withCrop = true, offsetX = 0, offsetY = 0, scale = 100, rotate180 = false, axisGuides = false, calSummary = '' } = {}) {
  const sheet = document.createElement('div');
  sheet.className = 'print-sheet-a4-landscape';

  const grid = document.createElement('div');
  grid.className = 'print-sheet-a4-landscape-grid';
  if (offsetX || offsetY) {
    grid.style.setProperty('--duplex-offset-x', `${offsetX}mm`);
    grid.style.setProperty('--duplex-offset-y', `${offsetY}mm`);
  }
  const scaleFactor = clampScale(scale) / 100;
  if (Math.abs(scaleFactor - 1) > 0.0005) {
    grid.style.setProperty('--duplex-scale', scaleFactor.toFixed(4));
  }

  cardElements.forEach((cardEl) => {
    grid.appendChild(wrapPrintCell(cardEl, withCrop, rotate180));
  });
  sheet.appendChild(grid);

  if (axisGuides) {
    const guides = [
      { cls: 'test-axis-guide test-axis-top', text: '↑ Y− (kurze Kante)' },
      { cls: 'test-axis-guide test-axis-bottom', text: '↓ Y+ (kurze Kante)' },
      { cls: 'test-axis-guide test-axis-left', text: '← X−' },
      { cls: 'test-axis-guide test-axis-right', text: 'X+ →' },
      { cls: 'test-sheet-meta-left', text: 'Seite 2 · X = lange Kante, Y = kurze Kante' },
      { cls: 'test-sheet-cal-footer', text: calSummary }
    ];
    guides.forEach(({ cls, text }) => {
      const g = document.createElement('div');
      g.className = cls;
      g.textContent = text;
      sheet.appendChild(g);
    });
  }

  return sheet;
}

export function buildDuplexTestPrintDom(cal = getPrinterCalibration(), withCrop = true) {
  const printArea = $('printArea');
  const pageStyle = $('dynamicPageStyle');
  printArea.innerHTML = '';
  pageStyle.textContent = '@media print { @page { size: A4 landscape; margin: 14mm 8mm; } }';

  const flipLabel = FLIP_LABELS[cal.flip] || cal.flip;
  const rotLabel = cal.rotateBack180 ? ' · 180°' : '';

  // Front page order: [1, 2] / [3, 4]
  const frontCards = [1, 2, 3, 4].map((num) =>
    createTestPrintCard(num, `VORDERSEITE · KARTE ${num}`, '120 × 80 mm · Testdruck (Umrisse)')
  );
  const frontSheet = createLandscapeSheet(frontCards, { withCrop, scale: cal.scale });

  // Exact mirrored back page order + saved rotation, scale & X/Y offset calibration
  const backOrder = getBackSlotOrder('a4-duplex', cal.flip);
  const backCards = backOrder.map((idx) => {
    const num = idx + 1;
    return createTestPrintCard(num, `RÜCKSEITE · KARTE ${num}`, `120 × 80 mm · ${flipLabel}${rotLabel}`);
  });
  const backSheet = createLandscapeSheet(backCards, {
    withCrop,
    offsetX: cal.offsetX,
    offsetY: cal.offsetY,
    scale: cal.scale,
    rotate180: cal.rotateBack180,
    axisGuides: true,
    calSummary: `Korrektur: ${formatCalibrationSummary(cal)}`
  });

  printArea.append(frontSheet, backSheet);
}

export function triggerDuplexTestPrint(cal = getPrinterCalibration(), withCrop = true) {
  buildDuplexTestPrintDom(cal, withCrop);
  setTimeout(() => window.print(), 120);
}

export function executePrint() {
  const mode = document.querySelector('input[name="printMode"]:checked').value;
  const withCrop = $('chkPrintCropMarks').checked;
  const printArea = $('printArea');
  const pageStyle = $('dynamicPageStyle');
  printArea.innerHTML = '';

  if (mode === 'single-card') {
    pageStyle.textContent = '@media print { @page { size: 120mm 80mm; margin: 0; } }';
    const pair = createPrintCardPair(state.recipe);
    const p1 = document.createElement('div');
    p1.className = 'print-page-card';
    p1.appendChild(pair.front);

    const p2 = document.createElement('div');
    p2.className = 'print-page-card';
    p2.appendChild(pair.back);

    printArea.append(p1, p2);
  } else if (mode === 'a4-portrait') {
    pageStyle.textContent = '@media print { @page { size: A4 portrait; margin: 13mm 8mm; } }';
    const pair = createPrintCardPair(state.recipe);
    const sheet = document.createElement('div');
    sheet.className = 'print-sheet-a4-portrait';
    sheet.appendChild(wrapPrintCell(pair.front, withCrop));
    sheet.appendChild(wrapPrintCell(pair.back, withCrop));
    printArea.appendChild(sheet);
  } else if (mode === 'a4-portrait-duplex') {
    pageStyle.textContent = '@media print { @page { size: A4 portrait; margin: 13mm 8mm; } }';
    const slots = [0, 1, 2].map((i) => resolvePrintSlotRecipe(state.printSlots[i]));
    const pairs = slots.map((rec) => (rec ? createPrintCardPair(rec) : null));

    const frontSheet = document.createElement('div');
    frontSheet.className = 'print-sheet-a4-portrait-duplex';
    pairs.forEach((p) => frontSheet.appendChild(wrapPrintCell(p ? p.front : null, withCrop)));

    const backSheet = document.createElement('div');
    backSheet.className = 'print-sheet-a4-portrait-duplex';
    pairs.forEach((p) => backSheet.appendChild(wrapPrintCell(p ? p.back : null, withCrop)));

    printArea.append(frontSheet, backSheet);
  } else if (mode === 'a4-duplex') {
    pageStyle.textContent = '@media print { @page { size: A4 landscape; margin: 14mm 8mm; } }';
    const flip = $('duplexFlipSelect').value;
    const cal = { ...getPrinterCalibration(), flip };
    state.settings.printerCalibration.flip = flip;
    saveStorage();

    const slots = [0, 1, 2, 3].map((i) => resolvePrintSlotRecipe(state.printSlots[i]));
    const pairs = slots.map((rec) => (rec ? createPrintCardPair(rec) : null));

    const frontSheet = createLandscapeSheet(
      pairs.map((p) => (p ? p.front : null)),
      { withCrop, scale: cal.scale }
    );

    const backOrder = getBackSlotOrder('a4-duplex', cal.flip);
    const backSheet = createLandscapeSheet(
      backOrder.map((idx) => (pairs[idx] ? pairs[idx].back : null)),
      {
        withCrop,
        offsetX: cal.offsetX,
        offsetY: cal.offsetY,
        scale: cal.scale,
        rotate180: cal.rotateBack180
      }
    );

    printArea.append(frontSheet, backSheet);
  } else if (mode === 'a4-duplex-test') {
    const flip = $('duplexFlipSelect').value;
    const cal = { ...getPrinterCalibration(), flip };
    state.settings.printerCalibration.flip = flip;
    saveStorage();
    buildDuplexTestPrintDom(cal, withCrop);
  }

  $('printDialog').close();
  setTimeout(() => window.print(), 120);
}

export function initBeforePrintFallback() {
  window.addEventListener('beforeprint', () => {
    const printArea = $('printArea');
    if (printArea && !printArea.children.length) {
      const pair = createPrintCardPair(state.recipe);
      const sheet = document.createElement('div');
      sheet.className = 'print-sheet-a4-portrait';
      sheet.appendChild(wrapPrintCell(pair.front, true));
      sheet.appendChild(wrapPrintCell(pair.back, true));
      printArea.appendChild(sheet);
    }
  });
}
