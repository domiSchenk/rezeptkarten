// ================= LIVE CARD DOM RENDERER & AUTO-FIT SCALER =================
import { $, state, saveStorage } from './state.js';
import { getBackIngredientsList } from './parser.js';

export function applyCardSettingsToElement(cardEl, settings) {
  cardEl.classList.toggle('minimal-ink', !!settings.minimalInk);
  cardEl.classList.toggle('no-frame', !settings.showFrame);
}

export function renderCardDataIntoDom(frontCardEl, backCardEl, recipe, settings, options = {}) {
  applyCardSettingsToElement(frontCardEl, settings);
  applyCardSettingsToElement(backCardEl, settings);

  // Front title
  const titleEl = frontCardEl.querySelector('.front-title');
  const titleText = recipe.title || 'Rezeptname';
  titleEl.textContent = titleText;
  titleEl.classList.toggle('long-title', titleText.length > 18 && titleText.length <= 30);
  titleEl.classList.toggle('very-long-title', titleText.length > 30);

  // Servings
  const servEl = frontCardEl.querySelector('.ingredients-servings');
  servEl.textContent = recipe.servings || '';
  servEl.hidden = !recipe.servings;

  // Photo
  const photoPane = frontCardEl.querySelector('.card-photo-pane');
  const imgEl = frontCardEl.querySelector('.card-photo-img');
  const emptyEl = frontCardEl.querySelector('.photo-empty');
  const hintEl = frontCardEl.querySelector('.photo-hover-hint');
  if (recipe.image) {
    const px = recipe.photoX ?? 50;
    const py = recipe.photoY ?? 50;
    const pz = recipe.photoZoom ?? 100;
    imgEl.referrerPolicy = 'no-referrer';
    if (imgEl.getAttribute('src') !== recipe.image) {
      imgEl.src = recipe.image;
    }
    imgEl.hidden = false;
    imgEl.style.objectPosition = `${px}% ${py}%`;
    imgEl.style.transformOrigin = `${px}% ${py}%`;
    imgEl.style.transform = `scale(${pz / 100})`;
    if (emptyEl) emptyEl.hidden = true;
    if (photoPane) photoPane.classList.add('has-photo');
    if (hintEl) hintEl.textContent = 'Ziehen zum Verschieben · Zoomen per Scrollen / Pinch';
  } else {
    imgEl.removeAttribute('src');
    imgEl.hidden = true;
    if (emptyEl) emptyEl.hidden = false;
    if (photoPane) photoPane.classList.remove('has-photo');
    if (hintEl) hintEl.textContent = 'Klicken oder Bild hierher ziehen';
  }

  // Front ingredients
  const ingBody = frontCardEl.querySelector('.ingredients-body');
  ingBody.innerHTML = '';
  for (const item of recipe.ingredients) {
    if (item.divider) {
      const div = document.createElement('div');
      div.className = 'ing-divider';
      ingBody.appendChild(div);
    } else {
      const row = document.createElement('div');
      row.className = 'ing-row';
      const amt = document.createElement('span');
      amt.className = 'ing-amount';
      amt.textContent = item.amount || '';
      const name = document.createElement('span');
      name.className = 'ing-name';
      name.textContent = item.name || '';
      row.append(amt, name);
      ingBody.appendChild(row);
    }
  }

  // Back ingredients (WITHOUT amounts!)
  const backIngList = backCardEl.querySelector('.back-ing-list');
  backIngList.innerHTML = '';
  const backItems = getBackIngredientsList(recipe);
  for (const item of backItems) {
    if (item.divider) {
      const div = document.createElement('div');
      div.className = 'back-ing-divider';
      backIngList.appendChild(div);
    } else {
      const row = document.createElement('div');
      row.className = 'back-ing-item';
      const dot = document.createElement('span');
      dot.className = 'back-ing-dot';
      const txt = document.createElement('span');
      txt.textContent = item.name;
      row.append(dot, txt);
      backIngList.appendChild(row);
    }
  }

  // Back steps
  const stepsList = backCardEl.querySelector('.steps-list');
  stepsList.innerHTML = '';
  recipe.steps.forEach((stepText, idx) => {
    const item = document.createElement('div');
    item.className = 'step-item';
    const badge = document.createElement('div');
    badge.className = 'step-badge';
    badge.textContent = String(idx + 1);
    const p = document.createElement('p');
    p.className = 'step-text';
    p.textContent = stepText;
    item.append(badge, p);
    stepsList.appendChild(item);
  });

  // Tip banner
  const tipWrap = backCardEl.querySelector('.tip-banner');
  const tipTextEl = backCardEl.querySelector('.tip-text');
  const tipVal = (recipe.tip || '').trim();
  tipWrap.hidden = !tipVal;
  tipTextEl.textContent = tipVal;

  // Auto-fit scale computation
  computeCardScale(frontCardEl, backCardEl, settings.density, options);
}

