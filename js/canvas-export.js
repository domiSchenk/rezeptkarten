// ================= 300 DPI CANVAS PNG RENDERER (1417 x 945 px) =================
import { $, state, slugify, showToast, triggerDownload } from './state.js';
import { getBackIngredientsList } from './parser.js';

function wrapCanvasLines(ctx, text, maxWidth) {
  const normalized = String(text || '').replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!normalized.trim()) return [];
  const paragraphs = normalized.split('\n');
  const lines = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const leading = para.match(/^[ \t]+/)?.[0] || '';
    const words = para.slice(leading.length).split(/[ \t]+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let current = leading + words[0];
    for (let i = 1; i < words.length; i++) {
      const test = current + ' ' + words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function loadImgForCanvas(src) {
  return new Promise((resolve) => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderFrontCanvas300Dpi(recipe, settings) {
  const W = 1417; // 120mm @ 300 DPI
  const H = 945;  // 80mm @ 300 DPI
  const cqi = W / 100;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Pure white print background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const serif = '"Playfair Display", "Iowan Old Style", "Palatino Linotype", Georgia, serif';
  const sans = '"Inter", "Avenir Next", "Segoe UI", system-ui, sans-serif';
  const fScale = parseFloat(getComputedStyle($('frontCard')).getPropertyValue('--front-scale')) || 1;

  const photoW = Math.round(W * 0.435);

  // Left photo pane
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, photoW, H);
  ctx.clip();
  ctx.fillStyle = '#f3eee7';
  ctx.fillRect(0, 0, photoW, H);

  const img = await loadImgForCanvas(recipe.image);
  if (img) {
    const zoom = (recipe.photoZoom ?? 100) / 100;
    const posX = (recipe.photoX ?? 50) / 100;
    const posY = (recipe.photoY ?? 50) / 100;
    const scaleCover = Math.max(photoW / img.naturalWidth, H / img.naturalHeight);
    const drawW = img.naturalWidth * scaleCover * zoom;
    const drawH = img.naturalHeight * scaleCover * zoom;
    const dx = (photoW - drawW) * posX;
    const dy = (H - drawH) * posY;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }
  ctx.restore();

  // Editorial inset frame
  if (settings.showFrame !== false) {
    const inset = 2.1 * cqi;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 0.22 * cqi;
    ctx.beginPath();
    ctx.moveTo(photoW, inset);
    ctx.lineTo(inset, inset);
    ctx.lineTo(inset, H - inset);
    ctx.lineTo(photoW, H - inset);
    ctx.stroke();

    ctx.strokeStyle = '#a69074';
    ctx.lineWidth = 0.28 * cqi;
    ctx.beginPath();
    ctx.moveTo(photoW, inset);
    ctx.lineTo(W - inset, inset);
    ctx.lineTo(W - inset, H - inset);
    ctx.lineTo(photoW, H - inset);
    ctx.stroke();
  }

  // Right column content
  const x0 = photoW + 3.6 * cqi;
  const rightW = W - photoW - (3.6 + 4.2) * cqi;
  let y = 4.1 * cqi;

  // Title
  const title = recipe.title || 'Rezeptname';
  const titleSize = (title.length > 30 ? 3.55 : title.length > 18 ? 4.2 : 5.2) * cqi * fScale;
  ctx.fillStyle = '#231f1a';
  ctx.font = `600 ${titleSize}px ${serif}`;
  ctx.textBaseline = 'top';
  const titleLines = wrapCanvasLines(ctx, title, rightW);
  for (const line of titleLines) {
    ctx.fillText(line, x0, y);
    y += titleSize * 1.08;
  }

  // Accent rule
  y += 1.3 * cqi;
  ctx.fillStyle = '#856a49';
  ctx.fillRect(x0, y, rightW, 0.26 * cqi);
  y += 2.2 * cqi;

  // Ingredients block (borderless, matching reference)
  const radius = 1.2 * cqi;
  const headerH = (recipe.servings ? 7.2 : 4.9) * cqi * fScale;

  // Header fill (rounded sand pill or minimal-ink bottom rule)
  if (!settings.minimalInk) {
    ctx.save();
    drawRoundedRectPath(ctx, x0, y, rightW, headerH, radius);
    ctx.fillStyle = '#dac7ae';
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#9c8568';
    ctx.fillRect(x0, y + headerH - 0.24 * cqi, rightW, 0.24 * cqi);
  }

  // Header text
  const headPadX = settings.minimalInk ? 0.4 * cqi : 2.1 * cqi;
  ctx.fillStyle = '#231f1a';
  ctx.font = `600 ${3.05 * cqi * fScale}px ${serif}`;
  ctx.fillText('Zutaten', x0 + headPadX, y + 1.35 * cqi);
  if (recipe.servings) {
    ctx.fillStyle = '#453c33';
    ctx.font = `400 ${1.92 * cqi * fScale}px ${sans}`;
    ctx.fillText(recipe.servings, x0 + headPadX, y + (1.35 + 3.25 * fScale) * cqi);
  }

  // Ingredients list
  let iy = y + headerH + 1.5 * cqi;
  const ingSize = 2.02 * cqi * fScale;
  const amtColW = 11.2 * cqi;
  const nameX = x0 + 1.6 * cqi + amtColW + 2 * cqi;
  const nameMaxW = rightW - (1.6 * cqi + amtColW + 2 * cqi + 1.6 * cqi);

  for (const item of recipe.ingredients) {
    if (item.divider) {
      iy += 0.35 * cqi * fScale;
      ctx.fillStyle = '#9c8568';
      ctx.fillRect(x0 + 1.6 * cqi, Math.round(iy), rightW - 3.2 * cqi, 3);
      iy += 0.85 * cqi * fScale;
      continue;
    }
    ctx.fillStyle = '#231f1a';
    ctx.font = `500 ${ingSize}px ${sans}`;
    ctx.textAlign = 'right';
    ctx.fillText(item.amount || '', x0 + 1.6 * cqi + amtColW, iy);

    ctx.textAlign = 'left';
    ctx.font = `400 ${ingSize}px ${sans}`;
    const wrapped = wrapCanvasLines(ctx, item.name || '', nameMaxW);
    if (!wrapped.length) {
      iy += ingSize * 1.24 + 0.6 * cqi * fScale;
    } else {
      wrapped.forEach((wl, li) => {
        ctx.fillText(wl, nameX, iy + li * ingSize * 1.22);
      });
      iy += wrapped.length * ingSize * 1.22 + 0.62 * cqi * fScale;
    }
  }

  return canvas;
}

export async function renderBackCanvas300Dpi(recipe, settings) {
  const W = 1417;
  const H = 945;
  const cqi = W / 100;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const serif = '"Playfair Display", "Iowan Old Style", "Palatino Linotype", Georgia, serif';
  const sans = '"Inter", "Avenir Next", "Segoe UI", system-ui, sans-serif';
  const script = '"Caveat", "Segoe Script", Georgia, cursive';
  const backComputed = getComputedStyle($('backCard'));
  const bScale = parseFloat(backComputed.getPropertyValue('--back-steps-scale')) || parseFloat(backComputed.getPropertyValue('--back-scale')) || 1;
  const biScale = parseFloat(backComputed.getPropertyValue('--back-ing-scale')) || bScale;

  if (settings.showFrame !== false) {
    const inset = 2.1 * cqi;
    ctx.strokeStyle = '#a69074';
    ctx.lineWidth = 0.28 * cqi;
    ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  }

  const padX = 4.4 * cqi;
  const y = 4.1 * cqi;
  const innerW = W - padX * 2;
  const colBottom = H - 3.8 * cqi;
  const leftW = innerW * 0.29;
  const gap = 2.9 * cqi;
  const divX = padX + leftW + gap;
  const rightX = divX + 0.18 * cqi + gap;
  const rightW = W - padX - rightX;

  // Vertical hairline divider
  ctx.fillStyle = '#9c8568';
  ctx.fillRect(Math.round(divX), Math.round(y), 4, Math.round(colBottom - y));

  // Left column: Zutaten (ohne Menge) — heading always constant size
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#231f1a';
  ctx.font = `600 ${2.85 * cqi}px ${serif}`;
  ctx.fillText('Zutaten', padX, y);

  let ly = y + 4.25 * cqi;
  const backIngSize = 1.96 * cqi * biScale;
  const backItems = getBackIngredientsList(recipe);
  for (const item of backItems) {
    if (item.divider) {
      ly += 0.34 * cqi * biScale * biScale;
      ctx.fillStyle = '#9c8568';
      ctx.fillRect(padX, Math.round(ly), leftW, 3);
      ly += 0.68 * cqi * biScale * biScale;
      continue;
    }
    // Warm taupe dot
    ctx.fillStyle = '#856a49';
    ctx.beginPath();
    ctx.arc(padX + 0.41 * cqi * biScale, ly + backIngSize * 0.56, 0.41 * cqi * biScale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#453c33';
    ctx.font = `400 ${backIngSize}px ${sans}`;
    const textOffset = 1.65 * cqi * biScale;
    const lines = wrapCanvasLines(ctx, item.name, leftW - textOffset);
    lines.forEach((l, li) => {
      ctx.fillText(l, padX + textOffset, ly + li * backIngSize * 1.2);
    });
    ly += Math.max(1, lines.length) * backIngSize * 1.2 + 0.68 * cqi * biScale * biScale;
  }

  // Right column: Zubereitung — heading always constant size matching Zutaten
  ctx.fillStyle = '#231f1a';
  ctx.font = `600 ${2.85 * cqi}px ${serif}`;
  ctx.fillText('Zubereitung', rightX, y);

  let ry = y + 4.25 * cqi;
  const badgeD = 3.75 * cqi * bScale;
  const stepSize = 2.02 * cqi * bScale;
  const textX = rightX + badgeD + 1.85 * cqi;
  const textW = rightW - badgeD - 1.85 * cqi;

  recipe.steps.forEach((step, idx) => {
    // Badge circle + ink-bounding-box centered numeral
    const cx = rightX + badgeD / 2;
    const cy = ry + badgeD / 2;
    ctx.fillStyle = '#856a49';
    ctx.beginPath();
    ctx.arc(cx, cy, badgeD / 2, 0, Math.PI * 2);
    ctx.fill();

    const numStr = String(idx + 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${2.05 * cqi * bScale}px ${sans}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(numStr);
    const ascent = m.actualBoundingBoxAscent || (1.45 * cqi * bScale);
    const descent = m.actualBoundingBoxDescent || 0;
    ctx.fillText(numStr, cx, cy + (ascent - descent) / 2);

    // Step text
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#231f1a';
    ctx.font = `400 ${stepSize}px ${sans}`;
    const lines = wrapCanvasLines(ctx, step, textW);
    lines.forEach((l, li) => {
      ctx.fillText(l, textX, ry + li * stepSize * 1.32);
    });

    const blockH = Math.max(badgeD, lines.length * stepSize * 1.32);
    ry += blockH + 1.25 * cqi * bScale;

    if (idx < recipe.steps.length - 1) {
      ctx.fillStyle = '#a48e72';
      ctx.fillRect(rightX, Math.round(ry), rightW, 3);
      ry += 1.3 * cqi * bScale;
    }
  });

  // Optional Olive Tipp brushstroke ribbon
  const tipVal = (recipe.tip || '').trim();
  if (tipVal) {
    const ribbonH = 5.6 * cqi;
    const ribbonY = colBottom - ribbonH;
    ctx.save();
    ctx.translate(rightX, ribbonY);
    ctx.scale(rightW / 360, ribbonH / 54);
    const path = new Path2D('M16,10 C55,4 135,3 215,5 C280,6 322,3 347,8 C355,10 356,15 349,19 C357,22 358,29 348,33 C354,37 351,44 339,46 C295,51 215,50 138,49 C78,48 34,51 12,45 C4,42 5,35 12,31 C3,28 2,21 11,17 C5,14 8,11 16,10 Z');
    ctx.fillStyle = '#82835e';
    ctx.fill(path);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    const cy = ribbonY + ribbonH / 2 + 0.1 * cqi;
    const tipScale = Math.max(0.82, bScale);
    ctx.font = `italic 600 ${3.05 * cqi * tipScale}px ${script}`;
    const labelW = ctx.measureText('Tipp: ').width;
    ctx.font = `500 ${1.98 * cqi * tipScale}px ${serif}`;
    const textWMeasure = ctx.measureText(tipVal).width;
    const totalW = labelW + textWMeasure;
    const startX = rightX + Math.max(2.5 * cqi, (rightW - totalW) / 2);

    ctx.textAlign = 'left';
    ctx.font = `italic 600 ${3.05 * cqi * tipScale}px ${script}`;
    ctx.fillText('Tipp: ', startX, cy);
    ctx.font = `500 ${1.98 * cqi * tipScale}px ${serif}`;
    ctx.fillText(tipVal, startX + labelW, cy + 0.1 * cqi);
  }

  return canvas;
}

export async function downloadPng(side) {
  const slug = slugify(state.recipe.title);
  try {
    if (side === 'front' || side === 'both') {
      const c = await renderFrontCanvas300Dpi(state.recipe, state.settings);
      triggerDownload(c.toDataURL('image/png'), `${slug}-vorderseite-12x8cm-300dpi.png`);
    }
    if (side === 'back' || side === 'both') {
      const c = await renderBackCanvas300Dpi(state.recipe, state.settings);
      setTimeout(() => {
        triggerDownload(c.toDataURL('image/png'), `${slug}-rueckseite-12x8cm-300dpi.png`);
      }, side === 'both' ? 250 : 0);
    }
    showToast('300-DPI PNG heruntergeladen');
  } catch (err) {
    console.error(err);
    showToast('PNG-Export fehlgeschlagen (evtl. externes Bild ohne CORS – kopiere das Bild per Strg+V in die App)');
  }
}
