import { SkinAnimationType } from '@/composables/userSkinAnimation'
import { IS_ANDROID } from '@/composables/platformTarget'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three'

export interface SceneHost {
  add: (...objects: any[]) => any
  remove: (...objects: any[]) => any
}

interface ParticleSeed {
  angle: number
  radius: number
  y: number
  speed: number
  ySpeed: number
  phase: number
  radialAmp: number
}

interface OrbitEntry {
  object: Group | Mesh
  baseAngle: number
  radius: number
  yOffset: number
  speed: number
  bobPhase: number
  innerSpin?: Mesh
  outerFrame?: LineSegments
  midFrame?: LineSegments
}

interface Stance3DConfig {
  colors: number[]
  size: number
  opacity: number
  count: number
  radiusRange: [number, number]
  yRange: [number, number]
  angularSpeed: number
  verticalSpeed: number
}

const STANCE_3D_CONFIG: Record<SkinAnimationType, Stance3DConfig> = {
  jett: {
    colors: [0xe0f2fe, 0x38bdf8, 0x7dd3fc, 0xffffff],
    size: 1.45,
    opacity: 0.78,
    count: 42,
    radiusRange: [11, 22],
    yRange: [-18, 16],
    angularSpeed: 1.55,
    verticalSpeed: 5.5,
  },
  gojo: {
    colors: [0xfef08a, 0xfacc15, 0xffffff, 0xfde047],
    size: 1.55,
    opacity: 0.82,
    count: 38,
    radiusRange: [12, 24],
    yRange: [-18, 18],
    angularSpeed: 0.75,
    verticalSpeed: 2.2,
  },
  slayer: {
    colors: [0xff5500, 0xff9900, 0xffe066, 0xff2200],
    size: 1.6,
    opacity: 0.88,
    count: 48,
    radiusRange: [10, 21],
    yRange: [-18, 16],
    angularSpeed: 1.35,
    verticalSpeed: 6.4,
  },
  frost: {
    colors: [0xbae6fd, 0x38bdf8, 0xe0f2fe, 0xffffff, 0x67e8f9, 0x818cf8],
    size: 1.7,
    opacity: 0.92,
    count: 92,
    radiusRange: [9, 25],
    yRange: [-18, 19],
    angularSpeed: 0.9,
    verticalSpeed: -2.2,
  },
  ender: {
    colors: [0xc084fc, 0xe879f9, 0xa855f7, 0x818cf8, 0x67e8f9, 0xf5d0fe],
    size: 1.7,
    opacity: 0.92,
    count: 88,
    radiusRange: [9, 25],
    yRange: [-18, 19],
    angularSpeed: 1.05,
    verticalSpeed: 2.6,
  },
}

const ENDER_PORTAL_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const ENDER_PORTAL_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBoost;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.34);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float swirl = angle + (1.0 - r) * 3.4 - uTime * 0.55;

    float n1 = noise(vec2(cos(swirl) * 2.6 + r * 3.2, sin(swirl) * 2.6 - uTime * 0.45));
    float n2 = noise(vec2(p.x * 5.0 + uTime * 0.25, p.y * 5.0 - uTime * 0.3));

    // Swirling cosmic rift arms + glowing event horizon ring
    float arms = pow(max(0.0, sin(swirl * 3.0 + n1 * 3.2) * 0.5 + 0.5), 2.2);
    float horizon = smoothstep(0.56, 0.42, r) * smoothstep(0.18, 0.40, r);
    float coreGlow = smoothstep(0.45, 0.0, r);
    float outerFade = smoothstep(1.0, 0.36, r);

    // Twinkling End-Portal stars inside the rift
    float starSample = noise(p * 18.0 + vec2(uTime * 0.18, -uTime * 0.22));
    float stars = pow(smoothstep(0.84, 0.99, starSample), 3.0) * outerFade;

    vec3 deepVoid = vec3(0.24, 0.04, 0.46);
    vec3 magentaRift = vec3(0.86, 0.36, 0.98);
    vec3 cyanArcane = vec3(0.32, 0.85, 0.98);

    vec3 col = deepVoid * (0.55 + n1 * 0.65);
    col += magentaRift * (arms * 0.72 + horizon * 0.65);
    col += cyanArcane * (n2 * horizon * 0.55 + stars * 0.9);
    col += vec3(0.95, 0.80, 1.0) * (coreGlow * 0.28 + stars * 0.85);

    float alpha = outerFade * (0.28 + arms * 0.32 + horizon * 0.38 + stars * 0.55) * uBoost;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
  }
