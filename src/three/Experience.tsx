import * as THREE from 'three'
// must run before any material compiles
import './lib/sanitize'
import { Canvas, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { gpuTier, lowerTier, qualityForced, useUI } from '../state/store'
import { CameraRig, Lighting, Ticker } from './Rig'
import { Effects } from './Effects'
import { Sky } from './world/Sky'
import { Board } from './world/Board'
import { BinhDinh } from './world/BinhDinh'
import { Campus } from './world/Campus'
import { Cow } from './world/Cow'
import { Street } from './world/Street'
import { ThangLong } from './world/ThangLong'
import { Village } from './world/Village'
import { Hue } from './world/Hue'
import { Overgrowth } from './world/Overgrowth'
import { Foliage } from './world/Foliage'
import { Lanterns } from './world/Lanterns'
import { Leaves } from './fx/Leaves'
import { GateLight } from './fx/GateLight'
import { Wipe } from './fx/Wipe'
import { Sparkles } from './fx/Sparkles'
import { HangingScroll } from './fx/HangingScroll'
import { Father, Hanoi, Luc, Mother, Princess, Uni } from './characters/Cast'
import { PottedMai } from './world/Foliage'
import { Fireflies, NightBackdrop } from './fx/Night'
import { CloudDragon } from './fx/CloudDragon'
import { LacBirds } from './fx/LacBirds'
import { SkyLanterns } from './fx/SkyLanterns'
import { MAI_POTS } from './layout'
import { GpuTimer } from './lib/GpuTimer'
import { bootStage } from '../ui/boot'

/** the most resolution each tier asks for (a phone's 3× screen is drawn at 1.5× and scaled up) */
const DPR_CAP = { high: 1.75, low: 1.5, min: 1 } as const
/** … and the least it will drop to on a GPU that cannot keep up (SMAA keeps the edges clean) */
const DPR_FLOOR = 0.8

const MAI: [number, number, number][] = MAI_POTS.map(([x, z]) => [x, 0.4, z])

/*
 * Shaders. The scene is drawn into the effect composer's buffer, never straight to the canvas —
 * so its shaders must be compiled for that (linear colour, no tone mapping). Compiled for the
 * canvas, every one of them was compiled twice: once here, uselessly, and again on first draw.
 * And they are compiled in parallel where the GPU allows (KHR_parallel_shader_compile), so the
 * page is not frozen while they are.
 */
let warmTarget: THREE.WebGLRenderTarget | null = null
function warm(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Promise<unknown> {
  warmTarget ??= new THREE.WebGLRenderTarget(1, 1)
  const prev = gl.getRenderTarget()
  gl.setRenderTarget(warmTarget)
  let done: Promise<unknown>
  try {
    done = gl.compileAsync ? gl.compileAsync(scene, camera) : Promise.resolve(gl.compile(scene, camera))
  } finally {
    gl.setRenderTarget(prev)
  }
  return done.catch(() => undefined)
}

/**
 * The world is built a piece at a time — the first scene first — so that no single stretch of
 * work freezes the page for seconds on a slow phone. `built` counts the pieces made so far.
 */
const FIRST = 1
const PIECES = 6
function Staged({ n, children }: { n: number; children: ReactNode }) {
  const built = useUI((s) => s.built)
  return built >= n ? <>{children}</> : null
}

/** Signals "ready" once the first scene is built, its shaders compiled and its first frames drawn. */
function ReadySignal() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    let raf = 0
    let frames = 0
    let gone = false
    if (import.meta.env.DEV) Object.assign(window, { __three: { gl, scene, camera } })
    // (the first scene is built; what is left is compiling its shaders and drawing the first frames)
    bootStage(3)
    warm(gl, scene, camera).then(() => {
      if (gone) return
      const tick = () => {
        if (++frames > 3) useUI.setState({ phase: 'ready' })
        else raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    })
    return () => {
      gone = true
      cancelAnimationFrame(raf)
    }
  }, [gl, scene, camera])
  return null
}

/** Characters/effects for later scenes are mounted lazily as the story nears them. */
function Lazy({ at, children }: { at: number; children: ReactNode }) {
  const mounted = useUI((s) => s.mounted)
  return mounted >= at ? <>{children}</> : null
}

/**
 * Once the first scene shows, build the rest of the world a piece at a time (each piece in its own
 * task, its shaders compiled in parallel before the next), then the later chapters' characters.
 */
