/* Baas van de Berg: twee dobbelstenen die echt rollen. Dit rekent alleen uit hoe een steen erbij ligt en tekent hem; spel.js bepaalt wanneer. */
(function (g) {
'use strict';
/* draaimatrices, 3 bij 3 per rij; x naar rechts, y omlaag, z naar je toe */
const maal = (a, b) => [0, 3, 6].flatMap(r => [0, 1, 2].map(k => a[r] * b[k] + a[r + 1] * b[k + 3] + a[r + 2] * b[k + 6]));
const rx = h => { const c = Math.cos(h), s = Math.sin(h); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const ry = h => { const c = Math.cos(h), s = Math.sin(h); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rz = h => { const c = Math.cos(h), s = Math.sin(h); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const Q = Math.PI / 2, KIJK = rx(.42); // we kijken een beetje schuin op de steen
const BOVEN = { 1: rx(0), 2: ry(-Q), 3: rx(-Q), 4: rx(Q), 5: ry(Q), 6: ry(2 * Q) }; // zo komt dit getal boven te liggen
const KANT = { 1: ['', [0, 0, 1]], 2: ['rotateY(90deg)', [1, 0, 0]], 3: ['rotateX(90deg)', [0, -1, 0]], 4: ['rotateX(-90deg)', [0, 1, 0]], 5: ['rotateY(-90deg)', [-1, 0, 0]], 6: ['rotateY(180deg)', [0, 0, -1]] };
const OGEN = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const klem = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), tussen = (a, b, p) => a + (b - a) * p;

const html = () => '<i class="schaduw"></i><i class="schaduw"></i>' + '<div class="dob"><div class="kern">'.concat(Object.values(KANT).map(k => `<b style="transform:${k[0]} translateZ(calc(var(--d)*.46))"></b>`).join(''), '</div>', Object.keys(KANT).map(n => `<div class="vlak" style="transform:${KANT[n][0]} translateZ(calc(var(--d)*.5))">${Array.from({ length: 9 }, (_, i) => `<i${OGEN[n].includes(i) ? ' class="oog"' : ''}></i>`).join('')}</div>`).join(''), '</div>').repeat(2);

/* st: {x, y, z, r}. x en y in beeldpunten op de laag, z is de hoogte boven het bord, r de draaiing. kl: [r, g, b] van het team */
function teken(laag, i, st, d, kl) {
  const e = laag.querySelectorAll('.dob')[i], s = laag.querySelectorAll('.schaduw')[i], w = st.r;
  const hoog = Math.max(0, st.z) + d / 2 * (Math.abs(w[6]) + Math.abs(w[7]) + Math.abs(w[8]) - 1), m = maal(KIJK, w), n = v => v.toFixed(4); // op een punt staat hij hoger dan plat
  e.style.transform = `translate(${st.x.toFixed(1)}px,${(st.y - hoog * .42).toFixed(1)}px) scale(${n(1 + (st.z < 0 ? st.z : hoog) / (5 * d))}) perspective(${Math.round(5 * d)}px) matrix3d(${n(m[0])},${n(m[3])},${n(m[6])},0,${n(m[1])},${n(m[4])},${n(m[7])},0,${n(m[2])},${n(m[5])},${n(m[8])},0,0,0,0,1)`;
  const licht = v => { const b = klem((m[0] * v[0] + m[1] * v[1] + m[2] * v[2]) * -.3 + (m[3] * v[0] + m[4] * v[1] + m[5] * v[2]) * -.5 + (m[6] * v[0] + m[7] * v[1] + m[8] * v[2]) * .81), k = .58 + b * .46; return `rgb(${kl.map(c => Math.round(Math.min(255, c * k))).join()})`; };
  const vl = e.querySelectorAll('.vlak'), kn = e.querySelectorAll('.kern b'); Object.values(KANT).forEach((k, j) => { vl[j].style.backgroundColor = kn[j].style.backgroundColor = licht(k[1]); });
  s.style.transform = `translate(${(st.x + hoog * .3).toFixed(1)}px,${(st.y + d * .3 + hoog * .28).toFixed(1)}px) scale(${n(1 + hoog / (3 * d))})`; s.style.opacity = n(.5 / (1 + hoog / d));
}

/* Eén worp van één steen: van p0 het bord op, tegen de rand, terug, en stil op p1 met getal n boven. zaad maakt elke worp anders, maar op elk toestel hetzelfde. */
const BOTS = [.24, .45, .62, .76, .87, .95, 1], HOOG = [.8, .46, .24, .11, .05, .02], RAND = .42;
function baan({ p0, z0, p1, rand, d, n, zaad, draai }) {
  let k = zaad % 2147483646 + 1; const w = () => (k = k * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 4; i++) w();
  const wx = tussen(p0[0], p1[0], .55) + (w() - .5) * d * 1.6, gier = (w() - .5) * .62, rol = (4.4 + draai * 2.6 + w() * 1.4), heen = 7 + w() * 3, sx = (w() - .5) * 9, sz = (w() - .5) * 7;
  return p => {
    p = klem(p); const a = klem(p / RAND), u = klem((p - RAND) / (1 - RAND)), e = 1 - Math.pow(1 - u, 2.3), b = BOTS.findIndex(q => p < q), los = Math.pow(1 - klem(p / .74), 1.6);
    const x = p < RAND ? tussen(p0[0], wx, a) : tussen(wx, p1[0], e), y = p < RAND ? tussen(p0[1], rand, 1 - Math.pow(1 - a, 1.25)) : tussen(rand, p1[1], e);
    let z = 0; if (b === 0) { const q = p / BOTS[0]; z = z0 * (1 - q * q) + d * 1.5 * q * (1 - q); } else if (b > 0) { const q = (p - BOTS[b - 1]) / (BOTS[b] - BOTS[b - 1]); z = HOOG[b - 1] * d * 4 * q * (1 - q); }
    let h = p < RAND ? rol - heen * (1 - a) : rol * (1 - e); h -= klem((p - .5) * 3) * .8 * Math.sin(4 * h) / 4; // aan het eind kantelt hij van kant naar kant
    return { x, y, z, r: maal(rz(gier + sz * los), maal(ry(sx * los), maal(rx(h), BOVEN[n]))) };
  };
}
const kleur = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hand = (a, b, n) => maal(rx(a), maal(ry(b), BOVEN[n])); // zoals hij in je hand ligt
g.DOBBEL = { html, teken, baan, hand, kleur, BOTS, DUUR: [1080, 1500] };
})(typeof window === 'undefined' ? globalThis : window);
