import * as THREE from 'three';
import type { BiomeDefinition } from '../biomes/types';
import {
  BASE_BOTTOM_Y,
  DIORAMA_HALF,
  DIORAMA_SIZE,
  GRID_SIZE,
  type TerrainData,
} from '../store/types';
import { getPBRTextures } from './textures/painterlyTextures';
import { mulberry32 } from './textures/noise';
import { gridToWorldCoord, samplePaintChannel, sampleTerrainHeight } from './terrainMath';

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
  private skirtMesh: THREE.Mesh;
  private skirtGeo: THREE.BufferGeometry;
  private bottomCap: THREE.Mesh;
  private grassMesh: THREE.InstancedMesh;
  private grassSeeds: GrassSeed[] = [];
  private grassUniforms = { uTime: { value: 0 }, uBreeze: { value: 1 } };
  private terrainUniforms: {
    uSplatMap: { value: THREE.DataTexture };
    uWaterLevel: { value: number };
    uTex0: { value: THREE.Texture };
    uTex1: { value: THREE.Texture };
    uTex2: { value: THREE.Texture };
    uTex3: { value: THREE.Texture };
    uSlopeTex: { value: THREE.Texture };
    uNorm0: { value: THREE.Texture };
    uNorm2: { value: THREE.Texture };
    uNorm3: { value: THREE.Texture };
  };

  private biome: BiomeDefinition;
  private maxAnisotropy: number;

  constructor(biome: BiomeDefinition, maxAnisotropy: number) {
    this.biome = biome;
    this.maxAnisotropy = maxAnisotropy;

    // 1. Splat DataTexture (65 x 65 RGBA)
    this.splatTex = new THREE.DataTexture(
      new Uint8Array(GRID_SIZE * GRID_SIZE * 4),
      GRID_SIZE,
      GRID_SIZE,
      THREE.RGBAFormat
    );
    this.splatTex.magFilter = THREE.LinearFilter;
    this.splatTex.minFilter = THREE.LinearFilter;
    this.splatTex.flipY = false;
    this.splatTex.needsUpdate = true;

    const tex0 = getPBRTextures(biome.paintLayers[0].textureRecipe, maxAnisotropy);
    const tex1 = getPBRTextures(biome.paintLayers[1].textureRecipe, maxAnisotropy);
    const tex2 = getPBRTextures(biome.paintLayers[2].textureRecipe, maxAnisotropy);
    const tex3 = getPBRTextures(biome.paintLayers[3].textureRecipe, maxAnisotropy);
    const slopeTex = getPBRTextures(biome.slopeTextureRecipe, maxAnisotropy);

    this.terrainUniforms = {
      uSplatMap: { value: this.splatTex },
      uWaterLevel: { value: biome.waterLevel },
      uTex0: { value: tex0.map },
      uTex1: { value: tex1.map },
      uTex2: { value: tex2.map },
      uTex3: { value: tex3.map },
      uSlopeTex: { value: slopeTex.map },
      uNorm0: { value: tex0.normalMap },
      uNorm2: { value: tex2.normalMap },
      uNorm3: { value: tex3.normalMap },
    };

    // 2. Top terrain PlaneGeometry rotated onto XZ
    this.topGeo = new THREE.PlaneGeometry(DIORAMA_SIZE, DIORAMA_SIZE, GRID_SIZE - 1, GRID_SIZE - 1);
    this.topGeo.rotateX(-Math.PI / 2);

    const topMat = this.createTerrainMaterial(tex0.normalMap);
    this.topMesh = new THREE.Mesh(this.topGeo, topMat);
    this.topMesh.name = 'diorama_terrain_top';
    this.topMesh.receiveShadow = true;
    this.topMesh.castShadow = true;
    this.group.add(this.topMesh);

    // 3. 4-sided dynamic cutaway earth skirt
    this.skirtGeo = this.createSkirtGeometry();
    const skirtPBR = getPBRTextures(biome.cutawaySkirtRecipe, maxAnisotropy);
    // ~2.4 world units per tile so the painted strata keep a square aspect on
    // the ~2.3 unit tall walls instead of smearing sideways.
    skirtPBR.map.repeat.set(5, 1);
    skirtPBR.normalMap.repeat.set(5, 1);
    const skirtMat = new THREE.MeshStandardMaterial({
      map: skirtPBR.map,
      normalMap: skirtPBR.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      metalness: 0.0,
    });
    this.skirtMesh = new THREE.Mesh(this.skirtGeo, skirtMat);
    this.skirtMesh.name = 'diorama_earth_skirt';
    this.skirtMesh.castShadow = true;
    this.skirtMesh.receiveShadow = true;
    this.group.add(this.skirtMesh);

    // 4. Solid underside cap so rotating under the island looks finished
    const capGeo = new THREE.PlaneGeometry(DIORAMA_SIZE, DIORAMA_SIZE);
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
          uniform float uWaterLevel;
          uniform sampler2D uTex0;
          uniform sampler2D uTex1;
          uniform sampler2D uTex2;
          uniform sampler2D uTex3;
          uniform sampler2D uSlopeTex;
          varying vec2 vDioramaUv;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;`
        )
        .replace(
          '#include <map_fragment>',
          `
          vec2 tileUv = vDioramaUv * 4.5;
          // PlaneGeometry rotated -90° around X maps gz=0 (-Z) to uv.y=1 and gz=GRID_SIZE-1 (+Z) to uv.y=0,
          // while DataTexture (flipY=false) stores row 0 (gz=0) at v=0. Flip V and align to 65x65 texel centers.
          vec2 splatUv = (vec2(vDioramaUv.x, 1.0 - vDioramaUv.y) * ${GRID_SIZE - 1}.0 + 0.5) / ${GRID_SIZE}.0;
          vec4 splat = texture2D(uSplatMap, splatUv);
          float wSum = max(0.001, splat.r + splat.g + splat.b + splat.a);
          splat /= wSum;

          vec3 c0 = texture2D(uTex0, tileUv).rgb;
          vec3 c1 = texture2D(uTex1, tileUv * 1.15).rgb;
          vec3 c2 = texture2D(uTex2, tileUv * 1.25).rgb;
          vec3 c3 = texture2D(uTex3, tileUv * 1.35).rgb;
          vec3 cSlope = texture2D(uSlopeTex, tileUv * 1.2).rgb;

          vec3 blended = c0 * splat.r + c1 * splat.g + c2 * splat.b + c3 * splat.a;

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

    mat.customProgramCacheKey = () => `diorama_terrain_splat_${this.biome.id}`;
    return mat;
  }

  private createSkirtGeometry(): THREE.BufferGeometry {
    // 4 walls * (GRID_SIZE - 1) quads * 2 triangles * 3 vertices
    const quadsPerSide = GRID_SIZE - 1;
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
      for (let i = 0; i < GRID_SIZE - 1; i++) {
        const p0 = getPoint(i);
        const p1 = getPoint(i + 1);
        const u0 = i / (GRID_SIZE - 1);
        const u1 = (i + 1) / (GRID_SIZE - 1);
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

    // Front (+Z): gx 0 -> GRID_SIZE-1
    pushWall(
      (i) => ({
        x: gridToWorldCoord(i),
        z: DIORAMA_HALF,
        h: heights[(GRID_SIZE - 1) * GRID_SIZE + i],
      }),
      0,
      1
    );
    // Right (+X): gz GRID_SIZE-1 -> 0
    pushWall(
      (i) => {
        const gz = GRID_SIZE - 1 - i;
        return {
          x: DIORAMA_HALF,
          z: gridToWorldCoord(gz),
          h: heights[gz * GRID_SIZE + (GRID_SIZE - 1)],
        };
      },
      1,
      0
    );
    // Back (-Z): gx GRID_SIZE-1 -> 0
    pushWall(
      (i) => {
        const gx = GRID_SIZE - 1 - i;
        return {
          x: gridToWorldCoord(gx),
          z: -DIORAMA_HALF,
          h: heights[gx],
        };
      },
      0,
      -1
    );
    // Left (-X): gz 0 -> GRID_SIZE-1
    pushWall(
      (i) => ({
        x: -DIORAMA_HALF,
        z: gridToWorldCoord(i),
        h: heights[i * GRID_SIZE],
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

    const count = biome.scatterStyle.density;
    const mesh = new THREE.InstancedMesh(tuftGeo, mat, count);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;

    const rng = mulberry32(777);
    this.grassSeeds = [];
    for (let i = 0; i < count; i++) {
      // Slightly higher density near edges for that overhanging storybook rim!
      const isRim = i < 190;
      let x: number;
      let z: number;
      if (isRim) {
        const edge = i % 4;
        const pos = (rng() - 0.5) * (DIORAMA_SIZE - 0.25);
        const inset = DIORAMA_HALF - 0.08 - rng() * 0.3;
        if (edge === 0) { x = pos; z = inset; }
        else if (edge === 1) { x = pos; z = -inset; }
        else if (edge === 2) { x = inset; z = pos; }
        else { x = -inset; z = pos; }
      } else {
        x = (rng() - 0.5) * (DIORAMA_SIZE - 0.35);
        z = (rng() - 0.5) * (DIORAMA_SIZE - 0.35);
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

  public syncFromTerrainData(terrain: TerrainData): void {
    const pos = this.topGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < terrain.heights.length; i++) {
      pos.setY(i, terrain.heights[i]);
    }
    pos.needsUpdate = true;
    this.topGeo.computeVertexNormals();
    this.topGeo.computeBoundingSphere();

    // Update splat DataTexture
    const splatData = this.splatTex.image.data as Uint8Array;
    splatData.set(terrain.paint);
    this.splatTex.needsUpdate = true;
    this.terrainUniforms.uWaterLevel.value = terrain.waterLevel;

    // Update cutaway skirt
    this.updateSkirtGeometry(terrain.heights);

    // Update instanced grass tufts
    this.updateGrassPlacement(terrain);
  }

  private updateGrassPlacement(terrain: TerrainData): void {
    const dummy = new THREE.Object3D();
    const layers = this.biome.paintLayers;
    const scatterLayer0 = layers[0].supportsScatter;
    const scatterLayer1 = layers[1].supportsScatter;

    for (let i = 0; i < this.grassSeeds.length; i++) {
      const s = this.grassSeeds[i];
      const h = sampleTerrainHeight(terrain.heights, s.x, s.z);
      const w0 = scatterLayer0 ? samplePaintChannel(terrain.paint, s.x, s.z, 0) : 0;
      const w1 = scatterLayer1 ? samplePaintChannel(terrain.paint, s.x, s.z, 1) : 0;
      const grassSupport = w0 + w1;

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
  }

  public update(elapsedTime: number, breezeEnabled: boolean): void {
    this.grassUniforms.uTime.value = elapsedTime;
    this.grassUniforms.uBreeze.value = breezeEnabled ? 1.0 : 0.0;
  }

  public setBiome(biome: BiomeDefinition): void {
    if (biome.id === this.biome.id) return;
    this.biome = biome;
    const tex0 = getPBRTextures(biome.paintLayers[0].textureRecipe, this.maxAnisotropy);
    const tex1 = getPBRTextures(biome.paintLayers[1].textureRecipe, this.maxAnisotropy);
    const tex2 = getPBRTextures(biome.paintLayers[2].textureRecipe, this.maxAnisotropy);
    const tex3 = getPBRTextures(biome.paintLayers[3].textureRecipe, this.maxAnisotropy);
    const slopeTex = getPBRTextures(biome.slopeTextureRecipe, this.maxAnisotropy);
    this.terrainUniforms.uTex0.value = tex0.map;
    this.terrainUniforms.uTex1.value = tex1.map;
    this.terrainUniforms.uTex2.value = tex2.map;
    this.terrainUniforms.uTex3.value = tex3.map;
    this.terrainUniforms.uSlopeTex.value = slopeTex.map;
  }

  public dispose(): void {
    this.topGeo.dispose();
    this.skirtGeo.dispose();
    this.splatTex.dispose();
    this.grassMesh.geometry.dispose();
  }
}
