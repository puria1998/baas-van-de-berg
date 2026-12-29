/* Baas van de Berg: het bord (een pistekaart), pionnen en pictogrammen. Alles is zelf getekend in SVG. */
(function (g) {
'use strict';
const { VELD, GROEP, PION } = g.INHOUD;
const XY = [[500, 905], [368, 893], [238, 878], [118, 822], [130, 690], [262, 662], [384, 600], [262, 536], [128, 500], [112, 372], [226, 296], [336, 214], [500, 158], [660, 212], [780, 288], [888, 384], [772, 446], [646, 512], [610, 652], [742, 604], [876, 560], [890, 692], [776, 778], [640, 838]];
/* pionnen: 48 bij 48, wit; var(--t) is de teamkleur voor de details */
const PIC = [
  '<circle cx="24" cy="9" r="5.5"/><path d="M10 29C10 18 16 13 24 13s14 5 14 16z"/><rect x="7" y="31" width="34" height="9" rx="4"/>',
  '<path d="M2 20h44v8H2z"/><path d="M10 13h28a6 6 0 0 1 6 6v8a8 8 0 0 1-8 8h-5c-4 0-4-5-7-5s-3 5-7 5h-5a8 8 0 0 1-8-8v-8a6 6 0 0 1 6-6z"/><path d="M12 19h9M27 19h4" stroke="var(--t)" stroke-width="3" stroke-linecap="round" fill="none"/>',
  '<rect x="6" y="17" width="31" height="6" rx="2"/><path d="M13 22v13M30 22v13M5 36h29c6 0 9-4 8-10" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>',
  '<circle cx="24" cy="33" r="11"/><circle cx="24" cy="18" r="8"/><rect x="18" y="3" width="12" height="8" rx="1"/><rect x="13" y="9.5" width="22" height="3.4" rx="1.7"/><g fill="var(--t)"><circle cx="21" cy="17" r="1.6"/><circle cx="27" cy="17" r="1.6"/><circle cx="24" cy="30" r="1.7"/><circle cx="24" cy="36" r="1.7"/></g>',
  '<path d="M17 13a7 7 0 0 1 14 0" stroke="#fff" stroke-width="4" fill="none"/><path d="M15 13h18l6 23H9z"/><circle cx="24" cy="39" r="5"/><path d="M13 29h22" stroke="var(--t)" stroke-width="3"/>',
  '<path d="M32 4 24 18" stroke="#fff" stroke-width="4" stroke-linecap="round"/><rect x="5" y="16" width="38" height="6" rx="3"/><path d="M8 24h32c0 9-6 14-16 14S8 33 8 24z"/><path d="M17 42h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
  '<path d="M13 5h15v17l10 6c4 2 5 5 5 9H13z"/><rect x="9" y="38" width="35" height="5" rx="2"/><path d="M17 13h11M17 20h11M24 29l7-3" stroke="var(--t)" stroke-width="3" stroke-linecap="round"/>',
  '<path d="M17 21v-7a8.500 8.500 0 0 1 17 0v17H17v-3l-7-6c-4-4 0-9 5-5z"/><rect x="15" y="33" width="21" height="9" rx="3"/>'
];
/* veldpictogrammen: 48 bij 48 rond het midden (24,24), kleur via currentColor */
const VPIC = {
  s: '<path d="M8 24 24 10l16 14v15H8z"/><rect x="20" y="28" width="8" height="11" fill="#fff"/>',
  k: '<g stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"><path d="M24 7v34M9.300 15.500l29.400 17M38.700 15.500l-29.400 17"/><path d="m19 10 5 5 5-5M19 38l5-5 5 5"/></g>',
  o: '<path d="m24 6 5.300 11.600 12.700 1.500-9.400 8.600 2.500 12.500L24 34l-11.100 6.200 2.500-12.500L6 19.100l12.700-1.500z"/>',
  e: '<path d="M18 8h12v10h10v12H30v10H18V30H8V18h10z"/>',
  z: '<circle cx="24" cy="24" r="9"/><g stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.500 10.500l3.600 3.600M33.900 33.900l3.600 3.600M37.500 10.500l-3.600 3.600M14.100 33.900l-3.600 3.600"/></g>',
  v: '<path d="M8 38 34 8M14 8l26 30" stroke="currentColor" stroke-width="5.500" stroke-linecap="round" fill="none"/><path d="M6 32l8 9M34 41l8-7" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  l: '<path d="M6 12 42 6" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"/><path d="M24 9v9" stroke="currentColor" stroke-width="3.500"/><rect x="10" y="18" width="28" height="21" rx="5"/><path d="M15 23h7v7h-7zM26 23h7v7h-7z" fill="var(--g)"/>',
  bar: '<path d="M10 14h22v24H10z"/><path d="M32 19h5a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-5" stroke="currentColor" stroke-width="4" fill="none"/><path d="M8 14c0-6 6-8 9-5 3-4 10-3 11 1 4-1 7 2 5 5z"/>'
};
const pion = (t, cls = '') => `<svg class="pi ${cls}" viewBox="0 0 48 48" style="--t:${PION[t].c}" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="${PION[t].c}"/><g fill="#fff" transform="translate(6.500 6.500) scale(.73)">${PIC[t]}</g></svg>`;
const VLOK = '<svg class="vl" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9 3.500l3 3 3-3M9 20.500l3-3 3 3" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';
const kleur = i => { const v = VELD[i]; return v.g ? GROEP[v.g].c : v.s === 'o' ? '#FFC42E' : v.s === 'z' ? '#FFC42E' : v.s === 'e' ? '#1F9D57' : v.s === 'v' ? '#fff' : '#fff'; };
function schijf(i) { // het ronde bord van een veld, rond (0,0), straal 44
  const v = VELD[i], k = kleur(i), wit = v.g || v.s === 'e';
  const bin = v.nr ? `<text y="17" class="nr">${v.nr}</text>` : `<g transform="translate(-26 -26) scale(1.080)" fill="currentColor" style="color:${wit ? '#fff' : '#12305A'};--g:${k}">${VPIC[v.s === 'p' ? 'bar' : v.s]}</g>`;
  return `<circle r="44" fill="${k}" stroke="#fff" stroke-width="7"/><circle r="47.500" fill="none" stroke="#12305A" stroke-opacity=".28" stroke-width="2"/>${bin}`;
}
const veldSvg = (i, cls = '') => `<svg class="vs ${cls}" viewBox="-50 -50 100 100" aria-hidden="true">${schijf(i)}</svg>`;

/* deterministische ruis, zodat elk toestel dezelfde berg ziet */
let z = 7; const rr = () => (z = (z * 16807) % 2147483647) / 2147483647;
const boom = (x, y, s) => `<path d="M${x} ${y - 30 * s}l${11 * s} ${17 * s}h${-5 * s}l${8 * s} ${13 * s}h${-28 * s}l${8 * s} ${-13 * s}h${-5 * s}z"/>`;
function bos(cx, cy, n, rx, ry) { const p = []; for (let i = 0; i < n; i++) { const a = rr() * 6.283, r = Math.sqrt(rr()); p.push([cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry, .75 + rr() * .5]); } return p.filter(([x, y]) => XY.every(([u, v]) => Math.hypot(u - x, v - (y - 12)) > 66)).sort((a, b) => a[1] - b[1]).map(([x, y, s]) => boom(Math.round(x), Math.round(y), +s.toFixed(2))).join(''); }
const huis = (x, y, s, k) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 0v-22h44V0z" fill="${k}"/><path d="M-30-20 0-42l30 22-4 5L0-34l-26 19z" fill="#fff"/><path d="M-26-15 0-34l26 19z" fill="#5A3A22"/><path d="M-13-13h8v8h-8zM5-13h8v8H5z" fill="#FFD873"/></g>`;
function pad(i) { // het stuk piste van veld i naar het volgende, in de kleur van de piste
  const a = XY[i], b = XY[(i + 1) % 24], j = (i + 1) % 24, p = XY[(i + 23) % 24], n = XY[(i + 2) % 24], q = .17;
  return { d: `M${a}C${(a[0] + (b[0] - p[0]) * q).toFixed(0)} ${(a[1] + (b[1] - p[1]) * q).toFixed(0)} ${(b[0] - (n[0] - a[0]) * q).toFixed(0)} ${(b[1] - (n[1] - a[1]) * q).toFixed(0)} ${b}`, k: VELD[j].s === 'p' ? GROEP[VELD[j].g].c : VELD[i].s === 'p' ? GROEP[VELD[i].g].c : '#7FA3C7' };
}
function berg(route) {
  z = 7; const pp = VELD.map((_, i) => pad(i));
  return `<rect x="-600" y="-400" width="2200" height="1800" fill="#9CCDEC"/>
  <path d="M-600 420-420 250-300 330-120 120 10 260 120 140 260 300H760L880 130 980 250 1120 90 1300 330 1440 230 1600 400V1400H-600z" fill="#84B9DE"/>
  <path d="M10 260 120 140 190 220 150 250 110 215 70 270zM880 130 980 250 940 262 890 200 850 220zM-120 120-20 230-90 215-130 180-190 200zM1120 90 1210 215 1140 190 1105 160 1050 200z" fill="#DDEEF9"/>
  <path d="M-600 760C-300 640-140 560-20 480L120 300 250 250 330 130 420 95 500 18 575 92 655 118 745 222 880 268 1010 430C1140 560 1300 640 1600 760V1400H-600z" fill="#F6FAFD"/>
  <path d="M500 18 575 92 655 118 745 222 880 268 1010 430C1140 560 1300 640 1600 760V900L1100 720 960 560 850 470 720 400 640 300 560 260 545 150z" fill="#D8E8F4"/>
  <path d="M500 18 545 150 560 260 520 330 505 220zM330 130 350 230 300 330 290 240zM745 222 760 330 830 400 800 300zM120 300 150 400 90 470 100 380z" fill="#BDD6EA"/>
  <path d="M-600 980C-200 900 200 960 500 960S1200 900 1600 980V1400H-600z" fill="#E3EFF8"/>
  <g fill="#2C6B58">${bos(500, 730, 16, 80, 90)}${route ? bos(210, 770, 22, 150, 60) : ''}${bos(800, 860, 26, 170, 60)}${route ? bos(20, 640, 26, 90, 170) + bos(180, 440, 10, 70, 50) : bos(700, 640, 30, 90, 60)}${bos(985, 620, 26, 80, 190)}</g>
  <g fill="#3B8069">${bos(480, 780, 8, 90, 50)}${bos(-150, 800, 60, 260, 130)}${bos(1160, 800, 60, 260, 130)}${bos(300, 960, 14, 240, 26)}${bos(740, 965, 14, 240, 26)}</g>
  ${huis(440, 985, .9, '#B5522F')}${huis(560, 990, 1, '#8C4A2C')}${huis(610, 978, .7, '#C46A3B')}${huis(392, 978, .7, '#A65B34')}
  <g stroke="#12305A" stroke-width="3" fill="none"><path d="M500 850V232"/></g><path d="M492 232h16l4 14h-24zM490 850h20l6 16h-32z" fill="#12305A"/>
  <g class="cabine"><path d="M500 0v14" stroke="#12305A" stroke-width="4"/><rect x="482" y="14" width="36" height="28" rx="7" fill="#DB2F27"/><path d="M488 20h10v10h-10zM502 20h10v10h-10z" fill="#DDEEF9"/></g>
  ${route ? `<g fill="none" stroke-linecap="round"><g stroke="#B4CFE6" stroke-width="40">${pp.map(p => `<path d="${p.d}"/>`).join('')}</g><g stroke="#fff" stroke-width="32">${pp.map(p => `<path d="${p.d}"/>`).join('')}</g><g stroke-width="11">${pp.map(p => `<path d="${p.d}" stroke="${p.k}"/>`).join('')}</g></g>` : ''}`;
}
const HUT = '<path d="M-15 12V-3L0-16 15-3v15z" fill="#fff" stroke="#12305A" stroke-width="4" stroke-linejoin="round"/>';
const HOTEL = '<path d="M-19 14v-34h38v34z" fill="#fff" stroke="#12305A" stroke-width="4" stroke-linejoin="round"/><path d="M-11-12h7v7h-7zM4-12h7v7H4zM-11 0h7v7h-7zM4 0h7v7H4z" fill="#12305A"/>';
const BOVEN = new Set([4, 7, 9, 17, 20]); // bij deze velden staat de naam boven de schijf, onder is geen plaats
function maak(el) {
  el.innerHTML = `<svg class="bord berg" viewBox="0 0 1000 1000" aria-hidden="true">${berg(true)}</svg>
  <svg class="bord" viewBox="0 0 1000 1000" role="group" aria-label="Pistekaart met 24 plekken, blader met de pijltjes">
    <g class="velden">${VELD.map((v, i) => `<g class="veld" data-i="${i}" transform="translate(${XY[i]})" role="button" tabindex="${i ? -1 : 0}" aria-label="${v.n}"><circle r="62" fill="transparent"/><circle class="ring" r="56" fill="none" stroke-width="11"/><circle class="puls" r="60" fill="none" stroke="#FFC42E" stroke-width="13"/>${schijf(i)}<g class="gb" transform="translate(36 38)"></g><g class="eig" transform="translate(-37 38)"></g></g>`).join('')}</g>
    <g class="namen">${VELD.map((v, i) => `<text class="nm" x="${XY[i][0]}" y="${XY[i][1] + (BOVEN.has(i) ? -66 : 82)}">${v.n}</text>`).join('')}</g>
    <g class="pot" transform="translate(500 56)"><rect x="-52" y="-22" width="104" height="38" rx="6" fill="#12305A"/><text y="8">pot 0</text></g><g class="pions"></g></svg>`;
}
const PLAATS = [[[0, -46]], [[-29, -42], [29, -42]], [[-44, -28], [0, -54], [44, -28]], [[-52, -14], [-22, -50], [24, -50], [54, -14]]];
const plek = (i, k, n) => { const p = n <= 4 ? PLAATS[n - 1][k] : [Math.cos(-Math.PI / 2 + k / n * 6.283) * 52, Math.sin(-Math.PI / 2 + k / n * 6.283) * 52]; return [XY[i][0] + p[0], XY[i][1] + p[1]]; };
g.BORD = { XY, PIC, maak, pion, veldSvg, VLOK, HUT, HOTEL, plek, berg, kleur };
})(window);
