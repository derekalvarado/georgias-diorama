import { getBiome } from '../biomes/biomeRegistry';
import type { CatalogCategory } from '../store/types';
import type { SceneGroupId } from '../biomes/types';
import type { CatalogItemDef, CatalogPack } from './types';
import {
  animateTreeSway,
  buildBerryBush,
  buildBirchTree,
  buildFernCluster,
  buildMushrooms,
  buildOakTree,
  buildPineTree,
  buildWildflowers,
} from './builders/floraBuilders';
import {
  animateCampfire,
  animateLanternBridge,
  buildCampfire,
  buildLanternBridge,
  buildMossyLog,
  buildSteppingStones,
} from './builders/propBuilders';
import {
  buildBoulderPile,
  buildBrookPebbles,
  buildCraggySpires,
  buildMossyBoulder,
} from './builders/rockBuilders';
import {
  animateBunny,
  animateDeer,
  animateDucks,
  animateFox,
  animateFrog,
  buildBunny,
  buildWhiteBunny,
  buildDeer,
  buildDucks,
  buildFox,
  buildFrog,
} from './builders/animalBuilders';
import {
  animateLanternPost,
  animateLogCabin,
  animateSnowman,
  buildBareBirch,
  buildBareMaple,
  buildBareOak,
  buildHollyBush,
  buildIceCrystals,
  buildLanternPost,
  buildLogCabin,
  buildRedTwigDogwood,
  buildSled,
  buildSnowman,
  buildSnowyBoulder,
  buildSnowyBoulderPile,
  buildSnowyLog,
  buildSnowyPine,
  buildSnowyShrub,
} from './builders/winterBuilders';
import {
  animateCardinals,
  animateLemming,
  animatePenguins,
  animatePolarBear,
  animateSealPup,
  animateSledHusky,
  animateSnowErmine,
  animateSnowyMoose,
  animateSnowyOwl,
  buildArcticFox,
  buildCardinals,
  buildLemming,
  buildPenguins,
  buildPolarBear,
  buildReindeer,
  buildSealPup,
  buildSledHusky,
  buildSnowBunny,
  buildSnowErmine,
  buildSnowyMoose,
  buildSnowyOwl,
} from './builders/winterAnimalBuilders';
import {
  animateFairyLitPine,
  animateHollowOwlTree,
  buildAlpineSpireSpruce,
  buildFairyLitPine,
  buildFrostCaps,
  buildFrostedReeds,
  buildHollowOwlTree,
  buildSnowdropBlooms,
  buildWinterberryHedge,
} from './builders/winterFloraExtrasBuilders';
import {
  animateCozyIgloo,
  animateIceArchway,
  animateIceFishingSpot,
  animateSnowFort,
  animateSnowyCoveredBridge,
  animateWinterBrazier,
  animateWinterSignpost,
  buildBirdhousePost,
  buildCozyIgloo,
  buildIceArchway,
  buildIceFishingSpot,
  buildSnowFort,
  buildSnowyCoveredBridge,
  buildSnowyFence,
  buildWinterBrazier,
  buildWinterSignpost,
} from './builders/winterPropExtrasBuilders';

const packRegistry = new Map<string, CatalogPack>();
const itemIndex = new Map<string, CatalogItemDef>();

export function registerCatalogPack(pack: CatalogPack): void {
  packRegistry.set(pack.id, pack);
  for (const item of pack.items) {
    itemIndex.set(item.id, item);
  }
}

export function getCatalogItem(id: string): CatalogItemDef | undefined {
  return itemIndex.get(id);
}

export function getCatalogItemsForBiome(biomeId: string, category?: CatalogCategory): CatalogItemDef[] {
  const biome = getBiome(biomeId);
  const items: CatalogItemDef[] = [];
  for (const packId of biome.catalogPackIds) {
    const pack = packRegistry.get(packId);
    if (!pack) continue;
    for (const item of pack.items) {
      if (!category || item.category === category) {
        items.push(item);
      }
    }
  }
  return items;
}

