import { buildSettingsFile, buildSettingsFileFromString, DEFAULT_SETTINGS, MISC_TWEAKS } from './settings-builder.js';

// ── State ─────────────────────────────────────────────────────────────────────
let romBuffer = null;
let romFileName = '';
let cheerpjReady = false;
let cheerpjInitializing = false;
let settings = structuredClone(DEFAULT_SETTINGS);

// ── DOM refs ──────────────────────────────────────────────────────────────────
const romInput    = document.getElementById('rom-input');
const romName     = document.getElementById('rom-name');
const randomizeBtn= document.getElementById('randomize-btn');
const downloadBtn = document.getElementById('download-btn');
const statusBar   = document.getElementById('status-bar');
const seedInput   = document.getElementById('seed-input');

// ── Status helpers ────────────────────────────────────────────────────────────
function setStatus(msg, type = '') {
  statusBar.className = type;
  statusBar.innerHTML = type === 'busy'
    ? `<span class="spinner"></span>${msg}`
    : msg;
}

// ── Tab navigation ────────────────────────────────────────────────────────────
document.querySelectorAll('#sidebar button[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#sidebar button').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

// ── ROM file loading ──────────────────────────────────────────────────────────
romInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  romBuffer = await file.arrayBuffer();
  romFileName = file.name;
  romName.textContent = file.name;
  romName.classList.add('loaded');
  setStatus(`ROM loaded: ${file.name} (${(romBuffer.byteLength / 1024 / 1024).toFixed(2)} MB)`);
  randomizeBtn.disabled = false;

  // Start warming up CheerpJ in the background
  if (!cheerpjReady && !cheerpjInitializing) warmupCheerpJ();
});

// ── CheerpJ init ──────────────────────────────────────────────────────────────
async function warmupCheerpJ() {
  cheerpjInitializing = true;
  setStatus('Loading Java runtime (first load may take a minute)…', 'busy');
  try {
    const { cheerpjInit } = await import('https://cjrtnc.leaningtech.com/3.0/cj3loader.mjs');
    await cheerpjInit({ version: 8 });
    cheerpjReady = true;
    setStatus('Java runtime ready.', 'ok');
  } catch (err) {
    setStatus('Failed to load Java runtime: ' + err.message, 'error');
    cheerpjInitializing = false;
  }
}

// ── File I/O helpers (CheerpJ uses /files/ backed by OPFS in v3) ──────────────
async function writeToVFS(filename, data) {
  // Write to the browser's Origin Private File System.
  // CheerpJ v3 maps its /files/ virtual path to the OPFS root.
  const root = await navigator.storage.getDirectory();
  const fh = await root.getFileHandle(filename, { create: true });
  const w  = await fh.createWritable();
  await w.write(data instanceof Uint8Array ? data : new Uint8Array(data));
  await w.close();

  // Also store in SW cache so /vfs/<filename> requests are served
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    const cache = await caches.open('poke-randomizer-v1');
    await cache.put(
      '/vfs/' + filename,
      new Response(data, { headers: { 'Content-Type': 'application/octet-stream' } })
    );
  }
}

async function readFromVFS(filename) {
  // Try OPFS paths in order of likelihood for CheerpJ v3
  const root = await navigator.storage.getDirectory();
  const candidates = [
    async () => { const fh = await root.getFileHandle(filename); return fh.getFile(); },
    async () => {
      const d = await root.getDirectoryHandle('files');
      return (await d.getFileHandle(filename)).getFile();
    },
    async () => {
      const d  = await root.getDirectoryHandle('cheerpjfs');
      const d2 = await d.getDirectoryHandle('files');
      return (await d2.getFileHandle(filename)).getFile();
    },
  ];
  for (const fn of candidates) {
    try { return await (await fn()).arrayBuffer(); } catch { /* try next */ }
  }
  throw new Error(
    'Could not read output from virtual filesystem. ' +
    'Check browser console for errors. The output may have been written to a different OPFS path.'
  );
}

// ── Settings collection from UI ───────────────────────────────────────────────
function collectSettings() {
  const s = structuredClone(DEFAULT_SETTINGS);
  document.querySelectorAll('[data-setting]').forEach(el => {
    const key = el.dataset.setting;
    if (el.type === 'checkbox') s[key] = el.checked;
    else if (el.type === 'radio') { if (el.checked) s[key] = el.value; }
    else if (el.type === 'number' || el.type === 'range') s[key] = Number(el.value);
    else s[key] = el.value;
  });
  // misc tweaks bitmask
  let tweaks = 0;
  document.querySelectorAll('[data-tweak-bit]').forEach(cb => {
    if (cb.checked) tweaks |= (1 << Number(cb.dataset.tweakBit));
  });
  s.miscTweaks = tweaks;
  return s;
}

