// ================= INTERACTIVE COOK MODE (WAKE LOCK, LIVE SCALING & SMART STEP TIMERS) =================
import { $, state, showToast } from './state.js';
import {
  parseCountNumber,
  formatCountNumber,
  parseServingsString,
  formatServingsString,
  scaleAmountText
} from './scaler.js';

/**
 * Extracts culinary timer durations from a German/Swiss recipe step string.
 * Supports: "1 Std. 30 Min.", "1.5 Std.", "½ Std.", "ca. 10 Min.", "15–20 Minuten", "45 Sek."
 */
export function extractTimersFromStep(text) {
  const src = String(text || '');
  if (!src.trim()) return [];

  const found = [];
  const usedRanges = [];

  const overlaps = (start, end) =>
    usedRanges.some(([s, e]) => start < e && end > s);

  const addMatch = (start, end, seconds, label, rangeNote = '') => {
    const secs = Math.round(seconds);
    if (secs <= 0 || secs > 24 * 3600 || overlaps(start, end)) return;
    usedRanges.push([start, end]);
    found.push({ seconds: secs, label, rangeNote, index: start });
  };

  // 1. Compound hours + minutes: e.g. "1 Std. 30 Min." or "2 Stunden 15 Minuten"
  const compoundRe = /\b(\d+(?:[.,]\d+)?)\s*(?:Std\.?|Stunden?|h)\s*(?:und\s+)?(\d+)\s*(?:Min\.?|Minuten?)\b/gi;
  let m;
  while ((m = compoundRe.exec(src)) !== null) {
    const hrs = parseCountNumber(m[1]);
    const mins = parseCountNumber(m[2]);
    if (hrs != null && mins != null) {
      addMatch(
        m.index,
        m.index + m[0].length,
        hrs * 3600 + mins * 60,
        `${formatCountNumber(hrs)} Std. ${formatCountNumber(mins)} Min.`
      );
    }
  }

  // 2. Single or range duration: e.g. "10 Min.", "15–20 Minuten", "1,5 Std.", "½ Std.", "45 Sek."
  const singleRe = /(?:\b|^)(\d+(?:[.,]\d+)?(?:\s*[½¼¾])?|[½¼¾])(?:\s*[-–bis]+\s*(\d+(?:[.,]\d+)?))?\s*(Std\.?|Stunden?|Min\.?|Minuten?|Sek\.?|Sekunden?)(?=$|[\s.,;:!?)])/gi;
  while ((m = singleRe.exec(src)) !== null) {
    const n1 = parseCountNumber(m[1]);
    if (!n1) continue;
    const n2 = m[2] ? parseCountNumber(m[2]) : null;
    const unitRaw = m[3].toLowerCase();

    let mult = 60;
    let unitShort = 'Min.';
    if (unitRaw.startsWith('std') || unitRaw.startsWith('stund')) {
      mult = 3600;
      unitShort = 'Std.';
    } else if (unitRaw.startsWith('sek')) {
      mult = 1;
      unitShort = 'Sek.';
    }

    const secs = n1 * mult;
    let label;
    if (unitShort === 'Std.' && n1 < 1) {
      label = `${Math.round(secs / 60)} Min.`;
    } else {
      label = `${formatCountNumber(n1)} ${unitShort}`;
    }
    const rangeNote = n2 ? `${formatCountNumber(n1)}–${formatCountNumber(n2)} ${unitShort}` : '';
    addMatch(m.index, m.index + m[0].length, secs, label, rangeNote);
  }

  found.sort((a, b) => a.index - b.index);
  return found.map(({ seconds, label, rangeNote }) => ({ seconds, label, rangeNote }));
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

// ================= WEB AUDIO CHIME (ZERO DEPENDENCIES) =================
let audioCtx = null;

function ensureAudioContext() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch (_) {
    return null;
  }
}

function playTimerChime() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    [0, 0.7].forEach((offset) => {
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + offset + idx * 0.11);
        gain.gain.setValueAtTime(0.0001, now + offset + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.18, now + offset + idx * 0.11 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + idx * 0.11 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset + idx * 0.11);
        osc.stop(now + offset + idx * 0.11 + 0.45);
      });
    });
  } catch (_) {}
}

