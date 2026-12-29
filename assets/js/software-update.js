/* Independent, same-origin software release checker. Never touches credentials or market data. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const current = document.querySelector('meta[name="dp-build"]')?.content;
  const validVersion = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value);
  if (!validVersion(current)) return;
  const build = /^(\d{4})(\d{2})(\d{2})\.\d{6}\.\d{3}$/.exec(current);
  const date = build && new Date(build.slice(1).join('-') + 'T00:00:00Z');
  $('dpUpdateCurrent').textContent = date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'})
    : current;
  $('dpUpdateCurrent').ariaDescription = current;
  const profile = $('profileMenu'), summary = profile.querySelector('summary'), dialog = $('dpUpdateDialog');
  const checkButton = $('dpUpdateCheck'), applyButton = $('dpUpdateApply');
  let release = null, state = 'checking', busy = false, applying = false, sequence = 0;
  const interval = 5 * 60 * 1000;
  const unique = () => Date.now() + '-' + (++sequence);
  const freshUrl = path => {
    const url = new URL(path, document.baseURI);
    url.searchParams.set('_dp_check', unique());
    return url;
  };
  async function fresh(path, type) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(freshUrl(path), {cache:'no-store', credentials:'same-origin', redirect:'error', signal:controller.signal});
      if (!response.ok) throw Error('Release unavailable');
      return await response[type]();
    } finally { clearTimeout(timeout); }
  }
  function validate(value) {
    if (!value || !validVersion(value.version) || !Array.isArray(value.notes) || value.notes.length > 20 ||
        value.notes.some(note => typeof note !== 'string' || note.length > 500)) throw Error('Invalid release');
    return {version:value.version, notes:value.notes};
  }
  const available = () => !!release && release.version !== current;
  function render() {
    const update = available();
    $('dpUpdateDot').hidden = !update;
    summary.setAttribute('aria-label', update ? 'My account, software update available' : 'My account');
    $('dpUpdateMenuStatus').dataset.available = String(update);
    $('dpUpdateMenuStatus').textContent = update ? 'New version available' : state === 'checking' ? 'Checking…' : state === 'current' ? 'You’re up to date' : 'Unable to check';
    $('dpUpdateStatus').textContent = applying ? 'Verifying the latest dashboard…' :
      state === 'checking' ? 'Checking for updates…' :
      state === 'pending' ? 'The release is still publishing. Please try again shortly.' :
      state === 'error' ? 'Could not check the latest release. Please try again.' :
      update ? 'An update is available.' : 'You’re up to date.';
    $('dpUpdateNotes').hidden = !release || !release.notes.length;
    $('dpUpdateNotesTitle').textContent = update ? 'What’s new' : 'Release notes';
    $('dpUpdateNotesList').replaceChildren(...(release?.notes || []).map(note => {
      const li = document.createElement('li'); li.textContent = note; return li;
    }));
    $('dpUpdateWarning').hidden = !update;
    applyButton.hidden = !update;
    checkButton.disabled = busy || applying;
    applyButton.disabled = busy || applying;
  }
  async function check() {
    if (busy || applying) return;
    busy = true; state = 'checking'; render();
    try {
      release = validate(await fresh('release.json', 'json'));
      state = 'current';
    } catch { state = 'error'; }
    finally { busy = false; render(); }
  }
  async function apply() {
    if (!available() || busy || applying) return;
    applying = true; render();
    try {
      release = validate(await fresh('release.json','json'));
      if (!available()) { state = 'current'; return; }
      // A manifest can reach a CDN node before its matching HTML. Verify before navigating.
      const html = await fresh('index.html','text');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      if (doc.querySelector('meta[name="dp-build"]')?.content !== release.version) {
        state = 'pending'; return;
      }
      // Preserve the original path, query (e.g. device vault mode) and fragment.
      // Same-origin navigation preserves storage; no unregister/clear/re-auth.
      const url = new URL(location.href);
      url.searchParams.set('_dp_release', release.version + '-' + unique());
      location.replace(url.href);
      return;
    } catch { state = 'error'; }
    finally { applying = false; render(); }
  }
  $('dpUpdateOpen').addEventListener('click', () => {
    profile.open = false;
    if (!dialog.open) dialog.showModal();
    if (state === 'error' || state === 'pending') void check();
  });
  dialog.addEventListener('close', () => summary.focus());
  checkButton.addEventListener('click', () => void check());
  applyButton.addEventListener('click', () => void apply());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void check(); });
  window.addEventListener('pageshow', event => { if (event.persisted && !document.hidden) void check(); });
  window.addEventListener('online', () => { if (!document.hidden) void check(); });
  setInterval(() => { if (!document.hidden) void check(); }, interval);
  void check();
})();
