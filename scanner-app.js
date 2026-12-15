import { DOMAINS, createScannerStore, parseQuickLine, normalizePriceStatus, savePhoto, readPhoto } from './scanner-store.js?v=3';
import { createDualDrive } from './scanner-drive.js?v=4';
import { createPhotoBooth } from './scanner-booth.js?v=3';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = m => { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(window._st); window._st = setTimeout(() => { t.style.display = 'none'; }, 2400); };
const setStatus = m => { $('status-bar').textContent = m; };

const store = createScannerStore();
const drive = createDualDrive({
  onStatus: setStatus,
  onAuthChange: st => {
    const any = st.work || st.personal;
    $('hdr-drive-btn').classList.toggle('on', any);
    $('hdr-drive-btn').textContent = any ? ('● ' + (st.work && st.personal ? 'Both Drives' : (st.work ? 'Work' : 'Personal'))) : '● Drive';
    $('sync-work-status').textContent = st.work ? '✅ Connected: thebespokerenewal@gmail.com (TBR_Work_Database)' : 'Offline — Locked strictly to thebespokerenewal@gmail.com';
    $('sync-pers-status').textContent = st.personal ? '✅ Connected: sethmcnab13@gmail.com (Personal_Vault_Database)' : 'Offline — Locked strictly to sethmcnab13@gmail.com';
  }
});

// === STICKY CONTEXT ===
$('sticky-owner').value = localStorage.getItem('sc_owner') || 'work';
$('sticky-loc').value = localStorage.getItem('sc_loc') || '';
$('sticky-src').value = localStorage.getItem('sc_src') || '';
$('sticky-owner').onchange = () => localStorage.setItem('sc_owner', $('sticky-owner').value);
$('sticky-loc').oninput = () => localStorage.setItem('sc_loc', $('sticky-loc').value);
$('sticky-src').oninput = () => localStorage.setItem('sc_src', $('sticky-src').value);

let editingItemId = null;

function renderValuation() {
  const s = store.getSummary();
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todayCnt = store.getItems().filter(x => (x.createdAt || 0) >= todayStart.getTime()).length;
  const fmt = n => '$' + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  $('hdr-val-strip').innerHTML = `
    <div class='vcard'><small style='color:#6ee7b7'>✅ Verified</small><b>${fmt(s.verified)}</b><span>TBR Tools: ${fmt(s.workTools)}</span></div>
    <div class='vcard'><small style='color:#fde68a'>🤖 AI / Est</small><b>${fmt(s.aiEst)}</b><span>Salvage: ${fmt(s.salvageTot)}</span></div>
    <div class='vcard'><small style='color:#fca5a5'>Needs Price</small><b>${s.unpriced} items</b><span>Today: +${todayCnt} | All: ${s.totalCount}</span></div>`;
}

// === TABS ===
const PANES = { booth: $('pane-booth'), pantry: $('pane-pantry'), docs: $('pane-docs'), pack: $('pane-pack'), sync: $('pane-sync') };
function showTab(t) {
  if (t !== 'pantry') stopBarcodeCam();
  Object.entries(PANES).forEach(([k, el]) => el.classList.toggle('hidden', k !== t));
  document.querySelectorAll('.nbtn').forEach(b => b.classList.toggle('on', b.dataset.nav === t));
  if (t === 'pack') renderPackList();
  if (t === 'docs') renderDocsList();
}
document.querySelectorAll('.nbtn').forEach(b => b.onclick = () => showTab(b.dataset.nav));
$('hdr-drive-btn').onclick = () => showTab('sync');

// === 1. PHOTO MEASUREMENT BOOTH ===
const booth = createPhotoBooth({
  canvasEl: $('measure-canvas'), hintEl: $('canvas-hint'), refInputEl: $('ref-mm-in'), refUnitEl: $('ref-unit-sel'), readoutEl: $('dims-readout'), onStatus: setStatus
});
function syncMeasureBtns(m) {
  booth.setMode(m);
  [['cal', 'btn-m-cal'], ['len', 'btn-m-len'], ['hei', 'btn-m-hei']].forEach(([k, id]) => $(id).classList.toggle('on', k === m));
}
$('btn-m-cal').onclick = () => syncMeasureBtns('cal');
$('btn-m-len').onclick = () => syncMeasureBtns('len');
$('btn-m-hei').onclick = () => syncMeasureBtns('hei');
$('btn-m-clear').onclick = () => booth.clearMeasurements();
$('ref-mm-in').oninput = () => booth.recompute();
$('ref-unit-sel').onchange = () => booth.recompute();
$('booth-cam-in').onchange = e => { booth.loadFile(e.target.files?.[0], syncMeasureBtns); e.target.value = ''; };
$('booth-file-in').onchange = e => { booth.loadFile(e.target.files?.[0], syncMeasureBtns); e.target.value = ''; };
$('measure-canvas').addEventListener('pointerdown', e => booth.handleTap(e, syncMeasureBtns));

