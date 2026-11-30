// Lector paginado: el texto de cada capítulo se reparte en columnas del tamaño de una página
// y se "pasa la hoja" corriendo esas columnas. En pantallas anchas se ven dos páginas, como un libro abierto.
(function () {
  const $ = (id) => document.getElementById(id);
  const libro = $("libro"), flujo = $("flujo"), vista = flujo.parentElement, esc = $("escenario");
  const CFG = window.CONFIG || {}, L = window.LIBRO || { partes: [], vista: [] };
  const caps = L.vista;                         // [{id, titulo, n}]
  const FIN = caps.length;                      // índice de la página "fin de la vista previa"
  const reducir = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const st = { idx: 0, view: 0, views: 1, pages: 1, cols: 1, colW: 0, gap: 0 };
  let tam = parseFloat(localStorage.getItem("ha-tam") || "1");

  // ---------- medidas ----------
  function medir() {
    const r = esc.getBoundingClientRect();
    const w = r.width - 20, h = r.height - 12;
    const movil = w < 700;
    const doble = !movil && w >= 900 && w / h >= 1.15;
    let lw, lh, mh, mv;
    if (movil) { lw = w + 20; lh = h + 12; mh = 20; mv = 34; libro.style.borderRadius = "0"; libro.style.boxShadow = "none"; }
    else {
      libro.style.borderRadius = ""; libro.style.boxShadow = "";
      lh = h;
      const pw = Math.min(lh * 0.7, doble ? w / 2 : w);
      lw = doble ? pw * 2 : pw;
      mh = Math.max(26, pw * 0.1); mv = Math.max(34, lh * 0.07);
    }
    lw = Math.floor(lw); lh = Math.floor(lh);
    libro.style.width = lw + "px"; libro.style.height = lh + "px";
    libro.style.setProperty("--mh", mh + "px"); libro.style.setProperty("--mv", mv + "px");
    libro.classList.toggle("doble", doble);
    document.body.classList.toggle("movil", movil);
    const boxW = Math.floor(lw - 2 * mh), boxH = Math.floor(lh - 2 * mv - 6);
    st.cols = doble ? 2 : 1;
    st.gap = Math.round(2 * mh);
    st.colW = doble ? Math.floor((boxW - st.gap) / 2) : boxW;
    const realW = st.colW * st.cols + st.gap * (st.cols - 1);
    vista.style.width = realW + "px";
    flujo.style.width = realW + "px"; flujo.style.height = boxH + "px";
    flujo.style.columnWidth = st.colW + "px"; flujo.style.columnGap = st.gap + "px";
    document.documentElement.style.setProperty("--alto", boxH + "px");
    document.documentElement.style.setProperty("--tam", tam);
    $("cab2").style.display = $("fol2").style.display = doble ? "" : "none";
  }

  function paginar() {
    medir();
    const paso = st.colW + st.gap;
    st.pages = Math.max(1, Math.round((flujo.scrollWidth + st.gap) / paso));
    st.views = Math.ceil(st.pages / st.cols);
  }

  // ---------- contenido ----------
  function htmlFin() {
    const pago = CFG.PAGO_URL
      ? `<a class="boton" href="${CFG.PAGO_URL}">Conseguir el libro completo</a>`
      : `<a class="boton" href="../#comprar">La venta abre muy pronto</a>`;
    const total = L.partes.reduce((a, p) => a + p.caps.length, 0);
    return `<div class="fin"><p class="rotulo">Fin de la vista previa</p><h1>¿Y ahora, amigo?</h1>
      <p>Leíste el prólogo y los primeros capítulos. Quedan ${total - (caps.length - 1)} más: Linux y Windows por dentro, redes, web, contraseñas, Active Directory, nube, IA y respuesta a incidentes.</p>
      ${CFG.PRECIO_LISTA ? `<p>${CFG.PRECIO_LANZAMIENTO ? `<s>${CFG.PRECIO_LISTA}</s> <strong>${CFG.PRECIO_LANZAMIENTO}</strong> de lanzamiento` : `<strong>${CFG.PRECIO_LISTA}</strong>`}</p>` : ""}
      <p>${pago}<br><a class="boton sec" href="../#indice">Ver el índice completo</a></p>
      <p>Abrí la terminal. Nos vemos adentro.</p></div>`;
  }

  function botonesCopiar() {
    flujo.querySelectorAll("pre").forEach((pre) => {
      const b = document.createElement("button");
      b.className = "copiar"; b.type = "button"; b.textContent = "copiar";
      b.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(pre.querySelector("code")?.innerText ?? pre.innerText); b.textContent = "copiado"; }
        catch { b.textContent = "no se pudo"; }
        setTimeout(() => (b.textContent = "copiar"), 1500);
      });
      pre.appendChild(b);
    });
  }

  async function cargar(i, donde) {
    st.idx = Math.max(0, Math.min(FIN, i));
    if (st.idx === FIN) flujo.innerHTML = htmlFin();
    else flujo.innerHTML = document.getElementById("t-" + caps[st.idx].id).innerHTML;
    botonesCopiar();
    const imgs = [...flujo.querySelectorAll("img")];
    await Promise.all(imgs.map((im) => (im.complete ? 0 : new Promise((r) => (im.onload = im.onerror = r)))));
    paginar();
    if (donde === "fin") st.view = st.views - 1;
    else if (typeof donde === "number") st.view = Math.round(donde * (st.views - 1));
    else st.view = 0;
    pintar(false);
  }

  // ---------- dibujar ----------
  function pintar(anim) {
    st.view = Math.max(0, Math.min(st.views - 1, st.view));
    flujo.classList.toggle("sin-anim", !anim || reducir);
    flujo.style.transform = `translateX(${-st.view * st.cols * (st.colW + st.gap)}px)`;
    vista.scrollLeft = 0;
    const p1 = st.view * st.cols + 1, p2 = p1 + 1;
    const tit = st.idx === FIN ? "Fin de la vista previa" : caps[st.idx].n === 0 ? "Prólogo" : `Capítulo ${caps[st.idx].n}`;
    $("titulo").textContent = tit;
    if (st.cols === 2) {
      $("cab1").textContent = "Hola, amigo"; $("cab2").textContent = tit;
      $("fol1").textContent = p1; $("fol2").textContent = p2 <= st.pages ? p2 : "";
      $("pag").textContent = `${tit} · pág. ${p1}${p2 <= st.pages ? "–" + p2 : ""} de ${st.pages}`;
    } else {
      $("cab1").textContent = tit; $("fol1").textContent = p1;
      $("pag").textContent = `pág. ${p1} de ${st.pages}`;
    }
    const frac = st.views > 1 ? st.view / (st.views - 1) : 1;
    $("barra").style.width = (((st.idx + frac) / (FIN + 1)) * 100).toFixed(1) + "%";
    $("ant").disabled = st.idx === 0 && st.view === 0;
    $("sig").disabled = st.idx === FIN && st.view === st.views - 1;
    try { localStorage.setItem("ha-lectura", JSON.stringify({ id: st.idx === FIN ? "fin" : caps[st.idx].id, frac })); } catch {}
    const h = st.idx === FIN ? "#fin" : "#" + caps[st.idx].id;
    if (location.hash !== h) history.replaceState(null, "", h);
  }

  function siguiente() {
    if (st.view < st.views - 1) { st.view++; pintar(true); }
    else if (st.idx < FIN) cargar(st.idx + 1, 0);
  }
  function anterior() {
    if (st.view > 0) { st.view--; pintar(true); }
    else if (st.idx > 0) cargar(st.idx - 1, "fin");
  }
  function irA(id) {
    const i = id === "fin" ? FIN : caps.findIndex((c) => c.id === id);
    if (i >= 0) cargar(i, 0);
  }

  // ---------- controles ----------
  $("sig").addEventListener("click", siguiente);
  $("ant").addEventListener("click", anterior);

  let toque = null, deslizo = false;
  libro.addEventListener("pointerdown", (e) => { toque = { x: e.clientX, y: e.clientY }; deslizo = false; });
  libro.addEventListener("pointerup", (e) => {
    if (!toque) return;
    const dx = e.clientX - toque.x, dy = e.clientY - toque.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { deslizo = true; dx < 0 ? siguiente() : anterior(); }
    toque = null;
  });
  libro.addEventListener("click", (e) => {
    if (deslizo) { deslizo = false; return; }
    if (e.target.closest("a,button,summary,details,pre,table,input")) return;
    if (String(window.getSelection())) return;
    const r = libro.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    if (x > 0.68) siguiente(); else if (x < 0.32) anterior();
  });
  document.addEventListener("keydown", (e) => {
    if (document.querySelector(".panel.abierto")) { if (e.key === "Escape") cerrarPaneles(); return; }
    if (["ArrowRight", "PageDown"].includes(e.key) || (e.key === " " && !e.shiftKey)) { e.preventDefault(); siguiente(); }
    if (["ArrowLeft", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey)) { e.preventDefault(); anterior(); }
  });
  // si el foco (Tab) cae en algo de otra página, ir a esa página en vez de dejar que el navegador corra el texto
  vista.addEventListener("scroll", () => (vista.scrollLeft = 0));
  flujo.addEventListener("focusin", (e) => {
    const x = e.target.getBoundingClientRect().left - flujo.getBoundingClientRect().left;
    const v = Math.floor(Math.floor(x / (st.colW + st.gap)) / st.cols);
    if (v !== st.view) { st.view = v; pintar(false); }
  });
  flujo.addEventListener("toggle", () => { const v = st.view; paginar(); st.view = v; pintar(false); }, true);

  // ---------- paneles ----------
  const velo = $("velo");
  function abrir(id, boton) {
    cerrarPaneles();
    const p = $(id); p.hidden = false; requestAnimationFrame(() => p.classList.add("abierto"));
    velo.classList.add("on"); $(boton).setAttribute("aria-expanded", "true");
    p.querySelector("button")?.focus();
  }
  function cerrarPaneles() {
    document.querySelectorAll(".panel.abierto").forEach((p) => { p.classList.remove("abierto"); setTimeout(() => (p.hidden = true), 300); });
    velo.classList.remove("on");
    ["b-indice", "b-ajustes"].forEach((b) => $(b).setAttribute("aria-expanded", "false"));
  }
  $("b-indice").addEventListener("click", () => abrir("indice", "b-indice"));
  $("b-ajustes").addEventListener("click", () => abrir("ajustes", "b-ajustes"));
  velo.addEventListener("click", cerrarPaneles);
  document.querySelectorAll("[data-cerrar]").forEach((b) => b.addEventListener("click", cerrarPaneles));

  const libres = new Set(caps.map((c) => c.n));
  $("lista").innerHTML =
    `<p class="parte">Para leer gratis</p><ol>${caps.map((c) => `<li><button data-ir="${c.id}">${c.n === 0 ? "Prólogo" : "Capítulo " + c.n}</button></li>`).join("")}</ol>` +
    L.partes.map((p) => `<p class="parte">${p.parte} — ${p.nombre}</p><ol>${p.caps.map((c) =>
      `<li><span class="n">${c.n}</span>${libres.has(c.n) ? `<button data-ir="cap${c.n}">${c.t}</button>` : `<span>${c.t}</span><span class="candado" title="En el libro completo">🔒</span>`}</li>`).join("")}</ol>`).join("");
  $("lista").addEventListener("click", (e) => { const b = e.target.closest("[data-ir]"); if (b) { cerrarPaneles(); irA(b.dataset.ir); } });

  function repaginar() { const f = st.views > 1 ? st.view / (st.views - 1) : 0; paginar(); st.view = Math.round(f * (st.views - 1)); pintar(false); }
  $("mas").addEventListener("click", () => { tam = Math.min(1.4, +(tam + 0.08).toFixed(2)); localStorage.setItem("ha-tam", tam); repaginar(); });
  $("menos").addEventListener("click", () => { tam = Math.max(0.84, +(tam - 0.08).toFixed(2)); localStorage.setItem("ha-tam", tam); repaginar(); });
  function marcarTema() { document.querySelectorAll("[data-tema]").forEach((b) => b.tagName === "BUTTON" && b.setAttribute("aria-pressed", String(b.dataset.tema === document.documentElement.dataset.tema))); }
  document.querySelectorAll("button[data-tema]").forEach((b) => b.addEventListener("click", () => {
    document.documentElement.dataset.tema = b.dataset.tema; localStorage.setItem("ha-tema", b.dataset.tema); marcarTema();
  }));
  marcarTema();

  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(repaginar, 120); });
  window.addEventListener("hashchange", () => irA(location.hash.slice(1)));

  // ---------- arranque ----------
  (async () => {
    try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]); } catch {}
    const h = location.hash.slice(1);
    let guardado = null; try { guardado = JSON.parse(localStorage.getItem("ha-lectura")); } catch {}
    if (h && (h === "fin" || caps.some((c) => c.id === h))) {
      if (guardado && guardado.id === h) await cargar(h === "fin" ? FIN : caps.findIndex((c) => c.id === h), guardado.frac);
      else irA(h);
    } else if (guardado) {
      const i = guardado.id === "fin" ? FIN : caps.findIndex((c) => c.id === guardado.id);
      await cargar(i < 0 ? 0 : i, guardado.frac);
    } else await cargar(0, 0);
    const ay = $("ayuda");
    if (localStorage.getItem("ha-ayuda")) ay.remove();
    else { setTimeout(() => (ay.style.opacity = "0"), 3500); setTimeout(() => ay.remove(), 4300); localStorage.setItem("ha-ayuda", "1"); }
  })();
})();
