// ================= SMART MULTI-RECIPE SHOPPING LIST (MERGING & SWISS AISLE CATEGORIES) =================
import { $, state, clone, showToast, copyText } from './state.js';
import {
  parseCountNumber,
  formatCountNumber,
  parseServingsString,
  formatServingsString,
  scaleAmountText,
  formatScaledNumeric
} from './scaler.js';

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
  // Check pantry liquids/sauces/preserves first so e.g. "Gemüsebouillon", "Apfelmus", "Tomatenpüree", "Kokosmilch", "Olivenöl" land in Pantry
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
  [/\bscheiben\b/g, 'scheibe'],
  [/\bbrötchen\b/g, 'brötchen']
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

const UNIT_SPECS = [
  // Mass (base: g)
  { re: /^mg\.?$/i, group: 'mass', factor: 0.001, label: 'mg' },
  { re: /^g\.?$|^gramm$/i, group: 'mass', factor: 1, label: 'g' },
  { re: /^kg\.?$|^kilogramm$/i, group: 'mass', factor: 1000, label: 'kg' },
  // Volume (base: ml)
  { re: /^ml\.?$/i, group: 'volume', factor: 1, label: 'ml' },
  { re: /^cl\.?$/i, group: 'volume', factor: 10, label: 'cl' },
  { re: /^dl\.?$/i, group: 'volume', factor: 100, label: 'dl' },
  { re: /^l\.?$|^liter$/i, group: 'volume', factor: 1000, label: 'l' },
  // Spoons
  { re: /^el\.?$|^esslöffel$/i, group: 'el', factor: 1, label: 'EL' },
  { re: /^tl\.?$|^teelöffel$/i, group: 'tl', factor: 1, label: 'TL' },
  // Piece / container units
  { re: /^stk\.?$|^stück(?:e)?$/i, group: 'stk', factor: 1, sg: 'Stück', pl: 'Stück' },
  { re: /^bund$|^bünde$/i, group: 'bund', factor: 1, sg: 'Bund', pl: 'Bund' },
  { re: /^dose(?:n)?$/i, group: 'dose', factor: 1, sg: 'Dose', pl: 'Dosen' },
  { re: /^becher$/i, group: 'becher', factor: 1, sg: 'Becher', pl: 'Becher' },
  { re: /^zehe(?:n)?$/i, group: 'zehe', factor: 1, sg: 'Zehe', pl: 'Zehen' },
  { re: /^prise(?:n)?$/i, group: 'prise', factor: 1, sg: 'Prise', pl: 'Prisen' },
  { re: /^päckli$|^päckchen$|^pck\.?$|^packung(?:en)?$/i, group: 'pack', factor: 1, sg: 'Päckli', pl: 'Päckli' },
  { re: /^scheibe(?:n)?$/i, group: 'scheibe', factor: 1, sg: 'Scheibe', pl: 'Scheiben' },
  { re: /^zweig(?:lein|li|e)?$/i, group: 'zweig', factor: 1, sg: 'Zweig', pl: 'Zweige' },
  { re: /^glas$|^gläser$/i, group: 'glas', factor: 1, sg: 'Glas', pl: 'Gläser' },
  { re: /^flasche(?:n)?$/i, group: 'flasche', factor: 1, sg: 'Flasche', pl: 'Flaschen' },
  { re: /^rolle(?:n)?$/i, group: 'rolle', factor: 1, sg: 'Rolle', pl: 'Rollen' },
  { re: /^kugel(?:n)?$/i, group: 'kugel', factor: 1, sg: 'Kugel', pl: 'Kugeln' },
  { re: /^handvoll$/i, group: 'handvoll', factor: 1, sg: 'Handvoll', pl: 'Handvoll' }
];

