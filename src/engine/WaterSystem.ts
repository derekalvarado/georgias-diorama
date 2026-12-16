import * as THREE from 'three';
import type { BiomeDefinition } from '../biomes/types';
import {
  getGridSizeForTiles,
  getWorldHalfForTiles,
  getWorldSizeForTiles,
  sanitizeTileSize,
  type TerrainData,
  type WorldTileSize,
} from '../store/types';
import { gridToWorldCoord, worldToGridCoord } from './terrainMath';
import type { DirtyBrushRegion } from './TerrainSystem';

/**
 * Renders the sparkling translucent turquoise stream surface (with shoreline foam and
 * animated ripples) AND the glass-clear cutaway water walls wherever a stream reaches
 * the edge of the diorama square.
 */
export class WaterSystem {
  public readonly group = new THREE.Group();

  private surfaceMesh: THREE.Mesh;
  private surfaceGeo: THREE.PlaneGeometry;
  private surfaceMat: THREE.ShaderMaterial;
  private depthAttr: THREE.BufferAttribute;

  private edgeWallMesh: THREE.Mesh;
  private edgeWallGeo: THREE.BufferGeometry;
  private edgeWallMat: THREE.ShaderMaterial;
  private tileSize: WorldTileSize;

  constructor(biome: BiomeDefinition, tileSize: WorldTileSize = 1) {
    this.tileSize = sanitizeTileSize(tileSize);
    const gridSize = getGridSizeForTiles(this.tileSize);
    const worldSize = getWorldSizeForTiles(this.tileSize);

    // 1. Top water surface matching terrain grid resolution
    this.surfaceGeo = new THREE.PlaneGeometry(worldSize, worldSize, gridSize - 1, gridSize - 1);
    this.surfaceGeo.rotateX(-Math.PI / 2);

    const depthArray = new Float32Array(gridSize * gridSize);
    this.depthAttr = new THREE.BufferAttribute(depthArray, 1);
    this.surfaceGeo.setAttribute('aDepth', this.depthAttr);

    this.surfaceMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uShallowColor: { value: new THREE.Color(biome.waterStyle.shallowHex) },
        uDeepColor: { value: new THREE.Color(biome.waterStyle.deepHex) },
        uFoamColor: { value: new THREE.Color(biome.waterStyle.foamHex) },
        uOpacity: { value: biome.waterStyle.opacity },
        uRippleSpeed: { value: biome.waterStyle.rippleSpeed },
        uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.4).normalize() },
        uSunColor: { value: new THREE.Color('#FFF2D6') },
        uNightFactor: { value: 0 },
        uFrozen: { value: biome.waterStyle.frozen ? 1 : 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aDepth;
        uniform float uTime;
        uniform float uRippleSpeed;
        uniform float uFrozen;
        varying float vDepth;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          vDepth = aDepth;
          vUv = uv;
          vec3 pos = position;
          float wave = sin(pos.x * 2.4 + uTime * 2.1 * uRippleSpeed) *
                       cos(pos.z * 2.1 - uTime * 1.7 * uRippleSpeed) * 0.016;
          pos.y += wave * smoothstep(0.0, 0.2, aDepth) * (1.0 - uFrozen);
          vec4 worldPos = modelMatrix * vec4(pos, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uFoamColor;
        uniform float uOpacity;
        uniform float uRippleSpeed;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        uniform float uFrozen;

        varying float vDepth;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
            mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          if (vDepth <= 0.004) discard;

          float t = uTime * uRippleSpeed;
          vec2 p = vWorldPos.xz;

          // Flowing painterly stream ripples
          float r1 = vnoise(p * 1.65 + vec2(-t * 0.35, -t * 0.52));
          float r2 = vnoise(p * 3.1 + vec2(t * 0.25, -t * 0.72));
          float ripples = r1 * 0.6 + r2 * 0.4;

          float depthT = smoothstep(0.02, 0.68, vDepth);
          vec3 waterCol = mix(uShallowColor, uDeepColor, depthT);

          // Soft painterly caustics & flowing light bands
          float flowBand = smoothstep(0.58, 0.84, ripples);
          waterCol = mix(waterCol, uFoamColor, flowBand * 0.24);

          // Shoreline creamy foam where stream meets banks
          float shoreDist = vDepth + (ripples - 0.5) * 0.065;
          float foam = 1.0 - smoothstep(0.01, 0.125, shoreDist);
          waterCol = mix(waterCol, uFoamColor, foam * 0.72);

          // Sunlit water sparkle / specular glints
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 approxNormal = normalize(vec3((r1 - 0.5) * 0.35, 1.0, (r2 - 0.5) * 0.35));
          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(0.0, dot(approxNormal, halfVec)), 48.0);
          float sparkle = smoothstep(0.76, 0.94, r2) * 0.35;
          waterCol += uSunColor * (spec * 0.8 + sparkle * (1.0 - uNightFactor * 0.65));

          // Moonlight tint at night
          waterCol *= mix(vec3(1.0), vec3(0.46, 0.58, 0.82), uNightFactor * 0.72);

          float alpha = mix(0.45, uOpacity, smoothstep(0.0, 0.32, vDepth));
          alpha = max(alpha, foam * 0.78);

          if (uFrozen > 0.5) {
            // Still, glossy storybook pond ice: soft posterized blue-white patches,
            // pale frosty swirls (never dark cracks), a snowy rim and bright glints.
            vec2 q = vWorldPos.xz;
            float n1 = vnoise(q * 0.9 + 3.1);
            float n2 = vnoise(q * 2.6 - 7.4);
            float bands = floor((n1 * 0.7 + n2 * 0.3) * 4.0) / 4.0;
            vec3 ice = mix(uDeepColor, uShallowColor, 0.35 + bands * 0.55);
            // Lighter clear-ice windows where it is deepest
            ice = mix(ice, uDeepColor * 0.92, smoothstep(0.35, 0.8, vDepth) * 0.28);
            // Pale frosty swirl streaks
            float swirl = smoothstep(0.82, 0.92, vnoise(vec2(q.x * 1.4 + q.y * 0.6, q.y * 3.2 - q.x * 0.4)));
            ice = mix(ice, vec3(1.0), swirl * 0.45);
            // Wind-blown snow dusting
            float dust = smoothstep(0.62, 0.8, vnoise(q * 1.8 + 11.0)) * 0.55;
            ice = mix(ice, uFoamColor, dust);
            // Snowy shoreline rim
            float rim = 1.0 - smoothstep(0.015, 0.11, vDepth + (n2 - 0.5) * 0.05);
            ice = mix(ice, uFoamColor, rim * 0.85);
            // Glossy sun streak & sparkles
            vec3 iv = normalize(cameraPosition - vWorldPos);
            vec3 ih = normalize(uSunDir + iv);
            float ispec = pow(max(0.0, ih.y), 90.0);
            float glint = step(0.985, hash2(floor(q * 18.0))) * (0.6 + 0.4 * sin(uTime * 2.0 + q.x * 9.0));
            ice += uSunColor * (ispec * 0.9 + glint * 0.35 * (1.0 - uNightFactor * 0.5));
            ice *= mix(vec3(1.0), vec3(0.3, 0.38, 0.62), uNightFactor * 0.85);
            waterCol = ice;
            alpha = max(uOpacity, rim);
          }
          gl_FragColor = vec4(waterCol, alpha);
        }
      `,
    });

    this.surfaceMesh = new THREE.Mesh(this.surfaceGeo, this.surfaceMat);
    this.surfaceMesh.position.y = biome.waterLevel;
    this.surfaceMesh.renderOrder = 2;
    this.group.add(this.surfaceMesh);

    // 2. Translucent cutaway water walls along diorama borders
    this.edgeWallGeo = new THREE.BufferGeometry();
    this.edgeWallMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTopColor: { value: new THREE.Color(biome.waterStyle.shallowHex) },
        uWallColor: { value: new THREE.Color(biome.waterStyle.wallHex) },
        uDeepColor: { value: new THREE.Color(biome.waterStyle.deepHex) },
        uNightFactor: { value: 0 },
        uFrozen: { value: biome.waterStyle.frozen ? 1 : 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uWallColor;
        uniform vec3 uDeepColor;
        uniform float uNightFactor;
        uniform float uFrozen;
        varying vec2 vUv;

        void main() {
          vec3 col = mix(uDeepColor, uWallColor, smoothstep(0.0, 0.75, vUv.y));
          // Frozen: a thick white ice slab on top of cold water
          float slab = uFrozen * smoothstep(0.8, 0.84, vUv.y);
          col = mix(col, vec3(0.93, 0.97, 1.0), slab * 0.9);
          // Glossy glowing meniscus line right at the top water surface
          float meniscus = smoothstep(0.87, 0.99, vUv.y);
          col = mix(col, mix(uTopColor, vec3(1.0), 0.55), meniscus);
          col *= mix(vec3(1.0), vec3(0.48, 0.62, 0.86), uNightFactor * 0.7);
          float alpha = mix(0.76, 0.6, vUv.y) + meniscus * 0.2;
          gl_FragColor = vec4(col, min(0.92, alpha));
        }
      `,
    });

    this.edgeWallMesh = new THREE.Mesh(this.edgeWallGeo, this.edgeWallMat);
    this.edgeWallMesh.renderOrder = 3;
    this.group.add(this.edgeWallMesh);
  }

  public setTileSize(tileSize: WorldTileSize): void {
    const clean = sanitizeTileSize(tileSize);
    if (clean === this.tileSize) return;
    this.tileSize = clean;

    const gridSize = getGridSizeForTiles(clean);
    const worldSize = getWorldSizeForTiles(clean);
    this.surfaceGeo.dispose();
    this.surfaceGeo = new THREE.PlaneGeometry(worldSize, worldSize, gridSize - 1, gridSize - 1);
    this.surfaceGeo.rotateX(-Math.PI / 2);

    const depthArray = new Float32Array(gridSize * gridSize);
    this.depthAttr = new THREE.BufferAttribute(depthArray, 1);
    this.surfaceGeo.setAttribute('aDepth', this.depthAttr);
    this.surfaceMesh.geometry = this.surfaceGeo;
  }

  public syncFromTerrainData(terrain: TerrainData, dirtyRegion?: DirtyBrushRegion): void {
    const terrainTiles = sanitizeTileSize(terrain.tileSize);
    if (terrainTiles !== this.tileSize) {
      this.setTileSize(terrainTiles);
      dirtyRegion = undefined;
    }

    const wl = terrain.waterLevel;
    this.surfaceMesh.position.y = wl;

    const depths = this.depthAttr.array as Float32Array;
    if (dirtyRegion) {
      const gridSize = getGridSizeForTiles(this.tileSize);
      const step = getWorldSizeForTiles(this.tileSize) / (gridSize - 1);
      const cellPad = Math.ceil(dirtyRegion.radius / step) + 2;
      const cx = Math.round(worldToGridCoord(dirtyRegion.x, this.tileSize));
      const cz = Math.round(worldToGridCoord(dirtyRegion.z, this.tileSize));
      const minGx = Math.max(0, cx - cellPad);
      const maxGx = Math.min(gridSize - 1, cx + cellPad);
      const minGz = Math.max(0, cz - cellPad);
      const maxGz = Math.min(gridSize - 1, cz + cellPad);

      for (let gz = minGz; gz <= maxGz; gz++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          const i = gz * gridSize + gx;
          depths[i] = wl - terrain.heights[i];
        }
      }
      this.depthAttr.needsUpdate = true;

      if (minGx === 0 || maxGx === gridSize - 1 || minGz === 0 || maxGz === gridSize - 1) {
        this.rebuildEdgeWalls(terrain.heights, wl);
      }
      return;
    }

    for (let i = 0; i < terrain.heights.length; i++) {
      depths[i] = wl - terrain.heights[i];
    }
    this.depthAttr.needsUpdate = true;

    this.rebuildEdgeWalls(terrain.heights, wl);
  }

  private rebuildEdgeWalls(heights: Float32Array, wl: number): void {
    const gridSize = getGridSizeForTiles(this.tileSize);
    const worldHalf = getWorldHalfForTiles(this.tileSize);
    const positions: number[] = [];
    const uvs: number[] = [];

    const pushWallSide = (
      getPoint: (i: number) => { x: number; z: number; h: number },
      outOffsetX: number,
      outOffsetZ: number
    ) => {
      for (let i = 0; i < gridSize - 1; i++) {
        const p0 = getPoint(i);
        const p1 = getPoint(i + 1);
        if (p0.h >= wl - 0.005 && p1.h >= wl - 0.005) continue;

        const bot0 = Math.min(wl, p0.h);
        const bot1 = Math.min(wl, p1.h);
        const top = wl;
        const u0 = i / (gridSize - 1);
        const u1 = (i + 1) / (gridSize - 1);

        const x0 = p0.x + outOffsetX;
        const z0 = p0.z + outOffsetZ;
        const x1 = p1.x + outOffsetX;
        const z1 = p1.z + outOffsetZ;

        positions.push(
          x0, top, z0,
          x0, bot0, z0,
          x1, top, z1,

          x1, top, z1,
          x0, bot0, z0,
          x1, bot1, z1
        );
        uvs.push(
          u0, 1,
          u0, 0,
          u1, 1,

          u1, 1,
          u0, 0,
          u1, 0
        );
      }
    };

    const eps = 0.004;
    // Front (+Z)
    pushWallSide(
      (i) => ({
        x: gridToWorldCoord(i, this.tileSize),
        z: worldHalf,
        h: heights[(gridSize - 1) * gridSize + i],
      }),
      0,
      eps
    );
    // Right (+X)
    pushWallSide(
      (i) => {
        const gz = gridSize - 1 - i;
        return {
          x: worldHalf,
          z: gridToWorldCoord(gz, this.tileSize),
          h: heights[gz * gridSize + (gridSize - 1)],
        };
      },
      eps,
      0
    );
    // Back (-Z)
    pushWallSide(
      (i) => {
        const gx = gridSize - 1 - i;
        return {
          x: gridToWorldCoord(gx, this.tileSize),
          z: -worldHalf,
          h: heights[gx],
        };
      },
      0,
      -eps
    );
    // Left (-X)
    pushWallSide(
      (i) => ({
        x: -worldHalf,
        z: gridToWorldCoord(i, this.tileSize),
        h: heights[i * gridSize],
      }),
      -eps,
      0
    );

    this.edgeWallGeo.dispose();
    this.edgeWallGeo = new THREE.BufferGeometry();
    this.edgeWallGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.edgeWallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    this.edgeWallMesh.geometry = this.edgeWallGeo;
  }

  public update(
    elapsedTime: number,
    sunDirection: THREE.Vector3,
    sunColor: THREE.Color,
    nightFactor: number
  ): void {
    this.surfaceMat.uniforms.uTime.value = elapsedTime;
    this.surfaceMat.uniforms.uSunDir.value.copy(sunDirection);
    this.surfaceMat.uniforms.uSunColor.value.copy(sunColor);
    this.surfaceMat.uniforms.uNightFactor.value = nightFactor;
    this.edgeWallMat.uniforms.uNightFactor.value = nightFactor;
  }

  public setBiome(biome: BiomeDefinition): void {
    this.surfaceMat.uniforms.uShallowColor.value.set(biome.waterStyle.shallowHex);
    this.surfaceMat.uniforms.uDeepColor.value.set(biome.waterStyle.deepHex);
    this.surfaceMat.uniforms.uFoamColor.value.set(biome.waterStyle.foamHex);
    this.surfaceMat.uniforms.uOpacity.value = biome.waterStyle.opacity;
    this.surfaceMat.uniforms.uRippleSpeed.value = biome.waterStyle.rippleSpeed;
    this.edgeWallMat.uniforms.uTopColor.value.set(biome.waterStyle.shallowHex);
    this.edgeWallMat.uniforms.uWallColor.value.set(biome.waterStyle.wallHex);
    this.edgeWallMat.uniforms.uDeepColor.value.set(biome.waterStyle.deepHex);
    const frozen = biome.waterStyle.frozen ? 1 : 0;
    this.surfaceMat.uniforms.uFrozen.value = frozen;
    this.edgeWallMat.uniforms.uFrozen.value = frozen;
  }

  public dispose(): void {
    this.surfaceGeo.dispose();
    this.surfaceMat.dispose();
    this.edgeWallGeo.dispose();
    this.edgeWallMat.dispose();
  }
}
