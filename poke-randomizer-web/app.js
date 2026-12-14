import { buildSettingsFile, buildSettingsFileFromString, DEFAULT_SETTINGS, MISC_TWEAKS } from './settings-builder.js';

// ── State ─────────────────────────────────────────────────────────────────────
let selectedRom = null;
let runtimePromise = null;
let javaLib = null;
const STAGE_KEY = 'pokerando-v4-stage';
function markStage(stage) { try { localStorage.setItem(STAGE_KEY,stage); } catch {} }
function clearStage() { try { localStorage.removeItem(STAGE_KEY); } catch {} }
let downloadUrl = null;
let romFileName = '';
let cheerpjReady = false;
let cheerpjInitializing = false;
let settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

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
  statusBar.textContent = msg;
  if (type === 'busy') { const spinner = document.createElement('span'); spinner.className = 'spinner'; statusBar.prepend(spinner); }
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

// Native file selection: do not allocate the entire ROM until randomization.
const allowedExtensions = ['gb','sgb','gbc','gba','nds','cxi','3ds','cci','cia'];
romInput.addEventListener('change', () => {
  selectedRom = null;
  randomizeBtn.disabled = true;
  downloadBtn.style.display = 'none';
  if (downloadUrl) { URL.revokeObjectURL(downloadUrl); downloadUrl = null; }
  const file = romInput.files?.[0];
  romName.textContent = file ? file.name : 'No file chosen';
  romName.classList.toggle('loaded', Boolean(file));
  if (!file) { setStatus('Choose a ROM file to begin.'); return; }
  const ext = file.name.split('.').pop().toLowerCase();
  if (!allowedExtensions.includes(ext) || !file.size) {
    setStatus('Choose a non-empty, extracted ROM (.3ds, .cxi, .cci, .cia, .nds, .gba, .gbc, .gb).', 'error');
    return;
  }
  selectedRom = file;
  randomizeBtn.disabled = false;
  setStatus('ROM selected: ' + file.name + ' (' + (file.size / 1048576).toFixed(1) + ' MB). Choose settings, then Randomize!', 'ok');
});