// Bulk Screw Lot + Weight-Count Calculator
$('chk-bulk').onchange = () => {
  const on = $('chk-bulk').checked;
  $('bulk-panel').classList.toggle('hidden', !on);
  if (on) { $('f-domain').value = 'salvage'; if (!$('f-tag').value) $('f-tag').value = store.nextAssetTag('BOX'); if (!$('f-name').value) $('f-name').value = 'Mystery Fastener / Screw Box'; }
};
$('btn-next-tag').onclick = () => {
  const prefix = $('chk-bulk').checked ? 'BOX' : ($('sticky-owner').value === 'work' ? 'TBR' : 'PER');
  $('f-tag').value = store.nextAssetTag(prefix);
};
$('btn-calc-wt').onclick = () => {
  const n = Math.max(1, parseFloat($('bulk-sample-n').value) || 10);
  const sg = parseFloat($('bulk-sample-g').value) || 0;
  const tg = parseFloat($('bulk-total-g').value) || 0;
  if (sg <= 0 || tg <= 0) return toast('Enter Sample weight (g) & Box net weight (g)');
  const estQty = Math.max(1, Math.round((tg / sg) * n));
  $('f-qty').value = String(estQty);
  const note = 'Weight-counted: ' + n + 'pcs=' + sg + 'g, net=' + tg + 'g';
  $('f-notes').value = $('f-notes').value ? ($('f-notes').value + ' | ' + note) : note;
  toast('Calculated ~' + estQty + ' pieces!');
};

// Optional In-App Gemini Vision ID
const GEM_KEY = 'sc_gemini_key_v1';
$('gemini-key-in').value = localStorage.getItem(GEM_KEY) || '';
$('btn-save-gemini').onclick = () => { localStorage.setItem(GEM_KEY, $('gemini-key-in').value.trim()); toast('Saved Gemini key locally'); };
$('btn-ai-photo').onclick = async () => {
  const key = (localStorage.getItem(GEM_KEY) || '').trim();
  if (!key) { showTab('sync'); return toast('Paste Gemini key in Sync, or use free Pack -> AI Contact Sheet!'); }
  const b64 = booth.getAiBase64(); if (!b64) return toast('Take a booth photo first!');
  setStatus('Asking Gemini Vision to identify & appraise photo...');
  const dims = booth.getDimsMm();
  const pTxt = 'Identify this tool, salvaged part, mystery fastener/screw, or food item. ' + (dims ? 'Measured size: ' + dims.join('x') + ' mm. ' : '') + 'Return ONLY valid JSON: {"name":"","domain":"tools|salvage|pantry","brand":"","modelNum":"","usedValueUSD":0,"replacementValueUSD":0,"notes":""}';
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: pTxt }, { inline_data: { mime_type: 'image/jpeg', data: b64 } }] }], generationConfig: { responseMimeType: 'application/json' } })
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const d = JSON.parse((j?.candidates?.[0]?.content?.parts?.[0]?.text || '{}').replace(/```json|```/g, '').trim());
    if (d.domain) $('f-domain').value = d.domain;
    if (d.name) $('f-name').value = d.name;
    if (d.brand) $('f-brand').value = d.brand;
    if (d.modelNum) $('f-model').value = d.modelNum;
    if (typeof d.usedValueUSD === 'number' && d.usedValueUSD > 0) $('f-price').value = d.usedValueUSD.toFixed(2);
    if (typeof d.replacementValueUSD === 'number' && d.replacementValueUSD > 0) $('f-repl').value = d.replacementValueUSD.toFixed(2);
    if (d.notes) $('f-notes').value = d.notes;
    toast('AI Identified: ' + (d.name || 'Item'));
  } catch (e) { setStatus('AI Vision Error: ' + e.message); }
};

// Save / Update Item + Anti-Duplicate Guard
let pendingCand = null, pendingDupExisting = null;
function clearBoothForm() {
  editingItemId = null;
  $('btn-save-item').textContent = '💾 Save Clean Record (With Dup Check)';
  ['f-tag', 'f-serial', 'f-name', 'f-brand', 'f-model', 'f-price', 'f-repl', 'f-barcode', 'f-notes'].forEach(id => { $(id).value = ''; });
  $('f-qty').value = '1'; $('chk-bulk').checked = false; $('bulk-panel').classList.add('hidden');
  booth.resetPhoto();
}
function loadItemForEdit(it) {
  editingItemId = it.id;
  $('sticky-owner').value = it.owner || 'work';
  $('sticky-loc').value = it.location || '';
  $('sticky-src').value = it.salvageSource || '';
  $('f-domain').value = it.domain || 'salvage';
  $('f-cond').value = it.condition || 'Good';
  $('f-tag').value = it.assetTag || '';
  $('f-serial').value = it.serialNum || '';
  $('f-name').value = it.name || '';
  $('f-brand').value = it.brand || '';
  $('f-model').value = it.modelNum || '';
  $('f-qty').value = String(it.qty || 1);
  $('f-price').value = it.unitValue ? String(it.unitValue) : '';
  $('f-repl').value = it.replacementValue ? String(it.replacementValue) : '';
  $('f-barcode').value = it.barcode || '';
  $('f-notes').value = it.notes || '';
  $('btn-save-item').textContent = '✅ Update Existing Record';
  showTab('booth');
  setStatus('Editing: ' + it.name + ' (tap Update to save changes)');
}