// ================= COOK MODE STATE =================
const cookState = {
  recipeId: null,
  baseCount: null,
  currentCount: null,
  unit: '',
  prefix: '',
  checkedIngredients: new Set(),
  completedSteps: new Set(),
  activeStepIdx: 0,
  timers: [],
  nextTimerId: 1,
  tickHandle: null,
  wakeLockEnabled: true,
  wakeLockSentinel: null,
  onAddToShopping: null
};

// ================= SCREEN WAKE LOCK =================
function isWakeLockSupported() {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator && typeof navigator.wakeLock?.request === 'function';
}

function updateWakeLockButton() {
  const btn = $('btnCookWakeLock');
  if (!btn) return;
  if (!isWakeLockSupported()) {
    btn.hidden = true;
    return;
  }
  btn.hidden = false;
  const active = Boolean(cookState.wakeLockSentinel && !cookState.wakeLockSentinel.released);
  btn.setAttribute('aria-pressed', String(cookState.wakeLockEnabled));
  btn.classList.toggle('is-active', cookState.wakeLockEnabled && active);
  const labelEl = btn.querySelector('.wake-label');
  if (labelEl) {
    labelEl.textContent = cookState.wakeLockEnabled ? 'Display wach' : 'Display normal';
  }
}

async function acquireWakeLock() {
  if (!cookState.wakeLockEnabled || !isWakeLockSupported()) {
    updateWakeLockButton();
    return;
  }
  if (cookState.wakeLockSentinel && !cookState.wakeLockSentinel.released) {
    updateWakeLockButton();
    return;
  }
  try {
    const sentinel = await navigator.wakeLock.request('screen');
    cookState.wakeLockSentinel = sentinel;
    sentinel.addEventListener('release', () => {
      if (cookState.wakeLockSentinel === sentinel) {
        cookState.wakeLockSentinel = null;
      }
      updateWakeLockButton();
    });
  } catch (_) {
    // Gracefully ignore (e.g. low battery mode or tab hidden)
  }
  updateWakeLockButton();
}

async function releaseWakeLock() {
  const sentinel = cookState.wakeLockSentinel;
  cookState.wakeLockSentinel = null;
  if (sentinel) {
    try { await sentinel.release(); } catch (_) {}
  }
  updateWakeLockButton();
}

// ================= TIMERS ENGINE =================
function ensureTickLoop() {
  if (cookState.tickHandle != null) return;
  cookState.tickHandle = setInterval(() => {
    const now = Date.now();
    let anyRunning = false;
    let changed = false;

    for (const t of cookState.timers) {
      if (t.status === 'running') {
        const rem = Math.max(0, Math.ceil((t.endAt - now) / 1000));
        if (rem !== t.remainingSec) {
          t.remainingSec = rem;
          changed = true;
        }
        if (rem <= 0) {
          t.status = 'done';
          t.remainingSec = 0;
          changed = true;
          playTimerChime();
          showToast(`⏱ Timer abgelaufen: ${t.title}`);
        } else {
          anyRunning = true;
        }
      }
    }

    if (changed) renderCookTimers();
    if (!anyRunning) {
      clearInterval(cookState.tickHandle);
      cookState.tickHandle = null;
    }
  }, 250);
}

function startNewTimer(title, totalSeconds) {
  const secs = Math.max(1, Math.round(totalSeconds));
  ensureAudioContext();
  cookState.timers.push({
    id: cookState.nextTimerId++,
    title,
    totalSec: secs,
    remainingSec: secs,
    status: 'running',
    endAt: Date.now() + secs * 1000
  });
  ensureTickLoop();
  renderCookTimers();
  showToast(`⏱ Timer gestartet: ${title}`);
}

