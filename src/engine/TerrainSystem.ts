import * as THREE from 'three';
import type { BiomeDefinition } from '../biomes/types';
import { getBiomeForGroup, listAllPaintLayers } from '../biomes/biomeRegistry';
import {
  BASE_BOTTOM_Y,
  getGridSizeForTiles,
  getWorldHalfForTiles,
  getWorldSizeForTiles,
  PAINT_CHANNELS,
  sanitizeTileSize,
  type TerrainData,
  type WorldTileSize,
} from '../store/types';
import { getPBRTextures } from './textures/painterlyTextures';
import { mulberry32 } from './textures/noise';
import { gridToWorldCoord, samplePaintChannel, sampleTerrainHeight, worldToGridCoord } from './terrainMath';

export interface DirtyBrushRegion {
  x: number;
  z: number;
  radius: number;
}

interface GrassSeed {
  x: number;
  z: number;
  rotY: number;
  scaleXZ: number;
  scaleY: number;
  tilt: number;
  colorMix: number;
}

/**
 * Manages the dynamic 65x65 splat-shaded terrain mesh, its 4-sided cutaway earth skirt,
 * bottom cap, and instanced swaying grass tufts.
 */
export class TerrainSystem {
  public readonly group = new THREE.Group();
  public readonly topMesh: THREE.Mesh;

  private topGeo: THREE.PlaneGeometry;
  private splatTex: THREE.DataTexture;
  private splatTex2: THREE.DataTexture;
  private skirtMat: THREE.MeshStandardMaterial;
  private skirtMesh: THREE.Mesh;
  private skirtGeo: THREE.BufferGeometry;
  private bottomCap: THREE.Mesh;
  private grassMesh: THREE.InstancedMesh;
  private grassSeeds: GrassSeed[] = [];
  private grassUniforms = { uTime: { value: 0 }, uBreeze: { value: 1 } };
  private terrainUniforms: {
    uSplatMap: { value: THREE.DataTexture };
    uSplatMap2: { value: THREE.DataTexture };
    uUseSet0: { value: number };
    uUseSet1: { value: number };
    uWaterLevel: { value: number };
    uTileScale: { value: number };
    uGridSize: { value: number };
    uTex0: { value: THREE.Texture };
    uTex1: { value: THREE.Texture };
    uTex2: { value: THREE.Texture };
    uTex3: { value: THREE.Texture };
    uTex4: { value: THREE.Texture };
    uTex5: { value: THREE.Texture };
    uTex6: { value: THREE.Texture };
    uTex7: { value: THREE.Texture };
    uSlopeTex: { value: THREE.Texture };
  };
  /** Per-channel: does this global paint layer grow grass tufts? */
  private scatterChannels: boolean[] = [];

  private biome: BiomeDefinition;
  private tileSize: WorldTileSize;
  private maxAnisotropy: number;
  private readonly grassDummy = new THREE.Object3D();
  private readonly grassTmpColor = new THREE.Color();

