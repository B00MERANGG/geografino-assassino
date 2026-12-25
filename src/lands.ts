// Territories, islands and regions with a flag of their own, for the Flags game. Places that only fly the flag
// of the country they belong to (Réunion, Svalbard, Bouvet Island) are left out: nobody could tell them apart.
// So are flags that are only a proposal, and those whose status is disputed. The files come from scripts/flags.mjs.
import { normalize } from './normalize';
import type { Continent } from './world';

export interface Land {
  id: string; name: string; keys: string[]; continent: Continent; what: string;
  /** A territory, an island, a self-governing or a breakaway place; or one of the parts a country is divided into. */
  group: 'territory' | 'state';
  /** Comes up in the rounds with countries. Every territory does. */
  usual: boolean;
  /** Comes up under "States and regions". Every state does, and islands that are a region of a country. */
  region: boolean;
}

/** Continent, then per line: id, name and other spellings, what it is. "=" is a state in the usual rounds as well, "*" a territory that is also a region. */
type Lists = Record<Continent, string>;
/** Rounds from before the others were added are drawn from these, so nothing here may move. */
const FIRST: Lists = {
  Africa: `
    ESH|Western Sahara|Sahara occidental|Sahrawi Republic|الصحراء الغربية|Disputed territory
    SHN|Saint Helena|St Helena|Sainte-Hélène|Saint Helena, Ascension and Tristan da Cunha|سانت هيلينا|British territory
    IOT|British Indian Ocean Territory|BIOT|Chagos|Chagos Islands|Chagos Archipelago|Diego Garcia|إقليم المحيط الهندي البريطاني|Islands in the Indian Ocean
    ATF|French Southern and Antarctic Lands|French Southern Lands|French Southern Territories|TAAF|Kerguelen|Terres australes et antarctiques françaises|Terres australes|French territory
    *ES-CN|Canary Islands|Canaries|Îles Canaries|جزر الكناري|Part of Spain`,
  Europe: `
    ALA|Åland Islands|Åland|Aland|Ahvenanmaa|جزر أولاند|Part of Finland
    FRO|Faroe Islands|Faroes|Faeroe Islands|Îles Féroé|جزر فارو|Part of the Kingdom of Denmark
    GGY|Guernsey|Guernesey|غيرنزي|British Crown Dependency
    JEY|Jersey|جيرزي|British Crown Dependency
    IMN|Isle of Man|Man|Mann|Île de Man|جزيرة مان|British Crown Dependency
    GIB|Gibraltar|جبل طارق|British territory
    =GB-ENG|England|Angleterre|إنجلترا|Part of the United Kingdom
    =GB-SCT|Scotland|Écosse|اسكتلندا|Part of the United Kingdom
    GB-ORK|Orkney|Orkney Islands|Orcades|Islands of Scotland
    GB-ZET|Shetland|Shetland Islands|Shetlands|Islands of Scotland
    =GB-CON|Cornwall|Cornouailles|Part of England
    =ES-CT|Catalonia|Catalunya|Catalogne|كتالونيا|Part of Spain
    =ES-PV|Basque Country|Euskadi|Pays basque|إقليم الباسك|Part of Spain`,
  Asia: `
    HKG|Hong Kong|هونغ كونغ|Special region of China
    MAC|Macau|Macao|ماكاو|Special region of China
    CY-N|Northern Cyprus|North Cyprus|TRNC|Turkish Republic of Northern Cyprus|Chypre du Nord|قبرص الشمالية|Breakaway territory, recognised only by Türkiye
    GE-SO|South Ossetia|Ossétie du Sud|أوسيتيا الجنوبية|Breakaway territory of Georgia`,
  'North America': `
    ABW|Aruba|أروبا|Part of the Kingdom of the Netherlands
    CUW|Curaçao|كوراساو|Part of the Kingdom of the Netherlands
    SXM|Sint Maarten|Saint Martin|St Martin|St Maarten|سينت مارتن|Part of the Kingdom of the Netherlands
    BES|Bonaire|Caribbean Netherlands|Pays-Bas caribéens|Bonaire, Sint Eustatius and Saba|الجزر الكاريبية الهولندية|Part of the Netherlands
    AIA|Anguilla|أنغويلا|British territory
    BMU|Bermuda|Bermudes|برمودا|British territory
    CYM|Cayman Islands|Caymans|Cayman|Îles Caïmans|جزر كايمان|British territory
    MSR|Montserrat|مونتسرات|British territory
    TCA|Turks and Caicos Islands|Turks and Caicos|Îles Turques-et-Caïques|جزر توركس وكايكوس|British territory
    VGB|British Virgin Islands|BVI|Îles Vierges britanniques|جزر العذراء البريطانية|British territory
    VIR|US Virgin Islands|United States Virgin Islands|American Virgin Islands|USVI|Îles Vierges américaines|Îles Vierges des États-Unis|جزر العذراء الأمريكية|US territory
    PRI|Puerto Rico|Porto Rico|بورتوريكو|بويرتوريكو|US territory
    GLP|Guadeloupe|غوادلوب|Part of France
    MTQ|Martinique|مارتينيك|Part of France
    BLM|Saint Barthélemy|St Barthélemy|St Barts|St Barths|Saint Barts|سان بارتليمي|French territory
    SPM|Saint Pierre and Miquelon|St Pierre and Miquelon|Saint-Pierre-et-Miquelon|سان بيير وميكلون|French territory
    GRL|Greenland|Groenland|غرينلاند|جرينلاند|Part of the Kingdom of Denmark
    =US-TX|Texas|تكساس|US state`,
  'South America': `
    FLK|Falkland Islands|Falklands|Falkland|Malvinas|Îles Malouines|Malouines|جزر فوكلاند|British territory, claimed by Argentina
    GUF|French Guiana|Guyane|Guyane française|غويانا الفرنسية|Part of France
    SGS|South Georgia|South Georgia and the South Sandwich Islands|Géorgie du Sud|جورجيا الجنوبية|British territory`,
  Oceania: `
    ASM|American Samoa|Samoa américaines|ساموا الأمريكية|US territory
    GUM|Guam|غوام|US territory
    MNP|Northern Mariana Islands|Northern Marianas|Northern Mariana|Marianas|Saipan|Îles Mariannes du Nord|جزر ماريانا الشمالية|US territory
    COK|Cook Islands|Îles Cook|جزر كوك|Linked to New Zealand
    NIU|Niue|نييوي|Linked to New Zealand
    TKL|Tokelau|توكيلاو|New Zealand territory
    CCK|Cocos Islands|Cocos (Keeling) Islands|Cocos|Keeling Islands|Îles Cocos|جزر كوكوس|Australian territory
    CXR|Christmas Island|Île Christmas|جزيرة كريسماس|Australian territory
    NFK|Norfolk Island|Norfolk|Île Norfolk|جزيرة نورفولك|Australian territory
    PCN|Pitcairn Islands|Pitcairn|Îles Pitcairn|جزر بيتكيرن|British territory
    NCL|New Caledonia|Nouvelle-Calédonie|كاليدونيا الجديدة|French territory
    PYF|French Polynesia|Tahiti|Polynésie française|بولينزيا الفرنسية|French territory
    WLF|Wallis and Futuna|Wallis-et-Futuna|واليس وفوتونا|French territory`,
};

