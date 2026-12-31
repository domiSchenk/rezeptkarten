// ================= SERVINGS / QUANTITY PARSER & LIVE INGREDIENT SCALER =================
import { $, state } from './state.js';

const SERVINGS_INFLECTIONS = [
  ['Person', 'Personen'],
  ['Portion', 'Portionen'],
  ['Brot', 'Brote'],
  ['Blech', 'Bleche'],
  ['Form', 'Formen'],
  ['Glas', 'Gläser'],
  ['Flasche', 'Flaschen'],
  ['Zopf', 'Zöpfe'],
  ['Tarte', 'Tarten'],
  ['Wähe', 'Wähen'],
  ['Pizza', 'Pizzas'],
  ['Muffin', 'Muffins'],
  ['Kuchen', 'Kuchen'],
  ['Stück', 'Stück'],
  ['Brötchen', 'Brötchen']
];

const servingsMeta = { prefix: 'für ' };
let scaleBase = { count: null, amounts: [] };

export function parseCountNumber(val) {
  if (val == null) return null;
  const s = String(val).trim().replace(',', '.');
  if (!s) return null;
  const fracMap = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
  if (fracMap[s]) return fracMap[s];
  const mixed = s.match(/^(\d+)\s*([½¼¾⅓⅔])$/);
  if (mixed) return Number(mixed[1]) + fracMap[mixed[2]];
  const slash = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (slash && Number(slash[2])) return Number(slash[1]) / Number(slash[2]);
  const n = Number(s);
  return (Number.isFinite(n) && n > 0) ? n : null;
}

export function formatCountNumber(n) {
  if (n == null || !Number.isFinite(n)) return '';
  const rounded = Math.round(n * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.01) return String(Math.round(rounded));
  return String(Number(rounded.toFixed(2)));
}

export function inflectServingsUnit(unit, count) {
  const u = String(unit || '').trim();
  if (!u || count == null) return u;
  const isSingular = count > 0 && count <= 1;
  for (const [sg, pl] of SERVINGS_INFLECTIONS) {
    const re = new RegExp(`^(${sg}|${pl})(?=\\b|\\s|\\(|$)`, 'i');
    if (re.test(u)) {
      return u.replace(re, isSingular ? sg : pl);
    }
  }
  return u;
}

export function parseServingsString(raw) {
  const str = String(raw || '').trim();
  if (!str) return { prefix: '', count: null, unit: '' };
  const m = str.match(/^(.*?)\b(\d+(?:[.,]\d+)?|[½¼¾])\s*(.*)$/);
  if (!m) return { prefix: '', count: null, unit: str };
  const prefix = m[1];
  const count = parseCountNumber(m[2]);
  const unit = (m[3] || '').trim();
  if (!unit && count != null) {
    return { prefix: prefix || 'für ', count, unit: count <= 1 ? 'Person' : 'Personen' };
  }
  return { prefix, count, unit };
}

export function formatServingsString(count, unit, prefix) {
  const cleanUnit = String(unit || '').trim();
  if (count == null || !Number.isFinite(count) || count <= 0) {
    return cleanUnit;
  }
  const inflected = inflectServingsUnit(cleanUnit, count);
  const countStr = formatCountNumber(count);
  if (!inflected) return countStr;

  const isPersonUnit = /^(Person(?:en)?|Portion(?:en)?)\b/i.test(inflected);
  let effPrefix = String(prefix || '');
  if (!effPrefix && isPersonUnit) {
    effPrefix = 'für ';
  } else if (/^für\s+$/i.test(effPrefix) && !isPersonUnit) {
    effPrefix = '';
  }
  return `${effPrefix}${countStr} ${inflected}`.trim();
}

export function syncServingsInputsFromRecipe(servingsRaw) {
  const parsedServ = parseServingsString(servingsRaw || '');
  servingsMeta.prefix = parsedServ.prefix;
  $('inputServingsCount').value = parsedServ.count != null ? formatCountNumber(parsedServ.count) : '';
  $('inputServingsUnit').value = parsedServ.unit || '';
}

export function captureScaleBase() {
  const count = parseCountNumber($('inputServingsCount')?.value);
  scaleBase = {
    count,
    amounts: state.recipe.ingredients.map((item) => (item.divider ? null : String(item.amount || '')))
  };
}

