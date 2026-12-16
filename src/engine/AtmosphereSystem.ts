import * as THREE from 'three';
import type { BiomeAtmosphereStop, BiomeDefinition } from '../biomes/types';
import { sanitizeTileSize, type LightingSettings, type WorldTileSize } from '../store/types';
import { mulberry32 } from './textures/noise';

export interface AtmosphereState {
  sunDirection: THREE.Vector3;
  sunColor: THREE.Color;
  nightFactor: number;
}

/**
 * Manages the storybook sky dome gradient, 24-hour sun/moon directional lighting,
 * warm hemisphere fill light, and floating golden sparkles / night fireflies.
 */
const MAX_SNOW_FLAKES = 1800;
const MAX_SPARKLES = 320;

export class AtmosphereSystem {
  public readonly group = new THREE.Group();
  public readonly sunLight: THREE.DirectionalLight;
  public readonly fillLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;

  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sparklePoints: THREE.Points;
  private sparkleMat: THREE.ShaderMaterial;
  private snowPoints: THREE.Points;
  private snowMat: THREE.ShaderMaterial;
  private biome: BiomeDefinition;
  private tileSize: WorldTileSize;
  private maxSnowCount = MAX_SNOW_FLAKES;
  private maxSparkleCount = MAX_SPARKLES;

  private curSunDir = new THREE.Vector3(0.5, 0.7, 0.5).normalize();
  private curSunColor = new THREE.Color('#FFD599');
  private curNightFactor = 0;
  private lastElapsedTime = 0;
  private snowFallAccum = 0;
  private windDriftAccum = 0;

