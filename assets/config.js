// Lo único que hay que tocar para vender.
// VENTA:              true = botón "Comprar" activo (cobra Mercado Pago). false = "La venta abre muy pronto".
// PRECIO_LISTA:       el precio normal (solo para mostrar).
// PRECIO_LANZAMIENTO: el precio de lanzamiento (solo para mostrar). Vacío = se muestra solo el de lista.
// OJO: lo que se COBRA no sale de acá: es el secreto PRECIO de las funciones en Supabase.
// Cuando termine el lanzamiento: vaciá PRECIO_LANZAMIENTO y cambiá PRECIO en Supabase a 54900.
// HOTMART_URL:        link de pago de Hotmart para quien compra desde fuera de Argentina. Vacío = no se muestra el botón.
// SUPABASE_URL / SUPABASE_KEY: el servidor de cuentas. La clave "publishable" está hecha para ir en la web:
// por sí sola no abre nada; lo que cada cuenta puede ver lo deciden las reglas de la base.
window.CONFIG = {
  VENTA: true,
  PRECIO_LISTA: "$54.900",
  PRECIO_LANZAMIENTO: "$44.900",
  LANZAMIENTO_HASTA: "31/12", // fecha de fin del precio de lanzamiento (solo para mostrar). Vacío = sin fecha.
  HOTMART_URL: "https://pay.hotmart.com/C108971359K?off=34p3xwur",
  SUPABASE_URL: "https://avncnifhsdsortxhxbbf.supabase.co",
  SUPABASE_KEY: "sb_publishable_fEZ4NJ83QvXqVn8n1lHevA_IIgcYhUB"
};

// De qué tuit llegó cada compra: los links de X llevan ?de=algo (ej. mrrobord.com/?de=whatsapp).
// Se guarda 30 días en este navegador y viaja con la compra (Mercado Pago: columna compras.origen;
// Hotmart: parámetro src, que se ve en sus reportes). Solo letras, números y guiones.
window.ORIGEN = (function () {
  const ok = (v) => /^[a-z0-9-]{1,40}$/.test(v || "");
  try {
    const de = (new URLSearchParams(location.search).get("de") || "").toLowerCase();
    if (ok(de)) { localStorage.setItem("origen", JSON.stringify({ v: de, t: Date.now() })); return de; }
    const g = JSON.parse(localStorage.getItem("origen") || "null");
    if (g && ok(g.v) && Date.now() - g.t < 30 * 864e5) return g.v;
  } catch { /* sin localStorage: sin origen */ }
  return "";
})();
window.hotmartURL = () => window.CONFIG.HOTMART_URL + (window.ORIGEN ? "&src=" + window.ORIGEN : "");
