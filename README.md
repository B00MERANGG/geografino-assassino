# Geografino Assassino

Geography games. On the map: name all 197 countries, find them, hot and cold, over the border, the atlas.
Without it: The expedition (daily, rare answers get you farther), capitals, flags, outlines, bigger or smaller.

    npm install
    npm run dev      # play at http://localhost:5173
    npm test         # name matching and map data
    npm run build    # static site in dist/

- `scripts/build-data.mjs` makes `src/data/` from world-atlas and world-countries. Run `npm run data` after changing it.
  The `CRIMEA` setting at the top chooses how Crimea is shown.
- `scripts/aliases.mjs` lists the extra spellings that are accepted.
- `src/rounds.ts` has the rules of the smaller games, `src/side.ts` their screens.
- `src/questions.ts` has the questions of the expedition. Answers are listed from the best known to the most obscure, which is our own
  guess and decides how far they get you. To add a question, copy a line. `FAME` ranks the countries.
- `src/menu.ts`: the front page, a globe in space with a lamp for every game. `GAMES` says where each lamp stands and why.
- `src/expedition.ts`: the page of the expedition (paper map, car, question card). Enter locks an answer; spelling is not corrected.
- `src/match.ts` and `src/typer.ts` decide when typed text counts as an answer.
- `src/map.ts` draws the map. In dev, run `await bench()` in the console to time it.

Every push to `main` is tested and published by `.github/workflows/publish.yml`.

Map outlines: Natural Earth, through [world-atlas](https://github.com/topojson/world-atlas). Country facts and flags:
[world-countries](https://github.com/mledoze/countries) (Open Database License).
