// The lists behind the questions of the expedition. Which of them are asked is in selection.ts.
import cities from './data/cities.json';
import long from './data/landmarks.json';
import { batch1 } from './batch-1';
import { batch2 } from './batch-2';
import { typos } from './match';
import { soundsLike } from './alike';
import { usualLands, type Land } from './lands';
import { normalize } from './normalize';
import { seeded, shuffle } from './random';
import { THEMES, asked, type Theme } from './selection';
import { ask } from './wording';
import { byId, countries, type Continent, type Country } from './world';

/** Our own estimate of how readily each country comes to mind, best known first. There are no player statistics behind it.
 * Judge it, and every list below, as a player from anywhere in the world would, not from one country's point of view. */
export const FAME = `USA CHN FRA GBR DEU ITA JPN IND RUS BRA CAN ESP AUS MEX EGY GRC TUR ARG ZAF KOR CHE SWE PRT NLD SAU NOR IRL BEL POL UKR
MAR THA IRN IRQ ARE DNK FIN AUT NGA PAK IDN VNM PRK NZL CUB COL CHL PER KEN QAT PHL VEN HUN HRV ISL CZE ROU
AFG SYR LBN SGP MYS ETH JAM DZA SEN GHA CMR LBY PSE SRB BGR MDG URY ECU BOL COD JOR TUN LKA BGD NPL KWT SDN CIV SOM MLI MNG YEM
VAT MCO LUX SVK SVN BIH ALB TWN KAZ PRY PAN CRI DOM HTI MMR KHM TZA UGA RWA ZWE AGO OMN BHR CYP MLT GEO ARM AZE BLR LTU
LVA EST MDA MKD MNE UNK NER TCD MOZ ZMB NAM BWA UZB LAO HND GTM NIC SLV BHS MDV FJI COG GAB GIN BFA MRT TGO BEN LBR SLE
ERI SSD BDI MWI TTO BRB TKM KGZ TJK GMB DJI CAF GNQ GNB LIE AND SMR BTN BRN PNG SUR GUY BLZ GRD LCA MUS SYC CPV LSO SWZ
WSM TON VUT SLB ATG DMA VCT KNA COM STP TLS PLW NRU KIR MHL FSM TUV`.split(/\s+/);
const fameRank = new Map(FAME.map((id, i) => [id, i]));

/** One right answer. `flag` is the country whose flag flies over the camp. */
export interface Reply { id: string; name: string; keys: string[]; flag?: string; note?: string; /** Its other names. */ also?: string[] }
/** `answers` runs from the one everybody says to the one nobody thinks of. */
export interface Prompt { topic: Topic; kind: string; text: string; answers: Reply[]; byHand?: number }
/** Up to the end of December 2026 there was one question from each of these. */
const OLD_TOPICS = ['names', 'maps', 'capitals', 'territories', 'landmarks', 'nature', 'lore'] as const;
export type Topic = (typeof OLD_TOPICS)[number] | Theme;

const GENERIC = /^(the|mount|mt|lake|river|gulf of|bay of|strait of|sea of|isle of|temple of|palace of|museum of) | (museum|palace|river|desert|bridge|tower|castle|islands?|falls|sea|cathedral|mosque|temple|national park|canal|mountains|strait|lake|gulf|bay)$/i;
/** "Mount Etna" and "etna", "the Louvre" and "louvre museum" are the same thing. */
export const plain = (text: string) => normalize(text.trim().replace(/^the /i, '').replace(GENERIC, ''));

/** "Gouda cheese" is Gouda. */
const bare = (text: string) => text.trim().replace(/ cheese$/i, '');

/** The answer that `text` means, if any. No spelling correction. Plain "Congo" is the one that fits; where both do, it is the Republic. */
export function read(answers: Reply[], text: string): Reply | undefined {
  const key = normalize(text), short = plain(bare(text));
  return answers.find((a) => a.keys.includes(key)) ?? (short ? answers.find((a) => a.keys.includes(short)) : undefined)
    ?? (CONGO.has(key) ? answers.find((a) => a.id === 'COD' && a.keys.includes('drcongo')) : undefined);
}

const CONGO = new Set(['congo', 'الكونغو', 'كونغو']);
const byFame = (a: Country, b: Country) => fameRank.get(a.id)! - fameRank.get(b.id)!;
const asCountry = (c: Country): Reply => ({ id: c.id, name: c.name, keys: c.keys, flag: c.id });
const capitalsOn = (c: Country, letter: string) => c.capital.split(' / ').filter((x) => normalize(x)[0] === letter.toLowerCase());
/** With a letter, of several capitals only the ones that start with it. */
function asCapital(c: Country, letter?: string): Reply {
  const all = c.capital.split(' / '), some = letter && all.length > 1;
  return { id: c.id, name: (some ? capitalsOn(c, letter) : all)[0], keys: some ? c.capitalKeys.filter((k) => k[0] === letter.toLowerCase()) : c.capitalKeys, flag: c.id };
}
/** "Name|other name@FLAG; ..." in order of fame. */
function parse(text: string, flag?: string): Reply[] {
  return text.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [names, own] = s.split('@');
    const all = names.split('|').map((n) => n.trim());
    return { id: all[0], name: all[0], ...(all.length > 1 ? { also: all.slice(1) } : {}), flag: own?.trim() || flag, keys: [...new Set(all.flatMap((n) => [normalize(n), plain(n)]))].filter(Boolean) };
  });
}

export const prompts: Prompt[] = [];
const add = (topic: Topic, kind: string, text: string, answers: Reply[]) => { if (answers.length >= 5) prompts.push({ topic, kind, text: ask(text), answers }); };
/** A question that half the world answers is none. */
let most = 60;
const where = (topic: Topic, kind: string, text: string, test: (c: Country) => boolean, as: (c: Country) => Reply = asCountry) => {
  const found = countries.filter(test).sort(byFame);
  if (found.length <= most) add(topic, kind, text, found.map((c) => as(c)));
};
const ids = (topic: Topic, kind: string, text: string, list: string) => { const set = new Set(list.split(' ')); where(topic, kind, text, (c) => set.has(c.id)); };
const own = (topic: Topic, text: string, answers: string, flag?: string) => add(topic, text, text, parse(answers, flag));

// ---- Countries by name and size ----
/** English names that start with another letter and are just as usual. */
const SECOND: Record<string, string> = { COG: 'Congo', COD: 'Congo-Kinshasa', CIV: 'Côte d’Ivoire', TLS: 'East Timor' };
for (const l of 'ABCEGILMNPRSTU') {
  where('names', 'letter', `A country whose English name starts with ${l}`, (c) => c.name[0] === l || !!SECOND[c.id]?.startsWith(l), (c) => (c.name[0] === l ? asCountry(c) : { ...asCountry(c), name: SECOND[c.id], keys: c.keys.filter((k) => k[0] === l.toLowerCase()) }));
  where('names', 'capital', `A country whose capital starts with ${l}`, (c) => capitalsOn(c, l).length > 0);
}
where('names', 'ending', 'A country whose English name ends in “land”', (c) => /land$/.test(c.name));
where('names', 'ending', 'A country whose English name ends in “stan”', (c) => /stan$/.test(c.name));
where('names', 'ending', 'A country with a four-letter English name', (c) => c.name.length === 4);
where('names', 'size', 'A country larger than 1 million km²', (c) => c.km2 > 1e6);
where('names', 'size', 'A country smaller than 1,000 km²', (c) => c.km2 < 1000);

// ---- Countries by place, language and habits ----
for (const k of ['Africa', 'Europe', 'Asia'] as Continent[]) where('maps', 'landlocked', `A landlocked country in ${k}`, (c) => c.continent === k && c.landlocked);
for (const k of ['Africa', 'Asia', 'North America', 'Oceania'] as Continent[]) {
  where('maps', 'island', `A country in ${k} with no land border`, (c) => c.continent === k && !c.borders.length);
}
for (const n of countries) if (n.borders.length >= 6) {
  where('maps', 'neighbour', `A country that borders ${n.name}`, (c) => n.borders.includes(c.id));
  // Nobody thinks of France next to Brazil.
  const last = prompts[prompts.length - 1].answers, i = last.findIndex((a) => a.id === 'FRA');
  if (n.continent === 'South America' && i >= 0) last.push(...last.splice(i, 1));
}
for (const l of ['Arabic', 'French', 'Spanish', 'Portuguese', 'English', 'German']) {
  where('maps', 'language', `A country where ${l} is an official or national language`, (c) => c.languages.includes(l));
}
where('maps', 'money', 'A country that uses the euro', (c) => c.euro);
where('maps', 'crowded', 'A country with seven or more land neighbours', (c) => c.borders.length >= 7);
ids('maps', 'line', 'A country crossed by the Equator', 'ECU COL BRA STP GAB COG COD UGA KEN SOM MDV IDN KIR');
ids('maps', 'coast', 'A country on the Mediterranean Sea', 'ESP FRA MCO ITA SVN HRV BIH MNE ALB GRC TUR SYR LBN PSE EGY LBY TUN DZA MAR MLT CYP');
ids('maps', 'coast', 'A country on the Baltic Sea', 'DEU DNK SWE FIN RUS EST LVA LTU POL');
ids('maps', 'coast', 'A country on the Black Sea', 'BGR GEO ROU RUS TUR UKR');
ids('maps', 'coast', 'A country on the Red Sea', 'EGY SDN ERI DJI SAU YEM JOR PSE');
ids('maps', 'coast', 'A country on the Caspian Sea', 'RUS KAZ TKM IRN AZE');
ids('maps', 'line', 'A country on the river Danube', 'DEU AUT SVK HUN HRV SRB ROU BGR MDA UKR');
ids('maps', 'habit', 'A country that drives on the left', 'GBR IRL MLT CYP AUS NZL JPN IND PAK BGD NPL BTN LKA MDV THA MYS SGP IDN BRN TLS KEN TZA UGA ZAF NAM BWA ZWE ZMB MWI MOZ LSO SWZ MUS SYC JAM BHS BRB TTO GUY SUR LCA VCT GRD KNA DMA ATG FJI PNG SLB KIR TUV NRU TON WSM');

// ---- Capitals ----
for (const k of ['Africa', 'Europe', 'Asia', 'North America', 'South America', 'Oceania'] as Continent[]) {
  where('capitals', 'continent', `A capital city in ${k}`, (c) => c.continent === k, asCapital);
}
for (const l of 'ABCDKLMNPRSTV') where('capitals', 'letter', `A capital city that starts with ${l}`, (c) => capitalsOn(c, l).length > 0, (c) => asCapital(c, l));
where('capitals', 'inland', 'The capital of a landlocked country', (c) => c.landlocked, asCapital);
where('capitals', 'island', 'The capital of a country with no land border', (c) => !c.borders.length, asCapital);
where('capitals', 'arabic', 'The capital of a country where Arabic is official', (c) => c.languages.includes('Arabic'), asCapital);
where('capitals', 'euro', 'The capital of a country that uses the euro', (c) => c.euro, asCapital);
where('capitals', 'short', 'A capital city with a name of five letters or fewer', (c) => c.capital.replace(/[^\p{L}]/gu, '').length <= 5, asCapital);

// ---- Territories ----
own('territories', 'A territory that isn’t a country of its own', `Greenland@DNK; Hong Kong@CHN; Puerto Rico@USA; Gibraltar@GBR; Bermuda@GBR; Macau|Macao@CHN; Falkland Islands|Falklands|Malvinas@GBR;
  Guam@USA; Cayman Islands|Caymans@GBR; French Guiana|Guyane@FRA; French Polynesia|Tahiti@FRA; Martinique@FRA; Guadeloupe@FRA; Faroe Islands|Faroes@DNK; Réunion|La Réunion@FRA; Isle of Man@GBR; Jersey@GBR;
  Guernsey@GBR; Aruba@NLD; Curaçao@NLD; New Caledonia@FRA; American Samoa@USA; US Virgin Islands|United States Virgin Islands@USA; British Virgin Islands|BVI@GBR; Turks and Caicos Islands|Turks and Caicos@GBR; Svalbard|Spitsbergen@NOR;
  Christmas Island@AUS; Mayotte@FRA; Saint Helena|St Helena@GBR; Sint Maarten@NLD; Saint Martin|St Martin@FRA; Saint Barthélemy|St Barts|St Barths@FRA; Bonaire@NLD; Anguilla@GBR; Montserrat@GBR; Cook Islands@NZL; Åland|Aland Islands@FIN;
  Northern Mariana Islands|Northern Marianas@USA; Saint Pierre and Miquelon|St Pierre and Miquelon@FRA; Norfolk Island@AUS; Niue@NZL; British Indian Ocean Territory|Chagos Islands|Chagos|Diego Garcia@GBR; Tristan da Cunha@GBR; Ascension Island|Ascension@GBR;
  Pitcairn Islands|Pitcairn@GBR; Wallis and Futuna@FRA; Tokelau@NZL; Cocos Islands|Cocos Keeling Islands|Keeling Islands@AUS; South Georgia|South Georgia and the South Sandwich Islands@GBR; Saba@NLD; Sint Eustatius|Statia@NLD; Jan Mayen@NOR; Clipperton Island|Clipperton@FRA; Bouvet Island|Bouvet@NOR`);
own('territories', 'A would-be country, or any other state that isn’t a UN member', `Taiwan@TWN; Palestine@PSE; Kosovo@UNK; Vatican City|Vatican|Holy See@VAT; Western Sahara|Sahrawi Republic; Northern Cyprus|Turkish Republic of Northern Cyprus;
  Somaliland; Transnistria|Pridnestrovie; Abkhazia; South Ossetia; Cook Islands@NZL; Sealand; Niue@NZL; Liberland`);
own('territories', 'A Caribbean island that isn’t an independent country', `Puerto Rico@USA; Aruba@NLD; Martinique@FRA; Guadeloupe@FRA; Curaçao@NLD; Grand Cayman|Cayman Islands|Caymans@GBR; Saint Martin|Sint Maarten|St Martin@FRA; Tortola|British Virgin Islands|BVI@GBR;
  Saint Barthélemy|St Barts|St Barths@FRA; Bonaire@NLD; Tobago@TTO; Saint Thomas|US Virgin Islands|St Thomas@USA; Anguilla@GBR; Montserrat@GBR; Barbuda@ATG; Nevis@KNA; Saint Croix|St Croix@USA; Virgin Gorda@GBR; Cayman Brac@GBR; Saint John|St John@USA; Little Cayman@GBR; Saba@NLD; Sint Eustatius|Statia@NLD; Carriacou@GRD; Bequia@VCT`);
own('territories', 'A British Overseas Territory', `Gibraltar; Bermuda; Falkland Islands|Falklands; Cayman Islands|Caymans; British Virgin Islands|BVI; Turks and Caicos Islands|Turks and Caicos; Saint Helena|St Helena|Ascension|Ascension Island|Tristan da Cunha|Saint Helena, Ascension and Tristan da Cunha; Anguilla; Montserrat;
  Pitcairn Islands|Pitcairn; British Indian Ocean Territory|Chagos Islands|Chagos|Diego Garcia; British Antarctic Territory; South Georgia|South Georgia and the South Sandwich Islands; Akrotiri and Dhekelia|Akrotiri|Dhekelia`, 'GBR');
own('territories', 'A French territory outside Europe', `Martinique; French Guiana|Guyane; Réunion|La Réunion; Guadeloupe; French Polynesia|Tahiti; New Caledonia; Mayotte; Saint Martin|St Martin; Saint Barthélemy|St Barts|St Barths; Saint Pierre and Miquelon|St Pierre and Miquelon; Wallis and Futuna; Kerguelen|French Southern and Antarctic Lands|Kerguelen Islands; Clipperton Island|Clipperton`, 'FRA');
own('territories', 'A region with its own government inside a bigger country', `Scotland@GBR; Hong Kong@CHN; Catalonia@ESP; Greenland@DNK; Wales@GBR; Northern Ireland@GBR; Tibet@CHN; Kurdistan|Iraqi Kurdistan|Kurdistan Region@IRQ; Basque Country@ESP; Sicily@ITA; Zanzibar@TZA; Sardinia@ITA; Andalusia@ESP; Macau|Macao@CHN; Quebec@CAN; Xinjiang@CHN;
  Canary Islands|Canaries@ESP; Azores@PRT; Madeira@PRT; Faroe Islands|Faroes@DNK; Galicia@ESP; Bavaria@DEU; Inner Mongolia@CHN; Balearic Islands@ESP; South Tyrol|Alto Adige@ITA; Aceh@IDN; Puntland@SOM; Bougainville@PNG; Åland|Aland Islands@FIN; Vojvodina@SRB; Nevis@KNA; Tobago@TTO; Rodrigues@MUS; Adjara|Ajaria@GEO; Gagauzia@MDA; Nakhchivan@AZE; Karakalpakstan@UZB; Guangxi@CHN; Ningxia@CHN; Bangsamoro@PHL`);
