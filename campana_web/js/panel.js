/* ==========================================================================
   Panel interno · Elecciones al Concejo de Bogotá 2027
   Lee las mismas claves de localStorage que la aplicación de campaña.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- Credenciales (PBKDF2-SHA256) ---------- */
  var AUTH = {
    usuario: 'coordinacion',
    salt: '02c67b541a5aab65b727b6160243670c',
    hash: '8cc1fba41ddc52ca608372fbe6404e392ef4691b936df985467542ff6ea8d056',
    iteraciones: 210000
  };

  var CLAVES = {
    simpatizantes: 'kv_simpatizantes_v1',
    meta: 'kv_meta_simpatizantes_v1',
    agenda: 'kv_agenda_propuestas_v1',
    firmas: 'kv_firmas_avance_v1',
    difusion: 'kv_difusion_v1',
    ia: 'kv_ia_bitacora_v1',
    respaldoMeta: 'kv_respaldo_meta_v1',
    sesion: 'kv_panel_sesion_v1',
    intentos: 'kv_panel_intentos_v1'
  };

  var DURACION_SESION = 4 * 60 * 60 * 1000; /* 4 horas */
  var MAX_INTENTOS = 5;
  var BLOQUEO_MS = 60 * 1000;
  var TAMANO_PAGINA = 10;

  var PALETA = ['#CE1126', '#D9AE00', '#231F20', '#1F7A4D', '#7A5C00', '#A00D1E', '#6B645C', '#24506B', '#C98A00'];

  /* ---------- Utilidades ---------- */
  function $(id) { return document.getElementById(id); }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function norm(v) {
    return String(v == null ? '' : v)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().trim();
  }

  function fmt(n) {
    var v = Number(n);
    if (!isFinite(v)) v = 0;
    return Math.round(v).toLocaleString('es-CO');
  }

  function pct(n) {
    var v = Number(n);
    if (!isFinite(v) || v <= 0) return '0%';
    return v.toLocaleString('es-CO', { maximumFractionDigits: 1 }) + '%';
  }

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  function leerJSON(clave, porDefecto) {
    try {
      var raw = localStorage.getItem(clave);
      if (raw == null) return porDefecto;
      var v = JSON.parse(raw);
      return v == null ? porDefecto : v;
    } catch (e) { return porDefecto; }
  }

  function leerNumero(clave, porDefecto) {
    var n = parseInt(localStorage.getItem(clave) || '', 10);
    return isFinite(n) && n > 0 ? n : porDefecto;
  }

  function aFecha(v) {
    if (!v) return null;
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
    var s = String(v);
    var d = s.length <= 10 ? new Date(s + 'T12:00:00') : new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function claveDia(d) {
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function fechaCorta(v) {
    var d = aFecha(v);
    if (!d) return '—';
    return String(d.getDate()).padStart(2, '0') + ' ' + MESES[d.getMonth()] + ' ' + d.getFullYear();
  }

  function descargar(nombre, contenido, tipo) {
    var blob = new Blob([contenido], { type: tipo || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  function hoyClave() { return claveDia(new Date()); }

  /* ---------- Datos de la campaña ---------- */
  var APP = window.APP_DATA || {};
  var LOCALIDADES = Array.isArray(APP.localidades) ? APP.localidades.slice() : [];
  var LOC_POR_ID = {};
  LOCALIDADES.forEach(function (l) { LOC_POR_ID[l.id] = l; });
  var TOTAL_CENSO = LOCALIDADES.reduce(function (a, l) { return a + (Number(l.censo) || 0); }, 0);

  var FIRMAS_CFG = APP.firmas || {};
  var FIRMAS_DEF = {
    censo: Number(FIRMAS_CFG.censo2027Default) || 6250000,
    divisor: Number(FIRMAS_CFG.divisorDefault) === 44 ? 44 : 45,
    margen: Math.round((Number(FIRMAS_CFG.margenDefault) || 0.2) * 100),
    recolectadas: 0,
    validez: Math.round((Number(FIRMAS_CFG.tasaValidezDefault) || 0.85) * 100),
    ritmo: 50
  };
  var PORCENTAJE_FIRMAS = Number(FIRMAS_CFG.porcentajeFirmas) || 0.2;
  var TOPE_FIRMAS = Number(FIRMAS_CFG.topeFirmas) || 50000;
  var CIERRE_FIRMAS = aFecha('2027-07-31T23:59:59-05:00');

  var CANALES = (APP.difusion && Array.isArray(APP.difusion.canales)) ? APP.difusion.canales : [];
  var CANAL_NOMBRE = {};
  CANALES.forEach(function (c) { CANAL_NOMBRE[c.id] = c.nombre; });
  CANAL_NOMBRE.directo = 'Directo';

  var DATOS = {
    sims: [],
    meta: 1000,
    agenda: [],
    firmas: Object.assign({}, FIRMAS_DEF)
  };

  var FILTRO = { texto: '', localidad: '', tipo: '', visibles: TAMANO_PAGINA };
  var temporizadorSesion = null;
  var filtrosListos = false;

  /* ---------- Autenticación ---------- */
  function hexABytes(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  function bytesAHex(bytes) {
    return Array.prototype.map.call(bytes, function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  function iguales(a, b) {
    if (a.length !== b.length) return false;
    var dif = 0;
    for (var i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return dif === 0;
  }

  function derivarClave(clave) {
    if (!window.crypto || !window.crypto.subtle) {
      return Promise.reject(new Error('Este navegador no permite validar el acceso. Abre el panel desde HTTPS o desde localhost.'));
    }
    var enc = new TextEncoder();
    return window.crypto.subtle.importKey('raw', enc.encode(clave), 'PBKDF2', false, ['deriveBits'])
      .then(function (base) {
        return window.crypto.subtle.deriveBits({
          name: 'PBKDF2',
          salt: hexABytes(AUTH.salt),
          iterations: AUTH.iteraciones,
          hash: 'SHA-256'
        }, base, 256);
      })
      .then(function (bits) { return bytesAHex(new Uint8Array(bits)); });
  }

  function leerIntentos() {
    var v = leerJSON(CLAVES.intentos, {});
    return {
      fallos: Number(v.fallos) || 0,
      bloqueadoHasta: Number(v.bloqueadoHasta) || 0
    };
  }

  function guardarIntentos(v) {
    try { localStorage.setItem(CLAVES.intentos, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ }
  }

  function mostrarError(texto) {
    var el = $('acceso-error');
    if (!el) return;
    if (!texto) {
      el.textContent = '';
      el.hidden = true;
      return;
    }
    el.textContent = texto;
    el.hidden = false;
  }

  function leerSesion() {
    try {
      var s = JSON.parse(sessionStorage.getItem(CLAVES.sesion) || '{}');
      if (!s || !s.exp || Number(s.exp) <= Date.now()) return null;
      return s;
    } catch (e) { return null; }
  }

  function guardarSesion() {
    try {
      sessionStorage.setItem(CLAVES.sesion, JSON.stringify({
        usuario: AUTH.usuario,
        exp: Date.now() + DURACION_SESION
      }));
    } catch (e) { /* sesión solo en memoria */ }
  }

  function borrarSesion() {
    try { sessionStorage.removeItem(CLAVES.sesion); } catch (e) { /* nada */ }
  }

  function programarCierre() {
    clearTimeout(temporizadorSesion);
    var s = leerSesion();
    if (!s) return;
    var resta = Number(s.exp) - Date.now();
    if (resta <= 0) { cerrarSesion(true); return; }
    temporizadorSesion = setTimeout(function () { cerrarSesion(true); }, Math.min(resta, 2147483647));
  }

  function iniciarSesion() {
    var usuario = ($('usuario').value || '').trim();
    var clave = $('clave').value || '';
    var boton = $('btn-acceder');

    mostrarError('');

    if (!usuario || !clave) {
      mostrarError('Escribe tu usuario y tu contraseña.');
      return;
    }

    var intentos = leerIntentos();
    var ahora = Date.now();
    if (intentos.bloqueadoHasta > ahora) {
      var seg = Math.ceil((intentos.bloqueadoHasta - ahora) / 1000);
      mostrarError('Demasiados intentos fallidos. Espera ' + seg + ' segundo' + (seg === 1 ? '' : 's') + ' e inténtalo de nuevo.');
      return;
    }

    boton.disabled = true;
    boton.textContent = 'Verificando…';

    derivarClave(clave)
      .then(function (hash) {
        if (iguales(usuario.toLowerCase(), AUTH.usuario) && iguales(hash, AUTH.hash)) {
          guardarIntentos({ fallos: 0, bloqueadoHasta: 0 });
          guardarSesion();
          $('clave').value = '';
          abrirPanel();
          return;
        }

        intentos.fallos = (intentos.fallos || 0) + 1;
        if (intentos.fallos >= MAX_INTENTOS) {
          intentos.fallos = 0;
          intentos.bloqueadoHasta = Date.now() + BLOQUEO_MS;
          guardarIntentos(intentos);
          mostrarError('Demasiados intentos fallidos. El acceso se bloqueó por 1 minuto.');
        } else {
          guardarIntentos(intentos);
          var restantes = MAX_INTENTOS - intentos.fallos;
          mostrarError('Usuario o contraseña incorrectos. Te quedan ' + restantes + ' intento' + (restantes === 1 ? '' : 's') + '.');
        }
      })
      .catch(function (err) {
        mostrarError(err && err.message ? err.message : 'No se pudo verificar el acceso. Inténtalo de nuevo.');
      })
      .then(function () {
        boton.disabled = false;
        boton.textContent = 'Ingresar al panel';
      });
  }

  function abrirPanel() {
    var login = $('pantalla-acceso');
    var panel = $('panel');
    if (login) login.hidden = true;
    if (panel) panel.hidden = false;
    document.body.classList.remove('sin-sesion');
    cargarDatos();
    renderTodo();
    programarCierre();
    window.scrollTo(0, 0);
  }

  function cerrarSesion(porExpiracion) {
    borrarSesion();
    clearTimeout(temporizadorSesion);
    var panel = $('panel');
    var login = $('pantalla-acceso');
    if (panel) panel.hidden = true;
    if (login) login.hidden = false;
    document.body.classList.add('sin-sesion');
    var form = $('form-acceso');
    if (form) form.reset();
    mostrarError(porExpiracion ? 'La sesión expiró. Vuelve a ingresar para continuar.' : '');
    var usuario = $('usuario');
    if (usuario) setTimeout(function () { usuario.focus(); }, 60);
  }

  /* ---------- Carga y normalización de datos ---------- */
  function cargarDatos() {
    var sims = leerJSON(CLAVES.simpatizantes, []);
    DATOS.sims = Array.isArray(sims) ? sims.filter(function (s) { return s && typeof s === 'object'; }) : [];
    DATOS.meta = leerNumero(CLAVES.meta, (APP.simpatizantes && APP.simpatizantes.metaDefault) || 1000);

    var agenda = leerJSON(CLAVES.agenda, []);
    DATOS.agenda = Array.isArray(agenda) ? agenda.filter(function (a) { return a && typeof a === 'object' && a.titulo; }) : [];

    DATOS.firmas = normalizarFirmas(leerJSON(CLAVES.firmas, {}));
  }

  function normalizarFirmas(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var num = function (v) { var n = Number(v); return isFinite(n) ? n : 0; };
    return {
      censo: num(raw.censo) > 0 ? Math.round(num(raw.censo)) : FIRMAS_DEF.censo,
      divisor: num(raw.divisor) === 44 ? 44 : 45,
      margen: raw.margen != null ? clamp(Math.round(num(raw.margen)), 0, 40) : FIRMAS_DEF.margen,
      recolectadas: Math.max(0, Math.round(num(raw.recolectadas))),
      validez: raw.validez != null ? clamp(Math.round(num(raw.validez)), 1, 100) : FIRMAS_DEF.validez,
      ritmo: raw.ritmo != null ? Math.max(0, Math.round(num(raw.ritmo))) : FIRMAS_DEF.ritmo
    };
  }

  function calcFirmas() {
    var st = DATOS.firmas;
    var minRaw = Math.ceil(Number(st.censo) * PORCENTAJE_FIRMAS / Number(st.divisor));
    var min = Math.min(minRaw, TOPE_FIRMAS);
    var objetivo = Math.min(Math.ceil(min * (1 + Number(st.margen) / 100)), TOPE_FIRMAS);
    var validas = Math.round(Number(st.recolectadas) * Number(st.validez) / 100);
    var avance = objetivo > 0 ? (validas / objetivo) * 100 : 0;
    var faltan = Math.max(0, objetivo - validas);
    var dias = CIERRE_FIRMAS ? Math.max(0, Math.ceil((CIERRE_FIRMAS.getTime() - Date.now()) / 86400000)) : 0;
    var porDia = dias > 0 ? Math.ceil(faltan / dias) : faltan;
    return {
      minimo: min,
      objetivo: objetivo,
      validas: validas,
      avance: avance,
      faltan: faltan,
      dias: dias,
      porDia: porDia
    };
  }

  function contarPorLocalidad() {
    var mapa = {};
    LOCALIDADES.forEach(function (l) { mapa[l.id] = 0; });
    DATOS.sims.forEach(function (s) {
      if (s.localidad && mapa[s.localidad] != null) mapa[s.localidad] += 1;
    });
    return mapa;
  }

  function nombreLocalidad(id) {
    if (id === 'bogota') return 'Bogotá (general)';
    return LOC_POR_ID[id] ? LOC_POR_ID[id].nombre : (id || 'Sin localidad');
  }

  function nombreCanal(id) {
    if (!id) return 'Directo';
    if (CANAL_NOMBRE[id]) return CANAL_NOMBRE[id];
    return String(id).charAt(0).toUpperCase() + String(id).slice(1);
  }

  /* ---------- Render ---------- */
  function renderTodo() {
    renderFecha();
    renderAviso();
    renderKpis();
    renderLocalidades();
    renderDias();
    renderTipos();
    renderCanales();
    renderFirmas();
    renderAgenda();
    renderMetas();
    prepararFiltros();
    renderTabla();
    var el = $('actualizado');
    if (el) {
      el.textContent = 'Actualizado: ' + new Date().toLocaleDateString('es-CO', {
        day: '2-digit', month: 'short', year: 'numeric'
      }) + ', ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    }
  }

  function renderFecha() {
    var el = $('fecha-actual');
    if (!el) return;
    var txt = new Date().toLocaleDateString('es-CO', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
    el.textContent = txt.charAt(0).toUpperCase() + txt.slice(1);
  }

  function renderAviso() {
    var aviso = $('aviso-vacio');
    if (!aviso) return;
    var sinDatos = DATOS.sims.length === 0 && DATOS.agenda.length === 0 && DATOS.firmas.recolectadas === 0;
    aviso.hidden = !sinDatos;
  }

  function icono(nombre) {
    var paths = {
      usuarios: '<path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      meta: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
      firma: '<path d="M3 21c3-1 5-2 6-5l4-9c.6-1.4 2.4-1.8 3.4-.8 1 1 .7 2.8-.4 3.7l-5.6 4.6"/><path d="M3 21h18"/>',
      mapa: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
      propuesta: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>',
      calendario: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>'
    };
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[nombre] || '') + '</svg>';
  }

  function kpi(iconoNombre, clase, etiqueta, valor, detalle) {
    return '<article class="kpi kpi--' + clase + '">' +
      '<div class="kpi-icono">' + icono(iconoNombre) + '</div>' +
      '<p class="kpi-label">' + esc(etiqueta) + '</p>' +
      '<p class="kpi-valor">' + valor + '</p>' +
      '<p class="kpi-detalle">' + detalle + '</p>' +
      '</article>';
  }

  function renderKpis() {
    var box = $('kpis');
    if (!box) return;

    var total = DATOS.sims.length;
    var hace7 = Date.now() - 7 * 86400000;
    var nuevos7 = DATOS.sims.filter(function (s) {
      var d = aFecha(s.fecha || s.actualizado);
      return d && d.getTime() >= hace7;
    }).length;

    var avanceMeta = DATOS.meta > 0 ? (total / DATOS.meta) * 100 : 0;
    var faltanMeta = Math.max(0, DATOS.meta - total);
    var firmas = calcFirmas();
    var cobertura = contarPorLocalidad();
    var localesConDatos = LOCALIDADES.filter(function (l) { return (cobertura[l.id] || 0) > 0; }).length;
    var aprobadas = DATOS.agenda.filter(function (a) { return norm(a.estado) === 'aprobada'; }).length;
    var priorizadas = DATOS.agenda.filter(function (a) { return norm(a.estado) === 'priorizada'; }).length;
    var hoy = hoyClave();
    var proximos = DATOS.agenda.filter(function (a) {
      return a.fechaAgenda && String(a.fechaAgenda) >= hoy;
    }).sort(function (a, b) { return String(a.fechaAgenda).localeCompare(String(b.fechaAgenda)); });
    var siguiente = proximos.length ? aFecha(proximos[0].fechaAgenda) : null;

    box.innerHTML = [
      kpi('usuarios', 'rojo', 'Simpatizantes', fmt(total),
        nuevos7 > 0 ? '<b>+' + fmt(nuevos7) + '</b> en los últimos 7 días' : 'Sin registros nuevos en 7 días'),
      kpi('meta', 'amarillo', 'Meta de simpatizantes', fmt(DATOS.meta),
        pct(avanceMeta) + ' de avance · faltan ' + fmt(faltanMeta)),
      kpi('firma', 'rojo', 'Firmas recolectadas', fmt(DATOS.firmas.recolectadas),
        pct(firmas.avance) + ' de la meta · ' + fmt(firmas.validas) + ' válidas est.'),
      kpi('mapa', 'amarillo', 'Cobertura territorial', localesConDatos + ' / ' + LOCALIDADES.length,
        pct(LOCALIDADES.length ? localesConDatos / LOCALIDADES.length * 100 : 0) + ' de las localidades con registros'),
      kpi('propuesta', 'tinta', 'Propuestas de agenda', fmt(DATOS.agenda.length),
        fmt(aprobadas) + (aprobadas === 1 ? ' aprobada' : ' aprobadas') + ' · ' +
        fmt(priorizadas) + (priorizadas === 1 ? ' priorizada' : ' priorizadas')),
      kpi('calendario', 'verde', 'Próximos eventos', fmt(proximos.length),
        siguiente ? 'El más cercano: ' + fechaCorta(siguiente) : 'Sin propuestas con fecha')
    ].join('');
  }

  function renderLocalidades() {
    var box = $('barras-localidad');
    if (!box) return;

    var conteo = contarPorLocalidad();
    var filas = LOCALIDADES.slice().sort(function (a, b) {
      var ca = conteo[a.id] || 0;
      var cb = conteo[b.id] || 0;
      if (cb !== ca) return cb - ca;
      return (a.numero || 0) - (b.numero || 0);
    });
    var max = filas.reduce(function (m, l) { return Math.max(m, conteo[l.id] || 0); }, 0);
    var conDatos = filas.filter(function (l) { return (conteo[l.id] || 0) > 0; }).length;
    var chip = $('chip-cobertura');
    if (chip) chip.textContent = conDatos + ' / ' + LOCALIDADES.length;

    box.innerHTML = filas.map(function (l, i) {
      var n = conteo[l.id] || 0;
      var ancho = max > 0 ? Math.max(n > 0 ? 4 : 0, n / max * 100) : 0;
      var clase = 'barra-fila' + (n === 0 ? ' cero' : '') + (i < 3 && n > 0 ? ' top' : '');
      return '<div class="' + clase + '" title="' + esc(l.nombre + ': ' + n + ' registros') + '">' +
        '<span class="barra-puesto">' + (l.numero || i + 1) + '</span>' +
        '<span class="barra-nombre">' + esc(l.nombre) + '</span>' +
        '<span class="barra-pista"><span class="barra-relleno" style="width:' + ancho.toFixed(2) + '%"></span></span>' +
        '<span class="barra-valor">' + fmt(n) + '</span>' +
        '</div>';
    }).join('');
  }

  function renderDias() {
    var box = $('barras-dias');
    var pie = $('dias-pie');
    if (!box) return;

    var dias = [];
    var ahora = new Date();
    for (var i = 13; i >= 0; i--) {
      var d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - i);
      dias.push({ fecha: d, clave: claveDia(d), total: 0 });
    }
    var indice = {};
    dias.forEach(function (d) { indice[d.clave] = d; });
    DATOS.sims.forEach(function (s) {
      var f = aFecha(s.fecha || s.actualizado);
      if (!f) return;
      var k = claveDia(f);
      if (indice[k]) indice[k].total += 1;
    });
    var max = dias.reduce(function (m, d) { return Math.max(m, d.total); }, 0);
    var total = dias.reduce(function (a, d) { return a + d.total; }, 0);

    box.innerHTML = dias.map(function (d, i) {
      var alto = max > 0 ? Math.max(d.total > 0 ? 4 : 2, d.total / max * 100) : 2;
      var esHoy = i === dias.length - 1;
      return '<div class="dia-col' + (esHoy ? ' hoy' : '') + '" title="' + esc(fechaCorta(d.fecha) + ': ' + d.total + ' registros') + '">' +
        '<span class="dia-barra" style="height:' + alto.toFixed(2) + '%; opacity:' + (d.total > 0 ? 1 : .45) + '"></span>' +
        '<span class="dia-num">' + d.fecha.getDate() + '</span>' +
        '</div>';
    }).join('');

    if (pie) {
      pie.innerHTML = '<span>Últimos 14 días</span><span>' + fmt(total) + ' registro' + (total === 1 ? '' : 's') + '</span>';
    }
  }

  function renderDona(contenedorId, leyendaId, items) {
    var dona = $(contenedorId);
    var leyenda = $(leyendaId);
    if (!dona || !leyenda) return;

    var total = items.reduce(function (a, it) { return a + (Number(it.valor) || 0); }, 0);
    var centro = dona.querySelector('.dona-centro');

    if (total <= 0) {
      dona.style.background = 'conic-gradient(#EFE8D8 0 100%)';
      if (centro) centro.innerHTML = '0<small>registros</small>';
      leyenda.innerHTML = items.map(function (it, i) {
        return '<li><span class="leyenda-dot" style="background:' + PALETA[i % PALETA.length] + '"></span>' +
          '<span class="leyenda-nombre">' + esc(it.etiqueta) + '</span>' +
          '<span class="leyenda-valor">0 <small>0%</small></span></li>';
      }).join('');
      return;
    }

    var acumulado = 0;
    var paradas = items.map(function (it, i) {
      var ini = acumulado / total * 100;
      acumulado += Number(it.valor) || 0;
      var fin = acumulado / total * 100;
      return PALETA[i % PALETA.length] + ' ' + ini.toFixed(3) + '% ' + fin.toFixed(3) + '%';
    });
    dona.style.background = 'conic-gradient(' + paradas.join(', ') + ')';
    if (centro) centro.innerHTML = fmt(total) + '<small>registros</small>';

    leyenda.innerHTML = items.map(function (it, i) {
      var p = total > 0 ? (Number(it.valor) || 0) / total * 100 : 0;
      return '<li><span class="leyenda-dot" style="background:' + PALETA[i % PALETA.length] + '"></span>' +
        '<span class="leyenda-nombre">' + esc(it.etiqueta) + '</span>' +
        '<span class="leyenda-valor">' + fmt(it.valor) + ' <small>' + pct(p) + '</small></span></li>';
    }).join('');
  }

  function renderTipos() {
    var tiposBase = (APP.simpatizantes && Array.isArray(APP.simpatizantes.tipos)) ? APP.simpatizantes.tipos : [];
    var conteo = {};
    DATOS.sims.forEach(function (s) {
      var t = (s.tipo || 'Simpatizante').trim() || 'Simpatizante';
      conteo[t] = (conteo[t] || 0) + 1;
    });
    var etiquetas = tiposBase.slice();
    Object.keys(conteo).forEach(function (t) {
      if (etiquetas.indexOf(t) === -1) etiquetas.push(t);
    });
    if (!etiquetas.length) etiquetas = ['Simpatizante'];
    var items = etiquetas.map(function (t) {
      return { etiqueta: t, valor: conteo[t] || 0 };
    });
    renderDona('dona-tipos', 'leyenda-tipos', items);
  }

  function renderCanales() {
    var conteo = {};
    DATOS.sims.forEach(function (s) {
      var c = (s.canal || 'directo').trim() || 'directo';
      conteo[c] = (conteo[c] || 0) + 1;
    });
    var items = Object.keys(conteo).map(function (c) {
      return { etiqueta: nombreCanal(c), valor: conteo[c], orden: conteo[c] };
    }).sort(function (a, b) { return b.orden - a.orden; });

    if (!items.length) {
      items = (CANALES.length ? CANALES : [{ id: 'directo', nombre: 'Directo' }]).map(function (c) {
        return { etiqueta: c.nombre, valor: 0 };
      });
    }
    renderDona('dona-canales', 'leyenda-canales', items);
  }

  function renderFirmas() {
    var barra = $('firma-barra');
    var etiqueta = $('firma-etiqueta');
    var cifras = $('firma-cifras');
    var chip = $('chip-dias');
    var c = calcFirmas();

    if (barra) barra.style.width = clamp(c.avance, 0, 100).toFixed(2) + '%';
    if (etiqueta) {
      etiqueta.innerHTML = '<b>' + fmt(c.validas) + '</b> firmas válidas estimadas de <b>' + fmt(c.objetivo) +
        '</b> como objetivo (' + pct(c.avance) + '). Mínimo legal calculado: ' + fmt(c.minimo) + '.';
    }
    if (chip) {
      chip.textContent = c.dias > 0 ? c.dias + ' días para el cierre' : 'Plazo de firmas cerrado';
    }
    if (cifras) {
      cifras.innerHTML = [
        ['Recolectadas', fmt(DATOS.firmas.recolectadas)],
        ['Válidas estimadas', fmt(c.validas)],
        ['Meta objetivo', fmt(c.objetivo)],
        ['Faltan', fmt(c.faltan)],
        ['Ritmo necesario', fmt(c.porDia) + ' / día'],
        ['Tasa de validez', pct(DATOS.firmas.validez)]
      ].map(function (fila) {
        return '<div class="firma-cifra"><b>' + fila[1] + '</b><span>' + esc(fila[0]) + '</span></div>';
      }).join('');
    }
  }

  function renderAgenda() {
    var lista = $('agenda-lista');
    var chip = $('chip-propuestas');
    if (!lista) return;

    if (chip) chip.textContent = fmt(DATOS.agenda.length) + ' propuesta' + (DATOS.agenda.length === 1 ? '' : 's');

    var hoy = hoyClave();
    var conFecha = DATOS.agenda.filter(function (a) {
      return a.fechaAgenda && String(a.fechaAgenda) >= hoy;
    }).sort(function (a, b) {
      return String(a.fechaAgenda).localeCompare(String(b.fechaAgenda));
    }).slice(0, 6);

    var items = conFecha;
    var sinFecha = false;

    if (!items.length) {
      items = DATOS.agenda.slice().sort(function (a, b) {
        return String(b.actualizado || b.fecha || '').localeCompare(String(a.actualizado || a.fecha || ''));
      }).slice(0, 5);
      sinFecha = true;
    }

    if (!items.length) {
      lista.innerHTML = '<li class="agenda-vacio">Aún no hay propuestas en la agenda. Regístralas en <em>Construcción de Agenda</em> dentro de la aplicación.</li>';
      return;
    }

    lista.innerHTML = items.map(function (a) {
      var d = sinFecha ? null : aFecha(a.fechaAgenda);
      var dia = d ? String(d.getDate()).padStart(2, '0') : 's/f';
      var mes = d ? MESES_LARGOS[d.getMonth()].slice(0, 3) : 'sin fecha';
      var estado = (a.estado || 'Idea').trim();
      var claseEstado = norm(estado).replace(/\s+/g, '-');
      var meta = [nombreLocalidad(a.localidad), estado ? '<span class="agenda-estado ' + esc(claseEstado) + '">' + esc(estado) + '</span>' : ''];
      if (a.prioridad && norm(a.prioridad) !== 'media') {
        meta.push('<span>Prioridad ' + esc(String(a.prioridad).toLowerCase()) + '</span>');
      }
      return '<li class="agenda-item">' +
        '<div class="agenda-fecha"><span class="dia">' + esc(dia) + '</span><span class="mes">' + esc(mes) + '</span></div>' +
        '<div class="agenda-cuerpo">' +
        '<p class="agenda-titulo">' + esc(a.titulo) + '</p>' +
        '<p class="agenda-meta">' + meta.join('') + '</p>' +
        '</div></li>';
    }).join('');
  }

  function renderMetas() {
    var tbody = $('tabla-territorio');
    if (!tbody) return;

    var c = calcFirmas();
    var conteo = contarPorLocalidad();
    var filas = LOCALIDADES.map(function (l) {
      var exacto = TOTAL_CENSO > 0 ? c.objetivo * (Number(l.censo) || 0) / TOTAL_CENSO : 0;
      return { loc: l, exacto: exacto, meta: Math.round(exacto), sup: conteo[l.id] || 0 };
    });
    var suma = filas.reduce(function (a, f) { return a + f.meta; }, 0);
    var dif = c.objetivo - suma;
    if (dif !== 0) {
      var orden = filas.slice().sort(function (a, b) {
        var fa = a.exacto - Math.floor(a.exacto);
        var fb = b.exacto - Math.floor(b.exacto);
        return dif > 0 ? fb - fa : fa - fb;
      });
      for (var i = 0; i < Math.abs(dif); i++) {
        orden[i % orden.length].meta += dif > 0 ? 1 : -1;
      }
    }

    filas.sort(function (a, b) { return (a.loc.numero || 0) - (b.loc.numero || 0); });
    tbody.innerHTML = filas.map(function (f) {
      var avance = f.meta > 0 ? f.sup / f.meta * 100 : 0;
      var ancho = clamp(avance, 0, 100);
      return '<tr>' +
        '<td>' + esc(f.loc.nombre) + '</td>' +
        '<td class="num">' + fmt(f.meta) + '</td>' +
        '<td class="num">' + fmt(f.sup) + '</td>' +
        '<td class="num"><span class="avance-celda">' + pct(avance) +
        '<span class="avance-mini"><i style="width:' + ancho.toFixed(2) + '%"></i></span></span></td>' +
        '</tr>';
    }).join('');
  }

  function prepararFiltros() {
    var selLoc = $('filtro-localidad');
    var selTipo = $('filtro-tipo');
    if (!selLoc || !selTipo) return;

    if (!filtrosListos) {
      selLoc.innerHTML = '<option value="">Todas las localidades</option>' +
        LOCALIDADES.slice().sort(function (a, b) { return (a.numero || 0) - (b.numero || 0); })
          .map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.nombre) + '</option>'; }).join('');

      var tipos = ((APP.simpatizantes && APP.simpatizantes.tipos) || ['Simpatizante', 'Voluntario/a', 'Líder comunitario/a']).slice();
      DATOS.sims.forEach(function (s) {
        var t = (s.tipo || '').trim();
        if (t && tipos.indexOf(t) === -1) tipos.push(t);
      });
      selTipo.innerHTML = '<option value="">Todos los tipos</option>' +
        tipos.map(function (t) { return '<option value="' + esc(t) + '">' + esc(t) + '</option>'; }).join('');
      filtrosListos = true;
    }

    if (FILTRO.localidad && !LOC_POR_ID[FILTRO.localidad]) FILTRO.localidad = '';
    selLoc.value = FILTRO.localidad;

    var existeTipo = Array.prototype.some.call(selTipo.options, function (o) {
      return o.value === FILTRO.tipo;
    });
    if (existeTipo) {
      selTipo.value = FILTRO.tipo;
    } else {
      FILTRO.tipo = '';
      selTipo.value = '';
    }
  }

  function simsFiltrados() {
    var t = norm(FILTRO.texto);
    return DATOS.sims.filter(function (s) {
      if (FILTRO.localidad && s.localidad !== FILTRO.localidad) return false;
      if (FILTRO.tipo && (s.tipo || '') !== FILTRO.tipo) return false;
      if (!t) return true;
      var texto = norm([
        s.nombre, s.documento, s.telefono, s.email, s.barrio,
        nombreLocalidad(s.localidad), s.tipo, nombreCanal(s.canal)
      ].join(' '));
      return texto.indexOf(t) !== -1;
    }).sort(function (a, b) {
      var fa = aFecha(a.fecha || a.actualizado);
      var fb = aFecha(b.fecha || b.actualizado);
      return (fb ? fb.getTime() : 0) - (fa ? fa.getTime() : 0);
    });
  }

  function renderTabla() {
    var tbody = $('tabla-simpatizantes');
    var vacio = $('vacio-simpatizantes');
    var mas = $('btn-mas');
    var conteo = $('conteo-filtro');
    if (!tbody) return;

    var filas = simsFiltrados();
    var visibles = Math.min(FILTRO.visibles, filas.length);

    if (conteo) {
      conteo.textContent = filas.length
        ? 'Mostrando ' + fmt(visibles) + ' de ' + fmt(filas.length)
        : 'Sin resultados';
    }

    tbody.innerHTML = filas.slice(0, visibles).map(function (s) {
      var sub = s.documento ? 'Doc. ' + s.documento : (s.telefono || '');
      return '<tr>' +
        '<td><span class="nombre">' + esc(s.nombre || 'Sin nombre') + '</span>' +
        (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</td>' +
        '<td>' + esc(nombreLocalidad(s.localidad)) + '</td>' +
        '<td>' + esc(s.tipo || 'Simpatizante') + '</td>' +
        '<td><span class="canal-tag">' + esc(nombreCanal(s.canal)) + '</span></td>' +
        '<td><span class="fecha-corta">' + esc(fechaCorta(s.fecha || s.actualizado)) + '</span></td>' +
        '</tr>';
    }).join('');

    if (vacio) vacio.hidden = filas.length !== 0;
    if (mas) {
      mas.hidden = visibles >= filas.length;
      mas.textContent = 'Ver más registros (' + fmt(Math.max(0, filas.length - visibles)) + ' restantes)';
    }
  }

  /* ---------- Exportaciones ---------- */
  function campoCSV(v) {
    return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  }

  function exportarCSV() {
    var filas = simsFiltrados();
    var cab = ['Nombre', 'Documento', 'Teléfono', 'Correo', 'Localidad', 'Barrio', 'Tipo', 'Canal', 'Fecha', 'Observaciones', 'Consentimiento'];
    var lineas = [cab.map(campoCSV).join(';')];
    filas.forEach(function (s) {
      lineas.push([
        s.nombre, s.documento, s.telefono, s.email, nombreLocalidad(s.localidad),
        s.barrio, s.tipo, nombreCanal(s.canal), fechaCorta(s.fecha || s.actualizado),
        s.notas, s.consentimiento ? 'Sí' : 'No'
      ].map(campoCSV).join(';'));
    });
    var texto = '\uFEFF' + lineas.join('\r\n');
    descargar('simpatizantes-kory-2027-' + hoyClave() + '.csv', texto, 'text/csv;charset=utf-8');
  }

  function exportarJSON() {
    var claves = [CLAVES.agenda, CLAVES.simpatizantes, CLAVES.meta, CLAVES.ia, CLAVES.firmas, CLAVES.difusion];
    var data = {};
    claves.forEach(function (k) {
      var raw = localStorage.getItem(k);
      if (raw == null) return;
      try { data[k] = JSON.parse(raw); } catch (e) { data[k] = raw; }
    });
    var payload = {
      app: 'Kory Violeta 2027',
      version: 1,
      exportado: new Date().toISOString(),
      simpatizantes: DATOS.sims.length,
      data: data
    };
    descargar('respaldo-campana-kory-2027-' + hoyClave() + '.json',
      JSON.stringify(payload, null, 2), 'application/json');

    try {
      localStorage.setItem(CLAVES.respaldoMeta, JSON.stringify({
        fecha: new Date().toLocaleString('es-CO'),
        registros: DATOS.sims.length
      }));
    } catch (e) { /* sin almacenamiento */ }
  }

  /* ---------- Eventos ---------- */
  function conectarEventos() {
    var form = $('form-acceso');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      iniciarSesion();
    });

    var ver = $('ver-clave');
    if (ver) ver.addEventListener('click', function () {
      var input = $('clave');
      if (!input) return;
      var mostrar = input.type === 'password';
      input.type = mostrar ? 'text' : 'password';
      ver.textContent = mostrar ? 'Ocultar' : 'Ver';
      ver.setAttribute('aria-label', mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña');
    });

    var salir = $('btn-salir');
    if (salir) salir.addEventListener('click', function () { cerrarSesion(false); });

    var imprimir = $('btn-imprimir');
    if (imprimir) imprimir.addEventListener('click', function () { window.print(); });

    var actualizar = $('btn-actualizar');
    if (actualizar) actualizar.addEventListener('click', function () {
      cargarDatos();
      FILTRO.visibles = TAMANO_PAGINA;
      renderTodo();
    });

    var texto = $('filtro-texto');
    if (texto) texto.addEventListener('input', function () {
      FILTRO.texto = texto.value;
      FILTRO.visibles = TAMANO_PAGINA;
      renderTabla();
    });

    var loc = $('filtro-localidad');
    if (loc) loc.addEventListener('change', function () {
      FILTRO.localidad = loc.value;
      FILTRO.visibles = TAMANO_PAGINA;
      renderTabla();
    });

    var tipo = $('filtro-tipo');
    if (tipo) tipo.addEventListener('change', function () {
      FILTRO.tipo = tipo.value;
      FILTRO.visibles = TAMANO_PAGINA;
      renderTabla();
    });

    var mas = $('btn-mas');
    if (mas) mas.addEventListener('click', function () {
      FILTRO.visibles += TAMANO_PAGINA;
      renderTabla();
    });

    var csv = $('btn-csv');
    if (csv) csv.addEventListener('click', exportarCSV);

    var json = $('btn-json');
    if (json) json.addEventListener('click', exportarJSON);

    window.addEventListener('storage', function (e) {
      if (!e.key) return;
      var relevantes = [CLAVES.simpatizantes, CLAVES.meta, CLAVES.agenda, CLAVES.firmas, CLAVES.difusion, CLAVES.ia];
      if (relevantes.indexOf(e.key) === -1) return;
      if ($('panel') && !$('panel').hidden) {
        cargarDatos();
        renderTodo();
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && $('panel') && !$('panel').hidden) {
        var s = leerSesion();
        if (!s) cerrarSesion(true);
      }
    });
  }

  /* ---------- Arranque ---------- */
  function iniciar() {
    conectarEventos();
    if (leerSesion()) {
      abrirPanel();
    } else {
      try {
        if (sessionStorage.getItem(CLAVES.sesion)) {
          mostrarError('La sesión expiró. Vuelve a ingresar para continuar.');
        }
      } catch (e) { /* sin almacenamiento */ }
      var usuario = $('usuario');
      if (usuario) setTimeout(function () { usuario.focus(); }, 120);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
