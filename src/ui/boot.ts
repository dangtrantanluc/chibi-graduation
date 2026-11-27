/**
 * The boot screen lives in journey/index.html, outside React, so it shows from the first byte and
 * keeps moving while the app loads. The app tells it how far it has got: 1 the app is running,
 * 2 the fonts are in and the scene is being fetched, 3 the scene is built and its shaders are
 * compiling; 'done' when the first frames are drawn.
 */
export function bootStage(n: 1 | 2 | 3 | 'done') {
  ;(window as unknown as { boot?: (n: number | 'done') => void }).boot?.(n)
}