own('territories', 'A US state', `California; Texas; New York; Florida; Hawaii; Alaska; Nevada; Washington; Arizona; Illinois; Massachusetts; Colorado; New Jersey; Georgia; Ohio; Michigan; Pennsylvania; Virginia; Utah; Oregon; Louisiana; Tennessee; North Carolina; Alabama; Kansas; Mississippi; New Mexico; Minnesota; Kentucky; Montana; Oklahoma; South Carolina; Missouri; Maryland; Wisconsin; Indiana; Iowa; Connecticut; Maine; Arkansas; Wyoming; Idaho; North Dakota; South Dakota; Nebraska; Vermont; West Virginia; New Hampshire; Rhode Island; Delaware`, 'USA');
own('territories', 'A Canadian province or territory', 'Quebec; Ontario; British Columbia; Alberta; Yukon; Nova Scotia; Manitoba; Newfoundland and Labrador|Newfoundland; Saskatchewan; Nunavut; New Brunswick; Prince Edward Island|PEI; Northwest Territories', 'CAN');
own('territories', 'An Australian state or territory', 'Queensland; Victoria; New South Wales|NSW; Tasmania; Western Australia; South Australia; Northern Territory; Australian Capital Territory|ACT; Norfolk Island; Christmas Island; Cocos Islands|Cocos Keeling Islands; Jervis Bay Territory|Jervis Bay; Heard and McDonald Islands|Heard Island', 'AUS');
own('territories', 'A region of Italy', 'Sicily; Tuscany; Sardinia; Lombardy; Veneto; Lazio; Piedmont|Piemonte; Campania; Calabria; Puglia|Apulia; Liguria; Umbria; Emilia-Romagna; Abruzzo; Marche|Le Marche; Trentino-Alto Adige|South Tyrol|Trentino; Friuli-Venezia Giulia|Friuli; Aosta Valley|Valle d’Aosta; Basilicata; Molise', 'ITA');
own('territories', 'A German state', 'Bavaria; Berlin; Hamburg; Saxony; Hesse|Hessen; Baden-Württemberg|Baden Wuerttemberg; North Rhine-Westphalia|NRW; Bremen; Lower Saxony; Brandenburg; Thuringia; Saarland; Rhineland-Palatinate; Schleswig-Holstein; Saxony-Anhalt; Mecklenburg-Vorpommern|Mecklenburg-Western Pomerania', 'DEU');
own('territories', 'One of the United Arab Emirates', 'Dubai; Abu Dhabi; Sharjah; Ajman; Ras Al Khaimah|RAK; Fujairah; Umm Al Quwain', 'ARE');

// ---- Landmarks ----
own('landmarks', 'A famous museum', `Louvre@FRA; British Museum@GBR; Metropolitan Museum of Art|The Met|Met|Metropolitan Museum@USA; Museum of Modern Art|MoMA@USA; Vatican Museums|Vatican Museum@VAT; Madame Tussauds@GBR; Prado|Museo del Prado@ESP; Van Gogh Museum@NLD; Rijksmuseum@NLD; Musée d’Orsay|Orsay@FRA; Guggenheim|Guggenheim Museum|Guggenheim Bilbao@USA; Uffizi|Uffizi Gallery@ITA; Hermitage|State Hermitage Museum@RUS; Natural History Museum@GBR; Smithsonian|Smithsonian Institution@USA; Tate Modern|Tate@GBR; National Gallery@GBR; Egyptian Museum|Cairo Museum@EGY; Grand Egyptian Museum|GEM@EGY; Anne Frank House@NLD; Louvre Abu Dhabi@ARE; Acropolis Museum@GRC; Pompidou|Centre Pompidou|Pompidou Centre@FRA; Victoria and Albert Museum|V&A|VA@GBR; Topkapi|Topkapi Palace@TUR; Pergamon Museum@DEU; Reina Sofía@ESP; Museum of Islamic Art@QAT; Palace Museum|Forbidden City@CHN; Getty|Getty Center|Getty Museum@USA; Picasso Museum|Museu Picasso|Musée Picasso@ESP; Rodin Museum|Musée Rodin@FRA; Science Museum@GBR; Mercedes-Benz Museum@DEU; Borghese Gallery|Galleria Borghese@ITA; Art Institute of Chicago@USA; Vasa Museum|Vasa@SWE; National Museum of Anthropology|Museum of Anthropology@MEX; Tokyo National Museum@JPN; Ghibli Museum|Studio Ghibli Museum@JPN; National Museum of Korea@KOR; Tretyakov Gallery|Tretyakov@RUS; Munch Museum|Munch@NOR; Kunsthistorisches Museum@AUT; Mauritshuis@NLD; Deutsches Museum@DEU; Bardo Museum|Bardo National Museum@TUN; Louisiana Museum|Louisiana Museum of Modern Art@DNK; Te Papa@NZL; Gold Museum|Museo del Oro@COL; Zeitz MOCAA|Zeitz@ZAF; Terracotta Army Museum|Terracotta Army@CHN; MALBA@ARG; MASP@BRA; Museum of Black Civilisations|Museum of Black Civilizations@SEN`);
own('landmarks', 'Something to see in Paris', 'Eiffel Tower|Tour Eiffel; Louvre; Arc de Triomphe; Notre-Dame|Notre Dame Cathedral; Champs-Élysées; Sacré-Cœur|Sacre Coeur; Moulin Rouge; Montmartre; Musée d’Orsay|Orsay Museum; Catacombs|Paris Catacombs; Panthéon; Pompidou|Centre Pompidou; Tuileries|Tuileries Garden; Luxembourg Gardens|Jardin du Luxembourg|Luxembourg Garden; Palais Garnier|Opéra Garnier|Paris Opera; Place de la Concorde|Concorde; Les Invalides|Invalides; Père Lachaise|Père Lachaise Cemetery; Sainte-Chapelle; Pont Neuf; Pont Alexandre III; Trocadéro; Montparnasse Tower|Tour Montparnasse; Place des Vosges; Place Vendôme; Galeries Lafayette; Grand Palais; La Défense|Grande Arche; Orangerie|Musée de l’Orangerie; Rodin Museum|Musée Rodin; Bois de Boulogne; Shakespeare and Company; Canal Saint-Martin; Grand Mosque of Paris|Grande Mosquée de Paris; Institut du Monde Arabe|Arab World Institute; Buttes-Chaumont|Parc des Buttes-Chaumont; Petit Palais; Conciergerie; Cluny Museum|Musée de Cluny', 'FRA');
own('landmarks', 'Something to see in London', 'Big Ben|Elizabeth Tower; Tower Bridge; London Eye; Buckingham Palace; Tower of London; British Museum; Trafalgar Square; Westminster Abbey; Hyde Park; Piccadilly Circus; The Shard|Shard; Houses of Parliament|Palace of Westminster|Parliament; St Paul’s Cathedral|Saint Paul’s Cathedral|St Pauls; London Bridge; Oxford Street; Covent Garden; Harrods; Natural History Museum; Camden Market|Camden; Wembley|Wembley Stadium; Madame Tussauds; Tate Modern; National Gallery; Borough Market; Greenwich|Royal Observatory|Greenwich Observatory|Prime Meridian; Abbey Road; Notting Hill; Leicester Square; The Gherkin|Gherkin; Kensington Palace; Regent’s Park; Shakespeare’s Globe|Globe Theatre|The Globe; Victoria and Albert Museum|V&A|VA; Royal Albert Hall; Science Museum; Cutty Sark; Kew Gardens; Platform 9¾|Platform 9 3/4|King’s Cross; Hampton Court|Hampton Court Palace; Churchill War Rooms; Highgate Cemetery; Sir John Soane’s Museum', 'GBR');
own('landmarks', 'Something to see in Rome or the Vatican', 'Colosseum|Coliseum; Trevi Fountain|Trevi; Pantheon; St Peter’s Basilica|Saint Peter’s Basilica|St Peters; Roman Forum|Forum; Sistine Chapel; Spanish Steps; St Peter’s Square|Saint Peter’s Square; Vatican Museums|Vatican Museum; Piazza Navona; Castel Sant’Angelo; Mouth of Truth|Bocca della Verità; Altar of the Fatherland|Vittoriano|Victor Emmanuel II Monument; Villa Borghese|Borghese Gallery|Galleria Borghese; Circus Maximus; Trastevere; Palatine Hill|Palatine; Campo de’ Fiori; Appian Way|Via Appia; Capitoline Hill|Capitoline Museums; Piazza del Popolo; Baths of Caracalla; Trajan’s Column; Catacombs of San Callisto|Catacombs; Arch of Constantine; Santa Maria Maggiore; Janiculum|Gianicolo; Ara Pacis; Pyramid of Cestius; Aventine Keyhole; Domus Aurea; Cinecittà', 'ITA');
own('landmarks', 'Something to see in New York City', 'Statue of Liberty; Times Square; Empire State Building; Central Park; Brooklyn Bridge; One World Trade Center|World Trade Center|Freedom Tower; 9/11 Memorial|911 Memorial|Ground Zero; Rockefeller Center; Broadway; Wall Street; Grand Central|Grand Central Terminal|Grand Central Station; Metropolitan Museum of Art|The Met|Met; Chrysler Building; Museum of Modern Art|MoMA; Fifth Avenue; Madison Square Garden; Yankee Stadium; Ellis Island; Guggenheim|Guggenheim Museum; High Line; Coney Island; Chinatown; Flatiron Building|Flatiron; Charging Bull; Radio City Music Hall; American Museum of Natural History|Natural History Museum; Bronx Zoo; United Nations|UN Headquarters; St Patrick’s Cathedral; The Vessel|Vessel; Little Italy; Staten Island Ferry; Edge; Apollo Theater; Carnegie Hall; The Cloisters|Cloisters; Roosevelt Island; Katz’s Delicatessen|Katzs; Tenement Museum', 'USA');
own('landmarks', 'Something to see in Egypt', 'Pyramids of Giza|Pyramids|Great Pyramid|Giza; Great Sphinx|Sphinx; Nile|River Nile; Valley of the Kings; Abu Simbel; Karnak|Karnak Temple; Luxor Temple|Luxor; Egyptian Museum|Cairo Museum; Grand Egyptian Museum|GEM; Library of Alexandria|Bibliotheca Alexandrina; Suez Canal; Khan el-Khalili|Khan al-Khalili; Mount Sinai; Aswan High Dam|Aswan Dam|Aswan; Al-Azhar|Al-Azhar Mosque; Saladin Citadel|Cairo Citadel|Citadel; Temple of Hatshepsut|Hatshepsut; Saqqara|Step Pyramid|Pyramid of Djoser; Philae; Edfu|Temple of Horus; Siwa|Siwa Oasis; Saint Catherine’s Monastery|St Catherine; White Desert; Kom Ombo; Blue Hole; Dendera; Ibn Tulun Mosque|Ibn Tulun; Bent Pyramid|Dahshur; Citadel of Qaitbay|Qaitbay; Colossi of Memnon; Medinet Habu; Abydos; Ras Muhammad; Wadi El Hitan|Valley of the Whales', 'EGY');
own('landmarks', 'Something to see in Türkiye', 'Hagia Sophia|Ayasofya; Blue Mosque|Sultan Ahmed Mosque; Cappadocia; Topkapi Palace; Pamukkale; Grand Bazaar; Ephesus; Galata Tower; Bosphorus|Bosporus; Troy; Basilica Cistern; Dolmabahçe Palace; Mount Ararat|Ararat; Göbekli Tepe; Maiden’s Tower; Süleymaniye Mosque; Mount Nemrut|Nemrut; Ölüdeniz; Library of Celsus; Anıtkabir; Taksim Square|Taksim; Sümela Monastery; Bodrum Castle|Bodrum; Spice Bazaar|Egyptian Bazaar; Hierapolis; Lake Van; Derinkuyu; Ani; Aspendos; Çatalhöyük; Pergamon|Pergamum; Patara', 'TUR');
own('landmarks', 'Something to see in Spain', 'Sagrada Família; Camp Nou; Alhambra; Santiago Bernabéu|Bernabéu; Park Güell; Prado|Museo del Prado; La Rambla|Las Ramblas; Plaza Mayor; Royal Palace of Madrid|Royal Palace; Guggenheim Bilbao|Guggenheim; Casa Batlló; Mosque of Córdoba|Mezquita|Great Mosque of Córdoba|Córdoba Mosque; Plaza de España; Santiago de Compostela|Santiago de Compostela Cathedral; Teide|Mount Teide; Casa Milà|La Pedrera; Reina Sofía; Retiro|Retiro Park; Puerta del Sol; Alcázar of Seville|Alcazar|Real Alcázar; Giralda|Seville Cathedral; Montserrat; City of Arts and Sciences; Segovia Aqueduct|Aqueduct of Segovia; Caminito del Rey; Tibidabo; Alcázar of Segovia; El Escorial|Escorial; Ronda|Puente Nuevo; Altamira; Setas de Sevilla|Metropol Parasol; Medina Azahara; Las Médulas; Valley of the Fallen', 'ESP');
own('landmarks', 'Something to see in China', 'Great Wall of China|Great Wall; Forbidden City|Palace Museum; Terracotta Army|Terracotta Warriors; Tiananmen Square|Tiananmen; Oriental Pearl Tower; Shanghai Tower; Temple of Heaven; Victoria Peak|Victoria Harbour; Potala Palace; Summer Palace; Bund|The Bund; Three Gorges Dam; Zhangjiajie; Li River|Guilin; Bird’s Nest|Beijing National Stadium; Yellow Mountain|Huangshan; West Lake; Leshan Giant Buddha|Giant Buddha; Chengdu Panda Base|Panda Base; Shaolin Temple|Shaolin; Canton Tower; Mogao Caves; Harbin Ice Festival; Mount Tai|Taishan; Jiuzhaigou; Humble Administrator’s Garden; Longmen Grottoes; Yungang Grottoes; Zhangye Danxia|Rainbow Mountains; Fujian Tulou|Tulou; Hanging Temple', 'CHN');
own('landmarks', 'Something to see in India', 'Taj Mahal; Gateway of India; Golden Temple|Harmandir Sahib; Red Fort; Ganges|Varanasi|Ganga; India Gate; Hawa Mahal; Qutub Minar|Qutb Minar; Lotus Temple; Amber Fort|Amer Fort; Statue of Unity; Charminar; Mysore Palace; Ajanta Caves; Ellora Caves; Victoria Memorial; Jama Masjid; Humayun’s Tomb; Howrah Bridge; Khajuraho; Hampi; Konark Sun Temple|Sun Temple; Chhatrapati Shivaji Terminus|Victoria Terminus; Fatehpur Sikri; Meenakshi Temple; Mehrangarh|Mehrangarh Fort; Agra Fort; Jantar Mantar; City Palace; Sanchi|Sanchi Stupa; Chand Baori; Akshardham; Living root bridges|Root bridges; Elephanta Caves; Lake Pichola; Golconda', 'IND');
own('landmarks', 'One of the seven wonders, ancient or new', 'Great Pyramid of Giza|Pyramids of Giza|Pyramids|Great Pyramid|Giza|Pyramid of Khufu|Khufu|Pyramid of Cheops|Cheops|الأهرامات@EGY; Great Wall of China|Great Wall|China Wall|سور الصين العظيم@CHN; Colosseum|Coliseum@ITA; Taj Mahal|تاج محل@IND; Machu Picchu@PER; Christ the Redeemer|Cristo Redentor@BRA; Petra|البتراء@JOR; Hanging Gardens of Babylon|Hanging Gardens@IRQ; Chichén Itzá@MEX; Colossus of Rhodes|Colossus|Rhodes@GRC; Lighthouse of Alexandria|Pharos|Lighthouse|Alexandria@EGY; Statue of Zeus|Statue of Zeus at Olympia|Zeus@GRC; Temple of Artemis|Ephesus@TUR; Mausoleum at Halicarnassus|Mausoleum of Halicarnassus|Halicarnassus|Mausolus|Tomb of Mausolus@TUR');
own('landmarks', 'A famous bridge', 'Golden Gate Bridge@USA; Brooklyn Bridge@USA; Tower Bridge@GBR; London Bridge@GBR; Sydney Harbour Bridge|Harbour Bridge@AUS; Rialto Bridge|Rialto@ITA; Bridge of Sighs@ITA; Ponte Vecchio@ITA; Charles Bridge@CZE; Bosphorus Bridge|Bosporus Bridge|15 July Martyrs Bridge@TUR; Pont Neuf@FRA; Millau Viaduct|Millau@FRA; Pont Alexandre III@FRA; Øresund Bridge|Oresund Bridge@DNK; Stari Most|Mostar Bridge|Old Bridge@BIH; Pont du Gard@FRA; Manhattan Bridge@USA; Chain Bridge|Széchenyi Chain Bridge@HUN; Millennium Bridge@GBR; Danyang–Kunshan Grand Bridge|Danyang Kunshan@CHN; Forth Bridge@GBR; Vasco da Gama Bridge@PRT; 25 de Abril Bridge|25 April Bridge@PRT; Dom Luís I Bridge|Dom Luis Bridge@PRT; Helix Bridge@SGP; Howrah Bridge@IND; Pont d’Avignon|Pont Saint-Bénézet@FRA; Hong Kong–Zhuhai–Macau Bridge|Hong Kong Macau Bridge@CHN; Golden Bridge|Hands Bridge|Golden Hands Bridge@VNM; Akashi Kaikyo Bridge|Akashi Kaikyo@JPN; Rainbow Bridge@JPN; Crimean Bridge|Kerch Bridge; Glenfinnan Viaduct@GBR; Chapel Bridge|Kapellbrücke@CHE; Clifton Suspension Bridge@GBR; Capilano Suspension Bridge|Capilano@CAN; Si-o-se-pol@IRN; Kintai Bridge|Kintaikyo@JPN; Mackinac Bridge@USA; Confederation Bridge@CAN; Sidi M’Cid Bridge|Sidi Mcid@DZA');
own('landmarks', 'A famous tower or skyscraper', 'Eiffel Tower@FRA; Burj Khalifa@ARE; Leaning Tower of Pisa|Tower of Pisa|Pisa Tower@ITA; Big Ben|Elizabeth Tower@GBR; Empire State Building@USA; One World Trade Center|Freedom Tower@USA; Petronas Towers|Petronas Twin Towers@MYS; Burj Al Arab@ARE; The Shard|Shard@GBR; Tokyo Tower@JPN; CN Tower@CAN; Taipei 101@TWN; Willis Tower|Sears Tower@USA; Tokyo Skytree|Skytree@JPN; Chrysler Building@USA; Space Needle@USA; Shanghai Tower@CHN; Abraj Al Bait|Makkah Clock Tower|Mecca Clock Tower|Makkah Royal Clock Tower@SAU; Tower of London@GBR; Oriental Pearl Tower@CHN; The Gherkin|Gherkin@GBR; Berlin TV Tower|Fernsehturm@DEU; Galata Tower@TUR; Trump Tower@USA; Belém Tower@PRT; Marina Bay Sands@SGP; Lotte World Tower@KOR; Merdeka 118@MYS; Montparnasse Tower|Tour Montparnasse@FRA; Kingdom Centre|Kingdom Tower@SAU; N Seoul Tower|Namsan Tower|Seoul Tower@KOR; Torre Glòries|Torre Agbar@ESP; Canton Tower@CHN; Sky Tower@NZL; Ostankino Tower@RUS; Turning Torso@SWE; Milad Tower@IRN; Euromast@NLD; Iconic Tower@EGY; Cairo Tower@EGY; Giralda@ESP; Giotto’s Campanile@ITA; Minaret of Jam@AFG; Torre Latinoamericana@MEX; Torre Costanera|Costanera Center@CHL; Azadi Tower@IRN; Calgary Tower@CAN');
own('landmarks', 'A famous castle, palace or fort', 'Buckingham Palace@GBR; Versailles|Palace of Versailles@FRA; Windsor Castle@GBR; Neuschwanstein|Neuschwanstein Castle@DEU; Alhambra@ESP; Edinburgh Castle@GBR; Tower of London@GBR; Forbidden City@CHN; Kremlin|Moscow Kremlin@RUS; Bran Castle|Dracula’s Castle@ROU; Topkapi Palace@TUR; Prague Castle@CZE; Schönbrunn|Schönbrunn Palace@AUT; Red Fort@IND; Royal Palace of Madrid@ESP; Potala Palace@CHN; Winter Palace@RUS; Doge’s Palace@ITA; Chambord|Château de Chambord@FRA; Himeji Castle|Himeji@JPN; Osaka Castle@JPN; Dolmabahçe Palace@TUR; Kensington Palace@GBR; Château de Chenonceau|Chenonceau@FRA; Hampton Court Palace|Hampton Court@GBR; Pena Palace@PRT; Fontainebleau|Palace of Fontainebleau@FRA; Mysore Palace@IND; Krak des Chevaliers@SYR; Amber Fort|Amer Fort@IND; Kronborg|Elsinore@DNK; Hofburg@AUT; Sanssouci@DEU; Drottningholm|Drottningholm Palace@SWE; Peterhof|Peterhof Palace@RUS; Gyeongbokgung|Gyeongbokgung Palace@KOR; Malbork|Malbork Castle@POL; Wawel|Wawel Castle@POL; Citadel of Aleppo|Aleppo Citadel@SYR; Bled Castle@SVN; Eilean Donan|Eilean Donan Castle@GBR; Carcassonne@FRA; Predjama Castle@SVN; Château de Chillon|Chillon Castle|Chillon@CHE; Hohenzollern|Hohenzollern Castle@DEU; Bahla Fort@OMN; Lahore Fort@PAK; Fasil Ghebbi|Gondar@ETH; Citadelle Laferrière@HTI; Elmina Castle@GHA');
own('landmarks', 'A famous church, mosque, temple or shrine', 'Notre-Dame|Notre Dame Cathedral@FRA; Sagrada Família@ESP; St Peter’s Basilica|Saint Peter’s Basilica|St Peters@VAT; Great Mosque of Mecca|Masjid al-Haram|Kaaba|Al-Haram|Grand Mosque of Mecca@SAU; Hagia Sophia|Ayasofya@TUR; Westminster Abbey@GBR; Blue Mosque|Sultan Ahmed Mosque@TUR; Al-Aqsa|Al-Aqsa Mosque@PSE; Prophet’s Mosque|Al-Masjid an-Nabawi|Masjid an-Nabawi@SAU; Saint Basil’s Cathedral|St Basil’s Cathedral|St Basils@RUS; Parthenon@GRC; Angkor Wat@KHM; Dome of the Rock@PSE; Western Wall|Wailing Wall@PSE; Golden Temple|Harmandir Sahib@IND; Sheikh Zayed Mosque|Sheikh Zayed Grand Mosque@ARE; St Paul’s Cathedral|Saint Paul’s Cathedral|St Pauls@GBR; Sacré-Cœur|Sacre Coeur@FRA; Church of the Holy Sepulchre|Holy Sepulchre@PSE; Church of the Nativity|Nativity Church@PSE; Pantheon@ITA; Cologne Cathedral@DEU; Milan Cathedral|Duomo di Milano|Duomo@ITA; Hassan II Mosque|Hassan 2 Mosque@MAR; Florence Cathedral|Santa Maria del Fiore@ITA; Borobudur@IDN; St Mark’s Basilica|Saint Mark’s Basilica|St Marks@ITA; Al-Azhar|Al-Azhar Mosque@EGY; Umayyad Mosque@SYR; Karnak|Karnak Temple@EGY; Mosque of Córdoba|Mezquita@ESP; Shwedagon Pagoda|Shwedagon@MMR; Great Mosque of Djenné|Djenné Mosque@MLI; Fushimi Inari|Fushimi Inari Shrine@JPN; Kinkaku-ji|Golden Pavilion@JPN; Chartres Cathedral|Chartres@FRA; Faisal Mosque@PAK; Lalibela|Church of Saint George@ETH; Great Mosque of Algiers|Djamaa el Djazaïr@DZA; Koutoubia|Koutoubia Mosque@MAR; Tiger’s Nest|Paro Taktsang@BTN; Great Mosque of Kairouan|Mosque of Uqba@TUN; Senso-ji|Asakusa Temple@JPN; Temple of Heaven@CHN; Al-Askari Shrine|Samarra Mosque@IRQ; Imam Reza Shrine@IRN; Bahá’í Gardens@PSE; Las Lajas Sanctuary|Las Lajas@COL; Hallgrímskirkja@ISL; Al-Zaytuna Mosque|Zaytuna|Ez-Zitouna Mosque@TUN; Basilica of Our Lady of Peace|Yamoussoukro Basilica@CIV; Meteora@GRC; Etchmiadzin@ARM; Nasir al-Mulk Mosque|Pink Mosque@IRN');
own('landmarks', 'An ancient city or ruin', 'Pompeii@ITA; Machu Picchu@PER; Petra@JOR; Troy@TUR; Babylon@IRQ; Chichén Itzá@MEX; Angkor|Angkor Wat@KHM; Stonehenge@GBR; Acropolis|Parthenon@GRC; Carthage@TUN; Ephesus@TUR; Palmyra@SYR; Teotihuacan@MEX; Persepolis@IRN; Olympia@GRC; Delphi@GRC; Tikal@GTM; Luxor|Thebes|Karnak@EGY; Knossos@GRC; Herculaneum@ITA; Leptis Magna|Lepcis Magna@LBY; Sparta@GRC; Ur@IRQ; Memphis@EGY; Baalbek@LBN; Nineveh@IRQ; Jericho@PSE; Volubilis@MAR; Timgad@DZA; Mohenjo-daro@PAK; Jerash@JOR; Göbekli Tepe@TUR; Palenque@MEX; Hegra|Mada’in Salih@SAU; Tulum@MEX; Byblos@LBN; Great Zimbabwe@ZWE; Mycenae@GRC; Cusco|Cuzco@PER; Harappa@PAK; Djémila@DZA; Uruk@IRQ; Sabratha@LBY; Hattusa@TUR; Cyrene@LBY; Meroë@SDN; Copán@HND; El Jem|El Djem@TUN; Aksum|Axum@ETH; Çatalhöyük@TUR; Bagan@MMR; Paestum@ITA; Ctesiphon@IRQ; Nan Madol@FSM; Susa@IRN; Dougga|Thugga@TUN; Tiwanaku@BOL; Caral@PER; Sigiriya@LKA; Butrint@ALB; Ebla@SYR; Bulla Regia@TUN; Skara Brae@GBR; Kerkouane@TUN');
own('landmarks', 'A famous statue', 'Statue of Liberty@USA; Christ the Redeemer@BRA; David|Michelangelo’s David@ITA; Great Sphinx|Sphinx@EGY; Venus de Milo@FRA; Manneken Pis@BEL; The Little Mermaid|Little Mermaid@DNK; Moai|Easter Island heads|Easter Island statues@CHL; The Thinker|Thinker@FRA; Mount Rushmore|Rushmore@USA; Statue of Unity@IND; Terracotta Army|Terracotta Warriors@CHN; Merlion@SGP; Charging Bull@USA; Lincoln Memorial|Lincoln@USA; Winged Victory of Samothrace|Winged Victory|Nike of Samothrace@FRA; Nelson’s Column|Nelson@GBR; Leshan Giant Buddha@CHN; The Motherland Calls|Motherland Calls@RUS; Pietà@VAT; Capitoline Wolf|Romulus and Remus@ITA; Rocky|Rocky Statue@USA; Hachiko@JPN; Great Buddha of Kamakura|Kamakura Buddha@JPN; Augustus of Prima Porta@VAT; Discobolus@ITA; African Renaissance Monument@SEN; Laocoön|Laocoön and His Sons@VAT; Bronze Horseman@RUS; Atomium@BEL; Angel of the North@GBR; Spring Temple Buddha@CHN; Cristo Rei@PRT; Genghis Khan Statue|Genghis Khan@MNG; Molly Malone@IRL; Peter Pan@GBR; Ushiku Daibutsu@JPN; The Kelpies|Kelpies@GBR; Garuda Wisnu Kencana|GWK@IDN; Mother of Georgia|Kartlis Deda@GEO; Christ of the Abyss@ITA; Bamiyan Buddhas|Buddhas of Bamiyan@AFG');

