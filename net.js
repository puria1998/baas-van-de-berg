/* Baas van de Berg: verbinding. Telefoons praten via twee openbare berichtenservers (MQTT) tegelijk; valt er één weg, dan loopt het door via de andere.
   Eén toestel is de bank: dat houdt de spelstand bij en stuurt hem rond. Valt de bank weg, dan neemt een ander toestel het vanzelf over. */
(function (g) {
'use strict';
const SERVERS = g.BVDB_SERVERS || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const PRE = 'baasvandeberg/v1/', DODE = g.BVDB_DOOD || 13000;
const rid = () => Math.random().toString(36).slice(2, 10);
const N = { cs: [], code: null, bank: false, e: 0, h: null, n: -1, S: null, G: null, laatst: 0, gezien: new Set(), hier: {}, einde: 0, pauze: 0, stil: 0, vorig: Date.now(), wissel: () => {}, stand: () => {}, ik: null, tv: false };
const nu = () => Date.now();
const aan = () => N.cs.some(c => c.connected);

function verbind() {
  if (N.cs.length || !g.mqtt) return;
  SERVERS.forEach(u => {
    let c; try { c = g.mqtt.connect(u, { clientId: 'bvdb_' + rid() + rid(), clean: true, keepalive: 20, reconnectPeriod: 2000, connectTimeout: 9000, protocolVersion: 5, queueQoSZero: false }); } catch (e) { return; }
    c.on('connect', () => { if (N.code) neem(c); N.stand(aan()); });
    c.on('close', () => N.stand(aan())); c.on('error', () => {});
    c.on('message', (t, b) => { let d = null; try { d = b.length ? JSON.parse(new TextDecoder().decode(b)) : null; } catch (e) { return; } bericht(t, d); });
    N.cs.push(c);
  });
}
function neem(c) { c.subscribe([PRE + N.code + '/s', PRE + N.code + '/h', PRE + N.code + '/c'], { qos: 1 }, () => { if (!N.bank) zeg({ a: 'vraag' }); else if (!stil()) stuur(); }); }
function pub(sub, o, r) { const m = JSON.stringify(o); N.cs.forEach(c => { if (c.connected) c.publish(PRE + N.code + '/' + sub, m, { qos: sub === 'h' ? 0 : 1, retain: !!r, properties: r ? { messageExpiryInterval: 86400 } : undefined }); }); }
const zeg = o => { if (!N.code) return; pub('c', { p: N.ik, u: rid(), ...o }); };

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
function om() { if (!N.bank || stil()) return; tel(); g.REGELS.tijd(N.S, N.G); zetKlok(); stuur(); }
/* de bank voert een wijziging uit; f geeft false als er niets veranderde */
function voer(f) {
  if (!N.bank) return false; const S = N.S, id = S.x && S.x.id, ff = S.f; const r = f(S, N.G); if (r === false) return false;
  if ((S.x && S.x.id) !== id || S.f !== ff) { if (ff !== 'spel') N.fase = nu(); tel(); zetKlok(); }
  stuur(); return true;
}
function pauze(p) { if (!N.bank || N.S.f !== 'spel' || N.S.pz === p) return; if (p) { tel(); N.S.dl = rest(); N.S.pz = true; clearTimeout(klok); } else { N.S.pz = false; zetKlok(); } stuur(); }
function commando(d) {
  const S = N.S, p = d.p; N.hier[p] = nu();
  if (d.a === 'vraag') return stuur();
  if (d.a === 'hi') {
    if (d.tv) { const w = S.tv || (S.tv = []); if (!w.includes(p)) { w.push(p); stuur(); } return; }
    const o = S.sp[p]; if (!o || !o.on || o.n !== d.n || (d.t !== undefined && d.t !== o.t)) voer(s => { if (s.weg && s.weg.includes(p) && !d.weer) return false; if (s.weg) s.weg = s.weg.filter(q => q !== p); g.REGELS.erbij(s, p, d.n, d.t !== undefined ? d.t : (o ? o.t : null)); });
    return;
  }
  if (d.a === 'baas') { if (p !== S.baas && p !== N.ik) return; return beheer(d); }
  if (d.a === 'weg') return void voer(s => { if (!s.sp[p]) return false; if (s.f === 'lobby') delete s.sp[p]; else s.sp[p].on = false; });
  voer((s, G) => g.REGELS.doe(s, G, p, d));
}
function beheer(d) { // de spelleider
  const S = N.S, R = g.REGELS;
  switch (d.d) {
    case 'cfg': return void voer(s => { if (s.f !== 'lobby') return false; if ([20, 30, 45].includes(d.cfg.min)) s.cfg.min = d.cfg.min; if (typeof d.cfg.act === 'boolean') s.cfg.act = d.cfg.act; });
    case 'start': return void voer(s => (s.f === 'lobby' ? R.begin(s) : false));
    case 'pauze': return pauze(true); case 'verder': return pauze(false);
    case 'volgende': if (S.f === 'spel' && !S.pz && S.x && S.x.id === d.x) om(); return;
    case 'stop': return void voer(s => { if (s.f !== 'spel') return false; s.pz = false; R.einde(s); });
    case 'opnieuw': return void voer(s => { if (s.f !== 'einde') return false; const o = R.nieuw(s.code); Object.keys(s).forEach(k => { if (!['sp', 'cfg', 'baas', 'tv', 'weg', 'xi', 'code'].includes(k)) delete s[k]; }); Object.keys(o).forEach(k => { if (s[k] === undefined) s[k] = o[k]; }); s.x = null; });
    case 'eruit': return void voer(s => { if (!s.sp[d.wie] || d.wie === s.baas) return false; delete s.sp[d.wie]; (s.weg = s.weg || []).push(d.wie); });
  }
}
const stil = () => nu() < N.stil;

/* ---------- berichten ---------- */
const beter = d => d.e > N.e || (d.e === N.e && N.h && d.h < N.h);
function bericht(t, d) {
  const k = t.slice(PRE.length).split('/'); if (k[0] !== N.code || !d) return;
  if (k[1] === 'c') {
    if (!N.bank || !d.p || !d.u || N.gezien.has(d.u)) return; N.gezien.add(d.u); if (N.gezien.size > 600) N.gezien = new Set([...N.gezien].slice(-300));
    try { commando(d); } catch (e) { console.error(e); } return;
  }
  if (typeof d.e !== 'number' || !d.h) return;
  if (N.bank) { if (d.h === N.h || !beter(d)) return; N.bank = false; clearTimeout(klok); }
  if (k[1] === 'h') { if (d.e === N.e && d.h === N.h) { N.laatst = nu(); if (d.n > N.n) zeg({ a: 'vraag' }); } else if (beter(d)) { N.laatst = nu(); zeg({ a: 'vraag' }); } return; }
  if (!d.S || !d.S.sp || !(beter(d) || (d.e === N.e && d.h === N.h && d.n > N.n) || !N.h)) return;
  N.e = d.e; N.h = d.h; N.n = d.n; N.S = d.S; N.laatst = nu(); N.einde = nu() + d.d;
  N.wissel(N.S, d.d);
}

/* ---------- elke seconde ---------- */
function tik() {
  const gat = nu() - N.vorig; N.vorig = nu();
  if (gat > 6000) wakker();
  if (!N.code) return;
  if (N.bank) {
    if (stil()) return; if (N.moetHervat) { N.moetHervat = false; g.REGELS.hervat(N.S); zetKlok(); stuur(); }
    if (N.S.f === 'spel' && !N.S.pz && nu() > N.einde + 1500) om();
    if (!(N.t = (N.t || 0) + 1) || N.t % 3 === 0) pub('h', { e: N.e, h: N.h, n: N.n });
    N.hier[N.ik] = nu(); let w = false;
    Object.entries(N.S.sp).forEach(([p, o]) => { const on = nu() - (N.hier[p] || 0) < 22000; if (o.on !== on) { o.on = on; w = true; } });
    if (N.S.tv) { const v = N.S.tv.filter(p => nu() - (N.hier[p] || 0) < 22000); if (v.length !== N.S.tv.length) { N.S.tv = v; w = true; } }
    if (w) { stuur(); if (N.S.x && N.S.x.in && g.REGELS.compleet(N.S)) om(); }
    return;
  }
  if (!N.S || !aan() || N.S.f === 'einde') return;
  // bank kwijt: het eerste toestel in de rij neemt het over, de rest wacht langer
  const rij = [...(N.S.tv || []), ...Object.keys(N.S.sp).filter(p => N.S.sp[p].on).sort()].filter(p => p !== N.h), i = rij.indexOf(N.ik);
  if (nu() - N.laatst > DODE + (i < 0 ? 40 : i) * 3500) neemOver();
}
function neemOver() {
  N.e++; N.h = N.ik; N.bank = true; N.G = g.REGELS.geheim(); N.hier = {}; Object.keys(N.S.sp).forEach(p => { N.hier[p] = nu(); }); (N.S.tv || []).forEach(p => { N.hier[p] = nu(); });
  if (N.S.pz) N.S.dl = Math.max(N.S.dl, 5000); g.REGELS.hervat(N.S); N.fase = 0; zetKlok(); stuur();
}
/* Toestel was in slaap: eerst luisteren of iemand anders het heeft overgenomen, dan pas weer iets rondsturen. */
function wakker() { N.laatst = nu(); if (N.bank) { N.stil = nu() + 4500; N.moetHervat = true; clearTimeout(klok); N.S.dl = Math.max(4000, N.S.pz ? N.S.dl : N.einde - nu()); N.fase = 0; Object.keys(N.hier).forEach(p => { N.hier[p] = nu() + 5000; }); } N.cs.forEach(c => { if (!c.connected) try { c.reconnect(); } catch (e) {} }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) N.weg = nu(); else if (nu() - (N.weg || nu()) > 5000) { N.vorig = nu(); wakker(); setTimeout(() => N.hoi && N.hoi(), 400); } });
setInterval(tik, 1000);

/* ---------- een spel maken of binnenkomen ---------- */
function vrij(code) { // is deze kamercode nog vrij?
  return new Promise(ok => { const c = N.cs.find(x => x.connected); if (!c) return ok(true); const t = PRE + code + '/s'; let k = true; const f = (tt, b) => { if (tt === t && b.length) { try { k = nu() - JSON.parse(new TextDecoder().decode(b)).S.gemaakt > 86400000; } catch (e) {} } }; c.on('message', f); c.subscribe(t, () => setTimeout(() => { c.off('message', f); if (N.code !== code) c.unsubscribe(t); ok(k); }, 900)); });
}
function binnen(code) { N.code = code; N.S = null; N.bank = false; N.e = 0; N.h = null; N.n = -1; N.laatst = nu(); N.cs.forEach(c => { if (c.connected) neem(c); }); }
function wordBank(S, e, n) { N.S = S; N.G = g.REGELS.geheim(); N.bank = true; N.e = e; N.n = n; N.h = N.ik; N.hier = {}; Object.keys(S.sp).forEach(p => { N.hier[p] = nu(); }); }
function maak(code, S) { binnen(code); wordBank(S, 1, 0); stuur(); }
function terug(code) { // na verversen van de pagina: was ik de bank?
  try { const b = JSON.parse(localStorage.getItem('bvdb-bank')); if (b && b.code === code && b.h === N.ik && nu() - b.t < 6 * 3600000) { binnen(code); wordBank(b.S, b.e, b.n + 5); N.stil = nu() + 3500; N.moetHervat = true; if (!N.S.pz) N.S.dl = Math.max(5000, b.S.dl); return true; } } catch (e) {} return false;
}
function uit() { if (N.code) { if (!N.bank) zeg({ a: 'weg' }); N.cs.forEach(c => { try { c.unsubscribe([PRE + N.code + '/s', PRE + N.code + '/h', PRE + N.code + '/c']); } catch (e) {} }); } clearTimeout(klok); N.code = null; N.S = null; N.bank = false; N.h = null; }
g.NET = Object.assign(N, { verbind, zeg, voer, pauze, stuur, maak, binnen, terug, vrij, uit, aan, rid, volgende: om, PRE, lokaal: d => { if (N.bank) { try { commando({ p: N.ik, u: rid(), ...d }); } catch (e) { console.error(e); } } else zeg(d); } });
})(window);
