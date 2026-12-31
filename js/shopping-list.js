// ================= MULTI-RECIPE SHOPPING LIST (UNIQUE INGREDIENTS WITHOUT AMOUNTS) =================
import { $, state, clone, showToast, copyText } from './state.js';

export const SHOPPING_STORAGE_KEY = 'rezeptkarten_shopping_v1';

export const SHOPPING_CATEGORIES = [
  { id: 'produce', label: 'Gemüse & Früchte' },
  { id: 'dairy', label: 'Milchprodukte & Eier' },
  { id: 'protein', label: 'Fleisch, Fisch & Vegi' },
  { id: 'bakery', label: 'Teigwaren, Getreide & Backen' },
  { id: 'pantry', label: 'Vorrat, Öle & Saucen' },
  { id: 'spices', label: 'Gewürze & Kräuter' },
  { id: 'other', label: 'Sonstiges' }
];

const CATEGORY_PATTERNS = [
  {
    id: 'spices',
    re: /(salz|pfeffer|paprikapulver|edelsüss|curry|kurkuma|kreuzkümmel|cumin|muskat|zimt|nelken|kardamom|oregano|thymian|rosmarin|majoran|lorbeer|chili|cayenne|vanille|safran|gewürz|hefeflocken)/i
  },
  {
    id: 'dairy',
    re: /(rahm|sahne|milch|butter|käse|emmentaler|gruyère|gruyere|appenzeller|parmesan|sbrinz|mozzarella|feta|ricotta|mascarpone|quark|joghurt|jogurt|crème fraîche|creme fraiche|eigelb|eiweiss|\beier?\b)/i
  },
  {
    id: 'protein',
    re: /(speck|schinken|poulet|hähnchen|huhn|rind|kalb|schwein|hackfleisch|geschnetzeltes|wurst|cervelat|salami|salsiccia|lachs|fisch|thunfisch|crevetten|garnelen|tofu|tempeh|seitan|quorn|planted|fleisch)/i
  },
  {
    id: 'produce',
    re: /(zwiebel|schalotte|knoblauch|kartoffel|rüebli|karotte|möhre|tomate|zucchetti|zucchini|aubergine|peperoni|lauch|sellerie|fenchel|brokkoli|blumenkohl|spinat|mangold|krautstiel|kohl|kabis|wirz|salat|rucola|gurke|radieschen|randen|kürbis|champignon|pilz|apfel|äpfel|birne|banane|zitrone|limette|orange|beere|avocado|ingwer|petersilie|peterli|schnittlauch|basilikum|koriander|\bdill\b|minze|salbei|bohne|erbse|\bmais\b)/i
  },
  {
    id: 'bakery',
    re: /(teigwaren|magronen|pasta|spaghetti|penne|lasagne|nudel|gnocchi|spätzli|knöpfli|\breis\b|risotto|couscous|bulgur|quinoa|polenta|haferflocken|mehl|stärke|maizena|backpulver|hefe|natron|zucker|brot|toast|brötchen|zopf|blätterteig|kuchenteig|pizzateig|paniermehl|semmelbrösel|schokolade|kakao|mandel|nuss|nüsse|pinienkerne|sesam|leinsamen)/i
  },
  {
    id: 'pantry',
    re: /(bouillon|fond|brühe|\böl\b|olivenöl|rapsöl|sonnenblumenöl|sesamöl|essig|balsamico|senf|mayonnaise|ketchup|sojasauce|sojasosse|worcester|tomatenpüree|tomatenmark|pelati|passata|kokosmilch|\bwein\b|weisswein|rotwein|\bbier\b|honig|ahornsirup|konfitüre|apfelmus|oliven|kapern|kichererbsen|linsen|pesto|sauce|sosse|\bwasser\b)/i
  }
];

