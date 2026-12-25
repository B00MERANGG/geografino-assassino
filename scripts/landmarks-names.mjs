/** Descriptions that say something wrong or odd in Wikidata: title → our own short line. */
export const SAY = {
  'Adam’s Bridge': 'Chain of sandbanks between India and Sri Lanka',
  'Guinea pig': 'Small animal that people roast and eat in the Andes',
  'Zamzam Well': 'Holy well in the Great Mosque of Mecca',
  'Preah Vihear': 'Khmer temple on a high cliff',
  'Cinderella Castle': 'Castle in the Disney parks of Florida and Tokyo',
  'Danza de los Voladores': 'Dance on a high pole, from Mexico',
  'Paydushko horo': 'Folk dance from Bulgaria and North Macedonia',
  'Benin Bronzes': 'Metal plaques and sculptures from the old Kingdom of Benin',
};
/** Titles from Wikipedia that answer nothing here: the same place twice, a living state among the vanished ones, or not the thing asked for. */
export const DROP = new Set(['Giza Necropolis', 'Tower of Babel', 'Hamburg', 'Bremen', 'Cornwall', 'Islamic Emirate of Afghanistan', 'Republic of China', 'Taiwan', 'Arabs', 'Raisin', 'Palm oil', 'Sauce', 'Stew', 'Margarine', 'Ye', 'Barrel organ', 'Dance in India', 'Moshing', 'Champlain Sea', 'Eemian Sea', 'Yoldia Sea', 'Chernobyl', 'Pripyat', 'Karlova Ves', 'Caribbean', 'United States Minor Outlying Islands']);
/** Answers that a description from Wikidata doesn't fit, written by hand: "Name|other names@FLAG=short line; ...". */
export const EXTRA = {
  'A famous street, avenue or road': 'Omotesando|Omotesandō|Omotesando Avenue@JPN=Tree-lined shopping avenue in Tokyo',
  'An ancient city or ruin': 'Ghadames|Ghadamès|Old Town of Ghadames|غدامس@LBY=Old oasis town of white houses in the Sahara',
  'Something to see in New York City': 'Belvedere Castle|Belvedere@USA=Small stone castle in Central Park',
  'A sea': 'Cilician Sea|Cilicia Sea@=Part of the Mediterranean between Türkiye and Cyprus',
  'A gulf or a bay': 'Disko Bay|Disko|Ilulissat Bay@GRL=Bay full of icebergs in western Greenland; Prydz Bay|Prydz@=Bay on the coast of East Antarctica; Bay of Whales@=Old natural harbour in the ice of Antarctica; Acapulco Bay|Bay of Acapulco|Acapulco|Bahía de Acapulco@MEX=Bay of the seaside city of Acapulco in Mexico',
  'A peninsula': 'Bodrum Peninsula|Bodrum@TUR=Peninsula in south-west Türkiye',
  'A country or empire that no longer exists': 'Muisca Confederation|Muisca|Muiscas|Muisca Confederations@COL=Union of peoples in the highlands of Colombia before the Spanish came; Edom|Kingdom of Edom|Edomites@JOR=Ancient kingdom south of the Dead Sea; Kingdom of Judah|Judah@=Ancient kingdom around Jerusalem; Luba Empire|Luba|Luba Kingdom|Kingdom of Luba@COD=Old kingdom in the south of today’s DR Congo',
  'A dish that one country is famous for': 'Solyanka|Soljanka|Solianka@RUS=Thick and sour soup from Russia; Kokoda|Ota ika|ʻOta ʻika|Oka iʻa@FJI=Raw fish in citrus juice and coconut milk, from the Pacific islands; Manti|Mantu|Mantı|Manty@=Small dumplings from Central Asia and Türkiye; Palusami|Rourou|Rukau@WSM=Dish of taro leaves from Polynesia; Lok lak|Shaking beef|Bo luc lac|Bò lúc lắc@VNM=Fried cubes of marinated beef; Tibs@ETH=Fried meat from Ethiopia; Encebollado@ECU=Fish stew with onions from Ecuador',
  'A dance that comes from somewhere': 'Saltarello@ITA=Lively jumping dance from Italy',
  'A landmark in Japan': 'Hachiko|Hachikō|Hachiko Statue|Statue of Hachiko@JPN=Statue of a loyal dog in Shibuya, Tokyo',
  'A landmark in Greece': 'Portara|Portara of Naxos|Temple of Apollo Naxos@GRC=Marble gate of an unfinished temple on Naxos; Mykonos windmills|Windmills of Mykonos|Windmills|Mykonos@GRC=White windmills on a hill above the sea',
  'A landmark in Palestine': 'Old City of Acre|Acre|Akko|Akka|Walls of Acre|عكا@PSE=Walled port city from Crusader and Ottoman times; Jaffa|Yafa|Old Jaffa|Old City of Jaffa|يافا@PSE=Very old port on the Mediterranean; Mount Carmel|Carmel|جبل الكرمل@PSE=Mountain above the port of Haifa',
  'A landmark in the United Kingdom': 'Seven Sisters@GBR=White chalk cliffs on the south coast of England',
  'A landmark in Saudi Arabia': 'Al-Rahmah Mosque|Floating Mosque|Al Rahma Mosque@SAU=Mosque on the Red Sea shore in Jeddah',
  'A national park': 'Phong Nha–Kẻ Bàng|Phong Nha|Phong Nha Ke Bang|Phong Nha-Kẻ Bàng National Park@VNM=National park in Vietnam with huge caves; Ahaggar|Hoggar|Ahaggar National Park@DZA=Mountains in the Sahara in southern Algeria',
};