`

const FROST_VORTEX_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBoost;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.34);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float swirl = angle - (1.0 - r) * 2.8 + uTime * 0.42;

    // Six-fold snowflake symmetry modulation
    float hexRays = pow(max(0.0, cos(angle * 6.0 - uTime * 0.35)), 4.0) * smoothstep(0.92, 0.18, r);
    float n1 = noise(vec2(cos(swirl) * 2.4 + r * 3.0, sin(swirl) * 2.4 + uTime * 0.35));
    float ribbon = pow(max(0.0, sin(swirl * 3.0 + n1 * 2.8) * 0.5 + 0.5), 2.0);
    float ring = smoothstep(0.62, 0.44, r) * smoothstep(0.20, 0.42, r);
    float core = smoothstep(0.42, 0.0, r);
    float outerFade = smoothstep(1.0, 0.34, r);

    float glintSample = noise(p * 20.0 + vec2(-uTime * 0.14, uTime * 0.18));
    float glints = pow(smoothstep(0.84, 0.99, glintSample), 3.0) * outerFade;

    vec3 arcticDeep = vec3(0.04, 0.24, 0.48);
    vec3 glacialCyan = vec3(0.22, 0.78, 0.98);
    vec3 frostWhite = vec3(0.88, 0.97, 1.0);

    vec3 col = arcticDeep * (0.48 + n1 * 0.55);
    col += glacialCyan * (ribbon * 0.68 + ring * 0.62 + hexRays * 0.42);
    col += frostWhite * (core * 0.34 + hexRays * 0.28 + glints * 0.95);

    float alpha = outerFade * (0.24 + ribbon * 0.28 + ring * 0.34 + hexRays * 0.26 + glints * 0.55) * uBoost;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
  }
`

let glowTexCache: CanvasTexture | null = null
let enderOrbTexCache: CanvasTexture | null = null

function getGlowSpriteTexture(): CanvasTexture {
  if (glowTexCache) return glowTexCache
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30)
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.8)')
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.22)')
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  glowTexCache = new CanvasTexture(canvas)
  return glowTexCache
}

function getEnderOrbTexture(): CanvasTexture {
  if (enderOrbTexCache) return enderOrbTexCache
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const bg = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
  bg.addColorStop(0, '#a5f3fc')
  bg.addColorStop(0.24, '#2dd4bf')
  bg.addColorStop(0.48, '#7e22ce')
  bg.addColorStop(0.8, '#3b0764')
  bg.addColorStop(1, '#090214')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 128, 128)

  // Glowing vertical Eye of Ender slit
  ctx.save()
  ctx.translate(64, 64)
  const pupilGrad = ctx.createLinearGradient(0, -34, 0, 34)
  pupilGrad.addColorStop(0, 'rgba(103, 232, 249, 0.9)')
  pupilGrad.addColorStop(0.5, '#050814')
  pupilGrad.addColorStop(1, 'rgba(232, 121, 249, 0.9)')
  ctx.beginPath()
  ctx.ellipse(0, 0, 10, 34, 0, 0, Math.PI * 2)
  ctx.fillStyle = pupilGrad
  ctx.shadowColor = '#67e8f9'
  ctx.shadowBlur = 14
  ctx.fill()
  ctx.restore()

  enderOrbTexCache = new CanvasTexture(canvas)
  return enderOrbTexCache
}

/**
 * Builds an authentic glowing 3D Eye of Ender / Void Singularity artifact
 * that floats gracefully above the player's channeling palm in Ender Void stance.
 */
