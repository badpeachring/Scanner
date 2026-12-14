// Calibrated Photo Measurement Booth, Printable 100mm Grid Mat & Scannable Code-39 Asset Sticker Sheet

const CODE39 = {
  '0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw',
  '5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn',
  'A':'wnnnnwnnw','B':'nnwnnwnnw','C':'wnwnnwnnn','D':'nnnnwwnnw','E':'wnnnwwnnn',
  'F':'nnwnwwnnn','G':'nnnnnwwnw','H':'wnnnnwwnn','I':'nnwnnwwnn','J':'nnnnwwwnn',
  'K':'wnnnnnnww','L':'nnwnnnnww','M':'wnwnnnnwn','N':'nnnnwnnww','O':'wnnnwnnwn',
  'P':'nnwnwnnwn','Q':'nnnnnnwww','R':'wnnnnnwwn','S':'nnwnnnwwn','T':'nnnnwnwwn',
  'U':'wwnnnnnnw','V':'nwwnnnnnw','W':'wwwnnnnnn','X':'nwnnwnnnw','Y':'wwnnwnnnn',
  'Z':'nwwnwnnnn','-':'nwnnnnwnw','*':'nwnnwnwnn'
};

function drawCode39(ctx, text, x, y, w, h) {
  const full = '*' + String(text || '').toUpperCase().replace(/[^0-9A-Z-]/g, '') + '*';
  let totalUnits = 0;
  for (const ch of full) {
    const pat = CODE39[ch]; if (!pat) continue;
    for (const c of pat) totalUnits += (c === 'w' ? 3 : 1);
    totalUnits += 1; // inter-character narrow gap
  }
  const u = w / Math.max(1, totalUnits);
  let cx = x;
  ctx.fillStyle = '#000000';
  for (const ch of full) {
    const pat = CODE39[ch]; if (!pat) continue;
    for (let i = 0; i < 9; i++) {
      const bw = (pat[i] === 'w' ? 3 : 1) * u;
      if (i % 2 === 0) ctx.fillRect(cx, y, bw, h);
      cx += bw;
    }
    cx += u;
  }
}

