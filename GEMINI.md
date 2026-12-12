# Georgia's Diorama

An installable, offline-capable 3D **Storybook Painterly** diorama builder Progressive Web App (PWA) designed for iPad (creative builder ergonomics, ages 8–12). Built with Vite, React 19, TypeScript, Tailwind CSS v4, Zustand, and a pure Three.js rendering/sculpting engine.

- **Live iPad PWA:** https://derekalvarado.github.io/georgias-diorama/
- **Repository:** https://github.com/derekalvarado/georgias-diorama

---

## Common Commands

```bash
npm run dev          # Vite dev server (localhost:5173 + LAN)
npm run ipad         # Local-network launcher printing Wi-Fi IP & Bonjour .local URL for iPad Safari
npm run ipad:prod    # Build production PWA bundle and serve on port 4173 over LAN
npm test             # Run Vitest unit tests (terrain math, history, serialization, biome registry)
npm run build        # TypeScript check (tsc -b) + Vite production & PWA Service Worker build
GITHUB_PAGES=true npm run build  # Build with /georgias-diorama/ base path (used by CI)
```

---

## Architecture Overview

To keep 60 FPS real-time sculpting and multi-touch iPad gestures rock-solid without React reconciliation overhead, the 3D scene runs in a dedicated imperative Three.js engine (`src/engine/`) synchronized with a Zustand state store (`src/store/`) and a lightweight React HUD (`src/ui/`).

```text
src/
├── biomes/                 # Pluggable BiomeDefinition registry (Phase 1: woodland)
│   ├── types.ts            # TerrainLayerDef[4], water/scatter/atmosphere configs
│   ├── woodlandBiome.ts    # Enchanted Woodland biome definition
│   └── biomeRegistry.ts    # registerBiome(), getBiome(), listBiomes()
├── catalog/                # Modular scenery & animated animal packs
│   ├── types.ts            # CatalogItemDef, CatalogPack interfaces
│   ├── catalogRegistry.ts  # registerCatalogPack(), getCatalogItemsForBiome()
│   ├── thumbnailRenderer.ts# Offscreen WebGL 3D miniature thumbnail generator
│   └── builders/           # floraBuilders.ts, propBuilders.ts, animalBuilders.ts
├── engine/                 # Pure Three.js diorama engine
│   ├── DioramaEngine.ts    # Main WebGLRenderer, scene loop, raycasting, snapshots
│   ├── TerrainSystem.ts    # 65×65 4-layer splat terrain, cutaway skirt, instanced grass
│   ├── terrainMath.ts      # Pure sculpting & paint math (unit-tested in Vitest)
│   ├── WaterSystem.ts      # Animated turquoise stream surface + edge cutaway water walls
│   ├── AtmosphereSystem.ts # 24h sky dome shader, sun/moon shadows, stars, fireflies
│   ├── GestureController.ts# Multi-touch arbiter (1-finger tool vs 2-finger pinch/orbit/pan)
│   └── textures/           # Seeded tileable fBm/Worley procedural PBR canvas generators
├── store/                  # Serializable world state, undo/redo, presets & IndexedDB saves
│   ├── types.ts            # GRID_SIZE=65, DIORAMA_SIZE=12, schemaVersion=1, TerrainData
│   ├── useDioramaStore.ts  # Zustand store + 30-step undo/redo history stack
│   ├── presets.ts          # Enchanted Brook showcase & Fresh Meadow blank presets
│   └── persistence.ts      # idb-keyval local IndexedDB saved worlds library + thumbnails
└── ui/                     # Storybook botanical-parchment iPad UI
    ├── App.tsx             # Menu vs Editor router
    ├── StartScreen.tsx     # Saved worlds gallery (open/rename/duplicate/delete/create)
    ├── EditorScreen.tsx    # Full-bleed canvas host, auto-save, postcard PNG export
    ├── TopBar.tsx          # Worlds home, inline rename, save, photo, undo/redo, reset view
    ├── SelectionBar.tsx    # Rotate, scale, duplicate, delete pill for selected placed item
    └── ToolDock.tsx        # Bottom dock: View | Sculpt | Paint | Build | Light
```

---

## How to Extend (Adding New Biomes or Catalog Packs)

The codebase is explicitly architected so new themes (e.g., **Winter Wonderland**, Autumn Woods, Fairy Garden) plug in without rewriting the terrain shader, store, or UI:

1. **Textures:** Register new procedural PBR recipes in `src/engine/textures/painterlyTextures.ts` via `registerTextureRecipe(id, builder)` (e.g., `fresh_snow`, `frosted_moss`, `permafrost_cutaway`).
2. **Catalog Pack:** Create procedural 3D builders under `src/catalog/builders/` and register them via `registerCatalogPack(...)` in `src/catalog/catalogRegistry.ts`. Set `floatsOnWater`, `bridgesWater`, or `emitsLightAtNight` flags as needed.
3. **Biome Definition:** Create `src/biomes/<name>Biome.ts` implementing `BiomeDefinition` (4 paint layers, slope & cutaway skirt recipes, water tints, grass/scatter style, 24h atmosphere stops, and `catalogPackIds`) and register it via `registerBiome(...)` in `src/biomes/biomeRegistry.ts`.
4. **UI Integration:** `StartScreen.tsx` and `ToolDock.tsx` dynamically read from `listBiomes()`, `biome.paintLayers`, and `getCatalogItemsForBiome(biomeId)`—no hardcoded biome switches needed.

---

## Key Conventions & Guardrails

- **Visual Direction (Storybook Painterly):** Warm hand-painted textures with Sobel normal relief, rounded storybook silhouettes, layered cutaway edges, and soft luminous lighting. Avoid dark/sterile developer UI styling.
- **iPad Touch Ergonomics:**
  - Keep touch targets at least `48×48px` and preserve safe-area padding (`safe-top`, `safe-bottom`, `safe-x`).
  - Keep `touch-action: none` on the canvas; 2-finger pinch-zoom/orbit/pan must remain available in every tool mode.
  - Keep `devicePixelRatio` capped at `2` and shadow maps tuned to the `12×12` diorama bounds for smooth iPad Safari WebGL2 frame rates.
- **GitHub Pages Base Path & PWA:**
  - Never hardcode leading `/icons/...` paths in React or HTML. Use `import.meta.env.BASE_URL` in TypeScript/React and relative `./` paths in `index.html` so both local dev (`/`) and GitHub Pages (`/georgias-diorama/`) resolve assets cleanly.
  - `vite-plugin-pwa` uses `registerType: 'autoUpdate'` and precaches all app assets plus Google Fonts runtime caching for full offline iPad use.
- **Save Compatibility:**
  - Saved dioramas live on-device in IndexedDB (`src/store/persistence.ts`). Preserve backward compatibility for `schemaVersion: 1` records (especially `biomeId`, `GRID_SIZE = 65`, and `PlacedObject` fields) so Georgia's existing worlds never break after updates.
- **Verification:** Run `npm test && npm run build` before committing; also check `GITHUB_PAGES=true npm run build` whenever modifying `vite.config.ts`, `index.html`, or static asset paths.
