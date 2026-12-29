/* Baas van de Berg: verbinding. Telefoons praten via twee openbare berichtenservers (MQTT) tegelijk; valt er één weg, dan loopt het door via de andere.
   Eén toestel is de bank: dat houdt de spelstand bij en stuurt hem rond. Valt de bank weg, dan neemt een ander toestel het vanzelf over. */
(function (g) {
'use strict';
const SERVERS = g.BVDB_SERVERS || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const PRE = `baasvandeberg/v${g.REGELS.VERSIE}/`, DODE = g.BVDB_DOOD || 13000, WACHT = g.BVDB_WACHT || 120000; // WACHT: zo lang houden we in de lobby de startknop vast voor de maker
const rid = () => Math.random().toString(36).slice(2, 10);
const MIJ = rid(); // per keer laden uniek: twee tabbladen van dezelfde speler zijn zo twee verschillende banken
const N = { echo: 0, echo1: 0, peil: 0, cs: [], code: null, bank: false, e: 0, h: null, n: -1, S: null, G: null, laatst: 0, gezien: new Set(), hier: {}, einde: 0, pauze: 0, stil: 0, vorig: Date.now(), wissel: () => {}, stand: () => {}, ik: null, tv: false };
const nu = () => Date.now(), ikBank = () => N.ik + '.' + MIJ, speler = h => String(h || '').split('.')[0];
/* echo: elk toestel hoort zijn eigen berichten terug. Zo weet het zeker of het echt verbinding heeft; een wifi die net wegviel lijkt nog half een minuut verbonden. */
const gehoord = () => { N.laatst = nu(); N.echo1 = 0; N.wees = false; };
const aan = () => N.cs.some(c => c.connected);

function verbind() {
  if (N.cs.length || !g.mqtt) return;
  SERVERS.forEach(u => {
    let c; try { c = g.mqtt.connect(u, { clientId: 'bvdb_' + rid() + rid(), clean: true, keepalive: 20, reconnectPeriod: 2000, connectTimeout: 9000, protocolVersion: 5, queueQoSZero: false }); } catch (e) { return; }
    c.on('connect', () => { if (N.code) neem(c); N.stand(aan()); });
    c.on('close', () => { if (!aan()) N.echo1 = 0; N.stand(aan()); }); c.on('error', () => {});
    c.on('message', (t, b) => { let d = null; try { d = b.length ? JSON.parse(new TextDecoder().decode(b)) : null; } catch (e) { return; } bericht(t, d); });
    N.cs.push(c);
  });
}
function neem(c) { c.subscribe([PRE + N.code + '/s', PRE + N.code + '/h', PRE + N.code + '/c'], { qos: 1 }, () => { if (!N.bank) zeg({ a: 'vraag' }); else if (!stil()) stuur(); }); }
function pub(sub, o, r) { const m = JSON.stringify(o); N.cs.forEach(c => { if (c.connected) c.publish(PRE + N.code + '/' + sub, m, { qos: sub === 'h' ? 0 : 1, retain: !!r, properties: r ? { messageExpiryInterval: 86400 } : undefined }); }); }
const zeg = o => { if (!N.code) return; pub('c', { p: N.ik, m: MIJ, u: rid(), ...o }); };

/* ---------- de bank ---------- */
let wacht = 0, klok = 0;
function stuur() { // spelstand rondsturen, hooguit elke 50 ms
  if (!N.bank || wacht) return;
  wacht = setTimeout(() => { wacht = 0; if (!N.bank || stil()) return; N.n++; const d = rest(); pub('s', { e: N.e, h: N.h, n: N.n, d, S: N.S }, true); bewaar(); N.wissel(N.S, d); }, 40);
}
const rest = () => N.S.pz ? N.S.dl : Math.max(0, N.einde - nu());
function bewaar() { try { localStorage.setItem('bvdb-bank', JSON.stringify({ code: N.code, h: N.h, e: N.e, n: N.n, t: nu(), S: { ...N.S, dl: rest() } })); } catch (e) {} }
function zetKlok() { // na elke wijziging: wanneer is deze fase voorbij?
  clearTimeout(klok); const S = N.S; if (!N.bank || S.f !== 'spel' || S.pz) return;
  N.einde = nu() + S.dl; N.fase = nu(); klok = setTimeout(om, S.dl);
}
const tel = () => { const S = N.S; if (S.f === 'spel' && !S.pz && N.fase) { S.ms += Math.min(120000, nu() - N.fase); } N.fase = nu(); };
function om(sla) { if (!N.bank || stil()) return; tel(); try { g.REGELS[sla === true ? 'slaOver' : 'tijd'](N.S, N.G); } catch (e) { console.error(e); N.G = g.REGELS.geheim(); try { g.REGELS.volgende(N.S); } catch (f) { console.error(f); g.REGELS.beurt(N.S); } } zetKlok(); stuur(); }
/* de bank voert een wijziging uit; f geeft false als er niets veranderde */
function voer(f) {
  if (!N.bank) return false; const S = N.S, id = S.x && S.x.id, ff = S.f, haast = S.x && S.x.haast; const r = f(S, N.G); if (r === false) return false;
  if ((S.x && S.x.id) !== id || S.f !== ff) { if (ff !== 'spel') N.fase = nu(); tel(); zetKlok(); }
  else if (S.f === 'spel' && !S.pz && S.x.haast && !haast && rest() > 9000) { tel(); S.dl = 9000; zetKlok(); } // bijna iedereen is klaar: nog negen tellen
  stuur(); return true;
}
function pauze(p) { if (!N.bank || N.S.f !== 'spel' || N.S.pz === p) return; if (p) { tel(); N.S.dl = rest(); N.S.pz = true; clearTimeout(klok); } else { N.S.pz = false; zetKlok(); } stuur(); }
function commando(d) {
  const S = N.S, p = d.p; if (!/^(p|tv)[a-z0-9]{1,12}$/.test(p)) return; N.hier[p] = nu();
  if (d.a === 'vraag') return stuur();
  if (d.a === 'hi') {
    if (d.tv) { const w = S.tv || (S.tv = []); if (!w.includes(p) && w.length < 6) { w.push(p); stuur(); } return; }
    const o = S.sp[p]; if (!o && Object.keys(S.sp).length >= 200) return; if (!o || !o.on || o.n !== d.n || (d.t !== undefined && d.t !== o.t)) voer(s => { if (s.weg && s.weg.includes(p) && !d.weer) return false; if (s.weg) s.weg = s.weg.filter(q => q !== p); g.REGELS.erbij(s, p, d.n, d.t !== undefined ? d.t : (o ? o.t : null)); });
    return;
  }
  if (d.a === 'baas') { if (p !== g.REGELS.leider(S)) return; return beheer(d); }
  if (d.a === 'weg') return void voer(s => { if (!s.sp[p]) return false; if (s.f === 'lobby') delete s.sp[p]; else s.sp[p].on = false; N.hier[p] = 0; });
  voer((s, G) => g.REGELS.doe(s, G, p, d));
}
function beheer(d) { // de spelleider
  const S = N.S, R = g.REGELS;
  switch (d.d) {
    case 'cfg': return void voer(s => { if (s.f !== 'lobby') return false; if (R.DUUR.includes(d.cfg.min)) s.cfg.min = d.cfg.min; ['act', 'simpel'].forEach(k => { if (typeof d.cfg[k] === 'boolean') s.cfg[k] = d.cfg[k]; }); });
    case 'start': return void voer((s, G) => { if (s.f !== 'lobby' || R.begin(s) === false) return false; Object.assign(G, R.geheim()); });
    case 'pauze': return pauze(true); case 'verder': return pauze(false);
    case 'volgende': if (S.f === 'spel' && !S.pz && S.x && S.x.id === d.x) om(true); return;
    case 'stop': return void voer(s => { if (s.f !== 'spel') return false; s.pz = false; R.einde(s); });
    case 'opnieuw': return void voer(s => { if (s.f !== 'einde') return false; const o = R.nieuw(s.code); Object.keys(s).forEach(k => { if (!['sp', 'cfg', 'baas', 'tv', 'weg', 'xi', 'code'].includes(k)) delete s[k]; }); Object.keys(o).forEach(k => { if (s[k] === undefined) s[k] = o[k]; }); s.x = null; if (!s.sp[s.baas] || !s.sp[s.baas].on) s.los = 1; }); // wie nu de leiding heeft, houdt die
    case 'eruit': return void voer(s => { if (!Object.hasOwn(s.sp, d.wie) || d.wie === R.leider(s)) return false; delete s.sp[d.wie]; (s.weg = s.weg || []).push(d.wie); });
  }
}
const stil = () => nu() < N.stil;

/* ---------- berichten ---------- */
const beter = d => d.e > N.e || (d.e === N.e && N.h && d.h < N.h);
function bericht(t, d) {
  const k = t.slice(PRE.length).split('/'); if (k[0] !== N.code || !d) return;
  if (k[1] === 'c') {
    if (d.p === N.ik && d.m === MIJ) { N.echo = nu(); if (!N.echo1) N.echo1 = nu(); }
    if (d.a === 'peil' || !N.bank || stil() || !d.p || !d.u || N.gezien.has(d.u)) return; N.gezien.add(d.u); if (N.gezien.size > 600) N.gezien = new Set([...N.gezien].slice(-300));
    try { commando(d); } catch (e) { console.error(e); } return;
  }
  if (!Number.isSafeInteger(d.e) || d.e < 0 || d.e > N.e + 1000 || typeof d.h !== 'string' || !Number.isSafeInteger(d.n)) return;
  if (k[1] === 's' && !(Number.isFinite(d.d) && g.REGELS.geldig(d.S) && d.S.code === N.code)) return;
  if (N.bank) { if (d.h === N.h || (k[1] === 's' && d.h === N.oud && d.e === N.e) || !beter(d)) return; // N.oud: het bewaarde bericht van onszelf, van voor het verversen
    N.bank = false; N.moetHervat = 0; clearTimeout(klok); }
  if (k[1] === 'h') { if (d.e === N.e && d.h === N.h) { if (d.weg) { N.laatst = nu() - DODE; N.wees = true; return; } gehoord(); if (d.n > N.n) zeg({ a: 'vraag' }); } else if (beter(d)) { gehoord(); zeg({ a: 'vraag' }); } return; }
  if (k[1] !== 's' || !(beter(d) || (d.e === N.e && d.h === N.h && d.n > N.n) || !N.h)) return;
  N.e = d.e; N.h = d.h; N.n = d.n; N.S = d.S; gehoord(); N.einde = nu() + d.d;
  N.wissel(N.S, d.d);
}

/* ---------- elke seconde ---------- */
function tik() {
  const gat = nu() - N.vorig; N.vorig = nu();
  if (gat > 6000) wakker();
  if (!N.code) return;
  if (nu() - N.peil > 2000 && (N.bank || nu() - N.laatst > 6000)) { N.peil = nu(); zeg({ a: N.bank ? 'peil' : 'vraag' }); }
  // we vragen wel, maar horen onszelf niet terug: de verbinding is dood. Verbreken, dan komt er vanzelf een nieuwe
  if (aan() && nu() - N.echo > 9000 && nu() - N.laatst > 9000 && nu() - (N.knip || 0) > 15000) { N.knip = nu(); N.cs.forEach(c => { if (c.connected) try { c.stream.destroy(); } catch (e) {} }); }
  if (N.bank) {
    if (nu() - N.echo > 9000) { if (!N.moetHervat) { clearTimeout(klok); tel(); N.S.dl = Math.max(4000, rest()); N.moetHervat = 1; } N.stil = nu() + 3000; } // geen bereik: het spel staat stil, en straks eerst luisteren
    if (stil()) return; if (N.moetHervat) { const vers = N.moetHervat === 2; N.moetHervat = 0; N.e++; N.h = ikBank(); N.fase = 0; Object.keys(N.S.sp).concat(N.S.tv || []).forEach(p => { if (N.S.tv && N.S.tv.includes(p) || N.S.sp[p].on) N.hier[p] = nu(); }); if (vers) g.REGELS.hervat(N.S); else N.S.dl = Math.max(N.S.dl, 6000); zetKlok(); stuur(); } // 2: na verversen zijn de geheime keuzes weg
    if (N.S.f === 'spel' && !N.S.pz && nu() > N.einde + 1500) om();
    if (!N.S.pz && nu() - N.fase > g.REGELS.geduld(N.S)) voer(s => { s.x.vrij = 1; }); // de gooier reageert niet: nu mag het hele team
    if (!(N.t = (N.t || 0) + 1) || N.t % 3 === 0) pub('h', { e: N.e, h: N.h, n: N.n });
    N.hier[N.ik] = nu(); let w = false;
    Object.entries(N.S.sp).forEach(([p, o]) => { const on = nu() - (N.hier[p] || 0) < 22000; if (o.on !== on) { o.on = on; w = true; } });
    { const b = N.S.sp[N.S.baas]; if (!b || b.on) { N.baasWeg = 0; if (N.S.los && b) { delete N.S.los; w = true; } } else { N.baasWeg = N.baasWeg || nu(); if (N.S.f === 'lobby' && !N.S.los && nu() - N.baasWeg > WACHT) { N.S.los = 1; w = true; } } }
    if (N.S.tv) { const v = N.S.tv.filter(p => nu() - (N.hier[p] || 0) < 22000); if (v.length !== N.S.tv.length) { N.S.tv = v; w = true; } }
    if (w) { stuur(); if (N.S.x && N.S.x.in && g.REGELS.compleet(N.S)) om(); }
    return;
  }
  if (!N.S || !aan()) return;
  // bank kwijt: het eerste toestel in de rij neemt het over, de rest wacht langer
  const rij = [...(N.S.tv || []), ...Object.keys(N.S.sp).filter(p => N.S.sp[p].on).sort()].filter(p => p !== speler(N.h)), i = rij.indexOf(N.ik);
  // alleen als onze eigen berichten aantoonbaar rondkomen en de bank daar zeven tellen niet op reageert; heeft de bank zich afgemeld, dan meteen
  if (nu() - N.laatst > DODE + (i < 0 ? rij.length + 1 : i) * 3500 && N.echo1 && nu() - N.echo1 > (N.wees ? 500 : Math.min(7000, DODE / 2)) && nu() - N.echo < 4500) neemOver();
}
function neemOver() {
  N.e++; N.h = ikBank(); N.bank = true; N.echo = nu(); N.G = g.REGELS.geheim(); N.hier = {}; Object.keys(N.S.sp).forEach(p => { N.hier[p] = N.S.sp[p].on ? nu() : 0; }); (N.S.tv || []).forEach(p => { N.hier[p] = nu(); });
  if (N.S.pz) N.S.dl = Math.max(N.S.dl, 5000); g.REGELS.hervat(N.S); N.fase = 0; zetKlok(); stuur();
}
/* Toestel was in slaap: eerst luisteren of iemand anders het heeft overgenomen, dan pas weer iets rondsturen. */
function wakker() { gehoord(); N.knip = 0; if (N.bank) { N.stil = nu() + 4500; N.moetHervat = N.moetHervat || 1; clearTimeout(klok); N.S.dl = Math.max(4000, N.S.pz ? N.S.dl : N.einde - nu()); N.fase = 0; Object.keys(N.hier).forEach(p => { N.hier[p] = nu() + 5000; }); } N.cs.forEach(c => { if (!c.connected) try { c.reconnect(); } catch (e) {} }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) N.weg = nu(); else if (nu() - (N.weg || nu()) > 5000) { N.vorig = nu(); wakker(); setTimeout(() => N.hoi && N.hoi(), 400); } });
setInterval(tik, 1000);

/* ---------- een spel maken of binnenkomen ---------- */
function vrij(code) { // is deze kamercode nog vrij?
  return new Promise(ok => { const c = N.cs.find(x => x.connected); if (!c) return ok(true); const t = PRE + code + '/s'; let k = true; const f = (tt, b) => { if (tt === t && b.length) { try { k = nu() - JSON.parse(new TextDecoder().decode(b)).S.gemaakt > 86400000; } catch (e) {} } }; c.on('message', f); c.subscribe(t, () => setTimeout(() => { c.off('message', f); if (N.code !== code) c.unsubscribe(t); ok(k); }, 900)); });
}
function binnen(code) { N.code = code; N.S = null; N.bank = false; N.e = 0; N.h = null; N.n = -1; gehoord(); N.echo = nu(); N.cs.forEach(c => { if (c.connected) neem(c); }); }
function wordBank(S, e, n) { N.S = S; N.G = g.REGELS.geheim(); N.bank = true; N.e = e; N.n = n; N.h = ikBank(); N.echo = nu(); N.hier = {}; Object.keys(S.sp).forEach(p => { N.hier[p] = S.sp[p].on ? nu() : 0; }); }
function maak(code, S) { binnen(code); wordBank(S, 1, 0); stuur(); }
function terug(code) { // na verversen van de pagina: was ik de bank?
  try { const b = JSON.parse(localStorage.getItem('bvdb-bank')); if (b && b.code === code && b.S.v === g.REGELS.VERSIE && speler(b.h) === N.ik && nu() - b.t < 6 * 3600000) { binnen(code); wordBank(b.S, b.e, b.n + 5); N.oud = b.h; N.stil = nu() + 3500; N.moetHervat = 2; if (!N.S.pz) N.S.dl = Math.max(5000, b.S.dl); return true; } } catch (e) {} return false;
}
function uit() { if (N.code) { if (N.bank && !stil()) { const s = N.S; if (s.sp[N.ik]) { if (s.f === 'lobby') delete s.sp[N.ik]; else s.sp[N.ik].on = false; } if (s.tv) s.tv = s.tv.filter(p => p !== N.ik); N.n++; pub('s', { e: N.e, h: N.h, n: N.n, d: rest(), S: N.S }, true); pub('h', { e: N.e, h: N.h, n: N.n, weg: 1 }); try { localStorage.removeItem('bvdb-bank'); } catch (e) {} } else if (!N.bank) zeg({ a: 'weg' }); N.cs.forEach(c => { try { c.unsubscribe([PRE + N.code + '/s', PRE + N.code + '/h', PRE + N.code + '/c']); } catch (e) {} }); } clearTimeout(klok); N.code = null; N.S = null; N.bank = false; N.h = null; }
g.NET = Object.assign(N, { verbind, zeg, voer, pauze, stuur, maak, binnen, terug, vrij, uit, aan, rid, volgende: om, PRE, stilstand: () => N.bank && nu() - N.echo > 9000, lokaal: d => { if (N.bank) { if (stil()) return; try { commando({ p: N.ik, u: rid(), ...d }); } catch (e) { console.error(e); } } else zeg(d); } });
})(window);
