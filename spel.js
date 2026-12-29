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
let teamKeus = null, keus = {}, bezig = null, pos = {}, loopId = 0, klaarLoop = 0, geluid = TV ? true : get(localStorage, 'bvdb-geluid') === '1', slot = null, hintCode = null;
const ik = () => (S && S.sp[pid]) || null, mijn = () => { const p = ik(); return p && p.t != null ? p.t : null; };
const baas = () => !!S && (S.baas === pid || (N.bank && !(S.sp[S.baas] && S.sp[S.baas].on)));
const wie = t => esc(R.naam(S, t));
const solo = t => R.leden(S, t).length < 2;

/* ---------- melding, geluid, trillen ---------- */
let tt = 0; const toast = m => { const e = document.getElementById('toast'); e.textContent = m; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 3600); };
let ac = null; const audio = () => { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} if (ac && ac.state === 'suspended') ac.resume(); };
document.addEventListener('pointerdown', () => { if (geluid) audio(); }, { passive: true });
document.addEventListener('click', () => { if (geluid) audio(); if (code) wakkerBlijven(); });
function toon(fr, t0, dur, v = .12, type = 'triangle', naar) { if (!geluid || !ac || ac.state !== 'running') return; const t = ac.currentTime + t0, o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(fr, t); if (naar) o.frequency.exponentialRampToValueAtTime(naar, t + dur); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + dur); }
const SND = { rol: () => { for (let i = 0; i < 8; i++) toon(180 + Math.random() * 160, i * .1, .06, .16, 'square'); }, stap: () => toon(520, 0, .07, .07), kassa: () => { toon(880, 0, .12); toon(1320, .1, .25); }, huur: () => toon(300, 0, .4, .14, 'sawtooth', 120), kaart: () => { toon(660, 0, .1); toon(990, .1, .1); toon(1320, .2, .25); }, val: () => toon(900, 0, .9, .16, 'sine', 90), beurt: () => { toon(784, 0, .15); toon(1046, .14, .3); }, moment: () => [523, 659, 784, 1046].forEach((x, i) => toon(x, i * .11, .28, .14)), win: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((x, i) => toon(x, i * .14, .4, .16)) };
const tril = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
async function wakkerBlijven() { try { if (!slot && navigator.wakeLock) { slot = await navigator.wakeLock.request('screen'); slot.addEventListener('release', () => { slot = null; }); } } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && code) { wakkerBlijven(); hoi(); } });

/* ---------- naar de bank ---------- */
const hoi = extra => { if (code) N.lokaal(TV ? { a: 'hi', tv: 1 } : { a: 'hi', n: naam, ...extra }); };
N.hoi = hoi; setInterval(() => { if (S || zoekt) hoi(); }, 6000);
/* Versturen tot het aankomt: zolang dezelfde stap openstaat en het nog niet verwerkt is, nog een keer. */
function stuur(c, klaar) {
  const x = S.x.id, o = { ...c, x }; let n = 0; if (!N.aan() && !N.bank) toast('Even geen internet. Je keuze wordt verstuurd zodra het kan.');
  const g = () => { if (!S || !S.x || S.x.id !== x || (n && klaar && klaar()) || n > 7) return; n++; N.lokaal(o); setTimeout(g, 1800); }; g();
}
const actie = c => { if (bezig === S.x.id) return; bezig = S.x.id; stuur(c); paneel(true); setTimeout(() => { if (S && S.x && bezig === S.x.id) { bezig = null; paneel(true); } }, 5000); };
const GEDAAN = { pauze: () => S.pz, verder: () => !S.pz, start: () => S.f !== 'lobby', stop: () => S.f === 'einde', opnieuw: () => S.f === 'lobby' };
function beheer(d, extra) { let n = 0; const g = () => { if (!S || (n && (!GEDAAN[d] || GEDAAN[d]())) || n > 9) return; n++; N.lokaal({ a: 'baas', d, ...extra }); setTimeout(g, 2000); }; g(); }

/* ---------- begin ---------- */
const qr = url => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ scalable: true, margin: 0 }); };
const link = () => BASIS + '#' + code;
const panorama = '<svg class="panorama" viewBox="-90 0 860 700" preserveAspectRatio="xMidYMin slice" aria-hidden="true">' + B.berg() + '</svg>';
function begin(m) {
  S = null; code = null; vorig = null; zoekt = 0; history.replaceState(null, '', location.pathname + location.search + (hintCode ? '#' + hintCode : ''));
  const h = hintCode;
  app.innerHTML = `<main class="begin"><div class="held">${panorama}<h1><span>Baas</span><span>van de</span><span>Berg</span></h1></div><div class="in">
    ${TV ? `<h2>Groot scherm</h2><p>Vul de kamercode in. Dan verschijnt hier het bord voor iedereen.</p><div class="rijtje"><input id="kc" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="Kamercode" aria-label="Kamercode" value="${esc(h || '')}"><button class="sign" data-a="mee">Toon bord</button></div>`
    : `<p>${h ? `Je bent uitgenodigd voor kamer <b>${esc(h)}</b>. Vul je naam in en doe mee.` : 'Koop pistes, int huur en word het rijkste team van de berg. Iedereen speelt op zijn eigen telefoon.'}</p>
    <input id="nm" maxlength="14" autocomplete="given-name" placeholder="Je naam" aria-label="Je naam" value="${esc(naam)}">
    ${h ? `<button class="sign" data-a="mee">Doe mee met ${esc(h)}</button><div class="of"><button class="link" data-a="anders">Andere code of nieuw spel</button></div>`
    : `<button class="sign" data-a="nieuw">Nieuw spel</button><div class="rijtje"><input id="kc" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="Kamercode" aria-label="Kamercode"><button class="sec" data-a="mee" style="width:auto">Doe mee</button></div><div class="of"><button class="link" data-a="uitleg">Zo werkt het</button><button class="link" data-a="tv">Groot scherm voor tv of laptop</button></div>`}`}
    <p class="fout" role="alert" ${m ? '' : 'hidden'}>${esc(m || '')}</p></div></main>`;
}
const leesNaam = () => { const i = document.getElementById('nm'); if (!i) return true; naam = i.value.replace(/\s+/g, ' ').trim().slice(0, 14); if (!naam) { i.focus(); toast('Vul eerst je naam in'); return false; } set(localStorage, 'bvdb-naam', naam); return true; };
async function nieuwSpel() {
  if (!leesNaam()) return; if (!await verbonden()) return;
  const L = 'ABCDEFGHJKLMNPRSTUVWXZ'; let c; for (let i = 0; i < 5; i++) { c = Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join(''); if (await N.vrij(c)) break; }
  const s = R.nieuw(c); s.baas = pid; R.erbij(s, pid, naam, null); binnen(c); N.maak(c, s);
}
async function verbonden() { for (let i = 0; i < 60; i++) { if (N.aan()) return true; if (i === 4) toast('Verbinden…'); await new Promise(r => setTimeout(r, 200)); } toast('Geen verbinding met het internet. Controleer je wifi en probeer het opnieuw.'); return false; }
function binnen(c) { code = c; zoekt = nu(); S = null; vorig = null; pos = {}; hintCode = null; set(sessionStorage, 'bvdb-code', c); set(localStorage, 'bvdb-laatste', c); history.replaceState(null, '', location.pathname + location.search + '#' + c); wakkerBlijven(); }
async function meedoen(c) {
  c = String(c || '').toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return toast('Een kamercode heeft vier letters'); if (!leesNaam()) return;
  if (!TV && N.ik === pid) { binnen(c); if (N.terug(c)) { wissel(N.S, N.S.dl); return; } } else binnen(c);
  zoekScherm(); N.binnen(c); hoi({ weer: 1 }); setTimeout(() => { if (code === c && !S) { N.uit(); hintCode = null; begin(`Kamer ${c} is niet gevonden. Klopt de code, en staat het spel bij de maker nog open?`); } }, 14000);
}
const zoekScherm = () => { app.innerHTML = `<p class="laad">Kamer ${esc(code)} zoeken…</p>`; };

