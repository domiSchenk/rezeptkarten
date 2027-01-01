// ================= INGREDIENT, URL QUERY, IMAGE & JSON-LD PARSERS =================
import { createBlankRecipe } from './state.js';

// Smart German/Swiss ingredient line splitter (amount vs ingredient name)
const UNIT_WORDS = '(?:kg|g|mg|dl|ml|cl|l|EL|TL|Esslöffel|Teelöffel|Stk\\.?|Stück|Stücke|Prise|Prisen|Bund|Bünde|Dose|Dosen|Becher|Päckchen|Pck\\.?|Päckli|Packung|Packungen|Scheibe|Scheiben|Zehe|Zehen|Zweiglein|Zweigli|Zweig|Zweige|Stängel|Stengel|Tasse|Tassen|Glas|Gläser|Handvoll|Spritzer|Tropfen|Msp\\.?|Messerspitze|cm|Blatt|Blätter|Kugel|Kugeln|Rolle|Rollen|Würfel|Kopf|Köpfe|Flasche|Flaschen|Beutel|Schale|Schalen|Tafel|Tafeln)';
const AMOUNT_REGEX = new RegExp(
  '^((?:ca\\.?\\s*)?(?:\\d+(?:[.,/]\\d+)?(?:\\s*[-–]\\s*\\d+(?:[.,/]\\d+)?)?(?:\\s*[½¼¾⅓⅔])?|[½¼¾⅓⅔])(?:\\s*' + UNIT_WORDS + ')?|wenig|etwas|reichlich|nach Bedarf)\\s+(.+)$',
  'i'
);

export function parseIngredientLine(raw) {
  const line = raw.trim();
  if (!line || /^-{2,}$/.test(line) || line === '—') {
    return { divider: true };
  }
  if (line.includes('|')) {
    const idx = line.indexOf('|');
    return {
      amount: line.slice(0, idx).trim(),
      name: line.slice(idx + 1).trim()
    };
  }
  const m = line.match(AMOUNT_REGEX);
  if (m) {
    return { amount: m[1].trim(), name: m[2].trim() };
  }
  return { amount: '', name: line };
}

export function ingredientsToBulkText(items) {
  return items.map((item) => {
    if (item.divider) return '---';
    return item.amount ? `${item.amount} ${item.name}`.trim() : item.name;
  }).join('\n');
}

export function parseBulkIngredients(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (out.length && !out[out.length - 1].divider) out.push({ divider: true });
      continue;
    }
    out.push(parseIngredientLine(trimmed));
  }
  while (out.length && out[out.length - 1].divider) out.pop();
  return out;
}

export function getBackIngredientsList(recipe) {
  if (!recipe.autoBackIngredients) {
    const lines = (recipe.manualBackIngredients || '').split(/\r?\n/);
    const out = [];
    for (const raw of lines) {
      const t = raw.trim();
      if (!t || /^-{2,}$/.test(t)) {
        if (out.length && !out[out.length - 1].divider) out.push({ divider: true });
      } else {
        out.push({ name: t });
      }
    }
    while (out.length && out[out.length - 1].divider) out.pop();
    return out;
  }
  const out = [];
  for (const item of recipe.ingredients) {
    if (item.divider) {
      if (out.length && !out[out.length - 1].divider) out.push({ divider: true });
    } else if (item.name && item.name.trim()) {
      out.push({ name: item.name.trim() });
    }
  }
  while (out.length && out[out.length - 1].divider) out.pop();
  return out;
}