export function computeCardScale(frontCardEl, backCardEl, density, options = {}) {
  const presetMap = { large: 1.07, standard: 1.0, compact: 0.84 };
  if (density !== 'auto') {
    const s = presetMap[density] || 1.0;
    frontCardEl.style.setProperty('--front-scale', s);
    backCardEl.style.setProperty('--back-scale', s);
    backCardEl.style.setProperty('--back-ing-scale', s);
    backCardEl.style.setProperty('--back-steps-scale', s);
    if (frontCardEl === $('frontCard')) $('overflowWarning').hidden = true;
    return;
  }

  const minScale = 0.52;
  const step = 0.02;
  const buffer = options.forPrint ? 2 : 0;
  let shrunk = false;

  const overflowsBox = (container, innerEl) => {
    if (!container || container.clientHeight <= 0) return false;
    if (container.scrollHeight > container.clientHeight + 1) return true;
    if (innerEl && innerEl.lastElementChild) {
      const cRect = container.getBoundingClientRect();
      const lRect = innerEl.lastElementChild.getBoundingClientRect();
      if (lRect.bottom > cRect.bottom - buffer + 0.5) return true;
    }
    return false;
  };

  // Front auto-fit (only measure when rendered in layout)
  if (frontCardEl.clientWidth > 0 && frontCardEl.clientHeight > 0) {
    let fScale = 1.0;
    frontCardEl.style.setProperty('--front-scale', fScale);
    const ingBody = frontCardEl.querySelector('.ingredients-body');
    const frontContent = frontCardEl.querySelector('.card-front-content');
    while (fScale > minScale && (
      overflowsBox(ingBody, ingBody) ||
      (frontContent && frontContent.scrollHeight > frontContent.clientHeight + 1)
    )) {
      fScale = +(fScale - step).toFixed(2);
      frontCardEl.style.setProperty('--front-scale', fScale);
      shrunk = true;
    }
  }

  // Back auto-fit: scale left Zutaten list and right Zubereitung steps independently (headings stay constant)
  if (backCardEl.clientWidth > 0 && backCardEl.clientHeight > 0) {
    const backIngCol = backCardEl.querySelector('.back-ingredients-col');
    const backIngList = backCardEl.querySelector('.back-ing-list');
    const backStepsCol = backCardEl.querySelector('.back-steps-col');
    const stepsList = backCardEl.querySelector('.steps-list');
    const tipBanner = backCardEl.querySelector('.tip-banner');

    let biScale = 1.0;
    backCardEl.style.setProperty('--back-ing-scale', biScale);
    while (biScale > minScale && overflowsBox(backIngCol, backIngList)) {
      biScale = +(biScale - step).toFixed(2);
      backCardEl.style.setProperty('--back-ing-scale', biScale);
      shrunk = true;
    }

    let bsScale = 1.0;
    backCardEl.style.setProperty('--back-steps-scale', bsScale);
    const stepsOverflow = () => {
      if (!backStepsCol || backStepsCol.clientHeight <= 0) return false;
      if (stepsList && overflowsBox(stepsList, stepsList)) return true;
      if (backStepsCol.scrollHeight > backStepsCol.clientHeight + 1) return true;
      if (tipBanner && !tipBanner.hidden) {
        const cRect = backStepsCol.getBoundingClientRect();
        const tRect = tipBanner.getBoundingClientRect();
        // Note: tipBanner is bottom-pinned via margin-block-start: auto, so tRect.bottom === cRect.bottom is normal!
        if (tRect.bottom > cRect.bottom + 1) return true;
      }
      return false;
    };
    while (bsScale > minScale && stepsOverflow()) {
      bsScale = +(bsScale - step).toFixed(2);
      backCardEl.style.setProperty('--back-steps-scale', bsScale);
      shrunk = true;
    }

    backCardEl.style.setProperty('--back-scale', Math.min(biScale, bsScale));
  }

  if (frontCardEl === $('frontCard')) {
    $('overflowWarning').hidden = !shrunk;
  }
}

export function getAutoBackIngredientsText(recipe = state.recipe) {
  return getBackIngredientsList({ ...recipe, autoBackIngredients: true })
    .map((i) => (i.divider ? '---' : i.name))
    .join('\n');
}

export function renderBackAutoTags() {
  const wrap = $('backIngAutoPreview');
  const isAuto = !!state.recipe.autoBackIngredients;
  const autoText = getAutoBackIngredientsText(state.recipe).trim();
  const manualText = String(state.recipe.manualBackIngredients || '').replace(/\r\n?/g, '\n').trim();
  const hasManualDiff = Boolean(manualText) && manualText !== autoText;

  wrap.hidden = !isAuto;
  $('backIngManualWrap').hidden = isAuto;

  const resetBtn = $('btnResetBackIng');
  if (resetBtn) {
    resetBtn.hidden = isAuto && !manualText;
  }
  const reloadBtn = $('btnReloadBackIngFromFront');
  if (reloadBtn) {
    reloadBtn.hidden = isAuto || !hasManualDiff;
  }

  if (!isAuto) return;
  wrap.innerHTML = '';
  const list = getBackIngredientsList(state.recipe);
  for (const item of list) {
    if (item.divider) continue;
    const span = document.createElement('span');
    span.className = 'back-preview-tag';
    span.textContent = item.name;
    wrap.appendChild(span);
  }
}

export function renderPreview() {
  renderCardDataIntoDom($('frontCard'), $('backCard'), state.recipe, state.settings);
  renderBackAutoTags();
  saveStorage();
}