export function formatScaledNumeric(val, unitHint) {
  if (!Number.isFinite(val) || val <= 0) return '';
  const u = String(unitHint || '').trim().toLowerCase();
  const isFineWeight = /^(g|ml|mg)\b/.test(u);
  const isMetricLiquidOrKg = /^(dl|cl|l|kg)\b/.test(u);

  if (isFineWeight) {
    if (val >= 20) return String(Math.round(val));
    const half = Math.round(val * 2) / 2;
    return Math.abs(half - Math.round(half)) < 0.01 ? String(Math.round(half)) : String(half);
  }
  if (isMetricLiquidOrKg) {
    const q = Math.round(val * 4) / 4;
    if (Math.abs(val - q) < 0.03) return String(Number(q.toFixed(2)));
    return String(Number((Math.round(val * 10) / 10).toFixed(1)));
  }

  // Spoon / piece / unitless: prefer crisp culinary Unicode fractions
  const whole = Math.floor(val + 1e-6);
  const rem = val - whole;
  const fracPairs = [
    [0, ''],
    [0.25, '¼'],
    [1 / 3, '⅓'],
    [0.5, '½'],
    [2 / 3, '⅔'],
    [0.75, '¾'],
    [1, 'NEXT']
  ];
  for (const [target, sym] of fracPairs) {
    if (Math.abs(rem - target) < 0.045) {
      if (sym === 'NEXT') return String(whole + 1);
      if (!sym) return String(whole || 1);
      return whole > 0 ? `${whole} ${sym}` : sym;
    }
  }
  return String(Number((Math.round(val * 10) / 10).toFixed(1)));
}

export function scaleAmountText(amountStr, factor) {
  const raw = String(amountStr || '');
  if (!raw.trim() || !factor || Math.abs(factor - 1) < 0.005) return raw;
  return raw.replace(
    /^((?:ca\.?\s*|gut\s+|knapp\s+)?)(\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔])?|\d+\s*\/\s*\d+|[½¼¾⅓⅔])(?:(\s*[-–]\s*)(\d+(?:[.,]\d+)?(?:\s*[½¼¾⅓⅔])?|\d+\s*\/\s*\d+|[½¼¾⅓⅔]))?(.*)$/i,
    (match, pre, n1, dash, n2, rest) => {
      const v1 = parseCountNumber(n1);
      if (!v1) return match;
      let out = pre + formatScaledNumeric(v1 * factor, rest);
      if (dash && n2) {
        const v2 = parseCountNumber(n2);
        if (v2) out += dash + formatScaledNumeric(v2 * factor, rest);
      }
      return out + rest;
    }
  );
}

export function applyServingsChange(onRender, options = {}) {
  const countEl = $('inputServingsCount');
  const unitEl = $('inputServingsUnit');
  const rawCount = countEl.value.trim();
  const newCount = parseCountNumber(rawCount);
  const unitVal = unitEl.value.trim();

  const shouldScale = options.scale !== false && $('chkAutoScaleIngredients')?.checked;
  if (shouldScale && newCount && scaleBase.count && scaleBase.count > 0) {
    const factor = newCount / scaleBase.count;
    state.recipe.ingredients.forEach((item, idx) => {
      if (item.divider) return;
      const baseAmt = scaleBase.amounts[idx] ?? item.amount ?? '';
      item.amount = scaleAmountText(baseAmt, factor);
    });
    const amtInputs = $('ingEditorList').querySelectorAll('input[data-ing-amount-idx]');
    amtInputs.forEach((inp) => {
      const idx = Number(inp.dataset.ingAmountIdx);
      if (state.recipe.ingredients[idx] && !state.recipe.ingredients[idx].divider) {
        inp.value = state.recipe.ingredients[idx].amount || '';
      }
    });
  } else if (!shouldScale || !scaleBase.count) {
    captureScaleBase();
  }

  state.recipe.servings = formatServingsString(newCount, unitVal, servingsMeta.prefix);
  if (options.syncUnitInflection && newCount && unitVal) {
    unitEl.value = inflectServingsUnit(unitVal, newCount);
  }
  onRender();
}
