// Names that mean somewhere real, but no country: "Wales" is not a slip for Vatican City, nor "Kurdistan" for Kyrgyzstan.
import { lands } from './lands';
import { normalize } from './normalize';
import { countries } from './world';

const OTHERS = `Wales Kurdistan Siberia Prussia Borneo Bali Java Sumatra Brittany Normandy Bavaria Saxony Tuscany Sicily Sardinia Corsica Crete Tibet
Kashmir Punjab Bengal Darfur Biafra Rhodesia Zanzibar Tanganyika Tobago Nevis Herzegovina Crimea Chechnya Dagestan Tatarstan Bashkortostan Abkhazia Transnistria
Somaliland Tasmania Hawaii Alaska California Florida Quebec Ontario Alberta Manitoba Patagonia Scandinavia Balkans Caribbean Europe Asia Africa America Oceania
Antarctica Arabia Andalusia Galicia Babylon Babylonia Assyria Phoenicia Yugoslavia Czechoslovakia Lapland Flanders Wallonia Polynesia Melanesia Mesopotamia Ulster
Madeira Azores Majorca Mallorca Ibiza Savoy Moravia Bohemia Silesia Transylvania Galapagos Manchuria Mandalay Barcelona Istanbul Sydney Dubai Milan Naples Venice
Geneva Zurich Johannesburg Casablanca Lagos Mumbai Shanghai Karachi Nubia Numidia Carthage Sparta Tahiti Timbuktu`;
const known = new Set([...OTHERS.split(/\s+/).map(normalize), ...lands.flatMap((l) => l.keys), ...countries.flatMap((c) => c.capitalKeys)]);

/** Whether a normalized name is that of a capital, a territory, a region or a city. */
export const isPlace = (key: string) => known.has(key);
