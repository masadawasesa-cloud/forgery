// Auction-house sound, synthesised with WebAudio: no audio files, so the
// game stays a handful of static files that play offline. Every cue is a
// short oscillator tone or a filtered noise burst through one master gain.
window.Sfx = (() => {
  'use strict';
  let ctx = null, master = null;
  let muted = localStorage.getItem('forgery.mute') === '1';

  function audio() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = .55;
        master.connect(ctx.destination);
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // One enveloped oscillator note; `slideTo` glides the pitch.
  function note(freq, delay, seconds, type, volume, slideTo) {
    const ac = audio();
    if (!ac || muted) return;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + .012);
    gain.gain.exponentialRampToValueAtTime(.0008, t + seconds);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + seconds + .05);
  }

  // One band-passed noise burst with a decaying tail (paper, wood, stamp).
  function burst(delay, seconds, centreHz, q, volume) {
    const ac = audio();
    if (!ac || muted) return;
    const frames = Math.floor(ac.sampleRate * seconds);
    const buffer = ac.createBuffer(1, frames, ac.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) channel[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = ac.createBufferSource(); source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = centreHz; filter.Q.value = q;
    const gain = ac.createGain(); gain.gain.value = volume;
    source.connect(filter); filter.connect(gain); gain.connect(master);
    source.start(ac.currentTime + delay);
  }

  return {
    unlock: audio,
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      localStorage.setItem('forgery.mute', muted ? '1' : '0');
      return muted;
    },
    // quill scratch across the ledger, then a chime that climbs with combo
    find(combo) {
      burst(0, .16, 3200, 1.4, .35);
      burst(.07, .12, 2400, 1.2, .25);
      const base = [659, 784, 988, 1175][Math.min(3, combo)];
      note(base, .05, .5, 'triangle', .16);
      note(base * 1.5, .12, .6, 'sine', .1);
      note(base * 2, .2, .7, 'sine', .05);
    },
    miss() {
      note(150, 0, .22, 'square', .07, 70);
      burst(0, .12, 400, .8, .4);
    },
    tick() { note(1800, 0, .04, 'square', .03); },
    uv() {
      note(220, 0, 1.1, 'sawtooth', .04, 880);
      note(330, .1, 1, 'sine', .05, 990);
    },
    stamp() {
      burst(0, .25, 160, .7, .9);
      note(90, 0, .3, 'sine', .35, 45);
    },
    gavel() {
      burst(0, .2, 300, .6, .9);
      note(120, 0, .25, 'sine', .3, 60);
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * .09, .9, 'triangle', .12));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => note(f, i * .16, .6, 'triangle', .1));
    },
  };
})();
