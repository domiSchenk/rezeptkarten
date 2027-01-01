// ================= MARKDOWN EXPORT / IMPORT, RAW TEXT PARSER & REPO LOADER =================
import { state, createBlankRecipe, slugify, showToast, triggerDownload } from './state.js';
import { parseIngredientLine, extractRecipeFromHtml } from './parser.js';

export function recipeToMarkdown(recipe, options = {}) {
  const slug = slugify(recipe.title);
  let imgField = (recipe.image || '').trim();
  if (imgField.startsWith('data:image/')) {
    imgField = options.embedDataUri ? imgField : `recipes/images/${slug}.jpg`;
  }
  const escYaml = (v) => {
    const s = String(v ?? '').replace(/\r?\n/g, ' ').trim();
    return /[:#\[\]{}&*!|>'"%@`]/.test(s) ? JSON.stringify(s) : s;
  };

  const lines = ['---'];
  lines.push(`title: ${escYaml(recipe.title || 'Neues Rezept')}`);
  if (recipe.servings) lines.push(`servings: ${escYaml(recipe.servings)}`);
  if (imgField) lines.push(`image: ${escYaml(imgField)}`);
  if ((recipe.photoZoom ?? 100) !== 100) lines.push(`photoZoom: ${recipe.photoZoom}`);
  if ((recipe.photoX ?? 50) !== 50) lines.push(`photoX: ${recipe.photoX}`);
  if ((recipe.photoY ?? 50) !== 50) lines.push(`photoY: ${recipe.photoY}`);
  if (recipe.tip && recipe.tip.trim()) lines.push(`tip: ${escYaml(recipe.tip.trim())}`);
  lines.push('---', '', '## Zutaten');

  for (const item of recipe.ingredients || []) {
    if (item.divider) {
      lines.push('---');
    } else {
      const a = (item.amount || '').trim();
      const n = (item.name || '').trim();
      if (!a && !n) continue;
      lines.push(a ? `- ${a} | ${n}` : `- ${n}`);
    }
  }

  if (!recipe.autoBackIngredients && recipe.manualBackIngredients && recipe.manualBackIngredients.trim()) {
    lines.push('', '## Zutaten Rückseite');
    for (const raw of recipe.manualBackIngredients.split(/\r?\n/)) {
      const t = raw.trim();
      if (!t) continue;
      lines.push(/^-{2,}$/.test(t) ? '---' : `- ${t}`);
    }
  }

  lines.push('', '## Zubereitung');
  (recipe.steps || []).filter((s) => s && s.trim()).forEach((s, i) => {
    const stepLines = String(s).replace(/\r\n?/g, '\n').trim().split('\n');
    const prefix = `${i + 1}. `;
    const indent = ' '.repeat(prefix.length);
    lines.push(`${prefix}${stepLines[0]}`);
    for (let j = 1; j < stepLines.length; j++) {
      lines.push(stepLines[j] ? `${indent}${stepLines[j]}` : '');
    }
  });

  return lines.join('\n') + '\n';
}

export function parseMarkdownRecipe(mdText, sourceFile = '') {
  const text = String(mdText || '').replace(/^\uFEFF/, '');
  const out = createBlankRecipe();
  out.id = sourceFile ? ('repo:' + sourceFile) : ('md-' + Date.now());
  out.sourceFile = sourceFile || '';
  out.ingredients = [];
  out.steps = [];
  out.tip = '';

  let body = text;
  const fmMatch = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  if (fmMatch) {
    body = text.slice(fmMatch[0].length);
    for (const line of fmMatch[1].split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx < 0) continue;
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        try { val = JSON.parse(val); } catch { val = val.slice(1, -1); }
      }
      if (key === 'title') out.title = val;
      else if (key === 'servings') out.servings = val;
      else if (key === 'image') out.image = val;
      else if (key === 'tip') out.tip = val;
      else if (key === 'photoZoom' && !Number.isNaN(Number(val))) out.photoZoom = Number(val);
      else if (key === 'photoX' && !Number.isNaN(Number(val))) out.photoX = Number(val);
      else if (key === 'photoY' && !Number.isNaN(Number(val))) out.photoY = Number(val);
    }
  }

  let section = '';
  const manualBack = [];
  let pendingStepBlanks = 0;
  let currentStepBaseIndent = 0;
  let currentStepContentIndent = 3;
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      if (section === 'steps' && out.steps.length) {
        pendingStepBlanks += 1;
      }
      continue;
    }
    if (/^#\s+/.test(line) && (!out.title || out.title === 'Neues Rezept')) {
      out.title = line.replace(/^#+\s+/, '').trim();
      pendingStepBlanks = 0;
      continue;
    }
    if (/^##\s+zutaten\s*r[üu]ckseite/i.test(line)) {
      section = 'backIngredients';
      pendingStepBlanks = 0;
      continue;
    }
    if (/^##\s+(zutaten|ingredients)/i.test(line)) {
      section = 'ingredients';
      pendingStepBlanks = 0;
      continue;
    }
    if (/^##\s+(zubereitung|anleitung|steps|instructions)/i.test(line)) {
      section = 'steps';
      pendingStepBlanks = 0;
      continue;
    }
    if (/^##\s+(tipp|tip)/i.test(line)) {
      section = 'tip';
      pendingStepBlanks = 0;
      continue;
    }

    if (section === 'ingredients') {
      if (/^-{3,}$/.test(line)) {
        out.ingredients.push({ divider: true });
      } else {
        out.ingredients.push(parseIngredientLine(line.replace(/^[-*•]\s*/, '')));
      }
    } else if (section === 'backIngredients') {
      if (/^-{3,}$/.test(line)) manualBack.push('---');
      else manualBack.push(line.replace(/^[-*•]\s*/, '').trim());
    } else if (section === 'steps') {
      const expanded = rawLine.replace(/\t/g, '  ');
      const leadingSpaces = expanded.match(/^ */)[0].length;
      if (out.steps.length > 0 && leadingSpaces >= currentStepBaseIndent + 2) {
        const stripCount = Math.min(leadingSpaces, currentStepContentIndent);
        const contLine = expanded.slice(stripCount);
        out.steps[out.steps.length - 1] += '\n'.repeat(pendingStepBlanks + 1) + contLine;
      } else {
        const markerMatch = expanded.match(/^( *)((?:\d+[.)]|[-*•])\s+)(.*)$/);
        if (markerMatch) {
          currentStepBaseIndent = markerMatch[1].length;
          currentStepContentIndent = markerMatch[1].length + markerMatch[2].length;
          out.steps.push(markerMatch[3].trim());
        } else {
          currentStepBaseIndent = leadingSpaces;
          currentStepContentIndent = leadingSpaces + 2;
          out.steps.push(line);
        }
      }
      pendingStepBlanks = 0;
    } else if (section === 'tip') {
      out.tip = out.tip ? `${out.tip} ${line}` : line;
    }
  }

  if (manualBack.length) {
    out.autoBackIngredients = false;
    out.manualBackIngredients = manualBack.join('\n');
  }
  if (!out.ingredients.length) out.ingredients = [{ amount: '', name: '' }];
  if (!out.steps.length) out.steps = [''];
  return out;
}