/** The territories that came later. */
const MORE: Lists = {
  Africa: `
    SO-SL|Somaliland|أرض الصومال|صوماليلاند|Breakaway territory of Somalia
    TZ-ZAN|Zanzibar|زنجبار|Self-governing islands of Tanzania
    SH-AC|Ascension Island|Ascension|Île de l’Ascension|جزيرة أسينشين|British territory
    *PT-30|Madeira|Madère|ماديرا|Self-governing islands of Portugal
    KM-G|Grande Comore|Ngazidja|Great Comoro|القمر الكبرى|Island of the Comoros
    KM-M|Mohéli|Mwali|موهيلي|Island of the Comoros
    ES-TF|Tenerife|Ténérife|تنريفه|تنريف|One of the Canary Islands
    ES-LZ|Lanzarote|لنزاروت|One of the Canary Islands`,
  Europe: `
    MD-SN|Transnistria|Transdniestria|Trans-Dniester|Pridnestrovie|Transnistrie|ترانسنيستريا|Breakaway territory of Moldova
    *PT-20|Azores|Açores|جزر الأزور|الأزور|Self-governing islands of Portugal
    *FR-20R|Corsica|Corse|كورسيكا|Island of France
    *IT-82|Sicily|Sicilia|Sicile|صقلية|Self-governing island of Italy
    *ES-IB|Balearic Islands|Balearics|Islas Baleares|Illes Balears|Îles Baléares|جزر البليار|Part of Spain
    ES-MA|Mallorca|Majorca|Majorque|مايوركا|ميورقة|One of the Balearic Islands
    GG-SRK|Sark|Sercq|سارك|British island in the Channel, close to Guernsey
    GG-HRM|Herm|هرم|British island in the Channel, close to Guernsey
    GB-IOW|Isle of Wight|Wight|Île de Wight|جزيرة وايت|Island of England
    GB-LDY|Lundy|Lundy Island|جزيرة لوندي|Island of England
    GB-AGY|Anglesey|Isle of Anglesey|Ynys Môn|أنغلزي|Island of Wales
    GB-BRR|Barra|Isle of Barra|Barraigh|بارا|Island of Scotland
    GB-SKY|Skye|Isle of Skye|Eilean Sgitheanach|Île de Skye|سكاي|Island of Scotland
    DE-HEL|Heligoland|Helgoland|هليغولاند|Islands of Germany
    SAPMI|Sápmi|Lapland|Laponie|Sami|Sámi|لابلاند|Home of the Sámi people, in the far north of Europe
    MD-GA|Gagauzia|Gagaouzie|غاغاوزيا|Self-governing part of Moldova
    *UA-43|Crimea|Crimée|القرم|شبه جزيرة القرم|Part of Ukraine
    RS-VO|Vojvodina|Voïvodine|فويفودينا|Self-governing part of Serbia
    BA-SRP|Republika Srpska|Srpska|République serbe de Bosnie|جمهورية صرب البوسنة|Part of Bosnia and Herzegovina
    =GB-WLS|Wales|Cymru|Pays de Galles|ويلز|Part of the United Kingdom`,
  Asia: `
    GE-AB|Abkhazia|Abkhazie|Apsny|أبخازيا|Breakaway territory of Georgia
    IQ-KR|Kurdistan Region|Kurdistan|Iraqi Kurdistan|Kurdistan irakien|إقليم كردستان|كردستان|كردستان العراق|Self-governing part of Iraq
    GE-AJ|Adjara|Ajaria|Adjarie|أجاريا|Self-governing part of Georgia
    UZ-QR|Karakalpakstan|Qaraqalpaqstan|قرقل باغستان|Self-governing part of Uzbekistan
    *PH-14|Bangsamoro|بانجسامورو|Self-governing part of the Philippines
    *MY-15|Labuan|لابوان|Island territory of Malaysia`,
  'North America': `
    KN-NEV|Nevis|Niévès|نيفيس|Self-governing island of Saint Kitts and Nevis
    BQ-SA|Saba|سابا|Part of the Netherlands
    BQ-SE|Sint Eustatius|Statia|St Eustatius|Saint-Eustache|سينت أوستاتيوس|Part of the Netherlands
    CO-SAP|San Andrés and Providencia|San Andrés y Providencia|San Andrés|سان أندريس وبروفيدنسيا|Islands of Colombia
    PR-CUL|Culebra|كوليبرا|Island of Puerto Rico`,
  'South America': `
    CL-RN|Easter Island|Rapa Nui|Isla de Pascua|Île de Pâques|جزيرة القيامة|جزيرة الفصح|Territory of Chile in the Pacific
    CL-JF|Juan Fernández Islands|Juan Fernández|Robinson Crusoe Island|Îles Juan Fernández|جزر خوان فرنانديز|Islands of Chile
    *EC-W|Galápagos|Galápagos Islands|Îles Galápagos|غالاباغوس|جزر غالاباغوس|Islands of Ecuador
    *VE-O|Nueva Esparta|Margarita Island|Isla de Margarita|Margarita|نويفا إسبارتا|Islands of Venezuela
    GB-BAT|British Antarctic Territory|Territoire antarctique britannique|إقليم أنتاركتيكا البريطاني|British claim in Antarctica, overlapping with those of Argentina and Chile`,
  Oceania: `
    PG-NSB|Bougainville|بوغانفيل|Self-governing part of Papua New Guinea
    FM-YAP|Yap|ياب|State of Micronesia
    FM-PNI|Pohnpei|Ponape|بوهنبي|State of Micronesia
    FM-KSA|Kosrae|Kusaie|كوسراي|State of Micronesia
    PF-MA|Marquesas Islands|Marquesas|Îles Marquises|جزر ماركيساس|Islands of French Polynesia
    PF-TU|Tuamotu Islands|Tuamotus|Tuamotu|Îles Tuamotu|جزر تواموتو|Islands of French Polynesia
    PF-AU|Austral Islands|Australs|Îles Australes|جزر أوسترال|Islands of French Polynesia
    PF-GA|Gambier Islands|Gambier|Îles Gambier|جزر غامبير|Islands of French Polynesia`,
};