// ---- Nature ----
own('nature', 'One of the fourteen mountains above 8,000 metres', 'Everest|Mount Everest|Sagarmatha|Chomolungma@NPL; K2@PAK; Annapurna@NPL; Kangchenjunga|Kanchenjunga@NPL; Nanga Parbat@PAK; Lhotse@NPL; Makalu@NPL; Cho Oyu@NPL; Manaslu@NPL; Dhaulagiri@NPL; Broad Peak@PAK; Shishapangma@CHN; Gasherbrum I|Hidden Peak|Gasherbrum 1@PAK; Gasherbrum II|Gasherbrum 2@PAK');
own('nature', 'A mountain that isn’t in the Himalayas', 'Kilimanjaro@TZA; K2@PAK; Mont Blanc@FRA; Mount Fuji|Fuji@JPN; Matterhorn@CHE; Mount Olympus|Olympus@GRC; Denali|Mount McKinley|McKinley@USA; Elbrus|Mount Elbrus@RUS; Aconcagua@ARG; Etna|Mount Etna@ITA; Vesuvius|Mount Vesuvius@ITA; Table Mountain@ZAF; Ararat|Mount Ararat@TUR; Mount Kenya@KEN; Ben Nevis@GBR; Toubkal|Jebel Toubkal@MAR; Mount Sinai@EGY; Eiger@CHE; Mount Rainier|Rainier@USA; Uluru|Ayers Rock@AUS; Mount Cook|Aoraki@NZL; Sugarloaf|Sugarloaf Mountain@BRA; Kosciuszko|Mount Kosciuszko@AUS; Snowdon|Yr Wyddfa@GBR; Zugspitze@DEU; Teide|Mount Teide@ESP; Chimborazo@ECU; Mount St Helens|Mount Saint Helens@USA; Mauna Kea@USA; Jungfrau@CHE; Damavand|Mount Damavand@IRN; Popocatépetl@MEX; Mount Whitney|Whitney@USA; Triglav@SVN; Musala@BGR; Vinson|Mount Vinson|Vinson Massif; Mount Logan|Logan@CAN; Kinabalu|Mount Kinabalu@MYS; Tahat|Mount Tahat@DZA; Ras Dashen@ETH; Puncak Jaya|Carstensz Pyramid@IDN; Pico de Orizaba|Orizaba@MEX; Roraima|Mount Roraima@VEN; Mount Cameroon@CMR; Galdhøpiggen@NOR; Kazbek|Mount Kazbek@GEO; Fitz Roy@ARG; Ojos del Salado@CHL; Mount Stanley@UGA; Chaambi|Jebel Chambi|Mount Chambi|Chambi@TUN; Hoverla@UKR; Gerlach|Gerlachovský štít@SVK');
own('nature', 'A volcano', 'Vesuvius|Mount Vesuvius@ITA; Etna|Mount Etna@ITA; Krakatoa|Krakatau@IDN; Mount Fuji|Fuji@JPN; Mount St Helens|Mount Saint Helens|St Helens@USA; Kilimanjaro@TZA; Yellowstone@USA; Eyjafjallajökull@ISL; Stromboli@ITA; Mauna Loa@USA; Kilauea@USA; Pinatubo|Mount Pinatubo@PHL; Tambora|Mount Tambora@IDN; Popocatépetl@MEX; Santorini|Thera@GRC; Cotopaxi@ECU; Mauna Kea@USA; Teide|Mount Teide@ESP; Mount Rainier|Rainier@USA; Hekla@ISL; Nyiragongo|Mount Nyiragongo@COD; Mount Pelée|Pelée@FRA; Merapi|Mount Merapi@IDN; Vulcano@ITA; Campi Flegrei|Phlegraean Fields@ITA; Katla@ISL; Piton de la Fournaise@FRA; Taal@PHL; Mayon@PHL; Ararat|Mount Ararat@TUR; Bromo|Mount Bromo@IDN; Erebus|Mount Erebus; Hunga Tonga|Hunga Tonga–Hunga Haʻapai@TON; Nevado del Ruiz@COL; Mount Cameroon@CMR; Sakurajima@JPN; Aso|Mount Aso@JPN; Villarrica@CHL; Erta Ale@ETH; Chimborazo@ECU; Fagradalsfjall@ISL; Ol Doinyo Lengai@TZA; Arenal@CRI; Masaya@NIC; Ruapehu|Mount Ruapehu@NZL; Klyuchevskaya Sopka|Klyuchevskaya|Klyuchevskoy@RUS; Yasur|Mount Yasur@VUT; Pacaya@GTM; Soufrière Hills|Soufrière@GBR; Fogo|Pico do Fogo@CPV; Karthala@COM; La Cumbre Vieja|Cumbre Vieja@ESP');
own('nature', 'A desert', 'Sahara@DZA; Gobi@MNG; Kalahari@BWA; Atacama@CHL; Arabian Desert@SAU; Antarctica|Antarctic Desert|Antarctic; Mojave@USA; Namib@NAM; Sonoran Desert|Sonora@MEX; Thar|Great Indian Desert@IND; Naqab|Negev@PSE; Patagonian Desert|Patagonia@ARG; Empty Quarter|Rub al Khali@SAU; Sinai@EGY; Death Valley@USA; Great Victoria Desert@AUS; Taklamakan@CHN; Libyan Desert@LBY; Syrian Desert@SYR; Judaean Desert|Judean Desert; Karakum@TKM; Arctic|Arctic Desert; Chihuahuan Desert|Chihuahua@MEX; Nubian Desert@SDN; Wadi Rum@JOR; Simpson Desert|Simpson@AUS; Karoo@ZAF; Great Basin Desert|Great Basin@USA; Dasht-e Kavir@IRN; Danakil@ETH; Dasht-e Lut|Lut Desert|Lut@IRN; Kyzylkum@UZB; Great Sandy Desert@AUS; Gibson Desert|Gibson@AUS; Ténéré@NER; Tabernas@ESP; Cholistan@PAK; Tanami@AUS; Ogaden@ETH; Sechura@PER; White Desert@EGY; Ordos@CHN; Margo|Dasht-e Margo@AFG');
own('nature', 'A river at least 1,000 km long', 'Nile@EGY; Amazon@BRA; Mississippi@USA; Danube@ROU; Ganges|Ganga@IND; Rhine@DEU; Yangtze@CHN; Congo@COD; Niger@NGA; Volga@RUS; Euphrates@IRQ; Tigris@IRQ; Yellow River|Huang He@CHN; Mekong@VNM; Indus@PAK; Colorado|Colorado River@USA; Loire@FRA; Amur@RUS; Zambezi@ZMB; Missouri@USA; Dnieper|Dnipro@UKR; Rio Grande|Río Bravo@MEX; Elbe@DEU; Orinoco@VEN; Tagus|Tajo|Tejo@PRT; Brahmaputra@IND; Blue Nile@ETH; Don@RUS; Lena@RUS; Ob@RUS; Yenisei|Yenisey@RUS; Vistula|Wisła@POL; Senegal@SEN; Paraná@ARG; Murray@AUS; Limpopo@MOZ; Orange River|Orange@ZAF; Yukon@USA; Ural@KAZ; White Nile@SSD; Columbia@USA; Dniester|Dnister@MDA; Darling@AUS; Irrawaddy|Ayeyarwady@MMR; Uruguay|Uruguay River@URY; Mackenzie@CAN; Volta@GHA; Ohio|Ohio River@USA; Saint Lawrence|St Lawrence@CAN; Amu Darya|Oxus@UZB; Syr Darya@KAZ; Okavango@BWA; Pearl River|Xi River@CHN; Irtysh@KAZ; Salween@MMR; Arkansas|Arkansas River@USA; Godavari@IND; Paraguay|Paraguay River@PRY; Ubangi@CAF; Tarim@CHN; Krishna@IND; Yamuna@IND; Tocantins@BRA; Shebelle@SOM; Kolyma@RUS; Magdalena|Magdalena River@COL; Pechora@RUS; Kızılırmak@TUR; Kasai@COD; Madeira@BRA; Draa@MAR; Snake River|Snake@USA');
own('nature', 'A sea', 'Mediterranean Sea|Mediterranean; Black Sea; Red Sea; Dead Sea; Caribbean Sea|Caribbean; North Sea; Baltic Sea|Baltic; Caspian Sea|Caspian; Adriatic Sea|Adriatic; Aegean Sea|Aegean; Arabian Sea; South China Sea; Sea of Japan|East Sea; Ionian Sea|Ionian; Tyrrhenian Sea|Tyrrhenian; Coral Sea; Irish Sea; Yellow Sea; Bering Sea; Norwegian Sea; Sea of Marmara|Marmara; Aral Sea|Aral; Sargasso Sea|Sargasso; Tasman Sea|Tasman; Sea of Azov|Azov; Barents Sea|Barents; East China Sea; White Sea; Philippine Sea; Java Sea; Ligurian Sea|Ligurian; Sea of Okhotsk|Okhotsk; Celtic Sea; Greenland Sea; Kara Sea; Beaufort Sea; Weddell Sea; Ross Sea; Alboran Sea|Alboran; Andaman Sea; Celebes Sea|Sulawesi Sea; Timor Sea; Labrador Sea; Arafura Sea; Banda Sea; Sulu Sea; Laptev Sea; Chukchi Sea; East Siberian Sea; Wadden Sea; Solomon Sea; Bismarck Sea; Levantine Sea; Scotia Sea; Flores Sea; Molucca Sea; Lake Tiberias|Sea of Galilee@PSE; Amundsen Sea; Bellingshausen Sea; Balearic Sea; Libyan Sea; Sea of Crete|Cretan Sea; Camotes Sea; Halmahera Sea; Ceram Sea|Seram Sea; Pechora Sea; Lincoln Sea; Davis Sea; Salton Sea; Savu Sea');
own('nature', 'A strait or a canal between seas', 'Suez Canal|Suez@EGY; Panama Canal|Panama@PAN; Strait of Gibraltar|Gibraltar@ESP; Bosphorus|Bosporus@TUR; Strait of Hormuz|Hormuz@IRN; English Channel|Channel|La Manche@GBR; Bering Strait@USA; Strait of Dover|Dover|Pas de Calais@FRA; Dardanelles|Hellespont|Çanakkale Strait@TUR; Bab-el-Mandeb|Bab al-Mandab@YEM; Strait of Malacca|Malacca@MYS; Strait of Magellan|Magellan@CHL; Taiwan Strait|Formosa Strait@TWN; Strait of Messina|Messina@ITA; Corinth Canal|Corinth@GRC; Kiel Canal|Kiel@DEU; Mozambique Channel@MOZ; Bass Strait|Bass@AUS; Cook Strait|Cook@NZL; Øresund|Oresund|The Sound@DNK; Drake Passage; Florida Strait|Straits of Florida@USA; Korea Strait|Tsushima Strait@KOR; Kerch Strait|Kerch; Strait of Sicily|Sicily|Strait of Tunis@TUN; Sunda Strait|Sunda@IDN; Palk Strait|Palk@LKA; Denmark Strait@ISL; Torres Strait|Torres@AUS; Skagerrak@NOR; Kattegat@DNK; Strait of Otranto|Otranto@ITA; Davis Strait|Davis@CAN; Hudson Strait|Hudson@CAN; Strait of Bonifacio|Bonifacio@FRA; Luzon Strait@PHL; Tatar Strait@RUS; Singapore Strait@SGP; Makassar Strait|Makassar@IDN; Lombok Strait|Lombok@IDN; Great Belt|Storebælt@DNK; Tsugaru Strait|Tsugaru@JPN; La Pérouse Strait|Soya Strait@JPN; Yucatán Channel|Yucatan@MEX; Windward Passage@CUB; Mona Passage@DOM; Foveaux Strait|Foveaux@NZL; Menai Strait|Menai@GBR; Nares Strait|Nares@CAN');
own('nature', 'A famous waterfall', 'Niagara Falls|Niagara@CAN; Victoria Falls|Mosi-oa-Tunya@ZMB; Iguazu Falls|Iguazu|Iguaçu@BRA; Angel Falls|Salto Ángel@VEN; Yosemite Falls@USA; Rhine Falls@CHE; Gullfoss@ISL; Skógafoss@ISL; Plitvice|Plitvice Waterfalls@HRV; Seljalandsfoss@ISL; Horseshoe Falls@CAN; Dettifoss@ISL; Ban Gioc|Detian Falls@VNM; Ouzoud|Ouzoud Falls@MAR; Multnomah Falls|Multnomah@USA; Blue Nile Falls|Tis Abay@ETH; Kaieteur Falls|Kaieteur@GUY; Krimml Falls|Krimml@AUT; Murchison Falls|Murchison@UGA; Kuang Si|Kuang Si Falls@LAO; Tugela Falls|Tugela@ZAF; Reichenbach Falls|Reichenbach@CHE; Sutherland Falls|Sutherland@NZL; Jog Falls|Jog@IND; Huangguoshu@CHN; Epupa Falls|Epupa@NAM; Gocta@PER; Havasu Falls|Havasu@USA; Khone Falls|Khone Phapheng@LAO; Goðafoss|Godafoss@ISL; Dudhsagar@IND; Boyoma Falls|Stanley Falls@COD; Inga Falls@COD; Svartifoss@ISL; Kalandula Falls|Kalandula@AGO; Vøringsfossen@NOR; Baatara Gorge|Baatara@LBN; Seven Sisters@NOR; Nachi Falls|Nachi@JPN; Montmorency Falls|Montmorency@CAN; Vinnufossen@NOR');
own('nature', 'A lake', 'Lake Victoria|Victoria@UGA; Lake Superior|Superior@USA; Lake Michigan|Michigan@USA; Lake Baikal|Baikal@RUS; Lake Titicaca|Titicaca@BOL; Lake Como|Como@ITA; Lake Geneva|Geneva|Lac Léman|Léman@CHE; Loch Ness@GBR; Lake Garda|Garda@ITA; Lake Ontario|Ontario@CAN; Lake Tanganyika|Tanganyika@TZA; Lake Erie|Erie@USA; Lake Huron|Huron@CAN; Lake Chad|Chad@TCD; Lake Malawi|Malawi|Lake Nyasa@MWI; Lake Bled|Bled@SVN; Caspian Sea|Caspian@KAZ; Dead Sea@JOR; Lake Tahoe|Tahoe@USA; Lake Van|Van@TUR; Lake Constance|Constance|Bodensee@DEU; Lake Ladoga|Ladoga@RUS; Aral Sea|Aral@KAZ; Great Salt Lake@USA; Lake Maggiore|Maggiore@ITA; Balaton|Lake Balaton@HUN; Lake Lucerne|Lucerne@CHE; Lake Ohrid|Ohrid@MKD; Lake Nasser|Nasser@EGY; Lake Volta|Volta@GHA; Lake Louise|Louise@CAN; Lake Annecy|Annecy@FRA; Lake Turkana|Turkana@KEN; Lake Onega|Onega@RUS; Windermere@GBR; Lake Zurich|Zurich@CHE; Great Bear Lake@CAN; Lake Maracaibo|Maracaibo@VEN; Lake Winnipeg|Winnipeg@CAN; Lake Nicaragua|Nicaragua@NIC; Lake Tana|Tana@ETH; Lake Natron|Natron@TZA; Lake Balkhash|Balkhash@KAZ; Lake Kariba|Kariba@ZMB; Lake Atitlán|Atitlan@GTM; Lake Urmia|Urmia@IRN; Issyk-Kul|Issyk Kul@KGZ; Lake Eyre|Eyre|Kati Thanda@AUS; Great Slave Lake@CAN; Loch Lomond@GBR; Vänern@SWE; Inle Lake|Inle@MMR; Lake Toba|Toba@IDN; Lake Sevan|Sevan@ARM; Lake Prespa|Prespa@ALB; Saimaa@FIN; Lake Kivu|Kivu@RWA; Lake Albert|Albert@UGA; Lake Assal|Assal@DJI; Tonlé Sap@KHM; Lake Hillier|Hillier@AUS; Lake Taupo|Taupo@NZL; Lake Edward|Edward@UGA; Qinghai Lake|Qinghai@CHN; Lake Poopó|Poopo@BOL; Khövsgöl|Lake Khovsgol|Khovsgol@MNG; Lake Vostok|Vostok; Crater Lake@USA; Lake Peipus|Peipus@EST; Lake Ichkeul|Ichkeul@TUN; Retba|Lake Retba|Pink Lake@SEN; Lake Iseo|Iseo@ITA; Vättern@SWE');
own('nature', 'An island that isn’t a country', 'Greenland@DNK; Sicily@ITA; Bali@IDN; Corsica@FRA; Crete@GRC; Sardinia@ITA; Tasmania@AUS; Ibiza@ESP; Santorini@GRC; Mallorca|Majorca@ESP; Hawaii@USA; Manhattan@USA; Tenerife@ESP; Java@IDN; Sumatra@IDN; Borneo@IDN; Easter Island|Rapa Nui@CHL; Mykonos@GRC; Rhodes@GRC; Zanzibar@TZA; Puerto Rico@USA; Alcatraz@USA; Capri@ITA; Long Island@USA; Phuket@THA; Honshu@JPN; Okinawa@JPN; Corfu@GRC; Hokkaido@JPN; Lampedusa@ITA; Gran Canaria@ESP; Réunion|La Réunion@FRA; Martinique@FRA; Saint Helena|St Helena@GBR; Elba@ITA; Lanzarote@ESP; New Guinea@PNG; Baffin Island|Baffin@CAN; Fuerteventura@ESP; Bora Bora@FRA; Tahiti@FRA; Vancouver Island|Vancouver@CAN; Gotland@SWE; Madeira@PRT; Lesbos@GRC; Kos@GRC; Jeju|Jeju Island@KOR; Ithaca@GRC; Menorca|Minorca@ESP; Skye|Isle of Skye@GBR; Isle of Man@GBR; Isle of Wight@GBR; Luzon@PHL; Mindanao@PHL; Kyushu@JPN; Zealand@DNK; Socotra@YEM; Lombok@IDN; Djerba|Jerba@TUN; Komodo@IDN; Sulawesi@IDN; Hainan@CHN; Newfoundland@CAN; Hvar@HRV; Gozo@MLT; Nantucket@USA; Shikoku@JPN; Sakhalin@RUS; Palawan@PHL; Boracay@PHL; Svalbard|Spitsbergen@NOR; Tortuga@HTI; Pantelleria@ITA; Euboea@GRC; Patmos@GRC; Ellesmere Island|Ellesmere@CAN; Bornholm@DNK; Tierra del Fuego@ARG; Fraser Island|K’gari@AUS; Novaya Zemlya@RUS; Rügen@DEU; Kangaroo Island@AUS; Oléron|Île d’Oléron@FRA; Tristan da Cunha@GBR; Pemba@TZA; Öland@SWE; Victoria Island@CAN; Saaremaa@EST; Bioko@GNQ; Kerguelen@FRA; Kerkennah|Kerkennah Islands@TUN; Sumba@IDN; Flores@IDN; Halmahera@IDN');
own('nature', 'A mountain range', 'Himalayas|Himalaya@NPL; Alps@CHE; Andes@PER; Rocky Mountains|Rockies@USA; Pyrenees@ESP; Atlas|Atlas Mountains@MAR; Urals|Ural Mountains|Ural@RUS; Caucasus@GEO; Appalachians|Appalachian Mountains@USA; Carpathians|Carpathian Mountains@ROU; Dolomites@ITA; Karakoram@PAK; Apennines@ITA; Hindu Kush@AFG; Sierra Nevada@USA; Taurus|Taurus Mountains@TUR; Balkan Mountains|Stara Planina@BGR; Zagros@IRN; Highlands|Scottish Highlands@GBR; Tatras|Tatra Mountains@POL; Southern Alps@NZL; Great Dividing Range@AUS; Drakensberg@ZAF; Altai@MNG; Pamirs|Pamir@TJK; Jura@FRA; Vosges@FRA; Aurès|Aures@DZA; Tian Shan@KGZ; Black Forest@DEU; Massif Central@FRA; Kunlun@CHN; Cascades|Cascade Range@USA; Ghats|Western Ghats@IND; Rif@MAR; Hoggar|Ahaggar@DZA; Cantabrian Mountains@ESP; Harz@DEU; Sierra Madre@MEX; Dinaric Alps@BIH; Rhodope|Rhodopes@BGR; Rwenzori|Mountains of the Moon@UGA; Tibesti@TCD; Simien Mountains|Simien@ETH; Alborz|Elburz@IRN; Transantarctic Mountains; Blue Mountains@AUS; Hajar Mountains|Hajar@OMN; Pontic Mountains|Pontic@TUR; Sudetes@CZE; Ellsworth Mountains|Ellsworth; Verkhoyansk Range|Verkhoyansk@RUS; Ozarks@USA; Dorsale|Tunisian Dorsale@TUN; Hijaz Mountains|Hejaz Mountains|Hijaz@SAU');

