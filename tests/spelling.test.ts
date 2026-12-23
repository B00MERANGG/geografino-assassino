import { describe, expect, it } from 'vitest';
import { Matcher } from '../src/match';
import { fill, forgive, prompts, read } from '../src/questions';
import { isCapital } from '../src/rounds';
import { byId, countries } from '../src/world';

/** Spellings that people really use, or would when they only know the name by ear. */
const CAPITALS: Record<string, string> = {
  MRT: 'nuwakshot nwakchot nouakshott nuakshot nuakchot nouakchot noukchott nawakshot nouaqchott nuwakchut nwakshott nowakshot nuwaqshut nouakchout',
  SDN: 'kartoum khartum hartoum khartoom kartum qartoum', SAU: 'riad riyad riyadh ryad reyadh arriyad', TUN: 'tounis tunes tounes tunus', DZA: 'aljiers aljazair eljazair alger aldjazair elgezair',
  MAR: 'rabatt ribat rabbat', EGY: 'kairo qahira alqahira elkahira cayro', IRQ: 'bagdad bagdhad baghdadd bughdad', SYR: 'dimashq damascas dimachq dimeshk', LBN: 'beyrouth bayrut beyrut beiruth bairout',
  JOR: 'aman ammann ammaan', KWT: 'koweit kuweit kuwayt alkuwait', QAT: 'doha dowha addawha dawha', ARE: 'abu dabi abou dhabi abudhaby abuzabi', OMN: 'mascat muskat masqat mascate', YEM: 'sana sanaa sanae sanaaa', LBY: 'tripolli tarabulus trablous tarablus',
  DJI: 'jibuti jibouti djibuti gibouti', SOM: 'mogadiscio mogadisho muqdisho mogadishou mugadishu', TCD: 'ndjamena njamena injamena', BFA: 'wagadougou wagadugu ouagadogou uagadugu ougadougou wagadogo', CIV: 'yamusukro yamoussoukro yamousoukro yamusokro',
  AFG: 'kaboul kabol kabool', IRN: 'teheran tahran tehran', PAK: 'islambad islamabbad islam abad', UZB: 'tachkent toshkent tashkand', KGZ: 'bichkek bishkeck bishkik', TJK: 'douchanbe dushanbeh dushambe', TKM: 'achgabat ashkhabad ashgabad achkhabad', KAZ: 'astanna',
  MNG: 'ulan bator oulan bator ulanbatar oulanbaatar ulaan batar', NPL: 'katmandu katmandou khatmandu kathmandou', BGD: 'dacca daka dakka', LKA: 'colombo kolombo', CHN: 'bejing beijin pekin peking', PRK: 'pyong yang piongyang pyongyong pionyang', KHM: 'pnom penh phnompen nom pen pnompenh',
  ISL: 'reykjavic reikjavik rekjavik reykyavik raykjavik', UKR: 'kiev kyev kyiev kief', GEO: 'tiblisi tbilissi tiflis tbilisy', ARM: 'erevan yerivan yeravan', AZE: 'bakou bakoo', HUN: 'budapesht boudapest', ROU: 'bucarest bukarest bukharest', BGR: 'sofya', MDA: 'kishinev chisinau kishinau chishinau',
  ETH: 'adis abeba addis abeba adis ababa addisababa', ERI: 'asmera azmara', MDG: 'antananarivou antananrivo tananarive', MWI: 'lilongwe lilongwé lilongoue', COM: 'moroni maroni', MDV: 'malé', BRN: 'bandar seri begawan bandar sri begawan', LAO: 'vientian vientianne viangchan', TON: 'nukualofa nukuʻalofa noukoualofa',
  HTI: 'port au prince porto prince port oprince', PRY: 'asuncion assuncion asounsion', NIC: 'managwa', HND: 'tegusigalpa tegucigalpa tegoucigalpa', SEN: 'dakkar', GAB: 'librevil libreville', CMR: 'yaounde yaunde yawunde yaoundi', PSE: 'alquds jerusalem ramallah ram allah',
};
/** The answer that a text gets when every capital may claim it. */
const claimed = (text: string) => countries.filter((c) => isCapital(c, text)).map((c) => c.id);
const several = /^(abu|abou|islam|ulan|oulan|ulaan|pyong|pnom|nom|adis|addis|bandar|port|porto|ram)$/;
/** Splits the lists above; a few names have more than one word. */
function split(line: string): string[] {
  const out: string[] = [], words = line.split(' ');
  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    if (several.test(w)) { w += ` ${words[++i]}`; if (/^(bandar (seri|sri)|port au)$/.test(w)) w += ` ${words[++i]}`; }
    out.push(w);
  }
  return out;
}