async function commitItem(rec) {
  if (booth.getThumbUrl()) {
    const pk = rec.photoKey || ('ph_' + Date.now().toString(36));
    await savePhoto(pk, booth.getThumbUrl());
    rec.photoKey = pk;
  }
  rec.syncedAt = 0;
  await store.saveItem(rec);
  clearBoothForm(); renderValuation();
  toast('Saved ' + rec.qty + 'x ' + rec.name);
  setStatus('Saved [' + (rec.assetTag || rec.owner.toUpperCase()) + '] ' + rec.name);
}

$('btn-save-item').onclick = async () => {
  const name = $('f-name').value.trim(); if (!name) return toast('Enter an Item Name');
  const domain = $('f-domain').value;
  const existingEdit = editingItemId ? store.getItems().find(x => x.id === editingItemId) : null;
  const rec = parseQuickLine(name, domain, {
    owner: $('sticky-owner').value, location: $('sticky-loc').value.trim(), salvageSource: $('sticky-src').value.trim(),
    assetTag: $('f-tag').value.trim(), brand: $('f-brand').value.trim(), modelNum: $('f-model').value.trim(),
    serialNum: $('f-serial').value.trim(), barcode: $('f-barcode').value.trim(), condition: $('f-cond').value,
    notes: $('f-notes').value.trim(), dimsMm: booth.getDimsMm() || existingEdit?.dimsMm || null, qtyApprox: $('chk-bulk').checked && $('bulk-approx-chk').checked
  });
  if (existingEdit) { rec.id = existingEdit.id; rec.createdAt = existingEdit.createdAt; rec.photoKey = existingEdit.photoKey || ''; }
  rec.qty = Math.max(1, parseInt($('f-qty').value, 10) || 1);
  const pr = $('f-price').value.trim(), rp = $('f-repl').value.trim();
  if (pr !== '' && !isNaN(parseFloat(pr))) { rec.unitValue = +parseFloat(pr).toFixed(2); rec.priceStatus = 'verified'; rec.valueEstimated = false; }
  else if (existingEdit) { rec.unitValue = existingEdit.unitValue; rec.priceStatus = existingEdit.priceStatus; }
  if (rp !== '' && !isNaN(parseFloat(rp))) rec.replacementValue = +parseFloat(rp).toFixed(2);

  if (!existingEdit) {
    const dup = store.findDuplicate(rec);
    if (dup) {
      pendingCand = rec; pendingDupExisting = dup.existing;
      $('dup-title').textContent = dup.level === 'hard' ? '🛑 Hard Duplicate Blocked' : '⚠️ Possible Duplicate Found';
      $('dup-msg').textContent = dup.reason + '. Check the existing item below before saving:';
      const ex = dup.existing;
      $('dup-existing-box').innerHTML = `<div class='item-top'><img id='dup-ex-img' class='item-thumb'><div class='item-meta'><b>${esc([ex.brand, ex.name].filter(Boolean).join(' '))}</b><div class='sub'>${esc(ex.assetTag || ex.owner.toUpperCase())} • Qty ${ex.qty} • $${Number(ex.unitValue || 0).toFixed(2)}</div><div class='loc'>📍 ${esc(ex.location || 'No location')}</div></div></div>`;
      if (ex.photoKey) readPhoto(ex.photoKey).then(u => { if (u && $('dup-ex-img')) $('dup-ex-img').src = u; });
      $('dup-force').classList.toggle('hidden', dup.level === 'hard');
      $('dup-modal').classList.add('open');
      return;
    }
  }
  await commitItem(rec);
};
$('dup-cancel').onclick = () => { pendingCand = null; $('dup-modal').classList.remove('open'); };
$('dup-plus1').onclick = async () => {
  if (pendingDupExisting) { pendingDupExisting.qty = (pendingDupExisting.qty || 1) + (pendingCand?.qty || 1); pendingDupExisting.syncedAt = 0; await store.saveItem(pendingDupExisting); renderValuation(); toast('Updated Qty -> ' + pendingDupExisting.qty + 'x'); }
  pendingCand = null; $('dup-modal').classList.remove('open');
};
$('dup-force').onclick = async () => { const c = pendingCand; pendingCand = null; $('dup-modal').classList.remove('open'); if (c) await commitItem(c); };