// ---- History, legends and other lore ----
own('lore', 'A country or empire that no longer exists', 'Soviet Union|USSR@RUS; Roman Empire|Rome@ITA; Yugoslavia@SRB; Ottoman Empire|Ottomans@TUR; Czechoslovakia@CZE; East Germany|GDR|DDR@DEU; Persian Empire|Persia|Achaemenid Empire@IRN; British Empire@GBR; Mongol Empire@MNG; Byzantine Empire|Byzantium|Eastern Roman Empire@TUR; Prussia@DEU; Austria-Hungary|Austro-Hungarian Empire@AUT; Holy Roman Empire@DEU; West Germany@DEU; Aztec Empire|Aztecs@MEX; Inca Empire|Incas@PER; Russian Empire@RUS; Carthage|Carthaginian Empire@TUN; Third Reich|Nazi Germany@DEU; Spanish Empire@ESP; Umayyad Caliphate|Umayyads@SYR; Abbasid Caliphate|Abbasids@IRQ; Mughal Empire|Mughals@IND; Ancient Egypt@EGY; Mali Empire@MLI; German Empire@DEU; Macedonian Empire@GRC; Babylonian Empire|Babylonia|Babylon@IRQ; Assyrian Empire|Assyria@IRQ; Zaire@COD; Rhodesia@ZWE; South Vietnam@VNM; Confederate States|Confederacy|Confederate States of America@USA; French Indochina|Indochina@VNM; Songhai Empire|Songhai@MLI; Almohad Caliphate|Almohads@MAR; Seljuk Empire|Seljuks@IRN; Fatimid Caliphate|Fatimids@TUN; United Arab Republic|UAR@EGY; Polish–Lithuanian Commonwealth|Poland-Lithuania@POL; Serbia and Montenegro@SRB; Republic of Venice|Venice@ITA; Khmer Empire@KHM; Republic of Texas@USA; Gran Colombia@COL; North Yemen@YEM; South Yemen@YEM; Biafra@NGA; Tanganyika@TZA; Kingdom of Hawaii@USA; Manchukuo@CHN; Orange Free State@ZAF; Transvaal@ZAF; Hafsid Kingdom|Hafsids@TUN; Kingdom of the Two Sicilies|Two Sicilies@ITA; Republic of Ragusa|Ragusa@HRV; Aghlabid Emirate|Aghlabids@TUN; Free City of Danzig|Danzig@POL; Free State of Fiume|Fiume@HRV; Tannu Tuva|Tuva@RUS; Neutral Moresnet|Moresnet@BEL');
own('lore', 'An old name of a country', 'Persia@IRN; Siam@THA; Burma@MMR; Ceylon@LKA; Zaire@COD; Rhodesia|Southern Rhodesia@ZWE; Abyssinia@ETH; Swaziland@SWZ; Mesopotamia@IRQ; Formosa@TWN; Kampuchea@KHM; Gold Coast@GHA; Upper Volta|Haute-Volta@BFA; East Pakistan@BGD; Dahomey@BEN; Belgian Congo@COD; Dutch East Indies|Netherlands Indies@IDN; Ivory Coast@CIV; Czech Republic@CZE; Cape Verde@CPV; Macedonia|FYROM@MKD; Transjordan@JOR; Tanganyika@TZA; British Honduras@BLZ; Trucial States@ARE; Northern Rhodesia@ZMB; Bechuanaland@BWA; Dutch Guiana@SUR; Basutoland@LSO; Nyasaland@MWI; South West Africa@NAM; New Hebrides@VUT; French Sudan@MLI; Ifriqiya@TUN; Malaya@MYS; French Somaliland|Afars and Issas@DJI; Gilbert Islands@KIR; Ellice Islands@TUV; Ubangi-Shari@CAF; Portuguese Guinea@GNB; Spanish Guinea@GNQ; Pleasant Island@NRU; French Indochina|Indochina@VNM; Hellas@GRC; Gaul|Gallia@FRA; Britannia|Albion@GBR; Helvetia@CHE; Hibernia@IRL; Irish Free State|Éire|Eire@IRL; Lusitania@PRT; Dacia@ROU; Colchis|Kingdom of Iberia@GEO; Bohemia@CZE; Moldavia|Bessarabia@MDA; Byelorussia|Belorussia|White Russia@BLR; Kirghizia|Kirgizia@KGZ; Turkmenia@TKM; Cathay@CHN; Hindustan@IND; Zipangu|Cipango|Nippon@JPN; Joseon|Chosen|Goryeo@KOR; Khmer Republic|Cambodge@KHM; Taprobane|Serendib|Sarandib@LKA; New Holland@AUS; Western Samoa@WSM; Friendly Islands@TON; British Solomon Islands@SLB; Portuguese East Africa@MOZ; Portuguese West Africa@AGO; German East Africa@TZA; British East Africa@KEN; Ruanda-Urundi|Ruanda@RWA; Congo Free State@COD; French Congo|Middle Congo@COG; Nubia|Kush@SDN; Aden|South Yemen|North Yemen@YEM; Muscat and Oman@OMN; Dilmun@BHR; British Guiana@GUY; Saint-Domingue|Saint Domingue@HTI; New Granada|Gran Colombia@COL; New Spain@MEX; Upper Peru@BOL; Banda Oriental@URY; Mauretania@MAR; Numidia@DZA; Tripolitania|Cyrenaica@LBY; Phoenicia@LBN; Illyria@ALB; Serbia and Montenegro@SRB; Isle de France@MUS');
own('lore', 'An old name of a city', 'Constantinople|Byzantium@TUR; Saigon@VNM; Bombay@IND; Leningrad|Petrograd@RUS; Stalingrad|Tsaritsyn@RUS; Peking@CHN; Calcutta@IND; New Amsterdam@USA; Madras@IND; Edo@JPN; Lutetia@FRA; Tenochtitlan@MEX; Danzig@POL; Königsberg@RUS; Smyrna@TUR; Londinium@GBR; Rangoon@MMR; Angora|Ancyra@TUR; Canton@CHN; Batavia@IDN; Christiania|Kristiania@NOR; Léopoldville@COD; Salisbury@ZWE; Tiflis@GEO; Nur-Sultan|Akmola@KAZ; Breslau@POL; Bangalore@IND; Lourenço Marques@MOZ; Hippo Regius|Hippo|Bône@DZA; Pressburg@SVK; Lemberg|Lwow|Lvov@UKR; Reval@EST; Salonica@GRC; Adrianople@TUR; Antioch@TUR; Yathrib@SAU; Ragusa@HRV; Philadelphia@JOR; Hanyang@KOR; Frunze|Pishpek@KGZ; Fort-Lamy@TCD; Godthåb@DNK; Bathurst@GMB; Ciudad Trujillo@DOM; Santa Isabel@GNQ; Port Natal@ZAF; Hadrumetum@TUN; Philippeville@DZA; Stalinabad@TJK; Élisabethville@COD; Capsa@TUN; Krung Thep; Titograd@MNE; Tselinograd|Akmolinsk@KAZ; Gorky|Gorki@RUS; Sverdlovsk@RUS; Kuybyshev|Kuibyshev@RUS; Molotov@RUS; Kalinin@RUS; Memel@LTU; Laibach|Emona@SVN; Agram@HRV; Fiume@HRV; Stettin@POL; Posen@POL; Karl-Marx-Stadt@DEU; Eboracum@GBR; Aquae Sulis@GBR; Mediolanum@ITA; Vindobona@AUT; Lugdunum@FRA; Massalia|Massilia@FRA; Philippopolis@BGR; Serdica|Sredets@BGR; Naissus@SRB; Singidunum@SRB; Helsingfors@FIN; Candia@GRC; Trebizond|Trapezus@TUR; Nicaea@TUR; Dorpat@EST; Stalino|Yuzovka@UKR; Yekaterinoslav|Dnipropetrovsk@UKR; Berytus@LBN; Erivan@ARM; Leninakan|Alexandropol@ARM; Kirovabad|Elisabethpol@AZE; Alma-Ata|Verny@KAZ; Leninabad@TJK; Lyallpur@PAK; Dacca@BGD; Poona@IND; Cawnpore@IND; Cochin@IND; Baroda@IND; Mysore@IND; Allahabad@IND; Benares|Banaras@IND; Trivandrum@IND; Pegu@MMR; Moulmein@MMR; Nanking@CHN; Mukden|Fengtian@CHN; Port Arthur@CHN; Amoy@CHN; Swatow@CHN; Chang’an|Changan@CHN; Peiping|Khanbaliq@CHN; Keijo|Hanseong@KOR; Heian-kyo|Heian-kyō@JPN; Naniwa@JPN; Buitenzorg@IDN; Jesselton@MYS; Urga@MNG; Thang Long@VNM; Mogador@MAR; Mazagan@MAR; Bougie@DZA; Orléansville@DZA; Tananarive@MDG; Stanleyville@COD; Nova Lisboa@AGO; Bytown@CAN; Ville-Marie|Hochelaga@CAN; Fort Garry@CAN; Yerba Buena@USA; Fort Dearborn@USA');
own('lore', 'A city that has hosted the Summer Olympics', 'Paris@FRA; London@GBR; Athens@GRC; Tokyo@JPN; Rio de Janeiro|Rio@BRA; Beijing@CHN; Los Angeles|LA@USA; Barcelona@ESP; Sydney@AUS; Berlin@DEU; Rome@ITA; Moscow@RUS; Atlanta@USA; Seoul@KOR; Mexico City@MEX; Munich@DEU; Montreal@CAN; Amsterdam@NLD; Melbourne@AUS; Stockholm@SWE; Helsinki@FIN; Antwerp@BEL; St. Louis|Saint Louis@USA');
own('lore', 'A place from legend that nobody has ever found', 'Atlantis; El Dorado; Shangri-La; Avalon; Camelot; Garden of Eden|Eden; Valhalla|Asgard; Agartha; Lemuria; Mu; Shambhala; Hyperborea; Hy-Brasil|Brasil; Thule; Zerzura; Iram of the Pillars|Iram|Ubar|Irem; Lyonesse; Fountain of Youth; Aztlán; Kitezh; Ys; Cibola|Seven Cities of Gold|Seven Cities of Cibola; Terra Australis; Kingdom of Prester John|Prester John; Paititi; Elysium|Elysian Fields; Buyan; Penglai|Mount Penglai; Lost City of Z; City of the Caesars; Vineta; Themyscira|Themiscyra; Tír na nÓg; Antillia; Saint Brendan’s Island; Hesperides|Garden of the Hesperides; Waq Waq|Al-Wakwak; Kunlun; Sannikov Land; Mountains of Kong; Frisland; Norumbega; Libertalia; Scholomance');
own('lore', 'A famous explorer or traveller', 'Christopher Columbus|Columbus@ESP; Marco Polo@ITA; Ferdinand Magellan|Magellan@PRT; Vasco da Gama@PRT; Ibn Battuta@MAR; James Cook|Captain Cook|Cook@GBR; Amerigo Vespucci|Vespucci@ITA; Neil Armstrong|Armstrong@USA; Hernán Cortés|Cortés@ESP; Francis Drake|Drake|Sir Francis Drake@GBR; Roald Amundsen|Amundsen@NOR; Ernest Shackleton|Shackleton@GBR; David Livingstone|Livingstone@GBR; Francisco Pizarro|Pizarro@ESP; Edmund Hillary|Hillary@NZL; Leif Erikson|Leif Eriksson@ISL; Robert Falcon Scott|Robert Scott|Captain Scott|Scott@GBR; Zheng He@CHN; Yuri Gagarin|Gagarin@RUS; Jacques Cousteau|Cousteau@FRA; Jacques Cartier|Cartier@FRA; Henry Hudson|Hudson@GBR; Charles Darwin|Darwin@GBR; Tenzing Norgay|Tenzing@NPL; Meriwether Lewis|Lewis|Lewis and Clark@USA; William Clark|Clark@USA; Sacagawea@USA; Alexander von Humboldt|Humboldt@DEU; Walter Raleigh|Raleigh|Sir Walter Raleigh@GBR; Abel Tasman|Tasman@NLD; Bartolomeu Dias|Dias|Bartholomew Diaz@PRT; Henry Morton Stanley|Stanley@GBR; Samuel de Champlain|Champlain@FRA; John Cabot|Cabot@ITA; Al-Idrisi|Idrisi@MAR; Vitus Bering|Bering@DNK; Robert Peary|Peary@USA; Fridtjof Nansen|Nansen@NOR; Juan Ponce de León|Ponce de León@ESP; Vasco Núñez de Balboa|Balboa@ESP; Pedro Álvares Cabral|Cabral@PRT; Gertrude Bell@GBR; Richard Burton|Richard Francis Burton|Burton@GBR; Erik the Red@NOR; Ibn Fadlan|Ahmad ibn Fadlan@IRQ; Willem Barentsz|Barents|Willem Barents@NLD; Matthew Flinders|Flinders@GBR; John Franklin|Franklin@GBR; Mungo Park@GBR; René Caillié|Caillié@FRA; Lapérouse|La Pérouse@FRA; John Hanning Speke|Speke@GBR; Freya Stark@GBR; Isabelle Eberhardt|Eberhardt@CHE; Nellie Bly@USA; Juan Sebastián Elcano|Elcano@ESP; Matthew Henson|Henson@USA; Louis Antoine de Bougainville|Bougainville@FRA; Hanno the Navigator|Hanno@TUN; Xuanzang@CHN; Jeanne Baret|Baret@FRA; Leo Africanus|Hassan al-Wazzan@MAR; Pytheas@GRC; Ibn Jubayr@ESP; Alexandra David-Néel@FRA; Evliya Çelebi@TUR');
own('lore', 'A kind of money in use today', 'Dollar@USA; Euro@FRA; Pound|Pound Sterling|Sterling@GBR; Yen@JPN; Rupee@IND; Dinar@KWT; Yuan|Renminbi@CHN; Franc|Swiss Franc|CFA Franc@CHE; Peso@MEX; Riyal|Rial@SAU; Dirham@ARE; Rouble|Ruble@RUS; Lira@TUR; Won@KOR; Real@BRA; Krona|Krone|Kroner@SWE; Shekel@PSE; Rand@ZAF; Baht@THA; Zloty@POL; Dong@VNM; Forint@HUN; Rupiah@IDN; Ringgit@MYS; Shilling@KEN; Naira@NGA; Koruna|Czech Crown@CZE; Leu@ROU; Hryvnia@UKR; Cedi@GHA; Sol@PER; Birr@ETH; Afghani@AFG; Taka@BGD; Lek@ALB; Tenge@KAZ; Lari@GEO; Kyat@MMR; Dram@ARM; Riel@KHM; Kip@LAO; Manat@AZE; Boliviano@BOL; Guaraní@PRY; Quetzal@GTM; Som|Sum@KGZ; Tögrög|Tugrik@MNG; Colón@CRI; Lempira@HND; Córdoba@NIC; Balboa@PAN; Gourde@HTI; Kwanza@AGO; Kwacha@ZMB; Pula@BWA; Denar@MKD; Metical@MOZ; Ariary@MDG; Leone@SLE; Dalasi@GMB; Ouguiya@MRT; Rufiyaa@MDV; Kina@PNG; Nakfa@ERI; Tala@WSM; Somoni@TJK; Loti@LSO; Ngultrum@BTN; Vatu@VUT; Lilangeni@SWZ; Pataca@CHN; Paʻanga@TON; Dobra@STP; Marka|Convertible Mark@BIH; Escudo@CPV; Bolívar@VEN; Florin@NLD');
ids('lore', 'worldcup', 'A country that has hosted the men’s football World Cup', 'URY ITA FRA BRA CHE SWE CHL GBR MEX DEU ARG ESP USA JPN KOR ZAF RUS QAT CAN');
ids('lore', 'monarchy', 'A country with a king, queen, emir or other monarch', 'GBR CAN AUS NZL JAM BHS BLZ GRD ATG KNA LCA VCT PNG SLB TUV ESP SWE NOR DNK NLD BEL LUX LIE MCO AND VAT MAR LSO SWZ SAU JOR BHR QAT KWT ARE OMN JPN THA KHM MYS BRN BTN TON');
ids('lore', 'person', 'A country named after a person', 'BOL COL PHL SAU SWZ MUS SYC SMR KIR MHL LCA VCT KNA DOM STP SLB USA MOZ');
ids('lore', 'crescent', 'A country with a crescent moon on its flag', 'TUN TUR DZA PAK MYS SGP MRT LBY MDV AZE UZB TKM COM NPL BRN MNG HRV');

