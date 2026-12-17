// Testy jadra. Len VYMYSLENÉ čísla; očakávané výsledky sú vypočítané ručne (v komentároch).
const test = require('node:test'), assert = require('node:assert/strict');
const CORE = require('./nacitaj-core.js')();

// Vymyslený profil: hodinová mzda 6,00 €, bonus Doprava 50 € pomerne podľa zmien.
const profil = (zmeny) => Object.assign({
  hodinovaSadzba4: 60000, zmenaH: 11, nocnaZmenaH: 7,
  priplatky: { sobota4: 26295, nedela4: 52590, noc4: 21036, nadcasPct: 25 },
  nezdanitelna: { rezim: 'plna' },
  deti: { do15: 0, od15: 0 }, danBonus: { rezim: 'auto' },
  stravne: [{ od: '2026-01', prispevok: 700, zdanena: 143, overene: true }],
  bonusy: [{ id: 'doprava', nazov: 'Doprava', zapnuty: true, pravidlo: 'pomerne_zmeny', sumy: [{ od: '2026-01', suma: 5000 }] }],
  zrazky: [], pn: { dvzDen4: 0 }
}, zmeny || {});
const vstup = (x) => Object.assign({ mesiac: '2026-05', avg: 0, hodiny: 110, nadcas: 0, sobota: 0, nedela: 0, sviatok: 0, noc: 0,
  dovolenkaH: 0, odmeny: 0, zmenyStravne: 0, lvH: 0, lvDni: 0, pnDni: 0, P: 10, A: 0 }, x);