function Prewarm() {
  const phase = useUI((s) => s.phase)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    if (phase !== 'ready') return
    let gone = false
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
    // (two frames: React commits the piece, the renderer sees it)
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    ;(async () => {
      for (let n = FIRST + 1; n <= PIECES && !gone; n++) {
        await pause(120)
        useUI.setState((s) => ({ built: Math.max(s.built, n) }))
        await frames()
        await warm(gl, scene, camera)
      }
      for (const n of [2, 3, 4, 5, 6]) {
        if (gone) return
        await pause(300)
        useUI.setState((s) => ({ mounted: Math.max(s.mounted, n) }))
        await frames()
        await warm(gl, scene, camera)
      }
    })()
    return () => {
      gone = true
    }
  }, [phase, gl, scene, camera])
  return null
}

/** min tier: draw at most 30 frames a second — steadier, cooler, kinder to the battery */
function FrameCap() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    let raf = 0
    let last = 0
    const tick = (t: number) => {
      if (t - last >= 1000 / 31) {
        last = t
        invalidate()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [invalidate])
  return null
}

/** Ask the GPU its name; a weak one lowers the tier before the world is drawn (never raises it). */
function rateGpu(gl: THREE.WebGLRenderer) {
  const ctx = gl.getContext()
  let name = ''
  try {
    const ext = ctx.getExtension('WEBGL_debug_renderer_info')
    name = String(ctx.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER) ?? '')
  } catch {
    // (some browsers refuse: keep the first guess)
  }
  const st = useUI.getState()
  const quality = qualityForced ? st.quality : lowerTier(st.quality, gpuTier(name))
  useUI.setState({ gpu: name, quality })
}

export default function Experience() {
  const quality = useUI((s) => s.quality)
  const [dpr, setDpr] = useState<number>(DPR_CAP[quality])
  // (a tier lowered after the start brings its resolution cap down with it)
  const capped = Math.min(dpr, DPR_CAP[quality])
  const slow = useRef(0)

  return (
    <Canvas
      className="stage"
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={[quality === 'min' ? Math.min(1, capped) : 1, capped]}
      frameloop={quality === 'min' ? 'demand' : 'always'}
      onCreated={({ gl }) => rateGpu(gl)}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false }}
      camera={{ fov: 30, near: 0.1, far: 900, position: [0, 4.4, 28.5] }}
      aria-hidden="true"
    >
      <color attach="background" args={['#e7b9a4']} />
      <fog attach="fog" args={['#e8b8a6', 70, 280]} />
      {/* When frames run slow, give ground a step at a time: first the high tier's effects, then
          resolution, a fifth at a time, down to 0.8×; and take resolution back if there is room. */}
      <PerformanceMonitor
        onDecline={() => {
          const q = useUI.getState().quality
          if (q === 'high') return useUI.setState({ quality: 'low' })
          // low: resolution a step at a time; at the floor and still slow, the min tier
          if (capped > DPR_FLOOR + 0.01) return setDpr(Math.max(DPR_FLOOR, Math.round((capped - 0.2) * 100) / 100))
          if (q === 'low' && ++slow.current >= 2) useUI.setState({ quality: 'min' })
        }}
        onIncline={() => setDpr((d) => Math.min(DPR_CAP[useUI.getState().quality], Math.round((d + 0.2) * 100) / 100))}
        flipflops={4}
      />
      {import.meta.env.DEV && new URLSearchParams(location.search).has('gputime') && <GpuTimer />}
      {quality === 'min' && <FrameCap />}
      <Ticker />
      <NightBackdrop />
      <CameraRig />
      <Lighting />
      <Suspense fallback={null}>
        <Sky />
        <Board />
        <group name="zone-binhdinh">
          <BinhDinh />
        </group>
        <Foliage />
        <Staged n={2}>
          <group name="zone-campus">
            <Campus />
            <Street />
          </group>
        </Staged>
        <Staged n={3}>
          <group name="zone-thanglong">
            <ThangLong />
          </group>
        </Staged>
        <Staged n={4}>
          <group name="zone-village">
            <Village />
          </group>
        </Staged>
        <Staged n={5}>
          <group name="zone-hue">
            <Hue />
          </group>
        </Staged>
        <Staged n={6}>
          <Overgrowth />
        </Staged>
        <Lanterns />
        <Leaves />
        <GateLight />
        <Fireflies />
        <LacBirds />
        <Luc />
        <Sparkles />
        <Lazy at={2}>
          <Uni />
          <Cow />
        </Lazy>
        <Lazy at={3}>
          <Hanoi />
          <CloudDragon />
        </Lazy>
        <Lazy at={4}>
          <Father />
          <Mother />
        </Lazy>
        <Lazy at={5}>
          <Princess />
          <HangingScroll />
          <SkyLanterns />
          {MAI.map((p, i) => (
            <PottedMai key={i} position={p} />
          ))}
        </Lazy>
        <Wipe />
        <ReadySignal />
        <Prewarm />
      </Suspense>
      <Effects />
    </Canvas>
  )
}