/* ---------- lobby ---------- */
function teamKnop(t) { const l = R.leden(S, t), m = mijn() === t; return `<button class="team ${m ? 'mijn' : ''} ${l.length ? 'vol' : ''}" ${TV ? 'disabled' : `data-a="team" data-t="${t}" aria-pressed="${m}"`}>${B.pion(t)}<span><b>${PION[t].n}</b><span class="wie">${l.length ? l.map(([, p]) => esc(p.n)).join(', ') : 'Nog vrij'}</span></span></button>`; }
function lobby() {
  const nt = PION.filter((_, t) => R.leden(S, t).length).length, los = Object.values(S.sp).filter(p => p.t == null), b = baas();
  if (TV) { app.innerHTML = `<main class="tvlobby"><div><h1>Baas van de Berg</h1><div class="qr">${qr(link())}</div><p>Scan de code met je camera, of ga naar<br><b>${esc(BASIS.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</b></p></div><div><p>Kamercode</p><p class="code">${esc(code)}</p><div class="teams">${PION.map((_, t) => teamKnop(t)).join('')}</div></div></main>`; return; }
  const y = scrollY;
  app.innerHTML = `<main class="lobby"><section class="lobkop"><div><p>Kamercode</p><p class="code">${esc(code)}</p></div><div class="qr">${qr(link())}</div><button class="sec" data-a="deel">Deel de link met je groep</button></section>
    <section><h2>${mijn() == null ? 'Kies een pion' : 'Je speelt met ' + esc(PION[mijn()].n)}</h2><p class="stil">Kies je dezelfde pion als een ander, dan zijn jullie samen een team.</p><div class="teams">${PION.map((_, t) => teamKnop(t)).join('')}</div>${los.length ? `<p class="stil" style="margin-top:12px">Nog geen pion: ${los.map(p => esc(p.n)).join(', ')}</p>` : ''}</section>
    ${b ? `<section><h3>Hoe lang spelen jullie?</h3><div class="keus">${[20, 30, 45].map(m => `<button data-a="duur" data-m="${m}" aria-pressed="${S.cfg.min === m}">${m} minuten</button>`).join('')}</div></section>
    <section><button class="vink" role="switch" aria-checked="${S.cfg.act}" data-a="acts"><span><b>Opdrachten voor de zaal</b><br><span class="stil">Een team zingt, speelt of danst iets en de rest stemt of het gelukt is.</span></span><span class="schuif"></span></button></section>
    <section><h3>Bord op een groot scherm</h3><p class="stil">Open op een tv of laptop ${esc(BASIS.replace(/^https?:\/\//, ''))} en kies Groot scherm. De code is ${esc(code)}.</p></section>` : `<p class="stil">${S.sp[S.baas] ? esc(S.sp[S.baas].n) : 'De spelleider'} start het spel. Duur: ${S.cfg.min} minuten.</p>`}
    <div class="of"><button class="link" data-a="uitleg">Zo werkt het</button>${b ? '<button class="link" data-a="spelers">Spelers beheren</button>' : ''}<button class="link" data-a="verlaat">Verlaat de kamer</button></div></main>
    ${b ? `<div class="vast"><button class="sign" data-a="start" ${nt < 2 ? 'disabled' : ''}>${nt < 2 ? 'Minstens twee pionnen nodig' : `Start met ${nt} teams`}</button></div>` : ''}`;
  scrollTo(0, y);
}

/* ---------- speelscherm ---------- */
const MENU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>';
function skelet() {
  if ($('.spel')) return;
  app.innerHTML = TV ? '<main class="spel"><div class="kaart"><div class="b"></div><div class="stenen" hidden></div></div><div class="top"></div><div class="pan"></div><div class="lijst"></div><div class="meedoen"></div><div class="groot" hidden></div></main>'
    : '<main class="spel"><div class="top"></div><div class="stand"></div><div class="kaart"><div class="b"></div><div class="stenen" hidden></div></div><div class="pan"></div><div class="groot" hidden></div></main>';
  const b = $('.kaart .b'); b.style.height = '100%'; B.maak(b); pos = {}; panKey = grootKey = '';
  if (TV) $('.meedoen').innerHTML = `<div class="qr">${qr(link())}</div><div><p>Later binnen? Scan en doe mee.</p><p class="code">${esc(code)}</p></div>`;
}
const orde = () => S.vg.slice().sort((a, b) => a - b);
function balk() {
  const t = mijn(), min = Math.max(0, Math.ceil(S.cfg.min - S.ms / 60000));
  if (TV) $('.top').innerHTML = `<b>Ronde ${S.r}</b><b style="flex:none">${S.laatste ? 'Laatste ronde, dubbele huur' : `Nog ongeveer ${min} min`}</b>`;
  else $('.top').innerHTML = t != null && S.tm[t] ? `${B.pion(t)}<b>${wie(t)}</b>${geld(S.tm[t].g)}<button class="menu" data-a="menu" aria-label="Menu">${MENU}</button>` : `<b>Je kijkt mee</b><button class="link" data-a="kiesteam">Kies een team</button><button class="menu" data-a="menu" aria-label="Menu">${MENU}</button>`;
  const cel = (t, u) => { const T = S.tm[t], nuu = S.x && S.x.t === t; let d = ''; if (vorig && vorig.tm[t] && vorig.tm[t].g !== T.g) { const n = T.g - vorig.tm[t].g; d = `<span class="plus ${n < 0 ? 'min' : ''}">${n > 0 ? '+' : '−'}${f(Math.abs(n))}</span>`; } return `<div class="st ${nuu ? 'nu' : ''} ${R.online(S, t) ? '' : 'weg'}" data-st="${t}">${B.pion(t)}${u ? `<span>${wie(t)}</span>` : ''}<span class="g">${f(T.g)}</span>${d}</div>`; };
  const el = $(TV ? '.lijst' : '.stand'), sl = TV ? S.vg.slice().sort((a, b) => R.totaal(S, b) - R.totaal(S, a)) : orde();
  const oud = [...el.querySelectorAll('.plus')].filter(p => nu() - (+p.dataset.t || 0) < 2000).map(p => [p.parentNode.dataset.st, p]);
  el.innerHTML = sl.map(t => cel(t, TV)).join(''); el.querySelectorAll('.plus').forEach(p => { p.dataset.t = nu(); });
  oud.forEach(([t, p]) => { const c = el.querySelector(`[data-st="${t}"]`); if (c && !c.querySelector('.plus')) c.append(p); });
}
function velden() {
  const x = S.x, hier = x && x.t != null && S.tm[x.t] && x.k !== 'loop' ? S.tm[x.t].pos : -1;
  document.querySelectorAll('.veld').forEach(v => {
    const i = +v.dataset.i, o = S.ez[i], lv = S.lv[i] || 0; v.classList.toggle('hier', i === hier || (x && x.k === 'bod' && x.i === i));
    v.querySelector('.ring').setAttribute('stroke', o == null ? 'none' : PION[o].c); const k = o + '-' + lv, gb = v.querySelector('.gb');
    if (gb.dataset.k !== k) { gb.dataset.k = k; gb.innerHTML = lv ? (lv > 1 ? B.HOTEL : B.HUT) : ''; }
  });
  $('.pot text').textContent = 'pot ' + f(S.pot);
}
function pionnen(hop) {
  const g = $('.pions'); if (!g) return; const per = {}; S.vg.forEach(t => { if (pos[t] == null) pos[t] = S.tm[t].pos; (per[pos[t]] = per[pos[t]] || []).push(t); });
  S.vg.forEach(t => {
    let e = g.querySelector(`[data-t="${t}"]`); if (!e) { e = document.createElementNS('http://www.w3.org/2000/svg', 'g'); e.setAttribute('class', 'pn'); e.dataset.t = t; e.innerHTML = `<circle r="29" fill="${PION[t].c}"/><g fill="#fff" style="--t:${PION[t].c}" transform="translate(-20 -20) scale(.83)">${B.PIC[t]}</g>`; g.append(e); }
    const l = per[pos[t]], actief = S.x && S.x.t === t, [px, py] = B.plek(pos[t], l.indexOf(t), l.length);
    e.style.transform = `translate(${px}px,${py - (hop === t ? 16 : 0)}px) scale(${actief ? 1.2 : 1})`; e.classList.toggle('nu', actief); if (actief && g.lastChild !== e && !hop) g.append(e);
  });
}
const steen = n => { const p = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[n]; return Array.from({ length: 9 }, (_, i) => `<i style="visibility:${p.includes(i) ? 'visible' : 'hidden'}"></i>`).join(''); };
function stenen(d) {
  const x = S.x, el = $('.stenen'), aan = x.a && (x.k === 'loop' || x.k === 'uit'); el.hidden = !aan; if (!aan || el.dataset.x === String(x.id)) return; el.dataset.x = x.id;
  const vast = () => { el.innerHTML = `<div class="steen">${steen(x.a)}</div><div class="steen">${steen(x.b)}</div>`; };
  if (x.k === 'uit' || d < S.dl - 1200) return vast();
  SND.rol(); el.innerHTML = '<div class="steen rol"></div><div class="steen rol"></div>'; const t0 = nu(), iv = setInterval(() => { if (!S || !S.x || S.x.id !== x.id) return clearInterval(iv); if (nu() - t0 > 950) { clearInterval(iv); vast(); return; } el.querySelectorAll('.steen').forEach(s => { s.innerHTML = steen(1 + Math.floor(Math.random() * 6)); }); }, 90);
}
function lopen(d) { // de pion stapt van veld naar veld
  const x = S.x; if (loopId === x.id) return; loopId = x.id; const id = x.id, n = Math.abs(x.st), r = x.st < 0 ? -1 : 1, over = S.dl - d; let k = 0; pos[x.t] = x.van; pionnen();
  const t0 = (x.a ? 1450 : 450) - over, zet = () => { if (!S || !S.x || S.x.id !== id || k >= n) { return; } k++; pos[x.t] = (x.van + r * k + 48) % 24; pionnen(k < n ? x.t : null); SND.stap(); setTimeout(zet, 230); };
  if (over > 2500) { pos[x.t] = x.naar; pionnen(); } else setTimeout(zet, Math.max(0, t0));
}

/* ---------- paneel onder het bord ---------- */
let panKey = '', grootKey = '';
const klokje = '<div class="klok"><i></i></div>';
function klok(el) { const i = el.querySelector('.klok i'); if (!i) return; const r = Math.max(0, eind - nu()), k = S.dl ? Math.min(1, r / Math.max(S.dl, r)) : 0; i.getAnimations().forEach(a => a.cancel()); i.style.transform = `scaleX(${k})`; if (!S.pz && r) i.animate([{ transform: `scaleX(${k})` }, { transform: 'scaleX(0)' }], { duration: r, fill: 'forwards' }); }
const teken = (a, t, extra = '', uit = false) => `<button class="sign" data-a="${a}" ${uit || bezig === S.x.id ? 'disabled' : ''}><span>${t}</span>${extra}</button>`;
const tweede = (a, t, uit = false) => `<button class="sec" data-a="${a}" ${uit || bezig === S.x.id ? 'disabled' : ''}>${t}</button>`;
function plekInfo(i, mt) {
  const v = VELD[i], l = v.g === 'lift', zelfde = R.PLEK.filter(j => VELD[j].g === v.g), nm = mt == null ? 0 : zelfde.filter(j => S.ez[j] === mt).length;
  const h = p => Math.round(v.p * p / 10) * 10;
  return `<div class="plek">${B.veldSvg(i)}<h2>${v.n}</h2><p class="stil">${GROEP[v.g].n}${mt != null && nm ? `, ${solo(mt) ? 'je hebt' : 'jullie hebben'} er al ${nm} van de ${zelfde.length}` : `, ${zelfde.length} in totaal`}</p></div><p class="huren">${l ? 'Huur <span><b>60</b> bij één</span><span><b>130</b> bij twee</span><span><b>240</b> bij drie</span>' : `Huur <span><b>${h(.35)}</b> kaal</span><span><b>${h(.8)}</b> met hut</span><span><b>${h(1.5)}</b> met hotel</span>`}</p>`;
}
function inhoud() {
  const x = S.x, t = x.t, m = !TV && t === mijn() && t != null, w = t != null ? wie(t) : '', een = t != null && solo(t), voor = x.voor ? `<p class="voor">${esc(x.voor)}</p>` : '';
  const kijk = `<h2>${w} ${een ? 'is' : 'zijn'} aan de beurt</h2>`;
  switch (x.k) {
    case 'start': { const p = mijn() != null ? R.plekken(S, mijn())[0] : null; return `<h2>Daar gaan we!</h2><p>Elk team begint met ${f(R.START)} en één plek op de berg.${p != null ? ` ${solo(mijn()) ? 'Jij krijgt' : 'Jullie krijgen'} <b>${VELD[p].n}</b>.` : ''}</p><p>${wie(S.vg[0])} ${solo(S.vg[0]) ? 'begint' : 'beginnen'}.</p>`; }
    case 'laatste': return '<h2>Laatste ronde!</h2><p>Alle huur telt nu dubbel. Daarna tellen we het geld en alle plekken bij elkaar op.</p>';
    case 'gooi': { if (!m) return kijk + (x.ge != null ? `<p>Er is gebouwd op ${VELD[x.ge].n}.</p>` : ''); const b = R.kanBouwen(S, t).filter(i => R.bouwprijs(i, R.niveau(S, i)) <= S.tm[t].g); return `<h2>${een ? 'Jij bent' : 'Jullie zijn'} aan de beurt</h2>${x.ge != null ? `<p>Gebouwd op ${VELD[x.ge].n}.</p>` : S.tm[t].pas ? '<p>De volgende huur is gratis.</p>' : ''}<div class="knoppen ${b.length && x.ge == null ? 'twee' : ''}">${teken('gooi', 'Gooi')}${b.length && x.ge == null ? tweede('bouwlijst', 'Eerst bouwen') : ''}</div>`; }
    case 'ehbo': return m ? `<h2>In de EHBO-post</h2><p>Gooi dubbel, of betaal 50 en ga meteen verder.</p><div class="knoppen twee">${teken('uitkopen', 'Betaal', geld(50), S.tm[t].g < 50)}${tweede('gooi', 'Gooi dubbel')}</div>` : `<h2>${w} ${een ? 'ligt' : 'liggen'} in de EHBO-post</h2><p>Dubbel gooien of 50 betalen.</p>`;
    case 'loop': return x.a ? (nu() < klaarLoop ? `<h2>${w} ${een ? 'gooit' : 'gooien'}…</h2>` : `<h2>${w} ${een ? 'gooit' : 'gooien'} ${x.a + x.b}</h2><p>${x.dub ? '<b class="voor">Dubbel! 50 erbij. </b>' : ''}Op weg naar ${VELD[x.naar].n}.</p>`) : `<h2>Op weg naar ${VELD[x.naar].n}</h2>`;
    case 'koop': return voor + plekInfo(x.i, t) + (m ? `<div class="knoppen twee">${teken('ja', 'Koop', geld(VELD[x.i].p))}${tweede('nee', 'Laat gaan')}</div>` : `<p style="margin-top:8px">${w} ${een ? 'kan' : 'kunnen'} dit kopen voor ${VELD[x.i].p}.</p>`);
    case 'thuis': { const wat = R.niveau(S, x.i) ? 'hotel' : 'hut'; return `${voor}<h2>${m ? 'Thuis' : `${w} ${een ? 'is' : 'zijn'} thuis`} op ${VELD[x.i].n}</h2><p>Hier bouw je vandaag voor de halve prijs een ${wat}.</p>${m ? `<div class="knoppen twee">${teken('ja', 'Bouw', geld(x.pr))}${tweede('nee', 'Nu niet')}</div>` : ''}`; }
    case 'over': return `<h2 ${x.m.length > 64 ? 'class="lang"' : ''}>${esc(x.m)}</h2>${m ? `<p>${een ? 'Wil je' : 'Willen jullie'} deze plek zelf hebben?</p><div class="knoppen twee">${teken('ja', 'Neem over', geld(x.prijs))}${tweede('nee', 'Laat maar')}</div>` : `<p>${w} ${een ? 'mag' : 'mogen'} de plek overnemen voor ${f(x.prijs)}.</p>`}`;
    case 'kaart': return `${voor}<p class="stil">Sneeuwbalkaart voor ${w}</p><p class="citaat">${esc(KAART[x.c].t)}</p>${m ? `<div class="knoppen">${teken('ok', 'Oké')}</div>` : ''}`;
    case 'act': return `${voor}<p class="stil">Opdracht voor ${w}, goed voor 200</p><p class="citaat">${esc(OPDRACHT[x.c])}</p>${m ? `<div class="knoppen twee">${teken('klaar', 'Gedaan')}${tweede('sla', 'Sla over')}</div>` : ''}`;
    case 'jury': return `<h2>Is het ${w} gelukt?</h2><p class="stil">${esc(OPDRACHT[x.c])}</p>${m || TV || mijn() == null ? `<p>De zaal stemt. ${x.in.length} van de ${R.verwacht(S).length} stemmen binnen.</p>` : `<div class="knoppen" style="grid-template-columns:1fr 1fr">${['Gelukt', 'Niet gelukt'].map((n, i) => `<button class="${i ? 'sec' : 'sign'}" data-a="jury" data-v="${1 - i}" ${keus[x.id] != null ? 'disabled' : ''}>${n}</button>`).join('')}</div>${keus[x.id] != null ? '<p>Je stem is binnen.</p>' : ''}`}`;
    case 'uit': return `<p class="stil">${w}</p><h2 ${x.m.length > 84 ? 'class="lang"' : ''}>${esc(x.m)}</h2>`;
  }
  return '';
}
function paneel(dwing) {
  const x = S.x, el = $('.pan'); if (!el) return;
  const key = [x.id, bezig === x.id, keus[x.id], x.k === 'jury' ? x.in.length : '', x.k === 'loop' ? nu() < klaarLoop : '', mijn(), S.pz, x.t != null ? R.naam(S, x.t) : ''].join();
  if (key === panKey && !dwing) return; panKey = key;
  if (S.pz) { el.innerHTML = `<h2>Pauze</h2><p>${baas() ? 'Klaar om verder te gaan?' : 'De spelleider zet het spel zo weer aan.'}</p>${baas() && !TV ? '<div class="knoppen"><button class="sign" data-a="verder">Ga verder</button></div>' : ''}`; return; }
  const heeftKlok = !['loop', 'uit', 'start', 'laatste'].includes(x.k); el.innerHTML = (heeftKlok ? klokje : '') + inhoud() + (['gooi', 'loop', 'laatste', 'koop', 'ehbo'].includes(x.k) && S.log.length ? `<div class="logboek">${S.log.slice(-3).reverse().map(l => `<div>${B.pion(l.t)}<span>${wie(l.t)}: ${esc(l.m)}</span></div>`).join('')}</div>` : ''); klok(el);
}

/* ---------- groepsmoment en uitslag ---------- */
const MOM = { schat: 'Iedereen schat', bod: 'Veiling', stem: 'De zaal stemt', gevecht: 'Sneeuwballengevecht' };
const binnenRij = () => { const x = S.x, per = x.k === 'bod' || x.k === 'gevecht'; return `<div class="binnen" aria-label="Al klaar">${orde().map(t => B.pion(t, (per ? x.in.includes(t) : (l => l.length && l.every(([p]) => x.in.includes(p)))(R.leden(S, t).filter(([, p]) => p.on))) ? 'ja' : '')).join('')}</div>`; };
const jaar = (q, n) => (q.j ? String(Math.round(n * 10) / 10).replace('.', ',') : f(n));
function moment() {
  const x = S.x, t = mijn(), doe = !TV && t != null && S.tm[t], id = x.id, k = keus[id], kop = `<div class="klok" style="position:relative"><i></i></div><p class="soort">${MOM[x.k]}</p>`;
  if (x.k === 'schat') {
    const q = VRAAG[x.q], v = keus['w' + id] == null ? Math.round((q.l + q.h) / 2 / q.s) * q.s : keus['w' + id];
    return `${kop}<h2>${q.q}</h2><p class="stil">Wie het dichtst bij zit, wint 200.${doe && !solo(t) ? ' Jullie schattingen tellen samen als gemiddelde.' : ''}</p>${doe ? `<div class="onder"><p class="waarde"><span id="w">${jaar(q, v)}</span>${q.e ? `<small>${q.e}</small>` : ''}</p><div class="regel"><button data-a="min" aria-label="Minder">−</button><input type="range" id="sl" min="${q.l}" max="${q.h}" step="${q.s}" value="${v}" aria-label="Schatting"><button data-a="plus" aria-label="Meer">+</button></div>${binnenRij()}<button class="sign" data-a="schat" ${k === v ? 'disabled' : ''}>${k == null ? 'Stuur in' : k === v ? 'Ingestuurd' : 'Wijzig'}</button></div>` : binnenRij()}`;
  }
  if (x.k === 'bod') {
    const c = doe ? S.tm[t].g : 0, v = Math.min(c, keus['w' + id] == null ? Math.min(c, Math.round(VELD[x.i].p / 2 / 10) * 10) : keus['w' + id]);
    return `${kop}${plekInfo(x.i, t)}<p>Gewone prijs ${VELD[x.i].p}. Iedereen biedt geheim, het hoogste bod wint en betaalt.</p>${doe ? `<div class="onder"><p class="waarde">${B.VLOK}<span id="w">${f(v)}</span></p><div class="regel"><button data-a="min" aria-label="Minder">−</button><input type="range" id="sl" min="0" max="${Math.max(10, Math.floor(c / 10) * 10)}" step="10" value="${v}" aria-label="Bod"><button data-a="plus" aria-label="Meer">+</button></div>${binnenRij()}<button class="sign" data-a="bod" ${k === v ? 'disabled' : ''}>${k == null ? (v ? 'Bied' : 'Ik bied niet') : k === v ? (v ? 'Bod is binnen' : 'Je doet niet mee') : 'Wijzig bod'}</button></div>` : binnenRij()}`;
  }
  const kies = (o, extra = '') => `<div class="keuze">${extra}${o.map(z => `<button data-a="kies" data-z="${z}" aria-pressed="${k === z}">${B.pion(z)}<span>${wie(z)}</span></button>`).join('')}</div>`;
  if (x.k === 'stem') { const q = STEM[x.q]; return `${kop}<h2>${q.q}</h2><p class="stil">Het gekozen team ${q.g > 0 ? 'krijgt' : 'betaalt'} ${Math.abs(q.g)}. Stem je mee met de meerderheid, dan krijgt je team 50.</p>${doe ? kies(orde().filter(z => z !== t || S.vg.length < 3)) : ''}<div class="onder">${binnenRij()}</div>`; }
  return `${kop}<h2>Naar wie gooi je?</h2><p class="stil">Raak levert je 75 op van dat team. Duikt het team weg, dan betaal jij 50.</p>${doe ? kies(orde().filter(z => z !== t), `<button class="duik" data-a="kies" data-z="duik" aria-pressed="${k === 'duik'}">Zelf wegduiken</button>`) : ''}<div class="onder">${doe && !solo(t) ? '<p class="stil">De laatste keuze van je team telt.</p>' : ''}${binnenRij()}</div>`;
}
const rij = (t, n, p, win) => `<div class="rij ${win ? 'win' : ''}">${B.pion(t)}<b>${wie(t)}</b><span class="n">${n}</span>${p === null ? '' : `<span class="p ${p < 0 ? 'min' : ''}">${p ? (p > 0 ? '+' : '−') + f(Math.abs(p)) : ''}</span>`}</div>`;
function uitslag() {
  const x = S.x, kop = `<p class="soort">${MOM[x.m]}</p>`;
  if (x.m === 'schat') { const q = VRAAG[x.q]; return `${kop}<p>${q.q}</p><p class="waarde" style="color:var(--zon)">${jaar(q, q.a)}${q.e ? `<small>${q.e}</small>` : ''}</p>${x.r.length ? `<div class="tabel">${x.r.map(o => rij(o.t, jaar(q, o.w), o.win, o.win >= 200)).join('')}</div>` : '<p>Niemand waagde een gok.</p>'}`; }
  if (x.m === 'bod') return `${kop}<h2>${x.r.length ? `${wie(x.r[0].t)} ${solo(x.r[0].t) ? 'koopt' : 'kopen'} ${VELD[x.i].n}` : `Niemand wil ${VELD[x.i].n}`}</h2>${x.r.length ? `<div class="tabel">${x.r.map((o, i) => rij(o.t, f(o.n), null, !i)).join('')}</div>` : '<p>De plek blijft vrij.</p>'}`;
  if (x.m === 'stem') { const q = STEM[x.q], n = x.top.map(wie); return `${kop}<p>${q.q}</p><h2>${n.length ? n.join(' en ') : 'Niemand stemde'}</h2>${n.length ? `<p>${n.length > 1 ? 'Allebei' : ''} ${q.g > 0 ? `${Math.abs(q.g)} erbij` : `${Math.abs(q.g)} naar de pot`}.${x.mee.length ? ` Goed gestemd, dus 50 voor ${x.mee.map(wie).join(', ')}.` : ''}</p><div class="tabel">${x.r.map(o => rij(o.t, `${o.n} ${o.n === 1 ? 'stem' : 'stemmen'}`, null, x.top.includes(o.t))).join('')}</div>` : ''}`; }
  const r = S.vg.slice().sort((a, b) => x.saldo[b] - x.saldo[a]);
  return `${kop}<h2>${x.r.length ? (x.r.some(o => !o.mis) ? 'Raak!' : 'Alles mis') : 'Iedereen lag plat'}</h2><div class="tabel">${r.map(t => { const g = x.r.find(o => o.t === t); return rij(t, g ? `<span style="font:500 .8em/1.200 Tekst">${g.mis ? 'mist' : 'raakt'} ${wie(g.z)}</span>` : x.duik.includes(t) ? '<span style="font:500 .8em/1.200 Tekst">duikt weg</span>' : '', x.saldo[t], x.saldo[t] > 0 && x.saldo[t] === x.saldo[r[0]]); }).join('')}</div>`;
}
function groot() {
  const x = S.x, el = $('.groot'), is = !!MOM[x.k] || x.k === 'uitslag'; el.hidden = !is || S.pz; if (el.hidden) { grootKey = ''; return; }
  const key = [x.id, keus[x.id], mijn(), x.k === 'uitslag'].join();
  if (key !== grootKey) { const z = grootKey.split(',')[0] === String(x.id) ? el.scrollTop : 0; grootKey = key; el.innerHTML = x.k === 'uitslag' ? uitslag() : moment(); el.scrollTop = z; } else if (x.in) { const b = el.querySelector('.binnen'); if (b) b.outerHTML = binnenRij(); }
  if (x.k !== 'uitslag') klok(el);
}
function schuif(v) { const x = S.x, sl = document.getElementById('sl'); if (!sl) return; const s = +sl.step, q = x.k === 'schat' ? VRAAG[x.q] : null; v = Math.min(+sl.max, Math.max(+sl.min, Math.round((v - +sl.min) / s) * s + +sl.min)); v = Math.round(v * 10) / 10; if (x.k === 'bod') v = Math.min(v, S.tm[mijn()].g); sl.value = v; keus['w' + x.id] = v; document.getElementById('w').textContent = q ? jaar(q, v) : f(v); const k = keus[x.id], kn = $('.groot .sign'); kn.disabled = k === v; kn.textContent = x.k === 'schat' ? (k == null ? 'Stuur in' : k === v ? 'Ingestuurd' : 'Wijzig') : k == null ? (v ? 'Bied' : 'Ik bied niet') : k === v ? 'Bod is binnen' : 'Wijzig bod'; }

/* ---------- einde ---------- */
function eindstand() {
  if (app.dataset.e === String(S.x.id) && !TV && !baas()) return; app.dataset.e = S.x.id; const r = S.rang, w = r[0];
  app.innerHTML = `<main class="eind"><h1>Baas van de Berg</h1><div class="winnaar">${B.pion(w.t)}<div><b>${wie(w.t)}</b>${solo(w.t) ? '' : `<p>${R.leden(S, w.t).map(([, p]) => esc(p.n)).join(', ')}</p>`}<p>${f(w.tot)} bij elkaar: ${f(w.g)} geld en ${w.n} ${w.n === 1 ? 'plek' : 'plekken'}.</p></div></div>
    <div class="tabel">${r.slice(1).map((o, i) => `<div class="rij"><span class="nrr">${i + 2}</span>${B.pion(o.t)}<div><b>${wie(o.t)}</b>${o.ti ? `<small>${o.ti[0]}, ${o.ti[1]}</small>` : ''}</div><span class="n">${f(o.tot)}</span></div>`).join('')}</div>${TV ? '' : '<div class="of"><button class="link" data-a="verlaat">Terug naar het begin</button></div>'}</main>${baas() && !TV ? '<div class="vast"><button class="sign" data-a="opnieuw">Nog een potje</button></div>' : ''}<div class="sneeuw" aria-hidden="true">${Array.from({ length: 40 }, () => { const s = 5 + Math.random() * 11; return `<i style="left:${Math.random() * 100}%;width:${s}px;height:${s}px;opacity:${.4 + Math.random() * .6};animation-duration:${5 + Math.random() * 7}s;animation-delay:-${Math.random() * 10}s"></i>`; }).join('')}</div>`;
}

/* ---------- alles tekenen ---------- */
function geluiden() {
  const x = S.x, v = vorig && vorig.x; if (!x || (v && v.id === x.id)) return;
  if (x.k === 'gooi' || x.k === 'ehbo') { if (x.t === mijn() && !TV && x.ge == null) { SND.beurt(); tril([90, 60, 90]); } else if (TV) SND.beurt(); }
  if (x.k === 'kaart' || x.k === 'act') SND.kaart(); if (MOM[x.k]) { SND.moment(); if (!TV) tril(120); }
  if (x.k === 'uit') { if (x.ehbo) SND.val(); else if (x.kocht) SND.kassa(); else if (x.h) SND.huur(); } if (x.k === 'over') SND.huur(); if (x.k === 'uitslag') SND.kassa(); if (x.k === 'einde') SND.win();
}
function wissel(s, d) {
  if (!code) return; const eerste = !S; S = JSON.parse(JSON.stringify(s)); eind = nu() + d; D = d; if (eerste) { zoekt = 0; if (!TV && !S.sp[pid]) hoi(); }
  if (!TV && S.weg && S.weg.includes(pid)) { N.uit(); set(sessionStorage, 'bvdb-code', null); hintCode = null; begin('De spelleider heeft je uit de kamer gehaald.'); return; }
  try { tekenAlles(d); } catch (e) { console.error(e); }
  geluiden(); vorig = S;
}
function tekenAlles(d) {
  if (S.f !== 'einde') delete app.dataset.e;
  if (S.f === 'lobby') return lobby(); if (S.f === 'einde') return eindstand();
  const x = S.x; if (bezig && bezig !== x.id) bezig = null; if (!vorig || !vorig.x || vorig.x.id !== x.id) { Object.keys(keus).forEach(k => { if (k !== String(x.id) && k !== 'w' + x.id) delete keus[k]; }); if (x.k === 'loop' && x.a) { klaarLoop = nu() + 1000 - (S.dl - d); setTimeout(() => { if (S && S.x && S.x.id === x.id) paneel(); }, 1040); } if (!blad.hidden && blad.dataset.b === 'bouw') sluit(); }
  skelet(); balk(); velden(); stenen(d); if (x.k === 'loop') lopen(d); else { S.vg.forEach(t => { pos[t] = S.tm[t].pos; }); pionnen(); } paneel(); groot(); klok($('.pan'));
}
N.wissel = wissel;
N.stand = a => { net = a; };
setInterval(() => { // verbinding weg of bank stil: laat het zien
  if (!code || !S || S.f === 'einde') return; const weg = !N.aan() && !N.bank, stil = !N.bank && nu() - N.laatst > 9000; const b = document.getElementById('toast');
  if (weg || stil) { b.textContent = weg ? 'Verbinding kwijt. We proberen het opnieuw…' : 'Even wachten op de verbinding met het spel…'; b.hidden = false; b.dataset.n = 1; clearTimeout(tt); } else if (b.dataset.n) { delete b.dataset.n; b.hidden = true; }
}, 1500);

/* ---------- blad ---------- */
const toonBlad = (h, b = '') => { blad.innerHTML = `<div role="dialog" aria-modal="true">${h}<button class="sec" data-a="sluit">Sluit</button></div>`; blad.dataset.b = b; blad.hidden = false; }, sluit = () => { blad.hidden = true; blad.innerHTML = ''; };
const UITLEG = `<h2>Zo werkt het</h2><ul><li>Gooi, loop over de pistekaart en koop de plek waar je landt.</li><li>Is de plek van een ander, dan betaal je huur. Daarna mag je hem overnemen voor twee keer de waarde. Staat er een hotel, dan kan dat niet meer.</li><li>Voor je gooit mag je één hut of hotel bouwen. Dat levert meer huur op. Heb je alle pistes van een kleur, dan is de huur dubbel.</li><li>Langs het Dalstation krijg je 200. Gooi je dubbel, dan krijg je 50.</li><li>Boetes gaan in de pot. Wie op het Zonneterras landt, krijgt alles.</li><li>Na elke ronde doet iedereen tegelijk mee: schatten, stemmen, bieden of sneeuwballen gooien.</li><li>In de laatste ronde telt alle huur dubbel. Wie dan het meeste geld en bezit heeft, wint.</li></ul><p class="stil">Namen en keuzes lopen via openbare berichtenservers en verdwijnen binnen een dag. Een voornaam is genoeg.</p>`;
function menu() {
  const b = baas(); toonBlad(`<div class="lobkop"><div><p class="stil">Kamercode</p><p class="code" style="color:var(--nacht);font-size:64px">${esc(code)}</p></div><div class="qr">${qr(link())}</div></div><div class="menulijst">
    <button data-a="deel">Deel de link</button><button data-a="stand">Stand en plekken</button><button data-a="uitleg">Zo werkt het</button><button data-a="geluid"><span>Geluid</span><span>${geluid ? 'Aan' : 'Uit'}</span></button>
    ${b && S.f === 'spel' ? `<button data-a="${S.pz ? 'verder' : 'pauze'}">${S.pz ? 'Ga verder' : 'Pauze'}</button><button data-a="volgende">Sla deze stap over</button><button data-a="spelers">Spelers beheren</button><button data-a="stop">Stop en toon de eindstand</button>` : ''}<button data-a="verlaat">Verlaat het spel</button></div>`);
}
const standBlad = () => toonBlad(`<h2>Stand</h2>${S.vg.slice().sort((a, b) => R.totaal(S, b) - R.totaal(S, a)).map(t => `<div style="display:grid;grid-template-columns:40px 1fr auto;gap:10px;align-items:center">${B.pion(t).replace('class="pi', 'width="40" height="40" class="pi')}<div><h3>${wie(t)}</h3><p class="stil">${R.plekken(S, t).map(i => VELD[i].n + (S.lv[i] ? (S.lv[i] > 1 ? ' (hotel)' : ' (hut)') : '')).join(', ') || 'Nog geen plekken'}</p></div><div style="text-align:right"><h3>${f(R.totaal(S, t))}</h3><p class="stil">${f(S.tm[t].g)} geld</p></div></div>`).join('')}`);
function veldBlad(i) {
  const v = VELD[i], o = S.ez[i], T = { s: 'Kom je hier langs, dan krijg je 200.', k: 'Je trekt een sneeuwbalkaart. Dat kan alle kanten op.', o: 'Je team doet iets voor de zaal. De zaal stemt of het gelukt is.', e: 'Land je hier zelf, dan ben je alleen op bezoek.', z: `Je krijgt de pot. Daar zit nu ${f(S.pot)} in.`, v: 'Je gaat naar de EHBO-post. Gooi dubbel of betaal 50 om weer mee te doen.' };
  toonBlad(v.p ? plekInfo(i, mijn()) + `<p>${o == null ? `Nog vrij, kost ${v.p}.` : `Van ${wie(o)}. De huur is nu ${f(R.huur(S, i))}.${S.lv[i] === 2 ? ' Er staat een hotel, dus overnemen kan niet.' : ` Overnemen kost ${f(R.overname(S, i))}.`}`}</p>` : `<div class="plek">${B.veldSvg(i)}<h2>${v.n}</h2><p>${T[v.s]}</p></div>`);
}
const bouwBlad = () => { const t = mijn(); toonBlad(`<h2>Wat ga je bouwen?</h2><div class="bouwlijst">${R.kanBouwen(S, t).map(i => { const lv = R.niveau(S, i), k = R.bouwprijs(i, lv), d = R.setje(S, i) ? 2 : 1, h = p => Math.round(VELD[i].p * p / 10) * 10 * d; return `<button data-a="bouw" data-i="${i}" ${k > S.tm[t].g ? 'disabled' : ''}>${B.veldSvg(i)}<span>${lv ? 'Hotel' : 'Hut'} op ${VELD[i].n}<small>Huur van ${h([.35, .8][lv])} naar ${h([.8, 1.5][lv])}</small></span>${geld(k)}</button>`; }).join('')}</div>`, 'bouw'); };
const spelersBlad = () => toonBlad(`<h2>Spelers</h2><div class="menulijst">${Object.entries(S.sp).map(([p, o]) => `<button data-a="eruit" data-p="${esc(p)}" ${p === S.baas ? 'disabled' : ''}><span>${esc(o.n)}${o.t != null ? `, ${PION[o.t].n}` : ''}${o.on ? '' : ' (offline)'}</span><span>${p === S.baas ? 'Spelleider' : 'Verwijder'}</span></button>`).join('')}</div>`);
const teamBlad = () => toonBlad(`<h2>Kies een team</h2><div class="bouwlijst">${PION.map((p, t) => `<button data-a="team" data-t="${t}">${B.pion(t).replace('class="pi', 'width="52" height="52" class="pi')}<span>${S.tm[t] ? wie(t) : p.n}<small>${S.tm[t] ? 'Speel met dit team mee' : `Nieuw team, begint met ${f(R.START)}`}</small></span><span></span></button>`).join('')}</div>`);
async function deel() { const d = { title: 'Baas van de Berg', text: `Speel mee met Baas van de Berg! Kamercode ${code}`, url: link() }; try { if (navigator.share) return await navigator.share(d); } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(link()); toast('Link gekopieerd'); } catch (e) { toast(link()); } }

/* ---------- tikken ---------- */
document.addEventListener('click', e => {
  if (e.target === blad) return sluit(); const v = e.target.closest('.veld'); if (v && S && S.f === 'spel') return veldBlad(+v.dataset.i);
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a, x = S && S.x;
  switch (a) {
    case 'nieuw': return void nieuwSpel(); case 'mee': return void meedoen(hintCode || document.getElementById('kc').value); case 'anders': hintCode = null; return begin();
    case 'tv': location.href = BASIS + '?tv' + (code ? '#' + code : ''); return; case 'uitleg': return toonBlad(UITLEG); case 'sluit': return sluit(); case 'menu': return menu(); case 'stand': return standBlad(); case 'deel': return void deel();
    case 'geluid': geluid = !geluid; set(localStorage, 'bvdb-geluid', geluid ? '1' : '0'); if (geluid) { audio(); setTimeout(SND.beurt, 150); } return menu();
    case 'team': { const t = +b.dataset.t; sluit(); const w = S.f === 'lobby' && mijn() === t ? null : t, k = teamKeus = {}; let n = 0; const g = () => { if (teamKeus !== k || !S || (n && mijn() === w) || n > 5) return; n++; hoi({ t: w }); setTimeout(g, 1800); }; g(); return; } case 'kiesteam': return teamBlad();
    case 'duur': return beheer('cfg', { cfg: { min: +b.dataset.m } }); case 'acts': return beheer('cfg', { cfg: { act: !S.cfg.act } }); case 'start': return beheer('start'); case 'opnieuw': return beheer('opnieuw');
    case 'pauze': sluit(); return beheer('pauze'); case 'verder': sluit(); return beheer('verder'); case 'volgende': sluit(); return beheer('volgende', { x: x.id }); case 'spelers': return spelersBlad(); case 'eruit': sluit(); return beheer('eruit', { wie: b.dataset.p });
    case 'stop': return toonBlad('<h2>Nu stoppen?</h2><p>Het spel eindigt meteen en iedereen ziet de eindstand.</p><button class="sign" data-a="stopja">Stop en toon de eindstand</button>'); case 'stopja': sluit(); return beheer('stop');
    case 'verlaat': if (S && S.f === 'einde') return weg(); return toonBlad('<h2>Spel verlaten?</h2><p>Je kunt later met dezelfde code weer meedoen.</p><button class="sign" data-a="verlaatja">Verlaat het spel</button>'); case 'verlaatja': return weg();
  }
  if (!x || S.f !== 'spel') return;
  switch (a) {
    case 'gooi': case 'uitkopen': case 'ja': case 'nee': case 'ok': case 'klaar': case 'sla': return actie({ a }); case 'bouwlijst': return bouwBlad(); case 'bouw': sluit(); return actie({ a, i: +b.dataset.i });
    case 'jury': keus[x.id] = +b.dataset.v; stuur({ a, v: +b.dataset.v }, () => S.x.in.includes(pid)); return paneel(true);
    case 'min': case 'plus': { const sl = document.getElementById('sl'); return schuif(+sl.value + (a === 'plus' ? 1 : -1) * +sl.step); }
    case 'schat': case 'bod': { const v = +document.getElementById('sl').value, n = a === 'bod' ? Math.min(v, S.tm[mijn()].g) : v; keus[x.id] = keus['w' + x.id] = n; stuur({ a, n }, () => S.x.in.includes(a === 'bod' ? mijn() : pid)); tril(30); return groot(); }
    case 'kies': { const z = b.dataset.z === 'duik' ? 'duik' : +b.dataset.z; keus[x.id] = z; stuur(x.k === 'stem' ? { a: 'stem', t: z } : { a: 'gev', z }, () => S.x.in.includes(x.k === 'stem' ? pid : mijn())); tril(30); return groot(); }
  }
});
document.addEventListener('input', e => { if (e.target.id === 'sl') schuif(+e.target.value); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !blad.hidden) sluit(); if (e.key === 'Enter' && e.target.id === 'nm' && hintCode) meedoen(hintCode); if (e.key === 'Enter' && e.target.id === 'kc') meedoen(e.target.value); });
function weg() { sluit(); N.uit(); set(sessionStorage, 'bvdb-code', null); hintCode = null; begin(); }

/* ---------- start ---------- */
N.verbind();
const uitLink = (location.hash.match(/^#([A-Za-z]{4})$/) || [])[1], was = get(sessionStorage, 'bvdb-code') || (uitLink && get(localStorage, 'bvdb-laatste') === uitLink.toUpperCase() ? uitLink.toUpperCase() : null);
if (uitLink && (TV || (naam && was === uitLink.toUpperCase()))) meedoen(uitLink); else { hintCode = uitLink && !TV ? uitLink.toUpperCase() : null; begin(); }
window.addEventListener('hashchange', () => { const m = location.hash.match(/^#([A-Za-z]{4})$/); if (m && m[1].toUpperCase() !== code) { if (code) N.uit(); hintCode = m[1].toUpperCase(); TV ? meedoen(hintCode) : begin(); if (hintCode) history.replaceState(null, '', '#' + hintCode); } });
})();