function toggleTimerPause(id) {
  const t = cookState.timers.find((x) => x.id === id);
  if (!t) return;
  ensureAudioContext();
  if (t.status === 'running') {
    t.remainingSec = Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000));
    t.status = 'paused';
  } else if (t.status === 'paused' || t.status === 'done') {
    if (t.remainingSec <= 0) t.remainingSec = t.totalSec;
    t.endAt = Date.now() + t.remainingSec * 1000;
    t.status = 'running';
    ensureTickLoop();
  }
  renderCookTimers();
}

function adjustTimerSeconds(id, deltaSec) {
  const t = cookState.timers.find((x) => x.id === id);
  if (!t) return;
  const base = t.status === 'running'
    ? Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000))
    : t.remainingSec;
  const next = Math.max(0, base + deltaSec);
  t.remainingSec = next;
  t.totalSec = Math.max(t.totalSec, next);
  if (t.status === 'running') {
    t.endAt = Date.now() + next * 1000;
  } else if (t.status === 'done' && next > 0) {
    t.status = 'running';
    t.endAt = Date.now() + next * 1000;
    ensureTickLoop();
  }
  renderCookTimers();
}

function resetTimer(id) {
  const t = cookState.timers.find((x) => x.id === id);
  if (!t) return;
  t.remainingSec = t.totalSec;
  t.status = 'paused';
  renderCookTimers();
}

function removeTimer(id) {
  cookState.timers = cookState.timers.filter((x) => x.id !== id);
  renderCookTimers();
}

function renderCookTimers() {
  const bar = $('cookTimersBar');
  const list = $('cookTimersList');
  if (!bar || !list) return;

  bar.hidden = cookState.timers.length === 0;
  list.innerHTML = '';

  cookState.timers.forEach((t) => {
    const pct = t.totalSec > 0 ? Math.max(0, Math.min(100, ((t.totalSec - t.remainingSec) / t.totalSec) * 100)) : 100;
    const pill = document.createElement('div');
    pill.className = `cook-timer-card is-${t.status}`;

    const top = document.createElement('div');
    top.className = 'cook-timer-top';

    const meta = document.createElement('div');
    meta.className = 'cook-timer-meta';
    const titleEl = document.createElement('span');
    titleEl.className = 'cook-timer-title';
    titleEl.textContent = t.title;
    const timeEl = document.createElement('span');
    timeEl.className = 'cook-timer-clock';
    timeEl.textContent = t.status === 'done' ? 'Fertig!' : formatDuration(t.remainingSec);
    meta.append(titleEl, timeEl);

    const actions = document.createElement('div');
    actions.className = 'cook-timer-actions';

    const btnToggle = document.createElement('button');
    btnToggle.type = 'button';
    btnToggle.className = 'btn btn-sm';
    btnToggle.textContent = t.status === 'running' ? 'Pause' : (t.status === 'done' ? 'Neu' : 'Weiter');
    btnToggle.addEventListener('click', () => toggleTimerPause(t.id));

    const btnPlus = document.createElement('button');
    btnPlus.type = 'button';
    btnPlus.className = 'btn btn-ghost btn-sm';
    btnPlus.textContent = '+1m';
    btnPlus.title = '1 Minute hinzufügen';
    btnPlus.addEventListener('click', () => adjustTimerSeconds(t.id, 60));

    const btnReset = document.createElement('button');
    btnReset.type = 'button';
    btnReset.className = 'btn btn-ghost btn-icon';
    btnReset.textContent = '↺';
    btnReset.title = 'Zurücksetzen';
    btnReset.setAttribute('aria-label', `Timer ${t.title} zurücksetzen`);
    btnReset.addEventListener('click', () => resetTimer(t.id));

    const btnRemove = document.createElement('button');
    btnRemove.type = 'button';
    btnRemove.className = 'btn btn-ghost btn-icon';
    btnRemove.textContent = '×';
    btnRemove.title = 'Entfernen';
    btnRemove.setAttribute('aria-label', `Timer ${t.title} entfernen`);
    btnRemove.addEventListener('click', () => removeTimer(t.id));

    actions.append(btnToggle, btnPlus, btnReset, btnRemove);
    top.append(meta, actions);

    const track = document.createElement('div');
    track.className = 'cook-timer-track';
    const fill = document.createElement('div');
    fill.className = 'cook-timer-fill';
    fill.style.inlineSize = `${pct}%`;
    track.appendChild(fill);

    pill.append(top, track);
    list.appendChild(pill);
  });
}