// === 2. LIVE BARCODE SCANNER & RAPID DUMP ===
let bStream = null, bTimer = 0, lastCode = '', lastAt = 0;
function stopBarcodeCam() {
  if (bTimer) { clearInterval(bTimer); bTimer = 0; }
  if (bStream) { bStream.getTracks().forEach(t => t.stop()); bStream = null; }
  $('barcode-wrap').classList.add('hidden'); $('btn-toggle-cam').textContent = 'Start Camera';
}
$('btn-toggle-cam').onclick = async () => {
  if (bStream) return stopBarcodeCam();
  if (!('BarcodeDetector' in window)) { $('barcode-result').textContent = 'BarcodeDetector needs Chrome on Android.'; return; }
  try {
    const det = new window.BarcodeDetector({ formats: ['upc_a', 'upc_e', 'ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code'] });
    bStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    $('barcode-video').srcObject = bStream; await $('barcode-video').play();
    $('barcode-wrap').classList.remove('hidden'); $('btn-toggle-cam').textContent = 'Stop Camera';
    bTimer = setInterval(async () => {
      try {
        const codes = await det.detect($('barcode-video'));
        if (!codes.length) return;
        const raw = codes[0].rawValue;
        if (!raw || (raw === lastCode && Date.now() - lastAt < 2500)) return;
        lastCode = raw; lastAt = Date.now();
        if (navigator.vibrate) navigator.vibrate(55);
        const ex = store.findByBarcodeOrTag(raw);
        if (ex) {
          if (ex.domain === 'tools') {
            $('barcode-result').textContent = '🛑 ALREADY SCANNED TOOL: ' + ex.name + ' (' + (ex.assetTag || raw) + ') @ ' + (ex.location || '?');
            toast('Already Scanned: ' + ex.name);
          } else {
            ex.qty = (ex.qty || 1) + 1; ex.syncedAt = 0; await store.saveItem(ex); renderValuation();
            $('barcode-result').textContent = '✅ +1 Qty -> ' + ex.name + ' (Now ' + ex.qty + 'x)';
            toast('+1 ' + ex.name);
          }
        } else {
          $('f-barcode').value = raw;
          $('barcode-result').textContent = 'Looking up barcode ' + raw + '...';
          try {
            const r = await fetch('https://world.openfoodfacts.org/api/v0/product/' + encodeURIComponent(raw) + '.json');
            const j = await r.json();
            if (j?.status === 1 && j.product?.product_name) {
              $('f-domain').value = 'pantry'; $('f-name').value = j.product.product_name;
              $('f-brand').value = j.product.brands || ''; $('f-notes').value = j.product.quantity || '';
              showTab('booth'); toast('Food found: ' + j.product.product_name); return;
            }
          } catch {}
          showTab('booth'); toast('New Barcode ' + raw + ' ready in Booth');
        }
      } catch {}
    }, 340);
  } catch (e) { setStatus('Camera error: ' + e.message); }
};

$('btn-rapid-add').onclick = async () => {
  const lines = $('rapid-text').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) return toast('Enter at least 1 line');
  const dom = $('rapid-domain').value; let added = 0;
  for (const ln of lines) {
    const rec = parseQuickLine(ln, dom, { owner: $('sticky-owner').value, location: $('sticky-loc').value.trim(), salvageSource: $('sticky-src').value.trim() });
    if (rec) { await store.saveItem(rec); added++; }
  }
  $('rapid-text').value = ''; renderValuation(); toast('Added ' + added + ' items!');
};

// === 3. HP 4200e PRINTER INBOX + MULTI-PAGE DOCUMENT COMPACTOR ===
let camPages = [], curPage = 0, docFilter = 'doc';
const readDataUrl = f => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result || ''); r.readAsDataURL(f); });
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

async function renderDocPage(raw, rot, mode, maxW = 1400) {
  const img = await loadImg(raw), swap = (rot % 180) !== 0;
  const sc = Math.min(1, maxW / Math.max(img.width, img.height)), w = Math.round(img.width * sc), h = Math.round(img.height * sc);
  const cv = document.createElement('canvas'); cv.width = swap ? h : w; cv.height = swap ? w : h;
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.save(); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(rot * Math.PI / 180); ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore();
  if (mode === 'doc' || mode === 'bw') {
    const im = ctx.getImageData(0, 0, cv.width, cv.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (mode === 'bw') { const v = lum > 152 ? 255 : (lum < 95 ? 0 : Math.max(0, Math.min(255, (lum - 95) * 4.5))); d[i] = d[i + 1] = d[i + 2] = v; }
      else { for (let c = 0; c < 3; c++) { const v = (d[i + c] - 128) * 1.38 + 142; d[i + c] = v > 236 ? 255 : (v < 0 ? 0 : v); } }
    }
    ctx.putImageData(im, 0, 0);
  }
  return cv.toDataURL('image/jpeg', 0.78);
}