export function parseAmountParts(amountRaw) {
  const raw = String(amountRaw || '').trim();
  if (!raw) return { kind: 'empty', raw: '' };

  const m = raw.match(
    /^(?:(?:ca\.?|gut|knapp)\s+)?(\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔])?|\d+\s*\/\s*\d+|[½¼¾⅓⅔])(?:\s*[-–]\s*(\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔])?|\d+\s*\/\s*\d+|[½¼¾⅓⅔]))?(?:\s+(.+)|([a-zA-ZäöüÄÖÜ.]+))?$/i
  );
  if (!m) {
    return { kind: 'text', text: raw };
  }

  const v1 = parseCountNumber(m[1]);
  if (v1 == null) return { kind: 'text', text: raw };
  const v2 = m[2] ? parseCountNumber(m[2]) : null;
  const unitStr = String(m[3] || m[4] || '').trim();

  if (!unitStr) {
    return { kind: 'num', group: 'count', val: v1, valMax: v2, unitRaw: '', preferDl: false };
  }

  for (const spec of UNIT_SPECS) {
    if (spec.re.test(unitStr)) {
      return {
        kind: 'num',
        group: spec.group,
        val: v1 * spec.factor,
        valMax: v2 != null ? v2 * spec.factor : null,
        unitRaw: spec.label || spec.sg,
        spec,
        preferDl: /^dl\.?$/i.test(unitStr)
      };
    }
  }

  return {
    kind: 'num',
    group: 'custom:' + unitStr.toLowerCase(),
    val: v1,
    valMax: v2,
    unitRaw: unitStr,
    preferDl: false
  };
}

function formatAggregatedBucket(bucket) {
  const fmtVal = (v, unitHint) => formatScaledNumeric(v, unitHint);

  if (bucket.group === 'mass') {
    const useKg = bucket.val >= 1000;
    const div = useKg ? 1000 : 1;
    const u = useKg ? 'kg' : 'g';
    const v1 = fmtVal(bucket.val / div, u);
    if (bucket.valMax != null) {
      return `${v1}–${fmtVal(bucket.valMax / div, u)} ${u}`;
    }
    return `${v1} ${u}`;
  }

  if (bucket.group === 'volume') {
    if (bucket.val >= 1000) {
      const v1 = fmtVal(bucket.val / 1000, 'l');
      if (bucket.valMax != null) return `${v1}–${fmtVal(bucket.valMax / 1000, 'l')} l`;
      return `${v1} l`;
    }
    const dlVal = bucket.val / 100;
    const cleanDl = Math.abs(dlVal * 4 - Math.round(dlVal * 4)) < 0.04;
    if (bucket.val >= 100 && (bucket.preferDl || cleanDl)) {
      const v1 = fmtVal(dlVal, 'dl');
      if (bucket.valMax != null) return `${v1}–${fmtVal(bucket.valMax / 100, 'dl')} dl`;
      return `${v1} dl`;
    }
    const v1 = fmtVal(bucket.val, 'ml');
    if (bucket.valMax != null) return `${v1}–${fmtVal(bucket.valMax, 'ml')} ml`;
    return `${v1} ml`;
  }

  if (bucket.group === 'count') {
    const v1 = fmtVal(bucket.val, '');
    if (bucket.valMax != null) return `${v1}–${fmtVal(bucket.valMax, '')}`;
    return v1;
  }

  if (bucket.group === 'el' || bucket.group === 'tl') {
    const u = bucket.group === 'el' ? 'EL' : 'TL';
    const v1 = fmtVal(bucket.val, u);
    if (bucket.valMax != null) return `${v1}–${fmtVal(bucket.valMax, u)} ${u}`;
    return `${v1} ${u}`;
  }

  const refVal = bucket.valMax != null ? bucket.valMax : bucket.val;
  const unitLabel = bucket.spec
    ? (refVal <= 1 ? (bucket.spec.sg || bucket.spec.label) : (bucket.spec.pl || bucket.spec.label))
    : bucket.unitRaw;
  const v1 = fmtVal(bucket.val, unitLabel);
  if (bucket.valMax != null) return `${v1}–${fmtVal(bucket.valMax, unitLabel)} ${unitLabel}`.trim();
  return `${v1} ${unitLabel}`.trim();
}

/**
 * Pure aggregator: merges scaled ingredients across selected shopping recipes into
 * de-duplicated, unit-normalized, categorized items.
 */
