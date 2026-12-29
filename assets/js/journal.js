
const firebaseConfig = {
  apiKey: "AIzaSyAWlduw6lYvfuOpoQio1J-cBX7QnJ9S4Kk",
  authDomain: "tracker-807d7.firebaseapp.com",
  databaseURL: "https://tracker-807d7-default-rtdb.firebaseio.com",
  projectId: "tracker-807d7",
  storageBucket: "tracker-807d7.firebasestorage.app",
  messagingSenderId: "565288743974",
  appId: "1:565288743974:web:5561280ad793f10bda22e7"
};
if(location.origin!=='https://dewey999.github.io')throw Error('Open the approved HTTPS GitHub Pages site.');
const dpProductionApi='https://us-central1-tracker-807d7.cloudfunctions.net/dpCapitalV1Api';
firebase.initializeApp(firebaseConfig);
const auth=firebase.auth();
let authorized=false;
const db=firebase.database();db.goOffline();
const ownerUid = "rDKLG3YGY5Mc6DfWwGnifsi9uQm2";
let activeUid = null;
let dataRef = null;
function storagePath(uid) { return uid === ownerUid ? "optionsTracker" : "users/" + uid + "/optionsTracker"; }
function userKey(key) { if (!activeUid) throw new Error("No signed-in account"); return key + ":" + activeUid; }
function restoreUserSetting(key) {
  try {
    let value = localStorage.getItem(userKey(key));
    if (value === null && activeUid === ownerUid) {
      value = localStorage.getItem(key);
      if (value !== null) { localStorage.setItem(userKey(key), value); localStorage.removeItem(key); }
    }
    return value;
  } catch(e) { return null; }
}

const ACCOUNT_KEY = "optionsTrackerAccount";

let accounts = {};
let dpJournalSnapshotKey = null;
let dpCloudRenderPending = false;
// Keep synchronized data in memory, but do not calculate or paint a hidden journal.
function dpFlushJournalRender(){
  if (!authorized || auth.currentUser?.uid !== activeUid || !dpCloudRenderPending || document.hidden || document.querySelector('.container>.shell')?.hidden !== false) return false;
  dpCloudRenderPending = false;
  render();
  return true;
}
let manualYears = new Set();
let currentAccount = "Main";

/* ---------- helpers ---------- */

function pad2(n) { return String(n).padStart(2, "0"); }

