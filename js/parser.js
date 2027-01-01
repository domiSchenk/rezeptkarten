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

// ================= SCHEMA.ORG MICRODATA EXTRACTOR (E.G. SWISSMILK) =================
function pickBestSrcsetUrl(srcset) {
  const candidates = [];
  const re = /(?:^|,)\s*(\S+)\s+(\d+)w(?=\s*(?:,|$))/gi;
  let m;
  while ((m = re.exec(String(srcset || ''))) !== null) {
    candidates.push({ url: m[1], width: Number(m[2]) });
  }
  if (!candidates.length) return '';
  const ideal = candidates.filter((x) => x.width >= 1600 && x.width <= 2400).sort((a, b) => a.width - b.width);
  if (ideal.length) return upgradeRecipeImageUrl(ideal[0].url);
  const mid = candidates.filter((x) => x.width >= 1200 && x.width <= 2400).sort((a, b) => b.width - a.width);
  if (mid.length) return upgradeRecipeImageUrl(mid[0].url);
  candidates.sort((a, b) => b.width - a.width);
  return upgradeRecipeImageUrl(candidates[0].url);
}

function extractHowToStepsFromJsonLd(htmlText) {
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  const steps = [];
  const collectSteps = (inst) => {
    if (!inst) return;
    if (typeof inst === 'string') {
      inst.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).forEach((s) => steps.push(decodeHtmlEntities(s)));
    } else if (Array.isArray(inst)) {
      inst.forEach(collectSteps);
    } else if (typeof inst === 'object') {
      if (inst.text) steps.push(decodeHtmlEntities(String(inst.text).trim()));
      else if (inst.itemListElement) collectSteps(inst.itemListElement);
    }
  };
  while ((match = regex.exec(htmlText)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const walk = (node) => {
        if (!node || steps.length) return;
        if (Array.isArray(node)) { node.forEach(walk); return; }
        if (typeof node === 'object') {
          const t = node['@type'];
          if (t === 'HowTo' || (Array.isArray(t) && t.includes('HowTo'))) {
            collectSteps(node.step);
            return;
          }
          if (node['@graph']) walk(node['@graph']);
        }
      };
      walk(parsed);
    } catch (_) {}
  }
  return steps;
}

export function extractRecipeFromMicrodata(htmlText) {
  if (!htmlText || typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(htmlText, 'text/html');
  const root = doc.querySelector('[itemtype*="schema.org/Recipe" i]')
    || (doc.querySelector('[itemprop="recipeIngredient"],[itemprop="ingredients"]') ? doc : null);
  if (!root) return null;

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const isOwn = (el) => {
    if (root === doc) return true;
    const scope = el.hasAttribute('itemscope')
      ? el.parentElement?.closest('[itemscope]')
      : el.closest('[itemscope]');
    return !scope || scope === root;
  };
  const readVal = (el) => {
    if (!el) return '';
    const tag = el.tagName;
    if (tag === 'META') return clean(el.getAttribute('content'));
    if (tag === 'IMG') return el.getAttribute('src') || '';
    if (tag === 'LINK' || tag === 'A') return el.getAttribute('href') || clean(el.textContent);
    if (tag === 'DATA' || tag === 'METER') return clean(el.getAttribute('value') || el.textContent);
    return clean(el.textContent);
  };
  const queryOwn = (sel) => [...root.querySelectorAll(sel)].filter(isOwn);

  const ingredients = [];
  let prevGroup = null;
  for (const el of queryOwn('[itemprop="recipeIngredient"],[itemprop="ingredients"]')) {
    const grp = el.closest('tbody,ul,ol');
    if (prevGroup && grp && grp !== prevGroup && ingredients.length && !ingredients[ingredients.length - 1].divider) {
      ingredients.push({ divider: true });
    }
    prevGroup = grp || prevGroup;
    if (el.tagName === 'TR') {
      const cells = [...el.querySelectorAll('td,th')];
      if (cells.length >= 2) {
        const amount = clean(cells[0].textContent);
        const name = clean(cells.slice(1).map((c) => c.textContent).join(' '));
        if (name) ingredients.push({ amount, name });
        continue;
      }
      if (cells.length === 1) {
        const name = clean(cells[0].textContent);
        if (name) ingredients.push({ amount: '', name });
        continue;
      }
    }
    const raw = readVal(el);
    if (raw) ingredients.push(parseIngredientLine(raw));
  }

  const steps = [];
  for (const el of queryOwn('[itemprop="recipeInstructions"]')) {
    const textEls = [...el.querySelectorAll('[itemprop="text"]')].map(readVal).filter(Boolean);
    if (textEls.length) {
      textEls.forEach((t) => steps.push(t));
      continue;
    }
    const subEls = [...el.querySelectorAll('li,p')].map((x) => clean(x.textContent)).filter(Boolean);
    if (subEls.length) {
      subEls.forEach((t) => steps.push(t));
      continue;
    }
    const raw = readVal(el);
    if (raw) steps.push(raw);
  }
  if (!steps.length) {
    extractHowToStepsFromJsonLd(htmlText).forEach((s) => steps.push(s));
  }

  if (!ingredients.length && !steps.length) return null;

  const out = createBlankRecipe();
  const nameEl = queryOwn('[itemprop="name"]').find((el) => readVal(el));
  const h1 = root.querySelector('h1');
  const titleEl = doc.querySelector('title');
  out.title = (nameEl ? readVal(nameEl) : '')
    || (h1 ? clean(h1.textContent) : '')
    || (titleEl ? clean(titleEl.textContent).split(/[|\-–]/)[0].trim() : '')
    || 'Rezept';

  const yieldEl = queryOwn('[itemprop="recipeYield"]').find((el) => readVal(el));
  let yStr = yieldEl ? readVal(yieldEl) : '';
  if (!yStr) {
    const calc = root.querySelector('#IngredientsCalculatorText,[class*="IngredientsCalculator--header--text"]');
    if (calc) yStr = clean(calc.textContent);
  }
  out.servings = yStr ? (/^\d+$/.test(yStr) ? `für ${yStr} Personen` : yStr) : '';

  if (ingredients.length) out.ingredients = ingredients;
  if (steps.length) out.steps = steps;

  const swissHero = doc.querySelector('.DetailPageHeader--imgWrapper img[srcset*="res.cloudinary.com/swissmilk"]');
  if (swissHero) {
    out.image = pickBestSrcsetUrl(swissHero.getAttribute('srcset'));
  }
  if (!out.image) {
    const imgs = queryOwn('[itemprop="image"]').map(readVal).filter(Boolean);
    if (imgs.length) out.image = pickBestJsonLdImage(imgs);
  }
  if (!out.image) {
    const og = doc.querySelector('meta[property="og:image"],meta[name="twitter:image"]');
    if (og?.getAttribute('content')) out.image = upgradeRecipeImageUrl(og.getAttribute('content'));
  }

  return out;
}

export function extractRecipeFromHtml(htmlText) {
  return extractRecipeFromJsonLd(htmlText) || extractRecipeFromMicrodata(htmlText);
}

