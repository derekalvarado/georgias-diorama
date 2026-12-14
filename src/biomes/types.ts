export interface TerrainLayerDef {
  id: string;
  label: string;
  swatchHex: string;
  textureRecipe: string;
  roughness: number;
  supportsScatter: boolean;
  /** Keep bound in the GPU splat texture for save compatibility, but omit from the Paint catalog */
  hidden?: boolean;
}

export interface BiomeWaterStyle {
  shallowHex: string;
  deepHex: string;
  foamHex: string;
  wallHex: string;
  opacity: number;
  rippleSpeed: number;
  specularStrength: number;
  /** Renders water as a still, glossy frozen pond instead of a flowing stream */
  frozen?: boolean;
}

export interface BiomeScatterStyle {
  primaryHex: string;
  tipHex: string;
  shadowHex: string;
  density: number;
  heightMin: number;
  heightMax: number;
}

export interface BiomeAtmosphereStop {
  hour: number;
  zenithHex: string;
  horizonHex: string;
  sunHex: string;
  sunIntensity: number;
  ambientSkyHex: string;
  ambientGroundHex: string;
  ambientIntensity: number;
  nightFactor: number;
}

export type AmbientParticleKind = 'sparkles_fireflies' | 'snowflakes';

/**
 * Scene groups organise paint layers and catalog items into themed sub-tabs
 * (forest leaf / snowflake). Every group's items and paint work in every world.
 */
export type SceneGroupId = 'forest' | 'winter';

/** Paint layer slots (0..3, local to the biome's own group) the Stream brush paints */
export interface BiomeStreamPaint {
  ground: number;
  bank: number;
  bed: number;
}

export interface BiomeDefinition {
  id: string;
  name: string;
  /** Short label for the start screen bookmark tab */
  shortName: string;
  /** Sub-tab group this biome's own paint layers & catalog items belong to */
  group: SceneGroupId;
  /** First global paint channel of this biome's 4 layers (forest = 0, winter = 4) */
  paintChannelOffset: number;
  streamPaint: BiomeStreamPaint;
  tagline: string;
  accentColor: string;
  waterLevel: number;
  paintLayers: [TerrainLayerDef, TerrainLayerDef, TerrainLayerDef, TerrainLayerDef];
  slopeTextureRecipe: string;
  cutawaySkirtRecipe: string;
  waterStyle: BiomeWaterStyle;
  scatterStyle: BiomeScatterStyle;
  particleStyle: AmbientParticleKind;
  atmosphereStops: BiomeAtmosphereStop[];
  catalogPackIds: string[];
}
