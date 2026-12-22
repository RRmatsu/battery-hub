// Device detail sheet: full battery history and the numbers behind a card.
// Loaded after app.js and shares its globals (state, timeAgo, formatDuration, iconFor,
// positionSegThumbs), plus the battery maths in estimate.js.

const SVG_NS = 'http://www.w3.org/2000/svg';
const DAY_MS = 24 * 3600000;
const RANGES = { day: DAY_MS, week: 7 * DAY_MS };
const CHART_HEIGHT = 196;
const CHART_PAD = { top: 10, right: 10, bottom: 24, left: 36 };

const detail = {
  id: null,      // device being shown
  range: 'day',
  page: 'whole',
  points: [],    // chart points in the current range, with x/y in pixels
  hover: null,   // index of the point under the crosshair
  closing: null, // timer while the sheet animates out
  opening: null, // timer until the sheet has landed
};

const sheet = document.getElementById('detail-sheet');
const scrim = document.getElementById('sheet-scrim');
const chartBox = document.getElementById('detail-chart');
const tooltip = document.getElementById('detail-tooltip');

function statusOf(dev) {
  const pct = dev.lastReading ? dev.lastReading.capacity : null;
  if (isOffline(dev)) return { label: offLabel(dev) || 'Not connected', tone: 'off' };
  if (isCharging(dev)) return { label: 'Charging', tone: 'good' };
  if (pct == null) return { label: 'Waiting for a reading', tone: 'off' };
  if (!hasRecentReading(dev)) return { label: 'No recent reading', tone: 'off' };
  if (pct <= 20) return { label: 'Low', tone: 'bad' };
  if (pct <= 45) return { label: 'Getting low', tone: 'warn' };
  return { label: 'Healthy', tone: 'good' };
}

function setText(id, text) {
  document.getElementById(id).textContent = text;
}

function svgEl(name, attrs, text) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
}

function pointsToPath(points) {
  return points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
}

// Dates in the app's language rather than Windows'.
const dateLocale = () => ({ es: 'es-ES', zh: 'zh-CN', he: 'he-IL', pt: 'pt-BR', ja: 'ja-JP' })[window.bhLanguage && window.bhLanguage()] || undefined;

function formatTick(ts, range) {
  const d = new Date(ts);
  if (range === 'week') return d.toLocaleDateString(dateLocale(), { weekday: 'short' });
  return d.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' });
}

function formatMoment(ts) {
  return new Date(ts).toLocaleString(dateLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });
}

// Stretches of consecutive charging points, as [firstIndex, lastIndex] pairs.
function chargingSpans(points) {
  const spans = [];
  let start = null;
  points.forEach((p, i) => {
    if (p.ch && start === null) start = i;
    if (!p.ch && start !== null) { spans.push([start, i]); start = null; }
  });
  if (start !== null) spans.push([start, points.length - 1]);
  return spans;
}

function averageSideHistory(dev) {
  const left = (dev.sideHistories && dev.sideHistories.left) || [];
  const right = (dev.sideHistories && dev.sideHistories.right) || [];
  const tolerance = 5 * 60 * 1000;
  const rows = [];
  for (const point of left) {
    const match = right.reduce((best, item) =>
      !best || Math.abs(item.t - point.t) < Math.abs(best.t - point.t) ? item : best, null);
    if (match && Math.abs(match.t - point.t) <= tolerance) {
      rows.push({ t: Math.max(point.t, match.t), c: Math.round((point.c + match.c) / 2), ch: !!(point.ch || point.charging || match.ch || match.charging) });
    }
  }
  return rows.sort((a, b) => a.t - b.t);
}

