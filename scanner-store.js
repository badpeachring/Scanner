export const DOMAINS = [
  { id: 'tools',       short: 'Tools ($)',  col: '#f59e0b' },
  { id: 'salvage',     short: 'Salvage',    col: '#22d3ee' },
  { id: 'pantry',      short: 'Pantry',     col: '#34d399' },
  { id: 'world_props', short: '3D Props',   col: '#c084fc' }
];

const DB_NAME = 'scanner_hub_v1';
const ST_ITEMS = 'items';
const ST_PHOTOS = 'photos';
const ST_DOCS = 'docs';

const VALUE_HINTS = [
  [/control board|mainboard|motherboard|inverter board/i, 55, 'electronics'],
  [/power supply|atx psu|psu/i, 28, 'electrical'],
  [/drive motor|dryer motor|washer motor|induction motor|blower motor/i, 45, 'motor'],
  [/stepper motor|dc motor|servo/i, 15, 'motor'],
  [/heating element|heater coil/i, 26, 'appliance'],
  [/magnetron|compressor/i, 38, 'appliance'],
  [/transformer|copper wire|copper coil|wiring harness/i, 18, 'electrical'],
  [/relay|contactor|solenoid|capacitor/i, 9, 'electrical'],
  [/thermal fuse|blade fuse|fuse/i, 4, 'electrical'],
  [/cooling fan|120mm fan|heatsink/i, 7, 'cooling'],
  [/bolt|screw|nut|washer|lag|fastener|anchor/i, 0.20, 'fasteners'],
  [/beans|soup|corn|tomato|tuna|chili|canned/i, 1.65, 'canned'],
  [/rice|pasta|flour|oats|sugar|oil/i, 4.25, 'dry_goods'],
  [/chicken|beef|pork|steak|frozen/i, 8.50, 'freezer']
];

const TOOL_RX = /\b(drill|driver|saw|grinder|wrench|ratchet|socket|pliers|hammer|multimeter|welder|compressor|generator|sander|router|clamp|level|ladder|torch|soldering|dewalt|milwaukee|makita|ryobi|craftsman|snap-on|klein|bosch|kobalt|ridgid|husky|bauer|hercules)\b/i;
const PANTRY_RX = /\b(beans|rice|pasta|flour|sugar|salt|oil|soup|canned|tuna|chicken|beef|pork|coffee|tea|oats|cereal|spice|sauce|broth|milk|butter|frozen|pantry|oz|lb)\b/i;
const SALVAGE_RX = /\b(fuse|bolt|screw|nut|washer|motor|relay|capacitor|resistor|wire|cable|psu|pcb|board|switch|bearing|pulley|belt|heater|element|fan|heatsink|sensor|thermistor|copper|dryer|microwave|salvage|m[2-9]|m1[0-6]|\d+a\b|\d+v\b)\b/i;

export function normalizePriceStatus(it) {
  if (it.priceStatus) return it.priceStatus;
  if (Number(it.unitValue || 0) <= 0) return 'unpriced';
  return it.valueEstimated ? 'estimated' : 'verified';
}