test('základný mesiac, ručný výpočet', () => {
  // hrubá 660,00 + 50,00 = 710,00; odvody 35,50+9,94+28,40+21,30+7,10 = 102,24
  // základ 607,76 − 497,23 = 110,53 → daň 21,00 (21,0007); čistá 710,00 − 102,24 − 21,00 = 586,76
  const v = CORE.vypocet(vstup(), profil());
  assert.equal(v.hruba, 71000); assert.equal(v.odvodySpolu, 10224);
  assert.equal(v.zakladDane, 11053); assert.equal(v.dan, 2100); assert.equal(v.cista, 58676);
  assert.equal(v.naUcet, 58676);
});
test('nezdaniteľná časť vypnutá: daň z 607,76', () => {
  const v = CORE.vypocet(vstup(), profil({ nezdanitelna: { rezim: 'vypnuta' } }));
  assert.equal(v.dan, 11547);                 // 607,76 × 19 % = 115,4744
  assert.equal(v.cista, 71000 - 10224 - 11547);
});
test('nezdaniteľná časť vlastná suma 100 €', () => {
  const v = CORE.vypocet(vstup(), profil({ nezdanitelna: { rezim: 'vlastna', suma: 10000 } }));
  assert.equal(v.dan, 9647);                  // (607,76 − 100) × 19 % = 96,4744
});
test('deti a daňový bonus', () => {
  assert.equal(CORE.vypocet(vstup(), profil({ deti: { do15: 2, od15: 0 } })).danBonus, 20000);
  assert.equal(CORE.vypocet(vstup(), profil({ deti: { do15: 1, od15: 1 } })).danBonus, 15000);
  assert.equal(CORE.vypocet(vstup(), profil()).danBonus, 0);
  assert.equal(CORE.vypocet(vstup(), profil({ danBonus: { rezim: 'vlastny', suma: 7777 } })).danBonus, 7777);
});
test('pomerne_zmeny: denná suma zaokrúhlená na cent, najviac plná suma', () => {
  const b = (P, A, suma) => {
    const p = profil(); p.bonusy[0].sumy[0].suma = suma;
    return CORE.vypocet(vstup({ P, A, hodiny: 11 * (P - A) }), p).bonusy[0].suma;
  };
  assert.equal(b(15, 0, 10000), 10000);   // 6,67 × 15 = 100,05 → najviac 100,00
  assert.equal(b(16, 0, 10000), 10000);   // 6,25 × 16 = 100,00
  assert.equal(b(16, 1, 10000), 9375);    // 6,25 × 15 = 93,75
  assert.equal(b(15, 5, 10000), 6670);    // 6,67 × 10 = 66,70 (nie 66,67)
  assert.equal(b(15, 15, 10000), 0);      // celý mesiac chýba
  assert.equal(b(15, 20, 10000), 0);      // chýba viac než plán: nie záporná suma
});
test('pravidlo pomerne_zmeny: 2 z 10 zmien chýba → 40,00 €', () => {
  const v = CORE.vypocet(vstup({ A: 2, hodiny: 88 }), profil());
  assert.equal(v.bonusy[0].suma, 4000);
});
test('pravidlo plny_nula_pn', () => {
  const p = profil({ bonusy: [{ id: 'v', nazov: 'Vernostný', zapnuty: true, pravidlo: 'plny_nula_pn', sumy: [{ od: '2026-01', suma: 3000 }, { od: '2026-09', suma: 3800 }] }] });
  assert.equal(CORE.vypocet(vstup(), p).bonusy[0].suma, 3000);
  assert.equal(CORE.vypocet(vstup({ mesiac: '2026-10' }), p).bonusy[0].suma, 3800);   // nová suma od 2026-09
  assert.equal(CORE.vypocet(vstup({ pnDni: 1 }), p).bonusy[0].suma, 0);
});
test('pravidlo prahy_lv_pn: 0–1 dni plný, 2 dni polovica, 3+ nula, PN nula', () => {
  const p = profil({ bonusy: [{ id: 'd', nazov: 'Dochádzkový', zapnuty: true, pravidlo: 'prahy_lv_pn', pnNula: true,
    prahy: [{ odDni: 2, pct: 50 }, { odDni: 3, pct: 0 }], sumy: [{ od: '2026-01', suma: 10001 }] }] });
  const b = x => CORE.vypocet(vstup(x), p).bonusy[0].suma;
  assert.equal(b({ lvDni: 0 }), 10001); assert.equal(b({ lvDni: 1 }), 10001);
  assert.equal(b({ lvDni: 2 }), 5001);                   // polovica zaokrúhlená nahor
  assert.equal(b({ lvDni: 3 }), 0); assert.equal(b({ pnDni: 1 }), 0);
});
test('vypnutý bonus je nula; ručný prepis sumy', () => {
  const vyp = profil(); vyp.bonusy[0].zapnuty = false;
  assert.equal(CORE.vypocet(vstup(), vyp).bonusy[0].suma, 0);
  assert.equal(CORE.vypocet(vstup({ bonusSumy: { doprava: 6000 } }), profil()).bonusy[0].suma, 6000);
});
test('príplatky sa dajú prepísať', () => {
  const v1 = CORE.vypocet(vstup({ sobota: 10 }), profil());
  assert.equal(v1.riadky.sobota, 2630);                  // 10 h × 2,6295 € = 26,295 € → 26,30 € (half-up)
  const v2 = CORE.vypocet(vstup({ sobota: 10 }), profil({ priplatky: { sobota4: 30000, nedela4: 52590, noc4: 21036, nadcasPct: 25 } }));
  assert.equal(v2.riadky.sobota, 3000);
});
test('stravné: zdanená časť a zmeny', () => {
  const v = CORE.vypocet(vstup({ zmenyStravne: 18 }), profil());
  assert.equal(v.zdanenaStravne, 2574); assert.equal(v.vz, 71000 + 2574);
});
test('zrážky sa odpočítajú až z čistej', () => {
  const v = CORE.vypocet(vstup(), profil({ zrazky: [{ nazov: 'Zrážka', suma: 1000 }] }));
  assert.equal(v.naUcet, v.cista - 1000);
});
test('iný rok sa neráta', () => {
  assert.throws(() => CORE.vypocet(vstup({ mesiac: '2027-01' }), profil()), /2027/);
});
test('bez nastavení sa neráta; chybné nastavenia sa odmietnu', () => {
  assert.throws(() => CORE.vypocet(vstup(), null), /osobné nastavenia/);
  const zle = profil(); delete zle.deti;
  assert.throws(() => CORE.vypocet(vstup(), zle), /deti/);
  const zle2 = profil(); zle2.bonusy[0].pravidlo = 'hocico';
  assert.throws(() => CORE.vypocet(vstup(), zle2), /bonusy/);
});
test('vysoký príjem: appka odmietne počítať, nehádá', () => {
  // hrubá 3 300 € → základ dane pred nezdaniteľnou časťou ≈ 2 825 € (> 2 173,59 €)
  assert.throws(() => CORE.vypocet(vstup({ hodiny: 550 }), profil()), /nezdaniteľná/);
  // s vlastnou nezdaniteľnou časťou prejde, ale bonus na dieťa sa pri vysokom základe neráta automaticky
  const ok = profil({ nezdanitelna: { rezim: 'vlastna', suma: 40000 } });
  assert.doesNotThrow(() => CORE.vypocet(vstup({ hodiny: 550 }), ok));
  assert.throws(() => CORE.vypocet(vstup({ hodiny: 550 }), Object.assign(ok, { deti: { do15: 1, od15: 0 } })), /daňový bonus/);
});
test('pomôcka P,V,E', () => {
  const cfg = CORE.konfigPre('2026-05', profil());
  const p = CORE.pomocka({ P: 16, V: 1, E: 0, nocZ: 8, aDov: 0, aLv: 0, aPn: 0 }, cfg);
  assert.deepEqual([p.hodiny, p.nadcas, p.dovolenkaH, p.noc], [176, 11, 11, 56]);
});
test('overenie firmy: kým sa nezhoduje na cent, je NEOVERENÉ', () => {
  assert.equal(CORE.overenieFirmy({}).overene, false);
  const m = { '2026-05': { vyp: { cista: 58676 }, skutocna: '586,75' } };
  assert.equal(CORE.overenieFirmy(m).overene, false);
  m['2026-05'].skutocna = '586,76';
  assert.equal(CORE.overenieFirmy(m).overene, true);
  assert.equal(CORE.jeZhoda(58676, ''), false);
});
test('zmena nastavení zruší overenie', () => {
  const h1 = CORE.hashProfil(profil()), h2 = CORE.hashProfil(profil({ zrazky: [{ nazov: 'X', suma: 1 }] }));
  assert.notEqual(h1, h2);
  const m = { '2026-05': { vyp: { cista: 58676 }, skutocna: '586,76', profil: h1 } };
  assert.equal(CORE.overenieFirmy(m, h1).overene, true);
  assert.equal(CORE.overenieFirmy(m, h2).overene, false);
});
test('porovnanie po riadkoch', () => {
  const v = CORE.vypocet(vstup(), profil());
  const r = CORE.porovnajRiadky(v, { hruba: '710,00', dan: '21,01', cista: '' });
  assert.deepEqual(r.map(x => [x.kluc, x.rozdiel]), [['hruba', 0], ['dan', 1]]);
});