// ---- Monthly batch 1 ----
where('names', 'letter', 'A country whose English name starts with K', (c) => c.name[0] === 'K');
for (const l of 'DKV') where('names', 'capital', `A country whose capital starts with ${l}`, (c) => capitalsOn(c, l).length > 0);
where('names', 'ending', 'A country whose English name ends in “ia”', (c) => /ia$/.test(c.name));
where('names', 'ending', 'A country whose English name is more than one word', (c) => /[ -]/.test(c.name));
where('capitals', 'letter', 'A capital city that starts with H', (c) => normalize(c.capital)[0] === 'h', asCapital);
for (const l of ['Spanish', 'French', 'English']) where('capitals', 'language', `The capital of a country where ${l} is official`, (c) => c.languages.includes(l), asCapital);
for (const n of ['Russia', 'China']) where('capitals', 'neighbour', `The capital of a country that borders ${n}`, (c) => c.borders.some((b) => countries.find((q) => q.id === b)!.name === n), asCapital);
where('capitals', 'size', 'The capital of a country larger than 1 million km²', (c) => c.km2 > 1e6, asCapital);
where('capitals', 'size', 'The capital of a country smaller than 1,000 km²', (c) => c.km2 < 1000, asCapital);
const south = new Set('AGO BWA BDI COM COG COD SWZ KEN LSO MDG MWI MUS MOZ NAM RWA SYC TZA ZMB ZWE ZAF IDN TLS AUS FJI NRU NZL PNG WSM SLB TON TUV VUT ARG BOL BRA CHL ECU PRY PER URY'.split(' '));
where('capitals', 'south', 'A capital city south of the Equator', (c) => south.has(c.id), asCapital);
ids('lore', 'club', 'A country that used to be part of the Soviet Union', 'RUS UKR BLR KAZ UZB TKM KGZ TJK GEO ARM AZE EST LVA LTU MDA');
ids('lore', 'club', 'A member of the European Union', 'AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE');
ids('lore', 'club', 'A member of NATO', 'ALB BEL BGR CAN HRV CZE DNK EST FIN FRA DEU GRC HUN ISL ITA LVA LTU LUX MNE NLD MKD NOR POL PRT ROU SVK SVN ESP SWE TUR GBR USA');
ids('lore', 'club', 'A member of the Commonwealth', 'ATG AUS BHS BGD BRB BLZ BWA BRN CMR CAN CYP DMA SWZ FJI GAB GMB GHA GRD GUY IND JAM KEN KIR LSO MWI MYS MDV MLT MUS MOZ NAM NRU NZL NGA PAK PNG RWA KNA LCA VCT WSM SYC SLE SGP SLB ZAF LKA TZA TGO TON TTO TUV UGA GBR VUT ZMB');
ids('lore', 'flag', 'A country whose flag is only red and white', 'AUT BHR CAN CHE DNK GEO IDN JPN LVA MCO PER POL QAT SGP TON TUN TUR');
for (const [topic, text, answers, flag] of batch1) own(topic, text, answers, flag);

// ---- Wide questions also take what the narrower ones know, and a few more by hand. ----
const answersTo = (kind: string) => prompts.find((p) => p.kind === kind)!.answers;
/** Spread `extra` over the rarer part of a question's answers; what is already there stays as it is. */
function widen(kind: string, extra: Reply[]) {
  const list = answersTo(kind), keys = new Set(list.flatMap((a) => a.keys)), fresh: Reply[] = [];
  for (const a of extra) if (!a.keys.some((k) => keys.has(k))) { fresh.push({ ...a, keys: [...a.keys] }); for (const k of a.keys) keys.add(k); }
  const place = new Map<Reply, number>([...list.map((a, i) => [a, i / list.length] as const), ...fresh.map((a, i) => [a, 0.4 + (0.6 * i) / fresh.length] as const)]);
  list.push(...fresh);
  list.sort((a, b) => place.get(a)! - place.get(b)!);
}
/** All the answers of narrower questions, the best known of each first. */
const mix = (kind: string, from: string[], test = (_: Reply) => true) => widen(kind, from.flatMap((k) => answersTo(k).map((a, i, all) => [a, i / all.length] as const)).filter(([a]) => test(a)).sort((a, b) => a[1] - b[1]).map(([a]) => a));
mix('An island that isn’t a country', ['A Caribbean island that isn’t an independent country', 'One of the main islands of Hawaii', 'A Greek island', 'An Italian island', 'One of the Canary Islands', 'An island of Indonesia']);
widen('A lake', answersTo('A lake in Europe'));
mix('A region with its own government inside a bigger country', ['A US state', 'A Canadian province or territory', 'An Australian state or territory', 'A German state', 'A region of Italy', 'A region of Spain',
  'A Swiss canton', 'A state of India', 'A state of Brazil', 'A state of Mexico', 'An Austrian state', 'A province of Argentina', 'A state of Nigeria', 'A province of South Africa', 'A republic inside Russia',
  'A state or federal territory of Malaysia', 'One of the United Arab Emirates', 'A French territory outside Europe', 'A British Overseas Territory'], (a) => !/Antarctic|Clipperton|Heard|Akrotiri|South Georgia|Indian Ocean/.test(a.name));
