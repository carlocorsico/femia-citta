/* Visualizzatore delle città di Femia.
   Ogni pagina <Città>.html contiene solo <body data-citta="Città"> e questo script;
   i dati (quartieri, luoghi, descrizioni) stanno in dati/<Città>.json.

   Modalità:
   - lettura (giocatori): pianta, quartieri, luoghi a tendina, descrizione della città;
   - master: si attiva una volta con ?master=1 nell'indirizzo (si disattiva con ?master=0);
     compare il pulsante "✎ Modifica".
   Salvataggio:
   - ogni modifica finisce subito in una bozza nel browser (localStorage);
   - "⬇ Esporta" scarica il file JSON, "⬆ Importa" lo ricarica;
   - "💾 Salva" pubblica sul repo con l'API di GitHub, usando un token che il master
     inserisce da sé in "⚙ GitHub" (resta solo in questo browser).
*/
(function () {
'use strict';

const CONFIG = {
  github: { proprietario: 'carlocorsico', repo: 'femia-citta', ramo: 'main', cartella: 'dati',
            attivo: true }
};

const STEM = document.body.dataset.citta;
const PAR = new URLSearchParams(location.search);
const K_BOZZA = 'femia-citta:bozza:' + STEM, K_MASTER = 'femia-citta:master', K_TOKEN = 'femia-citta:token';
const anteprima = window.top !== window.self; // dentro l'editor dei borghi di Azgaar

// ---- memoria del browser (può mancare: finestra privata, ecc.) ----
const mem = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
if (PAR.get('master') === '1') mem.set(K_MASTER, '1');
if (PAR.get('master') === '0') mem.del(K_MASTER);
const master = mem.get(K_MASTER) === '1';

// ---- stato ----
let D = null;            // dati correnti
let originale = '';      // JSON pubblicato (come caricato)
let modifica = false;    // modalità modifica attiva
let vista = { tipo: null }; // cosa mostra la scheda: {tipo:'citta'} | {tipo:'quartiere', i}
let piazzando = -1;      // indice del luogo da spostare sulla mappa, -1 se nessuno

const $ = (s, r = document) => r.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const serializza = d => JSON.stringify(d, null, 1);
function testo(t) { // paragrafi; **grassetto** e *corsivo*
  return esc(t || '').split(/\n\s*\n|\n/).filter(s => s.trim()).map(p => '<p>' +
    p.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>') + '</p>').join('');
}

// ---- struttura della pagina ----
document.body.insertAdjacentHTML('beforeend', `
<div id="vista"><div id="tela"></div></div>
<div id="barra"></div>
<div id="scheda"><span class="x" id="chiudi" title="Chiudi">×</span><div id="cont"></div></div>
<div id="finestra"><div class="box"></div></div>`);
if (anteprima) document.body.classList.add('anteprima');
const V = $('#vista'), T = $('#tela'), S = $('#scheda'), C = $('#cont');

// ---- caricamento ----
// Il master con il token legge il file direttamente da GitHub: il sito si aggiorna
// circa un minuto dopo ogni salvataggio, e così non rivede per sbaglio la versione vecchia.
function leggiDati() {
  const sito = () => fetch(`dati/${encodeURIComponent(STEM)}.json`, { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
  const tok = master && CONFIG.github.attivo && location.hostname.endsWith('github.io') ? mem.get(K_TOKEN) : null;
  if (!tok) return sito();
  const { proprietario, repo, ramo, cartella } = CONFIG.github;
  return fetch(`https://api.github.com/repos/${proprietario}/${repo}/contents/${cartella}/${encodeURIComponent(STEM)}.json?ref=${ramo}`,
    { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .catch(() => sito());
}
leggiDati()
  .then(t => {
    originale = serializza(JSON.parse(t));
    D = JSON.parse(originale);
    const bozza = master ? mem.get(K_BOZZA) : null;
    if (bozza && bozza !== originale) {
      try { D = JSON.parse(bozza); } catch (e) { mem.del(K_BOZZA); }
    }
    document.title = D.nome + ' — Femia';
    disegnaPianta(); barra(); adatta(); aggiornaStato();
  })
  .catch(e => {
    document.body.insertAdjacentHTML('beforeend', `<div style="color:#f4ecd8;padding:40px;font-size:18px">
      Non riesco a leggere i dati della città (dati/${esc(STEM)}.json): ${esc(e.message)}.<br>
      Se hai aperto il file direttamente dal disco, aprilo invece dal sito o da un server locale.</div>`);
  });

// ---- disegno della pianta ----
function disegnaPianta() {
  const { file, larghezza: W, altezza: H } = D.immagine;
  let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs></defs>`;
  D.quartieri.forEach((q, i) => q.poligoni.forEach(p => {
    svg += `<polygon class="q" data-i="${i}" points="${p.map(c => c.join(',')).join(' ')}"><title>${esc(q.nome)}</title></polygon>`;
  }));
  svg += '<g id="segni"></g></svg>';
  T.innerHTML = `<img class="pianta" src="${esc(file)}" width="${W}" height="${H}" alt="${esc(D.nome)}">` + svg;
  disegnaLuoghi();
}
function disegnaLuoghi() {
  const g = $('#segni'), defs = $('#tela defs');
  defs.innerHTML = ''; let h = '';
  D.luoghi.forEach((l, i) => {
    if (!l.posizione) return;
    const [cx, cy] = l.posizione;
    let dentro = `<text x="${cx}" y="${cy}">${esc(l.icona || '•')}</text>`;
    if (l.immagine) {
      defs.insertAdjacentHTML('beforeend', `<clipPath id="cl${i}"><circle cx="${cx}" cy="${cy}" r="24"/></clipPath>`);
      dentro = `<image href="${esc(l.immagine)}" x="${cx - 24}" y="${cy - 24}" width="48" height="48" clip-path="url(#cl${i})" preserveAspectRatio="xMidYMid slice"/>`;
    }
    h += `<g class="l" data-l="${i}"><title>${esc(l.nome)}</title><circle cx="${cx}" cy="${cy}" r="26"/>${dentro}</g>`;
  });
  g.innerHTML = h;
  evidenzia(); ap();
}
function evidenzia(luogo = -1) {
  document.querySelectorAll('.sel').forEach(e => e.classList.remove('sel'));
  if (vista.tipo === 'quartiere') document.querySelectorAll(`.q[data-i="${vista.i}"]`).forEach(e => e.classList.add('sel'));
  if (luogo >= 0) document.querySelectorAll(`.l[data-l="${luogo}"]`).forEach(e => e.classList.add('sel'));
}

// ---- zoom e spostamento (mouse, rotella, dita) ----
let s = 1, x = 0, y = 0;
function ap() {
  T.style.transform = `translate(${x}px,${y}px) scale(${s})`;
  // i segni dei luoghi restano leggibili anche con la pianta rimpicciolita (almeno ~32 px)
  const k = Math.max(1, (Math.min(innerWidth, innerHeight) > 500 ? 16 : 10) / (26 * s));
  document.querySelectorAll('#segni .l').forEach(g => {
    const c = g.querySelector('circle'), cx = c.getAttribute('cx'), cy = c.getAttribute('cy');
    g.setAttribute('transform', k === 1 ? '' : `translate(${cx} ${cy}) scale(${k}) translate(${-cx} ${-cy})`);
  });
}
function adatta() {
  if (!D) return;
  const W = D.immagine.larghezza, H = D.immagine.altezza;
  s = Math.min(innerWidth / W, innerHeight / H); x = (innerWidth - W * s) / 2; y = (innerHeight - H * s) / 2; ap();
}
addEventListener('resize', adatta);
function zoomA(cx, cy, k) {
  const ns = Math.max(0.05, Math.min(4, s * k));
  x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns; ap();
}
V.addEventListener('wheel', e => { e.preventDefault(); zoomA(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });

const dita = new Map(); let tr = null, pinch = null;
V.addEventListener('pointerdown', e => {
  dita.set(e.pointerId, [e.clientX, e.clientY]);
  if (dita.size === 1) tr = { x0: e.clientX, y0: e.clientY, x, y, mosso: false, bersaglio: e.target };
  if (dita.size === 2) {
    const [a, b] = [...dita.values()];
    pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s }; if (tr) tr.mosso = true;
  }
});
addEventListener('pointermove', e => {
  if (!dita.has(e.pointerId)) return;
  dita.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && dita.size === 2) {
    const [a, b] = [...dita.values()];
    zoomA((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d / s);
    return;
  }
  if (!tr) return;
  const dx = e.clientX - tr.x0, dy = e.clientY - tr.y0;
  if (Math.abs(dx) + Math.abs(dy) > 5) { tr.mosso = true; V.classList.add('trascina'); }
  if (tr.mosso) { x = tr.x + dx; y = tr.y + dy; ap(); }
});
function fine(e) {
  if (!dita.has(e.pointerId)) return;
  dita.delete(e.pointerId);
  if (dita.size < 2) pinch = null;
  if (dita.size === 0 && tr) {
    V.classList.remove('trascina');
    if (!tr.mosso && e.type === 'pointerup') clic(tr.bersaglio, e);
    tr = null;
  }
}
addEventListener('pointerup', fine); addEventListener('pointercancel', fine);

function clic(el, e) {
  if (!D) return;
  if (piazzando >= 0) { // nuovo punto del luogo
    const px = Math.round((e.clientX - x) / s), py = Math.round((e.clientY - y) / s);
    D.luoghi[piazzando].posizione = [px, py];
    const l = piazzando; piazzando = -1; V.classList.remove('piazza');
    cambiato(); disegnaLuoghi(); mostra(vista, l); return;
  }
  const g = el.closest && el.closest('.l');
  if (g) { apriLuogo(+g.dataset.l); return; }
  const q = el.closest && el.closest('.q');
  if (q) { mostra({ tipo: 'quartiere', i: +q.dataset.i }); return; }
  mostra({ tipo: 'citta' }); // clic fuori dai quartieri
}
function apriLuogo(l) {
  const qi = D.quartieri.findIndex(q => q.nome === D.luoghi[l].quartiere);
  mostra(qi >= 0 ? { tipo: 'quartiere', i: qi } : { tipo: 'citta' }, l);
}

// ---- barra in alto ----
function barra() {
  const B = $('#barra');
  let h = `<a href="index.html">← Città</a><button id="b-adatta">⤢ Adatta</button><button id="b-citta">${esc(D.nome)}</button>`;
  if (D.watabou && master) h += `<a href="${esc(D.watabou)}" target="_blank" rel="noopener">✏ Apri in watabou</a>`;
  if (master) h += `<button id="b-mod" class="${modifica ? 'attivo' : ''}">✎ Modifica</button>`;
  if (modifica) h += `<button id="b-salva">💾 Salva</button><button id="b-esporta">⬇ Esporta</button>
    <button id="b-importa">⬆ Importa</button><button id="b-annulla">↺ Annulla</button><button id="b-gh">⚙ GitHub</button>`;
  h += '<span id="stato"></span>';
  B.innerHTML = h;
  $('#b-adatta').onclick = adatta;
  $('#b-citta').onclick = () => mostra({ tipo: 'citta' });
  if (master) $('#b-mod').onclick = () => { modifica = !modifica; piazzando = -1; V.classList.remove('piazza'); barra(); if (vista.tipo) mostra(vista); };
  if (modifica) {
    $('#b-salva').onclick = salva;
    $('#b-esporta').onclick = esporta;
    $('#b-importa').onclick = importa;
    $('#b-annulla').onclick = annulla;
    $('#b-gh').onclick = impostazioniGitHub;
  }
  aggiornaStato();
}
function aggiornaStato(msg) {
  const el = $('#stato'); if (!el) return;
  if (msg) { el.textContent = msg; return; }
  el.textContent = master && D && serializza(D) !== originale ? 'Modifiche non pubblicate (bozza in questo browser)' : '';
}

// ---- scheda laterale ----
$('#chiudi').onclick = () => { S.classList.remove('aperta'); vista = { tipo: null }; evidenzia(); };

function mostra(v, luogoAperto = -1) {
  const aperti = new Set([...C.querySelectorAll('details.luogo[open]')].map(d => +d.dataset.l));
  const stessa = v.tipo === vista.tipo && v.i === vista.i;
  vista = v;
  if (luogoAperto >= 0) aperti.add(luogoAperto);
  if (!stessa && luogoAperto < 0) aperti.clear();
  C.innerHTML = v.tipo === 'citta' ? schedaCitta() : schedaQuartiere(v.i);
  C.querySelectorAll('details.luogo').forEach(d => { if (aperti.has(+d.dataset.l)) d.open = true; });
  collega();
  S.classList.add('aperta');
  evidenzia(luogoAperto);
  if (luogoAperto >= 0) {
    const d = C.querySelector(`details.luogo[data-l="${luogoAperto}"]`);
    if (d) { d.classList.add('evid'); d.scrollIntoView({ block: 'nearest' }); setTimeout(() => d.classList.remove('evid'), 1500); }
  } else if (!stessa) S.scrollTop = 0;
}

function rigaLuogo(l, i) {
  const ico = l.immagine ? `<img src="${esc(l.immagine)}" alt="">` : esc(l.icona || '•');
  let corpo;
  if (!modifica) corpo = testo(l.descrizione) || '<p class="vuoto">Nessuna descrizione.</p>';
  else corpo = `
    <div class="etichetta">Icona e nome</div>
    <div class="riga"><input class="campo icona" data-l="${i}" data-k="icona" value="${esc(l.icona)}" title="Un'emoji">
      <input class="campo" data-l="${i}" data-k="nome" value="${esc(l.nome)}"></div>
    <div class="etichetta">Immagine (facoltativa: percorso come img/luoghi/nome.webp o indirizzo web)</div>
    <input class="campo" data-l="${i}" data-k="immagine" value="${esc(l.immagine)}">
    <div class="etichetta">Descrizione</div>
    <textarea class="campo" data-l="${i}" data-k="descrizione">${esc(l.descrizione)}</textarea>
    <div class="etichetta">Quartiere</div>
    <select class="campo" data-l="${i}" data-k="quartiere"><option value="">(nessuno)</option>${
      D.quartieri.map(q => `<option${q.nome === l.quartiere ? ' selected' : ''}>${esc(q.nome)}</option>`).join('')}</select>
    <div class="riga"><button class="btn piccolo" data-azione="sposta" data-l="${i}">📍 ${l.posizione ? 'Sposta' : 'Metti'} sulla mappa</button>
      <button class="btn piccolo rosso" data-azione="elimina" data-l="${i}">🗑 Elimina luogo</button></div>`;
  return `<details class="luogo" data-l="${i}"><summary><span class="ico">${ico}</span>
    <span class="nome">${esc(l.nome)}</span><span class="freccia">▶</span></summary><div class="corpo">${corpo}</div></details>`;
}

function schedaQuartiere(i) {
  const q = D.quartieri[i];
  const L = D.luoghi.map((l, k) => [l, k]).filter(([l]) => l.quartiere === q.nome);
  let h = '';
  if (!modifica) {
    h += `<h2>${esc(q.nome)}</h2><p class="sotto">Quartiere di ${esc(D.nome)}</p>`;
    h += testo(q.descrizione) || '<p class="vuoto">Nessuna descrizione.</p>';
    if (L.length) h += '<h3>Luoghi</h3>' + L.map(([l, k]) => rigaLuogo(l, k)).join('');
  } else {
    h += `<div class="etichetta">Nome del quartiere</div><input class="campo titolo" data-q="${i}" data-k="nome" value="${esc(q.nome)}">
      <div class="etichetta">Descrizione (riga vuota = nuovo paragrafo; **grassetto**, *corsivo*)</div>
      <textarea class="campo" data-q="${i}" data-k="descrizione" style="min-height:14em">${esc(q.descrizione)}</textarea>
      <h3>Luoghi</h3>${L.map(([l, k]) => rigaLuogo(l, k)).join('')}
      <button class="btn" data-azione="nuovo" data-q="${i}">＋ Aggiungi luogo</button>`;
  }
  return h;
}

function schedaCitta() {
  const nomi = new Set(D.quartieri.map(q => q.nome));
  const altri = D.luoghi.map((l, k) => [l, k]).filter(([l]) => !nomi.has(l.quartiere));
  let h = '';
  if (!modifica) {
    h += `<h2>${esc(D.nome)}</h2>${D.abitanti ? `<p class="sotto">${esc(D.abitanti)}</p>` : ''}`;
    h += testo(D.descrizione) || '<p class="vuoto">Nessuna descrizione generale.</p>';
  } else {
    h += `<h2>${esc(D.nome)}</h2>
      <div class="etichetta">Abitanti</div><input class="campo" data-c="abitanti" value="${esc(D.abitanti)}">
      <div class="etichetta">Descrizione generale della città</div>
      <textarea class="campo" data-c="descrizione" style="min-height:16em">${esc(D.descrizione)}</textarea>`;
  }
  h += '<h3>Quartieri</h3><ul class="elenco">' + D.quartieri.map((q, i) =>
    `<li><a href="#" class="vai" data-i="${i}">${esc(q.nome)}</a></li>`).join('') + '</ul>';
  if (altri.length || modifica) h += '<h3>Altri luoghi</h3>' + altri.map(([l, k]) => rigaLuogo(l, k)).join('');
  if (modifica) h += `<button class="btn" data-azione="nuovo" data-q="-1">＋ Aggiungi luogo</button>`;
  return h;
}

// ---- collegamento dei campi della scheda ----
function collega() {
  C.querySelectorAll('a.vai').forEach(a => a.onclick = e => { e.preventDefault(); mostra({ tipo: 'quartiere', i: +a.dataset.i }); });
  C.querySelectorAll('details.luogo').forEach(d => d.addEventListener('toggle', () => { if (d.open) evidenzia(+d.dataset.l); }));
  if (!modifica) return;
  C.querySelectorAll('[data-k],[data-c]').forEach(el => {
    const ev = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(ev, () => campo(el));
  });
  C.querySelectorAll('[data-azione]').forEach(b => b.onclick = e => { e.preventDefault(); azione(b.dataset.azione, b.dataset); });
  // nelle tendine in modifica, lo spazio e i tasti non devono chiudere il summary
  C.querySelectorAll('details.luogo .corpo').forEach(c => c.addEventListener('keydown', e => e.stopPropagation()));
}

function campo(el) {
  const v = el.value;
  if (el.dataset.c) { D[el.dataset.c] = v; }
  else if (el.dataset.q !== undefined && el.dataset.k) {
    const q = D.quartieri[+el.dataset.q];
    if (el.dataset.k === 'nome') { // i luoghi seguono il quartiere rinominato
      D.luoghi.forEach(l => { if (l.quartiere === q.nome) l.quartiere = v; });
      document.querySelectorAll(`.q[data-i="${el.dataset.q}"] title`).forEach(t => t.textContent = v);
    }
    q[el.dataset.k] = v;
  } else if (el.dataset.l !== undefined) {
    const i = +el.dataset.l, l = D.luoghi[i], k = el.dataset.k;
    l[k] = v;
    const sum = el.closest('details').querySelector('summary');
    if (k === 'nome') sum.querySelector('.nome').textContent = v;
    if (k === 'icona' || k === 'immagine') {
      sum.querySelector('.ico').innerHTML = l.immagine ? `<img src="${esc(l.immagine)}" alt="">` : esc(l.icona || '•');
      disegnaLuoghi();
    }
    if (k === 'quartiere') { cambiato(); mostra(vista, i); return; }
  }
  cambiato();
}

function azione(tipo, ds) {
  if (tipo === 'nuovo') {
    const qi = +ds.q, q = D.quartieri[qi];
    let pos = null;
    if (q && q.poligoni.length) { // centro del poligono più grande, come punto di partenza
      const p = q.poligoni[0]; pos = [Math.round(p.reduce((a, c) => a + c[0], 0) / p.length), Math.round(p.reduce((a, c) => a + c[1], 0) / p.length)];
    }
    D.luoghi.push({ nome: 'Nuovo luogo', icona: '📍', immagine: '', quartiere: q ? q.nome : '', descrizione: '', posizione: pos });
    cambiato(); disegnaLuoghi(); mostra(vista, D.luoghi.length - 1);
  } else if (tipo === 'elimina') {
    const i = +ds.l;
    if (!confirm(`Eliminare il luogo "${D.luoghi[i].nome}"?`)) return;
    D.luoghi.splice(i, 1); cambiato(); disegnaLuoghi(); mostra(vista);
  } else if (tipo === 'sposta') {
    piazzando = +ds.l; V.classList.add('piazza');
    aggiornaStato('Clicca sulla mappa dove mettere "' + D.luoghi[piazzando].nome + '" (Esc per annullare)');
  }
}
addEventListener('keydown', e => { if (e.key === 'Escape' && piazzando >= 0) { piazzando = -1; V.classList.remove('piazza'); aggiornaStato(); } });

function cambiato() {
  const t = serializza(D);
  if (t === originale) mem.del(K_BOZZA); else mem.set(K_BOZZA, t);
  aggiornaStato();
}

// ---- salvataggio ----
function finestra(html) {
  const F = $('#finestra'); F.querySelector('.box').innerHTML = html; F.classList.add('aperta');
  F.querySelectorAll('[data-chiudi]').forEach(b => b.onclick = () => F.classList.remove('aperta'));
  return F;
}
async function salva() {
  if (serializza(D) === originale) { aggiornaStato('Nessuna modifica da salvare'); return; }
  const tok = mem.get(K_TOKEN);
  if (!CONFIG.github.attivo || !tok) {
    finestra(`<h2>Bozza salvata in questo browser</h2>
      <p>Le modifiche sono al sicuro in questo browser, ma <b>non sono ancora pubblicate</b>: i giocatori non le vedono.</p>
      <p>${CONFIG.github.attivo
        ? 'Per pubblicarle direttamente, inserisci il tuo token in <b>⚙ GitHub</b> e premi di nuovo <b>💾 Salva</b>.'
        : 'Nel prototipo la pubblicazione su GitHub è spenta.'}
      In alternativa usa <b>⬇ Esporta</b> e metti il file <code>${esc(STEM)}.json</code> nella cartella <code>dati</code> del repo.</p>
      <button class="btn" data-chiudi>Chiudi</button>`);
    return;
  }
  aggiornaStato('Salvataggio su GitHub…');
  try {
    await salvaGitHub(tok);
    originale = serializza(D); mem.del(K_BOZZA);
    const ora = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    aggiornaStato(`Pubblicato alle ${ora}: online per tutti tra circa un minuto`);
  } catch (e) {
    aggiornaStato();
    finestra(`<h2>Salvataggio non riuscito</h2><p>${esc(e.message)}</p>
      <p>Le modifiche restano nella bozza di questo browser: puoi riprovare o usare ⬇ Esporta.</p>
      <button class="btn" data-chiudi>Chiudi</button>`);
  }
}
function b64(str) {
  const b = new TextEncoder().encode(str); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
const deb64 = c => new TextDecoder().decode(Uint8Array.from(atob(c.replace(/\s/g, '')), ch => ch.charCodeAt(0)));
async function salvaGitHub(tok) {
  const { proprietario, repo, ramo, cartella } = CONFIG.github;
  const url = `https://api.github.com/repos/${proprietario}/${repo}/contents/${cartella}/${encodeURIComponent(STEM)}.json`;
  const h = { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const r = await fetch(`${url}?ref=${ramo}`, { headers: h, cache: 'no-store' });
  if (r.status === 401) throw new Error('Il token non è valido o è scaduto.');
  if (!r.ok && r.status !== 404) throw new Error('GitHub ha risposto ' + r.status + ' leggendo il file.');
  const cur = r.ok ? await r.json() : null;
  if (cur) { // qualcuno ha cambiato il file dopo che l'hai aperto?
    let remoto = ''; try { remoto = serializza(JSON.parse(deb64(cur.content))); } catch (e) {}
    if (remoto && remoto !== originale &&
        !confirm('Il file su GitHub è cambiato dopo che hai aperto la pagina (forse da un altro computer).\nSovrascriverlo con la tua versione?'))
      throw new Error('Salvataggio annullato: ricarica la pagina per vedere la versione aggiornata (la tua bozza resta qui).');
  }
  const body = { message: `${D.nome}: descrizioni modificate dal visualizzatore`, content: b64(serializza(D) + '\n'), branch: ramo };
  if (cur) body.sha = cur.sha;
  const p = await fetch(url, { method: 'PUT', headers: h, body: JSON.stringify(body) });
  if (p.status === 403 || p.status === 404) throw new Error('Il token non ha il permesso di scrivere nel repo femia-citta (serve "Contents: Read and write").');
  if (p.status === 409) throw new Error('Conflitto con un salvataggio appena fatto: ricarica la pagina e riprova.');
  if (!p.ok) throw new Error('GitHub ha risposto ' + p.status + ' salvando il file.');
}
function impostazioniGitHub() {
  const c = CONFIG.github, ha = !!mem.get(K_TOKEN);
  const F = finestra(`<h2>Pubblicazione su GitHub</h2>
    ${c.attivo ? '' : '<p class="avviso">Nel prototipo la pubblicazione è spenta: il token viene solo ricordato.</p>'}
    <p>Per salvare direttamente sul sito serve un <b>token</b> di GitHub, che crei tu e incolli qui.
    Resta solo in questo browser e serve solo a scrivere nel repo <code>${esc(c.proprietario)}/${esc(c.repo)}</code>.</p>
    <p>Come crearlo: su GitHub → Settings → Developer settings → <i>Fine-grained tokens</i> → Generate new token;
    <i>Repository access</i>: solo <code>${esc(c.repo)}</code>; <i>Permissions → Contents</i>: Read and write; scadenza a piacere.</p>
    <p>Stato: ${ha ? '<b>token presente</b>' : 'nessun token'}</p>
    <input class="campo" type="password" id="gh-token" placeholder="Incolla qui il token" autocomplete="off">
    <div class="riga"><button class="btn" id="gh-ok">Ricorda il token</button>
    <button class="btn rosso" id="gh-via">Dimentica il token</button><button class="btn" data-chiudi>Chiudi</button></div>`);
  F.querySelector('#gh-ok').onclick = () => { const v = F.querySelector('#gh-token').value.trim(); if (v) mem.set(K_TOKEN, v); F.classList.remove('aperta'); };
  F.querySelector('#gh-via').onclick = () => { mem.del(K_TOKEN); F.classList.remove('aperta'); };
}
function esporta() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([serializza(D) + '\n'], { type: 'application/json' }));
  a.download = STEM + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importa() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => {
    const f = inp.files[0]; if (!f) return;
    f.text().then(t => {
      const n = JSON.parse(t);
      if (!Array.isArray(n.quartieri) || !Array.isArray(n.luoghi)) throw new Error('non sembra il file di una città');
      if (n.nome !== D.nome && !confirm(`Il file è della città "${n.nome}", non di ${D.nome}. Caricarlo lo stesso?`)) return;
      D = n; cambiato(); disegnaPianta(); if (vista.tipo) mostra(vista);
    }).catch(e => alert('File non valido: ' + e.message));
  };
  inp.click();
}
function annulla() {
  if (serializza(D) === originale) return;
  if (!confirm('Buttare via tutte le modifiche non pubblicate e tornare alla versione del sito?')) return;
  D = JSON.parse(originale); mem.del(K_BOZZA); disegnaPianta(); if (vista.tipo) mostra(vista); aggiornaStato();
}
})();
