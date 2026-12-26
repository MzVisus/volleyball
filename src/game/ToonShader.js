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
 * Dual-Gender Smooth Anime Skin Shader (`createAnimeSkinMaterial`)
 * - Smooth half-Lambert wrapped skin gradient (ZERO hard low-poly shadow cutoffs or plastic facets!)
 * - Warm Subsurface Scattering (SSS) peach/coral bloodline transition across mid-shadow terminator
 * - Soft luminous Rim Light mimicking gym lights on sweat / smooth fair skin
 * - Full Tangent-Space Normal Map support (Male forearm veins & dorsal tendons + live exertion pop)
 * - Female Satin Mode (`satinMode = 1.0`): luminous fair-pink porcelain smoothness + soft satin sheen
 */
export function createAnimeSkinMaterial(options = {}) {
  const {
    color = 0xf0d2be,
    map = null,
    normalMap = null,
    normalScale = 0.65,
    shadowTint = 0xb57b78,
    sssColor = 0xf27d63,
    sssStrength = 0.34,
    sssWidth = 0.34,
    rimColor = 0xfff3e6,
    rimStrength = 0.36,
    rimThreshold = 0.48,
    rimSoftness = 0.32,
    specStrength = 0.22,
    specThreshold = 0.82,
    satinMode = 0.0,
    highlightBoost = 1.04,
  } = options;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    gradientMap: getGradientMap(3),
    flatShading: false,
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
        float atten = smoothstep( 0.05, 0.45, lightLum );

        // Smooth wrapped Half-Lambert skin lighting — eliminates hard polygon steps & plastic banding!
        float ex = uExertion * ( 1.0 - uSatinMode );
        float wrap = mix( 0.36, 0.52, uSatinMode );
        float wrappedNdl = clamp( ( ndl + wrap ) / ( 1.0 + wrap ), 0.0, 1.0 ) * atten;
        float smoothShade = smoothstep( 0.05, 0.88, wrappedNdl );
        float softHighlight = smoothstep( 0.56, 0.96, wrappedNdl );

        vec3 shadowCol = mix( uShadowTint, uShadowTint * 0.78, ex * 0.65 );
        vec3 midCol = vec3( 0.98 + uSatinMode * 0.02 );
        vec3 highCol = vec3( uHighlightBoost );

        vec3 smoothSkin = mix( shadowCol, midCol, smoothShade );
        smoothSkin = mix( smoothSkin, highCol, softHighlight * 0.65 );

        // Warm Subsurface Scattering (SSS) rosy bloodline across the soft light-shadow transition!
        float sssGauss = exp( -pow( ( wrappedNdl - 0.38 ) / max( 0.14, uSssWidth ), 2.0 ) );
        vec3 sssGlow = uSssColor * sssGauss * uSssStrength * ( 1.0 + ex * 0.42 );

        // Keep light tint neutral-warm (prevents yellow/orange muddy cast on skin!)
        vec3 lightTint = lightLum > 0.001 ? ( directLight.color / lightLum ) : vec3( 1.0 );
        vec3 balancedLight = mix( vec3( 1.0 ), lightTint, 0.24 );
        vec3 baseSkin = material.diffuseColor * ( smoothSkin + sssGlow * 0.36 ) * balancedLight * min( 1.24, max( lightLum * 0.72, 0.72 ) );

        // Soft organic skin specular (smooth satin sheen for Female, soft athletic sweat sheen for Male!)
        vec3 H = normalize( L + V );
        float ndh = max( dot( N, H ), 0.0 );
        float maleSheen = pow( ndh, 22.0 ) * ( uSpecStrength * ( 1.0 + ex * 0.6 ) );
        float femaleSatin = pow( ndh, 12.0 ) * uSpecStrength * 1.15;
        float specOut = mix( maleSheen, femaleSatin, uSatinMode ) * smoothstep( 0.15, 0.75, wrappedNdl );

        // Soft luminous rim light along outer skin curve
        float fresnel = pow( 1.0 - max( dot( N, V ), 0.0 ), 2.4 );
        float rimBand = smoothstep( uRimThreshold - uRimSoftness, uRimThreshold + uRimSoftness, fresnel )
                      * smoothstep( -0.25, 0.35, ndl )
                      * ( uRimStrength * ( 1.0 + ex * 0.3 ) );

        reflectedLight.directDiffuse += baseSkin * RECIPROCAL_PI * 2.45
          + ( uRimColor * rimBand + vec3( 1.0, 0.98, 0.96 ) * specOut ) * 0.44;
        return;
      }

      void _RE_Direct_Toon_Skin_Unused( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
      `
    );
  };

  mat.customProgramCacheKey = () => `anime_skin_smooth_v3_${satinMode > 0.5 ? 'f' : 'm'}`;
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
    uDesaturate: { value: 0.0 },
    uSunsetBoost: { value: 0.0 },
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
    uniform float uDesaturate;
    uniform float uSunsetBoost;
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

      // Optional Warm After-School Golden Sunset Tint (Story 1.1 Wild Court & 1.4 Epilogue!)
      if ( uSunsetBoost > 0.001 ) {
        vec3 sunsetMul = vec3( 1.16, 0.92, 0.68 );
        vec3 sunsetGlow = vec3( 0.12, 0.045, 0.0 );
        col = mix( col, col * sunsetMul + sunsetGlow * smoothstep( 0.12, 0.9, luma ), clamp( uSunsetBoost, 0.0, 1.25 ) );
      }

      // Optional Instant Dramatic Monochrome Freeze-Frame (Story 1.4 Knee Injury Climax!)
      if ( uDesaturate > 0.001 ) {
        float bw = dot( col, vec3( 0.299, 0.587, 0.114 ) );
        bw = clamp( ( bw - 0.46 ) * 1.42 + 0.48, 0.0, 1.0 );
        vec2 centered = vUv - 0.5;
        float vig = 1.0 - smoothstep( 0.28, 0.78, length( centered ) ) * 0.42;
        col = mix( col, vec3( bw * vig ), clamp( uDesaturate, 0.0, 1.0 ) );
      }

      gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), texel.a );
    }
  `,
};
