import * as THREE from 'three';
import { A, flatMaterial, loadLeaf, loadModels, surface } from './assets.js';
import { facade } from './surfaces.js';
import { DS } from './road.js';
import { clamp, fbm, lerp, mulberry32, noise2, smooth } from './rng.js';

const CH = 64; // chunk length along world Z
const AHEAD = 13, BEHIND = 2;
const OFF = [0, 2.6, 4.6, 5.8, 6.8, 7.6, 8.4, 9.4, 10.8, 12.6, 15, 18.5, 23, 29, 37, 48, 63, 84, 112, 150, 205, 290];
const COLS = [...OFF.slice(1).reverse().map((v) => -v), ...OFF];

const WET = /* glsl */ `
uniform float uWet;
float gh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float gn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( gh( i ), gh( i + vec2( 1, 0 ) ), f.x ), mix( gh( i + vec2( 0, 1 ) ), gh( i + vec2( 1, 1 ) ), f.x ), f.y ); }
`;

export class World {
  constructor(scene, track, id, look, quality) {
    Object.assign(this, { scene, track, id, look, quality });
    this.group = new THREE.Group(); scene.add(this.group);
    this.chunks = new Map(); this.pools = {}; this.lastPool = 1e9; this.time = 0;
  }

  // Load only what this track shows
  async load() {
    const L = this.look, id = this.id, kinds = {
      coast: ['palm1', 'palm2', 'broad1', 'shrub1', 'house1', 'house2', 'shop', 'billboard'], ghat: ['broad1', 'broad2', 'shrub1', 'house1'],
      desert: ['shrub1', 'shop', 'billboard', 'house2'], city: ['broad1', 'streetlamp', 'billboard'], pass: ['pine1', 'pine2', 'prayerflags', 'house1'],
    }[id];
    const leaf = id === 'pass' ? ['leafPine'] : id === 'coast' ? ['leafBroad', 'leafPalm', 'grassGreen'] : ['leafBroad', id === 'desert' ? 'grassDry' : 'grassGreen'];
    [this.ground, this.rock, this.edge] = await Promise.all([surface(L.ground), surface(L.rock), surface(L.edge)]);
    const [bark, plaster, brick, concrete, wood, clay] = await Promise.all([...['bark', 'plaster', 'brick', 'concrete', 'wood', 'clay'].map(surface), loadModels(kinds), ...leaf.map(loadLeaf)]);
    this._materials({ bark, plaster, brick, concrete, wood, clay }, leaf);
    this._protos(kinds);
    if (L.water) this._water();
    if (L.ridge) this._ridges();
  }