test('PN: náhrada nie je v hrubej, v základe odvodov ani dane; ide až do sumy na účet', () => {
  // DVZ 41,1111 €; 11 dní = 3 × 25 % + 8 × 55 % = 515 % → 41,1111 × 5,15 = 211,7222 € → nahor 211,73 €
  const p = profil({ pn: { dvzDen4: 411111 } });
  const v = CORE.vypocet(vstup({ pnDni: 11 }), p);
  assert.equal(v.riadky.pn, 21173);
  assert.equal(v.hruba, 71000); assert.equal(v.vz, 71000); assert.equal(v.cista, 58676);   // rovnako ako bez PN
  assert.equal(v.naUcet, 58676 + 21173);
});
test('PN: nad limit dní náhrada nerastie; bez PN je nula', () => {
  const p = profil({ pn: { dvzDen4: 411111 } });
  // 14 dní = 3 × 25 % + 11 × 55 % = 680 % → 41,1111 × 6,80 = 279,55548 € → 279,56 €
  assert.equal(CORE.vypocet(vstup({ pnDni: 14 }), p).riadky.pn, 27956);
  assert.equal(CORE.vypocet(vstup({ pnDni: 20 }), p).riadky.pn, 27956);
  assert.equal(CORE.vypocet(vstup({ pnDni: 0 }), p).riadky.pn, 0);
});
test('odvody: iná sadzba zdravotného a bez poistenia v nezamestnanosti', () => {
  // VZ 710,00: zdravotné 2,5 % = 17,75; nemocenské 9,94; starobné 28,40; invalidné 21,30; nezamestnanosť 0 → 77,39
  const v = CORE.vypocet(vstup(), profil({ odvodyPromile: { zdravotne: 25, nezamestnanost: 0 } }));
  assert.equal(v.odvodySpolu, 7739);
  assert.ok(v.neoverene.some(x => /sadzby odvodov/.test(x)));
  assert.ok(!CORE.vypocet(vstup(), profil()).neoverene.some(x => /sadzby odvodov/.test(x)));
});
test('odvody: neznáma alebo nezmyselná sadzba sa odmietne', () => {
  assert.throws(() => CORE.vypocet(vstup(), profil({ odvodyPromile: { hocico: 5 } })), /odvodyPromile/);
  assert.throws(() => CORE.vypocet(vstup(), profil({ odvodyPromile: { zdravotne: 5000 } })), /odvodyPromile/);
});