export function buildEnderVoidOrb(): {
  orbGroup: Group
  core: Mesh
  innerRing: Mesh
  outerRing: Mesh
  shards: Mesh[]
} {
  const orbGroup = new Group()
  orbGroup.name = 'enderVoidOrb'

  const coreGeo = new SphereGeometry(1.45, 24, 24)
  const coreMat = new MeshStandardMaterial({
    map: getEnderOrbTexture(),
    emissive: 0x9333ea,
    emissiveIntensity: 1.4,
    metalness: 0.25,
    roughness: 0.12,
  })
  const core = new Mesh(coreGeo, coreMat)
  orbGroup.add(core)

  const haloGeo = new SphereGeometry(2.05, 20, 20)
  const haloMat = new MeshBasicMaterial({
    color: 0xc084fc,
    transparent: true,
    opacity: 0.24,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  orbGroup.add(new Mesh(haloGeo, haloMat))

  const innerRingGeo = new TorusGeometry(2.45, 0.08, 10, 48)
  const innerRingMat = new MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.82,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const innerRing = new Mesh(innerRingGeo, innerRingMat)
  innerRing.rotation.x = Math.PI * 0.35
  orbGroup.add(innerRing)

  const outerRingGeo = new TorusGeometry(3.15, 0.07, 10, 48)
  const outerRingMat = new MeshBasicMaterial({
    color: 0xe879f9,
    transparent: true,
    opacity: 0.72,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const outerRing = new Mesh(outerRingGeo, outerRingMat)
  outerRing.rotation.x = -Math.PI * 0.3
  outerRing.rotation.y = 0.5
  orbGroup.add(outerRing)

  const shardGeo = new OctahedronGeometry(0.36, 0)
  const shardMat = new MeshStandardMaterial({
    color: 0xf5d0fe,
    emissive: 0xa855f7,
    emissiveIntensity: 1.5,
    roughness: 0.1,
  })
  const shards: Mesh[] = []
  for (let i = 0; i < 4; i++) {
    const s = new Mesh(shardGeo, shardMat)
    orbGroup.add(s)
    shards.push(s)
  }

  orbGroup.traverse((obj: any) => {
    if (obj.isMesh) obj.frustumCulled = false
  })

  return { orbGroup, core, innerRing, outerRing, shards }
}

/**
 * Builds a delicate floating 3D Royal Frost Crown (halo band + 5 crystalline icicle spires)
 * hovering gracefully above the Frost Sovereign's head.
 */
export function buildFrostRoyalCrown(): {
  crownGroup: Group
  spires: Mesh[]
} {
  const crownGroup = new Group()
  crownGroup.name = 'frostRoyalCrown'

  const bandGeo = new TorusGeometry(4.95, 0.16, 10, 48)
  const bandMat = new MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    metalness: 0.4,
    roughness: 0.12,
    transparent: true,
    opacity: 0.94,
  })
  const band = new Mesh(bandGeo, bandMat)
  band.rotation.x = Math.PI * 0.5
  crownGroup.add(band)

  const rimGeo = new TorusGeometry(5.55, 0.07, 8, 48)
  const rimMat = new MeshBasicMaterial({
    color: 0xbaf2ff,
    transparent: true,
    opacity: 0.68,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const rim = new Mesh(rimGeo, rimMat)
  rim.rotation.x = Math.PI * 0.5
  rim.position.y = 0.25
  crownGroup.add(rim)

  const spireGeo = new OctahedronGeometry(0.76, 0)
  const spireEdgesGeo = new EdgesGeometry(spireGeo)
  const spireEdgesMat = new LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: AdditiveBlending,
  })
  const spireMat = new MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x7dd3fc,
    emissiveIntensity: 1.65,
    metalness: 0.22,
    roughness: 0.08,
    transparent: true,
    opacity: 0.92,
  })

  const spires: Mesh[] = []
  const spireCount = 6
  for (let i = 0; i < spireCount; i++) {
    // +PI/2 places index 0 centered directly in front (+Z) facing the camera
    const theta = (i / spireCount) * Math.PI * 2 + Math.PI * 0.5
    const spire = new Mesh(spireGeo, spireMat)
    const isFront = i === 0
    const isMajor = i % 2 === 0
    const heightScale = isFront ? 2.55 : isMajor ? 1.85 : 1.38
    spire.scale.set(0.7, heightScale, 0.7)
    spire.position.set(
      Math.cos(theta) * 4.95,
      isFront ? 1.15 : isMajor ? 0.75 : 0.48,
      Math.sin(theta) * 4.95,
    )
    const wire = new LineSegments(spireEdgesGeo, spireEdgesMat)
    spire.add(wire)
    crownGroup.add(spire)
    spires.push(spire)
  }

  crownGroup.traverse((obj: any) => {
    if (obj.isMesh || obj.isLineSegments) obj.frustumCulled = false
  })

  return { crownGroup, spires }
}

