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
