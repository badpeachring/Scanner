// Strict Dual-Account Google Drive Client
// Uses drive.file (write own app files) + drive.readonly (read HP 4200e _Scanner_Inbox scans)

const CID = '744394455846-q20ai91erndhf77ukrjr04530ergmh5r.apps.googleusercontent.com';
const SEEN_INBOX_KEY = 'sc_seen_printer_ids_v1';
const VAULTS = {
  work: {
    id: 'work', label: 'The Bespoke Renewal', email: 'thebespokerenewal@gmail.com',
    rootFolder: 'TBR_Work_Database', bundleFile: 'tbr-scanner-inbox.json', sessKey: 'sc_drive_work_v2'
  },
  personal: {
    id: 'personal', label: 'Seth McNab (5TB)', email: 'sethmcnab13@gmail.com',
    rootFolder: 'Personal_Vault_Database', bundleFile: 'personal-scanner-inbox.json', sessKey: 'sc_drive_pers_v2'
  }
};

export function createDualDrive({ onStatus, onAuthChange }) {
  const sessions = { work: null, personal: null };

  function getSeenInbox() {
    try { const a = JSON.parse(localStorage.getItem(SEEN_INBOX_KEY) || '[]'); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
  }
  function markInboxSeen(fileId) {
    const s = getSeenInbox(); s.add(fileId);
    try { localStorage.setItem(SEEN_INBOX_KEY, JSON.stringify([...s].slice(-1000))); } catch {}
  }

  function restore() {
    ['work', 'personal'].forEach(k => {
      try {
        const s = JSON.parse(localStorage.getItem(VAULTS[k].sessKey) || 'null');
        if (s && s.token && s.exp > Date.now() && (s.email || '').toLowerCase() === VAULTS[k].email) sessions[k] = s;
      } catch {}
    });
    onAuthChange?.(getAuthSummary());
  }
  function getAuthSummary() {
    return {
      work: !!(sessions.work && sessions.work.exp > Date.now()),
      personal: !!(sessions.personal && sessions.personal.exp > Date.now())
    };
  }
  function isConn(k) { return !!(sessions[k] && sessions[k].exp > Date.now()); }

  function loadGis() {
    return new Promise((res, rej) => {
      if (window.google?.accounts?.oauth2) return res();
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client';
      s.onload = res; s.onerror = () => rej(new Error('Google Sign-In failed to load')); document.head.appendChild(s);
    });
  }

  async function connect(k) {
    const v = VAULTS[k];
    await loadGis();
    return new Promise((resolve, reject) => {
      window.google.accounts.oauth2.initTokenClient({
        client_id: CID, hint: v.email,
        scope: 'https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly',
        callback: async resp => {
          if (resp.error) { onStatus?.('Auth error: ' + resp.error); return reject(new Error(resp.error)); }
          const info = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + resp.access_token } })).json();
          const em = (info.email || '').toLowerCase();
          if (em !== v.email) {
            alert('Wrong Google account selected.\n\nThis slot is locked strictly to:\n' + v.email + '\n\nYou selected: ' + (em || 'unknown'));
            return reject(new Error('Account mismatch'));
          }
          sessions[k] = { token: resp.access_token, email: em, exp: Date.now() + ((Number(resp.expires_in) || 3500) - 60) * 1000, rootId: '' };
          localStorage.setItem(v.sessKey, JSON.stringify(sessions[k]));
          onAuthChange?.(getAuthSummary());
          onStatus?.('Connected ' + v.label + ' (' + em + ')');
          resolve(sessions[k]);
        }
      }).requestAccessToken({ prompt: 'select_account' });
    });
  }

  function signOut(k) {
    const s = sessions[k];
    if (s?.token && window.google?.accounts?.oauth2) { try { window.google.accounts.oauth2.revoke(s.token, () => {}); } catch {} }
    sessions[k] = null; localStorage.removeItem(VAULTS[k].sessKey);
    onAuthChange?.(getAuthSummary()); onStatus?.('Disconnected ' + VAULTS[k].label);
  }

  async function dFetch(k, url, opts = {}) {
    if (!isConn(k)) return null;
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + sessions[k].token } });
    if (r.status === 401) { sessions[k] = null; localStorage.removeItem(VAULTS[k].sessKey); onAuthChange?.(getAuthSummary()); onStatus?.('Session expired — reconnect ' + k); return null; }
    return r;
  }

  async function ensureFolder(k, name, parentId = '') {
    const pq = parentId ? (` and '` + parentId + `' in parents`) : '';
    const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false${pq}`);
    const r = await dFetch(k, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&includeItemsFromAllDrives=true&supportsAllDrives=true`);
    const id = (r ? await r.json() : {}).files?.[0]?.id || '';
    if (id) return id;
    const meta = { name, mimeType: 'application/vnd.google-apps.folder', ...(parentId ? { parents: [parentId] } : {}) };
    const cr = await dFetch(k, 'https://www.googleapis.com/drive/v3/files', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) });
    return (cr ? await cr.json() : {}).id || '';
  }

  async function getRootId(k) {
    if (!sessions[k].rootId) { sessions[k].rootId = await ensureFolder(k, VAULTS[k].rootFolder); localStorage.setItem(VAULTS[k].sessKey, JSON.stringify(sessions[k])); }
    return sessions[k].rootId;
  }

  async function uploadBlob(k, blob, fileName, subFolder = '') {
    if (!isConn(k)) return { id: '', link: '' };
    const rootId = await getRootId(k);
    const pid = subFolder ? await ensureFolder(k, subFolder, rootId) : rootId;
    const fd = new FormData();
    fd.append('metadata', new Blob([JSON.stringify({ name: fileName, parents: pid ? [pid] : [] })], { type: 'application/json' }));
    fd.append('file', blob, fileName);
    const r = await dFetch(k, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', { method: 'POST', body: fd });
    if (!r || !r.ok) return { id: '', link: '' };
    const d = await r.json();
    return { id: d.id || '', link: d.webViewLink || `https://drive.google.com/file/d/${d.id}/view` };
  }

  async function pushCompactedBundle(k, bundleObj) {
    if (!isConn(k)) throw new Error('Connect ' + VAULTS[k].label + ' in Sync tab first.');
    const rootId = await getRootId(k), fname = VAULTS[k].bundleFile;
    const q = encodeURIComponent(`name='${fname}' and '${rootId}' in parents and trashed=false`);
    const fr = await dFetch(k, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`);
    const eid = (fr ? await fr.json() : {}).files?.[0]?.id || '';
    const body = JSON.stringify(bundleObj, null, 2);
    if (eid) {
      await dFetch(k, `https://www.googleapis.com/upload/drive/v3/files/${eid}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    } else {
      const fd = new FormData();
      fd.append('metadata', new Blob([JSON.stringify({ name: fname, mimeType: 'application/json', parents: [rootId] })], { type: 'application/json' }));
      fd.append('file', new Blob([body], { type: 'application/json' }));
      await dFetch(k, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', body: fd });
    }
    return { fileName: fname, count: bundleObj.itemCount };
  }

  // === HP 4200e PRINTER WATCH FOLDER (_Scanner_Inbox) ===
  async function listPrinterInbox(k) {
    if (!isConn(k)) throw new Error('Connect ' + VAULTS[k].label + ' first.');
    const inboxId = await ensureFolder(k, '_Scanner_Inbox');
    const q = encodeURIComponent(`'${inboxId}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'`);
    const r = await dFetch(k, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType,size)&includeItemsFromAllDrives=true&supportsAllDrives=true`);
    const data = r ? await r.json() : {};
    const seen = getSeenInbox();
    const fresh = (data.files || []).filter(f => !seen.has(f.id));
    return { inboxId, files: fresh, totalInFolder: (data.files || []).length };
  }

  async function downloadDriveBlob(k, fileId) {
    const r = await dFetch(k, `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
    if (!r || !r.ok) throw new Error('Download failed (' + (r?.status || 'net') + ')');
    return await r.blob();
  }

  async function archiveInboxFile(k, fileId, inboxId) {
    markInboxSeen(fileId);
    // Best-effort move if app owns the file; safe no-op if HP Smart created it
    try {
      const rootId = await getRootId(k);
      const destId = await ensureFolder(k, '05_General', rootId);
      await dFetch(k, `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?addParents=${destId}&removeParents=${inboxId}`, { method: 'PATCH' });
    } catch {}
  }

  restore();
  return { connect, signOut, isConn, getAuthSummary, uploadBlob, pushCompactedBundle, listPrinterInbox, downloadDriveBlob, archiveInboxFile };
}