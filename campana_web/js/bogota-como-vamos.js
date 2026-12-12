// Bogotá Cómo Vamos · copia verificada EPC 2026 + resultados publicados.
(function(){
  'use strict';

  const ROOT_ID = 'bogota-como-vamos-app';
  const SOURCE_URL = 'https://bogotacomovamos.org/datos/';
  const SOURCE_DASHBOARD = 'https://bogotacomovamos.org/datos/#cifras';
  const SOURCE_DOWNLOAD = 'https://bogotacomovamos.org/?sdm_process_download=1&download_id=24824';
  const LOGO_URL = 'assets/identidad/logo-horizontal.png';
  const state = {
    data:null,
    sheet:'',
    query:'',
    page:1,
    pageSize:50,
    printAll:false,
    error:null,
    loading:true,
    downloadingXlsx:false,
  };

  function esc(value){
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));
  }
  function has(value){ return value !== null && value !== undefined && value !== ''; }
  function isNumber(value){ return typeof value === 'number' && Number.isFinite(value); }
  function displayCell(value){
    if(!has(value)) return 'Sin dato';
    if(isNumber(value)) return Number(value).toLocaleString('es-CO', { maximumFractionDigits:12 });
    return String(value);
  }
  function rawCell(value){
    if(!has(value)) return 'Sin dato';
    return String(value);
  }
  function formatInt(value){ return isNumber(Number(value)) ? Math.round(Number(value)).toLocaleString('es-CO') : 'Sin dato'; }
  function dateTime(value){
    if(!value) return 'Sin actualización';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('es-CO', { dateStyle:'long', timeStyle:'short', timeZone:'America/Bogota' });
  }
  function sourceUrl(value){ return /^https?:\/\//i.test(String(value || '')) ? String(value) : SOURCE_URL; }
  function sheets(){ return Array.isArray(state.data && state.data.sheets) ? state.data.sheets : []; }
  function currentSheet(){ return sheets().find(sheet => sheet.name === state.sheet) || sheets()[0] || { name:'Sin hoja', rows:[], max_column:0, max_row:0 }; }
  function safeName(value){ return String(value || 'bogota-como-vamos').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9._-]+/g,'-').slice(0,100); }
  function downloadBlob(blob, filename){
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }
  function matchingRows(){
    const sheet = currentSheet();
    const query = state.query.trim().toLocaleLowerCase('es-CO');
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    return rows.map((row,index) => ({ row:Array.isArray(row) ? row : [], originalNumber:index + 1 })).filter(item => {
      if(!query) return true;
      return item.row.some(value => String(value == null ? '' : value).toLocaleLowerCase('es-CO').includes(query));
    });
  }
  function maxColumns(rows){
    const sheet = currentSheet();
    return Math.max(Number(sheet.max_column || 0), ...rows.map(item => item.row.length), ...((Array.isArray(sheet.rows) ? sheet.rows : []).slice(0,1).map(row => row.length)), 0);
  }
  function csvCell(value){ return '"' + rawCell(value).replace(/"/g,'""') + '"'; }
  function downloadCsv(){
    const sheet = currentSheet();
    const filtered = matchingRows();
    const width = maxColumns(filtered);
    const headings = Array.from({ length:width }, (_,i) => csvCell('Columna ' + (i + 1)));
    // Construir cada fila sin alterar `0`, celdas vacías ni `Sin dato`.
    const output = [['"Fila original"'].concat(headings).join(',')];
    filtered.forEach(item => output.push(csvCell(item.originalNumber) + ',' + Array.from({ length:width }, (_,i) => csvCell(item.row[i])).join(',')));
    const blob = new Blob(['\ufeff' + output.join('\r\n')], { type:'text/csv;charset=utf-8' });
    downloadBlob(blob, safeName('bogota-como-vamos-' + sheet.name + (state.query ? '-filtrado' : '-todo') + '.csv'));
  }
  async function downloadXlsx(){
    if(!window.CAMPANA_XLSX || typeof window.CAMPANA_XLSX.buildGeneric !== 'function'){
      window.alert('No se pudo cargar el generador XLSX institucional. Se puede descargar el CSV o el paquete original.');
      return;
    }
    const sheet = currentSheet();
    const filtered = matchingRows();
    const width = maxColumns(filtered);
    const fields = [{ key:'filaOriginal', label:'Fila original', type:'number', width:12 }].concat(Array.from({ length:width }, (_,i) => ({ key:'c' + i, label:'Columna ' + (i + 1), type:'text', width:22 })));
    const records = filtered.map(item => {
      const record = { filaOriginal:item.originalNumber };
      for(let i = 0; i < width; i++){
        const value = item.row[i];
        record['c' + i] = has(value) ? value : 'Sin dato';
      }
      return record;
    });
    state.downloadingXlsx = true; render();
    try{
      const blob = await window.CAMPANA_XLSX.buildGeneric({
        title:'Bogotá Cómo Vamos · ' + sheet.name,
        subtitle:'Violeta Mendoza Sarabia · Encuesta de Percepción Ciudadana 2026',
        scope:'Fuente Bogotá Cómo Vamos · copia verificada',
        period:'EPC 2026',
        fields,
        records,
        sources:[{ nombre:'Bogotá Cómo Vamos', indicador:sheet.name, fuente:'Encuesta de Percepción Ciudadana 2026', periodo:'2026', periodicidadFuente:'Revisar periodicidad oficial; no interpolación', url:SOURCE_URL }],
        methodology:[...((state.data && state.data.metodologia) || []), 'Copia celda a celda; Sin dato no equivale a cero; no se inventan encabezados de celdas combinadas.'],
        logoUrl:LOGO_URL,
      });
      downloadBlob(blob, safeName('bogota-como-vamos-' + sheet.name + '.xlsx'));
    }catch(error){
      window.alert('No se pudo generar XLSX: ' + (error && error.message ? error.message : error));
    }finally{ state.downloadingXlsx = false; render(); }
  }
  function printReport(){
    state.printAll = true;
    render();
    const done = () => { state.printAll = false; render(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 80);
  }

  function renderSource(){
    const data = state.data || {};
    const published = data.publicadoPorFuente || {};
    return `
      <section class="bcv-source">
        <div class="bcv-source-head"><div class="bcv-title-lockup"><img src="${LOGO_URL}" alt="Ruta Violeta" class="bcv-logo"><div><span class="bcv-kicker">Fuente oficial · Bogotá Cómo Vamos</span><h3>${esc(data.titulo || 'Bogotá Cómo Vamos')}</h3></div></div><span class="bcv-badge">EPC 2026</span></div>
        <p>${esc(published.encuesta || 'Encuesta de Percepción Ciudadana 2026')}. Página verificada: <a href="${esc(sourceUrl(data.fuenteUrl || SOURCE_URL))}" target="_blank" rel="noopener noreferrer">Bogotá Cómo Vamos · Datos</a>. <a href="${esc(sourceUrl(data.fuenteDashboardUrl || SOURCE_DASHBOARD))}" target="_blank" rel="noopener noreferrer">Encuesta de Percepción Ciudadana 2026</a>.</p>
        <div class="bcv-kpis">
          <article><span>Preguntas</span><strong>${esc(published.preguntas || 'más de 100 preguntas')}</strong></article>
          <article><span>Módulos</span><strong>${esc(String(published.modulos || 15))}</strong></article>
          <article><span>Datos desde</span><strong>${esc(String(published.datosDesde || 2014))}</strong></article>
          <article><span>Celdas copiadas</span><strong>${formatInt(sheets().reduce((sum,sheet) => sum + Number(sheet.total_cells || 0),0))}</strong><small>${formatInt(sheets().reduce((sum,sheet) => sum + Number(sheet.non_empty_cells || 0),0))} con valor publicado</small></article>
        </div>
        <p class="bcv-meta"><b>Desagregaciones anunciadas:</b> ${esc((published.desagregaciones || ['Zona','Género','Estrato','Edad']).join(', '))}. <b>Alcance:</b> ${esc(data.alcance || 'datos publicados')}</p>
        <p class="bcv-meta"><b>Actualizado:</b> ${esc(dateTime(data.actualizadoEn || data.extraidoEn))}. <b>Fuente consultada:</b> ${esc(dateTime(data.fuenteConsultadoEn))}. <b>Periodo:</b> ${esc(data.periodo || 'EPC 2026')}.</p>
        <p class="bcv-meta"><b>Periodicidad:</b> ${esc(data.periodicidad || 'Revisar periodicidad oficial; no interpolación.')}</p>
        <div class="bcv-actions">
          <a class="bcv-btn" href="${esc(data.fuentePaqueteLocal || 'downloads/Empaquetado_EPC_2026.zip')}" download>Paquete original ZIP</a>
          <a class="bcv-btn" href="${esc(data.fuenteTablaOriginalLocal || 'downloads/EPC_tabla_2026.xlsx')}" download>XLSX original agregado</a>
          <a class="bcv-btn" href="${esc(sourceUrl(data.fuenteDownloadUrl || SOURCE_DOWNLOAD))}" target="_blank" rel="noopener noreferrer">Descarga de datos · Bogotá Cómo Vamos</a>
          ${data.fuenteDashboardPowerBI ? `<a class="bcv-btn" href="${esc(sourceUrl(data.fuenteDashboardPowerBI))}" target="_blank" rel="noopener noreferrer">Tablero Power BI original</a>` : ''}
        </div>
      </section>`;
  }

  function renderPowerBI(){
    const data = state.data || {};
    if(!data.fuenteDashboardPowerBI) return '';
    return `<details class="bcv-powerbi"><summary>Consultar tablero Power BI original · más de 100 preguntas + 15 módulos</summary><iframe src="${esc(sourceUrl(data.fuenteDashboardPowerBI))}" title="Tablero EPC v2 · Bogotá Cómo Vamos" loading="lazy" allowfullscreen></iframe></details>`;
  }

  function render(){
    const root = document.getElementById(ROOT_ID);
    if(!root) return;
    if(state.loading){ root.innerHTML = '<p class="bcv-empty">Cargando todos los datos de Bogotá Cómo Vamos…</p>'; return; }
    if(state.error && !state.data){ root.innerHTML = `<p class="bcv-error">${esc(state.error)}</p>`; return; }
    const sheet = currentSheet();
    if(!state.sheet && sheets().length) state.sheet = sheet.name;
    const matching = matchingRows();
    const width = maxColumns(matching);
    const totalPages = Math.max(1, Math.ceil(matching.length / state.pageSize));
    state.page = Math.max(1, Math.min(state.page, totalPages));
    const start = (state.page - 1) * state.pageSize;
    const visible = state.printAll ? matching : matching.slice(start, start + state.pageSize);
    const renderWidth = state.printAll ? maxColumns(matching) : width;
    const headers = Array.from({ length:renderWidth }, (_,i) => `<th scope="col">C${i + 1}</th>`).join('');
    const body = visible.map(item => `<tr><th scope="row">${item.originalNumber}</th>${Array.from({ length:renderWidth }, (_,i) => `<td title="${esc(rawCell(item.row[i]))}">${esc(displayCell(item.row[i]))}</td>`).join('')}</tr>`).join('');
    const merged = Array.isArray(sheet.merged_cells) ? sheet.merged_cells : [];
    const formulas = Array.isArray(sheet.formulas) ? sheet.formulas : [];
    root.innerHTML = `
      ${renderSource()}
      ${renderPowerBI()}
      <section class="bcv-data" aria-labelledby="bcv-data-title">
        <div class="bcv-data-head"><div><span class="bcv-kicker">Datos completos · copia verificada</span><h3 id="bcv-data-title">${esc(sheet.name)}</h3></div><span class="bcv-badge">${formatInt(matching.length)} filas · ${formatInt((sheet.rows || []).length)} total</span></div>
        <p>Se conservan todas las celdas originales, incluidas vacías. <b>Sin dato no equivale a cero.</b> Las columnas C1…Cn reflejan la posición original; no se inventan títulos en celdas combinadas. <b>Celdas combinadas:</b> ${formatInt(merged.length)}. <b>Fórmulas:</b> ${formatInt(formulas.length)}. Celdas con valor: ${formatInt(sheet.non_empty_cells || 0)} de ${formatInt(sheet.total_cells || 0)}. Filas: ${formatInt(sheet.max_row || 0)}. Columnas: ${formatInt(sheet.max_column || 0)}.</p>
        ${state.error ? `<p class="bcv-error">${esc(state.error)}</p>` : ''}
        <div class="bcv-toolbar bcv-print-hide">
          <label>Hoja <select id="bcv-sheet">${sheets().map(item => `<option value="${esc(item.name)}" ${item.name === sheet.name ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></label>
          <label class="bcv-search">Buscar en toda la hoja <input id="bcv-query" type="search" value="${esc(state.query)}" placeholder="Pregunta, respuesta, total, zona, sexo…"></label>
          <label>Filas por página <select id="bcv-page-size"><option value="25" ${state.pageSize === 25 ? 'selected' : ''}>25</option><option value="50" ${state.pageSize === 50 ? 'selected' : ''}>50</option><option value="100" ${state.pageSize === 100 ? 'selected' : ''}>100</option><option value="500" ${state.pageSize === 500 ? 'selected' : ''}>500</option></select></label>
        </div>
        <div class="bcv-actions bcv-print-hide">
          <button type="button" class="bcv-btn primary" id="bcv-print">Imprimir / Guardar PDF · vista completa</button>
          <button type="button" class="bcv-btn" id="bcv-csv">Descargar CSV · ${esc(state.query ? 'filtrado' : 'todo')}</button>
          <button type="button" class="bcv-btn" id="bcv-xlsx" ${state.downloadingXlsx ? 'disabled' : ''}>${state.downloadingXlsx ? 'Generando XLSX…' : 'Descargar XLSX institucional'}</button>
          <button type="button" class="bcv-btn" id="bcv-json">Descargar JSON completo</button>
          <a class="bcv-btn" href="#analitica-bogota">Nueva consulta / Limpiar filtros</a>
        </div>
        ${state.query ? `<button type="button" class="bcv-clear bcv-print-hide" id="bcv-clear">Limpiar filtros</button>` : ''}
        <div class="bcv-table-wrap"><table class="bcv-table"><thead><tr><th scope="col">Fila original</th>${headers}</tr></thead><tbody>${body || `<tr><td colspan="${renderWidth + 1}">Sin resultados para este filtro. No equivale a ` + '`Sin dato`, `sin cambio`, `sin registro` ni `cero`.' + `</td></tr>`}</tbody></table></div>
        <nav class="bcv-pagination bcv-print-hide" aria-label="Paginación"><button type="button" id="bcv-prev" ${state.page <= 1 ? 'disabled' : ''}>Anterior</button><span>Página ${state.page} de ${totalPages} · mostrando ${visible.length} de ${matching.length} filas con contenido; hoja completa ${sheet.rows ? sheet.rows.length : 0}</span><button type="button" id="bcv-next" ${state.page >= totalPages ? 'disabled' : ''}>Siguiente</button></nav>
        <section class="bcv-methodology"><h4>Metodología y transparencia</h4><ul>${((state.data && state.data.metodologia) || []).map(item => `<li>${esc(item)}</li>`).join('')}</ul><h4>Limitaciones</h4><ul>${((state.data && state.data.limitaciones) || []).map(item => `<li>${esc(item)}</li>`).join('')}</ul></section>
      </section>`;

    const sheetSelect = document.getElementById('bcv-sheet');
    if(sheetSelect) sheetSelect.addEventListener('change', event => { state.sheet = event.target.value; state.page = 1; render(); });
    const query = document.getElementById('bcv-query');
    if(query) query.addEventListener('input', event => { state.query = event.target.value; state.page = 1; render(); const fresh = document.getElementById('bcv-query'); if(fresh){ fresh.focus(); fresh.setSelectionRange(state.query.length,state.query.length); } });
    const pageSize = document.getElementById('bcv-page-size');
    if(pageSize) pageSize.addEventListener('change', event => { state.pageSize = Number(event.target.value) || 50; state.page = 1; render(); });
    const printButton = document.getElementById('bcv-print'); if(printButton) printButton.addEventListener('click', printReport);
    const csvButton = document.getElementById('bcv-csv'); if(csvButton) csvButton.addEventListener('click', downloadCsv);
    const xlsxButton = document.getElementById('bcv-xlsx'); if(xlsxButton) xlsxButton.addEventListener('click', downloadXlsx);
    const jsonButton = document.getElementById('bcv-json'); if(jsonButton) jsonButton.addEventListener('click', () => downloadBlob(new Blob(['\ufeff' + JSON.stringify(state.data || {},null,2)], { type:'application/json;charset=utf-8' }), 'bogota-como-vamos-EPC_2026-completo.json'));
    const clearButton = document.getElementById('bcv-clear'); if(clearButton) clearButton.addEventListener('click', () => { state.query = ''; state.page = 1; render(); });
    const clearAll = root.querySelector('a[href="#analitica-bogota"].bcv-btn'); if(clearAll) clearAll.addEventListener('click', () => { state.query = ''; state.page = 1; render(); });
    const prev = document.getElementById('bcv-prev'); if(prev) prev.addEventListener('click', () => { state.page = Math.max(1,state.page - 1); render(); });
    const next = document.getElementById('bcv-next'); if(next) next.addEventListener('click', () => { state.page = Math.min(totalPages,state.page + 1); render(); });
  }

  async function load(){
    const root = document.getElementById(ROOT_ID); if(!root) return;
    render();
    try{
      const url = (window.location.pathname.indexOf('/campana') === 0 ? '/campana/' : '') + 'data/bogota-como-vamos.json';
      const response = await fetch(url + '?t=' + Date.now(), { cache:'no-store' });
      if(!response.ok) throw new Error('HTTP ' + response.status);
      state.data = await response.json();
      if(!state.data.ok) throw new Error(state.data.error || 'Bogotá Cómo Vamos no disponible.');
      if(state.sheets) state.sheet = '';
      if(!state.sheet && Array.isArray(state.data.sheets) && state.data.sheets.length) state.sheet = state.data.sheets[0].name;
      state.error = null;
    }catch(error){
      state.error = error && error.message ? error.message : String(error);
    }finally{ state.loading = false; render(); }
  }

  function clearQuery(){ state.query=''; state.page=1; }
  window.BOGOTA_COMO_VAMOS = { render, load, clearQuery, matchingRows, source:SOURCE_URL };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();