export function aggregateShoppingItems(selectedRecipes) {
  const byKey = new Map();

  for (const entry of selectedRecipes || []) {
    const recipe = entry.recipeSnapshot;
    if (!recipe || !Array.isArray(recipe.ingredients)) continue;
    const base = entry.baseCount;
    const target = entry.targetCount;
    const factor = (base && target && base > 0) ? (target / base) : 1;
    const recipeTitle = recipe.title || entry.title || 'Rezept';

    for (const ing of recipe.ingredients) {
      if (!ing || ing.divider) continue;
      const name = String(ing.name || '').trim();
      if (!name) continue;
      const scaledAmt = scaleAmountText(ing.amount || '', factor);
      const parsed = parseAmountParts(scaledAmt);
      const normKey = normalizeIngredientKey(name);

      if (!byKey.has(normKey)) {
        byKey.set(normKey, {
          key: 'ing:' + normKey,
          name,
          category: categorizeIngredient(name),
          buckets: new Map(),
          textAmounts: new Set(),
          sources: new Set()
        });
      }

      const item = byKey.get(normKey);
      // Prefer slightly richer/plural name if the new one is longer (without parenthetical spam)
      if (name.length > item.name.length && !name.includes('(')) {
        item.name = name;
      }
      item.sources.add(recipeTitle);

      if (parsed.kind === 'num') {
        const bKey = parsed.group;
        if (!item.buckets.has(bKey)) {
          item.buckets.set(bKey, {
            group: parsed.group,
            val: parsed.val,
            valMax: parsed.valMax,
            unitRaw: parsed.unitRaw,
            spec: parsed.spec,
            preferDl: parsed.preferDl
          });
        } else {
          const b = item.buckets.get(bKey);
          const prevMax = b.valMax != null ? b.valMax : b.val;
          b.val += parsed.val;
          if (parsed.valMax != null || b.valMax != null) {
            b.valMax = prevMax + (parsed.valMax != null ? parsed.valMax : parsed.val);
          }
          b.preferDl = b.preferDl || parsed.preferDl;
        }
      } else if (parsed.kind === 'text' && parsed.text) {
        item.textAmounts.add(parsed.text);
      }
    }
  }

  const results = [];
  for (const item of byKey.values()) {
    const parts = [];
    for (const bucket of item.buckets.values()) {
      parts.push(formatAggregatedBucket(bucket));
    }
    for (const txt of item.textAmounts.values()) {
      parts.push(txt);
    }
    results.push({
      key: item.key,
      name: item.name,
      amount: parts.join(' + '),
      category: item.category,
      sources: [...item.sources]
    });
  }

  return results;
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

function getAllDisplayItems() {
  const merged = aggregateShoppingItems(shoppingState.recipes).map((it) => ({
    ...it,
    isCustom: false,
    checked: shoppingState.checkedKeys.has(it.key)
  }));

  const custom = shoppingState.customItems.map((c) => ({
    key: 'custom:' + c.id,
    id: c.id,
    name: c.text,
    amount: '',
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

export function addRecipeToShoppingList(recipe, overrideCount = null) {
  if (!recipe) return;
  const id = recipe.id || ('r-' + Date.now());
  const parsed = parseServingsString(recipe.servings || '');
  const baseCount = parsed.count;
  const targetCount = overrideCount != null ? overrideCount : baseCount;

  const existing = shoppingState.recipes.find((r) => r.id === id);
  if (existing) {
    existing.recipeSnapshot = clone(recipe);
    existing.title = recipe.title || 'Rezept';
    existing.baseCount = baseCount;
    existing.unit = parsed.unit || '';
    existing.prefix = parsed.prefix || '';
    if (overrideCount != null) {
      existing.targetCount = overrideCount;
    } else if (existing.targetCount != null && baseCount != null) {
      existing.targetCount = Math.min(99, existing.targetCount + baseCount);
    }
    showToast(`«${existing.title}» in Einkaufsliste aktualisiert`);
  } else {
    shoppingState.recipes.push({
      id,
      title: recipe.title || 'Rezept',
      baseCount,
      targetCount,
      unit: parsed.unit || '',
      prefix: parsed.prefix || '',
      recipeSnapshot: clone(recipe)
    });
    showToast(`«${recipe.title || 'Rezept'}» zur Einkaufsliste hinzugefügt`);
  }

  saveShoppingStorage();
  updateShoppingBadge();
  if ($('shoppingDialog')?.open) {
    renderShoppingDialog();
  }
}

function getAvailableRecipeSources() {
  const options = [];
  const seen = new Set();

  if (state.recipe) {
    const id = state.recipe.id || 'current';
    seen.add(id);
    options.push({
      key: 'current',
      label: `Aktuell: ${state.recipe.title || 'Ohne Titel'}`,
      recipe: state.recipe
    });
  }
  state.repoRecipes.forEach((r, idx) => {
    if (seen.has(r.id)) return;
    seen.add(r.id);
    options.push({
      key: `repo:${idx}`,
      label: `[Repo] ${r.title || 'Ohne Titel'}`,
      recipe: r
    });
  });
  state.collection.forEach((r, idx) => {
    if (seen.has(r.id)) return;
    seen.add(r.id);
    options.push({
      key: `local:${idx}`,
      label: `[Lokal] ${r.title || 'Ohne Titel'}`,
      recipe: r
    });
  });
  return options;
}

function stepShoppingRecipe(entry, dir) {
  if (entry.targetCount == null) return;
  const cur = entry.targetCount;
  let next;
  if (dir > 0) {
    next = cur < 1 ? 1 : (Number.isInteger(cur) ? cur + 1 : Math.ceil(cur));
  } else {
    if (cur <= 0.5) next = 0.5;
    else if (cur <= 1) next = 0.5;
    else next = Number.isInteger(cur) ? cur - 1 : Math.floor(cur);
  }
  entry.targetCount = Math.min(99, Math.max(0.5, next));
  saveShoppingStorage();
  renderShoppingDialog();
}

export function formatShoppingListAsText() {
  const items = getAllDisplayItems().filter((i) => !shoppingState.hideChecked || !i.checked);
  if (!items.length) return '';

  const lines = ['Einkaufsliste'];
  if (shoppingState.recipes.length) {
    const recNames = shoppingState.recipes.map((r) => {
      const serv = r.targetCount != null ? formatServingsString(r.targetCount, r.unit, r.prefix) : '';
      return serv ? `${r.title} (${serv})` : r.title;
    });
    lines.push(`Rezepte: ${recNames.join(', ')}`);
  }
  lines.push('');

  if (shoppingState.groupByCategory) {
    for (const cat of SHOPPING_CATEGORIES) {
      const catItems = items.filter((i) => i.category === cat.id);
      if (!catItems.length) continue;
      lines.push(`${cat.label}:`);
      for (const it of catItems) {
        const mark = it.checked ? '☑' : '☐';
        const line = it.amount ? `${mark} ${it.amount} ${it.name}` : `${mark} ${it.name}`;
        lines.push(line);
      }
      lines.push('');
    }
  } else {
    for (const it of items) {
      const mark = it.checked ? '☑' : '☐';
      lines.push(it.amount ? `${mark} ${it.amount} ${it.name}` : `${mark} ${it.name}`);
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function renderShoppingDialog() {
  // Populate recipe selector
  const sel = $('selectShoppingAddRecipe');
  const sources = getAvailableRecipeSources();
  if (sel) {
    const prev = sel.value;
    sel.innerHTML = '';
    sources.forEach((opt) => {
      const el = document.createElement('option');
      el.value = opt.key;
      el.textContent = opt.label;
      sel.appendChild(el);
    });
    if (sources.some((s) => s.key === prev)) sel.value = prev;
  }

  // Render selected recipes strip
  const recList = $('shoppingRecipeChips');
  if (recList) {
    recList.innerHTML = '';
    if (!shoppingState.recipes.length) {
      recList.innerHTML = '<div class="hint">Noch keine Rezepte auf der Einkaufsliste. Wähle oben ein Rezept aus oder füge eigene Einträge hinzu.</div>';
    } else {
      shoppingState.recipes.forEach((entry) => {
        const chip = document.createElement('div');
        chip.className = 'shopping-recipe-card';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'shopping-recipe-title-wrap';
        const titleEl = document.createElement('div');
        titleEl.className = 'shopping-recipe-title';
        titleEl.textContent = entry.title;
        const servEl = document.createElement('div');
        servEl.className = 'shopping-recipe-serv';
        servEl.textContent = entry.targetCount != null
          ? formatServingsString(entry.targetCount, entry.unit, entry.prefix)
          : (entry.recipeSnapshot?.servings || 'Originalmenge');
        titleWrap.append(titleEl, servEl);

        const controls = document.createElement('div');
        controls.className = 'shopping-recipe-controls';

        if (entry.targetCount != null) {
          const stepper = document.createElement('div');
          stepper.className = 'mini-stepper';

          const btnMinus = document.createElement('button');
          btnMinus.type = 'button';
          btnMinus.className = 'mini-step-btn';
          btnMinus.textContent = '−';
          btnMinus.setAttribute('aria-label', `${entry.title}: Anzahl verringern`);
          btnMinus.addEventListener('click', () => stepShoppingRecipe(entry, -1));

          const val = document.createElement('span');
          val.className = 'mini-step-val';
          val.textContent = formatCountNumber(entry.targetCount);

          const btnPlus = document.createElement('button');
          btnPlus.type = 'button';
          btnPlus.className = 'mini-step-btn';
          btnPlus.textContent = '+';
          btnPlus.setAttribute('aria-label', `${entry.title}: Anzahl erhöhen`);
          btnPlus.addEventListener('click', () => stepShoppingRecipe(entry, +1));

          stepper.append(btnMinus, val, btnPlus);
          controls.appendChild(stepper);
        }

        const btnRem = document.createElement('button');
        btnRem.type = 'button';
        btnRem.className = 'btn btn-ghost btn-icon';
        btnRem.textContent = '×';
        btnRem.title = 'Rezept entfernen';
        btnRem.setAttribute('aria-label', `${entry.title} von Einkaufsliste entfernen`);
        btnRem.addEventListener('click', () => {
          shoppingState.recipes = shoppingState.recipes.filter((r) => r.id !== entry.id);
          saveShoppingStorage();
          updateShoppingBadge();
          renderShoppingDialog();
        });

        controls.appendChild(btnRem);
        chip.append(titleWrap, controls);
        recList.appendChild(chip);
      });
    }
  }

  // Sync toggles
  const chkGroup = $('chkShoppingGroupCat');
  if (chkGroup) chkGroup.checked = shoppingState.groupByCategory;
  const chkHide = $('chkShoppingHideChecked');
  if (chkHide) chkHide.checked = shoppingState.hideChecked;

  // Render checklist
  const allItems = getAllDisplayItems();
  const checkedCount = allItems.filter((i) => i.checked).length;
  const visibleItems = shoppingState.hideChecked ? allItems.filter((i) => !i.checked) : allItems;

  const summaryEl = $('shoppingSummary');
  if (summaryEl) {
    if (!allItems.length) {
      summaryEl.textContent = 'Liste ist leer';
    } else {
      summaryEl.textContent = `${checkedCount} von ${allItems.length} erledigt`;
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
    cb.className = 'cook-checkbox';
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

    const mainLine = document.createElement('span');
    mainLine.className = 'shopping-item-main';
    if (item.amount) {
      const amtEl = document.createElement('strong');
      amtEl.className = 'shopping-item-amount';
      amtEl.textContent = item.amount;
      mainLine.appendChild(amtEl);
    }
    const nameEl = document.createElement('span');
    nameEl.className = 'shopping-item-name';
    nameEl.textContent = item.name;
    mainLine.appendChild(nameEl);
    content.appendChild(mainLine);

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
    container.innerHTML = '<div class="shopping-empty-state">Füge oben dein aktuelles Rezept (oder mehrere Rezepte) hinzu – gleiche Zutaten werden automatisch zusammengerechnet und nach Supermarkt-Abteilungen sortiert.</div>';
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

  // Toggle footer buttons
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

  $('btnShoppingAddSelected')?.addEventListener('click', () => {
    const sel = $('selectShoppingAddRecipe');
    const key = sel?.value;
    if (!key) return;
    const match = getAvailableRecipeSources().find((s) => s.key === key);
    if (match?.recipe) {
      addRecipeToShoppingList(match.recipe);
    }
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