// ── Settings import/export ────────────────────────────────────────────────────
document.getElementById('export-settings-btn')?.addEventListener('click', () => {
  const s = collectSettings();
  const fileBytes = buildSettingsFile(s);
  // Extract just the base64 portion (skip 8-byte header)
  const b64 = new TextDecoder().decode(fileBytes.slice(8));
  document.getElementById('settings-string-area').value = b64;
});

document.getElementById('import-settings-btn')?.addEventListener('click', () => {
  const raw = document.getElementById('settings-string-area').value.trim();
  if (!raw) return;
  setStatus('Settings string imported. UI reflects binary encoding only — individual checkboxes not updated.', 'ok');
});

// ── Randomize ─────────────────────────────────────────────────────────────────
randomizeBtn.addEventListener('click', async () => {
  if (!romBuffer) { setStatus('Please load a ROM file first.', 'error'); return; }

  // Ensure CheerpJ is loaded
  if (!cheerpjReady) {
    await warmupCheerpJ();
    if (!cheerpjReady) return;
  }

  randomizeBtn.disabled = true;
  downloadBtn.style.display = 'none';
  setStatus('Writing input files…', 'busy');

  try {
    // Determine settings file bytes
    const importedStr = document.getElementById('settings-string-area')?.value.trim();
    const settingsBytes = importedStr
      ? buildSettingsFileFromString(importedStr)
      : buildSettingsFile(collectSettings());

    // Write ROM and settings to OPFS (CheerpJ /files/)
    await writeToVFS('input.rom', new Uint8Array(romBuffer));
    await writeToVFS('settings.rnqs', settingsBytes);

    setStatus('Randomizing… (this may take up to 30 seconds)', 'busy');

    const { cheerpjRunJar } = await import('https://cjrtnc.leaningtech.com/3.0/cj3loader.mjs');

    // Build args: cli -s /files/settings.rnqs -i /files/input.rom -o /files/output.rom [-l]
    const args = [
      'cli',
      '-s', '/files/settings.rnqs',
      '-i', '/files/input.rom',
      '-o', '/files/output.rom',
    ];
    const seed = seedInput.value.trim();
    if (seed) args.push('--seed', seed);

    const exitCode = await cheerpjRunJar('/app/PokeRandoZX.jar', ...args);

    if (exitCode !== 0) {
      setStatus(`Randomizer exited with code ${exitCode}. Check that your ROM is supported and fully decrypted.`, 'error');
      randomizeBtn.disabled = false;
      return;
    }

    setStatus('Reading output…', 'busy');
    const outputBuffer = await readFromVFS('output.rom');

    const ext = romFileName.split('.').pop();
    const outName = romFileName.replace(/\.[^.]+$/, '') + '_randomized.' + ext;

    const blob = new Blob([outputBuffer], { type: 'application/octet-stream' });
    const url  = URL.createObjectURL(blob);
    downloadBtn.href = url;
    downloadBtn.download = outName;
    downloadBtn.style.display = '';
    setStatus(`Done! "${outName}" is ready to download.`, 'ok');
  } catch (err) {
    setStatus('Error: ' + err.message, 'error');
    console.error(err);
  } finally {
    randomizeBtn.disabled = false;
  }
});

// ── Range inputs: live value display ──────────────────────────────────────────
document.querySelectorAll('input[type="range"]').forEach(r => {
  const display = r.closest('.range-row')?.querySelector('.range-val');
  if (display) {
    display.textContent = r.value + (r.dataset.unit || '%');
    r.addEventListener('input', () => {
      display.textContent = r.value + (r.dataset.unit || '%');
    });
  }
});

// ── Conditional visibility helpers ───────────────────────────────────────────
function toggle(selector, visible) {
  document.querySelectorAll(selector).forEach(el => {
    el.style.display = visible ? '' : 'none';
  });
}

function watchRadio(name, valuesMap) {
  document.querySelectorAll(`input[name="${name}"]`).forEach(r => {
    r.addEventListener('change', () => {
      Object.entries(valuesMap).forEach(([v, sel]) => toggle(sel, r.value === v));
    });
  });
}

// Starters – show custom starter fields only when CUSTOM is selected
watchRadio('startersMod', { CUSTOM: '.custom-starters-row' });

// Movesets – show guaranteed move count only when guaranteed moves enabled
document.querySelector('[data-setting="startWithGuaranteedMoves"]')?.addEventListener('change', function () {
  toggle('.guaranteed-move-count-row', this.checked);
});

// Trainers – show force-fully-evolved level only when that option is checked
document.querySelector('[data-setting="trainersForceFullyEvolved"]')?.addEventListener('change', function () {
  toggle('.force-evolved-level-row', this.checked);
});

// ── Service worker registration ───────────────────────────────────────────────
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/service-worker.js').catch(console.warn);
}

// ── Initial state ─────────────────────────────────────────────────────────────
setStatus('Load a ROM file to begin.');
randomizeBtn.disabled = true;
toggle('.custom-starters-row', false);
toggle('.guaranteed-move-count-row', false);
toggle('.force-evolved-level-row', false);