// ================= RENDERING COOK MODE =================
function getScaleFactor() {
  if (cookState.baseCount && cookState.currentCount && cookState.baseCount > 0) {
    return cookState.currentCount / cookState.baseCount;
  }
  return 1;
}

function renderCookHeader() {
  const r = state.recipe;
  $('cookDialogTitle').textContent = r.title || 'Rezept';

  const thumb = $('cookRecipeThumb');
  if (thumb) {
    if (r.image) {
      thumb.src = r.image;
      thumb.hidden = false;
    } else {
      thumb.removeAttribute('src');
      thumb.hidden = true;
    }
  }

  const scalerWrap = $('cookServingsWrap');
  const countEl = $('cookServingsValue');
  const labelEl = $('cookServingsLabel');
  const resetBtn = $('btnCookServingsReset');

  if (cookState.baseCount != null && cookState.currentCount != null) {
    scalerWrap.hidden = false;
    countEl.textContent = formatCountNumber(cookState.currentCount);
    const formatted = formatServingsString(cookState.currentCount, cookState.unit, cookState.prefix);
    labelEl.textContent = formatted || r.servings || '';
    resetBtn.hidden = Math.abs(cookState.currentCount - cookState.baseCount) < 0.01;
  } else {
    scalerWrap.hidden = true;
    labelEl.textContent = r.servings || '';
    resetBtn.hidden = true;
  }
}

function renderCookIngredients() {
  const list = $('cookIngredientsList');
  if (!list) return;
  list.innerHTML = '';

  const factor = getScaleFactor();
  const realIngredients = (state.recipe.ingredients || []).filter((i) => !i.divider && (i.amount || i.name));
  let checkedCount = 0;

  (state.recipe.ingredients || []).forEach((item, idx) => {
    if (item.divider) {
      const hr = document.createElement('hr');
      hr.className = 'cook-ing-divider';
      list.appendChild(hr);
      return;
    }
    if (!item.amount && !item.name) return;

    const isChecked = cookState.checkedIngredients.has(idx);
    if (isChecked) checkedCount++;

    const label = document.createElement('label');
    label.className = 'cook-ing-item' + (isChecked ? ' is-checked' : '');

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'cook-checkbox';
    cb.checked = isChecked;
    cb.addEventListener('change', () => {
      if (cb.checked) cookState.checkedIngredients.add(idx);
      else cookState.checkedIngredients.delete(idx);
      renderCookIngredients();
    });

    const amt = document.createElement('span');
    amt.className = 'cook-ing-amount';
    amt.textContent = scaleAmountText(item.amount || '', factor);

    const name = document.createElement('span');
    name.className = 'cook-ing-name';
    name.textContent = item.name || '';

    label.append(cb, amt, name);
    list.appendChild(label);
  });

  const progressEl = $('cookIngProgress');
  if (progressEl) {
    progressEl.textContent = `${checkedCount} / ${realIngredients.length} bereit`;
  }
  const resetBtn = $('btnCookClearIng');
  if (resetBtn) resetBtn.hidden = checkedCount === 0;
}