/** Items for one Build sub-tab (forest / snow), across every registered pack */
export function getCatalogItemsForGroup(group: SceneGroupId, category?: CatalogCategory): CatalogItemDef[] {
  const items: CatalogItemDef[] = [];
  for (const pack of packRegistry.values()) {
    if ((pack.group ?? 'forest') !== group) continue;
    for (const item of pack.items) {
      if (!category || item.category === category) items.push(item);
    }
  }
  return items;
}

export function listAllCatalogItems(): CatalogItemDef[] {
  return Array.from(itemIndex.values());
}

// Phase 1 Enchanted Woodland & Stream pack.
// Future packs (e.g., winterPack) register via registerCatalogPack(winterPack).
export const WOODLAND_CATALOG_PACK: CatalogPack = {
  id: 'woodland',
  name: 'Enchanted Woodland',
  group: 'forest',
  items: [
    // Trees
    {
      id: 'oak_tree',
      name: 'Sunlit Oak',
      category: 'trees',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildOakTree,
      animate: animateTreeSway,
    },
    {
      id: 'pine_tree',
      name: 'Woodland Pine',
      category: 'trees',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildPineTree,
      animate: animateTreeSway,
    },
    {
      id: 'birch_tree',
      name: 'Silver Birch',
      category: 'trees',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildBirchTree,
      animate: animateTreeSway,
    },

    // Bushes & Flowers
    {
      id: 'berry_bush',
      name: 'Berry Bush',
      category: 'bushes',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildBerryBush,
    },
    {
      id: 'fern_cluster',
      name: 'Woodland Fern',
      category: 'bushes',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildFernCluster,
    },
    {
      id: 'wildflowers',
      name: 'Wildflowers',
      category: 'bushes',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildWildflowers,
    },
    {
      id: 'mushrooms',
      name: 'Toadstools',
      category: 'bushes',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildMushrooms,
    },

    // Rocks & Props
    {
      id: 'mossy_boulder',
      name: 'Mossy Boulder',
      category: 'props',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildMossyBoulder,
    },
    {
      id: 'boulder_pile',
      name: 'Boulder Pile',
      category: 'props',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildBoulderPile,
    },
    {
      id: 'craggy_spires',
      name: 'Craggy Spires',
      category: 'props',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildCraggySpires,
    },
    {
      id: 'brook_pebbles',
      name: 'Brook Pebbles',
      category: 'props',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildBrookPebbles,
    },
    {
      id: 'stepping_stones',
      name: 'Stepping Stones',
      category: 'props',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildSteppingStones,
    },
    {
      id: 'mossy_log',
      name: 'Mossy Log',
      category: 'props',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildMossyLog,
    },
    {
      id: 'lantern_bridge',
      name: 'Lantern Bridge',
      category: 'props',
      packId: 'woodland',
      defaultScale: 1.0,
      bridgesWater: true,
      emitsLightAtNight: true,
      build: buildLanternBridge,
      animate: animateLanternBridge,
    },
    {
      id: 'campfire',
      name: 'Cozy Campfire',
      category: 'props',
      packId: 'woodland',
      defaultScale: 1.0,
      emitsLightAtNight: true,
      build: buildCampfire,
      animate: animateCampfire,
    },

    // Woodland Animals
    {
      id: 'deer',
      name: 'Spotted Fawn',
      category: 'animals',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildDeer,
      animate: animateDeer,
    },
    {
      id: 'fox',
      name: 'Red Fox',
      category: 'animals',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildFox,
      animate: animateFox,
    },
    {
      id: 'bunny',
      name: 'Cottontail',
      category: 'animals',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildBunny,
      animate: animateBunny,
    },
    {
      id: 'white_bunny',
      name: 'White Bunny',
      category: 'animals',
      packId: 'woodland',
      defaultScale: 1.0,
      build: buildWhiteBunny,
      animate: animateBunny,
    },
    {
      id: 'ducks',
      name: 'Pond Ducks',
      category: 'animals',
      packId: 'woodland',
      defaultScale: 1.0,
      floatsOnWater: true,
      build: buildDucks,
      animate: animateDucks,
    },
    {
      id: 'frog',
      name: 'Pond Frog',
      category: 'animals',
      packId: 'woodland',
      defaultScale: 1.0,
      floatsOnWater: true,
      build: buildFrog,
      animate: animateFrog,
    },
  ],
};

