import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { guestFromUrl, INVITE } from './config'
import { useUI } from './state/store'
import { skipToInvite, startIntro } from './story/director'
import { installInteraction } from './ui/interaction'
import { loadFonts } from './three/lib/textures'
import { Overlay } from './ui/Overlay'
import { bootStage } from './ui/boot'

const Experience = lazy(() => import('./three/Experience'))

/*
 * Whether there is WebGL: a cheap look at the API only. (Creating a throwaway context to be sure
 * cost a whole context's start-up on every visit.) If the real one then fails to start, the error
 * boundary below catches it and the paper card is shown instead.
 */
const hasWebGL = () => typeof window !== 'undefined' && ('WebGL2RenderingContext' in window || 'WebGLRenderingContext' in window)

class NoWebGL extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export default function App() {
  const [fonts, setFonts] = useState(false)
  const [webgl, setWebgl] = useState(hasWebGL)
  const phase = useUI((s) => s.phase)

  useEffect(() => {
    const g = guestFromUrl()
    if (g) useUI.setState({ guest: g, guestFromLink: true })
    bootStage(1)
    loadFonts(g ?? '').then(() => {
      bootStage(2)
      setFonts(true)
    })
  }, [])

  useEffect(() => installInteraction(), [])

  useEffect(() => {
    if (phase !== 'ready') return
    startIntro()
    // returning guests can jump straight to the invitation with ?skip
    if (new URLSearchParams(window.location.search).has('skip')) {
      useUI.setState({ guest: useUI.getState().guest || INVITE.defaultGuest })
      skipToInvite()
    }
  }, [phase])

  return (
    <>
      {webgl && fonts && (
        <NoWebGL onFail={() => setWebgl(false)}>
          <Suspense fallback={null}>
            <Experience />
          </Suspense>
        </NoWebGL>
      )}
      <Overlay webgl={webgl} />
    </>
  )
}