  constructor(biome: BiomeDefinition, maxAnisotropy: number, tileSize: WorldTileSize = 1) {
    this.biome = biome;
    this.tileSize = sanitizeTileSize(tileSize);
    this.maxAnisotropy = maxAnisotropy;

    const gridSize = getGridSizeForTiles(this.tileSize);
    const worldSize = getWorldSizeForTiles(this.tileSize);

    // 1. Two splat DataTextures (gridSize x gridSize RGBA each): forest channels 0..3, winter 4..7
    this.splatTex = this.createSplatTexture(gridSize);
    this.splatTex2 = this.createSplatTexture(gridSize);

    // Every paint layer from every scene group is available in every world
    const layers = listAllPaintLayers();
    const tex = layers.map((l) => getPBRTextures(l.textureRecipe, maxAnisotropy));
    this.scatterChannels = layers.map((l) => l.supportsScatter);
    const slopeTex = getPBRTextures(biome.slopeTextureRecipe, maxAnisotropy);
    const homeNormal = tex[biome.paintChannelOffset].normalMap;

    this.terrainUniforms = {
      uSplatMap: { value: this.splatTex },
      uSplatMap2: { value: this.splatTex2 },
      uUseSet0: { value: 1 },
      uUseSet1: { value: 0 },
      uWaterLevel: { value: biome.waterLevel },
      uTileScale: { value: this.tileSize },
      uGridSize: { value: gridSize },
      uTex0: { value: tex[0].map },
      uTex1: { value: tex[1].map },
      uTex2: { value: tex[2].map },
      uTex3: { value: tex[3].map },
      uTex4: { value: tex[4].map },
      uTex5: { value: tex[5].map },
      uTex6: { value: tex[6].map },
      uTex7: { value: tex[7].map },
      uSlopeTex: { value: slopeTex.map },
    };

    // 2. Top terrain PlaneGeometry rotated onto XZ
    this.topGeo = new THREE.PlaneGeometry(worldSize, worldSize, gridSize - 1, gridSize - 1);
    this.topGeo.rotateX(-Math.PI / 2);

    const topMat = this.createTerrainMaterial(homeNormal);
    this.topMesh = new THREE.Mesh(this.topGeo, topMat);
    this.topMesh.name = 'diorama_terrain_top';
    this.topMesh.receiveShadow = true;
    this.topMesh.castShadow = true;
    this.group.add(this.topMesh);

    // 3. 4-sided dynamic cutaway earth skirt
    this.skirtGeo = this.createSkirtGeometry(gridSize);
    this.skirtMat = new THREE.MeshStandardMaterial({
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      metalness: 0.0,
    });
    this.applySkirtTextures(biome);
    this.skirtMesh = new THREE.Mesh(this.skirtGeo, this.skirtMat);
    this.skirtMesh.name = 'diorama_earth_skirt';
    this.skirtMesh.castShadow = true;
    this.skirtMesh.receiveShadow = true;
    this.group.add(this.skirtMesh);

    // 4. Solid underside cap so rotating under the island looks finished
    const capGeo = new THREE.PlaneGeometry(worldSize, worldSize);
    capGeo.rotateX(Math.PI / 2);
    const capMat = new THREE.MeshStandardMaterial({
      color: '#5C3A26',
      roughness: 0.96,
      metalness: 0,
    });
    this.bottomCap = new THREE.Mesh(capGeo, capMat);
    this.bottomCap.position.y = BASE_BOTTOM_Y;
    this.group.add(this.bottomCap);

    // 5. Instanced swaying painterly grass tufts
    this.grassMesh = this.createGrassInstances(biome);
    this.group.add(this.grassMesh);
  }

  private createSplatTexture(gridSize: number): THREE.DataTexture {
    const tex = new THREE.DataTexture(
      new Uint8Array(gridSize * gridSize * 4),
      gridSize,
      gridSize,
      THREE.RGBAFormat
    );
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  }

  private applySkirtTextures(biome: BiomeDefinition): void {
    const skirtPBR = getPBRTextures(biome.cutawaySkirtRecipe, this.maxAnisotropy);
    // ~2.4 world units per tile so the painted strata keep a square aspect on
    // the ~2.3 unit tall walls instead of smearing sideways.
    skirtPBR.map.repeat.set(5, 1);
    skirtPBR.normalMap.repeat.set(5, 1);
    this.skirtMat.map = skirtPBR.map;
    this.skirtMat.normalMap = skirtPBR.normalMap;
    this.skirtMat.needsUpdate = true;
  }