  _std(s, scale, extra = {}) {
    const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.orm, roughness: 1, metalness: 0, ...extra });
    // Blender exports metre-scaled UVs; `scale` is repeats per metre
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv *= ${scale.toFixed(3)};\n#endif\n#ifdef USE_NORMALMAP\nvNormalMapUv *= ${scale.toFixed(3)};\n#endif\n#ifdef USE_ROUGHNESSMAP\nvRoughnessMapUv *= ${scale.toFixed(3)};\n#endif`); };
    m.customProgramCacheKey = () => `ghat-std-${scale}`;
    return m;
  }

  _materials(s, leaves) {
    const L = this.look, night = L.night ? 1 : 0;
    this.uWet = { value: this.track.wet || L.wet || 0 };
    this.flat = flatMaterial({ lamp: L.lamps * 4, paint: 0xd8d8d2 });
    const cardOpts = (n) => ({ map: A.tex[n], alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, metalness: 0 });
    const wind = (m, amt) => {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.uTime; sh.vertexShader = `uniform float uTime;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
          vec3 gw = instanceMatrix[3].xyz; float ga = max( 0., position.y ) * ${amt.toFixed(3)};
          transformed.x += sin( uTime * 1.9 + gw.x * .3 + position.y * .6 ) * ga; transformed.z += cos( uTime * 1.5 + gw.z * .3 + position.x ) * ga;
          #endif`);
        // Two-sided leaves lit as one volume, with light bleeding through from behind
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );');
      };
      m.customProgramCacheKey = () => `ghat-leaf-${amt}`; return m;
    };
    this.uTime = { value: 0 };
    this.mats = {
      flat: this.flat, bark: this._std(s.bark, 0.7), plaster: this._std(this.id === 'coast' ? s.clay : s.plaster, 0.4, { color: 0xf0e6d6 }), brick: this._std(s.brick, 0.45), concrete: this._std(s.concrete, 0.35), wood: this._std(s.wood, 0.8, { color: 0x9c7a58 }),
      tile: this._std(s.clay, 0.9, { color: 0xc05a38 }), tin: new THREE.MeshStandardMaterial({ color: 0x8d8f90, roughness: 0.5, metalness: 0.7 }),
      billboard: new THREE.MeshStandardMaterial({ color: 0x2a2824, roughness: 0.8 }),
      window: new THREE.MeshStandardMaterial({ color: 0x0c1014, roughness: 0.07, metalness: 0.1, emissive: 0xffb469, emissiveIntensity: night ? 1.2 : this.id === 'coast' ? 0.5 : 0 }),
      ...(A.tex.leafBroad && { cardLeaf: wind(new THREE.MeshStandardMaterial({ ...cardOpts('leafBroad'), color: this.id === 'desert' ? 0xb8a878 : 0xdcdccf }), 0.012) }), ...(A.tex.leafPalm && { cardPalm: wind(new THREE.MeshStandardMaterial(cardOpts('leafPalm')), 0.014) }), ...(A.tex.leafPine && { cardPine: wind(new THREE.MeshStandardMaterial({ ...cardOpts('leafPine'), color: 0xe9f2f4 }), 0.005) }),
    };
    const g = leaves.find((n) => n.startsWith('grass')); if (g) this.mats.grass = wind(new THREE.MeshStandardMaterial({ ...cardOpts(g), alphaTest: 0.35, color: 0xb4b4a4 }), 0.09);

    // Road: asphalt, lane paint and gravel shoulder drawn from (d, s), so lines stay razor sharp
    const as = A.asphalt, road = new THREE.MeshStandardMaterial({ map: as.map, normalMap: as.normalMap, roughnessMap: as.roughnessMap, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(0.42, 0.42) });
    road.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uWet: this.uWet, tDirt: { value: (this.id === 'pass' ? this.ground : this.id === 'desert' ? this.ground : A.dirt).map } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRoad; varying vec4 vRoad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vRoad; uniform sampler2D tDirt;\n${WET}\nfloat gPud = 0., gPaint = 0.;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float d = vRoad.x, s = vRoad.y, w = vRoad.z, a = abs( d );
          vec3 macro = texture2D( map, vMapUv * .11 ).rgb; diffuseColor.rgb *= .62 + macro * 1.9;
          float lane = abs( a - w * .5 ); // tyre-polished tracks
          diffuseColor.rgb *= 1. - .2 * smoothstep( .55, .1, abs( lane - .75 ) ) * gn( vec2( d * 3., s * .12 ) );
          diffuseColor.rgb *= 1. - .3 * smoothstep( .45, .0, a - 0. ) * step( .4, gn( vec2( 1., s * .07 ) ) ) * .4;
          float wear = smoothstep( .2, .62, gn( vec2( d * 14., s * 9. ) ) * .55 + gn( vec2( d * 3., s * 1.1 ) ) * .6 );
          float px = fwidth( d ) + .004, ps = fwidth( s ) + .01;
          float edge = smoothstep( .075 + px, .075, abs( a - ( w - .32 ) ) );
          float dash = mix( smoothstep( 0., ps, mod( s, 9. ) ) * smoothstep( 3. + ps, 3., mod( s, 9. ) ), 1., step( .5, vRoad.w ) );
          float mid = smoothstep( .07 + px, .07, a ) * dash;
          gPaint = max( edge, mid ) * wear;
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .62, .61, .57 ), gPaint * .9 );
          float brk = gn( vec2( d * 2.6, s * 1.7 ) ) * .55 + gn( vec2( d * 9., s * 7. ) ) * .25;
          float gravel = smoothstep( -.12, .5, a - w - .1 + brk * .7 - .35 );
          diffuseColor.rgb = mix( diffuseColor.rgb, texture2D( tDirt, vec2( d, s ) * .33 ).rgb * .92, gravel );`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix( roughnessFactor, .95, gravel );
          gPud = smoothstep( .6 - .2 * uWet, .8 - .2 * uWet, gn( vRoad.xy * vec2( .55, .16 ) ) * .7 + gn( vRoad.xy * 1.3 ) * .3 ) * step( .01, uWet ) * ( 1. - gravel );
          diffuseColor.rgb *= mix( 1., .5, uWet ); roughnessFactor = mix( roughnessFactor, roughnessFactor * .42, uWet ); roughnessFactor = mix( roughnessFactor, .09, gPud );`)
        .replace('#include <normal_fragment_maps>', 'vec3 gFlat = normal;\n#include <normal_fragment_maps>\nnormal = normalize( mix( normal, gFlat, max( gPud * .985, max( gPaint * .5, uWet * .55 ) ) ) );');
    };
    this.roadMat = road;

    // Terrain: ground on the flat, rock on slopes (projected from the side), a third surface by weight
    const terr = new THREE.MeshStandardMaterial({ map: this.ground.map, normalMap: this.ground.normalMap, roughness: 0.95, metalness: 0 });
    terr.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uWet: this.uWet, tRock: { value: this.rock.map }, tRockN: { value: this.rock.normalMap }, tEdge: { value: this.edge.map }, uTint: { value: new THREE.Vector3(...L.tint) }, uRockT: { value: new THREE.Vector3(...(L.rockTint || [1, 1, 1])) } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSide; varying vec4 vSide; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = aSide; vWN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vSide; varying vec3 vWN; uniform sampler2D tRock, tRockN, tEdge; uniform vec3 uTint, uRockT;\n${WET}\nfloat gRock = 0.; vec2 gRuv;`)
        .replace('#include <map_fragment>', `
          vec3 n0 = normalize( vWN );
          gRuv = mix( vec2( vSide.x, vSide.y ), vec2( vSide.z, vSide.y ), step( abs( n0.x ), abs( n0.z ) ) * 0. + ( abs( n0.x ) > abs( n0.z ) ? 1. : 0. ) ) * .16;
          vec3 cg = texture2D( map, vMapUv ).rgb * uTint, cm = texture2D( map, vMapUv * .083 ).rgb;
          cg *= .55 + dot( cm, vec3( .9 ) ) * .62;
          vec3 cr = texture2D( tRock, gRuv ).rgb; cr *= .5 + dot( texture2D( tRock, gRuv * .13 ).rgb, vec3( .333 ) ) * 1.7; cr = mix( vec3( dot( cr, vec3( .333 ) ) ), cr, uRockT.x > .99 ? 1. : .35 ) * uRockT;
          float br = dot( cr, vec3( .333 ) );
          gRock = smoothstep( .84, .66, n0.y + ( br - .35 ) * .35 );
          vec3 c = mix( cg, cr, gRock );
          c = mix( c, texture2D( tEdge, vMapUv * 1.3 ).rgb * .95, clamp( vSide.w * 1.4 - br * .4, 0., 1. ) * ( 1. - gRock ) );
          diffuseColor.rgb *= c * mix( 1., .62, uWet );`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( .95, .55, uWet * .8 );')
        .replace('#include <normal_fragment_maps>', `
          vec3 mapN = mix( texture2D( normalMap, vNormalMapUv ).xyz, texture2D( tRockN, gRuv ).xyz, gRock ) * 2. - 1.; mapN.xy *= mix( .8, 1.5, gRock );
          normal = normalize( tbn * mapN );`);
    };
    this.terrMat = terr;
  }

  _protos(kinds) {
    this.protos = {}; this.lods = {};
    const add = (name, list) => (this.protos[name] = list);
    for (const k of [...kinds, 'guardrail', 'chevron', 'pole', 'kmstone']) {
      const m = A.models[k], crown = m.points.crown;
      add(k, Object.values(m.parts).flat().map(({ geo, mat }) => {
        if (mat.startsWith('card') && !geo.userData.puffed) {
          // Point leaf normals away from the crown so foliage shades as one mass
          const p = geo.attributes.position, n = geo.attributes.normal, c = crown || new THREE.Vector3(0, 2, 0);
          for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i) - c.x, (p.getY(i) - c.y) * 1.2 + 0.6, p.getZ(i) - c.z).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
          geo.userData.puffed = true;
        }
        return { geo, mat: this.mats[mat] || this.flat, key: mat };
      }));
      if (/^(broad|pine|palm)/.test(k)) this.lods[k] = this.protos[k].map((p) => ({ ...p, geo: p.key === 'bark' ? farTrunk(p.geo, m.points.crown) : p.key === 'cardLeaf' || p.key === 'cardPine' ? farLeaves(p.geo) : p.geo }));
    }
    if (this.mats.grass) {
      const g = new THREE.BufferGeometry(), P = [], N = [], U = [], I = [];
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI, c = Math.cos(a) * 0.55, s = Math.sin(a) * 0.55, b = P.length / 3; P.push(-c, -0.05, -s, c, -0.05, s, c, 0.75, s, -c, 0.75, -s); for (let q = 0; q < 4; q++) N.push(0, 1, 0); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      add('grass', [{ geo: g, mat: this.mats.grass }]);
    }
    for (let k = 0; k < 3; k++) {
      const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = 0.62 + fbm(v.x * 1.3 + k * 9 + 5, v.y * 1.3 + v.z * 1.9 + 7, 4) * 0.7; v.multiplyScalar(r); v.y *= 0.72; p.setXYZ(i, v.x, v.y, v.z); }
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 2);
      g.deleteAttribute('normal'); const n = g; n.computeVertexNormals(); // faceted at the seams, smooth enough once the scan is on it
      add(`boulder${k}`, [{ geo: smoothNormals(n), mat: this.rockMat ||= new THREE.MeshStandardMaterial({ map: this.rock.map, normalMap: this.rock.normalMap, roughness: this.track.wet ? 0.5 : 0.92, color: this.track.wet ? 0x9a9a9a : 0xffffff }) }]);
    }
    if (this.id === 'city') {
      const mats = [['concrete', 5], ['glass', 6], ['brick', 7]].map(([s, n]) => new THREE.MeshStandardMaterial({ ...facade(s, n), roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 1.5 }));
      const r = mulberry32(99);
      for (let i = 0; i < 8; i++) {
        const w = 14 + r() * 14, h = 18 + r() * 62, d = 13 + r() * 12, g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2 - 3, 0), uv = g.attributes.uv, n = g.attributes.normal, ox = Math.floor(r() * 8) / 8, oy = Math.floor(r() * 8) / 8;
        for (let q = 0; q < uv.count; q++) { if (Math.abs(n.getY(q)) > 0.5) uv.setXY(q, 0.002, 0.002); else uv.setXY(q, ox + (uv.getX(q) * Math.round((Math.abs(n.getX(q)) > 0.5 ? d : w) / 3) * 3) / 24, oy + (uv.getY(q) * h) / 25.6); }
        add(`tower${i}`, [{ geo: g, mat: mats[i % 3] }]);
      }
      this.mats.lampPool = new THREE.MeshBasicMaterial({ color: 0xffb35c, map: A.blob, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      add('pool', [{ geo: new THREE.PlaneGeometry(13, 17).rotateX(-Math.PI / 2), mat: this.mats.lampPool }]);
      add('halo', [{ geo: new THREE.PlaneGeometry(3.2, 3.2).rotateY(Math.PI), mat: new THREE.MeshBasicMaterial({ color: 0xffc47a, map: A.glow, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }) }]);
      const con = this.mats.concrete; add('parapet', [{ geo: new THREE.BoxGeometry(0.28, 1.0, 4.1).translate(0, 0.45, 0), mat: con }, { geo: new THREE.BoxGeometry(0.4, 0.12, 4.1).translate(0, 0.98, 0), mat: con }]);
      add('pier', [{ geo: new THREE.CylinderGeometry(1.1, 1.3, 14, 16).translate(0, -7.4, 0), mat: con }]);
    }
    if (kinds.includes('billboard')) {
      this.boards = A.hoardings.map((t, i) => { const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: this.look.night ? 0.9 : 0 }); add(`board${i}`, [{ geo: new THREE.PlaneGeometry(6.9, 3.1).rotateY(Math.PI).translate(0, 6.6, -0.1), mat: m }]); return m; });
    }
    if (kinds.includes('shop')) A.shops.forEach((t, i) => add(`fascia${i}`, [{ geo: new THREE.PlaneGeometry(7.2, 0.8).translate(0, 3.12, 4.29), mat: new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }) }]));
  }

  // --- Terrain ---------------------------------------------------------------------------------
  _index(z) { // first road sample at or beyond world z (z always increases along the road)
    const a = this.road.z; let lo = 0, hi = a.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < z) lo = m + 1; else hi = m; }
    return lo;
  }
  nearest(x, z, hint) {
    const R = this.road, n = R.x.length; let i = hint, best = 1e18, bi = hint;
    for (const st of [16, 4, 1]) { const c = bi; for (let k = -5; k <= 5; k++) { i = clamp(c + k * st, 0, n - 1); const d = (R.x[i] - x) ** 2 + (R.z[i] - z) ** 2; if (d < best) { best = d; bi = i; } } }
    const h = R.h[bi], dx = x - R.x[bi], dz = z - R.z[bi];
    return { i: bi, d: -dx * Math.cos(h) + dz * Math.sin(h), dist: Math.sqrt(best) };
  }
  uphill(s) { return smooth(0.46, 0.54, noise2(s / 700, this.track.seed + 0.5)) * 2 - 1; } // +1: mountain on the left
  height(x, z, near) {
    const R = this.road, i = near.i, w = R.w[i], ry = R.y[i], e = near.dist - w - 2.3, side = near.d < 0 ? 1 : -1; // +1 = left
    if (e < 0) return ry - 0.16 - (e > -0.8 ? 0.06 : 0);
    const n = fbm(x / 55, z / 55, 4), b = fbm(x / 240 + 40, z / 240, 3);
    if (this.id === 'coast') return side > 0 ? ry - 0.1 + (n - 0.4) * 3 * smooth(1, 14, e) + (b * 55 + e * 0.12) * smooth(18, 190, e) : lerp(ry - 0.15 + (n - 0.5) * smooth(1, 8, e), -5, smooth(3, 62, e)) + (n - 0.5) * 1.4 * smooth(4, 20, e) * (1 - smooth(50, 80, e));
    if (this.id === 'desert') return ry - 0.12 + ((fbm(x / 110, z / 70, 3) - 0.42) * 30 + (n - 0.5) * 4) * smooth(2, 70, e);
    if (this.id === 'city') return lerp(ry - 0.2, this.track.base - 6 + (n - 0.5) * 0.6, smooth(0.3, 1.2, e));
    const up = this.uphill(i * DS) * side, steep = this.id === 'ghat' ? 1.25 : 0.95;
    const rise = (Math.min(e, 14) * steep * 1.25 + clamp(e - 14, 0, 75) * steep * 0.62 + Math.max(0, e - 89) * 0.12) * (0.62 + n * 0.8) + (b - 0.4) * 30 * smooth(20, 120, e);
    const fall = -(Math.min(e, 60) * steep * 0.78 + Math.max(0, e - 60) * 0.32) * (0.55 + n * 0.9) * smooth(0, 5, e);
    let y = ry - 0.1 + lerp(fall, rise, up * 0.5 + 0.5);
    if (this.id === 'pass') y += (1.1 + noise2(i * DS / 9, side + 4) * 1.5) * smooth(0.1, 2.8, e) * (1 - smooth(6, 18, e)) * (up > 0 ? 1 : 0.8);
    return y;
  }

  _chunk(c) {
    const R = this.road, z0 = c * CH, g = new THREE.Group(), rows = 25, nc = COLS.length;
    R.ensure((this._index(z0) + 10) * DS + 420);
    const ox = R.x[this._index(z0 + CH / 2)]; g.position.set(ox, 0, z0);
    const pos = new Float32Array(rows * nc * 3), uv = new Float32Array(rows * nc * 2), side = new Float32Array(rows * nc * 4), idx = [];
    const step = CH / (rows - 1), grid = [];
    // One extra row and column each way, so normals match across chunk borders
    for (let r = -1; r <= rows; r++) {
      const z = z0 + r * step, i0 = this._index(z), cx = R.x[i0], row = [];
      for (let k = 0; k < nc; k++) { const x = cx + COLS[k], near = this.nearest(x, z, i0); row.push([x, this.height(x, z, near), z, near]); }
      grid.push(row);
    }
    const nor = new Float32Array(rows * nc * 3);
    for (let r = 0; r < rows; r++) for (let k = 0; k < nc; k++) {
      const v = r * nc + k, [x, y, z, near] = grid[r + 1][k], a = grid[r][k], b = grid[r + 2][k], l = grid[r + 1][Math.max(0, k - 1)], q = grid[r + 1][Math.min(nc - 1, k + 1)];
      pos.set([x - ox, y, z - z0], v * 3);
      const ux = q[0] - l[0], uy = q[1] - l[1], uz = q[2] - l[2], vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2];
      let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux; const m = Math.hypot(nx, ny, nz) || 1; nor.set([nx / m, ny / m, nz / m], v * 3);
      uv.set([(x % 640) * 0.22, (z % 640) * 0.22], v * 2);
      const e = near.dist - R.w[near.i] - 2.3, ew = this.id === 'coast' ? Math.max(1 - smooth(0, 3.5, e), 1 - smooth(1.2, 4.5, y)) : 1 - smooth(0, 4.5, e);
      side.set([x % 640, y, z % 640, ew], v * 4);
      if (r < rows - 1 && k < nc - 1) idx.push(v, v + nc, v + 1, v + 1, v + nc, v + nc + 1);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aSide', new THREE.BufferAttribute(side, 4)); geo.setIndex(idx);
    const t = new THREE.Mesh(geo, this.terrMat); t.receiveShadow = true; g.add(t);

    // Road ribbon for the same span
    const i0 = this._index(z0), i1 = this._index(z0 + CH), D = [-1, -0.45, 0, 0.5, 1, 1.45, 2], P = [], N = [], U = [], RD = [], I = [];
    for (let i = Math.max(0, i0 - 1); i <= i1; i++) {
      const w = R.w[i], h = R.h[i], cs = [-(w + 2.7), -(w + 1.0), -w, -w * 0.5, 0, w * 0.5, w, w + 1.0, w + 2.7], tight = Math.abs(R.k[i]) > 0.0055 ? 1 : 0;
      cs.forEach((d, q) => { const drop = q === 0 || q === 8 ? 0.13 : q === 1 || q === 7 ? 0.05 : 0; P.push(R.x[i] - Math.cos(h) * d - ox, R.y[i] - drop + (1 - (d / w) ** 2) * 0.03, R.z[i] + Math.sin(h) * d - z0); N.push(-R.g[i] * Math.sin(h), 1, -R.g[i] * Math.cos(h)); U.push(d / 5, (i * DS) / 5); RD.push(d, i * DS % 5040, w, tight); });
    }
    for (let r = 0; r < P.length / 27 - 1; r++) for (let q = 0; q < 8; q++) { const v = r * 9 + q; I.push(v, v + 1, v + 9, v + 1, v + 10, v + 9); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); rg.setAttribute('aRoad', new THREE.Float32BufferAttribute(RD, 4)); rg.setIndex(I);
    const rm = new THREE.Mesh(rg, this.roadMat); rm.receiveShadow = true; g.add(rm);
    this.group.add(g);
    const ch = { g, items: {}, z: z0 }; this._scatter(ch, i0, i1, c); this.chunks.set(c, ch);
  }

  // --- Scenery ---------------------------------------------------------------------------------
  _put(ch, name, x, y, z, ry = 0, s = 1, rx = 0, rz = 0, sy = s) {
    if (!this.protos[name]) return;
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(s, sy, s)); (ch.items[name] ??= []).push(m);
  }
  _beside(ch, name, i, d, ry = 0, s = 1, sink = 0, face = false) {
    const R = this.road, h = R.h[i], x = R.x[i] - Math.cos(h) * d, z = R.z[i] + Math.sin(h) * d, near = this.nearest(x, z, i);
    if (near.dist < R.w[near.i] + 3) return null; // never on the road, even inside a bend
    const y = this.height(x, z, near); this._put(ch, name, x, y - sink, z, (face ? h + (d > 0 ? -Math.PI / 2 : Math.PI / 2) * -1 : 0) + ry, s);
    return { x, y, z, h };
  }
  _scatter(ch, i0, i1, c) {
    const R = this.road, r = mulberry32((c * 7349 + this.track.seed) >>> 0), id = this.id, dens = this.quality.density, n = i1 - i0;
    const pickI = () => i0 + Math.floor(r() * n), sgn = () => (r() < 0.5 ? -1 : 1);
    const scatter = (names, count, dmin, dmax, s0, s1, sink = 0.1, side = null, ok = null) => {
      for (let k = 0; k < count * dens; k++) { const i = pickI(), sd = side ?? sgn(), d = sd * (R.w[i] + dmin + r() ** 1.6 * (dmax - dmin)), h = R.h[i], x = R.x[i] - Math.cos(h) * d, z = R.z[i] + Math.sin(h) * d, near = this.nearest(x, z, i), y = this.height(x, z, near), s = lerp(s0, s1, r()), a = r() * 6.28, name = names[Math.floor(r() * names.length)]; if (near.dist < R.w[near.i] + 2.9 || (ok && !ok(y, i, sd))) continue; this._put(ch, name, x, y - sink * s, z, a, s); }
    };
    const rail = (sd, name = 'guardrail', off = 2.75) => { for (let i = i0; i < i1; i += 2) { const h = (R.h[i] + R.h[Math.min(i + 2, R.h.length - 1)]) / 2, d = sd * (R.w[i] + off), j = Math.min(i + 1, R.x.length - 1); this._put(ch, name, R.x[j] - Math.cos(h) * d, R.y[j] - 0.1, R.z[j] + Math.sin(h) * d, h + (sd > 0 ? Math.PI : 0), 1, 0, 0); } };
    for (const h of R.hazards) if (h.s >= i0 * DS && h.s < i1 * DS) { const p = R.place(h.s, h.d, {}); this._put(ch, 'kmstone', p.x, p.y - 0.08, p.z, p.h, 1); }
    // Chevron boards round the outside of tight bends
    for (let i = i0 + ((8 - (i0 % 8)) % 8); i < i1; i += 8) if (Math.abs(R.k[i]) > 0.006) { const d = Math.sign(R.k[i]) * (R.w[i] + 3.2), h = R.h[i]; this._put(ch, 'chevron', R.x[i] - Math.cos(h) * d, R.y[i] - 0.2, R.z[i] + Math.sin(h) * d, h, 1); }
    const poles = (sd, every, off) => { for (let i = i0 + ((every - (i0 % every)) % every); i < i1; i += every) this._beside(ch, 'pole', i, sd * (R.w[i] + off), R.h[i]); };
    if (id === 'coast') {
      scatter(['palm1', 'palm2'], 15, 5, 46, 0.8, 1.25, 0.2, 1, (y) => y > 1.2); scatter(['palm1', 'palm2', 'broad1'], 12, 6, 90, 0.8, 1.2, 0.2, -1);
      scatter(['shrub1'], 26, 3, 40, 0.8, 1.7, 0.1, null, (y) => y > 2); scatter(['grass'], 240, 2.6, 26, 0.6, 1.2, 0.05, null, (y) => y > 2.5); poles(-1, 22, 5.2);
      if (r() < 0.42) { const i = pickI(); this._beside(ch, r() < 0.5 ? 'house1' : 'house2', i, -(R.w[i] + 13 + r() * 6), 0, 1, 0.2, true); const j = pickI(); if (r() < 0.6 && Math.abs(i - j) > 9) { this._beside(ch, 'shop', j, -(R.w[j] + 10), 0, 1, 0.15, true); this._beside(ch, `fascia${Math.floor(r() * 3)}`, j, -(R.w[j] + 10), 0, 1, 0.15, true); } }
      if (Math.abs(R.k[i0]) > 0.0015) rail(1);
    } else if (id === 'ghat') {
      scatter(['broad1', 'broad2'], 30, 5, 95, 0.8, 1.7, 0.5); scatter(['shrub1'], 46, 3, 34, 0.9, 2.2, 0.2); scatter(['grass'], 330, 2.7, 17, 0.6, 1.3, 0.05); scatter(['boulder0', 'boulder1', 'boulder2'], 9, 3.2, 26, 0.4, 2.1, 0.3); poles(1, 26, 4.2);
      const u = this.uphill(i0 * DS); if (u < 0.6) rail(-1); if (u > -0.6) rail(1);
    } else if (id === 'desert') {
      scatter(['shrub1'], 22, 4, 90, 0.7, 1.9, 0.12); scatter(['grass'], 130, 2.8, 40, 0.5, 1.15, 0.05); scatter(['boulder0', 'boulder1', 'boulder2'], 7, 5, 100, 0.4, 3.4, 0.35); poles(-1, 26, 7);
      if (r() < 0.1) { const i = pickI(); this._beside(ch, 'shop', i, -(R.w[i] + 11), 0, 1, 0.3, true); this._beside(ch, `fascia${Math.floor(r() * 3)}`, i, -(R.w[i] + 11), 0, 1, 0.3, true); }
    } else if (id === 'city') {
      rail(1, 'parapet', 2.7); rail(-1, 'parapet', 2.7);
      for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const i = i0 + Math.floor(((k + r() * 0.6) / 3) * n); this._beside(ch, `tower${Math.floor(r() * 8)}`, i, sd * (R.w[i] + 26 + r() * 10), R.h[i] + (r() - 0.5) * 0.3, 1); this._beside(ch, `tower${Math.floor(r() * 8)}`, i, sd * (R.w[i] + 62 + r() * 70), R.h[i], 1); }
      for (let i = i0 + ((16 - (i0 % 16)) % 16); i < i1; i += 16) {
        const sd = (i / 16) % 2 ? 1 : -1, h = R.h[i], d = sd * (R.w[i] + 2.7), x = R.x[i] - Math.cos(h) * d, z = R.z[i] + Math.sin(h) * d; this._put(ch, 'streetlamp', x, R.y[i], z, h + (sd > 0 ? Math.PI : 0) + Math.PI, 1);
        const q = d - sd * 2.7; this._put(ch, 'pool', R.x[i] - Math.cos(h) * q, R.y[i] + 0.09, R.z[i] + Math.sin(h) * q, h); this._put(ch, 'halo', R.x[i] - Math.cos(h) * q, R.y[i] + 8.9, R.z[i] + Math.sin(h) * q, h);
        if (i % 32 === 0) this._put(ch, 'pier', R.x[i], R.y[i], R.z[i]);
      }
      scatter(['broad1'], 7, 8, 24, 0.7, 1.1, 0.2);
    } else {
      scatter(['pine1', 'pine2'], 44, 6, 150, 0.7, 1.5, 0.3); scatter(['boulder0', 'boulder1', 'boulder2'], 10, 5, 70, 0.5, 3.4, 0.4); poles(-1, 26, 6.5);
      const u = this.uphill(i0 * DS); if (u < 0.6) rail(-1); if (u > -0.6) rail(1);
      if (r() < 0.24) { const i = pickI(); this._put(ch, 'prayerflags', R.x[i], R.y[i] - 0.4, R.z[i], R.h[i], 1.42); } if (r() < 0.1) { const i = pickI(), sd = this.uphill(i * DS) > 0 ? -1 : 1; this._beside(ch, 'house1', i, sd * (R.w[i] + 13), 0, 1, 1, true); }
    }
    if (this.boards && r() < (id === 'city' ? 0.5 : 0.13)) { const i = pickI(), sd = sgn(), off = sd * (R.w[i] + 9); if (id !== 'coast' || sd < 0) { const h = R.h[i], x = R.x[i] - Math.cos(h) * off, z = R.z[i] + Math.sin(h) * off, y = id === 'city' ? R.y[i] - 1 : this.height(x, z, this.nearest(x, z, i)); const k = Math.floor(r() * 5); this._put(ch, 'billboard', x, y, z, h, 1); this._put(ch, `board${k}`, x, y, z, h, 1); } }
  }

  // All instances live in shared pools; only those close to the player cast shadows
  _repool(p) {
    const by = {};
    for (const ch of this.chunks.values()) for (const [k, l] of Object.entries(ch.items)) (by[k] ??= []).push(l);
    for (const name of Object.keys(this.protos)) {
      const lists = by[name] || [], near = [], far = [], cut = name === 'grass' ? 95 : 1e9, soft = name === 'pool' || name === 'halo';
      for (const l of lists) for (const m of l) { const d = Math.hypot(m.elements[12] - p.x, m.elements[14] - p.z); if (d > cut) continue; (d < 62 && !soft && name !== 'grass' ? near : far).push(m); }
      for (const [tag, arr] of [['n', near], ['f', far]]) {
        let P = this.pools[name + tag];
        if (!P || P.cap < arr.length) {
          P?.meshes.forEach((m) => { this.scene.remove(m); m.dispose(); });
          const cap = Math.ceil(arr.length * 1.3) + 8;
          P = this.pools[name + tag] = { cap, meshes: ((tag === 'f' && this.lods[name]) || this.protos[name]).map(({ geo, mat }) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.castShadow = tag === 'n'; m.receiveShadow = !soft; m.frustumCulled = false; if (soft) m.renderOrder = 4; if (tag === 'f') m.layers.set(1); this.scene.add(m); return m; }) };
        }
        // Matrices are stored relative to the pool origin, which keeps GPU coordinates small
        P.meshes.forEach((m, q) => { m.position.set(p.x, 0, p.z); m.count = arr.length; const a = m.instanceMatrix.array; if (q === 0) arr.forEach((mt, i) => { a.set(mt.elements, i * 16); a[i * 16 + 12] -= p.x; a[i * 16 + 14] -= p.z; }); else a.set(P.meshes[0].instanceMatrix.array.subarray(0, arr.length * 16)); m.instanceMatrix.needsUpdate = true; m.visible = arr.length > 0; });
      }
    }
  }

  _water() {
    const n = A.ripples; n.repeat.set(1, 1);
    const m = new THREE.MeshStandardMaterial({ color: 0x1b4550, roughness: 0.1, metalness: 0.15, normalMap: n, normalScale: new THREE.Vector2(0.55, 0.55) });
    m.onBeforeCompile = (sh) => { sh.uniforms.uTime = this.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = ( modelMatrix * vec4( position, 1. ) ).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform float uTime;').replace('#include <normal_fragment_maps>', `
        vec3 w1 = texture2D( normalMap, vW * .045 + vec2( uTime * .012, uTime * .02 ) ).xyz * 2. - 1., w2 = texture2D( normalMap, vW * .13 - vec2( uTime * .03, uTime * .01 ) ).xyz * 2. - 1., w3 = texture2D( normalMap, vW * .011 + uTime * .004 ).xyz * 2. - 1.;
        vec2 wv = ( w1.xy * .8 + w2.xy * .4 + w3.xy ) * .16; normal = normalize( ( viewMatrix * vec4( normalize( vec3( wv.x, 1., wv.y ) ), 0. ) ).xyz );`); };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), m); this.water.position.y = 0.2; this.group.add(this.water);
  }
  _ridges() {
    const { h, col, haze, snow } = this.look.ridge, A0 = 220, B0 = 16, P = [], C3 = [], I = [], fog = this.look.fog, sea = this.look.water;
    for (let i = 0; i <= A0; i++) for (let j = 0; j <= B0; j++) {
      const a = (i / A0) * Math.PI * 2, R = 620 + (j / B0) ** 1.3 * 1700, x = Math.sin(a) * R, z = Math.cos(a) * R; let n = 1 - Math.abs(fbm(x / 420 + 50, z / 420 + 50, 5) * 2 - 1); n = n ** 2.2;
      // Leave the sea side open to the horizon
      const open = sea ? smooth(-0.1, 0.45, Math.sin(a)) : 1, y = -60 + n * h * (0.45 + j / B0) * open * Math.sin(Math.min(1, j / 9) * 1.57); P.push(x, y, z);
      const c = col.clone().multiplyScalar(0.62 + fbm(x / 60, z / 60, 3) * 0.75); if (snow) c.lerp(new THREE.Color(0xe8eef4), smooth(0.12, 0.42, n + fbm(x / 90, z / 90, 3) * 0.35 - 0.12) * 0.94); C3.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < A0; i++) for (let j = 0; j < B0; j++) { const v = i * (B0 + 1) + j; I.push(v, v + 1, v + B0 + 1, v + 1, v + B0 + 2, v + B0 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C3, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, fog: false });
    m.onBeforeCompile = (sh) => { sh.uniforms.uFogC = { value: fog }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFogC;').replace('#include <opaque_fragment>', `outgoingLight = mix( outgoingLight, uFogC, clamp( ${haze.toFixed(2)} + length( vViewPosition ) * .00012, 0., .96 ) );\n#include <opaque_fragment>`); };
    this.ridge = new THREE.Mesh(g, m); this.ridge.frustumCulled = false; this.group.add(this.ridge);
  }

  start(road) { this.road = road; for (const c of [...this.chunks.keys()]) this._drop(c); this.lastPool = 1e9; }
  _drop(c) { const ch = this.chunks.get(c); this.group.remove(ch.g); ch.g.children.forEach((m) => m.geometry.dispose()); this.chunks.delete(c); }
  update(dt, p, all = false) {
    this.uTime.value += dt;
    const c0 = Math.floor(p.z / CH); let made = 0;
    for (const c of [...this.chunks.keys()]) if (c < c0 - BEHIND || c > c0 + AHEAD + 1) this._drop(c);
    for (let c = Math.max(0, c0 - BEHIND); c <= c0 + AHEAD; c++) if (!this.chunks.has(c) && (all || made < 1)) { this._chunk(c); made++; }
    if (made || Math.abs(p.z - this.lastPool) > 24) { this._repool(p); this.lastPool = p.z; }
    if (this.water) this.water.position.set(p.x, 0.2, p.z); if (this.ridge) this.ridge.position.set(p.x, this.track.base > 100 ? p.y - 40 : 0, p.z);
  }
  dispose() { for (const c of [...this.chunks.keys()]) this._drop(c); for (const P of Object.values(this.pools)) P.meshes.forEach((m) => { this.scene.remove(m); m.dispose(); }); this.pools = {}; this.scene.remove(this.group); this.water?.geometry.dispose(); this.ridge?.geometry.dispose(); }
}
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3();
// Distant trees: a plain trunk, and a third of the leaf cards, each larger
function farTrunk(geo, crown) {
  if (geo.index.count < 900) return geo;
  const h = crown.y, g = new THREE.CylinderGeometry(0.13, 0.27, h, 5, 3, true), p = g.attributes.position; g.translate(0, h / 2, 0);
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + crown.x * (p.getY(i) / h) ** 2); // follow a palm's curve
  return g;
}
function farLeaves(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, ix = geo.index.array, p = [], n = [], u = [], c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i + 5 < ix.length; i += 18) { const q = [0, 1, 2, 3, 4, 5].map((k) => ix[i + k]), s = [...new Set(q)]; c.set(0, 0, 0); s.forEach((k) => c.add(v.fromBufferAttribute(P, k))); c.multiplyScalar(1 / s.length); for (const k of q) { v.fromBufferAttribute(P, k).sub(c).multiplyScalar(1.72).add(c); p.push(v.x, v.y, v.z); n.push(N.getX(k), N.getY(k), N.getZ(k)); u.push(U.getX(k), U.getY(k)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g;
}
function smoothNormals(g) {
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, v = map.get(k) || new THREE.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); map.set(k, v); }
  for (let i = 0; i < p.count; i++) { const v = map.get(`${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