  constructor(biome: BiomeDefinition, tileSize: WorldTileSize = 1) {
    this.biome = biome;
    this.tileSize = sanitizeTileSize(tileSize);

    // 1. Storybook Sky Dome with soft pastel gradient, sun glow, & twinkling stars
    const skyGeo = new THREE.SphereGeometry(75, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#C6DCE9') },
        uHorizon: { value: new THREE.Color('#FBE6C7') },
        uGround: { value: new THREE.Color('#F2E5D1') },
        uSunDir: { value: this.curSunDir.clone() },
        uSunColor: { value: new THREE.Color('#FFE2A8') },
        uNightFactor: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNightFactor;
        uniform float uTime;
        varying vec3 vDir;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          vec3 d = normalize(vDir);
          float up = clamp(d.y, 0.0, 1.0);
          float down = clamp(-d.y, 0.0, 1.0);

          vec3 sky = mix(uHorizon, uZenith, pow(up, 0.62));
          sky = mix(sky, uGround, smoothstep(0.0, 0.45, down));

          // Soft dreamy sun halo
          float sunDot = max(0.0, dot(d, normalize(uSunDir)));
          float halo = pow(sunDot, 7.0) * 0.28 + pow(sunDot, 42.0) * 0.45;
          sky += uSunColor * halo * (1.0 - uNightFactor * 0.55);

          // Twinkling stars at night
          if (uNightFactor > 0.25 && d.y > 0.02) {
            vec3 cell = floor(d * 110.0);
            float h = hash31(cell);
            if (h > 0.992) {
              float twinkle = 0.55 + 0.45 * sin(uTime * 2.5 + h * 120.0);
              float starAlpha = smoothstep(0.25, 0.85, uNightFactor) * smoothstep(0.02, 0.22, d.y);
              sky += vec3(0.95, 0.96, 1.0) * twinkle * starAlpha * 0.9;
            }
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.group.add(this.skyMesh);

    // 2. Main Sun/Moon Directional Light with tuned shadow frustum for crisp diorama shadows
    this.sunLight = new THREE.DirectionalLight('#FFD599', 2.0);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 38;
    const frustum = 9.5;
    this.sunLight.shadow.camera.left = -frustum;
    this.sunLight.shadow.camera.right = frustum;
    this.sunLight.shadow.camera.top = frustum;
    this.sunLight.shadow.camera.bottom = -frustum;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    // 3. Soft warm opposite-side bounce fill so storybook shadows stay luminous
    this.fillLight = new THREE.DirectionalLight('#B9DCF2', 0.42);
    this.fillLight.position.set(-10, 8, -9);
    this.group.add(this.fillLight);

    // 4. Hemisphere sky/ground bounce
    this.hemiLight = new THREE.HemisphereLight('#FCE8CD', '#8C6B50', 0.9);
    this.group.add(this.hemiLight);

    // 5. Floating golden sunbeams / night firefly motes
    const { points, mat } = this.createSparkleSystem();
    this.sparklePoints = points;
    this.sparkleMat = mat;
    this.group.add(this.sparklePoints);

    // 6. Gentle falling snowflakes for snowy biomes (shares the Sparkles toggle)
    const snow = this.createSnowSystem();
    this.snowPoints = snow.points;
    this.snowMat = snow.mat;
    this.group.add(this.snowPoints);

    this.applyTileSizeScaling();
  }

  private createSnowGeometry(tileSize: WorldTileSize): { geo: THREE.BufferGeometry; count: number } {
    const scale = tileSize === 1 ? 1 : tileSize === 2 ? 2.2 : 3.5;
    const count = Math.round(MAX_SNOW_FLAKES * scale);
    const span = 11.6 * tileSize;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const rng = mulberry32(27182);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * span;
      positions[i * 3 + 1] = rng() * 6.4;
      positions[i * 3 + 2] = (rng() - 0.5) * span;
      phases[i] = rng() * Math.PI * 2;
      speeds[i] = 0.32 + rng() * 0.42;
      sizes[i] = 3.6 + rng() * 5.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return { geo, count };
  }

  private createSnowSystem(): { points: THREE.Points; mat: THREE.ShaderMaterial } {
    const { geo, count } = this.createSnowGeometry(this.tileSize);
    this.maxSnowCount = count;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uFallTime: { value: 0 },
        uWindOffset: { value: 0 },
        uBreeze: { value: 0.4 },
        uNightFactor: { value: 0 },
        uSpan: { value: 11.6 * this.tileSize },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aSize;
        uniform float uTime;
        uniform float uFallTime;
        uniform float uWindOffset;
        uniform float uBreeze;
        uniform float uSpan;
        varying float vAlpha;

        void main() {
          vec3 pos = position;
          float fall = uFallTime * aSpeed;
          pos.y = mod(pos.y - fall, 6.4) - 0.1;
          // Lazy flutter plus smooth sideways wind drift that scales with Breeze slider
          pos.x += sin(uTime * 0.8 + aPhase) * (0.14 + uBreeze * 0.28) + uWindOffset * (0.65 + aSpeed * 0.65);
          pos.z += cos(uTime * 0.65 + aPhase * 1.3) * (0.14 + uBreeze * 0.16) + uWindOffset * 0.22;
          float halfSpan = uSpan * 0.5;
          pos.x = mod(pos.x + halfSpan, uSpan) - halfSpan;
          pos.z = mod(pos.z + halfSpan, uSpan) - halfSpan;
          // Fade in at the top and out near the ground
          vAlpha = smoothstep(-0.1, 0.4, pos.y) * (1.0 - smoothstep(5.6, 6.3, pos.y));
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = aSize * (12.0 / max(4.0, -mvPos.z));
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightFactor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = 1.0 - smoothstep(0.18, 0.5, d);
          vec3 col = mix(vec3(1.0), vec3(0.78, 0.86, 1.0), uNightFactor * 0.6);
          gl_FragColor = vec4(col, soft * vAlpha * 0.9);
        }
      `,
    });
    const points = new THREE.Points(geo, mat);
    points.renderOrder = 4;
    points.frustumCulled = false;
    return { points, mat };
  }

  private createSparkleGeometry(tileSize: WorldTileSize): { geo: THREE.BufferGeometry; count: number } {
    const scale = tileSize === 1 ? 1 : tileSize === 2 ? 2.2 : 3.5;
    const count = Math.round(MAX_SPARKLES * scale);
    const span = 11.4 * tileSize;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);
    const rng = mulberry32(31415);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * span;
      positions[i * 3 + 1] = 0.45 + rng() * 3.8;
      positions[i * 3 + 2] = (rng() - 0.5) * span;
      phases[i] = rng() * Math.PI * 2;
      sizes[i] = 14 + rng() * 20;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return { geo, count };
  }

  private createSparkleSystem(): { points: THREE.Points; mat: THREE.ShaderMaterial } {
    const { geo, count } = this.createSparkleGeometry(this.tileSize);
    this.maxSparkleCount = count;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uWindOffset: { value: 0 },
        uBreeze: { value: 0.4 },
        uNightFactor: { value: 0 },
        uOpacity: { value: 1 },
        uSpan: { value: 11.4 * this.tileSize },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        uniform float uWindOffset;
        uniform float uBreeze;
        uniform float uNightFactor;
        uniform float uSpan;
        varying float vGlow;

        void main() {
          vec3 pos = position;
          pos.x += sin(uTime * 0.55 + aPhase) * (0.36 + uBreeze * 0.34) + uWindOffset * 0.28;
          pos.y += sin(uTime * 0.9 + aPhase * 1.7) * 0.26;
          pos.z += cos(uTime * 0.48 + aPhase * 1.3) * (0.36 + uBreeze * 0.22);
          float halfSpan = uSpan * 0.5;
          pos.x = mod(pos.x + halfSpan, uSpan) - halfSpan;
          pos.z = mod(pos.z + halfSpan, uSpan) - halfSpan;

          float pulse = 0.5 + 0.5 * sin(uTime * (1.8 + uNightFactor * 1.8) + aPhase * 3.0);
          vGlow = mix(0.42, 1.0, uNightFactor) * (0.35 + pulse * 0.65);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPos;
          gl_PointSize = aSize * mix(0.85, 1.35, uNightFactor) * (12.0 / max(4.0, -mvPos.z));
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNightFactor;
        uniform float uOpacity;
        varying float vGlow;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 2.2);
          vec3 dayCol = vec3(1.0, 0.96, 0.82);
          vec3 fireflyCol = vec3(1.0, 0.84, 0.35);
          vec3 col = mix(dayCol, fireflyCol, uNightFactor);
          gl_FragColor = vec4(col, soft * vGlow * uOpacity);
        }
      `,
    });

    const points = new THREE.Points(geo, mat);
    points.renderOrder = 4;
    points.frustumCulled = false;
    return { points, mat };
  }

