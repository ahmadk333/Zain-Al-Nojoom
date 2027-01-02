import { AppBranding, FleetData, UserProfile } from '../types';
import { EMPTY_FLEET } from './localStore';

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'zain-al-nojoom'
  );
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/<\//g, '<\\/').replace(/<!--/g, '<\\!--');
}

function triggerDownload(filename: string, content: BlobPart, mime: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBlob(files: Array<{ name: string; content: string | Uint8Array }>): Blob {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((Math.floor(now.getSeconds() / 2)) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const chunks: Uint8Array[] = [];
  const centralDirs: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const dataBytes = typeof file.content === 'string' ? enc.encode(file.content) : file.content;
    const sum = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE (no compression)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    chunks.push(local, dataBytes);
    centralDirs.push(central);
    offset += local.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const cd of centralDirs) {
    centralSize += cd.length;
    chunks.push(cd);
  }

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  chunks.push(end);

  const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
  const combined = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    combined.set(c, pos);
    pos += c.length;
  }
  return new Blob([combined], { type: 'application/zip' });
}

function buildStandaloneHtml(
  data: FleetData,
  branding: AppBranding,
  profile: UserProfile | null,
  theme: 'light' | 'dark'
): string {
  const seed = {
    branding: {
      appName: branding.appName || 'Zain Al Nojoom',
      tagline: branding.tagline || 'Fleet dispatch & trip register',
      logoDataUrl: branding.logoDataUrl || '',
      address: branding.address || '',
      phone: branding.phone || '',
      taxId: branding.taxId || '',
      defaultTripStatus: branding.defaultTripStatus === 'Loaded' ? 'Loaded' : 'Planned',
      currency: branding.currency || 'SAR',
      defaultFuelRate: branding.defaultFuelRate || 0.69,
      defaultDieselPrice: branding.defaultDieselPrice ?? 1.66,
    },
    profile: {
      fullName: profile?.fullName || 'Dispatcher',
      email: profile?.email || '',
      username: profile?.username || '',
      phone: profile?.phone || '',
      company: profile?.company || branding.appName || 'Zain Al Nojoom Transport',
      branch: profile?.branch || '',
      role: profile?.role || 'Owner',
    },
    theme,
    data: {
      trucks: data.trucks || [],
      drivers: data.drivers || [],
      containers: data.containers || [],
      places: data.places || [],
      trips: data.trips || [],
      ledger: data.ledger || [],
    },
    exportedAt: new Date().toISOString(),
  };

  const safeTitle = (branding.appName || 'Zain Al Nojoom')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const safeIconTag =
    branding.logoDataUrl && /^data:image\/(png|jpeg|webp|svg\+xml);base64,/i.test(branding.logoDataUrl)
      ? `<link rel="icon" href="${branding.logoDataUrl.replace(/"/g, '')}" />`
      : '';

  return `<!doctype html>
<html lang="en"${theme === 'dark' ? ' class="dark"' : ''}>
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle} — Offline Fleet Register</title>
${safeIconTag}
<style>
:root{
  --bg:#f2f5f7;--surface:#ffffff;--surface-2:#e9eef2;--ink:#13232f;--ink-2:#4f6677;
  --line:#ced9e2;--accent:#164a68;--accent-hover:#0f374f;--accent-ink:#ffffff;--accent-soft:#e1edf5;
  --ok:#1b6e44;--ok-soft:#e2f3ea;--warn:#8f5d00;--warn-soft:#fdf1d6;--bad:#a8241d;--bad-soft:#fbe5e3;
  --band-a:#143042;--band-b:#1d455e;--band-ink:#f2f7fa;--band-muted:#b5ccd9;
}
html.dark{
  --bg:#0d161d;--surface:#13202a;--surface-2:#1a2b38;--ink:#e7f0f6;--ink-2:#95afc1;
  --line:#273b4b;--accent:#4ea1dc;--accent-hover:#6cb2ea;--accent-ink:#0b1720;--accent-soft:#163145;
  --ok:#4ebe82;--ok-soft:#133124;--warn:#e6b24d;--warn-soft:#35270b;--bad:#ec7b72;--bad-soft:#3a1917;
  --band-a:#0a1c28;--band-b:#122e42;--band-ink:#f2f7fa;--band-muted:#9db9cb;
}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;background:var(--bg);color:var(--ink);font-size:14px;line-height:1.45}
h1,h2,h3,.disp{font-family:system-ui,-apple-system,"Segoe UI Condensed","Arial Narrow",Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;margin:0}
.mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-variant-numeric:tabular-nums}
.steel{background:linear-gradient(165deg,var(--band-a),var(--band-b));color:var(--band-ink)}
.app{display:flex;min-height:100vh}
.side{width:250px;flex-shrink:0;display:flex;flex-direction:column;justify-content:space-between;position:sticky;top:0;height:100vh;padding:16px;overflow-y:auto}
.brand{display:flex;align-items:center;gap:10px;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,.16);color:#fff;text-decoration:none;cursor:pointer}
.brand img,.brand .emblem{width:34px;height:34px;border-radius:6px;object-fit:contain;background:rgba(255,255,255,.12);flex-shrink:0}
.brand b{font-size:18px;letter-spacing:.06em;text-transform:uppercase;line-height:1.1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nav{margin-top:14px;display:flex;flex-direction:column;gap:3px}
.nav button{display:flex;align-items:center;justify-content:space-between;width:100%;border:0;background:transparent;color:#c2d8e6;padding:9px 11px;border-radius:6px;font-size:13.5px;font-weight:500;cursor:pointer;text-align:left}
.nav button:hover{background:rgba(255,255,255,.08);color:#fff}
.nav button.active{background:rgba(255,255,255,.16);color:#fff}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:6px;border:1px solid var(--line);background:var(--surface);color:var(--ink);padding:7px 13px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}
.btn:hover{background:var(--surface-2)}
.btn.pri{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.btn.pri:hover{background:var(--accent-hover)}
.btn.bad{border-color:var(--bad);color:var(--bad)}
.btn.bad:hover{background:var(--bad-soft)}
.btn.sm{padding:4px 9px;font-size:11.5px}
.btn.full{width:100%}
.main{flex:1;min-width:0;display:flex;flex-direction:column}
.topbar{height:54px;border-bottom:1px solid var(--line);background:var(--surface);padding:0 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;position:sticky;top:0;z-index:10}
.content{padding:20px;max-width:1360px;width:100%;margin:0 auto}
.card{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:18px;margin-bottom:16px}
.grid{display:grid;gap:12px}
.g2{grid-template-columns:repeat(2,minmax(0,1fr))}
.g3{grid-template-columns:repeat(3,minmax(0,1fr))}
.g4{grid-template-columns:repeat(4,minmax(0,1fr))}
.g5{grid-template-columns:repeat(5,minmax(0,1fr))}
@media(max-width:900px){
  .side{position:fixed;left:0;top:0;bottom:0;z-index:40;transform:translateX(-100%);transition:transform .2s}
  .side.open{transform:translateX(0)}
  .g4,.g5{grid-template-columns:repeat(2,minmax(0,1fr))}
  .g2,.g3{grid-template-columns:1fr}
  .mob-only{display:inline-flex!important}
}
.mob-only{display:none}
label{display:block;font-size:12px;font-weight:600;color:var(--ink)}
input,select,textarea{width:100%;margin-top:4px;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--ink);padding:8px 10px;font-size:13px;font-family:inherit}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--accent)}
table{width:100%;border-collapse:collapse;font-size:12.5px}
th{text-align:left;padding:9px 10px;border-bottom:2px solid var(--line);font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink-2)}
td{padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:middle}
.tbl-wrap{overflow-x:auto}
.plate{display:inline-block;padding:2px 7px;border:1px solid var(--ink);border-radius:4px;font-family:ui-monospace,Consolas,monospace;font-size:11.5px;font-weight:700;background:var(--surface);white-space:nowrap}
.kpi b{display:block;font-size:32px;line-height:1;font-variant-numeric:tabular-nums}
.kpi span{display:block;margin-top:6px;font-size:12px;color:var(--ink-2)}
.muted{color:var(--ink-2);font-size:12px}
.ok{color:var(--ok)}.warn{color:var(--warn)}.bad{color:var(--bad)}
.modal-bg{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:50;display:flex;align-items:center;justify-content:center;padding:16px}
.modal{background:var(--surface);border:1px solid var(--line);border-radius:8px;max-width:680px;width:100%;max-height:92vh;overflow-y:auto;padding:20px}
.toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:9px 16px;border-radius:6px;font-size:13px;font-weight:600;z-index:60}
.auth-wrap{min-height:100vh;display:grid;grid-template-columns:minmax(320px,42%) 1fr}
@media(max-width:860px){.auth-wrap{grid-template-columns:1fr}}
.print-sheet{background:#fff;color:#111;padding:28px;border-radius:8px;max-width:860px;margin:0 auto}
.print-sheet table,.print-sheet th,.print-sheet td{border:1px solid #cbd5e1;color:#111}
.print-sheet th{background:#f1f5f9}
.p-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px 18px;margin-top:10px}
.p-field{border-bottom:1px solid #e2e8f0;padding-bottom:4px}
.p-field small{display:block;font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700}
.p-field div{font-size:13px;font-weight:600;color:#0f172a}
@media print{
  @page{margin:0}
  body{background:#fff!important}
  .no-print{display:none!important}
  .modal-bg{position:static;background:#fff;padding:0;display:block}
  .print-sheet{box-shadow:none;padding:12mm;max-width:none}
}
</style>
</head>
<body>
<div id="root"></div>
<script id="seed-data" type="application/json">${safeJsonForScript(seed)}</script>
<script>
(function(){
  const SEED = JSON.parse(document.getElementById('seed-data').textContent);
  const K_ACC = 'al_nojoom_port_acc_v1';
  const K_SES = 'al_nojoom_port_ses_v1';
  const K_BRD = 'al_nojoom_port_brd_v1';
  const K_DAT = 'al_nojoom_port_dat_v1';
  const K_THM = 'al_nojoom_port_thm_v1';

  const esc = (s) => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const normCont = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const fmtCont = (s) => { const n = normCont(s); return n.length === 11 ? n.slice(0,4)+' '+n.slice(4,10)+' '+n.slice(10) : n; };
  const isoCheck = (s) => {
    const n = normCont(s); if(n.length < 10) return null;
    const map = {A:10,B:12,C:13,D:14,E:15,F:16,G:17,H:18,I:19,J:20,K:21,L:23,M:24,N:25,O:26,P:27,Q:28,R:29,S:30,T:31,U:32,V:34,W:35,X:36,Y:37,Z:38};
    let sum = 0;
    for(let i=0;i<10;i++){ const c = n[i]; const v = i<4 ? map[c] : parseInt(c,10); if(v == null || isNaN(v)) return null; sum += v * Math.pow(2,i); }
    return (sum % 11) % 10;
  };
  const fmtDate = (d) => d ? String(d).slice(0,10) : '—';
  const fmtDT = (ms) => { if(!ms) return '—'; const d = new Date(ms); return d.toLocaleString(); };
  const uid = (p) => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
  const daysTo = (d) => { if(!d) return null; const t = new Date(d+'T00:00:00').getTime(); return Math.ceil((t - new Date().setHours(0,0,0,0))/86400000); };

  // Portable SHA-256 (uses Web Crypto when available, deterministic fallback otherwise)
  async function sha256(str){
    if(window.crypto && crypto.subtle){
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
    }
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for(let i=0;i<str.length;i++){
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1>>>16), 2246822507) ^ Math.imul(h2 ^ (h2>>>13), 3266489909);
    h2 = Math.imul(h2 ^ (h2>>>16), 2246822507) ^ Math.imul(h1 ^ (h1>>>13), 3266489909);
    return (h2>>>0).toString(16).padStart(8,'0')+(h1>>>0).toString(16).padStart(8,'0');
  }
  async function hashPw(pw, salt){
    const s = salt || Math.random().toString(36).slice(2) + Date.now().toString(36);
    const h = await sha256(s + ':' + pw);
    return { hash: h, salt: s };
  }

  function loadJSON(k, fallback){ try{ const r = localStorage.getItem(k); return r ? JSON.parse(r) : fallback; }catch{ return fallback; } }
  function saveJSON(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} }
  function loadSession(){ try{ localStorage.removeItem(K_SES); const r = sessionStorage.getItem(K_SES); return r ? JSON.parse(r) : null; }catch{ return null; } }
  function saveSession(v){ try{ localStorage.removeItem(K_SES); if(v==null) sessionStorage.removeItem(K_SES); else sessionStorage.setItem(K_SES, JSON.stringify(v)); }catch{} }

  let state = {
    branding: loadJSON(K_BRD, SEED.branding),
    data: Object.assign({trucks:[],drivers:[],containers:[],places:[],trips:[],ledger:[]}, loadJSON(K_DAT, SEED.data)),
    accounts: loadJSON(K_ACC, []),
    session: loadSession(),
    theme: localStorage.getItem(K_THM) || SEED.theme || 'light',
    route: 'dashboard',
    search: '',
    statusFilter: 'All',
    salesMonth: 'ALL',
    mobOpen: false,
    modal: null,
    printTarget: null,
    gSearchOpen: false,
    gSearchQ: '',
    toast: '',
    authTab: 'login',
  };
  if(!Array.isArray(state.data.ledger)) state.data.ledger = [];

  function persist(){
    saveJSON(K_BRD, state.branding);
    saveJSON(K_DAT, state.data);
    saveJSON(K_ACC, state.accounts);
    saveSession(state.session);
    localStorage.setItem(K_THM, state.theme);
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
    document.title = (state.branding.appName || 'Zain Al Nojoom') + ' — Offline Fleet Register';
  }
  window.addEventListener('beforeunload', ()=>{ saveJSON(K_BRD, state.branding); saveJSON(K_DAT, state.data); saveJSON(K_ACC, state.accounts); });
  function toast(msg){
    state.toast = msg;
    render();
    clearTimeout(window.__t);
    window.__t = setTimeout(()=>{ state.toast=''; render(); }, 2600);
  }
  function currentAcc(){ return state.accounts.find(a => a.id === state.session); }
  function logoHtml(size){
    const src = state.branding.logoDataUrl;
    if(src) return '<img class="emblem" src="'+esc(src)+'" alt="Logo" style="width:'+size+'px;height:'+size+'px;object-fit:contain;border-radius:6px;background:rgba(255,255,255,.1)" />';
    return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 64 64" fill="none" style="flex-shrink:0"><rect width="64" height="64" rx="12" fill="rgba(255,255,255,0.14)"/><g transform="translate(32 27)"><polygon points="0,-16 4,-4 16,0 4,4 0,16 -4,4 -16,0 -4,-4" fill="#eef6fb"/><polygon points="0,-11 3,-3 11,0 3,3 0,11 -3,3 -11,0 -3,-3" fill="#6cb2ea" transform="rotate(45)"/><circle cx="0" cy="0" r="2.8" fill="#143042"/></g><path d="M15 49H47M43 45L48 49L43 53" stroke="#6cb2ea" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function placeName(id, fb){ const p = state.data.places.find(x=>x.id===id); return p ? p.name : (fb||''); }
  function routeText(t){ const a = placeName(t.fromId,t.fromName); const b = placeName(t.toId,t.toName); return a&&b ? a+' → '+b : (b||a||'—'); }
  function matchAny(q, parts){
    const tr = String(q||'').trim().toLowerCase(); if(!tr) return true;
    const hay = parts.filter(Boolean).join(' ').toLowerCase();
    const ch = hay.replace(/[^a-z0-9]/g,'');
    return tr.split(/\\s+/).filter(Boolean).every(term=>{
      if(hay.includes(term)) return true;
      const ct = term.replace(/[^a-z0-9]/g,'');
      return ct.length>=2 && ch.includes(ct);
    });
  }

  function renderAuth(){
    const hasAcc = state.accounts.length > 0;
    if(!hasAcc) state.authTab = 'register';
    const b = state.branding;
    return '<div class="auth-wrap">'
      + '<aside class="steel" style="padding:36px;display:flex;flex-direction:column;justify-content:space-between">'
      + '<div style="display:flex;align-items:center;gap:12px">'+logoHtml(42)+'<b class="disp" style="font-size:28px">'+esc(b.appName||'Zain Al Nojoom')+'</b></div>'
      + '<div style="margin:36px 0"><h1 style="font-size:38px;line-height:1.05">'+esc(b.tagline||'Fleet dispatch & trip register')+'</h1>'
      + '<p style="margin-top:12px;color:var(--band-muted);font-size:14px">Standalone offline software. Runs directly on this computer with no internet, server, or Chrome Web Store needed. All records save automatically.</p></div>'
      + '<div class="muted" style="color:var(--band-muted)">Offline file · '+state.data.trips.length+' trips · '+state.data.trucks.length+' trucks · '+state.data.drivers.length+' drivers</div>'
      + '</aside>'
      + '<main style="display:flex;align-items:center;justify-content:center;padding:24px">'
      + '<div class="card" style="max-width:440px;width:100%;padding:28px">'
      + '<h2 style="font-size:24px">'+(state.authTab==='login'?'Sign in':'Create local account')+'</h2>'
      + (hasAcc ? '<div style="display:flex;gap:6px;margin:14px 0"><button class="btn full '+(state.authTab==='login'?'pri':'')+'" data-act="tab-login">Sign in</button><button class="btn full '+(state.authTab==='register'?'pri':'')+'" data-act="tab-reg">Register</button></div>' : '<p class="muted" style="margin:8px 0 14px">Set up your local login ID and password for this standalone copy.</p>')
      + '<form id="auth-form" class="grid" style="gap:12px">'
      + (state.authTab==='register' ? '<label>Full name<input name="fullName" required value="'+esc(SEED.profile.fullName||'')+'" /></label><label>Company<input name="company" value="'+esc(SEED.profile.company||b.appName)+'" /></label><label>Login ID / Username (optional)<input name="username" value="'+esc(SEED.profile.username||'')+'" placeholder="e.g. admin" /></label>' : '')
      + '<label>'+(state.authTab==='login'?'Email or Login ID':'Email address')+'<input name="identifier" required value="'+esc(state.authTab==='register'?(SEED.profile.email||''):'')+'" placeholder="'+(state.authTab==='login'?'email or username':'name@company.com')+'" /></label>'
      + '<label>Password<input type="password" name="password" required minlength="6" placeholder="At least 6 characters" /></label>'
      + '<div id="auth-err" class="bad" style="font-size:12px"></div>'
      + '<button class="btn pri full" type="submit">'+(state.authTab==='login'?'Sign in offline':'Create account & open')+'</button>'
      + '</form></div></main></div>';
  }

  function renderDashboard(){
    const d = state.data;
    const onWay = d.trips.filter(t=>t.status==='On the way');
    const loaded = d.trips.filter(t=>t.status==='Loaded');
    const planned = d.trips.filter(t=>t.status==='Planned');
    const delivered = d.trips.filter(t=>t.status==='Delivered');
    const alerts = [];
    d.trucks.forEach(t=>{
      ['istimara','fahas'].forEach(k=>{ const n = daysTo(t[k]); if(n!=null && n<=30) alerts.push({who:t.plate,msg:k+' '+(n<0?'expired':'in '+n+'d'),bad:n<0}); });
    });
    d.drivers.forEach(dr=>{
      ['licenseExpiry','iqamaExpiry'].forEach(k=>{ const n = daysTo(dr[k]); if(n!=null && n<=30) alerts.push({who:dr.name,msg:(k==='licenseExpiry'?'Licence':'Iqama')+' '+(n<0?'expired':'in '+n+'d'),bad:n<0}); });
    });

    return '<div class="grid g4" style="margin-bottom:16px">'
      + '<div class="card kpi" style="margin:0"><b>'+onWay.length+'</b><span>On the way</span></div>'
      + '<div class="card kpi" style="margin:0"><b>'+loaded.length+'</b><span>Loaded</span></div>'
      + '<div class="card kpi" style="margin:0"><b>'+planned.length+'</b><span>Planned</span></div>'
      + '<div class="card kpi" style="margin:0"><b>'+delivered.length+'</b><span>Delivered</span></div>'
      + '</div>'
      + '<div class="grid g2">'
      + '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3>Active Trips</h3><button class="btn sm pri" data-act="new-trip">+ New trip</button></div>'
      + '<div class="tbl-wrap"><table><thead><tr><th>Trip #</th><th>Truck</th><th>Route</th><th>Status</th><th></th></tr></thead><tbody>'
      + (d.trips.filter(t=>t.status!=='Delivered'&&t.status!=='Cancelled').slice(0,12).map(t=>'<tr><td class="mono">'+esc(t.tripNo)+'</td><td><span class="plate">'+esc(t.truckPlate)+'</span></td><td>'+esc(routeText(t))+'</td><td>'+esc(t.status)+'</td><td><button class="btn sm" data-act="print-trip" data-id="'+esc(t.id)+'">Print</button></td></tr>').join('') || '<tr><td colspan="5" class="muted">No active trips yet.</td></tr>')
      + '</tbody></table></div></div>'
      + '<div class="card"><h3>Expiry Alerts ('+alerts.length+')</h3>'
      + (alerts.length ? '<div style="margin-top:8px">'+alerts.slice(0,12).map(a=>'<div style="padding:7px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between"><b>'+esc(a.who)+'</b><span class="'+(a.bad?'bad':'warn')+'">'+esc(a.msg)+'</span></div>').join('')+'</div>' : '<p class="muted" style="margin-top:10px">All truck and driver documents are valid.</p>')
      + '</div></div>';
  }

  function renderList(kind){
    const q = state.search.trim().toLowerCase();
    let rows = (state.data[kind]||[]).slice();
    if(q) rows = rows.filter(r => JSON.stringify(r).toLowerCase().includes(q));
    if(kind==='trips' && state.statusFilter!=='All') rows = rows.filter(t=>t.status===state.statusFilter);

    const head = '<div class="card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">'
      + '<div style="display:flex;gap:8px;flex:1;min-width:200px"><input id="q-search" placeholder="Search '+kind+'…" value="'+esc(state.search)+'" style="margin:0;max-width:300px" />'
      + (kind==='trips' ? '<select id="q-status" style="margin:0;max-width:150px">'+['All','Planned','Loaded','On the way','Delivered','Cancelled'].map(s=>'<option'+(state.statusFilter===s?' selected':'')+'>'+s+'</option>').join('')+'</select>' : '')
      + '</div><div style="display:flex;gap:8px">'
      + '<button class="btn sm" data-act="csv" data-kind="'+kind+'">Export CSV</button>'
      + '<button class="btn sm" data-act="print-report" data-kind="'+kind+'">Print Report</button>'
      + '<button class="btn sm pri" data-act="add" data-kind="'+kind+'">+ Add '+kind.slice(0,-1)+'</button>'
      + '</div></div>';

    let thead = '', tbody = '';
    if(kind==='trips'){
      thead = '<tr><th>Trip #</th><th>Truck</th><th>Driver</th><th>Route</th><th>Distance / Cost</th><th>Payment</th><th>Status</th><th></th></tr>';
      tbody = rows.sort((a,b)=>(b.ts||0)-(a.ts||0)).map(t=>{ const cur=state.branding.currency||'SAR'; const cost=(Number(t.totalCost)||0); const sale=Math.max(0,Number(t.saleAmount)||0); return '<tr><td class="mono">'+esc(t.tripNo)+'</td><td><span class="plate">'+esc(t.truckPlate)+'</span></td><td>'+esc(t.driverName||'—')+'</td><td>'+esc(routeText(t))+'</td><td class="mono">'+(cost||t.distanceKm?'<b>'+esc(cur)+' '+cost.toFixed(2)+'</b><br><span class="muted">'+esc(t.distanceKm||0)+' km · '+esc(t.dieselLiters||0)+' L</span>':'—')+'</td><td class="mono">'+(sale>0?'<b class="ok">'+esc(cur)+' '+sale.toFixed(2)+'</b><br><span class="muted">Customer</span>':'—')+'</td><td><b>'+esc(t.status)+'</b></td><td style="white-space:nowrap"><button class="btn sm pri" data-act="print-paybill" data-id="'+esc(t.id)+'" title="Driver paybill (excludes customer payment)">Paybill</button> <button class="btn sm" data-act="print-invoice" data-id="'+esc(t.id)+'" title="Customer payment invoice">Invoice</button> <button class="btn sm" data-act="print-trip" data-id="'+esc(t.id)+'">Manifest</button> <button class="btn sm" data-act="edit" data-kind="trips" data-id="'+esc(t.id)+'">Edit</button></td></tr>'; }).join('');
    } else if(kind==='trucks'){
      thead = '<tr><th>Plate</th><th>Type</th><th>Make / Year</th><th>Status</th><th>Istimara</th><th>Fahas</th><th></th></tr>';
      tbody = rows.map(t=>'<tr><td><span class="plate">'+esc(t.plate)+'</span></td><td>'+esc(t.type||'—')+'</td><td>'+esc([t.make,t.year].filter(Boolean).join(' ')||'—')+'</td><td>'+esc(t.status)+'</td><td class="mono">'+fmtDate(t.istimara)+'</td><td class="mono">'+fmtDate(t.fahas)+'</td><td style="white-space:nowrap"><button class="btn sm" data-act="edit" data-kind="trucks" data-id="'+esc(t.id)+'">Edit</button> <button class="btn sm" data-act="print-ent" data-kind="trucks" data-id="'+esc(t.id)+'">Print</button></td></tr>').join('');
    } else if(kind==='drivers'){
      thead = '<tr><th>Name</th><th>Iqama / ID</th><th>Mobile</th><th>Licence Exp.</th><th>Iqama Exp.</th><th>Status</th><th></th></tr>';
      tbody = rows.map(d=>'<tr><td><b>'+esc(d.name)+'</b></td><td class="mono">'+esc(d.iqama||'—')+'</td><td class="mono">'+esc(d.phone||'—')+'</td><td class="mono">'+fmtDate(d.licenseExpiry)+'</td><td class="mono">'+fmtDate(d.iqamaExpiry)+'</td><td>'+esc(d.status)+'</td><td style="white-space:nowrap"><button class="btn sm" data-act="edit" data-kind="drivers" data-id="'+esc(d.id)+'">Edit</button> <button class="btn sm" data-act="print-ent" data-kind="drivers" data-id="'+esc(d.id)+'">Print</button></td></tr>').join('');
    } else if(kind==='containers'){
      thead = '<tr><th>Container #</th><th>Size</th><th>Type</th><th>Line</th><th>Check</th><th></th></tr>';
      tbody = rows.map(c=>{ const chk=isoCheck(c.number); const ok = chk!=null && String(chk)===normCont(c.number)[10]; return '<tr><td class="mono"><b>'+esc(fmtCont(c.number))+'</b></td><td>'+esc(c.size||'—')+'</td><td>'+esc(c.type||'—')+'</td><td>'+esc(c.line||'—')+'</td><td class="'+(ok?'ok':'warn')+'">'+(ok?'Valid ISO':'Check digit')+'</td><td style="white-space:nowrap"><button class="btn sm" data-act="edit" data-kind="containers" data-id="'+esc(c.id)+'">Edit</button> <button class="btn sm" data-act="print-ent" data-kind="containers" data-id="'+esc(c.id)+'">Print</button></td></tr>'; }).join('');
    } else {
      thead = '<tr><th>Name</th><th>Region</th><th>Type</th><th>Notes</th><th></th></tr>';
      tbody = rows.map(p=>'<tr><td><b>'+esc(p.name)+'</b></td><td>'+esc(p.region||'—')+'</td><td>'+esc(p.type||'City')+'</td><td>'+esc(p.notes||'—')+'</td><td><button class="btn sm" data-act="edit" data-kind="places" data-id="'+esc(p.id)+'">Edit</button></td></tr>').join('');
    }

    return head + '<div class="card tbl-wrap"><table><thead>'+thead+'</thead><tbody>'+(tbody||'<tr><td colspan="7" class="muted">No records match.</td></tr>')+'</tbody></table></div>';
  }

  function renderMaintenance(){
    const cur = state.branding.currency || 'SAR';
    const defRate = Number(state.branding.defaultFuelRate) || 0.69;
    const defPrice = state.branding.defaultDieselPrice != null ? Number(state.branding.defaultDieselPrice) : 1.66;
    const q = state.search.trim().toLowerCase();
    const calc = (t) => {
      const dist = Math.max(0, Number(t.distanceKm)||0);
      const rate = Number(t.fuelRatePerKm)>0 ? Number(t.fuelRatePerKm) : defRate;
      const price = Math.max(0, t.dieselPricePerLiter!=null && t.dieselPricePerLiter!=='' ? Number(t.dieselPricePerLiter) : defPrice);
      const liters = Math.round(dist*rate*100)/100;
      const dCost = Math.round(liters*price*100)/100;
      const drv = Math.round(Math.max(0, Number(t.driverAllowance)||0)*100)/100;
      const mnt = Math.round(Math.max(0, Number(t.maintenanceCost)||0)*100)/100;
      const rep = Math.round(Math.max(0, Number(t.repairCost)||0)*100)/100;
      const oth = Math.round(Math.max(0, Number(t.otherExpense)||0)*100)/100;
      const tot = Math.round((dCost+drv+mnt+rep+oth)*100)/100;
      const bdg = Math.round(Math.max(0, Number(t.tripBudget)||0)*100)/100;
      const bal = bdg>0 ? Math.round((bdg-tot)*100)/100 : 0;
      return { dist, rate, price, liters, dCost, drv, mnt, rep, oth, tot, bdg, bal };
    };
    let rows = (state.data.trips||[]).slice().sort((a,b)=>(b.ts||0)-(a.ts||0)).map(t=>({t,c:calc(t)}));
    if(q) rows = rows.filter(({t}) => JSON.stringify(t).toLowerCase().includes(q));
    if(state.statusFilter==='Maint') rows = rows.filter(({c}) => c.mnt>0 || c.rep>0);
    else if(state.statusFilter==='Over') rows = rows.filter(({c}) => c.bdg>0 && c.bal<0);
    else if(state.statusFilter!=='All') rows = rows.filter(({t}) => t.status===state.statusFilter);

    const sum = rows.reduce((a,{c})=>({
      km: Math.round((a.km+c.dist)*100)/100,
      liters: Math.round((a.liters+c.liters)*100)/100,
      diesel: Math.round((a.diesel+c.dCost)*100)/100,
      drv: Math.round((a.drv+c.drv)*100)/100,
      mnt: Math.round((a.mnt+c.mnt)*100)/100,
      rep: Math.round((a.rep+c.rep)*100)/100,
      oth: Math.round((a.oth+c.oth)*100)/100,
      tot: Math.round((a.tot+c.tot)*100)/100
    }),{km:0,liters:0,diesel:0,drv:0,mnt:0,rep:0,oth:0,tot:0});
    const m = (n) => esc(cur)+' '+Number(n||0).toFixed(2);
    const kpis = '<div class="grid g4" style="margin-bottom:16px">'
      + '<div class="card kpi" style="margin:0"><b style="font-size:22px">'+m(sum.tot)+'</b><span>Total trip cost ('+rows.length+' trips)</span></div>'
      + '<div class="card kpi" style="margin:0"><b style="font-size:22px">'+m(sum.diesel)+'</b><span>Diesel ('+sum.liters+' L)</span></div>'
      + '<div class="card kpi" style="margin:0"><b style="font-size:22px" class="warn">'+m(sum.mnt+sum.rep)+'</b><span>Maint: '+sum.mnt.toFixed(0)+' · Repair: '+sum.rep.toFixed(0)+'</span></div>'
      + '<div class="card kpi" style="margin:0"><b style="font-size:22px">'+sum.km+' km</b><span>'+(sum.km>0?m(sum.tot/sum.km)+' / km':'No distance logged')+'</span></div>'
      + '</div>';

    const head = '<div class="card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">'
      + '<div style="display:flex;gap:8px;flex:1;min-width:200px"><input id="q-search" placeholder="Search trip, truck, driver, note…" value="'+esc(state.search)+'" style="margin:0;max-width:280px" />'
      + '<select id="q-status" style="margin:0;max-width:190px">'+[['All','All trips'],['Maint','With maintenance/repair'],['Over','Over budget'],['Planned','Planned'],['Loaded','Loaded'],['On the way','On the way'],['Delivered','Delivered']].map(([v,l])=>'<option value="'+v+'"'+(state.statusFilter===v?' selected':'')+'>'+l+'</option>').join('')+'</select>'
      + '</div><div style="display:flex;gap:8px">'
      + '<button class="btn sm" data-act="csv" data-kind="trips">Export CSV</button>'
      + '<button class="btn sm" data-act="print-report" data-kind="maintenance">Print Report</button>'
      + '<button class="btn sm pri" data-act="new-trip">+ New trip</button></div></div>';

    const bodyRows = rows.map(({t,c})=> '<tr>'
      + '<td class="mono"><b>'+esc(t.tripNo)+'</b><br><span class="muted">'+esc(t.status)+'</span></td>'
      + '<td><span class="plate">'+esc(t.truckPlate||'—')+'</span><br><span class="muted">'+esc(t.driverName||'—')+'</span></td>'
      + '<td>'+esc(routeText(t))+'</td>'
      + '<td class="mono" style="text-align:right">'+c.dist+' km<br><span class="muted">'+c.rate+' L/km</span></td>'
      + '<td class="mono" style="text-align:right">'+m(c.dCost)+'<br><span class="muted">'+c.liters+' L</span></td>'
      + '<td class="mono" style="text-align:right">'+(c.drv>0?m(c.drv):'—')+'</td>'
      + '<td class="mono '+(c.mnt>0?'warn':'muted')+'" style="text-align:right">'+(c.mnt>0?m(c.mnt):'—')+'</td>'
      + '<td class="mono '+(c.rep>0?'bad':'muted')+'" style="text-align:right">'+(c.rep>0?m(c.rep):'—')+'</td>'
      + '<td class="mono" style="text-align:right">'+(c.oth>0?m(c.oth):'—')+'</td>'
      + '<td class="mono" style="text-align:right"><b>'+m(c.tot)+'</b>'+(c.bdg>0?'<br><span class="'+(c.bal>=0?'ok':'bad')+'">'+(c.bal>=0?'Bal ':'Over ')+m(Math.abs(c.bal))+'</span>':'')+'</td>'
      + '<td style="white-space:nowrap"><button class="btn sm" data-act="edit" data-kind="trips" data-id="'+esc(t.id)+'">Edit</button> <button class="btn sm pri" data-act="print-paybill" data-id="'+esc(t.id)+'">Paybill</button></td>'
      + '</tr>').join('');

    const foot = rows.length ? '<tfoot><tr style="background:var(--surface-2);font-weight:700"><td colspan="3">TOTALS ('+rows.length+' trips)</td><td class="mono" style="text-align:right">'+sum.km+' km</td><td class="mono" style="text-align:right">'+m(sum.diesel)+'</td><td class="mono" style="text-align:right">'+m(sum.drv)+'</td><td class="mono warn" style="text-align:right">'+m(sum.mnt)+'</td><td class="mono bad" style="text-align:right">'+m(sum.rep)+'</td><td class="mono" style="text-align:right">'+m(sum.oth)+'</td><td class="mono" style="text-align:right">'+m(sum.tot)+'</td><td></td></tr></tfoot>' : '';

    return kpis + head + '<div class="card tbl-wrap"><table><thead><tr><th>Trip</th><th>Truck / Driver</th><th>Route</th><th style="text-align:right">Distance</th><th style="text-align:right">Diesel</th><th style="text-align:right">Driver</th><th style="text-align:right">Maint.</th><th style="text-align:right">Repair</th><th style="text-align:right">Other</th><th style="text-align:right">Total</th><th></th></tr></thead><tbody>'+(bodyRows||'<tr><td colspan="11" class="muted">No trips recorded yet.</td></tr>')+'</tbody>'+foot+'</table></div>';
  }

  function calcMonthlyPL(monthFilter){
    const map = {};
    const ensure = (ym) => {
      if(!map[ym]) map[ym] = { month: ym, trips:0, tripIn:0, othIn:0, inTot:0, tripOut:0, othOut:0, outTot:0, net:0 };
      return map[ym];
    };
    const r2 = (n) => Math.round((Number(n)||0)*100)/100;
    const tx = [];
    (state.data.trips||[]).forEach(t=>{
      if(t.status==='Cancelled') return;
      const ts = t.deliveredAt || t.ts || Date.now();
      const dStr = new Date(ts).toISOString().slice(0,10);
      const ym = dStr.slice(0,7);
      const c = Number(t.totalCost)||0;
      const s = Math.max(0, Number(t.saleAmount)||0);
      const row = ensure(ym);
      row.trips++; row.tripIn = r2(row.tripIn+s); row.tripOut = r2(row.tripOut+c);
      if(!monthFilter || monthFilter==='ALL' || ym===monthFilter){
        if(s>0) tx.push({id:t.id,src:'trip',type:'income',date:dStr,ts:ts,cat:'Trip Sales',title:t.tripNo+' · '+routeText(t),party:t.customer||'',amt:s});
        if(c>0) tx.push({id:t.id,src:'trip',type:'expense',date:dStr,ts:ts-1,cat:'Trip Expenses',title:t.tripNo+' · '+(t.truckPlate||'Truck'),party:t.driverName||'',amt:c});
      }
    });
    (state.data.ledger||[]).forEach(l=>{
      const dStr = (l.date||'').slice(0,10) || new Date(l.ts||Date.now()).toISOString().slice(0,10);
      const ym = dStr.slice(0,7);
      const a = Math.max(0, Number(l.amount)||0);
      const row = ensure(ym);
      if(l.type==='income') row.othIn = r2(row.othIn+a);
      else row.othOut = r2(row.othOut+a);
      if(!monthFilter || monthFilter==='ALL' || ym===monthFilter){
        tx.push({id:l.id,src:'ledger',type:l.type,date:dStr,ts:l.ts||new Date(dStr+'T12:00:00').getTime(),cat:l.category||'General',title:l.title||'',party:l.party||'',amt:a});
      }
    });
    const allMonths = Object.values(map).map(r=>{
      r.inTot = r2(r.tripIn+r.othIn); r.outTot = r2(r.tripOut+r.othOut); r.net = r2(r.inTot-r.outTot);
      return r;
    }).sort((a,b)=>b.month.localeCompare(a.month));
    const months = (!monthFilter || monthFilter==='ALL') ? allMonths : allMonths.filter(r=>r.month===monthFilter);
    const tot = months.reduce((a,r)=>({trips:a.trips+r.trips,tripIn:r2(a.tripIn+r.tripIn),othIn:r2(a.othIn+r.othIn),inTot:r2(a.inTot+r.inTot),tripOut:r2(a.tripOut+r.tripOut),othOut:r2(a.othOut+r.othOut),outTot:r2(a.outTot+r.outTot),net:r2(a.net+r.net)}),{trips:0,tripIn:0,othIn:0,inTot:0,tripOut:0,othOut:0,outTot:0,net:0});
    tx.sort((a,b)=>b.ts-a.ts);
    return {allMonths, months, tot, tx};
  }

  function renderSales(){
    const cur = state.branding.currency || 'SAR';
    const pl = calcMonthlyPL(state.salesMonth);
    const m = (v) => esc(cur)+' '+Number(v||0).toFixed(2);
    const isP = pl.tot.net >= 0;
    const kpis = '<div class="grid g4">'
      + '<div class="card kpi"><span class="muted">Incoming / Sales</span><b class="ok">'+m(pl.tot.inTot)+'</b><span class="muted">Trips '+m(pl.tot.tripIn)+' · Other '+m(pl.tot.othIn)+'</span></div>'
      + '<div class="card kpi"><span class="muted">Outgoing / Costs</span><b class="bad">'+m(pl.tot.outTot)+'</b><span class="muted">Trips '+m(pl.tot.tripOut)+' · Other '+m(pl.tot.othOut)+'</span></div>'
      + '<div class="card kpi"><span class="muted">'+(isP?'Net Profit':'Net Loss')+'</span><b class="'+(isP?'ok':'bad')+'">'+(isP?'+':'-')+m(Math.abs(pl.tot.net))+'</b><span class="muted">'+(pl.tot.inTot>0?Math.round((pl.tot.net/pl.tot.inTot)*1000)/10+'% margin':'Add sales')+'</span></div>'
      + '<div class="card kpi"><span class="muted">Trips Count</span><b>'+pl.tot.trips+'</b><span class="muted">In selected period</span></div></div>';
    const head = '<div class="card" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between">'
      + '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="muted"><b>Month:</b></span>'
      + '<select id="q-sales-month" style="margin:0;max-width:220px"><option value="ALL"'+(state.salesMonth==='ALL'?' selected':'')+'>All months ('+pl.allMonths.length+')</option>'
      + pl.allMonths.map(r=>'<option value="'+esc(r.month)+'"'+(state.salesMonth===r.month?' selected':'')+'>'+esc(r.month)+' ('+(r.net>=0?'+':'-')+Math.abs(r.net).toFixed(0)+')</option>').join('')
      + '</select></div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap">'
      + '<button class="btn sm" data-act="print-report" data-kind="sales">Print P&L</button>'
      + '<button class="btn sm bad" data-act="add-ledger" data-type="expense">+ Add Expense</button>'
      + '<button class="btn sm pri" data-act="add-ledger" data-type="income">+ Add Income</button></div></div>';
    const mRows = pl.months.map(r=>'<tr><td><b>'+esc(r.month)+'</b></td><td class="mono" style="text-align:right">'+r.trips+'</td><td class="mono" style="text-align:right">'+m(r.tripIn)+'</td><td class="mono" style="text-align:right">'+m(r.othIn)+'</td><td class="mono ok" style="text-align:right"><b>'+m(r.inTot)+'</b></td><td class="mono" style="text-align:right">'+m(r.tripOut)+'</td><td class="mono" style="text-align:right">'+m(r.othOut)+'</td><td class="mono bad" style="text-align:right"><b>'+m(r.outTot)+'</b></td><td class="mono '+(r.net>=0?'ok':'bad')+'" style="text-align:right"><b>'+(r.net>=0?'+':'-')+m(Math.abs(r.net))+'</b></td></tr>').join('');
    const tRows = pl.tx.map(x=>'<tr><td class="mono">'+esc(x.date)+'</td><td class="'+(x.type==='income'?'ok':'bad')+'"><b>'+(x.type==='income'?'Incoming':'Outgoing')+'</b></td><td>'+esc(x.cat)+'</td><td>'+esc(x.title)+'</td><td>'+esc(x.party||'—')+'</td><td class="mono '+(x.type==='income'?'ok':'bad')+'" style="text-align:right"><b>'+(x.type==='income'?'+':'-')+m(x.amt)+'</b></td><td style="white-space:nowrap">'+(x.src==='trip'&&x.type==='income'?'<button class="btn sm" data-act="print-invoice" data-id="'+esc(x.id)+'">Invoice</button> ':'')+'<button class="btn sm" data-act="edit" data-kind="'+(x.src==='trip'?'trips':'ledger')+'" data-id="'+esc(x.id)+'">'+(x.src==='trip'?'Trip':'Edit')+'</button></td></tr>').join('');
    return kpis + head
      + '<div class="card tbl-wrap"><h3>Monthly Profit & Loss</h3><table style="margin-top:8px"><thead><tr><th>Month</th><th style="text-align:right">Trips</th><th style="text-align:right">Trip Sales</th><th style="text-align:right">Other In</th><th style="text-align:right">Total In</th><th style="text-align:right">Trip Costs</th><th style="text-align:right">Other Out</th><th style="text-align:right">Total Out</th><th style="text-align:right">Profit / Loss</th></tr></thead><tbody>'+(mRows||'<tr><td colspan="9" class="muted">No entries yet.</td></tr>')+'</tbody></table></div>'
      + '<div class="card tbl-wrap"><h3>Transactions ('+pl.tx.length+')</h3><table style="margin-top:8px"><thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Description</th><th>Party</th><th style="text-align:right">Amount</th><th></th></tr></thead><tbody>'+(tRows||'<tr><td colspan="7" class="muted">No transactions yet.</td></tr>')+'</tbody></table></div>';
  }

  function renderSettings(){
    const b = state.branding;
    const acc = currentAcc();
    return '<div style="max-width:780px">'
      + '<div class="card"><h3>Branding & Logo</h3><p class="muted" style="margin:4px 0 12px">Shown in the side panel, sign-in screen, and printed manifests.</p>'
      + '<div style="display:flex;align-items:center;gap:14px;margin-bottom:14px">'+logoHtml(56)
      + '<div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn sm" style="display:inline-flex;margin:0;cursor:pointer">Upload Logo<input type="file" id="logo-file" accept="image/*" style="display:none" /></label>'
      + (b.logoDataUrl ? '<button class="btn sm bad" data-act="rm-logo">Remove Logo</button>' : '')
      + '</div></div>'
      + '<form id="brand-form" class="grid g2">'
      + '<label>Software / Company Name<input name="appName" value="'+esc(b.appName)+'" /></label>'
      + '<label>Tagline / Subtitle<input name="tagline" value="'+esc(b.tagline)+'" /></label>'
      + '<label>Office Phone<input name="phone" value="'+esc(b.phone)+'" /></label>'
      + '<label>CR / Tax ID<input name="taxId" value="'+esc(b.taxId)+'" /></label>'
      + '<label style="grid-column:1/-1">Address (for printed letterhead)<input name="address" value="'+esc(b.address)+'" /></label>'
      + '<div><button class="btn pri" type="submit">Save Branding</button></div>'
      + '</form></div>'
      + '<div class="card"><h3>Account, Login ID & Name</h3>'
      + '<form id="cred-form" class="grid g2" style="margin-top:10px">'
      + '<label>Full Name<input name="fullName" value="'+esc(acc?acc.profile.fullName:'')+'" /></label>'
      + '<label>Company<input name="company" value="'+esc(acc?acc.profile.company:'')+'" /></label>'
      + '<label>Login ID / Username<input name="username" value="'+esc(acc&&acc.username||'')+'" placeholder="e.g. admin" /></label>'
      + '<label>Email Address<input name="email" type="email" value="'+esc(acc?acc.email:'')+'" /></label>'
      + '<div><button class="btn pri" type="submit">Update Account Details</button></div>'
      + '</form></div>'
      + '<div class="card"><h3>Change Password</h3>'
      + '<form id="pw-form" class="grid g3" style="margin-top:10px">'
      + '<label>Current Password<input type="password" name="cur" required /></label>'
      + '<label>New Password<input type="password" name="nw" required minlength="6" /></label>'
      + '<label>Confirm Password<input type="password" name="cf" required minlength="6" /></label>'
      + '<div style="grid-column:1/-1"><button class="btn pri" type="submit">Change Password</button></div>'
      + '</form></div>'
      + '<div class="card"><h3>Backup & Data</h3><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
      + '<button class="btn" data-act="backup-json">Download JSON Backup</button>'
      + '<label class="btn" style="display:inline-flex;margin:0;cursor:pointer">Restore JSON Backup<input type="file" id="restore-json" accept="application/json,.json" style="display:none" /></label>'
      + '<button class="btn" data-act="toggle-theme">Switch to '+(state.theme==='dark'?'Light':'Dark')+' Mode</button>'
      + '</div></div></div>';
  }

  function renderModal(){
    const m = state.modal; if(!m) return '';
    const isEdit = !!m.id;
    const rec = isEdit ? (state.data[m.kind]||[]).find(x=>x.id===m.id) || {} : {};
    let fields = '';
    if(m.kind==='trips'){
      const tOpts = '<option value="">Select truck</option>'+state.data.trucks.map(t=>'<option value="'+esc(t.id)+'"'+(rec.truckId===t.id?' selected':'')+'>'+esc(t.plate)+'</option>').join('');
      const dOpts = '<option value="">Select driver</option>'+state.data.drivers.map(d=>'<option value="'+esc(d.id)+'"'+(rec.driverId===d.id?' selected':'')+'>'+esc(d.name)+'</option>').join('');
      const pOpts = (sel) => '<option value="">Select place</option>'+state.data.places.map(p=>'<option value="'+esc(p.id)+'"'+(sel===p.id?' selected':'')+'>'+esc(p.name)+'</option>').join('');
      const cOpts = '<option value="">No container</option>'+state.data.containers.map(c=>'<option value="'+esc(c.id)+'"'+(rec.containerId===c.id?' selected':'')+'>'+esc(fmtCont(c.number))+'</option>').join('');
      const fr = Number(rec.fuelRatePerKm) || Number(state.branding.defaultFuelRate) || 0.69;
      const dp = rec.dieselPricePerLiter != null ? Number(rec.dieselPricePerLiter) : (Number(state.branding.defaultDieselPrice) || 1.66);
      const cur = esc(state.branding.currency || 'SAR');
      fields = '<div class="grid g2">'
        + '<label>Truck<select name="truckId">'+tOpts+'</select></label>'
        + '<label>Driver<select name="driverId">'+dOpts+'</select></label>'
        + '<label>From<select name="fromId">'+pOpts(rec.fromId)+'</select></label>'
        + '<label>To<select name="toId">'+pOpts(rec.toId)+'</select></label>'
        + '<label>Status<select name="status">'+['Planned','Loaded','On the way','Delivered','Cancelled'].map(s=>'<option'+((rec.status||state.branding.defaultTripStatus)===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'
        + '<label>Container<select name="containerId">'+cOpts+'</select></label>'
        + '<label>Customer<input name="customer" value="'+esc(rec.customer||'')+'" /></label>'
        + '<label>Cargo<input name="cargo" value="'+esc(rec.cargo||'')+'" /></label>'
        + '<label>Waybill / Ref<input name="reference" value="'+esc(rec.reference||'')+'" /></label>'
        + '<label>Job Number<input name="jobNo" value="'+esc(rec.jobNo||'')+'" placeholder="e.g. JOB-1042" /></label>'
        + '<label>Trip No<input name="tripNo" value="'+esc(rec.tripNo||'')+'" placeholder="Auto-generated" /></label>'
        + '<div style="grid-column:1/-1;border-top:1px solid var(--line);padding-top:10px;margin-top:4px"><b class="disp" style="font-size:13px">Distance, Diesel (0.69 L/km) & Costs ('+cur+')</b></div>'
        + '<label>Distance (km)<input type="number" step="0.1" min="0" name="distanceKm" id="c-dist" value="'+esc(rec.distanceKm||'')+'" placeholder="e.g. 950" /></label>'
        + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><label>Rate (L/km)<input type="number" step="0.01" min="0.01" name="fuelRatePerKm" id="c-rate" value="'+esc(fr)+'" /></label><label>Diesel/L<input type="number" step="0.01" min="0" name="dieselPricePerLiter" id="c-price" value="'+esc(dp)+'" /></label></div>'
        + '<label>Driver Allowance<input type="number" step="0.01" min="0" name="driverAllowance" id="c-drv" value="'+esc(rec.driverAllowance||'')+'" /></label>'
        + '<label>Maintenance Cost<input type="number" step="0.01" min="0" name="maintenanceCost" id="c-mnt" value="'+esc(rec.maintenanceCost||'')+'" /></label>'
        + '<label>Repair Cost<input type="number" step="0.01" min="0" name="repairCost" id="c-rep" value="'+esc(rec.repairCost||'')+'" /></label>'
        + '<label>Other Expense<input type="number" step="0.01" min="0" name="otherExpense" id="c-oth" value="'+esc(rec.otherExpense||'')+'" /></label>'
        + '<label>Other Note<input name="otherExpenseNote" value="'+esc(rec.otherExpenseNote||'')+'" placeholder="Tolls, port fee…" /></label>'
        + '<label>Trip Budget / Advance<input type="number" step="0.01" min="0" name="tripBudget" id="c-bdg" value="'+esc(rec.tripBudget||'')+'" /></label>'
        + '<label>Total Payment for Trip / Shipment ('+cur+')<input type="number" step="0.01" min="0" name="saleAmount" id="c-sale" value="'+esc(rec.saleAmount||'')+'" placeholder="Customer invoice (hidden from driver paybill)" /></label>'
        + '<div id="cost-summary" style="grid-column:1/-1;background:var(--surface-2);border:1px solid var(--line);border-radius:6px;padding:10px;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;font-size:12px"></div>'
        + '<label style="grid-column:1/-1">Remarks<textarea name="notes" rows="2">'+esc(rec.notes||'')+'</textarea></label></div>';
    } else if(m.kind==='trucks'){
      fields = '<div class="grid g2"><label>Plate Number<input name="plate" value="'+esc(rec.plate||'')+'" /></label>'
        + '<label>Type<input name="type" value="'+esc(rec.type||'')+'" /></label>'
        + '<label>Make & Model<input name="make" value="'+esc(rec.make||'')+'" /></label>'
        + '<label>Year<input name="year" value="'+esc(rec.year||'')+'" /></label>'
        + '<label>Istimara Expiry<input type="date" name="istimara" value="'+esc(rec.istimara||'')+'" /></label>'
        + '<label>Fahas Expiry<input type="date" name="fahas" value="'+esc(rec.fahas||'')+'" /></label>'
        + '<label>Status<select name="status">'+['Active','In maintenance','Out of service'].map(s=>'<option'+(rec.status===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'
        + '<label>Trailer Plate<input name="trailer" value="'+esc(rec.trailer||'')+'" /></label></div>';
    } else if(m.kind==='drivers'){
      fields = '<div class="grid g2"><label>Full Name<input name="name" value="'+esc(rec.name||'')+'" /></label>'
        + '<label>Iqama / ID<input name="iqama" value="'+esc(rec.iqama||'')+'" /></label>'
        + '<label>Mobile<input name="phone" value="'+esc(rec.phone||'')+'" /></label>'
        + '<label>Nationality<input name="nationality" value="'+esc(rec.nationality||'')+'" /></label>'
        + '<label>Licence No<input name="licenseNo" value="'+esc(rec.licenseNo||'')+'" /></label>'
        + '<label>Licence Expiry<input type="date" name="licenseExpiry" value="'+esc(rec.licenseExpiry||'')+'" /></label>'
        + '<label>Iqama Expiry<input type="date" name="iqamaExpiry" value="'+esc(rec.iqamaExpiry||'')+'" /></label>'
        + '<label>Status<select name="status">'+['Active','On leave','Inactive'].map(s=>'<option'+(rec.status===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label></div>';
    } else if(m.kind==='containers'){
      fields = '<div class="grid g2"><label>Container Number<input name="number" value="'+esc(rec.number||'')+'" placeholder="MSKU1234567" /></label>'
        + '<label>Size<input name="size" value="'+esc(rec.size||'40ft')+'"/></label>'
        + '<label>Type<input name="type" value="'+esc(rec.type||'Dry')+'"/></label>'
        + '<label>Shipping Line<input name="line" value="'+esc(rec.line||'')+'"/></label></div>';
    } else if(m.kind==='ledger'){
      const t = rec.type || m.defaultType || 'income';
      const today = new Date().toISOString().slice(0,10);
      fields = '<div class="grid g2">'
        + '<label>Type<select name="type"><option value="income"'+(t==='income'?' selected':'')+'>Incoming / Sale</option><option value="expense"'+(t==='expense'?' selected':'')+'>Outgoing / Expense</option></select></label>'
        + '<label>Date<input type="date" name="date" value="'+esc(rec.date||today)+'" /></label>'
        + '<label>Amount ('+(state.branding.currency||'SAR')+')<input type="number" step="0.01" min="0" name="amount" value="'+esc(rec.amount||'')+'" /></label>'
        + '<label>Category<input name="category" value="'+esc(rec.category||(t==='income'?'Trip Sale':'Other Expense'))+'" placeholder="e.g. Salaries, Office / Rent" /></label>'
        + '<label style="grid-column:1/-1">Description<input name="title" value="'+esc(rec.title||'')+'" /></label>'
        + '<label>Customer / Payee<input name="party" value="'+esc(rec.party||'')+'" /></label>'
        + '<label>Ref / Invoice #<input name="reference" value="'+esc(rec.reference||'')+'" /></label>'
        + '<label>Payment Method<select name="paymentMethod">'+['Cash','Bank Transfer','Card','Cheque','Credit'].map(s=>'<option'+(rec.paymentMethod===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'
        + '<label>Notes<input name="notes" value="'+esc(rec.notes||'')+'" /></label></div>';
    } else {
      fields = '<div class="grid g2"><label>Place Name<input name="name" value="'+esc(rec.name||'')+'" /></label>'
        + '<label>Region<input name="region" value="'+esc(rec.region||'')+'" /></label>'
        + '<label>Type<select name="type">'+['City','Port','Depot','Customer'].map(s=>'<option'+(rec.type===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>'
        + '<label>Notes<input name="notes" value="'+esc(rec.notes||'')+'" /></label></div>';
    }

    return '<div class="modal-bg" data-act="close-modal-bg"><div class="modal"><div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:14px">'
      + '<h3>'+(isEdit?'Edit ':'New ')+m.kind.slice(0,-1)+'</h3><button class="btn sm" data-act="close-modal">Close</button></div>'
      + '<form id="rec-form">'+fields+'<div style="display:flex;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid var(--line)">'
      + (isEdit ? '<button type="button" class="btn bad" data-act="del-rec" data-kind="'+m.kind+'" data-id="'+esc(m.id)+'">Delete</button>' : '')
      + '<div style="flex:1"></div><button type="button" class="btn" data-act="close-modal">Cancel</button>'
      + '<button type="submit" class="btn pri">Save</button></div></form></div></div>';
  }

  function renderPrint(){
    const pt = state.printTarget; if(!pt) return '';
    const b = state.branding;
    let body = '';
    if(pt.type==='paybill'){
      const t = pt.item;
      const cur = state.branding.currency || 'SAR';
      const tr = state.data.trucks.find(x=>x.id===t.truckId)||{};
      const dr = state.data.drivers.find(x=>x.id===t.driverId)||{};
      const dist = Math.max(0, Number(t.distanceKm)||0);
      const rate = Number(t.fuelRatePerKm)>0 ? Number(t.fuelRatePerKm) : (Number(state.branding.defaultFuelRate)||0.69);
      const price = Math.max(0, Number(t.dieselPricePerLiter)!=null && t.dieselPricePerLiter!=='' ? Number(t.dieselPricePerLiter) : (Number(state.branding.defaultDieselPrice)||1.66));
      const liters = Math.round(dist * rate * 100)/100;
      const dCost = Math.round(liters * price * 100)/100;
      const drvPay = Math.round(Math.max(0, Number(t.driverAllowance)||0)*100)/100;
      const mnt = Math.round(Math.max(0, Number(t.maintenanceCost)||0)*100)/100;
      const rep = Math.round(Math.max(0, Number(t.repairCost)||0)*100)/100;
      const oth = Math.round(Math.max(0, Number(t.otherExpense)||0)*100)/100;
      const tot = Math.round((dCost+drvPay+mnt+rep+oth)*100)/100;
      const bdg = Math.round(Math.max(0, Number(t.tripBudget)||0)*100)/100;
      const bal = bdg>0 ? Math.round((bdg-tot)*100)/100 : 0;
      const pbNo = t.paybillNo || ('PB-'+String(t.tripNo||'').replace(/^TR-?/i,''));
      const dt = new Date().toISOString().slice(0,10);
      const fM = (n) => esc(cur)+' '+Number(n||0).toFixed(2);
      body = '<div style="border:2px solid #0f172a;padding:12px 16px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center">'
        + '<div><small style="text-transform:uppercase;color:#64748b">Driver Paybill / Trip Cost Invoice</small><div style="font-size:18px;font-weight:700">'+esc(routeText(t))+'</div></div>'
        + '<div style="text-align:right;font-size:12px"><b>'+esc(pbNo)+'</b>'+(t.jobNo?'<div><b>Job: '+esc(t.jobNo)+'</b></div>':'')+'<div>Trip: '+esc(t.tripNo)+'</div><div>Date: '+dt+'</div></div></div>'
        + '<div class="p-grid" style="margin-bottom:14px">'
        + '<div class="p-field"><small>Driver</small><div>'+esc(t.driverName||dr.name||'—')+'</div></div>'
        + '<div class="p-field"><small>Iqama / Mobile</small><div>'+esc([dr.iqama,dr.phone].filter(Boolean).join(' · ')||'—')+'</div></div>'
        + '<div class="p-field"><small>Truck Plate</small><div>'+esc(t.truckPlate||'—')+'</div></div>'
        + '<div class="p-field"><small>Job Number</small><div class="mono">'+esc(t.jobNo||'—')+'</div></div>'
        + '<div class="p-field"><small>Distance</small><div>'+dist+' km</div></div>'
        + '<div class="p-field"><small>Diesel ('+rate+' L/km)</small><div>'+liters+' L</div></div>'
        + '</div><table><thead><tr><th>#</th><th>Expense Item</th><th>Calculation / Details</th><th style="text-align:right">Amount</th></tr></thead><tbody>'
        + '<tr><td>1</td><td><b>Diesel / Fuel</b></td><td>'+dist+' km × '+rate+' L/km = '+liters+' L @ '+fM(price)+'/L</td><td class="mono" style="text-align:right">'+fM(dCost)+'</td></tr>'
        + '<tr><td>2</td><td><b>Driver Allowance / Pay</b></td><td>'+esc(t.driverName||dr.name||'Driver')+'</td><td class="mono" style="text-align:right">'+fM(drvPay)+'</td></tr>'
        + '<tr><td>3</td><td><b>Maintenance Cost</b></td><td>Service, oil, tyres</td><td class="mono" style="text-align:right">'+fM(mnt)+'</td></tr>'
        + '<tr><td>4</td><td><b>Repair Cost</b></td><td>Breakdown / parts</td><td class="mono" style="text-align:right">'+fM(rep)+'</td></tr>'
        + (oth>0||t.otherExpenseNote ? '<tr><td>5</td><td><b>Other Expense</b></td><td>'+esc(t.otherExpenseNote||'Tolls / port fee')+'</td><td class="mono" style="text-align:right">'+fM(oth)+'</td></tr>' : '')
        + '<tr style="background:#f1f5f9"><td colspan="3" style="text-align:right"><b>TOTAL TRIP COST</b></td><td class="mono" style="text-align:right"><b>'+fM(tot)+'</b></td></tr>'
        + (bdg>0 ? '<tr><td colspan="3" style="text-align:right">Trip Advance / Amount Given</td><td class="mono" style="text-align:right">'+fM(bdg)+'</td></tr><tr><td colspan="3" style="text-align:right"><b>'+(bal>=0?'BALANCE REMAINING':'OVER BUDGET')+'</b></td><td class="mono" style="text-align:right"><b>'+fM(Math.abs(bal))+'</b></td></tr>' : '')
        + '</tbody></table>'
        + (t.notes ? '<p style="margin-top:12px;font-size:12px"><b>Notes:</b> '+esc(t.notes)+'</p>' : '')
        + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:32px;text-align:center;font-size:11px;text-transform:uppercase">'
        + '<div><div style="border-bottom:1px solid #000;height:36px"></div>Driver Signature (Received)</div>'
        + '<div><div style="border-bottom:1px solid #000;height:36px"></div>Accounts / Dispatcher</div>'
        + '<div><div style="border-bottom:1px solid #000;height:36px"></div>Manager Signature & Stamp</div></div>';
    } else if(pt.type==='invoice'){
      const t = pt.item;
      const cur = state.branding.currency || 'SAR';
      const sale = Math.round(Math.max(0, Number(t.saleAmount)||0)*100)/100;
      const base = String(t.tripNo||'').replace(/^TR-?/i,'').trim();
      const invNo = base ? ('INV-'+base) : ('INV-'+new Date(t.ts||Date.now()).toISOString().slice(2,10).replace(/-/g,''));
      const dt = new Date(t.deliveredAt||t.ts||Date.now()).toISOString().slice(0,10);
      const fM = (n) => esc(cur)+' '+Number(n||0).toFixed(2);
      const desc = ['Freight / Shipment Service: '+routeText(t), t.cargo?'Cargo: '+t.cargo:'', t.containerNo?'Container: '+fmtCont(t.containerNo):'', t.reference?'Ref: '+t.reference:''].filter(Boolean).join(' · ');
      body = '<div style="border:2px solid #143042;padding:12px 16px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center">'
        + '<div><small style="text-transform:uppercase;color:#64748b">Customer Invoice / Shipment Payment</small><div style="font-size:18px;font-weight:700">'+esc(routeText(t))+'</div></div>'
        + '<div style="text-align:right;font-size:12px"><b style="color:#143042">'+esc(invNo)+'</b>'+(t.jobNo?'<div><b>Job: '+esc(t.jobNo)+'</b></div>':'')+'<div>Trip: '+esc(t.tripNo)+'</div><div>Date: '+dt+'</div></div></div>'
        + '<div class="p-grid" style="margin-bottom:14px">'
        + '<div class="p-field"><small>Customer</small><div>'+esc(t.customer||'—')+'</div></div>'
        + '<div class="p-field"><small>Job Number</small><div class="mono">'+esc(t.jobNo||'—')+'</div></div>'
        + '<div class="p-field"><small>Waybill / Ref</small><div class="mono">'+esc(t.reference||'—')+'</div></div>'
        + '<div class="p-field"><small>Cargo</small><div>'+esc(t.cargo||'—')+'</div></div>'
        + '<div class="p-field"><small>Container #</small><div class="mono">'+esc(t.containerNo?fmtCont(t.containerNo):'—')+'</div></div>'
        + '<div class="p-field"><small>Truck Plate</small><div class="mono">'+esc(t.truckPlate||'—')+'</div></div>'
        + '</div><table><thead><tr><th>#</th><th>Service</th><th>Shipment Details</th><th style="text-align:right">Amount ('+esc(cur)+')</th></tr></thead><tbody>'
        + '<tr><td>1</td><td><b>Trip / Shipment Freight Charge</b></td><td>'+esc(desc)+'</td><td class="mono" style="text-align:right">'+fM(sale)+'</td></tr>'
        + '<tr style="background:#f1f5f9"><td colspan="3" style="text-align:right"><b>TOTAL PAYMENT FOR TRIP / SHIPMENT</b></td><td class="mono" style="text-align:right;font-size:14px;color:#143042"><b>'+fM(sale)+'</b></td></tr>'
        + '</tbody></table>'
        + (t.notes ? '<p style="margin-top:12px;font-size:12px"><b>Notes:</b> '+esc(t.notes)+'</p>' : '')
        + '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:48px;margin-top:36px;text-align:center;font-size:11px;text-transform:uppercase">'
        + '<div><div style="border-bottom:1px solid #000;height:36px"></div>Authorized Signature & Stamp</div>'
        + '<div><div style="border-bottom:1px solid #000;height:36px"></div>Customer / Received By</div></div>';
    } else if(pt.type==='trip'){
      const t = pt.item;
      const tr = state.data.trucks.find(x=>x.id===t.truckId)||{};
      const dr = state.data.drivers.find(x=>x.id===t.driverId)||{};
      body = '<div style="border:2px solid #0f172a;padding:12px 16px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center">'
        + '<b style="font-size:18px">'+esc(routeText(t))+'</b><div><b>'+esc(t.tripNo)+'</b> · '+esc(t.status)+'</div></div>'
        + '<div class="p-grid">'
        + '<div class="p-field"><small>Truck</small><div>'+esc(t.truckPlate||'—')+'</div></div>'
        + '<div class="p-field"><small>Driver</small><div>'+esc(t.driverName||dr.name||'—')+'</div></div>'
        + '<div class="p-field"><small>Driver Mobile</small><div>'+esc(dr.phone||'—')+'</div></div>'
        + '<div class="p-field"><small>Container</small><div>'+esc(fmtCont(t.containerNo)||'—')+'</div></div>'
        + '<div class="p-field"><small>Customer</small><div>'+esc(t.customer||'—')+'</div></div>'
        + '<div class="p-field"><small>Cargo</small><div>'+esc(t.cargo||'—')+'</div></div>'
        + '<div class="p-field"><small>Waybill / Ref</small><div>'+esc(t.reference||'—')+'</div></div>'
        + '<div class="p-field"><small>Distance / Diesel</small><div>'+esc(t.distanceKm||0)+' km · '+esc(t.dieselLiters||0)+' L</div></div>'
        + '<div class="p-field"><small>Recorded</small><div>'+fmtDT(t.ts)+'</div></div>'
        + '</div><p style="margin-top:14px;font-size:12px"><b>Remarks:</b> '+esc(t.notes||'None')+'</p>'
        + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:46px;text-align:center;font-size:11px;text-transform:uppercase"><div><div style="border-bottom:1px solid #000;height:36px"></div>Dispatcher</div><div><div style="border-bottom:1px solid #000;height:36px"></div>Driver</div><div><div style="border-bottom:1px solid #000;height:36px"></div>Receiver</div></div>';
    } else if(pt.type==='entity'){
      const r = pt.item;
      const entries = Object.entries(r).filter(([k,v])=>!['id','ownerId','createdAt','updatedAt','sample'].includes(k) && v);
      body = '<div class="p-grid">'+entries.map(([k,v])=>'<div class="p-field"><small>'+esc(k)+'</small><div>'+esc(String(v))+'</div></div>').join('')+'</div>';
    } else if(pt.kind==='maintenance'){
      const cur = state.branding.currency || 'SAR';
      const list = (state.data.trips||[]).slice().sort((a,b)=>(b.ts||0)-(a.ts||0));
      let km=0, lit=0, dC=0, drv=0, mnt=0, rep=0, oth=0, tot=0;
      const trs = list.map(t=>{
        const d=Number(t.distanceKm)||0, l=Number(t.dieselLiters)||0, dc=Number(t.dieselCost)||0, dv=Number(t.driverAllowance)||0, mn=Number(t.maintenanceCost)||0, rp=Number(t.repairCost)||0, ot=Number(t.otherExpense)||0, tt=Number(t.totalCost)||(dc+dv+mn+rp+ot);
        km+=d; lit+=l; dC+=dc; drv+=dv; mnt+=mn; rep+=rp; oth+=ot; tot+=tt;
        return '<tr><td class="mono">'+esc(t.tripNo)+'</td><td class="mono">'+esc(t.truckPlate)+'</td><td>'+esc(routeText(t))+'</td><td class="mono" style="text-align:right">'+d+'</td><td class="mono" style="text-align:right">'+l.toFixed(1)+'</td><td class="mono" style="text-align:right">'+dc.toFixed(2)+'</td><td class="mono" style="text-align:right">'+dv.toFixed(2)+'</td><td class="mono" style="text-align:right">'+mn.toFixed(2)+'</td><td class="mono" style="text-align:right">'+rp.toFixed(2)+'</td><td class="mono" style="text-align:right">'+ot.toFixed(2)+'</td><td class="mono" style="text-align:right"><b>'+tt.toFixed(2)+'</b></td></tr>';
      }).join('');
      body = '<p style="font-size:12px;margin-bottom:8px">Maintenance, Diesel & Trip Costs · '+list.length+' trips · Total: <b>'+esc(cur)+' '+tot.toFixed(2)+'</b></p><table><thead><tr><th>Trip #</th><th>Truck</th><th>Route</th><th>km</th><th>L</th><th>Diesel</th><th>Driver</th><th>Maint.</th><th>Repair</th><th>Other</th><th>Total</th></tr></thead><tbody>'
        + trs + '<tr style="background:#f1f5f9;font-weight:700"><td colspan="3" style="text-align:right">TOTALS ('+esc(cur)+')</td><td class="mono" style="text-align:right">'+km.toFixed(0)+'</td><td class="mono" style="text-align:right">'+lit.toFixed(1)+'</td><td class="mono" style="text-align:right">'+dC.toFixed(2)+'</td><td class="mono" style="text-align:right">'+drv.toFixed(2)+'</td><td class="mono" style="text-align:right">'+mnt.toFixed(2)+'</td><td class="mono" style="text-align:right">'+rep.toFixed(2)+'</td><td class="mono" style="text-align:right">'+oth.toFixed(2)+'</td><td class="mono" style="text-align:right">'+tot.toFixed(2)+'</td></tr></tbody></table>';
    } else if(pt.kind==='sales'){
      const cur = state.branding.currency || 'SAR';
      const pl = calcMonthlyPL(state.salesMonth);
      const isP = pl.tot.net >= 0;
      body = '<p style="font-size:12px;margin-bottom:10px">Period: <b>'+esc(state.salesMonth==='ALL'?'All months':state.salesMonth)+'</b> · Incoming: <b>'+esc(cur)+' '+pl.tot.inTot.toFixed(2)+'</b> · Outgoing: <b>'+esc(cur)+' '+pl.tot.outTot.toFixed(2)+'</b> · '+(isP?'Net Profit':'Net Loss')+': <b>'+(isP?'+':'-')+esc(cur)+' '+Math.abs(pl.tot.net).toFixed(2)+'</b></p>'
        + '<table><thead><tr><th>Month</th><th style="text-align:right">Trips</th><th style="text-align:right">Trip Sales</th><th style="text-align:right">Other In</th><th style="text-align:right">Total In</th><th style="text-align:right">Trip Costs</th><th style="text-align:right">Other Out</th><th style="text-align:right">Total Out</th><th style="text-align:right">Net P/L</th></tr></thead><tbody>'
        + pl.months.map(r=>'<tr><td><b>'+esc(r.month)+'</b></td><td class="mono" style="text-align:right">'+r.trips+'</td><td class="mono" style="text-align:right">'+r.tripIn.toFixed(2)+'</td><td class="mono" style="text-align:right">'+r.othIn.toFixed(2)+'</td><td class="mono" style="text-align:right">'+r.inTot.toFixed(2)+'</td><td class="mono" style="text-align:right">'+r.tripOut.toFixed(2)+'</td><td class="mono" style="text-align:right">'+r.othOut.toFixed(2)+'</td><td class="mono" style="text-align:right">'+r.outTot.toFixed(2)+'</td><td class="mono" style="text-align:right"><b>'+(r.net>=0?'+':'-')+Math.abs(r.net).toFixed(2)+'</b></td></tr>').join('')
        + '</tbody></table>';
    } else {
      const list = state.data[pt.kind]||[];
      body = '<p style="font-size:12px;margin-bottom:8px">Total records: '+list.length+'</p><table><thead><tr><th>#</th><th>Details</th><th>Status</th></tr></thead><tbody>'
        + list.map((x,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(x.tripNo||x.plate||x.name||fmtCont(x.number))+' — '+esc(x.truckPlate||x.iqama||x.region||x.line||'')+'</td><td>'+esc(x.status||'—')+'</td></tr>').join('')
        + '</tbody></table>';
    }
    return '<div class="modal-bg" style="display:block;overflow-y:auto"><div class="no-print" style="max-width:860px;margin:0 auto 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:8px 12px"><span style="font-size:13px;font-weight:600">Print Preview — '+esc(pt.title)+'</span><div style="display:flex;gap:8px">'
      + '<button class="btn pri" data-act="do-print">Print / Save PDF</button><button class="btn" data-act="close-print">Close</button></div></div>'
      + '<div class="print-sheet"><header style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #143042;padding-bottom:12px;margin-bottom:16px">'
      + '<div style="display:flex;gap:12px;align-items:center">'+(b.logoDataUrl?'<img src="'+esc(b.logoDataUrl)+'" style="width:46px;height:46px;object-fit:contain" />':'')
      + '<div><h1 style="font-size:24px;color:#143042">'+esc(b.appName||'Zain Al Nojoom')+'</h1>'
      + '<div style="font-size:11px;color:#475569">'+esc([b.address,b.phone,b.taxId?'CR/Tax: '+b.taxId:''].filter(Boolean).join(' · ')||b.tagline)+'</div></div></div>'
      + '<div style="text-align:right;font-size:11px;color:#475569"><b>'+esc(pt.title)+'</b><div>Printed: '+fmtDT(Date.now())+'</div></div></header>'+body+'</div></div>';
  }

  function renderGlobalSearch(){
    if(!state.gSearchOpen) return '';
    const q = state.gSearchQ.trim();
    const d = state.data;
    const drMap = {}; d.drivers.forEach(x=>drMap[x.id]=x);
    const trMap = {}; d.trucks.forEach(x=>trMap[x.id]=x);
    const trips = q ? d.trips.filter(t=>{ const dr=drMap[t.driverId]||{}, tr=trMap[t.truckId]||{}; return matchAny(q,[t.tripNo,t.jobNo,t.paybillNo,t.status,t.truckPlate,tr.make,tr.type,tr.trailer,t.driverName,dr.phone,dr.iqama,t.containerNo,fmtCont(t.containerNo),t.customer,t.cargo,t.reference,routeText(t),t.notes]); }) : [];
    const drivers = q ? d.drivers.filter(x=>matchAny(q,[x.name,x.phone,x.iqama,x.licenseNo,x.nationality,x.status,x.notes])) : [];
    const trucks = q ? d.trucks.filter(x=>matchAny(q,[x.plate,x.make,x.type,x.year,x.trailer,x.status,x.notes])) : [];
    const conts = q ? d.containers.filter(x=>matchAny(q,[x.number,fmtCont(x.number),x.size,x.type,x.line,x.notes])) : [];
    const places = q ? d.places.filter(x=>matchAny(q,[x.name,x.region,x.type,x.notes])) : [];
    const ledgers = q ? (d.ledger||[]).filter(x=>matchAny(q,[x.title,x.category,x.party,x.reference,x.date,x.type,x.notes])) : [];
    const sec = (title, itemsHtml, count) => count ? '<div style="margin-top:12px"><div class="muted" style="text-transform:uppercase;font-weight:700;font-size:10.5px;margin-bottom:4px">'+title+' ('+count+')</div>'+itemsHtml+'</div>' : '';
    const body = !q ? '' : sec('Trips', trips.slice(0,8).map(t=>'<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border:1px solid var(--line);border-radius:6px;margin-bottom:4px"><div><b class="mono">'+esc(t.tripNo)+'</b> · <span class="plate">'+esc(t.truckPlate||'—')+'</span> · '+esc(routeText(t))+'<div class="muted">'+esc([t.driverName,t.containerNo?fmtCont(t.containerNo):'',t.status].filter(Boolean).join(' · '))+'</div></div><div style="display:flex;gap:4px"><button class="btn sm pri" data-act="print-paybill" data-id="'+esc(t.id)+'">Paybill</button><button class="btn sm" data-act="print-invoice" data-id="'+esc(t.id)+'">Invoice</button><button class="btn sm" data-act="edit" data-kind="trips" data-id="'+esc(t.id)+'">Open</button></div></div>').join(''), trips.length)
      + sec('Drivers', drivers.slice(0,8).map(x=>'<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border:1px solid var(--line);border-radius:6px;margin-bottom:4px"><div><b>'+esc(x.name)+'</b><div class="muted mono">'+esc([x.phone,x.iqama?'ID: '+x.iqama:'',x.licenseNo].filter(Boolean).join(' · '))+'</div></div><button class="btn sm" data-act="edit" data-kind="drivers" data-id="'+esc(x.id)+'">Open</button></div>').join(''), drivers.length)
      + sec('Trucks', trucks.slice(0,8).map(x=>'<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border:1px solid var(--line);border-radius:6px;margin-bottom:4px"><div><span class="plate">'+esc(x.plate)+'</span> <b>'+esc([x.make,x.type].filter(Boolean).join(' '))+'</b><div class="muted">'+esc([x.status,x.trailer?'Trailer: '+x.trailer:''].filter(Boolean).join(' · '))+'</div></div><button class="btn sm" data-act="edit" data-kind="trucks" data-id="'+esc(x.id)+'">Open</button></div>').join(''), trucks.length)
      + sec('Containers', conts.slice(0,8).map(x=>'<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border:1px solid var(--line);border-radius:6px;margin-bottom:4px"><div><b class="mono">'+esc(fmtCont(x.number))+'</b><div class="muted">'+esc([x.size,x.type,x.line].filter(Boolean).join(' · '))+'</div></div><button class="btn sm" data-act="edit" data-kind="containers" data-id="'+esc(x.id)+'">Open</button></div>').join(''), conts.length)
      + sec('Places', places.slice(0,6).map(x=>'<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border:1px solid var(--line);border-radius:6px;margin-bottom:4px"><div><b>'+esc(x.name)+'</b><div class="muted">'+esc([x.region,x.type].filter(Boolean).join(' · '))+'</div></div><button class="btn sm" data-act="edit" data-kind="places" data-id="'+esc(x.id)+'">Open</button></div>').join(''), places.length)
      + sec('Sales & Cost', ledgers.slice(0,6).map(x=>'<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border:1px solid var(--line);border-radius:6px;margin-bottom:4px"><div><b>'+esc(x.title)+'</b><div class="muted">'+esc([x.date,x.category,x.party].filter(Boolean).join(' · '))+'</div></div><button class="btn sm" data-act="edit" data-kind="ledger" data-id="'+esc(x.id)+'">'+(x.type==='income'?'+':'-')+Number(x.amount||0).toFixed(2)+'</button></div>').join(''), ledgers.length);
    return '<div class="modal-bg no-print" data-act="close-gsearch-bg" style="align-items:flex-start;padding-top:6vh"><div class="modal" style="max-width:680px">'
      + '<div style="display:flex;gap:8px;align-items:center'+(q?';border-bottom:1px solid var(--line);padding-bottom:10px':'')+'">'
      + '<input id="g-search-in" placeholder="Search driver name, phone, Iqama, plate, container #, trip #…" value="'+esc(state.gSearchQ)+'" style="margin:0;flex:1" />'
      + '<button class="btn sm" data-act="close-gsearch">Close</button></div>'
      + (q ? '<div style="max-height:62vh;overflow-y:auto">'+(body||'<p class="muted" style="padding:20px 0;text-align:center">No matching records found.</p>')+'</div>' : '')
      + '</div></div>';
  }

  function render(){
    const root = document.getElementById('root');
    if(!state.session || !currentAcc()){
      root.innerHTML = renderAuth();
      bindAuth();
      return;
    }
    const b = state.branding;
    const acc = currentAcc();
    const navs = [
      ['dashboard','Dashboard',''],
      ['trips','Trips',state.data.trips.length],
      ['trucks','Trucks',state.data.trucks.length],
      ['drivers','Drivers',state.data.drivers.length],
      ['containers','Containers',state.data.containers.length],
      ['places','Places',state.data.places.length],
      ['maintenance','Maintenance',''],
      ['sales','Sales & Cost',''],
      ['settings','Settings',''],
    ];
    let main = '';
    if(state.route==='dashboard') main = renderDashboard();
    else if(state.route==='maintenance') main = renderMaintenance();
    else if(state.route==='sales') main = renderSales();
    else if(state.route==='settings') main = renderSettings();
    else main = renderList(state.route);

    root.innerHTML = '<div class="app">'
      + '<aside class="side steel no-print'+(state.mobOpen?' open':'')+'">'
      + '<div><div class="brand" data-nav="dashboard">'+logoHtml(32)+'<b>'+esc(b.appName||'Zain Al Nojoom')+'</b></div>'
      + '<button class="btn full" style="margin-top:14px;background:#eef6fb;color:#143042;border:0" data-act="new-trip">+ New Trip</button>'
      + '<nav class="nav">'+navs.map(([k,lbl,cnt])=>'<button class="'+(state.route===k?'active':'')+'" data-nav="'+k+'"><span>'+lbl+'</span><span class="mono" style="font-size:11px;opacity:.8">'+cnt+'</span></button>').join('')+'</nav></div>'
      + '<div style="border-top:1px solid rgba(255,255,255,.15);padding-top:12px">'
      + '<div style="font-size:12px;color:#c2d8e6;margin-bottom:8px">● Offline · Auto-saved</div>'
      + '<div style="font-size:12.5px;color:#fff;font-weight:600;margin-bottom:8px">'+esc(acc.profile.fullName)+'</div>'
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><button class="btn sm" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.25)" data-act="toggle-theme">'+(state.theme==='dark'?'Light':'Dark')+'</button><button class="btn sm" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.25)" data-act="logout">Sign out</button></div>'
      + '</div></aside>'
      + '<div class="main">'
      + '<header class="topbar no-print"><div style="display:flex;align-items:center;gap:10px"><button class="btn sm mob-only" data-act="mob-toggle">Menu</button><h1 style="font-size:20px">'+esc(state.route)+'</h1></div>'
      + '<div style="display:flex;gap:8px;align-items:center"><button class="btn sm" data-act="open-gsearch">Search all…</button><button class="btn pri sm" data-act="new-trip">+ New trip</button></div></header>'
      + '<main class="content no-print">'+main+'</main></div></div>'
      + renderGlobalSearch() + renderModal() + renderPrint()
      + (state.toast ? '<div class="toast no-print">'+esc(state.toast)+'</div>' : '');
    bindApp();
  }

  function bindAuth(){
    const form = document.getElementById('auth-form');
    document.querySelectorAll('[data-act="tab-login"]').forEach(b=>b.onclick=()=>{ state.authTab='login'; render(); });
    document.querySelectorAll('[data-act="tab-reg"]').forEach(b=>b.onclick=()=>{ state.authTab='register'; render(); });
    if(form) form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const iden = String(fd.get('identifier')||'').trim().toLowerCase();
      const pw = String(fd.get('password')||'');
      const errEl = document.getElementById('auth-err');
      if(state.authTab==='register'){
        const fullName = String(fd.get('fullName')||'').trim();
        const company = String(fd.get('company')||'').trim() || state.branding.appName;
        const username = String(fd.get('username')||'').trim();
        const {hash,salt} = await hashPw(pw);
        const acc = { id: uid('loc'), email: iden, username, passwordHash: hash, salt, profile: { fullName, company, email: iden, username } };
        state.accounts.push(acc);
        state.session = acc.id;
        persist(); render(); toast('Offline account created.');
      } else {
        const acc = state.accounts.find(a=>a.email===iden || (a.username && a.username.toLowerCase()===iden));
        if(!acc){ errEl.textContent='No account found with that email or login ID.'; return; }
        const {hash} = await hashPw(pw, acc.salt);
        if(hash !== acc.passwordHash){ errEl.textContent='Incorrect password.'; return; }
        state.session = acc.id;
        persist(); render();
      }
    };
  }

  function bindApp(){
    document.querySelectorAll('[data-nav]').forEach(el=>el.onclick=()=>{ state.route=el.dataset.nav; state.mobOpen=false; state.search=''; state.statusFilter='All'; render(); });
    const qS = document.getElementById('q-search'); if(qS) qS.oninput = (e)=>{ state.search=e.target.value; render(); const n=document.getElementById('q-search'); if(n){ n.focus(); n.setSelectionRange(n.value.length,n.value.length); } };
    const qSt = document.getElementById('q-status'); if(qSt) qSt.onchange = (e)=>{ state.statusFilter=e.target.value; render(); };
    const qSm = document.getElementById('q-sales-month'); if(qSm) qSm.onchange = (e)=>{ state.salesMonth=e.target.value; render(); };
    const gIn = document.getElementById('g-search-in'); if(gIn) gIn.oninput = (e)=>{ state.gSearchQ=e.target.value; render(); const n=document.getElementById('g-search-in'); if(n){ n.focus(); n.setSelectionRange(n.value.length,n.value.length); } };

    document.querySelectorAll('[data-act]').forEach(el=>el.onclick=(e)=>{
      const act = el.dataset.act;
      if((act==='close-modal-bg' || act==='close-gsearch-bg') && e.target !== el) return;
      if(act==='mob-toggle'){ state.mobOpen=!state.mobOpen; render(); }
      else if(act==='open-gsearch'){ state.gSearchOpen=true; render(); setTimeout(()=>{ const n=document.getElementById('g-search-in'); if(n) n.focus(); },20); }
      else if(act==='close-gsearch' || act==='close-gsearch-bg'){ state.gSearchOpen=false; render(); }
      else if(act==='toggle-theme'){ state.theme=state.theme==='dark'?'light':'dark'; persist(); render(); }
      else if(act==='logout'){ state.session=null; persist(); render(); }
      else if(act==='new-trip'){ state.gSearchOpen=false; state.modal={kind:'trips',id:null}; render(); }
      else if(act==='add-ledger'){ state.modal={kind:'ledger',id:null,defaultType:el.dataset.type||'income'}; render(); }
      else if(act==='add'){ state.modal={kind:el.dataset.kind,id:null}; render(); }
      else if(act==='edit'){ state.gSearchOpen=false; state.modal={kind:el.dataset.kind,id:el.dataset.id}; render(); }
      else if(act==='close-modal'){ state.modal=null; render(); }
      else if(act==='del-rec'){
        if(!confirm('Delete this record?')) return;
        state.data[el.dataset.kind] = state.data[el.dataset.kind].filter(x=>x.id!==el.dataset.id);
        state.modal=null; persist(); render(); toast('Record deleted.');
      }
      else if(act==='print-paybill'){ const item = state.data.trips.find(x=>x.id===el.dataset.id); if(item){ state.gSearchOpen=false; state.printTarget={type:'paybill',title:'Driver Paybill · '+(item.paybillNo||item.tripNo),item}; render(); } }
      else if(act==='print-invoice'){ const item = state.data.trips.find(x=>x.id===el.dataset.id); if(item){ state.gSearchOpen=false; const base=String(item.tripNo||'').replace(/^TR-?/i,'').trim(); state.printTarget={type:'invoice',title:'Customer Invoice · '+(base?'INV-'+base:item.tripNo),item}; render(); } }
      else if(act==='print-trip'){ const item = state.data.trips.find(x=>x.id===el.dataset.id); if(item){ state.gSearchOpen=false; state.printTarget={type:'trip',title:'Trip Manifest · '+item.tripNo,item}; render(); } }
      else if(act==='print-ent'){ const item = state.data[el.dataset.kind].find(x=>x.id===el.dataset.id); if(item){ state.printTarget={type:'entity',title:el.dataset.kind.slice(0,-1)+' Sheet',item}; render(); } }
      else if(act==='print-report'){ state.printTarget={type:'report',kind:el.dataset.kind,title:el.dataset.kind.toUpperCase()+' Report'}; render(); }
      else if(act==='do-print'){ window.print(); }
      else if(act==='close-print'){ state.printTarget=null; render(); }
      else if(act==='rm-logo'){ state.branding.logoDataUrl=''; persist(); render(); toast('Logo removed.'); }
      else if(act==='backup-json'){
        const blob = new Blob([JSON.stringify({app:state.branding.appName,exportedAt:new Date().toISOString(),data:state.data},null,2)],{type:'application/json'});
        const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='fleet-backup-'+new Date().toISOString().slice(0,10)+'.json'; a.click();
      }
      else if(act==='csv'){
        const list = state.data[el.dataset.kind]||[];
        if(!list.length) return toast('No rows to export.');
        const keys = Object.keys(list[0]).filter(k=>!['id','ownerId','createdAt','updatedAt','sample'].includes(k));
        const safe = (v) => { let s = String(v==null?'':v); if(/^[=+\\-@\\t\\r]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"'; };
        const csv = [keys.join(','), ...list.map(r=>keys.map(k=>safe(r[k])).join(','))].join('\\n');
        const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['\\ufeff'+csv],{type:'text/csv;charset=utf-8'})); a.download=el.dataset.kind+'.csv'; a.click();
      }
    });

    const cs = document.getElementById('cost-summary');
    if(cs){
      const updCost = () => {
        const g = (id) => Math.max(0, Number((document.getElementById(id)||{}).value)||0);
        const dist = g('c-dist'), rate = g('c-rate')||0.69, price = g('c-price');
        const liters = Math.round(dist*rate*100)/100;
        const dCost = Math.round(liters*price*100)/100;
        const tot = Math.round((dCost+g('c-drv')+g('c-mnt')+g('c-rep')+g('c-oth'))*100)/100;
        const bdg = g('c-bdg'), bal = bdg>0 ? Math.round((bdg-tot)*100)/100 : 0;
        const sale = g('c-sale'), pnl = sale>0 ? Math.round((sale-tot)*100)/100 : 0;
        const cur = esc(state.branding.currency||'SAR');
        cs.innerHTML = '<div><span class="muted">Diesel</span><br><b class="mono">'+liters+' L</b></div>'
          + '<div><span class="muted">Diesel Cost</span><br><b class="mono">'+cur+' '+dCost.toFixed(2)+'</b></div>'
          + '<div><span class="muted">Total Cost</span><br><b class="mono">'+cur+' '+tot.toFixed(2)+'</b></div>'
          + '<div><span class="muted">'+(bdg>0?(bal>=0?'Balance':'Over Budget'):'Advance')+'</span><br><b class="mono '+(bdg>0?(bal>=0?'ok':'bad'):'')+'">'+(bdg>0?cur+' '+Math.abs(bal).toFixed(2):'—')+'</b></div>'
          + '<div><span class="muted">'+(sale>0?(pnl>=0?'Profit':'Loss'):'P / L')+'</span><br><b class="mono '+(sale>0?(pnl>=0?'ok':'bad'):'')+'">'+(sale>0?(pnl>=0?'+':'-')+cur+' '+Math.abs(pnl).toFixed(2):'—')+'</b></div>';
      };
      ['c-dist','c-rate','c-price','c-drv','c-mnt','c-rep','c-oth','c-bdg','c-sale'].forEach(id=>{ const n=document.getElementById(id); if(n) n.oninput=updCost; });
      updCost();
    }

    const rf = document.getElementById('rec-form');
    if(rf) rf.onsubmit = (e)=>{
      e.preventDefault();
      const fd = new FormData(rf);
      const kind = state.modal.kind;
      const obj = {};
      fd.forEach((v,k)=>{ obj[k]=String(v).trim(); });
      if(kind==='trips'){
        const tr = state.data.trucks.find(x=>x.id===obj.truckId);
        const dr = state.data.drivers.find(x=>x.id===obj.driverId);
        const c = state.data.containers.find(x=>x.id===obj.containerId);
        const fp = state.data.places.find(x=>x.id===obj.fromId);
        const tp = state.data.places.find(x=>x.id===obj.toId);
        obj.truckPlate = tr ? tr.plate : '';
        obj.driverName = dr ? dr.name : '';
        obj.containerNo = c ? c.number : '';
        obj.fromName = fp ? fp.name : '';
        obj.toName = tp ? tp.name : '';
        const dist = Math.max(0, Number(obj.distanceKm)||0);
        const rate = Number(obj.fuelRatePerKm)>0 ? Number(obj.fuelRatePerKm) : 0.69;
        const price = Math.max(0, Number(obj.dieselPricePerLiter)||0);
        obj.distanceKm = Math.round(dist*100)/100;
        obj.fuelRatePerKm = Math.round(rate*100)/100;
        obj.dieselLiters = Math.round(dist*rate*100)/100;
        obj.dieselPricePerLiter = Math.round(price*100)/100;
        obj.dieselCost = Math.round(obj.dieselLiters*price*100)/100;
        obj.driverAllowance = Math.round(Math.max(0, Number(obj.driverAllowance)||0)*100)/100;
        obj.maintenanceCost = Math.round(Math.max(0, Number(obj.maintenanceCost)||0)*100)/100;
        obj.repairCost = Math.round(Math.max(0, Number(obj.repairCost)||0)*100)/100;
        obj.otherExpense = Math.round(Math.max(0, Number(obj.otherExpense)||0)*100)/100;
        obj.tripBudget = Math.round(Math.max(0, Number(obj.tripBudget)||0)*100)/100;
        obj.saleAmount = Math.round(Math.max(0, Number(obj.saleAmount)||0)*100)/100;
        obj.totalCost = Math.round((obj.dieselCost+obj.driverAllowance+obj.maintenanceCost+obj.repairCost+obj.otherExpense)*100)/100;
        obj.ts = state.modal.id ? ((state.data.trips.find(x=>x.id===state.modal.id)||{}).ts||Date.now()) : Date.now();
        if(!obj.tripNo) obj.tripNo = 'TR-'+new Date(obj.ts).toISOString().slice(2,10).replace(/-/g,'')+'-'+String(state.data.trips.length+1).padStart(3,'0');
        obj.paybillNo = 'PB-'+String(obj.tripNo).replace(/^TR-?/i,'');
      }
      if(kind==='ledger'){
        obj.amount = Math.round(Math.max(0, Number(obj.amount)||0)*100)/100;
        const pts = new Date((obj.date||new Date().toISOString().slice(0,10))+'T12:00:00').getTime();
        obj.ts = isFinite(pts) ? pts : Date.now();
        if(!Array.isArray(state.data.ledger)) state.data.ledger = [];
      }
      if(kind==='containers') obj.number = normCont(obj.number);
      if(state.modal.id){
        const idx = state.data[kind].findIndex(x=>x.id===state.modal.id);
        if(idx>=0) state.data[kind][idx] = Object.assign({}, state.data[kind][idx], obj, {updatedAt:Date.now()});
      } else {
        state.data[kind].push(Object.assign({id:uid(kind[0]),createdAt:Date.now(),updatedAt:Date.now()}, obj));
      }
      state.modal=null; persist(); render(); toast('Saved automatically.');
    };

    const lf = document.getElementById('logo-file');
    if(lf) lf.onchange = (e)=>{
      const f = e.target.files[0]; if(!f) return;
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 220; const sc = Math.min(1, max/Math.max(img.width,img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width*sc); c.height = Math.round(img.height*sc);
          c.getContext('2d').drawImage(img,0,0,c.width,c.height);
          state.branding.logoDataUrl = c.toDataURL('image/png');
          persist(); render(); toast('Logo updated.');
        };
        img.src = r.result;
      };
      r.readAsDataURL(f);
    };

    const bf = document.getElementById('brand-form');
    if(bf) bf.onsubmit = (e)=>{ e.preventDefault(); const fd = new FormData(bf); fd.forEach((v,k)=>{ state.branding[k]=String(v).trim(); }); if(!state.branding.appName) state.branding.appName='Zain Al Nojoom'; persist(); render(); toast('Branding saved.'); };

    const cf = document.getElementById('cred-form');
    if(cf) cf.onsubmit = (e)=>{
      e.preventDefault(); const fd = new FormData(cf); const acc = currentAcc(); if(!acc) return;
      const em = String(fd.get('email')||'').trim().toLowerCase();
      const un = String(fd.get('username')||'').trim();
      acc.email = em; acc.username = un;
      acc.profile.email = em; acc.profile.username = un;
      acc.profile.fullName = String(fd.get('fullName')||'').trim();
      acc.profile.company = String(fd.get('company')||'').trim();
      persist(); render(); toast('Account details updated.');
    };

    const pf = document.getElementById('pw-form');
    if(pf) pf.onsubmit = async (e)=>{
      e.preventDefault(); const fd = new FormData(pf); const acc = currentAcc(); if(!acc) return;
      const cur = String(fd.get('cur')||''), nw = String(fd.get('nw')||''), cf = String(fd.get('cf')||'');
      if(nw !== cf) return toast('New passwords do not match.');
      const {hash: chk} = await hashPw(cur, acc.salt);
      if(chk !== acc.passwordHash) return toast('Current password is incorrect.');
      const {hash,salt} = await hashPw(nw);
      acc.passwordHash = hash; acc.salt = salt;
      persist(); pf.reset(); toast('Password changed successfully.');
    };

    const rj = document.getElementById('restore-json');
    if(rj) rj.onchange = async (e)=>{
      const f = e.target.files[0]; if(!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        const d = parsed.data || parsed;
        ['trucks','drivers','containers','places','trips','ledger'].forEach(k=>{ if(Array.isArray(d[k])) state.data[k]=d[k]; });
        persist(); render(); toast('Backup restored.');
      } catch { toast('Invalid JSON backup file.'); }
    };
  }

  persist();
  render();
})();
</script>
</body>
</html>`;
}