async function ocrPdfBlob(blob, onProg) {
  if (!window.pdfjsLib) {
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  const pdf = await window.pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
  let out = ''; const maxP = Math.min(pdf.numPages, 15);
  for (let p = 1; p <= maxP; p++) {
    onProg('OCR PDF p' + p + '/' + maxP + '...');
    const pg = await pdf.getPage(p), tc = await pg.getTextContent();
    const native = tc.items.map(i => i.str).join(' ').trim();
    if (native.length > 25) out += '\n--- Page ' + p + ' ---\n' + native;
    else if (window.Tesseract) {
      const vp = pg.getViewport({ scale: 1.4 }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      try { const r = await window.Tesseract.recognize(cv.toDataURL('image/jpeg', 0.78), 'eng'); out += '\n--- Page ' + p + ' ---\n' + (r.data.text || '').trim(); } catch {}
    }
  }
  return { text: out.trim(), pages: pdf.numPages };
}

async function pullPrinterInbox(vaultKey) {
  if (!drive.isConn(vaultKey)) { showTab('sync'); return toast('Reconnect ' + vaultKey + ' Drive in Sync first!'); }
  const st = $('printer-status'); st.textContent = 'Checking _Scanner_Inbox on ' + vaultKey + ' Drive...';
  try {
    const { inboxId, files, totalInFolder } = await drive.listPrinterInbox(vaultKey);
    if (!files.length) { st.textContent = totalInFolder ? ('All ' + totalInFolder + ' file(s) in _Scanner_Inbox already imported!') : 'Inbox empty — scan papers from HP 4200e into _Scanner_Inbox.'; return; }
    for (let i = 0; i < files.length; i++) {
      const f = files[i]; st.textContent = 'Processing ' + (i + 1) + '/' + files.length + ': ' + f.name;
      const blob = await drive.downloadDriveBlob(vaultKey, f.id);
      let text = '', pages = 1;
      if (/\.pdf$/i.test(f.name) || f.mimeType === 'application/pdf') {
        const r = await ocrPdfBlob(blob, m => { st.textContent = '[' + (i + 1) + '/' + files.length + '] ' + m; });
        text = r.text; pages = r.pages;
      } else if (window.Tesseract) {
        try { const r = await window.Tesseract.recognize(blob, 'eng'); text = (r.data.text || '').trim(); } catch {}
      }
      const destFolder = $('docs-dest-folder')?.value || 'General';
      st.textContent = 'Copying ' + f.name + ' into ' + destFolder + ' on Drive...';
      const up = await drive.uploadBlob(vaultKey, blob, f.name, destFolder);
      await drive.archiveInboxFile(vaultKey, f.id, inboxId);
      const finalId = up.id || f.id;
      const finalLink = up.link || ('https://drive.google.com/file/d/' + finalId + '/view');
      await store.saveDoc({ id: 'doc_' + Date.now() + '_' + i, owner: vaultKey, title: f.name.replace(/\.[^.]+$/, ''), folder: destFolder, tag: 'HP-4200e', pages, text, driveId: finalId, driveLink: finalLink, date: new Date().toLocaleDateString('en-US') });
    }
    st.textContent = '✅ Pulled & OCRed ' + files.length + ' HP 4200e scan(s)! Tap Push in Pack to send to Database.';
    renderDocsList(); toast('Pulled ' + files.length + ' printer scans!');
  } catch (e) { st.textContent = 'Printer Pull Error: ' + e.message; }
}
$('btn-pull-work-inbox').onclick = () => pullPrinterInbox('work');
$('btn-pull-pers-inbox').onclick = () => pullPrinterInbox('personal');

async function updateStudio() {
  if (!camPages.length) return;
  camPages[curPage].out = await renderDocPage(camPages[curPage].raw, camPages[curPage].rot, docFilter, 1400);
  $('st-preview').src = camPages[curPage].out;
  ['orig', 'doc', 'bw'].forEach(k => $('st-f-' + k).classList.toggle('on', docFilter === k));
  $('st-strip').innerHTML = camPages.map((p, i) => `<div class='pthumb ${i === curPage ? 'on' : ''}' data-pi='${i}'><img src='${p.out || p.raw}'><span>${i + 1}</span></div>`).join('');
  $('st-strip').querySelectorAll('[data-pi]').forEach(el => el.onclick = () => { curPage = +el.dataset.pi; updateStudio(); });
}
$('doc-cam-in').onchange = async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; camPages = [{ raw: await readDataUrl(f), rot: 0, out: '' }]; curPage = 0; $('doc-studio-modal').classList.add('open'); updateStudio(); };
$('st-add-page').onchange = async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; camPages.push({ raw: await readDataUrl(f), rot: 0, out: '' }); curPage = camPages.length - 1; updateStudio(); };
$('st-close').onclick = () => { camPages = []; $('doc-studio-modal').classList.remove('open'); };
$('st-f-orig').onclick = () => { docFilter = 'orig'; updateStudio(); };
$('st-f-doc').onclick = () => { docFilter = 'doc'; updateStudio(); };
$('st-f-bw').onclick = () => { docFilter = 'bw'; updateStudio(); };
$('st-rot').onclick = () => { if (camPages.length) { camPages[curPage].rot = (camPages[curPage].rot + 90) % 360; updateStudio(); } };
$('st-save-pdf').onclick = async () => {
  if (!camPages.length) return;
  const pr = $('st-prog'); pr.classList.remove('hidden');
  const owner = $('sticky-owner').value, folder = $('st-folder').value, tag = $('st-tag').value.trim();
  try {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
    const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
    let ocr = '';
    for (let i = 0; i < camPages.length; i++) {
      pr.textContent = 'Compacting & OCR page ' + (i + 1) + '/' + camPages.length + '...';
      const out = await renderDocPage(camPages[i].raw, camPages[i].rot, docFilter, 1400);
      if (i > 0) pdf.addPage();
      const im = await loadImg(out), r = Math.min((W - 24) / im.width, (H - 24) / im.height);
      pdf.addImage(out, 'JPEG', (W - im.width * r) / 2, (H - im.height * r) / 2, im.width * r, im.height * r);
      if (window.Tesseract) { try { const res = await window.Tesseract.recognize(out, 'eng'); ocr += '\n' + (res.data.text || '').trim(); } catch {} }
    }
    const title = $('st-title').value.trim() || ('Scan_' + new Date().toISOString().slice(0, 10));
    const fname = title.replace(/[^a-z0-9-_ ]+/gi, '').replace(/\s+/g, '_') + '.pdf';
    const up = drive.isConn(owner) ? await drive.uploadBlob(owner, pdf.output('blob'), fname, folder) : { id: '', link: '' };
    await store.saveDoc({ id: 'doc_' + Date.now(), owner, title, folder, tag, pages: camPages.length, text: ocr.trim(), driveId: up.id, driveLink: up.link, date: new Date().toLocaleDateString('en-US') });
    camPages = []; $('st-title').value = ''; $('doc-studio-modal').classList.remove('open'); renderDocsList();
    toast(up.link ? 'Uploaded compacted PDF to Drive!' : 'Saved locally (Connect Drive to upload)');
  } catch (e) { toast('Error: ' + e.message); }
  pr.classList.add('hidden');
};

