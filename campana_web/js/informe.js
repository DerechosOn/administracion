// Informe ejecutivo de crecimiento — simpatizantes y equipo de campaña.
// Lee los registros guardados en este navegador y construye un documento
// imprimible (A4) con logo, indicadores, gráficos y tablas. Sin dependencias.
(function(){
  'use strict';

  const D = window.APP_DATA || {};
  const LOCS = Array.isArray(D.localidades) ? D.localidades : [];
  const EQ_TYPES = (D.equipo && D.equipo.tipos) || ['Candidato/a','Gerente de campaña','Estratega político','Estratega digital','Programático/a','Coordinador/a','Voluntario/a','Otro'];
  const EQ_COORD = (D.equipo && D.equipo.coordinaciones) || ['Territorio y localidades','Juventud','Mujeres y equidad de género','Comunidades y población diversa','Comunicaciones','Redes sociales','Voluntariado','Organización y logística','Agenda y eventos','Formación','Financiación','Datos y tecnología','Testigos electorales','Sector empresarial','Sector sindical','Otro'];

  const SUP_KEY = 'kv_simpatizantes_v1';
  const SUP_META_KEY = 'kv_meta_simpatizantes_v1';
  const EQ_KEY = 'kv_equipo_estructura_v1';
  const SOL_KEY = 'kv_equipo_solicitudes_v1';

  const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const MESES_CORTOS = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  const DIAS = 86400000;
  const CANDIDATA = (D.candidata && D.candidata.nombre) || 'Violeta Mendoza Sarabia';
  const ELECCION = 'Concejo de Bogotá 2027';

  const PURPLE = '#5B2A86';
  const GREEN = '#1F8A4C';
  const RED = '#B03A2E';
  const AMBER = '#A56A12';
  const GRAY = '#B9B2C6';
  const MUTED = '#6B6577';

  // ------------------------------------------------------------ utilidades
  function esc(v){
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }
  function attr(v){ return esc(v); }
  function num(v){ return Number(v) || 0; }
  function fmt(v){ return Math.round(num(v)).toLocaleString('es-CO'); }
  function fmt1(v){ return num(v).toLocaleString('es-CO', { minimumFractionDigits:1, maximumFractionDigits:1 }); }
  function pct1(part, whole){ return whole > 0 ? (num(part) / num(whole) * 100) : 0; }
  function pctText(part, whole){ return whole > 0 ? fmt1(pct1(part, whole)) + '%' : '—'; }
  function cap(s){ return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function clamp(v, min, max){ return Math.max(min, Math.min(max, v)); }

  function readArray(key){
    try{
      const raw = localStorage.getItem(key);
      const v = raw ? JSON.parse(raw) : [];
      return Array.isArray(v) ? v : [];
    }catch(e){ return []; }
  }
  function readNumber(key){
    try{
      const n = parseInt(localStorage.getItem(key) || '', 10);
      return n > 0 ? n : 0;
    }catch(e){ return 0; }
  }
  function parseDate(v){
    if(!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  function dateKey(d){
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  function monthParts(key){
    const [y, m] = String(key).split('-').map(Number);
    return { y:y, m:m };
  }
  function addMonthKey(key, delta){
    const p = monthParts(key);
    const d = new Date(p.y, p.m - 1 + delta, 1);
    return dateKey(d);
  }
  function monthLabel(key, full){
    const p = monthParts(key);
    return full
      ? cap(MESES[p.m - 1]) + ' ' + p.y
      : cap(MESES_CORTOS[p.m - 1]) + ' ' + String(p.y).slice(-2);
  }
  function rangeKeys(start, end){
    const keys = [];
    let k = start;
    let guard = 0;
    while(k <= end && guard < 400){
      keys.push(k);
      k = addMonthKey(k, 1);
      guard++;
    }
    return keys;
  }
  function fechaLarga(d){
    return d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear();
  }
  function fechaCorta(d){
    return d.getDate() + ' ' + MESES_CORTOS[d.getMonth()] + ' ' + d.getFullYear();
  }
  function isoDate(d){
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function norm(s){
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function fmtAxis(v){
    if(v >= 1000) return (v / 1000).toLocaleString('es-CO', { maximumFractionDigits:1 }) + ' mil';
    return fmt(v);
  }
  function niceMax(v){
    if(v <= 4) return 4;
    const raw = v / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / pow;
    const step = (n <= 1 ? 1 : (n <= 2 ? 2 : (n <= 5 ? 5 : 10))) * pow;
    return Math.ceil(v / step) * step;
  }
  function variacion(actual, previo){
    if(!previo) return null;
    return (actual - previo) / previo * 100;
  }
  function variationHtml(actual, previo){
    const v = variacion(actual, previo);
    if(v == null){
      if(actual > 0 && previo === 0) return '<em class="rep-up">Sin base en los 30 días previos</em>';
      return '<em>Sin movimiento en los últimos 60 días</em>';
    }
    const cls = v >= 0 ? 'rep-up' : 'rep-down';
    const sign = v >= 0 ? '+' : '';
    return '<em class="' + cls + '">' + sign + fmt1(v) + '% vs. 30 días previos</em>';
  }

  function votoInfo(s){
    try{
      if(window.PUESTOS_BOGOTA && window.PUESTOS_BOGOTA.votoInfo) return window.PUESTOS_BOGOTA.votoInfo(s && s.censo);
    }catch(e){}
    return { id:'', fuente:'sin-dato', puesto:'' };
  }
  function localidadConteo(s){
    try{
      if(window.PUESTOS_BOGOTA && window.PUESTOS_BOGOTA.localidadConteo) return window.PUESTOS_BOGOTA.localidadConteo(s);
    }catch(e){}
    return (s && s.localidad) || '';
  }
  function censoEstado(s){
    try{
      if(window.CENSO && window.CENSO.resumen) return window.CENSO.resumen(s && s.censo).estado;
    }catch(e){}
    const c = s && s.censo;
    if(!c) return 'pendiente';
    if(c.ok === false) return 'error';
    if(c.encontrado) return 'encontrado';
    if(c.novedad) return 'novedad';
    return 'sin_registro';
  }
  function locById(id){
    return LOCS.find(l => l.id === id) || null;
  }
  function locName(id){
    const l = locById(id);
    return l ? l.nombre : (id || 'Sin localidad');
  }
  function coordRol(e){
    if(!e || e.tipo !== 'Coordinador/a') return '';
    if(e.coordinacion === 'Otro') return String(e.coordinacionDetalle || 'Otro').trim();
    return String(e.coordinacion || '').trim();
  }
  function coordinacionTexto(e){
    if(!e || e.tipo !== 'Coordinador/a') return '';
    const rol = coordRol(e);
    if(!rol) return 'Coordinador/a sin rol';
    return 'Coordinador/a de ' + rol;
  }

  // ------------------------------------------------------------ datos
  const now = new Date();
  const corteKey = dateKey(now);
  const sims = readArray(SUP_KEY);
  const equipo = readArray(EQ_KEY);
  const solicitudes = readArray(SOL_KEY);
  const meta = readNumber(SUP_META_KEY) || num(D.simpatizantes && D.simpatizantes.metaDefault) || 1000;

  function monthCounts(records){
    const map = {};
    let sinFecha = 0;
    let futuro = 0;
    records.forEach(r => {
      const d = parseDate(r && r.fecha);
      if(!d){ sinFecha++; return; }
      const k = dateKey(d);
      if(d.getTime() > now.getTime() + 1){ futuro++; return; }
      map[k] = (map[k] || 0) + 1;
    });
    return { map: map, sinFecha: sinFecha, futuro: futuro };
  }

  const simMonths = monthCounts(sims);
  const eqMonths = monthCounts(equipo);

  const allKeys = Object.keys(simMonths.map).concat(Object.keys(eqMonths.map)).sort();
  const primeraKey = allKeys.length ? allKeys[0] : addMonthKey(corteKey, -5);
  const inicio = primeraKey < corteKey ? primeraKey : addMonthKey(corteKey, -5);
  let fullKeys = rangeKeys(inicio, corteKey);

  // Ventana legible: máximo 15 meses. Si hay más historia, se agrega como base.
  let keys = fullKeys;
  let previo = { sim:0, eq:0 };
  if(fullKeys.length > 15){
    keys = fullKeys.slice(-15);
    const limite = keys[0];
    fullKeys.forEach(k => {
      if(k < limite){
        previo.sim += simMonths.map[k] || 0;
        previo.eq += eqMonths.map[k] || 0;
      }
    });
  }

  const months = [];
  let simAcum = previo.sim;
  let eqAcum = previo.eq;
  keys.forEach(k => {
    const simNuevos = simMonths.map[k] || 0;
    const eqNuevos = eqMonths.map[k] || 0;
    simAcum += simNuevos;
    eqAcum += eqNuevos;
    months.push({
      key: k,
      label: monthLabel(k, true),
      short: monthLabel(k, false),
      sim: simNuevos,
      eq: eqNuevos,
      simAcum: simAcum,
      eqAcum: eqAcum
    });
  });

  const totalSim = sims.length;
  const totalEq = equipo.length;
  const metaPct = clamp(pct1(totalSim, meta), 0, 100);

  function countRecent(records, desde, hasta){
    return records.filter(r => {
      const d = parseDate(r && r.fecha);
      if(!d) return false;
      const t = d.getTime();
      return t >= desde && t < hasta;
    }).length;
  }
  const ahora = now.getTime();
  const sim30 = countRecent(sims, ahora - 30 * DIAS, ahora + 1);
  const simPrev30 = countRecent(sims, ahora - 60 * DIAS, ahora - 30 * DIAS);
  const eq30 = countRecent(equipo, ahora - 30 * DIAS, ahora + 1);
  const eqPrev30 = countRecent(equipo, ahora - 60 * DIAS, ahora - 30 * DIAS);
  const sim7 = countRecent(sims, ahora - 7 * DIAS, ahora + 1);

  const mejorMes = months.slice().sort((a, b) => b.sim - a.sim || String(a.key).localeCompare(String(b.key)))[0];
  const ritmoDiario = sim30 / 30;
  const faltanMeta = Math.max(0, meta - totalSim);
  const mesesMeta = sim30 > 0 ? faltanMeta / sim30 : null;

  // ------------------------------------------------------------ territorio
  const locCounts = {};
  LOCS.forEach(l => { locCounts[l.id] = 0; });
  let fuera = 0;
  let sinUbicar = 0;
  let sinLocalidad = 0;
  let aproximados = 0;
  let conLocalidad = 0;
  let consultados = 0;
  let conDocumento = 0;
  let conVotoUbicado = 0;

  sims.forEach(s => {
    if(String(s && s.documento || '').replace(/\D/g, '')) conDocumento++;
    const c = s && s.censo;
    if(c && c.ok) consultados++;
    const v = votoInfo(s);
    if(v.id){
      conVotoUbicado++;
      const id = localidadConteo(s);
      if(locCounts[id] != null){
        locCounts[id]++;
        conLocalidad++;
      }else{
        sinLocalidad++;
      }
      return;
    }
    if(v.fuente === 'fuera'){ fuera++; return; }
    if(v.fuente === 'censo-sin-ubicar'){ sinUbicar++; return; }
    const fallback = (s && s.localidad) || '';
    if(fallback && locCounts[fallback] != null){
      locCounts[fallback]++;
      conLocalidad++;
      aproximados++;
    }else{
      sinLocalidad++;
    }
  });
  // Todos los registros sin voto verificado: aproximados + sin localidad.
  const sinVerificar = Math.max(0, totalSim - conVotoUbicado - fuera - sinUbicar);
  const noSuman = totalSim - conLocalidad;

  const totalCenso = LOCS.reduce((a, l) => a + num(l.censo), 0) || 1;
  const locRows = LOCS.map(l => {
    const registros = locCounts[l.id] || 0;
    const metaLocal = meta * num(l.censo) / totalCenso;
    return {
      id: l.id,
      numero: l.numero,
      nombre: l.nombre,
      registros: registros,
      porcentaje: pct1(registros, totalSim),
      metaLocal: metaLocal,
      avance: metaLocal > 0 ? registros / metaLocal : 0
    };
  });
  const topLocs = locRows.slice().sort((a, b) => b.registros - a.registros || a.numero - b.numero);
  const locsConRegistro = locRows.filter(l => l.registros > 0).length;
  const topNombres = topLocs.filter(l => l.registros > 0).slice(0, 3).map(l => l.nombre);

  // ------------------------------------------------------------ equipo
  const eqCounts = {};
  EQ_TYPES.forEach(t => { eqCounts[t] = 0; });
  equipo.forEach(e => {
    const t = EQ_TYPES.includes(e.tipo) ? e.tipo : 'Otro';
    eqCounts[t] = (eqCounts[t] || 0) + 1;
  });
  const coordinadores = eqCounts['Coordinador/a'] || 0;

  const coordCounts = {};
  const coordExtra = {};
  equipo.forEach(e => {
    if(!e || e.tipo !== 'Coordinador/a') return;
    const rol = coordRol(e);
    if(!rol) return;
    if(EQ_COORD.includes(rol) && rol !== 'Otro'){
      coordCounts[rol] = (coordCounts[rol] || 0) + 1;
    }else{
      coordExtra[rol] = (coordExtra[rol] || 0) + 1;
    }
  });
  const coordRoles = EQ_COORD.filter(r => r !== 'Otro');
  const coordCubiertas = coordRoles.filter(r => (coordCounts[r] || 0) > 0).length;
  const coordinadoresSinRol = equipo.filter(e => e && e.tipo === 'Coordinador/a' && !coordRol(e)).length;

  // ------------------------------------------------------------ censo / calidad
  const estados = { encontrado:0, novedad:0, sin_registro:0, pendiente:0, error:0 };
  sims.forEach(s => {
    const e = censoEstado(s);
    if(estados[e] != null) estados[e]++;
  });
  const sinConsultar = totalSim - consultados;
  const calidad = [
    { label:'Consultas exitosas', value:consultados, sub:pctText(consultados, totalSim) + ' del registro', color:GREEN },
    { label:'Voto ubicado', value:conVotoUbicado, sub:pctText(conVotoUbicado, totalSim) + ' en una localidad', color:PURPLE },
    { label:'Fuera de Bogotá', value:fuera, sub:pctText(fuera, totalSim) + ' del registro', color:RED },
    { label:'Sin verificar', value:sinVerificar, sub:fmt(aproximados) + ' por localidad de registro' + (sinLocalidad ? ' · ' + fmt(sinLocalidad) + ' sin localidad' : ''), color:AMBER }
  ];

  const segmentos = [
    { label:'Voto ubicado', n:conVotoUbicado, color:GREEN },
    { label:'Fuera de Bogotá', n:fuera, color:RED },
    { label:'Voto sin ubicar', n:sinUbicar, color:AMBER },
    { label:'Sin verificar', n:sinVerificar, color:GRAY }
  ].filter(s => s.n > 0);
  const totalSegmentos = segmentos.reduce((a, s) => a + s.n, 0) || 1;

  // ------------------------------------------------------------ gráficos SVG
  let chartSeq = 0;

  function svgLineChart(points, opts){
    const W = 760;
    const H = 250;
    const padL = 48;
    const padR = 18;
    const padT = 18;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const values = points.map(p => num(p.value));
    const max = niceMax(Math.max.apply(null, values.concat([1])));
    const x = i => points.length <= 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
    const y = v => padT + plotH - (num(v) / max) * plotH;
    const base = padT + plotH;
    const id = 'repLine' + (++chartSeq);

    let grid = '';
    for(let i = 0; i <= 4; i++){
      const yy = padT + plotH - (i / 4) * plotH;
      const val = max * i / 4;
      grid += '<line x1="' + padL + '" y1="' + yy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yy.toFixed(1) + '" stroke="#E9E1F3" stroke-width="1"/>';
      grid += '<text x="' + (padL - 8) + '" y="' + (yy + 3).toFixed(1) + '" text-anchor="end" font-size="8" fill="' + MUTED + '">' + fmtAxis(val) + '</text>';
    }

    const linePath = points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(p.value).toFixed(1)).join(' ');
    const areaPath = 'M' + x(0).toFixed(1) + ',' + base.toFixed(1) + ' '
      + points.map((p, i) => 'L' + x(i).toFixed(1) + ',' + y(p.value).toFixed(1)).join(' ')
      + ' L' + x(points.length - 1).toFixed(1) + ',' + base.toFixed(1) + ' Z';

    let dots = '';
    points.forEach((p, i) => {
      const cx = x(i);
      const cy = y(p.value);
      dots += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="3" fill="#fff" stroke="' + PURPLE + '" stroke-width="2">'
        + '<title>' + attr(p.label + ': ' + fmt(p.value)) + '</title></circle>';
    });

    const step = points.length <= 8 ? 1 : Math.ceil(points.length / 8);
    let xLabels = '';
    points.forEach((p, i) => {
      if(i % step !== 0 && i !== points.length - 1) return;
      xLabels += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="8" fill="' + MUTED + '">' + attr(p.label) + '</text>';
    });

    const last = points[points.length - 1];
    const lx = x(points.length - 1);
    const ly = y(last.value);
    const bw = 62;
    const bh = 18;
    let bx = lx + 8;
    if(bx + bw > W - padR) bx = lx - bw - 8;
    let by = ly - bh - 8;
    if(by < padT) by = ly + 8;
    const bubble = '<g><rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + bw + '" height="' + bh + '" rx="5" fill="' + PURPLE + '"/>'
      + '<text x="' + (bx + bw / 2).toFixed(1) + '" y="' + (by + 12).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">' + fmt(last.value) + '</text></g>';

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + attr(opts.aria || 'Gráfico de crecimiento') + '">'
      + '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">'
      + '<stop offset="0%" stop-color="' + PURPLE + '" stop-opacity=".22"/>'
      + '<stop offset="100%" stop-color="' + PURPLE + '" stop-opacity="0"/>'
      + '</linearGradient></defs>'
      + grid
      + '<path d="' + areaPath + '" fill="url(#' + id + ')"/>'
      + '<path d="' + linePath + '" fill="none" stroke="' + PURPLE + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
      + dots
      + bubble
      + xLabels
      + '</svg>';
  }

  function svgBarChart(points, opts){
    const W = 380;
    const H = 220;
    const padL = 34;
    const padR = 10;
    const padT = 16;
    const padB = 32;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const values = points.map(p => num(p.value));
    const max = niceMax(Math.max.apply(null, values.concat([1])));
    const base = padT + plotH;
    const slot = plotW / Math.max(1, points.length);
    const barW = Math.min(24, Math.max(5, slot * 0.58));
    const color = opts.color || PURPLE;

    let grid = '';
    for(let i = 0; i <= 3; i++){
      const yy = padT + plotH - (i / 3) * plotH;
      const val = max * i / 3;
      grid += '<line x1="' + padL + '" y1="' + yy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yy.toFixed(1) + '" stroke="#E9E1F3" stroke-width="1"/>';
      grid += '<text x="' + (padL - 6) + '" y="' + (yy + 3).toFixed(1) + '" text-anchor="end" font-size="7.5" fill="' + MUTED + '">' + fmtAxis(val) + '</text>';
    }

    let bars = '';
    let xLabels = '';
    const step = points.length <= 8 ? 1 : Math.ceil(points.length / 7);
    points.forEach((p, i) => {
      const value = num(p.value);
      const bh = value > 0 ? Math.max(1.5, (value / max) * plotH) : 0;
      const bx = padL + slot * i + (slot - barW) / 2;
      const by = base - bh;
      bars += '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2" fill="' + color + '" opacity=".9">'
        + '<title>' + attr(p.label + ': ' + fmt(value)) + '</title></rect>';
      if(points.length <= 9 && value > 0){
        bars += '<text x="' + (bx + barW / 2).toFixed(1) + '" y="' + (by - 4).toFixed(1) + '" text-anchor="middle" font-size="7.5" font-weight="700" fill="' + MUTED + '">' + fmt(value) + '</text>';
      }
      if(i % step === 0 || i === points.length - 1){
        xLabels += '<text x="' + (padL + slot * i + slot / 2).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle" font-size="7.5" fill="' + MUTED + '">' + attr(p.label) + '</text>';
      }
    });

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + attr(opts.aria || 'Gráfico de nuevos registros') + '">'
      + grid
      + '<line x1="' + padL + '" y1="' + base + '" x2="' + (W - padR) + '" y2="' + base + '" stroke="#DCD5E6" stroke-width="1"/>'
      + bars
      + xLabels
      + '</svg>';
  }

  // ------------------------------------------------------------ piezas HTML
  function kpiCard(label, value, foot, extraClass, progress){
    return '<article class="rep-kpi ' + (extraClass || '') + '">'
      + '<span class="rep-kpi-label">' + esc(label) + '</span>'
      + '<strong class="rep-kpi-value">' + value + '</strong>'
      + '<span class="rep-kpi-foot">' + foot + '</span>'
      + (progress != null ? '<div class="rep-progress"><i style="width:' + clamp(progress, 0, 100).toFixed(1) + '%"></i></div>' : '')
      + '</article>';
  }

  function qualityCard(label, value, sub, color){
    return '<div class="rep-quality"><span>' + esc(label) + '</span><strong style="color:' + color + '">' + value + '</strong>'
      + (sub ? '<span style="margin-top:2px;text-transform:none;letter-spacing:0;font-weight:500;font-size:8px">' + esc(sub) + '</span>' : '')
      + '</div>';
  }

  function resumenTexto(){
    if(!totalSim && !totalEq){
      return '<p><strong>Aún no hay registros en este dispositivo.</strong> Cuando la campaña registre simpatizantes e integrantes del equipo, este informe mostrará automáticamente la evolución mensual, la distribución territorial y la composición del equipo. El documento está listo para imprimir o guardar como PDF.</p>';
    }
    const p1 = 'Al ' + fechaLarga(now) + ' la campaña registra <strong>' + fmt(totalSim) + ' simpatizantes</strong>'
      + ' (' + fmt1(pct1(totalSim, meta)) + '% de la meta de ' + fmt(meta) + ') y <strong>' + fmt(totalEq) + ' integrantes del equipo</strong>. '
      + (locsConRegistro
        ? 'Hay presencia registrada en ' + locsConRegistro + ' de ' + LOCS.length + ' localidades' + (topNombres.length ? ', con mayor concentración en ' + topNombres.join(', ') + '.' : '.')
        : 'Todavía no hay registros territoriales.');
    const tendencia = sim30 > 0
      ? 'En los últimos 30 días se sumaron <strong>' + fmt(sim30) + ' simpatizantes</strong>'
        + (simPrev30 > 0 ? ' (' + (sim30 >= simPrev30 ? '+' : '') + fmt1(variacion(sim30, simPrev30)) + '% frente a los 30 días anteriores)' : '')
        + ' y <strong>' + fmt(eq30) + '</strong> ' + (eq30 === 1 ? 'persona' : 'personas') + ' al equipo.'
      : 'No se registraron nuevos simpatizantes en los últimos 30 días' + (totalSim ? '; el acumulado se mantiene.' : '.');
    const p2 = tendencia
      + (mejorMes && mejorMes.sim > 0 ? ' El mejor mes del periodo fue ' + mejorMes.label.toLowerCase() + ' con ' + fmt(mejorMes.sim) + ' registros.' : '')
      + (mesesMeta != null && faltanMeta > 0 && mesesMeta < 60
        ? ' Al ritmo actual, la meta se alcanzaría en aproximadamente ' + Math.ceil(mesesMeta) + ' meses.'
        : (totalSim >= meta ? ' La meta total ya fue alcanzada.' : ''));
    return '<p>' + p1 + '</p><p>' + p2 + '</p>';
  }

  function highlights(){
    const items = [];
    if(sim30 > 0 || simPrev30 > 0){
      items.push('<li><strong>Crecimiento reciente:</strong> ' + (sim30 >= 0 ? '+' : '') + fmt(sim30) + ' simpatizantes en 30 días'
        + (simPrev30 ? ' (' + (sim30 >= simPrev30 ? '+' : '') + fmt1(variacion(sim30, simPrev30)) + '% vs. periodo anterior).' : '.') + '</li>');
    }
    items.push('<li><strong>Equipo:</strong> ' + fmt(totalEq) + ' integrantes; ' + (eq30 > 0 ? '+' + fmt(eq30) + ' en los últimos 30 días.' : 'sin altas en los últimos 30 días.') + '</li>');
    if(totalSim){
      items.push('<li><strong>Territorio:</strong> ' + locsConRegistro + ' de ' + LOCS.length + ' localidades con registros'
        + (topNombres.length ? '; lideran ' + topNombres.join(', ') + '.' : '.') + '</li>');
    }
    if(totalSim){
      items.push('<li><strong>Censo:</strong> ' + pctText(consultados, totalSim) + ' de los registros tienen consulta exitosa; '
        + fmt(conVotoUbicado) + ' con localidad de voto identificada.</li>');
    }
    if(totalEq){
      items.push('<li><strong>Coordinaciones:</strong> ' + coordCubiertas + ' de ' + coordRoles.length + ' roles cubiertos'
        + (coordinadoresSinRol ? '; ' + coordinadoresSinRol + ' coordinador' + (coordinadoresSinRol === 1 ? '' : 'es') + ' sin rol asignado.' : '.') + '</li>');
    }
    items.push('<li><strong>Proyección:</strong> ' + (totalSim >= meta
      ? 'meta alcanzada con ' + fmt(totalSim) + ' registros.'
      : (mesesMeta != null && mesesMeta < 60
        ? 'la meta se alcanzaría en ~' + Math.ceil(mesesMeta) + ' meses al ritmo de los últimos 30 días.'
        : 'sin ritmo reciente suficiente para proyectar la meta.')) + '</li>');
    return '<ul class="rep-highlights">' + items.join('') + '</ul>';
  }

  function tablaMensual(){
    let rows = '';
    if(previo.sim || previo.eq){
      rows += '<tr><td>Acumulado previo</td><td class="num">' + fmt(previo.sim) + '</td><td class="num">' + fmt(previo.sim) + '</td><td class="num">' + fmt(previo.eq) + '</td><td class="num">' + fmt(previo.eq) + '</td></tr>';
    }
    months.forEach(m => {
      rows += '<tr><td>' + esc(m.label) + '</td><td class="num">' + fmt(m.sim) + '</td><td class="num">' + fmt(m.simAcum) + '</td><td class="num">' + fmt(m.eq) + '</td><td class="num">' + fmt(m.eqAcum) + '</td></tr>';
    });
    const sinFechaSim = simMonths.sinFecha + simMonths.futuro;
    const sinFechaEq = eqMonths.sinFecha + eqMonths.futuro;
    if(sinFechaSim || sinFechaEq){
      rows += '<tr><td>Sin fecha o posterior al corte</td><td class="num">' + fmt(sinFechaSim) + '</td><td class="num">—</td><td class="num">' + fmt(sinFechaEq) + '</td><td class="num">—</td></tr>';
    }
    const simCierre = months.length ? months[months.length - 1].simAcum : 0;
    const eqCierre = months.length ? months[months.length - 1].eqAcum : 0;
    return '<table class="rep-table"><thead><tr><th>Mes</th><th class="num">Nuevos simpatizantes</th><th class="num">Acumulado</th><th class="num">Nuevos equipo</th><th class="num">Acumulado equipo</th></tr></thead>'
      + '<tbody>' + rows + '</tbody>'
      + '<tfoot><tr><td>Total registrado</td><td class="num">' + fmt(totalSim) + '</td><td class="num">' + fmt(simCierre) + '</td><td class="num">' + fmt(totalEq) + '</td><td class="num">' + fmt(eqCierre) + '</td></tr></tfoot></table>';
  }

  function tablaLocalidades(){
    const rows = locRows.map(l => {
      const avance = clamp(l.avance * 100, 0, 100);
      return '<tr>'
        + '<td><span class="rep-loc-num">' + l.numero + '</span><span class="rep-loc-name">' + esc(l.nombre) + '</span></td>'
        + '<td class="num"><strong>' + fmt(l.registros) + '</strong></td>'
        + '<td class="num">' + fmt1(l.porcentaje) + '%</td>'
        + '<td class="num">' + fmt(l.metaLocal) + '</td>'
        + '<td><div style="display:flex;align-items:center;gap:7px"><div class="rep-bar green" style="flex:1"><i style="width:' + avance.toFixed(1) + '%"></i></div><span style="min-width:34px;text-align:right;font-size:8.5px">' + fmt1(avance) + '%</span></div></td>'
        + '</tr>';
    }).join('');

    let outside = '';
    if(noSuman > 0){
      outside = '<tr class="rep-row-out"><td><span class="rep-loc-num">—</span><span class="rep-loc-name">Fuera de Bogotá / sin ubicar</span></td>'
        + '<td class="num"><strong>' + fmt(noSuman) + '</strong></td>'
        + '<td class="num">' + fmt1(pct1(noSuman, totalSim)) + '%</td>'
        + '<td class="num">—</td>'
        + '<td><span style="font-size:8.5px">No suman en localidades</span></td></tr>';
    }

    return '<table class="rep-table"><thead><tr><th>Localidad</th><th class="num">Simpatizantes</th><th class="num">% del total</th><th class="num">Meta local</th><th>Avance de meta local</th></tr></thead>'
      + '<tbody>' + rows + outside + '</tbody>'
      + '<tfoot><tr><td>Total con localidad</td><td class="num">' + fmt(conLocalidad) + '</td><td class="num">' + fmt1(pct1(conLocalidad, totalSim)) + '%</td><td class="num">' + fmt(meta) + '</td><td>' + fmt1(pct1(conLocalidad, meta)) + '% de la meta</td></tr></tfoot></table>';
  }

  function tablaEquipo(){
    const max = Math.max(1, Math.max.apply(null, EQ_TYPES.map(t => eqCounts[t] || 0)));
    const rows = EQ_TYPES.map(t => {
      const n = eqCounts[t] || 0;
      const detalle = t === 'Coordinador/a' && coordinadores
        ? '<div class="rep-custom-roles">' + coordCubiertas + ' de ' + coordRoles.length + ' roles de coordinación cubiertos</div>'
        : '';
      return '<tr><td><span class="rep-loc-name">' + esc(t) + '</span>' + detalle + '</td>'
        + '<td class="num"><strong>' + fmt(n) + '</strong></td>'
        + '<td class="rep-bar-cell"><div class="rep-bar"><i style="width:' + (n / max * 100).toFixed(1) + '%"></i></div></td></tr>';
    }).join('');
    return '<table class="rep-table"><thead><tr><th>Tipo de colaborador</th><th class="num">Personas</th><th>Peso</th></tr></thead><tbody>' + rows + '</tbody>'
      + '<tfoot><tr><td>Total del equipo</td><td class="num">' + fmt(totalEq) + '</td><td>' + (totalEq ? '100%' : '—') + '</td></tr></tfoot></table>';
  }

  function listaCoordinaciones(){
    const items = coordRoles.map(r => {
      const n = coordCounts[r] || 0;
      return '<li class="' + (n ? '' : 'vacant') + '"><span>' + esc(r) + '</span><strong>' + (n ? fmt(n) : 'Vacante') + '</strong></li>';
    }).join('');
    const extras = Object.keys(coordExtra).sort((a, b) => coordExtra[b] - coordExtra[a] || a.localeCompare(b, 'es'));
    const extraHtml = extras.length
      ? '<p class="rep-custom-roles"><strong>Otros roles registrados:</strong> ' + extras.map(r => esc(r) + ' (' + coordExtra[r] + ')').join(' · ') + '</p>'
      : '';
    const sinRol = coordinadoresSinRol
      ? '<p class="rep-custom-roles"><strong>Sin rol asignado:</strong> ' + coordinadoresSinRol + ' coordinador' + (coordinadoresSinRol === 1 ? '' : 'es') + '.</p>'
      : '';
    return '<div class="rep-panel"><h3>Cobertura de coordinaciones <span>' + coordCubiertas + ' / ' + coordRoles.length + '</span></h3>'
      + '<ul class="rep-coord-list">' + items + '</ul>' + extraHtml + sinRol + '</div>';
  }

  function calidadHtml(){
    if(!totalSim){
      return '<p class="rep-note">Aún no hay simpatizantes registrados para analizar la calidad del censo.</p>';
    }
    const stack = segmentos.map(s => '<i style="width:' + (s.n / totalSegmentos * 100).toFixed(2) + '%;background:' + s.color + '"></i>').join('');
    const legend = segmentos.map(s => '<li><b style="background:' + s.color + '"></b>' + esc(s.label) + ': ' + fmt(s.n) + ' (' + fmt1(pct1(s.n, totalSim)) + '%)</li>').join('');
    const cards = calidad.map(q => qualityCard(q.label, fmt(q.value), q.sub, q.color)).join('');
    const novedades = estados.novedad + estados.sin_registro;
    const notas = [];
    notas.push('Registros con cédula: <strong>' + fmt(conDocumento) + '</strong> de ' + fmt(totalSim) + ' (' + pctText(conDocumento, totalSim) + ').');
    notas.push('Consultas con novedad o sin registro en el censo: <strong>' + fmt(novedades) + '</strong>.');
    if(sinConsultar) notas.push('Registros sin consulta exitosa del censo: <strong>' + fmt(sinConsultar) + '</strong>.');
    if(simMonths.sinFecha + simMonths.futuro + eqMonths.sinFecha + eqMonths.futuro) notas.push('Registros sin fecha válida: <strong>' + fmt(simMonths.sinFecha + simMonths.futuro + eqMonths.sinFecha + eqMonths.futuro) + '</strong>.');
    if(solicitudes.length) notas.push('Solicitudes del formulario público guardadas en este dispositivo: <strong>' + fmt(solicitudes.length) + '</strong>.');
    return '<div class="rep-panel">'
      + '<h3>Estado del voto <span>' + fmt(totalSim) + ' registros</span></h3>'
      + '<div class="rep-stack">' + stack + '</div>'
      + '<ul class="rep-legend">' + legend + '</ul>'
      + '<div class="rep-quality-grid">' + cards + '</div>'
      + '<p class="rep-note">' + notas.join(' ') + '</p>'
      + '</div>';
  }

  // ------------------------------------------------------------ documento
  function render(){
    const periodo = (!totalSim && !totalEq)
      ? 'Sin registros'
      : (months.length
        ? monthLabel(months[0].key, true).toLowerCase() + ' – ' + monthLabel(months[months.length - 1].key, true).toLowerCase()
        : 'Sin registros');
    const simChartPoints = [];
    if(previo.sim){
      simChartPoints.push({ label:'Base', value:previo.sim });
    }
    months.forEach(m => simChartPoints.push({ label:m.short, value:m.simAcum }));
    const simBars = months.map(m => ({ label:m.short, value:m.sim }));
    const eqBars = months.map(m => ({ label:m.short, value:m.eq }));

    const html = ''
      + '<header class="rep-header">'
      +   '<img class="rep-logo" src="assets/identidad/logo-horizontal.png" alt="Ruta Violeta · Bogotá en ruta hacia lo que merece">'
      +   '<div class="rep-header-tag"><span class="rep-kicker">Informe ejecutivo de crecimiento</span><strong>Simpatizantes y equipo · Campaña 2027</strong></div>'
      + '</header>'

      + '<section class="rep-identity">'
      +   '<div><h1>' + esc(CANDIDATA) + '</h1>'
      +     '<p class="rep-role">Aspirante al Concejo de Bogotá 2027</p>'
      +     '<p class="rep-election">Ruta Violeta · Bogotá en ruta hacia lo que merece</p></div>'
      +   '<div class="rep-identity-meta">'
      +     '<div><span>Corte</span><strong>' + fechaLarga(now) + '</strong></div>'
      +     '<div><span>Periodo analizado</span><strong>' + esc(periodo) + '</strong></div>'
      +   '</div>'
      + '</section>'

      + '<div class="rep-kpis">'
      +   kpiCard('Simpatizantes registrados', fmt(totalSim), fmt1(pct1(totalSim, meta)) + '% de la meta · ' + fmt(meta), '', metaPct)
      +   kpiCard('Integrantes del equipo', fmt(totalEq), coordinadores + ' coordinadores/as · ' + coordCubiertas + ' roles cubiertos', 'green')
      +   kpiCard('Localidades con registro', fmt(locsConRegistro) + ' <span style="font-size:14px;color:#6B6577">/ ' + LOCS.length + '</span>', 'Voto verificado o localidad de registro', '')
      +   kpiCard('Cobertura del censo', pctText(consultados, totalSim), fmt(consultados) + ' de ' + fmt(totalSim) + ' con consulta exitosa', 'amber')
      + '</div>'

      + '<div class="rep-strip">'
      +   '<div class="rep-strip-item"><span>Nuevos simpatizantes · 30 días</span><strong>+' + fmt(sim30) + '</strong>' + variationHtml(sim30, simPrev30) + '</div>'
      +   '<div class="rep-strip-item"><span>Nuevos integrantes de equipo</span><strong>+' + fmt(eq30) + '</strong>' + variationHtml(eq30, eqPrev30) + '</div>'
      +   '<div class="rep-strip-item"><span>Promedio diario · 30 días</span><strong>' + fmt1(ritmoDiario) + '</strong><em>' + fmt(sim7) + ' simpatizantes en los últimos 7 días</em></div>'
      +   '<div class="rep-strip-item"><span>Proyección de la meta</span><strong>' + (totalSim >= meta ? 'Alcanzada' : (mesesMeta != null && mesesMeta < 60 ? '~' + Math.ceil(mesesMeta) + ' meses' : 'Sin ritmo')) + '</strong><em>' + (totalSim >= meta ? 'Meta de ' + fmt(meta) + ' completada' : (mesesMeta != null && mesesMeta < 60 ? 'Al ritmo de los últimos 30 días' : 'Se requieren nuevos registros')) + '</em></div>'
      + '</div>'

      + '<section class="rep-section" id="rep-01">'
      +   '<h2 class="rep-h2"><span class="rep-num">01</span> Resumen ejecutivo<span class="rep-h2-note">Corte al ' + fechaCorta(now) + '</span></h2>'
      +   '<div class="rep-callout">' + resumenTexto() + highlights() + '</div>'
      + '</section>'

      + '<section class="rep-section" id="rep-02">'
      +   '<h2 class="rep-h2"><span class="rep-num">02</span> Crecimiento en el tiempo<span class="rep-h2-note">' + (months.length ? months.length + ' meses de historia' : 'Sin historia mensual') + '</span></h2>'
      +   '<p class="rep-lead">La evolución acumulada permite leer el ritmo real de la campaña. Los registros nuevos se comparan mes a mes para simpatizantes y equipo.</p>'
      +   '<figure class="rep-figure"><figcaption><strong>Evolución acumulada de simpatizantes</strong><span>Acumulado al cierre de cada mes</span></figcaption>'
      +     '<div class="rep-chart">' + svgLineChart(simChartPoints, { aria:'Evolución acumulada de simpatizantes por mes' }) + '</div></figure>'
      +   '<div class="rep-chart-grid">'
      +     '<figure class="rep-figure"><figcaption><strong>Nuevos simpatizantes por mes</strong><span>Registros del mes</span></figcaption>'
      +       '<div class="rep-chart">' + svgBarChart(simBars, { color:PURPLE, aria:'Nuevos simpatizantes por mes' }) + '</div></figure>'
      +     '<figure class="rep-figure"><figcaption><strong>Nuevos integrantes de equipo</strong><span>Altas del mes</span></figcaption>'
      +       '<div class="rep-chart">' + svgBarChart(eqBars, { color:GREEN, aria:'Nuevos integrantes de equipo por mes' }) + '</div></figure>'
      +   '</div>'
      +   '<div style="margin-top:9px">' + tablaMensual() + '</div>'
      +   '<p class="rep-note">La tabla muestra todos los meses con actividad registrada desde el inicio de la campaña. Si un mes no tiene registros, aparece en cero para no distorsionar la tendencia.</p>'
      + '</section>'

      + '<section class="rep-section" id="rep-03">'
      +   '<h2 class="rep-h2"><span class="rep-num">03</span> Distribución territorial<span class="rep-h2-note">' + locsConRegistro + ' de ' + LOCS.length + ' localidades con registros</span></h2>'
      +   '<p class="rep-lead">El conteo usa la <strong>localidad donde vota cada simpatizante</strong>, derivada del puesto de votación consultado en la Registraduría. Si el censo aún no se ha consultado, se usa la localidad de registro como aproximación.</p>'
      +   tablaLocalidades()
      +   '<p class="rep-note">Quienes votan fuera de Bogotá o cuyo puesto no se pudo ubicar no suman en las localidades. La meta local se distribuye según el peso de cada localidad en el censo electoral. '
      +     (noSuman ? '<strong>' + fmt(noSuman) + '</strong> registros no suman en localidades: ' + fmt(fuera) + ' fuera de Bogotá, ' + fmt(sinUbicar) + ' con voto sin ubicar y ' + fmt(sinLocalidad) + ' sin localidad de registro.' : '')
      +     (aproximados ? ' <strong>' + fmt(aproximados) + '</strong> registros se cuentan por la localidad de registro como aproximación.' : '') + '</p>'
      + '</section>'

      + '<section class="rep-section" id="rep-04">'
      +   '<h2 class="rep-h2"><span class="rep-num">04</span> Composición del equipo<span class="rep-h2-note">' + fmt(totalEq) + ' integrantes</span></h2>'
      +   '<p class="rep-lead">La estructura combina perfiles políticos, digitales, programáticos y territoriales. Las coordinaciones se asignan por rol y permiten identificar vacantes de organización.</p>'
      +   '<div class="rep-quality-grid" style="margin-bottom:9px">'
      +     qualityCard('Integrantes del equipo', fmt(totalEq), 'Personas registradas', PURPLE)
      +     qualityCard('Nuevos en 30 días', '+' + fmt(eq30), eqPrev30 ? 'vs. ' + fmt(eqPrev30) + ' en los 30 previos' : 'Sin base anterior', GREEN)
      +     qualityCard('Coordinadores/as', fmt(coordinadores), coordinadoresSinRol ? coordinadoresSinRol + ' sin rol asignado' : 'Todos con rol asignado', PURPLE)
      +     qualityCard('Roles cubiertos', coordCubiertas + ' / ' + coordRoles.length, 'Coordinaciones con responsable', AMBER)
      +   '</div>'
      +   '<div class="rep-team-cols">'
      +     '<div class="rep-panel"><h3>Tipos de colaborador <span>' + fmt(totalEq) + ' personas</span></h3>' + tablaEquipo() + '</div>'
      +     listaCoordinaciones()
      +   '</div>'
      + '</section>'

      + '<section class="rep-section" id="rep-05">'
      +   '<h2 class="rep-h2"><span class="rep-num">05</span> Calidad e integridad del dato<span class="rep-h2-note">Censo electoral</span></h2>'
      +   '<p class="rep-lead">La consulta del puesto de votación fortalece la lectura territorial y permite priorizar el trabajo de campo. Estos indicadores muestran qué parte del registro ya está verificada.</p>'
      +   calidadHtml()
      +   '<p class="rep-note">La consulta del censo se realiza en la Registraduría Nacional del Estado Civil. La localidad de voto se deriva del puesto consultado mediante el mapa de puestos de Bogotá. Los datos personales deben tratarse conforme a la Ley 1581 de 2012.</p>'
      + '</section>'

      + '<div class="rep-sign">'
      +   '<div><strong>Dirección de campaña</strong><span>' + esc(CANDIDATA) + ' · Aspirante al ' + ELECCION + '</span></div>'
      +   '<div class="rep-sign-line"><span>Firma</span></div>'
      + '</div>'
      + '<p class="rep-footnote">Documento generado automáticamente por la aplicación de campaña el ' + fechaLarga(now) + ' a las ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + '. '
      +   'Las cifras corresponden a los registros guardados en este dispositivo y pueden variar si se actualizan los datos. '
      +   'Este informe no incluye datos de contacto individuales. Uso interno de la campaña. Ley 1581 de 2012.</p>';

    const report = document.getElementById('report');
    if(report){
      report.innerHTML = html;
      report.classList.toggle('rep-no-data', !totalSim && !totalEq);
    }
    document.body.classList.toggle('rep-no-data', !totalSim && !totalEq);

    document.title = 'Informe ejecutivo · ' + CANDIDATA + ' · ' + isoDate(now);
  }

  function init(){
    render();
    const btn = document.getElementById('rep-print');
    if(btn) btn.addEventListener('click', () => window.print());
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  }else{
    init();
  }
})();