// ================= HIGH-RES IMAGE URL HELPERS =================
export function upgradeRecipeImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:')) return trimmed;
  return trimmed.replace(
    /(recipeimages\.migros\.ch\/[^?#]*?\/)(?:resize-width|v-w)-(\d+)\//i,
    (match, prefix, widthStr) => (Number(widthStr) < 1200 ? `${prefix}resize-width-1920/` : match)
  );
}

export function pickBestJsonLdImage(rawImage) {
  if (!rawImage) return '';
  const items = (Array.isArray(rawImage) ? rawImage : [rawImage]).map((entry) => {
    if (typeof entry === 'string') return { url: entry, width: 0 };
    if (entry && typeof entry === 'object') {
      const w = Number(entry.width?.value ?? entry.width) || 0;
      return { url: entry.url || entry.contentUrl || '', width: w };
    }
    return { url: '', width: 0 };
  }).filter((item) => item.url);
  if (!items.length) return '';
  const score = (item) => {
    const u = item.url;
    const arBonus = /(?:^|[-_/])(1[-x]1|4[-x]3|3[-x]4|2[-x]3)(?:[-_/.]|$)/i.test(u)
      ? 500
      : (/(?:^|[-_/])16[-x]9(?:[-_/.]|$)/i.test(u) ? -200 : 0);
    return item.width * 10 + arBonus;
  };
  items.sort((a, b) => score(b) - score(a));
  return upgradeRecipeImageUrl(items[0].url);
}

// ================= QUERY PARAMETER IMPORT / EXPORT =================
export function parseRecipeFromSearchOrHash(inputStr) {
  let query = inputStr || '';
  if (!query) return null;
  // Accept full URL, ?query, or #hash
  if (query.includes('?')) {
    query = query.slice(query.indexOf('?') + 1);
    if (query.includes('#')) query = query.slice(0, query.indexOf('#'));
  } else if (query.startsWith('#')) {
    query = query.slice(1);
  }
  const params = new URLSearchParams(query);
  const hasAny = ['title', 'titel', 'name', 'ingredients', 'zutaten', 'steps', 'anleitung', 'zubereitung', 'recipe', 'data']
    .some((k) => params.has(k));
  if (!hasAny) return null;

  const base = createBlankRecipe();

  // Compact JSON payload support (?recipe=... or ?data=...)
  const jsonParam = params.get('recipe') || params.get('data');
  if (jsonParam) {
    try {
      const obj = JSON.parse(jsonParam);
      if (obj.title) base.title = String(obj.title);
      if (obj.servings) base.servings = String(obj.servings);
      if (obj.image) base.image = upgradeRecipeImageUrl(String(obj.image));
      if (obj.tip) base.tip = String(obj.tip);
      if (Array.isArray(obj.ingredients)) {
        base.ingredients = obj.ingredients.map((x) => {
          if (typeof x === 'string') return parseIngredientLine(x);
          if (x && x.divider) return { divider: true };
          return { amount: String(x.amount || ''), name: String(x.name || '') };
        });
      }
      if (Array.isArray(obj.steps)) {
        base.steps = obj.steps.map((s) => String(s).trim()).filter(Boolean);
      }
      if (Array.isArray(obj.backIngredients) && obj.backIngredients.length) {
        base.autoBackIngredients = false;
        base.manualBackIngredients = obj.backIngredients.join('\n');
      }
      return base;
    } catch (e) {
      console.warn('Invalid JSON in recipe query param:', e);
    }
  }

  const title = params.get('title') || params.get('titel') || params.get('name');
  const servings = params.get('servings') || params.get('portionen') || params.get('personen');
  const ingRaw = params.get('ingredients') || params.get('zutaten');
  const backIngRaw = params.get('backIngredients') || params.get('zutaten_rueckseite') || params.get('back_ingredients');
  const stepsRaw = params.get('steps') || params.get('anleitung') || params.get('zubereitung');
  const tip = params.get('tip') || params.get('tipp');
  const image = params.get('image') || params.get('bild') || params.get('img');

  if (title) base.title = title.trim();
  if (servings) base.servings = servings.trim();
  if (tip !== null) base.tip = tip.trim();
  if (image) base.image = upgradeRecipeImageUrl(image.trim());

  if (ingRaw) {
    const sep = ingRaw.includes('\n') ? /\r?\n/ : /;/;
    base.ingredients = ingRaw.split(sep).map((s) => s.trim()).filter(Boolean).map(parseIngredientLine);
  }

  if (backIngRaw) {
    const sep = backIngRaw.includes('\n') ? /\r?\n/ : /;/;
    base.autoBackIngredients = false;
    base.manualBackIngredients = backIngRaw.split(sep).map((s) => s.trim()).filter(Boolean).join('\n');
  }

  if (stepsRaw) {
    let parts;
    if (stepsRaw.includes('||')) {
      parts = stepsRaw.split('||');
    } else if (stepsRaw.includes('\n')) {
      parts = stepsRaw.split(/\r?\n/);
    } else {
      parts = stepsRaw.split(';');
    }
    base.steps = parts.map((s) => s.replace(/^\d+[.)]\s*/, '').trim()).filter(Boolean);
  }

  const pz = Number(params.get('pz'));
  const px = Number(params.get('px'));
  const py = Number(params.get('py'));
  if (params.has('pz') && !Number.isNaN(pz)) base.photoZoom = Math.max(100, Math.min(220, pz));
  if (params.has('px') && !Number.isNaN(px)) base.photoX = Math.max(0, Math.min(100, px));
  if (params.has('py') && !Number.isNaN(py)) base.photoY = Math.max(0, Math.min(100, py));

  return base;
}

