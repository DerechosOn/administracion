// Informe imprimible / PDF de analítica mensual de Bogotá.
(function(){
  'use strict';

  function esc(value){ return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch])); }
  function has(value){ return value !== null && value !== undefined && value !== ''; }
  function num(value){ return typeof value === 'number' && Number.isFinite(value) ? value : null; }
  function int(value){ if(!has(value) || num(Number(value)) == null) return 'Sin dato'; return Math.round(Number(value)).toLocaleString('es-CO'); }
  function dec(value, digits=1){ if(!has(value) || num(Number(value)) == null) return 'Sin dato'; return Number(value).toLocaleString('es-CO',{maximumFractionDigits:digits}); }
  function pct(value){ if(!has(value) || num(Number(value)) == null) return 'Sin dato'; return dec(value,1) + '%'; }
  function moneyless(value){ return value; }
  function cellNumber(value, percent = false){ return has(value) && num(Number(value)) != null ? (percent ? pct(value) : int(value)) : 'Sin dato'; }
  function cls(value){ return has(value) && num(Number(value)) != null ? 'num' : 'num muted'; }
  function date(value){ if(!value) return 'Sin actualización'; const d=new Date(value); return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString('es-CO',{dateStyle:'long',timeStyle:'short',timeZone:'America/Bogota'}); }
  function month(value){ const m=String(value || '').match(/^(\d{4})-(\d{2})$/); if(!m) return 'Sin periodo'; const names=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']; return names[Number(m[2])-1] + ' ' + m[1]; }
  function api(path){ return (window.location.pathname.indexOf('/campana') === 0 ? '/campana/' : '') + path.replace(/^\.?\//, ''); }
  function sum(records,key){ const vals=records.map(r=>Number(r[key])).filter(Number.isFinite); return vals.length ? vals.reduce((a,b)=>a+b,0) : null; }
  function avg(records,key){ const vals=records.map(r=>Number(r[key])).filter(Number.isFinite); return vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : null; }
  function top(records,key){ const vals=records.filter(r=>has(r[key]) && num(Number(r[key])) != null); if(!vals.length) return null; return vals.slice().sort((a,b)=>Number(b[key])-Number(a[key]))[0]; }
  function kpi(label,value,foot,type='number',clsName='',format=true){ return '<article class="report-kpi ' + clsName + '"><span>' + esc(label) + '</span><strong>' + (format ? (type === 'percent' ? pct(value) : int(value)) : value) + '</strong><small>' + esc(foot) + '</small></article>'; }

  function render(data){
    const all = (data.localidades || []).slice().sort((a,b)=>Number(a.numero || 0)-Number(b.numero || 0));
    const params = new URLSearchParams(window.location.search || '');
    const localidad = params.get('localidad') || 'todas';
    const records = localidad === 'todas' ? all : all.filter(r=>r.id === localidad);
    const scopeName = localidad === 'todas' ? 'Bogotá D.C. · 20 localidades' : (records[0] ? records[0].nombre + ' · localidad' : 'Localidad');
    const s = localidad === 'todas' && data.totales ? data.totales : null;
    const totals = s || {
      empleoOcupados:sum(records,'empleoOcupados'), empleoDesocupados:sum(records,'empleoDesocupados'), tasaOcupacion:avg(records,'tasaOcupacion'), tasaDesempleo:avg(records,'tasaDesempleo'),
      mujeresCabezaFamilia:sum(records,'mujeresCabezaFamilia'), mujeresCabezaFamiliaPct:avg(records,'mujeresCabezaFamiliaPct'), adultosMayores:sum(records,'adultosMayores'), adultosMayoresMujeres:sum(records,'adultosMayoresMujeres'),
      pobrezaPromedio:avg(records,'pobreza'), pobrezaMonetariaPromedio:avg(records,'pobrezaMonetaria'), recicladoresOficio:sum(records,'recicladoresOficio'), recicladoresOficioMujeres:sum(records,'recicladoresOficioMujeres'),
      asociacionesRecicladores:sum(records,'asociacionesRecicladores'), asociacionesRuor:sum(records,'asociacionesRuor'), asociacionesNoInclusion:sum(records,'asociacionesNoInclusion')
    };
    const insights = [
      ['Mayor pobreza','pobreza','pobreza'], ['Más adultos mayores','adultosMayores','adultosMayores'], ['Más hogares con mujer cabeza de familia','mujeresCabezaFamilia','mujeresCabezaFamilia'],
      ['Mayor desempleo','tasaDesempleo','tasaDesempleo'], ['Más recicladores de oficio','recicladoresOficio','recicladoresOficio'], ['Más asociaciones','asociacionesRecicladores','asociacionesRecicladores']
    ];
    const periodo = data.actualizadoMes ? month(data.actualizadoMes) : 'Sin periodo';
    const table = '<div style="overflow:auto"><table class="report-table"><thead><tr>'
      + ['Localidad','Empleo','% Ocup.','% Desoc.','Mujeres cabeza','Adultos mayores','Pobreza','Recicladores','Asociaciones','Periodo'].map((x,i)=>'<th class="' + (i > 0 && i < 9 ? 'num' : '') + '">' + esc(x) + '</th>').join('')
      + '</tr></thead><tbody>' + records.map(r => '<tr><td class="localidad">' + esc(r.nombre) + '</td>'
        + '<td class="' + cls(r.empleoOcupados) + '">' + cellNumber(r.empleoOcupados) + '</td>'
        + '<td class="' + cls(r.tasaOcupacion) + '">' + cellNumber(r.tasaOcupacion,true) + '</td>'
        + '<td class="' + cls(r.tasaDesempleo) + '">' + cellNumber(r.tasaDesempleo,true) + '</td>'
        + '<td class="' + cls(r.mujeresCabezaFamilia) + '">' + cellNumber(r.mujeresCabezaFamilia) + '</td>'
        + '<td class="' + cls(r.adultosMayores) + '">' + cellNumber(r.adultosMayores) + '</td>'
        + '<td class="' + cls(r.pobreza) + '">' + cellNumber(r.pobreza,true) + '</td>'
        + '<td class="' + cls(r.recicladoresOficio) + '">' + cellNumber(r.recicladoresOficio) + '</td>'
        + '<td class="' + cls(r.asociacionesRecicladores) + '">' + cellNumber(r.asociacionesRecicladores) + '</td>'
        + '<td>' + esc(r.empleoPeriodo || r.pobrezaPeriodo || r.adultosMayoresPeriodo || 'Sin dato') + '</td></tr>').join('')
      + '</tbody></table></div>';

    const sources = (data.fuentes || []).slice(0,8).map(src => '<article class="report-source"><h3>' + esc(src.nombre || 'Fuente') + '</h3><p>' + esc(src.indicador || '') + '</p><p>' + esc(src.fuente || 'Datos Abiertos Bogotá') + '</p><p><strong>Periodo:</strong> ' + esc(src.periodo || 'Último publicado') + ' · <strong>Actualización:</strong> ' + esc(src.periodicidadFuente || 'Mensual') + '</p>' + (src.url ? '<a href="' + esc(src.url) + '" target="_blank" rel="noopener">' + esc(src.url) + '</a>' : '') + '</article>').join('');

    const html = '<header class="report-header">'
      + '<img class="report-logo" src="assets/identidad/logo-horizontal.png" alt="Ruta Violeta">'
      + '<div class="report-header-tag"><span class="report-kicker">Informe ejecutivo mensual</span><strong>Analítica de datos de Bogotá · Campaña 2027</strong></div></header>'
      + '<section class="report-title"><h1>Crecimiento territorial y capacidades de campaña</h1><p><strong>Violeta Mendoza Sarabia</strong> · Aspirante al Concejo de Bogotá 2027 · ' + esc(scopeName) + '</p>'
      + '<div class="report-meta"><span>Corte <strong>' + esc(periodo) + '</strong></span><span>Actualizado <strong>' + esc(date(data.actualizadoEn)) + '</strong></span><span>Actualización <strong>Mensual automática</strong></span><span>Fuente <strong>Datos Abiertos Bogotá</strong></span></div></section>'
      + '<section class="report-kpis">'
      + kpi('Empleo ocupado', totals.empleoOcupados, 'Tasa ocupación ' + pct(totals.tasaOcupacion) + ' · Desempleo ' + pct(totals.tasaDesempleo),'number','',true)
      + kpi('Mujeres cabeza de familia', totals.mujeresCabezaFamilia, pct(totals.mujeresCabezaFamiliaPct || totals.hogaresCabezaMujerPct) + ' de hogares · jefatura femenina','number','',true)
      + kpi('Adultos mayores', totals.adultosMayores, '60 años y más · ' + int(totals.adultosMayoresMujeres) + ' mujeres','number','',true)
      + kpi('Pobreza', totals.pobrezaPromedio != null ? totals.pobrezaPromedio : totals.pobrezaMonetariaPromedio, 'Pobreza por localidad · promedio simple','percent','red',true)
      + kpi('Recicladores de oficio', totals.recicladoresOficio, int(totals.recicladoresOficioMujeres) + ' mujeres · RURO','number','green',true)
      + kpi('Asociaciones de recicladores', totals.asociacionesRecicladores, int(totals.asociacionesRuor) + ' RUOR · ' + int(totals.asociacionesNoInclusion) + ' no inclusión','number','',true)
      + '</section>'
      + '<section class="report-section"><h2>Insights para acción política</h2><div class="report-insights">' + insights.map(item => { const winner=top(records,item[1]); return '<article><span>' + esc(item[0]) + '</span><strong>' + (winner ? esc(winner.nombre) : 'Sin dato') + '</strong><small>' + (winner ? esc(cellNumber(winner[item[2]], item[1] === 'pobreza' || item[1] === 'tasaDesempleo')) : 'Sin dato oficial') + '</small></article>'; }).join('') + '</div></section>'
      + '<section class="report-section"><h2>Matriz detallada por localidad</h2><p class="report-lead">“Sin dato” no equivale a cero. Se muestra el último valor oficial disponible; no se imputan meses ni se confunden fuentes con distinta periodicidad.</p>' + table + '</section>'
      + '<section class="report-section"><h2>Fuentes oficiales</h2><div class="report-sources">' + sources + '</div></section>'
      + '<section class="report-notes"><p><strong>Metodología.</strong> Agregación por localidad. Empleo y jefatura femenina: Encuesta Multipropósito 2025 con ponderación oficial. Adultos mayores: población de 60 años y más. Pobreza: pobreza monetaria por localidad y extrema; IPM solo aparece aparte cuando la fuente lo publica. Recicladores de oficio: RURO. Asociaciones: RUOR.</p><p><strong>Limitaciones.</strong> No todas las fuentes publican periodicidad mensual. El sistema revisa y descarga actualizaciones cada mes; conserva una instantánea por mes; no crea variaciones mensuales sin datos oficiales. Localidades omitidas por la fuente no se interpretan automáticamente como cero.</p></section>'
      + '<div class="report-sign"><div><strong>Dirección de campaña</strong><span>Violeta Mendoza Sarabia · Aspirante al Concejo de Bogotá 2027</span></div><div class="report-sign-line"><span>Firma</span></div></div>'
      + '<p class="report-legal">Informe generado automáticamente por la aplicación de campaña el ' + esc(date(new Date().toISOString())) + '. No incluye datos de contacto individuales. Uso interno. Datos públicos con atribución a sus entidades publicadoras. Ley 1581 de 2012.</p>';

    document.getElementById('report').innerHTML = html;
  }

  async function fetchJson(url){ const r=await fetch(url,{cache:'no-store'}); if(!r.ok){ const error=new Error('HTTP ' + r.status); error.status=r.status; throw error; } return r.json(); }
  async function init(){
    const printButton=document.getElementById('ab-print'); if(printButton) printButton.addEventListener('click',()=>window.print());
    try{
      let data;
      try{ data=await fetchJson(api('api/analitica-bogota') + '?t=' + Date.now()); }
      catch(apiError){
        if(apiError.status === 401 || apiError.status === 403) throw apiError;
        const fallback=new URL('data/analitica-bogota.json',window.location.href); data=await fetchJson(fallback.href);
      }
      render(data);
    }catch(error){
      const report=document.getElementById('report'); if(report) report.innerHTML='<p class="report-empty">No se pudo cargar el informe: ' + esc(error.message || error) + '</p>';
    }
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
