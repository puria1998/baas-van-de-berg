/* Baas van de Berg: het scherm. Tekent de spelstand en stuurt keuzes naar de bank (net.js). */
(function () {
'use strict';
const { VELD, GROEP, PION, KAART, OPDRACHT, VRAAG, STEM } = INHOUD, R = REGELS, B = BORD, N = NET;
const app = document.getElementById('app'), blad = document.getElementById('blad');
const $ = (s, r = app) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TV = new URLSearchParams(location.search).has('tv');
const BASIS = location.origin + location.pathname.replace(/index\.html$/, '');
const nu = () => Date.now(), nf = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });
const f = n => nf.format(n), geld = n => `<span class="geld">${B.VLOK}${f(n)}</span>`;
const get = (st, k) => { try { return st.getItem(k); } catch (e) { return null; } }, set = (st, k, v) => { try { v == null ? st.removeItem(k) : st.setItem(k, v); } catch (e) {} };
document.body.classList.toggle('tv', TV);

/* ---------- wie ben ik: elk tabblad is een eigen speler, en na verversen blijf je dezelfde ---------- */
const pid = (() => {
  if (TV) return get(sessionStorage, 'bvdb-tv') || (set(sessionStorage, 'bvdb-tv', 'tv' + N.rid()), get(sessionStorage, 'bvdb-tv') || 'tv' + N.rid());
  let p = get(sessionStorage, 'bvdb-pid');
  if (!p) { p = get(localStorage, 'bvdb-pid'); if (!p || nu() - (+get(localStorage, 'bvdb-leeft-' + p) || 0) < 9000) p = 'p' + N.rid(); }
  set(sessionStorage, 'bvdb-pid', p); set(localStorage, 'bvdb-pid', p); return p;
})();
if (!TV) { const l = () => set(localStorage, 'bvdb-leeft-' + pid, nu()); l(); setInterval(l, 4000); }
N.ik = pid; N.tv = TV;
let naam = get(localStorage, 'bvdb-naam') || '', code = null, S = null, vorig = null, eind = 0, D = 0, zoekt = 0, net = false;
let teamKeus = null, keus = {}, bezig = null, pos = {}, loopId = 0, klaarLoop = 0, geluid = TV ? get(localStorage, 'bvdb-geluid-tv') !== '0' : get(localStorage, 'bvdb-geluid') === '1', slot = null, hintCode = null, gevraagd = false, weerTot = 0;
const ik = () => (S && S.sp[pid]) || null, mijn = () => { const p = ik(); return p && p.t != null ? p.t : null; };
const baas = () => !!S && !TV && R.leider(S) === pid, spelleider = () => { const o = S.sp[R.leider(S)]; return o ? esc(o.n) : 'De spelleider'; };
const wie = t => esc(R.naam(S, t));
const namen = t => (R.leden(S, t).length > 1 ? R.leden(S, t).map(([, p]) => esc(p.n)) : []); // wie zitten erin; leeg als het team naar één speler heet
const simpel = () => !S || S.cfg.simpel; // de korte regels; ook de uitleg op het beginscherm gaat daarover
const solo = t => R.leden(S, t).length === 1, ww = (t, een, meer) => (solo(t) ? een : meer);
const en = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' en ' + l[l.length - 1]);
/* Opnieuw tekenen zonder dat toetsenbord en schermlezer hun plek kwijtraken. */
const adres = e => (!e || e === document.body ? null : e.id ? '#' + e.id : e.classList.contains('veld') ? `.veld[data-i="${e.dataset.i}"]` : e.dataset && e.dataset.a ? `[data-a="${e.dataset.a}"]` + ['t', 'z', 'v', 'm', 'i'].filter(k => e.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(e.dataset[k])}"]`).join('') : null);
function zet(el, h) { const w = el.contains(document.activeElement) ? adres(document.activeElement) : null; el.innerHTML = h; if (w) { const e = el.querySelector(w); if (e && !e.disabled) e.focus({ preventScroll: true }); } }
let gezegd = ''; const zeg = m => { if (m && m !== gezegd) { gezegd = m; document.getElementById('live').textContent = m; } }; // voor de schermlezer

/* ---------- melding, geluid, trillen ---------- */
let tt = 0; const toast = m => { const e = document.getElementById('toast'); e.textContent = m; e.className = ''; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 3600); };
let ac = null; const audio = () => { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} if (ac && ac.state !== 'running') Promise.resolve(ac.resume()).catch(() => {}); };
document.addEventListener('pointerdown', () => { if (geluid) audio(); }, { passive: true });
document.addEventListener('click', () => { if (geluid) audio(); if (code) wakkerBlijven(); });
function toon(fr, t0, dur, v = .12, type = 'triangle', naar) { if (!geluid || !ac || ac.state !== 'running') return; const t = ac.currentTime + t0, o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(fr, t); if (naar) o.frequency.exponentialRampToValueAtTime(naar, t + dur); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + dur); }
const SND = { stap: (k = 1) => toon(440 + k * 40, 0, .07, .09), kassa: () => { toon(880, 0, .12); toon(1320, .1, .25); }, huur: () => toon(300, 0, .4, .14, 'sawtooth', 120), kaart: () => { toon(660, 0, .1); toon(990, .1, .1); toon(1320, .2, .25); }, val: () => toon(900, 0, .9, .16, 'sine', 90), beurt: () => { toon(784, 0, .15); toon(1046, .14, .3); }, moment: () => [523, 659, 784, 1046].forEach((x, i) => toon(x, i * .11, .28, .14)), win: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((x, i) => toon(x, i * .14, .4, .16)) };
const tril = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
async function wakkerBlijven() { try { if (!slot && navigator.wakeLock) { slot = await navigator.wakeLock.request('screen'); slot.addEventListener('release', () => { slot = null; }); } } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && code) { wakkerBlijven(); hoi(); } });

/* Elk nieuw bericht tekent knoppen opnieuw. Gebeurt dat net terwijl je vinger erop ligt, dan raakt je tik kwijt, en met een volle zaal gebeurt dat vaak. Dan tikken we alsnog op dezelfde knop. */
let raak = null, dubbel = null; const stap = () => (S && S.x ? S.x.id : 0);
document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-a]'); raak = b ? { b, sel: adres(b), x: stap(), px: e.clientX, py: e.clientY } : null; }, true);
document.addEventListener('pointerup', e => {
  const r = raak; raak = null; if (!r || r.b.isConnected || r.x !== stap() || Math.hypot(e.clientX - r.px, e.clientY - r.py) > 12) return;
  const n = document.querySelector(r.sel); if (n && !n.disabled) { n.click(); dubbel = { sel: r.sel, t: nu() }; }
}, true);
document.addEventListener('click', e => { const b = e.isTrusted && dubbel && nu() - dubbel.t < 500 && e.target.closest('[data-a]'); if (b && adres(b) === dubbel.sel) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

/* ---------- naar de bank ---------- */
const hoi = extra => { if (code) N.lokaal(TV ? { a: 'hi', tv: 1 } : { a: 'hi', n: naam, ...(nu() < weerTot ? { weer: 1 } : {}), ...extra }); };
N.hoi = hoi; setInterval(() => { if (S || zoekt) hoi(); }, 6000);
/* Versturen tot het aankomt: zolang dezelfde stap openstaat en het nog niet verwerkt is, nog een keer. Een nieuwe keuze vervangt de vorige; ook een wijziging gaat minstens twee keer. */
let stuurNr = 0;
function stuur(c, klaar) {
  const nr = ++stuurNr;
  const x = S.x.id, o = { ...c, x }; let n = 0; if (!N.aan() && !N.bank) toast('Even geen internet. Je keuze wordt verstuurd zodra het kan.');
  const g = () => { if (nr !== stuurNr || !S || !S.x || S.x.id !== x || (n > 1 && klaar && klaar()) || n > 7) return; if (N.aan() || N.bank) { n++; N.lokaal(o); } setTimeout(g, 1800); }; g();
}
const actie = c => { if (bezig === S.x.id) return; bezig = S.x.id; stuur(c); paneel(true); setTimeout(() => { if (S && S.x && bezig === S.x.id) { bezig = null; paneel(true); stenen(S.dl); } }, 5000); };
const GEDAAN = { pauze: () => S.pz, verder: () => !S.pz, start: () => S.f !== 'lobby', stop: () => S.f === 'einde', opnieuw: () => S.f === 'lobby' };
let beheerNr = 0; // een nieuwe opdracht van de spelleider vervangt de vorige, anders blijven Pauze en Ga verder elkaar terugzetten
function beheer(d, extra) { const nr = ++beheerNr; let n = 0; const g = () => { if (nr !== beheerNr || !S || (n && (!GEDAAN[d] || GEDAAN[d]())) || n > 9) return; n++; N.lokaal({ a: 'baas', d, ...extra }); setTimeout(g, 2000); }; g(); }

/* ---------- begin ---------- */
const qr = url => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ scalable: true, margin: 0 }); };
const link = () => BASIS + '#' + code;
const panorama = '<svg class="panorama" viewBox="-90 0 860 700" preserveAspectRatio="xMidYMin slice" aria-hidden="true">' + B.berg() + '</svg>';
function begin(m, oud) {
  sluit(); S = null; gevraagd = false; code = null; vorig = null; zoekt = 0; history.replaceState(null, '', location.pathname + location.search + (hintCode ? '#' + hintCode : ''));
  const h = hintCode;
  app.innerHTML = `<main class="begin"><div class="held">${panorama}<h1><span>Baas</span><span>van de</span><span>Berg</span></h1></div><div class="in">
    <p class="fout" role="alert" ${m ? '' : 'hidden'}>${esc(m || '')}</p>
    ${TV ? `<h2>Groot scherm</h2><p>Vul de kamercode in. Dan verschijnt hier het bord voor iedereen.</p><div class="rijtje"><input id="kc" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="Kamercode" aria-label="Kamercode" value="${esc(h || oud || '')}"><button class="sign" data-a="mee">Toon bord</button></div>${tvKnoppen()}`
    : `<p>${h ? `Je bent uitgenodigd voor kamer <b>${esc(h)}</b>. Vul je naam in en doe mee.` : 'Verover pistes, int huur en word het rijkste team van de berg. Iedereen speelt op zijn eigen telefoon.'}</p>
    <input id="nm" maxlength="14" autocomplete="given-name" placeholder="Je naam" aria-label="Je naam" value="${esc(naam)}">
    ${h ? `<button class="sign" data-a="mee">Doe mee met ${esc(h)}</button><div class="of"><button class="link" data-a="anders">Andere code of nieuw spel</button></div>`
    : `<div class="rijtje"><input id="kc" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="Kamercode" aria-label="Kamercode" value="${esc(oud || '')}"><button class="sign" data-a="mee">Doe mee</button></div><button class="sec" data-a="nieuw">Nieuw spel</button><div class="of"><button class="link" data-a="uitleg">Zo werkt het</button><button class="link" data-a="tv">Groot scherm voor tv of laptop</button></div>`}`}</div></main>`;
  if (m) $('.fout').scrollIntoView({ block: 'center' });
}
const leesNaam = () => { const i = document.getElementById('nm'); if (!i) return true; naam = i.value.replace(/\s+/g, ' ').trim().slice(0, 14); if (!naam) { i.focus(); toast('Vul eerst je naam in'); return false; } set(localStorage, 'bvdb-naam', naam); return true; };
async function nieuwSpel() {
  if (!leesNaam()) return; if (!await verbonden()) return;
  const L = 'ABCDEFGHJKLMNPRSTUVWXZ'; let c; for (let i = 0; i < 5; i++) { c = Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join(''); if (await N.vrij(c)) break; }
  const s = R.nieuw(c); s.baas = pid; R.erbij(s, pid, naam, null); binnen(c); N.maak(c, s);
}
const GEENNET = TV ? 'Geen verbinding. Probeer de hotspot van een telefoon.' : 'Geen verbinding. Zet wifi uit en probeer 4G/5G.';
async function verbonden() { for (let i = 0; i < 60; i++) { if (N.aan()) return true; if (i === 4) toast('Verbinden…'); await new Promise(r => setTimeout(r, 200)); } toast(GEENNET); return false; }
function binnen(c) { code = c; meerTeams = false; zoekt = nu(); S = null; vorig = null; pos = {}; hintCode = null; set(sessionStorage, 'bvdb-code', c); set(localStorage, 'bvdb-laatste', c); history.replaceState(null, '', location.pathname + location.search + '#' + c); wakkerBlijven(); }
async function meedoen(c) {
  c = String(c || '').toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return toast('Een kamercode heeft vier letters'); if (!leesNaam()) return;
  if (N.ik === pid) { binnen(c); if (N.terug(c)) { wissel(N.S, N.S.dl); return; } } else binnen(c);
  zoekScherm(); N.binnen(c); weerTot = nu() + 9000; hoi(); setTimeout(() => { if (code === c && !S) { const aan = N.aan(); N.uit(); hintCode = null; begin(aan ? `Kamer ${c} niet gevonden. Klopt de code? ${TV ? 'Probeer dan de hotspot van een telefoon.' : 'Zet dan wifi uit en probeer 4G/5G.'}` : GEENNET, c); } }, 14000);
}
function zoekScherm() {
  const c = code; app.innerHTML = `<p class="laad">Kamer ${esc(c)} zoeken…</p><p class="laad stil" id="traag"></p><div class="zoek"><button class="sec" data-a="verlaatja">Annuleer</button></div>`;
  setTimeout(() => { const e = document.getElementById('traag'); if (e && code === c && !S) e.textContent = N.aan() ? 'Dit duurt langer dan normaal. Klopt de code?' : GEENNET; }, 5000);
}

