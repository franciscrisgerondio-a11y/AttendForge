// One cue per completed read. Device feedback must never change the save result.
export function scanCue({ feedback, sound, vibrate }, error = false) {
  try {
    if (vibrate || feedback === 'Vibrate')
      navigator.vibrate?.(error === 'pending' ? [35, 35, 35] : error ? [55, 55, 55] : 85)
  } catch {}
  if (!(sound || feedback === 'Sound') || !window.AudioContext) return
  try {
    const audio = new AudioContext(),
      osc = audio.createOscillator(),
      gain = audio.createGain()
    gain.gain.value = 0.06
    osc.frequency.value = error === 'pending' ? 510 : error ? 285 : 830
    osc.connect(gain).connect(audio.destination)
    osc.onended = () => audio.close()
    osc.start()
    osc.stop(audio.currentTime + (error ? 0.21 : 0.12))
  } catch {}
}

// The queue must explicitly acknowledge persistence. Never infer success from text.
export function scanOutcome(reply) {
  if (reply.pending || reply.review) return 'pending'
  if (reply.warning) return 'warning'
  return 'success'
}
export function scanFailure(error) {
  const text = error?.message || String(error)
  if (/^(already (recorded|checked|pending|queued)|duplicate entry)/i.test(text)) return 'duplicate'
  if (
    error?.network ||
    /storage|quota|failed|retry|network|connection|interrupted|busy|saving|timed out|another window/i.test(
      text,
    )
  )
    return 'retry'
  return 'error'
}

// Timings contain no identifiers or credential data. Keep the timeline bounded.
export function scanTiming(stage, start) {
  try {
    const name = 'af.' + stage
    if (performance.getEntriesByName(name).length >= 128) performance.clearMeasures(name)
    performance.measure(name, { start })
  } catch {}
}
