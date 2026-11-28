/**
 * Web Audio API synthesizer for crisp, futuristic & cozy Minecraft Frost UI sound effects.
 * Zero external asset dependencies, zero network latency, instant tactile feedback.
 */

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (!audioCtx && typeof window !== 'undefined') {
    const AudioCtor = window.AudioContext || (window as any).webkitAudioContext
    if (AudioCtor) {
      audioCtx = new AudioCtor()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume()
  }
  return audioCtx
}

/**
 * Celestial chime when Ctrl+F or search is triggered.
 */
export function playSearchSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    // Two harmonious crystal sine tones with staggered shimmer
    const notes = [523.25, 783.99, 1046.50] // C5, G5, C6
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.04)

      gain.gain.setValueAtTime(0.04, now + i * 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.04 + 0.22)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now + i * 0.04)
      osc.stop(now + i * 0.04 + 0.22)
    })
  } catch {
    // Silently continue if audio unavailable
  }
}

/**
 * Satisfying crisp tactile sound when toggling a resource pack or shader pack on/off.
 */
export function playTogglePackSound(enabled: boolean) {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    if (enabled) {
      // Upbeat wooden/crystal pop
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(587.33, now) // D5
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.06) // A5
      gain.gain.setValueAtTime(0.05, now)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.07)
    } else {
      // Soft downward release click
      osc.type = 'sine'
      osc.frequency.setValueAtTime(520, now)
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.05)
      gain.gain.setValueAtTime(0.035, now)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.06)
    }
  } catch {
    // Silently continue
  }
}

/**
 * Magical level-up / item-craft chime when installing a pack.
 */
export function playInstallPackSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    const chord = [659.25, 830.61, 987.77, 1318.51] // E5, G#5, B5, E6
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.035)

      gain.gain.setValueAtTime(0.045, now + idx * 0.035)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.035 + 0.28)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now + idx * 0.035)
      osc.stop(now + idx * 0.035 + 0.28)
    })
  } catch {
    // Silently continue
  }
}

/**
 * Tactile pop & thud when dropping a resource pack or shader pack file into the launcher.
 */
export function playDropFileSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    // Minecraft item pickup pop: fast pitch bend upward
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(220, now)
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.08)

    gain.gain.setValueAtTime(0.07, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + 0.11)
  } catch {
    // Silently continue
  }
}

/**
 * High-clarity glass tab switch click.
 */
export function playTabSwitchSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1200, now)
    osc.frequency.exponentialRampToValueAtTime(650, now + 0.03)

    gain.gain.setValueAtTime(0.025, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + 0.035)
  } catch {
    // Silently continue
  }
}

/**
 * Crisp crystalline energy sweep when clicking the Launch button.
 */
export function playLaunchClickSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    const freqs = [440, 659.25, 880, 1318.51]
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = idx === 0 ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.025)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.06, now + idx * 0.025 + 0.16)

      gain.gain.setValueAtTime(0.038, now + idx * 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.025 + 0.22)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now + idx * 0.025)
      osc.stop(now + idx * 0.025 + 0.22)
    })
  } catch {
    // Silently continue
  }
}
