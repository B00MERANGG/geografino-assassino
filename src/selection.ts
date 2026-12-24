// What the expedition asks. Everybody can say something to every one of these, and each has a long tail for those who know more.
// Only geography, or what a country is known for. The other lists stay in questions.ts: wider questions take their answers from them.
// "{A B}" stands for one question with A and one with B; "_" is a space in there.
export const THEMES = ['names', 'maps', 'capitals', 'cities', 'landmarks', 'nature', 'lore'] as const;
export type Theme = (typeof THEMES)[number];

const ASKED: Record<Theme, string> = {
  names: `a country that starts with {A B C E G I K L M N P S T U}; a country that ends in “{land stan ia o n e s}”; a country with just four letters; a country with exactly {five six seven} letters
    a country with the letter {F H J K W Y Z} in its name; a country with more than one word in its name; a huge country: more than 1 million km²; a tiny country: less than 1,000 km²
    a country bigger than {India Mexico Spain}; a country smaller than Cyprus`,
  maps: `a landlocked country; a landlocked country in Europe; a country with sea on every side; a country in {Asia North_America} with sea on every side
    a country that shares a border with {China France Germany Austria Italy Poland Russia Türkiye India Iran Iraq Brazil Ukraine Saudi_Arabia Hungary}
    a country where {Arabic French Spanish Portuguese English German} is an official or national language; a country that uses the euro; a country where they drive on the left; a country with at least seven neighbours
    a country on the Equator; a country on the Danube; a country with a coast on the {Mediterranean Baltic Black Red} Sea`,
  capitals: `a capital city in {Africa Asia Europe North_America South_America}; a capital city that starts with {A B C D H K L M N P R S T V}; a capital city south of the Equator; a capital city with five letters or fewer
    a capital city with more than one word in its name; the capital of a country in the European Union; the capital of a country that uses the euro; the capital of a landlocked country; the capital of a country with sea on every side
    the capital of a country where {Arabic Spanish French English} is official; the capital of a country that borders {Russia China}; the capital of a huge country: more than 1 million km²`,
  cities: `a city anywhere in the world; a city in {Italy France Spain Germany Japan China India Brazil Russia Türkiye Egypt Mexico Canada Australia Greece Portugal Poland Argentina Saudi_Arabia Morocco South_Africa Ukraine Sweden}
    a city in {Switzerland Belgium Austria Iran Iraq Pakistan South_Korea Colombia Indonesia Ireland Norway Vietnam}; a city in the {United_Kingdom United_States Netherlands}`,
  landmarks: `a famous {museum bridge statue square stadium}; a famous tower or skyscraper; a famous castle, palace or fort; a famous church, mosque, temple or shrine; an ancient city or ruin; a famous street, avenue or road
    a famous tomb, mausoleum or cemetery; one of the Seven Wonders, ancient or new; a landmark in {Paris London New_York_City}; a landmark in Rome or the Vatican; a landmark in the United States, but not in New York
    a landmark in {Egypt Türkiye Spain China India Italy France Germany Japan Greece Australia Mexico Brazil Portugal Russia Peru Canada Palestine Saudi_Arabia}; a landmark in the {United_Kingdom United_Arab_Emirates Netherlands}`,
  nature: `a mountain outside the Himalayas; a mountain in the Alps; a mountain range; a volcano; a desert; a sea; a lake; a lake in Europe; a famous waterfall; a famous beach; a national park; a peninsula; an archipelago; a gulf or a bay
    a strait or canal that ships squeeze through; a canyon, gorge or famous valley; a river longer than 1,000 km; a river in {Europe Africa Asia France}; a river in the {Americas United_States United_Kingdom}
    an island that isn’t a country; a {Greek Spanish Caribbean Mediterranean} island; an Italian island; an island of Indonesia; an animal you could meet in the wild in Australia; an animal you could see on safari in Africa`,
  lore: `a US state; the capital of a US state; a Canadian province or territory; a region of {Italy Spain}; a region of France, new or old; a German state; a Japanese prefecture; one of the seven emirates of the UAE
    a territory that belongs to another country; a country by its old name; a city by its old name; a country or empire that has vanished from the map; a city that has hosted the Summer Olympics
    a place that has hosted the Winter Olympics; a country that has hosted the men’s football World Cup; a currency people pay with today; a famous explorer or traveller; a famous route or journey
    a country that still has a king, queen or other monarch; a country with a crescent moon on its flag; a country whose flag is only red and white; a country that was once part of the Soviet Union
    a country in {the_European_Union NATO the_Commonwealth}; a dish that a country is famous for; a drink that a country is famous for; a dance that a country is famous for
    a piece of traditional clothing that a country is famous for; a language that more than 50 million people speak`,
};

const spread = (text: string): string[] => {
  const m = /\{([^}]+)\}/.exec(text);
  return m ? m[1].split(' ').flatMap((w) => spread(text.replace(m[0], w.replaceAll('_', ' ')))) : [text];
};
/** The questions of every theme, word for word. */
export const asked = Object.fromEntries(THEMES.map((t) => [t, ASKED[t].split(/;|\n/).map((s) => s.trim()).filter(Boolean).flatMap(spread).map((s) => `Name ${s}`)])) as Record<Theme, string[]>;