$('doc-file-in').onchange = async e => {
  const arr = [...(e.target.files || [])]; e.target.value = ''; if (!arr.length) return;
  const pr = $('doc-prog'); pr.classList.remove('hidden');
  const owner = $('sticky-owner').value;
  for (let i = 0; i < arr.length; i++) {
    const f = arr[i]; pr.textContent = 'Processing ' + (i + 1) + '/' + arr.length + ': ' + f.name;
    let text = '', pages = 1;
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { const r = await ocrPdfBlob(f, m => { pr.textContent = m; }); text = r.text; pages = r.pages; }
    else if (window.Tesseract) { try { const r = await window.Tesseract.recognize(f, 'eng'); text = (r.data.text || '').trim(); } catch {} }
    const destFolder = $('docs-dest-folder')?.value || 'General';
    const up = drive.isConn(owner) ? await drive.uploadBlob(owner, f, f.name, destFolder) : { id: '', link: '' };
    await store.saveDoc({ id: 'doc_' + Date.now() + '_' + i, owner, title: f.name.replace(/\.[^.]+$/, ''), folder: destFolder, tag: 'Import', pages, text, driveId: up.id, driveLink: up.link, date: new Date().toLocaleDateString('en-US') });
  }
  pr.classList.add('hidden'); renderDocsList(); toast('Imported ' + arr.length + ' doc(s)!');
};

function renderDocsList() {
  const el = $('doc-list'), list = store.getDocs();
  el.innerHTML = list.length ? list.slice(0, 40).map(d => `<div class='item-card'><div class='item-top'><div class='item-meta'><b>${esc(d.title)}</b><div class='sub'>${esc(d.owner.toUpperCase())} • ${esc(d.folder)} • ${d.pages || 1}pg • ${d.driveLink ? '☁️ Drive' : '📱 Local'}</div>${d.text ? `<div style='font-size:10px;color:#94a3b8;margin-top:3px'>${esc(d.text.slice(0, 100))}...</div>` : ''}</div><button class='btn sm red' data-deldoc='${d.id}'>X</button></div></div>`).join('') : '<div style="text-align:center;color:#64748b;font-size:12px;padding:12px">No compacted documents yet.</div>';
  el.querySelectorAll('[data-deldoc]').forEach(b => b.onclick = async () => { await store.deleteDoc(b.dataset.deldoc); renderDocsList(); });
}