registerCatalogPack(WOODLAND_CATALOG_PACK);

// Winter Wonderland pack: bare twiggy trees, frosty shrubs, snowy rocks, cozy props & winter friends.
export const WINTER_CATALOG_PACK: CatalogPack = {
  id: 'winter',
  name: 'Winter Wonderland',
  group: 'winter',
  items: [
    {
      id: 'snowy_pine',
      name: 'Snowy Pine',
      category: 'trees',
      packId: 'winter',
      defaultScale: 1.0,
      build: buildSnowyPine,
      animate: animateTreeSway,
    },
    {
      id: 'fairy_lit_pine',
      name: 'Fairy-Lit Pine',
      category: 'trees',
      packId: 'winter',
      defaultScale: 1.0,
      emitsLightAtNight: true,
      build: buildFairyLitPine,
      animate: animateFairyLitPine,
    },
    {
      id: 'alpine_spire_spruce',
      name: 'Alpine Spruce',
      category: 'trees',
      packId: 'winter',
      defaultScale: 1.0,
      build: buildAlpineSpireSpruce,
      animate: animateTreeSway,
    },
    {
      id: 'hollow_owl_tree',
      name: 'Hollow Tree',
      category: 'trees',
      packId: 'winter',
      defaultScale: 1.0,
      emitsLightAtNight: true,
      build: buildHollowOwlTree,
      animate: animateHollowOwlTree,
    },
    { id: 'bare_oak', name: 'Bare Oak', category: 'trees', packId: 'winter', defaultScale: 1.0, build: buildBareOak },
    { id: 'bare_birch', name: 'Bare Birch', category: 'trees', packId: 'winter', defaultScale: 1.0, build: buildBareBirch },
    { id: 'bare_maple', name: 'Bare Maple', category: 'trees', packId: 'winter', defaultScale: 1.0, build: buildBareMaple },

    { id: 'holly_bush', name: 'Holly Bush', category: 'bushes', packId: 'winter', defaultScale: 1.0, build: buildHollyBush },
    { id: 'snowy_shrub', name: 'Snowy Shrub', category: 'bushes', packId: 'winter', defaultScale: 1.0, build: buildSnowyShrub },
    { id: 'red_twig_dogwood', name: 'Red Twigs', category: 'bushes', packId: 'winter', defaultScale: 1.0, build: buildRedTwigDogwood },
    { id: 'frosted_reeds', name: 'Frosted Reeds', category: 'bushes', packId: 'winter', defaultScale: 1.0, build: buildFrostedReeds, animate: animateTreeSway },
    { id: 'snowdrop_blooms', name: 'Snowdrops', category: 'bushes', packId: 'winter', defaultScale: 1.0, build: buildSnowdropBlooms },
    { id: 'frost_caps', name: 'Frost Caps', category: 'bushes', packId: 'winter', defaultScale: 1.0, build: buildFrostCaps },
    { id: 'winterberry_hedge', name: 'Winterberry', category: 'bushes', packId: 'winter', defaultScale: 1.0, build: buildWinterberryHedge },

    { id: 'snowy_boulder', name: 'Snowy Boulder', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildSnowyBoulder },
    { id: 'snowy_boulder_pile', name: 'Snowy Rock Pile', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildSnowyBoulderPile },
    { id: 'ice_crystals', name: 'Ice Crystals', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildIceCrystals },
    { id: 'snowy_log', name: 'Snowy Log', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildSnowyLog },
    { id: 'snowman', name: 'Snowman', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildSnowman, animate: animateSnowman },
    {
      id: 'log_cabin',
      name: 'Log Cabin',
      category: 'props',
      packId: 'winter',
      defaultScale: 1.0,
      emitsLightAtNight: true,
      build: buildLogCabin,
      animate: animateLogCabin,
    },
    {
      id: 'cozy_igloo',
      name: 'Cozy Igloo',
      category: 'props',
      packId: 'winter',
      defaultScale: 1.0,
      emitsLightAtNight: true,
      build: buildCozyIgloo,
      animate: animateCozyIgloo,
    },
    {
      id: 'snowy_bridge',
      name: 'Snowy Bridge',
      category: 'props',
      packId: 'winter',
      defaultScale: 1.0,
      bridgesWater: true,
      emitsLightAtNight: true,
      build: buildSnowyCoveredBridge,
      animate: animateSnowyCoveredBridge,
    },
    {
      id: 'ice_archway',
      name: 'Ice Archway',
      category: 'props',
      packId: 'winter',
      defaultScale: 1.0,
      emitsLightAtNight: true,
      build: buildIceArchway,
      animate: animateIceArchway,
    },
    {
      id: 'lantern_post',
      name: 'Lantern Post',
      category: 'props',
      packId: 'winter',
      defaultScale: 1.0,
      emitsLightAtNight: true,
      build: buildLanternPost,
      animate: animateLanternPost,
    },
    {
      id: 'winter_brazier',
      name: 'Cozy Fire Pit',
      category: 'props',
      packId: 'winter',
      defaultScale: 1.0,
      emitsLightAtNight: true,
      build: buildWinterBrazier,
      animate: animateWinterBrazier,
    },
    {
      id: 'ice_fishing_spot',
      name: 'Ice Fishing',
      category: 'props',
      packId: 'winter',
      defaultScale: 1.0,
      floatsOnWater: true,
      emitsLightAtNight: true,
      build: buildIceFishingSpot,
      animate: animateIceFishingSpot,
    },
    { id: 'snow_fort', name: 'Snow Fort', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildSnowFort, animate: animateSnowFort },
    { id: 'sled', name: 'Red Sled', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildSled },
    { id: 'snowy_fence', name: 'Snowy Fence', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildSnowyFence },
    { id: 'winter_signpost', name: 'Signpost', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildWinterSignpost, animate: animateWinterSignpost },
    { id: 'birdhouse_post', name: 'Birdhouse', category: 'props', packId: 'winter', defaultScale: 1.0, build: buildBirdhousePost },

    { id: 'snow_bunny', name: 'Snow Bunny', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildSnowBunny, animate: animateBunny },
    { id: 'lemming', name: 'Lemming', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildLemming, animate: animateLemming },
    { id: 'arctic_fox', name: 'Arctic Fox', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildArcticFox, animate: animateFox },
    { id: 'reindeer', name: 'Reindeer', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildReindeer, animate: animateDeer },
    { id: 'snowy_owl', name: 'Snowy Owl', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildSnowyOwl, animate: animateSnowyOwl },
    { id: 'cardinals', name: 'Cardinals', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildCardinals, animate: animateCardinals },
    { id: 'penguins', name: 'Penguins', category: 'animals', packId: 'winter', defaultScale: 1.0, floatsOnWater: true, build: buildPenguins, animate: animatePenguins },
    { id: 'seal_pup', name: 'Seal Pup', category: 'animals', packId: 'winter', defaultScale: 1.0, floatsOnWater: true, build: buildSealPup, animate: animateSealPup },
    { id: 'polar_bear', name: 'Polar Bear', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildPolarBear, animate: animatePolarBear },
    { id: 'sled_husky', name: 'Sled Husky', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildSledHusky, animate: animateSledHusky },
    { id: 'snowy_moose', name: 'Snowy Moose', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildSnowyMoose, animate: animateSnowyMoose },
    { id: 'snow_ermine', name: 'Snow Ermine', category: 'animals', packId: 'winter', defaultScale: 1.0, build: buildSnowErmine, animate: animateSnowErmine },
  ],
};

registerCatalogPack(WINTER_CATALOG_PACK);
