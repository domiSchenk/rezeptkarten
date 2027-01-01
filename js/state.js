// ================= STATE, FACTORIES & SHARED UTILITIES =================

export const STORAGE_KEY = 'rezeptkarten_studio_v1';

export const $ = (id) => document.getElementById(id);

export function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function slugify(str) {
  return (str || 'rezeptkarte')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'rezeptkarte';
}

let toastTimer = null;
export function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 2800);
}

export function triggerDownload(href, filename) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function copyText(str, okMsg) {
  try {
    await navigator.clipboard.writeText(str);
    showToast(okMsg);
  } catch (_) {
    const ta = document.createElement('textarea');
    ta.value = str;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(okMsg);
  }
}

// Default Swiss Älplermagronen example matching the reference card
export function createDefaultRecipe() {
  return {
    id: 'default-aelplermagronen',
    title: 'Älplermagronen',
    servings: 'für 6 Personen',
    image: 'recipes/images/aelplermagronen.jpg',
    photoZoom: 108,
    photoX: 50,
    photoY: 52,
    ingredients: [
      { amount: '3', name: 'Zwiebeln' },
      { amount: '3', name: 'Knoblauchzehen' },
      { amount: '600 g', name: 'fest kochende Kartoffeln' },
      { amount: '225 g', name: 'Speckwürfeli' },
      { divider: true },
      { amount: '7.5 dl', name: 'Gemüsebouillon' },
      { amount: '3 dl', name: 'Halbrahm' },
      { amount: '375 g', name: 'Teigwaren (z. B. Älplermagronen)' },
      { divider: true },
      { amount: '90 g', name: 'geriebener Emmentaler' },
      { amount: '0.75 TL', name: 'Salz' },
      { amount: 'wenig', name: 'Pfeffer' }
    ],
    autoBackIngredients: true,
    manualBackIngredients: '',
    steps: [
      'Zwiebeln, Knoblauch und Kartoffeln schälen. Zwiebeln in Ringe, Knoblauch in Scheibchen und Kartoffeln in Würfel schneiden. Zwiebeln, Knoblauch und Speck in einer beschichteten Bratpfanne goldbraun braten, herausnehmen, beiseite stellen.',
      'Bouillon und Rahm in einer Pfanne aufkochen, Kartoffeln und Teigwaren beigeben, zugedeckt bei kleiner Hitze ca. 10 Min. kochen, bis die Teigwaren al dente sind.',
      'Käse unter die Kartoffeln und Teigwaren mischen, würzen, auf Teller verteilen. Beiseite gestellte Speckmischung darauf anrichten.'
    ],
    tip: 'Dazu passt: Apfelmus.'
  };
}

export function createBlankRecipe() {
  return {
    id: 'card-' + Date.now(),
    title: 'Neues Rezept',
    servings: 'für 4 Personen',
    image: '',
    photoZoom: 100,
    photoX: 50,
    photoY: 50,
    ingredients: [
      { amount: '250 g', name: 'Hauptzutat' },
      { amount: '1 EL', name: 'Olivenöl' },
      { amount: 'wenig', name: 'Salz und Pfeffer' }
    ],
    autoBackIngredients: true,
    manualBackIngredients: '',
    steps: [
      'Zutaten vorbereiten und schneiden.',
      'In einer Pfanne zubereiten und abschmecken.'
    ],
    tip: ''
  };
}

export function createDefaultPrinterCalibration() {
  return {
    flip: 'short',
    rotateBack180: false,
    offsetX: 0,
    offsetY: 0,
    scale: 100
  };
}

export const state = {
  recipe: createDefaultRecipe(),
  importedFromUrl: false,
  collection: [],
  repoRecipes: [],
  printSlots: ['current', 'current', 'current', 'current'],
  settings: {
    density: 'auto',
    minimalInk: false,
    showFrame: true,
    view: 'both',
    printerCalibration: createDefaultPrinterCalibration()
  }
};

/**
 * Resets recipe import query parameters / hash in the browser URL bar
 * without reloading the page.
 */
export function clearRecipeUrl() {
  state.importedFromUrl = false;
  try {
    const url = new URL(window.location.href);
    if (!url.search && !url.hash) return false;
    url.search = '';
    url.hash = '';
    window.history.replaceState(window.history.state, '', url.toString());
    return true;
  } catch (_) {
    return false;
  }
}

export function loadStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      state.collection = [clone(state.recipe)];
      return;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.collection) && parsed.collection.length) {
      state.collection = parsed.collection;
    } else {
      state.collection = [clone(state.recipe)];
    }
    if (parsed.current) {
      state.recipe = { ...createBlankRecipe(), ...parsed.current };
    }
    if (parsed.settings) {
      state.settings = {
        ...state.settings,
        ...parsed.settings,
        printerCalibration: {
          ...createDefaultPrinterCalibration(),
          ...(parsed.settings.printerCalibration || {})
        }
      };
    }
  } catch (err) {
    console.warn('Storage load failed:', err);
    state.collection = [clone(state.recipe)];
  }
}

export function saveStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      current: state.recipe,
      collection: state.collection,
      settings: state.settings
    }));
  } catch (err) {
    console.warn('Storage quota warning:', err);
  }
}