const COUNTRIES: Record<string, string> = {
  MRT: 'moritania mauretania moritanya muritania', KGZ: 'kirgizstan kirghizistan kyrgistan kirgistan', KAZ: 'kazakstan qazaqstan khazakstan', TJK: 'tadjikistan tajikstan tadzhikistan', TKM: 'turkmenstan tourkmenistan', AZE: 'azerbaidjan azarbaijan azerbaigan aserbaidschan', QAT: 'katar quatar gatar', KWT: 'koweit kuweit',
  DJI: 'jibuti jibouti djibuti gibuti', LBY: 'libia lybia libiya', EGY: 'egipt ejypt', DZA: 'aljeria algerie', MAR: 'maroco moroko morroco', TUN: 'tunisya tounisia', JOR: 'jordania jorden', LBN: 'libanon lebanan liban', SAU: 'saudi arabya saoudi arabia', PHL: 'filipines philipines phillipines filippines', KHM: 'kambodia cambodja kambodja',
  LIE: 'lichtenstein leichtenstein lichtenshtein', ZWE: 'zimbabwé zimbabwee simbabwe', MOZ: 'mosambik mozambik mozambic', BWA: 'botsuana botswanna', CIV: 'ivory cost', TCD: 'tchad tshad', COM: 'komoros comoras', LKA: 'shri lanka siri lanka srilanca', MMR: 'mianmar myanmarr', KEN: 'kenia kenja', SYC: 'seychels seishelles seychelle', VUT: 'vanuatou vanouatou', NZL: 'new zeeland new zeland',
};
const pairs = /^(saudi|saoudi|ivory|shri|siri|new)$/;
function words(line: string) { const o: string[] = [], w = line.split(' '); for (let i = 0; i < w.length; i++) o.push(pairs.test(w[i]) ? `${w[i]} ${w[++i]}` : w[i]); return o; }

describe('names spelled by ear', () => {
  it('takes them for capitals, and for one capital only', () => {
    const bad = Object.entries(CAPITALS).flatMap(([id, line]) => split(line).filter((t) => !claimed(t).includes(id) || claimed(t).length > (t === 'daka' ? 2 : 1)).map((t) => `${byId.get(id)!.capital}: ${t} -> ${claimed(t).join() || 'nothing'}`));
    expect(bad).toEqual([]);
  });
  it('never takes one capital, or one country, for another', () => {
    const wrong = countries.flatMap((c) => c.capitalKeys.flatMap((k) => claimed(k).filter((id) => id !== c.id && !byId.get(id)!.capitalKeys.includes(k)).map((id) => `${k} -> ${byId.get(id)!.capital}`)));
    expect(wrong).toEqual([]);
    const m = new Matcher(countries);
    for (const [t, id] of Object.entries({ slovakya: 'SVK', sloveniya: 'SVN', nigerya: 'NGA', nijer: 'NER', austriya: 'AUT', australya: 'AUS', gwinea: 'GIN', zembia: 'ZMB', gembia: 'GMB', malawy: 'MWI', libiria: 'LBR', ureguay: 'URY', baraguay: 'PRY', moritius: 'MUS', moritania: 'MRT' })) {
      const h = m.match(t, () => false);
      expect(h.type === 'hit' ? h.id : m.fuzzy(t), t).toBe(id);
    }
  });
  it('puts thousands of spellings by ear on the right answer of the expedition', async () => {
    await fill(prompts);
    const ways: [RegExp, string][] = [[/ou/g, 'u'], [/u/g, 'oo'], [/ch/g, 'sh'], [/sh/g, 'ch'], [/kh/g, 'k'], [/k/g, 'c'], [/c(?![hei])/g, 'k'], [/ph/g, 'f'], [/y/g, 'i'], [/i/g, 'ee'], [/(.)\1/g, '$1'], [/e\b/g, ''], [/z/g, 's'], [/q/g, 'k'], [/w/g, 'ou'], [/j/g, 'dj'], [/h/g, ''], [/a/g, 'e']];
    let right = 0, none = 0;
    const wrong: string[] = [];
    for (const p of prompts) {
      const step = Math.max(1, Math.floor(p.answers.length / 3)); // a few from every list
      for (let i = 0; i < p.answers.length; i += step) {
        const a = p.answers[i], plain = a.name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
        const n = i % ways.length;
        let t = plain;
        for (const [from, to] of [ways[n], ways[(n + 5) % ways.length], ways[(n + 11) % ways.length]]) t = t.replace(from, to);
        if (t === plain) continue;
        const got = read(p.answers, t) ?? forgive(p.answers, t);
        if (!got) none++; else if (got === a) right++; else wrong.push(`${p.kind}: ${t} (${a.name}) -> ${got.name}`);
      }
    }
    expect(right / (right + none + wrong.length)).toBeGreaterThan(0.9);
    expect(wrong.length, wrong.join('; ')).toBeLessThan(right * 0.01);
  }, 60000);
  it('takes them for countries', () => {
    const m = new Matcher(countries), get = (t: string) => { const h = m.match(t, () => false); return h.type === 'hit' ? h.id : m.fuzzy(t); };
    const bad = Object.entries(COUNTRIES).flatMap(([id, line]) => words(line).filter((t) => get(t) !== id).map((t) => `${byId.get(id)!.name}: ${t} -> ${get(t) ?? 'nothing'}`));
    expect(bad).toEqual([]);
  });
});