export function downloadStandaloneHtml(
  data: FleetData,
  branding: AppBranding,
  profile: UserProfile | null,
  theme: 'light' | 'dark'
) {
  const html = buildStandaloneHtml(data, branding, profile, theme);
  const slug = slugifyName(branding.appName || 'Zain Al Nojoom');
  triggerDownload(`${slug}-offline.html`, html, 'text/html;charset=utf-8');
}

function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  const match = /^data:image\/png;base64,(.+)$/i.exec(dataUrl || '');
  if (!match) return null;
  try {
    const bin = atob(match[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export interface ElectronStarterOptions {
  githubRepo?: string;
  remoteUrl?: string;
  includeData?: boolean;
}

export function normalizeGithubRepo(input: string): string {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length >= 2) {
    const candidate = `${parts[0]}/${parts[1]}`;
    if (/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(candidate)) {
      return candidate;
    }
  }
  return '';
}

export function downloadElectronStarter(
  branding: AppBranding,
  data?: FleetData,
  profile?: UserProfile | null,
  theme: 'light' | 'dark' = 'light',
  optionsOrRemoteUrl?: string | ElectronStarterOptions
) {
  const opts: ElectronStarterOptions =
    typeof optionsOrRemoteUrl === 'string'
      ? { remoteUrl: optionsOrRemoteUrl, includeData: Boolean(data) }
      : { includeData: Boolean(data), ...(optionsOrRemoteUrl || {}) };

  const slug = slugifyName(branding.appName || 'Zain Al Nojoom');
  const appName = branding.appName || 'Zain Al Nojoom';
  const cleanRemoteUrl =
    opts.remoteUrl && /^https?:\/\//i.test(opts.remoteUrl.trim()) ? opts.remoteUrl.trim() : '';
  const cleanGithubRepo = opts.githubRepo ? normalizeGithubRepo(opts.githubRepo) : '';
  const includeData = opts.includeData !== false && Boolean(data);
  const offlineData: FleetData = includeData && data ? data : EMPTY_FLEET;

  const iconBytes = dataUrlToBytes(branding.logoDataUrl || '');
  const hasBuilderIcon = (() => {
    if (!iconBytes || iconBytes.length < 24) return false;
    const view = new DataView(iconBytes.buffer, iconBytes.byteOffset, iconBytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    return width >= 256 && height >= 256;
  })();

  const buildFiles = ['electron-main.cjs', 'preload.cjs', 'desktop-config.json', 'app.html'];
  if (iconBytes) buildFiles.push('icon.png');

  const packageJson = {
    name: `${slug}-desktop`,
    productName: appName,
    version: '1.0.0',
    description: `${appName} — Standalone Offline & Auto-Updating Desktop Software`,
    main: 'electron-main.cjs',
    scripts: {
      start: 'electron .',
      'build:win': 'electron-builder --win nsis',
      'build:mac': 'electron-builder --mac dmg',
    },
    build: {
      appId: `com.${slug.replace(/-/g, '')}.fleetregister`,
      productName: appName,
      files: buildFiles,
      win: {
        target: 'nsis',
        ...(hasBuilderIcon ? { icon: 'icon.png' } : {}),
      },
      nsis: {
        oneClick: false,
        allowToChangeInstallationDirectory: true,
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
      },
      mac: {
        target: 'dmg',
        ...(hasBuilderIcon ? { icon: 'icon.png' } : {}),
      },
    },
    devDependencies: {
      electron: '^33.0.0',
      'electron-builder': '^25.0.0',
    },
  };

  const desktopConfig = {
    appName,
    githubRepo: cleanGithubRepo,
    updateChannel: 'web-update-latest',
    remoteUrl: cleanRemoteUrl,
  };

  const preloadCjs = `const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zainDesktop', {
  isDesktop: true,
  getInfo: () => ipcRenderer.invoke('zain:get-info'),
  checkForUpdates: () => ipcRenderer.invoke('zain:check-updates'),
  applyUpdate: () => ipcRenderer.invoke('zain:apply-update'),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('zain:update-status', listener);
    return () => ipcRenderer.removeListener('zain:update-status', listener);
  },
});
`;

  const mainCjs = `const { app, BrowserWindow, shell, Menu, ipcMain, session, dialog } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

const APP_NAME = ${JSON.stringify(appName)};
const FALLBACK_HTML_PATH = path.join(__dirname, 'app.html');
const ICON_PATH = path.join(__dirname, 'icon.png');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');
const PREFERRED_PORT = 47831;
const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const INITIAL_UPDATE_CHECK_DELAY_MS = 3000;
const FOCUS_CHECK_THROTTLE_MS = 60 * 1000;
const MAX_REDIRECTS = 6;
const REQUEST_TIMEOUT_MS = 20000;
const DOWNLOAD_TIMEOUT_MS = 120000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

let server = null;
let mainWindow = null;
let localUrlGlobal = '';
let updateTimer = null;
let isApplyingUpdate = false;
let latestRemoteUpdate = null;
let promptedBuildId = '';
let autoApplyAttemptedBuildId = '';
let lastCheckAt = 0;

function getLiveDistDir() {
  return path.join(app.getPath('userData'), 'live-dist');
}

function hasLiveDistBundle() {
  return fs.existsSync(path.join(getLiveDistDir(), 'index.html'));
}

function readJsonFile(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    // ignore malformed JSON
  }
  return fallback;
}

function readConfig() {
  return readJsonFile(path.join(__dirname, 'desktop-config.json'), {});
}

function getCurrentVersionInfo() {
  const live = hasLiveDistBundle();
  const activeMeta = live
    ? readJsonFile(path.join(getLiveDistDir(), 'version.json'), null)
    : null;
  const meta = activeMeta || {};
  const cfg = readConfig();
  return {
    version: typeof meta.version === 'string' ? meta.version : app.getVersion(),
    buildId: typeof meta.buildId === 'string' ? meta.buildId : '',
    shortSha: typeof meta.shortSha === 'string' ? meta.shortSha : '',
    builtAt: typeof meta.builtAt === 'string' ? meta.builtAt : '',
    notes: typeof meta.notes === 'string' ? meta.notes : '',
    githubRepo: typeof cfg.githubRepo === 'string' ? cfg.githubRepo.trim() : '',
    updateChannel:
      typeof cfg.updateChannel === 'string' && cfg.updateChannel.trim()
        ? cfg.updateChannel.trim()
        : 'web-update-latest',
    hasLiveBundle: live,
  };
}

function getFeedUrls() {
  const cfg = readConfig();
  if (typeof cfg.updateFeedUrl === 'string' && /^https:\\/\\//i.test(cfg.updateFeedUrl.trim())) {
    const manifestUrl = cfg.updateFeedUrl.trim();
    const zipUrl = manifestUrl.replace(/[^/]+$/, 'zain-web-update.zip');
    return { manifestUrl, zipUrl };
  }
  const repo = typeof cfg.githubRepo === 'string' ? cfg.githubRepo.trim() : '';
  if (!/^[a-zA-Z0-9._-]+\\/[a-zA-Z0-9._-]+$/.test(repo)) {
    return null;
  }
  const tag =
    typeof cfg.updateChannel === 'string' && /^[a-zA-Z0-9._-]+$/.test(cfg.updateChannel.trim())
      ? cfg.updateChannel.trim()
      : 'web-update-latest';
  return {
    manifestUrl: 'https://github.com/' + repo + '/releases/download/' + tag + '/latest-web-version.json',
    zipUrl: 'https://github.com/' + repo + '/releases/download/' + tag + '/zain-web-update.zip',
  };
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('zain:update-status', payload);
  }
}

function httpsGetJson(rawUrl, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      reject(new Error('Invalid update URL'));
      return;
    }
    if (parsed.protocol !== 'https:') {
      reject(new Error('Only HTTPS update URLs are allowed'));
      return;
    }
    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': 'ZainAlNojoomDesktop/' + app.getVersion(),
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects'));
            return;
          }
          const nextUrl = new URL(res.headers.location, parsed).toString();
          resolve(httpsGetJson(nextUrl, redirectsLeft - 1));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          const err = new Error('HTTP ' + status);
          err.statusCode = status;
          reject(err);
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 512 * 1024) {
            req.destroy(new Error('Update manifest too large'));
          }
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error('Invalid update manifest JSON'));
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Update check timed out'));
    });
    req.on('error', reject);
  });
}

function downloadFile(rawUrl, destPath, onProgress, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      reject(new Error('Invalid download URL'));
      return;
    }
    if (parsed.protocol !== 'https:') {
      reject(new Error('Only HTTPS downloads are allowed'));
      return;
    }
    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': 'ZainAlNojoomDesktop/' + app.getVersion(),
          'Cache-Control': 'no-cache',
        },
        timeout: DOWNLOAD_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects while downloading update'));
            return;
          }
          const nextUrl = new URL(res.headers.location, parsed).toString();
          resolve(downloadFile(nextUrl, destPath, onProgress, redirectsLeft - 1));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error('Download failed (HTTP ' + status + ')'));
          return;
        }
        const total = Number(res.headers['content-length'] || 0);
        let received = 0;
        let lastPct = -1;
        const file = fs.createWriteStream(destPath);
        res.on('data', (chunk) => {
          received += chunk.length;
          if (total > 0 && typeof onProgress === 'function') {
            const pct = Math.min(99, Math.round((received / total) * 100));
            if (pct !== lastPct) {
              lastPct = pct;
              onProgress(pct);
            }
          }
        });
        res.pipe(file);
        file.on('finish', () => {
          file.close(() => resolve());
        });
        file.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Download timed out'));
    });
    req.on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

function escapePowerShellSingleQuoted(value) {
  return String(value).replace(/'/g, "''");
}

function extractZip(zipPath, destDir) {
  return new Promise((resolve, reject) => {
    if (process.platform === 'win32') {
      const psCmd =
        "Expand-Archive -LiteralPath '" +
        escapePowerShellSingleQuoted(zipPath) +
        "' -DestinationPath '" +
        escapePowerShellSingleQuoted(destDir) +
        "' -Force";
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psCmd],
        { windowsHide: true, timeout: 120000 },
        (err) => (err ? reject(err) : resolve())
      );
    } else {
      execFile('unzip', ['-o', '-q', zipPath, '-d', destDir], { timeout: 120000 }, (err) =>
        err ? reject(err) : resolve()
      );
    }
  });
}

function findIndexHtmlRoot(extractDir) {
  if (fs.existsSync(path.join(extractDir, 'index.html'))) {
    return extractDir;
  }
  const entries = fs.readdirSync(extractDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const candidate = path.join(extractDir, entry.name);
      if (fs.existsSync(path.join(candidate, 'index.html'))) {
        return candidate;
      }
    }
  }
  return null;
}

function isUpdateNewer(current, remote) {
  if (!remote || typeof remote !== 'object') return false;
  const remoteBuild = typeof remote.buildId === 'string' ? remote.buildId.trim() : '';
  if (!remoteBuild) return false;
  if (!current.hasLiveBundle) return true;
  if (current.buildId && remoteBuild === current.buildId) return false;
  if (current.builtAt && typeof remote.builtAt === 'string') {
    const curMs = Date.parse(current.builtAt);
    const remMs = Date.parse(remote.builtAt);
    if (!Number.isNaN(curMs) && !Number.isNaN(remMs) && remMs <= curMs) {
      return false;
    }
  }
  return true;
}

async function promptNativeUpdateIfFallback(remote) {
  if (!mainWindow || mainWindow.isDestroyed() || hasLiveDistBundle()) return;
  if (!remote || !remote.buildId || promptedBuildId === remote.buildId) return;
  promptedBuildId = remote.buildId;
  const detailLines = [
    'Version: ' + (remote.version || 'latest') + (remote.shortSha ? ' (' + remote.shortSha + ')' : ''),
    remote.notes ? 'Notes: ' + remote.notes : '',
    'Click "Update now" to download and open the latest version automatically without reinstalling.',
  ].filter(Boolean);
  const res = await dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: APP_NAME + ' — Update Available',
    message: 'A new version of ' + APP_NAME + ' is ready from GitHub.',
    detail: detailLines.join('\\n'),
    buttons: ['Update now', 'Later'],
    defaultId: 0,
    cancelId: 1,
  });
  if (res.response === 0) {
    const applied = await applyUpdateInternal();
    if (!applied.ok && mainWindow && !mainWindow.isDestroyed()) {
      await dialog.showMessageBox(mainWindow, {
        type: 'error',
        title: APP_NAME + ' — Update Failed',
        message: 'Could not download the update right now.',
        detail: applied.message || 'Please check your internet connection and try again.',
      });
    }
  }
}

async function checkForUpdatesInternal(silent = false) {
  if (isApplyingUpdate) {
    return { status: 'downloading', remote: latestRemoteUpdate };
  }
  const feeds = getFeedUrls();
  if (!feeds) {
    return {
      status: 'not-configured',
      message: 'GitHub update repo is not configured in this kit.',
    };
  }
  lastCheckAt = Date.now();
  try {
    const sep = feeds.manifestUrl.includes('?') ? '&' : '?';
    const urlWithBust = feeds.manifestUrl + sep + 't=' + Date.now();
    const remote = await httpsGetJson(urlWithBust);
    const current = getCurrentVersionInfo();
    if (isUpdateNewer(current, remote)) {
      latestRemoteUpdate = {
        version: typeof remote.version === 'string' ? remote.version : current.version,
        buildId: remote.buildId,
        shortSha:
          typeof remote.shortSha === 'string' ? remote.shortSha : String(remote.buildId).slice(0, 7),
        builtAt: typeof remote.builtAt === 'string' ? remote.builtAt : '',
        notes: typeof remote.notes === 'string' ? remote.notes : '',
        zipUrl:
          typeof remote.zipUrl === 'string' && /^https:\\/\\//i.test(remote.zipUrl)
            ? remote.zipUrl
            : feeds.zipUrl,
      };
      sendUpdateStatus({ status: 'available', remote: latestRemoteUpdate });
      // Automatically download, apply, and reload in-window (keeping active login intact).
      if (latestRemoteUpdate.buildId && latestRemoteUpdate.buildId !== autoApplyAttemptedBuildId && !isApplyingUpdate) {
        autoApplyAttemptedBuildId = latestRemoteUpdate.buildId;
        setTimeout(() => {
          if (!isApplyingUpdate && latestRemoteUpdate) {
            void applyUpdateInternal();
          }
        }, 1200);
      }
      return { status: 'available', remote: latestRemoteUpdate };
    }
    latestRemoteUpdate = null;
    if (!silent) {
      sendUpdateStatus({ status: 'up-to-date' });
    }
    return { status: 'up-to-date' };
  } catch (err) {
    const statusCode = err && err.statusCode;
    const message =
      statusCode === 404
        ? 'No web update release found yet (or repository is private).'
        : err instanceof Error
          ? err.message
          : 'Could not check GitHub for updates.';
    if (!silent) {
      sendUpdateStatus({ status: 'error', message });
    }
    return { status: 'error', message };
  }
}

async function clearWebAssetCaches() {
  // Clear ONLY Service Worker registrations, Cache Storage, and HTTP asset cache.
  // Never touches localStorage, sessionStorage, IndexedDB, cookies, or user login/data.
  try {
    await session.defaultSession.clearStorageData({
      storages: ['serviceworkers', 'cachestorage'],
    });
  } catch {
    // ignore
  }
  try {
    await session.defaultSession.clearCache();
  } catch {
    // ignore
  }
}

async function applyUpdateInternal() {
  if (isApplyingUpdate) return { ok: false, message: 'Update is already in progress.' };
  const feeds = getFeedUrls();
  if (!feeds) return { ok: false, message: 'Update feed is not configured.' };

  if (!latestRemoteUpdate) {
    const check = await checkForUpdatesInternal(true);
    if (check.status !== 'available' || !latestRemoteUpdate) {
      return { ok: false, message: check.message || 'Already up to date.' };
    }
  }

  isApplyingUpdate = true;
  const userData = app.getPath('userData');
  const tempZip = path.join(app.getPath('temp'), 'zain-web-update-' + Date.now() + '.zip');
  const stagingDir = path.join(userData, 'live-dist-staging');
  const liveDir = getLiveDistDir();
  const prevDir = path.join(userData, 'live-dist-prev');

  try {
    sendUpdateStatus({ status: 'downloading', progress: 0, remote: latestRemoteUpdate });
    const sep = latestRemoteUpdate.zipUrl.includes('?') ? '&' : '?';
    const zipUrl = latestRemoteUpdate.zipUrl + sep + 't=' + Date.now();
    await downloadFile(zipUrl, tempZip, (pct) => {
      sendUpdateStatus({ status: 'downloading', progress: pct, remote: latestRemoteUpdate });
    });

    sendUpdateStatus({ status: 'applying', progress: 100, remote: latestRemoteUpdate });
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.mkdirSync(stagingDir, { recursive: true });
    await extractZip(tempZip, stagingDir);

    const extractedRoot = findIndexHtmlRoot(stagingDir);
    if (!extractedRoot) {
      throw new Error('Downloaded update archive did not contain index.html');
    }

    const versionFile = path.join(extractedRoot, 'version.json');
    if (!fs.existsSync(versionFile)) {
      fs.writeFileSync(versionFile, JSON.stringify(latestRemoteUpdate, null, 2), 'utf8');
    }

    fs.rmSync(prevDir, { recursive: true, force: true });
    if (fs.existsSync(liveDir)) {
      fs.renameSync(liveDir, prevDir);
    }
    try {
      fs.renameSync(extractedRoot, liveDir);
    } catch (swapErr) {
      if (fs.existsSync(prevDir) && !fs.existsSync(liveDir)) {
        fs.renameSync(prevDir, liveDir);
      }
      throw swapErr;
    }
    fs.rmSync(prevDir, { recursive: true, force: true });
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.rmSync(tempZip, { force: true });

    latestRemoteUpdate = null;

    await clearWebAssetCaches();

    isApplyingUpdate = false;
    if (mainWindow && !mainWindow.isDestroyed() && localUrlGlobal) {
      const currentUrl = mainWindow.webContents.getURL() || '';
      mainWindow.webContents.once('did-finish-load', () => {
        sendUpdateStatus({ status: 'up-to-date' });
      });
      if (currentUrl.startsWith(localUrlGlobal)) {
        mainWindow.webContents.reloadIgnoringCache();
      } else {
        await mainWindow.loadURL(localUrlGlobal, {
          extraHeaders: 'pragma: no-cache\\nCache-Control: no-cache, no-store, must-revalidate\\n',
        });
      }
    }
    return { ok: true };
  } catch (err) {
    isApplyingUpdate = false;
    fs.rmSync(tempZip, { force: true });
    fs.rmSync(stagingDir, { recursive: true, force: true });
    const message = err instanceof Error ? err.message : 'Failed to apply update.';
    sendUpdateStatus({ status: 'error', message });
    return { ok: false, message };
  }
}

function createStaticServer() {
  const handler = (req, res) => {
    if (!hasLiveDistBundle()) {
      if (fs.existsSync(FALLBACK_HTML_PATH)) {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        });
        fs.createReadStream(FALLBACK_HTML_PATH).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Offline fallback app.html not found.');
      }
      return;
    }

    const safeRoot = path.resolve(getLiveDistDir());
    const rawUrl = (req.url || '/').split('?')[0].split('#')[0];
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(rawUrl);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }

    const relPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\\/+/, '');
    let filePath = path.resolve(safeRoot, relPath);

    if (filePath !== safeRoot && !filePath.startsWith(safeRoot + path.sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        if (!path.extname(relPath)) {
          filePath = path.join(safeRoot, 'index.html');
        } else {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
      }

      const ext = path.extname(filePath).toLowerCase();
      const baseName = path.basename(filePath).toLowerCase();
      const normalizedRel = path.relative(safeRoot, filePath).replace(/\\\\/g, '/').toLowerCase();
      const isHashedAsset = normalizedRel.startsWith('assets/');
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const noCache =
        !isHashedAsset ||
        ext === '.html' ||
        ext === '.webmanifest' ||
        baseName === 'version.json' ||
        baseName === 'sw.js' ||
        baseName === 'registersw.js' ||
        baseName.startsWith('workbox-');
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': noCache
          ? 'no-cache, no-store, must-revalidate'
          : 'public, max-age=31536000, immutable',
      });
      fs.createReadStream(filePath).pipe(res);
    });
  };

  return new Promise((resolve, reject) => {
    const srv = http.createServer(handler);
    srv.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        const fallback = http.createServer(handler);
        fallback.listen(0, '127.0.0.1', () => {
          server = fallback;
          const addr = fallback.address();
          resolve('http://127.0.0.1:' + addr.port);
        });
        fallback.on('error', reject);
      } else {
        reject(err);
      }
    });
    srv.listen(PREFERRED_PORT, '127.0.0.1', () => {
      server = srv;
      const addr = srv.address();
      resolve('http://127.0.0.1:' + addr.port);
    });
  });
}

function registerIpcHandlers() {
  ipcMain.handle('zain:get-info', () => ({
    ...getCurrentVersionInfo(),
    updateAvailable: Boolean(latestRemoteUpdate),
    remoteUpdate: latestRemoteUpdate,
  }));

  ipcMain.handle('zain:check-updates', () => checkForUpdatesInternal(false));
  ipcMain.handle('zain:apply-update', () => applyUpdateInternal());
}

async function createWindow() {
  const localUrl = await createStaticServer();
  localUrlGlobal = localUrl;
  const cfg = readConfig();
  const remoteUrl =
    typeof cfg.remoteUrl === 'string' && /^https?:\\/\\//i.test(cfg.remoteUrl.trim())
      ? cfg.remoteUrl.trim()
      : '';

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    backgroundColor: '#143042',
    autoHideMenuBar: true,
    webPreferences: {
      preload: fs.existsSync(PRELOAD_PATH) ? PRELOAD_PATH : undefined,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\\/\\//i.test(url) && !url.startsWith(localUrl) && (!remoteUrl || !url.startsWith(remoteUrl))) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  if (remoteUrl && !getFeedUrls()) {
    let fellBack = false;
    mainWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedURL) => {
      if (fellBack || !validatedURL || !validatedURL.startsWith('http')) return;
      if (errorCode === -3) return;
      fellBack = true;
      void mainWindow.loadURL(localUrl);
    });
    mainWindow.loadURL(remoteUrl).catch(() => {
      if (!fellBack) {
        fellBack = true;
        void mainWindow.loadURL(localUrl);
      }
    });
  } else {
    await clearWebAssetCaches();
    await mainWindow.loadURL(localUrl);
  }

  if (getFeedUrls()) {
    setTimeout(() => {
      void checkForUpdatesInternal(true);
    }, INITIAL_UPDATE_CHECK_DELAY_MS);
    if (updateTimer) clearInterval(updateTimer);
    updateTimer = setInterval(() => {
      void checkForUpdatesInternal(true);
    }, UPDATE_CHECK_INTERVAL_MS);
    mainWindow.on('focus', () => {
      if (Date.now() - lastCheckAt >= FOCUS_CHECK_THROTTLE_MS) {
        void checkForUpdatesInternal(true);
      }
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (updateTimer) {
    clearInterval(updateTimer);
    updateTimer = null;
  }
  if (server) {
    try {
      server.close();
    } catch {
      // ignore
    }
    server = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
`;

  const buildWinBat = `@echo off
setlocal
title Build ${appName} Windows Installer
echo.
echo ======================================================
echo   ${appName} — Windows PC Installer Builder
echo ======================================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed on this PC.
  echo Please install Node.js LTS from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
echo [1/2] Installing desktop dependencies...
call npm install
if errorlevel 1 (
  echo Dependency installation failed.
  pause
  exit /b 1
)
echo.
echo [2/2] Building Windows Setup (.exe)...
call npm run build:win
if errorlevel 1 (
  echo Build failed. Check the messages above.
  pause
  exit /b 1
)
echo.
echo Done! Your installer (.exe) is inside the "dist" folder.
if exist dist start "" dist
pause
`;

  const runDesktopBat = `@echo off
title ${appName}
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Opening app.html directly...
  start "" "%~dp0app.html"
  exit /b 0
)
if not exist node_modules (
  call npm install
)
call npm start
`;

  const updateGuideBlock = cleanGithubRepo
    ? `This client kit is connected to GitHub repository: ${cleanGithubRepo} (channel: web-update-latest)

Every time you edit ${appName} and publish changes to GitHub:
1. GitHub Actions automatically builds and publishes the new live bundle (~30 seconds).
2. Your client's installed software checks GitHub automatically on startup and every 15 minutes.
3. They see an "Update available" notification inside the software.
4. They click "Update now" — the software updates itself in seconds without reinstalling
   and without losing any of their saved records.

IMPORTANT:
- The GitHub repository (${cleanGithubRepo}) must be set to PUBLIC so client PCs can download
  updates without a GitHub login or token.
- Business data stays private in each client's own Firebase account / PC (never stored in GitHub).
- First launch opens the latest software as soon as the client clicks "Update now" while online.`
    : cleanRemoteUrl
      ? `This kit is configured to load your live app URL (${cleanRemoteUrl}) when online
and automatically fall back to the bundled offline app.html when there is no internet.
When you publish updates, the installed software notifies the user automatically
so they can update without downloading a new ZIP or reinstalling.`
      : `This kit is configured for offline-only mode (app.html).
To enable automatic "Update available" notifications from GitHub for your clients:
1. Open Settings -> Install on PC / Desktop Software in ${appName}.
2. Enter your GitHub repository (owner/repo, e.g. yourname/zain-al-nojoom).
3. Download a fresh PC Desktop Kit (.zip).`;

  const dataModeNote = includeData
    ? 'Offline fallback (app.html): Includes your currently loaded records.'
    : 'Offline fallback (app.html): Clean empty starter (no existing company records included).';

  const guide = `${appName} — Client Windows PC & Mac Desktop Software Kit
==========================================================

Everything inside this folder is pre-configured and ready to hand to your client.

AUTOMATIC UPDATES (NO REINSTALLING NEEDED):
${updateGuideBlock}

DATA PRIVACY:
- ${dataModeNote}
- Closing the software window automatically logs out for security.
- All records save automatically and can be backed up anytime.
- Printing always opens Print Preview first before printing or saving as PDF.

BUILD A STANDALONE WINDOWS INSTALLER (.exe):
1. Extract this entire ZIP into a folder on the PC (e.g. Documents\\${slug}-desktop).
2. Double-click BUILD-WINDOWS.bat (requires Node.js LTS from https://nodejs.org/).
3. When finished, the Setup .exe installer opens inside the "dist" folder.
4. Double-click the Setup .exe to install ${appName} like any regular PC program
   (with Desktop shortcut and Start Menu icon).

RUN AS A DESKTOP WINDOW RIGHT AWAY:
- Double-click RUN-DESKTOP.bat (uses Electron if Node.js is installed, otherwise opens app.html).

MAC INSTALLER (.dmg):
- Open Terminal inside this folder and run:
  npm install
  npm run build:mac

TIP FOR NON-TECHNICAL CLIENTS:
If your client does not want to install Node.js to build the .exe, you can instead send them
the ready-made Setup .exe directly from your GitHub repository's Releases page.
`;

  const files: Array<{ name: string; content: string | Uint8Array }> = [
    { name: 'package.json', content: JSON.stringify(packageJson, null, 2) },
    { name: 'electron-main.cjs', content: mainCjs },
    { name: 'preload.cjs', content: preloadCjs },
    { name: 'desktop-config.json', content: JSON.stringify(desktopConfig, null, 2) },
    { name: 'BUILD-WINDOWS.bat', content: buildWinBat.replace(/\n/g, '\r\n') },
    { name: 'RUN-DESKTOP.bat', content: runDesktopBat.replace(/\n/g, '\r\n') },
    { name: 'DESKTOP-BUILD-GUIDE.txt', content: guide.replace(/\n/g, '\r\n') },
    {
      name: 'app.html',
      content: buildStandaloneHtml(offlineData, branding, includeData ? profile || null : null, theme),
    },
  ];

  if (iconBytes) {
    files.push({ name: 'icon.png', content: iconBytes });
  }

  const zipBlob = buildZipBlob(files);
  triggerDownload(`${slug}-pc-desktop-kit.zip`, zipBlob, 'application/zip');
}
