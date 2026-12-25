import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import cities from '../src/data/cities.json';
import { normalize } from '../src/normalize';
import { fill, forgive, prompts, read, type Prompt } from '../src/questions';
import { byId, countries } from '../src/world';

const of = (kind: string) => prompts.find((p) => p.kind === kind)!, WORLD = 'A city anywhere in the world';
const folder = new URL('../src/data/cities/', import.meta.url);
/** What an answer counts as, a slip of the hand included. */
const says = (p: Prompt, text: string) => read(p.answers, text) ?? forgive(p.answers, text);
beforeAll(() => fill(prompts.filter((p) => p.topic === 'cities')));

/** Capitals of regions, and other towns that people who live there would name. */
const TOWNS: Record<string, string> = {
  TUN: 'Tunis, Ariana, Ben Arous, Manouba, Nabeul, Zaghouan, Bizerte, Béja, Jendouba, El Kef, Siliana, Kairouan, Kasserine, Sidi Bouzid, Sousse, Monastir, Mahdia, Sfax, Gafsa, Tozeur, Kebili, Gabès, Medenine, Tataouine, Hammamet, Djerba|Houmt Souk, Zarzis, Douz, Tabarka, La Marsa, Carthage, Kélibia',
  DZA: 'Adrar, Chlef, Laghouat, Oum El Bouaghi, Batna, Béjaïa, Biskra, Béchar, Blida, Bouira, Tamanrasset, Tébessa, Tlemcen, Tiaret, Tizi Ouzou, Djelfa, Jijel, Sétif, Saïda, Skikda, Sidi Bel Abbès, Annaba, Guelma, Constantine, Médéa, Mostaganem, M’Sila, Mascara, Ouargla, Oran, El Bayadh, Illizi, Bordj Bou Arréridj, Boumerdès, El Tarf, Tindouf, Tissemsilt, El Oued, Khenchela, Souk Ahras, Tipaza, Mila, Aïn Defla, Naâma, Aïn Témouchent, Ghardaïa, Relizane',
  NGA: 'Umuahia, Yola, Uyo, Awka, Bauchi, Yenagoa, Makurdi, Maiduguri, Calabar, Asaba, Abakaliki, Benin City, Ado Ekiti, Enugu, Gombe, Owerri, Dutse, Kaduna, Kano, Katsina, Birnin Kebbi, Lokoja, Ilorin, Ikeja, Lafia, Minna, Abeokuta, Akure, Osogbo, Ibadan, Jos, Port Harcourt, Sokoto, Jalingo, Damaturu, Gusau, Onitsha, Warri, Zaria',
  KEN: 'Mombasa, Kwale, Kilifi, Hola, Lamu, Garissa, Wajir, Mandera, Marsabit, Isiolo, Meru, Embu, Kitui, Machakos, Wote, Nyeri, Kerugoya, Kiambu, Lodwar, Kapenguria, Maralal, Kitale, Eldoret, Iten, Kapsabet, Kabarnet, Nakuru, Narok, Kajiado, Kericho, Bomet, Kakamega, Bungoma, Busia, Siaya, Kisumu, Homa Bay, Migori, Kisii, Nyamira, Thika, Malindi',
  EGY: 'Assiut, Sohag, Qena, Minya, Beni Suef, Damanhur, Zagazig, Mansoura, Tanta, Damietta, Ismailia, Arish, Hurghada, Marsa Matruh',
  ETH: 'Mekelle, Bahir Dar, Gondar, Hawassa, Dire Dawa, Harar, Jimma, Jijiga, Gambela', ZAF: 'Polokwane, Mbombela|Nelspruit, Kimberley, Bloemfontein, Pietermaritzburg, East London, Soweto, Stellenbosch, Rustenburg, Upington',
  COD: 'Lubumbashi, Goma, Bukavu, Kisangani, Mbuji-Mayi, Kananga, Matadi, Kolwezi, Mbandaka, Bunia, Kindu', KAZ: 'Almaty, Shymkent, Aktobe, Karaganda, Taraz, Pavlodar, Oskemen|Ust-Kamenogorsk, Semey, Atyrau, Kostanay, Kyzylorda, Oral|Uralsk, Petropavl, Aktau, Kokshetau, Taldykorgan, Turkistan',
  PHL: 'Cebu City, Davao City, Baguio, Iloilo City, Bacolod, Zamboanga City, Cagayan de Oro, Tacloban, Legazpi, Puerto Princesa, Tagbilaran, Laoag, Vigan, Butuan, Cotabato City, Batangas City', VNM: 'Nha Trang, Da Lat, Hội An, Vinh, Quy Nhơn, Cần Thơ, Pleiku, Lào Cai, Sapa, Mỹ Tho',
  IRQ: 'Basra, Mosul, Erbil, Najaf, Karbala, Nasiriyah, Amarah, Kut, Hillah, Diwaniyah, Samawah, Ramadi, Baqubah, Tikrit, Kirkuk, Duhok, Sulaymaniyah, Fallujah, Samarra', IND: 'Patna, Ranchi, Raipur, Bhopal, Lucknow, Jaipur, Dispur, Shimla, Gangtok, Kohima, Imphal, Aizawl, Agartala, Shillong, Itanagar, Panaji, Kochi, Nashik, Udaipur, Manali, Madurai',
  UZB: 'Samarkand, Bukhara, Khiva, Nukus, Namangan, Andijan, Fergana, Urgench, Termez, Navoiy, Jizzakh, Gulistan, Qarshi', FRA: 'Lille, Rouen, Orléans, Dijon, Besançon, Ajaccio, Rennes, Nantes, Annecy, Pau, Colmar, Saint-Malo', DEU: 'Potsdam, Schwerin, Magdeburg, Erfurt, Dresden, Mainz, Saarbrücken, Wiesbaden, Kiel, Worms, Rostock, Emden, Dessau',
  ITA: 'Aosta, Trento, Trieste, L’Aquila, Campobasso, Potenza, Catanzaro, Perugia, Ancona, Cagliari, Taormina, Cortina d’Ampezzo', POL: 'Rzeszów, Kielce, Olsztyn, Białystok, Opole, Zielona Góra, Gorzów Wielkopolski, Toruń, Zakopane', ROU: 'Cluj-Napoca, Iași, Timișoara, Brașov, Sibiu, Craiova, Oradea, Suceava, Tulcea',
  UKR: 'Simferopol, Sevastopol, Yalta, Kherson, Donetsk, Luhansk, Uzhhorod, Lutsk, Rivne, Chernivtsi, Poltava, Sumy', USA: 'Juneau, Boise, Helena, Cheyenne, Pierre, Bismarck, Montpelier, Augusta, Dover, Annapolis, Frankfort, Springfield, Topeka, Olympia, Salem, El Paso, Savannah',
  MEX: 'Hermosillo, Culiacán, La Paz, Durango, Saltillo, Zacatecas, Colima, Morelia, Toluca, Pachuca, Tlaxcala, Oaxaca, Villahermosa, Campeche, Chetumal, Mérida, Tepic', GTM: 'Quetzaltenango, Cobán, Flores, Huehuetenango, Escuintla, Antigua Guatemala', CUB: 'Santiago de Cuba, Camagüey, Holguín, Guantánamo, Santa Clara, Cienfuegos, Trinidad, Bayamo, Las Tunas',
  PER: 'Chachapoyas, Huaraz, Abancay, Arequipa, Ayacucho, Cajamarca, Cusco, Huancavelica, Huánuco, Ica, Huancayo, Trujillo, Chiclayo, Iquitos, Puerto Maldonado, Moquegua, Cerro de Pasco, Piura, Puno, Moyobamba, Tacna, Tumbes, Pucallpa, Callao', BOL: 'Sucre, Cochabamba, Oruro, Potosí, Tarija, Trinidad, Cobija, Santa Cruz de la Sierra, El Alto',
  ARG: 'La Plata, Ushuaia, Rawson, Viedma, Neuquén, Santa Rosa, Resistencia, Posadas, Formosa, Paraná, San Juan, Mendoza, Bariloche', PNG: 'Lae, Madang, Goroka, Mount Hagen, Wewak, Kokopo', NZL: 'Hamilton, Dunedin, Tauranga, Napier, Nelson, Invercargill, Queenstown, Whangārei', AUS: 'Darwin, Hobart, Cairns, Townsville, Ballarat, Geelong, Alice Springs, Broome', FJI: 'Suva, Lautoka, Nadi, Labasa, Levuka',
};

