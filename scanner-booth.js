// Calibrated Photo Measurement Booth (Supports any hand-drawn in / cm / mm grid)

export function createPhotoBooth({ canvasEl, hintEl, refInputEl, refUnitEl, readoutEl, onStatus }) {
  const ctx = canvasEl.getContext('2d');
  let img = null, thumbUrl = '', aiBase64 = '';
  let mode = 'cal', calPts = [], lenPts = [], widPts = [], heiPts = [];
  let pxPerMm = 0, L = 0, W = 0, H = 0;

  function getRefMm() {
    const raw = Math.max(0.1, parseFloat(refInputEl?.value) || 1);
    const u = refUnitEl?.value || 'in';
    if (u === 'in') return raw * 25.4;
    if (u === 'cm') return raw * 10;
    return raw;
  }
  function getRefLabel() {
    return (refInputEl?.value || '4') + (refUnitEl?.value || 'in') + ' REF';
  }

  function setMode(m) { mode = m; }
  function clearMeasurements() { calPts = []; lenPts = []; widPts = []; heiPts = []; pxPerMm = 0; L = 0; W = 0; H = 0; draw(); updateReadout(); }
  function resetPhoto() { img = null; thumbUrl = ''; aiBase64 = ''; hintEl?.classList.remove('hidden'); clearMeasurements(); }

  function recompute() {
    const refMm = getRefMm();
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
    if (!pxPerMm) { readoutEl.textContent = 'Step 1: Tap 2 grid marks (' + getRefLabel() + ')'; return; }
    const ps = [];
    if (L) ps.push('L:' + (L / 25.4).toFixed(2) + '" (' + L + 'mm)');
    if (W) ps.push('W:' + (W / 25.4).toFixed(2) + '" (' + W + 'mm)');
    if (H) ps.push('H:' + (H / 25.4).toFixed(2) + '" (' + H + 'mm)');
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
        ctx.fillStyle = 'rgba(0,0,0,0.78)'; ctx.fillRect(mx - 74, my - 19, 148, 25);
        ctx.fillStyle = col; ctx.fillText(lbl, mx, my);
      }
    }
    ctx.restore();
  }

  function draw() {
    if (!img) { canvasEl.width = 640; canvasEl.height = 400; ctx.fillStyle = '#03060c'; ctx.fillRect(0, 0, 640, 400); return; }
    canvasEl.width = img.width; canvasEl.height = img.height;
    ctx.drawImage(img, 0, 0);
    drawLine(calPts, '#22d3ee', getRefLabel());
    drawLine(lenPts, '#fde047', L ? ((L / 25.4).toFixed(2) + '" / ' + L + 'mm') : '');
    drawLine(widPts, '#4ade80', W ? ((W / 25.4).toFixed(2) + '" / ' + W + 'mm') : '');
    drawLine(heiPts, '#f472b6', H ? ((H / 25.4).toFixed(2) + '" / ' + H + 'mm') : '');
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
          draw(); updateReadout(); onStatus?.('Photo ready — tap 2 marks on your grid to calibrate.');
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
      if (!pxPerMm) return onStatus?.('Calibrate your grid marks first!');
      if (lenPts.length < 2) lenPts.push(pt);
      else if (widPts.length < 2) widPts.push(pt);
      else { lenPts = [pt]; widPts = []; }
      recompute();
    } else if (mode === 'hei') {
      if (!pxPerMm) return onStatus?.('Calibrate grid marks on this side photo first!');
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