export function categorizeIngredient(name) {
  const s = String(name || '').trim();
  if (!s) return 'other';
  if (/(bouillon|\böl\b|olivenöl|rapsöl|sonnenblumenöl|sesamöl|essig|apfelmus|tomatenpüree|tomatenmark|passata|pelati|kokosmilch|pesto|senf|sojasauce|sojasosse)/i.test(s)) {
    return 'pantry';
  }
  for (const entry of CATEGORY_PATTERNS) {
    if (entry.re.test(s)) return entry.id;
  }
  return 'other';
}

const NAME_SINGULAR_MAP = [
  [/\bzwiebeln\b/g, 'zwiebel'],
  [/\bkartoffeln\b/g, 'kartoffel'],
  [/\bknoblauchzehen\b/g, 'knoblauchzehe'],
  [/\btomaten\b/g, 'tomate'],
  [/\bkarotten\b/g, 'karotte'],
  [/\beier\b/g, 'ei'],
  [/\bzitronen\b/g, 'zitrone'],
  [/\blimetten\b/g, 'limette'],
  [/\bäpfel\b/g, 'apfel'],
  [/\bgurken\b/g, 'gurke'],
  [/\bfrühlingszwiebeln\b/g, 'frühlingszwiebel'],
  [/\bchampignons\b/g, 'champignon'],
  [/\bbohnen\b/g, 'bohne'],
  [/\berbsen\b/g, 'erbse'],
  [/\bscheiben\b/g, 'scheibe']
];

