// Analítica de datos de Bogotá · tablero tipo Power BI y reporte mensual.
(function(){
  'use strict';

  const ROOT_ID = 'analitica-bogota-app';
  const METRICS = [
    { key:'empleoOcupados', label:'Empleo ocupado', short:'Empleo', type:'number', group:'Empleo', color:'#2F6FED', description:'Personas ocupadas expandidas por localidad · EM2025' },
    { key:'tasaOcupacion', label:'Tasa de ocupación', short:'Ocupación', type:'percent', group:'Empleo', color:'#1F8A4C', description:'Ocupados sobre población en edad de trabajar' },
    { key:'tasaDesempleo', label:'Tasa de desempleo', short:'Desempleo', type:'percent', group:'Empleo', color:'#C23B3B', description:'Desocupados sobre población económicamente activa' },
    { key:'empleoDesocupados', label:'Empleo desocupado', short:'Desocupados', type:'number', group:'Empleo', color:'#D45B4D', description:'Personas buscando trabajo por localidad' },
    { key:'mujeresCabezaFamilia', label:'Mujeres cabeza de familia', short:'Mujeres', type:'number', group:'Mujeres', color:'#A94AA7', description:'Hogares con jefatura femenina por localidad; unidad estadística hogar' },
    { key:'mujeresCabezaFamiliaPct', label:'% mujeres cabeza de familia', short:'% Mujeres', type:'percent', group:'Mujeres', color:'#B45CA4', description:'Participación de hogares con jefatura femenina' },
    { key:'adultosMayores', label:'Adultos mayores', short:'Mayores', type:'number', group:'Población', color:'#7C3AED', description:'Población de 60 años y más por localidad' },
    { key:'adultosMayoresMujeres', label:'Adultos mayores mujeres', short:'Mayores M', type:'number', group:'Población', color:'#9E6CB3', description:'Población femenina de 60 años y más' },
    { key:'adultosMayoresHombres', label:'Adultos mayores hombres', short:'Mayores H', type:'number', group:'Población', color:'#6B7FD7', description:'Población masculina de 60 años y más' },
    { key:'pobreza', label:'Pobreza', short:'Pobreza', type:'percent', group:'Pobreza', color:'#B03A2E', description:'Porcentaje de población en pobreza monetaria por localidad; IPM aparece aparte cuando existe' },
    { key:'pobrezaMonetaria', label:'Pobreza monetaria', short:'Monetaria', type:'percent', group:'Pobreza', color:'#C98A27', description:'Porcentaje en pobreza monetaria cuando la fuente lo publica' },
    { key:'pobrezaMonetariaExtrema', label:'Pobreza monetaria extrema', short:'Extrema', type:'percent', group:'Pobreza', color:'#8E2F2F', description:'Porcentaje en pobreza monetaria extrema cuando existe dato' },
    { key:'recicladoresOficio', label:'Recicladores de oficio', short:'Recicladores', type:'number', group:'Recicladores', color:'#1F8A4C', description:'Recicladores registrados en RURO por localidad' },
    { key:'recicladoresOficioMujeres', label:'Recicladoras mujeres', short:'Recicladoras', type:'number', group:'Recicladores', color:'#3CD07B', description:'Mujeres recicladoras registradas en RURO' },
    { key:'recicladoresCabezaFamilia', label:'Recicladores cabeza de familia', short:'Cabeza', type:'number', group:'Recicladores', color:'#A56A12', description:'Recicladores que son cabeza de hogar en la fuente' },
    { key:'asociacionesRecicladores', label:'Asociaciones de recicladores', short:'Asociaciones', type:'number', group:'Recicladores', color:'#5B2A86', description:'Organizaciones por localidad en RUOR, incluye inclusión, no inclusión y retirada según fuente' },
    { key:'asociacionesRuor', label:'Asociaciones RUOR', short:'RUOR', type:'number', group:'Recicladores', color:'#7C3AED', description:'Organizaciones formalizadas/incluidas en RUOR' },
    { key:'asociacionesAfiliados', label:'Afiliados a asociaciones', short:'Afiliados', type:'number', group:'Recicladores', color:'#4A2D68', description:'Afiliados reportados en RUOR' },
    { key:'asociacionesMujeresLideres', label:'Mujeres líderes', short:'M. líderes', type:'number', group:'Recicladores', color:'#B45CA4', description:'Mujeres líderes de organizaciones registradas' }
  ];

  const TABLE_COLUMNS = [
    { key:'nombre', label:'Localidad', type:'text' },
    { key:'empleoOcupados', label:'Empleo ocupado', type:'number' },
    { key:'tasaOcupacion', label:'% Ocupación', type:'percent' },
    { key:'tasaDesempleo', label:'% Desempleo', type:'percent' },
    { key:'mujeresCabezaFamilia', label:'Mujeres cabeza familia', type:'number' },
    { key:'mujeresCabezaFamiliaPct', label:'% Jefatura mujer', type:'percent' },
    { key:'adultosMayores', label:'Adultos mayores', type:'number' },
    { key:'pobreza', label:'Pobreza', type:'percent' },
    { key:'pobrezaMonetaria', label:'Pobreza monetaria', type:'percent' },
    { key:'recicladoresOficio', label:'Recicladores oficio', type:'number' },
    { key:'recicladoresOficioMujeres', label:'Recicladoras', type:'number' },
    { key:'asociacionesRecicladores', label:'Asociaciones', type:'number' },
    { key:'asociacionesRuor', label:'RUOR', type:'number' },
    { key:'empleoPeriodo', label:'Periodo', type:'text' }
  ];

  const REPORT_FIELDS = [
    { key:'nombre', label:'Localidad', type:'text', width:24 },
    { key:'numero', label:'N.º', type:'number', width:7 },
    { key:'empleoOcupados', label:'Empleo ocupado', type:'number', width:17 },
    { key:'empleoDesocupados', label:'Empleo desocupado', type:'number', width:18 },
    { key:'empleoPet', label:'Población económicamente activa', type:'number', width:20 },
    { key:'empleoPoblacionEdadTrabajar', label:'Población en edad de trabajar', type:'number', width:20 },
    { key:'tasaOcupacion', label:'% Ocupación', type:'percent', width:13 },
    { key:'tasaDesempleo', label:'% Desempleo', type:'percent', width:13 },
    { key:'empleoPeriodo', label:'Periodo empleo', type:'text', width:14 },
    { key:'mujeresCabezaFamilia', label:'Mujeres cabeza de familia', type:'number', width:20 },
    { key:'mujeresCabezaFamiliaPct', label:'% Jefatura mujer', type:'percent', width:16 },
    { key:'hogaresCabezaFamilia', label:'Hogares con cabeza de familia', type:'number', width:20 },
    { key:'hogaresCabezaMujer', label:'Hogares con mujer cabeza', type:'number', width:19 },
    { key:'hogaresCabezaHombre', label:'Hogares con hombre cabeza', type:'number', width:19 },
    { key:'hogaresPeriodo', label:'Periodo hogares', type:'text', width:14 },
    { key:'adultosMayores', label:'Adultos mayores', type:'number', width:16 },
    { key:'adultosMayoresMujeres', label:'Adultos mayores mujeres', type:'number', width:18 },
    { key:'adultosMayoresHombres', label:'Adultos mayores hombres', type:'number', width:18 },
    { key:'adultosMayoresPeriodo', label:'Periodo adultos mayores', type:'text', width:15 },
    { key:'pobreza', label:'Pobreza', type:'percent', width:12 },
    { key:'pobrezaMonetaria', label:'Pobreza monetaria', type:'percent', width:16 },
    { key:'pobrezaMonetariaExtrema', label:'Pobreza monetaria extrema', type:'percent', width:18 },
    { key:'pobrezaPeriodo', label:'Periodo pobreza', type:'text', width:14 },
    { key:'pobrezaMonetariaPeriodo', label:'Periodo pobreza monetaria', type:'text', width:16 },
    { key:'pobrezaMonetariaExtremaPeriodo', label:'Periodo pobreza extrema', type:'text', width:16 },
    { key:'recicladoresOficio', label:'Recicladores de oficio', type:'number', width:18 },
    { key:'recicladoresOficioMujeres', label:'Recicladoras mujeres', type:'number', width:17 },
    { key:'recicladoresOficioHombres', label:'Recicladores hombres', type:'number', width:17 },
    { key:'recicladoresCabezaFamilia', label:'Recicladores cabeza de familia', type:'number', width:19 },
    { key:'recicladoresAdultosMayores', label:'Recicladores adultos mayores', type:'number', width:19 },
    { key:'recicladoresPeriodo', label:'Periodo recicladores', type:'text', width:15 },
    { key:'recicladoresDisponible', label:'Dato recicladores publicado', type:'text', width:16 },
    { key:'asociacionesRecicladores', label:'Asociaciones de recicladores', type:'number', width:20 },
    { key:'asociacionesRuor', label:'Asociaciones RUOR', type:'number', width:16 },
    { key:'asociacionesNoInclusion', label:'Asociaciones no inclusión', type:'number', width:17 },
    { key:'asociacionesRetirada', label:'Asociaciones retiradas', type:'number', width:17 },
    { key:'asociacionesAfiliados', label:'Afiliados a asociaciones', type:'number', width:18 },
    { key:'asociacionesMujeresLideres', label:'Mujeres líderes', type:'number', width:15 },
    { key:'asociacionesHombresLideres', label:'Hombres líderes', type:'number', width:15 },
    { key:'asociacionesPeriodo', label:'Periodo asociaciones', type:'text', width:15 },
    { key:'asociacionesDisponible', label:'Dato asociaciones publicado', type:'text', width:16 }
  ];

  const CSV_FIELDS = [
    'id','nombre','numero',
    'empleoOcupados','empleoDesocupados','empleoPet','empleoPoblacionEdadTrabajar','tasaOcupacion','tasaDesempleo','empleoPeriodo',
    'mujeresCabezaFamilia','mujeresCabezaFamiliaPct','hogaresCabezaFamilia','hogaresCabezaMujer','hogaresCabezaHombre','hogaresPeriodo',
    'adultosMayores','adultosMayoresHombres','adultosMayoresMujeres','adultosMayoresPeriodo',
    'pobreza','pobrezaMonetaria','pobrezaMonetariaExtrema','pobrezaPeriodo','pobrezaMonetariaPeriodo','pobrezaMonetariaExtremaPeriodo',
    'recicladoresOficio','recicladoresOficioMujeres','recicladoresOficioHombres','recicladoresCabezaFamilia','recicladoresAdultosMayores','recicladoresPeriodo','recicladoresDisponible',
    'asociacionesRecicladores','asociacionesRuor','asociacionesNoInclusion','asociacionesRetirada','asociacionesAfiliados','asociacionesMujeresLideres','asociacionesHombresLideres','asociacionesPeriodo','asociacionesDisponible'
  ];

  const state = {
    data:null,
    localidad:'todas',
    metrica:'empleoOcupados',
    buscar:'',
    historicoMetrica:'empleoOcupados',
    actualizando:false,
    error:null
  };

  function esc(value){
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));
  }
  function num(value){ return typeof value === 'number' && Number.isFinite(value) ? value : null; }
  function has(value){ return value !== null && value !== undefined && value !== ''; }
  function number(value){ return num(Number(value)); }
  function formatInt(value){
    if(!has(value) || num(Number(value)) == null) return 'Sin dato';
    return Math.round(Number(value)).toLocaleString('es-CO');
  }
  function formatDecimal(value, digits = 1){
    if(!has(value) || num(Number(value)) == null) return 'Sin dato';
    return Number(value).toLocaleString('es-CO', { minimumFractionDigits:0, maximumFractionDigits:digits });
  }
  function formatPercent(value, digits = 1){
    if(!has(value) || num(Number(value)) == null) return 'Sin dato';
    return formatDecimal(value, digits) + '%';
  }
  function formatMetric(value, type = 'number'){
    if(!has(value) || num(Number(value)) == null) return 'Sin dato';
    if(type === 'percent') return formatPercent(value, 1);
    return formatInt(value);
  }
  function fmtForMetric(value, metricKey){
    const metric = METRICS.find(m => m.key === metricKey);
    return formatMetric(value, metric ? metric.type : 'number');
  }
  function monthLabel(month){
    const match = String(month || '').match(/^(\d{4})-(\d{2})$/);
    if(!match) return String(month || 'Sin periodo');
    const months = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
    return months[Number(match[2]) - 1] + ' ' + match[1];
  }
  function dateTime(value){
    if(!value) return 'Sin actualización';
    const date = new Date(value);
    if(Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString('es-CO', { dateStyle:'long', timeStyle:'short', timeZone:'America/Bogota' });
  }
  function api(path){
    const prefix = window.location.pathname.indexOf('/campana') === 0 ? '/campana/' : '';
    return prefix + path.replace(/^\.?\//, '');
  }
  function sourceUrl(value){
    return /^https?:\/\//i.test(String(value || '')) ? String(value) : '#';
  }

  async function fetchJson(url, options = {}){
    const response = await fetch(url, Object.assign({ cache:'no-store' }, options));
    const payload = await response.json().catch(() => ({}));
    if(!response.ok){
      const error = new Error(payload.error || payload.mensaje || payload.message || ('HTTP ' + response.status));
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  async function loadData(force = false){
    const root = document.getElementById(ROOT_ID);
    if(!root) return;
    state.actualizando = force;
    renderStatus(force ? 'Consultando las fuentes oficiales y actualizando…' : 'Cargando la última instantánea verificada…');
    render();
    try{
      let payload;
      if(force){
        const result = await fetchJson(api('api/analitica-bogota/actualizar'), { method:'POST', headers:{ 'Content-Type':'application/json' }, body:'{}' });
        payload = result.data || result;
        if(!result.ok) throw new Error(result.mensaje || 'No se pudo actualizar; se conserva la instantánea anterior.');
      }else{
        try{
          payload = await fetchJson(api('api/analitica-bogota') + '?t=' + Date.now());
        }catch(apiError){
          const canFallback = !apiError.status || apiError.status === 404 || apiError.status >= 500;
          if(!canFallback) throw apiError;
          const fallback = new URL('data/analitica-bogota.json', window.location.href);
          payload = await fetchJson(fallback.href);
        }
      }
      state.data = payload;
      state.error = payload.ok === false ? 'Algunas fuentes no pudieron actualizarse; se conservan cifras previas cuando existen.' : null;
      const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
      // Permitir #analitica-bogota?localidad=usaquen sin forzar recarga.
      if(params.get('localidad')) state.localidad = params.get('localidad') || 'todas';
    }catch(error){
      state.error = error && error.message ? error.message : String(error);
      const authBlocked = error && (error.status === 401 || error.status === 403);
      if(!state.data && !authBlocked){
        try{
          const fallback = new URL('data/analitica-bogota.json', window.location.href);
          state.data = await fetchJson(fallback.href);
          state.error = 'No se pudo conectar con la API; se muestra la última instantánea incluida.';
        }catch(_ignored){
          state.data = { localidades:[], totales:{}, fuentes:[], historicoMensual:[] };
        }
      } else if(!state.data){
        state.data = { localidades:[], totales:{}, fuentes:[], historicoMensual:[] };
      }
    }finally{
      state.actualizando = false;
      render();
    }
  }

  function renderStatus(message){
    const status = document.getElementById('ab-status');
    if(status) status.textContent = message;
  }

  function locations(){
    return (state.data && state.data.localidades ? state.data.localidades : []).slice().sort((a,b) => Number(a.numero || 0) - Number(b.numero || 0));
  }
  function selectedLocations(){
    const all = locations();
    const query = state.buscar.trim().toLowerCase();
    return all.filter(loc => {
      const matchLocalidad = state.localidad === 'todas' || loc.id === state.localidad;
      const matchQuery = !query || (loc.nombre + ' ' + loc.localidad + ' ' + loc.id).toLowerCase().includes(query);
      return matchLocalidad && matchQuery;
    });
  }
  function scopeLocations(){
    const all = locations();
    if(state.localidad === 'todas') return all;
    return all.filter(loc => loc.id === state.localidad);
  }
  function sum(key, records = scopeLocations()){
    const vals = records.map(r => Number(r[key])).filter(v => Number.isFinite(v));
    return vals.length ? vals.reduce((a,v) => a + v, 0) : null;
  }
  function avg(key, records = scopeLocations()){
    const vals = records.map(r => Number(r[key])).filter(v => Number.isFinite(v));
    return vals.length ? vals.reduce((a,v) => a + v, 0) / vals.length : null;
  }
  function top(key, records = scopeLocations()){
    const candidates = records.filter(r => Number.isFinite(Number(r[key])) && has(r[key]));
    if(!candidates.length) return null;
    return candidates.slice().sort((a,b) => Number(b[key]) - Number(a[key]))[0];
  }
  function currentSummary(){
    const data = state.data || {};
    if(state.localidad === 'todas' && data.totales && Object.keys(data.totales).length) return data.totales;
    const records = scopeLocations();
    const ocupados = sum('empleoOcupados', records);
    const desocupados = sum('empleoDesocupados', records);
    const poblacion = sum('empleoPoblacionEdadTrabajar', records);
    const pea = (ocupados || 0) + (desocupados || 0);
    const hogares = sum('hogaresCabezaFamilia', records);
    const hogaresMujer = sum('hogaresCabezaMujer', records);
    return {
      empleoOcupados: ocupados,
      empleoDesocupados: desocupados,
      empleoPet: pea,
      empleoPoblacionEdadTrabajar: poblacion,
      tasaOcupacion: poblacion ? (ocupados || 0) / poblacion * 100 : avg('tasaOcupacion', records),
      tasaDesempleo: pea ? (desocupados || 0) / pea * 100 : avg('tasaDesempleo', records),
      mujeresCabezaFamilia: sum('mujeresCabezaFamilia', records),
      mujeresCabezaFamiliaPct: hogares ? (hogaresMujer || 0) / hogares * 100 : avg('mujeresCabezaFamiliaPct', records),
      hogaresCabezaFamilia: hogares,
      hogaresCabezaMujer: hogaresMujer,
      adultosMayores: sum('adultosMayores', records),
      adultosMayoresMujeres: sum('adultosMayoresMujeres', records),
      adultosMayoresHombres: sum('adultosMayoresHombres', records),
      pobrezaPromedio: avg('pobreza', records),
      pobrezaMonetariaPromedio: avg('pobrezaMonetaria', records),
      recicladoresOficio: sum('recicladoresOficio', records),
      recicladoresOficioMujeres: sum('recicladoresOficioMujeres', records),
      recicladoresCabezaFamilia: sum('recicladoresCabezaFamilia', records),
      asociacionesRecicladores: sum('asociacionesRecicladores', records),
      asociacionesRuor: sum('asociacionesRuor', records),
      asociacionesNoInclusion: sum('asociacionesNoInclusion', records),
      asociacionesAfiliados: sum('asociacionesAfiliados', records),
      asociacionesMujeresLideres: sum('asociacionesMujeresLideres', records)
    };
  }

  function kpiCard(label, value, foot, type = 'number', accent = '#5B2A86', icon = 'chart'){
    return '<article class="pbi-kpi" style="--pbi-accent:' + accent + '">'
      + '<div class="pbi-kpi-top"><span>' + esc(label) + '</span><i aria-hidden="true" data-icon="' + esc(icon) + '"></i></div>'
      + '<strong>' + (type === 'raw' ? value : formatMetric(value, type)) + '</strong>'
      + '<small>' + foot + '</small></article>';
  }

  function renderKpis(scope = scopeLocations()){
    const s = currentSummary();
    const count = scope.length;
    const pobrezaMax = top('pobreza', scope);
    const scopeLabel = state.localidad === 'todas' ? '20 localidades' : esc(scope[0] ? scope[0].nombre : 'Localidad');
    return kpiCard('Empleo ocupado', s.empleoOcupados, '<b>' + formatPercent(s.tasaOcupacion) + '</b> ocupación · ' + formatPercent(s.tasaDesempleo) + ' desempleo', 'number', '#2F6FED', 'work')
      + kpiCard('Mujeres cabeza de familia', s.mujeresCabezaFamilia, '<b>' + formatPercent(s.mujeresCabezaFamiliaPct || s.hogaresCabezaMujerPct) + '</b> de hogares · jefatura femenina', 'number', '#A94AA7', 'people')
      + kpiCard('Adultos mayores', s.adultosMayores, '60 años y más · <b>' + formatInt(s.adultosMayoresMujeres) + '</b> mujeres', 'number', '#7C3AED', 'age')
      + kpiCard('Personas en estado de pobreza', s.pobrezaPromedio != null ? s.pobrezaPromedio : s.pobrezaMonetariaPromedio, pobrezaMax ? 'Mayor pobreza: <b>' + esc(pobrezaMax.nombre) + '</b> ' + formatPercent(pobrezaMax.pobreza) : 'Pobreza por localidad', 'percent', '#B03A2E', 'poverty')
      + kpiCard('Asociaciones de recicladores', s.asociacionesRecicladores, '<b>' + formatInt(s.asociacionesRuor) + '</b> RUOR · ' + formatInt(s.asociacionesNoInclusion) + ' no inclusión', 'number', '#5B2A86', 'recycle')
      + kpiCard('Recicladores de oficio', s.recicladoresOficio, '<b>' + formatInt(s.recicladoresOficioMujeres) + '</b> mujeres · ' + formatInt(s.recicladoresCabezaFamilia) + ' cabeza de familia', 'number', '#1F8A4C', 'recycle')
      + kpiCard('Localidades', count, scopeLabel + ' · actualización mensual', 'number', '#A56A12', 'map');
  }

  function renderBarChart(records, metricKey, options = {}){
    const metric = METRICS.find(m => m.key === metricKey) || { label:metricKey, type:'number', color:'#5B2A86' };
    const usable = records.filter(r => Number.isFinite(Number(r.value)) && has(r.value)).map(r => ({ name:r.name, id:r.id || '', value:Number(r.value) }));
    if(!usable.length) return '<div class="pbi-empty">Sin dato oficial verificado para este filtro.</div>';
    const sorted = options.preserveOrder ? usable : usable.slice().sort((a,b) => b.value - a.value);
    const limited = sorted.slice(0, options.limit || 12);
    const max = Math.max(...limited.map(item => Math.abs(item.value)), 1);
    const color = options.color || metric.color || '#5B2A86';
    return '<div class="pbi-bars">' + limited.map(item => {
      const width = Math.max(1.5, Math.min(100, Math.abs(item.value) / max * 100));
      const negative = item.value < 0 ? ' negative' : '';
      return '<div class="pbi-bar-row' + negative + '">'
        + '<span class="pbi-bar-label" title="' + esc(item.name) + '">' + esc(item.name) + '</span>'
        + '<span class="pbi-bar-track"><i style="width:' + width.toFixed(1) + '%;background:' + color + '"></i></span>'
        + '<strong title="' + esc(fmtForMetric(item.value, metricKey)) + '">' + esc(metric.type === 'percent' ? formatPercent(item.value,1) : formatInt(item.value)) + '</strong>'
        + '</div>';
    }).join('') + '</div>';
  }

  function renderDonut(records, metricKey){
    const positive = records.filter(r => Number(r[metricKey]) > 0).sort((a,b) => Number(b[metricKey]) - Number(a[metricKey]));
    const total = positive.reduce((a,r) => a + Number(r[metricKey] || 0), 0);
    if(!total) return '<div class="pbi-empty">Sin dato.</div>';
    const colors = ['#5B2A86','#7C3AED','#1F8A4C','#2F6FED','#A56A12','#C23B3B','#A94AA7','#B9B2C6'];
    let acc = 0;
    const segments = positive.slice(0, 8).map((r,i) => {
      const value = Number(r[metricKey]);
      const start = acc;
      acc += value / total * 100;
      return { name:r.nombre, pct:value / total * 100, start, end:acc, color:colors[i % colors.length], value };
    });
    const stops = segments.map(s => s.color + ' ' + s.start.toFixed(2) + '% ' + s.end.toFixed(2) + '%').join(', ');
    return '<div class="pbi-donut-wrap"><div class="pbi-donut" style="background:conic-gradient(' + stops + ')"><span>' + formatInt(total) + '<small>Total</small></span></div>'
      + '<ul class="pbi-donut-legend">' + segments.slice(0,6).map(s => '<li><i style="background:' + s.color + '"></i><span>' + esc(s.name) + '</span><strong>' + formatPercent(s.pct,0) + '</strong></li>').join('') + '</ul></div>';
  }

  function renderHeatCell(value, type, max){
    if(!has(value) || num(Number(value)) == null) return '<td class="muted" title="Sin dato oficial verificado">Sin dato</td>';
    const n = Number(value);
    const intensity = max > 0 ? Math.min(4, Math.floor(Math.abs(n) / max * 5)) : 0;
    const cls = type === 'text' ? '' : ' heat-' + intensity;
    return '<td class="' + cls + '">' + esc(formatMetric(n, type)) + '</td>';
  }

  function renderTable(){
    const rows = selectedLocations();
    if(!rows.length) return '<div class="pbi-empty">No hay localidades que coincidan con los filtros.</div>';
    const numericMax = {};
    TABLE_COLUMNS.forEach(col => {
      if(col.type === 'text') return;
      numericMax[col.key] = Math.max(...rows.map(r => Number(r[col.key]) || 0), 1);
    });
    return '<div class="pbi-table-wrap"><table class="pbi-table"><thead><tr>' + TABLE_COLUMNS.map(col => '<th class="' + (col.type === 'number' || col.type === 'percent' ? 'num' : '') + '">' + esc(col.label) + '</th>').join('') + '</tr></thead><tbody>'
      + rows.map(loc => '<tr data-loc="' + esc(loc.id) + '">' + TABLE_COLUMNS.map(col => {
          if(col.key === 'nombre') return '<td class="loc-name"><button type="button" class="ab-loc-link" data-loc-id="' + esc(loc.id) + '">' + esc(loc.nombre) + '</button><small>Localidad ' + esc(loc.numero || '') + '</small></td>';
          if(col.type === 'text') return '<td>' + esc(loc[col.key] || 'Sin dato') + '</td>';
          const value = loc[col.key];
          let cls = 'num';
          let output = 'Sin dato';
          if(!has(value) || num(Number(value)) == null){
            cls += ' muted';
            output = 'Sin dato';
          }else{
            const max = numericMax[col.key] || 1;
            const intensity = max > 0 ? Math.min(4, Math.floor(Math.abs(Number(value)) / max * 5)) : 0;
            cls += ' heat-' + intensity;
            output = esc(formatMetric(Number(value), col.type));
          }
          return '<td class="' + cls + '"' + (output === 'Sin dato' ? ' title="Sin dato oficial verificado"' : '') + '>' + output + '</td>';
        }).join('') + '</tr>').join('')
      + '</tbody></table></div>';
  }

  function renderDetails(loc){
    if(!loc) return '';
    const fields = [
      ['Empleo', 'empleoOcupados','empleoDesocupados','tasaOcupacion','tasaDesempleo','empleoPeriodo'],
      ['Mujeres', 'mujeresCabezaFamilia','mujeresCabezaFamiliaPct','hogaresCabezaFamilia','hogaresCabezaMujer','hogaresPeriodo'],
      ['Adultos mayores', 'adultosMayores','adultosMayoresMujeres','adultosMayoresHombres','adultosMayoresPeriodo'],
      ['Pobreza', 'pobreza','pobrezaMonetaria','pobrezaMonetariaExtrema','pobrezaPeriodo','pobrezaMonetariaPeriodo'],
      ['Recicladores', 'recicladoresOficio','recicladoresOficioMujeres','recicladoresOficioHombres','recicladoresCabezaFamilia','recicladoresAdultosMayores','recicladoresPeriodo'],
      ['Asociaciones', 'asociacionesRecicladores','asociacionesRuor','asociacionesNoInclusion','asociacionesRetirada','asociacionesAfiliados','asociacionesMujeresLideres','asociacionesPeriodo']
    ];
    return '<div class="pbi-details"><h3>' + esc(loc.nombre) + '</h3>' + fields.map(group => '<section><h4>' + esc(group[0]) + '</h4><dl>' + group.slice(1).map(key => '<div><dt>' + esc(labelFor(key)) + '</dt><dd>' + esc(has(loc[key]) ? (typeof loc[key] === 'number' ? formatDecimal(loc[key],1) : loc[key]) : 'Sin dato') + '</dd></div>').join('') + '</dl></section>').join('') + '</div>';
  }
  function labelFor(key){
    const metric = METRICS.find(m => m.key === key);
    if(metric) return metric.label;
    const extra = {
      empleoPet:'Población económicamente activa', empleoPoblacionEdadTrabajar:'Población en edad de trabajar', empleoPeriodo:'Periodo empleo',
      hogaresCabezaFamilia:'Hogares con cabeza de familia', hogaresCabezaMujer:'Hogares con mujer cabeza', hogaresCabezaHombre:'Hogares con hombre cabeza', hogaresPeriodo:'Periodo hogares',
      pobrezaMonetariaPeriodo:'Periodo pobreza monetaria', pobrezaMonetariaExtremaPeriodo:'Periodo pobreza extrema', recicladoresOficioHombres:'Recicladores hombres', recicladoresAdultosMayores:'Recicladores adultos mayores',
      asociacionesRetirada:'Asociaciones retiradas', asociacionesHombresLideres:'Hombres líderes', asociacionesPeriodo:'Periodo asociaciones', adultosMayoresPeriodo:'Periodo adultos mayores', pobrezaPeriodo:'Periodo pobreza'
    };
    return extra[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
  }

  function renderHistory(){
    const history = ((state.data && (state.data.historicoMensual || state.data.historico)) || []).slice(-12);
    const key = state.historicoMetrica;
    if(!history.length) return '<div class="pbi-empty">El histórico mensual se construye con la primera actualización y se conserva una instantánea por mes.</div>';
    const rows = history.map(item => ({ name:monthLabel(item.periodoMes), value:item[key], id:item.periodoMes }));
    return renderBarChart(rows, key, { preserveOrder:true, limit:12 });
  }

  function renderSources(){
    const fuentes = (state.data && state.data.fuentes) || [];
    const errores = (state.data && state.data.errores) || [];
    return '<div class="pbi-source-list">' + fuentes.map(src => '<article class="pbi-source">'
      + '<span class="pbi-source-kicker">' + esc(src.periodicidadFuente || src.periodicidad || 'Fuente oficial') + '</span>'
      + '<h3>' + esc(src.nombre || src.fuente || 'Fuente') + '</h3>'
      + '<p>' + esc(src.indicador || '') + '</p>'
      + '<p class="pbi-source-name">' + esc(src.fuente || 'Datos Abiertos Bogotá') + '</p>'
      + '<p class="pbi-source-period">Periodo: ' + esc(src.periodo || 'Último publicado') + '</p>'
      + (sourceUrl(src.url) !== '#' ? '<a href="' + esc(sourceUrl(src.url)) + '" target="_blank" rel="noopener">Abrir conjunto oficial</a>' : '')
      + '</article>').join('') + '</div>'
      + (errores.length ? '<details class="pbi-errors"><summary>Fuentes con incidencias en la última actualización</summary><ul>' + errores.map(e => '<li><strong>' + esc(e.fuente) + ':</strong> ' + esc(e.error) + '</li>').join('') + '</ul></details>' : '');
  }

  function renderMethodology(){
    const data = state.data || {};
    const methodology = data.metodologia || [];
    const limits = data.limitaciones || [];
    return '<div class="pbi-two-col"><section class="pbi-panel"><h3>Metodología</h3><ul>' + methodology.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul></section>'
      + '<section class="pbi-panel"><h3>Límites y transparencia</h3><ul>' + limits.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul><p class="pbi-note"><strong>Regla clave:</strong> “Sin dato” no es cero. Los totales no suman localidades si la fuente no publica el valor.</p></section></div>';
  }

  function render(){
    const root = document.getElementById(ROOT_ID);
    if(!root) return;
    const data = state.data || {};
    const locs = locations();
    const scope = scopeLocations();
    const metricOptions = METRICS.map(m => '<option value="' + esc(m.key) + '"' + (m.key === state.metrica ? ' selected' : '') + '>' + esc(m.label) + '</option>').join('');
    const historyOptions = METRICS.filter(m => m.type !== 'text').map(m => '<option value="' + esc(m.key) + '"' + (m.key === state.historicoMetrica ? ' selected' : '') + '>' + esc(m.label) + '</option>').join('');
    const locOptions = '<option value="todas"' + (state.localidad === 'todas' ? ' selected' : '') + '>Todas las localidades</option>' + locs.map(loc => '<option value="' + esc(loc.id) + '"' + (loc.id === state.localidad ? ' selected' : '') + '>' + esc(loc.nombre) + '</option>').join('');
    const metric = METRICS.find(m => m.key === state.metrica) || METRICS[0];
    const chartRecords = scope.map(loc => ({ id:loc.id, name:loc.nombre, value:loc[metric.key] }));
    const updated = data.actualizadoEn ? dateTime(data.actualizadoEn) : 'Sin actualización';
    const period = data.actualizadoMes ? monthLabel(data.actualizadoMes) : 'Sin periodo';
    const statusText = state.actualizando ? 'Actualizando…' : (state.error ? 'Atención' : 'Fuentes verificadas');
    const statusClass = state.actualizando ? 'loading' : (state.error ? 'warn' : 'ok');

    root.innerHTML = ''
      + '<div class="pbi-dashboard">'
      +   '<div class="pbi-toolbar">'
      +     '<div class="pbi-brand"><img src="assets/identidad/isotipo.svg" alt="" aria-hidden="true"><div><strong>Analítica Bogotá</strong><span>Power BI · Violeta Mendoza Sarabia</span></div></div>'
      +     '<div class="pbi-actions"><button type="button" id="ab-refresh" class="pbi-btn" ' + (state.actualizando ? 'disabled' : '') + '>Actualizar fuentes</button><button type="button" id="ab-download" class="pbi-btn">Descargar informe Excel</button><a class="pbi-btn primary" href="analitica-bogota-informe.html' + (state.localidad !== 'todas' ? '?localidad=' + encodeURIComponent(state.localidad) : '') + '" target="_blank" rel="noopener">Informe PDF / imprimir</a></div>'
      +   '</div>'
      +   '<div class="pbi-ribbon"><span class="pbi-pill ' + statusClass + '">' + esc(statusText) + '</span><span>Corte <b>' + esc(period) + '</b></span><span>Actualizado <b>' + esc(updated) + '</b></span><span>Actualización <b>Mensual automática</b></span><span>Fuente <b>Datos Abiertos Bogotá</b></span></div>'
      +   (state.error ? '<div class="pbi-alert">' + esc(state.error) + '</div>' : '')
      +   '<div class="pbi-status" id="ab-status" role="status">' + esc(state.actualizando ? 'Actualizando…' : 'Datos listos') + '</div>'
      +   '<section class="pbi-slicers" aria-label="Filtros">'
      +     '<label>Localidad<select id="ab-localidad">' + locOptions + '</select></label>'
      +     '<label>Indicador<select id="ab-metrica">' + metricOptions + '</select></label>'
      +     '<label>Buscar localidad<input id="ab-search" type="search" value="' + esc(state.buscar) + '" placeholder="Escribe una localidad"></label>'
      +     '<button type="button" id="ab-clear" class="pbi-btn quiet">Limpiar filtros</button>'
      +   '</section>'
      +   '<section class="pbi-kpis">' + renderKpis(scope) + '</section>'
      +   '<div class="pbi-main-grid">'
      +     '<article class="pbi-panel pbi-visual pbi-visual-wide"><div class="pbi-panel-head"><div><h3>' + esc(metric.label) + '</h3><p>' + esc(metric.description || 'Comparativo por localidad') + '</p></div><span class="pbi-visual-badge">Ranking</span></div><div class="pbi-chart">' + renderBarChart(chartRecords, metric.key, { color:metric.color, limit:20 }) + '</div></article>'
      +     '<article class="pbi-panel pbi-visual"><div class="pbi-panel-head"><div><h3>Composición</h3><p>Participación por localidad</p></div><span class="pbi-visual-badge">Donut</span></div><div class="pbi-chart">' + renderDonut(scope, metric.type === 'percent' ? 'empleoOcupados' : metric.key) + '</div></article>'
      +   '</div>'
      +   '<article class="pbi-panel pbi-visual"><div class="pbi-panel-head"><div><h3>Evolución mensual</h3><p>Instantáneas conservadas mes a mes; no se interpolan meses sin actualización.</p></div><label class="pbi-inline-select">Indicador<select id="ab-historico">' + historyOptions + '</select></label></div><div class="pbi-chart">' + renderHistory() + '</div></article>'
      +   '<section class="pbi-panel pbi-matrix"><div class="pbi-panel-head"><div><h3>Matriz por localidad</h3><p>Filtros aplicados · condicional de intensidad · “Sin dato” no equivale a cero</p></div><span class="pbi-visual-badge">' + scope.length + ' localidades</span></div>' + renderTable() + '</section>'
      +   (state.localidad !== 'todas' ? renderDetails(scope[0]) : renderInsights())
      +   '<section class="pbi-panel pbi-sources"><div class="pbi-panel-head"><div><h3>Fuentes oficiales y actualización</h3><p>Revisión automática mensual; cada fuente conserva su periodicidad real.</p></div><span class="pbi-visual-badge">' + ((data.fuentes || []).length) + ' fuentes</span></div>' + renderSources() + '</section>'
      +   renderMethodology()
      +   '<footer class="pbi-footnote">Informe automático generado por la campaña · Uso interno · No incluye datos personales individuales · Los datos abiertos se atribuyen a sus entidades publicadoras. No se sustituye “sin dato” por cero.</footer>'
      + '</div>';
    bind();
  }

  function renderInsights(){
    const scope = scopeLocations();
    const insights = [
      { title:'Mayor pobreza', key:'pobreza', value:'pobreza', metric:'pobreza' },
      { title:'Más adultos mayores', key:'adultosMayores', metric:'adultosMayores' },
      { title:'Más hogares con mujer cabeza de familia', key:'mujeresCabezaFamilia', metric:'mujeresCabezaFamilia' },
      { title:'Mayor desempleo', key:'tasaDesempleo', metric:'tasaDesempleo' },
      { title:'Más recicladores de oficio', key:'recicladoresOficio', metric:'recicladoresOficio' },
      { title:'Más asociaciones de recicladores', key:'asociacionesRecicladores', metric:'asociacionesRecicladores' }
    ];
    return '<section class="pbi-panel pbi-insights"><div class="pbi-panel-head"><div><h3>Insights para acción política</h3><p>Localidades que requieren análisis o respuesta; no implica causalidad.</p></div></div><div class="pbi-insight-grid">' + insights.map(item => {
      const winner = top(item.key, scope);
      return '<article><span>' + esc(item.title) + '</span><strong>' + (winner ? esc(winner.nombre) : 'Sin dato') + '</strong><small>' + (winner ? esc(fmtForMetric(winner[item.key], item.metric)) : 'Sin dato oficial') + '</small></article>';
    }).join('') + '</div></section>';
  }

  function bind(){
    const byId = id => document.getElementById(id);
    const localidad = byId('ab-localidad');
    const metrica = byId('ab-metrica');
    const buscar = byId('ab-search');
    const historico = byId('ab-historico');
    const refresh = byId('ab-refresh');
    const download = byId('ab-download');
    const clear = byId('ab-clear');

    if(localidad) localidad.addEventListener('change', () => { state.localidad = localidad.value; render(); });
    if(metrica) metrica.addEventListener('change', () => { state.metrica = metrica.value; render(); });
    if(buscar) buscar.addEventListener('input', () => { state.buscar = buscar.value; render(); const next = document.getElementById('ab-search'); if(next){ next.focus(); next.selectionStart = next.selectionEnd = next.value.length; } });
    if(historico) historico.addEventListener('change', () => { state.historicoMetrica = historico.value; render(); });
    if(refresh) refresh.addEventListener('click', () => loadData(true));
    if(download) download.addEventListener('click', downloadProfessionalReport);
    if(clear) clear.addEventListener('click', () => { state.localidad='todas'; state.metrica='empleoOcupados'; state.buscar=''; render(); });

    document.querySelectorAll('.ab-loc-link').forEach(btn => btn.addEventListener('click', () => { state.localidad = btn.dataset.locId || 'todas'; render(); }));
  }

  function csvEscape(value){
    if(value == null) return '';
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    return /[",;\n\r]/.test(text) ? '"' + text.replace(/"/g,'""') + '"' : text;
  }
  function downloadCsv(){
    const records = selectedLocations();
    const fields = CSV_FIELDS;
    const lines = [fields.map(csvEscape).join(',')];
    records.forEach(record => lines.push(fields.map(key => csvEscape(record[key])).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type:'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0,10);
    a.href = url;
    a.download = 'analitica-bogota-' + date + (state.localidad !== 'todas' ? '-' + state.localidad : '') + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function downloadProfessionalReport(){
    const records = selectedLocations();
    const data = state.data || {};
    const summary = currentSummary();
    const scope = state.localidad === 'todas'
      ? 'Bogotá D.C. · ' + records.length + ' localidades'
      : (records[0] ? records[0].nombre + ' · localidad' : 'Localidad');
    const period = data.actualizadoMes ? monthLabel(data.actualizadoMes) : 'Sin periodo';
    const kpis = [
      { label:'Empleo ocupado', value:summary.empleoOcupados, type:'number', foot:'Ocupación ' + formatPercent(summary.tasaOcupacion) + ' · Desempleo ' + formatPercent(summary.tasaDesempleo) },
      { label:'Mujeres cabeza de familia', value:summary.mujeresCabezaFamilia, type:'number', foot:formatPercent(summary.mujeresCabezaFamiliaPct || summary.hogaresCabezaMujerPct) + ' de hogares · jefatura femenina' },
      { label:'Adultos mayores', value:summary.adultosMayores, type:'number', foot:'60 años y más · ' + formatInt(summary.adultosMayoresMujeres) + ' mujeres' },
      { label:'Personas en estado de pobreza', value:summary.pobrezaPromedio != null ? summary.pobrezaPromedio : summary.pobrezaMonetariaPromedio, type:'percent', foot:'Pobreza por localidad · promedio simple' },
      { label:'Recicladores de oficio', value:summary.recicladoresOficio, type:'number', foot:formatInt(summary.recicladoresOficioMujeres) + ' mujeres · RURO' },
      { label:'Asociaciones de recicladores', value:summary.asociacionesRecicladores, type:'number', foot:formatInt(summary.asociacionesRuor) + ' RUOR · ' + formatInt(summary.asociacionesNoInclusion) + ' no inclusión' }
    ];

    if(!window.CAMPANA_XLSX || typeof window.CAMPANA_XLSX.buildGeneric !== 'function'){
      state.error = 'No se pudo cargar el generador profesional de Excel.';
      render();
      return;
    }

    try{
      const blob = await window.CAMPANA_XLSX.buildGeneric({
        title:'Analítica de datos de Bogotá',
        subtitle:'Violeta Mendoza Sarabia · Aspirante al Concejo de Bogotá 2027 · Ruta Violeta',
        scope:scope,
        period:period,
        generated:new Date(),
        logoUrl:new URL('assets/identidad/logo-horizontal.png', window.location.href).href,
        kpis:kpis,
        fields:REPORT_FIELDS,
        records:records,
        sources:(data.fuentes || []).map(source => ({
          nombre:source.nombre || source.fuente || 'Fuente oficial',
          indicador:source.indicador || '',
          fuente:source.fuente || 'Datos Abiertos Bogotá',
          periodo:source.periodo || 'Último publicado',
          periodicidadFuente:source.periodicidadFuente || source.periodicidad || 'Revisión mensual',
          url:source.url || ''
        })),
        methodology:data.metodologia || [],
        notes:[
          'Snapshot: ' + (data.actualizadoEn || 'Sin actualización') + ' · Periodo ' + period + '.',
          'Filtros aplicados a esta exportación: ' + scope + (state.buscar ? ' · búsqueda “' + state.buscar + '”' : '') + '.',
          ...(data.limitaciones || [])
        ]
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const date = new Date().toISOString().slice(0,10);
      a.href = url;
      a.download = 'analitica-bogota-' + date + (state.localidad !== 'todas' ? '-' + state.localidad : '') + '.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      state.error = null;
    }catch(error){
      state.error = 'No se pudo generar el informe Excel: ' + (error && error.message ? error.message : error);
      render();
    }
  }

  function init(){
    const root = document.getElementById(ROOT_ID);
    if(!root) return;
    root.innerHTML = '<div class="pbi-empty">Cargando analítica de Bogotá…</div>';
    const navButton = document.querySelector('.nav button[data-section="analitica-bogota"]');
    if(navButton) navButton.addEventListener('click', () => { if(!state.data) loadData(); });
    loadData();
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