describe('the cities', () => {
  it('takes every regional capital in its country, on its continent and in the world', () => {
    const missing: string[] = [];
    for (const [id, text] of Object.entries(TOWNS)) {
      const c = byId.get(id)!, own = prompts.find((p) => p.topic === 'cities' && p.kind.replace(' the ', ' ') === `A city in ${c.name}`);
      for (const one of text.split(', ')) for (const p of [own, of(`A city in ${c.continent}`), of(WORLD)]) if (p && !one.split('|').some((n) => says(p, n))) missing.push(`${one}: ${p.kind}`);
    }
    expect(missing).toEqual([]);
  });

  it('never refuses in a wider question what it took in a narrower one', () => {
    const all = (p: Prompt) => new Set(p.answers.flatMap((a) => a.keys)), world = all(of(WORLD)), refused: string[] = [];
    for (const [kind] of Object.entries(cities)) for (const a of of(kind).answers) if (!world.has(normalize(a.name))) refused.push(`${a.name}: ${kind}`);
    for (const c of countries) {
      const own = prompts.find((p) => p.topic === 'cities' && p.kind.replace(' the ', ' ') === `A city in ${c.name}`), parts = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'].flatMap((k) => [...all(of(`A city in ${k}`))]);
      if (own) { const wide = new Set(parts); for (const a of own.answers) if (!wide.has(normalize(a.name))) refused.push(`${a.name}: a continent`); }
    }
    expect(refused).toEqual([]);
  });

  it('means the famous one by a famous name, also with a slip', () => {
    const w = of(WORLD), names = { Newcastle: 'GBR', 'St. Petersburg': 'RUS', Odessa: 'UKR', Cartagena: 'COL', Paris: 'FRA', London: 'GBR', Birmingham: 'GBR', Florence: 'ITA', Vienna: 'AUT', Peking: 'CHN', Bombay: 'IND', Constantinople: 'TUR', Saigon: 'VNM', 'New York': 'USA', LA: 'USA', Köln: 'DEU', Moscou: 'RUS', القاهرة: 'EGY', تطاوين: 'TUN' };
    for (const [n, c] of Object.entries(names)) expect(says(w, n)?.flag, n).toBe(c);
    for (const [slip, name] of [['Pariz', 'Paris'], ['Barcelnoa', 'Barcelona'], ['Istambul', 'Istanbul'], ['Marseile', 'Marseille'], ['Tataouin', 'Tataouine'], ['Mosco', 'Moscow'], ['Berlim', 'Berlin']]) expect(says(w, slip)?.name, slip).toBe(name);
    expect(read(of('A city in Spain').answers, 'Cartagena')).toBeTruthy();
    expect(w.answers.slice(0, 40).map((a) => a.name)).toEqual(expect.arrayContaining(['London', 'Tokyo', 'Paris', 'Cairo', 'Rome']));
    expect(w.answers.findIndex((a) => a.name === 'Tataouine')).toBeGreaterThan(w.byHand!);
  });

  it('has no provinces, parts of cities or places that are no city', () => {
    for (const n of ['Lombardy', 'Bavaria', 'Kreuzberg', 'Harlem', 'Shinjuku', 'Brixton', 'Queens', 'Randstad', 'Babylon', 'Ma’ale Adumim', 'Ariel', 'Beitar Illit']) expect(read(of(WORLD).answers, n), n).toBeUndefined();
    for (const [kind] of Object.entries(cities)) for (const a of of(kind).answers) expect(/ (Province|County|Governorate|Oblast|Prefecture|Department|Local Municipality)$/.test(a.name), a.name).toBe(false);
    for (const n of ['Laayoune', 'Dakhla']) { expect(read(of('A city in Morocco').answers, n), n).toBeUndefined(); expect(read(of('A city in Africa').answers, n)?.note, n).toBe('Western Sahara'); }
    for (const n of ['Yalta', 'Simferopol', 'Sevastopol']) { expect(read(of('A city in Ukraine').answers, n), n).toBeTruthy(); expect(read(of('A city in Russia').answers, n), n).toBeUndefined(); }
    for (const n of ['Jerusalem', 'Haifa', 'Jaffa', 'Nazareth', 'Acre', 'Gaza', 'Hebron', 'Tubas', 'Salfit', 'Jabalia', 'Umm al-Fahm']) expect(read(of('A city in Asia').answers, n)?.flag, n).toBe('PSE');
  });

  it('keeps to the names of this game, and stays small', () => {
    for (const f of readdirSync(folder)) {
      expect(/israel|tel ?aviv|تل ?أبيب|إسرائيل/i.test(readFileSync(new URL(f, folder), 'utf8')), f).toBe(false);
      expect(statSync(new URL(f, folder)).size / 1024, f).toBeLessThan(f === 'world.json' ? 900 : 400);
    }
  });
});