export function parseRawRecipeText(text) {
  if (/^---\s*\r?\n[\s\S]*?\r?\n---/.test(text.trim()) || /^##\s+(Zutaten|Zubereitung)/im.test(text)) {
    return parseMarkdownRecipe(text);
  }
  if (/<(?:script[^>]*ld\+json|[^>]*itemprop=|[^>]*schema\.org\/Recipe)/i.test(text)) {
    const fromHtml = extractRecipeFromHtml(text);
    if (fromHtml) return fromHtml;
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const out = createBlankRecipe();
  out.ingredients = [];
  out.steps = [];
  out.tip = '';

  let section = 'header';
  for (const line of lines) {
    if (!line) {
      if (section === 'ingredients' && out.ingredients.length && !out.ingredients[out.ingredients.length - 1].divider) {
        out.ingredients.push({ divider: true });
      }
      continue;
    }
    if (/^(zutaten|ingredients)\b/i.test(line)) {
      section = 'ingredients';
      const rest = line.replace(/^(zutaten|ingredients)\s*:?\s*/i, '').trim();
      if (rest && /für|personen|portion/i.test(rest)) out.servings = rest;
      continue;
    }
    if (/^(zubereitung|anleitung|schritte|instructions|directions)\b/i.test(line)) {
      section = 'steps';
      continue;
    }
    if (/^(tipp|tip)\s*:/i.test(line)) {
      out.tip = line.replace(/^(tipp|tip)\s*:\s*/i, '').trim();
      continue;
    }

    if (section === 'header') {
      if (!out.title || out.title === 'Neues Rezept') {
        out.title = line;
      } else if (/für|personen|portion|ergibt/i.test(line)) {
        out.servings = line;
      } else {
        section = 'ingredients';
        out.ingredients.push(parseIngredientLine(line));
      }
    } else if (section === 'ingredients') {
      if (/^\d+\.\s+\S.{25,}/.test(line)) {
        section = 'steps';
        out.steps.push(line.replace(/^\d+[.)]\s*/, '').trim());
      } else {
        out.ingredients.push(parseIngredientLine(line.replace(/^[-•*]\s*/, '')));
      }
    } else if (section === 'steps') {
      out.steps.push(line.replace(/^\d+[.)]\s*/, '').trim());
    }
  }
  while (out.ingredients.length && out.ingredients[out.ingredients.length - 1].divider) out.ingredients.pop();
  if (!out.ingredients.length) out.ingredients = [{ amount: '', name: 'Zutat hinzufügen' }];
  if (!out.steps.length) out.steps = ['Zubereitung erfassen.'];
  return out;
}