/** The parts of countries, for "States and regions" only: continent, what they are, the start of their ids, and then as above. "=" at the end is for one that is something else. */
const STATES: [Continent, string, string, string][] = [
  ['North America', 'US state', 'US', `
    AK|Alaska|ألاسكا
    AL|Alabama|ألاباما
    AR|Arkansas|أركنساس
    AZ|Arizona|أريزونا
    CA|California|Californie|كاليفورنيا
    CO|Colorado|كولورادو
    CT|Connecticut|كونيتيكت
    DC|Washington, D.C.|District of Columbia|DC|Washington|واشنطن العاصمة|=US federal district
    DE|Delaware|ديلاوير
    FL|Florida|Floride|فلوريدا
    GA|Georgia|Géorgie|جورجيا
    HI|Hawaii|Hawái|هاواي
    IA|Iowa|آيوا
    ID|Idaho|أيداهو
    IL|Illinois|إلينوي
    IN|Indiana|إنديانا
    KS|Kansas|كانساس
    KY|Kentucky|كنتاكي
    LA|Louisiana|Luisiana|Louisiane|لويزيانا
    MA|Massachusetts|ماساتشوستس
    MD|Maryland|ماريلند
    ME|Maine|مين
    MI|Michigan|ميشيغان
    MN|Minnesota|منيسوتا
    MO|Missouri|ميسوري|Misuri|ميزوري
    MS|Mississippi|Misisipi|مسيسيبي
    MT|Montana|مونتانا
    NC|North Carolina|Carolina del Norte|Caroline du Nord|كارولاينا الشمالية
    ND|North Dakota|Dakota del Norte|Dakota du Nord|داكوتا الشمالية
    NE|Nebraska|نبراسكا
    NH|New Hampshire|Nuevo Hampshire|نيوهامبشير
    NJ|New Jersey|Nueva Jersey|نيوجيرسي
    NM|New Mexico|Nuevo México|Nouveau-Mexique|نيو مكسيكو
    NV|Nevada|نيفادا
    NY|New York|New York State|Nueva York|نيويورك
    OH|Ohio|أوهايو
    OK|Oklahoma|أوكلاهوما
    OR|Oregon|أوريغن
    PA|Pennsylvania|Pensilvania|Pennsylvanie|بنسيلفانيا
    RI|Rhode Island|رود آيلاند
    SC|South Carolina|Carolina del Sur|Caroline du Sud|كارولاينا الجنوبية
    SD|South Dakota|Dakota del Sur|Dakota du Sud|داكوتا الجنوبية
    TN|Tennessee|تينيسي
    UT|Utah|يوتا
    VA|Virginia|Virginie|فرجينيا
    VT|Vermont|فيرمونت
    WA|Washington|Washington State|واشنطن
    WI|Wisconsin|ويسكونسن
    WV|West Virginia|Virginia Occidental|Virginie-Occidentale|فيرجينيا الغربية
    WY|Wyoming|وايومنغ`],
  ['North America', 'Canadian province', 'CA', `
    AB|Alberta|ألبرتا
    BC|British Columbia|Colombie-Britannique|كولومبيا البريطانية
    NB|New Brunswick|Nouveau-Brunswick|نيو برانزويك
    NL|Newfoundland and Labrador|Newfoundland|Terre-Neuve-et-Labrador|نيوفندلاند ولابرادور
    NS|Nova Scotia|Nouvelle-Écosse|نوفا سكوشا
    NT|Northwest Territories|NWT|Territoires du Nord-Ouest|الأقاليم الشمالية الغربية|=Canadian territory
    NU|Nunavut|نونافوت|=Canadian territory
    ON|Ontario|أونتاريو
    PE|Prince Edward Island|PEI|Île-du-Prince-Édouard|جزيرة الأمير إدوارد
    QC|Quebec|كبك
    SK|Saskatchewan|ساسكاتشوان
    YT|Yukon|Yukon Territory|يوكون|=Canadian territory`],
  ['Oceania', 'Australian state', 'AU', `
    ACT|Australian Capital Territory|ACT|Canberra|Territoire de la capitale australienne|العاصمة الأسترالية|=Australian territory
    NSW|New South Wales|NSW|Nouvelle-Galles du Sud|نيوساوث ويلز
    NT|Northern Territory|Territoire du Nord|الإقليم الشمالي|=Australian territory
    QLD|Queensland|كوينزلاند
    SA|South Australia|Australie-Méridionale|جنوب أستراليا
    TAS|Tasmania|Tasmanie|تسمانية
    VIC|Victoria|فكتوريا
    WA|Western Australia|Australie-Occidentale|أستراليا الغربية`],
];

const read = (lists: Lists): Land[] => Object.entries(lists).flatMap(([continent, text]) => text.trim().split('\n').map((line) => {
  const [, mark, id, rest] = /^([=*]?)([^|]+)\|(.+)$/.exec(line.trim())!, names = rest.split('|'), what = names.pop()!;
  return { id, name: names[0], keys: [...new Set(names.map(normalize))], continent: continent as Continent, what, group: mark === '=' ? 'state' as const : 'territory' as const, usual: true, region: mark !== '' };
}));
export const firstLands: Land[] = read(FIRST);
const states: Land[] = STATES.flatMap(([continent, what, start, text]) => text.trim().split('\n').map((line) => {
  const [id, ...names] = line.trim().split('|'), own = names.at(-1)!.startsWith('=') ? names.pop()!.slice(1) : what;
  return { id: `${start}-${id}`, name: names[0], keys: [...new Set(names.map(normalize))], continent, what: own, group: 'state' as const, usual: false, region: true };
}));
export const lands: Land[] = [...firstLands, ...read(MORE), ...states];
/** The places of the usual rounds. */
export const usualLands = lands.filter((l) => l.usual);