function renderChart() {
  const dev = state.saved[detail.id];
  if (!dev) return;
  const width = chartBox.clientWidth;
  if (width === 0) return;

  const now = Date.now();
  const span = RANGES[detail.range];
  const from = now - span;
  const plotW = width - CHART_PAD.left - CHART_PAD.right;
  const plotH = CHART_HEIGHT - CHART_PAD.top - CHART_PAD.bottom;
  const xOf = (t) => CHART_PAD.left + ((t - from) / span) * plotW;
  const yOf = (c) => CHART_PAD.top + (1 - Math.max(0, Math.min(100, c)) / 100) * plotH;

  const split = dev.splitDevice === true && dev.lastReadings && (dev.lastReadings.left || dev.lastReadings.right);
  const history = split
    ? detail.page === 'left' ? ((dev.sideHistories && dev.sideHistories.left) || [])
      : detail.page === 'right' ? ((dev.sideHistories && dev.sideHistories.right) || [])
        : averageSideHistory(dev)
    : (dev.history || []);
  detail.points = history
    .filter((p) => p.t >= from)
    .map((p) => ({ ...p, x: xOf(p.t), y: yOf(p.c) }));
  detail.hover = null;
  tooltip.hidden = true;
  chartBox.replaceChildren();

  const hasData = detail.points.length >= 2;
  const empty = document.getElementById('detail-chart-empty');
  empty.hidden = hasData;
  document.getElementById('detail-chart-key').hidden = !chargingSpans(detail.points).length;
  chartBox.hidden = !hasData;
  if (!hasData) return;

  const svg = svgEl('svg', { width, height: CHART_HEIGHT, viewBox: `0 0 ${width} ${CHART_HEIGHT}`, 'aria-hidden': 'true' });

  for (const level of [0, 50, 100]) {
    const y = yOf(level);
    svg.append(svgEl('line', { class: 'chart-grid', x1: CHART_PAD.left, x2: width - CHART_PAD.right, y1: y, y2: y }));
    svg.append(svgEl('text', { class: 'chart-tick', x: CHART_PAD.left - 8, y: y + 3.5, 'text-anchor': 'end' }, `${level}%`));
  }

  const ticks = detail.range === 'week' ? 7 : 4;
  for (let i = 0; i <= ticks; i++) {
    const anchor = i === 0 ? 'start' : i === ticks ? 'end' : 'middle';
    const label = i === ticks ? 'Now' : formatTick(from + (span * i) / ticks, detail.range);
    svg.append(svgEl('text', { class: 'chart-tick', x: CHART_PAD.left + (plotW * i) / ticks, y: CHART_HEIGHT - 6, 'text-anchor': anchor }, label));
  }

  for (const [a, b] of chargingSpans(detail.points)) {
    const x = detail.points[a].x;
    svg.append(svgEl('rect', { class: 'chart-charging', x, y: CHART_PAD.top, width: Math.max(2, detail.points[b].x - x), height: plotH }));
  }

  const first = detail.points[0];
  const last = detail.points[detail.points.length - 1];
  const line = pointsToPath(detail.points);
  svg.append(svgEl('path', { class: 'chart-area', d: `${line} L${last.x.toFixed(1)} ${yOf(0)} L${first.x.toFixed(1)} ${yOf(0)} Z` }));
  svg.append(svgEl('path', { class: 'chart-line', d: line }));
  svg.append(svgEl('circle', { class: 'chart-now', cx: last.x, cy: last.y, r: 4 }));

  svg.append(svgEl('line', { class: 'chart-cross', id: 'chart-cross', y1: CHART_PAD.top, y2: CHART_PAD.top + plotH, visibility: 'hidden' }));
  svg.append(svgEl('circle', { class: 'chart-dot', id: 'chart-dot', r: 4, visibility: 'hidden' }));
  chartBox.append(svg);

  const lows = Math.min(...detail.points.map((p) => p.c));
  const highs = Math.max(...detail.points.map((p) => p.c));
  chartBox.setAttribute('aria-label', `Battery from ${first.c}% to ${last.c}%, between ${lows}% and ${highs}%. Use the arrow keys to read each point.`);
}

