# Geografino Assassino

Geography games. On the map: name all 196 countries, find them, hot and cold, over the border, the atlas,
ghost countries, clock detective. Without it: The expedition (daily, rare answers get you farther), capitals, flags, outlines, bigger or smaller, flag blender.

    npm install
    npm run dev      # play at http://localhost:5173
    npm test         # name matching and map data
    npm run build    # static site in dist/

- `scripts/build-data.mjs` makes `src/data/` from world-atlas and world-countries. Run `npm run data` after changing it.
  The `CRIMEA` setting at the top chooses how Crimea is shown.
- `scripts/aliases.mjs` lists the extra spellings that are accepted.
- `src/rounds.ts` has the rules of the smaller games, `src/side.ts` their screens.
- `src/selection.ts` says which questions the expedition asks: geography that everybody can say something about, with a long tail of rare answers. The lists of cities are made by `scripts/cities-fetch.mjs` and `scripts/cities.mjs` from Wikidata (CC0).
- `src/questions.ts` has the lists behind the questions of the expedition. Answers are listed from the best known to the most obscure, which is our own
  guess and decides how far they get you. To add a question, copy a line. `FAME` ranks the countries.
  New questions come in monthly batches (`src/batch-1.ts` is the first). Every topic has at least 31, so a month never repeats.
  `src/wording.ts` turns each one into a clear request, such as “Name a landmark in Paris”.
- `src/menu.ts`: the front page, a globe in space with a lamp for every game. `GAMES` says where each lamp stands and why.
- `src/lands.ts`: territories, islands and regions in the Flags game. Their flags are in `public/flags`; twelve simple ones were drawn by hand.
- `src/facts.ts`: the fact of the day on the front page. Click it and the globe turns to the place.
- `src/expedition.ts`: the page of the expedition (paper map, car, question card). Enter locks an answer; a small slip gets "Did you mean …?", and Enter says yes (`forgive` in `src/questions.ts`).
- `src/blend.ts`, `src/ghosts.ts` and `src/detective.ts` are the three games of our own: made-up flags with one country's pattern, another's colours and a third one's emblem, in a normal and a hard mode (`PATTERNS`, `PALETTES`, `EMBLEMS`; `scripts/emblems.mjs` cuts the emblems out of the flags), vanished countries (`GHOSTS` holds
  their years and lands) and a city to find from its local time, sun and live weather (`CITIES`).
- `src/match.ts` and `src/typer.ts` decide when typed text counts as an answer.
- `src/map.ts` draws the map. In dev, run `await bench()` in the console to time it.

Every push to `main` is tested and published by `.github/workflows/publish.yml`.

Map outlines: Natural Earth, through [world-atlas](https://github.com/topojson/world-atlas). Country facts and flags:
[world-countries](https://github.com/mledoze/countries) (Open Database License). Weather: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).

The short line under each answer of the expedition comes from Wikipedia's short descriptions (CC BY-SA 4.0), collected by `scripts/notes.mjs` and corrected in `scripts/notes-pages.ts`.

Every answer has a sound, made on the spot in `src/sound.ts` (no files), with one switch for all games. The rarest answer of the expedition gets the big moment in `src/rare.ts`; both keep to the same clock (`HIT`).