  private applyTileSizeScaling(): void {
    const ts = this.tileSize;
    this.skyMesh.scale.setScalar(ts === 1 ? 1 : ts === 2 ? 1.6 : 2.3);

    // Keep shadow map at 2048x2048 for smooth iPad FPS; widen frustum moderately & track pan focus
    const frustum = ts === 1 ? 9.5 : ts === 2 ? 16.0 : 22.0;
    this.sunLight.shadow.camera.left = -frustum;
    this.sunLight.shadow.camera.right = frustum;
    this.sunLight.shadow.camera.top = frustum;
    this.sunLight.shadow.camera.bottom = -frustum;
    this.sunLight.shadow.camera.far = ts === 1 ? 38 : ts === 2 ? 58 : 78;
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  public setTileSize(tileSize: WorldTileSize): void {
    const clean = sanitizeTileSize(tileSize);
    if (clean === this.tileSize) return;
    this.tileSize = clean;

    this.applyTileSizeScaling();

    // Rebuild snow & sparkle point clouds for the new board span
    this.snowPoints.geometry.dispose();
    const snow = this.createSnowGeometry(clean);
    this.snowPoints.geometry = snow.geo;
    this.maxSnowCount = snow.count;
    this.snowMat.uniforms.uSpan.value = 11.6 * clean;

    this.sparklePoints.geometry.dispose();
    const sparkle = this.createSparkleGeometry(clean);
    this.sparklePoints.geometry = sparkle.geo;
    this.maxSparkleCount = sparkle.count;
    this.sparkleMat.uniforms.uSpan.value = 11.4 * clean;
  }

  private sampleAtmosphere(hour: number): {
    zenith: THREE.Color;
    horizon: THREE.Color;
    sun: THREE.Color;
    sunIntensity: number;
    ambSky: THREE.Color;
    ambGround: THREE.Color;
    ambIntensity: number;
    nightFactor: number;
  } {
    const h = ((hour % 24) + 24) % 24;
    const stops = this.biome.atmosphereStops;
    let a: BiomeAtmosphereStop = stops[0];
    let b: BiomeAtmosphereStop = stops[stops.length - 1];

    for (let i = 0; i < stops.length - 1; i++) {
      if (h >= stops[i].hour && h <= stops[i + 1].hour) {
        a = stops[i];
        b = stops[i + 1];
        break;
      }
    }

    const span = Math.max(0.001, b.hour - a.hour);
    const t = Math.max(0, Math.min(1, (h - a.hour) / span));

    return {
      zenith: new THREE.Color(a.zenithHex).lerp(new THREE.Color(b.zenithHex), t),
      horizon: new THREE.Color(a.horizonHex).lerp(new THREE.Color(b.horizonHex), t),
      sun: new THREE.Color(a.sunHex).lerp(new THREE.Color(b.sunHex), t),
      sunIntensity: a.sunIntensity + (b.sunIntensity - a.sunIntensity) * t,
      ambSky: new THREE.Color(a.ambientSkyHex).lerp(new THREE.Color(b.ambientSkyHex), t),
      ambGround: new THREE.Color(a.ambientGroundHex).lerp(new THREE.Color(b.ambientGroundHex), t),
      ambIntensity: a.ambientIntensity + (b.ambientIntensity - a.ambientIntensity) * t,
      nightFactor: a.nightFactor + (b.nightFactor - a.nightFactor) * t,
    };
  }

  public applyLighting(
    settings: LightingSettings,
    elapsedTime: number,
    focusCenter?: { x: number; z: number }
  ): AtmosphereState {
    const sample = this.sampleAtmosphere(settings.timeOfDay);
    this.curNightFactor = sample.nightFactor;
    this.curSunColor.copy(sample.sun);

    // Sun/Moon elevation arc
    const azRad = (settings.sunAzimuth * Math.PI) / 180;
    const dayPhase = ((settings.timeOfDay - 6) / 12) * Math.PI; // 0 at 6am, PI/2 at noon, PI at 6pm
    const rawElev = Math.sin(dayPhase);
    // At night, elevate the moon gently from opposite side so shadows stay legible
    const elevAngle =
      rawElev >= 0.08
        ? 0.24 + rawElev * 0.95
        : 0.42 + Math.abs(rawElev) * 0.35;
    const effectiveAz = rawElev >= 0.08 ? azRad : azRad + Math.PI;

    const dist = this.tileSize === 1 ? 16 : this.tileSize === 2 ? 24 : 32;
    const sx = Math.cos(elevAngle) * Math.cos(effectiveAz) * dist;
    const sy = Math.sin(elevAngle) * dist;
    const sz = Math.cos(elevAngle) * Math.sin(effectiveAz) * dist;

    // On larger 2x2 / 3x3 worlds, gently follow the camera focus so shadows stay crisp where she's looking
    const fx = this.tileSize > 1 && focusCenter ? focusCenter.x * 0.75 : 0;
    const fz = this.tileSize > 1 && focusCenter ? focusCenter.z * 0.75 : 0;
    this.sunLight.target.position.set(fx, 0, fz);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.position.set(fx + sx, sy, fz + sz);
    this.sunLight.color.copy(sample.sun);
    this.sunLight.intensity = sample.sunIntensity;

    this.curSunDir.set(sx, sy, sz).normalize();

    this.hemiLight.color.copy(sample.ambSky);
    this.hemiLight.groundColor.copy(sample.ambGround);
    this.hemiLight.intensity = sample.ambIntensity;

    this.fillLight.position.set(fx - sx * 0.6, Math.max(5, sy * 0.5), fz - sz * 0.6);
    this.fillLight.intensity = 0.25 + (1 - sample.nightFactor) * 0.22;

    // Update sky dome
    this.skyMat.uniforms.uZenith.value.copy(sample.zenith);
    this.skyMat.uniforms.uHorizon.value.copy(sample.horizon);
    this.skyMat.uniforms.uGround.value
      .copy(sample.horizon)
      .lerp(new THREE.Color(sample.nightFactor > 0.5 ? '#1D2546' : '#FAF3E6'), 0.45);
    this.skyMat.uniforms.uSunDir.value.copy(this.curSunDir);
    this.skyMat.uniforms.uSunColor.value.copy(sample.sun);
    this.skyMat.uniforms.uNightFactor.value = sample.nightFactor;
    this.skyMat.uniforms.uTime.value = elapsedTime;

    // Update snowfall / fireflies and smooth breeze accumulation
    const dt = Math.max(0, Math.min(0.1, elapsedTime - this.lastElapsedTime));
    this.lastElapsedTime = elapsedTime;
    const particleAmt = Math.max(0, Math.min(1, settings.sparkles));
    const breezeAmt = Math.max(0, Math.min(1, settings.breeze));

    this.snowFallAccum += dt * (0.75 + particleAmt * 1.15);
    this.windDriftAccum += dt * breezeAmt * 2.4;

    const snowy = this.biome.particleStyle === 'snowflakes';
    const snowCount =
      particleAmt <= 0 ? 0 : Math.max(12, Math.round(this.maxSnowCount * Math.pow(particleAmt, 1.35)));
    const sparkleCount =
      particleAmt <= 0 ? 0 : Math.max(8, Math.round(this.maxSparkleCount * Math.pow(particleAmt, 1.25)));

    this.sparklePoints.geometry.setDrawRange(0, sparkleCount);
    this.snowPoints.geometry.setDrawRange(0, snowCount);
    this.sparklePoints.visible = sparkleCount > 0 && !snowy;
    this.snowPoints.visible = snowCount > 0 && snowy;

    this.snowMat.uniforms.uTime.value = elapsedTime;
    this.snowMat.uniforms.uFallTime.value = this.snowFallAccum;
    this.snowMat.uniforms.uWindOffset.value = this.windDriftAccum;
    this.snowMat.uniforms.uBreeze.value = breezeAmt;
    this.snowMat.uniforms.uNightFactor.value = sample.nightFactor;

    this.sparkleMat.uniforms.uTime.value = elapsedTime;
    this.sparkleMat.uniforms.uWindOffset.value = this.windDriftAccum;
    this.sparkleMat.uniforms.uBreeze.value = breezeAmt;
    this.sparkleMat.uniforms.uNightFactor.value = sample.nightFactor;

    return {
      sunDirection: this.curSunDir,
      sunColor: this.curSunColor,
      nightFactor: this.curNightFactor,
    };
  }

  public setBiome(biome: BiomeDefinition): void {
    this.biome = biome;
  }

  public dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.sparklePoints.geometry.dispose();
    this.sparkleMat.dispose();
    this.snowPoints.geometry.dispose();
    this.snowMat.dispose();
  }
}
