export interface TerrainLayerDef {
  id: string;
  label: string;
  swatchHex: string;
  textureRecipe: string;
  roughness: number;
  supportsScatter: boolean;
}

export interface BiomeWaterStyle {
  shallowHex: string;
  deepHex: string;
  foamHex: string;
  wallHex: string;
  opacity: number;
  rippleSpeed: number;
  specularStrength: number;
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

export interface BiomeDefinition {
  id: string;
  name: string;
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
