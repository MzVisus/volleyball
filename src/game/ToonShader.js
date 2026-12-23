import * as THREE from 'three';

/**
 * Custom Anime Cel-Shaded (Toon) Shader & Inverted Hull Outline Utilities
 * Inspired by high-contrast sports anime (Haikyuu!!):
 * - Hard-edge 2-to-3-band quantized shadow steps (ZERO smooth Lambert falloff)
 * - Cool indigo shadow tint + warm sunlit highlight pop + hard anime rim light
 * - Configurable Inverted Hull (BackSide normal-extrusion) black ink outline
 * - Anime Contrast / Saturation / Warm-Highlight Post-Processing Color Grade Shader
 */

// Shared 3-band NearestFilter DataTexture (backup gradient map + prevents interpolation)
let _gradTex3 = null;
let _gradTex2 = null;

function getGradientMap(bands = 3) {
  if (bands <= 2) {
    if (!_gradTex2) {
      const data = new Uint8Array([92, 92, 92, 255, 255, 255, 255, 255]);
      _gradTex2 = new THREE.DataTexture(data, 2, 1, THREE.RGBAFormat);
      _gradTex2.minFilter = THREE.NearestFilter;
      _gradTex2.magFilter = THREE.NearestFilter;
      _gradTex2.generateMipmaps = false;
      _gradTex2.needsUpdate = true;
    }
    return _gradTex2;
  }
  if (!_gradTex3) {
    const data = new Uint8Array([
      82, 82, 82, 255,
      178, 178, 178, 255,
      255, 255, 255, 255,
    ]);
    _gradTex3 = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    _gradTex3.minFilter = THREE.NearestFilter;
    _gradTex3.magFilter = THREE.NearestFilter;
    _gradTex3.generateMipmaps = false;
    _gradTex3.needsUpdate = true;
  }
  return _gradTex3;
}

/**
 * Create a custom GLSL Cel-Shaded Toon Material with:
 * - Hard-edge 2 or 3 shadow bands (`step()` cutoffs, no smooth gradient!)
 * - Cool anime shadow tinting + warm afternoon sunlight highlights
 * - Optional crisp hard-edge anime rim highlight & glossy specular pop
 * - Full Three.js directional shadow-map reception & texture map support
 */