/**
 * Builds a multi-faceted Glacial Star / Frost Singularity Core channeled above the Sovereign's palm.
 */
export function buildFrostSovereignCore(): {
  coreGroup: Group
  diamond: Mesh
  innerRing: Mesh
  outerRing: Mesh
  splinters: Mesh[]
} {
  const coreGroup = new Group()
  coreGroup.name = 'frostSovereignCore'

  const diamondGeo = new OctahedronGeometry(1.35, 0)
  const diamondMat = new MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.65,
    metalness: 0.3,
    roughness: 0.08,
    transparent: true,
    opacity: 0.92,
  })
  const diamond = new Mesh(diamondGeo, diamondMat)
  diamond.scale.set(0.88, 1.32, 0.88)
  coreGroup.add(diamond)

  const cageGeo = new EdgesGeometry(diamondGeo)
  const cageMat = new LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: AdditiveBlending,
  })
  const cage = new LineSegments(cageGeo, cageMat)
  cage.scale.set(0.96, 1.4, 0.96)
  coreGroup.add(cage)

  const auraGeo = new SphereGeometry(2.15, 20, 20)
  const auraMat = new MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  coreGroup.add(new Mesh(auraGeo, auraMat))

  const innerRingGeo = new TorusGeometry(2.55, 0.08, 10, 48)
  const innerRingMat = new MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.86,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const innerRing = new Mesh(innerRingGeo, innerRingMat)
  innerRing.rotation.x = Math.PI * 0.36
  coreGroup.add(innerRing)

  const outerRingGeo = new TorusGeometry(3.25, 0.07, 10, 48)
  const outerRingMat = new MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.72,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const outerRing = new Mesh(outerRingGeo, outerRingMat)
  outerRing.rotation.x = -Math.PI * 0.32
  outerRing.rotation.y = 0.55
  coreGroup.add(outerRing)

  const splinterGeo = new OctahedronGeometry(0.4, 0)
  const splinterMat = new MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    roughness: 0.1,
  })
  const splinters: Mesh[] = []
  for (let i = 0; i < 4; i++) {
    const s = new Mesh(splinterGeo, splinterMat)
    s.scale.set(0.65, 1.35, 0.65)
    coreGroup.add(s)
    splinters.push(s)
  }

  coreGroup.traverse((obj: any) => {
    if (obj.isMesh || obj.isLineSegments) obj.frustumCulled = false
  })

  return { coreGroup, diamond, innerRing, outerRing, splinters }
}

export function disposeThreeObjectResources(root: Group) {
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<any>()
  root.traverse((obj: any) => {
    if (obj.geometry) geometries.add(obj.geometry)
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m: any) => materials.add(m))
      } else {
        materials.add(obj.material)
      }
    }
  })
  geometries.forEach((g) => g.dispose())
  materials.forEach((m) => m.dispose())
}

export class Stage3DEffects {
  private group = new Group()
  private scene: SceneHost | null = null
  private points: Points | null = null
  private seeds: ParticleSeed[] = []
  private orbitEntries: OrbitEntry[] = []
  private rings: Mesh[] = []
  private portalBackdrop: Mesh | null = null
  private portalMaterial: ShaderMaterial | null = null
  private stance: SkinAnimationType = 'slayer'
  private config: Stance3DConfig = STANCE_3D_CONFIG.slayer

  public attach(scene: SceneHost, stance: SkinAnimationType) {
    if (this.scene !== scene) {
      this.detach()
      this.scene = scene
      scene.add(this.group)
    }
    this.rebuildForStance(stance)
  }

