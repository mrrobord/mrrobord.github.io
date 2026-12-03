// La terminal de entrada. Todo lo que escriben acá queda en el navegador: no se manda a ningún lado.
(function () {
  const salida = document.getElementById("salida");
  const form = document.getElementById("linea");
  const cmd = document.getElementById("cmd");
  const CFG = window.CONFIG || {};
  const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const historial = []; let pos = 0;

  function linea(html, clase) {
    const d = document.createElement("div");
    if (clase) d.className = clase;
    d.innerHTML = html;
    salida.appendChild(d);
    salida.scrollTop = salida.scrollHeight;
    return d;
  }
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  async function tipear(texto, clase, vel) {
    const d = linea("", clase);
    if (reducir) { d.textContent = texto; return; }
    for (const ch of texto) { d.textContent += ch; salida.scrollTop = salida.scrollHeight; await new Promise((r) => setTimeout(r, vel || 32)); }
  }
  const pausa = (ms) => new Promise((r) => setTimeout(r, reducir ? 0 : ms));

  const ir = (sel) => document.querySelector(sel).scrollIntoView({ behavior: reducir ? "auto" : "smooth" });

  const comandos = {
    help() {
      linea(`comandos:
  <b>leer</b>       abrir el prólogo y los primeros capítulos, gratis
  <b>indice</b>     qué hay adentro
  <b>comprar</b>    conseguir el libro completo
  <b>whoami</b>     quién sos
  <b>ls</b>         qué hay acá
  <b>clear</b>      limpiar la pantalla`);
    },
    leer() { linea("abriendo el prólogo...", "tenue"); setTimeout(() => (location.href = "leer/"), reducir ? 0 : 500); },
    indice() { ir("#indice"); },
    comprar() {
      if (CFG.VENTA) { linea("abriendo el pago...", "tenue"); setTimeout(() => (location.href = "leer/?comprar=1"), 500); }
      else { linea("la venta abre muy pronto. Mientras tanto, <a href=\"leer/\">leé el prólogo</a>."); ir("#comprar"); }
    },
    whoami() { linea("invitado. Por ahora."); },
    id() { linea("uid=1000(invitado) gid=1000(invitado) grupos=1000(invitado),27(curiosos)"); },
    pwd() { linea("/home/invitado"); },
    ls(a) {
      if (a.includes("-a") || a.includes("-la") || a.includes("-al")) linea(".  ..  .secreto  leeme.txt  capitulos/");
      else linea("leeme.txt  capitulos/");
    },
    cat(a) {
      const f = a[0] || "";
      if (f === "leeme.txt") linea("Nadie te enseña de verdad cómo se entra a un sistema.\nEste libro sí. Y te enseña a cuidarlo.\nProbá: <b>leer</b>");
      else if (f === ".secreto") linea("cat: .secreto: Permiso denegado\n<span class=\"tenue\">Los que leen el código fuente llegan más lejos.</span>");
      else if (!f) linea("cat: falta el nombre del archivo");
      else linea(`cat: ${esc(f)}: No existe el archivo o el directorio`);
    },
    cd(a) { if ((a[0] || "").startsWith("cap")) comandos.indice(); else linea("acá no hay a dónde ir. Probá <b>leer</b>."); },
    sudo() { linea("invitado no está en el archivo sudoers. Este incidente será reportado.\n<span class=\"tenue\">(Mentira. Pero en un sistema de verdad, sí.)</span>"); },
    uno() { linea("Hacer. Pero del lado correcto.", "rojo"); },
    cero() { linea("Cero también es una respuesta. Pero no es la nuestra."); },
    exit() { linea("No hay salida, amigo. Solo otra puerta."); },
    hack() { linea("Eso es lo que te vendieron las películas. Empezá por <b>leer</b>."); },
    nmap() { linea("Ni se te ocurra escanear lo que no es tuyo. Capítulo 2.1 del libro: la regla que te mantiene fuera de la cárcel."); },
    rm() { linea("Lindo intento. Acá no hay nada que borrar. En tu laboratorio, hacé lo que quieras."); },
    clear() { salida.innerHTML = ""; },
    hola() { linea("Hola, amigo."); },
    echo(a) { linea(esc(a.join(" "))); },
    date() { linea(new Date().toString()); },
  };
  comandos.indice.alias = ["capitulos"];
  const alias = { capitulos: "indice", "índice": "indice", ayuda: "help", "?": "help", comprarlo: "comprar", leelo: "leer", cls: "clear" };

  function ejecutar(texto) {
    const t = texto.trim();
    linea(`<span class="rojo">invitado@hola-amigo:~$</span> ${esc(t)}`);
    if (!t) return;
    historial.push(t); pos = historial.length;
    const [c0, ...args] = t.split(/\s+/);
    const c = alias[c0.toLowerCase()] || c0.toLowerCase();
    if (c === "sudo" || c0 === "sudo") return comandos.sudo();
    if (comandos[c]) return comandos[c](args);
    linea(`${esc(c0)}: comando no encontrado. Probá <b>help</b>.`);
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); ejecutar(cmd.value); cmd.value = ""; });
  cmd.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" && pos > 0) { pos--; cmd.value = historial[pos]; e.preventDefault(); }
    if (e.key === "ArrowDown") { pos = Math.min(historial.length, pos + 1); cmd.value = historial[pos] || ""; e.preventDefault(); }
  });
  document.querySelectorAll(".chips button").forEach((b) => b.addEventListener("click", () => ejecutar(b.dataset.cmd)));
  document.getElementById("term").addEventListener("click", (e) => { if (!e.target.closest("button,a")) cmd.focus({ preventScroll: true }); });

  // índice de partes (sale de datos.js)
  const L = window.LIBRO;
  const cont = document.getElementById("partes");
  if (L && cont) {
    cont.innerHTML = L.partes.map((p) => `
      <details class="parte">
        <summary><span class="num">${p.parte.replace("Parte ", "Parte&nbsp;")}</span><span class="nom">${esc(p.nombre)}</span><span class="cant">${p.caps.length} cap.</span></summary>
        <ol>${p.caps.map((c) => `<li><span class="n">${c.n}</span><span>${c.libre ? `<a href="leer/#cap${c.n}">${esc(c.t)}</a>` : esc(c.t)}</span>${c.libre ? '<span class="libre">gratis</span>' : ""}</li>`).join("")}</ol>
      </details>`).join("");
  }

  // compra
  if (CFG.VENTA) {
    const b = document.querySelector("[data-pago]");
    b.href = "leer/?comprar=1"; b.textContent = "Comprar"; b.removeAttribute("aria-disabled");
  }
  const pr = document.querySelector("[data-precio]");
  if (CFG.PRECIO_LANZAMIENTO && CFG.PRECIO_LISTA)
    pr.innerHTML = `<s>${CFG.PRECIO_LISTA}</s> <b class="lanz">${CFG.PRECIO_LANZAMIENTO}</b> precio de lanzamiento`;
  else if (CFG.PRECIO_LISTA) pr.innerHTML = `<b class="lanz">${CFG.PRECIO_LISTA}</b>`;

  // para los que abren la consola
  console.log("%cHola, amigo.", "font:700 22px monospace;color:#E4231F");
  console.log("%cSi abriste la consola, vas bien. Ahora mirá el código fuente: ahí no hay nada escondido. Casi.", "font:13px monospace;color:#8ea6c2");

  // bienvenida
  (async () => {
    await pausa(350);
    const g = linea("", "grande");
    if (reducir) g.textContent = "Hola, amigo.";
    else for (const ch of "Hola, amigo.") { g.textContent += ch; await pausa(75); }
    await pausa(500);
    await tipear("¿Sos un uno o un cero?", "", 38);
    await pausa(300);
    linea("Escribí <b>help</b> o tocá un comando.", "tenue");
  })();
})();