export function createCelMaterial(options = {}) {
  const {
    color = 0xffffff,
    map = null,
    bands = 3,
    shadowTint = 0x3b4270,
    highlightBoost = 1.12,
    rimStrength = 0.42,
    rimColor = 0xffe4a8,
    rimThreshold = 0.56,
    specStrength = 0.18,
    specThreshold = 0.92,
    emissive = 0x000000,
    emissiveIntensity = 0.0,
    side = THREE.FrontSide,
    transparent = false,
    opacity = 1.0,
    alphaTest = 0,
  } = options;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: getGradientMap(bands),
    emissive,
    emissiveIntensity,
    side,
    transparent,
    opacity,
    alphaTest,
  });

  const uniforms = {
    uCelBands: { value: bands <= 2 ? 2.0 : 3.0 },
    uShadowTint: { value: new THREE.Color(shadowTint) },
    uHighlightBoost: { value: highlightBoost },
    uRimStrength: { value: rimStrength },
    uRimColor: { value: new THREE.Color(rimColor) },
    uRimThreshold: { value: rimThreshold },
    uSpecStrength: { value: specStrength },
    uSpecThreshold: { value: specThreshold },
  };

  mat.userData.celUniforms = uniforms;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    // Inject custom cel uniforms into fragment shader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_toon_pars_fragment>',
      `
      uniform float uCelBands;
      uniform vec3 uShadowTint;
      uniform float uHighlightBoost;
      uniform float uRimStrength;
      uniform vec3 uRimColor;
      uniform float uRimThreshold;
      uniform float uSpecStrength;
      uniform float uSpecThreshold;

      #include <lights_toon_pars_fragment>
      `
    );

    // Replace smooth/default toon direct lighting with razor-crisp hard-edge 2-to-3 band cel shading + anime rim + specular!
    shader.fragmentShader = shader.fragmentShader.replace(
      'void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {',
      `
      void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
        vec3 N = normalize( geometryNormal );
        vec3 L = normalize( directLight.direction );
        vec3 V = normalize( geometryViewDir );

        float ndl = dot( N, L );
        // Quantize shadow map contribution into hard anime shadow cutoff!
        float lightLum = max( max( directLight.color.r, directLight.color.g ), directLight.color.b );
        float shadowStep = step( 0.25, lightLum );
        float litVal = ndl * shadowStep;

        vec3 celFactor;
        if ( uCelBands < 2.5 ) {
          // 2-step hard cel shading (crisp shadow vs bright sunlit zone)
          float b1 = step( 0.08, litVal );
          celFactor = mix( uShadowTint * 0.82, vec3( uHighlightBoost ), b1 );
        } else {
          // 3-step hard cel shading (deep cool anime shadow | saturated midtone | sunlit highlight band)
          float bShadow = step( -0.04, litVal );
          float bHigh = step( 0.52, litVal );
          vec3 midColor = vec3( 0.96 );
          vec3 highColor = vec3( uHighlightBoost );
          celFactor = mix( uShadowTint * 0.78, midColor, bShadow );
          celFactor = mix( celFactor, highColor, bHigh );
        }

        vec3 lightTint = lightLum > 0.001 ? ( directLight.color / lightLum ) : vec3( 1.0 );
        vec3 baseCel = material.diffuseColor * celFactor * mix( vec3( 1.0 ), lightTint, 0.55 ) * min( 1.45, max( lightLum, 0.55 ) );

        // Hard-edge Anime Specular Pop (sunlit sheen on volleyball leather / polished gym floor)
        vec3 H = normalize( L + V );
        float specBand = step( uSpecThreshold, max( dot( N, H ), 0.0 ) ) * step( 0.2, litVal ) * uSpecStrength;

        // Hard-edge Anime Sunlit Rim Light along silhouette edges!
        float fresnel = pow( 1.0 - max( dot( N, V ), 0.0 ), 2.4 );
        float rimBand = step( uRimThreshold, fresnel ) * step( -0.25, ndl ) * uRimStrength;

        reflectedLight.directDiffuse += baseCel * RECIPROCAL_PI * 2.55 + ( uRimColor * rimBand + lightTint * specBand ) * 0.65;
        return;
      }

      void _RE_Direct_Toon_Unused( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
      `
    );
  };

  mat.customProgramCacheKey = () => `cel_toon_v1_${bands}`;
  return mat;
}

/**
 * Dual-Gender Anime Skin Toon Shader (`createAnimeSkinMaterial`)
 * Eliminates stiff plastic/wood shading with:
 * - Warm Subsurface Scattering (SSS) terminator band (warm orange-coral / rose-pink bloodline glow!)
 * - Soft luminous Rim Light mimicking stadium lights on sweat or porcelain skin
 * - Full Tangent-Space Normal Map support (for Male procedural forearm/hand veins & tendons!)
 * - Dynamic `uExertion` uniform (0..1): intensifies Male vein/muscle contrast & sweat sheen on Jump / Charge / Perfect Spike!
 * - Female Satin Mode (`uSatinMode = 1.0`): smooth soft-shadow falloff + silky satin sheen with ZERO harsh blocky muscle shadows!
 */
