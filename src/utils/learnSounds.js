let audioCtx = null

const getCtx = () => {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    audioCtx = new AudioContext()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume()
  }
  return audioCtx
}

const playTone = (freq, startTime, duration, type = 'sine', volume = 0.14) => {
  const ctx = getCtx()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, startTime)
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(startTime)
  osc.stop(startTime + duration + 0.02)
}

export const playLearnCorrect = () => {
  try {
    const now = getCtx().currentTime
    playTone(587.33, now, 0.16, 'triangle', 0.16)       // D5
    playTone(880.0, now + 0.08, 0.28, 'triangle', 0.14) // A5
  } catch {}
}

export const playLearnError = () => {
  try {
    const now = getCtx().currentTime
    playTone(220, now, 0.18, 'sawtooth', 0.08)
    playTone(175, now + 0.1, 0.22, 'sawtooth', 0.08)
  } catch {}
}

export const playLearnFanfare = () => {
  try {
    const now = getCtx().currentTime
    const notes = [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
    notes.forEach((n, i) => {
      playTone(n, now + i * 0.11, i === notes.length - 1 ? 0.55 : 0.22, 'triangle', 0.15)
    })
  } catch {}
}