function renderCookSteps() {
  const list = $('cookStepsList');
  if (!list) return;
  list.innerHTML = '';

  const steps = (state.recipe.steps || []).filter((s) => String(s || '').trim().length > 0);
  if (cookState.activeStepIdx >= steps.length) {
    cookState.activeStepIdx = Math.max(0, steps.length - 1);
  }

  steps.forEach((stepText, idx) => {
    const isDone = cookState.completedSteps.has(idx);
    const isActive = idx === cookState.activeStepIdx;

    const card = document.createElement('article');
    card.className = 'cook-step-card' + (isActive ? ' is-active' : '') + (isDone ? ' is-done' : '');
    card.dataset.stepIdx = String(idx);

    const head = document.createElement('div');
    head.className = 'cook-step-head';

    const numBtn = document.createElement('button');
    numBtn.type = 'button';
    numBtn.className = 'cook-step-select';
    numBtn.setAttribute('aria-pressed', String(isActive));
    numBtn.innerHTML = `<span class="cook-step-badge">${isDone ? '✓' : idx + 1}</span><span>Schritt ${idx + 1}</span>`;
    numBtn.addEventListener('click', () => {
      cookState.activeStepIdx = idx;
      renderCookSteps();
    });

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn btn-sm ' + (isDone ? 'btn-olive' : 'btn-ghost');
    doneBtn.textContent = isDone ? 'Erledigt ✓' : 'Als erledigt markieren';
    doneBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (cookState.completedSteps.has(idx)) {
        cookState.completedSteps.delete(idx);
      } else {
        cookState.completedSteps.add(idx);
        // Auto-advance to the next unfinished step
        const nextIdx = steps.findIndex((_, i) => i > idx && !cookState.completedSteps.has(i));
        if (nextIdx >= 0) cookState.activeStepIdx = nextIdx;
      }
      renderCookSteps();
    });

    head.append(numBtn, doneBtn);

    const body = document.createElement('p');
    body.className = 'cook-step-text';
    body.textContent = stepText;
    body.addEventListener('click', () => {
      if (cookState.activeStepIdx !== idx) {
        cookState.activeStepIdx = idx;
        renderCookSteps();
      }
    });

    card.append(head, body);

    // Auto-detected kitchen timers inside this step
    const detected = extractTimersFromStep(stepText);
    if (detected.length) {
      const chipsWrap = document.createElement('div');
      chipsWrap.className = 'cook-step-timers';
      detected.forEach((dt) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'cook-timer-trigger';
        chip.textContent = `⏱ ${dt.label} Timer starten`;
        if (dt.rangeNote) {
          chip.title = `Bereich ${dt.rangeNote} – startet bei ${dt.label}`;
        }
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          startNewTimer(`Schritt ${idx + 1} · ${dt.label}`, dt.seconds);
        });
        chipsWrap.appendChild(chip);
      });
      card.appendChild(chipsWrap);
    }

    list.appendChild(card);
  });

  // Tip box
  const tipWrap = $('cookTipBox');
  const tipText = (state.recipe.tip || '').trim();
  if (tipWrap) {
    tipWrap.hidden = !tipText;
    const tipEl = $('cookTipText');
    if (tipEl) tipEl.textContent = tipText;
  }

  // Step navigation & progress
  const stepCounter = $('cookStepProgress');
  if (stepCounter) {
    stepCounter.textContent = steps.length
      ? `Schritt ${cookState.activeStepIdx + 1} von ${steps.length} (${cookState.completedSteps.size} erledigt)`
      : 'Keine Schritte erfasst';
  }
  const prevBtn = $('btnCookPrevStep');
  const nextBtn = $('btnCookNextStep');
  if (prevBtn) prevBtn.disabled = cookState.activeStepIdx <= 0;
  if (nextBtn) nextBtn.disabled = cookState.activeStepIdx >= steps.length - 1;
}

function stepCookServings(dir) {
  if (cookState.currentCount == null) return;
  const cur = cookState.currentCount;
  let next;
  if (dir > 0) {
    next = cur < 1 ? 1 : (Number.isInteger(cur) ? cur + 1 : Math.ceil(cur));
  } else {
    if (cur <= 0.5) next = 0.5;
    else if (cur <= 1) next = 0.5;
    else next = Number.isInteger(cur) ? cur - 1 : Math.floor(cur);
  }
  cookState.currentCount = Math.min(99, Math.max(0.5, next));
  renderCookHeader();
  renderCookIngredients();
}

