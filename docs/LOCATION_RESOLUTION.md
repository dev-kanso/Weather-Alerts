# Location Resolution (Stage 3)
No runtime geocoder. Census files are converted into static place files (browser) and a `places` table (server).

## Inputs (owner downloads; unzip)
From www2.census.gov/geo/docs/maps-data/data/ :
- `gazetteer/2026_Gazetteer/2026_Gaz_place_national.zip`
- `gazetteer/2026_Gazetteer/2026_Gaz_zcta_national.zip`
- `rel2020/zcta520/tab20_zcta520_county20_natl.txt` (the ZIP-area file has no state, so it comes from counties)

```
node scripts/build_places.mjs <places.txt> <zcta.txt> <zcta_county_rel.txt> build
cp -r build/web/places web/
wrangler d1 execute weather-alerts --local --file ../build/seed.sql   # from backend/
```
**Not run on real Census files:** they could not be downloaded here. Tested only on synthetic data in the same layout (`tests/fixtures`). Check the counts and a sample of names after the first real run.

## Flow
1. Browser loads `places/<ST>.json` for a city search, or `places/zip/<first 3 digits>.json` for a ZIP. Nothing typed goes to the API before consent.
2. The person confirms a match.
3. The API accepts only an id that exists in `places`. Coordinates from a client are never accepted.

## Rules
- 50 states and DC; other rows are dropped.
- A ZIP crossing state lines lists all of them, largest land share first. A chosen state must be one of them.
- City matching is by start of name, up to 20 results. Legal suffixes ("city", "CDP") are removed unless that would make two names in a state identical.
- Ids and coordinates must be well formed or the import stops.
- A valid ZIP takes priority over city.

## Limits
- A ZCTA is not a ZIP code: PO-box and some other ZIPs will not be found.
- Postal city names that are not Census places will not be found; ZIP is the fallback.
- A centre point can be far from the person, especially in large areas.
- The server sees which state or ZIP-prefix file is requested.
- Retired places are not removed by re-import; they need a manual cleanup.
- Census licensing and attribution are still unconfirmed (R10).