export function normalizeIngredientKey(name) {
  let s = String(name || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[,.;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [re, rep] of NAME_SINGULAR_MAP) {
    s = s.replace(re, rep);
  }
  return s || String(name || '').toLowerCase().trim();
}

/**
 * Collects all unique ingredient names (without any quantities) across the selected recipes.
 */
export function aggregateUniqueIngredients(selectedRecipes) {
  const byKey = new Map();

  for (const entry of selectedRecipes || []) {
    const recipe = entry.recipeSnapshot || entry;
    if (!recipe || !Array.isArray(recipe.ingredients)) continue;
    const recipeTitle = recipe.title || entry.title || 'Rezept';

    for (const ing of recipe.ingredients) {
      if (!ing || ing.divider) continue;
      const name = String(ing.name || '').trim();
      if (!name) continue;
      const normKey = normalizeIngredientKey(name);

      if (!byKey.has(normKey)) {
        byKey.set(normKey, {
          key: 'ing:' + normKey,
          name,
          category: categorizeIngredient(name),
          sources: new Set([recipeTitle])
        });
      } else {
        const item = byKey.get(normKey);
        if (name.length > item.name.length && !name.includes('(')) {
          item.name = name;
        }
        item.sources.add(recipeTitle);
      }
    }
  }

  return [...byKey.values()]
    .map((item) => ({
      key: item.key,
      name: item.name,
      category: item.category,
      sources: [...item.sources]
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de-CH', { sensitivity: 'base' }));
}

// ================= SHOPPING LIST STATE & PERSISTENCE =================
const shoppingState = {
  recipes: [],
  customItems: [],
  checkedKeys: new Set(),
  hideChecked: false,
  groupByCategory: true
};

function loadShoppingStorage() {
  try {
    const raw = localStorage.getItem(SHOPPING_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.recipes)) shoppingState.recipes = parsed.recipes;
    if (Array.isArray(parsed.customItems)) shoppingState.customItems = parsed.customItems;
    if (Array.isArray(parsed.checkedKeys)) shoppingState.checkedKeys = new Set(parsed.checkedKeys);
    if (typeof parsed.hideChecked === 'boolean') shoppingState.hideChecked = parsed.hideChecked;
    if (typeof parsed.groupByCategory === 'boolean') shoppingState.groupByCategory = parsed.groupByCategory;
  } catch (err) {
    console.warn('Shopping storage load failed:', err);
  }
}

function saveShoppingStorage() {
  try {
    localStorage.setItem(SHOPPING_STORAGE_KEY, JSON.stringify({
      recipes: shoppingState.recipes,
      customItems: shoppingState.customItems,
      checkedKeys: [...shoppingState.checkedKeys],
      hideChecked: shoppingState.hideChecked,
      groupByCategory: shoppingState.groupByCategory
    }));
  } catch (err) {
    console.warn('Shopping storage save failed:', err);
  }
}

function recipeFingerprint(recipe) {
  const title = String(recipe?.title || '').trim().toLowerCase();
  const ings = (recipe?.ingredients || [])
    .filter((i) => i && !i.divider && (i.name || '').trim())
    .map((i) => normalizeIngredientKey(i.name))
    .join('|');
  return `${title}::${ings}`;
}

function getSelectableRecipes() {
  const list = [];
  const byId = new Map();
  const byFingerprint = new Map();

  const register = (recipe, sourceTag) => {
    if (!recipe) return;
    const id = recipe.id || ('r-' + (recipe.title || 'rezept'));
    if (byId.has(id)) return;
    const fp = recipeFingerprint(recipe);
    if (byFingerprint.has(fp) && !isRecipeSelected(id)) return;
    const entry = {
      id,
      title: recipe.title || 'Ohne Titel',
      image: recipe.image || '',
      sourceTag,
      recipe
    };
    byId.set(id, entry);
    byFingerprint.set(fp, entry);
    list.push(entry);
  };

  state.repoRecipes.forEach((r) => register(r, 'Repo'));
  if (state.recipe) register(state.recipe, 'Aktuell');
  state.collection.forEach((r) => register(r, 'Lokal'));

  // Keep any previously selected recipe snapshots that are no longer in current/repo/local
  shoppingState.recipes.forEach((saved) => {
    if (!byId.has(saved.id) && saved.recipeSnapshot) {
      register(saved.recipeSnapshot, 'Ausgewählt');
    }
  });

  return list;
}

function isRecipeSelected(id) {
  return shoppingState.recipes.some((r) => r.id === id);
}

function toggleRecipeSelection(recipe, forceSelected = null) {
  if (!recipe) return;
  const id = recipe.id || ('r-' + (recipe.title || Date.now()));
  const idx = shoppingState.recipes.findIndex((r) => r.id === id);
  const shouldSelect = forceSelected !== null ? forceSelected : idx < 0;

  if (shouldSelect) {
    const entry = {
      id,
      title: recipe.title || 'Ohne Titel',
      recipeSnapshot: clone(recipe)
    };
    if (idx >= 0) shoppingState.recipes[idx] = entry;
    else shoppingState.recipes.push(entry);
  } else if (idx >= 0) {
    shoppingState.recipes.splice(idx, 1);
  }

  saveShoppingStorage();
  updateShoppingBadge();
  if ($('shoppingDialog')?.open) {
    renderShoppingDialog();
  }
}

function getAllDisplayItems() {
  // Refresh snapshots from live recipes when available so edits stay current
  const liveById = new Map();
  if (state.recipe?.id) liveById.set(state.recipe.id, state.recipe);
  state.repoRecipes.forEach((r) => { if (r.id) liveById.set(r.id, r); });
  state.collection.forEach((r) => { if (r.id) liveById.set(r.id, r); });

  const activeEntries = shoppingState.recipes.map((entry) => ({
    ...entry,
    recipeSnapshot: liveById.get(entry.id) || entry.recipeSnapshot
  }));

  const merged = aggregateUniqueIngredients(activeEntries).map((it) => ({
    ...it,
    isCustom: false,
    checked: shoppingState.checkedKeys.has(it.key)
  }));

  const custom = shoppingState.customItems.map((c) => ({
    key: 'custom:' + c.id,
    id: c.id,
    name: c.text,
    category: c.category || categorizeIngredient(c.text),
    sources: ['Eigener Eintrag'],
    isCustom: true,
    checked: Boolean(c.checked)
  }));

  return [...merged, ...custom];
}

export function updateShoppingBadge() {
  const badge = $('shoppingCountBadge');
  if (!badge) return;
  const items = getAllDisplayItems();
  const remaining = items.filter((i) => !i.checked).length;
  badge.textContent = String(remaining);
  badge.hidden = remaining === 0;
}

export function addRecipeToShoppingList(recipe) {
  if (!recipe) return;
  const id = recipe.id || ('r-' + Date.now());
  const already = isRecipeSelected(id);
  toggleRecipeSelection(recipe, true);
  showToast(
    already
      ? `«${recipe.title || 'Rezept'}» ist bereits auf der Einkaufsliste`
      : `«${recipe.title || 'Rezept'}» zur Einkaufsliste hinzugefügt`
  );
}

export function formatShoppingListAsText() {
  const items = getAllDisplayItems().filter((i) => !shoppingState.hideChecked || !i.checked);
  if (!items.length) return '';

  const lines = ['Einkaufsliste'];
  if (shoppingState.recipes.length) {
    lines.push(`Rezepte: ${shoppingState.recipes.map((r) => r.title).join(', ')}`);
  }
  lines.push('');

  if (shoppingState.groupByCategory) {
    for (const cat of SHOPPING_CATEGORIES) {
      const catItems = items.filter((i) => i.category === cat.id);
      if (!catItems.length) continue;
      lines.push(`${cat.label}:`);
      for (const it of catItems) {
        const mark = it.checked ? '☑' : '☐';
        lines.push(`${mark} ${it.name}`);
      }
      lines.push('');
    }
  } else {
    for (const it of items) {
      const mark = it.checked ? '☑' : '☐';
      lines.push(`${mark} ${it.name}`);
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function renderShoppingDialog() {
  const selectable = getSelectableRecipes();
  const selectedCount = selectable.filter((s) => isRecipeSelected(s.id)).length;

  const pickerCountEl = $('shoppingRecipePickCount');
  if (pickerCountEl) {
    pickerCountEl.textContent = `${selectedCount} von ${selectable.length} ausgewählt`;
  }

  const btnAll = $('btnShoppingSelectAll');
  const btnNone = $('btnShoppingSelectNone');
  if (btnAll) btnAll.disabled = selectable.length === 0 || selectedCount === selectable.length;
  if (btnNone) btnNone.disabled = selectedCount === 0;

  // Render selectable recipe checklist
  const pickerGrid = $('shoppingRecipePicker');
  if (pickerGrid) {
    pickerGrid.innerHTML = '';
    if (!selectable.length) {
      pickerGrid.innerHTML = '<div class="hint">Keine Rezepte vorhanden.</div>';
    } else {
      selectable.forEach((entry) => {
        const checked = isRecipeSelected(entry.id);
        const label = document.createElement('label');
        label.className = 'shopping-recipe-pick' + (checked ? ' is-selected' : '');

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'shopping-checkbox';
        cb.checked = checked;
        cb.addEventListener('change', () => toggleRecipeSelection(entry.recipe, cb.checked));

        const info = document.createElement('span');
        info.className = 'shopping-recipe-pick-info';

        const titleRow = document.createElement('span');
        titleRow.className = 'shopping-recipe-pick-title';
        titleRow.textContent = entry.title;

        const ingCount = (entry.recipe.ingredients || []).filter((i) => i && !i.divider && (i.name || '').trim()).length;
        const metaRow = document.createElement('span');
        metaRow.className = 'shopping-recipe-pick-meta';
        metaRow.textContent = `${entry.sourceTag} · ${ingCount} Zutaten`;

        info.append(titleRow, metaRow);
        label.append(cb, info);
        pickerGrid.appendChild(label);
      });
    }
  }

  // Sync toggles
  const chkGroup = $('chkShoppingGroupCat');
  if (chkGroup) chkGroup.checked = shoppingState.groupByCategory;
  const chkHide = $('chkShoppingHideChecked');
  if (chkHide) chkHide.checked = shoppingState.hideChecked;

  // Render unique ingredient checklist (without amounts!)
  const allItems = getAllDisplayItems();
  const checkedCount = allItems.filter((i) => i.checked).length;
  const visibleItems = shoppingState.hideChecked ? allItems.filter((i) => !i.checked) : allItems;

  const summaryEl = $('shoppingSummary');
  if (summaryEl) {
    if (!allItems.length) {
      summaryEl.textContent = 'Noch keine Zutaten ausgewählt';
    } else {
      summaryEl.textContent = `${allItems.length} einzigartige Zutaten · ${checkedCount} erledigt`;
    }
  }

  const progFill = $('shoppingProgressFill');
  if (progFill) {
    const pct = allItems.length ? Math.round((checkedCount / allItems.length) * 100) : 0;
    progFill.style.inlineSize = `${pct}%`;
  }

  const container = $('shoppingItemsList');
  if (!container) return;
  container.innerHTML = '';

  const showSourceTags = shoppingState.recipes.length > 1;

  const buildRow = (item) => {
    const row = document.createElement('div');
    row.className = 'shopping-item-row' + (item.checked ? ' is-checked' : '');

    const label = document.createElement('label');
    label.className = 'shopping-item-label';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'shopping-checkbox';
    cb.checked = item.checked;
    cb.addEventListener('change', () => {
      if (item.isCustom) {
        const target = shoppingState.customItems.find((c) => c.id === item.id);
        if (target) target.checked = cb.checked;
      } else {
        if (cb.checked) shoppingState.checkedKeys.add(item.key);
        else shoppingState.checkedKeys.delete(item.key);
      }
      saveShoppingStorage();
      updateShoppingBadge();
      renderShoppingDialog();
    });

    const content = document.createElement('span');
    content.className = 'shopping-item-text';

    const nameEl = document.createElement('span');
    nameEl.className = 'shopping-item-name';
    nameEl.textContent = item.name;
    content.appendChild(nameEl);

    if (showSourceTags && !item.isCustom && item.sources.length) {
      const srcEl = document.createElement('span');
      srcEl.className = 'shopping-item-sources';
      srcEl.textContent = item.sources.join(' · ');
      content.appendChild(srcEl);
    }

    label.append(cb, content);
    row.appendChild(label);

    if (item.isCustom) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-ghost btn-icon';
      del.textContent = '×';
      del.setAttribute('aria-label', `${item.name} entfernen`);
      del.addEventListener('click', () => {
        shoppingState.customItems = shoppingState.customItems.filter((c) => c.id !== item.id);
        saveShoppingStorage();
        updateShoppingBadge();
        renderShoppingDialog();
      });
      row.appendChild(del);
    }

    return row;
  };

  if (!allItems.length) {
    container.innerHTML = '<div class="shopping-empty-state">Wähle oben ein oder mehrere Rezepte aus – alle Zutaten werden automatisch einmalig (ohne Mengenangaben) aufgelistet.</div>';
  } else if (!visibleItems.length) {
    container.innerHTML = '<div class="shopping-empty-state">Alles eingekauft! Alle Einträge sind abgehakt.</div>';
  } else if (shoppingState.groupByCategory) {
    for (const cat of SHOPPING_CATEGORIES) {
      const catItems = visibleItems.filter((i) => i.category === cat.id);
      if (!catItems.length) continue;

      const group = document.createElement('section');
      group.className = 'shopping-cat-group';

      const heading = document.createElement('h2');
      heading.className = 'shopping-cat-heading';
      heading.innerHTML = `<span>${cat.label}</span><span class="shopping-cat-count">${catItems.length}</span>`;
      group.appendChild(heading);

      const listEl = document.createElement('div');
      listEl.className = 'shopping-cat-items';
      catItems.forEach((it) => listEl.appendChild(buildRow(it)));
      group.appendChild(listEl);

      container.appendChild(group);
    }
  } else {
    const flatWrap = document.createElement('div');
    flatWrap.className = 'shopping-cat-items';
    visibleItems.forEach((it) => flatWrap.appendChild(buildRow(it)));
    container.appendChild(flatWrap);
  }

  const hasAny = allItems.length > 0;
  const btnCopy = $('btnCopyShoppingList');
  if (btnCopy) btnCopy.disabled = !hasAny;
  const btnShare = $('btnShareShoppingList');
  if (btnShare) {
    btnShare.hidden = !navigator.share;
    btnShare.disabled = !hasAny;
  }
  const btnClear = $('btnClearShoppingList');
  if (btnClear) btnClear.disabled = !hasAny;
  const btnUncheck = $('btnUncheckShoppingList');
  if (btnUncheck) btnUncheck.hidden = checkedCount === 0;

  updateShoppingBadge();
}

export function openShoppingDialog() {
  renderShoppingDialog();
  const dialog = $('shoppingDialog');
  if (dialog && !dialog.open) {
    dialog.showModal();
  }
}

export function initShoppingList() {
  loadShoppingStorage();
  updateShoppingBadge();

  $('btnOpenShopping')?.addEventListener('click', openShoppingDialog);

  $('btnShoppingSelectAll')?.addEventListener('click', () => {
    const selectable = getSelectableRecipes();
    shoppingState.recipes = selectable.map((s) => ({
      id: s.id,
      title: s.title,
      recipeSnapshot: clone(s.recipe)
    }));
    saveShoppingStorage();
    renderShoppingDialog();
  });

  $('btnShoppingSelectNone')?.addEventListener('click', () => {
    shoppingState.recipes = [];
    saveShoppingStorage();
    renderShoppingDialog();
  });

  const addCustomItem = () => {
    const inp = $('inputShoppingCustomItem');
    const text = (inp?.value || '').trim();
    if (!text) return;
    shoppingState.customItems.push({
      id: 'c-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      text,
      category: categorizeIngredient(text),
      checked: false
    });
    inp.value = '';
    saveShoppingStorage();
    renderShoppingDialog();
    inp.focus();
  };

  $('btnShoppingAddCustom')?.addEventListener('click', addCustomItem);
  $('inputShoppingCustomItem')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomItem();
    }
  });

  $('chkShoppingGroupCat')?.addEventListener('change', (e) => {
    shoppingState.groupByCategory = e.target.checked;
    saveShoppingStorage();
    renderShoppingDialog();
  });

  $('chkShoppingHideChecked')?.addEventListener('change', (e) => {
    shoppingState.hideChecked = e.target.checked;
    saveShoppingStorage();
    renderShoppingDialog();
  });

  $('btnUncheckShoppingList')?.addEventListener('click', () => {
    shoppingState.checkedKeys.clear();
    shoppingState.customItems.forEach((c) => { c.checked = false; });
    saveShoppingStorage();
    renderShoppingDialog();
    showToast('Alle Häkchen zurückgesetzt');
  });

  $('btnClearShoppingList')?.addEventListener('click', () => {
    shoppingState.recipes = [];
    shoppingState.customItems = [];
    shoppingState.checkedKeys.clear();
    saveShoppingStorage();
    renderShoppingDialog();
    showToast('Einkaufsliste geleert');
  });

  $('btnCopyShoppingList')?.addEventListener('click', async () => {
    const text = formatShoppingListAsText();
    if (!text) return;
    await copyText(text, 'Einkaufsliste kopiert!');
  });

  $('btnShareShoppingList')?.addEventListener('click', async () => {
    const text = formatShoppingListAsText();
    if (!text || !navigator.share) return;
    try {
      await navigator.share({
        title: 'Einkaufsliste',
        text
      });
    } catch (_) {}
  });
}