  public rebuildForStance(stance: SkinAnimationType) {
    this.stance = stance
    const baseConfig = STANCE_3D_CONFIG[stance] || STANCE_3D_CONFIG.slayer
    this.config = IS_ANDROID ? { ...baseConfig, count: Math.min(baseConfig.count, 12) } : baseConfig
    this.clearChildren()

    this.buildParticles(this.config)
    if (stance === 'frost') {
      this.buildFrostDimension()
    } else if (stance === 'ender') {
      this.buildEnderVoidDimension()
    }

    this.group.traverse((obj: any) => {
      if (obj.isMesh || obj.isPoints || obj.isLineSegments) {
        obj.frustumCulled = false
      }
    })
  }

  private buildParticles(cfg: Stance3DConfig) {
    const positions = new Float32Array(cfg.count * 3)
    const colors = new Float32Array(cfg.count * 3)
    this.seeds = []
    const colorObj = new Color()

    for (let i = 0; i < cfg.count; i++) {
      const angle = (i / cfg.count) * Math.PI * 2 + Math.random() * 0.4
      const radius = cfg.radiusRange[0] + Math.random() * (cfg.radiusRange[1] - cfg.radiusRange[0])
      const y = cfg.yRange[0] + Math.random() * (cfg.yRange[1] - cfg.yRange[0])
      const speed = (0.7 + Math.random() * 0.65) * cfg.angularSpeed
      const ySpeed = (0.65 + Math.random() * 0.7) * cfg.verticalSpeed

      this.seeds.push({
        angle,
        radius,
        y,
        speed,
        ySpeed,
        phase: Math.random() * Math.PI * 2,
        radialAmp: this.stance === 'ender' ? 2.1 : 1.3,
      })

      positions[i * 3] = Math.cos(angle) * radius
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = Math.sin(angle) * radius

      colorObj.setHex(cfg.colors[i % cfg.colors.length])
      colors[i * 3] = colorObj.r
      colors[i * 3 + 1] = colorObj.g
      colors[i * 3 + 2] = colorObj.b
    }

    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))

    const material = new PointsMaterial({
      size: cfg.size,
      map: getGlowSpriteTexture(),
      vertexColors: true,
      transparent: true,
      opacity: cfg.opacity,
      blending: AdditiveBlending,
      depthWrite: false,
    })

    this.points = new Points(geometry, material)
    this.group.add(this.points)
  }

  private addPortalBackdropShader(fragmentShader: string) {
    const portalGeo = new PlaneGeometry(38, 38)
    this.portalMaterial = new ShaderMaterial({
      vertexShader: ENDER_PORTAL_VERT,
      fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uBoost: { value: 1.0 },
      },
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    })
    this.portalBackdrop = new Mesh(portalGeo, this.portalMaterial)
    this.portalBackdrop.position.set(0, -1.5, -13)
    this.group.add(this.portalBackdrop)
  }

  private addOrbitalRings(
    ringConfigs: Array<{
      radius: number
      tube: number
      rx: number
      ry: number
      rz: number
      color: number
      y: number
      opacity: number
    }>,
  ) {
    for (const rc of ringConfigs) {
      const ringGeo = new TorusGeometry(rc.radius, rc.tube, 10, 84)
      const ringMat = new MeshBasicMaterial({
        color: rc.color,
        transparent: true,
        opacity: rc.opacity,
        blending: AdditiveBlending,
        side: DoubleSide,
        depthWrite: false,
      })
      const ring = new Mesh(ringGeo, ringMat)
      ring.rotation.set(rc.rx, rc.ry, rc.rz)
      ring.position.y = rc.y
      this.group.add(ring)
      this.rings.push(ring)
    }
  }

  /**
   * Builds a majestic Glacial Sovereign 3D dimension:
   * - Swirling Arctic Frost & Hexagonal Snowflake Vortex shader disc behind the character
   * - 6 multi-layered faceted Ice Crystal spires (outer frost prism + glowing cyan core + edge wireframe)
   * - 3 counter-rotating icy orbital halo rings
   */
  private buildFrostDimension() {
    this.addPortalBackdropShader(FROST_VORTEX_FRAG)

    const outerCrystalGeo = new OctahedronGeometry(1.18, 0)
    const outerCrystalMat = new MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.95,
      metalness: 0.25,
      roughness: 0.08,
      transparent: true,
      opacity: 0.72,
    })
    const innerCoreGeo = new OctahedronGeometry(0.62, 0)
    const innerCoreMat = new MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x7dd3fc,
      emissiveIntensity: 1.75,
      roughness: 0.1,
    })
    const edgesGeo = new EdgesGeometry(outerCrystalGeo)
    const edgesMat = new LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: AdditiveBlending,
    })

    const count = 6
    for (let i = 0; i < count; i++) {
      const spireGroup = new Group()
      const outerMesh = new Mesh(outerCrystalGeo, outerCrystalMat)
      const innerMesh = new Mesh(innerCoreGeo, innerCoreMat)
      const edgeLines = new LineSegments(edgesGeo, edgesMat)

      spireGroup.add(outerMesh, innerMesh, edgeLines)
      const scale = 0.78 + (i % 3) * 0.18
      spireGroup.scale.set(scale * 0.72, scale * 1.48, scale * 0.72)
      this.group.add(spireGroup)

      this.orbitEntries.push({
        object: spireGroup,
        baseAngle: (i / count) * Math.PI * 2,
        radius: 13.8 + (i % 2) * 2.4,
        yOffset: -2.0 + ((i % 3) - 1) * 4.8,
        speed: 0.68,
        bobPhase: i * 1.05,
        innerSpin: innerMesh,
      })
    }

    this.addOrbitalRings([
      { radius: 15.0, tube: 0.15, rx: Math.PI * 0.4, ry: 0.12, rz: 0.34, color: 0x7dd3fc, y: -2.5, opacity: 0.62 },
      { radius: 16.4, tube: 0.12, rx: -Math.PI * 0.36, ry: -0.14, rz: -0.38, color: 0xe0f2fe, y: -1.8, opacity: 0.54 },
      { radius: 13.8, tube: 0.11, rx: Math.PI * 0.47, ry: 0.08, rz: 0.1, color: 0x38bdf8, y: -7.2, opacity: 0.44 },
    ])
  }

  /**
   * Builds a rich End-Dimension 3D stage:
   * - Volumetric swirling End-Portal singularity disc behind the character
   * - 4 authentic Minecraft-style End Crystals (core + twin counter-rotating wireframe glass cages)
   * - 3 intersecting luminous orbital portal rings
   */
  private buildEnderVoidDimension() {
    this.addPortalBackdropShader(ENDER_PORTAL_FRAG)

    // 2. Authentic Minecraft End Crystals (Core + Dual Rotating Wireframe Cubes)
    const coreGeo = new OctahedronGeometry(1.05, 0)
    const coreMat = new MeshStandardMaterial({
      color: 0xf5d0fe,
      emissive: 0xd946ef,
      emissiveIntensity: 1.65,
      metalness: 0.3,
      roughness: 0.12,
    })
    const tempBoxGeo = new BoxGeometry(2.15, 2.15, 2.15)
    const cageEdgesGeo = new EdgesGeometry(tempBoxGeo)
    tempBoxGeo.dispose()
    const outerCageMat = new LineBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.92,
      blending: AdditiveBlending,
    })
    const innerCageMat = new LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.72,
      blending: AdditiveBlending,
    })

    const count = 4
    for (let i = 0; i < count; i++) {
      const crystalGroup = new Group()
      const coreMesh = new Mesh(coreGeo, coreMat)
      const outerFrame = new LineSegments(cageEdgesGeo, outerCageMat)
      const midFrame = new LineSegments(cageEdgesGeo, innerCageMat)
      midFrame.scale.setScalar(0.84)

      crystalGroup.add(coreMesh, outerFrame, midFrame)
      const scale = 0.78 + (i % 2) * 0.18
      crystalGroup.scale.setScalar(scale)
      this.group.add(crystalGroup)

      this.orbitEntries.push({
        object: crystalGroup,
        baseAngle: (i / count) * Math.PI * 2 + 0.4,
        radius: 14.2 + (i % 2) * 2.5,
        yOffset: -2.0 + (i % 2 === 0 ? 4.2 : -4.2),
        speed: 0.72,
        bobPhase: i * 1.55,
        innerSpin: coreMesh,
        outerFrame,
        midFrame,
      })
    }

    // 3. Three Counter-Rotating Orbital Void Portal Rings
    this.addOrbitalRings([
      { radius: 15.2, tube: 0.15, rx: Math.PI * 0.37, ry: 0.12, rz: 0.42, color: 0xc084fc, y: -2.0, opacity: 0.62 },
      { radius: 16.8, tube: 0.13, rx: -Math.PI * 0.33, ry: -0.15, rz: -0.46, color: 0xe879f9, y: -1.4, opacity: 0.56 },
      { radius: 13.4, tube: 0.11, rx: Math.PI * 0.46, ry: 0.25, rz: 0.1, color: 0x67e8f9, y: -6.5, opacity: 0.42 },
    ])
  }

  public update(elapsed: number, isLaunching = false) {
    const speedMult = isLaunching ? 2.15 : 1.0
    const t = elapsed * speedMult

    if (this.portalMaterial) {
      this.portalMaterial.uniforms.uTime.value = t
      this.portalMaterial.uniforms.uBoost.value = isLaunching ? 1.35 : 1.0
    }
    if (this.portalBackdrop) {
      const portalBreath = (isLaunching ? 1.12 : 1.0) + Math.sin(t * 1.4) * 0.04
      this.portalBackdrop.scale.setScalar(portalBreath)
    }

    if (this.points) {
      const posAttr = this.points.geometry.getAttribute('position') as Float32BufferAttribute
      const minY = this.config.yRange[0]
      const maxY = this.config.yRange[1]
      const spanY = Math.max(1, maxY - minY)

      for (let i = 0; i < this.seeds.length; i++) {
        const s = this.seeds[i]
        const theta = s.angle + t * s.speed
        const r = s.radius + Math.sin(t * 1.4 + s.phase) * s.radialAmp
        let y = s.y + t * s.ySpeed
        y = ((((y - minY) % spanY) + spanY) % spanY) + minY

        posAttr.setXYZ(i, Math.cos(theta) * r, y, Math.sin(theta) * r)
      }
      posAttr.needsUpdate = true
    }

    for (let i = 0; i < this.orbitEntries.length; i++) {
      const entry = this.orbitEntries[i]
      const theta = entry.baseAngle + t * entry.speed
      entry.object.position.set(
        Math.cos(theta) * entry.radius,
        entry.yOffset + Math.sin(t * 1.7 + entry.bobPhase) * 1.65,
        Math.sin(theta) * entry.radius,
      )

      if (entry.innerSpin && entry.outerFrame && entry.midFrame) {
        entry.innerSpin.rotation.y = t * 2.1 + entry.bobPhase
        entry.outerFrame.rotation.x = t * 1.25 + entry.bobPhase
        entry.outerFrame.rotation.y = t * 0.95
        entry.midFrame.rotation.x = -t * 1.1
        entry.midFrame.rotation.z = t * 1.4 + entry.bobPhase
      } else {
        entry.object.rotation.y = t * 1.5 + entry.bobPhase
        entry.object.rotation.x = Math.sin(t * 0.9 + entry.bobPhase) * 0.22
        if (entry.innerSpin) {
          entry.innerSpin.rotation.y = -t * 2.4
        }
        if (this.stance === 'frost') {
          entry.object.rotation.z = Math.cos(t * 0.8 + entry.bobPhase) * 0.18
        }
      }
    }

    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i]
      const dir = i % 2 === 0 ? 1 : -1
      ring.rotation.z = (i % 2 === 0 ? 0.35 : -0.4) + t * (0.42 + i * 0.14) * dir
      const pulse = (isLaunching ? 1.09 : 1.0) + Math.sin(t * 2.2 + i * 1.2) * 0.035
      ring.scale.setScalar(pulse)
    }
  }

  private clearChildren() {
    disposeThreeObjectResources(this.group)
    this.group.clear()
    this.points = null
    this.seeds = []
    this.orbitEntries = []
    this.rings = []
    this.portalBackdrop = null
    this.portalMaterial = null
  }

  public detach() {
    this.clearChildren()
    if (this.scene) {
      this.scene.remove(this.group)
      this.scene = null
    }
  }
}
