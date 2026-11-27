import { create } from 'zustand'

/** intro → I Bình Định → II Nông Lâm → III Thăng Long → IV về nhà → V Ngọ Môn → finale (Điện Thái Hòa) */
export type Step = 'intro' | 'home' | 'campus' | 'hanoi' | 'village' | 'hue' | 'finale'
export const STEP_ORDER: Step[] = ['intro', 'home', 'campus', 'hanoi', 'village', 'hue', 'finale']

/** a chapter card: the year and the place, and one line in Lực's own voice (narration, not dialogue) */
export interface ChapterCard {
  year?: string
  title: string
  line: string
}

export interface Caption {
  chapter: string
  place: string
  speaker?: string
  /** name-tag colour for the speaker */
  color?: string
  line: string
}

/** high: everything · low: phones (no AO/DOF, lighter shadows) · min: weak devices (no cast shadows, no bloom, 1× and 30 fps) */
export type Quality = 'high' | 'low' | 'min'
/** the paper UI: cream by day, indigo and gold after dark — it follows the story's time of day (three/grade.ts) */
export type Theme = 'light' | 'dark'

interface UIState {
  phase: 'loading' | 'ready'
  step: Step
  /** true while the camera is travelling — the continue button is hidden */
  busy: boolean
  canContinue: boolean
  guest: string
  guestFromLink: boolean
  caption: Caption | null
  /** the chapter card over the top of the scene (director.ts `card`) */
  chapterCard: ChapterCard | null
  invite: boolean
  finale: boolean
  /** thả đèn trời, after the farewell: writing the wish, the lantern going up, done */
  lantern: 'off' | 'write' | 'fly' | 'done'
  /** the wish being written on the lantern */
  wish: string
  /** the wishes of this guest's lanterns that are still in the sky — the latest few (kept in this browser only) */
  released: string[]
  /** how many lanterns this guest has let go in all */
  wishCount: number
  /** the latest wish on its way to Lực (ui/wishPost.ts): being posted, posted, or held to be sent on the next visit */
  wishPost: 'none' | 'sending' | 'sent' | 'later'
  /** the guest is holding the screen: the scene plays faster */
  hurry: boolean
  /** 0‥1 warm light wash over the whole screen (walking through the lit gate) */
  flash: number
  quality: Quality
  /** the GPU's name, once known (shown by ?fps) */
  gpu: string
  /** how many of the staged parts of the world have been built (Experience.tsx `Staged`) */
  built: number
  theme: Theme
  /** the map view is open (see world.overview) */
  overview: boolean
  reduced: boolean
  /** number of lazily-mounted scene groups */
  mounted: number
  set: (p: Partial<UIState>) => void
}

/**
 * A guest may let go as many lanterns as they like; this many of their own are in the sky at once
 * (each is a lantern with its wish written on it). One more, and the oldest makes way for it.
 */
export const LANTERN_POOL = 3
export const WISH_MAX = 60
const WISHES_KEY = 'invite-wishes'
function storedWishes(): { released: string[]; wishCount: number } {
  try {
    const v = JSON.parse(localStorage.getItem(WISHES_KEY) ?? '[]')
    // (an earlier version kept a plain list)
    const list: unknown = Array.isArray(v) ? v : v?.last
    const released = Array.isArray(list) ? list.filter((w): w is string => typeof w === 'string').map((w) => w.slice(0, WISH_MAX)).slice(-LANTERN_POOL) : []
    const n = Array.isArray(v) ? 0 : Math.floor(Number(v?.n))
    return { released, wishCount: Math.max(released.length, Number.isFinite(n) ? n : 0) }
  } catch {
    return { released: [], wishCount: 0 }
  }
}
/** remember a released wish in this browser, so the lantern is still in the sky on the next visit */
export function keepWish(w: string) {
  const s = useUI.getState()
  const released = [...s.released, w].slice(-LANTERN_POOL)
  const wishCount = s.wishCount + 1
  useUI.setState({ released, wishCount })
  try {
    localStorage.setItem(WISHES_KEY, JSON.stringify({ n: wishCount, last: released }))
  } catch {
    // private mode: the lantern still flies, it is just not remembered
  }
}
/**
 * Which of the pooled lanterns carries what: `next` is the one the next wish will be written on,
 * `wishes[i]` the wish lantern i is carrying in the sky (null: it is not up).
 */
export function lanternSlots(released: string[], wishCount: number) {
  const wishes: (string | null)[] = Array.from({ length: LANTERN_POOL }, () => null)
  released.forEach((w, m) => (wishes[(wishCount - released.length + m) % LANTERN_POOL] = w))
  return { next: wishCount % LANTERN_POOL, wishes }
}

const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 4 : 4
/** device memory in GB (Chrome/Android only; capped at 8; undefined elsewhere) */
const memory = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory : undefined
/** `?q=min` / `?q=low` / `?q=high` forces a quality tier (handy for testing on devices). */
const forced = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('q') : null
export const qualityForced = forced === 'min' || forced === 'low' || forced === 'high'
/**
 * A first guess, before there is a GPU to ask: little memory or few cores → min; a phone or a
 * 4-core machine → low; otherwise high. The GPU's own name can only lower it (gpuTier, below).
 */
const initialQuality: Quality = qualityForced ? (forced as Quality) : (memory !== undefined && memory <= 2) || cores <= 2 ? 'min' : coarse || cores <= 4 ? 'low' : 'high'
const RANK: Record<Quality, number> = { min: 0, low: 1, high: 2 }
/** the lower of two tiers */
export const lowerTier = (a: Quality, b: Quality): Quality => (RANK[a] <= RANK[b] ? a : b)
/**
 * What the GPU's name says it can do. Old mobile GPUs and software renderers get min; mid-range
 * mobile GPUs and old integrated graphics at most low.
 */
export function gpuTier(renderer: string): Quality {
  const r = renderer.toLowerCase()
  if (/swiftshader|llvmpipe|softpipe|software|mali-(4|t[0-9])|adreno \(tm\) [2-5]\d\d|adreno [2-5]\d\d|powervr|sgx|videocore|intel.*(hd graphics [2-5]\d{2,3}|hd graphics$|gma)/.test(r)) return 'min'
  if (/mali-g(3|5[0-2]|7[0-2])|adreno \(tm\) 6[0-1]\d|adreno 6[0-1]\d|intel.*(hd graphics|uhd graphics 6\d\d)|apple a(9|10|11)\b/.test(r)) return 'low'
  return 'high'
}

export const useUI = create<UIState>((set) => ({
  phase: 'loading',
  step: 'intro',
  busy: false,
  canContinue: false,
  guest: '',
  guestFromLink: false,
  caption: null,
  chapterCard: null,
  invite: false,
  finale: false,
  lantern: 'off',
  wish: '',
  wishPost: 'none',
  hurry: false,
  ...(typeof window !== 'undefined' ? storedWishes() : { released: [], wishCount: 0 }),
  flash: 0,
  quality: initialQuality,
  gpu: '',
  built: 0,
  // the story opens before dawn
  theme: 'dark',
  overview: false,
  reduced: typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  mounted: 1,
  set: (p) => set(p),
}))

export const ui = () => useUI.getState()
if (typeof document !== 'undefined') document.documentElement.dataset.theme = 'dark'