export function buildShareQueryUrl(recipe, baseUrl, options = {}) {
  const cleanBase = (baseUrl || window.location.href.split('?')[0].split('#')[0]).replace(/[?#].*$/, '');
  const params = new URLSearchParams();
  if (recipe.title) params.set('title', recipe.title);
  if (recipe.servings) params.set('servings', recipe.servings);
  const ingSerialized = recipe.ingredients.map((item) => {
    if (item.divider) return '---';
    return item.amount ? `${item.amount}|${item.name}` : item.name;
  }).join(';');
  if (ingSerialized) params.set('ingredients', ingSerialized);
  if (!recipe.autoBackIngredients && recipe.manualBackIngredients.trim()) {
    params.set('backIngredients', recipe.manualBackIngredients.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).join(';'));
  }
  const cleanedSteps = recipe.steps.map((s) => s.trim()).filter(Boolean);
  let stepsSerialized = cleanedSteps.join('||');
  if (cleanedSteps.length === 1 && cleanedSteps[0].includes('\n')) {
    stepsSerialized += '||';
  }
  if (stepsSerialized) params.set('steps', stepsSerialized);
  if (recipe.tip && recipe.tip.trim()) params.set('tip', recipe.tip.trim());
  // Include external http(s) URLs AND relative repo image paths (skip huge base64 data URIs)
  if (recipe.image && !recipe.image.startsWith('data:')) {
    params.set('image', recipe.image);
  }
  if (options.includeCrop !== false) {
    if ((recipe.photoZoom ?? 100) !== 100) params.set('pz', String(recipe.photoZoom));
    if ((recipe.photoX ?? 50) !== 50) params.set('px', String(recipe.photoX));
    if ((recipe.photoY ?? 50) !== 50) params.set('py', String(recipe.photoY));
  }
  const qs = params.toString();
  const sep = qs.length > 1800 ? '#' : '?';
  return `${cleanBase}${sep}${qs}`;
}

export function buildAiPrompt(baseUrl, recipeUrl) {
  const appUrl = (baseUrl || 'https://domischenk.github.io/rezeptkarten/').trim();
  const target = (recipeUrl || '[HIER REZEPT-URL EINFÜGEN]').trim();
  return `Bitte extrahiere das Rezept von folgender Website und erstelle mir einen fertigen Link für meine Rezeptkarten-App (12×8 cm quer).

Website: ${target}

Regeln:
- Kürze die Zubereitung auf 3–4 klare, gut lesbare Schritte (damit sie auf eine 12×8 cm Rückseite passen).
- Trenne bei jeder Zutat Menge und Zutat mit einem Pipe-Zeichen "|" (z. B. "600 g|fest kochende Kartoffeln") und einzelne Zutaten mit ";". Gruppiere sinnvolle Zutatenblöcke mit "---".
- Trenne die Zubereitungsschritte mit "||".
- Verwende Schweizer Schreibweise (ss statt ß, dl, EL, TL).
- URL-encodiere alle Parameter sauber und gib mir den fertigen klickbaren Link aus:

${appUrl}?title=<REZEPTNAME>&servings=<Z.B. für 4 Personen>&ingredients=<MENGE|ZUTAT;MENGE|ZUTAT;---;MENGE|ZUTAT>&steps=<SCHRITT 1||SCHRITT 2||SCHRITT 3>&tip=<OPTIONALER TIPP>&image=<BILD-URL FALLS VORHANDEN>`;
}

// ================= JSON-LD EXTRACTOR =================
export function decodeHtmlEntities(str) {
  const ta = document.createElement('textarea');
  ta.innerHTML = str;
  return ta.value.replace(/\s+/g, ' ').trim();
}

export function extractRecipeFromJsonLd(htmlText) {
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  const candidates = [];
  while ((match = regex.exec(htmlText)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const flatten = (node) => {
        if (!node) return;
        if (Array.isArray(node)) { node.forEach(flatten); return; }
        if (typeof node === 'object') {
          const t = node['@type'];
          const isRecipe = t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'));
          if (isRecipe) candidates.push(node);
          if (node['@graph']) flatten(node['@graph']);
        }
      };
      flatten(parsed);
    } catch (_) {}
  }
  if (!candidates.length) return null;
  const r = candidates[0];
  const out = createBlankRecipe();
  out.title = decodeHtmlEntities(r.name || 'Rezept');
  const y = Array.isArray(r.recipeYield) ? r.recipeYield[0] : r.recipeYield;
  out.servings = y ? (String(y).match(/^\d+$/) ? `für ${y} Personen` : decodeHtmlEntities(String(y))) : '';
  if (Array.isArray(r.recipeIngredient)) {
    out.ingredients = r.recipeIngredient.map((line) => parseIngredientLine(decodeHtmlEntities(String(line))));
  }
  const steps = [];
  const extractSteps = (inst) => {
    if (!inst) return;
    if (typeof inst === 'string') {
      inst.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).forEach((s) => steps.push(decodeHtmlEntities(s)));
    } else if (Array.isArray(inst)) {
      inst.forEach(extractSteps);
    } else if (typeof inst === 'object') {
      if (inst.text) steps.push(decodeHtmlEntities(String(inst.text).trim()));
      else if (inst.itemListElement) extractSteps(inst.itemListElement);
    }
  };
  extractSteps(r.recipeInstructions);
  if (steps.length) out.steps = steps;
  if (r.image) {
    out.image = pickBestJsonLdImage(r.image);
  }
  return out;
}
