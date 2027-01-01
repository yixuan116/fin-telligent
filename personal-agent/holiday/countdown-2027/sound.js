/* The New Year countdown's music: a small jazz club, recorded into jazz-20.mp3
   (see engine.js). The file begins 20.5 s before midnight,
   slows down over the last bar, and its last chord falls on midnight. Given an
   AudioContext that a tap has already allowed to run, it answers with
   { at(t), rest(), stop() }: at(t), called every frame with t in seconds from
   midnight, starts the recording at the right place and keeps it there; rest()
   is silence until the next at(t). */
window.paCountdownSound = (ac) => {
  const LEAD = 20.5, DRIFT = .08, out = ac.createGain();
  out.gain.value = .85; out.connect(ac.destination);
  let tape = null, src = null, zero = 0, over = false;
  fetch("holiday/countdown-2027/jazz-20.mp3").then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })
    .then((b) => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then((b) => { tape = b; }).catch(() => {});
  const cut = () => { if (!src) return; const s = src; src = null; try { s.stop(); } catch {} };
  return {
    at(t) {
      if (!tape || over) return;
      const pos = t + LEAD;
      if (src && Math.abs(ac.currentTime - zero - pos) > DRIFT) cut();   // the page slept, or the clock moved
      if (src || pos < 0 || pos >= tape.duration - .1) return;
      src = ac.createBufferSource(); src.buffer = tape; src.connect(out);
      zero = ac.currentTime - pos; src.start(0, pos);
    },
    rest: cut,
    stop() { over = true; cut(); }
  };
};