test('plán zmien na rok: platné hodnoty sa použijú, nezmysly sa odmietnu', () => {
  const p = profil({ plan: { '2026-05': 16, '2026-11': 15 } });
  assert.equal(CORE.planPre(p, '2026-05'), 16);
  assert.equal(CORE.planPre(p, '2026-11'), 15);
  assert.equal(CORE.planPre(p, '2026-06'), null);        // mesiac mimo plánu
  assert.equal(CORE.planPre(profil(), '2026-05'), null);  // bez plánu
  assert.doesNotThrow(() => CORE.vypocet(vstup(), p));
  assert.throws(() => CORE.vypocet(vstup(), profil({ plan: { '2026-05': 40 } })), /plan/);
  assert.throws(() => CORE.vypocet(vstup(), profil({ plan: { hocico: 10 } })), /plan/);
});

test('rozpisMesiaca: cyklus denná/nočná/2 voľné (ručne vypočítané, kotva pondelok 2026-03-02)', () => {
  const cfg = CORE.KONFIGY[2026], k = '2026-03-02';
  assert.deepEqual(CORE.rozpisMesiaca(k, '2026-03', cfg), { P: 16, noc: 8, sobota: 2, nedela: 2, sviatok: 0 });
  assert.deepEqual(CORE.rozpisMesiaca(k, '2026-02', cfg), { P: 14, noc: 7, sobota: 2, nedela: 2, sviatok: 0 });
  assert.deepEqual(CORE.rozpisMesiaca(k, '2026-04', cfg), { P: 14, noc: 7, sobota: 2, nedela: 2, sviatok: 1 });
});
test('overOsobne: cyklus musí mať reálny dátum', () => {
  assert.ok(CORE.overOsobne(profil({ cyklus: { kotva: '2026-03-02' } })));
  for (const zle of ['2026-02-30', '2026-3-2', 'abc', '']) assert.throws(() => CORE.overOsobne(profil({ cyklus: { kotva: zle } })), /cyklus/);
  assert.throws(() => CORE.rozpisMesiaca('2026-13-01', '2026-03', CORE.KONFIGY[2026]));
});