widen('A region with its own government inside a bigger country', parse('Flanders@BEL; Wallonia@BEL; Brussels@BEL; Aruba@NLD; Curaçao@NLD; Sint Maarten@NLD; Puerto Rico@USA; Cook Islands@NZL; Niue@NZL; Republika Srpska@BIH; Somaliland@SOM; Crimea@UKR; Barbuda@ATG; Kosrae@FSM; Yap@FSM'));
widen('A mountain that isn’t in the Himalayas', [...answersTo('A mountain in the Alps'), ...parse('Stromboli@ITA; Mauna Loa@USA; Cotopaxi@ECU; Krakatoa|Krakatau@IDN; Pinatubo|Mount Pinatubo@PHL; Merapi|Mount Merapi@IDN; Erebus|Mount Erebus; Tambora|Mount Tambora@IDN; Hekla@ISL; Mount Pelée|Pelée@FRA')]);
widen('A river at least 1,000 km long', parse(`Kama@RUS; Benue@NGA; São Francisco@BRA; Fraser@CAN; Red River@VNM; Narmada@IND; Sutlej@PAK; Vaal@ZAF; Gambia@GMB; Tennessee@USA; Peace@CAN; Churchill@CAN; Purus@BRA; Xingu@BRA; Marañón@PER;
  Ucayali@PER; Kura@AZE; Aras|Araks@ARM; Rio Negro@BRA; Pecos@USA; Brazos@USA; Gila@USA; Canadian River|Canadian@USA; Angara@RUS; Aldan@RUS; Vilyuy|Vilyui@RUS; Tobol@RUS; Ishim@RUS; Indigirka@RUS; Songhua|Sungari@CHN;
  Han|Han River|Hanshui@CHN; Huai|Huai River@CHN; Ili@KAZ; Helmand@AFG; Chindwin@MMR; Kapuas@IDN; Orkhon@MNG; Murrumbidgee@AUS; Athabasca@CAN; Putumayo|Içá@COL; Japurá|Caquetá@BRA; Juruá@BRA; Araguaia@BRA; Mamoré@BOL; Napo@PER;
  Essequibo@GUY; Pilcomayo@PRY; Lualaba@COD; Kafue@ZMB; Awash@ETH; Jubba|Juba@SOM; Cunene|Kunene@AGO; Ogooué|Ogowe@GAB; Chari@TCD; Daugava|Western Dvina@LVA`));
widen('A country or empire that no longer exists', parse(`Portuguese Empire@PRT; French Empire|First French Empire|Napoleonic Empire@FRA; Dutch Empire@NLD; Qing Empire|Qing Dynasty|Qing@CHN; Kievan Rus|Kyivan Rus|Kievan Rus’@UKR; Golden Horde@RUS;
  Papal States@ITA; Swedish Empire@SWE; Al-Andalus|Andalus@ESP; Zulu Kingdom|Zulu Empire@ZAF; Kingdom of Kush|Kush|Nubia@SDN; Kingdom of Aksum|Aksum|Axum|Aksumite Empire@ETH; Ghana Empire|Wagadu@MRT; Safavid Empire|Safavid Iran|Safavids@IRN;
  Timurid Empire|Timurids@UZB; Maurya Empire|Mauryan Empire@IND; Gupta Empire@IND; Parthian Empire|Parthia@IRN; Sasanian Empire|Sassanid Empire|Sassanian Empire@IRN; Korean Empire|Joseon|Kingdom of Joseon@KOR; Ryukyu Kingdom|Ryukyu@JPN;
  Kalmar Union@DNK; Crown of Aragon|Aragon@ESP; Crown of Castile|Castile@ESP; Kingdom of Kongo|Kongo Empire@AGO; Kingdom of Dahomey|Dahomey@BEN; Sokoto Caliphate|Sokoto@NGA; Zanzibar Sultanate|Sultanate of Zanzibar@TZA;
  Kingdom of Hejaz|Hejaz@SAU; Kingdom of Sikkim|Sikkim@IND; Vijayanagara Empire|Vijayanagara@IND; Champa@VNM; Newfoundland|Dominion of Newfoundland@CAN; West Indies Federation@JAM;
  Federal Republic of Central America|Central American Federation@GTM`));
answersTo('A country or empire that no longer exists').find((a) => a.name === 'Prussia')!.keys.push('kingdomofprussia');
widen('A cheese', parse('Beaufort@FRA; Neufchâtel@FRA; Coulommiers@FRA; Maasdam|Maasdammer@NLD; Quark@DEU; Ossau-Iraty@FRA; Fourme d’Ambert@FRA; Bocconcini@ITA'));
widen('A dish that one country is famous for', parse('Shawarma@LBN; Nachos@MEX; Hot Dog@USA; Carbonara|Spaghetti alla Carbonara|Spaghetti Carbonara@ITA; Crêpe|Crepe|Crêpes|Crepes@FRA; Rendang@IDN'));
widen('A conqueror or ruler of an empire', parse('Tiberius@ITA; Claudius@ITA; Nicholas II|Tsar Nicholas II@RUS'));

// "US dollar", "pesos", "Japanese yen": the coin with its country in front, or more than one of them.
const COINS = `Dollar: US American United_States Australian Canadian New_Zealand Singapore Singaporean Hong_Kong Taiwan New_Taiwan Jamaican Fijian Fiji Bahamian Barbados Barbadian Belize Bermudian Brunei Namibian Namibia Guyanese Liberian Surinamese Trinidad_and_Tobago Eastern_Caribbean East_Caribbean Solomon_Islands Cayman_Islands
Pound: British Egyptian Sudanese South_Sudanese Syrian Lebanese Gibraltar Falkland_Islands English
Yen: Japanese
Rupee: Indian Pakistani Sri_Lankan Nepalese Nepali Mauritian Seychellois Seychelles
Dinar: Kuwaiti Tunisian Algerian Iraqi Jordanian Libyan Bahraini Serbian
Yuan: Chinese
Franc: Swiss CFA West_African_CFA Central_African_CFA Congolese Rwandan Burundian Burundi Guinean Djiboutian Djibouti Comorian CFP
Peso: Mexican Argentine Argentinian Chilean Colombian Cuban Dominican Philippine Uruguayan
Riyal: Saudi Qatari Omani Iranian Yemeni
Dirham: Emirati UAE Moroccan
Rouble: Russian Belarusian
Lira: Turkish
Won: South_Korean North_Korean Korean
Real: Brazilian
Krona: Swedish Icelandic Norwegian Danish Faroese
Rand: South_African
Baht: Thai
Zloty: Polish
Dong: Vietnamese
Forint: Hungarian
Rupiah: Indonesian
Ringgit: Malaysian
Shilling: Kenyan Tanzanian Ugandan Somali
Naira: Nigerian
Koruna: Czech
Leu: Romanian Moldovan
Shekel: New
Hryvnia: Ukrainian
Cedi: Ghanaian
Sol: Peruvian
Birr: Ethiopian
Taka: Bangladeshi
Lek: Albanian
Tenge: Kazakh Kazakhstani
Lari: Georgian
Kyat: Burmese Myanmar
Dram: Armenian
Riel: Cambodian
Kip: Lao Laotian
Manat: Azerbaijani Azerbaijan Turkmen Turkmenistan
Guaraní: Paraguayan
Quetzal: Guatemalan
Som: Kyrgyz Kyrgyzstani Uzbek Uzbekistani
Tögrög: Mongolian
Colón: Costa_Rican
Lempira: Honduran
Córdoba: Nicaraguan
Balboa: Panamanian
Gourde: Haitian
Kwanza: Angolan
Kwacha: Zambian Malawian
Pula: Botswana
Denar: Macedonian
Metical: Mozambican
Ariary: Malagasy
Leone: Sierra_Leonean
Dalasi: Gambian
Ouguiya: Mauritanian
Escudo: Cape_Verdean
Bolívar: Venezuelan
Florin: Aruban`;
const money = answersTo('A kind of money in use today'), adjectives = new Map(COINS.split('\n').map((l) => l.split(': ') as [string, string]));
for (const a of money) {
  const base = a.keys.filter((k) => !/francs?$/.test(k) || k === 'franc');
  a.keys = [...new Set(['', ...(adjectives.get(a.name) ?? '').split(' ')].flatMap((adj) => base.map((k) => normalize(adj) + k)).concat(a.keys).flatMap((k) => (k.endsWith('s') ? [k] : [k, `${k}s`])))];
}

// ---- Long lists of landmarks, made by scripts/landmarks.mjs. Each has a file of its own, fetched when it is asked. ----
interface Long { also?: Record<string, string>; /** So many of them are famous. */ known?: number; more: [name: string, note: string, flag: string, keys: string][]; /** The rest of a very long one, as text: "TUNTataouine|other name;KENWote". */ rest?: string[] }
const longFiles = import.meta.glob<Long>(['./data/landmarks/*.json', './data/cities/*.json'], { import: 'default' });
const longOf = new Map([...Object.entries<string>(long.files).map(([k, f]) => [k, `landmarks/${f}`] as const), ...Object.entries<string>(cities).map(([k, f]) => [k, `cities/${f}`] as const)]);
for (const [text] of long.fresh as string[][]) prompts.push({ topic: 'landmarks', kind: text, text: ask(text), answers: [] });

// ---- Easier questions, asked since the end of December 2026 ----
/** What there was before, for trips that were begun with it. */
const before = [...prompts];
const letters = (c: Country) => c.name.normalize('NFD').replace(/[^A-Za-z]/g, '');
for (const e of ['o', 'n', 'e', 's']) where('names', 'ending', `A country that ends in “${e}”`, (c) => letters(c).endsWith(e));
for (const [n, word] of [[5, 'five'], [6, 'six'], [7, 'seven']] as const) where('names', 'ending', `A country with exactly ${word} letters`, (c) => letters(c).length === n || (n === 6 && c.id === 'TUR'), (c) => (n === 6 && c.id === 'TUR' ? { ...asCountry(c), name: 'Turkey' } : asCountry(c)));
for (const l of 'FHJKWYZ') where('names', 'letter', `A country with the letter ${l} in its name`, (c) => letters(c).toUpperCase().includes(l));
const byKey = (id: string) => byId.get(id)!;
const km2 = (id: string) => byKey(id).km2;
for (const [id, name] of [['IND', 'India'], ['MEX', 'Mexico'], ['ESP', 'Spain']]) where('names', 'size', `A country bigger than ${name}`, (c) => c.km2 > km2(id));
where('names', 'size', 'A country smaller than Cyprus', (c) => c.km2 < km2('CYP'));
where('maps', 'landlocked', 'A landlocked country', (c) => c.landlocked);
where('maps', 'island', 'A country with sea on every side', (c) => !c.borders.length);
where('capitals', 'club', 'The capital of a country in the European Union', (c) => prompts.find((p) => p.text === 'Name a country in the European Union')!.answers.some((a) => a.id === c.id), asCapital);
where('capitals', 'words', 'A capital city with more than one word in its name', (c) => /[ -]/.test(c.capital.split(' / ')[0]), asCapital);
own('nature', 'A Spanish island', `Mallorca|Majorca; Ibiza; Tenerife; Menorca|Minorca; Gran Canaria; Lanzarote; Fuerteventura; Formentera; La Palma; La Gomera|Gomera; El Hierro|Hierro; La Graciosa|Graciosa; Cabrera; Tabarca;
  Cíes Islands|Islas Cíes|Cíes; Dragonera|Sa Dragonera; Es Vedrà; Lobos|Isla de Lobos; Ons; Columbretes|Columbretes Islands; Arousa|Isla de Arosa|Illa de Arousa; Alborán; Sálvora; Alegranza; Montaña Clara; Cortegada`, 'ESP');
own('nature', 'A Caribbean island', `Cuba@CUB; Jamaica@JAM; Puerto Rico@USA; Bahamas|The Bahamas@BHS; Barbados@BRB; Hispaniola|Dominican Republic|Haiti@DOM; Aruba@NLD; Trinidad|Trinidad and Tobago@TTO; Martinique@FRA; Curaçao@NLD;
  Guadeloupe@FRA; Saint Lucia|St Lucia@LCA; Antigua|Antigua and Barbuda@ATG; Grenada@GRD; Dominica@DMA; Saint Vincent|St Vincent|Saint Vincent and the Grenadines@VCT; Saint Kitts|St Kitts|Saint Kitts and Nevis@KNA`);
own('nature', 'A Mediterranean island', `Sicily|Sicilia@ITA; Crete@GRC; Cyprus@CYP; Malta@MLT; Sardinia|Sardegna@ITA; Corsica|Corse@FRA; Ibiza@ESP; Santorini|Thira@GRC; Mallorca|Majorca@ESP; Rhodes@GRC; Mykonos@GRC; Menorca|Minorca@ESP;
  Djerba|Jerba@TUN; Gozo@MLT; Formentera@ESP; Hvar@HRV; Kerkennah|Kerkennah Islands@TUN; Krk@HRV; Brač@HRV; Korčula@HRV; Vis@HRV; Pag@HRV; Rab@HRV; Cres@HRV; Lošinj@HRV; Mljet@HRV; Lastovo@HRV; Comino@MLT; Arwad@SYR; Bozcaada|Tenedos@TUR;
  Gökçeada|Imbros@TUR; Porquerolles@FRA; Port-Cros@FRA; Zembra@TUN; La Galite|Galite@TUN; Sainte-Marguerite@FRA; Cabrera@ESP; Tabarca@ESP; Šolta@HRV; Ugljan@HRV; Dugi Otok@HRV`);
own('nature', 'A river in France', `Seine; Loire; Rhône; Rhine|Rhin; Garonne; Dordogne; Marne; Meuse; Moselle; Saône; Somme; Lot; Oise; Tarn; Isère; Charente; Durance; Ardèche; Adour; Var; Cher; Allier; Vienne; Yonne; Aisne; Indre; Sarthe; Mayenne; Orne; Vilaine;
  Doubs; Drôme; Hérault; Aude; Ain; Eure; Creuse; Aveyron; Corrèze; Vézère; Verdon; Gard|Gardon; Scheldt|Escaut; Aube; Loir; Meurthe; Ill; Rance; Blavet; Sèvre Nantaise; Sambre; Gironde`, 'FRA');
own('nature', 'A river in the United Kingdom', `Thames; Severn; Mersey; Tyne; Trent; Clyde; Avon; Humber; Tees; Cam; Tweed; Wear; Tay; Dee; Don; Spey; Wye; Exe; Tamar; Medway; Ouse|Great Ouse; Derwent; Forth; Taff; Aire; Lagan; Bann; Foyle; Ribble; Usk; Ness;
  Wharfe; Irwell; Cherwell; Test; Stour; Nene; Dart; Eden; Itchen; Teifi; Towy|Tywi; Conwy; Welland; Witham; Swale; Nidd; Lune`, 'GBR');
own('nature', 'A river in the United States', `Mississippi; Colorado; Missouri; Hudson; Rio Grande|Río Bravo; Ohio; Potomac; Columbia; Yukon; Tennessee; Arkansas; Delaware; Sacramento; Snake; Red River; Charles; Susquehanna; Connecticut; Yellowstone; Platte; Savannah;
  Saint Lawrence|St Lawrence; Niagara; Chicago; Detroit; Illinois; Wisconsin; Alabama; Kansas; Cumberland; Pecos; Brazos; Gila; Wabash; James; Willamette; San Joaquin; Allegheny; Monongahela; Shenandoah; Roanoke; Humboldt; Klamath; Green River|Green; Trinity;
  Suwannee; Kennebec; Penobscot; Merrimack; Canadian River|Canadian; Cimarron; Milk River|Milk`, 'USA');
mix('A Caribbean island', ['A Caribbean island that isn’t an independent country']);
mix('A Mediterranean island', ['A Greek island', 'An Italian island'], (a) => !/^(Isola Bella|Isola Madre|Monte Isola)$/.test(a.name));

// ---- More of everything, asked since the last days of December 2026 ----
most = 90;
for (const e of ['y', 'r']) where('names', 'ending', `A country that ends in “${e}”`, (c) => letters(c).endsWith(e));
for (const l of 'VP') where('names', 'letter', `A country with the letter ${l} in its name`, (c) => letters(c).toUpperCase().includes(l));
where('names', 'spelling', 'A country that starts with a vowel', (c) => /^[AEIOU]/.test(letters(c)));
where('names', 'spelling', 'A country with the same letter twice in a row in its name', (c) => /(.)\1/i.test(letters(c)));
where('names', 'spelling', 'A country without the letter A in its name', (c) => !/a/i.test(letters(c)));
where('names', 'spelling', 'A country that starts and ends with the same letter', (c) => /^(.).*\1$/i.test(letters(c)));
where('names', 'spelling', 'A country with ten or more letters in its name', (c) => letters(c).length >= 10);
where('names', 'spelling', 'A country that starts with the same letter as its capital', (c) => capitalsOn(c, letters(c)[0]).length > 0);
where('names', 'size', 'A country in Africa that is bigger than Germany', (c) => c.continent === 'Africa' && c.km2 > km2('DEU'));
where('names', 'size', 'A country in Europe that is smaller than Belgium', (c) => (c.continent === 'Europe' || c.id === 'ARM' || c.id === 'CYP') && c.km2 < km2('BEL'));
ids('names', 'people', 'A country with more than 100 million people', 'IND CHN USA IDN PAK NGA BRA BGD RUS MEX ETH JPN PHL EGY COD VNM');
ids('names', 'people', 'A country with fewer than 1 million people', 'COM FJI CYP BTN GUY SLB LUX MNE SUR MLT CPV MDV BRN BLZ BHS ISL VUT BRB STP WSM LCA KIR SYC GRD FSM TON VCT ATG AND DMA MHL KNA LIE MCO SMR PLW NRU TUV VAT');
ids('names', 'namesake', 'A country that got its name from a person', 'USA COL BOL PHL SAU SWZ MUS SYC SMR KIR MHL LCA VCT KNA DOM STP SLB MOZ SLV LIE AZE UZB KHM ITA GEO CZE NIC');

