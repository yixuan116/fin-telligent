/* The New Year countdown's music: a small piano waltz in G, written for it
   and played by the browser, no audio file (see engine.js). One bar is one
   second, so each number falls on a first beat, and midnight lands on the
   brightest chord. Given an AudioContext that a tap has already allowed to
   run, it answers with { at(t), stop() }: at(t), called every frame with t
   in seconds from midnight, plays what is due. */
window.paCountdownSound = (ac) => {
  /* bars from -10: bass note, chord, melody [beat, note, beats] */
  const BARS = [
    [43, [59, 62, 67], [[0, 74, 1.5], [1.5, 76, .5], [2, 78, 1]]],
    [47, [62, 67, 71], [[0, 79, 2], [2, 74, 1]]],
    [48, [60, 64, 69], [[0, 76, 1.5], [1.5, 74, .5], [2, 72, 1]]],
    [49, [61, 64, 70], [[0, 76, 2], [2, 73, 1]]],
    [50, [62, 67, 71], [[0, 74, 1], [1, 79, 1], [2, 83, 1]]],
    [40, [62, 68, 71], [[0, 80, 2], [2, 76, 1]]],
    [45, [60, 64, 67], [[0, 81, 1.5], [1.5, 79, .5], [2, 76, 1]]],
    [48, [60, 63, 69], [[0, 75, 2], [2, 79, 1]]],
    [50, [60, 64, 69], [[0, 78, 1], [1, 76, 1], [2, 74, 1]]],
    [50, [60, 66, 69], [[0, 72, .5], [.5, 74, .5], [1, 76, .5], [1.5, 78, .5], [2, 81, .5], [2.5, 84, .5]]],
    [43, [59, 62, 66, 71], [[0, 83, 3], [0, 95, 3]]],
    [48, [60, 64, 67], [[0, 79, 1], [1, 83, 1], [2, 88, 1]]],
    [47, [62, 66, 69], [[0, 86, 2], [2, 83, 1]]],
    [40, [62, 68, 71], [[0, 80, 1.5], [1.5, 83, .5], [2, 88, 1]]],
    [45, [60, 64, 67], [[0, 84, 2], [2, 81, 1]]],
    [50, [60, 66, 69], [[0, 78, 1], [1, 81, 1], [2, 84, 1]]],
    [43, [59, 64, 67], [[0, 83, 2], [2, 79, 1]]],
    [48, [60, 63, 69], [[0, 75, 2], [2, 79, 1]]],
    [50, [60, 66, 69], [[0, 74, 1], [1, 78, 1], [2, 81, 1]]]
  ];
  /* the score as [time, note, seconds, loudness, pan] */
  const N = [];
  BARS.forEach(([bass, chord, tune], b) => {
    const t = b - 10, full = b >= 10, k = full ? 1.12 : .82 + b * .022;
    N.push([t, bass, 1.05, .5 * k, -.25]);
    if (full) N.push([t, bass - 12, 1.05, .3 * k, -.25]);
    for (const beat of [1, 2]) chord.forEach((n, i) => N.push([t + beat / 3 + i * .006, n, .34, (beat === 1 ? .2 : .165) * k, -.08 + i * .05]));
    for (const [beat, n, len] of tune) { N.push([t + beat / 3 + (beat ? .008 : 0), n, len / 3 + .16, (beat ? .56 : .66) * k * (n > 90 ? .4 : 1), .18]); if (full && n < 84) N.push([t + beat / 3 + .012, n + 12, len / 3 + .1, .16 * k, .28]); }
  });
  [31, 43, 55, 59, 64, 69, 74, 79, 83, 91].forEach((n, i) => N.push([9 + i * .045, n, 2.4, i < 2 ? .5 : .36, -.3 + i * .07]));   // the last chord, rolled
  [[-.12, 79], [-.08, 83], [-.04, 86], [2.5, 98], [2.58, 103], [3.8, 95], [3.88, 98], [5, 100], [5.08, 103], [6.3, 95], [6.38, 103]].forEach(([t, n]) => N.push([t, n, .5, .15, .4]));   // glints, with the fireworks around 2027
  N.sort((a, b) => a[0] - b[0]);

  /* a soft upright piano: a string that starts bright and turns round, a second one a hair off, a felt hammer, a small room */
  const out = ac.createGain(), dry = ac.createGain(), wet = ac.createGain(), room = ac.createConvolver(), lim = ac.createDynamicsCompressor();
  const ir = ac.createBuffer(2, ac.sampleRate * 1.9 | 0, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { l += (Math.random() * 2 - 1 - l) * .3; d[i] = l * Math.pow(1 - i / d.length, 3); } }
  room.buffer = ir; wet.gain.value = .3; dry.gain.value = .85; out.gain.value = 1; lim.threshold.value = -12; lim.ratio.value = 4;
  out.connect(dry); dry.connect(lim); out.connect(room); room.connect(wet); wet.connect(lim); lim.connect(ac.destination);
  const tone = ac.createPeriodicWave(new Float32Array(10), new Float32Array([0, 1, .46, .25, .16, .07, .05, .02, .018, .01]));
  const felt = ac.createBuffer(1, ac.sampleRate * .04 | 0, ac.sampleRate); { const d = felt.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4); }
  const live = new Set();
  function key(t, n, len, v, pan) {
    const f = 440 * Math.pow(2, (n - 69) / 12), ring = Math.max(.5, 2.6 - (n - 40) * .032), end = t + len + .3, g = ac.createGain(), lp = ac.createBiquadFilter(), p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    if (p.pan) p.pan.value = pan;
    lp.type = "lowpass"; lp.frequency.setValueAtTime(Math.min(9000, f * (4 + v * 5)), t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.8), t + ring * .55);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .3, t + .006); g.gain.setTargetAtTime(v * .13, t + .006, .09); g.gain.setTargetAtTime(.0001, t + .16, ring * .55); g.gain.setTargetAtTime(0, t + len, .07);
    lp.connect(g); g.connect(p); p.connect(out);
    for (const cents of [-2.2, 2.6]) { const o = ac.createOscillator(); o.setPeriodicWave(tone); o.frequency.value = f; o.detune.value = cents; o.connect(lp); o.start(t); o.stop(end); live.add(o); o.onended = () => { live.delete(o); if (cents > 0) p.disconnect(); }; }
    const h = ac.createBufferSource(), hf = ac.createBiquadFilter(), hg = ac.createGain(); h.buffer = felt; hf.type = "bandpass"; hf.frequency.value = Math.min(3200, f * 3); hf.Q.value = .8; hg.gain.value = v * .05; h.connect(hf); hf.connect(hg); hg.connect(p); h.start(t);
  }
  /* due notes are handed over a little early, so a slow frame never bends the beat */
  const AHEAD = .3;
  let i = 0, was = null;
  return {
    at(t) {
      if (was === null || t < was || t - was > 1) { i = 0; while (i < N.length && N[i][0] < t) i++; }   // joining: from here on, nothing already over
      was = t;
      for (; i < N.length && N[i][0] <= t + AHEAD; i++) { const [at, n, len, v, pan] = N[i]; key(ac.currentTime + Math.max(0, at - t), n, len, v, pan); }
    },
    stop() { was = null; for (const o of live) { try { o.stop(); } catch {} } live.clear(); },
    score: N, key
  };
};
