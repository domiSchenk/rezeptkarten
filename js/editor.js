// ================= EDITOR FORMS, COLLECTION LISTS & TOUCH PHOTO CONTROLLER =================
import { $, state, clone, saveStorage, showToast, clearRecipeUrl } from './state.js';
import { upgradeRecipeImageUrl } from './parser.js';
import {
  parseCountNumber,
  formatCountNumber,
  syncServingsInputsFromRecipe,
  captureScaleBase,
  applyServingsChange
} from './scaler.js';
import { renderPreview } from './card-renderer.js';
import { addRecipeToShoppingList } from './shopping-list.js';

function matchesCollectionQuery(card) {
  const q = ($('inputCollectionSearch')?.value || '').trim().toLowerCase();
  if (!q) return true;
  if ((card.title || '').toLowerCase().includes(q)) return true;
  if ((card.tip || '').toLowerCase().includes(q)) return true;
  return (card.ingredients || []).some((i) => !i.divider && (i.name || '').toLowerCase().includes(q));
}

export function syncFormFromRecipe() {
  const r = state.recipe;
  $('inputTitle').value = r.title || '';
  syncServingsInputsFromRecipe(r.servings || '');
  $('inputPhotoUrl').value = (r.image && !r.image.startsWith('data:')) ? r.image : '';
  $('inputPhotoZoom').value = r.photoZoom ?? 100;
  $('valZoom').textContent = `${r.photoZoom ?? 100}%`;
  $('inputPhotoX').value = r.photoX ?? 50;
  $('valX').textContent = `${r.photoX ?? 50}%`;
  $('inputPhotoY').value = r.photoY ?? 50;
  $('valY').textContent = `${r.photoY ?? 50}%`;
  $('inputTip').value = r.tip || '';
  $('chkAutoBackIng').checked = r.autoBackIngredients !== false;
  $('inputManualBackIng').value = r.manualBackIngredients || '';

  $('densitySelect').value = state.settings.density || 'auto';
  $('minimalInkToggle').checked = !!state.settings.minimalInk;
  $('frameToggle').checked = state.settings.showFrame !== false;

  renderIngredientEditor();
  renderStepsEditor();
  renderRepoRecipes();
  renderCollection();
  captureScaleBase();
  renderPreview();
}

