// ================= PRINT BUILDER, DUPLEX DIAGRAM & RECIPE SLOT PICKER =================
import { $, state, clone } from './state.js';
import { renderCardDataIntoDom } from './card-renderer.js';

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
  return [0, 1, 2, 3];                       // 1:1 no mirroring
}

export function renderPrintDialogOptions() {
  const mode = document.querySelector('input[name="printMode"]:checked')?.value || 'single-card';
  const isMulti = mode === 'a4-duplex' || mode === 'a4-portrait-duplex';
  $('duplexOptions').hidden = !isMulti;
  if (!isMulti) return;

  const isPortrait3 = mode === 'a4-portrait-duplex';
  $('duplexFlipField').hidden = isPortrait3;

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

  renderDuplexDiagram();
}

export function renderDuplexDiagram() {
  const mode = document.querySelector('input[name="printMode"]:checked')?.value || 'a4-duplex';
  const isPortrait3 = mode === 'a4-portrait-duplex';
  const flip = $('duplexFlipSelect').value;
  const count = isPortrait3 ? 3 : 4;
  const slots = Array.from({ length: count }, (_, i) => resolvePrintSlotRecipe(state.printSlots[i]));
  const backOrder = getBackSlotOrder(mode, flip);

  const mkGrid = (title, items) => {
    const box = document.createElement('div');
    box.className = 'duplex-diagram-box';
    const h = document.createElement('div');
    h.className = 'duplex-diagram-title';
    h.textContent = title;
    const g = document.createElement('div');
    g.className = 'duplex-mini-grid' + (isPortrait3 ? ' cols-1' : '');
    items.forEach(({ num, rec }) => {
      const cell = document.createElement('div');
      cell.className = 'duplex-mini-cell' + (rec ? '' : ' empty');
      cell.textContent = rec ? `${num}: ${rec.title || 'Rezept'}` : `${num}: Leer`;
      g.appendChild(cell);
    });
    box.append(h, g);
    return box;
  };

  const diagram = $('duplexDiagram');
  diagram.innerHTML = '';
  diagram.append(
    mkGrid('Seite 1 · Vorderseiten', slots.map((rec, i) => ({ num: i + 1, rec }))),
    mkGrid('Seite 2 · Rückseiten', backOrder.map((idx) => ({ num: idx + 1, rec: slots[idx] })))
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

export function wrapPrintCell(cardEl, withCropMarks) {
  if (!cardEl) {
    const empty = document.createElement('div');
    empty.className = 'print-sheet-cell-empty';
    return empty;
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
    pageStyle.textContent = '@media print { @page { size: A4 portrait; margin: 0; } }';
    const pair = createPrintCardPair(state.recipe);
    const sheet = document.createElement('div');
    sheet.className = 'print-sheet-a4-portrait';
    sheet.appendChild(wrapPrintCell(pair.front, withCrop));
    sheet.appendChild(wrapPrintCell(pair.back, withCrop));
    printArea.appendChild(sheet);
  } else if (mode === 'a4-portrait-duplex') {
    pageStyle.textContent = '@media print { @page { size: A4 portrait; margin: 0; } }';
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
    pageStyle.textContent = '@media print { @page { size: A4 landscape; margin: 0; } }';
    const flip = $('duplexFlipSelect').value;
    const slots = [0, 1, 2, 3].map((i) => resolvePrintSlotRecipe(state.printSlots[i]));
    const pairs = slots.map((rec) => (rec ? createPrintCardPair(rec) : null));

    // Front page order: [0, 1] / [2, 3]
    const frontSheet = document.createElement('div');
    frontSheet.className = 'print-sheet-a4-landscape';
    pairs.forEach((p) => {
      frontSheet.appendChild(wrapPrintCell(p ? p.front : null, withCrop));
    });

    // Exact mirrored back page order matching the selected duplex flip axis
    const backOrder = getBackSlotOrder('a4-duplex', flip);
    const backSheet = document.createElement('div');
    backSheet.className = 'print-sheet-a4-landscape';
    backOrder.forEach((idx) => {
      const p = pairs[idx];
      backSheet.appendChild(wrapPrintCell(p ? p.back : null, withCrop));
    });

    printArea.append(frontSheet, backSheet);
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