// Move the crosshair to a point and show its reading.
function showPoint(index) {
  const p = detail.points[index];
  if (!p) return;
  detail.hover = index;
  const cross = document.getElementById('chart-cross');
  const dot = document.getElementById('chart-dot');
  cross.setAttribute('x1', p.x);
  cross.setAttribute('x2', p.x);
  cross.setAttribute('visibility', 'visible');
  dot.setAttribute('cx', p.x);
  dot.setAttribute('cy', p.y);
  dot.setAttribute('visibility', 'visible');

  setText('detail-tooltip-value', `${p.c}%`);
  setText('detail-tooltip-time', formatMoment(p.t));
  document.getElementById('detail-tooltip-state').hidden = !p.ch;
  tooltip.hidden = false;
  const room = chartBox.clientWidth - tooltip.offsetWidth - 4;
  tooltip.style.left = `${Math.max(4, Math.min(room, p.x - tooltip.offsetWidth / 2))}px`;
}

function hidePoint() {
  detail.hover = null;
  tooltip.hidden = true;
  for (const id of ['chart-cross', 'chart-dot']) {
    const el = document.getElementById(id);
    if (el) el.setAttribute('visibility', 'hidden');
  }
}

function nearestPoint(x) {
  let best = 0;
  detail.points.forEach((p, i) => {
    if (Math.abs(p.x - x) < Math.abs(detail.points[best].x - x)) best = i;
  });
  return best;
}

chartBox.addEventListener('pointermove', (e) => {
  if (detail.points.length === 0) return;
  showPoint(nearestPoint(e.clientX - chartBox.getBoundingClientRect().left));
});
chartBox.addEventListener('pointerleave', hidePoint);
chartBox.addEventListener('blur', hidePoint);
chartBox.addEventListener('keydown', (e) => {
  if (detail.points.length === 0) return;
  const lastIndex = detail.points.length - 1;
  const steps = { ArrowLeft: -1, ArrowRight: 1 };
  if (e.key in steps) {
    e.preventDefault();
    const from = detail.hover === null ? lastIndex : detail.hover;
    showPoint(Math.max(0, Math.min(lastIndex, from + steps[e.key])));
  } else if (e.keyCode === 36 || e.keyCode === 35) {
    e.preventDefault();
    showPoint(e.keyCode === 36 ? 0 : lastIndex);
  }
});

// Per day for slow devices (a mouse loses a few % a day); per hour for ones that would lose more
// than a full charge in a day, such as a controller in play, where "238% a day" reads as broken.
function formatRate(rate) {
  if (!rate) return 'Still learning';
  const daily = rate * 24;
  return daily >= 100 ? `${rate.toFixed(1)}% an hour` : `${daily.toFixed(1)}% a day`;
}

