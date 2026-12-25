// What the expedition asks. Everybody can say something to every one of these, and each has a long tail for those who know more.
// Only geography, or what a country is known for. The other lists stay in questions.ts: wider questions take their answers from them.
// "{A B}" stands for one question with A and one with B; "_" is a space in there.
export const THEMES = ['names', 'maps', 'capitals', 'cities', 'landmarks', 'nature', 'lore'] as const;
export type Theme = (typeof THEMES)[number];

const ASKED: Record<Theme, string> = {
  names: `a country that starts with {A B C E G I L M N P S T U}; a country that ends in “{land stan ia o n e s y}”; a country with exactly {five six seven} letters; a country with ten or more letters in its name
    a country with the letter {F H J K V W Y Z} in its name; a country with more than one word in its name; a country that starts with a vowel; a country that starts and ends with the same letter; a country without the letter A in its name
    a country with the same letter twice in a row in its name; a country that starts with the same letter as its capital; a country that got its name from a person
    a huge country: more than 1 million km²; a tiny country: less than 1,000 km²; a country bigger than {Mexico Spain}; a country smaller than Cyprus; a country in Africa that is bigger than Germany; a country in Europe that is smaller than Belgium
    a country with more than 100 million people; a country with fewer than 1 million people; a country or territory that starts with {A C G M}; a country or territory with four letters or fewer in its name; a country or territory with “island” or “islands” in its name`,
  maps: `a landlocked country; a landlocked country in Europe; a country with sea on every side; a country in {Asia North_America} with sea on every side; a country that shares a border with just one other country; a country with at least seven neighbours
    a country that shares a border with {China France Germany Austria Italy Poland Russia Türkiye India Iran Iraq Brazil Ukraine Saudi_Arabia Hungary}; a country you reach from {Germany China Egypt} by crossing just one other
    a country where {Arabic French Spanish Portuguese English German} is an official or national language; a country in the Americas where Spanish isn’t an official language; a country where they drive on the left
    a country that uses the euro; a country that pays with a dollar of its own or somebody else’s; a country that pays with francs
    a country on the Equator; a country that has land south of the Equator; a country on the Tropic of Cancer; a country that reaches into the Arctic Circle; a country on the Danube; a country with a coast on the {Mediterranean Red} Sea; a country with a coast on the Caribbean Sea
    a country with a coast on the Black Sea or the Caspian Sea; a country with a coast on the Baltic Sea or the North Sea; a country in Africa on the Atlantic Ocean; a country with a coast on the {Pacific Indian} Ocean
    a country with a part of the {Sahara Alps Amazon_rainforest}; a country in North America, but not the United States, Canada or Mexico; a country in Southeast Asia; a country in the Arab League; a country that became independent in 1990 or later
    a country or territory that is a Caribbean island, or a group of them; a country or territory in the Pacific Ocean; a country or territory in Africa, or on an island near it`,
  capitals: `a capital city in {Africa Asia Europe North_America South_America}; a capital city that starts with {A B C D K L M N P R S T V}; a capital city that starts with a vowel; a capital city that ends in “{a n o}”
    a capital city with five letters or fewer; a capital city with exactly {six seven} letters; a capital city with nine or more letters in its name; a capital city with more than one word in its name
    a capital city south of the Equator; a capital city farther north than Paris; a capital city more than 1,000 metres above the sea; a capital city by the sea; a capital that isn’t the biggest city of its country
    the capital of a country in the European Union; the capital of a country that uses the euro; the capital of a landlocked country; the capital of a country with sea on every side; the capital of a country with a coast on the Mediterranean Sea
    the capital of a country where {Arabic Spanish French English} is official; the capital of a country that borders {Russia China Germany Türkiye Brazil}; the capital of a huge country: more than 1 million km²
    the capital of a country that was once part of the Soviet Union; the capital of a country that has hosted the men’s football World Cup; the capital of a country that still has a king, queen or other monarch`,
  cities: `a city anywhere in the world; a city in {Italy France Spain Germany Japan China India Brazil Russia Türkiye Egypt Mexico Canada Australia Greece Portugal Poland Argentina Saudi_Arabia Morocco South_Africa Ukraine Sweden}
    a city in {Switzerland Belgium Austria Iran Iraq Pakistan South_Korea Colombia Indonesia Ireland Norway Vietnam}; a city in the {United_Kingdom United_States Netherlands}; a city or town in California
    a city with a metro, subway or underground; a city that used to be the capital of a country, a kingdom or an empire; a city or town on the {Danube Rhine Nile Mediterranean_Sea}`,
  landmarks: `a famous {museum bridge statue square stadium airport}; a famous tower or skyscraper; a famous castle, palace or fort; a famous church, mosque, temple or shrine; an ancient city or ruin; a famous street, avenue or road
    a famous tomb, mausoleum or cemetery; a famous gate, arch or wall; a famous market, bazaar or souk; a famous theme park or water park; a famous park or garden in a city; a famous theatre, opera house or concert hall; one of the Seven Wonders, ancient or new
    a landmark in {Paris London New_York_City Istanbul Barcelona Berlin Venice}; a landmark in Rome or the Vatican; a landmark in the United States, but not in New York; a landmark in the {United_Kingdom United_Arab_Emirates Netherlands}
    a landmark in {Egypt Türkiye Spain China India Italy France Germany Japan Greece Australia Mexico Brazil Portugal Russia Peru Canada Palestine Saudi_Arabia Switzerland Austria Morocco Thailand South_Africa Jordan Ireland}`,
  nature: `a mountain outside the Himalayas; a mountain in the Alps; a mountain range; a volcano; a desert; a sea; a lake; a lake in Europe; a famous waterfall; a famous beach; a national park; a peninsula; an archipelago; a gulf or a bay
    a strait or canal that ships squeeze through; a canyon, gorge or famous valley; a famous cape; a famous forest or jungle; a famous cave; a river longer than 1,000 km; a river in {Europe Africa Asia France Germany Italy}; a river in the {Americas United_States United_Kingdom}
    an island that isn’t a country; a {Greek Spanish Caribbean Mediterranean French Japanese} island; an {Italian Indonesian} island; an island of the Philippines; an island in the {Pacific Indian} Ocean
    an animal you could meet in the wild in Australia; an animal you could see on safari in Africa; an animal you could see in the Arctic or the Antarctic; an animal of the Amazon rainforest`,
  lore: `a US state; the capital of a US state; a Canadian province or territory; an Australian state or territory; a state of India; a province or region of China; a region of {Italy Spain}; a region of France, new or old; a German state; a Japanese prefecture
    a territory that belongs to another country; a French territory outside Europe; a country by its old name; a city by its old name; a country or empire that has vanished from the map; a city that has hosted the Summer Olympics
    a place that has hosted the Winter Olympics; a country that has hosted the men’s football World Cup; a currency people pay with today; a famous explorer or traveller; a famous route or journey; a famous train or railway; a famous festival or carnival
    a country that still has a king, queen or other monarch; a country that was once part of the Soviet Union; a country in {the_European_Union NATO the_Commonwealth}
    a country with a {crescent_moon star sun cross} on its flag; a country with an animal on its flag; a country with a tree, a leaf or another plant on its flag; a country with black on its flag; a country without any red on its flag
    a country whose flag is only red and white; a country whose flag is only red, white and blue; a country whose flag has three vertical stripes; a country or territory with the Union Jack, the British flag, on its own flag
    a dish that a country is famous for; a drink that a country is famous for; a sweet or dessert that a country is famous for; a food or drink named after a place; a dance that a country is famous for; a martial art or a sport that comes from one country
    a piece of traditional clothing that a country is famous for; a musical instrument that a country or a people is famous for; a language that more than 50 million people speak; a language that is spoken in Europe`,
};

const spread = (text: string): string[] => {
  const m = /\{([^}]+)\}/.exec(text);
  return m ? m[1].split(' ').flatMap((w) => spread(text.replace(m[0], w.replaceAll('_', ' ')))) : [text];
};
/** The questions of every theme, word for word. */
export const asked = Object.fromEntries(THEMES.map((t) => [t, ASKED[t].split(/;|\n/).map((s) => s.trim()).filter(Boolean).flatMap(spread).map((s) => `Name ${s}`)])) as Record<Theme, string[]>;