export function downloadGridMat() {
  const W = 1275, H = 1650, DPI = 150, PX_MM = DPI / 25.4;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
  for (let mm = 0; mm * PX_MM < W; mm += 10) { const x = mm * PX_MM; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let mm = 0; mm * PX_MM < H; mm += 10) { const y = mm * PX_MM; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.5;
  for (let inch = 0; inch * DPI < W; inch++) { const x = inch * DPI; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let inch = 0; inch * DPI < H; inch++) { const y = inch * DPI; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  [[75, 75], [W - 75, 75], [75, H - 75], [W - 75, H - 75]].forEach(([x, y]) => {
    ctx.fillStyle = '#0f172a'; ctx.fillRect(x - 28, y - 28, 56, 56);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 14, y - 14, 28, 28);
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
  });
  const barLen = 100 * PX_MM;
  ctx.fillStyle = '#0f172a'; ctx.fillRect(150, 90, barLen, 22);
  ctx.fillStyle = '#0284c7'; ctx.fillRect(150, 84, 6, 36); ctx.fillRect(150 + barLen - 6, 84, 6, 36);
  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 28px monospace'; ctx.textAlign = 'left';
  ctx.fillText('100 mm REFERENCE BAR (3.94 in) — Print at 100% Scale', 150, 72);
  ctx.font = 'bold 21px sans-serif'; ctx.fillStyle = '#334155';
  ctx.fillText('TARDIS SHOP BOOTH MAT • Thin=10mm • Bold=1in • Tape 1 on Floor + 1 on Back Wall', 150, H - 46);
  const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'Shop-Booth-Grid-Mat-8.5x11.png'; a.click();
}

export function downloadAssetStickerSheet(prefix = 'TBR', startNum = 1) {
  // 36 Scannable Code-39 Barcode Asset Stickers on 8.5x11 Sheet (4 cols x 9 rows)
  const W = 1275, H = 1650;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0f172a'; ctx.font = 'bold 24px monospace'; ctx.textAlign = 'left';
  ctx.fillText('SCANNABLE ASSET TAGS (' + prefix + '-' + String(startNum).padStart(3, '0') + ' to ' + prefix + '-' + String(startNum + 35).padStart(3, '0') + ') — Cut & Stick on Tools/Boxes', 48, 48);
  const cols = 4, rows = 9, cw = 290, ch = 162, ox = 48, oy = 74, gx = 10, gy = 10;
  for (let i = 0; i < 36; i++) {
    const col = i % cols, row = Math.floor(i / cols);
    const x = ox + col * (cw + gx), y = oy + row * (ch + gy);
    const code = prefix + '-' + String(startNum + i).padStart(3, '0');
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.strokeRect(x, y, cw, ch);
    ctx.fillStyle = '#0f172a'; ctx.font = '900 28px monospace'; ctx.textAlign = 'center';
    ctx.fillText(code, x + cw / 2, y + 34);
    drawCode39(ctx, code, x + 16, y + 48, cw - 32, 84);
    ctx.fillStyle = '#475569'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText('SCANNED • DO NOT DUPLICATE', x + cw / 2, y + 150);
  }
  const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'Asset-Stickers-' + prefix + '-' + startNum + '.png'; a.click();
}

export function createPhotoBooth({ canvasEl, hintEl, refInputEl, readoutEl, onStatus }) {
  const ctx = canvasEl.getContext('2d');
  let img = null, thumbUrl = '', aiBase64 = '';
  let mode = 'cal', calPts = [], lenPts = [], widPts = [], heiPts = [];
  let pxPerMm = 0, L = 0, W = 0, H = 0;

  function setMode(m) { mode = m; }
  function clearMeasurements() { calPts = []; lenPts = []; widPts = []; heiPts = []; pxPerMm = 0; L = 0; W = 0; H = 0; draw(); updateReadout(); }
  function resetPhoto() { img = null; thumbUrl = ''; aiBase64 = ''; hintEl?.classList.remove('hidden'); clearMeasurements(); }

  function recompute() {
    const refMm = Math.max(1, parseFloat(refInputEl?.value) || 100);
    if (calPts.length === 2) pxPerMm = Math.hypot(calPts[1].x - calPts[0].x, calPts[1].y - calPts[0].y) / refMm;
    if (pxPerMm > 0) {
      if (lenPts.length === 2) L = Math.round(Math.hypot(lenPts[1].x - lenPts[0].x, lenPts[1].y - lenPts[0].y) / pxPerMm);
      if (widPts.length === 2) W = Math.round(Math.hypot(widPts[1].x - widPts[0].x, widPts[1].y - widPts[0].y) / pxPerMm);
      if (heiPts.length === 2) H = Math.round(Math.hypot(heiPts[1].x - heiPts[0].x, heiPts[1].y - heiPts[0].y) / pxPerMm);
    }
    updateReadout();
  }

  function updateReadout() {
    if (!readoutEl) return;
    if (!pxPerMm) { readoutEl.textContent = 'Step 1: Tap 2 ends of Ref Bar'; return; }
    const ps = [];
    if (L) ps.push('L:' + L + 'mm (' + (L / 25.4).toFixed(2) + '")');
    if (W) ps.push('W:' + W + 'mm (' + (W / 25.4).toFixed(2) + '")');
    if (H) ps.push('H:' + H + 'mm (' + (H / 25.4).toFixed(2) + '")');
    readoutEl.textContent = ps.length ? ps.join(' × ') : ('Calibrated (' + pxPerMm.toFixed(1) + ' px/mm)');
  }

  function drawLine(pts, col, lbl) {
    if (!pts.length) return;
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 4;
    pts.forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill(); });
    if (pts.length === 2) {
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y); ctx.stroke();
      if (lbl) {
        const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2 - 12;
        ctx.font = 'bold 20px monospace'; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.78)'; ctx.fillRect(mx - 64, my - 19, 128, 25);
        ctx.fillStyle = col; ctx.fillText(lbl, mx, my);
      }
    }
    ctx.restore();
  }

  function draw() {
    if (!img) { canvasEl.width = 640; canvasEl.height = 400; ctx.fillStyle = '#03060c'; ctx.fillRect(0, 0, 640, 400); return; }
    canvasEl.width = img.width; canvasEl.height = img.height;
    ctx.drawImage(img, 0, 0);
    drawLine(calPts, '#22d3ee', (parseFloat(refInputEl?.value) || 100) + 'mm REF');
    drawLine(lenPts, '#fde047', L ? (L + 'mm') : '');
    drawLine(widPts, '#4ade80', W ? (W + 'mm') : '');
    drawLine(heiPts, '#f472b6', H ? (H + 'mm') : '');
  }

  function loadFile(file, onModeAuto) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      const raw = new Image();
      raw.onload = () => {
        const sc = Math.min(1, 1024 / Math.max(raw.width, raw.height));
        const wc = document.createElement('canvas'); wc.width = Math.round(raw.width * sc); wc.height = Math.round(raw.height * sc);
        wc.getContext('2d').drawImage(raw, 0, 0, wc.width, wc.height);
        const scaled = new Image();
        scaled.onload = () => {
          img = scaled; hintEl?.classList.add('hidden');
          const tsc = Math.min(1, 380 / Math.max(wc.width, wc.height));
          const tc = document.createElement('canvas'); tc.width = Math.round(wc.width * tsc); tc.height = Math.round(wc.height * tsc);
          tc.getContext('2d').drawImage(wc, 0, 0, tc.width, tc.height);
          thumbUrl = tc.toDataURL('image/jpeg', 0.72);
          aiBase64 = wc.toDataURL('image/jpeg', 0.80).split(',')[1];
          calPts = [];
          if (mode !== 'hei') { lenPts = []; widPts = []; pxPerMm = 0; L = 0; W = 0; mode = 'cal'; onModeAuto?.('cal'); }
          else { heiPts = []; pxPerMm = 0; }
          draw(); updateReadout(); onStatus?.('Photo ready — tap 2 ends of your Reference Bar.');
        };
        scaled.src = wc.toDataURL('image/jpeg', 0.9);
      };
      raw.src = r.result;
    };
    r.readAsDataURL(file);
  }

  function handleTap(e, onModeAuto) {
    if (!img) return;
    const rect = canvasEl.getBoundingClientRect();
    const pt = { x: ((e.clientX - rect.left) / rect.width) * canvasEl.width, y: ((e.clientY - rect.top) / rect.height) * canvasEl.height };
    if (mode === 'cal') {
      if (calPts.length >= 2) calPts = [];
      calPts.push(pt);
      if (calPts.length === 2) { recompute(); mode = 'len'; onModeAuto?.('len'); onStatus?.('Calibrated! Tap 2 points for Length, then 2 for Width.'); }
    } else if (mode === 'len') {
      if (!pxPerMm) return onStatus?.('Calibrate Ref Bar first!');
      if (lenPts.length < 2) lenPts.push(pt);
      else if (widPts.length < 2) widPts.push(pt);
      else { lenPts = [pt]; widPts = []; }
      recompute();
    } else if (mode === 'hei') {
      if (!pxPerMm) return onStatus?.('Calibrate Ref Bar on this side photo first!');
      if (heiPts.length >= 2) heiPts = [];
      heiPts.push(pt); recompute();
    }
    draw();
  }

  draw();
  return {
    setMode, loadFile, handleTap, recompute, clearMeasurements, resetPhoto,
    getThumbUrl: () => thumbUrl,
    getAiBase64: () => aiBase64,
    getDimsMm: () => (L || W || H) ? [L || 0, W || 0, H || 0] : null
  };
}