function renderSideHistory(side) {
  const box = document.getElementById(`detail-${side}-chart`);
  const empty = document.getElementById(`detail-${side}-chart-empty`);
  if (!box || !empty) return;
  const dev = state.saved[detail.id];
  const history = (dev && dev.sideHistories && dev.sideHistories[side]) || [];
  const now = Date.now();
  const span = RANGES[detail.range];
  const from = now - span;
  const points = history.filter((p) => p.t >= from).sort((a, b) => a.t - b.t);
  const width = box.clientWidth || 300;
  const height = CHART_HEIGHT;
  const pad = { l: 36, r: 10, t: 10, b: 24 };
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;
  const x = (t) => pad.l + ((t - from) / span) * plotW;
  const y = (v) => pad.t + (1 - Math.max(0, Math.min(100, v)) / 100) * plotH;
  box.replaceChildren();
  box._sideChartPoints = points.map((p) => ({ ...p, x: x(p.t), y: y(p.c) }));
  if (points.length < 2) {
    box.hidden = true;
    empty.hidden = false;
    if (box._sideTooltip) box._sideTooltip.hidden = true;
    return;
  }
  box.hidden = false;
  empty.hidden = true;
  const svg = svgEl('svg', { width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' });
  for (const level of [0, 50, 100]) {
    const yy = y(level);
    svg.append(svgEl('line', { class: 'chart-grid', x1: pad.l, x2: width - pad.r, y1: yy, y2: yy }));
    svg.append(svgEl('text', { class: 'chart-tick', x: pad.l - 8, y: yy + 3.5, 'text-anchor': 'end' }, `${level}%`));
  }
  const ticks = detail.range === 'week' ? 7 : 4;
  for (let i = 0; i <= ticks; i++) {
    const ts = from + (span * i) / ticks;
    const anchor = i === 0 ? 'start' : i === ticks ? 'end' : 'middle';
    const label = i === ticks ? 'Now' : formatTick(ts, detail.range);
    svg.append(svgEl('text', { class: 'chart-tick', x: pad.l + (plotW * i) / ticks, y: height - 6, 'text-anchor': anchor }, label));
  }
  const path = box._sideChartPoints.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  svg.append(svgEl('path', { class: 'chart-line', d: path }));
  // Keep the historical samples connected: drawing a large marker at every sample
  // covers the short line segments between frequent readings and makes the chart
  // look like isolated dots. Only mark the latest reading; hover adds its own dot.
  const latest = box._sideChartPoints[box._sideChartPoints.length - 1];
  svg.append(svgEl('circle', { class: 'chart-now', cx: latest.x, cy: latest.y, r: 3.2 }));
  svg.append(svgEl('line', { class: 'chart-cross', id: `detail-${side}-cross`, y1: pad.t, y2: pad.t + plotH, visibility: 'hidden' }));
  svg.append(svgEl('circle', { class: 'chart-dot', id: `detail-${side}-dot`, r: 4, visibility: 'hidden' }));
  box.append(svg);

  let tip = box._sideTooltip;
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tooltip';
    tip.hidden = true;
    tip.innerHTML = '<strong></strong><span></span><span class="side-tooltip-state" hidden>充電中</span>';
    box.parentElement.append(tip);
    box._sideTooltip = tip;
  }
  const show = (index) => {
    const p = box._sideChartPoints[index];
    if (!p) return;
    box._sideHover = index;
    const cross = document.getElementById(`detail-${side}-cross`);
    const dot = document.getElementById(`detail-${side}-dot`);
    if (!cross || !dot) return;
    cross.setAttribute('x1', p.x);
    cross.setAttribute('x2', p.x);
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', p.x);
    dot.setAttribute('cy', p.y);
    dot.setAttribute('visibility', 'visible');
    tip.querySelector('strong').textContent = `${p.c}%`;
    tip.querySelector('span:not(.side-tooltip-state)').textContent = formatMoment(p.t);
    tip.querySelector('.side-tooltip-state').hidden = !(p.charging || p.ch);
    tip.hidden = false;
    const room = box.clientWidth - tip.offsetWidth - 4;
    tip.style.left = `${Math.max(4, Math.min(room, p.x - tip.offsetWidth / 2))}px`;
  };
  const hide = () => {
    box._sideHover = null;
    tip.hidden = true;
    for (const id of [`detail-${side}-cross`, `detail-${side}-dot`]) {
      const el = document.getElementById(id);
      if (el) el.setAttribute('visibility', 'hidden');
    }
  };
  if (!box.dataset.interactive) {
    box.dataset.interactive = 'true';
    box.tabIndex = 0;
    box.addEventListener('pointermove', (e) => {
      const pts = box._sideChartPoints || [];
      if (!pts.length) return;
      const localX = e.clientX - box.getBoundingClientRect().left;
      let best = 0;
      pts.forEach((p, i) => { if (Math.abs(p.x - localX) < Math.abs(pts[best].x - localX)) best = i; });
      box._sideShowPoint(best);
    });
    box.addEventListener('pointerleave', () => box._sideHidePoint && box._sideHidePoint());
    box.addEventListener('blur', () => box._sideHidePoint && box._sideHidePoint());
    box.addEventListener('keydown', (e) => {
      const pts = box._sideChartPoints || [];
      if (!pts.length) return;
      const last = pts.length - 1;
      if (e.keyCode === 37 || e.keyCode === 39) {
        e.preventDefault();
        const current = box._sideHover == null ? last : box._sideHover;
        box._sideShowPoint(Math.max(0, Math.min(last, current + (e.keyCode === 37 ? -1 : 1))));
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        box._sideShowPoint(e.key === 'Home' ? 0 : last);
      }
    });
  }
  box._sideShowPoint = show;
  box._sideHidePoint = hide;
  box.setAttribute('aria-label', `${side === 'left' ? '左' : '右'}側のバッテリー履歴。縦軸は電池残量、横軸は時刻です。ポインターまたは矢印キーで測定値を確認できます。`);
}
function renderDetail() {
  const dev = state.saved[detail.id];
  if (!dev) { closeDetail(); return; }

  const split = dev.splitDevice === true && dev.lastReadings && (dev.lastReadings.left || dev.lastReadings.right);
  const leftReading = split ? dev.lastReadings.left : null;
  const rightReading = split ? dev.lastReadings.right : null;
  const validPcts = [leftReading, rightReading].filter((r) => r && Number.isFinite(r.capacity)).map((r) => r.capacity);
  const averagePct = validPcts.length === 2 ? Math.round(validPcts.reduce((sum, value) => sum + value, 0) / 2) : null;
  const averageHistory = split ? averageSideHistory(dev) : [];
  const displayHistory = split ? averageHistory : (dev.history || []);
  const pct = split ? averagePct : (dev.lastReading ? dev.lastReading.capacity : null);
  const status = split
    ? (!validPcts.length ? { label: 'Waiting for a reading', tone: 'off' }
      : dev.online === false ? { label: 'Not connected', tone: 'off' }
        : [leftReading, rightReading].some((r) => r && r.charging) ? { label: 'Charging', tone: 'good' }
          : { label: 'Connected', tone: 'good' })
    : statusOf(dev);
  const pages = document.getElementById('detail-pages');
  // Multi-connection devices expose an overall view and independently selectable
  // left/right views. Single-battery devices retain the original one-page detail.
  pages.hidden = !split;
  const selectedPage = split ? detail.page : 'whole';
  document.querySelectorAll('#detail-pages button').forEach((button) => {
    const active = button.dataset.detailPage === selectedPage;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  document.getElementById('detail-page-whole').hidden = selectedPage !== 'whole';
  document.getElementById('detail-page-left').hidden = !split || selectedPage !== 'left';
  document.getElementById('detail-page-right').hidden = !split || selectedPage !== 'right';
  document.querySelector('.detail-split-overview').hidden = !split;
  document.getElementById('detail-sheet').classList.toggle('is-split-detail', !!split);
  document.getElementById('detail-sheet').classList.toggle('is-single-detail', !split);
  if (split) {
    const fmtPct = (r) => r && Number.isFinite(r.capacity) ? `${r.capacity}%` : '—';
    const fmtVoltage = (r) => r && Number.isFinite(r.voltageMv) ? `${(r.voltageMv / 1000).toFixed(2)} V` : '—';
    const fmtSideStatus = (r) => !r ? 'No reading' : dev.online === false ? 'Offline' : r.charging ? 'Charging' : 'Connected';
    setText('detail-whole-left', fmtPct(leftReading));
    setText('detail-whole-left-state', fmtSideStatus(leftReading));
    setText('detail-whole-right', fmtPct(rightReading));
    setText('detail-whole-right-state', fmtSideStatus(rightReading));
    for (const [side, reading] of [['left', leftReading], ['right', rightReading]]) {
      const sidePct = reading && Number.isFinite(reading.capacity) ? reading.capacity : null;
      const sideCharging = !!(reading && reading.charging);
      const sideOnline = !!reading && dev.online !== false;
      setText(`detail-${side}-pct`, fmtPct(reading));
      setText(`detail-${side}-status`, fmtSideStatus(reading));
      document.getElementById(`detail-${side}-status-wrap`).dataset.tone =
        !sideOnline ? 'off' : sideCharging ? 'good' : sidePct == null ? 'off' : sidePct <= 20 ? 'bad' : sidePct <= 45 ? 'warn' : 'good';
      const sideHistory = (dev.sideHistories && dev.sideHistories[side]) || [];
      const sideRate = drainRatePerHour(sideHistory);
      const sideHoursLeft = estimateHoursLeft(sideHistory, sidePct);
      const sideChargedAt = lastChargedAt(sideHistory);
      const sideRecent = !!(reading && reading.at && hasRecentReading({ lastReadingAt: reading.at }));
      let sideTimeLeft = 'Still learning';
      if (sideCharging) sideTimeLeft = 'Charging';
      else if (!sideOnline || !sideRecent) sideTimeLeft = '—';
      else if (sideHoursLeft != null) sideTimeLeft = `~${formatDuration(sideHoursLeft)}`;
      setText(`detail-${side}-left`, sideTimeLeft);
      setText(`detail-${side}-rate`, formatRate(sideRate));
      setText(`detail-${side}-charged`, sideCharging ? 'Now' : sideChargedAt ? timeAgo(sideChargedAt) : 'Not recently');
      setText(`detail-${side}-updated`, reading && reading.at ? timeAgo(reading.at) : '—');
      const threshold = typeof dev.alertThreshold === 'number' ? dev.alertThreshold : (currentSettings.notifyThreshold ?? 20);
      const lowAlert = currentSettings.notifyEnabled !== false && sidePct != null && sidePct <= threshold;
      const staleDays = typeof dev.staleAlertDays === 'number'
        ? dev.staleAlertDays
        : currentSettings.notifyStale ? (currentSettings.notifyStaleDays ?? STALE_DEFAULT_DAYS) : 0;
      const ageMs = reading && reading.at ? Date.now() - reading.at : Infinity;
      renderSideHistory(side);
      const voltageRow = document.getElementById(`detail-${side}-voltage-row`);
      voltageRow.hidden = !(reading && Number.isFinite(reading.voltageMv));
      setText(`detail-${side}-voltage`, fmtVoltage(reading));
    }
    // The split layout has no synthetic combined percentage: each side is shown
    // only from its own independently-read battery record.
  }
  const charging = split ? [leftReading, rightReading].some((r) => r && r.charging) : isCharging(dev);
  const offline = split ? dev.online === false : isOffline(dev);
  const rate = drainRatePerHour(displayHistory);
  const hoursLeft = estimateHoursLeft(displayHistory, pct);
  const charged = lastChargedAt(displayHistory);
  const voltage = split
    ? (leftReading && rightReading && Number.isFinite(leftReading.voltageMv) && Number.isFinite(rightReading.voltageMv)
      ? Math.round((leftReading.voltageMv + rightReading.voltageMv) / 2) : null)
    : (dev.lastReading && dev.lastReading.voltageMv);

  paintDeviceIcon(document.getElementById('detail-icon'), dev);
  setText('detail-name', dev.customName || dev.product || 'Device');
  setText('detail-maker', dev.manufacturer || '');
  setText('detail-pct', pct == null ? '—' : `${pct}%`);
  setText('detail-status', status.label);
  document.getElementById('detail-status-wrap').dataset.tone = status.tone;

  let left = 'Still learning';
  if (charging) left = 'Charging';
  else if (split
    ? offline || !hasRecentReading({ lastReadingAt: Math.max(leftReading && leftReading.at || 0, rightReading && rightReading.at || 0) })
    : offline || !hasRecentReading(dev)) left = '—';
  else if (hoursLeft != null) left = `~${formatDuration(hoursLeft)}`;
  setText('detail-left', left);
  setText('detail-rate', formatRate(rate));
  setText('detail-charged', charging ? 'Now' : charged ? timeAgo(charged) : 'Not recently');
  const updatedAt = split
    ? Math.max(leftReading && leftReading.at || 0, rightReading && rightReading.at || 0)
    : dev.lastReadingAt;
  setText('detail-updated', timeAgo(updatedAt));
  document.getElementById('detail-voltage-row').hidden = !voltage;
  if (voltage) setText('detail-voltage', `${(voltage / 1000).toFixed(2)} V`);
  // Earbuds report each earbud and the case; the card shows only the lower earbud.
  const parts = dev.lastReading && dev.lastReading.parts;
  for (const [id, key] of [['detail-left-bud', 'left'], ['detail-right-bud', 'right'], ['detail-case', 'case']]) {
    document.getElementById(`${id}-row`).hidden = !parts;
    if (parts) setText(id, parts[key] == null ? '—' : `${parts[key]}%`);
  }

  renderAlert(dev);
  renderStaleAlert(dev);
  offerReadReport(dev);
  offerWorksReport(dev);

  // Keep a reading the user is hovering rather than redrawing it out from under them.
  if (detail.hover === null && !detail.opening) renderChart();
}

// The device's own low battery level. Empty means it follows Settings.
function renderAlert(dev) {
  const custom = typeof dev.alertThreshold === 'number';
  const fallback = currentSettings.notifyThreshold ?? 20;
  document.querySelectorAll('#detail-alert-mode button').forEach((b) => {
    b.classList.toggle('active', b.dataset.value === (custom ? 'custom' : 'default'));
  });
  document.getElementById('detail-alert-stepper').hidden = !custom;
  const input = document.getElementById('detail-alert-value');
  if (custom && document.activeElement !== input) input.value = dev.alertThreshold;
  let hint = custom ? 'Alert at or below' : `Same as Settings (${fallback}%)`;
  if (currentSettings.notifyEnabled === false) hint = 'Low battery alerts are off in Settings';
  setText('detail-alert-hint', hint);
}

async function saveAlert(threshold) {
  const dev = state.saved[detail.id];
  if (!dev) return;
  dev.alertThreshold = threshold;
  renderAlert(dev);
  positionSegThumbs(sheet);
  await window.batteryHub.setDeviceAlert(dev.id, threshold);
}

// The old reading alert: a device follows Settings (null), uses its own days (1-14) or is off (0).
const STALE_DEFAULT_DAYS = 2;
function staleModeOf(dev) {
  if (dev.staleAlertDays === 0) return 'off';
  return typeof dev.staleAlertDays === 'number' ? 'custom' : 'default';
}
function renderStaleAlert(dev) {
  const mode = staleModeOf(dev);
  document.querySelectorAll('#detail-stale-mode button').forEach((b) => {
    b.classList.toggle('active', b.dataset.value === mode);
  });
  document.getElementById('detail-stale-stepper').hidden = mode !== 'custom';
  const input = document.getElementById('detail-stale-value');
  if (mode === 'custom' && document.activeElement !== input) input.value = dev.staleAlertDays;
  let hint;
  if (mode === 'custom') hint = 'Alert when the last reading is older than';
  else if (mode === 'off') hint = 'Off for this device';
  else if (currentSettings.notifyStale) {
    const days = currentSettings.notifyStaleDays ?? STALE_DEFAULT_DAYS;
    hint = `Same as Settings (${days} ${days === 1 ? 'day' : 'days'})`;
  }
  else hint = 'Off in Settings';
  setText('detail-stale-hint', hint);
}

async function saveStaleAlert(days) {
  const dev = state.saved[detail.id];
  if (!dev) return;
  dev.staleAlertDays = days;
  renderStaleAlert(dev);
  positionSegThumbs(sheet);
  await window.batteryHub.setDeviceStaleAlert(dev.id, days);
}

function openDetail(id) {
  clearTimeout(detail.closing);
  detail.id = id;
  detail.page = 'whole';
  scrim.hidden = false;
  sheet.hidden = false;
  sheet.classList.remove('closing');
  scrim.classList.remove('closing');
  // Drawing the chart is the slow part, so it waits until the panel has landed.
  clearTimeout(detail.opening);
  document.getElementById('detail-chart').replaceChildren();
  detail.opening = setTimeout(() => {
    detail.opening = null;
    if (detail.id !== null) renderChart();
  }, 260);
  renderDetail();
  positionSegThumbs(sheet);
  document.getElementById('detail-close').focus({ preventScroll: true });
}

function closeDetail() {
  if (detail.id === null) return;
  const card = state.cardEls.get(detail.id);
  detail.id = null;
  sheet.classList.add('closing');
  scrim.classList.add('closing');
  detail.closing = setTimeout(() => {
    sheet.hidden = true;
    scrim.hidden = true;
  }, 170);
  if (card) card.el.focus();
}

function updateDetail(id) {
  if (id === detail.id) renderDetail();
}

document.querySelectorAll('#detail-pages button').forEach((button) => {
  button.addEventListener('click', () => {
    detail.page = button.dataset.detailPage;
    renderDetail();
    positionSegThumbs(sheet);
    if (detail.page === 'whole') renderChart();
    else renderSideHistory(detail.page);
  });
});

document.getElementById('detail-close').addEventListener('click', closeDetail);
scrim.addEventListener('click', closeDetail);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDetail();
});

document.querySelectorAll('#detail-range button, #detail-left-range button, #detail-right-range button').forEach((button) => {
  button.addEventListener('click', () => {
    detail.range = button.dataset.value;
    document.querySelectorAll('#detail-range button, #detail-left-range button, #detail-right-range button')
      .forEach((b) => b.classList.toggle('active', b.dataset.value === detail.range));
    positionSegThumbs(sheet);
    hidePoint();
    renderChart();
    renderSideHistory('left');
    renderSideHistory('right');
  });
});

document.querySelectorAll('#detail-alert-mode button').forEach((button) => {
  button.addEventListener('click', () => {
    const dev = state.saved[detail.id];
    if (!dev) return;
    if (button.dataset.value === 'default') saveAlert(null);
    else if (typeof dev.alertThreshold !== 'number') saveAlert(currentSettings.notifyThreshold ?? 20);
  });
});

document.getElementById('detail-alert-value').addEventListener('change', (e) => {
  const input = e.target;
  let v = Math.round(Number(input.value) / 5) * 5;
  if (Number.isNaN(v)) v = currentSettings.notifyThreshold ?? 20;
  v = Math.max(5, Math.min(95, v));
  input.value = v;
  saveAlert(v);
});

document.querySelectorAll('#detail-stale-mode button').forEach((button) => {
  button.addEventListener('click', () => {
    const dev = state.saved[detail.id];
    if (!dev) return;
    const mode = button.dataset.value;
    if (mode === staleModeOf(dev)) return;
    if (mode === 'default') saveStaleAlert(null);
    else if (mode === 'off') saveStaleAlert(0);
    else saveStaleAlert(currentSettings.notifyStaleDays ?? STALE_DEFAULT_DAYS);
  });
});

document.getElementById('detail-stale-value').addEventListener('change', (e) => {
  const input = e.target;
  let v = Math.round(Number(input.value));
  if (Number.isNaN(v)) v = STALE_DEFAULT_DAYS;
  v = Math.max(1, Math.min(14, v));
  input.value = v;
  saveStaleAlert(v);
});

window.addEventListener('resize', () => { if (detail.id !== null) renderChart(); });
setInterval(() => { if (detail.id !== null) renderDetail(); }, 15000);
