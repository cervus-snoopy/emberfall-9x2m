// EMBERFALL — audio.js
// One job: every sound in the game, synthesized with WebAudio. No audio files,
// no network: each effect is a few oscillators and noise bursts. Sound starts
// on the first user gesture (the browser's autoplay rule) and M toggles mute.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    started: false,
  };

  audio.start = function start() {
    if (audio.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.22;
      audio.master.connect(audio.ctx.destination);
      audio.started = true;
    } catch {
      // No audio device: the game plays silent, never crashes.
    }
  };

  audio.toggleMute = function toggleMute() {
    audio.muted = !audio.muted;
    if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.22;
    return audio.muted;
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, lowpass) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    src.start(t0);
  }

  // Named effects, one per game event. Each is short and reads instantly,
  // so the player hears a hit or a pickup the frame it happens.
  audio.chop = () => {
    noise(0.08, 0.5, 900);
    tone(140, 0.09, 'triangle', 0.35, 70);
  };
  audio.pickup = () => tone(660, 0.12, 'sine', 0.3, 990);
  audio.craft = () => {
    tone(520, 0.1, 'square', 0.16);
    setTimeout(() => tone(780, 0.14, 'square', 0.16), 90);
  };
  audio.hurt = () => {
    tone(110, 0.25, 'sawtooth', 0.4, 55);
    noise(0.15, 0.3, 500);
  };
  audio.wraithDie = () => {
    tone(320, 0.4, 'sawtooth', 0.25, 60);
    noise(0.35, 0.25, 1200);
  };
  audio.wraithSpawn = () => tone(180, 0.5, 'sine', 0.2, 90);
  audio.eat = () => {
    tone(440, 0.08, 'sine', 0.3, 560);
    setTimeout(() => tone(560, 0.1, 'sine', 0.3, 700), 80);
  };
  audio.dayStinger = () => {
    tone(392, 0.3, 'sine', 0.22);
    setTimeout(() => tone(523, 0.4, 'sine', 0.22), 140);
  };
  audio.nightStinger = () => {
    tone(233, 0.5, 'sine', 0.22, 116);
    setTimeout(() => tone(155, 0.6, 'sine', 0.2, 77), 180);
  };
  audio.gameOver = () => {
    tone(196, 0.7, 'triangle', 0.3, 98);
    setTimeout(() => tone(147, 0.9, 'triangle', 0.3, 73), 300);
  };
  audio.click = () => tone(880, 0.05, 'sine', 0.18);

  return audio;
}
