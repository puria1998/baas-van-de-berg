/* Baas van de Berg: de spelregels. Eén toestel (de bank) voert dit uit, de rest ziet de uitkomst. Geen scherm, geen netwerk: los te testen.
   S is de spelstand die iedereen krijgt, G is geheim bij de bank (biedingen, schattingen en stemmen tot de uitslag).
   S.cfg.simpel: de korte regels. Een vrije plek is meteen van je team en alleen geld telt; kopen, bouwen, overnemen, de veiling, de pot en de EHBO-beurt vallen weg. */
(function (g) {
'use strict';
const { VELD, PION, KAART, OPDRACHT, VRAAG, STEM, GROEP } = g.INHOUD;
const VERSIE = 4; // van de spelstand: ophogen als oude en nieuwe versies niet meer samen kunnen spelen
const START = 1000, LOON = 200, N = VELD.length, EHBO = VELD.findIndex(v => v.s === 'e'), MAXT = 8;
const DUUR = [10, 15, 20, 30, 45]; // minuten waaruit de spelleider kiest
const PLEK = VELD.map((v, i) => (v.p ? i : -1)).filter(i => i >= 0);
const rnd = n => Math.floor(Math.random() * n);
const schud = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rond = (x, op = 10) => Math.round(x / op) * op;

function nieuw(code) {
  return { v: VERSIE, code, gemaakt: Date.now(), f: 'lobby', cfg: { min: 15, act: true, simpel: true }, sp: {}, tm: {}, vg: [], b: 0, r: 0, ms: 0, ez: {}, lv: {}, pot: 100, xi: 0, x: null, dl: 0, log: [], pz: false, laatste: false };
}
const geheim = () => ({ num: {}, bod: {}, stem: {}, gev: {} });

/* ---------- opvragen ---------- */
const leden = (S, t) => Object.entries(S.sp).filter(([, p]) => p.t === t);
const online = (S, t) => leden(S, t).some(([, p]) => p.on);
const stemmers = (S, t) => leden(S, t).filter(([, p]) => p.on).map(([id]) => id); // wie er nu van dit team bij is
const naam = (S, t) => { const l = leden(S, t); return l.length === 1 ? l[0][1].n : PION[t].n; };
const plekken = (S, t) => PLEK.filter(i => S.ez[i] === t);
const setje = (S, i) => { const o = S.ez[i], gr = VELD[i].g; return o != null && gr !== 'lift' && PLEK.filter(j => VELD[j].g === gr).every(j => S.ez[j] === o); };
const niveau = (S, i) => S.lv[i] || 0;
const bouwprijs = (i, lv) => rond(VELD[i].p * (lv ? 0.8 : 0.5));
const waarde = (S, i) => VELD[i].p + (niveau(S, i) > 0 ? bouwprijs(i, 0) : 0) + (niveau(S, i) > 1 ? bouwprijs(i, 1) : 0);
function huur(S, i) {
  const v = VELD[i]; let h;
  if (v.g === 'lift') { const n = S.ez[i] == null ? 1 : PLEK.filter(j => VELD[j].g === 'lift' && S.ez[j] === S.ez[i]).length; h = [0, 60, 130, 240][n]; }
  else h = rond(v.p * (S.cfg.simpel ? 0.5 : [0.35, 0.8, 1.5][niveau(S, i)])) * (setje(S, i) ? 2 : 1);
  return h * (S.laatste ? 2 : 1);
}
const overname = (S, i) => waarde(S, i) * 2;
const totaal = (S, t) => S.tm[t].g + (S.cfg.simpel ? [] : plekken(S, t)).reduce((a, i) => a + waarde(S, i), 0);
const kanBouwen = (S, t) => plekken(S, t).filter(i => !S.cfg.simpel && VELD[i].s === 'p' && niveau(S, i) < 2);
const huidig = S => S.vg[S.b];
const isTeam = t => Number.isInteger(t) && t >= 0 && t < PION.length;
/* De spelleider is wie de kamer maakte. Is die er niet, dan op elk toestel dezelfde vervanger; komt de maker terug, dan krijgt die het weer.
   In de lobby wachten we daar twee minuten mee (los, van de bank): wie even de link deelt, raakt de startknop niet kwijt. */
const leider = S => (S.sp[S.baas] && (S.sp[S.baas].on || (S.f === 'lobby' && !S.los)) ? S.baas : Object.keys(S.sp).filter(p => S.sp[p].on).sort()[0] || S.baas);

/* ---------- samen in een team ---------- */
/* Elke beurt gooit iemand anders: wie het langst niet geweest is. */
const volgendeGooier = (S, t) => stemmers(S, t).sort((a, b) => (S.sp[a].w || 0) - (S.sp[b].w || 0))[0] || null;
/* Wie heeft deze beurt de knoppen? Niemand in het bijzonder als er maar één speler is, of als de gooier net wegviel. */
const gooier = S => { const p = S.sp[S.gw], t = S.x && S.x.t; return p && p.on && p.t === t && stemmers(S, t).length > 1 ? S.gw : null; };
const mag = (S, pid) => { const g = gooier(S); return !g || g === pid || !!S.x.vrij; };
/* Hoe lang wachten we op de gooier voordat het hele team mag? */
const geduld = S => (S.f === 'spel' && S.x && !S.x.vrij && ['gooi', 'ehbo', 'kaart', 'act'].includes(S.x.k) && gooier(S) ? (S.x.k === 'act' ? 25000 : 8000) : Infinity);
const VRAAGT = ['koop', 'thuis', 'over']; // hier zegt het team ja of nee
const stemt = S => !!S.x && VRAAGT.includes(S.x.k) && stemmers(S, S.x.t).length > 1;
/* Staat de uitslag vast? true of false, of null als het nog kan omslaan. Bij gelijke stand beslist de gooier. om: de tijd is om. */
function besluit(S, om) {
  const x = S.x, l = stemmers(S, x.t), tel = a => (a || []).filter(p => l.includes(p)).length, ja = tel(x.ja), nee = tel(x.nee), open = om ? 0 : l.length - ja - nee, g = l.includes(S.gw) ? S.gw : null;
  if (ja > nee + open || (ja === nee + open && g && (x.ja || []).includes(g))) return true;
  if (nee > ja + open || (nee === ja + open && g && (x.nee || []).includes(g))) return false;
  return open ? null : false;
}
/* Wat het team koos: de meeste stemmen, bij gelijke stand geloot. Bij bieden het middelste bod, zodat één grapjas de kas niet leegtrekt. */
const meeste = l => { const c = new Map(); l.forEach(z => c.set(z, (c.get(z) || 0) + 1)); const h = Math.max(...c.values()); return schud([...c.keys()].filter(z => c.get(z) === h))[0]; };
const middelste = l => { l = l.slice().sort((a, b) => a - b); const m = l.length >> 1; return l.length % 2 ? l[m] : rond((l[m - 1] + l[m]) / 2); };
const keuzes = (S, t, bak) => leden(S, t).map(([p]) => bak[p]).filter(z => z !== undefined);

/* ---------- hulpjes ---------- */
function log(S, t, m) { S.log.push({ t, m }); if (S.log.length > 12) S.log.shift(); }
function fase(S, k, ms, d) { S.x = { id: ++S.xi, k, ...d }; S.dl = ms; }
function stat(S, t, k, n = 1) { const s = S.tm[t].st; s[k] = (s[k] || 0) + n; }
/* Betalen. Te weinig geld: de goedkoopste plekken gaan terug naar de bank voor 60%. Nog te weinig: de rest wordt kwijtgescholden. Simpel: je betaalt wat je hebt en houdt je plekken. */
function betaal(S, van, naar, n) {
  const T = S.tm[van], weg = [];
  while (T.g < n && !S.cfg.simpel) {
    const m = plekken(S, van).sort((a, b) => waarde(S, a) - waarde(S, b))[0];
    if (m == null) break;
    T.g += rond(waarde(S, m) * 0.6); weg.push(m); delete S.ez[m]; delete S.lv[m];
  }
  const echt = Math.min(n, T.g); T.g -= echt;
  if (naar === 'pot') { if (!S.cfg.simpel) S.pot += echt; } else if (naar != null) S.tm[naar].g += echt;
  if (weg.length) { if (van !== huidig(S)) log(S, van, `Terug naar de bank: ${weg.map(i => VELD[i].n).join(', ')}.`); stat(S, van, 'verkocht', weg.length); }
  if (echt < n) stat(S, van, 'blut');
  return { echt, weg, kwijt: n - echt };
}
const verkoopTekst = r => (r.weg.length ? ` Daarvoor ${r.weg.length > 1 ? 'gingen' : 'ging'} ${r.weg.map(i => VELD[i].n).join(' en ')} terug naar de bank.` : '') + (r.kwijt ? ' De rest is kwijtgescholden.' : '');

/* ---------- lobby ---------- */
function erbij(S, pid, n, t) {
  n = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Speler';
  if (!isTeam(t)) t = null;
  if (S.f !== 'lobby') {
    const o = S.sp[pid]; if (o && o.t != null && S.tm[o.t]) t = o.t; // tijdens het spel blijf je bij je team
    if (t != null && !S.tm[t]) { // een nieuw team begint zoals iedereen: met geld en, als dat er nog is, een plek
      if (S.f !== 'spel') t = null;
      else { S.tm[t] = team(); S.vg.push(t); const i = schud(PLEK.filter(j => S.ez[j] == null && VELD[j].p <= 240))[0]; if (i != null) S.ez[i] = t; }
    }
  }
  const w = S.sp[pid] && S.sp[pid].w; S.sp[pid] = { n, t, on: true, ...(w ? { w } : {}) };
}
const team = () => ({ g: START, pos: 0, ehbo: 0, pas: 0, st: {} });
function begin(S) {
  const tt = PION.map((_, i) => i).filter(t => online(S, t)); // alleen teams waarvan er iemand is
  if (tt.length < 2) return false;
  Object.values(S.sp).forEach(p => { if (!tt.includes(p.t)) p.t = null; delete p.w; });
  S.f = 'spel'; S.vg = schud(tt); S.tm = {}; S.ez = {}; S.lv = {}; S.pot = 100; S.log = []; S.r = 1; S.b = 0; S.ms = 0; S.laatste = false; S.pz = false;
  const uit = schud(PLEK.filter(i => VELD[i].p <= 240));
  S.vg.forEach((t, i) => { S.tm[t] = team(); S.ez[uit[i]] = t; });
  S.dk = schud(kaarten(S)); S.do = schud(alle(OPDRACHT)); S.dv = schud(alle(VRAAG)); S.ds = schud(alle(STEM)); S.dm = [];
  fase(S, 'start', 9000, {});
  return true;
}
const alle = l => l.map((_, i) => i), kaarten = S => alle(KAART).filter(i => { const e = KAART[i].e; return !S.cfg.simpel || !(e.bouw || e.ehbo || e.zon < 0); }); // simpel: geen kaarten over bouwen, de EHBO-post of de pot
const trek = (S, k, lijst) => { if (!S[k].length) S[k] = schud(lijst); return S[k].shift(); };

/* ---------- beurt ---------- */
function beurt(S) {
  const t = huidig(S), T = S.tm[t], ms = online(S, t) ? 30000 : 2500;
  S.gw = volgendeGooier(S, t); if (S.gw) S.sp[S.gw].w = S.r;
  if (T.ehbo) fase(S, 'ehbo', ms, { t }); else fase(S, 'gooi', ms, { t });
}
function volgende(S) {
  S.b++;
  if (S.b < S.vg.length) return beurt(S);
  if (S.laatste) return einde(S);
  moment(S);
}
function nieuweRonde(S) {
  const tot = S.cfg.min * 60000, gem = S.ms / S.r;
  S.r++; S.b = 0;
  // de volgorde schuift op, zodat niet steeds hetzelfde team begint
  S.vg.push(S.vg.shift());
  S.laatste = S.ms + gem * 0.8 >= tot;
  if (S.laatste) fase(S, 'laatste', 5500, {}); else beurt(S);
}
function gooi(S, uitEhbo) {
  const t = huidig(S), T = S.tm[t], a = 1 + rnd(6), b = 1 + rnd(6), dub = a === b && !S.cfg.simpel;
  stat(S, t, 'worp', a + b); stat(S, t, 'worpen');
  if (uitEhbo) {
    if (!dub) {
      T.ehbo++;
      if (T.ehbo > 2) { T.ehbo = 0; return uit(S, `${a} en ${b} gegooid. Geen dubbel, maar de dokter is het zat. Volgende beurt weer op pad.`, { a, b }); }
      return uit(S, `${a} en ${b} gegooid. Geen dubbel, dus nog een beurt in de EHBO-post.`, { a, b });
    }
    T.ehbo = 0;
  }
  if (dub) T.g += 50;
  loop(S, a + b, { a, b, dub });
}
function loop(S, st, d = {}) {
  const t = huidig(S), T = S.tm[t], van = T.pos, naar = (van + st + N * 2) % N, rondje = st > 0 && van + st >= N;
  T.pos = naar;
  fase(S, 'loop', (d.a ? 1500 : d.c != null ? 2500 : 500) + Math.abs(st) * 230 + 500, { t, van, st, naar, rondje, ...d });
}
function uit(S, m, d = {}) { const mo = S.x && S.x.mo, t = mo ? S.x.t : huidig(S); log(S, t, m); fase(S, 'uit', Math.min(7500, (d.c != null ? 4600 : 2600) + m.length * 32), { t, m, ...d, ...(mo ? { mo: 1 } : {}) }); }
function land(S) {
  const simpel = S.cfg.simpel, t = huidig(S), T = S.tm[t], i = T.pos, v = VELD[i], voor = S.x && S.x.rondje ? `Langs het Dalstation: ${LOON} erbij. ` : '';
  if (S.x && S.x.rondje) { T.g += LOON; stat(S, t, 'rondjes'); }
  const zeg = (m, d) => uit(S, voor + m, d), ms = [1500, 28000][stemmers(S, t).length] || 10000; // een stemming duurt hooguit tien tellen
  if (v.p) {
    const o = S.ez[i];
    if (o == null) {
      if (simpel) { S.ez[i] = t; return zeg(`${v.n} was nog vrij en is nu van ${naam(S, t)}.${setje(S, i) ? ` ${GROEP[v.g].n} compleet: dubbele huur!` : ''}`, { i, kocht: 1 }); }
      if (T.g < v.p) return zeg(`${v.n} is nog vrij, maar kost ${v.p}. Te duur.`);
      return fase(S, 'koop', ms, { t, i, voor });
    }
    if (o === t) {
      const lv = niveau(S, i), k = rond(bouwprijs(i, lv) / 2);
      if (!simpel && v.s === 'p' && lv < 2 && T.g >= k) return fase(S, 'thuis', ms, { t, i, pr: k, voor });
      return zeg(`${v.n} is al van ${naam(S, t)}, dus geen huur.`);
    }
    let h = huur(S, i);
    if (T.pas) { T.pas--; h = 0; }
    let r = { echt: 0, weg: [], kwijt: 0 };
    if (h) { r = betaal(S, t, o, h); stat(S, t, 'huurUit', r.echt); stat(S, o, 'huurIn', r.echt); }
    const prijs = overname(S, i);
    const m = h ? `${v.n} is van ${naam(S, o)}. ${r.echt} huur betaald.${verkoopTekst(r)}` : `${v.n} is van ${naam(S, o)}, maar deze keer is de huur gratis.`;
    if (!simpel && niveau(S, i) < 2 && T.g >= prijs) { log(S, t, voor + m); return fase(S, 'over', ms, { t, i, o, h: r.echt, prijs, m: voor + m }); }
    return uit(S, voor + m, { h: r.echt, o });
  }
  if (v.s === 'k' || (v.s === 'o' && !S.cfg.act)) return fase(S, 'kaart', online(S, t) ? 14000 : 5000, { t, c: trek(S, 'dk', kaarten(S)), voor });
  if (v.s === 'o') {
    if (!online(S, t)) return zeg('Een opdracht, maar er is niemand om hem te doen.');
    return opdracht(S, t, { voor });
  }
  if (v.s === 'z' && simpel) { T.g += 100; return zeg('Zonneterras! De zon schijnt: 100 erbij.'); }
  if (v.s === 'z') { const p = S.pot; S.pot = 0; T.g += p; stat(S, t, 'pot', p); return zeg(p ? `Zonneterras! De hele pot: ${p} erbij.` : 'Zonneterras. De pot is leeg, het uitzicht is gratis.'); }
  if (v.s === 'v') { T.pos = EHBO; stat(S, t, 'gevallen'); if (simpel) { const r = betaal(S, t, null, 50); return zeg(`Valpartij! Met de sneeuwscooter naar de EHBO-post.${r.echt ? ` Dat kost ${r.echt}.` : ''}`, { ehbo: 1 }); } T.ehbo = 1; return zeg('Valpartij! Met de sneeuwscooter naar de EHBO-post.', { ehbo: 1 }); }
  if (v.s === 'e') return zeg('Op bezoek in de EHBO-post, met een tros druiven.');
  return zeg('Terug in het Dalstation. Even bijkomen.');
}
function kaart(S) { // de kaart (c) gaat mee, zodat iedereen kan lezen waarom er iets gebeurt
  const c = S.x.c, zeg = (m, d) => uit(S, m, { c, ...d }), t = huidig(S), T = S.tm[t], e = KAART[c].e, ander = S.vg.filter(x => x !== t), pot = S.cfg.simpel ? 'betaald' : 'naar de pot';
  if (e.geld > 0) { T.g += e.geld; return zeg(`${e.geld} erbij.`); }
  if (e.geld < 0) { const r = betaal(S, t, 'pot', -e.geld); return zeg(`${r.echt} ${pot}.${verkoopTekst(r)}`); }
  if (e.elk > 0) { let s = 0; ander.forEach(o => { s += betaal(S, o, t, e.elk).echt; }); return zeg(`Samen goed voor ${s}.`); }
  if (e.elk < 0) { let s = 0; ander.forEach(o => { s += betaal(S, t, o, -e.elk).echt; }); return zeg(`Dat kost samen ${s}.`); }
  if (e.naar != null) return loop(S, (e.naar - T.pos + N) % N || N, { c });
  if (e.stap) return loop(S, e.stap, { c });
  if (e.pas) { T.pas++; return zeg('De volgende huur is gratis.'); }
  if (e.bouw) {
    const i = kanBouwen(S, t).sort((a, b) => VELD[b].p - VELD[a].p)[0];
    if (i == null) { T.g += 100; return zeg('Niets te verbouwen. Dan maar 100 in het handje.'); }
    S.lv[i] = niveau(S, i) + 1; stat(S, t, 'gebouwd'); return zeg(`${VELD[i].n} heeft nu een ${S.lv[i] > 1 ? 'hotel' : 'hut'}.`, { i });
  }
  if (e.ehbo) { T.pos = EHBO; T.ehbo = 1; stat(S, t, 'gevallen'); return zeg('Naar de EHBO-post.', { ehbo: 1 }); }
  if (e.per) { const n = plekken(S, t).length * Math.abs(e.per); if (e.per > 0) { T.g += n; return zeg(`${n} ontvangen.`); } const r = betaal(S, t, 'pot', n); return zeg(`${r.echt} ${pot}.${verkoopTekst(r)}`); }
  if (e.rijk) { const o = ander.slice().sort((a, b) => S.tm[b].g - S.tm[a].g)[0], r = betaal(S, o, t, e.rijk); return zeg(`${naam(S, o)} ${leden(S, o).length === 1 ? 'betaalt' : 'betalen'} ${r.echt}.`); }
  if (e.arm) { const o = ander.slice().sort((a, b) => totaal(S, a) - totaal(S, b))[0], r = betaal(S, t, o, e.arm); return zeg(`${naam(S, o)} ${leden(S, o).length === 1 ? 'krijgt' : 'krijgen'} ${r.echt}.`); }
  if (e.zon > 0) { S.vg.forEach(o => { S.tm[o].g += e.zon; }); return zeg(`Iedereen ${e.zon} rijker.`); }
  if (e.zon < 0) { S.vg.forEach(o => betaal(S, o, 'pot', -e.zon)); return zeg(`In de pot zit nu ${S.pot}.`); }
  if (e.ruil) { const o = ander[rnd(ander.length)], p = T.pos; T.pos = S.tm[o].pos; S.tm[o].pos = p; if (S.tm[o].ehbo) { S.tm[o].ehbo = 0; } return zeg(`Gewisseld met ${naam(S, o)}.`); }
  return zeg('Er gebeurt niets.');
}
/* Een opdracht voor een team. mo: hij kwam niet van het bord maar na de ronde; daarna begint de volgende ronde. */
function opdracht(S, t, d) { S.tm[t].op = (S.tm[t].op || 0) + 1; fase(S, 'act', 90000, { t, c: trek(S, 'do', alle(OPDRACHT)), ...d }); }
function juryKlaar(S, G) {
  const t = S.x.t, v = Object.values(G.stem), ja = v.filter(x => x === 1).length, nee = v.length - ja; Object.assign(G, geheim()); // anders tellen deze stemmen straks mee bij een stemvraag
  if (ja >= nee) { S.tm[t].g += 200; stat(S, t, 'act'); return uit(S, v.length ? `De zaal zegt ${ja} keer ja, ${nee} keer nee. 200 verdiend!` : 'Niemand durft nee te zeggen. 200 verdiend!'); }
  S.tm[t].g += 50; return uit(S, `De zaal zegt ${nee} keer nee, ${ja} keer ja. 50 voor de moeite.`);
}

const nietDoor = (S, G) => { Object.assign(G, geheim()); uit(S, 'De opdracht gaat niet door. Volgende keer beter.'); };
const jury = S => { const { t, c, mo } = S.x; fase(S, 'jury', 20000, { t, c, in: [], ...(mo ? { mo } : {}) }); };

/* ---------- groepsmomenten: na elke ronde doet iedereen tegelijk mee ---------- */
function moment(S) {
  if (!S.dm.length) S.dm = schud(['schat', 'gevecht', 'stem', ...(!S.cfg.simpel ? ['bod'] : S.cfg.act ? ['act'] : [])]);
  let k = S.dm.shift();
  if (k === 'act') { // simpel: wie de minste opdrachten had, is aan de beurt
    const t = schud(S.vg.filter(u => online(S, u))).sort((a, b) => (S.tm[a].op || 0) - (S.tm[b].op || 0))[0];
    if (t != null) { S.gw = volgendeGooier(S, t); if (S.gw) S.sp[S.gw].w = S.r; return opdracht(S, t, { voor: '', mo: 1 }); }
    k = 'schat';
  }
  const vrij = PLEK.filter(i => S.ez[i] == null);
  if (k === 'bod' && !vrij.length) k = 'schat';
  if (k === 'schat') fase(S, 'schat', 45000, { q: trek(S, 'dv', alle(VRAAG)), in: [] });
  else if (k === 'bod') fase(S, 'bod', 35000, { i: schud(vrij)[0], in: [] });
  else if (k === 'stem') fase(S, 'stem', 30000, { q: trek(S, 'ds', alle(STEM)), in: [] });
  else fase(S, 'gevecht', 30000, { in: [] });
}
function uitslag(S, G) {
  const x = S.x, d = { m: x.k }, simpel = S.cfg.simpel;
  if (x.k === 'schat') {
    const a = VRAAG[x.q].a, r = [];
    S.vg.forEach(t => { const n = leden(S, t).map(([p]) => G.num[p]).filter(Number.isFinite); if (n.length) { const w = n.reduce((p, c) => p + c, 0) / n.length; r.push({ t, w: Math.round(w * 10) / 10, d: Math.abs(w - a) }); } });
    r.sort((p, q) => p.d - q.d);
    r.forEach(o => { const pl = r.filter(z => z.d < o.d - 1e-9).length; o.win = pl === 0 ? 200 : pl === 1 && r.length > 3 && !simpel ? 100 : 0; if (o.win) S.tm[o.t].g += o.win; if (pl === 0) { stat(S, o.t, 'schat'); if (o.d < 1e-9 && !simpel) { o.win += 100; S.tm[o.t].g += 100; } } o.d = Math.round(o.d * 10) / 10; });
    d.q = x.q; d.r = r;
  } else if (x.k === 'bod') {
    const r = S.vg.map(t => ({ t, l: keuzes(S, t, G.bod) })).filter(o => o.l.length).map(({ t, l }) => ({ t, n: Math.min(middelste(l.map(o => o.n)), S.tm[t].g), at: Math.max(...l.map(o => o.at)) })).filter(o => o.n > 0).sort((p, q) => q.n - p.n || p.at - q.at);
    d.i = x.i; d.r = r.map(({ t, n }) => ({ t, n }));
    if (r.length) { const w = r[0]; S.tm[w.t].g -= w.n; S.ez[x.i] = w.t; stat(S, w.t, 'geboden'); log(S, w.t, `${VELD[x.i].n} gekocht op de veiling voor ${w.n}.`); }
  } else if (x.k === 'stem') {
    const c = {}; Object.values(G.stem).filter(t => S.vg.includes(t)).forEach(t => { c[t] = (c[t] || 0) + 1; });
    const r = Object.entries(c).map(([t, n]) => ({ t: +t, n })).sort((p, q) => q.n - p.n), top = r.length ? r.filter(o => o.n === r[0].n).map(o => o.t) : [], b = STEM[x.q].g;
    top.forEach(t => { if (b > 0) S.tm[t].g += b; else betaal(S, t, 'pot', -b); stat(S, t, 'gekozen'); });
    d.mee = simpel ? [] : S.vg.filter(t => leden(S, t).some(([p]) => top.includes(G.stem[p]))); d.mee.forEach(t => { S.tm[t].g += 50; });
    d.q = x.q; d.r = r; d.top = top;
  } else {
    d.r = []; const saldo = {}, gev = {}; S.vg.forEach(t => { saldo[t] = 0; const l = keuzes(S, t, G.gev); if (l.length) gev[t] = meeste(l); });
    S.vg.forEach(t => {
      const z = gev[t]; if (z == null || z === 'duik' || !S.tm[z]) return;
      // raak: 100, de helft van het team en de helft van de bank. Mis: 50 naar de pot. Zo is gooien ongeveer even slim als duiken
      const mis = gev[z] === 'duik', r = mis ? betaal(S, t, 'pot', 50) : betaal(S, z, t, 50);
      if (mis) saldo[t] -= r.echt; else { S.tm[t].g += 50; saldo[t] += r.echt + 50; saldo[z] -= r.echt; stat(S, t, 'raak'); }
      d.r.push({ t, z, mis });
    });
    d.duik = S.vg.filter(t => gev[t] === 'duik'); d.saldo = saldo;
  }
  Object.assign(G, geheim());
  fase(S, 'uitslag', 14000, d);
}

/* ---------- einde ---------- */
const TITEL = [
  ['rondjes', 'Rondjesdraaier', 'vaakst langs het Dalstation'], ['huurIn', 'Huisjesmelker', 'meeste huur ontvangen'], ['huurUit', 'Gulle gever', 'meeste huur betaald'],
  ['gevallen', 'Brokkenpiloot', 'vaakst in de EHBO-post'], ['raak', 'Sluipschutter', 'meeste sneeuwballen raak'], ['schat', 'Weetal', 'beste schatter'],
  ['act', 'Podiumbeest', 'meeste opdrachten gehaald'], ['gebouwd', 'Bouwvakker', 'meest gebouwd'], ['over', 'Kaper', 'meeste plekken afgepakt'], ['pot', 'Terraszitter', 'meeste geld uit de pot'],
  ['blut', 'Blut maar gezellig', 'vaakst geen geld meer'], ['gekozen', 'Volksheld', 'vaakst gekozen door de zaal']
];
function einde(S) {
  const r = S.vg.map(t => ({ t, g: S.tm[t].g, w: totaal(S, t) - S.tm[t].g, n: plekken(S, t).length })).map(o => ({ ...o, tot: o.g + o.w })).sort((a, b) => b.tot - a.tot);
  const over = new Set(S.vg), kr = {}; if (r.length) over.delete(r[0].t);
  // elk team één titel: steeds de titel met de duidelijkste winnaar eerst
  const kand = TITEL.map(([k, n, u]) => { const l = S.vg.map(t => ({ t, v: S.tm[t].st[k] || 0 })).sort((a, b) => b.v - a.v); return { k, n, u, l }; });
  while (over.size && kand.length) {
    let best = null;
    kand.forEach(c => { const l = c.l.filter(o => over.has(o.t)); if (!l.length || !l[0].v) return; const s = (l[0].v === c.l[0].v ? 10 : 0) + l[0].v / ((c.l[1] && c.l[1].v) || 0.5); if (!best || s > best.s) best = { s, c, t: l[0].t }; });
    if (!best) break;
    kr[best.t] = [best.c.n, best.c.u]; over.delete(best.t); kand.splice(kand.indexOf(best.c), 1);
  }
  over.forEach(t => { kr[t] = ['Pistekenner', 'overal een beetje goed in']; });
  S.f = 'einde'; S.rang = r.map(o => ({ ...o, ti: kr[o.t] || null })); S.x = { id: ++S.xi, k: 'einde' }; S.dl = 0;
}

/* ---------- wat een telefoon mag doen ---------- */
/* Ja of nee op kopen, bouwen of overnemen. Geeft false als het niet kan. */
function kies(S, ja, om = '') {
  const x = S.x, t = x.t, T = S.tm[t], i = x.i, v = VELD[i];
  if (x.k === 'koop') { if (!ja) { uit(S, `${om}${v.n} blijft nog even vrij.`, { i }); return true; } if (T.g < v.p) return false; T.g -= v.p; S.ez[i] = t; stat(S, t, 'gekocht'); uit(S, `${v.n} gekocht voor ${v.p}.${setje(S, i) ? ` ${GROEP[v.g].n} compleet: dubbele huur!` : ''}`, { i, kocht: 1 }); return true; }
  if (x.k === 'thuis') { if (!ja) { uit(S, `${om}Thuis op ${v.n}. Niets verbouwd.`, { i }); return true; } if (T.g < x.pr) return false; T.g -= x.pr; S.lv[i] = niveau(S, i) + 1; stat(S, t, 'gebouwd'); uit(S, `${v.n} heeft nu een ${S.lv[i] > 1 ? 'hotel' : 'hut'}, voor de halve prijs.`, { i }); return true; }
  if (x.k === 'over') { if (!ja) { uit(S, `${om}${v.n} blijft van ${naam(S, x.o)}.`, { i }); return true; } if (T.g < x.prijs) return false; T.g -= x.prijs; S.tm[x.o].g += x.prijs; S.ez[i] = t; stat(S, t, 'over'); uit(S, `${v.n} overgenomen van ${naam(S, x.o)} voor ${x.prijs}.`, { i, kocht: 1 }); return true; }
  return false;
}
function doe(S, G, pid, c) {
  const p = S.sp[pid], x = S.x; if (!p || S.f !== 'spel' || !x || S.pz || c.x !== x.id) return false;
  const t = p.t, T = S.tm[t]; if (t == null || !T) return false;
  const beurtMijn = x.t === t, knop = beurtMijn && mag(S, pid);
  switch (c.a) {
    case 'gooi': if (!knop || (x.k !== 'gooi' && x.k !== 'ehbo')) return false; gooi(S, x.k === 'ehbo'); return true;
    case 'uitkopen': if (!knop || x.k !== 'ehbo' || T.g < 50) return false; betaal(S, t, 'pot', 50); T.ehbo = 0; log(S, t, '50 betaald en weer op pad.'); fase(S, 'gooi', 30000, { t }); return true;
    case 'bouw': {
      const i = c.i; if (!knop || x.k !== 'gooi' || x.ge || S.ez[i] !== t || !kanBouwen(S, t).includes(i)) return false;
      const k = bouwprijs(i, niveau(S, i)); if (T.g < k) return false;
      T.g -= k; S.lv[i] = niveau(S, i) + 1; stat(S, t, 'gebouwd'); log(S, t, `${S.lv[i] > 1 ? 'Hotel' : 'Hut'} gebouwd op ${VELD[i].n}.`);
      fase(S, 'gooi', 25000, { t, ge: i }); return true;
    }
    case 'ja': case 'nee': {
      if (!beurtMijn || !VRAAGT.includes(x.k)) return false; if (!stemt(S)) return kies(S, c.a === 'ja');
      if ((x[c.a] || []).includes(pid)) return false; const al = l => (l || []).filter(q => q !== pid);
      x.ja = al(x.ja); x.nee = al(x.nee); x[c.a].push(pid); const b = besluit(S);
      return b == null || (b && kies(S, true)) || kies(S, false);
    }
    case 'ok': if (!knop || x.k !== 'kaart') return false; kaart(S); return true;
    case 'klaar': if (!knop || x.k !== 'act') return false; Object.assign(G, geheim()); jury(S); return true;
    case 'sla': if (!knop || x.k !== 'act') return false; nietDoor(S, G); return true;
    case 'jury': if (x.k !== 'jury' || beurtMijn) return false; G.stem[pid] = c.v ? 1 : 0; return inTik(S, G, pid);
    case 'schat': if (x.k !== 'schat' || !Number.isFinite(c.n)) return false; { const q = VRAAG[x.q]; G.num[pid] = Math.min(q.h, Math.max(q.l, c.n)); } return inTik(S, G, pid);
    case 'stem': if (x.k !== 'stem' || !S.vg.includes(c.t) || (c.t === t && S.vg.length > 2)) return false; G.stem[pid] = c.t; return inTik(S, G, pid);
    case 'bod': if (x.k !== 'bod' || !Number.isFinite(c.n)) return false; G.bod[pid] = { n: Math.min(T.g, Math.max(0, Math.round(c.n))), at: Date.now() }; return inTik(S, G, pid);
    case 'gev': if (x.k !== 'gevecht' || !(c.z === 'duik' || (S.vg.includes(c.z) && c.z !== t))) return false; G.gev[pid] = c.z; return inTik(S, G, pid);
  }
  return false;
}
/* Iemand heeft gekozen. Is iedereen die online is klaar, dan volgt meteen de uitslag. */
function inTik(S, G, wie) {
  const x = S.x; if (!x.in.includes(wie)) x.in.push(wie);
  if (compleet(S)) x.k === 'jury' ? juryKlaar(S, G) : uitslag(S, G);
  else if (x.k !== 'jury') { const w = verwacht(S); if (w.length >= 8 && w.filter(p => x.in.includes(p)).length >= w.length * .75) x.haast = 1; } // in een zaal let altijd wel iemand niet op: de bank kort de klok dan in
  return true;
}
function verwacht(S) {
  const x = S.x; if (!x || !x.in) return [];
  return Object.entries(S.sp).filter(([, p]) => p.on && p.t != null && S.tm[p.t] && !(x.k === 'jury' && p.t === x.t)).map(([id]) => id);
}
const compleet = S => { const w = verwacht(S); return w.length > 0 && w.every(i => S.x.in.includes(i)); };

/* ---------- de tijd is om ---------- */
function tijd(S, G) {
  if (S.f !== 'spel' || !S.x) return;
  const x = S.x, T = S.tm[x.t];
  switch (x.k) {
    case 'start': case 'laatste': return beurt(S);
    case 'gooi': return gooi(S);
    case 'ehbo': return gooi(S, true);
    case 'loop': return land(S);
    case 'koop': case 'thuis': case 'over': return void ((besluit(S, true) && kies(S, true)) || kies(S, false, (x.ja || []).concat(x.nee || []).length ? '' : 'Tijd om. '));
    case 'kaart': return kaart(S);
    case 'act': Object.assign(G, geheim()); return jury(S);
    case 'jury': return juryKlaar(S, G);
    case 'uit': return x.mo ? nieuweRonde(S) : volgende(S);
    case 'schat': case 'bod': case 'stem': case 'gevecht': return uitslag(S, G);
    case 'uitslag': return nieuweRonde(S);
    default: return T ? volgende(S) : beurt(S);
  }
}
/* De spelleider slaat deze stap over. Een opdracht levert dan niets op; zijn er al stemmen, dan tellen we die. */
function slaOver(S, G) { const x = S.x; if (x && (x.k === 'act' || (x.k === 'jury' && !x.in.length))) nietDoor(S, G); else tijd(S, G); }
/* Een ander toestel neemt de bank over: geheime keuzes zijn daar onbekend, dus dat onderdeel begint opnieuw. */
function hervat(S) { if (S.f === 'spel' && S.x) { const { id, k, ...d } = S.x; const h = d.haast; if (d.in) { d.in = []; delete d.haast; } fase(S, k, Math.max(S.dl, h ? 12000 : 6000), d); } }

/* Is dit een spelstand die ons spel gemaakt kan hebben? Iedereen kan op de berichtenservers iets sturen, dus rommel gooien we weg. */
const FASEN = ['start', 'laatste', 'gooi', 'ehbo', 'loop', 'koop', 'thuis', 'over', 'kaart', 'act', 'jury', 'uit', 'schat', 'bod', 'stem', 'gevecht', 'uitslag', 'einde'];
function geldig(S) {
  try {
    const ob = o => !!o && typeof o === 'object' && !Array.isArray(o), get = (...l) => l.every(Number.isFinite), tekst = m => typeof m === 'string' && m.length < 600, index = (i, l) => i === undefined || (Number.isInteger(i) && i >= 0 && i < l.length);
    if (!ob(S) || !['lobby', 'spel', 'einde'].includes(S.f) || !tekst(S.code) || !ob(S.cfg) || !DUUR.includes(S.cfg.min) || typeof S.cfg.simpel !== 'boolean' || !ob(S.sp) || !ob(S.tm) || !ob(S.ez) || !ob(S.lv) || !get(S.r, S.ms, S.pot, S.dl, S.b, S.gemaakt)) return false;
    const vg = S.vg, ploeg = l => Array.isArray(l) && l.every(t => vg.includes(t)), mag = t => t === undefined || vg.includes(t);
    if (!Array.isArray(vg) || !vg.every(isTeam) || new Set(vg).size !== vg.length || !vg.every(t => ob(S.tm[t]) && get(S.tm[t].g) && Number.isInteger(S.tm[t].pos) && index(S.tm[t].pos, VELD) && ob(S.tm[t].st))) return false;
    if (!Object.values(S.sp).every(p => ob(p) && tekst(p.n) && (p.t === null || isTeam(p.t)) && (p.w === undefined || get(p.w))) || !(S.gw == null || tekst(S.gw))) return false;
    if (!Object.entries(S.ez).every(([i, t]) => PLEK.includes(+i) && vg.includes(t)) || !Object.entries(S.lv).every(([i, n]) => PLEK.includes(+i) && [0, 1, 2].includes(n))) return false;
    if (!Array.isArray(S.log) || !S.log.every(l => isTeam(l.t) && tekst(l.m)) || ![S.tv, S.weg].every(l => l === undefined || (Array.isArray(l) && l.every(tekst))) || ![undefined, 1].includes(S.los)) return false;
    const x = S.x; if (S.f === 'lobby') return true; if (!ob(x) || !Number.isSafeInteger(x.id) || !FASEN.includes(x.k)) return false;
    if (S.f === 'einde') return Array.isArray(S.rang) && S.rang.length > 0 && S.rang.every(o => vg.includes(o.t) && get(o.g, o.w, o.n, o.tot) && (!o.ti || o.ti.every(tekst)));
    if (!vg.length || ![x.t, x.o].every(mag) || ![x.i, x.ge, x.naar].every(i => index(i, VELD)) || !index(x.c, x.k === 'act' || x.k === 'jury' ? OPDRACHT : KAART) || !index(x.q, (x.m || x.k) === 'stem' ? STEM : VRAAG)) return false;
    if (![undefined, 1].includes(x.mo)) return false;
    if (![x.a, x.b, x.st, x.van, x.h, x.pr, x.prijs].every(n => n === undefined || get(n)) || ![x.voor, x.m].every(m => m === undefined || tekst(m)) || ![x.in, x.ja, x.nee].every(l => l === undefined || (Array.isArray(l) && l.every(tekst)))) return false;
    if (x.k !== 'uitslag') return true;
    return ['schat', 'bod', 'stem', 'gevecht'].includes(x.m) && Array.isArray(x.r) && x.r.every(o => vg.includes(o.t) && mag(o.z) && [o.n, o.w, o.d, o.win].every(n => n === undefined || get(n))) && [x.top, x.mee, x.duik].every(l => l === undefined || ploeg(l)) && (x.saldo === undefined || (ob(x.saldo) && Object.values(x.saldo).every(n => get(n))));
  } catch (e) { return false; }
}

g.REGELS = { VERSIE, DUUR, stemmers, volgendeGooier, gooier, mag, geduld, stemt, besluit, START, LOON, N, EHBO, MAXT, PLEK, nieuw, geheim, erbij, begin, doe, tijd, slaOver, hervat, einde, leden, online, naam, plekken, setje, niveau, bouwprijs, waarde, huur, overname, totaal, kanBouwen, huidig, verwacht, compleet, volgende, beurt, leider, geldig };
})(typeof window === 'undefined' ? globalThis : window);
