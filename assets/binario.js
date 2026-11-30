// Fondo de unos y ceros, quieto (no distrae y no gasta batería).
(function () {
  const c = document.getElementById("binario");
  if (!c) return;
  const x = c.getContext("2d");
  function dibujar() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    c.width = w * dpr; c.height = h * dpr; x.scale(dpr, dpr);
    x.font = "13px JetBrains Mono, monospace";
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 14; y < h + 16; y += 17) {
      let s = ""; for (let i = 0; i < w / 7.8 + 2; i++) s += rnd() < 0.5 ? "0" : "1";
      const a = 0.035 + (1 - Math.abs(y - h * 0.35) / h) * 0.06;
      x.fillStyle = `rgba(156,195,240,${a.toFixed(3)})`;
      x.fillText(s, -2, y);
    }
  }
  dibujar();
  let t; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(dibujar, 150); });
})();