  private createTerrainMaterial(baseNormal: THREE.Texture): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: baseNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.88,
      metalness: 0.0,
    });

    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.terrainUniforms);

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vDioramaUv;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vDioramaUv = uv;
          vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uSplatMap;
          uniform sampler2D uSplatMap2;
          uniform float uUseSet0;
          uniform float uUseSet1;
          uniform float uWaterLevel;
          uniform float uTileScale;
          uniform float uGridSize;
          uniform sampler2D uTex0;
          uniform sampler2D uTex1;
          uniform sampler2D uTex2;
          uniform sampler2D uTex3;
          uniform sampler2D uTex4;
          uniform sampler2D uTex5;
          uniform sampler2D uTex6;
          uniform sampler2D uTex7;
          uniform sampler2D uSlopeTex;
          varying vec2 vDioramaUv;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;`
        )
        .replace(
          '#include <map_fragment>',
          `
          vec2 tileUv = vDioramaUv * (4.5 * uTileScale);
          // PlaneGeometry rotated -90° around X maps gz=0 (-Z) to uv.y=1 and gz=gridSize-1 (+Z) to uv.y=0,
          // while DataTexture (flipY=false) stores row 0 (gz=0) at v=0. Flip V and align to texel centers.
          vec2 splatUv = (vec2(vDioramaUv.x, 1.0 - vDioramaUv.y) * (uGridSize - 1.0) + 0.5) / uGridSize;
          vec4 splat = texture2D(uSplatMap, splatUv);
          vec4 splat2 = texture2D(uSplatMap2, splatUv);
          float wSum = max(0.001, dot(splat, vec4(1.0)) + dot(splat2, vec4(1.0)));
          splat /= wSum;
          splat2 /= wSum;

          vec3 blended = vec3(0.0);
          // Uniform branches: a world that only uses forest (or only snow) paint
          // skips the other group's 4 texture fetches entirely.
          if (uUseSet0 > 0.5) {
            blended += texture2D(uTex0, tileUv).rgb * splat.r;
            blended += texture2D(uTex1, tileUv * 1.15).rgb * splat.g;
            blended += texture2D(uTex2, tileUv * 1.25).rgb * splat.b;
            blended += texture2D(uTex3, tileUv * 1.35).rgb * splat.a;
          }
          if (uUseSet1 > 0.5) {
            blended += texture2D(uTex4, tileUv).rgb * splat2.r;
            blended += texture2D(uTex5, tileUv * 1.15).rgb * splat2.g;
            blended += texture2D(uTex6, tileUv * 1.25).rgb * splat2.b;
            blended += texture2D(uTex7, tileUv * 1.35).rgb * splat2.a;
          }
          vec3 cSlope = texture2D(uSlopeTex, tileUv * 1.2).rgb;

          // Expose warm terracotta earth on steep sculpted slopes
          float slopeFactor = smoothstep(0.62, 0.88, 1.0 - clamp(vWorldNormal.y, 0.0, 1.0));
          blended = mix(blended, cSlope, slopeFactor * 0.82);

          // Gentle wet-bank darkening near & under the stream waterline
          float wetBand = 1.0 - smoothstep(uWaterLevel - 0.08, uWaterLevel + 0.16, vWorldPos.y);
          blended = mix(blended, blended * vec3(0.76, 0.82, 0.84), wetBand * 0.52);

          // Subtle painterly hill highlight & hollow depth
          float elevTint = smoothstep(-0.5, 1.8, vWorldPos.y);
          blended *= mix(0.92, 1.06, elevTint);

          diffuseColor.rgb *= blended;
          `
        );
    };

    mat.customProgramCacheKey = () => 'diorama_terrain_splat_8';
    return mat;
  }

  private createSkirtGeometry(gridSize: number): THREE.BufferGeometry {
    // 4 walls * (gridSize - 1) quads * 2 triangles * 3 vertices
    const quadsPerSide = gridSize - 1;
    const totalVerts = 4 * quadsPerSide * 6;
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return geo;
  }

  private updateSkirtGeometry(heights: Float32Array): void {
    const gridSize = getGridSizeForTiles(this.tileSize);
    const worldHalf = getWorldHalfForTiles(this.tileSize);
    const pos = this.skirtGeo.getAttribute('position') as THREE.BufferAttribute;
    const norm = this.skirtGeo.getAttribute('normal') as THREE.BufferAttribute;
    const uv = this.skirtGeo.getAttribute('uv') as THREE.BufferAttribute;

    let vIdx = 0;
    const pushTri = (
      ax: number, ay: number, az: number, au: number, av: number,
      bx: number, by: number, bz: number, bu: number, bv: number,
      cx: number, cy: number, cz: number, cu: number, cv: number,
      nx: number, ny: number, nz: number
    ) => {
      pos.setXYZ(vIdx, ax, ay, az);
      norm.setXYZ(vIdx, nx, ny, nz);
      uv.setXY(vIdx, au, av);
      vIdx++;

      pos.setXYZ(vIdx, bx, by, bz);
      norm.setXYZ(vIdx, nx, ny, nz);
      uv.setXY(vIdx, bu, bv);
      vIdx++;

      pos.setXYZ(vIdx, cx, cy, cz);
      norm.setXYZ(vIdx, nx, ny, nz);
      uv.setXY(vIdx, cu, cv);
      vIdx++;
    };

    const pushWall = (
      getPoint: (i: number) => { x: number; z: number; h: number },
      nx: number,
      nz: number
    ) => {
      for (let i = 0; i < gridSize - 1; i++) {
        const p0 = getPoint(i);
        const p1 = getPoint(i + 1);
        // Scale horizontal UV by tileSize so cutaway strata keep square aspect on 2x2 and 3x3 worlds
        const u0 = (i / (gridSize - 1)) * this.tileSize;
        const u1 = ((i + 1) / (gridSize - 1)) * this.tileSize;
        // Slightly tuck top rim so no seam appears with top terrain
        const top0 = p0.h + 0.002;
        const top1 = p1.h + 0.002;
        const bot = BASE_BOTTOM_Y;

        pushTri(
          p0.x, top0, p0.z, u0, 1,
          p0.x, bot, p0.z, u0, 0,
          p1.x, top1, p1.z, u1, 1,
          nx, 0, nz
        );
        pushTri(
          p1.x, top1, p1.z, u1, 1,
          p0.x, bot, p0.z, u0, 0,
          p1.x, bot, p1.z, u1, 0,
          nx, 0, nz
        );
      }
    };

    // Front (+Z): gx 0 -> gridSize-1
    pushWall(
      (i) => ({
        x: gridToWorldCoord(i, this.tileSize),
        z: worldHalf,
        h: heights[(gridSize - 1) * gridSize + i],
      }),
      0,
      1
    );
    // Right (+X): gz gridSize-1 -> 0
    pushWall(
      (i) => {
        const gz = gridSize - 1 - i;
        return {
          x: worldHalf,
          z: gridToWorldCoord(gz, this.tileSize),
          h: heights[gz * gridSize + (gridSize - 1)],
        };
      },
      1,
      0
    );
    // Back (-Z): gx gridSize-1 -> 0
    pushWall(
      (i) => {
        const gx = gridSize - 1 - i;
        return {
          x: gridToWorldCoord(gx, this.tileSize),
          z: -worldHalf,
          h: heights[gx],
        };
      },
      0,
      -1
    );
    // Left (-X): gz 0 -> gridSize-1
    pushWall(
      (i) => ({
        x: -worldHalf,
        z: gridToWorldCoord(i, this.tileSize),
        h: heights[i * gridSize],
      }),
      -1,
      0
    );

    pos.needsUpdate = true;
    norm.needsUpdate = true;
    uv.needsUpdate = true;
    this.skirtGeo.computeBoundingSphere();
  }

  private createGrassInstances(biome: BiomeDefinition): THREE.InstancedMesh {
    // 3 crossed tapered grass blades in one compact tuft geometry
    const tuftGeo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];

    const baseCol = new THREE.Color('#B4C98C');
    const tipCol = new THREE.Color('#FFFFFF');

    const bladeAngles = [0, 2.05, 4.18];
    for (const ang of bladeAngles) {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const w = 0.068;
      const lean = 0.05;
      const h = 1.0;

      // Left base, right base, tip
      const ax = -w * ca;
      const az = -w * sa;
      const bx = w * ca;
      const bz = w * sa;
      const tx = -sa * lean;
      const tz = ca * lean;

      positions.push(ax, 0, az, bx, 0, bz, tx, h, tz);
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      colors.push(
        baseCol.r, baseCol.g, baseCol.b,
        baseCol.r, baseCol.g, baseCol.b,
        tipCol.r, tipCol.g, tipCol.b
      );
    }

    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    tuftGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassUniforms.uTime;
      shader.uniforms.uBreeze = this.grassUniforms.uBreeze;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uBreeze;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 1.9 + instWorld.x * 0.85 + instWorld.z * 0.7) * 0.09 * uBreeze;
          transformed.x += sway * transformed.y;
          transformed.z += sway * 0.55 * transformed.y;`
        );
      // Keep both sides of double-sided grass blades lit warmly from the sky
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);`
      );
    };

    const worldSize = getWorldSizeForTiles(this.tileSize);
    const worldHalf = getWorldHalfForTiles(this.tileSize);
    // Scale lush tuft density with world area while keeping 3x3 lean on iPad
    const areaScale = this.tileSize === 1 ? 1 : this.tileSize === 2 ? 3.8 : 7.2;
    const count = Math.round(biome.scatterStyle.density * areaScale);
    const rimCount = 190 * this.tileSize;
    const mesh = new THREE.InstancedMesh(tuftGeo, mat, count);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;

    const rng = mulberry32(777);
    this.grassSeeds = [];
    for (let i = 0; i < count; i++) {
      // Slightly higher density near edges for that overhanging storybook rim!
      const isRim = i < rimCount;
      let x: number;
      let z: number;
      if (isRim) {
        const edge = i % 4;
        const pos = (rng() - 0.5) * (worldSize - 0.25);
        const inset = worldHalf - 0.08 - rng() * 0.3;
        if (edge === 0) { x = pos; z = inset; }
        else if (edge === 1) { x = pos; z = -inset; }
        else if (edge === 2) { x = inset; z = pos; }
        else { x = -inset; z = pos; }
      } else {
        x = (rng() - 0.5) * (worldSize - 0.35);
        z = (rng() - 0.5) * (worldSize - 0.35);
      }

      this.grassSeeds.push({
        x,
        z,
        rotY: rng() * Math.PI * 2,
        scaleXZ: 0.75 + rng() * 0.65,
        scaleY:
          biome.scatterStyle.heightMin +
          rng() * (biome.scatterStyle.heightMax - biome.scatterStyle.heightMin),
        tilt: isRim ? 0.22 : (rng() - 0.5) * 0.14,
        colorMix: rng(),
      });
    }

    const cPrimary = new THREE.Color('#80B852');
    const cTip = new THREE.Color('#C5DF73');
    const tmpCol = new THREE.Color();
    for (let i = 0; i < count; i++) {
      tmpCol.copy(cPrimary).lerp(cTip, this.grassSeeds[i].colorMix * 0.7);
      mesh.setColorAt(i, tmpCol);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    return mesh;
  }

  public setTileSize(tileSize: WorldTileSize): void {
    const clean = sanitizeTileSize(tileSize);
    if (clean === this.tileSize) return;
    this.tileSize = clean;

    const gridSize = getGridSizeForTiles(clean);
    const worldSize = getWorldSizeForTiles(clean);

    // Rebuild splat textures
    this.splatTex.dispose();
    this.splatTex2.dispose();
    this.splatTex = this.createSplatTexture(gridSize);
    this.splatTex2 = this.createSplatTexture(gridSize);
    this.terrainUniforms.uSplatMap.value = this.splatTex;
    this.terrainUniforms.uSplatMap2.value = this.splatTex2;
    this.terrainUniforms.uTileScale.value = clean;
    this.terrainUniforms.uGridSize.value = gridSize;

    // Rebuild top terrain geometry
    this.topGeo.dispose();
    this.topGeo = new THREE.PlaneGeometry(worldSize, worldSize, gridSize - 1, gridSize - 1);
    this.topGeo.rotateX(-Math.PI / 2);
    this.topMesh.geometry = this.topGeo;

    // Rebuild cutaway skirt geometry
    this.skirtGeo.dispose();
    this.skirtGeo = this.createSkirtGeometry(gridSize);
    this.skirtMesh.geometry = this.skirtGeo;

    // Rebuild underside cap
    this.bottomCap.geometry.dispose();
    const capGeo = new THREE.PlaneGeometry(worldSize, worldSize);
    capGeo.rotateX(Math.PI / 2);
    this.bottomCap.geometry = capGeo;

    // Rebuild instanced grass across new board bounds
    this.group.remove(this.grassMesh);
    this.grassMesh.geometry.dispose();
    (this.grassMesh.material as THREE.Material).dispose();
    this.grassMesh = this.createGrassInstances(this.biome);
    this.group.add(this.grassMesh);
  }

  public syncFromTerrainData(terrain: TerrainData, dirtyRegion?: DirtyBrushRegion): void {
    const terrainTiles = sanitizeTileSize(terrain.tileSize);
    if (terrainTiles !== this.tileSize) {
      this.setTileSize(terrainTiles);
      dirtyRegion = undefined;
    }

    const gridSize = getGridSizeForTiles(this.tileSize);
    const worldSize = getWorldSizeForTiles(this.tileSize);
    const step = worldSize / (gridSize - 1);
    const pos = this.topGeo.getAttribute('position') as THREE.BufferAttribute;
    const norm = this.topGeo.getAttribute('normal') as THREE.BufferAttribute;
    const splatA = this.splatTex.image.data as Uint8Array;
    const splatB = this.splatTex2.image.data as Uint8Array;

    if (dirtyRegion) {
      const cellPad = Math.ceil(dirtyRegion.radius / step) + 2;
      const cx = Math.round(worldToGridCoord(dirtyRegion.x, this.tileSize));
      const cz = Math.round(worldToGridCoord(dirtyRegion.z, this.tileSize));
      const minGx = Math.max(0, cx - cellPad);
      const maxGx = Math.min(gridSize - 1, cx + cellPad);
      const minGz = Math.max(0, cz - cellPad);
      const maxGz = Math.min(gridSize - 1, cz + cellPad);

      let anyA = this.terrainUniforms.uUseSet0.value > 0.5 ? 1 : 0;
      let anyB = this.terrainUniforms.uUseSet1.value > 0.5 ? 1 : 0;

      for (let gz = minGz; gz <= maxGz; gz++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          const v = gz * gridSize + gx;
          pos.setY(v, terrain.heights[v]);
          const src = v * PAINT_CHANNELS;
          const dst = v * 4;
          for (let c = 0; c < 4; c++) {
            const a = terrain.paint[src + c];
            const b = terrain.paint[src + 4 + c];
            splatA[dst + c] = a;
            splatB[dst + c] = b;
            anyA |= a;
            anyB |= b;
          }
        }
      }

      // Fast local finite-difference normals for only the affected vertices
      const nMinGx = Math.max(0, minGx - 1);
      const nMaxGx = Math.min(gridSize - 1, maxGx + 1);
      const nMinGz = Math.max(0, minGz - 1);
      const nMaxGz = Math.min(gridSize - 1, maxGz + 1);
      for (let gz = nMinGz; gz <= nMaxGz; gz++) {
        const gzU = Math.max(0, gz - 1);
        const gzD = Math.min(gridSize - 1, gz + 1);
        const dz = (gzD - gzU) * step;
        for (let gx = nMinGx; gx <= nMaxGx; gx++) {
          const gxL = Math.max(0, gx - 1);
          const gxR = Math.min(gridSize - 1, gx + 1);
          const dx = (gxR - gxL) * step;
          const dhX = (terrain.heights[gz * gridSize + gxR] - terrain.heights[gz * gridSize + gxL]) / dx;
          const dhZ = (terrain.heights[gzD * gridSize + gx] - terrain.heights[gzU * gridSize + gx]) / dz;
          const nx = -dhX;
          const ny = 1;
          const nz = -dhZ;
          const invLen = 1 / Math.hypot(nx, ny, nz);
          norm.setXYZ(gz * gridSize + gx, nx * invLen, ny * invLen, nz * invLen);
        }
      }

      pos.needsUpdate = true;
      norm.needsUpdate = true;
      this.splatTex.needsUpdate = true;
      this.splatTex2.needsUpdate = true;
      this.terrainUniforms.uUseSet0.value = anyA > 0 || anyB === 0 ? 1 : 0;
      this.terrainUniforms.uUseSet1.value = anyB > 0 ? 1 : 0;
      this.terrainUniforms.uWaterLevel.value = terrain.waterLevel;

      // Only rebuild outer cutaway skirt if the brush touched a board edge
      if (minGx === 0 || maxGx === gridSize - 1 || minGz === 0 || maxGz === gridSize - 1) {
        this.updateSkirtGeometry(terrain.heights);
      }

      this.updateGrassPlacement(terrain, dirtyRegion);
      return;
    }

    for (let i = 0; i < terrain.heights.length; i++) {
      pos.setY(i, terrain.heights[i]);
    }
    pos.needsUpdate = true;
    this.topGeo.computeVertexNormals();
    this.topGeo.computeBoundingSphere();

    // Update both splat DataTextures (8 paint channels -> 2 x RGBA)
    let anyA = 0;
    let anyB = 0;
    const vertexCount = gridSize * gridSize;
    for (let v = 0; v < vertexCount; v++) {
      const src = v * PAINT_CHANNELS;
      const dst = v * 4;
      for (let c = 0; c < 4; c++) {
        const a = terrain.paint[src + c];
        const b = terrain.paint[src + 4 + c];
        splatA[dst + c] = a;
        splatB[dst + c] = b;
        anyA |= a;
        anyB |= b;
      }
    }
    this.splatTex.needsUpdate = true;
    this.splatTex2.needsUpdate = true;
    this.terrainUniforms.uUseSet0.value = anyA > 0 || anyB === 0 ? 1 : 0;
    this.terrainUniforms.uUseSet1.value = anyB > 0 ? 1 : 0;
    this.terrainUniforms.uWaterLevel.value = terrain.waterLevel;

    // Update cutaway skirt
    this.updateSkirtGeometry(terrain.heights);

    // Update instanced grass tufts
    this.updateGrassPlacement(terrain);
  }

  private updateGrassPlacement(terrain: TerrainData, dirtyRegion?: DirtyBrushRegion): void {
    const dummy = this.grassDummy;
    const forestColors = this.grassPalette('forest');
    const winterColors = this.grassPalette('winter');
    const tmpCol = this.grassTmpColor;
    const dirtyR = dirtyRegion ? dirtyRegion.radius + 0.45 : 0;
    const dirtyRSq = dirtyR * dirtyR;

    for (let i = 0; i < this.grassSeeds.length; i++) {
      const s = this.grassSeeds[i];
      if (dirtyRegion) {
        const dx = s.x - dirtyRegion.x;
        const dz = s.z - dirtyRegion.z;
        if (dx * dx + dz * dz > dirtyRSq) continue;
      }
      const h = sampleTerrainHeight(terrain.heights, s.x, s.z, this.tileSize);
      let forestSupport = 0;
      let winterSupport = 0;
      for (let c = 0; c < PAINT_CHANNELS; c++) {
        if (!this.scatterChannels[c]) continue;
        const w = samplePaintChannel(terrain.paint, s.x, s.z, c, this.tileSize);
        if (c < 4) forestSupport += w;
        else winterSupport += w;
      }
      const grassSupport = forestSupport + winterSupport;
      // Tufts take on frosty colours where snow-group paint dominates
      const palette = winterSupport > forestSupport ? winterColors : forestColors;
      tmpCol.copy(palette[0]).lerp(palette[1], s.colorMix * 0.7);
      this.grassMesh.setColorAt(i, tmpCol);

      if (h < terrain.waterLevel + 0.08 || grassSupport < 0.42) {
        dummy.position.set(0, -20, 0);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
      } else {
        dummy.position.set(s.x, h - 0.02, s.z);
        dummy.rotation.set(s.tilt, s.rotY, 0);
        const lush = Math.min(1, (grassSupport - 0.35) / 0.55);
        dummy.scale.set(s.scaleXZ * lush, s.scaleY * lush, s.scaleXZ * lush);
      }
      dummy.updateMatrix();
      this.grassMesh.setMatrixAt(i, dummy.matrix);
    }
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
  }

  private grassPalette(group: 'forest' | 'winter'): [THREE.Color, THREE.Color] {
    if (group === 'forest') return [new THREE.Color('#80B852'), new THREE.Color('#C5DF73')];
    const style = getBiomeForGroup('winter').scatterStyle;
    return [new THREE.Color(style.primaryHex), new THREE.Color(style.tipHex)];
  }

  public update(elapsedTime: number, breeze: number): void {
    this.grassUniforms.uTime.value = elapsedTime;
    this.grassUniforms.uBreeze.value = Math.max(0, Math.min(1, breeze)) * 2.4;
  }

  public setBiome(biome: BiomeDefinition): void {
    if (biome.id === this.biome.id) return;
    this.biome = biome;
    // Paint layer textures are global (all 8 always bound); swap the world-specific bits:
    // slope rock, cutaway skirt, and the grass tuft count / heights.
    this.terrainUniforms.uSlopeTex.value = getPBRTextures(biome.slopeTextureRecipe, this.maxAnisotropy).map;
    this.applySkirtTextures(biome);

    this.group.remove(this.grassMesh);
    this.grassMesh.geometry.dispose();
    (this.grassMesh.material as THREE.Material).dispose();
    this.grassMesh = this.createGrassInstances(biome);
    this.group.add(this.grassMesh);
  }

  public dispose(): void {
    this.topGeo.dispose();
    this.skirtGeo.dispose();
    this.splatTex.dispose();
    this.splatTex2.dispose();
    this.grassMesh.geometry.dispose();
  }
}
