// Territories, islands and regions with a flag of their own, for the Flags game. Places that only fly the flag
// of the country they belong to (Réunion, Svalbard, Bouvet Island) are left out: nobody could tell them apart.
import { normalize } from './normalize';
import type { Continent } from './world';

export interface Land { id: string; name: string; keys: string[]; continent: Continent; what: string }

/** Continent, then per line: id, name and other spellings, what it is. */
const LIST: Record<Continent, string> = {
  Africa: `
    ESH|Western Sahara|Sahara occidental|Sahrawi Republic|الصحراء الغربية|Disputed territory
    SHN|Saint Helena|St Helena|Sainte-Hélène|Saint Helena, Ascension and Tristan da Cunha|سانت هيلينا|British territory
    IOT|British Indian Ocean Territory|BIOT|Chagos|Chagos Islands|Chagos Archipelago|Diego Garcia|إقليم المحيط الهندي البريطاني|Islands in the Indian Ocean
    ATF|French Southern and Antarctic Lands|French Southern Lands|French Southern Territories|TAAF|Kerguelen|Terres australes et antarctiques françaises|Terres australes|French territory
    ES-CN|Canary Islands|Canaries|Îles Canaries|جزر الكناري|Part of Spain`,
  Europe: `
    ALA|Åland Islands|Åland|Aland|Ahvenanmaa|جزر أولاند|Part of Finland
    FRO|Faroe Islands|Faroes|Faeroe Islands|Îles Féroé|جزر فارو|Part of the Kingdom of Denmark
    GGY|Guernsey|Guernesey|غيرنزي|British Crown Dependency
    JEY|Jersey|جيرزي|British Crown Dependency
    IMN|Isle of Man|Man|Mann|Île de Man|جزيرة مان|British Crown Dependency
    GIB|Gibraltar|جبل طارق|British territory
    GB-ENG|England|Angleterre|إنجلترا|Part of the United Kingdom
    GB-SCT|Scotland|Écosse|اسكتلندا|Part of the United Kingdom
    GB-ORK|Orkney|Orkney Islands|Orcades|Islands of Scotland
    GB-ZET|Shetland|Shetland Islands|Shetlands|Islands of Scotland
    GB-CON|Cornwall|Cornouailles|Part of England
    ES-CT|Catalonia|Catalunya|Catalogne|كتالونيا|Part of Spain
    ES-PV|Basque Country|Euskadi|Pays basque|إقليم الباسك|Part of Spain`,
  Asia: `
    HKG|Hong Kong|هونغ كونغ|Special region of China
    MAC|Macau|Macao|ماكاو|Special region of China
    CY-N|Northern Cyprus|North Cyprus|TRNC|Turkish Republic of Northern Cyprus|Chypre du Nord|قبرص الشمالية|Recognised only by Türkiye
    GE-SO|South Ossetia|Ossétie du Sud|أوسيتيا الجنوبية|Breakaway region of Georgia`,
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
    US-TX|Texas|تكساس|US state`,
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

export const lands: Land[] = Object.entries(LIST).flatMap(([continent, text]) => text.trim().split('\n').map((line) => {
  const [id, ...rest] = line.trim().split('|');
  const what = rest.pop()!;
  return { id, name: rest[0], keys: [...new Set(rest.map(normalize))], continent: continent as Continent, what };
}));