// === 4. PACK, AI CONTACT SHEET & COMPACTED DATABASE PUSH ===
let packDomain = 'all', packSource = '';
function getFilteredPack() {
  return store.query({ owner: $('pack-owner-filter').value, domain: packDomain, search: $('pack-search').value, source: packSource, priceFilter: $('pack-price-filter').value });
}
function renderPackList() {
  renderValuation();
  const tabs = $('pack-domain-tabs'); tabs.innerHTML = '';
  [{ id: 'all', short: 'All' }, ...DOMAINS].forEach(d => {
    const b = document.createElement('button'); b.className = 'chip' + (packDomain === d.id ? ' on' : '');
    b.textContent = d.short; b.onclick = () => { packDomain = d.id; packSource = ''; renderPackList(); }; tabs.appendChild(b);
  });
  const srcs = store.getSalvageBySource(), scEl = $('salvage-chips');
  if ((packDomain === 'all' || packDomain === 'salvage') && srcs.length) {
    scEl.classList.remove('hidden');
    scEl.innerHTML = '<div style="font-size:10px;font-weight:900;color:#38bdf8;margin-bottom:5px">SALVAGE TOTALS BY APPLIANCE (TAP TO FILTER):</div>';
    const row = document.createElement('div'); row.className = 'chip-row';
    srcs.forEach(s => {
      const b = document.createElement('button'); b.className = 'chip' + (packSource === s.source ? ' on' : '');
      b.textContent = s.source + ' • $' + s.total.toFixed(2) + ' (' + s.count + ')';
      b.onclick = () => { packSource = packSource === s.source ? '' : s.source; renderPackList(); }; row.appendChild(b);
    });
    scEl.appendChild(row);
  } else scEl.classList.add('hidden');

  const rows = getFilteredPack(), el = $('pack-items-list'); el.innerHTML = '';
  if (!rows.length) { el.innerHTML = '<div style="text-align:center;color:#64748b;font-size:12px;padding:16px">No matching items yet.</div>'; return; }
  rows.slice(0, 100).forEach(it => {
    const ps = normalizePriceStatus(it), tot = Number(it.qty || 1) * Number(it.unitValue || 0);
    const bdg = ps === 'verified' ? '✅ Verified' : (ps === 'ai' ? '🤖 AI' : (ps === 'estimated' ? '⚠️ Est' : '❓ Unpriced'));
    const col = (ps === 'verified' || ps === 'ai') ? '#6ee7b7' : (ps === 'estimated' ? '#fde68a' : '#fca5a5');
    const syncMark = it.syncedAt ? ' • ☁️ Synced' : '';
    const card = document.createElement('div'); card.className = 'item-card';
    const top = document.createElement('div'); top.className = 'item-top';
    if (it.photoKey) {
      const im = document.createElement('img'); im.className = 'item-thumb';
      readPhoto(it.photoKey).then(u => { if (u) im.src = u; }); top.appendChild(im);
    }
    const meta = document.createElement('div'); meta.className = 'item-meta';
    meta.innerHTML = `<b>${esc([it.brand, it.name].filter(Boolean).join(' '))}</b>
      <div class='sub'>${it.owner === 'work' ? '💼 TBR' : '🔒 PERS'} • ${esc(it.domain.toUpperCase())}${it.assetTag ? ' • ' + esc(it.assetTag) : ''}${it.modelNum ? ' • #' + esc(it.modelNum) : ''}${syncMark}</div>
      ${it.location ? `<div class='loc'>📍 ${esc(it.location)}${it.salvageSource ? ' • From ' + esc(it.salvageSource) : ''}</div>` : ''}
      ${Array.isArray(it.dimsMm) ? `<div style='font-size:10px;color:#6ee7b7;font-family:ui-monospace,monospace'>📐 ${it.dimsMm.join('×')}mm</div>` : ''}`;
    const pr = document.createElement('div'); pr.className = 'item-price';
    pr.innerHTML = `<b style='font-size:13px;color:${col}'>$${tot.toFixed(2)}</b><div style='font-size:10px;color:#94a3b8;font-family:ui-monospace,monospace'>${it.qtyApprox ? '~' : ''}${it.qty}×$${Number(it.unitValue || 0).toFixed(2)}</div><div style='font-size:9px;font-weight:800;color:${col}'>${bdg}</div>`;
    top.append(meta, pr); card.appendChild(top);
    const acts = document.createElement('div'); acts.className = 'item-acts';
    const mk = (t, c, fn) => { const b = document.createElement('button'); b.className = 'btn sm ' + c; b.textContent = t; b.onclick = fn; return b; };
    acts.append(mk('-1', '', async () => { if (it.qty > 1) { it.qty--; it.syncedAt = 0; await store.saveItem(it); renderPackList(); } }),
      mk('+1', '', async () => { it.qty++; it.syncedAt = 0; await store.saveItem(it); renderPackList(); }),
      mk('Edit', '', () => loadItemForEdit(it)),
      mk('Verify $', 'cyan', async () => { const v = prompt('Verified Unit USD for ' + it.name + ':', String(it.unitValue || '')); if (v !== null && !isNaN(parseFloat(v))) { it.unitValue = +parseFloat(v).toFixed(2); it.priceStatus = 'verified'; it.syncedAt = 0; await store.saveItem(it); renderPackList(); } }),
      mk(it.owner === 'work' ? 'Move Pers' : 'Move TBR', 'gold', async () => { if (it.domain === 'pantry') return toast('Pantry stays strictly Personal'); it.owner = it.owner === 'work' ? 'personal' : 'work'; it.syncedAt = 0; await store.saveItem(it); renderPackList(); }),
      mk('X', 'red', async () => { await store.deleteItem(it.id); renderPackList(); }));
    card.appendChild(acts); el.appendChild(card);
  });
}
$('pack-owner-filter').onchange = renderPackList;
$('pack-price-filter').onchange = renderPackList;
$('pack-search').oninput = renderPackList;

