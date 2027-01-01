# addis: buildings, roads, land cover and runways

Derived from OpenStreetMap data, © OpenStreetMap contributors, available under the Open Database Licence (ODbL) 1.0: https://opendatacommons.org/licenses/odbl/1-0/

811500 building footprints come from Google Open Buildings (v3), https://sites.research.google/gr/open-buildings/, used under its ODbL 1.0 option (it is also offered under CC BY 4.0). Footprints with a confidence below 0.70 were left out.

This derived database (index.json, b/*.bin, r/*.bin, l/*.bin) is made available under the ODbL 1.0. Made with tools/make-world.mjs (2026-12-23). Heights come from the OSM height / building:levels tags where present (1676 of 846529 buildings); the rest are estimates from the building's use and footprint size.

## Hills (e/*.png)

Unchanged copies from Terrain Tiles on AWS (https://registry.opendata.aws/terrain-tiles/), made by tools/make-hills.mjs. Sources for this area include SRTM (NASA/USGS); full attribution: https://github.com/tilezen/joerd/blob/master/docs/attribution.md

## Map overview (city.bin)

Made from the files above with tools/make-city-map.mjs; same terms (ODbL 1.0).
