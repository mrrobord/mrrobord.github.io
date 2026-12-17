// Si alguien mete esta página dentro de otra (clickjacking), se sale del marco.
if (window.top !== window.self) { try { window.top.location.replace(window.location.href); } catch (e) { document.documentElement.hidden = true; } }
// Lector paginado: el texto de cada sección se reparte en columnas del tamaño de una página
// y se "pasa la hoja" corriendo esas columnas. En pantallas anchas se ven dos páginas, como un libro abierto.
// Encima: subrayados, notas, marcadores, buscador y marca de agua del ejemplar.
(function () {
  const $ = (id) => document.getElementById(id);
  const libro = $("libro"), flujo = $("flujo"), vista = flujo.parentElement, esc = $("escenario");
  const CFG = window.CONFIG || {}, L = window.LIBRO || { partes: [], secciones: [] }, F = window.FUENTE;
  const secs = L.secciones, N = secs.length;
  const reducir = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const st = { idx: 0, view: 0, views: 1, pages: 1, cols: 1, colW: 0, gap: 0, bloq: false };
  let tam = parseFloat(localStorage.getItem("ha-tam") || "1");
  let carga = 0;                                   // para descartar cargas viejas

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

  // ---------- texto: posiciones dentro de la sección ----------
  // Una posición es "el carácter número X del texto de la sección". No depende del tamaño de letra ni de la pantalla.
  function nodos() {
    const w = document.createTreeWalker(flujo, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement.closest(".copiar,.ejemplar") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const a = []; let n; while ((n = w.nextNode())) a.push(n); return a;
  }
  function aTexto(c, o) {                                  // punto de un Range -> (nodo de texto, desplazamiento)
    if (c.nodeType === 3) return [c, o];
    const hijo = c.childNodes[o];
    const lista = nodos();
    if (hijo) { const i = lista.findIndex((n) => hijo === n || hijo.contains(n) || (hijo.compareDocumentPosition(n) & 4)); if (i >= 0) return [lista[i], 0]; }
    const prev = lista.filter((n) => c.contains(n) || (c.compareDocumentPosition(n) & 2)).pop();
    return prev ? [prev, prev.data.length] : [lista[0], 0];
  }
  function offsetDe(nodo, off) {
    let t = 0; for (const n of nodos()) { if (n === nodo) return t + off; t += n.data.length; } return -1;
  }
  function enOffset(off) {
    let t = 0; const ns = nodos();
    for (const n of ns) { if (off <= t + n.data.length) return [n, Math.max(0, off - t)]; t += n.data.length; }
    const u = ns[ns.length - 1]; return u ? [u, u.data.length] : null;
  }
  const paso = () => st.colW + st.gap;
  function xFlujo(rect) { return rect.left - flujo.getBoundingClientRect().left; }
  function vistaDeOffset(off) {
    const p = enOffset(off); if (!p) return 0;
    const r = document.createRange(); r.setStart(p[0], p[1]); r.setEnd(p[0], Math.min(p[0].data.length, p[1] + 1));
    const rc = r.getClientRects()[0] || r.getBoundingClientRect();
    return Math.max(0, Math.floor(Math.floor(xFlujo(rc) / paso()) / st.cols));
  }
  function offsetVisible() {                              // primer carácter de la página que se está viendo
    const x0 = st.view * st.cols * paso() - 2;
    let t = 0;
    for (const n of nodos()) {
      const r = document.createRange(); r.selectNodeContents(n);
      const rs = [...r.getClientRects()];
      if (rs.length && rs.some((q) => xFlujo(q) >= x0)) {
        if (xFlujo(rs[0]) >= x0) return t;
        let lo = 0, hi = n.data.length - 1;
        while (lo < hi) {
          const m = (lo + hi) >> 1; r.setStart(n, m); r.setEnd(n, m + 1);
          const q = r.getClientRects()[0];
          if (q && xFlujo(q) >= x0) hi = m; else lo = m + 1;
        }
        return t + lo;
      }
      t += n.data.length;
    }
    return t;
  }
  function textoEntre(a, b) {
    let t = 0, s = "";
    for (const n of nodos()) { const x = t, y = t + n.data.length; t = y; if (y <= a || x >= b) continue; s += n.data.slice(Math.max(a, x) - x, Math.min(b, y) - x); }
    return s;
  }
  function envolver(ini, fin, crear) {                    // envuelve el texto [ini, fin) en marcas
    let t = 0; const hechos = [];
    for (const nodo of nodos()) {
      const len = nodo.data.length, x = t; t += len;
      if (x + len <= ini || x >= fin) continue;
      const s = Math.max(ini, x) - x, e = Math.min(fin, x + len) - x;
      let n = nodo;
      if (e < len) n.splitText(e);
      if (s > 0) n = n.splitText(s);
      if (!n.data.trim() && n.parentElement.closest("table,ul,ol")) continue;
      const m = crear(); n.parentNode.insertBefore(m, n); m.appendChild(n); hechos.push(m);
    }
    return hechos;
  }
  function desenvolver(sel) {
    flujo.querySelectorAll(sel).forEach((m) => { m.replaceWith(...m.childNodes); });
    flujo.normalize();
  }

  // ---------- subrayados, notas y marcadores (se guardan en este navegador) ----------
  const CLAVE = "ha-marcas";
  let M; try { M = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { M = {}; }
  M.subr ||= []; M.marc ||= [];
  const guardarMarcas = () => { try { localStorage.setItem(CLAVE, JSON.stringify(M)); } catch {} subirDatos(); };
  let lecturaActual = null;
  const subirDatos = () => F.guardarDatos(M, lecturaActual);
  function mezclar(remoto) {                         // junta lo de este navegador con lo de la nube (por id)
    if (!remoto || !remoto.marcas) return false;
    let cambio = false;
    for (const k of ["subr", "marc"]) {
      const ids = new Set(M[k].map((x) => x.id));
      for (const x of remoto.marcas[k] || []) if (!ids.has(x.id)) { M[k].push(x); cambio = true; }
    }
    if (cambio) try { localStorage.setItem(CLAVE, JSON.stringify(M)); } catch {}
    return cambio;
  }
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function pintarSubrayado(s) {
    envolver(s.ini, s.fin, () => {
      const m = document.createElement("mark");
      m.className = "subr" + (s.nota ? " con-nota" : ""); m.dataset.id = s.id;
      if (s.nota) m.title = s.nota;
      return m;
    });
  }
  function pintarSubrayados() { M.subr.filter((s) => s.sec === secs[st.idx].id).forEach(pintarSubrayado); }

  // ---------- contenido ----------
  function precioHTML() {
    if (!CFG.PRECIO_LISTA) return "";
    return `<p class="precio">${CFG.PRECIO_LANZAMIENTO ? `<s>${CFG.PRECIO_LISTA}</s> <strong>${CFG.PRECIO_LANZAMIENTO}</strong> precio de lanzamiento${CFG.LANZAMIENTO_HASTA ? ` hasta el ${CFG.LANZAMIENTO_HASTA}` : ""}` : `<strong>${CFG.PRECIO_LISTA}</strong>`}</p>`;
  }
  // En la compu del autor, con cuenta real, el botón anda aunque la venta no esté abierta (para probar).
  function ventaAbierta() { return F.activo && (CFG.VENTA || (F.local && F.modoPrueba() === "real")); }
  function htmlBloqueo(s) {
    const ses = F.sesion();
    const comprar = ventaAbierta()
      ? `<button class="boton" type="button" data-comprar>Comprar el libro completo</button>`
      : `<span class="boton apagado">La venta abre muy pronto</span>`;
    const total = secs.filter((x) => x.id.startsWith("cap")).length;
    return `<div class="fin bloqueo"><p class="rotulo">${escH(s.titulo)} · 🔒</p><h1>${escH(s.t)}</h1>
      <p>Esta parte está en el libro completo.</p>
      <p>Leíste el prólogo y los primeros capítulos. Con el libro completo se abren los ${total} capítulos y los anexos, acá mismo y en cualquier dispositivo: tu progreso, tus subrayados y tus notas te siguen.</p>
      ${precioHTML()}
      ${ventaAbierta() ? `<label class="acepto"><input type="checkbox" data-acepto ${aceptoDigital() ? "checked" : ""}> <span>Entiendo que el acceso es inmediato y que, una vez que abro el libro completo, no puedo pedir la devolución (contenido digital, art. 1116 del Código Civil y Comercial). <a href="../terminos/#arrepentimiento">Términos</a></span></label>` : ""}
      <p>${comprar}</p>
      ${ventaAbierta() ? `<p class="chico">¿Es para otra persona? <a href="#" data-regalar>Compralo para regalar</a>: te damos un link para que se lo mandes.</p>` : ""}
      ${ventaAbierta() && /^https:\/\/pay\.hotmart\.com\//.test(CFG.HOTMART_URL || "") ? `<p class="chico">¿Estás fuera de Argentina? <a href="${escH(window.hotmartURL())}" rel="noopener">Pagá desde el exterior con Hotmart</a>, en tu moneda. Después entrá acá con el mismo mail que usaste para pagar.</p>` : ""}
      <p class="chico">${ses ? `Entraste como ${escH(ses.email)}.` : F.activo ? `¿Ya lo compraste? <a href="#" data-ir-panel="ajustes">Entrá con tu email</a>.` : `¿Ya lo compraste? Muy pronto vas a poder entrar con tu email.`}</p>
      <p><a class="boton sec" href="#" data-ir-panel="indice">Ver el índice</a></p></div>`;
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
  function aguaSVG(email) {
    const t = escH(email);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="220"><text x="20" y="130" transform="rotate(-24 170 110)" font-family="monospace" font-size="13" fill="rgba(120,120,120,0.10)">${t}</text></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  async function cargar(i, donde) {
    const mia = ++carga;
    st.idx = Math.max(0, Math.min(N - 1, i));
    const s = secs[st.idx];
    ocultarHerr(); cerrarPop();
    let h;
    try { h = await F.seccion(s.id); st.bloq = false; }
    catch (e) {
      if (!e.bloqueado) h = `<div class="fin"><h1>Uy.</h1><p>No se pudo cargar esta parte. Revisá la conexión y probá de nuevo.</p></div>`;
      else h = htmlBloqueo(s);
      st.bloq = true;
    }
    if (mia !== carga) return;
    flujo.innerHTML = h;
    const ses = F.sesion();
    const agua = ses && !s.libre && !st.bloq;
    libro.classList.toggle("con-agua", !!agua);
    if (agua) {
      libro.style.setProperty("--agua", aguaSVG(ses.email));
      flujo.insertAdjacentHTML("beforeend", `<p class="ejemplar">Ejemplar de ${escH(ses.email)}. Gracias por no compartirlo: así este libro puede seguir creciendo.</p>`);
    }
    botonesCopiar();
    if (!st.bloq) pintarSubrayados();
    const imgs = [...flujo.querySelectorAll("img")];
    await Promise.all(imgs.map((im) => (im.complete ? 0 : new Promise((r) => (im.onload = im.onerror = r)))));
    if (mia !== carga) return;
    paginar();
    if (donde === "fin") st.view = st.views - 1;
    else if (typeof donde === "number") st.view = Math.round(donde * (st.views - 1));
    else if (donde && typeof donde.off === "number") st.view = vistaDeOffset(donde.off);
    else if (donde && donde.buscar) st.view = resaltarHallazgo(donde.buscar, donde.k || 0);
    else st.view = 0;
    pintar(false);
    const sig = secs[st.idx + 1];
    if (sig && !sig.libre && F.tieneAcceso()) F.seccion(sig.id).catch(() => {});
  }

  // ---------- dibujar ----------
  function pintar(anim) {
    st.view = Math.max(0, Math.min(st.views - 1, st.view));
    flujo.classList.toggle("sin-anim", !anim || reducir);
    flujo.style.transform = `translateX(${-st.view * st.cols * paso()}px)`;
    vista.scrollLeft = 0;
    const s = secs[st.idx];
    const p1 = st.view * st.cols + 1, p2 = p1 + 1;
    $("titulo").textContent = s.titulo;
    if (st.cols === 2) {
      $("cab1").textContent = "Hola, amigo"; $("cab2").textContent = s.titulo;
      $("fol1").textContent = p1; $("fol2").textContent = p2 <= st.pages ? p2 : "";
      $("pag").textContent = `${s.titulo} · pág. ${p1}${p2 <= st.pages ? "–" + p2 : ""} de ${st.pages}`;
    } else {
      $("cab1").textContent = s.titulo; $("fol1").textContent = p1;
      $("pag").textContent = `pág. ${p1} de ${st.pages}`;
    }
    const frac = st.views > 1 ? st.view / (st.views - 1) : 1;
    $("barra").style.width = (((st.idx + frac) / N) * 100).toFixed(1) + "%";
    $("ant").disabled = st.idx === 0 && st.view === 0;
    $("sig").disabled = (st.idx === N - 1 || st.bloq) && st.view === st.views - 1;
    $("b-marcar").disabled = st.bloq;
    $("b-marcar").setAttribute("aria-pressed", String(!!marcadorAqui()));
    const lec = { id: s.id, frac, t: Date.now() };
    try { localStorage.setItem("ha-lectura", JSON.stringify(lec)); } catch {}
    if (!lecturaActual || lecturaActual.id !== lec.id || Math.abs(lecturaActual.frac - frac) > 0.001) { lecturaActual = lec; subirDatos(); }
    if (location.hash !== "#" + s.id) history.replaceState(null, "", "#" + s.id);
  }

  function siguiente() {
    if (st.view < st.views - 1) { st.view++; pintar(true); }
    else if (st.idx < N - 1 && !st.bloq) cargar(st.idx + 1, 0);
  }
  function anterior() {
    if (st.view > 0) { st.view--; pintar(true); }
    else if (st.idx > 0) cargar(st.idx - 1, "fin");
  }
  function irA(id, donde) {
    const i = secs.findIndex((c) => c.id === id);
    if (i >= 0) return cargar(i, donde || 0);
  }

  // ---------- marcadores ----------
  function marcadorAqui() {
    if (st.bloq) return null;
    const id = secs[st.idx].id;
    return M.marc.find((b) => b.sec === id && vistaDeOffset(b.off) === st.view) || null;
  }
  $("b-marcar").addEventListener("click", () => {
    const ya = marcadorAqui();
    if (ya) { M.marc = M.marc.filter((b) => b !== ya); aviso("Marcador quitado"); }
    else {
      const off = offsetVisible();
      M.marc.push({ id: nuevoId(), sec: secs[st.idx].id, off, texto: textoEntre(off, off + 110).trim(), fecha: Date.now() });
      aviso("Página marcada");
    }
    guardarMarcas(); pintar(false); listarMarcas();
  });

  // ---------- barra de selección: subrayar, nota, copiar ----------
  const herr = $("herr");
  let rangoSel = null;
  function seleccionEnLibro() {
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed || st.bloq) return null;
    const r = sel.getRangeAt(0);
    if (!flujo.contains(r.commonAncestorContainer)) return null;
    if (!String(sel).trim()) return null;
    return r;
  }
  function mostrarHerr() {
    const r = seleccionEnLibro();
    if (!r) return ocultarHerr();
    rangoSel = r.cloneRange();
    const rs = r.getClientRects(); const a = rs[0], z = rs[rs.length - 1] || a;
    if (!a) return ocultarHerr();
    herr.hidden = false;
    const w = herr.offsetWidth, hh = herr.offsetHeight;
    const tactil = matchMedia("(pointer: coarse)").matches;
    let top = tactil ? z.bottom + 12 : a.top - hh - 10;
    if (top < 8) top = z.bottom + 12;
    if (top + hh > innerHeight - 8) top = Math.max(8, a.top - hh - 10);
    const left = Math.max(8, Math.min(innerWidth - w - 8, (a.left + z.right) / 2 - w / 2));
    herr.style.top = top + "px"; herr.style.left = left + "px";
  }
  function ocultarHerr() { herr.hidden = true; rangoSel = null; }
  let tSel;
  document.addEventListener("selectionchange", () => { clearTimeout(tSel); tSel = setTimeout(mostrarHerr, 220); });

  function offsetsDeRango(r) {
    const [n1, o1] = aTexto(r.startContainer, r.startOffset);
    const [n2, o2] = aTexto(r.endContainer, r.endOffset);
    const ini = offsetDe(n1, o1), fin = offsetDe(n2, o2);
    return ini >= 0 && fin > ini ? [ini, fin] : null;
  }
  function crearSubrayado(nota) {
    if (!rangoSel) return null;
    const o = offsetsDeRango(rangoSel); if (!o) return null;
    const s = { id: nuevoId(), sec: secs[st.idx].id, ini: o[0], fin: o[1], texto: textoEntre(o[0], o[1]).trim().slice(0, 400), nota: nota || "", fecha: Date.now() };
    M.subr.push(s); guardarMarcas();
    getSelection().removeAllRanges(); ocultarHerr();
    pintarSubrayado(s); listarMarcas();
    return s;
  }
  herr.addEventListener("mousedown", (e) => e.preventDefault());       // que no se pierda la selección
  herr.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.accion === "subrayar") { crearSubrayado(); aviso("Subrayado"); }
    if (b.dataset.accion === "nota") { const r = rangoSel; abrirNota(null, r); }
    if (b.dataset.accion === "copiar") {
      try { await navigator.clipboard.writeText(String(getSelection())); aviso("Copiado"); } catch { aviso("No se pudo copiar"); }
      getSelection().removeAllRanges(); ocultarHerr();
    }
  });

  // ---------- notas ----------
  const dlg = $("dlg-nota"), txt = $("nota-texto");
  let notaDe = null, rangoNota = null;
  function abrirNota(subr, rango) {
    notaDe = subr; rangoNota = rango ? rango.cloneRange() : null;
    $("nota-cita").textContent = subr ? subr.texto : String(getSelection()).trim().slice(0, 300);
    txt.value = subr ? subr.nota : "";
    $("nota-borrar").hidden = !subr;
    ocultarHerr(); cerrarPop();
    dlg.showModal(); txt.focus();
  }
  $("nota-guardar").addEventListener("click", (e) => {
    e.preventDefault();
    const v = txt.value.trim();
    if (notaDe) { notaDe.nota = v; guardarMarcas(); repintarSubrayado(notaDe); }
    else if (rangoNota) { rangoSel = rangoNota; crearSubrayado(v); }
    dlg.close(); listarMarcas(); aviso(v ? "Nota guardada" : "Subrayado");
  });
  $("nota-borrar").addEventListener("click", (e) => { e.preventDefault(); if (notaDe) borrarSubrayado(notaDe); dlg.close(); });
  $("nota-cancelar").addEventListener("click", (e) => { e.preventDefault(); dlg.close(); });
  function repintarSubrayado(s) { desenvolver(`mark.subr[data-id="${s.id}"]`); pintarSubrayado(s); }
  function borrarSubrayado(s) {
    M.subr = M.subr.filter((x) => x.id !== s.id); guardarMarcas();
    desenvolver(`mark.subr[data-id="${s.id}"]`); listarMarcas(); aviso("Subrayado borrado");
  }

  // ---------- globito al tocar un subrayado ----------
  const pop = $("pop");
  function abrirPop(mark) {
    const s = M.subr.find((x) => x.id === mark.dataset.id); if (!s) return;
    $("pop-nota").textContent = s.nota || "Sin nota.";
    $("pop-nota").classList.toggle("vacia", !s.nota);
    pop.hidden = false; pop.dataset.id = s.id;
    const r = mark.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let top = r.bottom + 10; if (top + h > innerHeight - 8) top = r.top - h - 10;
    pop.style.top = Math.max(8, top) + "px";
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  }
  function cerrarPop() { pop.hidden = true; }
  pop.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const s = M.subr.find((x) => x.id === pop.dataset.id); if (!s) return cerrarPop();
    if (b.dataset.accion === "editar") abrirNota(s);
    if (b.dataset.accion === "borrar") { borrarSubrayado(s); cerrarPop(); }
  });

  // ---------- buscador ----------
  // misma longitud que el original (unidad por unidad), así las posiciones coinciden
  const norm = (s) => { let o = ""; for (let i = 0; i < s.length; i++) { const c = s[i]; o += ((c.normalize("NFD")[0] || c).toLowerCase()[0] || c); } return o; };
  function resaltarHallazgo(q, k) {
    desenvolver("mark.hallazgo");
    const ns = nodos(); let todo = ""; for (const n of ns) todo += n.data;
    const T = norm(todo), Q = norm(q);
    let pos = -1, desde = 0;
    for (let j = 0; j <= k; j++) { const p = T.indexOf(Q, desde); if (p < 0) break; pos = p; desde = p + 1; }
    if (pos < 0) return 0;
    const ms = envolver(pos, pos + Q.length, () => { const m = document.createElement("mark"); m.className = "hallazgo"; return m; });
    setTimeout(() => desenvolver("mark.hallazgo"), 4500);
    paginar();
    return ms[0] ? Math.max(0, Math.floor(Math.floor(xFlujo(ms[0].getBoundingClientRect()) / paso()) / st.cols)) : 0;
  }
  let tBus;
  $("q").addEventListener("input", () => { clearTimeout(tBus); tBus = setTimeout(buscar, 260); });
  async function buscar() {
    const q = $("q").value.trim(), out = $("resultados");
    if (q.length < 3) { out.innerHTML = `<p class="nota-p">Escribí al menos 3 letras.</p>`; return; }
    out.innerHTML = `<p class="nota-p">Buscando…</p>`;
    const textos = await F.textosParaBuscar();
    if ($("q").value.trim() !== q) return;
    const Q = norm(q); let total = 0; const bloques = [];
    for (const t of textos) {
      const s = secs.find((x) => x.id === t.id); if (!s) continue;
      const T = norm(t.texto); let p = T.indexOf(Q), k = 0; const items = [];
      while (p >= 0 && items.length < 25) {
        const a = Math.max(0, p - 60), b = Math.min(t.texto.length, p + Q.length + 80);
        items.push(`<li><button data-sec="${s.id}" data-k="${k}">${a > 0 ? "…" : ""}${escH(t.texto.slice(a, p))}<b>${escH(t.texto.slice(p, p + Q.length))}</b>${escH(t.texto.slice(p + Q.length, b))}…</button></li>`);
        k++; p = T.indexOf(Q, p + 1);
      }
      if (items.length) { total += items.length; bloques.push(`<p class="parte">${escH(s.titulo)} — ${escH(s.t)}</p><ol class="hallazgos">${items.join("")}</ol>`); }
      if (total > 300) break;
    }
    const extra = F.tieneAcceso() ? "" : `<p class="nota-p">Estás buscando en la parte gratis. Con el libro completo, el buscador recorre los 62 capítulos y los anexos.</p>`;
    out.innerHTML = (bloques.length ? `<p class="nota-p">${total}${total > 300 ? "+" : ""} resultados</p>` + bloques.join("") : `<p class="nota-p">No encontré «${escH(q)}».</p>`) + extra;
  }
  $("resultados").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sec]"); if (!b) return;
    cerrarPaneles(); irA(b.dataset.sec, { buscar: $("q").value.trim(), k: +b.dataset.k });
  });

  // ---------- paneles ----------
  const velo = $("velo");
  const botones = { indice: "b-indice", ajustes: "b-ajustes", buscar: "b-buscar" };
  function abrir(id) {
    cerrarPaneles();
    const p = $(id); p.hidden = false; requestAnimationFrame(() => p.classList.add("abierto"));
    velo.classList.add("on"); $(botones[id]).setAttribute("aria-expanded", "true");
    if (id === "buscar") setTimeout(() => $("q").focus(), 50); else p.querySelector("button")?.focus();
  }
  function cerrarPaneles() {
    document.querySelectorAll(".panel.abierto").forEach((p) => { p.classList.remove("abierto"); setTimeout(() => (p.hidden = true), 300); });
    velo.classList.remove("on");
    Object.values(botones).forEach((b) => $(b).setAttribute("aria-expanded", "false"));
  }
  Object.entries(botones).forEach(([p, b]) => $(b).addEventListener("click", () => abrir(p)));
  velo.addEventListener("click", cerrarPaneles);
  document.querySelectorAll("[data-cerrar]").forEach((b) => b.addEventListener("click", cerrarPaneles));

  // índice: pestañas Capítulos / Marcas
  document.querySelectorAll("[data-pestana]").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("[data-pestana]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    $("lista").hidden = b.dataset.pestana !== "lista"; $("marcas").hidden = b.dataset.pestana !== "marcas";
  }));
  function listarCapitulos() {
    const acceso = F.tieneAcceso();
    const item = (s) => `<li><button data-ir="${s.id}"><span class="n">${!/^(Capítulo|Anexo) /.test(s.titulo) ? "" : s.titulo.replace("Capítulo ", "").replace("Anexo ", "")}</span><span>${escH(s.t)}</span>${!s.libre && !acceso ? '<span class="candado" title="En el libro completo">🔒</span>' : s.libre && !acceso ? '<span class="gratis">gratis</span>' : ""}</button></li>`;
    const porN = Object.fromEntries(secs.filter((s) => s.id.startsWith("cap")).map((s) => [s.id.slice(3), s]));
    let h = `<ol>${item(secs[0])}</ol>`;
    h += L.partes.map((p) => `<p class="parte">${p.parte} — ${escH(p.nombre)}</p><ol>${p.caps.map((c) => porN[c.n] ? item(porN[c.n]) : "").join("")}</ol>`).join("");
    h += `<p class="parte">Anexos</p><ol>${secs.filter((s) => s.id.startsWith("anexo")).map(item).join("")}</ol>`;
    $("lista").innerHTML = h;
  }
  function listarMarcas() {
    const grupos = secs.map((s) => {
      const bs = M.marc.filter((b) => b.sec === s.id).sort((a, b) => a.off - b.off);
      const ss = M.subr.filter((b) => b.sec === s.id).sort((a, b) => a.ini - b.ini);
      if (!bs.length && !ss.length) return "";
      return `<p class="parte">${escH(s.titulo)} — ${escH(s.t)}</p><ol class="marcas">${
        bs.map((b) => `<li><button data-ir="${s.id}" data-off="${+b.off|0}"><span class="tipo">🔖</span><span>${escH(b.texto)}…</span></button></li>`).join("")}${
        ss.map((b) => `<li><button data-ir="${s.id}" data-off="${+b.ini|0}"><span class="tipo">${b.nota ? "✎" : "▍"}</span><span><q>${escH(b.texto)}</q>${b.nota ? `<em>${escH(b.nota)}</em>` : ""}</span></button></li>`).join("")}</ol>`;
    }).join("");
    $("marcas").innerHTML = grupos || `<p class="nota-p">Todavía no marcaste nada.</p><p class="nota-p">Seleccioná un pedazo de texto para subrayarlo o dejarle una nota, o tocá 🔖 arriba para marcar la página.</p>`;
  }
  document.querySelector("#indice").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ir]"); if (!b) return;
    cerrarPaneles();
    irA(b.dataset.ir, b.dataset.off ? { off: +b.dataset.off } : 0);
  });

  // ajustes
  function repaginar() { const f = st.views > 1 ? st.view / (st.views - 1) : 0; paginar(); st.view = Math.round(f * (st.views - 1)); pintar(false); }
  $("mas").addEventListener("click", () => { tam = Math.min(1.4, +(tam + 0.08).toFixed(2)); localStorage.setItem("ha-tam", tam); repaginar(); });
  $("menos").addEventListener("click", () => { tam = Math.max(0.84, +(tam - 0.08).toFixed(2)); localStorage.setItem("ha-tam", tam); repaginar(); });
  function marcarTema() { document.querySelectorAll("button[data-tema]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tema === document.documentElement.dataset.tema))); }
  document.querySelectorAll("button[data-tema]").forEach((b) => b.addEventListener("click", () => {
    document.documentElement.dataset.tema = b.dataset.tema; localStorage.setItem("ha-tema", b.dataset.tema); marcarTema();
  }));
  marcarTema();
  function pintarCuenta() {
    const ses = F.sesion();
    $("cuenta-fuera").hidden = !!ses; $("cuenta-dentro").hidden = !ses;
    if (ses) {
      $("cuenta-email").textContent = ses.email;
      $("cuenta-estado").textContent = F.tieneAcceso() ? "Tenés el libro completo. ¡Buena lectura!" : "Todavía no compraste el libro. Igual tus subrayados y notas de la parte gratis se guardan en tu cuenta.";
    }
    if (!F.activo && !ses) $("cuenta").hidden = true;
    $("regalos").hidden = !(ses && ventaAbierta());
    if (ses && ventaAbierta()) pintarRegalos();
  }
  const linkRegalo = (c) => `${location.origin}${location.pathname}?regalo=${encodeURIComponent(c)}`;
  async function pintarRegalos() {
    const rs = await F.misRegalos().catch(() => []);
    const ul = $("mis-regalos");
    ul.innerHTML = rs.map((r) => `<li><code>${escH(linkRegalo(r.codigo))}</code>
      ${r.usado ? `<span class="chico">Ya lo abrieron.</span>` : `<button type="button" data-copiar-regalo="${escH(linkRegalo(r.codigo))}">Copiar link</button>`}</li>`).join("");
    ul.hidden = !rs.length;
    return rs;
  }
  $("mis-regalos").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copiar-regalo]"); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copiarRegalo); b.textContent = "Copiado"; }
    catch { b.textContent = "Copialo a mano"; }
    setTimeout(() => (b.textContent = "Copiar link"), 1800);
  });
  $("regalar").addEventListener("click", (e) => { e.preventDefault(); iniciarCompra(e.currentTarget, true); });
  $("form-entrar").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("email").value.trim(), b = e.target.querySelector("button"), msj = $("entrar-msj");
    b.disabled = true; msj.textContent = "Mandando…";
    try {
      await F.entrar(email);
      msj.textContent = `Listo. Revisá ${email} (y la carpeta de spam). Tocá el link desde este dispositivo, o escribí abajo el código que viene en el mail.`;
      $("form-codigo").hidden = false; $("form-codigo").dataset.email = email;
    }
    catch (err) { msj.textContent = /rate|limit|seconds/i.test(err.message || "") ? "Pediste muchos links seguidos. Esperá un minuto y probá de nuevo." : "No se pudo mandar el link: " + (err.message || err); }
    b.disabled = false;
  });
  $("form-codigo").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, b = f.querySelector("button"), msj = $("entrar-msj");
    const codigo = $("codigo").value.replace(/\D/g, "");
    if (codigo.length < 6) { msj.textContent = "El código tiene 6 números (a veces 8). Copialo tal cual del mail."; return; }
    b.disabled = true; msj.textContent = "Revisando…";
    try { await F.entrarConCodigo(f.dataset.email, codigo); msj.textContent = "¡Adentro!"; setTimeout(() => location.reload(), 300); }
    catch (err) {
      msj.textContent = /expired|invalid|token/i.test(err.message || "") ? "Ese código no sirve o ya venció. Pedí otro mail y usá el código más nuevo." : "No se pudo entrar: " + (err.message || err);
      b.disabled = false;
    }
  });
  $("salir").addEventListener("click", async () => { await F.salir(); location.reload(); });

  if (F.local) {                                   // solo en la compu del autor
    const p = $("prueba"); p.hidden = false;
    p.querySelectorAll("button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.modo === F.modoPrueba()));
      b.addEventListener("click", () => { localStorage.setItem("ha-prueba", b.dataset.modo); location.reload(); });
    });
  }

  // ---------- aviso corto ----------
  let tAv;
  function aviso(t, ms = 1600) { const a = $("aviso"); a.textContent = t; a.classList.add("on"); clearTimeout(tAv); if (ms) tAv = setTimeout(() => a.classList.remove("on"), ms); }

  // ---------- compra ----------
  // Link de regalo (?regalo=HA-XXXX-XXXX-XXXX): el libro queda en la cuenta del email con el que entre quien lo abre.
  async function recibirRegalo(codigo) {
    if (!F.activo) return;
    if (!F.sesion()) {
      abrir("ajustes");
      $("entrar-msj").textContent = "Te regalaron el libro completo. Dejá tu email (el que quieras): te llega un link y un código, y el libro queda en tu cuenta.";
      $("email").focus();
      return;
    }
    try {
      await F.canjearRegalo(codigo);
      try { localStorage.removeItem("ha-regalo"); } catch {}
      aviso("Hola, amigo. El libro es tuyo. Abriéndolo…", 0);
      setTimeout(() => location.reload(), 1200);
    } catch (e) {
      try { localStorage.removeItem("ha-regalo"); } catch {}
      aviso(e.message || "No se pudo abrir el regalo.", 5000);
    }
  }
  // Antes de pagar: aceptar que es contenido digital de acceso inmediato (sin devolución una vez abierto).
  function aceptoDigital() { try { return localStorage.getItem("ha-acepto") === "1"; } catch { return false; } }
  // regalo = true: paga un link de regalo (se puede devolver mientras nadie lo abra; no pide la casilla).
  async function iniciarCompra(boton, regalo = false) {
    const casilla = document.querySelector("[data-acepto]");
    if (casilla && casilla.checked) { try { localStorage.setItem("ha-acepto", "1"); } catch {} }
    if (!regalo && !aceptoDigital()) {
      try { localStorage.removeItem("ha-comprar"); } catch {}
      if (!casilla) { const s = secs.find((x) => !x.libre && x.id.startsWith("cap")); if (s) await irA(s.id, 0); }
      aviso("Antes de pagar, marcá la casilla de arriba del botón.", 2600);
      return;
    }
    if (!F.sesion()) {
      // Primero la cuenta: el libro queda atado a tu email. Al volver del link del mail, sigue solo.
      try { localStorage.setItem("ha-comprar", regalo ? "regalo" : "1"); } catch {}
      abrir("ajustes");
      $("entrar-msj").textContent = regalo
        ? "Primero dejá tu email (el tuyo, no el de quien lo recibe): ahí te guardamos el link de regalo. Después del link seguís directo al pago."
        : "Primero dejá tu email: el libro queda guardado en tu cuenta. Después del link seguís directo al pago.";
      $("email").focus();
      return;
    }
    try { localStorage.removeItem("ha-comprar"); } catch {}
    const textoBoton = boton ? boton.textContent : "";
    if (boton) { boton.disabled = true; boton.textContent = "Abriendo Mercado Pago…"; }
    try {
      const r = await F.comprar(regalo);
      if (r && r.ya) { aviso("Ya tenés el libro. Abriéndolo…", 0); setTimeout(() => location.reload(), 600); return; }
      location.href = r.url;
    } catch (e) {
      aviso(e.message || "No se pudo abrir Mercado Pago.", 4000);
      if (boton) { boton.disabled = false; boton.textContent = textoBoton; }
    }
  }
  // Volviendo de Mercado Pago: ?pago=aprobado|pendiente|fallo
  async function volvioDelPago(estado, regalo = false) {
    history.replaceState(null, "", location.pathname + location.hash);
    if (estado === "fallo") { aviso("El pago no se completó y no se te cobró nada. Podés probar de nuevo cuando quieras.", 6000); return; }
    if (regalo) {
      if (estado === "pendiente") { aviso("Tu pago quedó pendiente. Cuando se acredite, el link de regalo aparece en Tu cuenta.", 7000); return; }
      aviso("Pago aprobado. Preparando tu link de regalo…", 0);
      const antes = Date.now() - 30 * 60 * 1000;
      for (let i = 0; i < 20; i++) {
        const rs = await F.misRegalos().catch(() => []);
        if (rs.some((r) => !r.usado && Date.parse(r.creado) > antes)) {
          abrir("ajustes"); await pintarRegalos();
          aviso("¡Listo! Copiá el link de regalo y mandáselo a quien quieras. Sirve una sola vez.", 9000);
          return;
        }
        await new Promise((r) => setTimeout(r, 2500));
      }
      aviso("Mercado Pago está tardando en avisar. En unos minutos el link aparece en Tu cuenta.", 9000);
      return;
    }
    if (F.tieneAcceso()) { aviso("¡Listo! Tenés el libro completo.", 3500); return; }
    if (estado === "pendiente") { aviso("Tu pago quedó pendiente. Cuando se acredite, el libro se abre solo en esta cuenta.", 7000); return; }
    // Aprobado: el aviso de Mercado Pago puede tardar unos segundos en llegar.
    aviso("Pago aprobado. Abriendo tu libro…", 0);
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      if (await F.revisarCompra().catch(() => false)) { location.reload(); return; }
    }
    aviso("Mercado Pago está tardando en avisar. En unos minutos recargá la página: el libro se abre solo.", 9000);
  }

  // ---------- controles ----------
  $("sig").addEventListener("click", siguiente);
  $("ant").addEventListener("click", anterior);
  let toque = null, deslizo = false;
  libro.addEventListener("pointerdown", (e) => { toque = { x: e.clientX, y: e.clientY }; deslizo = false; });
  libro.addEventListener("pointerup", (e) => {
    if (!toque) return;
    const dx = e.clientX - toque.x, dy = e.clientY - toque.y;
    if (!String(getSelection()) && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { deslizo = true; dx < 0 ? siguiente() : anterior(); }
    toque = null;
  });
  libro.addEventListener("click", (e) => {
    if (deslizo) { deslizo = false; return; }
    const panel = e.target.closest("[data-ir-panel]");
    if (panel) { e.preventDefault(); abrir(panel.dataset.irPanel); return; }
    const cb = e.target.closest("[data-comprar]");
    if (cb) { e.preventDefault(); iniciarCompra(cb); return; }
    const rg = e.target.closest("[data-regalar]");
    if (rg) { e.preventDefault(); iniciarCompra(null, true); return; }
    const mk = e.target.closest("mark.subr");
    if (mk && !String(getSelection())) { abrirPop(mk); return; }
    if (!pop.hidden) { cerrarPop(); return; }
    if (e.target.closest("a,button,summary,details,pre,table,input")) return;
    if (String(getSelection())) return;
    const r = libro.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    if (x > 0.68) siguiente(); else if (x < 0.32) anterior();
  });
  document.addEventListener("keydown", (e) => {
    if (dlg.open || e.target.closest?.("input,textarea")) return;
    if (document.querySelector(".panel.abierto")) { if (e.key === "Escape") cerrarPaneles(); return; }
    if (e.key === "Escape") { cerrarPop(); ocultarHerr(); return; }
    if (["ArrowRight", "PageDown"].includes(e.key) || (e.key === " " && !e.shiftKey)) { e.preventDefault(); siguiente(); }
    if (["ArrowLeft", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey)) { e.preventDefault(); anterior(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); abrir("buscar"); }
  });
  vista.addEventListener("scroll", () => (vista.scrollLeft = 0));
  flujo.addEventListener("focusin", (e) => {
    const v = Math.floor(Math.floor(xFlujo(e.target.getBoundingClientRect()) / paso()) / st.cols);
    if (v !== st.view && v >= 0) { st.view = v; pintar(false); }
  });
  flujo.addEventListener("toggle", () => { const v = st.view; paginar(); st.view = v; pintar(false); }, true);
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(repaginar, 120); });
  window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h !== secs[st.idx].id) irA(h); });

  // ---------- arranque ----------
  (async () => {
    try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]); } catch {}
    await F.listo;
    listarCapitulos(); pintarCuenta();
    let g = null; try { g = JSON.parse(localStorage.getItem("ha-lectura")); } catch {}
    try {
      const remoto = await F.traerDatos();
      if (remoto) {
        if (mezclar(remoto)) subirDatos();
        if (remoto.lectura && (!g || (remoto.lectura.t || 0) > (g.t || 0))) g = remoto.lectura;
      }
    } catch {}
    listarMarcas();
    const h = location.hash.slice(1);
    const existe = (id) => secs.some((c) => c.id === id);
    if (h && existe(h)) await irA(h, g && g.id === h ? g.frac : 0);
    else if (g && existe(g.id)) await irA(g.id, g.frac);
    else await cargar(0, 0);
    const q = new URLSearchParams(location.search);
    if (q.get("regalo")) {
      try { localStorage.setItem("ha-regalo", q.get("regalo").trim().slice(0, 40)); } catch {}
      history.replaceState(null, "", location.pathname + location.hash);
    }
    let regalo = null; try { regalo = localStorage.getItem("ha-regalo"); } catch {}
    if (regalo && F.tieneAcceso()) { try { localStorage.removeItem("ha-regalo"); } catch {} regalo = null; }
    if (regalo) recibirRegalo(regalo);
    else if (q.get("pago")) volvioDelPago(q.get("pago"), q.get("tipo") === "regalo");
    else if (ventaAbierta() && (q.has("regalar") || (F.sesion() && localStorage.getItem("ha-comprar") === "regalo"))) {
      if (q.has("regalar")) history.replaceState(null, "", location.pathname + location.hash);
      iniciarCompra(null, true);
    }
    else if (!F.tieneAcceso() && ventaAbierta() && (q.has("comprar") || (F.sesion() && localStorage.getItem("ha-comprar")))) {
      if (q.has("comprar")) history.replaceState(null, "", location.pathname + location.hash);
      iniciarCompra();
    }
    const ay = $("ayuda");
    if (localStorage.getItem("ha-ayuda2")) ay.remove();
    else { setTimeout(() => (ay.style.opacity = "0"), 4500); setTimeout(() => ay.remove(), 5300); localStorage.setItem("ha-ayuda2", "1"); }
  })();
})();