ids('maps', 'line', 'A country that has land south of the Equator', `ECU COL BRA GAB COG COD UGA KEN SOM MDV IDN KIR STP GNQ PER BOL PRY URY CHL ARG AGO ZMB MWI MOZ ZWE NAM BWA ZAF LSO SWZ MDG MUS SYC COM TZA RWA BDI TLS PNG SLB VUT FJI TON WSM TUV NRU AUS NZL`);
ids('maps', 'line', 'A country on the Tropic of Cancer', 'MEX BHS MRT MLI DZA NER LBY EGY SAU ARE OMN IND BGD MMR CHN TWN TCD MAR');
ids('maps', 'line', 'A country on the Tropic of Capricorn', 'NAM BWA ZAF MOZ MDG AUS CHL ARG PRY BRA');
ids('maps', 'line', 'A country that reaches into the Arctic Circle', 'RUS NOR SWE FIN USA CAN DNK ISL');
ids('maps', 'coast', 'A country on the Black Sea or the Caspian Sea', 'BGR GEO ROU RUS TUR UKR KAZ TKM IRN AZE');
ids('maps', 'coast', 'A country on the Baltic Sea or the North Sea', 'DEU DNK SWE FIN RUS EST LVA LTU POL GBR NOR BEL NLD FRA');
ids('maps', 'coast', 'A country in Africa on the Atlantic Ocean', 'MAR MRT SEN GMB GNB GIN SLE LBR CIV GHA TGO BEN NGA CMR GNQ GAB COG COD AGO NAM ZAF CPV STP');
ids('maps', 'coast', 'A country with a coast on the Pacific Ocean', `USA CAN MEX GTM SLV HND NIC CRI PAN COL ECU PER CHL RUS JPN KOR PRK CHN TWN PHL VNM THA KHM MYS IDN BRN SGP AUS NZL PNG SLB VUT FJI WSM TON TUV NRU KIR MHL FSM PLW TLS`);
ids('maps', 'coast', 'A country with a coast on the Indian Ocean', `IND LKA BGD MMR THA IDN MYS SGP AUS PAK IRN OMN YEM SOM KEN TZA MOZ ZAF MDG MUS SYC COM MDV TLS ARE SAU QAT KWT BHR IRQ EGY SDN ERI DJI JOR`);
ids('maps', 'coast', 'A country with a coast on the Caribbean Sea', 'MEX BLZ GTM HND NIC CRI PAN COL VEN CUB JAM HTI DOM ATG BRB DMA GRD KNA LCA VCT TTO BHS');
ids('maps', 'nature', 'A country with a part of the Sahara', 'DZA TCD EGY LBY MLI MRT MAR NER SDN TUN');
ids('maps', 'nature', 'A country with a part of the Alps', 'FRA MCO ITA CHE LIE DEU AUT SVN');
ids('maps', 'nature', 'A country with a part of the Amazon rainforest', 'BRA PER COL VEN ECU BOL GUY SUR FRA');
where('maps', 'alone', 'A country that borders just one other country', (c) => c.borders.length === 1);
for (const id of ['DEU', 'CHN', 'EGY']) where('maps', 'second', `A country you reach from ${byKey(id).name} by crossing just one other`, (c) => c.id !== id && !byKey(id).borders.includes(c.id) && c.borders.some((b) => byKey(id).borders.includes(b)));
where('maps', 'part', 'A country in North America, but not the United States, Canada or Mexico', (c) => c.continent === 'North America' && !/^(USA|CAN|MEX)$/.test(c.id));
ids('maps', 'part', 'A country in Southeast Asia', 'BRN KHM IDN LAO MYS MMR PHL SGP THA VNM TLS');
where('maps', 'language', 'A country in the Americas where Spanish isn’t an official language', (c) => /America/.test(c.continent) && !c.languages.includes('Spanish'));
ids('maps', 'club', 'A country in the Arab League', 'DZA BHR COM DJI EGY IRQ JOR KWT LBN LBY MRT MAR OMN PSE QAT SAU SOM SDN SYR TUN ARE YEM');
ids('maps', 'money', 'A country that pays with a dollar of its own or somebody else’s', `USA CAN AUS NZL SGP TWN JAM BHS BRB BLZ GUY SUR TTO LBR NAM BRN FJI SLB ATG DMA GRD KNA LCA VCT ECU SLV MHL FSM PLW TLS PAN KIR NRU TUV ZWE KHM`);
ids('maps', 'money', 'A country that pays with francs', 'CHE LIE BEN BFA CIV GNB MLI NER SEN TGO CAF CMR COG GAB GNQ TCD BDI COD COM DJI GIN RWA');
ids('maps', 'young', 'A country that became independent in 1990 or later', 'LTU LVA EST GEO ARM AZE BLR UKR MDA KAZ KGZ TJK TKM UZB RUS HRV SVN MKD BIH SRB MNE UNK CZE SVK ERI NAM PLW TLS SSD YEM FSM MHL');

const seats = (kind: string, text: string, list: string) => { const set = new Set(list.split(' ')); where('capitals', kind, text, (c) => set.has(c.id), asCapital); };
seats('north', 'A capital city farther north than Paris', 'GBR DEU BEL NLD LUX CZE POL UKR BLR LTU LVA EST FIN SWE NOR DNK IRL ISL RUS KAZ');
seats('high', 'A capital city more than 1,000 metres above the sea', 'BOL ECU COL ETH BTN ERI YEM MEX KEN AFG NAM LSO RWA GTM BDI ZWE IRN NPL MNG MDG ZAF ZMB SWZ UGA CRI HND BRA MWI AND TZA ARM BWA');
seats('coast', 'A capital city by the sea', `ATG DJI NRU PLW GNQ FJI GRD GIN GNB MLT MCO MOZ PRT QAT BHS BRB CPV DMA DOM EST GAB GMB HTI ISL JAM KWT LBN LBR MDV MHL MAR NZL PAN PNG VCT SEN SYC SLE SLB SOM SWE TLS TUN URY VUT DZA AGO ARG BHR CUB DNK FIN GHA GUY MUS NOR PHL KNA LCA STP LKA TON TTO ARE AZE COM IRL LBY OMN WSM SGP ZAF SUR TGO FSM GRC KIR MRT PER BRN JPN TUV IDN LVA BEN THA NLD ITA`);
seats('second', 'A capital that isn’t the biggest city of its country', 'AUS BLZ BEN BOL BRA BDI CMR CAN CHN ECU GNQ GMB IND CIV KAZ LIE FSM MLT MAR MMR NRU NZL NGA PAK PLW PSE PHL SMR ZAF CHE TWN TZA TTO TUR ARE USA VNM');
const main = (c: Country) => c.capital.split(' / ')[0].normalize('NFD').replace(/[^A-Za-z]/g, '');
for (const [n, word] of [[6, 'six'], [7, 'seven']] as const) where('capitals', 'spelling', `A capital city with exactly ${word} letters`, (c) => main(c).length === n, asCapital);
where('capitals', 'spelling', 'A capital city with nine or more letters in its name', (c) => main(c).length >= 9, asCapital);
where('capitals', 'spelling', 'A capital city that starts with a vowel', (c) => /^[AEIOU]/.test(main(c)), asCapital);
for (const e of 'ano') where('capitals', 'spelling', `A capital city that ends in “${e}”`, (c) => main(c).endsWith(e), asCapital);
const same = (kind: string, text: string, of: string) => { const set = new Set(prompts.find((p) => p.text === of)!.answers.map((a) => a.id)); where('capitals', kind, text, (c) => set.has(c.id), asCapital); };
same('coast', 'The capital of a country with a coast on the Mediterranean Sea', 'Name a country with a coast on the Mediterranean Sea');
same('club', 'The capital of a country that was once part of the Soviet Union', 'Name a country that was once part of the Soviet Union');
same('worldcup', 'The capital of a country that has hosted the men’s football World Cup', 'Name a country that has hosted the men’s football World Cup');
same('monarchy', 'The capital of a country that still has a king, queen or other monarch', 'Name a country that still has a king, queen or other monarch');
for (const id of ['DEU', 'TUR', 'BRA']) where('capitals', 'neighbour', `The capital of a country that borders ${byKey(id).name}`, (c) => byKey(id).borders.includes(c.id), asCapital);

ids('lore', 'flag', 'A country with a star on its flag', `AGO AUS AZE BFA BDI BIH BOL BRA CAF CHL CHN CMR COD COM CPV CUB DJI DMA DZA ETH FSM GHA GNB GNQ GRD HND HRV JOR KNA LBR LBY MAR MDA MHL MMR MOZ MRT MYS NRU NZL PAK PAN PHL PNG PRK PRY SEN SGP SLB SOM SSD STP SUR SVN SYR TGO TJK TKM TLS TUN TUR TUV UZB UNK USA VEN VNM WSM ZWE TWN`);
ids('lore', 'flag', 'A country with an animal on its flag', 'ALB AND BTN DMA ECU EGY FJI GTM KAZ KIR MDA MEX MNE PNG SRB LKA UGA ZMB ZWE BOL PER ESP HRV PRY VUT MLT');
ids('lore', 'flag', 'A country with a sun on its flag', 'ARG URY JPN MKD KAZ KGZ NAM RWA MWI ATG PHL TWN NPL KIR MNG NER BGD BOL ECU NRU MYS');
ids('lore', 'flag', 'A country with a cross on its flag', 'CHE DNK SWE NOR FIN ISL GRC GBR GEO TON DMA DOM AUS NZL FJI TUV MLT SVK SRB MDA JAM BDI VAT');
ids('lore', 'flag', 'A country with black on its flag', 'AFG AGO ALB ATG BHS BEL BWA BRN BRB DEU EGY EST GHA GUY IRQ JAM JOR KEN KNA KWT LBY MWI MOZ PNG STP SSD SDN SYR ZAF TLS TTO TZA UGA ARE VUT YEM PSE ZMB ZWE GNB SWZ LCA LSO DMA KOR ECU HRV BLZ');
ids('lore', 'flag', 'A country without any red on its flag', 'ARG BHS BRB BIH BRA BWA CYP EST FIN GAB GRC HND IND IRL CIV JAM KAZ UNK LSO FSM MHL NRU NGA PAK PLW RWA VCT SAU SLE SOM SWE TZA UKR URY SLB NER BTN LCA AFG GTM NIC SLV SMR VAT');
ids('lore', 'flag', 'A country whose flag is only red, white and blue', 'USA GBR FRA NLD RUS CZE ISL NOR AUS NZL CUB CHL PAN CRI LAO THA KHM LUX PRK TWN WSM LBR SVK NPL SVN HRV');
ids('lore', 'flag', 'A country whose flag has three vertical stripes', 'FRA ITA BEL IRL ROU TCD MLI GIN CIV NGA PER CAN MEX AND MDA GTM VCT MNG BRB SEN CMR AFG');
ids('lore', 'flag', 'A country with a tree, a leaf or another plant on its flag', 'CAN LBN CYP BLZ GNQ GRD ERI MEX HTI FJI PER GTM SMR SLV PRY DOM VUT MDA ECU TKM VEN CRI NIC BOL');
for (const [topic, text, answers, flag, known] of batch2) { own(topic, text, answers.replaceAll('\n', ' '), flag); prompts[prompts.length - 1].byHand = known; }
for (const [, text] of batch2) for (const a of answersTo(text)) if (a.flag && !a.note) a.note = byKey(a.flag).name;
/** "Heathrow Airport", "Borough" or "the French language": with or without the word for what it is. */
const SORTS: Record<string, string[]> = {
  'A famous airport': ['airport', 'internationalairport'], 'A famous market, bazaar or souk': ['market', 'bazaar', 'souk'], 'A famous park or garden in a city': ['park', 'garden', 'gardens'], 'A famous theme park or water park': ['park', 'themepark', 'waterpark'],
  'A famous theatre, opera house or concert hall': ['theatre', 'theater', 'operahouse', 'concerthall'], 'A famous forest or jungle': ['forest', 'rainforest', 'jungle'], 'A famous festival or carnival': ['festival', 'carnival'],
  'A famous train or railway': ['train', 'railway', 'express', 'line'], 'A language that is spoken in Europe': ['language'], 'A food or drink named after a place': ['wine', 'cheese', 'cake', 'sauce'], 'A famous gate, arch or wall': ['gate', 'wall', 'arch'],
};
for (const [kind, words] of Object.entries(SORTS)) {
  const list = answersTo(kind), taken = new Set(list.flatMap((a) => a.keys)), wanted = new Map<string, Reply[]>();
  for (const a of list) for (const k of a.keys) for (const w of words) for (const x of k.endsWith(w) ? [k.slice(0, -w.length)] : [k, k + w]) if (x.length > 2 && !taken.has(x)) wanted.set(x, [...new Set([...(wanted.get(x) ?? []), a])]);
  for (const [k, of] of wanted) if (of.length === 1) of[0].keys.push(k);
}
mix('An island in the Pacific Ocean', ['A Japanese island', 'An island of the Philippines', 'One of the main islands of Hawaii'], (a) => !/^(Odaiba|Dejima|Awaji|Shodoshima|Naoshima|Inujima|Teshima|Miyajima|Okunoshima|Omishima|Ikuchijima|Innoshima|Mukaishima)$/.test(a.name));

// ---- Territories ----
/** Parts of a country that is an answer already, or regions like any other of their country. */
const PLAIN = new Set('KM-G KM-M SAPMI GB-CON US-TX'.split(' '));
/** They say that they are countries of their own, or nobody agrees whose they are. */
export const APART = new Set(['ESH', 'CY-N', 'GE-SO', 'GE-AB', 'SO-SL', 'MD-SN']);
interface Place { reply: Reply; continent: Continent; fame: number }
/** Territories that have no flag of their own, or none that everybody agrees on. */
const FLAGLESS: [names: string, continent: Continent, what: string, flag: string, fame: number][] = [
  ['Northern Ireland', 'Europe', 'Part of the United Kingdom', 'GBR', 60], ['Réunion|La Réunion', 'Africa', 'Part of France', 'FRA', 110], ['Saint Martin|St Martin', 'North America', 'French territory', 'FRA', 125],
  ['Svalbard|Spitsbergen', 'Europe', 'Part of Norway', 'NOR', 128], ['Tristan da Cunha', 'Africa', 'British territory', 'GBR', 192], ['Akrotiri and Dhekelia|Akrotiri|Dhekelia', 'Asia', 'British military bases on Cyprus', 'GBR', 206],
  ['Jan Mayen', 'Europe', 'Part of Norway', 'NOR', 204], ['Bouvet Island|Bouvet', 'Africa', 'Norwegian territory', 'NOR', 208], ['Clipperton|Clipperton Island', 'Oceania', 'French territory', 'FRA', 209], ['Wake Island|Wake', 'Oceania', 'US territory', 'USA', 190],
  ['Midway|Midway Atoll', 'Oceania', 'US territory', 'USA', 185], ['Heard Island and McDonald Islands|Heard Island|Heard and McDonald Islands', 'Oceania', 'Australian territory', 'AUS', 210], ['Ashmore and Cartier Islands|Ashmore', 'Oceania', 'Australian territory', 'AUS', 212],
];
/** Places among the countries, by how readily they come to mind. */
const KNOWN = `GB-ENG 9 GB-SCT 16 HKG 34 GRL 44 GB-WLS 48 PRI 52 ES-CT 58 GIB 78 MAC 80 BMU 82 GL 0 ES-CN 70 IT-82 64 FR-20R 72 ES-IB 90 UA-43 75 TZ-ZAN 86 FLK 88 CYM 92 GUF 95 MTQ 96 GLP 98 ABW 94 PYF 97 GUM 99 PT-30 100 PT-20 101 FRO 102 IMN 103 JEY 104 GGY 112
NCL 106 CUW 107 ESH 108 CY-N 109 VIR 111 VGB 114 CL-RN 105 IQ-KR 91 ES-PV 93 ASM 118 SXM 119 MYT 121 GE-AB 113 GE-SO 124 SO-SL 116 MD-SN 122 COK 127 CXR 129 TCA 126 AIA 131 MSR 133 BLM 134 ALA 136 SHN 138 NIU 142 BES 140 MNP 146 KR-49 117
SH-AC 150 PCN 152 NFK 154 SPM 156 CCK 170 WLF 172 TKL 174 IOT 168 SGS 166 ATF 176 GB-BAT 178 BQ-SA 160 BQ-SE 180 GG-SRK 158 KN-NEV 145 CO-SAP 182 MD-GA 164 RS-VO 162 BA-SRP 161 GE-AJ 165 UZ-QR 188 PH-14 187 MY-15 186 PG-NSB 167`.split(/\s+/);
const known = new Map(KNOWN.flatMap((x, i) => (i % 2 ? [] : [[x, Number(KNOWN[i + 1])] as const])));
const spread = (names: string[]) => [...new Set(names.flatMap((n) => [normalize(n), plain(n)]))].filter(Boolean);
export const territories: Place[] = [
  ...usualLands.filter((l) => !PLAIN.has(l.id)).map((l) => ({ reply: { id: l.id, name: l.name, keys: [...new Set([...l.keys, plain(l.name)])], flag: l.id, note: l.what }, continent: l.continent, fame: known.get(l.id) ?? 189 })),
  ...FLAGLESS.map(([names, continent, what, flag, fame]) => { const all = names.split('|'); return { reply: { id: all[0], name: all[0], also: all.slice(1), keys: spread(all), flag, note: what }, continent, fame }; }),
];
/** "Saint Martin" is the French half by name and the Dutch one by custom: the French one keeps the name, so that no text means two places. */
{ const dutch = territories.find((t) => t.reply.id === 'SXM'), french = new Set(['saintmartin', 'stmartin', 'سينتمارتن'].slice(0, 2)); if (dutch) dutch.reply.keys = dutch.reply.keys.filter((k) => !french.has(k)); }

