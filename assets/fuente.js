// De dónde sale el texto del libro y quién está leyendo.
// - Prólogo y capítulos gratis: vienen dentro de leer/index.html.
// - El resto: lo guarda Supabase en un almacenamiento privado y solo lo entrega
//   a cuentas con la compra aprobada (lo controla la base, no este archivo).
//   En este repositorio público no hay ni una línea del libro completo.
window.FUENTE = (function () {
  const L = window.LIBRO || { secciones: [] }, CFG = window.CONFIG || {};
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const cache = new Map();          // solo en memoria: al cerrar la pestaña, se va
  const sb = CFG.SUPABASE_URL && window.supabase
    ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, { auth: { persistSession: true, detectSessionInUrl: true } })
    : null;

  // ---- modo de prueba, solo en la compu del autor ----
  // "real": cuenta de verdad (Supabase) · "visitante" · "cuenta" (sin compra) · "lector" (compró, libro local)
  function modoPrueba() { return local ? localStorage.getItem("ha-prueba") || "real" : null; }
  const simulado = () => local && modoPrueba() !== "real";
  const PRUEBA_EMAIL = "lector.de.prueba@ejemplo.com";

  let ses = null, acceso = false;
  const listo = (async () => {
    if (simulado()) {
      const m = modoPrueba();
      ses = m === "cuenta" || m === "lector" ? { email: PRUEBA_EMAIL } : null;
      acceso = m === "lector";
      return;
    }
    if (!sb) return;
    try {
      const { data } = await sb.auth.getSession();
      if (data.session) {
        ses = { email: data.session.user.email, id: data.session.user.id };
        const r = await sb.rpc("tiene_libro");
        acceso = r.data === true;
      }
    } catch (e) { console.warn("cuenta:", e); }
  })();

  function sesion() { return ses; }
  function tieneAcceso() { return acceso; }
  function esLibre(id) { return !!L.secciones.find((s) => s.id === id && s.libre); }

  async function bajar(nombre) {
    if (simulado()) {
      const r = await fetch(`/privado/${nombre === "busqueda.json" ? "" : "secciones/"}${nombre}`, { cache: "no-store" });
      if (!r.ok) throw new Error("No se pudo cargar " + nombre);
      return r.text();
    }
    const { data, error } = await sb.storage.from("libro").download(nombre);
    if (error) throw error;
    return data.text();
  }

  async function seccion(id) {
    if (esLibre(id)) return document.getElementById("t-" + id).innerHTML;
    if (!acceso) { const e = new Error("bloqueado"); e.bloqueado = true; throw e; }
    if (!cache.has(id)) {
      const p = bajar(id + ".html");
      cache.set(id, p); p.catch(() => cache.delete(id));
    }
    return cache.get(id);
  }

  let indice = null;
  async function textosParaBuscar() {
    if (acceso) {
      if (!indice) { indice = bajar("busqueda.json").then(JSON.parse); indice.catch(() => (indice = null)); }
      return indice;
    }
    return L.secciones.filter((s) => s.libre).map((s) => {
      const d = document.createElement("div"); d.innerHTML = document.getElementById("t-" + s.id).innerHTML;
      return { id: s.id, texto: d.textContent.replace(/\s+/g, " ") };
    });
  }

  // ---- cuenta ----
  async function entrar(email) {
    if (!sb) throw new Error("Las cuentas todavía no están activas.");
    const vuelta = location.origin + location.pathname;
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: vuelta, shouldCreateUser: true } });
    if (error) throw error;
  }
  // El mismo mail trae un código: sirve para entrar desde otro dispositivo (mail en el celu, libro en la compu).
  async function entrarConCodigo(email, codigo) {
    if (!sb) throw new Error("Las cuentas todavía no están activas.");
    const { error } = await sb.auth.verifyOtp({ email, token: codigo, type: "email" });
    if (error) throw error;
  }
  async function salir() { if (sb) await sb.auth.signOut(); }

  // ---- compra ----
  // Pide a la función del servidor el link de Mercado Pago. El precio lo pone el servidor, no esta página.
  // regalo = true: se paga un link de regalo para otra persona; el libro NO se abre en esta cuenta.
  async function comprar(regalo = false) {
    if (simulado()) throw new Error("En modo de prueba no se cobra: pasá a «Cuenta real» en Ajustes.");
    if (!sb || !ses) { const e = new Error("sin cuenta"); e.sinCuenta = true; throw e; }
    const { data, error } = await sb.functions.invoke("crear-pago", { body: { volver: location.origin + location.pathname, origen: window.ORIGEN || "", regalo: !!regalo } });
    if (error) {
      let m = "";
      try { m = (await error.context.json()).error; } catch {}
      throw new Error(m || "No se pudo abrir Mercado Pago. Probá en un rato.");
    }
    return data; // { url } o { ya: true }
  }
  // Canjear un link de regalo: la base agrega este email a las cortesías (una vez por código).
  async function canjearRegalo(codigo) {
    if (!sb || !ses) throw new Error("Entrá con tu email primero.");
    const { error } = await sb.rpc("canjear_regalo", { p_codigo: codigo });
    if (error) throw new Error(error.message);
  }
  // Los links de regalo que compró esta cuenta: [{ codigo, creado, usado }]
  async function misRegalos() {
    if (!sb || !ses || simulado()) return [];
    const { data, error } = await sb.rpc("mis_regalos");
    if (error) { console.warn("mis regalos:", error.message); return []; }
    return data || [];
  }
  // Después de pagar: ¿ya llegó el aviso de Mercado Pago?
  async function revisarCompra() {
    if (!sb || !ses || simulado()) return acceso;
    const r = await sb.rpc("tiene_libro");
    acceso = r.data === true;
    return acceso;
  }
  // Al entrar o salir desde OTRA pestaña (o al volver del link del mail en esta), recargar con el estado nuevo.
  // Ojo: Supabase avisa "SIGNED_IN" también al abrir la página con la sesión guardada; por eso se compara
  // contra lo que ya se sabía, y solo después de terminar de arrancar.
  let arrancado = false;
  listo.then(() => (arrancado = true));
  if (sb) sb.auth.onAuthStateChange((ev, s) => {
    if (!arrancado) return;
    const hay = !!(s && s.user);
    if (hay !== !!ses && (ev === "SIGNED_IN" || ev === "SIGNED_OUT")) setTimeout(() => location.reload(), 50);
  });

  // ---- tus marcas y por dónde vas, en la nube ----
  async function traerDatos() {
    if (!sb || !ses || simulado()) return null;
    const { data } = await sb.from("lectores").select("marcas, lectura").eq("user_id", ses.id).maybeSingle();
    return data;
  }
  let tGuardar, pendiente = null;
  function guardarDatos(marcas, lectura) {
    if (!sb || !ses || simulado()) return;
    pendiente = { user_id: ses.id, marcas, lectura, actualizado: new Date().toISOString() };
    clearTimeout(tGuardar);
    tGuardar = setTimeout(async () => {
      const fila = pendiente; pendiente = null;
      const { error } = await sb.from("lectores").upsert(fila);
      if (error) console.warn("no se guardaron las marcas:", error.message);
    }, 1500);
  }

  return { local, modoPrueba, listo, sesion, tieneAcceso, esLibre, seccion, textosParaBuscar, entrar, entrarConCodigo, salir, comprar, misRegalos, revisarCompra, canjearRegalo, traerDatos, guardarDatos, activo: !!sb };
})();