$('btn-contact-sheet').onclick = async () => {
  let list = getFilteredPack().filter(x => normalizePriceStatus(x) !== 'verified');
  if (!list.length) list = getFilteredPack();
  if (!list.length) return toast('No items to pack');
  setStatus('Stitching Contact Sheet...');
  const res = await store.buildAiContactSheet(list);
  const a = document.createElement('a'); a.href = res.dataUrl; a.download = 'AI-Appraisal-Contact-Sheet-' + new Date().toISOString().slice(0, 10) + '.jpg'; a.click();
  try { await navigator.clipboard.writeText(res.promptText); toast('Downloaded ' + res.count + '-item Contact Sheet & Copied AI Prompt!'); }
  catch { prompt('Contact Sheet downloaded! Copy this AI prompt:', res.promptText); }
  setStatus('Ready — upload that 1 Contact Sheet image + paste prompt to Gemini!');
};

$('btn-copy-ai-text').onclick = async () => {
  const res = await store.buildAiContactSheet(getFilteredPack());
  try { await navigator.clipboard.writeText(res.promptText); toast('Copied AI Appraisal Prompt!'); }
  catch { prompt('Copy AI Prompt:', res.promptText); }
};

$('btn-import-prices').onclick = async () => {
  const raw = prompt('Paste the JSON price array returned by Gemini:'); if (!raw) return;
  try {
    const n = await store.applyAiPrices(JSON.parse(raw.replace(/```json|```/g, '').trim()));
    renderPackList(); toast('🤖 Updated AI market prices on ' + n + ' items!');
  } catch (e) { toast('Invalid JSON: ' + e.message); }
};

$('btn-push-work-bundle').onclick = async () => {
  try {
    const b = store.buildCompactedBundle('work');
    const res = await drive.pushCompactedBundle('work', b);
    const now = Date.now();
    for (const it of b.items) { it.syncedAt = now; await store.saveItem(it); }
    renderPackList();
    toast('💼 Pushed ' + res.count + ' Work items -> TBR_Work_Database!');
  } catch (e) { showTab('sync'); toast(e.message); }
};
$('btn-push-pers-bundle').onclick = async () => {
  try {
    const b = store.buildCompactedBundle('personal');
    const res = await drive.pushCompactedBundle('personal', b);
    const now = Date.now();
    for (const it of b.items) { it.syncedAt = now; await store.saveItem(it); }
    renderPackList();
    toast('🔒 Pushed ' + res.count + ' Master items -> Personal 5TB Vault!');
  } catch (e) { showTab('sync'); toast(e.message); }
};
$('btn-dl-bundle').onclick = () => {
  const own = $('pack-owner-filter').value === 'work' ? 'work' : 'personal';
  const b = store.buildCompactedBundle(own);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }));
  a.download = 'scanner-' + own + '-bundle-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  toast('Downloaded compacted bundle for Database / TARDIS import!');
};
$('btn-dl-csv').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.exportCsv(getFilteredPack())], { type: 'text/csv' }));
  a.download = 'shop-inventory-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  toast('Exported CSV Ledger!');
};

// === 5. DUAL-ACCOUNT SYNC BUTTONS ===
$('btn-auth-work').onclick = () => drive.connect('work').catch(() => {});
$('btn-signout-work').onclick = () => drive.signOut('work');
$('btn-auth-pers').onclick = () => drive.connect('personal').catch(() => {});
$('btn-signout-pers').onclick = () => drive.signOut('personal');

store.loadAll().then(() => { renderValuation(); });