/* ---------- lobby ---------- */
let meerTeams = false; // vier teams in beeld, de rest als er iemand in zit of na Meer teams
const teTonen = () => PION.map((_, t) => t).filter(t => meerTeams || (S.f === 'spel' ? S.tm[t] : t < 4 || R.leden(S, t).length)), meerKnop = () => (teTonen().length < PION.length ? '<button class="link" data-a="meer">Meer teams</button>' : '');
function teamKnop(t) { const l = R.leden(S, t), m = mijn() === t; return `<button class="team ${m ? 'mijn' : ''} ${l.length ? 'vol' : ''}" ${TV ? 'disabled' : `data-a="team" data-t="${t}" aria-pressed="${m}"`}>${B.pion(t)}<span><b>${PION[t].n}</b><span class="wie">${l.length ? l.map(([, p]) => (p.on ? esc(p.n) : `<s>${esc(p.n)}</s>`)).join(', ') : 'Nog vrij'}</span></span></button>`; }
function lobby() {
  const nt = PION.filter((_, t) => R.online(S, t)).length, los = Object.values(S.sp).filter(p => p.t == null && p.on), slaap = Object.values(S.sp).filter(p => p.t != null && !p.on && !R.online(S, p.t)), b = baas(), maker = S.sp[S.baas], binnen = Object.values(S.sp).filter(p => p.on).length;
  if (TV) { app.innerHTML = `<main class="tvlobby"><div><h1>Baas van de Berg</h1><div class="qr">${qr(link())}</div><p>Scan de code met je camera, of ga naar<br><b>${esc(BASIS.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</b></p></div><div><p>Kamercode</p><p class="code">${esc(code)}</p><div class="teams">${teTonen().map(teamKnop).join('')}</div>${tvKnoppen()}</div></main>`; return; }
  const y = scrollY;
  zet(app, `<main class="lobby"><section class="lobkop"><div><p>Kamercode</p><p class="code">${esc(code)}</p></div><div class="qr">${qr(link())}</div><p class="buren">Laat je buren deze code scannen.</p><button class="sec" data-a="deel">Deel de link met je groep</button>${b ? '<p class="stil buren">Heb je de link verstuurd? Kom dan meteen terug naar dit scherm.</p>' : ''}</section>
    <section><h2>${mijn() == null ? 'Kies een team' : 'Je speelt met ' + esc(PION[mijn()].n)}</h2><p class="stil">Kies je hetzelfde team als een ander, dan spelen jullie samen.</p><div class="teams">${teTonen().map(teamKnop).join('')}</div>${meerKnop()}${los.length ? `<p class="stil" style="margin-top:12px">Nog geen team: ${los.map(p => esc(p.n)).join(', ')}</p>` : ''}</section>
    ${b ? `<section><h3>Hoe lang spelen jullie?</h3><div class="keus">${R.DUUR.map(m => `<button data-a="duur" data-m="${m}" aria-pressed="${S.cfg.min === m}">${m} min</button>`).join('')}</div>${nt > 1 ? `<p class="stil" style="margin-top:8px">Met ${nt} teams is elk team ongeveer ${Math.round(S.cfg.min / (S.cfg.simpel ? .75 + .325 * nt : .7 + .5 * nt))} keer aan de beurt.</p>` : ''}</section>
    <section><h3>Welke regels?</h3><div class="keus">${[[1, 'Simpel'], [0, 'Uitgebreid']].map(([v, n]) => `<button data-a="soort" data-v="${v}" aria-pressed="${S.cfg.simpel === !!v}">${n}</button>`).join('')}</div><p class="stil" style="margin-top:8px">${S.cfg.simpel ? 'Een vrije plek is meteen van je team. Land je bij een ander, dan betaal je huur.' : 'Zoals Monopoly: je koopt en bouwt, je kunt plekken overnemen en er is een veiling.'}</p></section>
    <section><button class="vink" role="switch" aria-checked="${S.cfg.act}" data-a="acts"><span><b>Opdrachten voor de zaal</b><br><span class="stil">Een team zingt, speelt of danst iets en de rest stemt of het gelukt is.</span></span><span class="schuif"></span></button></section>
    <section><h3>Een tv is niet nodig</h3><p class="stil">Iedereen ziet het bord op zijn eigen telefoon. Hebben jullie wel een tv of laptop? Open daar ${esc(BASIS.replace(/^https?:\/\//, ''))} en kies Groot scherm. De code is ${esc(code)}.</p></section>` : `<p class="stil">${spelleider()} start het spel. ${maker && !maker.on ? 'Die is er nu even niet. Duurt dat lang, dan krijgt iemand anders de startknop.' : `Duur: ${S.cfg.min} minuten.`}</p>`}
    <section><button class="vink" role="switch" aria-checked="${geluid}" data-a="geluid"><span><b>Geluid bij je beurt</b><br><span class="stil">Alleen op deze telefoon.</span></span><span class="schuif"></span></button></section>
    <div class="of"><button class="link" data-a="uitleg">Zo werkt het</button>${b ? '<button class="link" data-a="spelers">Spelers beheren</button>' : ''}<button class="link" data-a="verlaat">Verlaat de kamer</button></div></main>
    ${b ? `<div class="vast"><p style="margin-bottom:8px"><b>${binnen === 1 ? 'Alleen jij bent binnen.' : `${binnen} mensen zijn binnen.`}</b></p>${nt > 1 && los.length ? `<p style="margin-bottom:8px">${en(los.map(p => esc(p.n)))} ${los.length > 1 ? 'hebben' : 'heeft'} nog geen team.</p>` : ''}${nt > 1 && slaap.length ? `<p style="margin-bottom:8px">${en(slaap.map(p => esc(p.n)))} ${slaap.length > 1 ? 'zijn' : 'is'} er even niet en ${slaap.length > 1 ? 'doen' : 'doet'} niet mee als je nu start.</p>` : ''}<button class="sign" data-a="start" ${nt < 2 ? 'disabled' : ''}>${nt < 2 ? 'Minstens twee teams nodig' : S.los && maker ? `Start zonder ${esc(maker.n)}` : `Start met ${nt} teams`}</button></div>` : ''}`);
  scrollTo(0, y);
}

/* ---------- speelscherm ---------- */
const MENU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>';
const KROON = '<svg class="kroon" viewBox="0 0 24 18" aria-hidden="true"><path d="M2 17 0 3l7 5 5-8 5 8 7-5-2 14z" fill="#FFC42E" stroke="#12305A" stroke-width="2"/></svg>';
/* tv: geluid mag van de browser pas na een klik, dus dat staat er dan bij */
const tvKnoppen = () => { const blok = geluid && !(ac && ac.state === 'running'); return `<div class="tvknop"><button data-a="tvgeluid" ${blok ? 'class="let" data-v="blok"' : ''}>${blok ? 'Klik voor geluid' : geluid ? 'Geluid aan' : 'Geluid uit'}</button>${document.documentElement.requestFullscreen ? '<button data-a="vol">Volledig scherm</button>' : ''}${code ? '<button data-a="verlaat">Andere kamer</button>' : ''}</div>`; };
const tvKnopVers = () => { const e = TV && $('.tvknop'); if (e) e.outerHTML = tvKnoppen(); };
function skelet() {
  if ($('.spel')) return;
  app.innerHTML = TV ? '<main class="spel"><div class="kaart"><div class="b"></div></div><div class="top"></div><div class="pan"></div><div class="lijst"></div><div class="meedoen"></div><div class="groot" hidden></div><div class="worp" hidden aria-hidden="true"></div></main>'
    : '<main class="spel"><div class="top"></div><div class="stand"></div><div class="kaart"><div class="b"></div></div><div class="pan"></div><div class="groot" hidden></div><div class="worp" hidden aria-hidden="true"></div></main>';
  const b = $('.kaart .b'); b.style.height = '100%'; B.maak(b); pos = {}; panKey = grootKey = ''; dob = { k: '' }; vinger = null;
  if (TV) $('.meedoen').innerHTML = `<div class="qr">${qr(link())}</div><div><p>Later binnen? Scan en doe mee.</p><p class="code">${esc(code)}</p></div>${tvKnoppen()}`;
}
const minuten = () => Math.max(0, Math.ceil(S.cfg.min - S.ms / 60000)), gelddelta = {};
/* hoeveel geld kwam er net bij of ging eraf; blijft staan als er in de tussentijd opnieuw getekend wordt */
const plusje = t => { const g = gelddelta[t], weg = g ? nu() - g.t : 9999; return weg < 2200 && g.n ? `<span class="plus ${g.n < 0 ? 'min' : ''}" style="animation-delay:-${weg}ms">${g.n > 0 ? '+' : '−'}${f(Math.abs(g.n))}</span>` : ''; };
const plekTal = t => (n => n + (n === 1 ? ' plek' : ' plekken'))(R.plekken(S, t).length);
const orde = () => S.vg.slice().sort((a, b) => a - b);
function balk() {
  const t = mijn(), tot = {}; S.vg.forEach(u => {
    tot[u] = R.totaal(S, u); const o = vorig && vorig.tm && vorig.tm[u], n = o ? S.tm[u].g - o.g : 0;
    if (n) { const g = gelddelta[u]; gelddelta[u] = g && nu() - g.t < 700 ? { n: g.n + n, t: g.t } : { n, t: nu() }; }
  });
  const hoog = Math.max(...S.vg.map(u => tot[u])), kop = S.vg.filter(u => tot[u] === hoog);
  if (TV) $('.top').innerHTML = `<b>Ronde ${S.r}</b><b style="flex:none">${S.laatste ? 'Laatste ronde, dubbele huur' : `Nog ongeveer ${minuten()} min`}</b>`;
  else zet($('.top'), t != null && S.tm[t] ? `${B.pion(t)}<b>${wie(t)}</b>${plusje(t)}${geld(S.tm[t].g)}<button class="menu" data-a="menu" aria-label="Menu">${MENU}</button>` : `<b>Je kijkt mee</b><button class="link" data-a="kiesteam">Kies een team</button><button class="menu" data-a="menu" aria-label="Menu">${MENU}</button>`);
  const cel = (u, i) => `<div class="st ${S.x && S.x.t === u ? 'nu' : ''} ${R.online(S, u) ? '' : 'weg'}">${TV ? `<span class="rang">${1 + S.vg.filter(o => tot[o] > tot[u]).length}</span>` : ''}${B.pion(u)}${TV ? `<span class="nmt">${wie(u)}</span><span class="g">${f(tot[u])}<small>${simpel() ? plekTal(u) : f(S.tm[u].g) + ' geld'}</small></span>` : `${kop.length === 1 && kop[0] === u ? KROON : ''}<span class="g">${f(S.tm[u].g)}</span>`}${plusje(u)}</div>`;
  $(TV ? '.lijst' : '.stand').innerHTML = (TV ? S.vg.slice().sort((p, q) => tot[q] - tot[p] || p - q) : orde()).map(cel).join('');
}
function velden() {
  const x = S.x, hier = x && x.t != null && S.tm[x.t] && x.k !== 'loop' && !x.mo ? S.tm[x.t].pos : -1;
  document.querySelectorAll('.veld').forEach(v => {
    const i = +v.dataset.i, o = S.ez[i], lv = S.lv[i] || 0; v.classList.toggle('hier', i === hier || (x && x.k === 'bod' && x.i === i));
    v.querySelector('.ring').setAttribute('stroke', o == null ? 'none' : PION[o].c); const k = o + '-' + lv, gb = v.querySelector('.gb');
    if (gb.dataset.k !== k) { gb.dataset.k = k; gb.innerHTML = lv ? (lv > 1 ? B.HOTEL : B.HUT) : ''; v.querySelector('.eig').innerHTML = o == null ? '' : `<circle r="19" fill="#fff"/><circle r="17" fill="${PION[o].c}"/><g fill="#fff" style="--t:${PION[o].c}" transform="translate(-12 -12) scale(.5)">${B.PIC[o]}</g>`; }
    if (VELD[i].p) v.setAttribute('aria-label', `${VELD[i].n}, ${o == null ? 'nog vrij' : 'van ' + R.naam(S, o)}${lv ? (lv > 1 ? ', met hotel' : ', met hut') : ''}`);
  });
  $('.pot').style.display = simpel() ? 'none' : ''; $('.pot text').textContent = 'pot ' + f(S.pot);
}
function pionnen(hop) {
  const g = $('.pions'); if (!g) return; const per = {}; S.vg.forEach(t => { if (pos[t] == null) pos[t] = S.tm[t].pos; (per[pos[t]] = per[pos[t]] || []).push(t); });
  S.vg.forEach(t => {
    let e = g.querySelector(`[data-t="${t}"]`); if (!e) { e = document.createElementNS('http://www.w3.org/2000/svg', 'g'); e.setAttribute('class', 'pn'); e.dataset.t = t; e.innerHTML = `<circle r="29" fill="${PION[t].c}"/><g fill="#fff" style="--t:${PION[t].c}" transform="translate(-20 -20) scale(.83)">${B.PIC[t]}</g>`; g.append(e); }
    const l = per[pos[t]], actief = S.x && S.x.t === t, [px, py] = B.plek(pos[t], l.indexOf(t), l.length);
    e.style.transform = `translate(${px}px,${py - (hop === t ? 16 : 0)}px) scale(${actief ? 1.2 : 1})`; e.classList.toggle('nu', actief); if (actief && g.lastChild !== e && !hop) g.append(e);
  });
}
/* ---------- dobbelstenen ----------
   Ze liggen op de telefoon van wie gooit. Veeg ze het bord op, of druk op Gooi, en ze rollen op elk scherm.
   dob.k: hand (ze liggen klaar of zitten aan je vinger), los (gegooid, we wachten op de uitslag), rol (de uitslag is er). */
let dob = { k: '' }, dobRaf = 0, vinger = null; const rustig = matchMedia('(prefers-reduced-motion:reduce)');
const tok = (v, t = 0) => { toon(330 + Math.random() * 90, t, .05, v, 'triangle', 120); toon(1500 + Math.random() * 500, t, .025, v * .4, 'square', 600); };
const loopDob = () => { if (!dobRaf) dobRaf = requestAnimationFrame(tekenDob); };
function dobMaat() { const w = $('.worp').getBoundingClientRect(), m = $('svg.bord').getScreenCTM(), d = Math.round(Math.max(46, Math.min(190, m.a * 134))); return { d, w, op: (x, y) => [m.a * x + m.e - w.left, m.d * y + m.f - w.top] }; }
function handPlek(m, i) { const h = $('.hand'); if (!h) return null; const r = h.getBoundingClientRect(), t = h.querySelector('p').offsetHeight, vrij = r.height - t, z = m.d * Math.max(-1.3, Math.min(1.5, 5 * (vrij / m.d / 1.56 - 1))), past = vrij >= 50, tip = past ? 'Veeg ze het bord op, of druk op Gooi.' : 'Druk op Gooi.', p = h.querySelector('p'); if (p.textContent !== tip) p.textContent = tip; return !past ? null : { x: r.left - m.w.left + r.width / 2 + (i ? .68 : -.68) * (m.d + z * .2), y: r.top - m.w.top + vrij / 2 + Math.max(0, z) * .42 + m.d * .12, z }; }
function tekenDob() {
  dobRaf = 0; const el = $('.worp'); if (!el || !dob.k) return; const t = nu(), m = dobMaat(); let door = false; el.style.setProperty('--d', m.d + 'px'); el.hidden = false;
  [0, 1].forEach(i => {
    const o = dob.s[i]; let st = null;
    if (dob.k === 'hand') {
      const p = handPlek(m, i); if (!p && !vinger) { el.hidden = true; return; }
      const doel = vinger ? { x: vinger.x - m.w.left + (i ? .62 : -.62) * m.d, y: vinger.y - m.w.top - m.d * .1, z: m.d * 1.5 } : p, v = o.x == null ? 1 : vinger ? .42 : .2, oud = [o.x, o.y];
      ['x', 'y', 'z'].forEach(k => { o[k] = o[k] == null ? doel[k] : o[k] + (doel[k] - o[k]) * v; });
      if (vinger) { o.a -= (o.y - oud[1]) * (i ? .021 : .026); o.b += (o.x - oud[0]) * (i ? .026 : .021); door = true; } else { o.a *= .8; o.b *= .8; door = Math.abs(o.a) + Math.abs(o.b) + Math.hypot(o.x - doel.x, o.y - doel.y) > .3; }
      const q = vinger || rustig.matches ? 1 : (t - dob.hup - i * 90) / 420, sp = q > 0 && q < 1 ? Math.sin(q * Math.PI) : 0; if (q < 1) door = true; // af en toe een sprongetje: pak ons
      st = { x: o.x, y: o.y, z: o.z + sp * m.d * .4, r: DOBBEL.hand(o.a - .16 + sp * .25, o.b + (i ? -.22 : .22), dob.n[i]) };
    } else if (dob.k === 'los') {
      const q = Math.min(1, (t - dob.t0) / 380), e = 1 - (1 - q) * (1 - q), [dx, dy] = m.op(i ? 590 : 420, 640); door = true; o.a += .3; o.b += i ? .13 : -.17;
      Object.assign(o, { nx: o.x + (dx - o.x) * e, ny: o.y + (dy - o.y) * e, nz: o.z + (m.d * 1.1 - o.z) * e }); st = { x: o.nx, y: o.ny, z: o.nz, r: DOBBEL.hand(o.a, o.b, dob.n[i]) };
    } else {
      const p = (t - dob.t0) / DOBBEL.DUUR[i], p1 = m.op(i ? 578 : 430, i ? 392 : 366); if (rustig.matches && p < 1) { door = true; st = { x: -999, y: -999, z: 0, r: DOBBEL.hand(0, 0, 1) }; }
      else { const [px, py] = m.op(i ? 600 : 470, 1130), van = o.nx != null ? { p0: [o.nx, o.ny], z0: o.nz } : { p0: [px, py], z0: m.d * 1.6 }; st = DOBBEL.baan({ ...van, p1, rand: m.op(0, 150)[1], d: m.d, n: dob.n[i], zaad: dob.id * 7 + i * 131 + dob.n[0] * 17 + dob.n[1], draai: i })(p); if (p < 1) door = true; }
    }
    DOBBEL.teken(el, i, st, m.d, dob.kl);
  });
  if (door) loopDob();
}
function stenen(d) {
  const x = S.x, el = $('.worp'); if (!el) return; const zelf = dob.id === x.id, hand = x.k === 'gooi' && !S.pz && !!$('.hand'), rol = x.a && (x.k === 'loop' || x.k === 'uit');
  const nieuw = o => { if (!el.firstChild) el.innerHTML = DOBBEL.html(); clearTimeout(dob.weg); el.classList.remove('weg'); dob = { id: x.id, s: [{ a: 0, b: 0 }, { a: 0, b: 0 }], kl: DOBBEL.kleur(PION[x.t].c), ...o }; loopDob(); };
  if (rol) {
    if (zelf && dob.k === 'rol') return; const over = x.k === 'uit' ? 9999 : Math.max(0, S.dl - d), s = dob.k === 'los' && dob.s; vinger = null; nieuw({ k: 'rol', n: [x.a, x.b], t0: nu() - over, ...(s ? { s } : {}) });
    if (over < 600 && !rustig.matches) { [0, 1].forEach(i => DOBBEL.BOTS.slice(0, 5).forEach((b, j) => tok(.2 - j * .034, Math.max(0, b * DOBBEL.DUUR[i] - over) / 1000))); if (!TV && x.t === mijn()) tril([0, 260, 25, 220, 20, 560, 40]); }
  } else if (hand) { if (zelf && (dob.k === 'hand' || (dob.k === 'los' && bezig === x.id))) return loopDob(); vinger = null; nieuw({ k: 'hand', n: [1 + x.id % 6, 1 + (x.id * 3 + 1) % 6], hup: nu() + 500 }); }
  else if (dob.k) { vinger = null; el.classList.add('weg'); const o = dob; o.k = ''; o.weg = setTimeout(() => { if (dob === o && $('.worp')) $('.worp').hidden = true; }, 260); }
}
setInterval(() => { if (dob.k === 'hand' && !vinger && !document.hidden) { dob.hup = nu(); loopDob(); } }, 2600);
addEventListener('resize', loopDob);
function werp() { if (bezig === S.x.id) return; if (dob.k === 'hand' && dob.id === S.x.id && !$('.worp').hidden) { dob.k = 'los'; dob.t0 = nu(); loopDob(); tril(15); } vinger = null; actie({ a: 'gooi' }); }
document.addEventListener('pointerdown', e => { if (!e.target.closest('.hand') || e.button || dob.k !== 'hand' || bezig === S.x.id || $('.worp').hidden) return; e.preventDefault(); vinger = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: nu(), pad: [[nu(), e.clientX, e.clientY]], weg: 0 }; tok(.1); loopDob(); });
document.addEventListener('pointermove', e => {
  const v = vinger; if (!v || v.id !== e.pointerId) return; v.weg += Math.hypot(e.clientX - v.x, e.clientY - v.y); v.x = e.clientX; v.y = e.clientY; v.pad.push([nu(), v.x, v.y]); while (v.pad.length > 2 && nu() - v.pad[0][0] > 90) v.pad.shift(); if (v.weg > 90) { v.weg = 0; tok(.12); tril(8); } // rammelen
});
document.addEventListener('pointerup', e => {
  const v = vinger; if (!v || v.id !== e.pointerId) return; const [t, x, y] = v.pad[0], dt = Math.max(16, nu() - t), snel = Math.hypot(e.clientX - x, e.clientY - y) / dt, k = $('.kaart').getBoundingClientRect();
  const tik = nu() - v.t0 < 350 && Math.hypot(e.clientX - v.x0, e.clientY - v.y0) < 12, opBord = e.clientX > k.left && e.clientX < k.right && e.clientY > k.top && e.clientY < k.bottom;
  if (dob.k === 'hand' && (tik || opBord || snel > .45)) werp(); else { vinger = null; paneel(); loopDob(); }
});
['pointercancel', 'blur'].forEach(n => addEventListener(n, () => { if (vinger) { vinger = null; if (S && S.x) paneel(); loopDob(); } }));
/* van plek naar plek met een boogje */
function sprong(e, a) { if (!e || !e.animate || rustig.matches) return; const b = e.style.transform, g = s => (s.match(/-?[\d.]+/g) || []).map(Number), [p, q] = [g(a), g(b)]; if (p.length < 2 || q.length < 2) return; e.animate([{ transform: a }, { transform: `translate(${(p[0] + q[0]) / 2}px,${(p[1] + q[1]) / 2 - 44}px) scale(1.42)` }, { transform: b }], { duration: 215, easing: 'linear' }); }
function lopen(d) { // de pion stapt van veld naar veld
  const x = S.x; if (loopId === x.id) return; loopId = x.id; const id = x.id, n = Math.abs(x.st), r = x.st < 0 ? -1 : 1, over = S.dl - d; let k = 0; pos[x.t] = x.van; pionnen();
  const aanloop = x.a ? 1850 : x.c != null ? 2450 : 450, t0 = aanloop - over, zet = () => { if (!S || !S.x || S.x.id !== id || k >= n) { return; } k++; const e = $(`.pn[data-t="${x.t}"]`), a = e && e.style.transform; pos[x.t] = (x.van + r * k + 48) % 24; pionnen(k < n ? x.t : null); sprong(e, a); SND.stap(k); setTimeout(zet, 230); };
  if (over > aanloop + 1000) { pos[x.t] = x.naar; pionnen(); } else setTimeout(zet, Math.max(0, t0));
}

/* ---------- paneel onder het bord ---------- */
let panKey = '', grootKey = '';
const klokje = '<div class="klok"><i></i></div>';
const tikken = () => document.querySelectorAll('.klok').forEach(k => { const s = Math.ceil((eind - nu()) / 1000), kort = !!S && !S.pz && s > 0 && s <= 5 && S.dl > 8000; k.classList.toggle('kort', kort); if (kort) k.dataset.s = s; }); setInterval(tikken, 250); // de laatste vijf tellen met een cijfer
function klok(el) { const i = el.querySelector('.klok i'); if (!i) return; const r = Math.max(0, eind - nu()), k = S.dl ? Math.min(1, r / Math.max(S.dl, r)) : 0; i.getAnimations().forEach(a => a.cancel()); i.style.transform = `scaleX(${k})`; if (!S.pz && r) i.animate([{ transform: `scaleX(${k})` }, { transform: 'scaleX(0)' }], { duration: r, fill: 'forwards' }); }
const teken = (a, t, extra = '', uit = false) => `<button class="sign" data-a="${a}" ${uit || bezig === S.x.id ? 'disabled' : ''}><span>${t}</span>${extra}</button>`;
const tweede = (a, t, uit = false) => `<button class="sec" data-a="${a}" ${uit || bezig === S.x.id ? 'disabled' : ''}>${t}</button>`;
function plekInfo(i, mt) { // mt: van welk team tellen we wat het al heeft
  const v = VELD[i], l = v.g === 'lift', zelfde = R.PLEK.filter(j => VELD[j].g === v.g), nm = mt == null ? 0 : zelfde.filter(j => S.ez[j] === mt).length, ikke = !TV && mt === mijn();
  const h = p => Math.round(v.p * p / 10) * 10;
  return `<div class="plek">${B.veldSvg(i)}<h2>${v.n}</h2><p class="stil">${GROEP[v.g].n}${mt != null && nm ? `, ${ikke ? ww(mt, 'je hebt', 'jullie hebben') : `${wie(mt)} ${ww(mt, 'heeft', 'hebben')}`} er al ${nm} van de ${zelfde.length}` : `, ${zelfde.length} in totaal`}</p></div>${simpel() ? '' : `<p class="huren">${l ? 'Huur <span><b>60</b> bij één</span><span><b>130</b> bij twee</span><span><b>240</b> bij drie</span>' : `Huur <span><b>${h(.35)}</b> kaal</span><span><b>${h(.8)}</b> met hut</span><span><b>${h(1.5)}</b> met hotel</span>`}</p>`}`;
}
const bedrag = c => { const n = KAART[c].e.geld; return n ? `<p class="bedrag ${n < 0 ? 'min' : ''}">${n > 0 ? '+' : '−'}${f(Math.abs(n))}</p>` : ''; };
const instap = () => (!TV && mijn() == null ? `<div class="knoppen"><button class="sign" data-a="kiesteam">Kies een team en doe mee</button></div>` : '');
const ronde = () => `<p class="stip">${S.laatste ? '<span class="voor">Laatste ronde: dubbele huur</span>' : `Ronde ${S.r}, nog ongeveer ${minuten()} min`}</p>`;
/* wat een wachtende speler ziet: wanneer ben ik, hoe ver zijn we, wat gebeurde er net */
function wachten() {
  const m = mijn(), i = S.vg.indexOf(m), n = i - S.b; let t = '';
  if (!TV && i >= 0) t = `<p>${n === 1 ? ww(m, 'Jij bent hierna.', R.volgendeGooier(S, m) === pid ? 'Jullie zijn hierna en jij gooit.' : 'Jullie zijn hierna.') : n > 1 ? `Nog ${n} beurten, dan ${ww(m, 'ben jij', 'zijn jullie')}.` : S.laatste ? ww(m, 'Jouw laatste beurt is geweest.', 'Jullie laatste beurt is geweest.') : ww(m, 'Jij bent weer in de volgende ronde.', 'Jullie zijn weer in de volgende ronde.')}</p>`;
  return TV ? t : t + ronde();
}
const logboek = () => (S.log.length ? `<div class="logboek">${S.log.slice(-3).reverse().map(l => `<div>${B.pion(l.t)}<span><b>${wie(l.t)}</b>: ${esc(l.m)}</span></div>`).join('')}</div>` : '');
const tip = () => (!TV && !get(localStorage, 'bvdb-bordtip') ? '<p class="stip tip">Tik op een plek op het bord voor de huur en de eigenaar.</p>' : '');
/* Samen stemmen over kopen, bouwen of overnemen. De aantallen staan in data-tel, zodat ze bijwerken zonder dat de knop onder je vinger verandert. */
const stemmen = a => { const l = R.stemmers(S, S.x.t), n = (S.x[a] || []).filter(p => l.includes(p)).length; return n === 1 ? '1 stem' : n + ' stemmen'; };
const mijnStem = () => keus[S.x.id] || ['ja', 'nee'].find(a => (S.x[a] || []).includes(pid));
const tellen = () => document.querySelectorAll('[data-tel]').forEach(e => { const n = stemmen(e.dataset.tel); if (e.textContent !== n) e.textContent = n; });
const stemKnoppen = (ja, prijs, nee, vraag = '') => { const g = R.gooier(S); return `<p class="stip">${vraag || 'Stem mee.'}${g && !vraag ? ` Bij gelijke stand beslist ${g === pid ? 'jij' : esc(S.sp[g].n)}.` : ''}</p><div class="knoppen oordeel">${[['ja', ja + geld(prijs)], ['nee', nee]].map(([a, n]) => `<button data-a="${a}" aria-pressed="${mijnStem() === a}"><span>${n}</span><small data-tel="${a}">${stemmen(a)}</small></button>`).join('')}</div>`; };
const tussenstand = () => (R.stemt(S) ? '<p class="stip telling">Het team stemt. Ja: <b data-tel="ja">' + stemmen('ja') + '</b>, nee: <b data-tel="nee">' + stemmen('nee') + '</b>.</p>' : '');
function inhoud() {
  const x = S.x, t = x.t, m = !TV && t === mijn() && t != null, w = t != null ? wie(t) : '', een = t != null && solo(t), voor = x.voor ? `<p class="voor">${esc(x.voor)}</p>` : '', kaartje = x.c != null ? `<p class="kaartje">${esc(KAART[x.c].t)}</p>` : '';
  const g = R.gooier(S), gn = g ? esc(S.sp[g].n) : '', mag = m && R.mag(S, pid), samen = R.stemt(S), over = mag && g && g !== pid ? `<p>${gn} reageert niet. Nu mag iedereen in jullie team.</p>` : '';
  const kijk = `<h2>${w} ${een ? 'is' : 'zijn'} aan de beurt</h2>${g ? `<p>${gn} gooit.</p>` : ''}`, jij = `<h2 class="jij">${g === pid ? `Jij gooit voor ${w}` : g ? `${gn} gooit voor jullie` : `${een ? 'Jij bent' : 'Jullie zijn'} aan de beurt`}</h2>`;
  const doet = wat => (m && g && !mag ? `<p class="stip">${gn} ${wat}</p>` : '');
  switch (x.k) {
    case 'start': { const p = mijn() != null ? R.plekken(S, mijn())[0] : null; if (simpel()) return `<h2>Daar gaan we!</h2><p>Zie je de knop Gooi, dan gooi jij voor je team. Een plek van niemand is meteen van jullie. Bij een ander team betaal je huur.</p><p>${p != null ? `${solo(mijn()) ? 'Jij begint' : 'Jullie beginnen'} met ${f(R.START)} en <b>${VELD[p].n}</b>.` : `Elk team begint met ${f(R.START)} en één plek.`} ${wie(S.vg[0])} ${solo(S.vg[0]) ? 'gooit' : 'gooien'} als eerste.</p>`; return `<h2>Daar gaan we!</h2><p>Elk team begint met ${f(R.START)} en één plek op de berg.${p != null ? ` ${solo(mijn()) ? 'Jij krijgt' : 'Jullie krijgen'} <b>${VELD[p].n}</b>.` : ''}</p><p>${wie(S.vg[0])} ${solo(S.vg[0]) ? 'begint' : 'beginnen'}.</p>`; }
    case 'laatste': return '<h2>Laatste ronde!</h2><p>Alle huur telt nu dubbel. ' + (simpel() ? 'Daarna wint het team met het meeste geld.' : 'Daarna tellen we het geld en alle plekken bij elkaar op.') + '</p>';
    case 'gooi': { if (!m) return kijk + (x.ge != null ? `<p>Er is gebouwd op ${VELD[x.ge].n}.</p>` : '') + wachten(); const b = R.kanBouwen(S, t).filter(i => R.bouwprijs(i, R.niveau(S, i)) <= S.tm[t].g); if (!mag) return `${jij}${x.ge != null ? `<p>Gebouwd op ${VELD[x.ge].n}.</p>` : ''}${simpel() ? '' : '<p>Valt er iets te kiezen, dan stemmen jullie samen.</p>'}${ronde()}`; return `${jij}${over}${S.laatste ? '<p class="voor">Laatste ronde: dubbele huur.</p>' : ''}${x.ge != null ? `<p>Gebouwd op ${VELD[x.ge].n}.</p>` : S.tm[t].pas ? '<p>De volgende huur is gratis.</p>' : ''}<div class="hand"><p class="stip">Veeg ze het bord op, of druk op Gooi.</p></div><div class="knoppen ${b.length && x.ge == null ? 'twee' : ''}">${teken('gooi', 'Gooi')}${b.length && x.ge == null ? tweede('bouwlijst', 'Eerst bouwen') : ''}</div>`; }
    case 'ehbo': return m ? `<h2 class="jij">${een ? 'Jij ligt' : 'Jullie liggen'} in de EHBO-post</h2>${mag ? `${over || `<p>${g ? 'Jij kiest. ' : ''}Gooi dubbel, of betaal 50 en ga meteen verder.</p>`}<div class="knoppen twee">${teken('uitkopen', 'Betaal', geld(50), S.tm[t].g < 50)}${tweede('gooi', 'Waag een worp')}</div>` : `<p>${gn} kiest: 50 betalen of een worp wagen.</p>${ronde()}`}` : `<h2>${w} ${een ? 'ligt' : 'liggen'} in de EHBO-post</h2><p>Dubbel gooien of 50 betalen.</p>${wachten()}`;
    case 'loop': return x.a ? (nu() < klaarLoop ? `<h2>${m ? (een ? 'Je gooit' : 'Jullie gooien') : `${w} ${een ? 'gooit' : 'gooien'}`}…</h2>` : `<h2>${m ? (een ? 'Je gooit' : 'Jullie gooien') : `${w} ${een ? 'gooit' : 'gooien'}`} ${x.a + x.b}</h2><p>${x.dub ? '<b class="voor">Dubbel! 50 erbij. </b>' : ''}Op weg naar ${VELD[x.naar].n}.</p>`) : `${kaartje}<h2>Op weg naar ${VELD[x.naar].n}</h2>`;
    case 'koop': return voor + plekInfo(x.i, t) + (m && samen ? stemKnoppen('Koop', VELD[x.i].p, 'Laat gaan') : m ? `<div class="knoppen twee">${teken('ja', 'Koop', geld(VELD[x.i].p))}${tweede('nee', 'Laat gaan')}</div>` : `<p style="margin-top:8px">${w} ${een ? 'kan' : 'kunnen'} dit kopen voor ${VELD[x.i].p}.</p>${tussenstand()}`);
    case 'thuis': { const wat = R.niveau(S, x.i) ? 'hotel' : 'hut'; return `${voor}<h2>${m ? (een ? 'Je bent' : 'Jullie zijn') : `${w} ${een ? 'is' : 'zijn'}`} thuis op ${VELD[x.i].n}</h2><p>${m ? (een ? 'Je mag' : 'Jullie mogen') : `${w} ${een ? 'mag' : 'mogen'}`} hier een ${wat} bouwen voor de halve prijs.</p>${m && samen ? stemKnoppen('Bouw', x.pr, 'Nu niet') : m ? `<div class="knoppen twee">${teken('ja', 'Bouw', geld(x.pr))}${tweede('nee', 'Nu niet')}</div>` : tussenstand()}`; }
    case 'over': return `<h2 ${x.m.length > 64 ? 'class="lang"' : ''}>${esc(x.m)}</h2>${m && samen ? stemKnoppen('Neem over', x.prijs, 'Laat maar', 'Stem mee: willen jullie deze plek zelf?') : m ? `<p>${een ? 'Wil je' : 'Willen jullie'} deze plek zelf hebben?</p><div class="knoppen twee">${teken('ja', 'Neem over', geld(x.prijs))}${tweede('nee', 'Laat maar')}</div>` : `<p>${w} ${een ? 'mag' : 'mogen'} de plek overnemen voor ${f(x.prijs)}.</p>${tussenstand()}`}`;
    case 'kaart': return `${voor}<div class="kaartkop"><p class="stil">Sneeuwbalkaart voor ${w}</p>${bedrag(x.c)}</div><p class="citaat">${esc(KAART[x.c].t)}</p>${mag ? `<div class="knoppen">${teken('ok', 'Oké')}</div>` : doet('tikt op Oké.')}`;
    case 'act': return `${voor}<p class="soort">Opdracht voor ${w}</p><p class="citaat">${esc(OPDRACHT[x.c])}</p>${m ? `<p>${een ? '' : 'Kies wie het doet. '}Ga midden in de zaal staan.</p>` : `<p>Kijk nu naar ${w}${een ? '' : `: ${en(namen(t))}`}.</p>`}${mag ? `<div class="knoppen twee">${teken('klaar', 'Gedaan')}${tweede('sla', 'Sla over')}</div>` : m ? doet('tikt op Gedaan als het klaar is.') : `<p>${TV || mijn() == null ? 'Daarna stemmen de andere teams of het gelukt is.' : 'Daarna stem jij of het gelukt is.'}</p>`}`;
    case 'jury': return `<h2>Is het ${m ? (een ? 'je' : 'jullie') : w} gelukt?</h2><p class="stil">${esc(OPDRACHT[x.c])}</p>${m || TV || mijn() == null ? `<p>De zaal stemt. ${x.in.length} van de ${R.verwacht(S).length} stemmen binnen.</p>` : `${keus[x.id] != null ? '<p>Je stem is binnen.</p>' : ''}<div class="knoppen oordeel">${[[1, 'Gelukt'], [0, 'Niet gelukt']].map(([v, n]) => `<button data-a="jury" data-v="${v}" aria-pressed="${keus[x.id] === v}" ${keus[x.id] != null ? 'disabled' : ''}>${n}</button>`).join('')}</div>`}`;
    case 'uit': return `<p class="stil">${w}</p>${kaartje}<h2 ${x.m.length > 84 ? 'class="lang"' : ''}>${esc(x.m)}</h2>`;
  }
  return '';
}
function paneel(dwing) {
  const x = S.x, el = $('.pan'); if (!el) return;
  const key = [x.id, bezig === x.id, keus[x.id], x.k === 'jury' && (TV || mijn() == null || mijn() === x.t) ? x.in.length : '', x.vrij, R.gooier(S), R.stemt(S), x.k === 'loop' ? nu() < klaarLoop : '', mijn(), S.pz, baas(), x.t != null ? R.naam(S, x.t) : ''].join();
  if (key === panKey && !dwing) return tellen(); if (vinger && dob.id === x.id && !S.pz && !dwing) return; panKey = key; // geen nieuw paneel zolang er een vinger op de stenen ligt: op een iPhone raak je de veeg dan kwijt
  const ons = !S.pz && !TV && x.t === mijn() && x.t != null, doe = ons && R.mag(S, pid); el.classList.toggle('jij', ons && (x.k === 'gooi' || x.k === 'ehbo')); el.classList.toggle('vol', !TV && !S.pz && (x.k === 'act' || x.k === 'jury')); // een opdracht vult de telefoon, zodat de tekst altijd past
  if (S.pz) { zet(el, `<h2>Pauze</h2><p>${baas() ? 'Klaar om verder te gaan?' : 'De spelleider zet het spel zo weer aan.'}</p>${baas() && !TV ? '<div class="knoppen"><button class="sign" data-a="verder">Ga verder</button></div>' : ''}`); return; }
  const heeftKlok = !['loop', 'uit', 'start', 'laatste'].includes(x.k), wacht = !doe && (x.k === 'gooi' || x.k === 'ehbo'), h = inhoud();
  zet(el, (heeftKlok ? klokje : '') + h + (wacht || (TV && ['loop', 'laatste', 'koop'].includes(x.k)) ? logboek() : '') + (wacht ? tip() : '') + instap()); klok(el); tikken();
}

/* ---------- groepsmoment en uitslag ---------- */
const MOM = { schat: 'Iedereen schat', bod: 'Veiling', stem: 'De zaal stemt' };
const binnenRij = () => {
  const x = S.x, w = R.verwacht(S), t = mijn(), k = keus[x.id], mee = !TV && t != null && S.tm[t], ons = mee ? R.stemmers(S, t) : [], n = l => l.filter(p => x.in.includes(p)).length;
  const m = mee && k != null && x.k === 'stem' ? 'Je keuze is binnen. Je kunt nog wisselen.' : '';
  const klaar = u => (l => l.length && n(l) === l.length)(R.stemmers(S, u));
  return `<div class="binnen">${m ? `<p><b>${m}</b></p>` : ''}<p class="stil">Klaar: ${n(w)} van de ${w.length}${ons.length > 1 ? `, uit jullie team ${n(ons)} van de ${ons.length}` : ''}${x.haast ? '. Nog heel even!' : ''}</p><div class="wie" aria-hidden="true">${orde().map(u => `<span class="${klaar(u) ? 'ja' : ''}">${B.pion(u)}</span>`).join('')}</div></div>`;
};
/* Zijn alle teams één speler, dan klinkt 'welk team' raar. */
const vraagStem = q => (S.vg.every(solo) ? q.replace(/^Welk team/, 'Wie').replace(/^Met welk team/, 'Met wie') : q);
const jaar = (q, n) => (q.j ? String(Math.round(n * 10) / 10).replace('.', ',') : f(n));
function moment() {
  const x = S.x, t = mijn(), doe = !TV && t != null && S.tm[t], id = x.id, k = keus[id], kop = `<div class="klok" style="position:relative"><i></i></div><p class="soort">${MOM[x.k]}</p>`;
  if (x.k === 'schat') {
    const q = VRAAG[x.q], v = keus['w' + id];
    if (doe && keus['s' + id] == null) { let p; do { p = .1 + Math.random() * .8; } while (Math.abs(q.l + p * (q.h - q.l) - q.a) < .15 * (q.h - q.l)); keus['s' + id] = q.l + Math.round(p * (q.h - q.l) / q.s) * q.s; } // begin op een willekeurige plek, zodat de schuif niets verklapt
    return `${kop}<h2>${q.q}</h2><p class="stil">${simpel() ? (S.vg.every(solo) ? 'Wie het dichtst bij zit, wint 200.' : 'Het team dat het dichtst bij zit, wint 200.') : 'Wie het dichtst bij zit, wint 200. Precies goed is 100 extra.'}${doe && !solo(t) ? ' Jullie schattingen tellen samen als gemiddelde.' : ''}</p>${doe ? `<div class="onder doe"><p class="waarde"><span id="w">${v == null ? '?' : jaar(q, v)}</span>${q.e ? `<small>${q.e}</small>` : ''}</p><div class="regel"><button data-a="min" aria-label="Minder">−</button><input type="range" id="sl" min="${q.l}" max="${q.h}" step="${q.s}" value="${v == null ? keus['s' + id] : v}" aria-label="Schatting"><button data-a="plus" aria-label="Meer">+</button></div>${binnenRij()}<button class="sign" data-a="schat" ${v == null || k === v ? 'disabled' : ''}>${v == null ? 'Schuif naar je antwoord' : k == null ? 'Stuur in' : k === v ? 'Ingestuurd' : 'Wijzig'}</button></div>` : binnenRij() + instap()}`;
  }
  if (x.k === 'bod') {
    const c = doe ? S.tm[t].g : 0, v = Math.min(c, keus['w' + id] == null ? Math.min(c, Math.round(VELD[x.i].p / 2 / 10) * 10) : keus['w' + id]);
    return `${kop}${plekInfo(x.i, doe ? t : null)}<p>Gewone prijs ${VELD[x.i].p}. Iedereen biedt geheim, het hoogste bod wint.${S.vg.every(solo) ? '' : ' Per team telt het middelste bod.'}${doe ? ` ${ww(t, 'Je hebt', 'Jullie hebben')} <b>${f(c)}</b>.` : ''}</p>${doe ? `<div class="onder doe"><p class="waarde">${B.VLOK}<span id="w">${f(v)}</span></p><div class="regel"><button data-a="min" aria-label="Minder">−</button><input type="range" id="sl" min="0" max="${Math.max(10, Math.floor(c / 10) * 10)}" step="10" value="${v}" aria-label="Bod"><button data-a="plus" aria-label="Meer">+</button></div>${binnenRij()}<button class="sign" data-a="bod" ${k === v ? 'disabled' : ''}>${k == null ? (v ? 'Bied' : 'Ik bied niet') : k === v ? (v ? 'Bod is binnen' : 'Je doet niet mee') : 'Wijzig bod'}</button></div>` : binnenRij() + instap()}`;
  }
  const kies = o => `<div class="keuze ${o.length < 5 ? 'ruim' : ''}">${o.map(z => `<button data-a="kies" data-z="${z}" aria-pressed="${k === z}">${B.pion(z)}<span>${wie(z)}${namen(z).length ? `<small>${namen(z).join(', ')}</small>` : ''}</span></button>`).join('')}</div>`;
  const q = STEM[x.q]; return `${kop}<h2>${vraagStem(q.q)}</h2><p class="stil">${S.vg.every(solo) ? 'Wie gekozen wordt,' : 'Het gekozen team'} ${q.g > 0 ? 'krijgt' : 'betaalt'} ${Math.abs(q.g)}.${simpel() ? '' : ` Stem je mee met de meerderheid, dan ${t != null && !solo(t) ? 'krijgt je team' : 'krijg je'} 50.`}</p>${doe ? kies(orde().filter(z => z !== t || S.vg.length < 3)) : ''}<div class="onder">${binnenRij()}${instap()}</div>`;
}
const rij = (t, n, p, win, sub) => `<div class="rij ${win ? 'win' : ''} ${!TV && t === mijn() ? 'ik' : ''}">${B.pion(t)}<div><b>${wie(t)}</b>${sub ? `<small>${sub}</small>` : ''}</div><span class="n">${n}</span>${p === null ? '' : `<span class="p ${p < 0 ? 'min' : ''}">${p ? (p > 0 ? '+' : '−') + f(Math.abs(p)) : ''}</span>`}</div>`;
function uitslag() {
  const x = S.x, kop = `<p class="soort">${MOM[x.m]}</p>`, tabel = l => `<div class="tabel ${l.length > 4 ? 'veel' : ''}">${l.join('')}</div>`;
  if (x.m === 'schat') { const q = VRAAG[x.q]; return `${kop}<p>${q.q}</p><p class="waarde" style="color:var(--zon)">${jaar(q, q.a)}${q.e ? `<small>${q.e}</small>` : ''}</p>${x.r.length ? tabel(x.r.map(o => rij(o.t, jaar(q, o.w), o.win, o.win >= 200))) : '<p>Niemand waagde een gok.</p>'}`; }
  if (x.m === 'bod') return `${kop}<h2>${x.r.length ? `${wie(x.r[0].t)} ${solo(x.r[0].t) ? 'koopt' : 'kopen'} ${VELD[x.i].n}` : `Niemand wil ${VELD[x.i].n}`}</h2>${x.r.length ? tabel(x.r.map((o, i) => rij(o.t, f(o.n), null, !i))) : '<p>De plek blijft vrij.</p>'}`;
  const q = STEM[x.q], n = x.top.map(wie), wat = `${Math.abs(q.g)} ${q.g > 0 ? 'erbij' : simpel() ? 'eraf' : 'naar de pot'}`;
  return `${kop}<p>${vraagStem(q.q)}</p><h2>${n.length ? en(n) : 'Niemand stemde'}</h2>${n.length === 1 && namen(x.top[0]).length ? `<p class="stil">${en(namen(x.top[0]))}</p>` : ''}${n.length ? `<p>${n.length > 2 ? 'Allemaal ' : n.length > 1 ? 'Allebei ' : ''}${wat}.${x.mee.length ? ` Goed gestemd, dus 50 voor ${en(x.mee.map(wie))}.` : ''}</p>${tabel(x.r.map(o => rij(o.t, `${o.n} ${o.n === 1 ? 'stem' : 'stemmen'}`, null, x.top.includes(o.t))))}` : ''}`;
}
function groot() {
  const x = S.x, el = $('.groot'), is = !!MOM[x.k] || x.k === 'uitslag'; el.hidden = !is || S.pz; if (el.hidden) { grootKey = ''; return; }
  const key = [x.id, keus[x.id], mijn(), baas(), x.k === 'uitslag'].join();
  if (key !== grootKey) { const z = grootKey.split(',')[0] === String(x.id) ? el.scrollTop : 0; grootKey = key; zet(el, x.k === 'uitslag' ? uitslag() + (baas() && !TV ? '<div class="onder"><button class="sec" data-a="volgende">Verder</button></div>' : '') : moment()); el.scrollTop = z; } else if (x.in) { const b = el.querySelector('.binnen'); if (b) b.outerHTML = binnenRij(); }
  if (x.k !== 'uitslag') { klok(el); tikken(); }
}
function schuif(v) { const x = S.x, sl = document.getElementById('sl'); if (!sl) return; const s = +sl.step, q = x.k === 'schat' ? VRAAG[x.q] : null; v = Math.min(+sl.max, Math.max(+sl.min, Math.round((v - +sl.min) / s) * s + +sl.min)); v = Math.round(v * 10) / 10; if (x.k === 'bod') v = Math.min(v, S.tm[mijn()].g); sl.value = v; keus['w' + x.id] = v; document.getElementById('w').textContent = q ? jaar(q, v) : f(v); const k = keus[x.id], kn = $('.groot .sign'); kn.disabled = k === v; kn.textContent = x.k === 'schat' ? (k == null ? 'Stuur in' : k === v ? 'Ingestuurd' : 'Wijzig') : k == null ? (v ? 'Bied' : 'Ik bied niet') : k === v ? 'Bod is binnen' : 'Wijzig bod'; }

/* ---------- einde ---------- */
function eindstand() {
  const sleutel = [S.x.id, R.leider(S)].join(); if (app.dataset.e === sleutel) return; app.dataset.e = sleutel; const r = S.rang, w = r[0];
  app.innerHTML = `<main class="eind"><h1>Baas van de Berg</h1><div class="winnaar">${B.pion(w.t)}<div><b>${wie(w.t)}</b>${solo(w.t) ? '' : `<p>${R.leden(S, w.t).map(([, p]) => esc(p.n)).join(', ')}</p>`}<p>${simpel() ? '' : `${f(w.tot)} bij elkaar: `}${f(w.g)} geld en ${w.n} ${w.n === 1 ? 'plek' : 'plekken'}.</p></div></div>
    <div class="tabel">${r.slice(1).map((o, i) => `<div class="rij ${!TV && o.t === mijn() ? 'ik' : ''}"><span class="nrr">${i + 2}</span>${B.pion(o.t)}<div><b>${wie(o.t)}</b>${o.ti ? `<small>${esc(o.ti[0])}, ${esc(o.ti[1])}</small>` : ''}</div><span class="n">${f(o.tot)}</span></div>`).join('')}</div>${TV ? tvKnoppen() : `${baas() ? '' : `<p class="stil">${spelleider()} kan een nieuw potje starten. Laat deze pagina open.</p>`}<div class="of"><button class="link" data-a="verlaat">Terug naar het begin</button></div>`}</main>${baas() && !TV ? '<div class="vast"><button class="sign" data-a="opnieuw">Nog een potje</button></div>' : ''}<div class="sneeuw" aria-hidden="true">${Array.from({ length: 40 }, () => { const s = 5 + Math.random() * 11; return `<i style="left:${Math.random() * 100}%;width:${s}px;height:${s}px;opacity:${.4 + Math.random() * .6};animation-duration:${5 + Math.random() * 7}s;animation-delay:-${Math.random() * 10}s"></i>`; }).join('')}</div>`;
}

/* ---------- alles tekenen ---------- */
function geluiden() {
  const x = S.x, v = vorig && vorig.x; if (!x || (v && v.id === x.id)) return;
  if (x.k === 'gooi' || x.k === 'ehbo') { if (x.t === mijn() && !TV && x.ge == null && R.mag(S, pid)) { SND.beurt(); tril([90, 60, 90]); } else if (TV) SND.beurt(); }
  if (!TV && x.t === mijn() && R.stemt(S)) tril(60); if (!TV && x.k === 'act' && x.t === mijn()) tril([90, 60, 90]);
  if (x.k === 'kaart' || x.k === 'act') SND.kaart(); if (MOM[x.k]) { SND.moment(); if (!TV) tril(120); }
  if (x.k === 'uit') { if (x.ehbo) SND.val(); else if (x.kocht) SND.kassa(); else if (x.h) SND.huur(); } if (x.k === 'over') SND.huur(); if (x.k === 'uitslag') SND.kassa(); if (x.k === 'einde') SND.win();
}
function wissel(s, d) {
  if (!code) return; const eerste = !S; S = JSON.parse(JSON.stringify(s)); eind = nu() + d; D = d; if (eerste) { zoekt = 0; if (TV ? !(S.tv || []).includes(pid) : !S.sp[pid]) hoi(); }
  if (S.sp[pid]) weerTot = 0;
  if (!TV && S.weg && S.weg.includes(pid) && nu() > weerTot) { N.uit(); set(sessionStorage, 'bvdb-code', null); hintCode = null; begin('De spelleider heeft je uit de kamer gehaald.'); return; }
  try { tekenAlles(d); } catch (e) { console.error(e); }
  geluiden(); vorig = S;
}
/* Er is iets nieuws: moet jij nu iets doen, dan gaat een open blad met uitleg dicht. Bij een vraag of het menu komt er een balk boven. */
function aanZet(x) {
  const t = mijn(), beurt = t != null && x.t === t && (x.k === 'gooi' || x.k === 'ehbo') && x.ge == null && R.mag(S, pid), stem = x.t === t && R.stemt(S), act = x.t === t && x.k === 'act', doe = !TV && t != null && (beurt || stem || act || MOM[x.k] || (x.k === 'jury' && x.t !== t));
  const wat = beurt ? (R.gooier(S) === pid ? 'Jij gooit voor je team' : ww(t, 'Jij bent aan de beurt', 'Jullie zijn aan de beurt')) : stem ? 'Je team stemt, doe mee' : act ? ww(t, 'Jij hebt een opdracht', 'Jullie hebben een opdracht') : MOM[x.k] || (x.k === 'jury' ? 'De zaal stemt' : '');
  zeg(doe ? wat : x.k === 'uit' ? `${R.naam(S, x.t)}: ${x.m}` : x.k === 'gooi' && x.ge == null ? `${R.naam(S, x.t)} ${ww(x.t, 'is', 'zijn')} aan de beurt` : MOM[x.k] || '');
  if (blad.hidden) return; const soort = blad.dataset.b; if (soort === 'bouw' || (doe && soort === 'info')) return sluit();
  const oud = blad.querySelector('.beurtbalk'); if (oud) oud.remove(); if (doe) blad.firstElementChild.insertAdjacentHTML('afterbegin', `<button class="beurtbalk" data-a="sluit">${wat}</button>`);
}
function tekenAlles(d) {
  if (S.f !== 'einde') delete app.dataset.e;
  if (S.f === 'lobby') { gevraagd = false; lobby(); return bladVers(); } if (S.f === 'einde') { if (!vorig || vorig.f !== 'einde') sluit(); return eindstand(); }
  const x = S.x; if (bezig && bezig !== x.id) bezig = null; if (!vorig || !vorig.x || vorig.x.id !== x.id) { Object.keys(keus).forEach(k => { if (k.replace(/^[ws]/, '') !== String(x.id)) delete keus[k]; }); if (x.k === 'loop' && x.a) { klaarLoop = nu() + 1540 - (S.dl - d); setTimeout(() => { if (S && S.x && S.x.id === x.id) paneel(); }, 1580); } aanZet(x); }
  document.body.classList.toggle('simpel', simpel()); skelet(); balk(); velden(); if (x.k === 'loop') lopen(d); else { S.vg.forEach(t => { pos[t] = S.tm[t].pos; }); pionnen(); } paneel(); stenen(d); groot(); klok($('.pan')); bladVers();
  if (!TV && !gevraagd && S.sp[pid] && mijn() == null) { gevraagd = true; teamBlad(); } // later binnen of nog geen team: meteen laten kiezen
}
N.wissel = wissel;
N.stand = a => { net = a; };
setInterval(tvKnopVers, 4000);
setInterval(() => { // verbinding weg of bank stil: laat het zien
  if (!code || !S || S.f === 'einde') return; const weg = !N.aan() || N.stilstand(), stil = !N.bank && nu() - N.laatst > 9000; const b = document.getElementById('toast');
  if (weg || stil) { b.className = 'smal'; b.textContent = weg ? (N.bank ? 'Geen verbinding. Het spel staat even stil…' : 'Verbinding kwijt. We proberen het opnieuw…') : 'Even wachten op de verbinding met het spel…'; b.hidden = false; b.dataset.n = 1; clearTimeout(tt); } else if (b.dataset.n) { delete b.dataset.n; b.hidden = true; }
}, 1500);

/* ---------- blad ---------- */
/* b is de soort: 'info' mag vanzelf dicht als jij iets moet doen, 'bouw' geldt alleen deze stap. vers tekent de inhoud opnieuw als de stand verandert. */
let bladUit = null, terugNaar = null, wachter = null;
const bladHtml = h => `<div role="dialog" aria-modal="true" aria-label="${esc((h.match(/<h2>([^<$]*)/) || [])[1] || 'Menu')}" tabindex="-1">${h}<button class="sec" data-a="sluit">Sluit</button></div>`;
function toonBlad(h, b = 'vraag', vers = null) {
  if (blad.hidden) { terugNaar = adres(document.activeElement); if (window.CloseWatcher) try { wachter = new CloseWatcher(); wachter.onclose = () => { wachter = null; sluit(); }; } catch (e) {} } // terugknop van Android sluit het blad
  blad.innerHTML = bladHtml(h); blad.dataset.b = b; blad.hidden = false; bladUit = vers; app.inert = true; blad.firstElementChild.focus({ preventScroll: true });
}
function sluit() { if (blad.hidden) return; blad.hidden = true; blad.innerHTML = ''; bladUit = null; app.inert = false; if (wachter) { const w = wachter; wachter = null; w.destroy(); } const e = terugNaar && app.querySelector(terugNaar); if (e) e.focus({ preventScroll: true }); }
function bladVers() { if (blad.hidden || !bladUit) return; const d = blad.firstElementChild, y = d.scrollTop, k = d.querySelector('.beurtbalk'); const t = document.createElement('div'); t.innerHTML = bladHtml(bladUit()); zet(d, (k ? k.outerHTML : '') + t.firstElementChild.innerHTML); d.scrollTop = y; }
const NOOT = '<p class="stil">Namen en keuzes lopen via openbare berichtenservers en verdwijnen binnen een dag. Een voornaam is genoeg.</p>';
const KORT = `<h2>Zo werkt het</h2><ul><li>De teams zijn om de beurt. Zie jij de knop <b>Gooi</b> op je telefoon, dan gooi jij voor je team. Elke beurt is dat iemand anders.</li><li>De pion van je team loopt en stopt op een plek. Is die van niemand, dan is hij nu van jullie. Is hij van een ander team, dan betalen jullie huur aan dat team.</li><li>Zijn alle teams geweest, dan komt er een minispel. Met zes teams of meer komt er ook een halverwege. Iedereen raadt of stemt, of één team doet een opdracht. Zo win je geld.</li><li>Aan het eind wint het team met het meeste geld.</li></ul>
  <details><summary>Goed om te weten</summary><ul><li>Langs het Dalstation krijg je 200, op het Zonneterras 100. Een valpartij kost 50.</li><li>Heb je alle pistes van een kleur, dan is de huur daar dubbel. In de laatste ronde is alle huur dubbel.</li><li>Is je geld op, dan speel je gewoon door.</li></ul></details>${NOOT}`;
const UITLEG = `<h2>Zo werkt het</h2><ul><li>Gooi, loop over de pistekaart en koop de plek waar je landt.</li><li>Is de plek van een ander, dan betaal je huur.</li><li>Met meer mensen in een team gooit elke beurt iemand anders. Over kopen stemmen jullie samen.</li><li>Na elke ronde doet iedereen tegelijk mee: schatten, stemmen of bieden. Met zes teams of meer ook halverwege.</li><li>Wie aan het eind het meeste geld en bezit heeft, wint.</li></ul>
  <details><summary>Meer regels</summary><ul><li>Voor je gooit mag je één hut of hotel bouwen. Dat levert meer huur op. Heb je alle pistes van een kleur, dan is de huur dubbel.</li><li>Heb je huur betaald, dan mag je de plek overnemen voor twee keer de waarde. Staat er een hotel, dan kan dat niet.</li><li>Langs het Dalstation krijg je 200. Gooi je dubbel, dan krijg je 50.</li><li>Boetes gaan in de pot. Wie op het Zonneterras landt, krijgt alles.</li><li>Heb je te weinig geld, dan gaan je goedkoopste plekken terug naar de bank. Je ligt er nooit uit.</li><li>Stemt je team gelijk, dan beslist wie gegooid heeft. Op de veiling telt het middelste bod van je team.</li><li>In de laatste ronde telt alle huur dubbel.</li></ul></details>${NOOT}`;
function menu() {
  const b = baas(); toonBlad(`<div class="lobkop"><div><p class="stil">Kamercode</p><p class="code" style="color:var(--nacht);font-size:64px">${esc(code)}</p></div><div class="qr">${qr(link())}</div></div><div class="menulijst">
    <button data-a="deel">Deel de link</button><button data-a="stand">Stand en plekken</button><button data-a="uitleg">Zo werkt het</button><button data-a="geluid"><span>Geluid</span><span>${geluid ? 'Aan' : 'Uit'}</span></button>
    ${b && S.f === 'spel' ? `<button data-a="${S.pz ? 'verder' : 'pauze'}">${S.pz ? 'Ga verder' : 'Pauze'}</button><button data-a="volgende">Sla deze stap over</button><button data-a="spelers">Spelers beheren</button><button data-a="stop">Stop en toon de eindstand</button>` : ''}<button data-a="verlaat">Verlaat het spel</button></div>`);
}
const standBlad = () => { const h = () => `<h2>Stand</h2>${S.vg.slice().sort((a, b) => R.totaal(S, b) - R.totaal(S, a)).map(t => `<div style="display:grid;grid-template-columns:40px 1fr auto;gap:10px;align-items:center">${B.pion(t).replace('class="pi', 'width="40" height="40" class="pi')}<div><h3>${wie(t)}</h3>${namen(t).length ? `<p>${namen(t).join(', ')}</p>` : ''}<p class="stil">${R.plekken(S, t).map(i => VELD[i].n + (S.lv[i] ? (S.lv[i] > 1 ? ' (hotel)' : ' (hut)') : '')).join(', ') || 'Nog geen plekken'}</p></div><div style="text-align:right"><h3>${f(R.totaal(S, t))}</h3>${simpel() ? '' : `<p class="stil">${f(S.tm[t].g)} geld</p>`}</div></div>`).join('')}`; toonBlad(h(), 'info', h); };
function veldBlad(i) {
  set(localStorage, 'bvdb-bordtip', '1'); const v = VELD[i], o = S.ez[i], T = { s: 'Kom je hier langs, dan krijg je 200.', k: 'Je trekt een sneeuwbalkaart. Dat kan alle kanten op.', o: 'Je team doet iets voor de zaal. De zaal stemt of het gelukt is.', e: simpel() ? 'Hier gebeurt niets.' : 'Land je hier gewoon, dan ben je alleen op bezoek.', z: simpel() ? 'Land je hier, dan krijg je 100.' : `Je krijgt de pot. Daar zit nu ${f(S.pot)} in.`, v: simpel() ? 'Je gaat naar de EHBO-post en betaalt 50.' : 'Je gaat naar de EHBO-post. Gooi dubbel of betaal 50 om weer mee te doen.' };
  toonBlad(v.p ? plekInfo(i, mijn()) + `<p>${o == null ? (simpel() ? `Nog vrij. Wie hier als eerste landt, krijgt hem. De huur is ${f(R.huur(S, i))}.` : `Nog vrij, kost ${v.p}.`) : `Van ${wie(o)}. De huur is nu ${f(R.huur(S, i))}.${simpel() ? '' : S.lv[i] === 2 ? ' Er staat een hotel, dus overnemen kan niet.' : ` Overnemen kost ${f(R.overname(S, i))}.`}`}</p>` : `<div class="plek">${B.veldSvg(i)}<h2>${v.n}</h2><p>${T[v.s]}</p></div>`, 'info');
}
const bouwBlad = () => { const t = mijn(); toonBlad(`<h2>Wat ga je bouwen?</h2><div class="bouwlijst">${R.kanBouwen(S, t).map(i => { const lv = R.niveau(S, i), k = R.bouwprijs(i, lv), d = R.setje(S, i) ? 2 : 1, h = p => Math.round(VELD[i].p * p / 10) * 10 * d; return `<button data-a="bouw" data-i="${i}" ${k > S.tm[t].g ? 'disabled' : ''}>${B.veldSvg(i)}<span>${lv ? 'Hotel' : 'Hut'} op ${VELD[i].n}<small>Huur van ${h([.35, .8][lv])} naar ${h([.8, 1.5][lv])}</small></span>${geld(k)}</button>`; }).join('')}</div>`, 'bouw'); };
const spelersBlad = () => { const h = () => `<h2>Spelers</h2><div class="menulijst">${Object.entries(S.sp).map(([p, o]) => `<button data-a="eruit" data-p="${esc(p)}" ${p === R.leider(S) ? 'disabled' : ''}><span>${esc(o.n)}${o.t != null ? `, ${PION[o.t].n}` : ''}${o.on ? '' : ' (offline)'}</span><span>${p === R.leider(S) ? 'Spelleider' : 'Verwijder'}</span></button>`).join('')}</div>`; toonBlad(h(), 'vraag', h); };
const teamBlad = () => toonBlad(`<h2>Kies een team</h2><div class="bouwlijst">${teTonen().map(t => `<button data-a="team" data-t="${t}">${B.pion(t).replace('class="pi', 'width="52" height="52" class="pi')}<span>${PION[t].n}<small>${S.tm[t] ? `Speel mee met ${en(R.leden(S, t).map(([, q]) => esc(q.n))) || 'dit team'}` : `Nieuw team, begint met ${f(R.START)}`}</small></span><span></span></button>`).join('')}</div>${meerKnop()}`);
async function deel() { const d = { title: 'Baas van de Berg', text: `Speel mee met Baas van de Berg! Kamercode ${code}`, url: link() }; try { if (navigator.share) return await navigator.share(d); } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(link()); toast('Link gekopieerd'); } catch (e) { toast(link()); } }

/* ---------- tikken ---------- */
document.addEventListener('click', e => {
  if (e.target === blad) return sluit(); const v = e.target.closest('.veld'); if (v && S && S.f === 'spel') return veldBlad(+v.dataset.i);
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a, x = S && S.x;
  switch (a) {
    case 'nieuw': return void nieuwSpel(); case 'mee': return void meedoen(hintCode || document.getElementById('kc').value); case 'anders': hintCode = null; return begin();
    case 'tv': location.href = BASIS + '?tv' + (code ? '#' + code : ''); return; case 'uitleg': return toonBlad(simpel() ? KORT : UITLEG, 'info'); case 'sluit': return sluit(); case 'menu': return menu(); case 'stand': return standBlad(); case 'deel': return void deel();
    case 'geluid': geluid = !geluid; set(localStorage, 'bvdb-geluid', geluid ? '1' : '0'); if (geluid) { audio(); setTimeout(SND.beurt, 150); } return blad.hidden && S.f === 'lobby' ? lobby() : menu();
    case 'tvgeluid': if (b.dataset.v !== 'blok') { geluid = !geluid; set(localStorage, 'bvdb-geluid-tv', geluid ? '1' : '0'); } if (geluid) { audio(); setTimeout(SND.beurt, 150); } return void setTimeout(tvKnopVers, 200);
    case 'vol': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); return;
    case 'team': { const t = +b.dataset.t; sluit(); const w = S.f === 'lobby' && mijn() === t ? null : t, k = teamKeus = {}; let n = 0; const g = () => { if (teamKeus !== k || !S || (n && mijn() === w) || n > 16) return; n++; if (n === 3) toast('Even geduld, je keuze komt zo door.'); hoi({ t: w }); setTimeout(g, 1800); }; g(); return; } case 'kiesteam': return teamBlad(); case 'meer': meerTeams = true; return S.f === 'lobby' ? lobby() : teamBlad();
    case 'duur': return beheer('cfg', { cfg: { min: +b.dataset.m } }); case 'soort': return beheer('cfg', { cfg: { simpel: b.dataset.v === '1' } }); case 'acts': return beheer('cfg', { cfg: { act: !S.cfg.act } }); case 'start': return beheer('start'); case 'opnieuw': return beheer('opnieuw');
    case 'pauze': sluit(); return beheer('pauze'); case 'verder': sluit(); return beheer('verder'); case 'volgende': sluit(); return beheer('volgende', { x: x.id }); case 'spelers': return spelersBlad(); case 'eruit': { const o = S.sp[b.dataset.p]; if (!o) return; return toonBlad(`<h2>${esc(o.n)} verwijderen?</h2><p>${esc(o.n)} kan met de code weer meedoen.</p><button class="sign" data-a="eruitja" data-p="${esc(b.dataset.p)}">Verwijder ${esc(o.n)}</button>`); } case 'eruitja': sluit(); return beheer('eruit', { wie: b.dataset.p });
    case 'stop': return toonBlad('<h2>Nu stoppen?</h2><p>Het spel eindigt meteen en iedereen ziet de eindstand.</p><button class="sign" data-a="stopja">Stop en toon de eindstand</button>'); case 'stopja': sluit(); return beheer('stop');
    case 'verlaat': if (S && S.f === 'einde') return weg(); return toonBlad('<h2>Spel verlaten?</h2><p>Je kunt later met dezelfde code weer meedoen.</p><button class="sign" data-a="verlaatja">Verlaat het spel</button>'); case 'verlaatja': return weg();
  }
  if (!x || S.f !== 'spel') return;
  switch (a) {
    case 'ja': case 'nee': if (R.stemt(S)) { keus[x.id] = a; stuur({ a }, () => (S.x[a] || []).includes(pid)); tril(30); return paneel(true); } return actie({ a });
    case 'gooi': return werp(); case 'uitkopen': case 'ok': case 'klaar': case 'sla': return actie({ a }); case 'bouwlijst': return bouwBlad(); case 'bouw': sluit(); return actie({ a, i: +b.dataset.i });
    case 'jury': keus[x.id] = +b.dataset.v; stuur({ a, v: +b.dataset.v }, () => S.x.in.includes(pid)); return paneel(true);
    case 'min': case 'plus': { if (gehouden) { gehouden = false; return; } const sl = document.getElementById('sl'); return schuif(+sl.value + (a === 'plus' ? 1 : -1) * +sl.step); }
    case 'schat': case 'bod': { const v = +document.getElementById('sl').value, n = a === 'bod' ? Math.min(v, S.tm[mijn()].g) : v; keus[x.id] = keus['w' + x.id] = n; stuur({ a, n }, () => S.x.in.includes(pid)); tril(30); return groot(); }
    case 'kies': { const z = +b.dataset.z; keus[x.id] = z; stuur({ a: 'stem', t: z }, () => S.x.in.includes(pid)); tril(30); return groot(); }
  }
});
/* min en plus ingedrukt houden: steeds sneller */
let houd = 0, gehouden = false; const los = () => { clearTimeout(houd); houd = 0; };
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-a="min"],[data-a="plus"]'); los(); gehouden = false; if (!b) return; let n = 0;
  const g = () => { const sl = document.getElementById('sl'); if (!sl || !b.isConnected) return; gehouden = true; n++; const st = +sl.step, m = Math.max(st, (sl.max - sl.min) / 60); schuif(+sl.value + (b.dataset.a === 'plus' ? 1 : -1) * Math.min(m, st * (n < 12 ? 1 : n < 26 ? 5 : n < 42 ? 20 : 100))); houd = setTimeout(g, 75); }; houd = setTimeout(g, 420);
});
['pointerup', 'pointercancel', 'blur'].forEach(n => window.addEventListener(n, los));
document.addEventListener('contextmenu', e => { if (e.target.closest('.regel button')) e.preventDefault(); });
document.addEventListener('input', e => { if (e.target.id === 'sl') schuif(+e.target.value); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !blad.hidden) sluit(); if (e.key === 'Enter' && e.target.id === 'nm') { const kc = document.getElementById('kc'); if (hintCode) meedoen(hintCode); else if (kc && kc.value.length === 4) meedoen(kc.value); else e.target.blur(); }
  const v = e.target.closest && e.target.closest('.veld'); if (v) { const i = +v.dataset.i, st = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); veldBlad(i); } else if (st) { e.preventDefault(); const n = document.querySelector(`.veld[data-i="${(i + st + 24) % 24}"]`); v.setAttribute('tabindex', -1); n.setAttribute('tabindex', 0); n.focus(); } } if (e.key === 'Enter' && e.target.id === 'kc') meedoen(e.target.value);
});
function weg() { sluit(); N.uit(); set(sessionStorage, 'bvdb-code', null); hintCode = null; begin(); }

/* ---------- start ---------- */
N.verbind();
const uitLink = (location.hash.match(/^#([A-Za-z]{4})$/) || [])[1], was = get(sessionStorage, 'bvdb-code') || (uitLink && get(localStorage, 'bvdb-laatste') === uitLink.toUpperCase() ? uitLink.toUpperCase() : null);
if (uitLink && (TV || (naam && was === uitLink.toUpperCase()))) meedoen(uitLink); else { hintCode = uitLink && !TV ? uitLink.toUpperCase() : null; begin(); }
window.addEventListener('hashchange', () => { const m = location.hash.match(/^#([A-Za-z]{4})$/); if (m && m[1].toUpperCase() !== code) { if (code) N.uit(); hintCode = m[1].toUpperCase(); TV ? meedoen(hintCode) : begin(); if (hintCode) history.replaceState(null, '', '#' + hintCode); } });
})();
