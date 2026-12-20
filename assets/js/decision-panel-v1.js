/** On-demand owner preview presentation only. No provider, network, storage, or order APIs. */
const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const asText = (v, fallback = '') => typeof v === 'string' && v.trim() ? v.trim() : fallback;
const num = v => Number.isFinite(v);
const usd = v => num(v) ? '$' + nf.format(v) : 'Unavailable';
const arr = v => Array.isArray(v) ? v : [];
const date = v => /^\d{4}-\d{2}-\d{2}$/.test(asText(v)) ? v : '';
const symbol = v => /^(?:[A-Z][A-Z0-9.-]{0,12})$/.test(asText(v)) ? v : '';
const titles = Object.freeze({
  'toward-strike': 'Toward strike', 'away-from-strike': 'Away from strike',
  'no-native-strike-reference': 'No native reference', 'not-requested': 'No expiration selected',
  'native-dated-reference': 'Dated reference', 'native-strict-recovery-only': 'Strict-history recovery',
  'native-expiry': 'Dated reference', 'native-undated': 'Undated reference',
  'native-strict-recovery': 'Strict-history recovery', 'not-supplied': 'Not supplied',
  'research-only': 'Separate research receipt', 'live-quote': 'Live quote',
  'completed-close': 'Completed daily close',
  'unresolved': 'Unresolved', 'unavailable': 'Unavailable',
});
const tag = (v, fallback = 'Unavailable') => {
  const raw = asText(v);
  if (!raw) return fallback;
  if (Object.hasOwn(titles, raw)) return titles[raw];
  return raw[0].toUpperCase() + raw.slice(1).replaceAll('-', ' ');
};
function elt(doc, name, cls, text) {
  const e = doc.createElement(name);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function row(doc, label, value) {
  const e = elt(doc, 'div', 'dpdp-metric');
  e.append(elt(doc, 'dt', null, label), elt(doc, 'dd', null, value));
  return e;
}
function section(doc, title, kind) {
  const e = elt(doc, 'section', 'dpdp-card' + (kind ? ' dpdp-' + kind : ''));
  e.append(elt(doc, 'h4', 'dpdp-head', title)); 
  return e;
}
function details(doc, title) {
  const d = elt(doc, 'details', 'dpdp-more');
  d.append(elt(doc, 'summary', null, title));
  return d;
}
function messages(doc, parent, values) {
  const text = [...new Set(arr(values).map(v => asText(v?.detail ?? v)).filter(Boolean))];
  if (!text.length) return;
  const list = elt(doc, 'ul', 'dpdp-notes');
  for (const value of text) list.append(elt(doc, 'li', null, value));
  parent.append(list);
}
function basisLine(doc, parent, label, value) {
  if (!asText(value)) return;
  const line = elt(doc, 'p', 'dpdp-basis');
  line.append(elt(doc, 'strong', null, label + ' '), doc.createTextNode(value));
  parent.append(line);
}
function priceBand(lo, hi) {
  return num(lo) && num(hi) ? lo === hi ? usd(lo) : usd(lo) + ' – ' + usd(hi) : 'Unavailable';
}
// Preserve native slot positions, including missing references. Percentages are
// display-only distances from the explicit price basis of the enclosing card.
const strikeLabels = ['Conservative', 'Balanced', 'Aggressive'];
function distance(price, spot) {
  if (!num(price) || !num(spot) || spot <= 0) return '';
  const pct = (price / spot - 1) * 100;
  return (pct > 0 ? '+' : pct < 0 ? '−' : '') + nf.format(Math.abs(pct)) + '%';
}
function strikeRail(doc, side, slots, spot, title) {
  const rail = elt(doc, 'ul', 'dpdp-strike-rail dpdp-tone-' + side);
  rail.setAttribute('aria-label', title);
  for (const [i, label] of strikeLabels.entries()) {
    const r = slots[i];
    const item = elt(doc, 'li', 'dpdp-strike-slot');
    item.append(elt(doc, 'span', 'dpdp-strike-label', label),
      elt(doc, 'strong', 'dpdp-strike-price', num(r?.price) ? usd(r.price) : '—'));
    if (num(r?.price)) {
      const pct = distance(r.price, spot);
      if (pct) item.append(elt(doc, 'span', 'dpdp-distance', pct));
      const tier = asText(r.tier ?? r.label);
      if (tier) item.append(elt(doc, 'span', 'dpdp-strike-source', tier));
    } else item.append(elt(doc, 'span', 'dpdp-strike-source', 'Unavailable'));
    rail.append(item);
  }
  return rail;
}
function header(doc, title, chip = 'TAI V2') {
  const head = elt(doc, 'header', 'dpdp-header');
  head.append(elt(doc, 'h3', null, title), elt(doc, 'span', 'dpdp-pill', chip));
  return head;
}

function nativeReading(doc, snapshot, options) {
  const s = snapshot?.snapshot ?? snapshot;
  const native = section(doc, 'Dashboard-native market view', 'native');
  const symbolLabel = symbol(s?.ticker ?? options.ticker);
  const expiry = date(s?.inputs?.expiration ?? options.expiry ?? s?.horizon?.expirationDate);
  const useRecovery = !s?.canEvaluate && !!s?.strikeRecovery;
  const view = useRecovery ? { ...s, ...s.strikeRecovery, canEvaluate: true } : s;
  const dte = view?.inputs?.dte;
  const eligible = s?.matched === true && Number.isInteger(dte) && dte >= 1 && dte <= 90 && !!expiry && view?.canEvaluate === true;
  const nativeStrikes = eligible ? view.strikes : null;
  const basis = asText(s?.priceBasis, 'Unavailable');
  const market = elt(doc, 'dl', 'dpdp-metrics');
  market.append(row(doc, 'Reference price', usd(s?.spot)), row(doc, 'Price basis', basis),
    row(doc, 'Expected move', num(s?.quantitative?.expectedMove) ? '±' + usd(s.quantitative.expectedMove) : 'Unavailable'),
    row(doc, 'Expiration', expiry || 'Not selected'));
  native.append(market);
  if (num(options.capturedAt) && options.capturedAt >= 0 && options.capturedAt < 8640000000000000) {
    const captured = new Date(options.capturedAt).toISOString();
    basisLine(doc, native, 'Captured:', captured.slice(0, 10) + ' ' + captured.slice(11, 19) + ' UTC');
  }
  const rail = elt(doc, 'div', 'dpdp-paired');
  for (const [side, title] of [['put', 'Put references'], ['call', 'Call references']]) {
    const block = elt(doc, 'div', 'dpdp-strike-block dpdp-tone-' + side);
    block.append(elt(doc, 'h5', 'dpdp-side-head', useRecovery ? title.replace('references', 'recovery references') : title),
      strikeRail(doc, side, arr(nativeStrikes?.[side]), view?.spot, title));
    rail.append(block);
  }
  native.append(rail);
  if (s?.quote && typeof s.quote.asOf==='string') basisLine(doc,native,'Validated quote:',s.quote.asOf);
  if (asText(s?.reason)) native.append(elt(doc, 'p', 'dpdp-muted', s.reason));
  native.append(elt(doc, 'p', 'dpdp-muted', [symbolLabel,
    'Copied from the dashboard snapshot. These numbers are not evaluated by the completed-close technical context below.']
    .filter(Boolean).join(' · ')));
  return native;
}
export function showDecisionState(container, state, details = {}) {
  if (typeof details === 'string') details = { reason: details };
  const doc = container.ownerDocument;
  const panel = elt(doc, 'section', 'dpdp-shell');
  panel.setAttribute('aria-label', 'Decision Intelligence');
  panel.append(header(doc, 'Decision Intelligence'));
  const defaults = {
    loading: 'Preparing the selected ticker and expiration…',
    unavailable: 'Decision Intelligence has no eligible analysis for this selection.',
    withheld: 'Decision Intelligence has no eligible analysis for this selection.',
    error: 'Decision Intelligence could not render this selection.',
    idle: 'Open Decision Intelligence to review the current selection.',
  };
  const p = elt(doc, 'p', 'dpdp-state', asText(details.reason ?? details.message, defaults[state] || defaults.unavailable));
  p.setAttribute('role', 'status');
  panel.append(p);
  container.setAttribute('aria-busy', String(state === 'loading'));
  container.replaceChildren(panel);
}

export function showDecisionPanel(container, decision, options = {}) {
  const envelope = decision;
  decision = decision?.decision ?? decision;
  if (!decision?.quantitativeReading && !options.nativeSnapshot)
    return showDecisionState(container, 'unavailable', { reason: envelope?.reason ?? decision?.join?.reason ?? options.reason });
  // A withheld completed-close run must not conceal the dashboard's available native data.
  if (!decision?.quantitativeReading) {
    const doc = container.ownerDocument;
    const panel = elt(doc, 'section', 'dpdp-shell');
    panel.setAttribute('aria-label', 'Decision Intelligence');
    panel.append(header(doc, 'Decision Intelligence', 'TAI V2'),
      nativeReading(doc, options.nativeSnapshot, options));
    const unavailable = asText(envelope?.reason ?? options.reason, 'No eligible completed-close analysis for this selection.');
    const message = elt(doc, 'p', 'dpdp-state', 'Completed-close context unavailable. ' + unavailable);
    message.setAttribute('role', 'status');
    panel.append(message);
    container.setAttribute('aria-busy', 'false');
    container.replaceChildren(panel);
    return;
  }
  const doc = container.ownerDocument;
  const q = decision.quantitativeReading, t = decision.technicalReading;
  const meta = envelope?.meta ?? envelope?.context ?? decision.meta ?? envelope ?? {};
  const panel = elt(doc, 'section', 'dpdp-shell');
  panel.setAttribute('aria-label', 'Decision Intelligence');
  panel.append(header(doc, 'Decision Intelligence', 'TAI V2'));

  const note = elt(doc, 'p', 'dpdp-caption');
  const issue = date(decision.issue);
  const expiry = date(options.expiry ?? meta.expiry ?? decision.expiry ?? q.expectedMove?.expiry);
  note.textContent = [
    symbol(decision.ticker), issue && 'Analysis ' + issue,
    expiry ? 'Expires ' + expiry : 'No expiration selected'
  ].filter(Boolean).join(' · ');
  panel.append(note);
  if (options.nativeSnapshot) panel.append(nativeReading(doc, options.nativeSnapshot, options));
  panel.append(elt(doc, 'h4', 'dpdp-section-label', 'Completed-close analysis' + (issue ? ' · ' + issue : '')));
  if (options.feed === 'iex' || meta.feed === 'iex') panel.append(elt(doc, 'p', 'dpdp-banner', 'IEX single-exchange history: price and volume may differ from consolidated SIP. Relative volume, participation and anchored VWAP describe IEX observations only; predictive reliability is not established.'));
  if (!t) {
    const alert = elt(doc, 'p', 'dpdp-banner',
      'Technical context unavailable. ' + asText(decision.join?.reason, 'Native market references remain visible where available.'));
    alert.setAttribute('role', 'status');
    panel.append(alert);
  }

  const grid = elt(doc, 'div', 'dpdp-grid');
  const quant = section(doc, 'Quantitative reference', 'quant');
  const qm = elt(doc, 'dl', 'dpdp-metrics');
  qm.append(row(doc, 'Reference price', usd(q.spot)),
    row(doc, 'Expected move', num(q.expectedMove?.value) ? '±' + usd(q.expectedMove.value) : 'Unavailable'),
    row(doc, 'Reference range', priceBand(q.expectedMove?.lower, q.expectedMove?.upper)),
    row(doc, 'Volatility', num(q.volatility) ? nf.format(q.volatility * 100) + '%' : 'Unavailable'));
  quant.append(qm);
  basisLine(doc, quant, 'Price basis:', asText(q.priceBasis));
  basisLine(doc, quant, 'Data status:', asText(q.historyStatus));
  basisLine(doc, quant, 'Source:', asText(options.source ?? meta.source));
  if (q.expectedMove?.statement) quant.append(elt(doc, 'p', 'dpdp-muted', q.expectedMove.statement));
  if (q.reason) quant.append(elt(doc, 'p', 'dpdp-muted', q.reason));
  if (q.probabilities === 'research-only')
    quant.append(elt(doc, 'p', 'dpdp-muted', 'A separate research receipt does not turn native references into calibrated probabilities.'));
  else quant.append(elt(doc, 'p', 'dpdp-muted', 'No calibrated probability is shown for native levels or strikes.'));

  const tech = section(doc, 'Technical context', 'tech');
  if (t) {
    const tm = elt(doc, 'dl', 'dpdp-metrics');
    tm.append(row(doc, 'Market regime', tag(t.regime)), row(doc, 'Momentum', tag(t.momentum)),
      row(doc, 'Dominant direction', tag(t.dominantDirection)), row(doc, 'Participation', tag(t.participation)));
    tech.append(elt(doc, 'p', 'dpdp-scenario', tag(t.scenario, 'No decisive scenario')), tm);
    const horizon = [['Short','short'],['Intermediate','intermediate'],['Long','long'],['Weekly','weekly']]
      .flatMap(([label,key]) => asText(t.horizons?.[key]) ? [label + ' ' + tag(t.horizons[key]).toLowerCase()] : []);
    if (horizon.length) tech.append(elt(doc, 'p', 'dpdp-basis', horizon.join(' · ')));
    if (t.confirmation) {
      const more = details(doc, 'Confirming evidence');
      messages(doc, more, [...arr(t.evidence), t.confirmation]);
      tech.append(more);
    } else messages(doc, tech, t.evidence);
  } else {
    tech.append(elt(doc, 'p', 'dpdp-muted', 'No comparable technical conclusion for this selection. Missing context never changes a number.'));
  }
  grid.append(quant, tech);
  panel.append(grid);

  const optionsGrid = elt(doc, 'div', 'dpdp-grid');
  for (const [side, title] of [['put', 'Cash-secured puts'], ['call', 'Covered calls']]) {
    const context = decision.optionContext?.[side];
    const role = section(doc, title, side);
    if (!context) {
      role.append(elt(doc, 'p', 'dpdp-muted', 'No native strike references shown.'));
    } else {
      const relation = context.relation;
      role.append(elt(doc, 'p', 'dpdp-scenario', tag(relation)));
      const references = arr(context.references).filter(r => num(r?.price));
      const slots = strikeLabels.map((_, i) => references.find(r => r.row === i));
      role.append(strikeRail(doc, side, slots, q.spot, title + ' completed-close strike references'));
      messages(doc, role, [context.explanation, context.adverseMove]);
      if (references.some(r => arr(r.interveningNativeZones).length)) {
        const more = details(doc, 'Intervening native levels');
        messages(doc, more, references.flatMap(r => arr(r.interveningNativeZones).map(z =>
          usd(r.price) + ' reference: ' + asText(z.tier, 'Native tier') + ' ' + priceBand(z.low, z.high))));
        role.append(more);
      }
    }
    optionsGrid.append(role);
  }
  panel.append(optionsGrid);
  const structure = section(doc, 'Structural levels · completed close', 'structure');
  const levels = elt(doc, 'div', 'dpdp-paired');
  for (const [side, title] of [['support','Support'], ['resistance','Resistance']]) {
    const zones = arr(decision.structuralAttention?.[side]).filter(z => num(z?.low) && num(z?.high));
    const block = elt(doc, 'div', 'dpdp-level-block dpdp-tone-' + (side === 'support' ? 'put' : 'call'));
    block.append(elt(doc, 'h5', 'dpdp-side-head', title));
    if (!zones.length) block.append(elt(doc, 'p', 'dpdp-muted', 'Unavailable'));
    for (const z of zones) {
      const box = elt(doc, 'div', 'dpdp-zone');
      box.append(elt(doc, 'span', 'dpdp-zone-label', asText(z.tier, 'Native tier')),
        elt(doc, 'strong', 'dpdp-zone-price', priceBand(z.low, z.high)));
      const pct = distance(side === 'support' ? z.high : z.low, q.spot);
      if (pct) box.append(elt(doc, 'span', 'dpdp-distance', pct));
      const invalidate = z.invalidation;
      const extra = details(doc, z.nativeEvidence ? tag(z.nativeEvidence) + ' evidence' : 'Level context');
      messages(doc, extra, [...arr(z.attention),
        invalidate && num(invalidate.price) ? 'Reassess on a completed close ' + asText(invalidate.reviewOnCompletedClose, 'beyond') + ' ' + usd(invalidate.price) + '.' : null,
      ]);
      if (extra.childNodes.length > 1) box.append(extra);
      else if (z.nativeEvidence) box.append(elt(doc, 'span', 'dpdp-strike-source', tag(z.nativeEvidence) + ' evidence'));
      block.append(box);
    }
    levels.append(block);
  }
  structure.append(levels, elt(doc, 'p', 'dpdp-muted', 'Evidence describes how a level formed or held. It is not a probability that the level will hold again.'));
  panel.append(structure);
  const context = section(doc, 'Conflicts & uncertainty', 'uncertainty');
  const conflicts = arr(decision.conflicts);
  if (conflicts.length) messages(doc, context, conflicts);
  else context.append(elt(doc, 'p', 'dpdp-muted', t ? 'No conflict was reported by the admitted analysis.' : 'Conflicts cannot be evaluated without matching technical context.'));
  const invalidation = [...new Set([...arr(decision.invalidation), t?.invalidation].filter(Boolean))];
  if (invalidation.length) {
    const more = details(doc, 'When to reassess');
    messages(doc, more, invalidation); context.append(more);
  }
  if (arr(decision.uncertainty).length) {
    const more = details(doc, 'Data and interpretation limits');
    messages(doc, more, decision.uncertainty); context.append(more);
  }
  panel.append(context);
  panel.append(elt(doc, 'p', 'dpdp-foot',
    'Completed-close interpretation. Native prices and probabilities are unchanged. Not a trade recommendation or an assignment estimate.'));
  container.setAttribute('aria-busy', 'false');
  container.replaceChildren(panel);
}