export function detectGitHubRepoInfo() {
  const host = window.location.hostname || '';
  const pathParts = (window.location.pathname || '').split('/').filter(Boolean);
  if (host.endsWith('.github.io')) {
    const owner = host.replace(/\.github\.io$/, '');
    const repo = pathParts[0] || `${owner}.github.io`;
    return { owner, repo };
  }
  return { owner: 'domiSchenk', repo: 'rezeptkarten' };
}

export async function fetchRepoRecipes() {
  const paths = new Set();

  // 1. Load recipes/index.json (works on GitHub Pages & any static host)
  try {
    const res = await fetch('recipes/index.json', { cache: 'no-cache' });
    if (res.ok) {
      const arr = await res.json();
      if (Array.isArray(arr)) {
        arr.forEach((p) => { if (typeof p === 'string' && p.endsWith('.md')) paths.add(p.replace(/^\/+/, '')); });
      }
    }
  } catch (_) {}

  // 2. Auto-discover any newly committed recipes/*.md via GitHub public Contents API
  try {
    const { owner, repo } = detectGitHubRepoInfo();
    const host = window.location.hostname || '';
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (window.location.protocol.startsWith('http') && !isLocal) {
      const apiRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/recipes`, {
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (apiRes.ok) {
        const entries = await apiRes.json();
        if (Array.isArray(entries)) {
          entries.forEach((e) => {
            if (e && e.type === 'file' && typeof e.name === 'string' && e.name.endsWith('.md')) {
              paths.add(`recipes/${e.name}`);
            }
          });
        }
      }
    }
  } catch (_) {}

  const loaded = [];
  for (const p of paths) {
    try {
      const r = await fetch(p, { cache: 'no-cache' });
      if (!r.ok) continue;
      const md = await r.text();
      loaded.push(parseMarkdownRecipe(md, p));
    } catch (_) {}
  }

  return loaded;
}

export function downloadMarkdownFile(withImage = false) {
  const slug = slugify(state.recipe.title);
  const md = recipeToMarkdown(state.recipe, { embedDataUri: false });
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${slug}.md`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  if (withImage && state.recipe.image && state.recipe.image.startsWith('data:image/')) {
    setTimeout(() => {
      triggerDownload(state.recipe.image, `${slug}.jpg`);
    }, 220);
    showToast(`${slug}.md + ${slug}.jpg heruntergeladen`);
  } else {
    showToast(`${slug}.md heruntergeladen`);
  }
}