function createRowActionButtons(idx, arr, rerender) {
  const wrap = document.createElement('div');
  wrap.className = 'row-actions';

  const up = document.createElement('button');
  up.type = 'button';
  up.className = 'btn btn-ghost btn-icon';
  up.textContent = '↑';
  up.title = 'Nach oben';
  up.setAttribute('aria-label', 'Nach oben verschieben');
  up.disabled = idx === 0;
  up.addEventListener('click', () => {
    if (idx === 0) return;
    [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
    rerender();
    renderPreview();
  });

  const down = document.createElement('button');
  down.type = 'button';
  down.className = 'btn btn-ghost btn-icon';
  down.textContent = '↓';
  down.title = 'Nach unten';
  down.setAttribute('aria-label', 'Nach unten verschieben');
  down.disabled = idx === arr.length - 1;
  down.addEventListener('click', () => {
    if (idx >= arr.length - 1) return;
    [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
    rerender();
    renderPreview();
  });

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'btn btn-ghost btn-icon';
  del.textContent = '×';
  del.title = 'Entfernen';
  del.setAttribute('aria-label', 'Eintrag entfernen');
  del.addEventListener('click', () => {
    arr.splice(idx, 1);
    rerender();
    renderPreview();
  });

  wrap.append(up, down, del);
  return wrap;
}

export function renderIngredientEditor() {
  const list = $('ingEditorList');
  list.innerHTML = '';
  state.recipe.ingredients.forEach((item, idx) => {
    if (item.divider) {
      const row = document.createElement('div');
      row.className = 'ing-divider-row';
      row.innerHTML = '<hr><span>Trennlinie</span><hr>';
      row.appendChild(createRowActionButtons(idx, state.recipe.ingredients, () => {
        renderIngredientEditor();
        captureScaleBase();
      }));
      list.appendChild(row);
      return;
    }

    const row = document.createElement('div');
    row.className = 'ing-editor-row';

    const amtInput = document.createElement('input');
    amtInput.type = 'text';
    amtInput.className = 'input';
    amtInput.placeholder = 'Menge';
    amtInput.dataset.ingAmountIdx = String(idx);
    amtInput.setAttribute('aria-label', `Menge Zutat ${idx + 1}`);
    amtInput.value = item.amount || '';
    amtInput.addEventListener('input', (e) => {
      state.recipe.ingredients[idx].amount = e.target.value;
      captureScaleBase();
      renderPreview();
    });

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'input';
    nameInput.placeholder = 'Zutat';
    nameInput.setAttribute('aria-label', `Name Zutat ${idx + 1}`);
    nameInput.value = item.name || '';
    nameInput.addEventListener('input', (e) => {
      state.recipe.ingredients[idx].name = e.target.value;
      renderPreview();
    });

    row.append(amtInput, nameInput, createRowActionButtons(idx, state.recipe.ingredients, () => {
      renderIngredientEditor();
      captureScaleBase();
    }));
    list.appendChild(row);
  });
}

export function renderStepsEditor() {
  const list = $('stepEditorList');
  list.innerHTML = '';
  state.recipe.steps.forEach((step, idx) => {
    const card = document.createElement('div');
    card.className = 'step-editor-card';

    const head = document.createElement('div');
    head.className = 'step-editor-head';

    const pill = document.createElement('div');
    pill.className = 'step-num-pill';
    pill.innerHTML = `<span class="step-num-dot">${idx + 1}</span><span>Schritt ${idx + 1}</span>`;

    head.append(pill, createRowActionButtons(idx, state.recipe.steps, renderStepsEditor));

    const ta = document.createElement('textarea');
    ta.className = 'textarea';
    ta.rows = 3;
    ta.setAttribute('aria-label', `Zubereitung Schritt ${idx + 1}`);
    ta.placeholder = 'Zubereitungsschritt beschreiben...';
    ta.value = step;
    ta.addEventListener('input', (e) => {
      state.recipe.steps[idx] = e.target.value;
      renderPreview();
    });

    card.append(head, ta);
    list.appendChild(card);
  });
}

export function updateCollectionCountBadge() {
  const repoCount = state.repoRecipes.length;
  const localCount = state.collection.length;
  const total = repoCount + localCount;
  const countEl = $('collectionCount');
  if (countEl) countEl.textContent = String(total);
  const summaryEl = $('recipesSummary');
  if (summaryEl) {
    summaryEl.textContent = `${repoCount} Repo-Rezept${repoCount === 1 ? '' : 'e'} · ${localCount} lokale Karte${localCount === 1 ? '' : 'n'}`;
  }
  populateReusePhotoSelect();
}

export function populateReusePhotoSelect() {
  const sel = $('selectReusePhoto');
  const btn = $('btnReusePhoto');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '';

  const items = [];
  state.repoRecipes.forEach((r, i) => {
    if (r.image) items.push({ key: `repo:${i}`, label: `[Repo] ${r.title || 'Ohne Titel'}`, recipe: r });
  });
  state.collection.forEach((r, i) => {
    if (r.image) items.push({ key: `local:${i}`, label: `[Lokal] ${r.title || 'Ohne Titel'}`, recipe: r });
  });

  if (!items.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Keine anderen Rezepte mit Foto vorhanden';
    sel.appendChild(opt);
    sel.disabled = true;
    if (btn) btn.disabled = true;
    return;
  }

  sel.disabled = false;
  if (btn) btn.disabled = false;
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Rezept auswählen…';
  sel.appendChild(placeholder);

  items.forEach((it) => {
    const opt = document.createElement('option');
    opt.value = it.key;
    opt.textContent = it.label;
    sel.appendChild(opt);
  });

  if (items.some((it) => it.key === prev)) sel.value = prev;
}

export function renderRepoRecipes() {
  const list = $('repoRecipeList');
  if (!list) return;
  list.innerHTML = '';
  if (!state.repoRecipes.length) {
    list.innerHTML = '<div class="hint">Noch keine <code>.md</code>-Rezepte im Repo gefunden. Exportiere eine Karte als Markdown und lege sie unter <code>recipes/</code> ab.</div>';
    updateCollectionCountBadge();
    return;
  }
  const filtered = state.repoRecipes.filter(matchesCollectionQuery);
  if (!filtered.length) {
    list.innerHTML = '<div class="hint">Keine passenden Repo-Rezepte gefunden.</div>';
    updateCollectionCountBadge();
    return;
  }
  filtered.forEach((card) => {
    const item = document.createElement('div');
    item.className = 'collection-item' + (card.id === state.recipe.id ? ' active' : '');

    const thumb = document.createElement('img');
    thumb.className = 'collection-thumb';
    thumb.alt = '';
    thumb.referrerPolicy = 'no-referrer';
    if (card.image) thumb.src = card.image;

    const info = document.createElement('div');
    info.className = 'collection-info';
    info.innerHTML = '<div class="collection-name"></div><div class="collection-meta"></div>';
    const nameEl = info.querySelector('.collection-name');
    nameEl.textContent = card.title || 'Ohne Titel';
    const badge = document.createElement('span');
    badge.className = 'source-badge';
    badge.textContent = 'Repo';
    nameEl.appendChild(badge);

    const ingCount = (card.ingredients || []).filter((i) => !i.divider).length;
    info.querySelector('.collection-meta').textContent = `${card.servings || '—'} · ${ingCount} Zutaten · ${(card.steps || []).length} Schritte`;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '0.3rem';

    const btnShop = document.createElement('button');
    btnShop.type = 'button';
    btnShop.className = 'btn btn-ghost btn-sm';
    btnShop.textContent = '+ Liste';
    btnShop.title = 'Zur Einkaufsliste hinzufügen';
    btnShop.addEventListener('click', () => addRecipeToShoppingList(card));

    const btnLoad = document.createElement('button');
    btnLoad.type = 'button';
    btnLoad.className = 'btn btn-sm';
    btnLoad.textContent = 'Öffnen';
    btnLoad.addEventListener('click', () => {
      state.recipe = clone(card);
      clearRecipeUrl();
      syncFormFromRecipe();
      $('recipesDialog')?.close();
      showToast(`«${card.title}» aus Repo geladen`);
    });

    actions.append(btnShop, btnLoad);
    item.append(thumb, info, actions);
    list.appendChild(item);
  });
  updateCollectionCountBadge();
}

export function renderCollection() {
  updateCollectionCountBadge();
  const list = $('collectionList');
  list.innerHTML = '';
  if (!state.collection.length) {
    list.innerHTML = '<div class="hint">Noch keine lokal gespeicherten Karten. Klicke oben auf «Speichern».</div>';
    return;
  }
  const filtered = state.collection
    .map((card, idx) => ({ card, idx }))
    .filter(({ card }) => matchesCollectionQuery(card));
  if (!filtered.length) {
    list.innerHTML = '<div class="hint">Keine passenden lokalen Karten gefunden.</div>';
    return;
  }
  filtered.forEach(({ card, idx }) => {
    const item = document.createElement('div');
    item.className = 'collection-item' + (card.id === state.recipe.id ? ' active' : '');

    const thumb = document.createElement('img');
    thumb.className = 'collection-thumb';
    thumb.alt = '';
    thumb.referrerPolicy = 'no-referrer';
    if (card.image) thumb.src = card.image;

    const info = document.createElement('div');
    info.className = 'collection-info';
    info.innerHTML = '<div class="collection-name"></div><div class="collection-meta"></div>';
    info.querySelector('.collection-name').textContent = card.title || 'Ohne Titel';
    const ingCount = (card.ingredients || []).filter((i) => !i.divider).length;
    info.querySelector('.collection-meta').textContent = `${card.servings || '—'} · ${ingCount} Zutaten · ${(card.steps || []).length} Schritte`;

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '0.3rem';

    const btnShop = document.createElement('button');
    btnShop.type = 'button';
    btnShop.className = 'btn btn-ghost btn-sm';
    btnShop.textContent = '+ Liste';
    btnShop.title = 'Zur Einkaufsliste hinzufügen';
    btnShop.addEventListener('click', () => addRecipeToShoppingList(card));

    const btnLoad = document.createElement('button');
    btnLoad.type = 'button';
    btnLoad.className = 'btn btn-sm';
    btnLoad.textContent = 'Öffnen';
    btnLoad.addEventListener('click', () => {
      state.recipe = clone(card);
      clearRecipeUrl();
      syncFormFromRecipe();
      $('recipesDialog')?.close();
      showToast(`«${card.title}» geladen`);
    });

    const btnDup = document.createElement('button');
    btnDup.type = 'button';
    btnDup.className = 'btn btn-ghost btn-sm';
    btnDup.textContent = 'Dupl.';
    btnDup.title = 'Duplizieren';
    btnDup.addEventListener('click', () => {
      const copy = clone(card);
      copy.id = 'card-' + Date.now();
      copy.title = (copy.title || 'Rezept') + ' (Kopie)';
      state.collection.splice(idx + 1, 0, copy);
      state.recipe = clone(copy);
      clearRecipeUrl();
      saveStorage();
      syncFormFromRecipe();
      $('recipesDialog')?.close();
      showToast('Karte dupliziert');
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn btn-ghost btn-icon';
    btnDel.textContent = '×';
    btnDel.setAttribute('aria-label', `Karte ${card.title} löschen`);
    btnDel.addEventListener('click', () => {
      state.collection.splice(idx, 1);
      saveStorage();
      renderCollection();
      showToast('Karte gelöscht');
    });

    actions.append(btnShop, btnLoad, btnDup, btnDel);
    item.append(thumb, info, actions);
    list.appendChild(item);
  });
}

export function saveCurrentToCollection(notify = true) {
  const idx = state.collection.findIndex((c) => c.id === state.recipe.id);
  const copy = clone(state.recipe);
  if (idx >= 0) {
    state.collection[idx] = copy;
  } else {
    state.collection.unshift(copy);
  }
  if (state.importedFromUrl) {
    clearRecipeUrl();
  }
  saveStorage();
  renderCollection();
  if (notify) showToast(`«${copy.title || 'Rezept'}» in Sammlung gespeichert`);
}

export function handleImageFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = () => {
    // Downscale huge phone photos cleanly to max 1600px for crisp 300 DPI print + low storage
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (w > maxDim || h > maxDim) {
        const ratio = Math.min(maxDim / w, maxDim / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      state.recipe.image = c.toDataURL('image/jpeg', 0.88);
      state.recipe.photoZoom = 100;
      state.recipe.photoX = 50;
      state.recipe.photoY = 50;
      syncFormFromRecipe();
      showToast('Foto aktualisiert');
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

export function wireServingsControls() {
  const stepServings = (dir) => {
    const cur = parseCountNumber($('inputServingsCount').value);
    let next;
    if (cur == null) {
      next = dir > 0 ? 2 : 1;
    } else if (dir > 0) {
      next = cur < 1 ? 1 : (Number.isInteger(cur) ? cur + 1 : Math.ceil(cur));
    } else {
      if (cur <= 0.5) next = 0.5;
      else if (cur <= 1) next = 0.5;
      else next = Number.isInteger(cur) ? cur - 1 : Math.floor(cur);
    }
    next = Math.min(99, Math.max(0.5, next));
    $('inputServingsCount').value = formatCountNumber(next);
    if (!$('inputServingsUnit').value.trim()) {
      $('inputServingsUnit').value = next <= 1 ? 'Person' : 'Personen';
    }
    applyServingsChange(renderPreview, { scale: true, syncUnitInflection: true });
  };

  $('btnServingsMinus').addEventListener('click', () => stepServings(-1));
  $('btnServingsPlus').addEventListener('click', () => stepServings(1));
  $('inputServingsCount').addEventListener('input', () => applyServingsChange(renderPreview, { scale: true, syncUnitInflection: true }));
  $('inputServingsUnit').addEventListener('input', () => applyServingsChange(renderPreview, { scale: false, syncUnitInflection: false }));
  $('chkAutoScaleIngredients').addEventListener('change', (e) => {
    if (e.target.checked) captureScaleBase();
  });
}

export function wirePhotoInteractions() {
  $('btnChoosePhoto').addEventListener('click', () => $('inputPhotoFile').click());
  $('inputPhotoFile').addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleImageFile(e.target.files[0]);
    e.target.value = '';
  });

  const dropTarget = $('photoDropTarget');
  const activePointers = new Map();
  let dragState = null;
  let pinchState = null;
  let photoSaveTimer = null;

  const schedulePhotoSave = () => {
    clearTimeout(photoSaveTimer);
    photoSaveTimer = setTimeout(() => saveStorage(), 180);
  };

  const applyPhotoTransformLive = () => {
    const px = state.recipe.photoX ?? 50;
    const py = state.recipe.photoY ?? 50;
    const pz = state.recipe.photoZoom ?? 100;
    const imgEl = $('frontCard')?.querySelector('.card-photo-img');
    if (imgEl && !imgEl.hidden) {
      imgEl.style.objectPosition = `${px}% ${py}%`;
      imgEl.style.transformOrigin = `${px}% ${py}%`;
      imgEl.style.transform = `scale(${pz / 100})`;
    }
    $('inputPhotoX').value = px;
    $('valX').textContent = `${px}%`;
    $('inputPhotoY').value = py;
    $('valY').textContent = `${py}%`;
    $('inputPhotoZoom').value = pz;
    $('valZoom').textContent = `${pz}%`;
  };

  const startSingleDrag = (pId, clientX, clientY) => {
    dragState = {
      pointerId: pId,
      startX: clientX,
      startY: clientY,
      origX: state.recipe.photoX ?? 50,
      origY: state.recipe.photoY ?? 50,
      rect: dropTarget.getBoundingClientRect()
    };
    pinchState = null;
  };

  const startPinch = () => {
    const pts = [...activePointers.values()];
    if (pts.length < 2) return;
    const [p1, p2] = pts;
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
    pinchState = {
      startDist: dist,
      startZoom: state.recipe.photoZoom ?? 100,
      midX: (p1.x + p2.x) / 2,
      midY: (p1.y + p2.y) / 2,
      origX: state.recipe.photoX ?? 50,
      origY: state.recipe.photoY ?? 50,
      rect: dropTarget.getBoundingClientRect()
    };
    dragState = null;
  };

  // Ensure mobile browsers never scroll the page while panning/pinching the photo
  dropTarget.addEventListener('touchmove', (e) => {
    if (state.recipe.image) e.preventDefault();
  }, { passive: false });

  dropTarget.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!state.recipe.image) {
      $('inputPhotoFile').click();
      return;
    }
    e.preventDefault();
    try { dropTarget.setPointerCapture(e.pointerId); } catch (_) {}
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dropTarget.classList.add('is-dragging');
    if (activePointers.size === 1) {
      startSingleDrag(e.pointerId, e.clientX, e.clientY);
    } else if (activePointers.size >= 2) {
      startPinch();
    }
  });

  dropTarget.addEventListener('pointermove', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    e.preventDefault();
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pinchState && activePointers.size >= 2) {
      const [p1, p2] = [...activePointers.values()];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
      const ratio = dist / pinchState.startDist;
      const nextZoom = Math.max(100, Math.min(220, Math.round(pinchState.startZoom * ratio)));
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const sensX = 135 / Math.max(100, pinchState.rect.width);
      const sensY = 135 / Math.max(100, pinchState.rect.height);
      state.recipe.photoZoom = nextZoom;
      state.recipe.photoX = Math.max(0, Math.min(100, Math.round(pinchState.origX - (midX - pinchState.midX) * sensX)));
      state.recipe.photoY = Math.max(0, Math.min(100, Math.round(pinchState.origY - (midY - pinchState.midY) * sensY)));
      applyPhotoTransformLive();
      return;
    }

    if (dragState && e.pointerId === dragState.pointerId) {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      const sensX = 135 / Math.max(100, dragState.rect.width);
      const sensY = 135 / Math.max(100, dragState.rect.height);
      state.recipe.photoX = Math.max(0, Math.min(100, Math.round(dragState.origX - dx * sensX)));
      state.recipe.photoY = Math.max(0, Math.min(100, Math.round(dragState.origY - dy * sensY)));
      applyPhotoTransformLive();
    }
  });

  const endPhotoDrag = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    try { dropTarget.releasePointerCapture(e.pointerId); } catch (_) {}
    if (activePointers.size === 1) {
      const [remId, remPt] = [...activePointers.entries()][0];
      startSingleDrag(remId, remPt.x, remPt.y);
    } else if (activePointers.size === 0) {
      dropTarget.classList.remove('is-dragging');
      dragState = null;
      pinchState = null;
      saveStorage();
    }
  };
  dropTarget.addEventListener('pointerup', endPhotoDrag);
  dropTarget.addEventListener('pointercancel', endPhotoDrag);

  dropTarget.addEventListener('wheel', (e) => {
    if (!state.recipe.image) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 6 : -6;
    state.recipe.photoZoom = Math.max(100, Math.min(220, (state.recipe.photoZoom ?? 100) + delta));
    applyPhotoTransformLive();
    schedulePhotoSave();
  }, { passive: false });

  $('btnRemovePhoto').addEventListener('click', () => {
    state.recipe.image = '';
    $('inputPhotoUrl').value = '';
    renderPreview();
  });

  $('inputPhotoUrl').addEventListener('change', (e) => {
    const val = upgradeRecipeImageUrl(e.target.value.trim());
    e.target.value = val;
    state.recipe.image = val;
    renderPreview();
  });

  $('inputPhotoZoom').addEventListener('input', (e) => {
    state.recipe.photoZoom = Number(e.target.value);
    applyPhotoTransformLive();
    schedulePhotoSave();
  });
  $('inputPhotoX').addEventListener('input', (e) => {
    state.recipe.photoX = Number(e.target.value);
    applyPhotoTransformLive();
    schedulePhotoSave();
  });
  $('inputPhotoY').addEventListener('input', (e) => {
    state.recipe.photoY = Number(e.target.value);
    applyPhotoTransformLive();
    schedulePhotoSave();
  });
  $('btnResetPhotoPos').addEventListener('click', () => {
    state.recipe.photoZoom = 100;
    state.recipe.photoX = 50;
    state.recipe.photoY = 50;
    syncFormFromRecipe();
  });

  // Reuse photo from another Repo or Local recipe
  $('btnReusePhoto').addEventListener('click', () => {
    const key = $('selectReusePhoto').value;
    if (!key) { showToast('Bitte zuerst ein Rezept auswählen'); return; }
    const [source, idxStr] = key.split(':');
    const idx = Number(idxStr);
    const srcRecipe = source === 'repo' ? state.repoRecipes[idx] : state.collection[idx];
    if (!srcRecipe || !srcRecipe.image) { showToast('Kein Foto gefunden'); return; }
    state.recipe.image = srcRecipe.image;
    state.recipe.photoZoom = srcRecipe.photoZoom ?? 100;
    state.recipe.photoX = srcRecipe.photoX ?? 50;
    state.recipe.photoY = srcRecipe.photoY ?? 50;
    syncFormFromRecipe();
    showToast(`Foto von «${srcRecipe.title || 'Rezept'}» übernommen`);
  });

  // Drag & drop photo onto preview card
  dropTarget.addEventListener('dragover', (e) => { e.preventDefault(); dropTarget.classList.add('drag-over'); });
  dropTarget.addEventListener('dragleave', () => dropTarget.classList.remove('drag-over'));
  dropTarget.addEventListener('drop', (e) => {
    e.preventDefault();
    dropTarget.classList.remove('drag-over');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleImageFile(file);
  });

  // Clipboard image paste
  window.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        handleImageFile(item.getAsFile());
        break;
      }
    }
  });
}