export function createAnimeSkinMaterial(options = {}) {
  const {
    color = 0xf7c9a2,
    map = null,
    normalMap = null,
    normalScale = 0.85,
    shadowTint = 0x9b5a68,
    sssColor = 0xf06d48,
    sssStrength = 0.42,
    sssWidth = 0.24,
    rimColor = 0xffe8c4,
    rimStrength = 0.48,
    rimThreshold = 0.42,
    rimSoftness = 0.22,
    specStrength = 0.22,
    specThreshold = 0.84,
    satinMode = 0.0, // 0.0 = Male sculpted athletic cel + sweat sheen, 1.0 = Female silky porcelain satin
    highlightBoost = 1.09,
  } = options;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    gradientMap: getGradientMap(3),
  });

  const uniforms = {
    uShadowTint: { value: new THREE.Color(shadowTint) },
    uSssColor: { value: new THREE.Color(sssColor) },
    uSssStrength: { value: sssStrength },
    uSssWidth: { value: sssWidth },
    uRimColor: { value: new THREE.Color(rimColor) },
    uRimStrength: { value: rimStrength },
    uRimThreshold: { value: rimThreshold },
    uRimSoftness: { value: rimSoftness },
    uSpecStrength: { value: specStrength },
    uSpecThreshold: { value: specThreshold },
    uSatinMode: { value: satinMode },
    uHighlightBoost: { value: highlightBoost },
    uExertion: { value: 0.0 },
  };

  mat.userData.skinUniforms = uniforms;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_toon_pars_fragment>',
      `
      uniform vec3 uShadowTint;
      uniform vec3 uSssColor;
      uniform float uSssStrength;
      uniform float uSssWidth;
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform float uRimThreshold;
      uniform float uRimSoftness;
      uniform float uSpecStrength;
      uniform float uSpecThreshold;
      uniform float uSatinMode;
      uniform float uHighlightBoost;
      uniform float uExertion;

      #include <lights_toon_pars_fragment>
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      'void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {',
      `
      void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
        vec3 N = normalize( geometryNormal );
        vec3 L = normalize( directLight.direction );
        vec3 V = normalize( geometryViewDir );

        float ndl = dot( N, L );
        float lightLum = max( max( directLight.color.r, directLight.color.g ), directLight.color.b );
        float litVal = ndl * smoothstep( 0.12, 0.38, lightLum );

        // Exertion deepens shadow contrast slightly for athletic Male arms on jump/charge/Perfect Spike!
        float ex = uExertion * ( 1.0 - uSatinMode );
        float shadowSoft = mix( 0.09, 0.24, uSatinMode );
        float shadowMask = smoothstep( -0.10 - shadowSoft * 0.5, 0.06 + shadowSoft, litVal );
        float highMask = smoothstep( 0.44 - uSatinMode * 0.14, 0.58 + uSatinMode * 0.12, litVal );

        vec3 shadowCol = mix( uShadowTint, uShadowTint * 0.72, ex * 0.75 );
        vec3 midCol = vec3( 0.97 + uSatinMode * 0.03 );
        vec3 highCol = vec3( uHighlightBoost );

        vec3 celSkin = mix( shadowCol, midCol, shadowMask );
        celSkin = mix( celSkin, highCol, highMask );

        // Warm Subsurface Scattering (SSS) bloodline right along the light-shadow terminator!
        float sssGauss = exp( -pow( ( litVal - 0.03 ) / max( 0.08, uSssWidth ), 2.0 ) );
        float sssBoost = uSssStrength * ( 1.0 + ex * 0.48 );
        vec3 sssGlow = uSssColor * sssGauss * sssBoost;

        vec3 lightTint = lightLum > 0.001 ? ( directLight.color / lightLum ) : vec3( 1.0 );
        vec3 baseSkin = material.diffuseColor * ( celSkin + sssGlow * 0.55 ) * mix( vec3( 1.0 ), lightTint, 0.45 ) * min( 1.38, max( lightLum, 0.62 ) );

        // Dual-mode Specular: Female velvety Satin Sheen vs Male athletic Sweat Micro-Glint!
        vec3 H = normalize( L + V );
        float ndh = max( dot( N, H ), 0.0 );
        float maleSpec = smoothstep( uSpecThreshold - 0.04, uSpecThreshold + 0.03, ndh ) * ( uSpecStrength * ( 1.0 + ex * 0.65 ) );
        float femaleSatin = pow( ndh, 14.0 ) * uSpecStrength * 1.15;
        float specOut = mix( maleSpec, femaleSatin, uSatinMode ) * smoothstep( -0.05, 0.25, litVal );

        // Soft Anime Rim Light along skin contours (stadium lights catching sweat / smooth skin edge!)
        float fresnel = pow( 1.0 - max( dot( N, V ), 0.0 ), mix( 2.3, 1.9, uSatinMode ) );
        float rimBand = smoothstep( uRimThreshold - uRimSoftness, uRimThreshold + uRimSoftness, fresnel )
                      * smoothstep( -0.35, 0.15, ndl )
                      * ( uRimStrength * ( 1.0 + ex * 0.35 ) );

        reflectedLight.directDiffuse += baseSkin * RECIPROCAL_PI * 2.52
          + ( uRimColor * rimBand + mix( lightTint, vec3( 1.0, 0.96, 0.94 ), uSatinMode ) * specOut ) * 0.58;
        return;
      }

      void _RE_Direct_Toon_Skin_Unused( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
      `
    );
  };

  mat.customProgramCacheKey = () => `anime_skin_toon_v2_${satinMode > 0.5 ? 'f' : 'm'}`;
  return mat;
}

/**
 * Custom GLSL Inverted Hull Outline Material (BackSide normal extrusion)
 * Supports adjustable ink color & thickness with subtle distance compensation so outlines stay readable!
 */
export function createOutlineMaterial(options = {}) {
  const {
    color = 0x0b0f19,
    thickness = 0.018,
    distanceScale = 0.0022,
  } = options;

  return new THREE.ShaderMaterial({
    uniforms: {
      uOutlineColor: { value: new THREE.Color(color) },
      uOutlineThickness: { value: thickness },
      uDistanceScale: { value: distanceScale },
    },
    vertexShader: /* glsl */ `
      uniform float uOutlineThickness;
      uniform float uDistanceScale;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4( position, 1.0 );
        float dist = length( mvPos.xyz );
        // Smooth distance-compensated thickness so characters across the net keep crisp ink lines
        float t = uOutlineThickness + clamp( dist * uDistanceScale, 0.0, uOutlineThickness * 1.4 );
        vec3 extruded = position + normalize( normal ) * t;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( extruded, 1.0 );
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uOutlineColor;
      void main() {
        gl_FragColor = vec4( uOutlineColor, 1.0 );
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
    transparent: false,
  });
}