// Use CheerpJ's documented browser API rather than assuming /files is OPFS.
async function warmupCheerpJ() {
  if (runtimePromise) return runtimePromise;
  runtimePromise = (async () => {
    setStatus('Loading Java runtime…', 'busy');
    if (typeof window.cheerpjInit !== 'function') {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cjrtnc.leaningtech.com/5.0/loader.js';
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('Could not download Java runtime. Check your connection.')); };
        document.head.appendChild(script);
      });
    }
    await window.cheerpjInit({version: 8});
    if (typeof window.cheerpjRunLibrary !== 'function' || typeof window.cjFileBlob !== 'function') throw new Error('Java filesystem API unavailable.');
    markStage('Loading Randomizer library');
    const jarPath = '/app' + new URL('./PokeRandoZX.jar', import.meta.url).pathname;
    javaLib = await window.cheerpjRunLibrary(jarPath);
    cheerpjReady = true;
  })();
  try { await runtimePromise; } catch (err) { runtimePromise = null; throw err; }
}
// ── Settings collection from UI ───────────────────────────────────────────────
function collectSettings() {
  const s = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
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

// Store input in persistent Java filesystem in small chunks, not /str memory.
async function writeBlobInChunks(blob, path, progress) {
  const FileOutputStream = await javaLib.java.io.FileOutputStream;
  const stream = await new FileOutputStream(path);
  const chunkSize = 2 * 1024 * 1024;
  try {
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const bytes = new Int8Array(await blob.slice(offset, offset + chunkSize).arrayBuffer());
      await stream.write(bytes, 0, bytes.length);
      if (progress) progress(Math.min(offset + bytes.length, blob.size));
    }
    await stream.flush();
  } finally {
    await stream.close();
  }
}
async function deleteJavaFile(path) {
  if (!javaLib) return;
  try {
    const File = await javaLib.java.io.File;
    const f = await new File(path);
    await f.delete();
  } catch {}
}
async function invokeRandomizer(args) {
  const Class = await javaLib.java.lang.Class;
  const ArrayClass = await javaLib.java.lang.reflect.Array;
  const Cli = await javaLib.com.dabomstew.pkrandom.cli.CliRandomizer;
  const stringClass = await Class.forName('java.lang.String');
  const javaArgs = await ArrayClass.newInstance(stringClass, args.length);
  for (let i = 0; i < args.length; i++) await ArrayClass.set(javaArgs, i, args[i]);
  return await Cli.invoke(javaArgs);
}
randomizeBtn.addEventListener('click', async () => {
  if (!selectedRom) { setStatus('Choose a ROM first.', 'error'); return; }
  const file = selectedRom;
  const ext = file.name.split('.').pop().toLowerCase();
  const outExt = ['3ds','cci','cia','cxi'].includes(ext) ? 'cxi' : ext;
  const runId = Date.now().toString(36);
  const input = '/files/input-' + runId + '.' + ext;
  const config = '/files/settings-' + runId + '.rnqs';
  const output = '/files/output-' + runId + '.' + outExt;
  randomizeBtn.disabled = true;
  romInput.disabled = true;
  downloadBtn.style.display = 'none';
  if (downloadUrl) { URL.revokeObjectURL(downloadUrl); downloadUrl = null; }
  try {
    const importedStr = document.getElementById('settings-string-area')?.value.trim();
    const settingsBytes = importedStr ? buildSettingsFileFromString(importedStr) : buildSettingsFile(collectSettings());
    markStage('Initializing Java');
    await warmupCheerpJ();
    markStage('Copying ROM: 0%');
    setStatus('Copying ROM in 2 MB blocks (0%)…', 'busy');
    let lastPercent = -1;
    await writeBlobInChunks(file, input, (copied) => {
      const pct = Math.floor(100 * copied / file.size);
      if (pct !== lastPercent) {
        lastPercent = pct;
        markStage('Copying ROM: ' + pct + '%');
        setStatus('Copying ROM in 2 MB blocks (' + pct + '%)…', 'busy');
      }
    });
    await writeBlobInChunks(new Blob([settingsBytes]), config);
    markStage('Randomizing ROM');
    setStatus('Randomizing ROM…', 'busy');
    const exitCode = await invokeRandomizer(['-s',config,'-i',input,'-o',output]);
    if (exitCode !== 0) throw new Error('Randomizer exited with code ' + exitCode + '. Check your ROM and settings.');
    await deleteJavaFile(input);
    markStage('Preparing download');
    setStatus('Preparing download…', 'busy');
    const blob = await window.cjFileBlob(output);
    if (!blob || !blob.size) throw new Error('No output ROM was generated.');
    const outName = file.name.replace(/\.[^.]+$/, '') + '_randomized.' + outExt;
    downloadUrl = URL.createObjectURL(blob);
    downloadBtn.href = downloadUrl;
    downloadBtn.download = outName;
    downloadBtn.style.display = 'inline-flex';
    clearStage();
    setStatus('Done! ' + outName + ' is ready to download.', 'ok');
  } catch (err) {
    let message = err?.message || String(err);
    try { if (err?.getMessage) message = (await err.getMessage()) || message; } catch {}
    clearStage();
    setStatus('Error: ' + message, 'error');
    console.error(err);
  } finally {
    await deleteJavaFile(input);
    await deleteJavaFile(config);
    await deleteJavaFile(output);
    randomizeBtn.disabled = !selectedRom;
    romInput.disabled = false;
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
  navigator.serviceWorker.register('./service-worker.js').catch(console.warn);
}

// ── Initial state ─────────────────────────────────────────────────────────────
let previousStage = null;
try { previousStage = localStorage.getItem(STAGE_KEY); } catch {}
setStatus(previousStage ? 'Previous run interrupted at: ' + previousStage + '. Choose the ROM to retry (v4 low-memory).' : 'Choose a ROM file to begin (v4 low-memory).', previousStage ? 'error' : '');
if (seedInput) { seedInput.disabled = true; seedInput.placeholder = 'Random (CLI)'; seedInput.title = 'Custom seed is not supported by this CLI.'; }
randomizeBtn.disabled = true;
toggle('.custom-starters-row', false);
toggle('.guaranteed-move-count-row', false);
toggle('.force-evolved-level-row', false);