export function openCookMode() {
  const r = state.recipe;
  const isDifferentRecipe = cookState.recipeId !== r.id;
  if (isDifferentRecipe) {
    cookState.recipeId = r.id;
    cookState.checkedIngredients.clear();
    cookState.completedSteps.clear();
    cookState.activeStepIdx = 0;
  }

  const parsed = parseServingsString(r.servings || '');
  cookState.baseCount = parsed.count;
  if (isDifferentRecipe || cookState.currentCount == null || cookState.baseCount == null) {
    cookState.currentCount = parsed.count;
  }
  cookState.unit = parsed.unit || '';
  cookState.prefix = parsed.prefix || '';

  renderCookHeader();
  renderCookIngredients();
  renderCookSteps();
  renderCookTimers();

  const dialog = $('cookDialog');
  if (dialog && !dialog.open) {
    dialog.showModal();
  }
  acquireWakeLock();
}

export function initCookMode({ onAddToShopping } = {}) {
  cookState.onAddToShopping = onAddToShopping || null;

  $('btnOpenCookMode')?.addEventListener('click', openCookMode);

  $('btnCookServingsMinus')?.addEventListener('click', () => stepCookServings(-1));
  $('btnCookServingsPlus')?.addEventListener('click', () => stepCookServings(1));
  $('btnCookServingsReset')?.addEventListener('click', () => {
    cookState.currentCount = cookState.baseCount;
    renderCookHeader();
    renderCookIngredients();
  });

  $('btnCookWakeLock')?.addEventListener('click', () => {
    cookState.wakeLockEnabled = !cookState.wakeLockEnabled;
    if (cookState.wakeLockEnabled) {
      acquireWakeLock();
      showToast('Bildschirm bleibt im Kochmodus aktiv');
    } else {
      releaseWakeLock();
      showToast('Bildschirm-Wachhaltefunktion pausiert');
    }
  });

  $('btnCookClearIng')?.addEventListener('click', () => {
    cookState.checkedIngredients.clear();
    renderCookIngredients();
  });

  $('btnCookPrevStep')?.addEventListener('click', () => {
    if (cookState.activeStepIdx > 0) {
      cookState.activeStepIdx--;
      renderCookSteps();
      const activeCard = $('cookStepsList')?.querySelector('.cook-step-card.is-active');
      activeCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  $('btnCookNextStep')?.addEventListener('click', () => {
    const stepsCount = (state.recipe.steps || []).filter((s) => String(s || '').trim()).length;
    if (cookState.activeStepIdx < stepsCount - 1) {
      cookState.activeStepIdx++;
      renderCookSteps();
      const activeCard = $('cookStepsList')?.querySelector('.cook-step-card.is-active');
      activeCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  // Custom quick timer presets + custom minutes input
  document.querySelectorAll('[data-quick-timer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mins = Number(btn.getAttribute('data-quick-timer'));
      if (mins > 0) startNewTimer(`Timer · ${mins} Min.`, mins * 60);
    });
  });

  $('btnStartCustomTimer')?.addEventListener('click', () => {
    const inp = $('inputCustomTimerMin');
    const mins = parseCountNumber(inp?.value);
    if (!mins || mins <= 0) {
      showToast('Bitte Minuten eingeben (z. B. 8)');
      inp?.focus();
      return;
    }
    startNewTimer(`Eigener Timer · ${formatCountNumber(mins)} Min.`, mins * 60);
    if (inp) inp.value = '';
  });

  $('inputCustomTimerMin')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('btnStartCustomTimer')?.click();
    }
  });

  $('btnCookToShopping')?.addEventListener('click', () => {
    if (typeof cookState.onAddToShopping === 'function') {
      cookState.onAddToShopping(state.recipe, cookState.currentCount);
    }
  });

  const dialog = $('cookDialog');
  if (dialog) {
    dialog.addEventListener('close', () => {
      releaseWakeLock();
    });

    // Keyboard step navigation inside Cook Mode (ArrowLeft/ArrowRight when not in input)
    dialog.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        $('btnCookNextStep')?.click();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        $('btnCookPrevStep')?.click();
      }
    });
  }

  // Re-acquire wake lock when switching back to tab while Cook Mode is open
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && $('cookDialog')?.open) {
      acquireWakeLock();
    }
  });

  updateWakeLockButton();
}