/**
 * Attach a configurable Inverted Hull Black Outline as a child mesh (inherits all transforms & animations!)
 */
export function addInvertedHullOutline(mesh, options = {}) {
  if (!mesh || !mesh.geometry) return null;
  const outlineMat = createOutlineMaterial(options);
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.name = '__cel_outline';
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.renderOrder = -1;
  mesh.add(outline);
  return outline;
}

/**
 * Anime Post-Processing Color Grading ShaderPass:
 * Boosts color contrast, vivid saturation, and warm afternoon gymnasium sunlight glow!
 */
export const AnimeColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.13 },
    uSaturation: { value: 1.24 },
    uWarmth: { value: 0.045 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uWarmth;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D( tDiffuse, vUv );
      vec3 col = texel.rgb;

      // Boost saturation cleanly
      float luma = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
      col = mix( vec3( luma ), col, uSaturation );

      // High-contrast anime punch around mid-gray
      col = ( col - 0.5 ) * uContrast + 0.5;

      // Subtle warm sunlight highlights + cool indigo deep shadows (Haikyuu!! gym mood)
      vec3 warmHigh = vec3( 1.0 + uWarmth, 1.0 + uWarmth * 0.35, 1.0 - uWarmth * 0.5 );
      vec3 coolLow = vec3( 1.0 - uWarmth * 0.35, 1.0, 1.0 + uWarmth * 0.6 );
      col *= mix( coolLow, warmHigh, smoothstep( 0.15, 0.85, luma ) );

      gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), texel.a );
    }
  `,
};