/** Countries and territories together. */
function either(topic: Topic, kind: string, text: string, country: (c: Country) => boolean, land: (t: Place) => boolean) {
  const all = [...countries.filter(country).map((c) => ({ reply: asCountry(c), fame: fameRank.get(c.id)! })), ...territories.filter(land)].sort((a, b) => a.fame - b.fame);
  // What a country is called comes first: Nevis is an answer of its own only where Saint Kitts and Nevis isn't.
  const taken = new Set(countries.filter(country).flatMap((c) => c.keys)), out: Reply[] = [];
  for (const { reply } of all) { const keys = byId.has(reply.id) ? reply.keys : reply.keys.filter((k) => !taken.has(k)); if (keys.length) out.push({ ...reply, keys }); }
  if (out.length >= 8) add(topic, kind, text, out);
}
const nameOf = (t: Place) => t.reply.name;
const lettersOf = (name: string) => name.normalize('NFD').replace(/[^A-Za-z]/g, '');
for (const l of 'ABCFGIJMNPST') either('names', 'either-letter', `A country or territory that starts with ${l}`, (c) => c.name[0] === l, (t) => lettersOf(nameOf(t))[0] === l);
either('names', 'either-short', 'A country or territory with four letters or fewer in its name', (c) => letters(c).length <= 4, (t) => lettersOf(nameOf(t)).length <= 4);
either('names', 'either-word', 'A country or territory with “island” or “islands” in its name', (c) => /island/i.test(c.name), (t) => /island/i.test(nameOf(t)) || [...(t.reply.also ?? [])].some((n) => /island/i.test(n)) || t.reply.keys.some((k) => /islands?$/.test(k)));
either('names', 'either-ending', 'A country or territory that ends in “a”', (c) => letters(c).endsWith('a') && fameRank.get(c.id)! < 120, (t) => lettersOf(nameOf(t)).endsWith('a'));
const CARIBBEAN = new Set('CUB JAM HTI DOM ATG BRB DMA GRD KNA LCA VCT TTO BHS ABW CUW SXM BES BQ-SA BQ-SE AIA CYM MSR TCA VGB VIR PRI GLP MTQ BLM KN-NEV CO-SAP BMU PR-CUL VE-O'.split(' '));
either('maps', 'either-place', 'A country or territory that is a Caribbean island, or a group of them', (c) => CARIBBEAN.has(c.id), (t) => CARIBBEAN.has(t.reply.id) || t.reply.name === 'Saint Martin');
either('maps', 'either-place', 'A country or territory in the Pacific Ocean', (c) => c.continent === 'Oceania' || /^(JPN|PHL|TWN|IDN)$/.test(c.id), (t) => (t.continent === 'Oceania' && !/^(CCK|CXR)$|Heard|Ashmore/.test(t.reply.id)) || t.reply.id === 'CL-RN');
either('maps', 'either-place', 'A country or territory in Africa, or on an island near it', (c) => c.continent === 'Africa' && fameRank.get(c.id)! < 140, (t) => t.continent === 'Africa');
either('maps', 'either-place', 'A country or territory in Europe with sea on every side', (c) => /^(GBR|IRL|ISL|MLT|CYP)$/.test(c.id), (t) => t.continent === 'Europe' && !/^(GB-SCT|GB-ENG|GB-WLS|GIB|ES-CT|ES-PV|UA-43|MD-|RS-|BA-)/.test(t.reply.id) && t.reply.name !== 'Northern Ireland');
{
  const jack = new Set('GBR AUS NZL FJI TUV AIA BMU VGB CYM COK FLK MSR PCN SHN SGS TCA IOT SH-AC GB-BAT'.split(' '));
  either('lore', 'either-flag', 'A country or territory with the Union Jack, the British flag, on its own flag', (c) => jack.has(c.id), (t) => jack.has(t.reply.id) || t.reply.name === 'Tristan da Cunha');
}
/** What the older questions about territories didn't have, each with its own flag and what it is. */
function gather(kind: string, test: (t: Place) => boolean) {
  const list = answersTo(kind), of = (x: Reply) => territories.find((t) => t.reply.keys.includes(normalize(x.name)))?.reply;
  for (const a of list) {
    const t = of(a), others = new Set(list.filter((x) => x !== a).flatMap((x) => x.keys));
    if (t) { a.flag = t.flag; a.note = t.note; a.keys.push(...t.keys.filter((k) => !a.keys.includes(k) && !others.has(k))); } else if (a.flag && !a.note) a.note = byId.get(a.flag)?.name;
  }
  const have = new Set(list.flatMap((a) => a.keys)), fresh = territories.filter((t) => test(t) && !t.reply.keys.some((k) => have.has(k))).sort((a, b) => a.fame - b.fame);
  widen(kind, fresh.map((t) => t.reply));
}
gather('A territory that isn’t a country of its own', (t) => !APART.has(t.reply.id) && !/^GB-(ENG|SCT|WLS)$|^ES-(CT|PV)$/.test(t.reply.id) && t.reply.name !== 'Northern Ireland');
gather('A French territory outside Europe', (t) => /France|French/.test(t.reply.note!) && t.continent !== 'Europe');
gather('A British Overseas Territory', (t) => /^British (territory|claim)/.test(t.reply.note!));
gather('A Caribbean island that isn’t an independent country', (t) => CARIBBEAN.has(t.reply.id) && t.reply.id !== 'BMU');

const landKeys = new Map<string, Land>(usualLands.flatMap((l) => l.keys.map((k) => [k, l] as const)));
const countryKeys = new Set(countries.flatMap((c) => c.keys));
/** The territory or region that `text` is the exact name of, for "Bermuda is a territory, not a country". Never a country. */
export function landNamed(text: string): Land | undefined {
  const key = normalize(text);
  return countryKeys.has(key) ? undefined : landKeys.get(key) ?? landKeys.get(plain(text));
}

// ---- Cities, made by scripts/cities.mjs ----
for (const text of Object.keys(cities)) prompts.push({ topic: 'cities', kind: text, text: ask(text), answers: [] });

function cityNote(name: string, id: string) {
  const c = countries.find((x) => x.id === id)!, main = c.capital.split(' / ');
  return c.capitalKeys.includes(normalize(name)) ? `${main.length > 1 ? 'A capital' : 'The capital'} of ${c.name}` : c.name;
}
/** Every name there is. The long lists come in as they are fetched, so that nobody waits for all of them at once. */
const everything = new Set<string>();
const keep = (list: Reply[]) => { for (const a of list) for (const k of a.keys) everything.add(k); };

/** Fetch what is missing from these questions. The answers written by hand come first; the rest follow, most famous first. */
export async function fill(list: Prompt[]): Promise<void> {
  await Promise.all(list.map(async (p) => {
    const file = p.kind.includes(' ') && p.byHand === undefined ? longOf.get(p.kind) : undefined;
    if (!file) return;
    const { also = {}, known: famous, more: first, rest = [] } = await longFiles[`./data/${file}.json`]();
    const more = [...first, ...rest.flatMap((s) => s.split(';')).map((s): Long['more'][number] => { const [name, ...keys] = s.slice(3).split('|'); return [name, '', s.slice(0, 3), keys.join('|')]; })];
    if (p.byHand !== undefined) return; // asked for twice at once
    p.byHand = famous ? Math.min(famous, Math.floor(more.length / 2)) : p.answers.length;
    for (const a of p.answers) if (also[a.id]) a.keys.push(...also[a.id].split('|'));
    const known = new Set(p.answers.flatMap((a) => a.keys));
    for (const [name, note, flag, keys] of more) if (![normalize(name), ...keys.split('|')].some((k) => known.has(k))) p.answers.push({ id: name, name, note: note || (famous ? cityNote(name, flag) : ''), flag, keys: [normalize(name), ...(keys ? keys.split('|') : [])] });
    keep(p.answers);
  }));
}

const byText = new Map(prompts.map((p) => [p.text, p]));
/** Questions that are asked in other words now, for trips that were begun with the old ones. */
for (const [old, now] of [['Name an island of Indonesia', 'Name an Indonesian island']]) byText.set(old, byText.get(now)!);
const byTheme = THEMES.map((t) => [t, asked[t].map((text) => byText.get(text)!)] as const);
const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 864e5);

/** The draw below begins on this day. The days before it had other questions, and players may have begun them. */
const FROM = dayNumber('2026-12-27');
const KEPT: Record<string, string[]> = {
  '2026-12-24': ['Name a dance that a country is famous for', 'Name a country that shares a border with Türkiye', 'Name a country that starts with B', 'Name a city in Portugal', 'Name a landmark in Greece', 'Name a river longer than 1,000 km', 'Name a capital city that starts with M'],
  '2026-12-25': ['Name a capital city with five letters or fewer', 'Name a famous statue', 'Name a lake in Europe', 'Name a city in Colombia', 'Name a country with just four letters', 'Name a piece of traditional clothing that a country is famous for', 'Name a country that shares a border with Iraq'],
  '2026-12-26': ['Name a country smaller than Cyprus', 'Name a Spanish island', 'Name a city in Canada', 'Name a country with a coast on the Red Sea', 'Name a capital city that starts with T', 'Name a country or empire that has vanished from the map', 'Name a landmark in Rome or the Vatican'],
};
/** What makes two questions alike. Never twice in one trip, and in one theme not two days in a row. */
const ALIKE = [/Ital|Rome|Venice/, /France|French|Paris/, /Spain|Spanish|Barcelona/, /German|Berlin/, /Gree(ce|k)/, /Japan/, /Chin(a|ese)/, /Indian? ?(?!Ocean)\b/, /United States|\bUS\b|New York|California/, /United Kingdom|London|British/, /Canad/, /Austral/,
  /Indonesia/, /Türkiye|Istanbul/, /Russia|Soviet/, /Egypt|Nile/, /Brazil|Amazon/, /Austria\b/, /Switzerland|Alps/, /Arab|Emirates/, /euro\b|European Union/, /\bsea\b|\bisland/, /Sea\b|Ocean|coast/, /landlocked/, /starts with/, /ends (in|with)/, /letters?\b/, /\bflag\b/,
  /border|neighbour|crossing/, /official|language/, /river|Danube|Rhine|Nile/, /\blakes?\b/, /Mediterranean/, /Caribbean/, /Equator|Tropic|Arctic|farther north/, /mountain|Alps|metres/, /km²|bigger|smaller|biggest|million people$/, /territory/, /World Cup|Olympics/, /king, queen/, /\bAfrica\b/, /\bAsia\b/,
  /in Europe\b/, /America/, /named? (after|from)/, /that a country is famous for|from one country/, /animal|dog/, /church|castle|tomb/, /stadium|sport|World Cup|Olympics/, /square|street|park\b/];
const signs = new Map<Prompt, number[]>();
const alike = (a: Prompt, b: Prompt) => {
  const of = (p: Prompt) => { let s = signs.get(p); if (!s) signs.set(p, s = ALIKE.flatMap((r, i) => (r.test(p.text) ? [i] : []))); return s; };
  return of(a).some((i) => of(b).includes(i));
};
/** A question never comes back sooner than this many days, as long as its theme has more than that. */
const REST = 34;
const queues = byTheme.map(([t, all]) => shuffle(all, seeded(`road ${t}`))), drawn: Prompt[][] = [];
for (const text of Object.values(KEPT).flat()) for (const q of queues) { const i = q.findIndex((p) => p.text === text); if (i >= 0) q.push(...q.splice(i, 1)); }
/** Every theme has a queue. The first question that is nothing like the others of the day is asked, and goes to the back. */
function draw(n: number): Prompt[] {
  while (drawn.length <= n) {
    const last = drawn[drawn.length - 1], today: Prompt[] = [];
    queues.forEach((q, i) => {
      const near = q.slice(0, Math.max(1, q.length - REST)), fresh = (p: Prompt) => !today.some((x) => alike(p, x));
      const p = near.find((x) => fresh(x) && !(last && alike(x, last[i]))) ?? near.find(fresh) ?? near[0];
      q.push(...q.splice(q.indexOf(p), 1));
      today.push(p);
    });
    drawn.push(today);
  }
  return drawn[n];
}

/** Seven questions, one from every theme. The same for everyone on a day. */
export function dailyPrompts(day: string): Prompt[] {
  return KEPT[day]?.map((t) => byText.get(t)!) ?? shuffle(draw(Math.abs(dayNumber(day) - FROM)), seeded(`expedition ${day}`));
}
/** The questions of a trip that was begun on `day`: the ones it was begun with, also when the game has been given others since.
 * A trip from before the questions were kept with it had the older ones. */
export function tripPrompts(day: string, texts?: string[]): Prompt[] {
  if (texts) {
    const list = texts.map((t) => byText.get(t));
    return list.length === STOPS && list.every((p) => p !== undefined) ? list : dailyPrompts(day);
  }
  const n = dayNumber(day), far = n % 3 === 2, farAway = new Set((long.fresh as string[][]).filter(([, how]) => how === 'far').map(([text]) => text));
  return shuffle(OLD_TOPICS.map((t) => {
    const all = before.filter((p) => p.topic === t && (t !== 'landmarks' || farAway.has(p.kind) === far));
    return shuffle(all, seeded(t))[(t !== 'landmarks' ? n : far ? Math.floor(n / 3) : n - Math.floor(n / 3)) % all.length];
  }), seeded(`expedition ${day}`));
}

let hand = false;
/** Whether `text` is the exact name of something: an answer to any question, a country or a capital. */
export function isName(text: string): boolean {
  if (!hand) { hand = true; for (const p of prompts) if (p.byHand === undefined || !longOf.has(p.kind)) keep(p.answers); for (const c of countries) for (const k of [...c.keys, ...c.capitalKeys]) everything.add(k); }
  return everything.has(normalize(text)) || everything.has(plain(text));
}
/** The answer that `text` misspells: one slip in five letters or more, two in nine or more, or spelled by ear. Never when it could be
 * two answers, or when it is the right name of something else ("Niger" is not a slip for "Nigeria"). */
export function forgive(answers: Reply[], text: string): Reply | undefined {
  if (isName(text)) return undefined;
  const tries = [...new Set([normalize(text), plain(bare(text))])];
  let best = 3, found: Reply[] = [];
  for (const a of answers) {
    let n = 3;
    for (const t of tries) for (const k of a.keys) {
      const size = Math.min(t.length, k.length);
      const d = typos(t, k, size >= 9 ? 2 : size >= 5 ? 1 : 0);
      if (d < n) n = d;
    }
    if (n < best) { best = n; found = [a]; } else if (n === best && n < 3) found.push(a);
  }
  // In a list of thousands there is a small town one slip away from every famous city.
  if (found.length > 1) { const at = answers.indexOf(found[0]); if (at < answers.length / 50 && answers.indexOf(found[1]) > at * 5 + 50) return found[0]; }
  if (found.length) return found.length === 1 ? found[0] : undefined;
  if (/^[^aeiouy]*$/.test(tries[0]) && /[a-z]/.test(tries[0])) return undefined; // a slip of the hand has no sound
  const names = answers.flatMap((a) => a.keys.map((k) => [k, a.id] as const));
  const heard = tries.map((t) => soundsLike(t, names)).find(Boolean);
  return answers.find((a) => a.id === heard);
}

export const STOPS = 7;
export const STOP_MS = 25000;
export const FAR = 1000; // km, the longest leg
export const FARTHEST = STOPS * FAR; // the rarest answer every time

/** How far an answer takes you, in km: 100 for the most obvious one to 1000 for the most obscure. 0 if it is wrong.
 * In a long list the famous ones, written by hand, make up the first half of the scale, and one in twenty is the rarest. */
export function reward(p: Prompt, id: string): number {
  const i = p.answers.findIndex((a) => a.id === id);
  if (i < 0) return 0;
  const n = p.answers.length, k = p.byHand ?? 0;
  const far = !k || k === n ? i / (n - 1) : i < k ? (i / k) * 0.5 : 0.5 + 0.5 * Math.min(1, (i - k) / (n - k - 1) / 0.95);
  return Math.round((100 + 900 * far) / 10) * 10;
}

export interface Rank { name: string; from: number; colour: string; square: string }
export const RANKS: Rank[] = [
  { name: 'Geografino Assassino', from: 1000, colour: '#f2c649', square: '🟨' },
  { name: 'Google Maps gave up', from: 850, colour: '#b98be0', square: '🟪' },
  { name: 'Lost signal', from: 650, colour: '#ff7a3d', square: '🟧' },
  { name: 'Bring snacks', from: 450, colour: '#6db4dd', square: '🟦' },
  { name: 'Bit of a drive', from: 250, colour: '#8fbf72', square: '🟩' },
  { name: 'Your mum’s been there', from: 1, colour: '#e9dcb8', square: '⬜' },
  { name: 'Got lost', from: 0, colour: '#8b8378', square: '⬛' },
];
export const rank = (km: number) => RANKS.find((r) => km >= r.from)!;
