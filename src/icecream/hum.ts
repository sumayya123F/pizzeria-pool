// A soft machine whirr (churn, blender, soft-serve tap) while a machine runs. Web Audio, no files.
let ac: AudioContext | null = null;
let osc: OscillatorNode | null = null;
let gain: GainNode | null = null;

export function hum(on: boolean, pitch = 90) {
  try {
    if (!on) {
      if (gain && ac) gain.gain.setTargetAtTime(0, ac.currentTime, 0.05);
      const o = osc;
      osc = null;
      if (o) setTimeout(() => { try { o.stop(); } catch { /* already stopped */ } }, 200);
      return;
    }
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    ac = ac ?? new C();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    if (osc) { osc.frequency.setTargetAtTime(pitch, ac.currentTime, 0.1); return; }
    osc = ac.createOscillator();
    gain = ac.createGain();
    const lfo = ac.createOscillator();
    const lg = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = pitch;
    lfo.frequency.value = 9;
    lg.gain.value = pitch * 0.06;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.035, ac.currentTime, 0.05);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    lfo.start();
    const o = osc;
    o.onended = () => { try { lfo.stop(); } catch { /* fine */ } };
  } catch { /* audio unavailable */ }
}