export function parseQuickLine(rawText, lockedDomain = 'auto', ctx = {}) {
  let txt = String(rawText || '').trim();
  if (!txt) return null;
  let location = ctx.location || '';
  const locM = txt.match(/@\s*([^$]+)$/i);
  if (locM) { location = locM[1].trim(); txt = txt.slice(0, locM.index).trim(); }
  let unitValue = null;
  const prM = txt.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  if (prM) { unitValue = parseFloat(prM[1]); txt = txt.replace(prM[0], ' ').trim(); }
  let salvageSource = ctx.salvageSource || '';
  const srcM = txt.match(/\bfrom\s+([a-z0-9#\-\s]{2,36})$/i);
  if (srcM) { salvageSource = srcM[1].trim(); txt = txt.slice(0, srcM.index).trim(); }
  let qty = 1;
  const qLead = txt.match(/^(\d+)\s*[xX]\s+/);
  if (qLead) { qty = Math.max(1, parseInt(qLead[1], 10)); txt = txt.slice(qLead[0].length).trim(); }
  else {
    const qEnd = txt.match(/\b(?:qty[:=]?\s*|[xX])(\d+)\b/i);
    if (qEnd) { qty = Math.max(1, parseInt(qEnd[1], 10)); txt = txt.replace(qEnd[0], ' ').trim(); }
  }
  const specs = {};
  const aM = txt.match(/(\d+(?:\.\d+)?)\s*(?:a|amp|amps)\b/i); if (aM) specs.amps = aM[1] + 'A';
  const vM = txt.match(/(\d+(?:\.\d+)?)\s*(?:v|volt|volts)\b/i); if (vM) specs.volts = vM[1] + 'V';
  const mM = txt.match(/\b(M\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)?)\b/i); if (mM) specs.thread = mM[1].toUpperCase();
  const sM = txt.match(/\b(\d+\/\d+-\d+)\b/); if (sM) specs.thread = sM[1];
  const wM = txt.match(/(\d+(?:\.\d+)?)\s*(oz|lb|lbs|kg|g|ml|l)\b/i); if (wM) specs.measure = wM[1] + ' ' + wM[2].toLowerCase();

  const name = txt.replace(/\s+/g, ' ').trim() || 'Unnamed Item';
  let domain = lockedDomain;
  if (!domain || domain === 'auto') {
    if (salvageSource) domain = 'salvage';
    else if (TOOL_RX.test(name)) domain = 'tools';
    else if (PANTRY_RX.test(name)) domain = 'pantry';
    else if (SALVAGE_RX.test(name)) domain = 'salvage';
    else domain = 'salvage';
  }
  // Strict privacy rule: Pantry is ALWAYS personal even if sticky-owner is set to Work
  const owner = domain === 'pantry' ? 'personal' : (ctx.owner === 'work' ? 'work' : 'personal');

  let estVal = 0, subCategory = domain === 'tools' ? 'tool' : 'general';
  for (const [rx, val, sub] of VALUE_HINTS) {
    if (rx.test(name + ' ' + salvageSource)) { estVal = val; subCategory = sub; break; }
  }
  // Never auto-guess prices for Tools — keeps $30k business valuation 100% honest!
  let finalUnit = 0, priceStatus = 'unpriced';
  if (unitValue !== null) { finalUnit = unitValue; priceStatus = 'verified'; }
  else if (domain !== 'tools' && estVal > 0) { finalUnit = estVal; priceStatus = 'estimated'; }

  return {
    id: 'sc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    owner, domain, subCategory, name,
    assetTag: ctx.assetTag || '',
    brand: ctx.brand || '',
    modelNum: ctx.modelNum || '',
    serialNum: ctx.serialNum || '',
    barcode: ctx.barcode || '',
    qty, qtyApprox: !!ctx.qtyApprox,
    unitValue: +Number(finalUnit).toFixed(2),
    replacementValue: +Number(unitValue || 0).toFixed(2),
    priceStatus, valueEstimated: priceStatus !== 'verified',
    condition: ctx.condition || (domain === 'salvage' ? 'Salvaged' : 'Good'),
    salvageSource, location,
    dimsMm: ctx.dimsMm || null,
    specs, notes: ctx.notes || '',
    photoKey: ctx.photoKey || '',
    createdAt: Date.now(), updatedAt: Date.now()
  };
}

function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(ST_ITEMS)) d.createObjectStore(ST_ITEMS, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(ST_PHOTOS)) d.createObjectStore(ST_PHOTOS);
      if (!d.objectStoreNames.contains(ST_DOCS)) d.createObjectStore(ST_DOCS, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function savePhoto(key, dataUrl) {
  const d = await openDb();
  return new Promise((res, rej) => {
    const tx = d.transaction(ST_PHOTOS, 'readwrite');
    tx.objectStore(ST_PHOTOS).put(dataUrl, key);
    tx.oncomplete = res; tx.onerror = () => rej(tx.error);
  });
}
export async function readPhoto(key) {
  if (!key) return null;
  try {
    const d = await openDb();
    return await new Promise(res => {
      const r = d.transaction(ST_PHOTOS, 'readonly').objectStore(ST_PHOTOS).get(key);
      r.onsuccess = () => res(r.result || null); r.onerror = () => res(null);
    });
  } catch { return null; }
}

export function createScannerStore() {
  let items = [], docs = [];

  async function loadAll() {
    const d = await openDb();
    items = await new Promise(res => { const r = d.transaction(ST_ITEMS, 'readonly').objectStore(ST_ITEMS).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); });
    docs = await new Promise(res => { const r = d.transaction(ST_DOCS, 'readonly').objectStore(ST_DOCS).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); });
    items.forEach(x => { x.priceStatus = normalizePriceStatus(x); });
    items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    docs.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    return { items, docs };
  }

  async function saveItem(item) {
    const ps = normalizePriceStatus(item);
    const rec = { ...item, priceStatus: ps, valueEstimated: ps !== 'verified', updatedAt: Date.now(), createdAt: item.createdAt || Date.now() };
    const d = await openDb();
    await new Promise((res, rej) => { const tx = d.transaction(ST_ITEMS, 'readwrite'); tx.objectStore(ST_ITEMS).put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    const i = items.findIndex(x => x.id === rec.id);
    if (i !== -1) items[i] = rec; else items.unshift(rec);
    return rec;
  }

  async function deleteItem(id) {
    const cur = items.find(x => x.id === id);
    const d = await openDb();
    await new Promise((res, rej) => {
      const tx = d.transaction([ST_ITEMS, ST_PHOTOS], 'readwrite');
      tx.objectStore(ST_ITEMS).delete(id);
      if (cur?.photoKey) tx.objectStore(ST_PHOTOS).delete(cur.photoKey);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    items = items.filter(x => x.id !== id);
  }

  async function saveDoc(docRec) {
    const rec = { ...docRec, ts: docRec.ts || Date.now() };
    const d = await openDb();
    await new Promise((res, rej) => { const tx = d.transaction(ST_DOCS, 'readwrite'); tx.objectStore(ST_DOCS).put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    const i = docs.findIndex(x => x.id === rec.id);
    if (i !== -1) docs[i] = rec; else docs.unshift(rec);
    return rec;
  }

  async function deleteDoc(id) {
    const d = await openDb();
    await new Promise((res, rej) => { const tx = d.transaction(ST_DOCS, 'readwrite'); tx.objectStore(ST_DOCS).delete(id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    docs = docs.filter(x => x.id !== id);
  }

  // === ANTI-DUPLICATE CHECKER (PROTECTS $30K TOOL LEDGER) ===
  function findDuplicate(cand) {
    const sn = String(cand.serialNum || '').trim().toLowerCase();
    const tg = String(cand.assetTag || '').trim().toLowerCase();
    const bc = String(cand.barcode || '').trim().toLowerCase();
    const br = String(cand.brand || '').trim().toLowerCase();
    const md = String(cand.modelNum || '').trim().toLowerCase();
    const nm = String(cand.name || '').trim().toLowerCase();

    if (sn) {
      const m = items.find(x => String(x.serialNum || '').trim().toLowerCase() === sn);
      if (m) return { level: 'hard', reason: 'Exact Serial Number match (' + cand.serialNum + ')', existing: m };
    }
    if (tg) {
      const m = items.find(x => String(x.assetTag || '').trim().toLowerCase() === tg);
      if (m) return { level: 'hard', reason: 'Asset Tag / Box ID already used (' + cand.assetTag + ')', existing: m };
    }
    if (bc) {
      const m = items.find(x => String(x.barcode || '').trim().toLowerCase() === bc);
      if (m) return { level: 'barcode', reason: 'Barcode already in vault (' + cand.barcode + ')', existing: m };
    }
    if (br && md) {
      const m = items.find(x => String(x.brand || '').trim().toLowerCase() === br && String(x.modelNum || '').trim().toLowerCase() === md);
      if (m) return { level: 'soft', reason: 'Same Brand & Model already logged (' + cand.brand + ' ' + cand.modelNum + ')', existing: m };
    }
    if (cand.domain === 'tools' && nm.length >= 6) {
      const m = items.find(x => x.domain === 'tools' && String(x.name || '').trim().toLowerCase() === nm);
      if (m) return { level: 'soft', reason: 'Tool with identical name already exists', existing: m };
    }
    return null;
  }

  function nextAssetTag(prefix = 'TBR') {
    const p = prefix.toUpperCase() + '-';
    let maxN = 0;
    items.forEach(x => {
      const t = String(x.assetTag || '').toUpperCase();
      if (t.startsWith(p)) { const n = parseInt(t.slice(p.length), 10); if (!isNaN(n) && n > maxN) maxN = n; }
    });
    return p + String(maxN + 1).padStart(3, '0');
  }

  function query({ owner = 'all', domain = 'all', search = '', source = '', priceFilter = 'all' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    const src = String(source || '').trim().toLowerCase();
    return items.filter(it => {
      if (owner !== 'all' && it.owner !== owner) return false;
      if (domain !== 'all' && it.domain !== domain) return false;
      if (src && String(it.salvageSource || '').toLowerCase() !== src) return false;
      const ps = normalizePriceStatus(it);
      if (priceFilter === 'unpriced' && ps !== 'unpriced' && ps !== 'estimated') return false;
      if (priceFilter === 'verified' && ps !== 'verified' && ps !== 'ai') return false;
      if (!q) return true;
      return [it.name, it.brand, it.modelNum, it.serialNum, it.assetTag, it.barcode, it.location, it.salvageSource, it.notes].join(' ').toLowerCase().includes(q);
    });
  }

  function getSummary() {
    let verified = 0, aiEst = 0, unpriced = 0, workTools = 0, salvageTot = 0;
    items.forEach(it => {
      const tv = Number(it.qty || 1) * Number(it.unitValue || 0), ps = normalizePriceStatus(it);
      if (ps === 'verified') verified += tv;
      else if (ps === 'ai' || ps === 'estimated') aiEst += tv;
      else unpriced++;
      if (it.owner === 'work' && it.domain === 'tools') workTools += tv;
      if (it.domain === 'salvage') salvageTot += tv;
    });
    return { verified, aiEst, unpriced, workTools, salvageTot, totalCount: items.length };
  }

  function getSalvageBySource() {
    const m = new Map();
    items.filter(x => x.domain === 'salvage' && x.salvageSource).forEach(x => {
      const k = x.salvageSource.trim();
      if (!m.has(k)) m.set(k, { source: k, count: 0, total: 0 });
      const e = m.get(k); e.count++; e.total += Number(x.qty || 1) * Number(x.unitValue || 0);
    });
    return [...m.values()].sort((a, b) => b.total - a.total);
  }

  async function applyAiPrices(arr) {
    if (!Array.isArray(arr)) return 0;
    let n = 0;
    for (const u of arr) {
      const it = items.find(x => x.id === u.id) || (u.assetTag ? items.find(x => x.assetTag === u.assetTag) : null);
      if (!it) continue;
      if (typeof u.unitValue === 'number' && !isNaN(u.unitValue)) { it.unitValue = +u.unitValue.toFixed(2); it.priceStatus = 'ai'; }
      if (typeof u.replacementValue === 'number' && !isNaN(u.replacementValue)) it.replacementValue = +u.replacementValue.toFixed(2);
      if (u.name && it.name.toLowerCase().includes('mystery')) it.name = String(u.name);
      if (u.brand) it.brand = String(u.brand);
      if (u.modelNum) it.modelNum = String(u.modelNum);
      if (u.subCategory) it.subCategory = String(u.subCategory);
      if (u.notes) it.notes = it.notes ? (it.notes + ' | ' + u.notes) : String(u.notes);
      await saveItem(it); n++;
    }
    return n;
  }

  // === COMPACTED BUNDLE BUILDER (ENFORCES STRICT PRIVACY WALL!) ===
  function buildCompactedBundle(targetVault = 'work') {
    // Work vault ONLY receives owner==='work' Tools & Salvage — zero personal/pantry leakage!
    const filteredItems = targetVault === 'work'
      ? items.filter(x => x.owner === 'work' && (x.domain === 'tools' || x.domain === 'salvage'))
      : items.slice();
    const filteredDocs = targetVault === 'work'
      ? docs.filter(d => d.owner === 'work')
      : docs.slice();
    return {
      schema: 'tardis_scanner_bundle_v1',
      vault: targetVault,
      exportedAt: new Date().toISOString(),
      itemCount: filteredItems.length,
      docCount: filteredDocs.length,
      items: filteredItems,
      docs: filteredDocs.map(({ thumb, ...rest }) => rest)
    };
  }

  // === 16-TILE NUMBERED CONTACT SHEET GENERATOR FOR AI VALUATION ===
  async function buildAiContactSheet(targetItems) {
    const list = targetItems.slice(0, 16);
    const cols = list.length <= 4 ? 2 : (list.length <= 9 ? 3 : 4);
    const rows = Math.ceil(list.length / cols);
    const tile = 400;
    const cv = document.createElement('canvas'); cv.width = cols * tile; cv.height = rows * tile;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#070b12'; ctx.fillRect(0, 0, cv.width, cv.height);

    const promptLines = [
      '=== AI SHOP APPRAISAL & MYSTERY PART IDENTIFICATION ===',
      'Attached is a numbered Contact Sheet matching the ' + list.length + ' items below.',
      'For each item, identify any unlabeled/mystery screws or tools from the grid-mat photo, and return ONLY a JSON array:',
      '[{"id":"...","name":"refined name if mystery","brand":"...","modelNum":"...","unitValue":45.00,"replacementValue":99.00,"notes":"brief basis"}]',
      ''
    ];

    for (let i = 0; i < list.length; i++) {
      const it = list[i], x = (i % cols) * tile, y = Math.floor(i / cols) * tile;
      ctx.fillStyle = '#0f1726'; ctx.fillRect(x + 4, y + 4, tile - 8, tile - 8);
      const ph = it.photoKey ? await readPhoto(it.photoKey) : null;
      if (ph) {
        const im = await new Promise(res => { const g = new Image(); g.onload = () => res(g); g.onerror = () => res(null); g.src = ph; });
        if (im) {
          const sc = Math.min((tile - 12) / im.width, (tile - 92) / im.height);
          const dw = im.width * sc, dh = im.height * sc;
          ctx.drawImage(im, x + (tile - dw) / 2, y + 6 + (tile - 92 - dh) / 2, dw, dh);
        }
      } else {
        ctx.fillStyle = '#64748b'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('NO PHOTO', x + tile / 2, y + tile / 2 - 20);
      }
      // High-contrast label strip at bottom of tile
      ctx.fillStyle = 'rgba(2,6,14,0.92)'; ctx.fillRect(x + 4, y + tile - 86, tile - 8, 82);
      ctx.fillStyle = '#fde047'; ctx.font = '900 20px monospace'; ctx.textAlign = 'left';
      ctx.fillText('#' + (i + 1) + ' ' + (it.assetTag || it.id.slice(-5)), x + 12, y + tile - 60);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 17px sans-serif';
      ctx.fillText(([it.brand, it.name].filter(Boolean).join(' ')).slice(0, 32), x + 12, y + tile - 36);
      ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 14px monospace';
      const dStr = Array.isArray(it.dimsMm) ? (it.dimsMm.join('x') + 'mm') : it.domain;
      ctx.fillText((it.qtyApprox ? '~' : '') + it.qty + 'x | ' + dStr + ' | ' + it.condition, x + 12, y + tile - 14);
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 3; ctx.strokeRect(x + 4, y + 4, tile - 8, tile - 8);

      promptLines.push(
        '#' + (i + 1) + ' id:' + it.id + ' | ' + (it.qtyApprox ? '~' : '') + it.qty + 'x ' + [it.brand, it.modelNum, it.name].filter(Boolean).join(' ') +
        ' | ' + it.domain + ' | Cond:' + it.condition +
        (Array.isArray(it.dimsMm) ? ' | Dims:' + it.dimsMm.join('x') + 'mm' : '') +
        (it.salvageSource ? ' | From:' + it.salvageSource : '') +
        (it.notes ? ' | Notes:' + it.notes : '')
      );
    }
    return { dataUrl: cv.toDataURL('image/jpeg', 0.84), promptText: promptLines.join('\n'), count: list.length };
  }

  function exportCsv(rows) {
    const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const cols = ['ID','Owner','Domain','AssetTag','Brand','Model','Serial','Barcode','Name','Qty','ApproxQty','UnitUSD','TotalUSD','ReplUSD','PriceStatus','Condition','SalvageSource','Location','DimsMM','Notes'];
    const out = [cols.join(',')];
    rows.forEach(it => {
      const tot = (Number(it.qty || 1) * Number(it.unitValue || 0)).toFixed(2);
      out.push([it.id,it.owner,it.domain,it.assetTag||'',it.brand||'',it.modelNum||'',it.serialNum||'',it.barcode||'',it.name,it.qty||1,it.qtyApprox?'Yes':'No',Number(it.unitValue||0).toFixed(2),tot,Number(it.replacementValue||0).toFixed(2),normalizePriceStatus(it),it.condition||'',it.salvageSource||'',it.location||'',Array.isArray(it.dimsMm)?it.dimsMm.join('x'):'',it.notes||''].map(esc).join(','));
    });
    return out.join('\n');
  }

  return {
    loadAll, saveItem, deleteItem, saveDoc, deleteDoc, findDuplicate, nextAssetTag,
    query, getSummary, getSalvageBySource, applyAiPrices, buildCompactedBundle, buildAiContactSheet, exportCsv,
    getItems: () => items, getDocs: () => docs,
    findByBarcodeOrTag: (code) => {
      const c = String(code || '').trim().toLowerCase();
      return items.find(x => String(x.barcode || '').toLowerCase() === c || String(x.assetTag || '').toLowerCase() === c) || null;
    }
  };
}