function ymd(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function todayStr() { return ymd(new Date()); }
function thisMonthStr() { return todayStr().slice(0, 7); }

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function loadSavedAccount() {
  return restoreUserSetting(ACCOUNT_KEY);
}
function saveAccountChoice(name) {
  try { localStorage.setItem(userKey(ACCOUNT_KEY), name); } catch (e) { /* ignore */ }
}

function toArray(v) {
  if (!v) return [];
  if (Array.isArray(v)) return v.filter(x => x != null);
  return Object.values(v).filter(x => x != null);
}
function normalizeAccount(a) {
  a = a || {};
  return { ...a, trades: toArray(a.trades), interest: toArray(a.interest), openJournal: toArray(a.openJournal) };
}

function setStatus(text, online = false) {
  const el = document.getElementById("status");
  document.getElementById("dpSyncText").textContent = text;
  el.classList.toggle("online", Boolean(online));
}

/* ---------- cloud sync ---------- */

let dpNonJournalSnapshotKey=null;
let dpNotesByAccount = Object.create(null);
function loadFromCloud(snapshot) {
  if (window.dpStartup.failed || !authorized || !activeUid || auth.currentUser?.uid !== activeUid) return;
  const data = snapshot.val() || {};
  // Keep note-only updates out of P&L calculations and live quote handlers.
  const journalAccounts = Object.create(null);
  dpNotesByAccount = Object.create(null);
  for (const [name, account] of Object.entries(data.accounts || {})) {
    const {notes, ...journal} = account || {};
    dpNotesByAccount[name] = notes || {};
    journalAccounts[name] = journal;
  }
  const journalKey = JSON.stringify([journalAccounts, data.manualYears || []]);
  const journalChanged = dpJournalSnapshotKey !== journalKey;
  const nonJournalKey=JSON.stringify([data.watchlist||[],data.preferences||{},data.currentAccount||null]);
  const nonJournalChanged=dpNonJournalSnapshotKey!==nonJournalKey;
  dpNonJournalSnapshotKey=nonJournalKey;
  if(!journalChanged&&!nonJournalChanged&&document.body.classList.contains('dashboard-ready')){window.dpNotesRefresh?.();return;}
  if (journalChanged) {
    dpJournalSnapshotKey = journalKey;
    accounts = {};
    Object.keys(data.accounts || {}).forEach(name => {
      accounts[name] = normalizeAccount(journalAccounts[name]);
    });
    manualYears = new Set(toArray(data.manualYears).map(String));
  }
  watchlist = data.watchlist?.empty ? [] : toArray(data.watchlist).map(String);
  prefs=data.preferences||{}; window.DPPriceChart?.setType?.(prefs.priceChartType); window.dpApplyOverviewPrefs?.(); applyPrefs();

  if (Object.keys(accounts).length === 0) accounts["Main"] = normalizeAccount();
  if (!accounts[currentAccount]) {
    currentAccount = accounts[data.currentAccount] ? data.currentAccount : Object.keys(accounts)[0];
  }
  window.dpNotesRefresh?.();
  syncWatchlistStream();
  if (journalChanged || !document.body.classList.contains("dashboard-ready")) {
    dpCloudRenderPending = true;
  }
  if (!dpFlushJournalRender()) renderWatchlist();
  setStatus("Synced", true);
  window.dpStartup.done();
  revealDashboard();
}

function mutateAccount(name, fn, applyLocally = true) {
  setStatus("Saving...");
  return dataRef.child("accounts").child(name).transaction(cur => {
    const acct = normalizeAccount(cur);
    acct.created = (cur && cur.created) || Date.now();
    if (fn(acct) === false) return undefined;
    return acct;
  }, undefined, applyLocally).then(result => {
    setStatus("Synced", true);
    return result.committed === true;
  }).catch(err => {
    setStatus("Error saving");
    console.error(err);
    return false;
  });
}

function mutateYears(fn) {
  return dataRef.child("manualYears").transaction(cur => {
    const set = new Set(toArray(cur).map(String));
    fn(set);
    return Array.from(set);
  }).catch(err => {
    setStatus("Error saving");
    console.error(err);
  });
}

/* ---------- data access ---------- */

function getTrades() { return accounts[currentAccount]?.trades || []; }
function getOpenJournal() { return accounts[currentAccount]?.openJournal || []; }
function getInterest() { return accounts[currentAccount]?.interest || []; }

function getSelectedYear() {
  return document.getElementById("yearSelect")?.value || new Date().getFullYear().toString();
}

function isAllYears() {
  return getSelectedYear() === "all";
}

function getTradesForYear() {
  if (isAllYears()) return getTrades();
  const year = getSelectedYear();
  return getTrades().filter(t => t.date && t.date.startsWith(year));
}

function getInterestForYear() {
  if (isAllYears()) return getInterest();
  const year = getSelectedYear();
  return getInterest().filter(i => i.month && i.month.startsWith(year));
}

/* ---------- years ---------- */

function updateYearSelect() {
  const current = new Date().getFullYear();
  const years = new Set([current.toString()]);

  getTrades().forEach(t => { if (t.date) years.add(t.date.slice(0, 4)); });
  getInterest().forEach(i => { if (i.month) years.add(i.month.slice(0, 4)); });
  manualYears.forEach(y => years.add(y));

  const sel = document.getElementById("yearSelect");
  if (sel && sel.value && sel.value !== "all") years.add(sel.value);

  const yearList = Array.from(years).map(Number).filter(y => !isNaN(y));
  const sorted = yearList.sort((a, b) => a - b);

  if (!sel) return;
  const selected = sel.value || current.toString();
  const options = [
    `<option value="all" ${selected === "all" ? "selected" : ""}>Total (All Years)</option>`,
    ...sorted.map(y => `<option value="${y}" ${y.toString() === selected ? "selected" : ""}>${y}</option>`)
  ];
  const markup = options.join("");
  if (sel._lastMarkup !== markup) { sel.innerHTML = markup; sel._lastMarkup = markup; }
  if (!sel.value) sel.value = current.toString();
}

async function deleteYear() {
  const sel = document.getElementById("yearSelect");
  const year = sel.value;
  if (!year || year === "all") {
    toast("Select a specific year to delete");
    return;
  }
  const current = new Date().getFullYear().toString();
  if (year === current) {
    toast("You can't delete the current year");
    return;
  }

  const hasTrades = getTrades().some(t => t.date && t.date.startsWith(year));
  const hasInterest = getInterest().some(i => i.month && i.month.startsWith(year));
  if (hasTrades || hasInterest) {
    toast(`${year} has trades or interest in this account, so it stays in the list. Delete those entries first if you want the year gone.`);
    return;
  }
  if (!await dpDialog(`Remove ${year} from the year list?`)) return;

  manualYears.delete(year);
  mutateYears(s => s.delete(year));
  sel.value = current;
  render();
}

async function addYear() {
  const input = await dpPrompt("Enter the year to add (e.g. 2025 or 2028):");
  if (!input) return;
  const year = parseInt(input.trim(), 10);
  if (isNaN(year) || year < 2000 || year > 2100) {
    toast("Please enter a valid year");
    return;
  }
  const y = year.toString();
  manualYears.add(y);
  mutateYears(s => s.add(y));
  updateYearSelect();
  document.getElementById("yearSelect").value = y;
  render();
}

/* ---------- calculations ---------- */

function getClosePremium(t) {
  const prem = Number(t.premium) || 0;
  const cp = t.closePremium != null && t.closePremium !== "" ? Number(t.closePremium) : 0;
  if (!isNaN(cp) && cp !== 0) return cp;
  const pct = t.closePct != null && t.closePct !== "" ? Number(t.closePct) : null;
  if (pct !== null && !isNaN(pct)) return prem * (1 - pct / 100);
  return 0;
}

function calculatePnL(t) {
  if (t.type === "Stock") return Number(t.stockPnL) || 0;
  const prem = Number(t.premium) || 0;
  return (prem - getClosePremium(t)) * 100 * (Number(t.contracts) || 1);
}

function getClosePct(t) {
  if (t.type === "Stock") return 0;
  const prem = Number(t.premium) || 0;
  return prem > 0 ? ((prem - getClosePremium(t)) / prem) * 100 : 0;
}

/* ---------- accounts ---------- */

function updateAccountSelect() {
  const sel = document.getElementById("accountSelect");
  const markup = Object.keys(accounts).map(a =>
    `<option value="${esc(a)}" ${a === currentAccount ? "selected" : ""}>${esc(a)}</option>`
  ).join("");
  if (sel._lastMarkup !== markup) { sel.innerHTML = markup; sel._lastMarkup = markup; }
  sel.value = currentAccount;
}

function switchAccount() {
  const previousAccount = currentAccount;
  currentAccount = document.getElementById("accountSelect").value;
  saveAccountChoice(currentAccount);
  if (currentAccount !== previousAccount) document.dispatchEvent(new Event("dpJournalPortfolioChanged"));
  render();
  syncWatchlistStream();
}

async function addAccount() {
  const name = await dpPrompt("New account name:");
  if (!name || !name.trim()) return;
  const clean = name.trim();
  if (/[.$#\[\]\/]/.test(clean)) {
    return toast("Account names can't contain . $ # [ ] or /");
  }
  if (accounts[clean]) return toast("Account already exists");
  accounts[clean] = normalizeAccount();
  currentAccount = clean;
  saveAccountChoice(clean);
  mutateAccount(clean, () => {});
  render();
}

let renamePending = false;
async function renameAccount() {
  if (renamePending) return;
  const oldName = currentAccount;
  const name = await dpPrompt("Rename account:", oldName);
  if (name === null) return;
  const clean = name.trim();
  if (!clean || clean === oldName) return;
  if (/[.$#\[\]\/\x00-\x1f\x7f]/.test(clean) || new TextEncoder().encode(clean).length > 768 || ['__proto__','constructor','prototype'].includes(clean)) {
    return toast("Invalid account name. Choose a different name.");
  }
  if (Object.prototype.hasOwnProperty.call(accounts, clean)) return toast("Account already exists");
  renamePending = true;
  setStatus("Renaming...");
  try {
    const result = await dataRef.transaction(data => {
      if (!data || !data.accounts || !Object.prototype.hasOwnProperty.call(data.accounts, oldName) || Object.prototype.hasOwnProperty.call(data.accounts, clean)) return;
      data.accounts[clean] = data.accounts[oldName];
      delete data.accounts[oldName];
      if (data.currentAccount === oldName) data.currentAccount = clean;
      return data;
    }, undefined, false);
    if (!result.committed) {
      toast("Rename not saved. The original account may not be synced or the new name may already exist.");
      setStatus("Rename not saved");
      return;
    }
    currentAccount = clean;
    saveAccountChoice(clean);
    loadFromCloud(result.snapshot);
  } catch (err) {
    setStatus("Error renaming");
    toast("Unable to rename account. Please check your connection and permissions.");
    console.error(err);
  } finally { renamePending = false; }
}

async function deleteAccount() {
  if (renamePending || !authorized) return;
  const name = currentAccount;
  if (Object.keys(accounts).length <= 1) return toast("You must keep at least one account.");
  const acct = accounts[name];
  if (!acct) return;
  const answer = await dpPrompt(`Permanently delete "${name}"? This removes all its journal records across all years, including ${acct.trades.length} trades, ${acct.openJournal.length} open position records and ${acct.interest.length} interest records, and any notes. This cannot be undone. Type the exact account name to confirm:`);
  if (answer === null) return;
  if (answer !== name) return toast("Account name did not match. Nothing was deleted.");
  renamePending = true;
  setStatus("Deleting account...");
  try {
    const result = await dataRef.transaction(data => {
      if (!data || !data.accounts || !Object.prototype.hasOwnProperty.call(data.accounts, name)) return;
      const remaining = Object.keys(data.accounts).filter(key => key !== name);
      if (!remaining.length) return;
      delete data.accounts[name];
      if (data.currentAccount === name) data.currentAccount = remaining[0];
      return data;
    }, undefined, false);
    if (!result.committed) {
      setStatus("Deletion not saved");
      return toast("Account was not deleted. It may already be missing or be the last remaining account.");
    }
    const data = result.snapshot.val();
    if (currentAccount === name || !Object.prototype.hasOwnProperty.call(data.accounts, currentAccount)) currentAccount = Object.keys(data.accounts)[0];
    saveAccountChoice(currentAccount);
    loadFromCloud(result.snapshot);
  } catch (err) {
    setStatus("Error deleting account");
    toast("Unable to delete account. Please check your connection and permissions.");
    console.error(err);
  } finally { renamePending = false; }
}

/* ---------- theme ---------- */

const dpSystemTheme=window.matchMedia('(prefers-color-scheme: dark)');
function normalizeAppearance(mode){return ['light','dark','system'].includes(mode)?mode:'light';}
function applyMode(mode){
  const preference=normalizeAppearance(mode);
  const actual=authorized&&(preference==='dark'||(preference==='system'&&dpSystemTheme.matches))?'dark':'light';
  const root=document.documentElement;
  const changed=root.dataset.mode!==actual;
  if(changed)root.dataset.mode=actual;
  document.querySelectorAll('#appearanceMenu [data-appearance]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.appearance===preference)));

  if(changed&&authorized){
    if(Object.keys(accounts).length)updateCharts();
    document.dispatchEvent(new Event('dpAppearanceChanged'));
  }
}
function dpChooseAppearance(mode){
  if(!authorized)return;
  const preference=normalizeAppearance(mode);
  applyMode(preference);savePref('mode',preference);
  document.getElementById('profileMenu').open=false;
  document.querySelector('#profileMenu>summary').focus();
}
document.getElementById('appearanceMenu').addEventListener('click',event=>{
  const button=event.target.closest('button[data-appearance]');
  if(button)dpChooseAppearance(button.dataset.appearance);
});
function dpOnDeviceAppearance(){if(authorized&&normalizeAppearance(prefs.mode)==='system')applyMode('system');}
if(dpSystemTheme.addEventListener)dpSystemTheme.addEventListener('change',dpOnDeviceAppearance);
else if(dpSystemTheme.addListener)dpSystemTheme.addListener(dpOnDeviceAppearance);
let watchPreferenceInitialized=false;
let prefs={}; function savePref(key,value){prefs[key]=value;if(authorized&&dataRef) dataRef.child('preferences').child(key).set(value).catch(()=>toast('Unable to sync preference'));}
const dpWatchDesktop=window.matchMedia('(min-width: 701px)');
function applyWatchPosition(){
 const side=document.getElementById('v908MarketWatch'),grid=side?.parentElement;
 const content=grid?.querySelector('.v909-research-content');
 const right=dpWatchDesktop.matches;
 let moved=false;
 if(side&&content){
   const focused=side.contains(document.activeElement)?document.activeElement:null;
   if(right&&side.nextElementSibling===content){grid.insertBefore(side,content.nextElementSibling);moved=true;}
   if(!right&&content.nextElementSibling===side){grid.insertBefore(side,content);moved=true;}
   if(moved&&focused)focused.focus({preventScroll:true});
 }
 const divider=document.querySelector('#dpResearchWatchToggle svg path');
 if(divider)divider.setAttribute('d',right?'M15 4v16':'M9 4v16');
 if(moved)document.dispatchEvent(new Event('dpWatchPositionChanged'));
}
if(dpWatchDesktop.addEventListener)dpWatchDesktop.addEventListener('change',applyWatchPosition);
else if(dpWatchDesktop.addListener)dpWatchDesktop.addListener(applyWatchPosition);

/* ---------- formatting ---------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const integerFormatter = new Intl.NumberFormat();
function fmtMoney(v, signed = false) {
  const r = Math.round(v);
  const s = integerFormatter.format(Math.abs(r));
  return (r < 0 ? "-" : (signed && r > 0 ? "+" : "")) + "$" + s;
}

const priceFormatter = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function fmtPrice(v) {
  if (typeof v !== "number" || !isFinite(v)) return "--";
  return "$" + priceFormatter.format(v);
}

function fmtAxis(v) {
  const a = Math.abs(v);
  const s = a >= 1000
    ? (a / 1000).toFixed(a % 1000 === 0 ? 0 : 1).replace(/\.0$/, "") + "k"
    : String(Math.round(a));
  return (v < 0 ? "-" : "") + "$" + s;
}

function fmtDate(s, withYear) {
  const parts = String(s).split("-");
  if (parts.length < 3) return String(s);
  return `${MONTHS[+parts[1] - 1]} ${+parts[2]}${withYear ? ", " + parts[0] : ""}`;
}

/* ---------- chart helpers ---------- */

const CHART_H = 180;
// Use the same font family as the chart card, not a separate chart-only family.
function chartFont(ctx, size = 11.5) {
  return `400 ${size}px ${getComputedStyle(ctx.canvas).fontFamily}`;
}

let dpChartColorKey = '', dpChartColorCache = null;
function chartColors() {
  const key = document.documentElement.dataset.mode + '|' + document.documentElement.dataset.theme;
  if (dpChartColorCache && dpChartColorKey === key) return dpChartColorCache;
  const style = getComputedStyle(document.documentElement);
  const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
  dpChartColorKey = key;
  return dpChartColorCache = {
    text: read("--muted", "#9aa0b0"),
    strong: read("--text", "#f3f4f7"),
    faint: read("--faint", "#6a7082"),
    grid: read("--border", "#232733"),
    card: read("--card", "#111319"),
    green: read("--green", "#22c55e"),
    red: read("--red", "#ef4444")
  };
}

function hexToRgba(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function setupCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  // Draw in actual displayed CSS pixels. The 180px analytics canvas used to
  // compress a fixed 220px bitmap vertically, distorting every glyph.
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || canvas.clientWidth || 600;
  const h = rect.height || canvas.clientHeight || CHART_H;
  const pw = Math.max(1, Math.round(w * dpr));
  const ph = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(pw / w, 0, 0, ph / h, 0, 0);
  return { ctx, w, h };
}

function niceScale(min, max, n = 4) {
  min = Math.min(min, 0);
  max = Math.max(max, 0);
  if (max === min) max = min + 1;
  const rough = (max - min) / n;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const f = rough / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi, ticks };
}

function drawEmpty(ctx, w, h, c, text) {
  ctx.fillStyle = c.text;
  ctx.font = chartFont(ctx, 12);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > Math.max(1, w - 24)) {
      lines.push(line); line = word;
    } else { line = next; }
  }
  if (line) lines.push(line);
  lines.forEach((value, i) => ctx.fillText(value, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 17));
}

function placeTip(tipId, x, y, w, html) {
  const tip = document.getElementById(tipId);
  if (!tip) return;
  if (html == null || document.documentElement.dataset.privacy === 'on') { tip.className = 'tip'; tip.replaceChildren(); return; }
  tip.innerHTML = html;
  tip.className = 'tip show';
  const width = tip.offsetWidth, height = tip.offsetHeight;
  const parentHeight = tip.parentElement.clientHeight;
  const left = Math.max(4, Math.min(w - width - 4, x - width / 2));
  const top = Math.max(4, Math.min(parentHeight - height - 4, y - height - 12 >= 4 ? y - height - 12 : y + 12));
  tip.style.left = left + 'px'; tip.style.top = top + 'px';
}
function dpChartCrosshair(ctx, x, y, L, R, T, B, w, h, c, color, marker=true) {
  ctx.save(); ctx.beginPath(); ctx.rect(L,T,w-L-R,h-T-B); ctx.clip();
  ctx.beginPath(); ctx.setLineDash([4,4]); ctx.lineWidth=1;
  ctx.strokeStyle=hexToRgba(c.strong,0.42);
  ctx.moveTo(x,T);ctx.lineTo(x,h-B);ctx.moveTo(L,y);ctx.lineTo(w-R,y);ctx.stroke();
  ctx.restore();
  if(marker){ctx.save();ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle=c.card;ctx.stroke();ctx.restore();}
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------- cumulative chart ---------- */

let cumPts = [];
let cumModelSource=null, cumModel=null;
let cumHover = -1;

function updateCumulativeChart(datedTrades = getTradesForYear().filter(t => t.date)) {
  const canvas = document.getElementById("pnlChart");
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
  const c = chartColors();
  ctx.clearRect(0, 0, w, h);
  cumPts = [];
  const pulse = document.getElementById("dpCumPulse");
  if (pulse) pulse.hidden = true;

  const sub = document.getElementById("cumSub");
  if(cumModelSource!==datedTrades){
    cumModelSource=datedTrades;
    const trades=datedTrades.slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)));
    let total=0,min=0,max=0;const points=[{val:0,start:true}];
    for(const t of trades){const pnl=calculatePnL(t);total+=pnl;min=Math.min(min,total);max=Math.max(max,total);points.push({val:total,pnl,date:t.date,ticker:t.ticker});}
    cumModel={trades,points,total,min,max,scale:niceScale(min,max)};
  }
  const {trades,points:pts,total:cumulative,min,max,scale:sc}=cumModel;

  if (!trades.length) {
    if (sub) sub.textContent = "";
    drawEmpty(ctx, w, h, c, "No trades yet. Add one to start the chart.");
    placeTip("cumTip", 0, 0, w, null);
    return;
  }
  if (sub) sub.textContent = `${trades.length} ${trades.length === 1 ? "trade" : "trades"}`;

  const L = 56, R = 18, T = 14, B = 28;

  const yOf = v => T + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (h - T - B);
  const count = pts.length;
  pts.forEach((p, i) => {
    p.x = L + (i / (count - 1)) * (w - L - R);
    p.y = yOf(p.val);
  });
  cumPts = pts;

  ctx.font = chartFont(ctx);
  ctx.textBaseline = "middle";
  sc.ticks.forEach(tick => {
    const yy = yOf(tick);
    ctx.beginPath();
    ctx.setLineDash(tick === 0 ? [4, 4] : []);
    ctx.strokeStyle = tick === 0 ? hexToRgba(c.faint, 0.9) : hexToRgba(c.grid, 0.9);
    ctx.lineWidth = 1;
    ctx.moveTo(L, yy);
    ctx.lineTo(w - R, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = c.text;
    ctx.textAlign = "right";
    ctx.fillText(fmtAxis(tick), L - 10, yy);
  });

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = c.text;
  ctx.textAlign = "left";
  ctx.fillText(fmtDate(trades[0].date, isAllYears()), L, h - 8);
  ctx.textAlign = "right";
  ctx.fillText(fmtDate(trades[trades.length - 1].date, isAllYears()), w - R, h - 8);

  const up = cumulative >= 0;
  const col = up ? c.green : c.red;
  const zeroY = yOf(0);
  const extY = up ? yOf(max) : yOf(min);

  const grad = ctx.createLinearGradient(0, extY, 0, zeroY);
  grad.addColorStop(0, hexToRgba(col, 0.32));
  grad.addColorStop(1, hexToRgba(col, 0));
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.lineTo(pts[count - 1].x, zeroY);
  ctx.lineTo(pts[0].x, zeroY);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();

  const hi = cumHover >= 0 && cumHover < count ? cumHover : -1;
  if (hi >= 0) {
    dpChartCrosshair(ctx, pts[hi].x, pts[hi].y, L, R, T, B, w, h, c, col, false);
  }
  const last = pts[count - 1];
  if (pulse && cumulative > 0) {
    pulse.style.left = `${last.x / w * 100}%`;
    pulse.style.top = `${last.y / h * 100}%`;
    pulse.style.color = col;
    pulse.hidden = false;
  }
  if (hi >= 0 && hi !== count - 1 && cumulative > 0) {
    ctx.beginPath(); ctx.arc(last.x, last.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = c.card; ctx.stroke();
  }
  const mk = pts[hi >= 0 ? hi : count - 1];
  ctx.beginPath();
  ctx.arc(mk.x, mk.y, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = c.card;
  ctx.stroke();

  if (hi >= 0) {
    const p = pts[hi];
    const html = p.start
      ? `<div class="d">Start</div><b>$0</b>`
      : `<div class="d">${esc(fmtDate(p.date, true))} · ${esc(p.ticker)}</div>` +
        `<div>Trade <b class="${p.pnl >= 0 ? "positive" : "negative"}">${fmtMoney(p.pnl, true)}</b></div>` +
        `<div>Total <b>${fmtMoney(p.val)}</b></div>`;
    placeTip("cumTip", p.x, p.y, w, html);
  } else {
    placeTip("cumTip", 0, 0, w, null);
  }
}

/* ---------- monthly chart ---------- */

let monBars = [];
let monModelSource=null, monModel=null;
let monHover = -1;
let monGeom = { L: 46, R: 10, slot: 1, n: 0 };

function monthKeysFor(trades) {
  const keys = [];
  if (!isAllYears()) {
    const y = getSelectedYear();
    for (let m = 1; m <= 12; m++) keys.push(`${y}-${pad2(m)}`);
    return keys;
  }
  let first, last;
  for (const trade of trades) {
    if (!trade.date) continue;
    const month = trade.date.slice(0, 7);
    if (first === undefined || month < first) first = month;
    if (last === undefined || month > last) last = month;
  }
  if (first === undefined) return keys;
  let [y, m] = first.split("-").map(Number);
  const [ey, em] = last.split("-").map(Number);
  while (y < ey || (y === ey && m <= em)) {
    keys.push(`${y}-${pad2(m)}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return keys.slice(-24);
}

function updateMonthlyChart(datedTrades = getTradesForYear().filter(t => t.date)) {
  const canvas = document.getElementById("monthChart");
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
  const c = chartColors();
  ctx.clearRect(0, 0, w, h);
  monBars = [];

  const sub = document.getElementById("monSub");
  const trades = datedTrades;
  if (!trades.length) {
    if (sub) sub.textContent = "";
    drawEmpty(ctx, w, h, c, "No trades yet");
    placeTip("monTip", 0, 0, w, null);
    return;
  }

  if(monModelSource!==trades){
  const keys = monthKeysFor(trades);
  const totals = {};
  trades.forEach(t => {
    const k = t.date.slice(0, 7);
    const o = totals[k] || (totals[k] = { sum: 0, count: 0 });
    o.sum += calculatePnL(t);
    o.count++;
  });
  const vals = keys.map(k => (totals[k] ? totals[k].sum : 0));
    monModelSource=trades;monModel={keys,totals,vals};
  }
  const {keys,totals,vals}=monModel;
  const n = keys.length;

  let bestI = -1;
  vals.forEach((v, i) => { if (v > 0 && (bestI < 0 || v > vals[bestI])) bestI = i; });
  if (sub) {
    sub.textContent = bestI >= 0
      ? `Best: ${MONTHS[+keys[bestI].slice(5) - 1]} ${fmtMoney(vals[bestI], true)}`
      : "";
  }

  const L = 48, R = 10, T = 14, B = 30;
  const sc = niceScale(Math.min(...vals), Math.max(...vals));
  const yOf = v => T + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (h - T - B);
  const slot = (w - L - R) / n;
  const bw = Math.min(30, slot * 0.62);
  monGeom = { L, R, slot, n };

  ctx.font = chartFont(ctx);
  ctx.textBaseline = "middle";
  sc.ticks.forEach(tick => {
    const yy = yOf(tick);
    ctx.beginPath();
    ctx.setLineDash(tick === 0 ? [4, 4] : []);
    ctx.strokeStyle = tick === 0 ? hexToRgba(c.faint, 0.9) : hexToRgba(c.grid, 0.9);
    ctx.lineWidth = 1;
    ctx.moveTo(L, yy);
    ctx.lineTo(w - R, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = c.text;
    ctx.textAlign = "right";
    ctx.fillText(fmtAxis(tick), L - 8, yy);
  });

  const zeroY = yOf(0);
  const step = Math.max(1, Math.ceil(34 / slot));
  keys.forEach((k, i) => {
    const v = vals[i];
    const cx = L + i * slot + slot / 2;
    const y1 = yOf(v);
    const top = Math.min(zeroY, y1);
    const bh = Math.max(Math.abs(zeroY - y1), v !== 0 ? 2 : 0);

    if (i === monHover) {
      ctx.fillStyle = hexToRgba(c.strong, 0.06);
      ctx.fillRect(L + i * slot, T, slot, h - T - B);
    }
    if (v !== 0) {
      roundRectPath(ctx, cx - bw / 2, v > 0 ? top : zeroY, bw, bh, 4);
      ctx.fillStyle = hexToRgba(v > 0 ? c.green : c.red, i === monHover ? 1 : 0.85);
      ctx.fill();
    }
    monBars.push({ key: k, val: v, count: totals[k] ? totals[k].count : 0, x: cx, y: y1 });

    if (i % step === 0) {
      const m = +k.slice(5);
      ctx.fillStyle = c.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(MONTHS[m - 1] + (isAllYears() && m === 1 ? " '" + k.slice(2, 4) : ""), cx, h - 8);
    }
  });

  if (monHover >= 0 && monHover < n) {
    const b = monBars[monHover];
    const m = +b.key.slice(5);
    dpChartCrosshair(ctx,b.x,b.y,L,R,T,B,w,h,c,b.val<0?c.red:b.val>0?c.green:c.strong);
    placeTip("monTip", b.x, b.y,
      w,
      `<div class="d">${MONTHS[m - 1]} ${b.key.slice(0, 4)}</div>` +
      `<div><b class="${b.val >= 0 ? "positive" : "negative"}">${fmtMoney(b.val, true)}</b>` +
      ` · ${b.count} ${b.count === 1 ? "trade" : "trades"}</div>`);
  } else {
    placeTip("monTip", 0, 0, w, null);
  }
}

/* ---------- weekly chart ---------- */

let weekBars = [];
let weekModelSource=null, weekModel=null;
let weekHover = -1;
let weekGeom = { L: 48, R: 10, slot: 1, n: 0 };

function mondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return d;
}

function weekKeysFor(latest) {
  let start, end;
  if (!isAllYears()) {
    const year = Number(getSelectedYear());
    start = mondayOf(new Date(year, 0, 1));
    end = mondayOf(new Date(year, 11, 31));
  } else {
    if (!latest) return [];
    end = mondayOf(latest);
    start = new Date(end);
    start.setDate(start.getDate() - 51 * 7);
  }
  const keys = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) keys.push(ymd(d));
  return isAllYears() ? keys.slice(-52) : keys;
}

function updateWeeklyChart(datedTrades = getTradesForYear().filter(t => t.date)) {
  const canvas = document.getElementById("weekChart");
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
  const c = chartColors();
  ctx.clearRect(0, 0, w, h);
  weekBars = [];

  const sub = document.getElementById("weekSub");
  const trades = datedTrades;
  const cached = weekModelSource === trades && weekModel;
  const totals = cached ? cached.totals : {};
  let latest;
  if (!cached) for (const t of trades) {
    const d = new Date(`${t.date}T12:00:00`);
    if (isNaN(d)) continue;
    if (!latest || d > latest) latest = d;
    const k = ymd(mondayOf(d));
    const o = totals[k] || (totals[k] = { sum: 0, count: 0 });
    o.sum += calculatePnL(t);
    o.count++;
  }
  const keys = cached ? cached.keys : trades.length ? weekKeysFor(latest) : [];
  if (!keys.length) {
    weekHover = -1;
    weekGeom = { L: 48, R: 10, slot: 1, n: 0 };
    if (sub) sub.textContent = "";
    drawEmpty(ctx, w, h, c, "No trades yet");
    placeTip("weekTip", 0, 0, w, null);
    return;
  }

  if (!cached) {
    const vals = keys.map(k => totals[k] ? totals[k].sum : 0);
    weekModelSource=trades;weekModel={keys,totals,vals};
  }
  const {vals}=weekModel;
  const nonzeroWeeks = vals.filter(v => v !== 0).length;
  if (sub) sub.textContent = `${nonzeroWeeks} active ${nonzeroWeeks === 1 ? "week" : "weeks"}`;

  const L = 48, R = 10, T = 14, B = 30;
  const sc = niceScale(Math.min(...vals), Math.max(...vals));
  const yOf = v => T + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (h - T - B);
  const n = keys.length;
  const slot = (w - L - R) / n;
  const bw = Math.max(2, Math.min(22, slot * 0.68));
  weekGeom = { L, R, slot, n };

  ctx.font = chartFont(ctx);
  ctx.textBaseline = "middle";
  sc.ticks.forEach(tick => {
    const yy = yOf(tick);
    ctx.beginPath();
    ctx.setLineDash(tick === 0 ? [4, 4] : []);
    ctx.strokeStyle = tick === 0 ? hexToRgba(c.faint, 0.9) : hexToRgba(c.grid, 0.9);
    ctx.lineWidth = 1;
    ctx.moveTo(L, yy);
    ctx.lineTo(w - R, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = c.text;
    ctx.textAlign = "right";
    ctx.fillText(fmtAxis(tick), L - 8, yy);
  });

  const zeroY = yOf(0);
  const dateLabels = keys.map(k => {
    const d = new Date(`${k}T12:00:00`);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  });
  const labelWidth = Math.max(...dateLabels.map(label => ctx.measureText(label).width));
  const labelStep = Math.max(1, Math.ceil((labelWidth + 12) / Math.max(slot, 1)));
  let lastLabelRight = 0;
  keys.forEach((k, i) => {
    const v = vals[i];
    const cx = L + i * slot + slot / 2;
    const y1 = yOf(v);
    const top = Math.min(zeroY, y1);
    const bh = Math.max(Math.abs(zeroY - y1), v !== 0 ? 2 : 0);

    if (i === weekHover) {
      ctx.fillStyle = hexToRgba(c.strong, 0.06);
      ctx.fillRect(L + i * slot, T, slot, h - T - B);
    }
    if (v !== 0) {
      roundRectPath(ctx, cx - bw / 2, v > 0 ? top : zeroY, bw, bh, 3);
      ctx.fillStyle = hexToRgba(v > 0 ? c.green : c.red, i === weekHover ? 1 : 0.85);
      ctx.fill();
    }

    weekBars.push({ key: k, val: v, count: totals[k] ? totals[k].count : 0, x: cx, y: y1 });
    if (i % labelStep === 0) {
      const label = dateLabels[i];
      const half = ctx.measureText(label).width / 2;
      if (cx - half >= lastLabelRight + 8 && cx + half <= w - 2) {
        ctx.fillStyle = c.text;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(label, cx, h - 8);
        lastLabelRight = cx + half;
      }
    }
  });

  if (weekHover >= 0 && weekHover < n) {
    const b = weekBars[weekHover];
    dpChartCrosshair(ctx,b.x,b.y,L,R,T,B,w,h,c,b.val<0?c.red:b.val>0?c.green:c.strong);
    const d = new Date(`${b.key}T12:00:00`);
    const end = new Date(d);
    end.setDate(end.getDate() + 6);
    placeTip("weekTip", b.x, b.y, w,
      `<div class="d">Week of ${d.toLocaleDateString()} – ${end.toLocaleDateString()}</div>` +
      `<div><b class="${b.val >= 0 ? "positive" : "negative"}">${fmtMoney(b.val, true)}</b>` +
      ` · ${b.count} ${b.count === 1 ? "trade" : "trades"}</div>`);
  } else {
    placeTip("weekTip", 0, 0, w, null);
  }
}

let chartFrame = 0, chartTrades = null;
function journalChartsVisible() {
  const panel = document.getElementById("pnlAnalytics");
  return panel.open && !panel.closest("[hidden]") && document.documentElement.dataset.privacy !== "on";
}
function updateCharts() {
  if (!authorized || chartFrame || document.hidden || !journalChartsVisible()) return;
  chartFrame = requestAnimationFrame(() => {
    chartFrame = 0;
    if (!authorized || document.hidden || !journalChartsVisible()) return;
    const datedTrades = chartTrades = getTradesForYear().filter(t => t.date);
    updateCumulativeChart(datedTrades);
    updateMonthlyChart(datedTrades);
    updateWeeklyChart(datedTrades);
  });
}

function attachChartEvents() {
  const cum = document.getElementById("pnlChart");
  const mon = document.getElementById("monthChart");
  const week = document.getElementById("weekChart");
  if (!cum || !mon || !week) return;

  const bind = (canvas, fn) => {
    let frame=0, clientX=null;
    const enqueue=x=>{clientX=x;if(frame)return;frame=requestAnimationFrame(()=>{frame=0;if(!authorized||document.hidden||!document.getElementById('pnlAnalytics').open||document.documentElement.dataset.privacy==='on')return;fn(clientX===null?null:clientX-canvas.getBoundingClientRect().left);});};
    const handler=e=>enqueue(e.clientX);
    canvas.addEventListener("pointerdown", handler, {passive:true});
    canvas.addEventListener("pointerleave", () => enqueue(null));
    canvas.addEventListener("pointercancel", () => enqueue(null));
  };

  bind(cum, x => {
    if (!cumPts.length) return;
    let idx = -1;
    if (x != null) {
      // Points are ordered by x; find the closest in logarithmic time.
      let lo = 0, hi = cumPts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (cumPts[mid].x < x) lo = mid + 1;
        else hi = mid;
      }
      idx = lo > 0 && Math.abs(cumPts[lo - 1].x - x) <= Math.abs(cumPts[lo].x - x) ? lo - 1 : lo;
    }
    if (idx !== cumHover) { cumHover = idx; updateCumulativeChart(chartTrades || undefined); }
  });

  bind(mon, x => {
    if (!monBars.length) return;
    let idx = -1;
    if (x != null) {
      const i = Math.floor((x - monGeom.L) / monGeom.slot);
      if (i >= 0 && i < monGeom.n) idx = i;
    }
    if (idx !== monHover) { monHover = idx; updateMonthlyChart(chartTrades || undefined); }
  });

  bind(week, x => {
    if (!weekBars.length) return;
    let idx = -1;
    if (x != null) {
      const i = Math.floor((x - weekGeom.L) / weekGeom.slot);
      if (i >= 0 && i < weekGeom.n) idx = i;
    }
    if (idx !== weekHover) { weekHover = idx; updateWeeklyChart(chartTrades || undefined); }
  });
}

/* ---------- render ---------- */

const TRASH_PATH = '<path d="M3 6h18M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>';
const PENCIL_PATH = '<path d="m15 5 4 4M4 16l13-13a2.83 2.83 0 0 1 4 4L8 20l-5 1z"/>';
function recordIcon(path) {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`;
}
const TRASH_ICON = recordIcon(TRASH_PATH);
const EDIT_ICON = recordIcon(PENCIL_PATH);

function setMarkupIfChanged(id, markup) {
  const el = document.getElementById(id);
  if (el._lastMarkup === markup) return;
  el.innerHTML = markup;
  el._lastMarkup = markup;
}
let tradeSearchFrame = 0;
function toggleTradeSearch(force) {
  const panel = document.getElementById("dpTradeSearch"), input = document.getElementById("search"), button = document.getElementById("dpSearchToggle");
  const open = typeof force === "boolean" ? force : panel.hidden;
  panel.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  if (open) input.focus(); else { input.value = ""; scheduleSearch(); button.focus(); }
}
function scheduleSearch() {
  if (tradeSearchFrame) return;
  tradeSearchFrame = requestAnimationFrame(() => {
    tradeSearchFrame = 0;
    pendingJournalLists.set('tableContainer', renderClosedTrades);
    paintVisibleJournalLists();
  });
}
// Aggregate the selected year in one pass; preserve original tie ordering.
function summarizeTrades(trades, year, cutoff7, cutoff30) {
  let total = 0, p1w = 0, p1m = 0;
  const all = year === "all";
  let wins = 0, totalPnL = 0, optionsPnL = 0, stocksPnL = 0, pctSum = 0, optionCount = 0;
  let bestTrade = null, worstTrade = null;
  for (const trade of trades) {
    const selected = all || (trade.date && trade.date.startsWith(year));
    // Rolling totals cross year boundaries even when a single year is selected.
    const recent = trade.date && trade.date >= cutoff30;
    if (!selected && !recent) continue;
    const pnl = calculatePnL(trade);
    if (recent) {
      p1m += pnl;
      if (trade.date >= cutoff7) p1w += pnl;
    }
    if (!selected) continue;
    total++;
    totalPnL += pnl;
    if (pnl > 0) wins++;
    if (trade.type === "Stock") stocksPnL += pnl;
    else { optionsPnL += pnl; pctSum += getClosePct(trade); optionCount++; }
    if (!bestTrade || pnl > bestTrade.pnl) bestTrade = { trade, pnl };
    if (!worstTrade || pnl < worstTrade.pnl) worstTrade = { trade, pnl };
  }
  return { total, p1w, p1m, wins, totalPnL, optionsPnL, stocksPnL, avgPct: optionCount ? pctSum / optionCount : 0, bestTrade, worstTrade };
}

/* Trading calendar: same closing dates and realized P&L as the closed-trades journal. */
function dpCalendarMoney(cents){return (cents<0?'−':cents>0?'+':'')+'$'+priceFormatter.format(Math.abs(cents)/100);}
function dpCalendarGroups(trades){const days=new Map();for(const trade of trades){const key=String(trade.date||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(key))continue;const amount=calculatePnL(trade);if(!Number.isFinite(amount))continue;const group=days.get(key)||{sum:0,rows:[]};group.sum+=Math.round(amount*100);group.rows.push({trade,cents:Math.round(amount*100)});days.set(key,group);}return days;}
let dpCalendarSource=null, dpCalendarYear=null, dpCalendarGroupsCache=null;
function renderTradingCalendar(){
 const panel=document.getElementById('dpTradingCalendar');if(!panel||!panel.open)return;
 const now=new Date(), year=getSelectedYear(), context=JSON.stringify([currentAccount,year]);
 let st=panel._calendarState;
 if(!st||st.context!==context){st=panel._calendarState={context,y:year==='all'?now.getFullYear():Number(year),m:now.getMonth(),day:null};}
 const source=getTrades();
 if(dpCalendarSource!==source||dpCalendarYear!==year||!dpCalendarGroupsCache){dpCalendarSource=source;dpCalendarYear=year;dpCalendarGroupsCache=dpCalendarGroups(getTradesForYear());}
 const days=dpCalendarGroupsCache, prefix=String(st.y).padStart(4,'0')+'-'+String(st.m+1).padStart(2,'0')+'-';
 const date=new Date(st.y,st.m,1), count=new Date(st.y,st.m+1,0).getDate(), offset=date.getDay();
 document.getElementById('dpCalMonth').textContent=date.toLocaleDateString('en-US',{month:'long',year:'numeric'});
 document.getElementById('dpCalPrev').disabled=year!=='all'&&st.m===0;
 document.getElementById('dpCalNext').disabled=year!=='all'&&st.m===11;
 const grid=document.getElementById('dpCalGrid');grid.replaceChildren();let monthTotal=0;
 for(let i=0;i<offset;i++){const blank=document.createElement('span');blank.setAttribute('aria-hidden','true');grid.append(blank);}
 for(let d=1;d<=count;d++){
  const key=prefix+String(d).padStart(2,'0'), g=days.get(key), total=g?.sum||0;
  monthTotal+=total;
  const b=document.createElement('button');b.type='button';b.className='dp-cal-cell';b.dataset.result=g?(total>0?'profit':total<0?'loss':'even'):'none';b.textContent=d;
  b.ariaDescription=key+' · '+(g?dpCalendarMoney(total)+' · '+g.rows.length+' closed trade(s)':'No closed trades');b.setAttribute('aria-label',b.ariaDescription);b.setAttribute('aria-pressed',String(st.day===key));
  b.onclick=()=>{st.day=key;for(const cell of grid.querySelectorAll('button'))cell.setAttribute('aria-pressed',String(cell===b));dpRenderCalendarDay(st.day,days.get(st.day));};grid.append(b);
 }
 const totalEl=document.getElementById('dpCalTotal');totalEl.textContent=dpCalendarMoney(monthTotal);totalEl.className=monthTotal>0?'positive':monthTotal<0?'negative':'';
 dpRenderCalendarDay(st.day,days.get(st.day));
}
function dpRenderCalendarDay(key,g){const el=document.getElementById('dpCalDay');el.replaceChildren();el.hidden=!key;if(!key)return;const head=document.createElement('div');head.className='dp-cal-day-head';const title=document.createElement('strong');title.textContent=new Date(key+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});head.append(title);if(g){const sum=document.createElement('strong');sum.textContent=dpCalendarMoney(g.sum);sum.className=g.sum>0?'positive':g.sum<0?'negative':'';head.append(sum);}el.append(head);if(!g){const empty=document.createElement('div');empty.textContent='No closed trades.';el.append(empty);return;}const list=document.createElement('div');list.className='dp-cal-trades';for(const row of g.rows){const line=document.createElement('div');line.className='dp-cal-trade';const name=document.createElement('span');name.textContent=(row.trade.ticker||'—')+' · '+(row.trade.type||'Trade');const amount=document.createElement('span');amount.textContent=dpCalendarMoney(row.cents);amount.className=row.cents>0?'positive':row.cents<0?'negative':'';line.append(name,amount);list.append(line);}el.append(list);}
function dpCalendarMove(step){const p=document.getElementById('dpTradingCalendar'),st=p._calendarState;if(!st)return;const d=new Date(st.y,st.m+step,1);if(getSelectedYear()!=='all'&&d.getFullYear()!==st.y)return;st.y=d.getFullYear();st.m=d.getMonth();st.day=null;renderTradingCalendar();}

const pendingJournalLists = new Map();
function paintVisibleJournalLists() {
  for (const [id, paint] of pendingJournalLists) {
    if (document.getElementById(id).closest('[hidden]')) continue;
    pendingJournalLists.delete(id);
    paint();
  }
}
function renderClosedTrades() {
  const trades = getTradesForYear();
  const search = (document.getElementById("search").value || "").trim().toLowerCase();
  const filtered = (search ? trades.filter(t => (t.ticker || "").toLowerCase().includes(search)) : trades.slice())
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || String(b.id).localeCompare(String(a.id)));
  if (!filtered.length) {
    setMarkupIfChanged("tableContainer", `<div class="empty">${trades.length ? "No trades match that ticker." : "No trades in this account yet. Add your first one on the left."}</div>`);
  } else {
    const rows = filtered.map(t => {
      const pct = getClosePct(t);
      const pnl = calculatePnL(t);
      const stock = t.type === "Stock";
      const badgeClass = stock ? "stock" : String(t.type || "put").toLowerCase() === "call" ? "call" : "put";
      const meta = stock
        ? `<div class="tr-card-footer"><span class="tr-date">${esc(t.date || "-")}</span></div>`
        : `<div class="tr-card-details"><span>Strike <b>${esc(t.strike ?? "-")}</b></span>` +
          `<span>Exp <b>${esc(t.expiration || "-")}</b></span>` +
          `<span>Qty <b>${esc(t.contracts || 1)}</b></span></div>` +
          `<div class="tr-card-premiums"><span>Open <b>$${Number(t.premium || 0).toFixed(2)}</b></span><span aria-hidden="true">→</span><span>Closed <b>$${getClosePremium(t).toFixed(2)}</b></span></div>` +
          `<div class="tr-card-footer"><span class="tr-date">${esc(t.date || "-")}</span></div>`;
      return `<div class="trade-row compact-closed-card">
        <div class="tr-top">
          <div class="tr-id"><span class="ticker">${esc(t.ticker || "-")}</span><span class="badge ${badgeClass}">${esc(t.type || "-")}</span></div>
          <div class="tr-card-result"><div class="tr-pnl ${pnl >= 0 ? "positive" : "negative"}">${fmtMoney(pnl)}</div>${stock ? "" : `<span class="tr-card-pct ${pct >= 0 ? "positive" : "negative"}">${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%</span>`}</div>
        </div>
        <div class="tr-meta">${meta}<button class="icon-btn danger tr-card-delete" aria-description="Delete trade" aria-label="Delete trade" onclick="deleteTrade('${esc(t.id)}')">${TRASH_ICON}</button></div>
      </div>`;
    }).join("");

    setMarkupIfChanged("tableContainer", `<div class="trade-list">${rows}</div>`);
  }
}

function render() {
  if (positionEdit && positionEdit.account !== currentAccount) cancelPositionEdit();
  window.dpNotesRefresh?.();
  updateAccountSelect();
  updateYearSelect();
  const rollingNow = new Date(), rolling7 = new Date(rollingNow), rolling30 = new Date(rollingNow);
  rolling7.setDate(rolling7.getDate()-7); rolling30.setDate(rolling30.getDate()-30);
  const cutoff7=ymd(rolling7), cutoff30=ymd(rolling30);
  const year = getSelectedYear();
  const { total, p1w, p1m, wins, avgPct, totalPnL, bestTrade, worstTrade, optionsPnL, stocksPnL } =
    summarizeTrades(getTrades(), year, cutoff7, cutoff30);
  const avgPnL = total ? totalPnL / total : 0;
  const winRate = total ? (wins / total * 100) : 0;
  const expenses = getInterestForYear();
  const interestTotal = expenses.reduce((s, i) => s + Math.abs(Number(i.amount) || 0), 0);
  const totalIncome = totalPnL - interestTotal;

  const heroLabel = document.getElementById("heroLabel");
  const heroValue = document.getElementById("heroValue");
  heroLabel.textContent = year === "all" ? "All-time realized P&L" : `${year} realized P&L`;
  heroValue.textContent = fmtMoney(totalPnL);
  heroValue.className = "hero-value " + (totalPnL >= 0 ? "pos" : "neg");

  const mini = (v, l, cls = "") => `<div class="mini"><div class="l">${l}</div><div class="v ${cls}">${v}</div></div>`;
  const tradeLabel = item => item
    ? `${esc(item.trade.ticker || "Trade")} · ${fmtMoney(item.pnl, true)}`
    : "—";
  setMarkupIfChanged("stats", mini(total, "Total Trades") +
    mini(winRate.toFixed(1) + "%", "Win Rate", winRate >= 70 ? "positive" : "") +
    mini(fmtMoney(avgPnL, true), "Average Profit / Trade", avgPnL >= 0 ? "positive" : "negative") +
    mini((avgPct >= 0 ? "+" : "") + avgPct.toFixed(1) + "%", "Average Options Close", avgPct >= 0 ? "positive" : "negative") +
    mini(tradeLabel(bestTrade), "Best Trade", bestTrade ? (bestTrade.pnl >= 0 ? "positive" : "negative") : "muted") +
    mini(fmtMoney(p1w, true), "Last 7 Days P&L", p1w >= 0 ? "positive" : "negative") +
    mini(tradeLabel(worstTrade), "Worst Trade", worstTrade ? (worstTrade.pnl >= 0 ? "positive" : "negative") : "muted") +
    mini(fmtMoney(p1m, true), "Last 30 Days P&L", p1m >= 0 ? "positive" : "negative"));
  const exactMoney = v => (v < 0 ? "−" : "") + "$" + priceFormatter.format(Math.abs(v));
  const pnlColor = v => v > 0 ? "positive" : v < 0 ? "negative" : "";
  setMarkupIfChanged("incomeSummary", mini(exactMoney(stocksPnL), "Stock Sales P&L", pnlColor(stocksPnL)) +
    mini(exactMoney(optionsPnL), "Options P&L", pnlColor(optionsPnL)) +
    mini(exactMoney(-interestTotal), `Margin Interest Paid`, pnlColor(-interestTotal)) +
    mini(exactMoney(totalIncome), "Net Income After Interest", pnlColor(totalIncome)));

  pendingJournalLists.set('tableContainer', renderClosedTrades);
  pendingJournalLists.set('openPositionsContainer', renderOpenPositions);
  paintVisibleJournalLists();
  renderTradingCalendar();
  const interest = expenses.slice().sort((a, b) => (b.month || "").localeCompare(a.month || ""));
  document.getElementById("expenseTotal").textContent = "$" + priceFormatter.format(interest.reduce((sum,i)=>sum+Math.abs(Number(i.amount)||0),0));
  document.getElementById("expenseCount").textContent = `${interest.length} ${interest.length === 1 ? "record" : "records"}`;
  if (!interest.length) {
    setMarkupIfChanged("interestContainer", `<div class="empty"><strong>No expenses yet</strong><div>Recorded expenses will appear here.</div></div>`);
  } else {
    const irows = interest.map(i => `
      <div class="trade-row expense-record">
        <div class="tr-top"><strong>${esc(i.month || "-")}</strong><span class="tr-id"></span><span class="tr-pnl negative">−$${priceFormatter.format(Math.abs(Number(i.amount)||0))}</span></div>
        <div class="expense-record-bottom"><span class="muted">${esc(i.notes || "No notes")}</span><div class="oj-actions"><button class="icon-btn record-edit" aria-description="Edit interest payment" aria-label="Edit interest payment" onclick="editInterest('${esc(i.id)}')">${EDIT_ICON}</button><button class="icon-btn danger" aria-description="Delete interest payment" aria-label="Delete interest payment" onclick="deleteInterest('${esc(i.id)}')">${TRASH_ICON}</button></div></div>
      </div>`).join("");
    setMarkupIfChanged("interestContainer", `<div class="trade-list">${irows}</div>`);
  }

  updateCharts();
  renderWatchlist();
}

/* ---------- actions ---------- */

function toggleTradeType() {
  const stock = document.getElementById("type").value === "Stock";
  document.getElementById("expirationFields").hidden = stock;
  document.getElementById("tradeDates").style.gridTemplateColumns = stock ? "1fr" : "1fr 1fr";
  document.getElementById("optionFields").hidden = stock;
  document.getElementById("contractFields").hidden = stock;
  document.getElementById("stockFields").hidden = !stock;
}
// A pending write owns only the exact draft it submitted.
function journalDraft(ids){
  const account=currentAccount;
  const read=()=>JSON.stringify(ids.map(id=>document.getElementById(id)?.value));
  const submitted=read();
  return ()=>account===currentAccount && submitted===read();
}
async function addTrade() {
  const msg = document.getElementById("msg");
  if (msg.dataset.saving === "true") return;
  msg.className = "msg";
  msg.textContent = "";

  const ticker = document.getElementById("ticker").value.trim().toUpperCase();
  if (document.getElementById("type").value === "Stock") {
    const raw = document.getElementById("stockPnL").value;
    const stockPnL = Number(raw);
    if (!ticker || raw.trim() === "" || !Number.isFinite(stockPnL)) {
      msg.className = "msg error"; msg.textContent = "Enter ticker and realized profit or loss"; return;
    }
    const trade = {id: newId(), date: document.getElementById("date").value || todayStr(), ticker, type: "Stock", stockPnL};
    const draftUnchanged=journalDraft("type ticker date stockPnL".split(" "));
    msg.dataset.saving = "true";
    mutateAccount(currentAccount, acct => { acct.trades.push(trade); }).then(committed => {
      delete msg.dataset.saving;
      if (!committed) { msg.className = "msg error"; msg.textContent = "Could not save stock sale"; return; }
      if (!draftUnchanged()) return;
      document.getElementById("stockPnL").value = "";
      document.getElementById("ticker").value = "";

      msg.className = "msg success"; msg.textContent = "Stock sale added!";
    });
    return;
  }
  const premium = parseFloat(document.getElementById("premium").value);

  if (!ticker) { msg.className = "msg error"; msg.textContent = "Please enter a ticker"; return; }
  if (isNaN(premium) || premium <= 0) { msg.className = "msg error"; msg.textContent = "Please enter Premium Received"; return; }

  const closeRaw = document.getElementById("closePremium").value;
  let closePremium = closeRaw !== "" ? parseFloat(closeRaw) : 0;
  if (isNaN(closePremium) || closePremium < 0) {
    msg.className = "msg error"; msg.textContent = "Closed at ($) must be 0 or more"; return;
  }

  const contractsRaw = document.getElementById("contracts").value.trim();
  const contracts = contractsRaw === "" ? 1 : Number(contractsRaw);
  if (document.getElementById("contracts").validity.badInput || !Number.isSafeInteger(contracts) || contracts < 1) {
    msg.className = "msg error"; msg.textContent = "Contracts must be a positive whole number"; return;
  }
  const trade = {
    id: newId(),
    date: document.getElementById("date").value || todayStr(),
    ticker,
    type: document.getElementById("type").value,
    contracts,
    strike: parseFloat(document.getElementById("strike").value) || null,
    expiration: document.getElementById("expiration").value || null,
    premium,
    closePremium
  };

  const draftUnchanged=journalDraft("type ticker date contracts premium closePremium strike expiration".split(" "));
  msg.dataset.saving = "true";
  const committed = await mutateAccount(currentAccount, acct => { acct.trades.push(trade); });
  delete msg.dataset.saving;
  if (!committed) { msg.className = "msg error"; msg.textContent = "Could not save trade"; return; }

  if (!draftUnchanged()) return;
  document.getElementById("ticker").value = "";
  document.getElementById("premium").value = "";
  document.getElementById("strike").value = "";
  document.getElementById("expiration").value = "";


  document.getElementById("contracts").value = "";
  document.getElementById("closePremium").value = "";
  document.getElementById("date").value = "";

  msg.className = "msg success";
  msg.textContent = "Trade added!";
  setTimeout(() => { msg.textContent = ""; }, 2000);
}

function openInterestManager() {
  document.getElementById("expensesTab").click();
  document.getElementById("expensesTab").scrollIntoView({block:"nearest"});
}
let interestEdit = null;
function cancelInterestEdit() {
  interestEdit = null;
  document.getElementById("interestSave").textContent = "Save expense";
  document.getElementById("interestCancel").hidden = true;
  document.getElementById("interestAmount").value = "";
  document.getElementById("interestNotes").value = "";
}
function editInterest(id) {
  const entry = getInterest().find(i => i.id === id);
  if (!entry) return;
  interestEdit = {id, account:currentAccount};
  openInterestManager();
  document.getElementById("interestMonth").value = entry.month;
  document.getElementById("interestAmount").value = entry.amount;
  document.getElementById("interestNotes").value = entry.notes || "";
  document.getElementById("interestSave").textContent = "Save changes";
  document.getElementById("interestCancel").hidden = false;
}
async function addInterest() {
  const msg = document.getElementById("interestMsg");
  if (msg.dataset.saving === "true") return;
  msg.className = "msg";
  msg.textContent = "";

  const month = document.getElementById("interestMonth").value;
  const amount = parseFloat(document.getElementById("interestAmount").value);

  if (!month) { msg.className = "msg error"; msg.textContent = "Please select a month"; return; }
  if (!Number.isFinite(amount) || amount <= 0) { msg.className = "msg error"; msg.textContent = "Please enter a positive expense amount"; return; }

  if (interestEdit && interestEdit.account !== currentAccount) { cancelInterestEdit(); msg.textContent = "Account changed; select the expense again."; return; }
  const editing = interestEdit;
  const entry = {
    id: editing ? editing.id : newId(),
    month,
    amount,
    notes: document.getElementById("interestNotes").value.trim()
  };
  const draftUnchanged=journalDraft("interestMonth interestAmount interestNotes".split(" "));
  msg.dataset.saving = "true";
  const committed = await mutateAccount(currentAccount, acct => {
    if (editing) {
      if (!acct.interest.some(i => i.id === editing.id)) return false;
      acct.interest = acct.interest.map(i => i.id === editing.id ? entry : i);
    } else acct.interest.push(entry);
  });
  delete msg.dataset.saving;
  if (!committed) { msg.className = "msg error"; msg.textContent = "Could not save expense"; return; }
  if (!draftUnchanged() || interestEdit !== editing) return;
  cancelInterestEdit();

  document.getElementById("interestAmount").value = "";
  document.getElementById("interestNotes").value = "";
  msg.className = "msg success";
  msg.textContent = editing ? "Margin interest updated!" : "Margin interest added!";
  setTimeout(() => { msg.textContent = ""; }, 2000);
}

async function deleteTrade(id) {
  if (!await dpDialog("Delete this trade?")) return;
  mutateAccount(currentAccount, acct => {
    acct.trades = acct.trades.filter(t => t.id !== id);
  });
}

/* ---------- open positions journal ---------- */

let ojTotalEditedManually = false;

function syncOpenPremiumTotal() {
  const contracts = Number(document.getElementById("ojContracts").value || 1);
  const premiumEl = document.getElementById("ojPremium");
  const totalEl = document.getElementById("ojTotalPremium");
  const source = ojTotalEditedManually ? totalEl : premiumEl;
  const target = ojTotalEditedManually ? premiumEl : totalEl;
  const raw = source.value.trim();
  const amount = Number(raw);
  if (!Number.isInteger(contracts) || contracts < 1 || !raw || !Number.isFinite(amount) || amount < 0) {
    target.value = "";
    return;
  }
  target.value = ojTotalEditedManually
    ? String(Number((amount / (contracts * 100)).toFixed(10)))
    : (amount * contracts * 100).toFixed(2);
}

function onManualOpenTotalInput() {
  ojTotalEditedManually = true;
  syncOpenPremiumTotal();
}

function onManualOpenPremiumInput() {
  ojTotalEditedManually = false;
  syncOpenPremiumTotal();
}

function resolveOpenTotalPremium(pos) {
  if (pos.totalPremium != null && pos.totalPremium !== "" && Number.isFinite(Number(pos.totalPremium))) {
    return Number(pos.totalPremium);
  }
  const c = Number(pos.contracts) || 0;
  const p = Number(pos.premium) || 0;
  return c * 100 * p;
}

const positionFields = ['ticker','type','openDate','expiration','strike','contracts','premium','totalPremium'];
const positionInput = key => document.getElementById('oj' + key[0].toUpperCase() + key.slice(1));
let positionEdit = null;

function showPositionMode(editing) {
  const panel = document.getElementById('positionEntry');
  panel.querySelector('.dp-section-label').textContent = editing ? 'Edit Position Record' : 'Add Position Record';
  panel.querySelector('.dp-section-icon').innerHTML = editing ? PENCIL_PATH : '<path d="M12 5v14M5 12h14"/>';
  panel.querySelector('.open-journal-desc').textContent = editing ? 'Update the selected open position.' : 'Record an existing position for the selected account.';
  panel.querySelector('.oj-submit').textContent = editing ? 'Save changes' : 'Save position record';
  panel.querySelector('#ojCancel').hidden = !editing;
  syncPanelChevron(panel.querySelector('.dp-section-toggle'), panel.querySelector('.dp-panel-body'));
  document.getElementById('ojMsg').textContent = '';
}

function editOpenPosition(id) {
  const record = getOpenJournal().find(p => String(p.id) === id);
  if (!record || document.getElementById('ojMsg').dataset.saving) return;
  if (positionEdit && positionEdit.record.id !== record.id) return toast('Save or cancel the current edit first.');
  if (!positionEdit) {
    const draft = positionFields.map(key => positionInput(key).value);
    positionEdit = {record, account:currentAccount, uid:activeUid, draft, manual:ojTotalEditedManually};
    positionFields.forEach(key => positionInput(key).value = record[key] ?? '');
    ojTotalEditedManually = false;
    showPositionMode(true);
  }
  const panel = document.getElementById('positionEntry');
  if (panel.querySelector('.dp-panel-body')?.hidden) panel.querySelector('.dp-section-toggle').click();
  panel.scrollIntoView({block:'nearest'});
  positionInput('ticker').focus();
}

function cancelPositionEdit() {
  if (!positionEdit) return;
  const {draft, manual} = positionEdit;
  positionEdit = null;
  positionFields.forEach((key,i) => positionInput(key).value = draft[i]);
  ojTotalEditedManually = manual;
  showPositionMode(false);
}

function addOpenPosition() {
  const msg = document.getElementById("ojMsg");
  if (msg.dataset.saving === "true") return;
  msg.className = "msg";
  msg.textContent = "";

  const ticker = document.getElementById("ojTicker").value.trim().toUpperCase();
  const type = document.getElementById("ojType").value || "Call";
  const openDate = document.getElementById("ojOpenDate").value || todayStr();
  const expiration = document.getElementById("ojExpiration").value || null;
  const strikeRaw = document.getElementById("ojStrike").value.trim();
  const contractsRaw = document.getElementById("ojContracts").value.trim();
  const premiumRaw = document.getElementById("ojPremium").value.trim();
  const totalRaw = document.getElementById("ojTotalPremium").value.trim();

  if (!ticker) {
    msg.className = "msg error";
    msg.textContent = "Please enter a ticker.";
    return;
  }
  const premium = parseFloat(premiumRaw);
  if (premiumRaw === "" || !Number.isFinite(premium) || premium < 0) {
    msg.className = "msg error";
    msg.textContent = "Please enter Premium ($/share).";
    return;
  }

  const contracts = contractsRaw !== "" ? Number(contractsRaw) : 1;
  if (document.getElementById("ojContracts").validity.badInput || !Number.isSafeInteger(contracts) || contracts < 1) {
    msg.className = "msg error";
    msg.textContent = "Contracts must be a positive whole number.";
    return;
  }

  const strike = strikeRaw !== "" && Number.isFinite(parseFloat(strikeRaw)) ? parseFloat(strikeRaw) : null;
  const totalPremium = totalRaw !== "" && Number.isFinite(parseFloat(totalRaw))
    ? Math.round(parseFloat(totalRaw) * 100) / 100
    : Math.round(contracts * 100 * premium * 100) / 100;

  const editing = positionEdit;
  if (editing && (editing.account !== currentAccount || editing.uid !== activeUid)) {
    cancelPositionEdit();
    return toast('Account changed. Select the position again.');
  }
  const entry = {
    id: editing ? editing.record.id : newId(),
    ticker,
    type,
    openDate,
    expiration,
    strike,
    contracts,
    premium,
    totalPremium
  };

  const draftUnchanged = journalDraft(positionFields.map(key => positionInput(key).id));
  msg.dataset.saving = "true";
  mutateAccount(currentAccount, acct => {
    if (!editing) {
      acct.openJournal.push(entry);
      return;
    }
    const existing = acct.openJournal.find(p => p.id === entry.id);
    if (!existing || positionFields.some(key => existing[key] !== editing.record[key])) return false;
    Object.assign(existing, entry);
  }).then(committed => {
    delete msg.dataset.saving;
    if (positionEdit !== editing) return;
    if (!committed) {
      msg.className = "msg error";
      msg.textContent = editing ? "Update failed. Check your connection or reopen the latest position." : "Could not save journal record.";
      return;
    }
    if (!draftUnchanged()) {
      if (editing) editing.record = entry;
      return;
    }
    if (editing) {
      cancelPositionEdit();
      toast("Position updated");
      return;
    }
    document.getElementById("ojTicker").value = "";
    document.getElementById("ojOpenDate").value = "";
    document.getElementById("ojExpiration").value = "";
    document.getElementById("ojStrike").value = "";
    document.getElementById("ojContracts").value = "";
    document.getElementById("ojPremium").value = "";
    document.getElementById("ojTotalPremium").value = "";
    ojTotalEditedManually = false;

    msg.className = "msg success";
    msg.textContent = "Journal record saved!";
    setTimeout(() => { msg.textContent = ""; }, 2000);
  });
}

async function deleteOpenPosition(id) {
  if (!await dpDialog("Remove this open position from the journal?")) return;
  mutateAccount(currentAccount, acct => {
    acct.openJournal = acct.openJournal.filter(p => p.id !== id);
  });
}

function updateCloseRecordPreview(form) {
 const preview=form.querySelector('.dp-close-preview-value');
 const pos=getOpenJournal().find(p=>String(p.id)===form.closest('.position-card').dataset.positionId);
 const raw=form.elements.closePremium.value, n=Number(raw);
 if(!pos||raw.trim()===''||!Number.isFinite(n)||n<0){preview.textContent='—';preview.className='dp-close-preview-value';return;}
 const contracts=Number(pos.contracts)||1;
 const premium=Math.round(resolveOpenTotalPremium(pos)/(contracts*100)*10000)/10000;
 const result=(premium-n)*contracts*100;
 preview.textContent=(result<0?'−':result>0?'+':'')+'$'+priceFormatter.format(Math.abs(result));
 preview.className='dp-close-preview-value '+(result>0?'positive':result<0?'negative':'');
}
function togglePositionClose(button, show) {
  const card = button.closest('.position-card');
  const form = card.querySelector('.position-close-form');
  card.querySelector('.position-record-actions').hidden = show;
  form.hidden = !show;
  if (show) {
    form.reset();
    form.elements.closeDate.value = todayStr();
    updateCloseRecordPreview(form);
    form.elements.closePremium.focus({preventScroll:true});
  } else {
    form.reset();
    card.querySelector('.position-record-actions button').focus({preventScroll:true});
  }
}

// A close is derived from the authoritative transaction state, not a stale tab.
function applyPositionClose(acct, id, closePremium, closeDate) {
  const pos = acct.openJournal.find(p => String(p.id) === id);
  const tradeId = "close-" + id;
  if (!pos || acct.trades.some(t => String(t.id) === tradeId)) return false;
  const contracts = pos.contracts == null || pos.contracts === "" ? 1 : Number(pos.contracts);
  const effectivePrem = resolveOpenTotalPremium(pos) / (contracts * 100);
  if (!Number.isSafeInteger(contracts) || contracts < 1 || !Number.isFinite(effectivePrem) || effectivePrem < 0) return false;
  const realizedTrade = {
    id: tradeId,
    date: closeDate,
    ticker: pos.ticker,
    type: pos.type === "Put" ? "Put" : "Call",
    contracts,
    strike: pos.strike ?? null,
    expiration: pos.expiration || null,
    premium: Math.round(effectivePrem * 10000) / 10000,
    closePremium
  };
  acct.openJournal = acct.openJournal.filter(p => String(p.id) !== id);
  acct.trades.push(realizedTrade);
  return true;
}

async function closeOpenPositionToTrades(form) {
  const id = form.closest('.position-card').dataset.positionId;
  if (!id || !form.reportValidity()) return;
  const closePremium = Number(form.elements.closePremium.value);
  const closeDate = form.elements.closeDate.value;
  if (form.elements.closePremium.validity.badInput || !Number.isFinite(closePremium) || closePremium < 0 || !closeDate) return;
  const button = form.querySelector('button[type="submit"]');
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try {
    const committed = await mutateAccount(currentAccount, acct => applyPositionClose(acct, id, closePremium, closeDate), false);
    if (!committed) toast("Close not saved. The position may already be closed or unavailable.");
  } finally {
    if (button) button.disabled = false;
  }
}

function renderOpenPositions() {
  const list = getOpenJournal()
    .slice()
    .sort((a, b) => (a.expiration || "9999-99-99").localeCompare(b.expiration || "9999-99-99") || String(b.id).localeCompare(String(a.id)));


  if (!list.length) {
    setMarkupIfChanged("openPositionsContainer", `<p class="oj-empty">No journal records.</p>`);
    return;
  }

  const container = document.getElementById("openPositionsContainer");
  const expanded = new Set(Array.from(container.querySelectorAll('details[open]'), el => el.dataset.positionId));
  const rows = list.map(p => {
    const badgeClass = String(p.type || "call").toLowerCase() === "put" ? "put" : "call";
    const totalPrem = resolveOpenTotalPremium(p);
    return `<details class="position-card" data-position-id="${esc(p.id)}" ${expanded.has(String(p.id)) ? 'open' : ''}>
      <summary><span class="position-head-row"><span class="ticker">${esc(p.ticker || "-")}</span><span class="badge ${badgeClass}">${esc(p.type || "Call")}</span><span class="position-status">$${priceFormatter.format(totalPrem)}</span><span class="position-chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></span><span class="position-meta">Strike ${p.strike != null ? esc(p.strike) : "—"} · Expires ${esc(p.expiration || "—")}</span></summary>
      <div class="position-fields"><div><label>Recorded premium / share</label><strong>$${Number(p.premium || 0).toFixed(2)}</strong></div><div><label>Opened</label>${esc(p.openDate || "—")}</div><div><label>Contracts</label>${esc(p.contracts || 1)}</div><div><label>Total recorded premium</label>$${priceFormatter.format(totalPrem)}</div></div>
      <div class="oj-actions position-record-actions"><button type="button" class="oj-close-btn" aria-description="Record an existing close" onclick="togglePositionClose(this,true)">Close</button><button type="button" class="icon-btn record-edit" aria-description="Edit position" aria-label="Edit position" onclick="editOpenPosition(this.closest('.position-card').dataset.positionId)">${EDIT_ICON}</button><button type="button" class="icon-btn danger" aria-description="Delete journal record" aria-label="Delete journal record" onclick="deleteOpenPosition('${esc(p.id)}')">${TRASH_ICON}</button></div>
      <form class="position-close-form" autocomplete="off" hidden onsubmit="event.preventDefault();closeOpenPositionToTrades(this)">
        <h3><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/></svg>Close Position</h3>
        <div class="row"><div><label>Closing premium ($/share)<input name="closePremium" autocomplete="off" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" data-protonpass-ignore="true" type="number" min="0" step="any" placeholder="0.00" oninput="updateCloseRecordPreview(this.form)"></label></div><div><label>Closing date<input name="closeDate" autocomplete="off" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" data-protonpass-ignore="true" type="date" required></label></div></div>
        <p class="oj-hint">Enter 0 if the option expired worthless. Records a completed transaction only.</p><div class="dp-close-preview"><span>Realized P&amp;L preview</span><strong class="dp-close-preview-value" aria-live="polite">—</strong></div>
        <div class="oj-actions"><button type="button" class="secondary" onclick="togglePositionClose(this,false)">Cancel</button><button type="submit" class="btn-primary">Save closed record</button></div>
      </form>
    </details>`;
  }).join("");
  setMarkupIfChanged("openPositionsContainer", rows);
}

async function deleteInterest(id) {
  if (!await dpDialog("Delete this interest payment?")) return;
  mutateAccount(currentAccount, acct => {
    acct.interest = acct.interest.filter(i => i.id !== id);
  });
}

// Neutralize spreadsheet formulas only in free-text columns; numeric losses stay numeric.
function csvJournalText(value) {
  const text = String(value ?? "");
  return /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
}

function exportCSV() {
  const trades = getTrades();
  if (!trades.length) return toast("No trades to export");
  const headers = ["Date","Ticker","Type","Strike","Expiration","Contracts","PremiumIn","ClosePremium","ClosePct","EstPnL","Notes"];
  const rows = trades.map(t => [
    csvJournalText(t.date), csvJournalText(t.ticker), csvJournalText(t.type), t.strike ?? "", csvJournalText(t.expiration),
    ...(t.type === "Stock" ? ["", "", "", ""] : [t.contracts || 1, t.premium || 0, getClosePremium(t).toFixed(4), getClosePct(t).toFixed(2)]),
    calculatePnL(t).toFixed(2), csvJournalText(t.notes)
  ]);
  const csv = [headers, ...rows]
    .map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `options-income-${currentAccount}-${todayStr()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- live alpaca watchlist ---------- */


let watchlist = [];
let quotes = {};
let flashDir = {};
let dpFlashSequence = 0;
const dpFlashTimers=new Map();
function dpPriceFlash(sym, dir) {
 const entry = {dir, id: ++dpFlashSequence}; flashDir[sym] = entry;
 clearTimeout(dpFlashTimers.get(sym));
 dpFlashTimers.set(sym,setTimeout(()=>{dpFlashTimers.delete(sym);if(flashDir[sym]===entry){delete flashDir[sym];renderWatchlist();}},750));
}
let socket = null;
let subscribedSyms = new Set();
let reconnectTimer = null;
let pollTimer = null;
let lastQuoteSync = 0;
let quoteRefresh = null;
let quoteRetryAt = 0;
let quotePending = false;
let quoteController = null;

function cleanSymbols(list) {
  const out = [];
  list.forEach(s => {
    s = String(s).trim().toUpperCase().replace(/^.*:/, "");
    if (/^[A-Z0-9.\-]{1,16}$/.test(s) && !out.includes(s)) out.push(s);
  });
  return out.slice(0, 25);
}

function tradeSymbols() {
  const sorted = getTrades().slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return cleanSymbols(sorted.map(t => t.ticker || "")).slice(0, 12);
}

let dpWatchSource = null, dpWatchSymbols = [];
function getWatchSymbols() {
  if (dpWatchSource !== watchlist) { dpWatchSource = watchlist; dpWatchSymbols = cleanSymbols(watchlist); }
  return dpWatchSymbols.slice();
}

function watchIsOn() {
  if (!authorized) return false;
  return document.documentElement.getAttribute("data-watch") === "on";
}

function setLiveBadge(mode, label) {
  const el = document.getElementById("liveBadge");
  if (!el) return;
  const text = document.getElementById("dpLiveText");
  if (text && text.textContent !== label) text.textContent = label;
  const nextClass = "live-pill" + (mode ? " " + mode : "") + (mode==="poll"&&label==="Alpaca quotes"?" v908-fresh":"");
  if (el.className !== nextClass) { el.className = nextClass; el.ariaDescription = label; }
}

function setWatch(on) {
  document.documentElement.setAttribute("data-watch", on ? "on" : "off");
  syncEyes();
  const btn = document.getElementById("watchBtn");
  if (btn) { btn.classList.remove("on"); btn.setAttribute("aria-expanded", String(on)); }
  renderWatchlist();
  syncWatchlistStream();
  updateCharts();
}

function toggleWatch() {
  if (!authorized) return;
  const on=!watchIsOn();
  if(!on&&watchEditing())toggleWatchEdit();
  const returnFocus=!on&&document.getElementById("watchPanel").contains(document.activeElement);
  setWatch(on);
  if(returnFocus)document.getElementById("dpResearchWatchToggle").focus();
  savePref(document.getElementById('proApp').hidden?'watchOpen':'marketWatchOpen',on);
}

function watchEditing(){return document.getElementById('watchEdit').classList.contains('open');}
function toggleWatchEdit(){
 const box=document.getElementById('watchEdit'); const opening=box.classList.toggle('open');
 document.querySelector('#watchPanel .dp-add').setAttribute('aria-expanded',String(opening));
 document.getElementById('watchList')._watchKey=null; renderWatchlist();
 if(opening) document.getElementById('symbolSearch').focus();
 else {clearTimeout(symbolSearchTimer); symbolSearchController?.abort(); ++searchSeq; search.value=''; results.replaceChildren();}
}
function persistWatchlist(list, refresh=true){
 if(!authorized || !dataRef || auth.currentUser?.uid!==activeUid)return false;
 const next=cleanSymbols(list); watchlist=next;
 dataRef.child('watchlist').set(next.length?next:{empty:true}).catch(err=>{setStatus('Error saving');toast('Watchlist could not be saved.');console.error(err);});
 renderWatchlist(); syncWatchlistStream(); if(refresh)refreshQuotes(true); return true;
}
function addWatchSymbol(sym){const list=getWatchSymbols();if(list.includes(sym))return false;if(list.length>=25){toast('Watchlist limit: 25 symbols.');return false;}return persistWatchlist([...list,sym]);}
function removeWatchSymbol(sym){persistWatchlist(getWatchSymbols().filter(s=>s!==sym));}
async function resetWatchlist(){if(await dpDialog('Replace your watchlist with tickers from your trades?')){persistWatchlist(tradeSymbols());search.oninput();}}
function moveWatchSymbol(sym,target,after=false){const list=getWatchSymbols();if(sym===target||!list.includes(sym)||!list.includes(target))return;const next=list.filter(s=>s!==sym);next.splice(next.indexOf(target)+(after?1:0),0,sym);persistWatchlist(next,false);}
// Explicit account-vault preview. No saved credential material is sent to this browser.
const dpVaultPreview=new URLSearchParams(location.search).get('vault')!=='device';
const dpVaultApi='https://dpcapitalvaultpilot-yb2ljno5wq-uc.a.run.app';
const dpVaultRelay='wss://dp-capital-vault-relay-pilot-yb2ljno5wq-uc.a.run.app/stream';
const dpVaultMarker='account-vault-verified-placeholder';
let dpVaultState=null;
function dpVaultEligible(){return !!(dpVaultPreview&&authorized&&activeUid&&auth.currentUser?.uid===activeUid&&dpVaultState?.uid===activeUid);}
function dpVaultUsing(provider){return !!(dpVaultEligible()&&dpVaultState.providers?.[provider]?.saved===true&&dpVaultState.selected?.[provider]===true);}
function dpVaultProvider(path){return path==='grok-research'||path==='grok-connect'?'grok':path.startsWith('finn-')?'finnhub':path==='claude-connect'||path==='advanced-research'?'claude':['market','intraday','overview','quotes','search','options','contract-metadata','earnings-reaction'].includes(path)?'alpaca':null;}
function dpCredentials(){return {finnhubKey:document.getElementById('paFinnKey')?.value.trim()||'',alpacaKey:document.getElementById('paAlpacaKey')?.value.trim()||'',alpacaSecret:document.getElementById('paAlpacaSecret')?.value.trim()||'',feed:document.getElementById('dpFeed')?.value||'iex',environment:document.getElementById('dpEnv')?.value||'paper'};}
const dpOverviewDefaults=[['SPY','S&P 500 proxy'],['QQQ','Nasdaq-100 proxy'],['BTC/USD','Bitcoin · Coinbase'],['ETH/USD','Ethereum · Coinbase']];
function dpOverviewNormalize(raw){
 const defaults=()=>dpOverviewDefaults.map(row=>row.slice());
 try{if(typeof raw==='string')raw=JSON.parse(raw);}catch{return defaults();}
 if(!Array.isArray(raw)||raw.length!==4)return defaults();
 const seen=new Set(),out=[];
 for(const row of raw){if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||typeof row[1]!=='string')return defaults();const t=row[0].trim().toUpperCase(),n=row[1].trim().slice(0,100);if(!/^[A-Z][A-Z0-9.\-]{0,15}$/.test(t)&&!['BTC/USD','ETH/USD'].includes(t))return defaults();if(seen.has(t))return defaults();seen.add(t);out.push([t,n||t]);}
 return out;
}
function dpOverviewSelection(){return dpOverviewNormalize(authorized?prefs.marketOverview:null);}
function dpOverviewStockSymbols(){return dpOverviewSelection().map(x=>x[0]).filter(t=>!t.includes('/'));}
function dpOverviewCryptoPairs(){return dpOverviewSelection().map(x=>x[0]).filter(t=>['BTC/USD','ETH/USD'].includes(t));}
function dpPollingSymbols(){const app=document.getElementById('proApp'),selected=document.getElementById('paTarget')?.dataset.resolved||'';return [...new Set([...(!app?.hidden&&/^[A-Z][A-Z0-9.\-]{0,15}$/.test(selected)?[selected]:[]),...(!app?.hidden?dpOverviewStockSymbols():[]),...(watchIsOn()?getWatchSymbols():[])])].slice(0,30);}
let v105FinnEnabled=false;function dpHasFinn(){return v105FinnEnabled&&(dpVaultUsing('finnhub')||!!dpCredentials().finnhubKey);}
let v105AlpacaEnabled=false;function dpHasKeys(){const c=dpCredentials();return v105AlpacaEnabled&&(dpVaultUsing('alpaca')||!!(c.alpacaKey&&c.alpacaSecret));}
let dpCredentialGeneration=0,dpAlpacaGeneration=0,dpBackoff=0;const dpInvalidTrades=new Map();
// Coalesce concurrent Firebase token lookups only while in flight. Firebase retains
// responsibility for token expiry/refresh; no tokens are persisted by the dashboard.
let dpTokenFlight=null;
function dpProviderToken(user){
 if(dpTokenFlight?.user===user)return dpTokenFlight.promise;
 const flight={user,promise:null};
 flight.promise=Promise.resolve().then(()=>user.getIdToken()).finally(()=>{if(dpTokenFlight===flight)dpTokenFlight=null;});
 dpTokenFlight=flight;return flight.promise;
}
async function dpApi(path,options={},admit=null){const u=auth.currentUser;if(!authorized||!u||u.uid!==activeUid)throw Error('Sign in to your account first.');const token=await dpProviderToken(u);if(!authorized||auth.currentUser?.uid!==u.uid||activeUid!==u.uid)throw Error('Account changed.');if(admit&&!admit())throw Error('Account or credentials changed.');const body=typeof options.body==='string'?JSON.parse(options.body):null;const saved=body?.useSavedCredentials===true;if(saved&&!dpVaultUsing(dpVaultProvider(path)))throw Error('Saved connection unavailable for this account.');const vaultRoute=['vault-status','vault-save','vault-forget'].includes(path);if(vaultRoute&&path!=='vault-status'&&!dpVaultEligible())throw Error('Account storage unavailable.');const endpoint=(path==='grok-connect'||saved||(dpVaultPreview&&vaultRoute))?dpVaultApi:dpProductionApi;return fetch(endpoint+'/'+path,{...options,cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,...(options.headers||{})}});}
// Keep capacity for interactive requests. A local delay is not a provider failure.
// Keep the 42-symbol REST ceiling intact. Search and foreground metadata
// share twelve extra slots. Cached relay lookups are tracked separately.
let dpFinnForeground=[],dpFinnConservativeUntil=0,dpFinnSnapshots=[];
// The authenticated valuation relay has its own scoped 30-minute cache and
// provider budget. Charge one relay lookup for a selected snapshot, and
// restore worst-case accounting after a partial response or provider failure.
function dpFinnFeedback(path,failed){
 if(failed&&['finn-valuation','finn-earnings'].includes(path))dpFinnConservativeUntil=Date.now()+60000;
}
function dpFinnReserve(path,selected,now){
 dpFinnForeground=dpFinnForeground.filter(at=>at<=now&&now-at<60000);
 v106PollSpend=v106PollSpend.filter(at=>at<=now&&now-at<60000);
 // Selected lookups can hit the server cache even when the polling
 // allocation is exhausted. Bound probes independently, never prefetch,
 // and fall back to full accounting on any incomplete provider response.
 dpFinnSnapshots=dpFinnSnapshots.filter(at=>at<=now&&now-at<60000);
 if(selected&&now>=dpFinnConservativeUntil&&now>=quoteRetryAt&&
    (path==='finn-valuation'||path==='finn-earnings')&&dpFinnSnapshots.length<36){
  dpFinnSnapshots.push(now);
  return 0;
 }
 const cost=path==='finn-valuation'&&(!selected||now<dpFinnConservativeUntil)?3:1;
 // A resolved symbol search only supplies an optional display label.
 const limit=path==='finn-search'?(selected?30:41):selected?39:30;
 const interactive=limit>30;
 const extra=interactive?Math.min(cost,12-dpFinnForeground.length):0;
 // Polling can already exceed the shared admission threshold. A fully
 // reserved foreground request adds nothing to that pool.
 const excess=cost===extra?0:v106PollSpend.length+cost-extra-limit;
 const ready=excess>0?[...v106PollSpend].sort((a,b)=>a-b)[excess-1]+60000:now;
 const needed=Math.min(cost-extra,excess);
 const freed=interactive&&needed>0&&needed<=dpFinnForeground.length?dpFinnForeground[needed-1]+60000:Infinity;
 const delay=Math.max(Math.min(ready,freed),quoteRetryAt)-now;
 if(delay>0)return delay;
 dpFinnForeground.push(...Array(extra).fill(now));
 v106PollSpend.push(...Array(cost-extra).fill(now));
 return 0;
}
async function dpMarket(path,data,signal){const generation=dpCredentialGeneration,alpacaGeneration=dpAlpacaGeneration,isFinn=path.startsWith('finn-'),uid=activeUid;const current=()=>authorized&&auth.currentUser?.uid===uid&&uid===activeUid&&generation===dpCredentialGeneration&&(isFinn||alpacaGeneration===dpAlpacaGeneration);
// Quote batches and selected quotes reserve their symbol costs before dispatch.
if(isFinn&&path!=='finn-quotes'&&current()&&!signal?.aborted){
 const selected=data.target&&data.target===document.getElementById('paTarget')?.dataset.resolved;
 let delay=dpFinnReserve(path,selected,Date.now());
 // Keep the current autocomplete alive across a cooldown. New input aborts it.
 while(delay&&path==='finn-search'&&!selected&&signal){
  await new Promise(resolve=>{
   const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve();};
   const timer=setTimeout(done,delay);
   signal.addEventListener('abort',done,{once:true});
  });
  if(signal.aborted||!current())throw Error('Search changed.');
  delay=dpFinnReserve(path,selected,Date.now());
 }
 if(delay)throw Object.assign(Error('Finnhub busy. Retry in '+Math.ceil(delay/1000)+'s.'),{retryAfterMs:delay});
}
// A shared token lookup can outlive a credential edit. Recheck the captured provider scope before dispatch, not only after the response.
const r=await dpApi(path,{method:'POST',body:JSON.stringify({...(dpVaultUsing(dpVaultProvider(path))?{useSavedCredentials:true}:((path.startsWith('finn-'))?{finnhubKey:dpCredentials().finnhubKey}:(({finnhubKey,...rest})=>rest)(dpCredentials()))),...data}),signal},current);let d;try{d=await r.json()}catch{const e=Error('Market data backend unavailable. Check the live backend configuration.');if(!r.ok)e.httpStatus=r.status;throw e;}if(!current())throw Error('Account or credentials changed.');dpFinnFeedback(path,!r.ok||!d||d.retryable===true);if(!r.ok){const e=Error(typeof d?.error==='string'&&d.error?d.error:'Market data unavailable.');e.httpStatus=r.status;throw e;}if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Market data backend returned an invalid response.');return d;}
const dpQuoteDayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});function dpQuoteDay(stamp=Date.now()){return dpQuoteDayFormat.format(stamp);}
// Account-scoped, display-only last-reported prices, kept across tabs until sign-out. Never imported into the quote or research engine.
const dpWatchCacheMaxAge=7*86400000;
let dpWatchCacheUid=null,dpWatchCache=Object.create(null);
function dpWatchCacheEntry(q,now=Date.now()){
 if(!q||!/^Finnhub stock (quote|trade)$/.test(q.source||'')||!Number.isFinite(q.price)||q.price<=0||!Number.isFinite(q.updatedAt)||now-q.updatedAt < -1000||now-q.updatedAt>dpWatchCacheMaxAge)return null;
 const pc=Number.isFinite(q.prevClose)&&q.prevClose>0?q.prevClose:null,change=pc===null?NaN:q.price-pc;
 return {price:q.price,prevClose:pc,change,pct:pc===null?NaN:100*change/pc,updatedAt:q.updatedAt,source:q.source,cached:true};
}
function dpWatchCacheRead(){
 const uid=authorized&&activeUid&&auth.currentUser?.uid===activeUid?activeUid:null;
 if(uid!==dpWatchCacheUid){dpWatchCacheUid=uid;dpWatchCache=Object.create(null);if(uid)try{const saved=JSON.parse(localStorage.getItem('dpWatchLast:v2:'+uid)||'{}');for(const sym of Object.keys(saved).slice(0,30)){const q=dpWatchCacheEntry(saved[sym]);if(/^[A-Z0-9.\-]{1,16}$/.test(sym)&&q)dpWatchCache[sym]=q;}}catch{}}
 return dpWatchCache;
}
function dpWatchCacheWrite(cache){if(dpWatchCacheUid&&authorized&&activeUid===dpWatchCacheUid&&auth.currentUser?.uid===activeUid)try{localStorage.setItem('dpWatchLast:v2:'+activeUid,JSON.stringify(cache));}catch{}}
function dpWatchCacheSave(){
 if(!authorized||!activeUid||auth.currentUser?.uid!==activeUid||!dpHasFinn())return;
 const symbols=[...new Set([...getWatchSymbols(),...dpOverviewStockSymbols()])].slice(0,30);if(!symbols.length)return;
 const prior=dpWatchCacheRead(),next=Object.create(null);
 for(const sym of symbols){const q=dpWatchCacheEntry(quotes[sym])||dpWatchCacheEntry(prior[sym]);if(q&&!dpInvalidTrades.has(sym))next[sym]=q;}
 dpWatchCache=next;dpWatchCacheWrite(next);
}
function dpWatchCacheClear(){if(activeUid)try{localStorage.removeItem('dpWatchLast:v2:'+activeUid);}catch{}dpWatchCacheUid=null;dpWatchCache=Object.create(null);}
function dpWatchCacheRemove(sym){const cache=dpWatchCacheRead();if(Object.prototype.hasOwnProperty.call(cache,sym)){delete cache[sym];dpWatchCacheWrite(cache);}}
function dpSharedQuote(sym){const q=quotes[sym];return q?{symbol:sym,price:q.price,asOf:q.asOf,previousClose:q.prevClose,source:q.source}:null;}
function dpPublishQuotes(incoming,stream=false){const accepted={},symbols=new Set(dpPollingSymbols()),day=dpQuoteDay();for(const [sym,q] of Object.entries(incoming||{})){if((q?.symbol!=null&&q.symbol!==sym)||!symbols.has(sym)||!/^Finnhub stock (quote|trade)$/.test(q?.source||''))continue;const stamp=Date.parse(q?.asOf),prev=quotes[sym],invalid=dpInvalidTrades.get(sym);if(invalid!=null&&stamp<=invalid)continue;if(!Number.isFinite(stamp)||stamp>Date.now()+1000||!Number.isFinite(q.price)||q.price<=0)continue;if(invalid!=null&&stamp>invalid)dpInvalidTrades.delete(sym);const pc=Number.isFinite(q.previousClose)&&q.previousClose>0?q.previousClose:prev?.baselineDay===day?prev.prevClose:null;if(prev&&(prev.updatedAt>stamp||(!stream&&prev.updatedAt===stamp&&prev.source==='Finnhub stock trade'))){if(!stream&&Number.isFinite(pc)&&pc!==prev.prevClose){prev.prevClose=pc;prev.baselineDay=day;prev.change=prev.price-pc;prev.pct=100*prev.change/pc;accepted[sym]=dpSharedQuote(sym);}continue;}if(prev&&prev.updatedAt===stamp&&prev.price===q.price&&prev.prevClose===pc&&(!stream||prev.source===q.source))continue;const visible=watchPrice(sym),change=pc>0?q.price-pc:NaN;quotes[sym]={price:q.price,prevClose:pc,baselineDay:day,change,pct:Number.isFinite(change)?100*change/pc:NaN,updatedAt:stamp,asOf:q.asOf,source:q.source};if(visible&&stamp>visible.updatedAt&&Date.now()-stamp<60000&&fmtPrice(visible.price)!==fmtPrice(q.price))dpPriceFlash(sym,q.price>visible.price?'up':'dn');accepted[sym]=dpSharedQuote(sym);}
 if(Object.keys(accepted).length){renderWatchlist();if(stream)dpQueueMarketQuotes(accepted);else document.dispatchEvent(new CustomEvent('dpMarketQuotes',{detail:accepted}));}}
// Finnhub owns analytical quotes. A connected socket is not a freshness guarantee.
let dpStreamTimer=null,dpStreamFrame=null,dpStreamBatch={},finnSocket=null,finnSubs=new Set(),finnRetry=0,finnFailures=0,finnLastEvent=0,finnLastTrade=new Map(),finnSubscribedAt=new Map(),finnCryptoSymbol={},finnCryptoFlight={},finnCryptoAt={},finnPollAt=new Map(),finnBtcBaseline={},finnBtcBaselineAt={},finnEpoch=0,finnLastREST=0,finnSocketOpenedAt=0;let v106PollSpend=[],v106SevereSince=0;
function finnState(state,msg){const top=document.getElementById('dpFinnTop'),detail=document.getElementById('dpFinnStatus');if(top){top.dataset.state=state;top.ariaDescription=msg;}if(detail)detail.textContent=msg;}
let finnRelayReady=false,finnVerifying=false;
// Watchlist only. Keep the Finnhub quote contract for analysis and charts.
// The vault can request snapshots without exposing credentials to the browser.
const alpacaRows=new Map();
let watchSession=null,watchRateLimit=null;
function stopWatchAlpaca(){
 // Explicit provider rate feedback belongs to the credential scope, not a
 // transient watch session. Never retain it across a different user or key.
 if(watchRateLimit&&(!authorized||auth.currentUser?.uid!==activeUid||watchRateLimit.uid!==activeUid||watchRateLimit.generation!==dpAlpacaGeneration))watchRateLimit=null;
 const old=watchSession;
 watchSession=null;
 if(old?.wake)clearTimeout(old.wake);
 old?.controller?.abort();
 old?.stream?.stop();
 alpacaRows.clear();
}
function watchPrice(sym){
 const finn=quotes[sym],row=alpacaRows.get(sym);
 const iex=watchSession?.feed==='iex',close=watchSession?.closes.get(sym);
 const baseline=finn&&finn.baselineDay===watchSession?.day&&finn.prevClose>0?finn.prevClose:null;
 // A trade can outrun its baseline. Keep the winning price and only enrich
 // the watchlist view, never the shared analytical quote.
 if(!row||finn?.updatedAt>row.updatedAt||(iex&&finn?.updatedAt===row.updatedAt)){
  if(!finn||baseline||!close||finn.baselineDay!==watchSession.day)return finn;
  if(close.trade!==finn){
   const change=finn.price-close.value;
   close.trade=finn;
   close.view={...finn,prevClose:close.value,change,pct:100*change/close.value};
  }
  return close.view;
 }
 const alpacaClose=close?.value??row.previousClose;
 const pc=iex?(baseline??alpacaClose):(alpacaClose??baseline);
 if(pc!==row.prevClose){
  row.prevClose=pc;
  row.change=pc>0?row.price-pc:NaN;
  row.pct=pc>0?100*row.change/pc:NaN;
 }
 return row;
}
function syncWatchAlpaca(){
 const {feed}=dpCredentials(),iex=feed==='iex';
 if((!iex&&feed!=='sip')||!dpHasKeys()||!watchIsOn()||!v105Regular()){
  if(watchSession)stopWatchAlpaca();
  return;
 }
 const symbols=getWatchSymbols().filter(s=>/^[A-Z][A-Z0-9.\-]{0,15}$/.test(s));
 if(!symbols.length){stopWatchAlpaca();return;}
 const vault=dpVaultUsing('alpaca'),uid=activeUid,generation=dpAlpacaGeneration;
 const label=iex?'IEX':'SIP',expected=iex?'Alpaca IEX (single exchange)':'Alpaca SIP';
 const day=dpQuoteDay(),id=JSON.stringify([uid,generation,vault,feed,day,symbols]),now=Date.now(),scope=JSON.stringify([vault,feed]);
 if(watchRateLimit&&(watchRateLimit.uid!==uid||watchRateLimit.generation!==generation||watchRateLimit.scope!==scope||now>=watchRateLimit.until))watchRateLimit=null;
 if(watchSession?.id!==id){
  stopWatchAlpaca();
  watchSession={id,feed,notes:new Map(),closes:new Map(),day,stream:vault||iex?null:DPV9.createStream(),retry:watchRateLimit?.until??0};
  if(watchSession.retry>now){watchSession.status=`${label} rate limited (429)`;for(const s of symbols)watchSession.notes.set(s,watchSession.status);}
 }
 const session=watchSession;
 const active=()=>session===watchSession&&authorized&&uid===activeUid&&auth.currentUser?.uid===uid&&
  generation===dpAlpacaGeneration&&v105AlpacaEnabled&&vault===dpVaultUsing('alpaca')&&!document.hidden&&watchIsOn();
 function receive(sym,q){
  if(!active()||!symbols.includes(sym)||!q||(q.symbol!=null&&q.symbol!==sym))return;
  const t=Date.parse(q.asOf),age=Date.now()-t,old=alpacaRows.get(sym);
  if(!Number.isFinite(t)||age<0||age>15000||!Number.isFinite(q.price)||q.price<=0||
     t<=(session.invalid?.get(sym)??-Infinity))return;
  if(iex){
   const finn=quotes[sym];
   if(t<=(finn?.updatedAt??0)||t<=(old?.updatedAt??0)||Date.now()-finn?.updatedAt<3000)return;
  }
  if(t<(old?.updatedAt??0)||t<(quotes[sym]?.updatedAt??0)){
   if(old&&!old.previousClose&&Number.isFinite(q.previousClose)&&q.previousClose>0){
    old.previousClose=q.previousClose;
    renderWatchlist();
   }
   return;
  }
  const day=session.day,previousClose=Number.isFinite(q.previousClose)&&q.previousClose>0?q.previousClose:old?.day===day?old.previousClose:null;
  if(old?.updatedAt===t&&old.price===q.price&&old.previousClose===previousClose)return;
  const prev=watchPrice(sym);
  alpacaRows.set(sym,{price:q.price,updatedAt:t,source:q.source,day,previousClose});
  if(prev&&fmtPrice(prev.price)!==fmtPrice(q.price))dpPriceFlash(sym,q.price>prev.price?'up':'dn');
  renderWatchlist();
 }
 session.stream?.sync({uid,generation,feed:'sip',key:dpCredentials().alpacaKey,secret:dpCredentials().alpacaSecret,symbols,active,receive,
  invalidate(sym,t){
   if(!active())return;
   (session.invalid??=new Map()).set(sym,t);
   if(alpacaRows.get(sym)?.updatedAt===t){alpacaRows.delete(sym);renderWatchlist();}
  }});
 if(session.controller||session.wake||now<session.retry)return;
 // Don't spend a snapshot slot on a fresh Finnhub trade. The server caches
 // snapshots for 3 seconds from receipt, not from the browser's request.
 const needed=symbols.filter(s=>{
  const q=quotes[s];
  // Include active trades without a previous close in the same batch.
  if(!(q?.baselineDay===day&&q.prevClose>0)&&!session.closes.has(s))return true;
  if(q&&(iex||q.source==='Finnhub stock trade')&&now-q.updatedAt>=-1000&&now-q.updatedAt<3000){
   session.notes.set(s,label+' check skipped · recent Finnhub price');
   return false;
  }
  return !session.stream?.ready||!alpacaRows.get(s)?.previousClose||now-alpacaRows.get(s).updatedAt>=6000;
 });
 if(!needed.length){
  session.status=`No ${label} snapshot needed`;
  return;
 }
 const controller=session.controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),8000);
 session.status??=`Checking ${label} snapshots`;
 dpMarket('quotes',{symbols:needed},controller.signal).then(data=>{
  if(!active()||controller.signal.aborted||dpQuoteDay()!==session.day)return;
  let valid=0,fresh=0;
  for(const s of needed){
   const q=data.quotes?.[s];
   if(!q){session.notes.set(s,`${label} snapshot missing`);continue;}
   if(q.source!==expected||(q.symbol!=null&&q.symbol!==s)||!Number.isFinite(q.price)||q.price<=0||!Number.isFinite(Date.parse(q.asOf))){
    session.notes.set(s,`Invalid ${label} snapshot`);continue;
   }
   valid++;
   const stamp=Date.parse(q.asOf),age=Date.now()-stamp;
   // A quiet exchange may have an older last trade and a valid previous
   // daily close. Never promote its stale trade to the current price.
   if(age>=0&&Number.isFinite(q.previousClose)&&q.previousClose>0&&
      session.closes.get(s)?.value!==q.previousClose&&dpQuoteDay(stamp)===session.day){
    session.closes.set(s,{value:q.previousClose});
   }
   if(age>=0&&age<=15000)fresh++;
   session.notes.set(s,age<0?`${label} timestamp ahead of device clock`:
    `Last ${label} snapshot · trade age at receipt `+(age/1000).toFixed(1)+' s'+
    (age>15000?' (too old)':Date.parse(q.asOf)<quotes[s]?.updatedAt?' (Finnhub newer)':''));
   receive(s,q);
  }
  session.status=valid?(`${label} snapshots: `+fresh+'/'+needed.length+' fresh'):`No valid ${label} snapshots`;
 }).catch(e=>{
  // The vault wraps upstream HTTP errors in a 503. Never display raw error bodies.
  const upstream=/^Provider HTTP (401|403|429)\b/.exec(e?.message||'');
  const code=upstream?Number(upstream[1]):e?.httpStatus;
  session.status=controller.signal.aborted?`${label} request timed out`:
   code===429?`${label} rate limited (429)`:code===403||code===401?`${label} access denied (`+code+')':
   `${label} snapshots unavailable`+(Number.isInteger(code)?' (HTTP '+code+')':'');
  for(const s of needed)session.notes.set(s,session.status);
  session.retry=Date.now()+([401,403,429].includes(code)?120000:30000);
  if(code===429&&active()&&!controller.signal.aborted)watchRateLimit={uid,generation,scope,until:session.retry};
 }).finally(()=>{
  clearTimeout(timer);
  session.controller=null;
  if(!active())return;
  renderWatchlist();
  if(session.retry>Date.now())return;
  session.wake=setTimeout(()=>{
   session.wake=null;
   if(active())syncWatchAlpaca();
  },3100);
 });
}
const finnRepairAt=new Map(),dpFinnStartupClaims=new Map();
// Resolve priority at dispatch time so navigation and ticker edits clear it.
function dpFocusedTicker(){
 if(document.hidden||document.getElementById('proApp')?.hidden||
    document.querySelector('#proApp [data-page=market]')?.hidden!==false)return '';
 return document.getElementById('paTarget')?.dataset?.resolved||'';
}
let dpMarketQuoteDue=0;
let dpMarketQuoteTimer=null,dpMarketQuoteLastAt=0,dpMarketQuoteSymbols=new Set();
function dpQueueMarketQuotes(accepted){
 for(const sym of Object.keys(accepted))dpMarketQuoteSymbols.add(sym);
 const now=Date.now(),focused=dpFocusedTicker();
 const cadence=focused&&dpMarketQuoteSymbols.has(focused)?24:80;
 const due=Math.max(now+cadence-1,dpMarketQuoteLastAt+cadence);
 if(dpMarketQuoteTimer!==null){
  if(dpMarketQuoteDue<=due)return;
  clearTimeout(dpMarketQuoteTimer);
 }
 dpMarketQuoteDue=due;
 const epoch=finnEpoch;
 dpMarketQuoteTimer=setTimeout(()=>{
  dpMarketQuoteTimer=null;const symbols=dpMarketQuoteSymbols;dpMarketQuoteSymbols=new Set();
  if(epoch!==finnEpoch||!authorized)return;
  const detail={};for(const sym of symbols){const q=dpSharedQuote(sym);if(q)detail[sym]=q;}
  if(Object.keys(detail).length){dpMarketQuoteLastAt=Date.now();document.dispatchEvent(new CustomEvent('dpMarketQuotes',{detail}));}
 },due-now);
}
let dpCryptoStreamFrame=null,dpCryptoStreamBatch={};
function finnClearTradeBatch(){
 clearTimeout(dpStreamFrame);dpStreamFrame=null;dpStreamBatch={};
 clearTimeout(dpCryptoStreamFrame);dpCryptoStreamFrame=null;dpCryptoStreamBatch={};
}

function finnClose(retry=false){finnRelayReady=false;finnClearTradeBatch();if(finnSocket){const w=finnSocket;finnSocket=null;w.onopen=w.onmessage=w.onclose=w.onerror=null;try{w.close()}catch{}}finnSubs.clear();finnLastTrade.clear();finnSubscribedAt.clear();finnRepairAt.clear();finnLastEvent=0;finnSocketOpenedAt=0;if(retry){finnFailures=Math.min(5,finnFailures+1);finnRetry=Date.now()+Math.min(30000,1000*2**finnFailures)+Math.random()*500;}}
function dpStopStreams(){stopWatchAlpaca();finnVerifying=false;++finnEpoch;finnClose();clearInterval(dpStreamTimer);dpStreamTimer=null;clearTimeout(dpMarketQuoteTimer);dpMarketQuoteTimer=null;dpMarketQuoteLastAt=0;dpMarketQuoteSymbols.clear();finnCryptoSymbol={};finnCryptoFlight={};finnCryptoAt={};finnBtcBaseline={};finnBtcBaselineAt={};finnPollAt.clear();dpFinnStartupClaims.clear();finnRetry=0;finnFailures=0;finnLastREST=0;v106PollSpend=[];dpFinnForeground=[];dpFinnConservativeUntil=0;dpFinnSnapshots=[];v106SevereSince=0;finnState('off','Finnhub disconnected');}
function dpInvalidateTrade(sym,time){const prev=quotes[sym];if(prev&&prev.updatedAt>time)return;dpInvalidTrades.set(sym,time);delete quotes[sym];dpWatchCacheRemove(sym);document.dispatchEvent(new CustomEvent('dpTradeInvalidated',{detail:sym}));renderWatchlist();}
function finnPublishCrypto(pair,q){if(!q)return;const prev=quotes[pair];if(q.previousClose>0){finnBtcBaseline[pair]=q.previousClose;finnBtcBaselineAt[pair]=Date.now();}if(prev&&Date.parse(q.asOf)<prev.updatedAt){if(finnBtcBaseline[pair]>0)document.dispatchEvent(new CustomEvent('dpCryptoTrade',{detail:{pair,...prev,previousClose:finnBtcBaseline[pair]}}));return;}const pc=Date.now()-finnBtcBaselineAt[pair]<300000?finnBtcBaseline[pair]:null;quotes[pair]={...q,previousClose:pc,updatedAt:Date.parse(q.asOf)};document.dispatchEvent(new CustomEvent('dpCryptoTrade',{detail:{pair,...quotes[pair]}}));}
async function finnCryptoPair(pair,manual=false){if(!authorized||!dpHasFinn()||document.hidden||document.getElementById('proApp').hidden||document.querySelector('#proApp [data-page=market]')?.hidden)return;if(finnCryptoFlight[pair])return finnCryptoFlight[pair];const now=Date.now(),q=quotes[pair],fresh=q&&now-q.updatedAt<15000;if(!manual&&now-(finnCryptoAt[pair]||0)<(fresh?120000:20000))return;const epoch=finnEpoch,uid=activeUid;finnCryptoAt[pair]=now;const p=(async()=>{try{const r=await dpMarket('finn-crypto',{snapshot:true,pair});if(epoch!==finnEpoch||uid!==activeUid)return;finnCryptoSymbol[pair]=r.symbol||'';if(r.quote){const live=quotes[pair];if(live&&live.source?.endsWith('trade')&&Date.now()-live.updatedAt<20000){if(r.quote.previousClose>0){finnBtcBaseline[pair]=r.quote.previousClose;finnBtcBaselineAt[pair]=Date.now();finnPublishCrypto(pair,{...live,previousClose:finnBtcBaseline[pair]});}}else finnPublishCrypto(pair,r.quote);}if(r.warning){document.getElementById('dpOverview').ariaDescription=r.warning;finnCryptoAt[pair]=Date.now()+240000;}}catch{}})();finnCryptoFlight[pair]=p;try{await p}finally{if(finnCryptoFlight[pair]===p)finnCryptoFlight[pair]=null;}}
function finnCrypto(manual=false){return Promise.all(dpOverviewCryptoPairs().map(pair=>finnCryptoPair(pair,manual)));}
const v105SessionFormat=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function v105Regular(now=Date.now()){const a=Object.fromEntries(v105SessionFormat.formatToParts(now).map(x=>[x.type,x.value]));const m=Number(a.hour)*60+Number(a.minute);return !['Sat','Sun'].includes(a.weekday)&&m>=570&&m<960;}
function v105Fresh(q,now=Date.now()){return !!q&&Number.isFinite(q.updatedAt)&&now-q.updatedAt>=-1000&&now-q.updatedAt<60000;}
// Selection and fallback share a symbol while either quote request is in flight.
let dpSelectionFinnFlight=null,dpQuoteRefreshSymbols=null;
let dpQuoteWarmupAt=-Infinity;
function dpBackgroundCapacity(now,spent,conservativeUntil=0){
 // Leave room for selected details through the first minute-long retry.
 // Existing socket subscriptions and the provider-wide cooldown are unchanged.
 const remaining=(conservativeUntil&&now<conservativeUntil+5000?12:30)-spent;
 const elapsed=now-dpQuoteWarmupAt;
 // Verification starts six symbols. Only admit six more per three-second
 // tick, including forced refreshes, until normal polling takes over.
 if(elapsed<0||elapsed>=15000)return remaining;
 return Math.min(6,6*(1+Math.floor(elapsed/3000))-spent,remaining);
}
// A failed background batch should pause polling, not unrelated selections.
// Provider-wide rate limits still apply to every caller through quoteRetryAt.
let pollRetryAt=0;
// On a non-trading date a verified last-session print will not advance.
// Keep missing prices, missing baselines and out-of-date sessions eligible.
function dpClosedQuoteChecked(q,now){
 const cal=globalThis.dpExchange;
 if(!q||!(q.price>0&&q.prevClose>0)||!Number.isFinite(q.updatedAt)||q.updatedAt>now||!cal)return false;
 const state=cal.state(now);
 if(state.market!=='closed'||q.baselineDay!==state.day)return false;
 const last=cal.expectedCompleted(now,1)?.[0];
 return !!last&&cal.state(q.updatedAt).day===last;
}
async function refreshQuotes(force=false){
 if(!authorized||!dpHasFinn()||document.hidden||Date.now()<Math.max(pollRetryAt,quoteRetryAt))return;
 const all=dpPollingSymbols();if(!all.length)return;if(quoteRefresh)return quoteRefresh;
 const selected=dpSelectionFinnFlight;
 if(selected?.active()){const i=all.indexOf(selected.symbol);if(i>=0)all.splice(i,1);}
 if(!all.length)return;
 const now=Date.now();if(now-lastQuoteSync<2000)return;
 v106PollSpend=v106PollSpend.filter(t=>now-t<60000);
 const batches=[],attempted=new Set(),day=dpQuoteDay(),regular=v105Regular(now);
 // Leave twelve calls for selection, search and cold stock details.
 let remaining=dpBackgroundCapacity(now,v106PollSpend.length,dpFinnConservativeUntil);
 // Preallocate the shared rolling request budget before starting any parallel work.
 // The existing planner still enforces its twelve-symbol batch cap and per-symbol cooldowns.
 for(let i=0;i<3&&remaining>0;i++){
  const candidates=all.filter(sym=>!attempted.has(sym)&&(force||!dpClosedQuoteChecked(quotes[sym],now))&&(i===0||force||!Number.isFinite(quotes[sym]?.price)));
  const batch=DPV9.liveQuotePlan(candidates,quotes,finnPollAt,now,day,regular,remaining,force,finnSocket?.readyState===1&&finnRelayReady?finnLastTrade:null,i===0?dpFocusedTicker():null);
  if(!batch.length)break;
  batches.push(batch);remaining-=batch.length;for(const sym of batch)attempted.add(sym);
 }
 if(!batches.length)return;
 const controller=quoteController=new AbortController(),generation=dpCredentialGeneration,uid=activeUid,epoch=finnEpoch;
 const active=()=>authorized&&auth.currentUser?.uid===uid&&uid===activeUid&&generation===dpCredentialGeneration&&epoch===finnEpoch&&!controller.signal.aborted;
 lastQuoteSync=now;
 for(const sym of attempted){finnPollAt.set(sym,now);dpFinnStartupClaims.delete(sym);v106PollSpend.push(now);}
 const symbolFlights=dpQuoteRefreshSymbols=new Map();
 quoteRefresh=(async()=>{
  let limited=false,failed=false,success=false;
  const loadBatch=async symbols=>{
   try{
    const d=await dpMarket('finn-quotes',{symbols},controller.signal);
    if(!active())return;
    if(d.rateLimited){limited=true;quoteRetryAt=Math.max(quoteRetryAt,Date.now()+30000);}
    dpPublishQuotes(d.quotes);dpWatchCacheSave();success=true;
    if(Object.keys(d.quotes||{}).length)finnLastREST=Date.now();
   }catch(e){
    if(!active())return;
    failed=true;
    if(e?.httpStatus===429||/(?:429|rate.limit|too many requests|quota)/i.test(e?.message||'')){
     limited=true;
     quoteRetryAt=Math.max(quoteRetryAt,Date.now()+30000);
    }
   }
  };
  await Promise.all(batches.map(symbols=>{
   const flight={pending:loadBatch(symbols),active};
   for(const sym of symbols)symbolFlights.set(sym,flight);
   return flight.pending;
  }));
  if(!active())return;
  if(failed){
   dpBackoff=Math.min(5,dpBackoff+1);
   pollRetryAt=Date.now()+Math.min(120000,5000*2**dpBackoff);
   if(limited)quoteRetryAt=Math.max(quoteRetryAt,pollRetryAt);
   if(!success&&!(finnSocket?.readyState===1&&finnRelayReady))finnState('limited','REST fallback unavailable; reconnecting');
  }else if(success&&!limited)dpBackoff=0;
 })();
 try{await quoteRefresh}finally{quoteRefresh=null;dpQuoteRefreshSymbols=null;if(quoteController===controller)quoteController=null;}
}
window.addEventListener('pagehide',()=>{dpWatchCacheSave();dpStopStreams();});
function dpStreamTick(){const verified=dpHasFinn(),warming=finnVerifying&&dpVaultUsing('finnhub');
 if(!authorized||auth.currentUser?.uid!==activeUid||(!verified&&!warming)){dpStopStreams();return;}if(document.hidden)return;
 const gen=dpCredentialGeneration,uid=activeUid,epoch=finnEpoch,active=()=>authorized&&activeUid===uid&&auth.currentUser?.uid===uid&&gen===dpCredentialGeneration&&epoch===finnEpoch;
 const syms=dpPollingSymbols(),want=new Set([...syms,...(!document.getElementById('proApp').hidden&&!document.querySelector('#proApp [data-page=market]')?.hidden?dpOverviewCryptoPairs().map(pair=>finnCryptoSymbol[pair]).filter(Boolean):[])]),now=Date.now();
 if(!want.size){finnClose();return;}
 if(finnSocket&&((!finnRelayReady&&now-finnLastEvent>30000)||finnSocket.readyState>=2||(finnSocket.readyState===1&&now-finnLastEvent>(v105Regular(now)?60000:180000))))finnClose(true);
 if(!finnSocket&&now>=finnRetry){try{const relay=dpVaultUsing('finnhub'),w=new WebSocket(relay?dpVaultRelay:'wss://ws.finnhub.io?token='+encodeURIComponent(dpCredentials().finnhubKey));finnSocket=w;finnRelayReady=false;finnLastEvent=now;w.onopen=async()=>{if(!active()||w!==finnSocket)return;finnLastEvent=Date.now();if(relay){try{const token=await dpProviderToken(auth.currentUser);if(!active()||w!==finnSocket||!dpVaultUsing('finnhub')||w.readyState!==1)return;w.send(JSON.stringify({type:'auth',token}));}catch{if(active()&&w===finnSocket)finnClose(true);}return;}finnRelayReady=true;finnSocketOpenedAt=finnLastEvent;dpStreamTick();};w.onmessage=e=>{if(!active()||w!==finnSocket)return;let d;try{d=JSON.parse(e.data)}catch{return;}finnLastEvent=Date.now();if(d.type==='error'){finnClose(true);return;}if(relay&&!finnRelayReady){if(d.type==='ready'){finnRelayReady=true;finnSocketOpenedAt=finnLastEvent;dpStreamTick();}return;}if(finnSocketOpenedAt&&finnLastEvent-finnSocketOpenedAt>=30000)finnFailures=0;if(d.type!=='trade'||!Array.isArray(d.data))return;for(const r of d.data){if(!r||!finnSubs.has(r.s)||!Number.isFinite(r.p)||r.p<=0||!Number.isFinite(r.t)||r.t>Date.now()+1000||Date.now()-r.t>120000)continue;if(r.t<(finnLastTrade.get(r.s)||0))continue;finnLastTrade.set(r.s,r.t);const pair=Object.keys(finnCryptoSymbol).find(p=>finnCryptoSymbol[p]===r.s),sym=pair||r.s;const q={price:r.p,asOf:new Date(r.t).toISOString(),source:pair?'Finnhub Coinbase '+pair+' · trade':'Finnhub stock trade',previousClose:null};const pending=pair?dpCryptoStreamBatch:dpStreamBatch,prev=pending[sym];if(!prev||Date.parse(q.asOf)>=Date.parse(prev.asOf))pending[sym]=q;}if(dpStreamFrame===null&&Object.keys(dpStreamBatch).length)dpStreamFrame=setTimeout(()=>{dpStreamFrame=null;const batch=dpStreamBatch;dpStreamBatch={};if(active()&&w===finnSocket)dpPublishQuotes(batch,true);},1);if(dpCryptoStreamFrame===null&&Object.keys(dpCryptoStreamBatch).length)dpCryptoStreamFrame=setTimeout(()=>{dpCryptoStreamFrame=null;const batch=dpCryptoStreamBatch;dpCryptoStreamBatch={};if(active()&&w===finnSocket)for(const [pair,q] of Object.entries(batch))finnPublishCrypto(pair,q);},80);};w.onerror=w.onclose=()=>{if(w===finnSocket&&active())finnClose(true);};}catch{finnClose(true);}}
 // The relay handshake may overlap verification, but subscriptions and live state remain gated by a verified REST quote.
 if(!verified)return;
 syncWatchAlpaca();
 if(finnSocket?.readyState===1&&finnRelayReady){
  try{
   for(const sym of finnSubs)if(!want.has(sym)){finnSocket.send(JSON.stringify({type:'unsubscribe',symbol:sym}));finnSubs.delete(sym);finnSubscribedAt.delete(sym);finnRepairAt.delete(sym);finnLastTrade.delete(sym);}
   const focused=dpFocusedTicker();
   for(const sym of want){
    const subscribed=finnSubs.has(sym),last=finnLastTrade.get(sym)||0,q=quotes[sym];
    // Repair individual quiet subscriptions only if recent REST data actually
    // proves the stock traded; no repeated reconnects for inactive tickers.
    const since=finnSubscribedAt.get(sym)??now;
    const repair=subscribed&&v105Regular(now)&&now-Math.max(since,last)>=(sym===focused?6000:9000)&&
     now-(finnRepairAt.get(sym)??-Infinity)>=90000&&q?.source==='Finnhub stock quote'&&
     q.updatedAt>Math.max(since,last)&&now-q.updatedAt>=-1000&&now-q.updatedAt<15000;
    if(!subscribed||repair){
     if(repair){finnSocket.send(JSON.stringify({type:'unsubscribe',symbol:sym}));finnRepairAt.set(sym,now);}
     finnSocket.send(JSON.stringify({type:'subscribe',symbol:sym}));finnSubs.add(sym);finnSubscribedAt.set(sym,now);
    }
   }
  }catch{finnClose(true);}
 }
 const watched=getWatchSymbols(),regular=v105Regular(now),open=finnSocket?.readyState===1&&finnRelayReady,restOK=finnLastREST>0&&now-finnLastREST<120000;
 const alpacaCount=watchSession?watched.filter(s=>alpacaRows.has(s)&&watchPrice(s)===alpacaRows.get(s)&&v105Fresh(alpacaRows.get(s),now)).length:0;
 const displayed=alpacaCount?Object.fromEntries(watched.map(s=>[s,watchPrice(s)])):quotes;
 const health=DPV9.watchHealth({open,watched,quotes:displayed,now,regular,lastRest:finnLastREST,retrying:!!(finnRetry>now||finnSocket)});
 if(health.severe){if(!v106SevereSince)v106SevereSince=now;}else v106SevereSince=0;
 const grace=open&&health.severe&&health.recent>0&&now-v106SevereSince<15000;
 const streamed=watched.filter(sym=>Number.isFinite(finnLastTrade.get(sym))&&now-finnLastTrade.get(sym)>=-1000&&now-finnLastTrade.get(sym)<60000).length;
 const covered=alpacaCount?watched.filter(s=>v105Fresh(alpacaRows.get(s),now)||now-finnLastTrade.get(s)<60000).length:streamed;
 const mixed=open&&regular&&watched.length>0&&covered<Math.ceil(watched.length/2);
 const mode=mixed?'partial':grace?'stream':health.mode,label=mixed?'Delayed':grace?'Live':health.label;
 const feedName=dpCredentials().feed==='iex'?'IEX':'SIP';
 const alpacaStatus=!watchSession?feedName+' inactive':
  watchSession.stream?.ready?'SIP stream connected':watchSession.status||'No snapshot needed';
 const alpaca=document.getElementById('dpAlpacaTop');
 if(alpaca?.dataset?.state==='on'&&alpaca.ariaDescription?.startsWith('Historical data verified')){
  const title='Historical data verified · '+alpacaStatus+(watchSession?' · '+alpacaCount+'/'+watched.length+' rows on '+feedName:'');
  if(alpaca.ariaDescription!==title)alpaca.ariaDescription=title;
 }
 setLiveBadge(mode,label);const b=document.getElementById('liveBadge');if(b)b.ariaDescription=`${alpacaStatus} · ${health.fresh}/${watched.length} fresh prices · ${alpacaCount} via Alpaca ${feedName} · ${streamed}/${watched.length} Finnhub streamed trades updated within 60 seconds. ${open?'Connected; individual freshness tracked.':'Socket unavailable.'} ${regular?'':'Outside usual regular hours; last-reported prices.'}`;
 renderWatchlist();if(open)finnState('on','Finnhub WebSocket connected · individual quote freshness tracked separately');else if(restOK)finnState('limited','Finnhub REST fallback; streaming reconnecting');else finnState(finnRetry>now||finnSocket?'busy':'off','Finnhub streaming unavailable; reconnecting when permitted');finnCrypto();
}
function syncWatchlistStream(){if(authorized&&finnVerifying&&dpVaultUsing('finnhub')&&!dpHasFinn()){dpStreamTick();return;}if(!authorized||!dpHasFinn()||(!dpPollingSymbols().length&&document.getElementById('proApp').hidden)){clearInterval(pollTimer);pollTimer=null;quoteController?.abort();quotePending=false;dpStopStreams();return;}if(document.hidden)return;if(pollTimer===null){pollTimer=setInterval(()=>refreshQuotes(),3000);refreshQuotes(true);}dpStreamTick();if(dpStreamTimer===null)dpStreamTimer=setInterval(dpStreamTick,3000);}

function dpKeysChanged(){dpQuoteWarmupAt=-Infinity;dpStopStreams();dpInvalidTrades.clear();++dpCredentialGeneration;quoteController?.abort();symbolSearchController?.abort();++searchSeq;quotes={};lastQuoteSync=0;quoteRetryAt=0;pollRetryAt=0;dpBackoff=0;renderWatchlist();syncWatchlistStream();if(dpHasFinn())refreshQuotes(true);else setLiveBadge('disconnected','Finnhub key required');}
let dragSymbol = null;
let watchFrame = 0;
const dpLogoCache=new Map();
function dpLogo(symbol){
 const t=String(symbol||'').toUpperCase(),el=document.createElement('span');el.className='v908-logo';el.setAttribute('aria-hidden','true');el.dataset.symbol=t;
 const btc=t==='BTC/USD'||t==='BTC';el.textContent=btc?'₿':(['SPY','QQQ','DIA'].includes(t)?t:t.slice(0,3));if(btc)el.classList.add('v909-bitcoin');if(t==='ETH/USD'){el.classList.add('v909-ethereum');el.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path fill="#fff" d="M12 1 5 12l7 4 7-4zM5 13.5 12 23l7-9.5-7 4z"/><path fill="#a9b5ed" d="M12 1v15l7-4zM12 17.5V23l7-9.5z"/></svg>';}if(['SPY','QQQ','DIA'].includes(t))el.classList.add('v909-etf');
 if(!/^[A-Z0-9.\-]{1,16}$/.test(t)&&!btc)return el;
 const urls=btc?['https://logoapi.sh/crypto/BTC.svg']:['https://logoapi.sh/ticker/'+encodeURIComponent(t)+'.svg','https://logoapi.sh/icon/ticker/'+encodeURIComponent(t)+'.png'];
 const issuer={SPY:'ssga.com',DIA:'ssga.com',QQQ:'invesco.com'}[t];if(issuer)urls.push('https://logoapi.sh/'+issuer+'.svg');
 const entry=dpLogoCache.get(t);if(entry?.url===null&&Date.now()-entry.at<600000)return el;const known=entry?.url;
 const img=document.createElement('img');img.alt='';img.width=24;img.height=24;img.decoding='async';img.loading='eager';img.referrerPolicy='no-referrer';el.append(img);let index=known?Math.max(0,urls.indexOf(known)):0;
 const remember=v=>{if(dpLogoCache.size>=256)dpLogoCache.delete(dpLogoCache.keys().next().value);dpLogoCache.set(t,{url:v,at:Date.now()});};
 img.addEventListener('load',()=>{if(img.naturalWidth>0){remember(urls[index]);el.classList.add('has-logo');}else fail();});
 function fail(){if(++index<urls.length){img.src=urls[index];}else{remember(null);img.remove();}}
 img.addEventListener('error',fail);img.src=urls[index];return el;
}
function dpSetLogo(host,symbol){const current=host.querySelector(':scope > .v908-logo');if(current?.dataset.symbol===symbol)return;current?.remove();if(symbol)host.prepend(dpLogo(symbol));}
const dpPriceStates=new WeakMap();
function dpAnimateQuote(el,symbol,value,stamp,fresh=true){const old=dpPriceStates.get(el);if(!Number.isFinite(value)||!Number.isFinite(stamp)||!symbol){dpPriceStates.delete(el);el.classList.remove('dp-price-up','dp-price-dn');return;}if(old?.symbol===symbol&&stamp<old.stamp)return;dpPriceStates.set(el,{symbol,value,stamp});if(!fresh||!old||old.symbol!==symbol){el.classList.remove('dp-price-up','dp-price-dn');return;}if(stamp<=old.stamp||Math.round(old.value*100)===Math.round(value*100))return;el.classList.remove('dp-price-up','dp-price-dn');
 dpStartPriceFlash(el,value>old.value?'dp-price-up':'dp-price-dn');
}
// Alternate identical keyframes on consecutive flashes so the browser can
// restart the animation without a synchronous layout read.
function dpStartPriceFlash(el,cls){
 el.classList.toggle('dp-flash-alt');
 el.classList.add(cls);
}
const watchRows = new Map();
const watchRowTemplate = document.createElement('template');
watchRowTemplate.innerHTML = `<div class="quote-row" tabindex="0" data-stale="true">
  <div class="q-sym"><span class="watch-grip" draggable="true" tabindex="0" role="button" aria-description="Drag to reorder">⠿</span><span class="v910-ticker"></span></div>
  <div class="q-price" data-flash="">--</div>
  <div class="q-right"><div class="q-chg muted">—</div><div class="q-sub muted"></div></div>
</div>`;
const watchRemoveTemplate = document.createElement('template');
watchRemoveTemplate.innerHTML = `<button type="button" class="icon-btn watch-remove"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`;

function createWatchRow(symbol) {
  const row = watchRowTemplate.content.firstElementChild.cloneNode(true);
  row.dataset.symbol = symbol;
  row.dataset.selected=String(document.getElementById('dpStockIdentity')?.dataset.selected===symbol);
  const ticker = row.querySelector('.v910-ticker');
  ticker.textContent = symbol;
  ticker.before(dpLogo(symbol));
  row.querySelector('.watch-grip').setAttribute('aria-label','Reorder '+symbol+' with arrow keys');
  return {row, ticker, price:row.querySelector('.q-price'), change:row.querySelector('.q-chg'), delta:row.querySelector('.q-sub')};
}

function syncWatchRows(host, symbols, editing) {
  const firstList = !watchRows.size;
  const fragment = firstList ? document.createDocumentFragment() : null;
  const scroll = firstList ? 0 : host.scrollTop, active = document.activeElement;
  host.closest('.watch-table').classList.toggle('v910-editing',editing);
  for (const [symbol, nodes] of watchRows) {
    if (!symbols.includes(symbol)) {
      nodes.row.remove();
      watchRows.delete(symbol);
    }
  }
  if (!symbols.length) {
    host.innerHTML = '<div class="empty">Your watchlist is empty.</div>';
    return;
  }
  host.querySelector(':scope > .empty')?.remove();
  for (const [i,symbol] of symbols.entries()) {
    let nodes = watchRows.get(symbol);
    if (!nodes) {
      nodes = createWatchRow(symbol);
      watchRows.set(symbol,nodes);
    }
    if (editing && !nodes.remove) {
      nodes.remove = watchRemoveTemplate.content.firstElementChild.cloneNode(true);
      nodes.remove.dataset.remove = symbol;
      nodes.remove.ariaDescription = 'Remove '+symbol;
      nodes.remove.setAttribute('aria-label',nodes.remove.ariaDescription);
      nodes.row.append(nodes.remove);
    } else if (!editing && nodes.remove) {
      nodes.remove.remove();
      nodes.remove = null;
    }
    if (fragment) fragment.append(nodes.row);
    else {
      const next = host.children[i] || null;
      if (next !== nodes.row) host.insertBefore(nodes.row,next);
    }
  }
  if (fragment) host.replaceChildren(fragment);
  if (active !== document.activeElement && host.contains(active)) active.focus({preventScroll:true});
  if (scroll) host.scrollTop = scroll;
}

let watchNeedsPrices = false;
function renderWatchlist() {
  if (!watchIsOn() || document.hidden || dragSymbol) return;
  // Publish the first saved symbols and initial prices immediately. Batch subsequent ticks.
  const firstList = !watchRows.size && watchlist.length;
  const firstPrices = watchNeedsPrices && getWatchSymbols().some(symbol =>
    quotes[symbol] && watchRows.has(symbol) && !watchRows.get(symbol).quote);
  if (firstList || firstPrices) {
    if (watchFrame) cancelAnimationFrame(watchFrame);
    watchFrame = 0;
    paintWatchlist();
    return;
  }
  if (watchFrame) return;
  watchFrame = requestAnimationFrame(() => { watchFrame = 0; paintWatchlist(); });
}

const v106WatchStamp=new Intl.DateTimeFormat(undefined,{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'});
function paintWatchlist() {
  const host = document.getElementById('watchList');
  if (!host || !watchIsOn() || dragSymbol) return;
  const symbols = getWatchSymbols(), editing = watchEditing();
  const key = symbols.join(',')+'|'+editing;
  if (host._watchKey !== key) {
    syncWatchRows(host,symbols,editing);
    host._watchKey = key;
  }
  const now = Date.now(), cachedQuotes=dpWatchCacheRead(), regular=v105Regular(now);
  watchNeedsPrices = false;
  for (const symbol of symbols) {
    const nodes = watchRows.get(symbol);
    const actual=watchPrice(symbol), cached=cachedQuotes[symbol];
    const q=actual||(!dpInvalidTrades.has(symbol)&&cached&&now-cached.updatedAt<=dpWatchCacheMaxAge&&now-cached.updatedAt>=-1000?cached:null), flash=actual?flashDir[symbol]:null;
    const hasPrice = typeof q?.price === 'number';
    if (!actual) watchNeedsPrices = true;
    const stale = !hasPrice || !!q.cached || !v105Fresh(q,now);
    const minutes = hasPrice ? Math.max(0,Math.floor((now-q.updatedAt)/60000)) : null;
    const seconds=hasPrice?Math.max(0,Math.floor((now-q.updatedAt)/1000)):0;
    const ageLabel=!hasPrice?'':q.cached?'Cached':!regular||seconds<15?'':minutes>=60?Math.floor(minutes/60)+'h old':minutes?minutes+'m old':Math.floor(seconds/5)*5+'s+';
    const saved = window.dpSavedResearchInfo?.(symbol) || '';
    const alpacaNote=watchSession?.notes.get(symbol)||'';
    // REST may fill in previous close on the existing quote object after a stream tick.
    if (nodes.alpacaNote===alpacaNote && nodes.quote === q && nodes.previousClose === q?.prevClose && nodes.flash === flash &&
        nodes.stale === stale && nodes.minutes === minutes && nodes.ageText === ageLabel && nodes.saved === saved) continue;
    if(actual&&(nodes.quote!==q||nodes.previousClose!==q.prevClose))window.dpSyncOverviewRow?.(symbol);
    nodes.alpacaNote=alpacaNote;
    nodes.quote = q;
    nodes.previousClose = q?.prevClose;
    nodes.stale = stale;
    nodes.minutes = minutes;
    if(nodes.ageText!==ageLabel)nodes.ticker.dataset.age=ageLabel;
    nodes.ageText = ageLabel;
    nodes.saved = saved;
    nodes.flash = flash;

    const change = hasPrice ? q.change : NaN, pct = hasPrice ? q.pct : NaN;
    const direction = !Number.isFinite(change) ? 'muted' : change >= 0 ? 'positive' : 'negative';
    // Tooltip resolution is one second. Keep full trade timestamps in the
    // quote and avoid reformatting the same second on every incoming tick.
    const second=hasPrice?Math.floor(q.updatedAt/1000):null;
    if(hasPrice&&nodes.stampSecond!==second){
      nodes.stampSecond=second;
      nodes.stampText=v106WatchStamp.format(q.updatedAt);
    }
    const title = (saved ? saved+' · ' : '')+(hasPrice ?
      `${q.cached?'Cached last-reported price · ':''}${q.source} · ${nodes.stampText} · ${minutes?minutes+" min old":ageLabel||"under 1 min old"}${q.prevClose?` · Prev $${q.prevClose.toFixed(2)}`:''}` : 'Waiting for quote')+(alpacaNote?' · '+alpacaNote:'');
    const priceText = hasPrice ? fmtPrice(q.price) : '--';
    const changeText = Number.isFinite(pct) ? (pct >= 0 ? '+' : '')+pct.toFixed(2)+'%' : '—';
    const deltaText = Number.isFinite(change) ? (change >= 0 ? '+' : '')+change.toFixed(2) : '';
    // Keep quote provenance accessible without a browser hover popup.
    if (nodes.row.getAttribute('aria-description') !== title) nodes.row.setAttribute('aria-description',title);
    if (nodes.row.dataset.stale !== String(stale)) nodes.row.dataset.stale = String(stale);
    if (nodes.price.textContent !== priceText) nodes.price.textContent = priceText;
    if (nodes.change.textContent !== changeText) nodes.change.textContent = changeText;
    if (nodes.delta.textContent !== deltaText) nodes.delta.textContent = deltaText;
    if (nodes.change.className !== 'q-chg '+direction) nodes.change.className = 'q-chg '+direction;
    if (nodes.delta.className !== 'q-sub '+direction) nodes.delta.className = 'q-sub '+direction;
    const id = flash ? String(flash.id) : '';
    if (nodes.price.dataset.flash !== id) {
      // The alternating keyframes restart a same-direction flash without
      // removing and adding the same direction class on every tick.
      const directionClass = flash ? 'dp-price-'+flash.dir : '';
      if (nodes.flashClass && nodes.flashClass !== directionClass)
        nodes.price.classList.remove(nodes.flashClass);
      nodes.price.dataset.flash = id;
      if (directionClass) {
        nodes.price.classList.toggle('dp-flash-alt');
        if (nodes.flashClass !== directionClass) nodes.price.classList.add(directionClass);
      }
      nodes.flashClass = directionClass;
    }
  }
}
document.addEventListener('dpDashboardVisibility',() => {
  if (!authorized) watchRows.clear();
});

/* ---------- init ---------- */

accounts[currentAccount] = normalizeAccount();
document.getElementById("date").value = "";
document.getElementById("interestMonth").value = thisMonthStr();
document.getElementById("ojOpenDate").value = "";
attachChartEvents();
{
  const btn = document.getElementById("watchBtn");
  if (btn) btn.className = "icon-btn" + (watchIsOn() ? " on" : "");
}
window.addEventListener("resize", updateCharts);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateCharts);
document.addEventListener("visibilitychange", () => {
  document.documentElement.dataset.pageHidden = String(document.hidden);
  syncWatchlistStream();
  if (document.hidden) {
    stopWatchAlpaca();
    if (watchFrame) cancelAnimationFrame(watchFrame); watchFrame = 0;
    if (chartFrame) cancelAnimationFrame(chartFrame); chartFrame = 0;
  } else {
    dpFlushJournalRender();
    refreshQuotes(false); renderWatchlist(); updateCharts();
  }
});

const authMessage = document.getElementById("authMessage");
const authSubmit = document.getElementById("authSubmit");
const authPassword = document.getElementById("authPassword");
const authRegister = document.getElementById("authRegister");
const authReset = document.getElementById("authReset");
const authExit = document.getElementById("authExit");
const googleLogin = document.getElementById("googleLogin");
let authBusy = false;
function setAuthControls(enabled) {
  authSubmit.disabled = authRegister.disabled = authReset.disabled = googleLogin.disabled = !enabled;
}
let revealPending = false;
function revealDashboard() {
  if (!authorized || revealPending || document.body.classList.contains("dashboard-ready")) return;
  revealPending = true;
  // The authorized snapshot has already been applied. Reveal on the next paint.
  const uid = activeUid;
  requestAnimationFrame(() => {
    revealPending = false;
    if (authorized && uid === activeUid && auth.currentUser?.uid === uid) {
      document.body.classList.add("dashboard-ready");
      document.dispatchEvent(new Event('dpDashboardVisibility'));
    }
  });
}
function cloudError(err) {
  window.dpStartup.done();
  // Never show an editable empty journal if the database refused access.
  lockDashboard();
  document.body.classList.add("auth-resolved");
  authMessage.textContent = "Unable to open your private journal. Check the database rules or connection, then reload or sign out.";
  setAuthControls(false);
  authExit.hidden = false;
  console.error(err);
}
function setLoginFieldActivity(active) {
  const gate=document.getElementById("authGate");
  gate.inert=!active;
  for(const id of ["authEmail","authPassword","fullName","confirmPassword","remember"]) document.getElementById(id).disabled=!active;
}
function lockDashboard() {
  if(authorized&&activeUid){try{sessionStorage.removeItem('dpWorkspace:'+activeUid)}catch{}}
  dpWatchCacheClear();
  authorized = false;
  window.DPPriceChart?.setType?.('candles');
  dpNotesByAccount = Object.create(null);
  window.dpNotesReset?.();
  dpVaultState=null;dpTokenFlight=null;
  window.dpResearchReset?.();
  setLoginFieldActivity(true);
  applyMode("light");
  resetDashboardPanels();
  document.body.classList.remove("authenticated", "dashboard-ready");
  document.dispatchEvent(new Event('dpDashboardVisibility'));
  dpStopStreams();dpInvalidTrades.clear();
  dpJournalSnapshotKey = null; dpNonJournalSnapshotKey=null; dpCloudRenderPending = false;
  if (dataRef) dataRef.off("value", loadFromCloud);
  db.goOffline();
  accounts = {}; manualYears = new Set(); watchlist = []; quotes = {}; flashDir = {}; quotePending = false;const list=document.getElementById('watchList');list.replaceChildren();list._watchKey=null;
  for(const timer of dpFlashTimers.values())clearTimeout(timer);dpFlashTimers.clear();
  chartTrades=cumModelSource=monModelSource=weekModelSource=null;cumModel=monModel=weekModel=null;
  dpCalendarSource=dpCalendarYear=dpCalendarGroupsCache=null;dpWatchSource=null;dpWatchSymbols=[];
  cumPts=[];monBars=[];weekBars=[];
  quoteController?.abort();
  symbolSearchController?.abort(); ++searchSeq;
  ++dpCredentialGeneration;++dpAlpacaGeneration;v105FinnEnabled=false;v105AlpacaEnabled=false; for(const id of ["paAlpacaKey","paAlpacaSecret","paFinnKey","paClaudeKey"]) {const el=document.getElementById(id);if(el)el.value="";}
  document.getElementById("signedInEmail").textContent = "";
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (pollTimer !== null) { clearInterval(pollTimer); pollTimer = null; }
  if (watchFrame) cancelAnimationFrame(watchFrame); watchFrame = 0;
  if (chartFrame) cancelAnimationFrame(chartFrame); chartFrame = 0;
  if (socket) { socket.onopen = socket.onclose = socket.onmessage = socket.onerror = null; socket.close(); socket = null; }
  subscribedSyms.clear();
  setStatus("Signed out");
}
// Start listening while the remaining UI scripts load. Only the latest
// notification may run once the account and market handlers are installed.
let dpAuthReady=false,dpPendingAuth=null;
function dpStartAuth(){
 if(window.dpStartup.failed||dpAuthReady)return;
 window.dpStartup.arm("Restoring authentication");
 dpAuthReady=true;
 const pending=dpPendingAuth;
 dpPendingAuth=null;
 pending?.();
}
function dpDeliverAuth(callback){
 if(window.dpStartup.failed)return;
 if(dpAuthReady)callback();
 else dpPendingAuth=callback;
}
if(!window.dpStartup.failed)auth.onAuthStateChanged(user=>dpDeliverAuth(()=>{
  if(window.dpStartup.failed)return;
  const uid = user?.uid || null;
  // A fresh document on account changes clears all forms, chart caches and pending callbacks.
  if (activeUid && uid !== activeUid) {
    lockDashboard();
    document.body.classList.remove("auth-resolved");
    location.reload();
    return;
  }
  if (!user) {
    lockDashboard();
    window.dpStartup.done();
    document.body.classList.add("auth-resolved");
    authExit.hidden = true;
    if (!authBusy) setAuthControls(true);
    authMessage.textContent = "";
    return;
  }
  if (activeUid === uid) return;
  cancelPositionEdit();
  activeUid = uid;
  dataRef = db.ref(storagePath(uid));
  currentAccount = loadSavedAccount() || "Main";
  setLiveBadge("", "Key required");
  document.getElementById("signedInEmail").textContent = user.email || "Signed in";
  authorized = true;
  setLoginFieldActivity(false);
  document.body.classList.add("authenticated", "auth-resolved");
  authPassword.value = "";
  setStatus("Connecting…");
  authMessage.textContent = "Loading dashboard…";
  window.dpStartup.arm("Connecting to the journal database");
  db.goOnline();
  dataRef.on("value", loadFromCloud, cloudError);
  document.dispatchEvent(new Event("dpAuthAccountChanged"));
}),()=>dpDeliverAuth(()=>{
  lockDashboard();
  document.body.classList.add("auth-resolved");
  authMessage.textContent = "Authentication unavailable. Reload and check your connection.";
  setAuthControls(false);
  window.dpStartup.done();
}));
function authError(err) {
  const messages = {
    "auth/network-request-failed": "Network error. Check your connection.",
    "auth/weak-password": "Choose a stronger password (at least six characters).",
    "auth/email-already-in-use": "Unable to create an account. Try signing in or resetting your password.",
    "auth/too-many-requests": "Too many attempts. Try again later.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase.",
    "auth/popup-closed-by-user": "Google sign-in cancelled. You can try again.",
    "auth/popup-blocked": "Your browser blocked the Google sign-in popup. Allow popups for DP Capital and try again.",
    "auth/cancelled-popup-request": "Google sign-in cancelled. You can try again.",
    "auth/unauthorized-domain": "Google sign-in is not configured for this website.",
    "auth/account-exists-with-different-credential": "An account already exists with another sign-in method. Use your existing sign-in method.",
    "auth/password-does-not-meet-requirements": "Choose a password that meets the password policy."
  };
  return messages[err.code] || "Unable to complete the request. Check your details and try again.";
}
async function submitAuth(mode) {
  if (authBusy || activeUid) return;
  const emailField = document.getElementById("authEmail");
  if (!emailField.reportValidity()) return;
  const email = emailField.value.trim();
  if (mode !== "reset" && !authPassword.reportValidity()) return;
  if(mode==="register" && (authPassword.value!==document.getElementById("confirmPassword").value || !document.getElementById("fullName").value.trim())) {authMessage.textContent="Enter your name and matching passwords.";return;}
  if (mode === "register" && authPassword.value.length < 6) {
    authMessage.textContent = "Choose a password with at least six characters."; return;
  }
  authBusy = true;
  setAuthControls(false);
  authMessage.textContent = mode === "reset" ? "Requesting password reset…" : mode === "register" ? "Creating account…" : "Signing in…";
  try {
    if (mode === "reset") {
      try { await auth.sendPasswordResetEmail(email); } catch (err) { if (err.code !== "auth/user-not-found") throw err; }
      authMessage.textContent = "If an account exists for this email, a password reset link will be sent.";
    } else {
      await auth.setPersistence(document.getElementById("remember").checked?firebase.auth.Auth.Persistence.LOCAL:firebase.auth.Auth.Persistence.SESSION);
      if (mode === "register") {const result=await auth.createUserWithEmailAndPassword(email, authPassword.value); await result.user.updateProfile({displayName:document.getElementById("fullName").value.trim()});}
      else await auth.signInWithEmailAndPassword(email, authPassword.value);
    }
  } catch (err) { authMessage.textContent = authError(err); }
  finally { authPassword.value = ""; setPasswordVisible(false); authBusy = false; if (!activeUid) setAuthControls(true); }
}
// Google uses Firebase's same authenticated UID/session path as email/password.
// Never link credentials, migrate journals, or handle OAuth tokens ourselves.
async function submitGoogleAuth() {
  if (authBusy || activeUid || auth.currentUser || googleLogin.disabled || authMode !== "signin") return;
  authBusy = true;
  setAuthControls(false);
  authMessage.textContent = "Opening Google sign-in…";
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({prompt: "select_account"});
    await auth.setPersistence(document.getElementById("remember").checked?firebase.auth.Auth.Persistence.LOCAL:firebase.auth.Auth.Persistence.SESSION);
    await auth.signInWithPopup(provider);
  } catch (err) {
    authMessage.textContent = authError(err);
  } finally {
    authBusy = false;
    if (!activeUid && !auth.currentUser) setAuthControls(true);
  }
}
googleLogin.addEventListener("click", submitGoogleAuth);
document.getElementById("authForm").addEventListener("submit", e => { e.preventDefault(); submitAuth(authMode); });
authRegister.addEventListener("click", () => setAuthMode(authMode==="signin"?"register":"signin"));
authReset.addEventListener("click", () => setAuthMode(authMode==="reset"?"signin":"reset"));
authExit.addEventListener("click", () => auth.signOut().catch(() => { authMessage.textContent = "Sign-out failed. Try again."; }));
document.getElementById('watchKeyBtn').addEventListener('click',()=>{const nav=document.querySelector('[data-pro=market]');if(nav.getAttribute('aria-selected')!=='true')nav.click();document.getElementById('v105TabFinn').click();const d=document.getElementById('dpSettings');if(!d.open)d.showModal();});
document.getElementById("signOutBtn").addEventListener("click", async () => {
  try { await auth.signOut(); } catch(e) { toast("Sign-out failed. Please try again."); }
});
window.addEventListener("pageshow", e => { if (e.persisted) { lockDashboard(); location.reload(); } });
