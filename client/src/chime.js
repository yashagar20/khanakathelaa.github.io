let ctx
/** Two soft notes for a new order. Browsers only allow sound after a first click on the page. */
export function chime() {
  ctx ??= new AudioContext(); ctx.resume()
  ;[[660, 0], [880, .18], [660, .5], [880, .68]].forEach(([f, at]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at
    o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.25, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .4)
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .42)
  })
}
