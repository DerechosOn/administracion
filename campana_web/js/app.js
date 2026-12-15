// App logic
(function(){
  const D = window.APP_DATA;
  const MONTHS = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
  const MONTHS_FULL = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

  // ---------- Nav ----------
  const navBtns = document.querySelectorAll('.nav button[data-section]');
  const sections = document.querySelectorAll('.section');
  const appShell = document.getElementById('campShell');
  const sideBackdrop = document.getElementById('sideBackdrop');
  const sideClose = document.getElementById('sideClose');
  const sideMenuBtn = document.getElementById('sideMenuBtn');
  let menuAbierto = false;

  function setMenu(open){
    if(!appShell) return;
    menuAbierto = open;
    appShell.classList.toggle('side-open', open);
    if(sideBackdrop) sideBackdrop.hidden = !open;
    if(sideMenuBtn) sideMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if(document.body) document.body.style.overflow = open ? 'hidden' : '';
  }

  function esMovil(){ return window.matchMedia && window.matchMedia('(max-width: 1024px)').matches; }

  if(sideMenuBtn) sideMenuBtn.addEventListener('click', () => setMenu(!appShell.classList.contains('side-open')));
  if(sideClose) sideClose.addEventListener('click', () => setMenu(false));
  if(sideBackdrop) sideBackdrop.addEventListener('click', () => setMenu(false));
  document.addEventListener('keydown', e => { if(e.key === 'Escape') setMenu(false); });

  function showSection(id){
    sections.forEach(s => s.classList.toggle('active', s.id === id));
    navBtns.forEach(b => b.classList.toggle('active', b.dataset.section === id));
    if(esMovil() && menuAbierto){
      menuAbierto = false;
      setMenu(false);
    }
  }
  navBtns.forEach(b => b.addEventListener('click', () => {
    showSection(b.dataset.section);
    if(b.dataset.section === 'calendario-agenda') renderCalendar();
    if(b.dataset.section === 'ediles' && window.__renderEdiles) window.__renderEdiles();
  }));
  const initialSection = (location.hash || '').replace('#','');
  const validSections = ['inicio','calendario','calendario-agenda','propuestas','analitica-bogota','partidos','concejales','mapa','ediles','firmas','difusion','identidad','equipo','ia'];
  showSection(validSections.includes(initialSection) ? initialSection : 'inicio');

  // ---------- Hero KPIs ----------
  const totalPob = D.localidades.reduce((a,l)=>a+l.poblacion,0);
  const totalCurules = D.partidos.reduce((a,p)=>a+p.curules,0);
  const kpiRow = document.getElementById('kpi-row');
  if(kpiRow){
    kpiRow.innerHTML = `
      <div class="kpi-box"><div class="n">${D.concejales.length}</div><div class="l">Concejales actuales</div></div>
      <div class="kpi-box"><div class="n">${D.partidos.length}</div><div class="l">Partidos</div></div>
      <div class="kpi-box"><div class="n">${totalCurules}</div><div class="l">Curules totales</div></div>
      <div class="kpi-box"><div class="n">${D.localidades.length}</div><div class="l">Localidades</div></div>
      <div class="kpi-box"><div class="n">${(totalPob/1e6).toFixed(1)}M</div><div class="l">Población</div></div>
    `;
  }

  // ---------- Calendario ----------
  const calList = document.getElementById('cal-list');
  if(calList){
    const sorted = [...D.calendario].sort((a,b)=>a.fecha.localeCompare(b.fecha));
    calList.innerHTML = sorted.map(e => {
      const d = new Date(e.fecha+'T00:00:00');
      const day = d.getDate();
      const mon = MONTHS[d.getMonth()];
      return `<div class="cal-item">
        <div class="cal-date"><div class="day">${day}</div><div class="mon">${mon}</div></div>
        <div class="cal-body">
          <h4>${e.titulo}</h4>
          <p>${e.descripcion}</p>
          <span class="tag ${e.tipo}">${e.tipo}</span>
        </div>
      </div>`;
    }).join('');
  }

  // ---------- Construcción de agenda programática ----------
  const AG_KEY = 'kv_agenda_propuestas_v1';
  const AG_CFG = D.construccionAgenda || {};
  const AG_EJES = AG_CFG.ejes || [];
  const AG_ESTADOS = AG_CFG.estados || ['Idea','En discusión','Priorizada','Aprobada','Descartada'];
  const AG_PRIORIDADES = AG_CFG.prioridades || ['Alta','Media','Baja'];
  const AG_ORIGENES = AG_CFG.origenes || ['Ciudadanía','Equipo de campaña','Aspirante','Mesa técnica'];
  const AG_PRIO_RANK = { 'Alta': 3, 'Media': 2, 'Baja': 1 };
  const AG_TERRITORIOS = 21; // 20 localidades + Bogotá (general)

  let agItems = readAgItems();
  let agEditingId = null;

  const agKpis = document.getElementById('ag-kpis');
  const agForm = document.getElementById('ag-form');
  const agList = document.getElementById('ag-list');
  const agEjeSel = document.getElementById('ag-eje');
  const agLocSel = document.getElementById('ag-localidad');
  const agOrigenSel = document.getElementById('ag-origen');
  const agPrioSel = document.getElementById('ag-prioridad');
  const agEstadoSel = document.getElementById('ag-estado');
  const agSubmit = document.getElementById('ag-submit');
  const agCancel = document.getElementById('ag-cancel');
  const agFilterEje = document.getElementById('ag-filter-eje');
  const agFilterLoc = document.getElementById('ag-filter-localidad');
  const agFilterEstado = document.getElementById('ag-filter-estado');
  const agSortSel = document.getElementById('ag-sort');

  function readAgItems(){
    try {
      const arr = JSON.parse(localStorage.getItem(AG_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch(e){ return []; }
  }
  function writeAgItems(){
    try { localStorage.setItem(AG_KEY, JSON.stringify(agItems)); return true; }
    catch(e){ return false; }
  }
  function agEsc(v){
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }
  function agSlug(v){
    return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  function agLocName(id){
    if(id === 'bogota') return 'Bogotá (general)';
    const l = D.localidades.find(x => x.id === id);
    return l ? l.nombre : id;
  }
  function agFmt(n){ return (Number(n) || 0).toLocaleString('es-CO'); }
  function agDate(iso){
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { year:'numeric', month:'short', day:'2-digit' });
  }
  function agAgendaDate(a){
    if(!a || !a.fechaAgenda) return 'Sin fecha';
    const d = new Date(a.fechaAgenda + 'T00:00:00');
    if(isNaN(d.getTime())) return 'Sin fecha';
    const txt = d.toLocaleDateString('es-CO', { year:'numeric', month:'short', day:'2-digit' });
    return a.hora ? `${txt} · ${a.hora}` : txt;
  }

  function populateAgSelects(){
    if(agEjeSel){
      agEjeSel.innerHTML = '<option value="">Selecciona un eje</option>' +
        AG_EJES.map(e => `<option value="${agEsc(e)}">${agEsc(e)}</option>`).join('');
    }
    if(agLocSel){
      agLocSel.innerHTML = '<option value="">Selecciona una localidad</option>' +
        '<option value="bogota">Bogotá (general)</option>' +
        D.localidades.map(l => `<option value="${l.id}">${l.numero}. ${agEsc(l.nombre)}</option>`).join('');
    }
    if(agOrigenSel){
      agOrigenSel.innerHTML = AG_ORIGENES.map(o => `<option value="${agEsc(o)}">${agEsc(o)}</option>`).join('');
    }
    if(agPrioSel){
      agPrioSel.innerHTML = AG_PRIORIDADES.map(p => `<option value="${agEsc(p)}">${agEsc(p)}</option>`).join('');
    }
    if(agEstadoSel){
      agEstadoSel.innerHTML = AG_ESTADOS.map(s => `<option value="${agEsc(s)}">${agEsc(s)}</option>`).join('');
    }
    if(agFilterEje){
      agFilterEje.innerHTML = '<option value="">Todos los ejes</option>' +
        AG_EJES.map(e => `<option value="${agEsc(e)}">${agEsc(e)}</option>`).join('');
    }
    if(agFilterLoc){
      agFilterLoc.innerHTML = '<option value="">Todas las localidades</option>' +
        '<option value="bogota">Bogotá (general)</option>' +
        D.localidades.map(l => `<option value="${l.id}">${l.numero}. ${agEsc(l.nombre)}</option>`).join('');
    }
    if(agFilterEstado){
      agFilterEstado.innerHTML = '<option value="">Todos los estados</option>' +
        AG_ESTADOS.map(s => `<option value="${agEsc(s)}">${agEsc(s)}</option>`).join('');
    }
  }

  function renderAgKpis(){
    if(!agKpis) return;
    const total = agItems.length;
    const enAgenda = agItems.filter(a => a.estado === 'Priorizada' || a.estado === 'Aprobada').length;
    const apoyos = agItems.reduce((s, a) => s + (Number(a.apoyos) || 0), 0);
    const ejes = new Set(agItems.map(a => a.eje).filter(Boolean)).size;
    const terr = new Set(agItems.map(a => a.localidad).filter(Boolean)).size;
    agKpis.innerHTML = `
      <div class="sup-kpi">
        <div class="n">${agFmt(total)}</div>
        <div class="l">Propuestas registradas</div>
        <div class="s">${agFmt(enAgenda)} en agenda (priorizadas o aprobadas)</div>
      </div>
      <div class="sup-kpi ${enAgenda ? 'ok' : ''}">
        <div class="n">${agFmt(enAgenda)}</div>
        <div class="l">En agenda</div>
        <div class="s">Priorizadas o aprobadas</div>
      </div>
      <div class="sup-kpi">
        <div class="n">${agFmt(apoyos)}</div>
        <div class="l">Apoyos acumulados</div>
        <div class="s">Respaldo registrado por propuesta</div>
      </div>
      <div class="sup-kpi">
        <div class="n">${ejes}<span style="font-size:15px;color:var(--text-muted)"> / ${AG_EJES.length}</span></div>
        <div class="l">Ejes cubiertos</div>
        <div class="s">Temas con al menos una propuesta</div>
      </div>
      <div class="sup-kpi">
        <div class="n">${terr}<span style="font-size:15px;color:var(--text-muted)"> / ${AG_TERRITORIOS}</span></div>
        <div class="l">Territorios cubiertos</div>
        <div class="s">20 localidades + Bogotá (general)</div>
      </div>
    `;
  }

  function filteredAgItems(){
    const q = (document.getElementById('ag-search')?.value || '').trim().toLowerCase();
    const fe = agFilterEje ? agFilterEje.value : '';
    const fl = agFilterLoc ? agFilterLoc.value : '';
    const fs = agFilterEstado ? agFilterEstado.value : '';
    let rows = agItems.slice();
    if(fe) rows = rows.filter(a => a.eje === fe);
    if(fl) rows = rows.filter(a => a.localidad === fl);
    if(fs) rows = rows.filter(a => a.estado === fs);
    if(q){
      rows = rows.filter(a => [a.titulo, a.descripcion, a.responsable, a.origen, a.eje]
        .some(v => String(v || '').toLowerCase().includes(q)));
    }
    const sort = agSortSel ? agSortSel.value : 'recientes';
    rows.sort((a, b) => {
      if(sort === 'prioridad'){
        return (AG_PRIO_RANK[b.prioridad] || 0) - (AG_PRIO_RANK[a.prioridad] || 0) ||
          (Number(b.apoyos) || 0) - (Number(a.apoyos) || 0);
      }
      if(sort === 'apoyos'){
        return (Number(b.apoyos) || 0) - (Number(a.apoyos) || 0) ||
          String(b.fecha || '').localeCompare(String(a.fecha || ''));
      }
      return String(b.actualizado || b.fecha || '').localeCompare(String(a.actualizado || a.fecha || ''));
    });
    return rows;
  }

  function renderAgList(){
    if(!agList) return;
    const rows = filteredAgItems();
    const countEl = document.getElementById('ag-count');
    if(countEl) countEl.textContent = rows.length === agItems.length ? String(rows.length) : `${rows.length} de ${agItems.length}`;

    if(!rows.length){
      agList.innerHTML = `<p class="sup-empty">${agItems.length
        ? 'No hay propuestas que coincidan con los filtros.'
        : 'Aún no hay propuestas registradas. Usa el formulario para iniciar la construcción colectiva de la agenda.'}</p>`;
      return;
    }

    agList.innerHTML = `<div class="sup-table-wrap"><table class="sup-table ag-table">
      <thead><tr>
        <th>Propuesta</th><th>Eje</th><th>Localidad</th><th>Calendario</th>
        <th>Prioridad</th><th>Estado</th><th class="num">Apoyos</th><th></th>
      </tr></thead>
      <tbody>${rows.map(a => {
        const desc = String(a.descripcion || '').trim();
        const descShort = desc.length > 170 ? desc.slice(0, 167).trimEnd() + '…' : desc;
        const meta = [a.origen, a.responsable].filter(Boolean).map(agEsc).join(' · ');
        return `<tr>
          <td>
            <div class="ag-title">${agEsc(a.titulo)}</div>
            ${descShort ? `<div class="ag-desc">${agEsc(descShort)}</div>` : ''}
            ${meta ? `<div class="sup-sub">${meta}</div>` : ''}
          </td>
          <td><span class="ag-eje">${agEsc(a.eje || '—')}</span></td>
          <td>${agEsc(agLocName(a.localidad))}</td>
          <td>${a.fechaAgenda
            ? `<span class="ag-cal-date">${agEsc(agAgendaDate(a))}</span>`
            : '<span class="ag-no-date">Sin fecha</span>'}</td>
          <td><span class="ag-prio ${agSlug(a.prioridad)}">${agEsc(a.prioridad || '—')}</span></td>
          <td><span class="ag-status ${agSlug(a.estado)}">${agEsc(a.estado || '—')}</span></td>
          <td class="num"><button type="button" class="ag-support" data-support="${agEsc(a.id)}" title="Sumar un apoyo">+1</button><strong>${agFmt(a.apoyos)}</strong></td>
          <td><div class="sup-actions">
            <button type="button" class="ia-btn" data-edit="${agEsc(a.id)}">Editar</button>
            <button type="button" class="ia-btn danger" data-del="${agEsc(a.id)}">Eliminar</button>
          </div></td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  function renderAgBalance(){
    const el = document.getElementById('ag-balance');
    if(!el) return;
    if(!agItems.length){
      el.innerHTML = '<p class="sup-empty">Aún no hay propuestas para balancear. Registra la primera para ver la distribución por eje.</p>';
      return;
    }
    const rows = AG_EJES.map(eje => {
      const items = agItems.filter(a => a.eje === eje);
      return {
        eje,
        total: items.length,
        enAgenda: items.filter(a => a.estado === 'Priorizada' || a.estado === 'Aprobada').length,
        apoyos: items.reduce((s, a) => s + (Number(a.apoyos) || 0), 0)
      };
    }).sort((a, b) => b.total - a.total || b.apoyos - a.apoyos);
    const max = Math.max(1, ...rows.map(r => r.total));

    el.innerHTML = `<div class="sup-table-wrap"><table class="sup-table ag-balance-table">
      <thead><tr>
        <th>Eje temático</th><th class="num">Propuestas</th><th class="num">En agenda</th>
        <th class="num">Apoyos</th><th>Distribución</th>
      </tr></thead>
      <tbody>${rows.map(r => `
        <tr>
          <td>${agEsc(r.eje)}</td>
          <td class="num">${agFmt(r.total)}</td>
          <td class="num">${agFmt(r.enAgenda)}</td>
          <td class="num">${agFmt(r.apoyos)}</td>
          <td><div class="sup-bar"><span style="width:${(r.total / max * 100).toFixed(1)}%"></span></div></td>
        </tr>`).join('')}</tbody>
    </table></div>`;
  }

  function refreshAg(){
    renderAgKpis();
    renderAgList();
    renderAgBalance();
    renderCalendar();
  }

  function resetAgForm(){
    if(!agForm) return;
    agForm.reset();
    const idEl = document.getElementById('ag-id');
    if(idEl) idEl.value = '';
    agEditingId = null;
    if(agSubmit) agSubmit.textContent = 'Guardar propuesta';
    if(agCancel) agCancel.hidden = true;
    if(agEjeSel) agEjeSel.value = '';
    if(agLocSel) agLocSel.value = '';
    if(agOrigenSel) agOrigenSel.value = AG_ORIGENES[0] || '';
    if(agPrioSel) agPrioSel.value = 'Media';
    if(agEstadoSel) agEstadoSel.value = 'Idea';
    const ap = document.getElementById('ag-apoyos');
    if(ap) ap.value = '0';
    const fecha = document.getElementById('ag-fecha');
    if(fecha) fecha.value = '';
    const hora = document.getElementById('ag-hora');
    if(hora) hora.value = '';
  }

  function startAgEdit(id){
    const a = agItems.find(x => x.id === id);
    if(!a) return;
    agEditingId = id;
    const setVal = (elId, v) => { const el = document.getElementById(elId); if(el) el.value = v == null ? '' : v; };
    setVal('ag-id', a.id);
    setVal('ag-titulo', a.titulo);
    setVal('ag-responsable', a.responsable);
    setVal('ag-descripcion', a.descripcion);
    setVal('ag-apoyos', a.apoyos || 0);
    setVal('ag-fecha', a.fechaAgenda || '');
    setVal('ag-hora', a.hora || '');
    if(agEjeSel) agEjeSel.value = a.eje || '';
    if(agLocSel) agLocSel.value = a.localidad || '';
    if(agOrigenSel) agOrigenSel.value = a.origen || AG_ORIGENES[0] || '';
    if(agPrioSel) agPrioSel.value = a.prioridad || 'Media';
    if(agEstadoSel) agEstadoSel.value = a.estado || 'Idea';
    if(agSubmit) agSubmit.textContent = 'Actualizar propuesta';
    if(agCancel) agCancel.hidden = false;
    const card = document.getElementById('banco-propuestas');
    if(card) card.scrollIntoView({ behavior:'smooth', block:'start' });
    setTimeout(() => { const t = document.getElementById('ag-titulo'); if(t) t.focus({ preventScroll:true }); }, 260);
  }

  function exportAgCsv(){
    if(!agItems.length){ alert('No hay propuestas para exportar.'); return; }
    const head = ['Título','Eje temático','Localidad','Fecha en calendario','Hora','Origen','Prioridad','Estado','Apoyos','Responsable','Descripción','Fecha de registro','Última actualización'];
    const cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = agItems.slice()
      .sort((a, b) => String(a.eje || '').localeCompare(String(b.eje || ''), 'es') || String(a.titulo || '').localeCompare(String(b.titulo || ''), 'es'))
      .map(a => [a.titulo, a.eje, agLocName(a.localidad), a.fechaAgenda || '', a.hora || '', a.origen, a.prioridad, a.estado, a.apoyos, a.responsable, a.descripcion, agDate(a.fecha), agDate(a.actualizado)]);
    const csv = '\uFEFF' + [head].concat(rows).map(r => r.map(cell).join(';')).join('\r\n');
    const blob = new Blob([csv], { type:'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'agenda-programatica-concejo-bogota-2027.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  populateAgSelects();
  if(agOrigenSel) agOrigenSel.value = AG_ORIGENES[0] || '';
  if(agPrioSel) agPrioSel.value = 'Media';
  if(agEstadoSel) agEstadoSel.value = 'Idea';

  if(agForm){
    agForm.addEventListener('submit', e => {
      e.preventDefault();
      const titulo = (document.getElementById('ag-titulo')?.value || '').trim();
      const eje = agEjeSel ? agEjeSel.value : '';
      const localidad = agLocSel ? agLocSel.value : '';
      if(!titulo){ alert('Escribe el título de la propuesta.'); return; }
      if(!eje){ alert('Selecciona el eje temático.'); return; }
      if(!localidad){ alert('Selecciona una localidad o Bogotá (general).'); return; }
      const apoyosNum = parseInt(document.getElementById('ag-apoyos')?.value, 10);
      const prev = agEditingId ? agItems.find(a => a.id === agEditingId) : null;
      const entry = {
        id: prev ? prev.id : 'ag-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        titulo,
        eje,
        localidad,
        origen: agOrigenSel ? agOrigenSel.value : AG_ORIGENES[0],
        prioridad: agPrioSel ? agPrioSel.value : 'Media',
        estado: agEstadoSel ? agEstadoSel.value : 'Idea',
        responsable: (document.getElementById('ag-responsable')?.value || '').trim(),
        descripcion: (document.getElementById('ag-descripcion')?.value || '').trim(),
        apoyos: apoyosNum > 0 ? apoyosNum : 0,
        fechaAgenda: (document.getElementById('ag-fecha')?.value || ''),
        hora: (document.getElementById('ag-hora')?.value || ''),
        fecha: prev ? prev.fecha : new Date().toISOString(),
        actualizado: new Date().toISOString()
      };
      const backup = agItems.slice();
      if(prev) agItems = agItems.map(a => a.id === prev.id ? entry : a);
      else agItems.push(entry);
      if(!writeAgItems()){
        agItems = backup;
        alert('No se pudo guardar en este navegador. Revisa la configuración de almacenamiento.');
        return;
      }
      resetAgForm();
      refreshAg();
    });
    if(agCancel) agCancel.addEventListener('click', resetAgForm);
  }

  const agSearch = document.getElementById('ag-search');
  if(agSearch) agSearch.addEventListener('input', renderAgList);
  [agFilterEje, agFilterLoc, agFilterEstado, agSortSel].forEach(el => {
    if(el) el.addEventListener('change', renderAgList);
  });

  if(agList){
    agList.addEventListener('click', e => {
      const supportBtn = e.target.closest('button[data-support]');
      if(supportBtn){
        const a = agItems.find(x => x.id === supportBtn.dataset.support);
        if(!a) return;
        const prev = a.apoyos;
        a.apoyos = (Number(a.apoyos) || 0) + 1;
        a.actualizado = new Date().toISOString();
        if(!writeAgItems()){ a.apoyos = prev; alert('No se pudo guardar el apoyo.'); return; }
        refreshAg();
        return;
      }
      const editBtn = e.target.closest('button[data-edit]');
      if(editBtn){ startAgEdit(editBtn.dataset.edit); return; }
      const delBtn = e.target.closest('button[data-del]');
      if(delBtn){
        const a = agItems.find(x => x.id === delBtn.dataset.del);
        if(!a) return;
        if(confirm(`¿Eliminar la propuesta "${a.titulo}"?`)){
          agItems = agItems.filter(x => x.id !== a.id);
          if(writeAgItems()){
            if(agEditingId === a.id) resetAgForm();
            refreshAg();
          }
        }
      }
    });
  }

  const agClear = document.getElementById('ag-clear');
  if(agClear){
    agClear.addEventListener('click', () => {
      if(!agItems.length){ alert('No hay propuestas para borrar.'); return; }
      if(confirm(`¿Borrar las ${agItems.length} propuestas registradas? Esta acción no se puede deshacer.`)){
        agItems = [];
        if(writeAgItems()){ resetAgForm(); refreshAg(); }
      }
    });
  }

  const agExport = document.getElementById('ag-export');
  if(agExport) agExport.addEventListener('click', exportAgCsv);

  window.addEventListener('storage', e => {
    if(!e.key || e.key === AG_KEY){
      agItems = readAgItems();
      refreshAg();
    }
  });

  // ---------- Calendario de Agenda ----------
  const CAL_FESTIVOS = {};
  (D.festivos || []).forEach(f => { CAL_FESTIVOS[f.fecha] = f.nombre; });
  const CAL_WEEKDAYS = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  const CAL_WEEKDAYS_FULL = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];

  const calContent = document.getElementById('cal-content');
  const calTitleEl = document.getElementById('cal-title');
  const calUnscheduledList = document.getElementById('cal-unscheduled-list');
  const calUnscheduledCount = document.getElementById('cal-unscheduled-count');
  const calViewBtns = document.querySelectorAll('[data-cal-view]');
  const calPrevBtn = document.getElementById('cal-prev');
  const calNextBtn = document.getElementById('cal-next');
  const calTodayBtn = document.getElementById('cal-today');

  let agCalView = 'mes';
  let agCalCursor = calDayStart(new Date());

  function calDayStart(d){
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function calKey(d){
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function calParse(iso){
    if(!iso) return null;
    const d = new Date(iso + 'T00:00:00');
    return isNaN(d.getTime()) ? null : d;
  }
  function calCap(text){
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }
  function calLongDate(d){
    return calCap(CAL_WEEKDAYS_FULL[d.getDay()] + ', ' + d.getDate() + ' de ' +
      MONTHS_FULL[d.getMonth()].toLowerCase() + ' de ' + d.getFullYear());
  }
  function calMonthLabel(d){
    return MONTHS_FULL[d.getMonth()] + ' ' + d.getFullYear();
  }
  function calIsValidDate(iso){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return false;
    const d = calParse(iso);
    if(!d || calKey(d) !== iso) return false;
    return d.getFullYear() >= 2026 && d.getFullYear() <= 2027;
  }
  function calItemsFor(key){
    return agItems
      .filter(a => a && a.fechaAgenda === key)
      .sort((a, b) => String(a.hora || '99:99').localeCompare(String(b.hora || '99:99')) ||
        String(a.titulo || '').localeCompare(String(b.titulo || ''), 'es'));
  }
  function calSyncViewButtons(){
    calViewBtns.forEach(b => {
      const on = b.dataset.calView === agCalView;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderCalMonth(){
    const y = agCalCursor.getFullYear();
    const m = agCalCursor.getMonth();
    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const weeks = Math.ceil((offset + daysInMonth) / 7);
    const todayKey = calKey(new Date());
    const cells = [];

    for(let i = 0; i < weeks * 7; i++){
      const d = new Date(y, m, 1 - offset + i);
      const key = calKey(d);
      const fest = CAL_FESTIVOS[key];
      const items = calItemsFor(key);
      const isToday = key === todayKey;
      const outside = d.getMonth() !== m;
      const chips = items.slice(0, 3).map(a => `
        <button type="button" class="agcal-chip" data-cal-edit="${agEsc(a.id)}" title="${agEsc((a.hora ? a.hora + ' · ' : '') + a.titulo)}">
          ${a.hora ? `<span class="agcal-chip-time">${agEsc(a.hora)}</span>` : ''}
          <span class="agcal-chip-title">${agEsc(a.titulo)}</span>
        </button>`).join('');
      const more = items.length > 3
        ? `<button type="button" class="agcal-more" data-cal-day-open="${key}">+${items.length - 3} más</button>`
        : '';
      cells.push(`<div class="agcal-day${outside ? ' is-outside' : ''}${fest ? ' is-festivo' : ''}${isToday ? ' is-today' : ''}" data-cal-day="${key}">
        <div class="agcal-day-top">
          <button type="button" class="agcal-day-num" data-cal-day-open="${key}" aria-label="Ver ${agEsc(calLongDate(d))}">${d.getDate()}</button>
          ${isToday ? '<span class="agcal-today-tag">Hoy</span>' : ''}
        </div>
        ${fest ? `<div class="agcal-festivo-name" title="${agEsc(fest)}">${agEsc(fest)}</div>` : ''}
        <div class="agcal-day-items">${chips}${more}</div>
      </div>`);
    }

    const prefix = y + '-' + String(m + 1).padStart(2, '0');
    const monthCount = agItems.filter(a => a && String(a.fechaAgenda || '').startsWith(prefix)).length;
    const festCount = Object.keys(CAL_FESTIVOS).filter(k => k.startsWith(prefix)).length;

    calContent.innerHTML = `
      <div class="agcal-month">
        <div class="agcal-weekdays">${CAL_WEEKDAYS.map(d => `<span>${d}</span>`).join('')}</div>
        <div class="agcal-grid">${cells.join('')}</div>
      </div>
      <div class="agcal-summary">
        <span><strong>${monthCount}</strong> ${monthCount === 1 ? 'propuesta programada' : 'propuestas programadas'}</span>
        <span><strong>${festCount}</strong> ${festCount === 1 ? 'festivo nacional' : 'festivos nacionales'}</span>
      </div>`;
  }

  function renderCalDay(){
    const cursor = agCalCursor;
    const key = calKey(cursor);
    const fest = CAL_FESTIVOS[key];
    const items = calItemsFor(key);
    const isToday = key === calKey(new Date());
    const events = items.map(a => {
      const desc = String(a.descripcion || '').trim();
      const descShort = desc.length > 180 ? desc.slice(0, 177).trimEnd() + '…' : desc;
      const meta = [agLocName(a.localidad), a.eje, a.estado].filter(Boolean).map(agEsc).join(' · ');
      return `<div class="agcal-event">
        <div class="agcal-event-time">${a.hora ? agEsc(a.hora) : 'Todo el día'}</div>
        <div class="agcal-event-body">
          <strong>${agEsc(a.titulo)}</strong>
          <div class="meta">${meta}</div>
          ${descShort ? `<p class="agcal-event-desc">${agEsc(descShort)}</p>` : ''}
        </div>
        <div class="agcal-event-actions">
          <button type="button" class="ia-btn" data-cal-edit="${agEsc(a.id)}">Editar</button>
          <button type="button" class="ia-btn danger" data-cal-unset="${agEsc(a.id)}">Quitar fecha</button>
        </div>
      </div>`;
    }).join('');

    calContent.innerHTML = `<div class="card agcal-dayview">
      <div class="agcal-dayview-head">
        <div>
          <h3>${calLongDate(cursor)}</h3>
          <p class="meta">${items.length
            ? items.length + (items.length === 1 ? ' propuesta programada' : ' propuestas programadas')
            : 'Sin propuestas programadas'}${isToday ? ' · Hoy' : ''}</p>
        </div>
        <div class="agcal-dayview-actions">
          <button type="button" class="ia-btn primary" data-cal-add="${key}">+ Programar propuesta</button>
        </div>
      </div>
      ${fest ? `<div class="agcal-festivo-banner"><strong>Festivo nacional:</strong> ${agEsc(fest)}</div>` : ''}
      ${events || `<p class="sup-empty">No hay propuestas programadas para este día. Usa “Programar propuesta” para crear una o asigna fecha a una propuesta existente en Construcción de Agenda.</p>`}
    </div>`;
  }

  function renderCalUnscheduled(){
    if(!calUnscheduledList) return;
    const pending = agItems.filter(a => a && !a.fechaAgenda);
    if(calUnscheduledCount) calUnscheduledCount.textContent = String(pending.length);
    if(!pending.length){
      calUnscheduledList.innerHTML = `<p class="sup-empty">${agItems.length
        ? 'Todas las propuestas tienen fecha asignada.'
        : 'Aún no hay propuestas registradas. Crea la primera en Construcción de Agenda.'}</p>`;
      return;
    }

    calUnscheduledList.innerHTML = pending.map(a => {
      const meta = [agLocName(a.localidad), a.eje, a.estado].filter(Boolean).map(agEsc).join(' · ');
      const safeTitle = agEsc(a.titulo);
      return `<div class="agcal-unsched-row">
        <div class="agcal-unsched-info">
          <strong>${safeTitle}</strong>
          <span class="meta">${meta}</span>
        </div>
        <div class="agcal-unsched-form">
          <input type="date" data-cal-date="${agEsc(a.id)}" min="2026-01-01" max="2027-12-31" aria-label="Fecha para ${safeTitle}">
          <input type="time" data-cal-time="${agEsc(a.id)}" aria-label="Hora para ${safeTitle}">
          <button type="button" class="ia-btn accent" data-cal-schedule="${agEsc(a.id)}">Programar</button>
          <button type="button" class="ia-btn" data-cal-edit="${agEsc(a.id)}">Editar</button>
        </div>
      </div>`;
    }).join('');
  }

  function renderCalendar(){
    if(!calContent) return;
    calSyncViewButtons();
    if(calTitleEl){
      calTitleEl.textContent = agCalView === 'dia' ? calLongDate(agCalCursor) : calMonthLabel(agCalCursor);
    }
    if(agCalView === 'dia') renderCalDay();
    else renderCalMonth();
    renderCalUnscheduled();
  }

  function calMove(dir){
    if(agCalView === 'dia'){
      agCalCursor = calDayStart(new Date(agCalCursor.getFullYear(), agCalCursor.getMonth(), agCalCursor.getDate() + dir));
    } else {
      const day = agCalCursor.getDate();
      const target = new Date(agCalCursor.getFullYear(), agCalCursor.getMonth() + dir, 1);
      const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
      agCalCursor = new Date(target.getFullYear(), target.getMonth(), Math.min(day, last));
    }
    renderCalendar();
  }
  function calOpenDay(key){
    const d = calParse(key);
    if(!d) return;
    agCalCursor = calDayStart(d);
    agCalView = 'dia';
    renderCalendar();
  }
  function calStartAdd(key){
    resetAgForm();
    showSection('propuestas');
    const f = document.getElementById('ag-fecha');
    if(f) f.value = key;
    const h = document.getElementById('ag-hora');
    if(h) h.value = '';
    const card = document.getElementById('banco-propuestas');
    if(card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => { const t = document.getElementById('ag-titulo'); if(t) t.focus({ preventScroll: true }); }, 260);
  }
  function calPersistAgenda(id, fecha, hora){
    const a = agItems.find(x => x.id === id);
    if(!a) return;
    if(!calIsValidDate(fecha)){
      alert('Selecciona una fecha válida entre el 1 de enero de 2026 y el 31 de diciembre de 2027.');
      return;
    }
    const prev = { fechaAgenda: a.fechaAgenda, hora: a.hora, actualizado: a.actualizado };
    a.fechaAgenda = fecha;
    a.hora = hora || '';
    a.actualizado = new Date().toISOString();
    if(!writeAgItems()){
      Object.assign(a, prev);
      alert('No se pudo guardar el cambio en este navegador.');
      return;
    }
    agCalCursor = calDayStart(calParse(fecha));
    refreshAg();
  }
  function calUnsetDate(id){
    const a = agItems.find(x => x.id === id);
    if(!a) return;
    if(!confirm('¿Quitar «' + a.titulo + '» del calendario? La propuesta se mantiene en Construcción de Agenda sin fecha.')) return;
    const prev = { fechaAgenda: a.fechaAgenda, hora: a.hora, actualizado: a.actualizado };
    a.fechaAgenda = '';
    a.hora = '';
    a.actualizado = new Date().toISOString();
    if(!writeAgItems()){
      Object.assign(a, prev);
      alert('No se pudo guardar el cambio en este navegador.');
      return;
    }
    refreshAg();
  }

  calViewBtns.forEach(btn => btn.addEventListener('click', () => {
    agCalView = btn.dataset.calView === 'dia' ? 'dia' : 'mes';
    renderCalendar();
  }));
  if(calPrevBtn) calPrevBtn.addEventListener('click', () => calMove(-1));
  if(calNextBtn) calNextBtn.addEventListener('click', () => calMove(1));
  if(calTodayBtn) calTodayBtn.addEventListener('click', () => {
    agCalCursor = calDayStart(new Date());
    renderCalendar();
  });

  if(calContent){
    calContent.addEventListener('click', e => {
      const editBtn = e.target.closest('[data-cal-edit]');
      if(editBtn){ showSection('propuestas'); startAgEdit(editBtn.dataset.calEdit); return; }
      const addBtn = e.target.closest('[data-cal-add]');
      if(addBtn){ calStartAdd(addBtn.dataset.calAdd); return; }
      const unsetBtn = e.target.closest('[data-cal-unset]');
      if(unsetBtn){ calUnsetDate(unsetBtn.dataset.calUnset); return; }
      const openBtn = e.target.closest('[data-cal-day-open]');
      if(openBtn){ calOpenDay(openBtn.dataset.calDayOpen); return; }
      const dayCell = e.target.closest('[data-cal-day]');
      if(dayCell) calOpenDay(dayCell.dataset.calDay);
    });
  }

  if(calUnscheduledList){
    calUnscheduledList.addEventListener('click', e => {
      const scheduleBtn = e.target.closest('[data-cal-schedule]');
      if(scheduleBtn){
        const row = scheduleBtn.closest('.agcal-unsched-row');
        const fecha = row ? row.querySelector('[data-cal-date]')?.value : '';
        const hora = row ? row.querySelector('[data-cal-time]')?.value : '';
        calPersistAgenda(scheduleBtn.dataset.calSchedule, fecha, hora);
        return;
      }
      const editBtn = e.target.closest('[data-cal-edit]');
      if(editBtn){ showSection('propuestas'); startAgEdit(editBtn.dataset.calEdit); }
    });
    calUnscheduledList.addEventListener('keydown', e => {
      if(e.key !== 'Enter' || !e.target.matches('input[data-cal-date], input[data-cal-time]')) return;
      const row = e.target.closest('.agcal-unsched-row');
      const btn = row ? row.querySelector('[data-cal-schedule]') : null;
      if(!btn) return;
      e.preventDefault();
      const fecha = row.querySelector('[data-cal-date]')?.value || '';
      const hora = row.querySelector('[data-cal-time]')?.value || '';
      calPersistAgenda(btn.dataset.calSchedule, fecha, hora);
    });
  }

  refreshAg();

  // ---------- Partidos ----------
  const partiesDiv = document.getElementById('parties');
  const sortedParties = [...D.partidos].sort((a,b)=>b.curules-a.curules || b.votos2023-a.votos2023);
  if(partiesDiv){
    const maxVotos = Math.max(...D.partidos.map(p=>p.votos2023));
    partiesDiv.innerHTML = sortedParties.map(p => `
      <div class="party-row">
        <div class="party-dot" style="background:${p.color}"></div>
        <div class="party-name"><strong>${p.sigla}</strong> <span style="color:var(--text-muted);font-size:13px">${p.nombre}</span></div>
        <div class="party-bar"><div class="party-bar-fill" style="width:${(p.votos2023/maxVotos*100).toFixed(1)}%;background:${p.color}"></div></div>
        <div class="party-meta">${p.curules} ${p.curules===1?'curul':'curules'} · ${p.votos2023.toLocaleString('es-CO')} votos · ${p.tendencia}</div>
      </div>
    `).join('');
  }
  // party chart by curules (simple)
  const partyChart = document.getElementById('party-chart');
  if(partyChart){
    partyChart.innerHTML = sortedParties.map(p => `
      <div style="display:flex;align-items:center;gap:8px;margin:6px 0">
        <div style="width:60px;font-size:12px">${p.sigla}</div>
        <div style="flex:1;height:18px;background:var(--border);border-radius:4px;overflow:hidden">
          <div style="width:${(p.curules/totalCurules*100).toFixed(1)}%;height:100%;background:${p.color}"></div>
        </div>
        <div style="width:40px;text-align:right;font-size:12px">${p.curules}</div>
      </div>
    `).join('') + `<p class="meta" style="margin-top:10px">Total: ${totalCurules} curules.</p>`;
  }

  // ---------- Concejal search ----------
  const concejalList = document.getElementById('concejal-list');
  const concejalSearch = document.getElementById('concejal-search');
  const concejalParty = document.getElementById('concejal-party');

  function partyColor(sigla){
    const p = D.partidos.find(x=>x.sigla===sigla);
    return p ? p.color : '#6b7280';
  }
  function partyName(sigla){
    const p = D.partidos.find(x=>x.sigla===sigla);
    return p ? p.nombre : sigla;
  }

  function renderConcejales(){
    if(!concejalList) return;
    const q = (concejalSearch?.value||'').toLowerCase();
    const pf = concejalParty?.value || '';
    const items = D.concejales.filter(c => {
      if(q && !c.nombre.toLowerCase().includes(q)) return false;
      if(pf && c.partido !== pf) return false;
      return true;
    });
    concejalList.innerHTML = items.map(c => {
      const initials = c.nombre.split(' ').map(w=>w[0]).slice(0,2).join('');
      const voteText = c.votos > 0 ? `${c.votos.toLocaleString('es-CO')} votos` : 'Lista cerrada';
      const isReplacement = c.estado.indexOf('Reemplazo') === 0;
      return `
      <div class="concejal-card" data-id="${c.id}" style="cursor:pointer">
        <div class="concejal-avatar" style="background:${partyColor(c.partido)}">${initials}</div>
        <div class="concejal-info">
          <h4>${c.nombre}</h4>
          <div class="sub">${partyName(c.partido)}</div>
          <div class="chips">
            <span class="chip">${c.curul}</span>
            <span class="chip"${isReplacement?' style="border-color:#f59e0b;color:#f59e0b"':''}>${isReplacement?'Reemplazo':c.estado}</span>
          </div>
          <div class="kpi">
            <span><strong>${voteText}</strong></span>
          </div>
        </div>
      </div>
    `;
    }).join('') || '<p class="meta">Sin resultados.</p>';
    // click handlers
    concejalList.querySelectorAll('.concejal-card').forEach(card => {
      card.addEventListener('click', () => {
        const c = D.concejales.find(x=>x.id==card.dataset.id);
        openFicha(c);
      });
    });
  }
  renderConcejales();
  [concejalSearch, concejalParty].forEach(el => el && el.addEventListener('input', renderConcejales));
  concejalParty && concejalParty.addEventListener('change', renderConcejales);

  // populate filters
  if(concejalParty){
    const partiesWithMembers = D.partidos.filter(p => D.concejales.some(c => c.partido === p.sigla));
    concejalParty.innerHTML = '<option value="">Todos los partidos</option>' + partiesWithMembers.map(p=>`<option value="${p.sigla}">${p.sigla} - ${p.nombre}</option>`).join('');
  }

  // ---------- Modal ficha ----------
  const modal = document.getElementById('modal');
  const modalBody = document.getElementById('modal-body');
  function openFicha(c){
    if(!modal) return;
    const p = D.partidos.find(x=>x.sigla===c.partido);
    const voteText = c.votos > 0 ? `${c.votos.toLocaleString('es-CO')} votos de preferencia` : 'Lista cerrada (sin voto preferente)';
    modalBody.innerHTML = `
      <span class="close" onclick="document.getElementById('modal').classList.remove('open')">&times;</span>
      <h3>${c.nombre}</h3>
      <p class="meta">Concejo de Bogotá · Período 2024-2027</p>
      <div class="grid grid-2" style="margin-top:12px">
        <div><strong>Partido / lista:</strong> ${p?p.nombre:c.partido}</div>
        <div><strong>Tipo de curul:</strong> ${c.curul}</div>
        <div><strong>Votación 2023:</strong> ${voteText}</div>
        <div><strong>Estado:</strong> ${c.estado}</div>
      </div>
      ${c.nota ? `<p style="margin-top:12px"><strong>Nota:</strong> ${c.nota}</p>` : ''}
      <h4 style="margin-top:16px">Ficha técnica</h4>
      <ul>
        <li><strong>Cargo:</strong> Concejal de Bogotá D.C.</li>
        <li><strong>Período constitucional:</strong> 2024-2027</li>
        <li><strong>Partido o coalición:</strong> ${p?p.nombre:c.partido}</li>
        <li><strong>Curul:</strong> ${c.curul}</li>
        <li><strong>Votación 2023:</strong> ${voteText}</li>
        <li><strong>Estado:</strong> ${c.estado}</li>
      </ul>
      <p class="meta" style="margin-top:12px">Fuente: Registraduría Nacional del Estado Civil y Concejo de Bogotá.</p>
    `;
    modal.classList.add('open');
  }
  modal && modal.addEventListener('click', e => { if(e.target===modal) modal.classList.remove('open'); });

  // ---------- Mapa (geometría real de localidades) ----------
  const MAP = window.BOGOTA_MAP || { paths: {}, labels: {} };
  const mapSvg = document.getElementById('bogota-map');
  const monthSlider = document.getElementById('month-slider');
  const monthName = document.getElementById('month-name');
  const selectedInfo = document.getElementById('selected-info');
  const metricSel = document.getElementById('map-metric');

  const TOTAL_CENSO = D.localidades.reduce((a,l)=>a+l.censo,0);
  let currentMonth = 0;
  let metric = 'censo';

  function activityValue(locId, month){
    const arr = D.actividadMensual[locId];
    return arr ? arr[month] : 0;
  }
  function fmt(n){ return n.toLocaleString('es-CO'); }
  function shortNum(n){
    if(n >= 1000000) return (n/1000000).toFixed(2).replace('.', ',') + ' M';
    if(n >= 1000) return Math.round(n/1000) + ' mil';
    return String(n);
  }
  function metricValue(loc, counts){
    const c = counts || supCounts();
    if(metric === 'censo') return loc.censo;
    if(metric === 'actividad') return activityValue(loc.id, currentMonth);
    if(metric === 'simpatizantes') return c[loc.id] || 0;
    if(metric === 'avance'){
      const meta = metaForLoc(loc);
      return meta > 0 ? (c[loc.id] || 0) / meta * 100 : 0;
    }
    return loc.censo;
  }
  function colorFor(val, min, max){
    const t = max > min ? (val-min)/(max-min) : (max > 0 ? 0.5 : 0);
    let r,g,b;
    if(t < 0.5){
      const k = t/0.5;
      r = 30 + (124-30)*k; g = 41 + (58-41)*k; b = 59 + (237-59)*k;
    } else {
      const k = (t-0.5)/0.5;
      r = 124 + (245-124)*k; g = 58 + (158-58)*k; b = 237 + (11-237)*k;
    }
    return `rgb(${r|0},${g|0},${b|0})`;
  }

  // Todas las localidades urbanas llevan número, nombre y métrica sobre el mapa.
  const SHOW_NAME = new Set(["suba","usaquen","engativa","fontibon","kennedy","bosa",
    "ciudad-bolivar","usme","san-cristobal","chapinero","puente-aranda","rafael-uribe",
    "barrios-unidos","tunjuelito","santa-fe","teusaquillo","los-martires","antonio-narino",
    "la-candelaria"]);
  // Ajustes finos para evitar cruces de etiquetas en el centro de la ciudad.
  const LABEL_OVERRIDES = {
    "puente-aranda": [900, 527],
    "tunjuelito": [1135, 655],
    "santa-fe": [1030, 215],
    "teusaquillo": [818, 445],
    "los-martires": [1008, 442],
    "la-candelaria": [1020, 360],
    "antonio-narino": [945, 620]
  };
  // Líneas guía para localidades pequeñas cuya etiqueta queda fuera del polígono.
  const LEADER_LINES = {
    "antonio-narino": { from: [1016, 590], to: [1030, 616] }
  };

  function renderMap(){
    if(!mapSvg) return;
    const counts = supCounts();
    const values = D.localidades.map(l => metricValue(l, counts));
    const minVal = metric === 'avance' ? 0 : Math.min(...values);
    const maxVal = metric === 'avance' ? 100 : Math.max(...values);

    function mapLabel(loc){
      if(metric === 'censo') return `${shortNum(loc.censo)} electores`;
      if(metric === 'actividad') return `${activityValue(loc.id, currentMonth)} act.`;
      if(metric === 'simpatizantes') return `${counts[loc.id] || 0} simp.`;
      const meta = metaForLoc(loc);
      return `${meta > 0 ? ((counts[loc.id] || 0) / meta * 100).toFixed(0) : 0}% meta`;
    }
    function mapTooltip(loc){
      const n = counts[loc.id] || 0;
      const m = metaForLoc(loc);
      const p = m > 0 ? (n / m * 100).toFixed(1) : '0,0';
      return `${loc.numero}. ${loc.nombre} · Censo ${fmt(loc.censo)} · Simpatizantes: ${n} (${p}% de la meta local) · Actividad ${MONTHS_FULL[currentMonth]}: ${activityValue(loc.id, currentMonth)}`;
    }

    let svg = `<svg viewBox="${MAP.viewBox || '0 0 2400 1000'}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mapa de localidades de Bogotá">`;
    svg += `<rect x="0" y="0" width="2400" height="1000" fill="rgba(15,23,42,0.35)" rx="14"/>`;

    // paths
    Object.keys(MAP.paths).forEach(id => {
      const loc = D.localidades.find(l=>l.id===id);
      if(!loc) return;
      const v = metricValue(loc, counts);
      const col = colorFor(v, minVal, maxVal);
      const tip = mapTooltip(loc);
      svg += `<path class="localidad-path" d="${MAP.paths[id]}" fill="${col}" data-id="${id}" stroke="#0f172a" stroke-width="3"><title>${tip}</title></path>`;
    });

    // leader lines (se dibujan antes de las etiquetas para que queden debajo)
    Object.keys(LEADER_LINES).forEach(id => {
      const line = LEADER_LINES[id];
      if(!line) return;
      const [x1,y1] = line.from;
      const [x2,y2] = line.to;
      svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#e2e8f0" stroke-width="2.5" stroke-dasharray="5 5" opacity="0.85"/>`;
      svg += `<circle cx="${x1}" cy="${y1}" r="4" fill="#e2e8f0"/>`;
    });

    // labels
    Object.keys(MAP.paths).forEach(id => {
      const loc = D.localidades.find(l=>l.id===id);
      const pos = LABEL_OVERRIDES[id] || (MAP.labels && MAP.labels[id]);
      if(!loc || !pos) return;
      const [x,y] = pos;
      if(SHOW_NAME.has(id)){
        svg += `<text class="localidad-label" x="${x}" y="${y-6}" style="font-size:26px">${loc.numero}. ${loc.nombre}</text>`;
        svg += `<text class="localidad-label" x="${x}" y="${y+24}" style="font-size:20px;font-weight:500;fill:#fde68a">${mapLabel(loc)}</text>`;
      }
    });

    // Sumapaz inset
    const sum = D.localidades.find(l=>l.id==='sumapaz');
    if(sum && MAP.sumapaz){
      const sx = 2080, sy = 40, sw = 250, sh = 360;
      const scol = colorFor(metricValue(sum, counts), minVal, maxVal);
      svg += `<g transform="translate(${sx},${sy})">`;
      svg += `<rect width="${sw}" height="${sh}" rx="12" fill="#0b1424" stroke="#334155" stroke-width="2"/>`;
      svg += `<text x="${sw/2}" y="30" text-anchor="middle" style="fill:#e2e8f0;font-size:22px;font-weight:600">20 · Sumapaz (rural)</text>`;
      svg += `<svg x="10" y="44" width="${sw-20}" height="${sh-92}" viewBox="${MAP.sumapaz.viewBox}" preserveAspectRatio="xMidYMid meet">`;
      svg += `<path class="localidad-path" d="${MAP.sumapaz.path}" fill="${scol}" data-id="sumapaz" stroke="#0f172a" stroke-width="2"><title>${mapTooltip(sum)}</title></path>`;
      svg += `</svg>`;
      svg += `<text x="${sw/2}" y="${sh-30}" text-anchor="middle" style="fill:#fde68a;font-size:20px">${mapLabel(sum)}</text>`;
      const sumLabel = metric === 'censo' ? 'Censo electoral'
        : metric === 'actividad' ? 'Actividad del mes'
        : metric === 'simpatizantes' ? 'Simpatizantes registrados'
        : 'Avance de la meta';
      svg += `<text x="${sw/2}" y="${sh-10}" text-anchor="middle" style="fill:#94a3b8;font-size:15px">${sumLabel}</text>`;
      svg += `</g>`;
    }

    // compass
    svg += `<g transform="translate(60,70)">`;
    svg += `<circle r="34" fill="rgba(15,23,42,0.75)" stroke="#475569"/>`;
    svg += `<path d="M -22 0 L 22 0 M 22 0 L 12 -8 M 22 0 L 12 8" stroke="#f59e0b" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    svg += `<text x="0" y="-10" text-anchor="middle" style="fill:#f59e0b;font-size:20px;font-weight:700">N</text>`;
    svg += `</g>`;

    svg += `</svg>`;
    mapSvg.innerHTML = svg;

    // click handlers
    mapSvg.querySelectorAll('.localidad-path').forEach(el => {
      el.addEventListener('click', () => showLocality(el.dataset.id));
    });

    // ranking
    const ranking = document.getElementById('map-ranking');
    const rankingTitle = document.getElementById('ranking-title');
    if(ranking){
      const sorted = [...D.localidades].sort((a,b)=>metricValue(b,counts)-metricValue(a,counts));
      let rankingLabel = 'Ranking por censo electoral';
      if(metric === 'actividad') rankingLabel = `Ranking de actividad · ${MONTHS_FULL[currentMonth]}`;
      if(metric === 'simpatizantes') rankingLabel = 'Ranking de simpatizantes por localidad';
      if(metric === 'avance') rankingLabel = 'Ranking de avance de la meta';
      if(rankingTitle) rankingTitle.textContent = rankingLabel;
      const rowValue = (l) => {
        if(metric === 'censo') return fmt(l.censo);
        if(metric === 'actividad') return activityValue(l.id, currentMonth) + ' act.';
        const n = counts[l.id] || 0;
        const m = Math.round(metaForLoc(l));
        const p = m > 0 ? (n / m * 100).toFixed(0) : 0;
        return `${n} de ${fmt(m)} · ${p}%`;
      };
      ranking.innerHTML = sorted.slice(0,10).map(l => `
        <div class="row"><span>${l.numero}. ${l.nombre}</span><span>${rowValue(l)}</span></div>
      `).join('');
    }

    // summary
    const summary = document.getElementById('map-summary');
    if(summary){
      const totalAct = D.localidades.reduce((a,l)=>a+activityValue(l.id,currentMonth),0);
      const totalSup = simpatizantes.length;
      const ubicados = D.localidades.reduce((a,l)=>a+(counts[l.id]||0),0);
      const totalMeta = D.localidades.reduce((a,l)=>a+metaForLoc(l),0);
      const globalPct = totalMeta > 0 ? totalSup / totalMeta * 100 : 0;
      const withSup = D.localidades.filter(l=>(counts[l.id]||0) > 0).length;
      const mayor = [...D.localidades].sort((a,b)=>metricValue(b,counts)-metricValue(a,counts))[0];
      const mayorLabel = metric === 'censo' ? 'censo'
        : metric === 'actividad' ? 'actividad'
        : metric === 'simpatizantes' ? 'registro'
        : 'avance';
      const mayorValue = (totalSup === 0 && (metric === 'simpatizantes' || metric === 'avance'))
        ? 'Sin registros'
        : mayor.nombre;
      summary.innerHTML = `
        <div class="row"><span>Censo total</span><span>${fmt(TOTAL_CENSO)}</span></div>
        <div class="row"><span>Localidades</span><span>${D.localidades.length} · ${withSup} con registro</span></div>
        <div class="row"><span>Simpatizantes</span><span><strong>${fmt(totalSup)}</strong> · ${globalPct.toFixed(1)}% de la meta</span></div>
        <div class="row"><span>Ubicados por voto</span><span>${fmt(ubicados)}${ubicados !== totalSup ? ` · ${fmt(totalSup - ubicados)} fuera o sin ubicar` : ''}</span></div>
        <div class="row"><span>Actividad ${MONTHS_FULL[currentMonth]}</span><span>${totalAct} eventos</span></div>
        <div class="row"><span>Mayor ${mayorLabel}</span><span>${mayorValue}</span></div>
      `;
    }

    // legend
    const lmin = document.getElementById('legend-min');
    const lmax = document.getElementById('legend-max');
    if(lmin) lmin.textContent = metric === 'censo' ? 'Menor censo'
      : metric === 'actividad' ? 'Menor actividad'
      : metric === 'simpatizantes' ? 'Menos simpatizantes'
      : '0% de la meta';
    if(lmax) lmax.textContent = metric === 'censo' ? 'Mayor censo'
      : metric === 'actividad' ? 'Mayor actividad'
      : metric === 'simpatizantes' ? 'Más simpatizantes'
      : '100% o más';
  }

  function showLocality(id){
    const loc = D.localidades.find(l=>l.id===id);
    if(!loc || !selectedInfo) return;
    selectedInfo.dataset.id = id;
    const act = activityValue(id, currentMonth);
    const counts = supCounts();
    const n = counts[id] || 0;
    const meta = metaForLoc(loc);
    const pct = meta > 0 ? n / meta * 100 : 0;
    selectedInfo.innerHTML = `
      <h4>${loc.numero}. ${loc.nombre}</h4>
      <div class="row"><span>Censo electoral</span><span><strong>${fmt(loc.censo)}</strong></span></div>
      <div class="row"><span>% del censo de Bogotá</span><span>${(loc.censo/TOTAL_CENSO*100).toFixed(1)}%</span></div>
      <div class="row"><span>Participación 2023</span><span>${loc.participacion}%</span></div>
      <div class="row"><span>Puestos de votación</span><span>${loc.puestos}</span></div>
      <div class="row"><span>Simpatizantes (voto)</span><span><strong>${fmt(n)}</strong> de ${fmt(Math.round(meta))}</span></div>
      <div class="row"><span>Avance de la meta</span><span>${pct.toFixed(1)}%</span></div>
      <div class="sup-bar" style="margin:4px 0 12px"><span style="width:${Math.min(100,pct).toFixed(1)}%"></span></div>
      <button type="button" class="ia-btn primary" data-sup-loc="${id}" style="width:100%;margin-bottom:12px">Registrar simpatizante aquí</button>
      <div class="row"><span>Actividad ${MONTHS_FULL[currentMonth]}</span><span>${act} eventos</span></div>
      <div class="row"><span>Zona</span><span>${loc.zona}</span></div>
      <div class="row"><span>Población</span><span>${fmt(loc.poblacion)}</span></div>
      <div class="row"><span>Área</span><span>${loc.area} km²</span></div>
      <p class="meta" style="margin-top:10px">Los concejales se eligen por circunscripción distrital: no representan una localidad específica.</p>
    `;
  }

  // Census table
  const censoTable = document.getElementById('censo-table');
  if(censoTable){
    const sorted = [...D.localidades].sort((a,b)=>b.censo-a.censo);
    const maxC = Math.max(...D.localidades.map(l=>l.censo));
    censoTable.innerHTML = `
      <table class="censo-table">
        <thead><tr>
          <th>#</th><th>Localidad</th><th>Zona</th>
          <th class="num">Censo electoral</th><th class="num">% del total</th>
          <th class="num">Participación 2023</th><th>Peso relativo</th>
        </tr></thead>
        <tbody>
        ${sorted.map(l=>`
          <tr data-id="${l.id}" style="cursor:pointer">
            <td>${l.numero}</td>
            <td><span class="loc-dot" style="background:${l.color}"></span>${l.nombre}</td>
            <td>${l.zona}</td>
            <td class="num">${fmt(l.censo)}</td>
            <td class="num">${(l.censo/TOTAL_CENSO*100).toFixed(1)}%</td>
            <td class="num">${l.participacion}%</td>
            <td><div class="bar-mini"><span style="width:${(l.censo/maxC*100).toFixed(1)}%"></span></div></td>
          </tr>`).join('')}
        </tbody>
        <tfoot><tr>
          <td></td><td><strong>Total Bogotá D.C.</strong></td><td></td>
          <td class="num"><strong>${fmt(TOTAL_CENSO)}</strong></td>
          <td class="num"><strong>100%</strong></td><td></td><td></td>
        </tr></tfoot>
      </table>
    `;
    censoTable.querySelectorAll('tbody tr').forEach(tr => {
      tr.addEventListener('click', () => showLocality(tr.dataset.id));
    });
  }

  // ---------- Registro de simpatizantes ----------
  const SUP_KEY = 'kv_simpatizantes_v1';
  const SUP_META_KEY = 'kv_meta_simpatizantes_v1';
  const SUP_TYPES = (D.simpatizantes && D.simpatizantes.tipos) || ['Simpatizante', 'Voluntario/a', 'Líder comunitario/a'];
  let simpatizantes = readSup();
  let metaSimpatizantes = readMeta();
  let supEditingId = null;
  let supCensoDraft = null;
  let supSubmitting = false;

  const supKpis = document.getElementById('sup-kpis');
  const supForm = document.getElementById('sup-form');
  const supList = document.getElementById('sup-list');
  const supMetaInput = document.getElementById('sup-meta');
  const supPrivacy = document.getElementById('sup-privacy');
  const supLocSel = document.getElementById('sup-localidad');
  const supFilterLoc = document.getElementById('sup-filter-loc');
  const supTypeSel = document.getElementById('sup-tipo');
  const supLeaderSel = document.getElementById('sup-lider');
  const supSubmit = document.getElementById('sup-submit');
  const supCancel = document.getElementById('sup-cancel');
  const supCensoBtn = document.getElementById('sup-censo-btn');
  const supCensoPendientes = document.getElementById('sup-censo-pendientes');
  const supCensoGlobal = document.getElementById('sup-censo-status');

  function readSup(){
    try {
      const arr = JSON.parse(localStorage.getItem(SUP_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch(e){ return []; }
  }
  function writeSup(){
    try { localStorage.setItem(SUP_KEY, JSON.stringify(simpatizantes)); return true; }
    catch(e){ return false; }
  }
  function readMeta(){
    const n = parseInt(localStorage.getItem(SUP_META_KEY) || '', 10);
    return n > 0 ? n : ((D.simpatizantes && D.simpatizantes.metaDefault) || 1000);
  }
  function writeMeta(){
    try { localStorage.setItem(SUP_META_KEY, String(metaSimpatizantes)); } catch(e){}
  }
  function escSup(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }
  function normDoc(v){ return String(v || '').replace(/\D/g, ''); }
  function supDate(iso){
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { year:'numeric', month:'short', day:'2-digit' });
  }
  function locName(id){
    const l = D.localidades.find(x => x.id === id);
    return l ? l.nombre : id;
  }
  function censoDe(s){ return (s && s.censo) || null; }
  // Localidad donde vota el simpatizante según el puesto del censo.
  function votoInfoDe(s){
    if(window.PUESTOS_BOGOTA && window.PUESTOS_BOGOTA.votoInfo){
      return window.PUESTOS_BOGOTA.votoInfo(censoDe(s));
    }
    return { id: '', fuente: 'sin-dato', puesto: '' };
  }
  // Localidad que alimenta la estadística: la de voto si se conoce; si aún no
  // hay censo, la localidad de registro como aproximación.
  function locCountId(s){
    if(window.PUESTOS_BOGOTA && window.PUESTOS_BOGOTA.localidadConteo){
      return window.PUESTOS_BOGOTA.localidadConteo(s);
    }
    return (s && s.localidad) || '';
  }
  function locCellHtml(s){
    const v = votoInfoDe(s);
    const registro = s.localidad ? locName(s.localidad) : 'Sin localidad de registro';
    if(v.id){
      const voto = locName(v.id);
      return `<div class="sup-name">${escSup(voto)}</div>
        <div class="sup-sub">${v.id === s.localidad ? 'Localidad de voto' : 'Voto · registro: ' + escSup(registro)}</div>`;
    }
    if(v.fuente === 'fuera'){
      return `<div class="sup-name">Fuera de Bogotá</div>
        <div class="sup-sub">Registro: ${escSup(registro)}</div>`;
    }
    return `<div class="sup-name">${escSup(registro)}</div>
      <div class="sup-sub">${v.fuente === 'censo-sin-ubicar' ? 'Voto sin ubicar · registro' : 'Sin verificar · registro'}</div>`;
  }
  function censoCampo(censo, ...claves){
    return window.CENSO && window.CENSO.campo
      ? window.CENSO.campo(censo, ...claves)
      : '';
  }
  function censoResumen(censo){
    if(window.CENSO && window.CENSO.resumen) return window.CENSO.resumen(censo);
    return {
      estado: 'pendiente', clase: 'warn', titulo: 'Consulta pendiente',
      detalle: '', observacion: 'Consulta pendiente', votaBogota: null
    };
  }
  function setSupCensoStatus(texto, tipo){
    const el = document.getElementById('sup-doc-status');
    if(!el) return;
    el.textContent = texto || '';
    el.className = 'sup-censo-hint' + (tipo ? ' ' + tipo : '');
    el.hidden = !texto;
  }
  function setSupCensoGlobal(texto, tipo){
    if(!supCensoGlobal) return;
    supCensoGlobal.textContent = texto || '';
    supCensoGlobal.className = 'sup-censo-global' + (tipo ? ' ' + tipo : '');
    supCensoGlobal.hidden = !texto;
  }
  function supSearchText(s){
    const c = censoDe(s);
    return [
      s.nombre, s.barrio, s.telefono, s.email, s.documento, s.notas,
      c && c.observacion, c && c.mensaje,
      censoCampo(c, 'nom_puesto', 'PUESTO'),
      censoCampo(c, 'nom_mun', 'MUNICIPIO'),
      censoCampo(c, 'nom_depto', 'DEPARTAMENTO'),
      censoCampo(c, 'mesa', 'MESA')
    ].map(v => String(v || '').toLowerCase()).join(' ');
  }
  function supCensoCounts(){
    const r = { vota: 0, no: 0, sinRegistro: 0, pendiente: 0 };
    simpatizantes.forEach(s => {
      const c = censoDe(s);
      if(!c || !c.ok){ r.pendiente++; return; }
      if(c.encontrado){ if(c.votaBogota) r.vota++; else r.no++; }
      else r.sinRegistro++;
    });
    return r;
  }
  function censoCell(s){
    const c = censoDe(s);
    const r = censoResumen(c);
    const doc = normDoc(s.documento);
    let html = '';
    if(c && c.ok && c.encontrado){
      html = `<div class="sup-name">${escSup(r.titulo)}</div>
        <div class="sup-sub">${escSup(r.detalle)}</div>
        <span class="sup-censo-badge ${r.clase}">${escSup(r.observacion)}</span>`;
    } else if(c && c.ok && c.novedad){
      html = `<span class="sup-censo-badge warn">Novedad</span>
        <div class="sup-sub">${escSup(r.detalle || r.titulo)}</div>`;
    } else if(c && c.ok){
      html = `<span class="sup-censo-badge neutral">Sin registro</span>
        <div class="sup-sub">${escSup(r.detalle || '')}</div>`;
    } else {
      html = `<span class="sup-censo-badge warn">Sin consultar</span>`;
    }
    if(doc){
      html += `<div class="sup-censo-action"><button type="button" class="ia-btn" data-censo="${escSup(s.id)}">${c && c.ok ? 'Actualizar' : 'Consultar'}</button></div>`;
    } else {
      html += `<div class="sup-sub">Sin cédula registrada</div>`;
    }
    return html;
  }
  function supCounts(){
    const m = {};
    D.localidades.forEach(l => { m[l.id] = 0; });
    simpatizantes.forEach(s => {
      const id = locCountId(s);
      if(m[id] != null) m[id]++;
    });
    return m;
  }
  function supVotoCounts(){
    const r = { voto: 0, registro: 0, fuera: 0, sinUbicar: 0 };
    simpatizantes.forEach(s => {
      const v = votoInfoDe(s);
      if(v.id) r.voto++;
      else if(v.fuente === 'fuera') r.fuera++;
      else if(v.fuente === 'censo-sin-ubicar') r.sinUbicar++;
      else r.registro++;
    });
    return r;
  }
  // Meta local proporcional al peso de la localidad en el censo electoral.
  function metaForLoc(loc){
    return metaSimpatizantes * loc.censo / TOTAL_CENSO;
  }

  if(supLocSel){
    supLocSel.innerHTML = '<option value="">Selecciona una localidad</option>' +
      D.localidades.map(l => `<option value="${l.id}">${l.numero}. ${l.nombre}</option>`).join('');
  }
  if(supFilterLoc){
    supFilterLoc.innerHTML = '<option value="">Todas las localidades de voto</option>' +
      D.localidades.map(l => `<option value="${l.id}">${l.numero}. ${l.nombre}</option>`).join('');
  }
  if(supTypeSel){
    supTypeSel.innerHTML = SUP_TYPES.map(t => `<option value="${escSup(t)}">${escSup(t)}</option>`).join('');
  }
  function refreshSupLeaderOptions(selectedId){
    if(!supLeaderSel) return;
    let lideres = [];
    try { const a = JSON.parse(localStorage.getItem('kv_ediles_lideres_v1') || '[]'); lideres = Array.isArray(a) ? a : []; } catch(e){ lideres = []; }
    const val = selectedId != null ? selectedId : supLeaderSel.value;
    const opts = ['<option value="">Sin líder referente</option>'];
    lideres.slice().sort((a,b)=>String(a.nombre||'').localeCompare(String(b.nombre||''),'es')).forEach(l=>{
      const loc = locName(l.localidad);
      opts.push(`<option value="${escSup(l.id)}">${escSup(l.nombre)}${loc ? ' — ' + escSup(loc) : ''}</option>`);
    });
    supLeaderSel.innerHTML = opts.join('');
    if(val && lideres.some(l=>l.id===val)) supLeaderSel.value = val;
  }
  window.__refreshSupLeaderOptions = refreshSupLeaderOptions;
  refreshSupLeaderOptions('');
  if(supPrivacy){
    supPrivacy.textContent = (D.simpatizantes && D.simpatizantes.aviso) ||
      'Los registros se guardan únicamente en este navegador y no se envían a ningún servidor.';
  }

  function renderSupKpis(){
    if(!supKpis) return;
    const total = simpatizantes.length;
    const pct = metaSimpatizantes > 0 ? total / metaSimpatizantes * 100 : 0;
    const counts = supCounts();
    const withSup = D.localidades.filter(l => (counts[l.id] || 0) > 0).length;
    const censo = supCensoCounts();
    const voto = supVotoCounts();
    supKpis.innerHTML = `
      <div class="sup-kpi">
        <div class="n">${fmt(total)}</div>
        <div class="l">Simpatizantes registrados</div>
        <div class="s">${withSup} de ${D.localidades.length} localidades con registros</div>
      </div>
      <div class="sup-kpi goal">
        <div class="n">${fmt(metaSimpatizantes)}</div>
        <div class="l">Meta total</div>
        <div class="s">Editable en el registro</div>
      </div>
      <div class="sup-kpi ${pct >= 100 ? 'ok' : ''}">
        <div class="n">${pct.toFixed(1)}%</div>
        <div class="l">Avance de la meta</div>
        <div class="s">${fmt(total)} de ${fmt(metaSimpatizantes)}</div>
      </div>
      <div class="sup-kpi">
        <div class="n">${withSup}</div>
        <div class="l">Localidades con registro</div>
        <div class="s">Contabilizadas por localidad de voto</div>
      </div>
      <div class="sup-kpi">
        <div class="n">${fmt(censo.vota)}</div>
        <div class="l">Votan en Bogotá</div>
        <div class="s">${fmt(voto.voto)} con localidad de voto · ${fmt(voto.fuera)} fuera de Bogotá · ${fmt(voto.registro)} por registro${voto.sinUbicar ? ` · ${fmt(voto.sinUbicar)} sin ubicar` : ''}</div>
      </div>
    `;
  }

  function renderSupList(){
    if(!supList) return;
    const q = (document.getElementById('sup-search')?.value || '').trim().toLowerCase();
    const locFilter = supFilterLoc ? supFilterLoc.value : '';
    let rows = simpatizantes.slice().sort((a,b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
    if(locFilter) rows = rows.filter(s => locCountId(s) === locFilter);
    if(q){
      rows = rows.filter(s => supSearchText(s).includes(q));
    }
    const countEl = document.getElementById('sup-count');
    if(countEl) countEl.textContent = rows.length === simpatizantes.length ? String(rows.length) : `${rows.length} de ${simpatizantes.length}`;

    if(!rows.length){
      supList.innerHTML = `<p class="sup-empty">${simpatizantes.length
        ? 'No hay registros que coincidan con el filtro.'
        : 'Aún no hay simpatizantes registrados. Usa el formulario de arriba para comenzar.'}</p>`;
      return;
    }

    supList.innerHTML = `<div class="sup-table-wrap"><table class="sup-table">
      <thead><tr>
        <th>Nombre</th><th>Localidad de voto</th><th>Contacto</th><th>Puesto de votación</th><th>Tipo de apoyo</th><th>Registro</th><th></th>
      </tr></thead>
      <tbody>${rows.map(s => {
        const tipo = String(s.tipo || '').toLowerCase();
        const tipoClass = tipo.includes('volunt') ? ' voluntario' : (tipo.includes('líder') || tipo.includes('lider') ? ' lider' : '');
        const contacto = [s.telefono, s.email].filter(Boolean).map(escSup).join('<br>') || '<span class="sup-sub">Sin contacto</span>';
        return `<tr>
          <td>
            <div class="sup-name">${escSup(s.nombre)}</div>
            ${s.documento ? `<div class="sup-sub">Doc. ${escSup(s.documento)}</div>` : ''}
            ${s.barrio ? `<div class="sup-sub">${escSup(s.barrio)}</div>` : ''}
          </td>
          <td>${locCellHtml(s)}</td>
          <td>${contacto}</td>
          <td class="sup-censo-cell">${censoCell(s)}</td>
          <td><span class="sup-type${tipoClass}">${escSup(s.tipo || 'Simpatizante')}</span></td>
          <td><span class="sup-sub">${supDate(s.fecha)}</span></td>
          <td><div class="sup-actions">
            <button type="button" class="ia-btn" data-edit="${escSup(s.id)}">Editar</button>
            <button type="button" class="ia-btn danger" data-del="${escSup(s.id)}">Eliminar</button>
          </div></td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  function renderSupProgress(){
    const el = document.getElementById('sup-progress');
    if(!el) return;
    const counts = supCounts();
    const rows = D.localidades.map(l => {
      const n = counts[l.id] || 0;
      const meta = metaForLoc(l);
      const pct = meta > 0 ? n / meta * 100 : 0;
      return { l, n, meta, pct };
    }).sort((a,b) => b.pct - a.pct || b.n - a.n);

    el.innerHTML = `<table class="sup-table">
      <thead><tr>
        <th>Localidad</th><th class="num">Simpatizantes</th><th class="num">Meta local</th><th>Avance</th><th class="num">%</th>
      </tr></thead>
      <tbody>${rows.map(r => `
        <tr data-id="${r.l.id}">
          <td><span class="loc-dot" style="background:${r.l.color}"></span>${r.l.numero}. ${r.l.nombre}</td>
          <td class="num"><strong>${fmt(r.n)}</strong></td>
          <td class="num">${fmt(Math.round(r.meta))}</td>
          <td><div class="sup-bar"><span style="width:${Math.min(100, r.pct).toFixed(1)}%"></span></div></td>
          <td class="num">${r.pct.toFixed(1)}%${r.pct >= 100 ? ' <span class="sup-check">✓</span>' : ''}</td>
        </tr>`).join('')}</tbody>
    </table>
    <p class="meta" style="margin-top:8px">Meta total: ${fmt(metaSimpatizantes)} simpatizantes, distribuida según el peso de cada localidad en el censo electoral. El conteo usa la localidad donde vota cada persona; si todavía no tiene censo, se usa la localidad de registro.</p>`;

    el.querySelectorAll('tbody tr').forEach(tr => {
      tr.addEventListener('click', () => {
        showLocality(tr.dataset.id);
        const mapEl = document.getElementById('bogota-map');
        if(mapEl) mapEl.scrollIntoView({ behavior:'smooth', block:'center' });
      });
    });
  }

  function refreshSup(){
    renderSupKpis();
    renderSupList();
    renderSupProgress();
    renderMap();
    if(selectedInfo && selectedInfo.dataset.id) showLocality(selectedInfo.dataset.id);
    if(window.__renderEdiles) window.__renderEdiles();
  }
  window.renderSupList = renderSupList;
  window.refreshSupFromOutside = refreshSup;
  window.clearSupLeaderRef = function(leaderId){
    let changed=false;
    simpatizantes.forEach(s=>{ if(s && s.liderId===leaderId){ s.liderId=''; changed=true; } });
    if(changed){ writeSup(); refreshSup(); }
  };

  function resetSupForm(){
    if(!supForm) return;
    supForm.reset();
    const idEl = document.getElementById('sup-id');
    if(idEl) idEl.value = '';
    supEditingId = null;
    supCensoDraft = null;
    setSupCensoStatus('', '');
    if(supSubmit) supSubmit.textContent = 'Guardar simpatizante';
    if(supCancel) supCancel.hidden = true;
    if(supLocSel) supLocSel.value = '';
    if(supLeaderSel) supLeaderSel.value = '';
  }

  function focusSupForm(locId){
    const card = document.getElementById('registro-simpatizantes');
    if(card) card.scrollIntoView({ behavior:'smooth', block:'start' });
    if(locId && supLocSel) supLocSel.value = locId;
    setTimeout(() => {
      const nombre = document.getElementById('sup-nombre');
      if(nombre) nombre.focus({ preventScroll: true });
    }, 260);
  }

  function startEdit(id){
    const s = simpatizantes.find(x => x.id === id);
    if(!s) return;
    supEditingId = id;
    const setVal = (elId, v) => { const el = document.getElementById(elId); if(el) el.value = v || ''; };
    setVal('sup-id', s.id);
    setVal('sup-nombre', s.nombre);
    setVal('sup-doc', s.documento);
    setVal('sup-tel', s.telefono);
    setVal('sup-email', s.email);
    setVal('sup-barrio', s.barrio);
    setVal('sup-notas', s.notas);
    if(supLocSel) supLocSel.value = s.localidad || '';
    if(supTypeSel) supTypeSel.value = s.tipo || SUP_TYPES[0];
    if(window.__refreshSupLeaderOptions) window.__refreshSupLeaderOptions(s.liderId || '');
    if(supLeaderSel) supLeaderSel.value = s.liderId || '';
    const consent = document.getElementById('sup-consent');
    if(consent) consent.checked = !!s.consentimiento;
    supCensoDraft = s.censo || null;
    if(s.censo){
      const r = censoResumen(s.censo);
      setSupCensoStatus(r.observacion + (r.titulo && r.titulo !== r.observacion ? ' · ' + r.titulo : ''), s.censo.ok ? 'ok' : 'warn');
    } else {
      setSupCensoStatus('', '');
    }
    if(supSubmit) supSubmit.textContent = 'Actualizar simpatizante';
    if(supCancel) supCancel.hidden = false;
    focusSupForm(s.localidad);
  }

  function buildSupExportRows(){
    return simpatizantes.slice()
      .sort((a,b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'))
      .map(s => {
        const c = censoDe(s);
        const r = censoResumen(c);
        const v = votoInfoDe(s);
        const registro = s.localidad ? locName(s.localidad) : '';
        const votoNombre = v.id ? locName(v.id) : '';
        const conteoId = v.id || (v.fuente === 'sin-dato' ? (s.localidad || '') : '');
        const localidadVoto = votoNombre ||
          (v.fuente === 'fuera' ? 'No vota en Bogotá'
            : (v.fuente === 'censo-sin-ubicar' ? 'Voto sin ubicar' : 'Sin verificar'));
        const lider = (typeof edilesLeaderById === 'function') ? edilesLeaderById(s.liderId) : null;
        return {
          nombre: s.nombre || '',
          documento: s.documento || '',
          telefono: s.telefono || '',
          email: s.email || '',
          localidad: localidadVoto,
          localidadVoto: localidadVoto,
          localidadVotoId: v.id || '',
          localidadRegistro: registro,
          localidadFuente: v.id ? 'Censo' : (v.fuente === 'fuera' ? 'Fuera de Bogotǭ' : (v.fuente === 'censo-sin-ubicar' ? 'Censo sin ubicar' : 'Registro')),
          localidadId: conteoId,
          barrio: s.barrio || '',
          tipo: s.tipo || 'Simpatizante',
          liderReferente: lider ? (lider.nombre || '') : '',
          liderId: s.liderId || '',
          notas: s.notas || '',
          departamento: censoCampo(c, 'nom_depto', 'DEPARTAMENTO'),
          municipio: censoCampo(c, 'nom_mun', 'MUNICIPIO'),
          puesto: censoCampo(c, 'nom_puesto', 'PUESTO'),
          direccionPuesto: censoCampo(c, 'direccion', 'DIRECCION'),
          mesa: censoCampo(c, 'mesa', 'MESA'),
          nuip: censoCampo(c, 'nuip', 'NUIP'),
          observacionVoto: r.observacion || '',
          estadoCenso: r.estado || 'pendiente',
          votaBogota: typeof r.votaBogota === 'boolean' ? r.votaBogota : null,
          fechaConsulta: (c && c.consultadoEn) || null,
          fechaRegistro: s.fecha || null
        };
      });
  }

  let supExporting = false;
  async function exportSupExcel(){
    if(supExporting) return;
    if(!simpatizantes.length){ alert('No hay simpatizantes para exportar.'); return; }
    if(!window.CAMPANA_XLSX){
      alert('No se cargó el generador de Excel. Recarga la página e intenta de nuevo.');
      return;
    }
    const btn = document.getElementById('sup-export');
    const label = btn ? btn.textContent : '';
    supExporting = true;
    if(btn){ btn.disabled = true; btn.textContent = 'Generando Excel…'; }
    try{
      const blob = await window.CAMPANA_XLSX.build({
        registros: buildSupExportRows(),
        localidades: D.localidades,
        meta: metaSimpatizantes,
        logoUrl: 'assets/identidad/logo-horizontal.png',
        generado: new Date()
      });
      const hoy = new Date();
      const iso = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'simpatizantes-violeta-mendoza-2027-' + iso + '.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }catch(err){
      console.error(err);
      alert('No se pudo generar el archivo de Excel. Intenta de nuevo.');
    }finally{
      supExporting = false;
      if(btn){ btn.disabled = false; btn.textContent = label; }
    }
  }

  if(supForm){
    supForm.addEventListener('submit', async e => {
      e.preventDefault();
      if(supSubmitting) return;
      const nombre = (document.getElementById('sup-nombre')?.value || '').trim();
      const loc = supLocSel ? supLocSel.value : '';
      const consent = document.getElementById('sup-consent');
      if(!nombre){ alert('Escribe el nombre completo del simpatizante.'); return; }
      if(!loc){ alert('Selecciona la localidad.'); return; }
      if(!consent || !consent.checked){ alert('Debes confirmar la autorización de tratamiento de datos.'); return; }

      const docTexto = (document.getElementById('sup-doc')?.value || '').trim();
      const doc = normDoc(docTexto);
      if(doc && simpatizantes.some(s => s.id !== supEditingId && normDoc(s.documento) === doc)){
        alert('Ya existe un simpatizante registrado con ese documento.');
        return;
      }

      const prev = supEditingId ? simpatizantes.find(s => s.id === supEditingId) : null;
      let censoResultado = null;
      if(doc && supCensoDraft && supCensoDraft.ok && normDoc(supCensoDraft.documento) === doc){
        censoResultado = supCensoDraft;
      } else if(doc && prev && prev.censo && prev.censo.ok && normDoc(prev.documento) === doc){
        censoResultado = prev.censo;
      }

      if(doc && !censoResultado && window.CENSO){
        supSubmitting = true;
        const textoBoton = supSubmit ? supSubmit.textContent : '';
        if(supSubmit){ supSubmit.disabled = true; supSubmit.textContent = 'Consultando puesto…'; }
        setSupCensoStatus('Consultando el puesto de votación en la Registraduría…', 'info');
        try {
          censoResultado = await window.CENSO.consultar(doc);
        } catch(err){
          censoResultado = {
            ok: false, documento: doc, encontrado: false,
            observacion: 'Consulta no disponible',
            mensaje: 'No se pudo conectar con la consulta de la Registraduría.'
          };
        } finally {
          supSubmitting = false;
          if(supSubmit){
            supSubmit.disabled = false;
            supSubmit.textContent = textoBoton || 'Guardar simpatizante';
          }
        }
        supCensoDraft = censoResultado;
        const r = censoResumen(censoResultado);
        setSupCensoStatus(
          r.observacion + (r.titulo && r.titulo !== r.observacion ? ' · ' + r.titulo : ''),
          censoResultado && censoResultado.ok ? 'ok' : 'warn'
        );
      }

      const entry = {
        id: prev ? prev.id : 'sup-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        nombre,
        documento: docTexto,
        telefono: (document.getElementById('sup-tel')?.value || '').trim(),
        email: (document.getElementById('sup-email')?.value || '').trim(),
        localidad: loc,
        barrio: (document.getElementById('sup-barrio')?.value || '').trim(),
        tipo: supTypeSel ? supTypeSel.value : SUP_TYPES[0],
        liderId: supLeaderSel ? supLeaderSel.value : '',
        notas: (document.getElementById('sup-notas')?.value || '').trim(),
        consentimiento: true,
        censo: censoResultado || null,
        fecha: prev ? prev.fecha : new Date().toISOString(),
        actualizado: new Date().toISOString()
      };

      const backup = simpatizantes.slice();
      if(prev) simpatizantes = simpatizantes.map(s => s.id === prev.id ? entry : s);
      else simpatizantes.push(entry);

      if(!writeSup()){
        simpatizantes = backup;
        alert('No se pudo guardar en este navegador. Revisa la configuración de almacenamiento.');
        return;
      }
      resetSupForm();
      refreshSup();
    });

    if(supCancel){
      supCancel.addEventListener('click', () => { resetSupForm(); });
    }
  }

  async function consultarCensoSimpatizante(id, silencioso, forzar){
    const s = simpatizantes.find(x => x.id === id);
    if(!s) return null;
    const doc = normDoc(s.documento);
    if(!doc){
      if(!silencioso) alert('Ese registro no tiene cédula o documento.');
      return null;
    }
    if(!window.CENSO){
      if(!silencioso) alert('La consulta no está disponible en este navegador.');
      return null;
    }
    const res = await window.CENSO.consultar(doc, { forzar: !!forzar });
    s.censo = res;
    s.actualizado = new Date().toISOString();
    writeSup();
    return res;
  }

  if(supCensoBtn){
    supCensoBtn.addEventListener('click', async () => {
      const doc = normDoc(document.getElementById('sup-doc')?.value);
      if(!doc){
        setSupCensoStatus('Escribe primero la cédula o documento.', 'warn');
        return;
      }
      if(!window.CENSO){
        setSupCensoStatus('La consulta no está disponible en este navegador.', 'warn');
        return;
      }
      supCensoBtn.disabled = true;
      setSupCensoStatus('Consultando el puesto de votación…', 'info');
      let res = null;
      try {
        res = await window.CENSO.consultar(doc);
      } catch(err){
        res = {
          ok: false, documento: doc, encontrado: false,
          observacion: 'Consulta no disponible',
          mensaje: 'No se pudo conectar con la consulta.'
        };
      }
      supCensoBtn.disabled = false;
      supCensoDraft = res && res.ok ? res : null;
      const r = censoResumen(res);
      setSupCensoStatus(
        r.observacion + (r.titulo && r.titulo !== r.observacion ? ' · ' + r.titulo : ''),
        res && res.ok ? 'ok' : 'warn'
      );
    });
  }

  const supDocInput = document.getElementById('sup-doc');
  if(supDocInput){
    supDocInput.addEventListener('input', () => {
      const doc = normDoc(supDocInput.value);
      if(supCensoDraft && normDoc(supCensoDraft.documento) !== doc){
        supCensoDraft = null;
        setSupCensoStatus('', '');
      }
    });
  }

  if(supCensoPendientes){
    supCensoPendientes.addEventListener('click', async () => {
      const pendientes = simpatizantes.filter(s =>
        normDoc(s.documento) && (!s.censo || !s.censo.ok)
      );
      if(!pendientes.length){
        alert('No hay puestos pendientes por consultar.');
        return;
      }
      if(!confirm(`Se consultarán ${pendientes.length} cédulas en la Registraduría. ¿Continuar?`)) return;
      supCensoPendientes.disabled = true;
      let ok = 0, fail = 0;
      for(let i = 0; i < pendientes.length; i++){
        const s = pendientes[i];
        setSupCensoGlobal(`Consultando ${i + 1} de ${pendientes.length}: ${s.nombre}…`, 'info');
        try {
          const res = await consultarCensoSimpatizante(s.id, true);
          if(res && res.ok) ok++; else fail++;
        } catch(err){
          fail++;
        }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      supCensoPendientes.disabled = false;
      refreshSup();
      setSupCensoGlobal(
        `Consulta terminada: ${ok} con resultado, ${fail} pendientes.`,
        fail ? 'warn' : 'ok'
      );
    });
  }

  const supJump = document.getElementById('sup-jump');
  if(supJump) supJump.addEventListener('click', () => focusSupForm());

  if(supMetaInput){
    supMetaInput.value = metaSimpatizantes;
    supMetaInput.addEventListener('change', e => {
      const n = parseInt(e.target.value, 10);
      if(!(n > 0)){
        e.target.value = metaSimpatizantes;
        return;
      }
      metaSimpatizantes = n;
      writeMeta();
      refreshSup();
    });
  }

  const supSearch = document.getElementById('sup-search');
  if(supSearch) supSearch.addEventListener('input', renderSupList);
  if(supFilterLoc) supFilterLoc.addEventListener('change', renderSupList);

  if(supList){
    supList.addEventListener('click', async e => {
      const censoBtn = e.target.closest('button[data-censo]');
      if(censoBtn){
        const s = simpatizantes.find(x => x.id === censoBtn.dataset.censo);
        if(!s) return;
        censoBtn.disabled = true;
        setSupCensoGlobal(`Consultando el puesto de votación de ${s.nombre}…`, 'info');
        try {
          const res = await consultarCensoSimpatizante(s.id, false, true);
          const r = censoResumen(res);
          setSupCensoGlobal(
            `${s.nombre}: ${r.observacion || 'Consulta realizada'}${r.titulo && r.titulo !== r.observacion ? ' · ' + r.titulo : ''}`,
            res && res.ok ? 'ok' : 'warn'
          );
        } catch(err){
          setSupCensoGlobal('No se pudo consultar el puesto de votación.', 'warn');
        }
        refreshSup();
        return;
      }
      const editBtn = e.target.closest('button[data-edit]');
      if(editBtn){ startEdit(editBtn.dataset.edit); return; }
      const delBtn = e.target.closest('button[data-del]');
      if(delBtn){
        const s = simpatizantes.find(x => x.id === delBtn.dataset.del);
        if(!s) return;
        if(confirm(`¿Eliminar el registro de ${s.nombre}?`)){
          simpatizantes = simpatizantes.filter(x => x.id !== s.id);
          if(writeSup()){
            if(supEditingId === s.id) resetSupForm();
            refreshSup();
          }
        }
      }
    });
  }

  const supClear = document.getElementById('sup-clear');
  if(supClear){
    supClear.addEventListener('click', () => {
      if(!simpatizantes.length){ alert('No hay registros para borrar.'); return; }
      if(confirm(`¿Borrar los ${simpatizantes.length} registros de simpatizantes? Esta acción no se puede deshacer.`)){
        simpatizantes = [];
        if(writeSup()){ resetSupForm(); refreshSup(); }
      }
    });
  }

  const supExport = document.getElementById('sup-export');
  if(supExport) supExport.addEventListener('click', exportSupExcel);

  // ---------- Importar registros recibidos por WhatsApp ----------
  const impText = document.getElementById('difusion-import-text');
  const impBtn = document.getElementById('difusion-import-btn');
  const impClear = document.getElementById('difusion-import-clear');
  const impStatus = document.getElementById('difusion-import-status');
  const impJump = document.getElementById('sup-import-jump');

  function normKey(s){
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
  function cleanImportedValue(v){
    return String(v || '').replace(/^\*+|\*+$/g, '').trim();
  }
  function findLocality(value){
    const v = normKey(value).replace(/^\d+\s*[.\-)]\s*/, '');
    if(!v) return null;
    return D.localidades.find(l => normKey(l.nombre) === v || normKey(l.id) === v || String(l.numero) === v) || null;
  }
  function parseWaRecord(text){
    const fields = {};
    const known = [
      'nombre','documento','telefono','correo','localidad','barrio','barrio / direccion',
      'tipo de apoyo','canal','observaciones','consentimiento','fecha',
      'puesto de votacion','direccion del puesto','mesa','departamento','municipio',
      'nuip','observacion de voto','estado del censo'
    ];
    String(text || '').split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*([^:]+?)\s*:\s*(.*)$/);
      if(!m) return;
      const key = normKey(m[1]);
      const val = cleanImportedValue(m[2]);
      if(val && known.includes(key)) fields[key] = val;
    });
    return {
      fields,
      nombre: fields.nombre || '',
      loc: findLocality(fields.localidad),
      consentOk: /^(si|sí|true|x|autoriza|acepta)/.test(normKey(fields.consentimiento))
    };
  }
  function censoFromImport(f){
    const puesto = f['puesto de votacion'] || '';
    const observacion = f['observacion de voto'] || '';
    const normObs = normKey(observacion);
    if(/pendiente|no disponible/.test(normObs)) return null;
    if(!puesto && !observacion && !f['mesa'] && !f['nuip']) return null;
    const mun = normKey(f.municipio || '');
    const dep = normKey(f.departamento || '');
    const enBogota = /bogota/.test(mun) || /bogota/.test(dep);
    let vota = null;
    if(/^vota en bogota/.test(normObs)) vota = true;
    else if(/^no vota/.test(normObs)) vota = false;
    else if(enBogota) vota = true;
    const sinRegistro = /sin registro/.test(normObs) ||
      /sin registro/.test(normKey(f['estado del censo']));
    return {
      ok: true,
      documento: normDoc(f.documento),
      encontrado: !!puesto && !sinRegistro,
      novedad: /novedad/.test(normObs),
      votaBogota: puesto ? vota : null,
      observacion: observacion || (vota === true ? 'Vota en Bogotá' : (vota === false ? 'No vota en Bogotá' : '')),
      mensaje: '',
      descripcion: '',
      data: {
        nuip: f['nuip'] || '',
        nom_depto: f['departamento'] || '',
        nom_mun: f['municipio'] || '',
        nom_puesto: puesto,
        direccion: f['direccion del puesto'] || '',
        mesa: f['mesa'] || ''
      },
      mapa: null,
      fuente: 'Registraduría Nacional del Estado Civil — Consulta Lugar de Votación',
      consultadoEn: new Date().toISOString()
    };
  }
  function setImpStatus(type, text){
    if(!impStatus) return;
    impStatus.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'difusion-status-item ' + type;
    box.textContent = text;
    impStatus.appendChild(box);
  }
  async function importWaRecord(){
    if(!impText) return;
    const raw = impText.value.trim();
    if(!raw){ setImpStatus('warn', 'Pega primero el mensaje que llegó por WhatsApp.'); return; }
    const p = parseWaRecord(raw);
    if(p.nombre.length < 3){
      setImpStatus('warn', 'No encontré el nombre. Revisa que el mensaje tenga la línea "Nombre: ...".');
      return;
    }
    if(!p.loc){
      setImpStatus('warn', 'No pude identificar la localidad. Debe aparecer como "Localidad: Bosa" o "Localidad: 7. Bosa".');
      return;
    }
    if(!p.consentOk){
      setImpStatus('warn', 'El mensaje no confirma la autorización de tratamiento de datos. No se importó.');
      return;
    }

    const f = p.fields;
    const doc = normDoc(f.documento);
    const tel = String(f.telefono || '').replace(/\D/g, '');
    let prev = null;
    if(doc) prev = simpatizantes.find(s => normDoc(s.documento) === doc) || null;
    if(!prev && tel) prev = simpatizantes.find(s => String(s.telefono || '').replace(/\D/g, '') === tel) || null;
    if(!prev && !doc && !tel) prev = simpatizantes.find(s => normKey(s.nombre) === normKey(p.nombre)) || null;

    const entry = {
      id: prev ? prev.id : 'sup-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      nombre: p.nombre,
      documento: f.documento || '',
      telefono: f.telefono || '',
      email: f.correo || '',
      localidad: p.loc.id,
      barrio: f['barrio / direccion'] || f.barrio || '',
      tipo: f['tipo de apoyo'] || SUP_TYPES[0],
      notas: f.observaciones || '',
      consentimiento: true,
      origen: 'WhatsApp',
      canal: f.canal || '',
      censo: censoFromImport(f) ||
        (prev && prev.censo && normDoc(prev.documento) === doc ? prev.censo : null),
      fecha: prev ? prev.fecha : new Date().toISOString(),
      actualizado: new Date().toISOString()
    };

    const backup = simpatizantes.slice();
    if(prev) simpatizantes = simpatizantes.map(s => s.id === prev.id ? entry : s);
    else simpatizantes.push(entry);

    if(!writeSup()){
      simpatizantes = backup;
      setImpStatus('warn', 'No se pudo guardar en este navegador. Revisa el almacenamiento.');
      return;
    }

    refreshSup();
    setImpStatus('ok', `${prev ? 'Registro actualizado' : 'Registro importado'}: ${entry.nombre} · ${p.loc.nombre}.`);
    impText.value = '';
    impText.focus();

    if(!entry.censo && doc && window.CENSO){
      setImpStatus('ok', `${entry.nombre} quedó guardado. Consultando el puesto de votación…`);
      try {
        const res = await window.CENSO.consultar(doc);
        const actual = simpatizantes.find(s => s.id === entry.id);
        if(actual){
          actual.censo = res;
          actual.actualizado = new Date().toISOString();
          writeSup();
          refreshSup();
          const r = censoResumen(res);
          setImpStatus(res && res.ok ? 'ok' : 'warn',
            `${actual.nombre}: ${r.observacion || 'consulta realizada'}${r.titulo && r.titulo !== r.observacion ? ' · ' + r.titulo : ''}.`);
        }
      } catch(err){
        setImpStatus('warn', `${entry.nombre} quedó guardado, pero no se pudo consultar el puesto. Usa «Consultar puestos pendientes».`);
      }
    }
  }

  if(impBtn) impBtn.addEventListener('click', importWaRecord);
  if(impClear) impClear.addEventListener('click', () => {
    if(impText) impText.value = '';
    if(impStatus) impStatus.innerHTML = '';
    if(impText) impText.focus();
  });
  if(impJump) impJump.addEventListener('click', () => {
    showSection('difusion');
    const card = document.getElementById('difusion-import');
    if(card) card.scrollIntoView({ behavior:'smooth', block:'start' });
    setTimeout(() => { if(impText) impText.focus({ preventScroll:true }); }, 320);
  });

  if(selectedInfo){
    selectedInfo.addEventListener('click', e => {
      const btn = e.target.closest('button[data-sup-loc]');
      if(btn) focusSupForm(btn.dataset.supLoc);
    });
  }

  window.addEventListener('storage', e => {
    if(!e.key || e.key === SUP_KEY || e.key === SUP_META_KEY){
      simpatizantes = readSup();
      metaSimpatizantes = readMeta();
      if(supMetaInput) supMetaInput.value = metaSimpatizantes;
      refreshSup();
    }
  });

  renderSupKpis();
  renderSupList();
  renderSupProgress();

  // ---------- Registro de equipo (estructura) ----------
  const EQ_KEY = 'kv_equipo_estructura_v1';
  const EQ_TYPES = (D.equipo && D.equipo.tipos) || ['Candidato/a','Gerente de campaña','Estratega político','Estratega digital','Programático/a','Coordinador/a','Voluntario/a','Otro'];
  const EQ_COORD = (D.equipo && D.equipo.coordinaciones) || ['Territorio y localidades','Juventud','Mujeres y equidad de género','Comunidades y población diversa','Comunicaciones','Redes sociales','Voluntariado','Organización y logística','Agenda y eventos','Formación','Financiación','Datos y tecnología','Testigos electorales','Sector empresarial','Sector sindical','Otro'];
  const EQ_CLASS = {
    'Candidato/a': 'candidato',
    'Voluntario/a': 'voluntario',
    'Coordinador/a': 'coordinador',
    'Gerente de campaña': 'gerente',
    'Programático/a': 'programatico',
    'Estratega político': 'estratega-politico',
    'Estratega digital': 'estratega-digital',
    'Estratega': 'estratega',
    'Otro': 'otro'
  };
  const EQ_ORG_BASE = ['Candidato/a','Gerente de campaña','Estratega político','Estratega digital','Programático/a','Coordinador/a','Voluntario/a','Otro'];
  const EQ_ORG = EQ_ORG_BASE.concat(EQ_TYPES.filter(t => !EQ_ORG_BASE.includes(t)));
  let equipo = readEq();
  let eqEditingId = null;

  const eqKpis = document.getElementById('eq-kpis');
  const eqForm = document.getElementById('eq-form');
  const eqList = document.getElementById('eq-list');
  const eqTypeSel = document.getElementById('eq-tipo');
  const eqTypeOtroWrap = document.getElementById('eq-tipo-otro-wrap');
  const eqTypeOtro = document.getElementById('eq-tipo-otro');
  const eqCoordSel = document.getElementById('eq-coord');
  const eqCoordWrap = document.getElementById('eq-coord-wrap');
  const eqCoordOtroWrap = document.getElementById('eq-coord-otro-wrap');
  const eqCoordOtro = document.getElementById('eq-coord-otro');
  const eqFilterType = document.getElementById('eq-filter-tipo');
  const eqSubmit = document.getElementById('eq-submit');
  const eqCancel = document.getElementById('eq-cancel');

  function readEq(){
    try {
      const arr = JSON.parse(localStorage.getItem(EQ_KEY) || '[]');
      if(!Array.isArray(arr)) return [];
      // Compatibilidad: el rol único "Estratega" ahora se divide en político y digital.
      let cambiado = false;
      const normalizado = arr.map(e => {
        if(e && e.tipo === 'Estratega'){
          cambiado = true;
          return Object.assign({}, e, { tipo: 'Estratega político' });
        }
        return e;
      });
      if(cambiado){
        try { localStorage.setItem(EQ_KEY, JSON.stringify(normalizado)); } catch(e){}
      }
      return normalizado;
    } catch(e){ return []; }
  }
  function writeEq(){
    try { localStorage.setItem(EQ_KEY, JSON.stringify(equipo)); return true; }
    catch(e){ return false; }
  }
  function eqClass(tipo){ return EQ_CLASS[tipo] || 'otro'; }
  function eqInitials(nombre){
    return String(nombre || '').trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase() || '?';
  }
  function eqPhoneHref(v){ return String(v || '').replace(/[^\d+]/g, ''); }
  function eqCoordText(item){
    if(!item || item.tipo !== 'Coordinador/a') return '';
    const rol = item.coordinacion || '';
    if(rol === 'Otro') return item.coordinacionDetalle || 'Otro';
    return rol;
  }
  function eqTypeText(item){
    if(!item) return '';
    if(item.tipo === 'Otro') return item.tipoDetalle ? 'Otro · ' + item.tipoDetalle : 'Otro';
    if(item.tipo === 'Coordinador/a'){
      if(!item.coordinacion) return 'Coordinador/a';
      if(item.coordinacion === 'Otro') return 'Coordinador/a · ' + (item.coordinacionDetalle || 'Otro');
      return 'Coordinador/a de ' + item.coordinacion;
    }
    return item.tipo || 'Otro';
  }
  function eqCountsByType(){
    const counts = {};
    EQ_TYPES.forEach(t => { counts[t] = 0; });
    equipo.forEach(e => {
      const t = EQ_TYPES.includes(e.tipo) ? e.tipo : 'Otro';
      counts[t] = (counts[t] || 0) + 1;
    });
    return counts;
  }
  function eqCoordCountsText(){
    const map = new Map();
    equipo.forEach(e => {
      if(e.tipo !== 'Coordinador/a') return;
      const rol = eqCoordText(e) || 'Sin rol';
      map.set(rol, (map.get(rol) || 0) + 1);
    });
    if(!map.size) return '';
    return [...map.entries()]
      .sort((a,b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'es'))
      .map(([rol, n]) => `${rol}: ${n}`)
      .join(' · ');
  }

  if(eqTypeSel){
    eqTypeSel.innerHTML = '<option value="">Selecciona el tipo</option>' +
      EQ_TYPES.map(t => `<option value="${escSup(t)}">${escSup(t)}</option>`).join('');
  }
  if(eqCoordSel){
    eqCoordSel.innerHTML = '<option value="">Selecciona el rol</option>' +
      EQ_COORD.map(r => `<option value="${escSup(r)}">${escSup(r)}</option>`).join('');
  }
  if(eqFilterType){
    eqFilterType.innerHTML = '<option value="">Todos los tipos</option>' +
      EQ_TYPES.map(t => `<option value="${escSup(t)}">${escSup(t)}</option>`).join('');
  }
  function syncEqOtro(){
    const tipo = eqTypeSel ? eqTypeSel.value : '';
    const esOtro = tipo === 'Otro';
    const esCoord = tipo === 'Coordinador/a';
    if(eqTypeOtroWrap) eqTypeOtroWrap.hidden = !esOtro;
    if(!esOtro && eqTypeOtro) eqTypeOtro.value = '';
    if(eqCoordWrap) eqCoordWrap.hidden = !esCoord;
    if(!esCoord){
      if(eqCoordSel) eqCoordSel.value = '';
      if(eqCoordOtro) eqCoordOtro.value = '';
    }
    const coordOtro = esCoord && eqCoordSel && eqCoordSel.value === 'Otro';
    if(eqCoordOtroWrap) eqCoordOtroWrap.hidden = !coordOtro;
    if(!coordOtro && eqCoordOtro) eqCoordOtro.value = '';
  }
  if(eqTypeSel) eqTypeSel.addEventListener('change', syncEqOtro);
  if(eqCoordSel) eqCoordSel.addEventListener('change', syncEqOtro);

  function renderEqKpis(){
    if(!eqKpis) return;
    const counts = eqCountsByType();
    const total = equipo.length;
    const activos = EQ_TYPES.filter(t => (counts[t] || 0) > 0).length;
    const coordRoles = new Set(equipo
      .filter(e => e.tipo === 'Coordinador/a' && eqCoordText(e))
      .map(e => normKey(eqCoordText(e)))).size;
    eqKpis.innerHTML = `
      <div class="sup-kpi">
        <div class="n">${fmt(total)}</div>
        <div class="l">Integrantes registrados</div>
        <div class="s">Equipo de la campaña</div>
      </div>
      <div class="sup-kpi">
        <div class="n">${fmt(counts['Voluntario/a'] || 0)}</div>
        <div class="l">Voluntarios/as</div>
        <div class="s">Apoyo de base</div>
      </div>
      <div class="sup-kpi">
        <div class="n">${fmt(counts['Coordinador/a'] || 0)}</div>
        <div class="l">Coordinadores/as</div>
        <div class="s">${coordRoles ? coordRoles + (coordRoles === 1 ? ' rol de coordinación' : ' roles de coordinación') : 'Organización y territorio'}</div>
      </div>
      <div class="sup-kpi ${activos === EQ_TYPES.length ? 'ok' : ''}">
        <div class="n">${activos}<span style="font-size:15px;color:var(--text-muted)"> / ${EQ_TYPES.length}</span></div>
        <div class="l">Roles cubiertos</div>
        <div class="s">Tipos con al menos una persona</div>
      </div>
    `;
  }

  function renderEqStructure(){
    const el = document.getElementById('eq-structure');
    if(!el) return;
    if(!equipo.length){
      el.innerHTML = '<p class="sup-empty">Aún no hay integrantes registrados. Registra el primero para ver la composición del equipo.</p>';
      return;
    }
    const counts = eqCountsByType();
    const max = Math.max(1, ...EQ_TYPES.map(t => counts[t] || 0));
    const coordResumen = eqCoordCountsText();
    el.innerHTML = `<div class="sup-table-wrap"><table class="sup-table">
      <thead><tr><th>Tipo de colaborador</th><th class="num">Integrantes</th><th>Distribución</th></tr></thead>
      <tbody>${EQ_TYPES.map(t => `
        <tr>
          <td><span class="eq-type ${eqClass(t)}">${escSup(t)}</span>${t === 'Coordinador/a' && coordResumen ? `<div class="sup-sub eq-coord-summary">${escSup(coordResumen)}</div>` : ''}</td>
          <td class="num"><strong>${fmt(counts[t] || 0)}</strong></td>
          <td><div class="sup-bar"><span style="width:${((counts[t] || 0) / max * 100).toFixed(1)}%"></span></div></td>
        </tr>`).join('')}</tbody>
    </table></div>`;
  }

  function renderEqOrgChart(){
    const el = document.getElementById('eq-orgchart');
    if(!el) return;
    if(!equipo.length){
      el.innerHTML = '<p class="sup-empty">Aún no hay integrantes registrados. Al registrar personas, el organigrama se arma automáticamente según su tipo de colaborador.</p>';
      return;
    }
    const groups = EQ_ORG.map(t => ({
      tipo: t,
      people: equipo.filter(e => (EQ_TYPES.includes(e.tipo) ? e.tipo : 'Otro') === t)
    })).filter(g => g.people.length || EQ_ORG_BASE.includes(g.tipo));
    el.innerHTML = groups.map((g, idx) => `
      <div class="org-level${idx === 0 ? ' org-level-top' : ''}">
        <div class="org-level-label">
          <span class="eq-type ${eqClass(g.tipo)}">${escSup(g.tipo)}</span>
          <span class="org-level-count">${g.people.length}</span>
        </div>
        <div class="org-nodes">
          ${g.people.length ? g.people.map(e => `
            <div class="org-node">
              <div class="org-avatar">${escSup(eqInitials(e.nombre))}</div>
              <div class="org-name">${escSup(e.nombre)}</div>
              ${e.profesion ? `<div class="org-role">${escSup(e.profesion)}</div>` : ''}
              ${e.tipo === 'Otro' && e.tipoDetalle ? `<div class="org-detail">${escSup(e.tipoDetalle)}</div>` : ''}
              ${e.tipo === 'Coordinador/a' && eqCoordText(e) ? `<div class="org-detail">Coordinación: ${escSup(eqCoordText(e))}</div>` : ''}
              <div class="org-contact">
                ${e.celular ? `<a href="tel:${escSup(eqPhoneHref(e.celular))}">${escSup(e.celular)}</a>` : ''}
                ${e.email ? `<a href="mailto:${escSup(e.email)}">${escSup(e.email)}</a>` : ''}
              </div>
            </div>`).join('') : '<div class="org-node org-node-empty">Sin registrar</div>'}
        </div>
        ${idx < groups.length - 1 ? '<div class="org-connector" aria-hidden="true"></div>' : ''}
      </div>`).join('');
  }

  function renderEqList(){
    if(!eqList) return;
    const q = (document.getElementById('eq-search')?.value || '').trim();
    const typeFilter = eqFilterType ? eqFilterType.value : '';
    let rows = equipo.slice().sort((a,b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
    if(typeFilter) rows = rows.filter(e => e.tipo === typeFilter);
    if(q){
      const nq = normKey(q);
      rows = rows.filter(e => [e.nombre, e.profesion, e.tipo, e.tipoDetalle, e.coordinacion, e.coordinacionDetalle, e.celular, e.email]
        .some(v => normKey(v).includes(nq)));
    }
    const countEl = document.getElementById('eq-count');
    if(countEl) countEl.textContent = rows.length === equipo.length ? String(rows.length) : `${rows.length} de ${equipo.length}`;

    if(!rows.length){
      eqList.innerHTML = `<p class="sup-empty">${equipo.length
        ? 'No hay integrantes que coincidan con los filtros.'
        : 'Aún no hay integrantes registrados. Usa el formulario de arriba para comenzar.'}</p>`;
      return;
    }

    eqList.innerHTML = `<div class="sup-table-wrap"><table class="sup-table">
      <thead><tr>
        <th>Nombre</th><th>Profesión</th><th>Celular</th><th>Correo</th><th>Tipo de colaborador</th><th>Registro</th><th></th>
      </tr></thead>
      <tbody>${rows.map(e => `
        <tr>
          <td><div class="sup-name">${escSup(e.nombre)}</div></td>
          <td>${escSup(e.profesion || '—')}</td>
          <td>${e.celular ? `<a href="tel:${escSup(eqPhoneHref(e.celular))}">${escSup(e.celular)}</a>` : '—'}</td>
          <td>${e.email ? `<a href="mailto:${escSup(e.email)}">${escSup(e.email)}</a>` : '—'}</td>
          <td><span class="eq-type ${eqClass(e.tipo)}">${escSup(eqTypeText(e))}</span></td>
          <td><span class="sup-sub">${supDate(e.fecha)}</span></td>
          <td><div class="sup-actions">
            <button type="button" class="ia-btn wa" data-eq-wa="${escSup(e.id)}">Enviar datos</button>
            <button type="button" class="ia-btn" data-eq-edit="${escSup(e.id)}">Editar</button>
            <button type="button" class="ia-btn danger" data-eq-del="${escSup(e.id)}">Eliminar</button>
          </div></td>
        </tr>`).join('')}</tbody>
    </table></div>`;
  }

  function refreshEq(){
    renderEqKpis();
    renderEqList();
    renderEqOrgChart();
    renderEqStructure();
  }

  function resetEqForm(){
    if(!eqForm) return;
    eqForm.reset();
    const idEl = document.getElementById('eq-id');
    if(idEl) idEl.value = '';
    eqEditingId = null;
    if(eqSubmit) eqSubmit.textContent = 'Guardar integrante';
    if(eqCancel) eqCancel.hidden = true;
    if(eqTypeSel) eqTypeSel.value = '';
    if(eqTypeOtro) eqTypeOtro.value = '';
    if(eqCoordSel) eqCoordSel.value = '';
    if(eqCoordOtro) eqCoordOtro.value = '';
    syncEqOtro();
  }

  function startEqEdit(id){
    const e = equipo.find(x => x.id === id);
    if(!e) return;
    eqEditingId = id;
    const setVal = (elId, v) => { const el = document.getElementById(elId); if(el) el.value = v == null ? '' : v; };
    setVal('eq-id', e.id);
    setVal('eq-nombre', e.nombre);
    setVal('eq-profesion', e.profesion);
    setVal('eq-cel', e.celular);
    setVal('eq-email', e.email);
    if(eqTypeSel) eqTypeSel.value = e.tipo || '';
    setVal('eq-tipo-otro', e.tipoDetalle);
    let coordVal = e.coordinacion || '';
    let coordDetalle = e.coordinacionDetalle || '';
    if(coordVal && !EQ_COORD.includes(coordVal)){
      if(!coordDetalle) coordDetalle = coordVal;
      coordVal = 'Otro';
    }
    if(eqCoordSel) eqCoordSel.value = coordVal;
    setVal('eq-coord-otro', coordDetalle);
    syncEqOtro();
    if(eqSubmit) eqSubmit.textContent = 'Actualizar integrante';
    if(eqCancel) eqCancel.hidden = false;
    const card = document.getElementById('equipo-registro');
    if(card) card.scrollIntoView({ behavior:'smooth', block:'start' });
    setTimeout(() => { const n = document.getElementById('eq-nombre'); if(n) n.focus({ preventScroll:true }); }, 260);
  }

  function exportEqCsv(){
    if(!equipo.length){ alert('No hay integrantes para exportar.'); return; }
    const head = ['Nombre completo','Profesión','Celular','Correo electrónico','Tipo de colaborador','Rol de coordinación','Detalle del rol','Fecha de registro','Última actualización'];
    const cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = equipo.slice()
      .sort((a,b) => String(a.tipo || '').localeCompare(String(b.tipo || ''), 'es') || String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'))
      .map(e => [e.nombre, e.profesion, e.celular || '', e.email || '', e.tipo, eqCoordText(e), e.tipoDetalle || '', supDate(e.fecha), supDate(e.actualizado)]);
    const csv = '\uFEFF' + [head].concat(rows).map(r => r.map(cell).join(';')).join('\r\n');
    const blob = new Blob([csv], { type:'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'equipo-campana-concejo-bogota-2027.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function eqCollectForm(){
    const nombre = (document.getElementById('eq-nombre')?.value || '').trim();
    const profesion = (document.getElementById('eq-profesion')?.value || '').trim();
    const celular = (document.getElementById('eq-cel')?.value || '').trim();
    const email = (document.getElementById('eq-email')?.value || '').trim();
    const tipo = eqTypeSel ? eqTypeSel.value : '';
    if(nombre.length < 3){ alert('Escribe el nombre completo del integrante.'); return null; }
    if(!profesion){ alert('Escribe la profesión del integrante.'); return null; }
    if(!tipo){ alert('Selecciona el tipo de colaborador.'); return null; }
    let coordinacion = '';
    let coordinacionDetalle = '';
    if(tipo === 'Coordinador/a'){
      coordinacion = eqCoordSel ? eqCoordSel.value : '';
      if(!coordinacion){ alert('Selecciona el rol de coordinación.'); return null; }
      if(coordinacion === 'Otro'){
        coordinacionDetalle = (eqCoordOtro?.value || '').trim();
        if(coordinacionDetalle.length < 3){ alert('Describe el rol de coordinación.'); return null; }
      }
    }
    const celDigits = celular.replace(/[^\d]/g, '');
    if(celDigits.length < 7){ alert('Escribe un número de celular válido.'); return null; }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ alert('Escribe un correo electrónico válido.'); return null; }
    const detalle = tipo === 'Otro' ? (eqTypeOtro?.value || '').trim() : '';
    const prev = eqEditingId ? equipo.find(x => x.id === eqEditingId) : null;
    const entry = {
      id: prev ? prev.id : 'eq-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      nombre,
      profesion,
      celular,
      email,
      tipo,
      tipoDetalle: detalle,
      coordinacion,
      coordinacionDetalle,
      fecha: prev ? prev.fecha : new Date().toISOString(),
      actualizado: new Date().toISOString()
    };
    return { prev, entry };
  }

  function eqPersist(data){
    const backup = equipo.slice();
    if(data.prev) equipo = equipo.map(x => x.id === data.prev.id ? data.entry : x);
    else equipo.push(data.entry);
    if(!writeEq()){
      equipo = backup;
      alert('No se pudo guardar en este navegador. Revisa la configuración de almacenamiento.');
      return false;
    }
    return true;
  }

  function eqCampaignWa(){
    try {
      const cfg = JSON.parse(localStorage.getItem('kv_difusion_v1') || '{}') || {};
      let n = String(cfg.whatsapp || (D.difusion && D.difusion.whatsapp) || '').replace(/\D/g, '');
      if(n.length === 10 && n.charAt(0) === '3') n = '57' + n;
      return (n.length >= 10 && n.length <= 15) ? n : '';
    } catch(e){ return ''; }
  }

  function eqWhatsAppUrl(entry){
    const lines = [
      '*Registro de equipo — Violeta Mendoza Sarabia 2027*',
      '',
      'Nombre completo: ' + entry.nombre,
      'Profesión: ' + entry.profesion,
      'Tipo de colaborador: ' + entry.tipo
    ];
    if(entry.tipo === 'Coordinador/a' && entry.coordinacion){
      lines.push('Rol de coordinación: ' + entry.coordinacion);
      if(entry.coordinacion === 'Otro' && entry.coordinacionDetalle) lines.push('Detalle de coordinación: ' + entry.coordinacionDetalle);
    }
    if(entry.tipo === 'Otro' && entry.tipoDetalle) lines.push('Rol: ' + entry.tipoDetalle);
    lines.push('Celular: ' + entry.celular, 'Correo: ' + entry.email);
    const texto = lines.join('\n');
    const num = eqCampaignWa();
    return 'https://wa.me/' + (num ? num : '') + '?text=' + encodeURIComponent(texto);
  }

  function eqOpenWhatsApp(entry){
    const a = document.createElement('a');
    a.href = eqWhatsAppUrl(entry);
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function eqPublicFormUrl(){
    try {
      const u = new URL('registro-equipo.html', location.href);
      const num = eqCampaignWa();
      if(num) u.searchParams.set('wa', num);
      u.searchParams.set('ref', 'equipo');
      return u.toString();
    } catch(e){ return 'registro-equipo.html'; }
  }

  function setEqShareStatus(type, text, linkUrl){
    const box = document.getElementById('eq-share-status');
    if(!box) return;
    box.innerHTML = '';
    if(!text) return;
    const item = document.createElement('div');
    item.className = 'difusion-status-item ' + type;
    item.textContent = text + ' ';
    if(linkUrl){
      const a = document.createElement('a');
      a.href = linkUrl;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'Abrir formulario';
      item.appendChild(a);
    }
    box.appendChild(item);
  }

  function eqShareForm(){
    const url = eqPublicFormUrl();
    const msg = 'Te invito a sumarte al equipo de campaña de Violeta Mendoza Sarabia al Concejo de Bogotá 2027. Registra tus datos en este formulario: ' + url;
    const waUrl = 'https://wa.me/?text=' + encodeURIComponent(msg);
    try {
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(url).catch(() => {});
      }
    } catch(e){}
    const a = document.createElement('a');
    a.href = waUrl;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    if(eqCampaignWa()){
      setEqShareStatus('ok', 'Se abrió WhatsApp con la invitación. El formulario enviará los datos al WhatsApp de la campaña. El enlace también quedó copiado.', url);
    } else {
      setEqShareStatus('warn', 'Se abrió WhatsApp con la invitación, pero aún no has configurado el WhatsApp de la campaña en Difusión. Quien se registre tendrá que elegir el contacto al enviar. El enlace también quedó copiado.', url);
    }
  }

  function setEqImpStatus(type, text){
    const box = document.getElementById('eq-import-status');
    if(!box) return;
    box.innerHTML = '';
    if(!text) return;
    const item = document.createElement('div');
    item.className = 'difusion-status-item ' + type;
    item.textContent = text;
    box.appendChild(item);
  }

  function parseEqWa(text){
    const fields = {};
    const known = ['nombre completo','nombre','profesion','tipo de colaborador','tipo','rol','detalle','cargo','rol de coordinacion','coordinacion','detalle de coordinacion','detalle coordinacion','celular','telefono','whatsapp','correo','email','correo electronico','consentimiento','autorizacion'];
    String(text || '').split(/\r?\n/).forEach(line => {
      const limpia = line.replace(/^[\s>*•\-]+/, '');
      const m = limpia.match(/^([^:]+?)\s*:\s*(.*)$/);
      if(!m) return;
      const key = normKey(m[1]).replace(/[*_`]/g, '').trim();
      const val = cleanImportedValue(m[2]);
      if(val && known.includes(key)) fields[key] = val;
    });

    const nombre = fields['nombre completo'] || fields.nombre || '';
    const profesion = fields.profesion || '';
    let tipoRaw = fields['tipo de colaborador'] || fields.tipo || '';
    let detalle = fields.rol || fields.detalle || fields.cargo || '';
    let coordRaw = fields['rol de coordinacion'] || fields.coordinacion || '';
    let coordDetalle = fields['detalle de coordinacion'] || fields['detalle coordinacion'] || '';
    if(tipoRaw.includes('·')){
      const partes = tipoRaw.split('·');
      tipoRaw = partes[0].trim();
      if(!detalle) detalle = partes.slice(1).join('·').trim();
    }
    const mCoord = tipoRaw.match(/^coordinador\/a\s+de\s+(.+)$/i);
    if(mCoord){
      if(!coordRaw) coordRaw = mCoord[1].trim();
      tipoRaw = 'Coordinador/a';
    }
    if(normKey(tipoRaw) === 'estratega') tipoRaw = 'Estratega político';
    let tipo = EQ_TYPES.find(t => normKey(t) === normKey(tipoRaw)) || '';
    if(!tipo && tipoRaw){ tipo = 'Otro'; if(!detalle) detalle = tipoRaw; }

    let coordinacion = '';
    let coordinacionDetalle = '';
    if(tipo === 'Coordinador/a' && coordRaw){
      if(coordRaw.includes('·')){
        const partes = coordRaw.split('·');
        coordRaw = partes[0].trim();
        if(!coordDetalle) coordDetalle = partes.slice(1).join('·').trim();
      }
      if(normKey(coordRaw) === 'otro'){
        coordinacion = 'Otro';
        coordinacionDetalle = coordDetalle || detalle || '';
      } else {
        const encontrada = EQ_COORD.find(r => normKey(r) === normKey(coordRaw)) || '';
        if(encontrada){
          coordinacion = encontrada;
        } else {
          coordinacion = 'Otro';
          coordinacionDetalle = coordDetalle || coordRaw;
        }
      }
    }

    return {
      fields, nombre, profesion, tipo,
      tipoDetalle: tipo === 'Otro' ? detalle : '',
      coordinacion, coordinacionDetalle,
      celular: fields.celular || fields.telefono || fields.whatsapp || '',
      email: fields.correo || fields.email || fields['correo electronico'] || '',
      consentimiento: fields.consentimiento || fields.autorizacion || ''
    };
  }

  function importEqRecord(){
    const textarea = document.getElementById('eq-import-text');
    if(!textarea) return;
    const raw = textarea.value.trim();
    if(!raw){ setEqImpStatus('warn', 'Pega primero el mensaje que llegó por WhatsApp.'); return; }

    const p = parseEqWa(raw);
    if(p.nombre.length < 3){
      setEqImpStatus('warn', 'No encontré el nombre. El mensaje debe tener la línea "Nombre completo: ...".');
      return;
    }
    if(!p.profesion){
      setEqImpStatus('warn', 'No encontré la profesión. El mensaje debe tener la línea "Profesión: ...".');
      return;
    }
    if(!p.tipo){
      setEqImpStatus('warn', 'No pude identificar el tipo de colaborador. Debe aparecer como "Tipo de colaborador: Voluntario/a".');
      return;
    }
    const celDigits = p.celular.replace(/\D/g, '');
    if(celDigits.length < 7){
      setEqImpStatus('warn', 'No encontré un celular válido. Debe aparecer como "Celular: 300 000 0000".');
      return;
    }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)){
      setEqImpStatus('warn', 'No encontré un correo válido. Debe aparecer como "Correo: correo@ejemplo.com".');
      return;
    }
    if(p.consentimiento && !/^(si|sí|x|autoriza|acepta|true|1)/.test(normKey(p.consentimiento))){
      setEqImpStatus('warn', 'El mensaje no confirma la autorización de tratamiento de datos. No se importó.');
      return;
    }

    const emailKey = normKey(p.email);
    const telKey = p.celular.replace(/\D/g, '');
    let prev = equipo.find(x => normKey(x.email) === emailKey) || null;
    if(!prev) prev = equipo.find(x => String(x.celular || '').replace(/\D/g, '') === telKey) || null;
    if(!prev){
      prev = equipo.find(x =>
        normKey(x.nombre) === normKey(p.nombre) &&
        normKey(x.profesion) === normKey(p.profesion)
      ) || null;
    }

    const entry = {
      id: prev ? prev.id : 'eq-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      nombre: p.nombre,
      profesion: p.profesion,
      celular: p.celular,
      email: p.email,
      tipo: p.tipo,
      tipoDetalle: p.tipoDetalle,
      coordinacion: p.coordinacion || '',
      coordinacionDetalle: p.coordinacionDetalle || '',
      fecha: prev ? prev.fecha : new Date().toISOString(),
      actualizado: new Date().toISOString()
    };

    const backup = equipo.slice();
    if(prev) equipo = equipo.map(x => x.id === prev.id ? entry : x);
    else equipo.push(entry);

    if(!writeEq()){
      equipo = backup;
      setEqImpStatus('warn', 'No se pudo guardar en este navegador. Revisa la configuración de almacenamiento.');
      return;
    }

    refreshEq();
    setEqImpStatus('ok', `${prev ? 'Integrante actualizado' : 'Integrante importado'}: ${entry.nombre} · ${eqTypeText(entry)}.`);
    textarea.value = '';
    textarea.focus();
  }

  if(eqForm){
    eqForm.addEventListener('submit', e => {
      e.preventDefault();
      const data = eqCollectForm();
      if(!data) return;
      if(!eqPersist(data)) return;
      resetEqForm();
      refreshEq();
    });
    if(eqCancel) eqCancel.addEventListener('click', resetEqForm);
  }

  const eqShareBtn = document.getElementById('eq-share');
  if(eqShareBtn) eqShareBtn.addEventListener('click', eqShareForm);

  const eqImportBtn = document.getElementById('eq-import-btn');
  if(eqImportBtn) eqImportBtn.addEventListener('click', importEqRecord);
  const eqImportClear = document.getElementById('eq-import-clear');
  if(eqImportClear) eqImportClear.addEventListener('click', () => {
    const textarea = document.getElementById('eq-import-text');
    if(textarea) textarea.value = '';
    const box = document.getElementById('eq-import-status');
    if(box) box.innerHTML = '';
    if(textarea) textarea.focus();
  });

  const eqSearch = document.getElementById('eq-search');
  if(eqSearch) eqSearch.addEventListener('input', renderEqList);
  if(eqFilterType) eqFilterType.addEventListener('change', renderEqList);

  if(eqList){
    eqList.addEventListener('click', e => {
      const waBtn = e.target.closest('button[data-eq-wa]');
      if(waBtn){
        const item = equipo.find(x => x.id === waBtn.dataset.eqWa);
        if(item) eqOpenWhatsApp(item);
        return;
      }
      const editBtn = e.target.closest('button[data-eq-edit]');
      if(editBtn){ startEqEdit(editBtn.dataset.eqEdit); return; }
      const delBtn = e.target.closest('button[data-eq-del]');
      if(delBtn){
        const item = equipo.find(x => x.id === delBtn.dataset.eqDel);
        if(!item) return;
        if(confirm(`¿Eliminar a "${item.nombre}" del equipo?`)){
          equipo = equipo.filter(x => x.id !== item.id);
          if(writeEq()){
            if(eqEditingId === item.id) resetEqForm();
            refreshEq();
          }
        }
      }
    });
  }

  const eqClear = document.getElementById('eq-clear');
  if(eqClear){
    eqClear.addEventListener('click', () => {
      if(!equipo.length){ alert('No hay integrantes para borrar.'); return; }
      if(confirm(`¿Borrar los ${equipo.length} integrantes registrados? Esta acción no se puede deshacer.`)){
        equipo = [];
        if(writeEq()){ resetEqForm(); refreshEq(); }
      }
    });
  }

  const eqExport = document.getElementById('eq-export');
  if(eqExport) eqExport.addEventListener('click', exportEqCsv);

  window.addEventListener('storage', e => {
    if(!e.key || e.key === EQ_KEY){
      equipo = readEq();
      refreshEq();
    }
  });

  renderEqKpis();
  renderEqList();
  renderEqOrgChart();
  renderEqStructure();

  if(monthSlider){
    monthSlider.min = 0; monthSlider.max = 11; monthSlider.value = 0;
    monthSlider.addEventListener('input', e => {
      currentMonth = +e.target.value;
      if(monthName) monthName.textContent = MONTHS_FULL[currentMonth] + ' 2027';
      renderMap();
      if(selectedInfo && selectedInfo.dataset.id) showLocality(selectedInfo.dataset.id);
    });
  }
  if(metricSel){
    metricSel.addEventListener('change', e => {
      metric = e.target.value;
      renderMap();
    });
  }
  if(monthName) monthName.textContent = MONTHS_FULL[0] + ' 2027';
  renderMap();

  // ---------- Inicio section content ----------
  const inicio = document.getElementById('inicio-content');
  if(inicio){
    inicio.innerHTML = `
      <div class="card">
        <h3>Bienvenidos</h3>
        <p>Plataforma de seguimiento para las elecciones del Concejo de Bogotá 2027 en apoyo a la aspiración de <strong>${D.candidata.nombre}</strong>.</p>
        <p class="meta">${D.candidata.slogan}</p>
      </div>
      <div class="card rep-cta" style="margin-top:16px">
        <div class="rep-cta-copy">
          <span class="rep-cta-kicker">Informe ejecutivo</span>
          <h3>Crecimiento de simpatizantes y equipo</h3>
          <p class="meta">Genera un informe profesional con el logo de la campaña, indicadores de crecimiento, distribución territorial y composición del equipo. Listo para imprimir o guardar en PDF.</p>
        </div>
        <div class="rep-cta-actions">
          <a class="ia-btn primary" href="informe.html" target="_blank" rel="noopener">Abrir informe ejecutivo</a>
        </div>
      </div>
      <div class="grid grid-3" style="margin-top:16px">
        <div class="card"><h3>Calendario</h3><p>Hitos electorales 2026-2027.</p></div>
        <div class="card"><h3>Calendario de Agenda</h3><p>Propuestas programadas por día y por mes, con festivos en rojo.</p></div>
        <div class="card"><h3>Construcción de agenda</h3><p>Banco de propuestas, priorización y balance por eje.</p></div>
        <div class="card"><h3>Partidos</h3><p>Estadísticas y curules.</p></div>
        <div class="card"><h3>Concejales</h3><p>Fichas técnicas de los actuales.</p></div>
        <div class="card"><h3>Mapa</h3><p>Ejercicio mes a mes por localidad.</p></div>
        <div class="card"><h3>Firmas y Umbral</h3><p>Ruta por grupo significativo de ciudadanos, cálculo de firmas y análisis del umbral.</p></div>
        <div class="card"><h3>Centro de Difusión</h3><p>Enlace público del formulario, compartir por WhatsApp y redes, e importar registros.</p></div>
      </div>
    `;
  }
})();

// ============================================================
// EDILES - Mapa por localidad, barrios, líderes y potencial
// ============================================================
(function(){
  const D = window.APP_DATA;
  const MAP = window.BOGOTA_MAP || { paths:{}, labels:{}, viewBox:'0 0 2400 1000' };
  const section = document.getElementById('ediles');
  if(!D || !section) return;

  const BARRIOS_KEY = 'kv_ediles_barrios_v1';
  const LIDERES_KEY = 'kv_ediles_lideres_v1';
  const ESTADOS_BARRIO = ['Sin actividad','En exploración','Activo','Con líder','Prioritario'];
  const ESTADOS_LIDER = ['Activo','En conversación','Comprometido','Inactivo'];

  const $ = id => document.getElementById(id);
  const mapEl = $('ediles-map');
  const locSel = $('ediles-localidad');
  const barriosList = $('ediles-barrios-list');
  const lideresList = $('ediles-lideres-list');
  const barriosResumen = $('ediles-barrios-resumen');
  const lideresResumen = $('ediles-lideres-resumen');
  const selectedEl = $('ediles-selected');
  const kpisEl = $('ediles-kpis');
  const barriosCount = $('ediles-barrios-count');
  const lideresCount = $('ediles-lideres-count');

  let selectedLoc = (D.localidades[0] && D.localidades[0].id) || 'usaquen';
  let editingBarrioId = null;
  let editingLiderId = null;

  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function uid(prefix){ return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2,7); }
  function norm(v){ return String(v || '').trim().toLowerCase(); }
  function locName(id){ const l = D.localidades.find(x=>x.id===id); return l ? l.nombre : id || ''; }
  function locById(id){ return D.localidades.find(x=>x.id===id) || null; }
  function readArr(key){
    try { const a = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(a) ? a : []; } catch(e){ return []; }
  }
  function writeArr(key, arr){
    try { localStorage.setItem(key, JSON.stringify(arr)); return true; } catch(e){ return false; }
  }
  function readBarrios(){ return readArr(BARRIOS_KEY); }
  function readLideres(){ return readArr(LIDERES_KEY); }
  function writeBarrios(a){ return writeArr(BARRIOS_KEY,a); }
  function writeLideres(a){ return writeArr(LIDERES_KEY,a); }

  window.edilesLeaderById = function(id){ return readLideres().find(l=>l.id===id) || null; };
  // also expose reader for simpatizantes select
  window.readEdilesLideres = readLideres;

  function simpatizantes(){
    try { const a = JSON.parse(localStorage.getItem('kv_simpatizantes_v1') || '[]'); return Array.isArray(a) ? a : []; } catch(e){ return []; }
  }
  function locConteoId(s){
    if(window.PUESTOS_BOGOTA && window.PUESTOS_BOGOTA.localidadConteo) return window.PUESTOS_BOGOTA.localidadConteo(s);
    return (s && s.localidad) || '';
  }
  function refsByLeader(){
    const map = Object.create(null);
    simpatizantes().forEach(s => {
      const id = s && s.liderId;
      if(!id) return;
      if(!map[id]) map[id] = { total:0, porLocalidad:Object.create(null) };
      map[id].total += 1;
      const loc = locConteoId(s) || s.localidad || 'sin-localidad';
      map[id].porLocalidad[loc] = (map[id].porLocalidad[loc] || 0) + 1;
    });
    return map;
  }

  function ensureLocOptions(){
    const opts = D.localidades.map(l => `<option value="${esc(l.id)}">${l.numero}. ${esc(l.nombre)}</option>`).join('');
    [locSel, $('ediles-barrio-localidad'), $('ediles-lider-localidad')].forEach(sel => {
      if(!sel) return;
      const prev = sel.value;
      sel.innerHTML = (sel === locSel ? '' : '<option value="">Selecciona una localidad</option>') + opts;
      if(prev && D.localidades.some(l=>l.id===prev)) sel.value = prev;
    });
    if(locSel && !locSel.value) locSel.value = selectedLoc;
  }

  function setSelectedLoc(id, opts){
    if(!locById(id)) return;
    selectedLoc = id;
    if(locSel) locSel.value = id;
    const bLoc = $('ediles-barrio-localidad');
    const lLoc = $('ediles-lider-localidad');
    if(bLoc && !editingBarrioId) bLoc.value = id;
    if(lLoc && !editingLiderId) lLoc.value = id;
    renderAll();
    if(opts && opts.scroll){
      const card = $('ediles-barrios-card');
      if(card) card.scrollIntoView({behavior:'smooth', block:'start'});
    }
  }

  function colorFor(val, min, max){
    const t = max > min ? (val-min)/(max-min) : (max > 0 ? 0.5 : 0);
    let r,g,b;
    if(t < 0.5){ const k=t/0.5; r=30+(124-30)*k; g=41+(58-41)*k; b=59+(237-59)*k; }
    else { const k=(t-0.5)/0.5; r=124+(245-124)*k; g=58+(158-58)*k; b=237+(11-237)*k; }
    return `rgb(${r|0},${g|0},${b|0})`;
  }

  function renderMap(){
    if(!mapEl) return;
    const barrios = readBarrios();
    const counts = Object.create(null);
    D.localidades.forEach(l => counts[l.id] = 0);
    barrios.forEach(b => { if(counts[b.localidad] != null) counts[b.localidad]++; });
    const values = D.localidades.map(l => counts[l.id] || 0);
    const minVal = 0;
    const maxVal = Math.max(1, ...values);
    const minLabel = $('ediles-legend-min');
    const maxLabel = $('ediles-legend-max');
    if(minLabel) minLabel.textContent = '0 barrios';
    if(maxLabel) maxLabel.textContent = maxVal + (maxVal === 1 ? ' barrio' : ' barrios');

    let svg = `<svg viewBox="${MAP.viewBox || '0 0 2400 1000'}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mapa de localidades para ediles">`;
    svg += `<rect x="0" y="0" width="2400" height="1000" fill="rgba(15,23,42,0.35)" rx="14"/>`;
    Object.keys(MAP.paths || {}).forEach(id => {
      const loc = D.localidades.find(l=>l.id===id);
      if(!loc) return;
      const n = counts[id] || 0;
      const col = colorFor(n, minVal, maxVal);
      const active = id === selectedLoc ? ' ediles-path-active' : '';
      svg += `<path class="localidad-path${active}" d="${MAP.paths[id]}" fill="${col}" data-id="${id}" stroke="${id===selectedLoc ? '#fbbf24' : '#0f172a'}" stroke-width="${id===selectedLoc ? 7 : 3}"><title>${loc.numero}. ${loc.nombre}: ${n} barrio${n===1?'':'s'} registrado${n===1?'':'s'}</title></path>`;
    });
    Object.keys(MAP.paths || {}).forEach(id => {
      const loc = D.localidades.find(l=>l.id===id);
      const pos = (MAP.labels && MAP.labels[id]);
      if(!loc || !pos) return;
      const [x,y] = pos;
      const n = counts[id] || 0;
      svg += `<text class="localidad-label" x="${x}" y="${y-6}" style="font-size:24px">${loc.numero}. ${esc(loc.nombre)}</text>`;
      svg += `<text class="localidad-label" x="${x}" y="${y+22}" style="font-size:18px;font-weight:600;fill:#fde68a">${n} barrio${n===1?'':'s'}</text>`;
    });
    const sum = D.localidades.find(l=>l.id==='sumapaz');
    const sv = sum ? (counts.sumapaz||0) : 0;
    svg += `<rect x="1765" y="705" width="560" height="250" rx="10" fill="${colorFor(sv,minVal,maxVal)}" stroke="${selectedLoc==='sumapaz'?'#fbbf24':'#64748b'}" stroke-width="${selectedLoc==='sumapaz'?6:3}" class="localidad-path${selectedLoc==='sumapaz'?' ediles-path-active':''}" data-id="sumapaz"><title>Sumapaz: ${sv} barrio${sv===1?'':'s'} registrado${sv===1?'':'s'}</title></rect>`;
    svg += `<text class="localidad-label" x="2045" y="825" style="font-size:30px">20. Sumapaz</text>`;
    svg += `<text class="localidad-label" x="2045" y="862" style="font-size:20px;font-weight:600;fill:#fde68a">${sv} barrio${sv===1?'':'s'}</text>`;
    svg += `<text x="2045" y="940" text-anchor="middle" fill="#94a3b8" font-size="18">(zona rural)</text>`;
    svg += `</svg>`;
    mapEl.innerHTML = svg;

    mapEl.querySelectorAll('[data-id]').forEach(el => {
      el.addEventListener('click', () => setSelectedLoc(el.dataset.id));
    });
  }

  function renderKpis(){
    if(!kpisEl) return;
    const barrios = readBarrios();
    const lideres = readLideres();
    const refs = refsByLeader();
    const locsConBarrios = new Set(barrios.map(b=>b.localidad)).size;
    const locsConLider = new Set(lideres.map(l=>l.localidad)).size;
    const totalRefs = Object.values(refs).reduce((a,r)=>a+r.total,0);
    const activos = barrios.filter(b => b.estado && b.estado !== 'Sin actividad').length;
    kpisEl.innerHTML = `
      <div class="kpi-box"><div class="n">${barrios.length}</div><div class="l">Barrios registrados</div></div>
      <div class="kpi-box"><div class="n">${locsConBarrios}</div><div class="l">Localidades con barrios</div></div>
      <div class="kpi-box"><div class="n">${activos}</div><div class="l">Barrios con actividad</div></div>
      <div class="kpi-box"><div class="n">${lideres.length}</div><div class="l">Líderes registrados</div></div>
      <div class="kpi-box"><div class="n">${totalRefs}</div><div class="l">Simpatizantes referenciados</div></div>
      <div class="kpi-box"><div class="n">${locsConLider}</div><div class="l">Localidades con líder</div></div>`;
  }

  function renderSelected(){
    if(!selectedEl) return;
    const loc = locById(selectedLoc);
    if(!loc){ selectedEl.innerHTML = '<h4>Selecciona una localidad</h4>'; return; }
    const barrios = readBarrios().filter(b=>b.localidad===selectedLoc);
    const lideres = readLideres().filter(l=>l.localidad===selectedLoc);
    const refs = refsByLeader();
    const potencial = lideres.reduce((a,l)=>a + ((refs[l.id]||{}).total || 0), 0);
    const activos = barrios.filter(b=>b.estado && b.estado !== 'Sin actividad').length;
    selectedEl.innerHTML = `
      <h4>${loc.numero}. ${esc(loc.nombre)}</h4>
      <div class="info-row"><span class="k">Barrios registrados</span><span class="v">${barrios.length}</span></div>
      <div class="info-row"><span class="k">Barrios con actividad</span><span class="v">${activos}</span></div>
      <div class="info-row"><span class="k">Líderes</span><span class="v">${lideres.length}</span></div>
      <div class="info-row"><span class="k">Potencial referenciado</span><span class="v">${potencial}</span></div>
      <div class="info-row"><span class="k">Censo electoral</span><span class="v">${Number(loc.censo||0).toLocaleString('es-CO')}</span></div>
      <p class="meta" style="margin-top:10px">El potencial se calcula con simpatizantes cuyo campo “Líder referente” corresponde a líderes de esta localidad.</p>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="ia-btn" id="ediles-focus-barrio">Agregar barrio</button>
        <button type="button" class="ia-btn primary" id="ediles-focus-lider">Agregar líder</button>
      </div>`;
    const fb=$('ediles-focus-barrio'); if(fb) fb.addEventListener('click', ()=>{ $('ediles-barrio-nombre')?.focus(); });
    const fl=$('ediles-focus-lider'); if(fl) fl.addEventListener('click', ()=>{ $('ediles-lider-nombre')?.focus(); });
  }

  function renderBarriosResumen(){
    if(!barriosResumen) return;
    const barrios = readBarrios().filter(b=>b.localidad===selectedLoc).sort((a,b)=>String(a.nombre||'').localeCompare(String(b.nombre||''),'es'));
    if(!barrios.length){ barriosResumen.innerHTML = '<p class="meta">No hay barrios registrados para esta localidad.</p>'; return; }
    barriosResumen.innerHTML = barrios.slice(0,12).map(b => `
      <div class="ediles-mini-item">
        <div class="ediles-mini-top"><strong>${esc(b.nombre)}</strong><span class="ediles-pill ${esc((b.estado||'').replace(/\s+/g,'-').toLowerCase())}">${esc(b.estado||'Sin actividad')}</span></div>
        <div class="meta">${esc(b.actividad || 'Sin actividad registrada.')}</div>
      </div>`).join('') + (barrios.length>12 ? `<p class="meta">+ ${barrios.length-12} barrios más.</p>` : '');
  }

  function renderLideresResumen(){
    if(!lideresResumen) return;
    const refs = refsByLeader();
    const lideres = readLideres().filter(l=>l.localidad===selectedLoc)
      .map(l => ({...l, potencial:(refs[l.id]||{}).total||0}))
      .sort((a,b)=>b.potencial-a.potencial || String(a.nombre||'').localeCompare(String(b.nombre||''),'es'));
    if(!lideres.length){ lideresResumen.innerHTML = '<p class="meta">No hay líderes registrados para esta localidad.</p>'; return; }
    lideresResumen.innerHTML = lideres.slice(0,8).map(l => `
      <div class="ediles-mini-item">
        <div class="ediles-mini-top"><strong>${esc(l.nombre)}</strong><span class="ediles-pill potencial">${l.potencial} ref.</span></div>
        <div class="meta">${esc(l.rol || 'Líder')}${l.barrio ? ' · ' + esc(l.barrio) : ''}</div>
      </div>`).join('');
  }

  function renderBarriosList(){
    if(!barriosList) return;
    const rows = readBarrios().filter(b=>b.localidad===selectedLoc).sort((a,b)=>String(a.nombre||'').localeCompare(String(b.nombre||''),'es'));
    if(barriosCount) barriosCount.textContent = String(rows.length);
    if(!rows.length){ barriosList.innerHTML = '<p class="sup-empty">No hay barrios registrados en esta localidad. Usa el formulario para agregar el primero.</p>'; return; }
    barriosList.innerHTML = `<div class="sup-table-wrap"><table class="sup-table"><thead><tr><th>Barrio</th><th>Estado</th><th>Actividad</th><th></th></tr></thead><tbody>
      ${rows.map(b=>`<tr>
        <td><div class="sup-name">${esc(b.nombre)}</div>${b.notas?`<div class="sup-sub">${esc(b.notas)}</div>`:''}</td>
        <td><span class="ediles-pill ${esc((b.estado||'').replace(/\s+/g,'-').toLowerCase())}">${esc(b.estado||'Sin actividad')}</span></td>
        <td>${esc(b.actividad || '—')}</td>
        <td><div class="sup-actions"><button type="button" class="ia-btn" data-edit-barrio="${esc(b.id)}">Editar</button><button type="button" class="ia-btn danger" data-del-barrio="${esc(b.id)}">Eliminar</button></div></td>
      </tr>`).join('')}
    </tbody></table></div>`;
  }

  function renderLideresList(){
    if(!lideresList) return;
    const refs = refsByLeader();
    const rows = readLideres().filter(l=>l.localidad===selectedLoc)
      .map(l=>({ ...l, potencial:(refs[l.id]||{}).total||0 }))
      .sort((a,b)=>b.potencial-a.potencial || String(a.nombre||'').localeCompare(String(b.nombre||''),'es'));
    if(lideresCount) lideresCount.textContent = String(rows.length);
    if(!rows.length){ lideresList.innerHTML = '<p class="sup-empty">No hay líderes registrados en esta localidad. Crea una hoja de vida para empezar.</p>'; return; }
    lideresList.innerHTML = rows.map(l => `
      <article class="ediles-leader-card">
        <div class="ediles-leader-head">
          <div>
            <h4>${esc(l.nombre)}</h4>
            <p class="meta">${esc(l.rol || 'Líder')}${l.barrio ? ' · ' + esc(l.barrio) : ''} · ${esc(l.estado || 'Activo')}</p>
          </div>
          <div class="ediles-potential">
            <div class="n">${l.potencial}</div>
            <div class="l">simpatizantes referenciados</div>
          </div>
        </div>
        <div class="ediles-leader-grid">
          <div><span class="k">Contacto</span><div>${esc([l.telefono,l.email].filter(Boolean).join(' · ') || 'Sin contacto')}</div></div>
          <div><span class="k">Documento</span><div>${esc(l.documento || 'No registrado')}</div></div>
        </div>
        ${l.perfil ? `<div class="ediles-leader-block"><span class="k">Perfil / hoja de vida</span><p>${esc(l.perfil)}</p></div>` : ''}
        ${l.compromiso ? `<div class="ediles-leader-block"><span class="k">Compromiso / apoyo</span><p>${esc(l.compromiso)}</p></div>` : ''}
        <div class="sup-actions" style="margin-top:10px">
          <button type="button" class="ia-btn" data-edit-lider="${esc(l.id)}">Editar</button>
          <button type="button" class="ia-btn danger" data-del-lider="${esc(l.id)}">Eliminar</button>
        </div>
      </article>`).join('');
  }

  function renderAll(){
    renderKpis();
    renderMap();
    renderSelected();
    renderBarriosResumen();
    renderLideresResumen();
    renderBarriosList();
    renderLideresList();
    if(window.__refreshSupLeaderOptions) window.__refreshSupLeaderOptions();
  }
  window.__renderEdiles = renderAll;
  window.__refreshEdiles = renderAll;

  function resetBarrioForm(){
    editingBarrioId = null;
    $('ediles-barrio-id').value = '';
    $('ediles-barrio-nombre').value = '';
    $('ediles-barrio-estado').value = 'Sin actividad';
    $('ediles-barrio-actividad').value = '';
    $('ediles-barrio-notas').value = '';
    $('ediles-barrio-localidad').value = selectedLoc;
    $('ediles-barrio-submit').textContent = 'Guardar barrio';
    $('ediles-barrio-cancel').hidden = true;
  }
  function resetLiderForm(){
    editingLiderId = null;
    $('ediles-lider-id').value = '';
    ['ediles-lider-nombre','ediles-lider-barrio','ediles-lider-rol','ediles-lider-documento','ediles-lider-telefono','ediles-lider-email','ediles-lider-perfil','ediles-lider-compromiso'].forEach(id=>{ const el=$(id); if(el) el.value=''; });
    $('ediles-lider-estado').value = 'Activo';
    $('ediles-lider-localidad').value = selectedLoc;
    $('ediles-lider-submit').textContent = 'Guardar líder';
    $('ediles-lider-cancel').hidden = true;
  }

  ensureLocOptions();
  if(locSel) locSel.addEventListener('change', () => setSelectedLoc(locSel.value));

  const barrioForm = $('ediles-barrio-form');
  if(barrioForm) barrioForm.addEventListener('submit', e => {
    e.preventDefault();
    const nombre = ($('ediles-barrio-nombre').value || '').trim();
    const localidad = $('ediles-barrio-localidad').value;
    if(!nombre || !localidad) return;
    const barrios = readBarrios();
    const dup = barrios.find(b => b.id !== editingBarrioId && b.localidad === localidad && norm(b.nombre) === norm(nombre));
    if(dup){ alert('Ese barrio ya está registrado en esta localidad.'); return; }
    const prev = editingBarrioId ? barrios.find(b=>b.id===editingBarrioId) : null;
    const entry = {
      id: prev ? prev.id : uid('barrio'),
      localidad,
      nombre,
      estado: $('ediles-barrio-estado').value || 'Sin actividad',
      actividad: ($('ediles-barrio-actividad').value || '').trim(),
      notas: ($('ediles-barrio-notas').value || '').trim(),
      fecha: prev ? prev.fecha : new Date().toISOString(),
      actualizado: new Date().toISOString()
    };
    const next = prev ? barrios.map(b=>b.id===prev.id?entry:b) : barrios.concat([entry]);
    if(!writeBarrios(next)){ alert('No se pudo guardar el barrio.'); return; }
    selectedLoc = localidad;
    resetBarrioForm();
    renderAll();
  });
  $('ediles-barrio-cancel')?.addEventListener('click', resetBarrioForm);

  const liderForm = $('ediles-lider-form');
  if(liderForm) liderForm.addEventListener('submit', e => {
    e.preventDefault();
    const nombre = ($('ediles-lider-nombre').value || '').trim();
    const localidad = $('ediles-lider-localidad').value;
    if(!nombre || !localidad) return;
    const lideres = readLideres();
    const prev = editingLiderId ? lideres.find(l=>l.id===editingLiderId) : null;
    const entry = {
      id: prev ? prev.id : uid('lider'),
      nombre,
      localidad,
      barrio: ($('ediles-lider-barrio').value || '').trim(),
      rol: ($('ediles-lider-rol').value || '').trim(),
      documento: ($('ediles-lider-documento').value || '').trim(),
      telefono: ($('ediles-lider-telefono').value || '').trim(),
      email: ($('ediles-lider-email').value || '').trim(),
      estado: $('ediles-lider-estado').value || 'Activo',
      perfil: ($('ediles-lider-perfil').value || '').trim(),
      compromiso: ($('ediles-lider-compromiso').value || '').trim(),
      fecha: prev ? prev.fecha : new Date().toISOString(),
      actualizado: new Date().toISOString()
    };
    const next = prev ? lideres.map(l=>l.id===prev.id?entry:l) : lideres.concat([entry]);
    if(!writeLideres(next)){ alert('No se pudo guardar el líder.'); return; }
    selectedLoc = localidad;
    resetLiderForm();
    renderAll();
  });
  $('ediles-lider-cancel')?.addEventListener('click', resetLiderForm);

  barriosList?.addEventListener('click', e => {
    const edit = e.target.closest('[data-edit-barrio]');
    const del = e.target.closest('[data-del-barrio]');
    if(edit){
      const b = readBarrios().find(x=>x.id===edit.dataset.editBarrio); if(!b) return;
      editingBarrioId = b.id;
      $('ediles-barrio-id').value = b.id;
      $('ediles-barrio-localidad').value = b.localidad;
      $('ediles-barrio-nombre').value = b.nombre || '';
      $('ediles-barrio-estado').value = b.estado || 'Sin actividad';
      $('ediles-barrio-actividad').value = b.actividad || '';
      $('ediles-barrio-notas').value = b.notas || '';
      $('ediles-barrio-submit').textContent = 'Actualizar barrio';
      $('ediles-barrio-cancel').hidden = false;
      $('ediles-barrio-nombre').focus();
    }
    if(del){
      const b = readBarrios().find(x=>x.id===del.dataset.delBarrio); if(!b) return;
      if(!confirm(`¿Eliminar el barrio ${b.nombre}?`)) return;
      writeBarrios(readBarrios().filter(x=>x.id!==b.id));
      if(editingBarrioId===b.id) resetBarrioForm();
      renderAll();
    }
  });

  lideresList?.addEventListener('click', e => {
    const edit = e.target.closest('[data-edit-lider]');
    const del = e.target.closest('[data-del-lider]');
    if(edit){
      const l = readLideres().find(x=>x.id===edit.dataset.editLider); if(!l) return;
      editingLiderId = l.id;
      $('ediles-lider-id').value = l.id;
      $('ediles-lider-nombre').value = l.nombre || '';
      $('ediles-lider-localidad').value = l.localidad || selectedLoc;
      $('ediles-lider-barrio').value = l.barrio || '';
      $('ediles-lider-rol').value = l.rol || '';
      $('ediles-lider-documento').value = l.documento || '';
      $('ediles-lider-telefono').value = l.telefono || '';
      $('ediles-lider-email').value = l.email || '';
      $('ediles-lider-estado').value = l.estado || 'Activo';
      $('ediles-lider-perfil').value = l.perfil || '';
      $('ediles-lider-compromiso').value = l.compromiso || '';
      $('ediles-lider-submit').textContent = 'Actualizar líder';
      $('ediles-lider-cancel').hidden = false;
      $('ediles-lider-nombre').focus();
    }
    if(del){
      const l = readLideres().find(x=>x.id===del.dataset.delLider); if(!l) return;
      const refs = (refsByLeader()[l.id]||{}).total || 0;
      const msg = refs ? `Este líder tiene ${refs} simpatizante(s) referenciado(s). Se quitará la referencia en esos registros. ¿Eliminarlo?` : `¿Eliminar la hoja de vida de ${l.nombre}?`;
      if(!confirm(msg)) return;
      writeLideres(readLideres().filter(x=>x.id!==l.id));
      // clear references in simpatizantes
      if(editingLiderId===l.id) resetLiderForm();
      renderAll();
      if(window.clearSupLeaderRef) window.clearSupLeaderRef(l.id);
      else if(window.refreshSupFromOutside) window.refreshSupFromOutside();
    }
  });

  $('ediles-jump-barrio')?.addEventListener('click', () => $('ediles-barrio-nombre')?.focus());
  $('ediles-jump-lider')?.addEventListener('click', () => $('ediles-lider-nombre')?.focus());

  // Refresh when simpatizantes change from other actions
  window.addEventListener('storage', () => { if(section.classList.contains('active')) renderAll(); });
  renderAll();
})();

// ============================================================
// SEGUIMIENTO IA - Simulador local de escenarios electorales
// ============================================================
(function(){
  const D = window.APP_DATA;
  const IA = D && D.ia;
  const section = document.getElementById('ia');
  if(!IA || !section) return;

  // ---------- Utilidades ----------
  const $ = (id) => document.getElementById(id);
  const num = (n) => Number(n) || 0;
  const fmt = (n) => Math.round(num(n)).toLocaleString('es-CO');
  const fmt1 = (n) => num(n).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pct1 = (n) => fmt1(n) + '%';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const partyById = {};
  IA.parties.forEach(p => { partyById[p.id] = p; });

  // ---------- Estado ----------
  function baseShares(){
    const T = IA.meta.votosValidos2023;
    const o = {};
    IA.parties.forEach(p => { o[p.id] = (p.votos2023 / T) * 100; });
    return o;
  }

  function sharesFromPreset(preset){
    if(preset.usaBase2023 || !preset.shares) return baseShares();
    const o = {};
    IA.parties.forEach(p => {
      o[p.id] = preset.shares[p.id] != null ? preset.shares[p.id] : 0;
    });
    return o;
  }

  const first = IA.presets[0];
  const state = {
    presetId: first.id,
    censo: first.censo || IA.meta.censo2027Default,
    participacion: first.participacion || IA.meta.participacionDefault,
    validez: first.validez || IA.meta.validezDefault,
    fusion: !!first.fusion,
    opposition: first.opposition || 'none',
    customLabel: null,
    shares: sharesFromPreset(first)
  };

  let lastResult = null;
  let renderTimer = null;

  // ---------- Cálculo electoral ----------
  function validVotes(){
    return state.censo * (state.participacion / 100) * (state.validez / 100);
  }

  function validForPreset(preset){
    if(preset.censo && preset.participacion && preset.validez){
      return preset.censo * (preset.participacion / 100) * (preset.validez / 100);
    }
    return validVotes();
  }

  function normalize(shares){
    const total = Object.keys(shares).reduce((a, k) => a + num(shares[k]), 0);
    const o = {};
    Object.keys(shares).forEach(k => {
      o[k] = total > 0 ? (num(shares[k]) / total) * 100 : 0;
    });
    return o;
  }

  function displayedLists(norm, fusion){
    const arr = [];
    IA.parties.forEach(p => {
      if(p.excluir) return;
      if(fusion && p.id === 'sn') return;
      if(fusion && p.id === 'def'){
        arr.push({
          id: 'defsn',
          sigla: 'DEF+SN',
          short: 'D+S',
          nombre: 'Defensores de la Patria + Salvación Nacional',
          color: p.color,
          share: (norm.def || 0) + (norm.sn || 0),
          votos2023: 0,
          curules2023: 0,
          nuevo: true,
          fusion: true
        });
      } else {
        arr.push({
          id: p.id,
          sigla: p.sigla,
          short: p.sigla,
          nombre: p.nombre,
          color: p.color,
          share: norm[p.id] || 0,
          votos2023: p.votos2023,
          curules2023: p.curules2023,
          nuevo: p.tipo === 'nuevo',
          fusion: false
        });
      }
    });
    return arr;
  }

  // Cifra repartidora (D'Hondt) sobre 44 curules + curul de oposición opcional.
  function allocate(shares, fusion, opposition, seatsCifra, valid, withOpposition){
    const norm = normalize(shares);
    const lists = displayedLists(norm, fusion);
    const v = valid != null ? valid : validVotes();
    lists.forEach(l => { l.votos = v * l.share / 100; });

    const competing = lists.reduce((a, l) => a + l.votos, 0);
    const quotientOficial = seatsCifra > 0 ? v / seatsCifra : 0;
    const quotientEfectivo = seatsCifra > 0 ? competing / seatsCifra : 0;

    const alloc = {};
    lists.forEach(l => { alloc[l.id] = 0; });
    const awarded = [];
    for(let i = 0; i < seatsCifra; i++){
      let best = null;
      let bestQ = -Infinity;
      lists.forEach(l => {
        const q = l.votos / (alloc[l.id] + 1);
        if(q > bestQ){ bestQ = q; best = l; }
      });
      if(!best || bestQ <= 0) break;
      alloc[best.id]++;
      awarded.push({ q: bestQ, id: best.id });
    }
    const cifra = awarded.length ? awarded[awarded.length - 1].q : 0;

    let oppId = null;
    if(withOpposition !== false && opposition && opposition !== 'none'){
      oppId = (fusion && (opposition === 'def' || opposition === 'sn')) ? 'defsn' : opposition;
      if(alloc[oppId] != null) alloc[oppId]++;
      else oppId = null;
    }

    const parties = lists.map(l => {
      const curules = alloc[l.id] || 0;
      return Object.assign({}, l, {
        curules,
        cuociente: curules > 0 ? l.votos / curules : null,
        delta: curules - l.curules2023,
        oppositionSeat: oppId === l.id && curules > 0
      });
    }).sort((a, b) => b.curules - a.curules || b.votos - a.votos);

    return {
      parties,
      norm,
      fusion: !!fusion,
      opposition: oppId,
      seatsCifra,
      totalSeats: parties.reduce((a, p) => a + p.curules, 0),
      valid: v,
      competing,
      quotientOficial,
      quotientEfectivo,
      cifra,
      otrasShare: norm.otras || 0,
      otrasVotes: v * (norm.otras || 0) / 100
    };
  }

  function currentResult(){
    lastResult = allocate(state.shares, state.fusion, state.opposition, IA.meta.curulesCifra, validVotes(), true);
    return lastResult;
  }

  function resultForPreset(preset){
    return allocate(sharesFromPreset(preset), preset.fusion, preset.opposition, IA.meta.curulesCifra, validForPreset(preset), true);
  }

  function seatOf(res, id){
    if(id === 'def' && res.fusion) id = 'defsn';
    if(id === 'sn' && res.fusion) return 0;
    const p = res.parties.find(x => x.id === id);
    return p ? p.curules : 0;
  }

  function seatRange(values){
    const arr = values.filter(n => typeof n === 'number');
    return arr.length ? { min: Math.min.apply(null, arr), max: Math.max.apply(null, arr) } : { min: 0, max: 0 };
  }

  // ---------- Sensibilidad ----------
  function shiftShares(id, delta){
    const s = {};
    Object.keys(state.shares).forEach(k => { s[k] = num(state.shares[k]); });
    if(delta > 0){
      const fromOtras = Math.min(delta, s.otras || 0);
      s[id] = (s[id] || 0) + fromOtras;
      s.otras = (s.otras || 0) - fromOtras;
      let rest = delta - fromOtras;
      if(rest > 0.00001){
        const keys = Object.keys(s).filter(k => k !== id && k !== 'otras' && s[k] > 0);
        const total = keys.reduce((a, k) => a + s[k], 0);
        if(total <= 0) return null;
        keys.forEach(k => { s[k] -= rest * s[k] / total; });
        s[id] = (s[id] || 0) + rest;
      }
    } else {
      const give = Math.min(-delta, s[id] || 0);
      if(give <= 0) return null;
      s[id] -= give;
      s.otras = (s.otras || 0) + give;
    }
    return s;
  }

  function seatsFor(result, id){
    const target = state.fusion && (id === 'def' || id === 'sn') ? 'defsn' : id;
    const p = result.parties.find(x => x.id === target);
    return p ? p.curules : 0;
  }

  function sensitivity(base){
    const rows = [];
    IA.parties.forEach(p => {
      if(p.excluir) return;
      if(state.fusion && p.id === 'sn') return;
      const baseSeats = seatsFor(base, p.id);
      let gain = null;
      let loss = null;

      for(let d = 0.25; d <= 15.0001; d += 0.25){
        const sh = shiftShares(p.id, d);
        if(!sh) break;
        const r = allocate(sh, state.fusion, state.opposition, IA.meta.curulesCifra, base.valid, true);
        if(seatsFor(r, p.id) > baseSeats){ gain = d; break; }
      }
      if(baseSeats > 0){
        for(let d = 0.25; d <= 15.0001; d += 0.25){
          const sh = shiftShares(p.id, -d);
          if(!sh) break;
          const r = allocate(sh, state.fusion, state.opposition, IA.meta.curulesCifra, base.valid, true);
          if(seatsFor(r, p.id) < baseSeats){ loss = d; break; }
        }
      }

      const bp = base.parties.find(x => x.id === (state.fusion && p.id === 'def' ? 'defsn' : p.id));
      const oppositionOnly = !!(bp && bp.oppositionSeat && bp.curules === 1);
      rows.push({
        id: p.id,
        sigla: state.fusion && p.id === 'def' ? 'DEF+SN' : p.sigla,
        color: p.color,
        seats: baseSeats,
        gain,
        loss,
        oppositionOnly
      });
    });
    return rows.sort((a, b) => b.seats - a.seats || a.sigla.localeCompare(b.sigla));
  }

  // ---------- Render: indicadores ----------
  function renderKPIs(res){
    const top = res.parties.filter(p => p.curules > 0)[0];
    $('ia-kpis').innerHTML = `
      <div class="kpi-box"><div class="n">${fmt(res.valid)}</div><div class="l">Votos válidos proyectados</div></div>
      <div class="kpi-box"><div class="n">${fmt(res.quotientOficial)}</div><div class="l">Cuociente electoral (válidos / 44)</div></div>
      <div class="kpi-box"><div class="n">${fmt(res.quotientEfectivo)}</div><div class="l">Cuociente entre listas que compiten</div></div>
      <div class="kpi-box"><div class="n">${fmt(res.cifra)}</div><div class="l">Cifra repartidora del último escaño</div></div>
      <div class="kpi-box"><div class="n">${res.totalSeats}</div><div class="l">Curules asignadas</div></div>
      <div class="kpi-box"><div class="n">${top ? top.curules : 0}</div><div class="l">${top ? top.sigla + ' · mayor bancada' : 'Sin bancada'}</div></div>
    `;
  }

  // ---------- Render: tabla ----------
  function deltaCell(p){
    if(p.nuevo && p.curules > 0) return '<span class="ia-delta-flat">nuevo</span>';
    if(p.delta > 0) return `<span class="ia-delta-up">+${p.delta}</span>`;
    if(p.delta < 0) return `<span class="ia-delta-down">${p.delta}</span>`;
    return '<span class="ia-delta-flat">0</span>';
  }

  function renderTable(res){
    const rows = res.parties.map(p => `
      <tr>
        <td>
          <div class="ia-party">
            <span class="dot" style="background:${p.color}"></span>
            <div><strong>${p.sigla}</strong><small>${p.nombre}</small></div>
          </div>
        </td>
        <td class="num">${fmt(p.votos)}</td>
        <td class="num">
          ${pct1(p.share)}
          <div class="ia-bar"><span style="width:${Math.min(100, p.share).toFixed(1)}%;background:${p.color}"></span></div>
        </td>
        <td class="num ia-seats">${p.curules}${p.oppositionSeat ? ' <span title="Incluye curul de oposición">★</span>' : ''}</td>
        <td class="num">${p.cuociente != null ? fmt(p.cuociente) : '—'}</td>
        <td class="num">${deltaCell(p)}</td>
      </tr>
    `).join('');

    const otras = `
      <tr class="ia-row-otras">
        <td><div class="ia-party"><span class="dot" style="background:#64748b"></span><div><strong>OTR</strong><small>Otras listas (no asignan curules)</small></div></div></td>
        <td class="num">${fmt(res.otrasVotes)}</td>
        <td class="num">${pct1(res.otrasShare)}</td>
        <td class="num">0</td>
        <td class="num">—</td>
        <td class="num">—</td>
      </tr>`;

    $('ia-table').innerHTML = `
      <table class="ia-table">
        <thead><tr>
          <th>Partido / lista</th>
          <th class="num">Votos proy.</th>
          <th class="num">% válidos</th>
          <th class="num">Curules</th>
          <th class="num">Cuociente (votos/curul)</th>
          <th class="num">Δ 2023</th>
        </tr></thead>
        <tbody>${rows}${otras}</tbody>
      </table>
      <p class="meta" style="margin-top:10px">★ La curul de oposición se suma a las 44 asignadas por cifra repartidora. El cuociente por partido es el costo promedio en votos de cada curul. Otras listas se muestra como referencia y no participa en la asignación.</p>
    `;
  }

  // ---------- Render: composición ----------
  function renderSeatGrid(res){
    const cells = [];
    res.parties.forEach(p => {
      for(let i = 0; i < p.curules; i++){
        const isOpp = p.oppositionSeat && i === p.curules - 1;
        cells.push(`<div class="ia-seat${isOpp ? ' opposition' : ''}" style="background:${p.color}" title="${p.sigla}${isOpp ? ' · curul de oposición' : ''}">${p.short || p.sigla}</div>`);
      }
    });
    $('ia-seat-grid').innerHTML = cells.join('') || '<p class="meta">Sin curules asignadas. Revisa los porcentajes.</p>';
    $('ia-seat-subtitle').textContent = res.opposition
      ? `${res.seatsCifra} curules por cifra repartidora + 1 curul de oposición = ${res.totalSeats} curules.`
      : `${res.seatsCifra} curules por cifra repartidora; sin curul de oposición = ${res.totalSeats} curules.`;
    $('ia-seat-legend').innerHTML = res.parties
      .filter(p => p.curules > 0)
      .map(p => `<span class="item"><span class="dot" style="background:${p.color}"></span>${p.sigla} ${p.curules}</span>`)
      .join('');
  }

  // ---------- Render: narrativa ----------
  function deltaText(d){
    if(d > 0) return `+${d}`;
    if(d < 0) return `${d}`;
    return 'sin cambio';
  }

  function renderNarrative(res){
    const withSeats = res.parties.filter(p => p.curules > 0);
    const top = withSeats[0];
    const second = withSeats[1];
    const majority = Math.floor(res.totalSeats / 2) + 1;
    const nl = res.parties.find(p => p.id === 'nl');
    const def = res.parties.find(p => p.id === 'def' || p.id === 'defsn');
    const sn = res.parties.find(p => p.id === 'sn');
    const lines = [];

    if(!top){
      lines.push('<p>No hay curules asignadas con los porcentajes actuales. Asigna votación a al menos una lista.</p>');
    } else {
      lines.push(`<p><strong>${top.sigla}</strong> queda con la mayor bancada: <strong>${top.curules} curules</strong> y ${fmt(top.votos)} votos (${pct1(top.share)} de los válidos).</p>`);
      if(second) lines.push(`<p>Le sigue <strong>${second.sigla}</strong> con <strong>${second.curules} curules</strong> (${pct1(second.share)}).</p>`);
      lines.push(`<p>La mayoría simple del Concejo es de <strong>${majority} curules</strong>. ${top.curules >= majority ? `${top.sigla} la alcanza en este escenario.` : `Ninguna lista la alcanza por sí sola: ${top.sigla} está a ${majority - top.curules} curules y se requiere un acuerdo.`}</p>`);
    }

    lines.push(`<p>El cuociente electoral oficial es de <strong>${fmt(res.quotientOficial)}</strong> votos por curul (válidos / ${res.seatsCifra}); entre las listas que compiten es de <strong>${fmt(res.quotientEfectivo)}</strong>. La cifra repartidora del último escaño es <strong>${fmt(res.cifra)}</strong>.</p>`);

    if(nl) lines.push(`<p><strong>Nuevo Liberalismo:</strong> ${nl.curules} curules (${deltaText(nl.delta)} frente a 2023).</p>`);
    if(def) lines.push(`<p><strong>${def.sigla}:</strong> ${def.curules} curules${def.fusion ? ' (lista fusionada)' : ''}.</p>`);
    if(sn) lines.push(`<p><strong>Salvación Nacional:</strong> ${sn.curules} curules.</p>`);

    if(res.opposition){
      const op = res.parties.find(p => p.id === res.opposition);
      lines.push(`<p>La <strong>curul de oposición</strong> se asigna a <strong>${op ? op.sigla : res.opposition}</strong> y eleva el total a ${res.totalSeats}.</p>`);
    } else {
      lines.push(`<p>No se asigna curul de oposición: el Concejo queda en <strong>${res.totalSeats} curules</strong>.</p>`);
    }

    lines.push('<div class="ia-warn">Este es un escenario de simulación, no una encuesta ni un resultado oficial. La asignación depende de los supuestos de votación, fusión y curul de oposición.</div>');
    $('ia-narrative').innerHTML = lines.join('');
  }

  // ---------- Render: sensibilidad ----------
  function renderSensitivity(res){
    const rows = sensitivity(res);
    $('ia-sensitivity').innerHTML = `
      <table class="ia-sens-table">
        <thead><tr>
          <th>Lista</th>
          <th class="num">Curules</th>
          <th class="num">Para ganar 1</th>
          <th class="num">Para perder 1</th>
        </tr></thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td><span class="dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${r.color};margin-right:6px"></span><strong>${r.sigla}</strong></td>
              <td class="num">${r.seats}</td>
              <td class="num gain">${r.gain != null ? '+' + fmt1(r.gain) + ' pp' : (r.seats === 0 ? '—' : '>15 pp')}</td>
              <td class="num loss">${r.oppositionOnly ? 'curul de oposición' : (r.loss != null ? '−' + fmt1(r.loss) + ' pp' : (r.seats === 0 ? '—' : '>15 pp'))}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      <p class="meta" style="margin-top:8px">pp = puntos porcentuales de votos válidos. El cálculo mueve votos desde/hacia Otras listas y recalcula la cifra repartidora. Es una aproximación de sensibilidad, no una predicción.</p>
    `;
  }

  // ---------- Render: análisis especial ----------
  function renderAnalysis(){
    const res = lastResult || currentResult();
    // Los rangos comparan los escenarios 2027. Para DEF y SN se recalcula
    // cada escenario con y sin fusión sobre las mismas listas, de modo que
    // el rango sea comparable. Se excluye Base 2023 porque DEF y SN no
    // existían como listas propias en esa elección.
    const projPresets = IA.presets.filter(p => !p.usaBase2023);
    const nlResults = IA.presets.map(p => resultForPreset(p));
    const defSepResults = projPresets.map(p => allocate(sharesFromPreset(p), false, p.opposition, IA.meta.curulesCifra, validForPreset(p), true));
    const defFusResults = projPresets.map(p => allocate(sharesFromPreset(p), true, p.opposition, IA.meta.curulesCifra, validForPreset(p), true));
    const ranges = {
      nl: seatRange(nlResults.map(r => seatOf(r, 'nl'))),
      defSep: seatRange(defSepResults.map(r => seatOf(r, 'def'))),
      defFus: seatRange(defFusResults.map(r => seatOf(r, 'defsn'))),
      snSep: seatRange(defSepResults.map(r => seatOf(r, 'sn')))
    };
    const plural = (n) => n === 1 ? 'curul' : 'curules';

    const cards = ['nl', 'def', 'sn'].map(id => {
      const a = IA.analysis[id];
      const cur = seatOf(res, id);
      let range = '';
      let currentLabel = '';

      if(id === 'nl'){
        range = `Rango en escenarios 2027: ${ranges.nl.min}–${ranges.nl.max} curules`;
        currentLabel = `${cur} ${plural(cur)} en este escenario`;
      }
      if(id === 'def'){
        range = `Sin fusión: ${ranges.defSep.min}–${ranges.defSep.max} · Con fusión: ${ranges.defFus.min}–${ranges.defFus.max} curules`;
        currentLabel = res.fusion ? `${cur} ${plural(cur)} (DEF+SN fusionado)` : `${cur} ${plural(cur)} sin fusión`;
      }
      if(id === 'sn'){
        range = `Separada: ${ranges.snSep.min}–${ranges.snSep.max} curules en escenarios 2027`;
        currentLabel = res.fusion ? 'Integrada a la lista DEF+SN' : `${cur} ${plural(cur)} en este escenario`;
      }

      return `<article class="ia-analysis-card">
        <div class="ia-analysis-head">
          <div class="bar" style="background:${a.color}"></div>
          <h4>${a.nombre} <span style="color:var(--text-muted);font-size:13px">(${a.sigla})</span></h4>
          <div class="meta">${currentLabel}</div>
          <span class="ia-range">${range}</span>
        </div>
        <div class="ia-analysis-body">
          <p>${a.resumen}</p>
          <h5>Datos verificados</h5>
          <ul>${a.datos.map(d => `<li>${d}</li>`).join('')}</ul>
          <h5>Fortalezas</h5>
          <ul>${a.fortalezas.map(d => `<li>${d}</li>`).join('')}</ul>
          <h5>Riesgos</h5>
          <ul>${a.riesgos.map(d => `<li>${d}</li>`).join('')}</ul>
          <div class="ia-analysis-read">${a.lectura}</div>
        </div>
      </article>`;
    });

    $('ia-analysis').innerHTML = cards.join('');
  }

  // ---------- Render: shares ----------
  function renderShares(){
    $('ia-shares').innerHTML = IA.parties.map(p => {
      const disabled = state.fusion && p.id === 'sn';
      const extra = disabled ? ' <span title="Se suma a DEF por la fusión">→ DEF</span>' : '';
      const value = (Math.round(num(state.shares[p.id]) * 10) / 10).toFixed(1);
      return `<div class="ia-share-row${disabled ? ' party-disabled' : ''}">
        <span class="dot" style="background:${p.color}"></span>
        <label for="share-${p.id}">${p.sigla}${extra}</label>
        <input id="share-${p.id}" data-id="${p.id}" type="number" min="0" max="100" step="0.1" value="${value}">
      </div>`;
    }).join('');
    updateShareTotal();
  }

  function updateShareTotal(){
    const total = Object.keys(state.shares).reduce((a, k) => a + num(state.shares[k]), 0);
    const ok = Math.abs(total - 100) < 0.05;
    $('ia-share-total').innerHTML = `Suma actual: <strong class="${ok ? 'ok' : 'bad'}">${pct1(total)}</strong> · El modelo normaliza automáticamente a 100% para calcular.`;
  }

  // ---------- Render: pill / controles ----------
  function renderPill(){
    const p = IA.presets.find(x => x.id === state.presetId);
    $('ia-scenario-pill').textContent = p ? p.nombre : (state.customLabel || 'Personalizado');
  }

  function renderOppositionOptions(){
    const sel = $('ia-opposition');
    const opts = ['<option value="none">Sin curul de oposición (44)</option>'];
    IA.parties.filter(p => !p.excluir).forEach(p => {
      if(state.fusion && p.id === 'sn') return;
      if(state.fusion && p.id === 'def'){
        opts.push('<option value="def">DEF+SN (fusión)</option>');
      } else {
        opts.push(`<option value="${p.id}">${p.sigla} · ${p.nombre}</option>`);
      }
    });
    sel.innerHTML = opts.join('');

    if(state.opposition === 'defsn') state.opposition = state.fusion ? 'def' : 'none';
    if(state.opposition === 'sn' && state.fusion) state.opposition = 'def';
    if(!Array.prototype.some.call(sel.options, o => o.value === state.opposition)) state.opposition = 'none';
    sel.value = state.opposition;
  }

  function syncGlobalControls(){
    $('ia-preset').value = state.presetId;
    const preset = IA.presets.find(p => p.id === state.presetId);
    $('ia-preset-desc').textContent = preset ? preset.descripcion : 'Escenario personalizado: edita los porcentajes y supuestos.';
    $('ia-censo').value = state.censo;
    $('ia-turnout').value = state.participacion;
    $('ia-turnout-val').textContent = pct1(state.participacion);
    $('ia-validez').value = state.validez;
    $('ia-validez-val').textContent = pct1(state.validez);
    $('ia-fusion').checked = state.fusion;
    renderOppositionOptions();
  }

  function markCustom(){
    state.presetId = 'custom';
    state.customLabel = null;
    $('ia-preset').value = 'custom';
    $('ia-preset-desc').textContent = 'Escenario personalizado: edita los porcentajes y supuestos.';
  }

  function renderResults(){
    renderTimer = null;
    const res = currentResult();
    renderKPIs(res);
    renderTable(res);
    renderSeatGrid(res);
    renderNarrative(res);
    renderSensitivity(res);
    renderAnalysis();
    renderPill();
    updateShareTotal();
  }

  function scheduleRender(){
    if(renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(renderResults, 120);
  }

  // ---------- Asistente ----------
  function topSeats(res, limit){
    return res.parties
      .filter(p => p.curules > 0)
      .slice(0, limit || 8)
      .map(p => `<li><strong>${p.sigla}</strong>: ${p.curules} ${p.curules === 1 ? 'curul' : 'curules'} (${pct1(p.share)})</li>`)
      .join('');
  }

  function answerHelp(){
    return `<p>Puedo responder con los datos del escenario actual. Prueba con:</p>
      <ul>
        <li>Cuociente electoral y cifra repartidora.</li>
        <li>Curules por partido y mayoría simple.</li>
        <li>Nuevo Liberalismo, Defensores de la Patria o Salvación Nacional.</li>
        <li>Efecto de la fusión DEF + SN.</li>
        <li>Curul de oposición, umbral del 3% y participación.</li>
      </ul>
      <p class="meta">Escribe tu pregunta o usa los botones de abajo.</p>`;
  }

  function answerQuotient(res){
    const top = res.parties.filter(p => p.curules > 0).slice(0, 6);
    const list = top.map(p => `<li><strong>${p.sigla}</strong>: ${fmt(p.votos)} votos / ${p.curules} curules = <strong>${fmt(p.cuociente)}</strong> votos por curul.</li>`).join('');
    return `<p><strong>Cuociente electoral:</strong> ${fmt(res.valid)} votos válidos proyectados ÷ ${res.seatsCifra} curules = <strong>${fmt(res.quotientOficial)}</strong> votos por curul.</p>
      <p>Entre las listas que compiten (sin Otras), el cuociente efectivo es <strong>${fmt(res.quotientEfectivo)}</strong>. La cifra repartidora del último escaño es <strong>${fmt(res.cifra)}</strong>.</p>
      <p><strong>Cuociente por partido</strong></p>
      <ul>${list}</ul>
      <p class="meta">El cuociente por partido es el costo promedio en votos de cada curul. Incluye la curul de oposición cuando la lista la recibe.</p>`;
  }

  function answerSeats(res){
    const withSeats = res.parties.filter(p => p.curules > 0);
    const majority = Math.floor(res.totalSeats / 2) + 1;
    const top = withSeats[0];
    return `<p>Con los supuestos actuales se asignan <strong>${res.totalSeats} curules</strong>: ${res.seatsCifra} por cifra repartidora${res.opposition ? ' + 1 de oposición' : ''}.</p>
      <ul>${topSeats(res)}</ul>
      <p>Mayoría simple: <strong>${majority}</strong>. ${top && top.curules >= majority ? `${top.sigla} la alcanza en este escenario.` : 'Ninguna lista la alcanza por sí sola; se requiere acuerdo.'}</p>`;
  }

  function answerParty(id, res){
    const a = IA.analysis[id];
    const cur = seatOf(res, id);

    if(id === 'sn' && res.fusion){
      const combined = seatOf(res, 'def');
      return `<p><strong>Salvación Nacional</strong> no compite como lista separada en este escenario: su votación se suma a DEF+SN, que obtiene <strong>${combined} curules</strong>.</p>
        <p>${a.resumen}</p>
        <p><strong>Datos clave:</strong></p>
        <ul>${a.datos.slice(0, 3).map(d => `<li>${d}</li>`).join('')}</ul>
        <p><strong>Lectura:</strong> ${a.lectura}</p>`;
    }

    const extra = (id === 'def' && res.fusion)
      ? '<p class="meta">La cifra corresponde a la lista fusionada DEF+SN.</p>'
      : '';

    return `<p><strong>${a.nombre} (${a.sigla})</strong>: ${cur} ${cur === 1 ? 'curul' : 'curules'} en este escenario.</p>
      <p>${a.resumen}</p>
      <p><strong>Datos clave:</strong></p>
      <ul>${a.datos.slice(0, 3).map(d => `<li>${d}</li>`).join('')}</ul>
      <p><strong>Lectura:</strong> ${a.lectura}</p>${extra}`;
  }

  function answerFusion(res){
    const without = allocate(state.shares, false, state.opposition, IA.meta.curulesCifra, res.valid, true);
    const withF = allocate(state.shares, true, state.opposition, IA.meta.curulesCifra, res.valid, true);
    const d = without.parties.find(p => p.id === 'def');
    const s = without.parties.find(p => p.id === 'sn');
    const f = withF.parties.find(p => p.id === 'defsn');
    return `<p><strong>Estado:</strong> ${IA.fusion.estado}.</p>
      <p>${IA.fusion.resumen}</p>
      <p><strong>En el simulador:</strong> la fusión está ${state.fusion ? 'activada' : 'desactivada'}. Sin fusión, DEF obtiene ${d ? d.curules : 0} curules y SN ${s ? s.curules : 0}. Con fusión, la lista DEF+SN obtiene ${f ? f.curules : 0} curules.</p>
      <p>${IA.fusion.efecto}</p>`;
  }

  function answerOpposition(res){
    if(!res.opposition){
      return `<p>No se asigna curul de oposición: el Concejo queda en <strong>${res.totalSeats} curules</strong> (44 por cifra repartidora).</p>
        <p>La curul de oposición es un escaño adicional que se asigna a la lista del candidato opositor, no una curul más del cuociente. Puedes seleccionar una lista en el panel de escenario.</p>`;
    }
    const p = res.parties.find(x => x.id === res.opposition);
    return `<p>La curul de oposición se asigna a <strong>${p ? p.sigla : '—'}</strong>. El total queda en <strong>${res.totalSeats} curules</strong>: ${res.seatsCifra} por cifra repartidora + 1 de oposición.</p>
      <p>En 2023 la curul fue para la candidatura de Juan Daniel Oviedo y, tras su renuncia, la ocupó el Pacto Histórico. Para 2027 el escenario es incierto; por eso el simulador te permite asignarla o dejarla sin asignar.</p>`;
  }

  function answerThreshold(){
    return `<p><strong>No.</strong> En el Concejo de Bogotá no se aplica el umbral del 3%. La asignación se hace por cifra repartidora (D'Hondt) sin umbral.</p>
      <p>En 2023 Bogotá Más Fuerte obtuvo una curul con 52.581 votos, equivalentes al <strong>1,88%</strong> de los votos válidos. Eso confirma que un umbral del 3% no operó en esa elección.</p>
      <p>El modelo no aplica umbral alguno. La exclusión de Otras listas es un supuesto de fragmentación, no un umbral legal.</p>`;
  }

  function answerParticipation(res){
    return `<p>La participación no cambia las curules por sí sola: cambia el número de votos válidos y, con ello, el cuociente. Si las proporciones entre listas se mantienen, la asignación de curules no se altera.</p>
      <p><strong>Cálculo actual:</strong> ${fmt(state.censo)} electores × ${pct1(state.participacion)} de participación × ${pct1(state.validez)} de validez = <strong>${fmt(res.valid)}</strong> votos válidos.</p>
      <p>Una caída de 5 puntos en la participación reduce los votos válidos y el cuociente, pero no necesariamente las curules. Para que cambien las curules deben cambiar las proporciones entre listas.</p>`;
  }

  function answerMethod(){
    return `<p>El módulo es un simulador local y explicable. No usa un modelo generativo ni consulta internet.</p>
      <ul>${IA.methodology.map(m => `<li>${m}</li>`).join('')}</ul>`;
  }

  function answerBase(){
    return `<p><strong>Base 2023:</strong> 2.797.152 votos válidos, 49,47% de participación y 94,07% de validez. Las 9 listas que obtuvieron curules sumaron 2.346.526 votos; Otras listas sumó 450.626 (16,11%) y no obtuvo curules.</p>
      <p>La composición de 2023 fue: AV 8, NL 8, PH 8 (7 + oposición), CD 7, PLC 6, CR 4, LARA 2, PCC 1 y BMF 1.</p>
      <p>Puedes cargar el preset <strong>Base 2023</strong> para reproducirla.</p>`;
  }

  function answer(text){
    const q = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const res = currentResult();
    if(/fusi|absorci|unir|union.*partid|def.*salv|salv.*def/.test(q)) return answerFusion(res);
    if(/oposici/.test(q)) return answerOpposition(res);
    if(/umbral|3 ?%|tres por ciento/.test(q)) return answerThreshold();
    if(/participaci|abstenci|censo|validez|votos validos/.test(q)) return answerParticipation(res);
    if(/nuevo liberalismo|\bnl\b|galan/.test(q)) return answerParty('nl', res);
    if(/defensores|\bdef\b|espriella/.test(q)) return answerParty('def', res);
    if(/salvacion|\bsn\b|enrique gomez/.test(q)) return answerParty('sn', res);
    if(/cuociente|cociente|cifra repartidora|d.?hondt|quotiente/.test(q)) return answerQuotient(res);
    if(/curul|escan|bancada|composici|mayoria/.test(q)) return answerSeats(res);
    if(/metodolog|modelo|calcul|como funciona|fuente/.test(q)) return answerMethod();
    if(/2023|base|resultado anterior/.test(q)) return answerBase();
    return answerHelp();
  }

  const chatEl = $('ia-chat');
  function appendMsg(role, html){
    const div = document.createElement('div');
    div.className = 'ia-msg ' + role;
    div.innerHTML = html;
    chatEl.appendChild(div);
    chatEl.scrollTop = chatEl.scrollHeight;
  }
  function ask(q){
    const text = (q || '').trim();
    if(!text) return;
    appendMsg('user', esc(text));
    appendMsg('bot', answer(text));
    $('ia-question').value = '';
  }

  // ---------- Bitácora ----------
  const LOG_KEY = 'kv_ia_bitacora_v1';
  function readLog(){
    try {
      const raw = localStorage.getItem(LOG_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch(e){ return []; }
  }
  function writeLog(arr){
    try { localStorage.setItem(LOG_KEY, JSON.stringify(arr)); return true; }
    catch(e){ return false; }
  }
  let log = readLog();

  function renderLog(){
    const el = $('ia-log');
    if(!log.length){
      el.innerHTML = '<p class="ia-empty">Aún no hay escenarios guardados. Ajusta el simulador y usa “Guardar en bitácora”.</p>';
      return;
    }
    el.innerHTML = log.slice().reverse().map(item => {
      const date = new Date(item.fecha);
      const dateText = isNaN(date.getTime()) ? item.fecha : date.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
      const seats = (item.seats || []).filter(s => s.curules > 0).map(s => `<span>${s.sigla} ${s.curules}</span>`).join('');
      return `<div class="ia-log-item">
        <div class="ia-log-main">
          <div class="ia-log-title">${esc(item.preset || 'Personalizado')} · ${item.totalSeats} curules</div>
          <div class="ia-log-meta">${dateText} · Censo ${fmt(item.censo)} · Participación ${pct1(item.participacion)} · Válidos ${fmt(item.valid)}</div>
          <div class="ia-log-seats">${seats}</div>
        </div>
        <div class="ia-log-actions">
          <button type="button" class="ia-btn" data-load="${esc(item.id)}">Cargar</button>
          <button type="button" class="ia-btn danger" data-del="${esc(item.id)}">Eliminar</button>
        </div>
      </div>`;
    }).join('');
  }

  function saveScenario(){
    const res = currentResult();
    const preset = IA.presets.find(p => p.id === state.presetId);
    const entry = {
      id: 'run-' + Date.now(),
      fecha: new Date().toISOString(),
      preset: preset ? preset.nombre : 'Personalizado',
      censo: state.censo,
      participacion: state.participacion,
      validez: state.validez,
      fusion: state.fusion,
      opposition: state.opposition,
      shares: Object.assign({}, state.shares),
      totalSeats: res.totalSeats,
      valid: res.valid,
      quotientOficial: res.quotientOficial,
      quotientEfectivo: res.quotientEfectivo,
      cifra: res.cifra,
      seats: res.parties.filter(p => p.curules > 0).map(p => ({ sigla: p.sigla, curules: p.curules, votos: p.votos }))
    };
    log.push(entry);
    if(writeLog(log)) renderLog();
    else alert('No se pudo guardar en localStorage. Revisa la configuración del navegador.');
  }

  function loadScenario(id){
    const item = log.find(x => x.id === id);
    if(!item) return;
    state.presetId = 'custom';
    state.customLabel = item.preset || 'Personalizado';
    state.censo = num(item.censo);
    state.participacion = num(item.participacion);
    state.validez = num(item.validez);
    state.fusion = !!item.fusion;
    state.opposition = item.opposition || 'none';
    state.shares = {};
    IA.parties.forEach(p => {
      state.shares[p.id] = item.shares && item.shares[p.id] != null ? num(item.shares[p.id]) : 0;
    });
    syncGlobalControls();
    renderShares();
    renderResults();
  }

  function applyPreset(id){
    const p = IA.presets.find(x => x.id === id);
    if(!p) return;
    state.presetId = p.id;
    state.customLabel = null;
    state.censo = p.censo || IA.meta.censo2027Default;
    state.participacion = p.participacion || IA.meta.participacionDefault;
    state.validez = p.validez || IA.meta.validezDefault;
    state.fusion = !!p.fusion;
    state.opposition = p.opposition || 'none';
    state.shares = sharesFromPreset(p);
    syncGlobalControls();
    renderShares();
    renderResults();
  }

  // ---------- Eventos ----------
  $('ia-preset').innerHTML = IA.presets.map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('') + '<option value="custom">Personalizado</option>';
  $('ia-preset').addEventListener('change', e => {
    const id = e.target.value;
    if(id === 'custom'){ state.presetId = 'custom'; state.customLabel = null; renderPill(); return; }
    applyPreset(id);
  });

  $('ia-censo').addEventListener('input', e => {
    state.censo = Math.max(0, num(e.target.value));
    markCustom();
    scheduleRender();
  });
  $('ia-turnout').addEventListener('input', e => {
    state.participacion = num(e.target.value);
    $('ia-turnout-val').textContent = pct1(state.participacion);
    markCustom();
    scheduleRender();
  });
  $('ia-validez').addEventListener('input', e => {
    state.validez = num(e.target.value);
    $('ia-validez-val').textContent = pct1(state.validez);
    markCustom();
    scheduleRender();
  });
  $('ia-fusion').addEventListener('change', e => {
    state.fusion = e.target.checked;
    if(state.fusion && state.opposition === 'sn') state.opposition = 'def';
    markCustom();
    renderOppositionOptions();
    renderShares();
    scheduleRender();
  });
  $('ia-opposition').addEventListener('change', e => {
    state.opposition = e.target.value;
    markCustom();
    scheduleRender();
  });

  $('ia-apply').addEventListener('click', () => {
    const id = $('ia-preset').value;
    if(id === 'custom') renderResults();
    else applyPreset(id);
  });

  $('ia-normalize').addEventListener('click', () => {
    const total = Object.keys(state.shares).reduce((a, k) => a + num(state.shares[k]), 0);
    if(total <= 0) return;
    Object.keys(state.shares).forEach(k => { state.shares[k] = num(state.shares[k]) / total * 100; });
    markCustom();
    renderShares();
    renderResults();
  });

  $('ia-save').addEventListener('click', saveScenario);

  $('ia-shares').addEventListener('input', e => {
    const id = e.target.dataset.id;
    if(!id) return;
    const v = parseFloat(e.target.value);
    state.shares[id] = isNaN(v) ? 0 : Math.max(0, v);
    markCustom();
    updateShareTotal();
    scheduleRender();
  });

  $('ia-form').addEventListener('submit', e => {
    e.preventDefault();
    ask($('ia-question').value);
  });
  $('ia-quick').innerHTML = IA.assistantTopics.map(t => `<button type="button" data-q="${esc(t)}">${esc(t)}</button>`).join('');
  $('ia-quick').addEventListener('click', e => {
    const b = e.target.closest('button[data-q]');
    if(b) ask(b.dataset.q);
  });

  $('ia-log').addEventListener('click', e => {
    const loadBtn = e.target.closest('button[data-load]');
    if(loadBtn){ loadScenario(loadBtn.dataset.load); return; }
    const delBtn = e.target.closest('button[data-del]');
    if(delBtn){
      log = log.filter(x => x.id !== delBtn.dataset.del);
      writeLog(log);
      renderLog();
    }
  });

  $('ia-clear').addEventListener('click', () => {
    if(!log.length) return;
    if(confirm('¿Borrar todos los escenarios guardados?')){
      log = [];
      writeLog(log);
      renderLog();
    }
  });

  $('ia-export').addEventListener('click', () => {
    if(!log.length){ alert('No hay escenarios para exportar.'); return; }
    const blob = new Blob([JSON.stringify(log, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bitacora-ia-concejo-bogota-2027.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // ---------- Contenido estático ----------
  $('ia-methodology').innerHTML = `<ul class="ia-methodology">${IA.methodology.map(m => `<li>${m}</li>`).join('')}</ul>`;
  $('ia-sources').innerHTML = `<div class="ia-sources">${IA.sources.map(s => `<div class="ia-source"><a href="${s.url}" target="_blank" rel="noopener">${s.titulo}</a><div class="meta">${s.uso}</div></div>`).join('')}</div>`;

  // ---------- Inicio ----------
  syncGlobalControls();
  renderShares();
  renderResults();
  renderLog();
  appendMsg('bot', `<p><strong>Asistente de escenarios.</strong> Puedo explicar el cuociente, las curules, los presets, la fusión DEF + SN, la curul de oposición y el peso de NL, Defensores de la Patria y Salvación Nacional.</p><p class="meta">Todo se calcula localmente con los datos cargados. No es una encuesta ni un resultado oficial.</p>`);
})();

// ============================================================
// FIRMAS Y UMBRAL - Ruta de inscripción por GSC
// ============================================================
(function(){
  const D = window.APP_DATA;
  const F = D && D.firmas;
  const section = document.getElementById('firmas');
  if(!F || !section) return;

  const $ = (id) => document.getElementById(id);
  const num = (n) => { const v = Number(n); return isNaN(v) ? 0 : v; };
  const fmt = (n) => Math.round(num(n)).toLocaleString('es-CO');
  const fmt1 = (n) => num(n).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmt2 = (n) => num(n).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct1 = (n) => fmt1(n) + '%';
  const pct2 = (n) => fmt2(n) + '%';
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

  const FIRM_KEY = 'kv_firmas_avance_v1';
  const SUP_KEY = 'kv_simpatizantes_v1';
  const DEADLINE = new Date('2027-07-31T23:59:59-05:00');
  const DEFAULTS = {
    censo: F.censo2027Default,
    divisor: F.divisorDefault,
    margen: Math.round(F.margenDefault * 100),
    recolectadas: 0,
    validez: Math.round(F.tasaValidezDefault * 100),
    ritmo: 50
  };

  function readState(){
    try {
      const raw = JSON.parse(localStorage.getItem(FIRM_KEY) || '{}');
      return {
        censo: num(raw.censo) > 0 ? Math.round(num(raw.censo)) : DEFAULTS.censo,
        divisor: num(raw.divisor) === 44 ? 44 : 45,
        margen: raw.margen != null ? clamp(Math.round(num(raw.margen)), 0, 40) : DEFAULTS.margen,
        recolectadas: Math.max(0, Math.round(num(raw.recolectadas))),
        validez: raw.validez != null ? clamp(Math.round(num(raw.validez)), 1, 100) : DEFAULTS.validez,
        ritmo: raw.ritmo != null ? Math.max(0, Math.round(num(raw.ritmo))) : DEFAULTS.ritmo
      };
    } catch(e){ return Object.assign({}, DEFAULTS); }
  }
  let state = readState();

  function saveState(){
    try { localStorage.setItem(FIRM_KEY, JSON.stringify(state)); } catch(e){}
  }

  function readSup(){
    try {
      const arr = JSON.parse(localStorage.getItem(SUP_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch(e){ return []; }
  }

  function supCounts(){
    const m = {};
    D.localidades.forEach(l => { m[l.id] = 0; });
    readSup().forEach(s => {
      const id = window.PUESTOS_BOGOTA && window.PUESTOS_BOGOTA.localidadConteo
        ? window.PUESTOS_BOGOTA.localidadConteo(s)
        : s.localidad;
      if(m[id] != null) m[id]++;
    });
    return m;
  }

  function fmtDate(value){
    if(!value) return '—';
    const d = typeof value === 'string' && value.length <= 10 ? new Date(value + 'T12:00:00') : new Date(value);
    if(isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  function daysUntil(date){
    return Math.max(0, Math.ceil((date.getTime() - Date.now()) / 86400000));
  }

  function minFor(censo, divisor){
    return Math.ceil(num(censo) * num(F.porcentajeFirmas) / num(divisor));
  }
  function capped(n){ return Math.min(n, num(F.topeFirmas)); }
  function targetFor(min, margen){
    return Math.min(Math.ceil(min * (1 + num(margen) / 100)), num(F.topeFirmas));
  }

  function calc(){
    const min45 = minFor(state.censo, 45);
    const min44 = minFor(state.censo, 44);
    const minRaw = minFor(state.censo, state.divisor);
    const min = capped(minRaw);
    const target = targetFor(min, state.margen);
    const validas = Math.round(state.recolectadas * state.validez / 100);
    const avance = target > 0 ? (validas / target) * 100 : 0;
    const faltan = Math.max(0, target - validas);
    const dias = daysUntil(DEADLINE);
    const porDia = dias > 0 ? Math.ceil(faltan / dias) : faltan;
    const fechaProyeccion = state.ritmo > 0 && faltan > 0
      ? new Date(Date.now() + Math.ceil(faltan / state.ritmo) * 86400000)
      : null;
    return { min45, min44, minRaw, min, target, validas, avance, faltan, dias, porDia, fechaProyeccion };
  }

  function territorios(){
    const c = calc();
    const counts = supCounts();
    const totalCenso = D.localidades.reduce((a,l) => a + num(l.censo), 0);
    const rows = D.localidades.map(l => {
      const exact = totalCenso > 0 ? c.target * num(l.censo) / totalCenso : 0;
      return {
        id: l.id, nombre: l.nombre, numero: l.numero, color: l.color, censo: num(l.censo),
        peso: totalCenso > 0 ? num(l.censo) / totalCenso * 100 : 0,
        exact, meta: Math.round(exact), sup: counts[l.id] || 0
      };
    });
    let diff = c.target - rows.reduce((a,r) => a + r.meta, 0);
    if(diff !== 0){
      const order = [...rows].sort((a,b) => {
        const fa = a.exact - Math.floor(a.exact);
        const fb = b.exact - Math.floor(b.exact);
        return diff > 0 ? fb - fa : fa - fb;
      });
      for(let i = 0; i < Math.abs(diff); i++){
        order[i % order.length].meta += diff > 0 ? 1 : -1;
      }
    }
    return rows.sort((a,b) => b.censo - a.censo);
  }

  function priorityFor(row){
    if(!row.meta) return { label: 'Sin meta', cls: '' };
    const cov = row.sup / row.meta * 100;
    if(cov < 25) return { label: 'Alta', cls: 'alta' };
    if(cov < 60) return { label: 'Media', cls: 'media' };
    return { label: 'En ruta', cls: 'ok' };
  }

  function renderKpis(){
    const box = $('firmas-kpis');
    if(!box) return;
    const c = calc();
    box.innerHTML = `
      <div class="sup-kpi"><div class="n">${fmt(c.min)}</div><div class="l">Mínimo legal de firmas</div><div class="s">Divisor ${state.divisor} · tope ${fmt(F.topeFirmas)}</div></div>
      <div class="sup-kpi goal"><div class="n">${fmt(c.target)}</div><div class="l">Meta recomendada</div><div class="s">Margen ${state.margen}% sobre el mínimo</div></div>
      <div class="sup-kpi"><div class="n">${fmt(state.recolectadas)}</div><div class="l">Firmas recolectadas</div><div class="s">${fmt(c.validas)} válidas estimadas (${state.validez}%)</div></div>
      <div class="sup-kpi ${c.avance >= 100 ? 'ok' : ''}"><div class="n">${pct1(c.avance)}</div><div class="l">Avance sobre la meta</div><div class="s">${fmt(c.faltan)} firmas por recolectar</div></div>
      <div class="sup-kpi"><div class="n">${fmt(c.dias)}</div><div class="l">Días hasta el cierre de firmas</div><div class="s">${fmt(c.porDia)} firmas/día requeridas</div></div>
    `;
  }

  function renderStatic(){
    const steps = $('firmas-steps');
    if(steps) steps.innerHTML = F.requisitos.map(r => `<li>${esc(r)}</li>`).join('');

    const mov = $('firmas-movimiento');
    if(mov) mov.innerHTML = `
      <p class="meta" style="margin:0 0 10px"><strong>La candidatura no se inscribe de forma individual.</strong> La ruta por firmas exige una organización que la respalde: el grupo significativo de ciudadanos (GSC). Un GSC <strong>no es un movimiento político con personería jurídica</strong>: es una organización política temporal que requiere comité, registro previo y firmas verificables.</p>
      <div class="firmas-movimiento">
        <div class="firmas-mov-box highlight">
          <h4>Grupo significativo de ciudadanos (GSC)</h4>
          <p>Es la figura para inscribir una candidatura por firmas. No requiere personería jurídica de partido, pero sí un comité de tres ciudadanos, registro previo y firmas válidas. Es una organización política temporal: busca el poder en una elección, no permanecer como partido.</p>
        </div>
        <div class="firmas-mov-box">
          <h4>Movimiento social</h4>
          <p>La ley también permite inscribir candidaturas por firmas a través de movimientos sociales. Comparte la lógica del GSC: organización temporal, comité y apoyos ciudadanos verificables. Tampoco es un partido con personería jurídica.</p>
        </div>
        <div class="firmas-mov-box">
          <h4>Partido o movimiento con personería jurídica</h4>
          <p>Es una organización permanente reconocida por el CNE. Inscribe candidaturas con aval, sin el requisito de firmas. Si la campaña optara por esta vía, el aval y el partido tendrían que definirse antes del cierre de inscripciones; hoy ese dato está pendiente.</p>
        </div>
      </div>
      <p class="meta" style="margin-top:10px"><strong>Conclusión:</strong> la ruta por firmas se canaliza por un grupo significativo de ciudadanos (GSC) o por un movimiento social, no por un movimiento político con personería ni por una candidatura individual sin organización.</p>
    `;

    const plazos = $('firmas-plazos');
    if(plazos){
      const now = new Date();
      const next = F.plazos.find(p => new Date(p.fecha + 'T23:59:59') >= now);
      plazos.innerHTML = `<div class="firmas-timeline">${F.plazos.map(p => {
        const d = new Date(p.fecha + 'T23:59:59');
        const past = d < now;
        const isNext = next && next.fecha === p.fecha;
        return `<div class="firmas-timeline-item ${past ? 'is-past' : ''} ${isNext ? 'is-next' : ''}">
          <div class="firmas-timeline-date">${fmtDate(p.fecha)}</div>
          <div><strong>${esc(p.titulo)}${isNext ? '<span class="firmas-timeline-badge">Próximo</span>' : ''}</strong><p>${esc(p.detalle)}</p></div>
        </div>`;
      }).join('')}</div>`;
    }

    const fuentes = $('firmas-fuentes');
    if(fuentes) fuentes.innerHTML = `
      <div class="firmas-sources">
        ${F.fuentes.map(s => `<div class="firmas-source"><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.titulo)}</a><div class="meta">${esc(s.uso)}</div></div>`).join('')}
      </div>
      <div class="firmas-warning">${esc(F.aviso)}</div>
      <p class="meta" style="margin-top:10px">Esta sección no es asesoría jurídica. Antes de registrar el comité o iniciar la recolección, confirma el procedimiento con la Registraduría Distrital y el CNE.</p>
    `;
  }

  function renderCalc(){
    const box = $('firmas-calc-result');
    if(!box) return;
    const c = calc();
    const target45 = targetFor(capped(c.min45), state.margen);
    const target44 = targetFor(capped(c.min44), state.margen);
    const diff = Math.abs(c.min44 - c.min45);
    const capText = c.minRaw > F.topeFirmas
      ? `Se aplica el tope legal de ${fmt(F.topeFirmas)} firmas.`
      : `No se alcanza el tope legal de ${fmt(F.topeFirmas)} firmas.`;
    box.innerHTML = `
      <div class="firmas-formula">
        <div class="firmas-step"><span>1</span><div><strong>Censo ÷ curules</strong><br>${fmt(state.censo)} ÷ ${state.divisor} = ${fmt(state.censo / state.divisor)}</div></div>
        <div class="firmas-step"><span>2</span><div><strong>20% del resultado</strong><br>${fmt(c.minRaw)} firmas mínimas</div></div>
        <div class="firmas-step"><span>3</span><div><strong>Tope legal</strong><br>${capText}</div></div>
        <div class="firmas-step"><span>4</span><div><strong>Margen de seguridad ${state.margen}%</strong><br>${fmt(c.target)} firmas objetivo</div></div>
      </div>
      <div class="firmas-compare">
        <div class="firmas-compare-item ${state.divisor === 45 ? 'active' : ''}">
          <span>Divisor 45 · total del Concejo</span>
          <strong>${fmt(c.min45)}</strong>
          <small>Meta con margen: ${fmt(target45)}</small>
        </div>
        <div class="firmas-compare-item ${state.divisor === 44 ? 'active' : ''}">
          <span>Divisor 44 · cifra repartidora</span>
          <strong>${fmt(c.min44)}</strong>
          <small>Meta con margen: ${fmt(target44)}</small>
        </div>
        <div class="firmas-compare-item">
          <span>Diferencia entre escenarios</span>
          <strong>${fmt(diff)}</strong>
          <small>firmas adicionales con el divisor 44</small>
        </div>
      </div>
      <p class="meta"><strong>Criterio de planeación:</strong> ${esc(F.notaDivisor)} El censo electoral definitivo se conforma a partir del 30 de septiembre de 2027, después del cierre de firmas; por eso conviene usar una proyección y un margen de seguridad, no el mínimo justo.</p>
    `;
  }

  function renderAvance(){
    const box = $('firmas-avance-result');
    if(!box) return;
    const c = calc();
    const estado = c.avance >= 100 ? 'Meta cubierta' : c.avance >= 70 ? 'En ruta' : c.avance >= 40 ? 'Avance medio' : 'Avance inicial';
    const projection = c.faltan === 0
      ? 'La meta está cubierta con el supuesto actual. Mantén el margen y espera la verificación oficial.'
      : state.ritmo > 0 && c.fechaProyeccion
        ? (c.fechaProyeccion > DEADLINE
            ? `Al ritmo actual (${fmt(state.ritmo)} firmas/día) la meta se alcanzaría después del cierre, el ${fmtDate(c.fechaProyeccion)}. Hay que subir el ritmo.`
            : `Al ritmo actual (${fmt(state.ritmo)} firmas/día) la meta se alcanzaría el ${fmtDate(c.fechaProyeccion)}.`)
        : 'Define un ritmo diario mayor que cero para proyectar la fecha de llegada a la meta.';
    box.innerHTML = `
      <div class="firmas-progress-head"><strong>${pct1(c.avance)}</strong><span>${estado}</span></div>
      <div class="sup-bar firmas-bar"><span style="width:${clamp(c.avance, 0, 100)}%"></span></div>
      <div class="firmas-mini-grid">
        <div><span>Válidas estimadas</span><strong>${fmt(c.validas)}</strong></div>
        <div><span>Faltan</span><strong>${fmt(c.faltan)}</strong></div>
        <div><span>Días restantes</span><strong>${fmt(c.dias)}</strong></div>
        <div><span>Ritmo requerido</span><strong>${fmt(c.porDia)}/día</strong></div>
      </div>
      <p class="meta">${projection}</p>
      <p class="meta">Guardado automáticamente en este navegador. La tasa de validez es un supuesto editable; la certificación oficial la expide la Registraduría.</p>
    `;
  }

  function renderBase(){
    const box = $('firmas-base-result');
    if(!box) return;
    const c = calc();
    const total = readSup().length;
    const potential = Math.round(total * state.validez / 100);
    const coverage = c.target > 0 ? potential / c.target * 100 : 0;
    const gap = Math.max(0, c.target - potential);
    const extraPeople = state.validez > 0 ? Math.ceil(gap / (state.validez / 100)) : gap;
    box.innerHTML = `
      <div class="firmas-compare">
        <div class="firmas-compare-item"><span>Simpatizantes registrados</span><strong>${fmt(total)}</strong><small>base de contacto, no firmas</small></div>
        <div class="firmas-compare-item"><span>Potencial de firmas válidas</span><strong>${fmt(potential)}</strong><small>si todos firman y la validez es ${state.validez}%</small></div>
        <div class="firmas-compare-item"><span>Cobertura de la meta</span><strong>${pct1(coverage)}</strong><small>${fmt(gap)} firmas faltantes</small></div>
        <div class="firmas-compare-item"><span>Personas adicionales</span><strong>${fmt(extraPeople)}</strong><small>para cubrir el faltante con la misma validez</small></div>
      </div>
      <p class="meta"><strong>Advertencia:</strong> un simpatizante registrado no es una firma. La firma exige formulario, nombre, cédula y firma manuscrita, y solo vale si la persona está en el censo y la Registraduría la valida. Usa esta comparación para planear, no para reportar firmas oficiales.</p>
    `;
  }

  function renderTerritorio(){
    const box = $('firmas-territorio');
    if(!box) return;
    const rows = territorios();
    const totalCenso = rows.reduce((a,r) => a + r.censo, 0);
    const totalMeta = rows.reduce((a,r) => a + r.meta, 0);
    const totalSup = rows.reduce((a,r) => a + r.sup, 0);
    const covTotal = totalMeta > 0 ? totalSup / totalMeta * 100 : 0;
    box.innerHTML = `
      <div class="sup-table-wrap">
        <table class="sup-table firmas-table">
          <thead><tr>
            <th>Localidad</th><th class="num">Censo</th><th class="num">Peso</th><th class="num">Meta</th><th class="num">Simpatizantes (voto)</th><th>Cobertura</th><th>Prioridad</th>
          </tr></thead>
          <tbody>
            ${rows.map(r => {
              const cov = r.meta > 0 ? r.sup / r.meta * 100 : 0;
              const p = priorityFor(r);
              return `<tr>
                <td><span class="loc-dot" style="background:${r.color}"></span>${r.numero}. ${esc(r.nombre)}</td>
                <td class="num">${fmt(r.censo)}</td>
                <td class="num">${pct1(r.peso)}</td>
                <td class="num">${fmt(r.meta)}</td>
                <td class="num">${fmt(r.sup)}</td>
                <td><div class="sup-bar"><span style="width:${clamp(cov,0,100)}%"></span></div><span class="meta">${r.meta ? pct1(cov) : '—'}</span></td>
                <td><span class="firmas-prio ${p.cls}">${p.label}</span></td>
              </tr>`;
            }).join('')}
            <tr>
              <td><strong>Total Bogotá</strong></td>
              <td class="num"><strong>${fmt(totalCenso)}</strong></td>
              <td class="num">100.0%</td>
              <td class="num"><strong>${fmt(totalMeta)}</strong></td>
              <td class="num"><strong>${fmt(totalSup)}</strong></td>
              <td><div class="sup-bar"><span style="width:${clamp(covTotal,0,100)}%"></span></div><span class="meta">${pct1(covTotal)}</span></td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="meta">La meta territorial se reparte según el peso de cada localidad en el censo. Si una localidad tiene muchos simpatizantes pero poca meta, puede aportar a otras; si tiene poca base y mucha meta, requiere refuerzo de campo.</p>
    `;
  }

  function renderUmbral(){
    const c = calc();
    const fBox = $('firmas-umbral-firmas');
    if(fBox) fBox.innerHTML = `<strong>${fmt(c.min)}</strong><span>firmas mínimas con divisor ${state.divisor} (máx. ${fmt(F.topeFirmas)})</span>`;
    const vBox = $('firmas-umbral-votos');
    if(vBox) vBox.innerHTML = `<strong>No aplica</strong><span>El 3% no es requisito para asignar curules en el Concejo de Bogotá</span>`;

    const ej = $('firmas-umbral-ejemplo');
    if(!ej) return;
    const IA = D.ia && D.ia.meta;
    const participacion = IA ? num(IA.participacionDefault) : 49.5;
    const validez = IA ? num(IA.validezDefault) : 94.1;
    const votosValidos = state.censo * participacion / 100 * validez / 100;
    const cuociente = votosValidos / num(F.curulesCifra);
    const pctCuociente = 100 / num(F.curulesCifra);
    const tresPorCiento = votosValidos * 0.03;
    const e = F.umbral.ejemplo2023;
    ej.innerHTML = `
      <div class="sup-table-wrap">
        <table class="sup-table firmas-table">
          <thead><tr><th>Concepto</th><th>Regla</th><th>Aplica al Concejo</th><th class="num">Referencia 2027</th></tr></thead>
          <tbody>
            <tr><td><strong>Firmas para inscribir el GSC</strong></td><td>20% × (censo ÷ curules), máximo 50.000</td><td>Sí, para inscribir</td><td class="num">${fmt(c.min)} firmas</td></tr>
            <tr><td><strong>Umbral electoral del 3%</strong></td><td>3% de los votos válidos</td><td>No</td><td class="num">No aplica</td></tr>
            <tr><td><strong>Cuociente electoral</strong></td><td>Votos válidos ÷ ${F.curulesCifra} curules</td><td>Sí, como referencia</td><td class="num">${fmt(cuociente)} votos (${pct2(pctCuociente)})</td></tr>
            <tr><td><strong>Curul de oposición</strong></td><td>Segunda votación a la Alcaldía</td><td>Sí, pero aparte</td><td class="num">1 curul</td></tr>
          </tbody>
        </table>
      </div>
      <p class="meta" style="margin-top:12px">
        <strong>Ejemplo 2023:</strong> ${esc(e.lista)} obtuvo ${fmt(e.votos)} votos (${pct2(e.porcentaje)} de los votos válidos) y ${e.curules} curul. Eso confirma que, en el Concejo, una lista puede obtener curul por debajo del 3%. El 3% no es el umbral que decide esta elección.
      </p>
      <p class="meta">
        <strong>Lectura del cuociente:</strong> con la proyección actual (censo ${fmt(state.censo)}, participación ${pct1(participacion)}, validez ${pct1(validez)}), los votos válidos serían ${fmt(votosValidos)}. El cuociente de ${F.curulesCifra} curules es ${fmt(cuociente)} votos, equivalente a ${pct2(pctCuociente)}. Si existiera un umbral del 3%, exigiría ${fmt(tresPorCiento)} votos; no es el caso del Concejo. La última curul puede asignarse con un residuo menor, como ocurrió en 2023.
      </p>
      <p class="meta">${esc(F.umbral.nota)}</p>
    `;
  }

  function renderLectura(){
    const box = $('firmas-lectura');
    if(!box) return;
    const c = calc();
    const sup = readSup().length;
    const potential = Math.round(sup * state.validez / 100);
    const coverage = c.target > 0 ? potential / c.target * 100 : 0;
    const rows = territorios();
    const topCenso = rows.slice(0, 3).map(r => r.nombre).join(', ');
    const topSup = [...rows].sort((a,b) => b.sup - a.sup).slice(0, 3).filter(r => r.sup > 0).map(r => r.nombre).join(', ');
    const items = [];
    items.push(`<li><strong>Meta:</strong> el mínimo legal es ${fmt(c.min)} firmas y la meta recomendada es ${fmt(c.target)}. La diferencia de ${fmt(Math.max(0, c.target - c.min))} firmas es el colchón para rechazos, datos ilegibles, duplicados y personas fuera del censo.</li>`);
    items.push(`<li><strong>Tiempo:</strong> quedan ${fmt(c.dias)} días hasta el cierre de firmas del 31 de julio de 2027. Si la meta se aborda desde hoy, se requieren ${fmt(c.porDia)} firmas válidas equivalentes por día. El ritmo declarado es ${fmt(state.ritmo)} firmas/día.</li>`);
    if(state.recolectadas > 0){
      items.push(`<li><strong>Avance:</strong> hay ${fmt(state.recolectadas)} firmas recolectadas; con una validez estimada de ${state.validez}% equivalen a ${fmt(c.validas)}. El avance sobre la meta es ${pct1(c.avance)} y faltan ${fmt(c.faltan)}.</li>`);
    } else {
      items.push(`<li><strong>Avance:</strong> aún no hay firmas reportadas en esta herramienta. El primer paso operativo es registrar el comité y empezar la recolección con formularios oficiales.</li>`);
    }
    items.push(`<li><strong>Base de simpatizantes:</strong> hay ${fmt(sup)} personas registradas. Si todas firmaran y la validez fuera ${state.validez}%, cubrirían ${pct1(coverage)} de la meta. Es un potencial, no un hecho: un simpatizante no es una firma.</li>`);
    items.push(`<li><strong>Territorio:</strong> las localidades con mayor peso en el censo son ${esc(topCenso)}. ${topSup ? `La base de simpatizantes se concentra en ${esc(topSup)}.` : 'Todavía no hay simpatizantes registrados por localidad.'} Compara esa concentración con la meta territorial para detectar huecos de trabajo de campo.</li>`);
    items.push(`<li><strong>Riesgo de calendario:</strong> el censo electoral definitivo se conforma a partir del 30 de septiembre de 2027, después del cierre de firmas, y la certificación de firmas válidas es hasta el 20 de septiembre. Un mínimo calculado con el censo proyectado puede cambiar; el margen protege ese riesgo.</li>`);
    items.push(`<li><strong>Umbral:</strong> no confundir el requisito de firmas con el 3%. En el Concejo de Bogotá no hay umbral del 3%; la cifra repartidora y la curul de oposición son otra discusión. Para la ruta por firmas, el requisito es el 20% del censo dividido entre curules, con tope de 50.000.</li>`);
    box.innerHTML = `<ul class="firmas-lectura">${items.join('')}</ul>`;
  }

  function renderDynamic(){
    renderKpis();
    renderCalc();
    renderAvance();
    renderBase();
    renderTerritorio();
    renderUmbral();
    renderLectura();
  }

  function syncInputs(){
    const set = (id, value) => {
      const el = $(id);
      if(el && String(el.value) !== String(value)) el.value = value;
    };
    set('firmas-censo', state.censo);
    set('firmas-divisor', state.divisor);
    set('firmas-margen', state.margen);
    set('firmas-recolectadas', state.recolectadas);
    set('firmas-validez', state.validez);
    set('firmas-ritmo', state.ritmo);
    const mv = $('firmas-margen-val');
    if(mv) mv.textContent = state.margen + '%';
  }

  function exportCsv(){
    const rows = territorios();
    const totalCenso = rows.reduce((a,r) => a + r.censo, 0);
    const head = ['Localidad','Censo electoral','Peso censo (%)','Meta de firmas','Simpatizantes por localidad de voto','Cobertura (%)','Prioridad'];
    const cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const data = rows.map(r => {
      const cov = r.meta > 0 ? r.sup / r.meta * 100 : 0;
      const p = priorityFor(r);
      return [r.nombre, r.censo, (totalCenso > 0 ? r.censo / totalCenso * 100 : 0).toFixed(1), r.meta, r.sup, cov.toFixed(1), p.label];
    });
    const csv = '\uFEFF' + [head].concat(data).map(row => row.map(cell).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plan-firmas-concejo-bogota-2027.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const censoInput = $('firmas-censo');
  if(censoInput){
    censoInput.addEventListener('input', e => {
      const v = Math.round(num(e.target.value));
      if(v > 0){ state.censo = v; saveState(); renderDynamic(); }
    });
    censoInput.addEventListener('change', e => {
      const v = Math.round(num(e.target.value));
      state.censo = v > 0 ? v : DEFAULTS.censo;
      saveState(); syncInputs(); renderDynamic();
    });
  }

  const divisorSel = $('firmas-divisor');
  if(divisorSel) divisorSel.addEventListener('change', e => {
    state.divisor = num(e.target.value) === 44 ? 44 : 45;
    saveState(); syncInputs(); renderDynamic();
  });

  const margenInput = $('firmas-margen');
  if(margenInput) margenInput.addEventListener('input', e => {
    state.margen = clamp(Math.round(num(e.target.value)), 0, 40);
    saveState();
    const mv = $('firmas-margen-val');
    if(mv) mv.textContent = state.margen + '%';
    renderDynamic();
  });

  const recolectadasInput = $('firmas-recolectadas');
  if(recolectadasInput){
    recolectadasInput.addEventListener('input', e => {
      state.recolectadas = Math.max(0, Math.round(num(e.target.value)));
      saveState(); renderDynamic();
    });
    recolectadasInput.addEventListener('change', e => {
      state.recolectadas = Math.max(0, Math.round(num(e.target.value)));
      saveState(); syncInputs(); renderDynamic();
    });
  }

  const validezInput = $('firmas-validez');
  if(validezInput){
    validezInput.addEventListener('input', e => {
      const v = Math.round(num(e.target.value));
      if(v >= 1 && v <= 100){ state.validez = v; saveState(); renderDynamic(); }
    });
    validezInput.addEventListener('change', e => {
      state.validez = clamp(Math.round(num(e.target.value)) || DEFAULTS.validez, 1, 100);
      saveState(); syncInputs(); renderDynamic();
    });
  }

  const ritmoInput = $('firmas-ritmo');
  if(ritmoInput){
    ritmoInput.addEventListener('input', e => {
      state.ritmo = Math.max(0, Math.round(num(e.target.value)));
      saveState(); renderDynamic();
    });
    ritmoInput.addEventListener('change', e => {
      state.ritmo = Math.max(0, Math.round(num(e.target.value)));
      saveState(); syncInputs(); renderDynamic();
    });
  }

  const resetBtn = $('firmas-reset');
  if(resetBtn) resetBtn.addEventListener('click', () => {
    if(!confirm('¿Reiniciar el avance de firmas guardado en este navegador?')) return;
    state.recolectadas = 0;
    state.ritmo = DEFAULTS.ritmo;
    saveState();
    syncInputs();
    renderDynamic();
  });

  const exportBtn = $('firmas-export');
  if(exportBtn) exportBtn.addEventListener('click', exportCsv);

  window.addEventListener('storage', e => {
    if(!e.key || e.key === SUP_KEY){
      renderBase();
      renderTerritorio();
      renderLectura();
    }
    if(!e.key || e.key === FIRM_KEY){
      state = readState();
      syncInputs();
      renderDynamic();
    }
  });

  const calcForm = $('firmas-calc-form');
  if(calcForm) calcForm.addEventListener('submit', e => e.preventDefault());
  const avanceForm = $('firmas-avance-form');
  if(avanceForm) avanceForm.addEventListener('submit', e => e.preventDefault());

  syncInputs();
  renderStatic();
  renderDynamic();
})();

// ============================================================
// CENTRO DE DIFUSIÓN - enlace público, redes e instalación
// ============================================================
(function(){
  const D = window.APP_DATA;
  const DF = D && D.difusion;
  const section = document.getElementById('difusion');
  if(!DF || !section) return;

  const $ = (id) => document.getElementById(id);
  const DIF_KEY = 'kv_difusion_v1';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  let feedbackTimer = null;
  let toastTimer = null;

  function defaultBase(){
    if(location.protocol === 'file:') return '';
    try {
      const host = location.hostname;
      if(host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') return '';
      return new URL('.', location.href).href;
    } catch(e){ return ''; }
  }
  function readCfg(){
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(DIF_KEY) || '{}') || {}; } catch(e){}
    return {
      whatsapp: String(raw.whatsapp || DF.whatsapp || '').replace(/\D/g, ''),
      base: typeof raw.base === 'string' ? raw.base : defaultBase(),
      mensaje: (typeof raw.mensaje === 'string' && raw.mensaje.trim()) ? raw.mensaje : DF.mensaje
    };
  }
  let cfg = readCfg();

  function saveCfg(){
    try { localStorage.setItem(DIF_KEY, JSON.stringify(cfg)); } catch(e){}
  }
  function normalizeWa(v){
    let d = String(v || '').replace(/\D/g, '');
    if(d.length === 10 && d.charAt(0) === '3') d = '57' + d;
    return d;
  }
  function waOk(){ return cfg.whatsapp.length >= 10 && cfg.whatsapp.length <= 15; }
  function normalizeBase(v){
    let s = String(v || '').trim();
    if(!s) return '';
    if(!/^https?:\/\//i.test(s)) s = 'https://' + s;
    try {
      const u = new URL(s);
      u.hash = '';
      u.search = '';
      let path = u.pathname;
      if(/\/[^/]*\.[a-z0-9]+$/i.test(path)) path = path.replace(/\/[^/]*$/, '/');
      if(!path.endsWith('/')) path += '/';
      return u.origin + path;
    } catch(e){ return ''; }
  }
  function baseOk(){
    const base = normalizeBase(cfg.base);
    return !!base && !/localhost|127\.0\.0\.1|\[::1\]|file:/i.test(base);
  }
  function linkFor(ref){
    const base = normalizeBase(cfg.base);
    if(!base) return '';
    try {
      const u = new URL('registro.html', base);
      if(waOk()) u.searchParams.set('wa', cfg.whatsapp);
      if(ref) u.searchParams.set('ref', ref);
      return u.href;
    } catch(e){ return ''; }
  }
  function fullText(link){
    const msg = String(cfg.mensaje || '').trim();
    return msg + (link ? '\n\n' + link : '');
  }
  function notify(msg, type){
    const el = $('difusion-feedback');
    if(el && section.classList.contains('active')){
      el.textContent = msg;
      el.className = 'difusion-feedback ' + (type || 'ok');
      el.hidden = false;
      if(feedbackTimer) clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => { el.hidden = true; }, 3400);
      return;
    }
    let toast = $('kv-toast');
    if(!toast){
      toast = document.createElement('div');
      toast.id = 'kv-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.className = 'kv-toast ' + (type || 'ok');
    toast.hidden = false;
    if(toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4600);
  }
  async function copyText(text){
    if(!text) return false;
    try { await navigator.clipboard.writeText(text); return true; } catch(e){}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch(e){}
    ta.remove();
    return ok;
  }

  function renderStatus(){
    const box = $('difusion-status');
    if(!box) return;
    const base = normalizeBase(cfg.base);
    const items = [];
    if(waOk()) items.push({ t:'ok', text:'WhatsApp configurado: +' + cfg.whatsapp });
    else items.push({ t:'warn', text:'Falta el WhatsApp de la campaña. Sin ese número, el formulario no puede enviarte los registros.' });
    if(baseOk()) items.push({ t:'ok', text:'URL pública: ' + base });
    else items.push({ t:'warn', text:'Falta una URL pública. Un enlace localhost o de archivo no funciona en otros celulares.' });
    box.innerHTML = items.map(i => `<div class="difusion-status-item ${i.t}">${esc(i.text)}</div>`).join('');
  }
  function renderChannels(){
    const box = $('difusion-channels');
    if(!box) return;
    box.innerHTML = DF.canales.map(c => {
      const link = linkFor(c.id);
      const disabled = link ? '' : ' disabled';
      return `<div class="difusion-channel">
        <span class="difusion-channel-badge ${esc(c.id)}">${esc(c.badge)}</span>
        <div class="difusion-channel-info"><strong>${esc(c.nombre)}</strong><span>${esc(c.detalle)}</span></div>
        <button type="button" class="ia-btn" data-canal="${esc(c.id)}"${disabled}>${esc(c.accion)}</button>
      </div>`;
    }).join('');
  }
  function renderLink(){
    const link = linkFor('general');
    const input = $('difusion-link');
    if(input) input.value = link;
    const meta = $('difusion-link-meta');
    if(meta){
      if(!link){
        meta.innerHTML = '<span class="difusion-mini warn">Completa la configuración para generar el enlace.</span>';
      } else if(!baseOk()){
        meta.innerHTML = '<span class="difusion-mini warn">Enlace local. Publícalo en internet antes de compartirlo.</span>';
      } else if(!waOk()){
        meta.innerHTML = '<span class="difusion-mini ok">Enlace generado</span><span class="difusion-mini warn">Sin WhatsApp: el formulario solo permitirá copiar los datos.</span>';
      } else {
        meta.innerHTML = '<span class="difusion-mini ok">Enlace listo</span><span>Los registros llegarán a +' + esc(cfg.whatsapp) + '.</span>';
      }
    }
    const prev = $('difusion-preview-text');
    if(prev) prev.textContent = fullText(link);
    renderChannels();
    renderPublishWarning();
    updateInstall();
  }
  function renderTemplates(){
    const box = $('difusion-templates');
    if(!box) return;
    box.innerHTML = DF.plantillas.map((p, i) => `<button type="button" class="difusion-template" data-plantilla="${i}">${esc(p.nombre)}</button>`).join('');
  }
  function renderPublishSteps(){
    const box = $('difusion-publish-steps');
    if(box) box.innerHTML = DF.publicacion.map(s => `<li>${esc(s)}</li>`).join('');
  }
  function renderPublishWarning(){
    const box = $('difusion-publish-warning');
    if(!box) return;
    if(baseOk()){
      box.className = 'difusion-warning ok';
      box.innerHTML = '<strong>Enlace público listo.</strong> Compártelo con confianza. Si cambias de dominio, actualiza la URL base para que el formulario siga funcionando.';
    } else {
      box.className = 'difusion-warning warn';
      box.innerHTML = '<strong>Este enlace aún no es público.</strong> Publica la carpeta en un hosting estático, abre la URL publicada y pégala en “URL pública de la aplicación”. Mientras siga en localhost o como archivo, el enlace no funcionará en otros celulares.';
    }
  }
  function updateInstall(){
    const btn = $('difusion-install');
    const st = $('difusion-install-status');
    const hero = $('hero-install');
    if(!btn || !st) return;
    const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    if(standalone){
      btn.disabled = true;
      btn.textContent = 'Aplicación instalada';
      st.textContent = 'Ya estás usando la app instalada.';
      if(hero) hero.hidden = true;
      return;
    }
    if(hero){
      hero.hidden = false;
      hero.textContent = 'Instalar app';
    }
    if(location.protocol === 'file:'){
      btn.disabled = false;
      btn.textContent = 'Cómo instalar';
      st.textContent = 'Estás abriendo el archivo directamente (file://). Así el navegador no permite instalar. Ejecuta INICIAR.bat en la carpeta de la app.';
      return;
    }
    const can = !!(window.KV_PWA && window.KV_PWA.canInstall && window.KV_PWA.canInstall());
    btn.disabled = false;
    btn.textContent = can ? 'Instalar aplicación' : 'Cómo instalar';
    st.textContent = can ? 'Lista para instalar en este equipo.' : 'La instalación automática no está disponible todavía. Al pulsar el botón verás los pasos manuales.';
  }
  function syncInputs(){
    const wa = $('difusion-wa');
    if(wa) wa.value = cfg.whatsapp;
    const base = $('difusion-base');
    if(base) base.value = cfg.base;
    const msg = $('difusion-mensaje');
    if(msg) msg.value = cfg.mensaje;
  }
  function shareChannel(id){
    const c = DF.canales.find(x => x.id === id);
    if(!c) return;
    if(!baseOk()){
      notify('Primero publica la app y configura la URL pública. Un enlace localhost no funciona en otros celulares.', 'warn');
      return;
    }
    const link = linkFor(id);
    if(!link){ notify('No se pudo generar el enlace. Revisa la URL pública.', 'warn'); return; }
    const text = fullText(link);
    const msg = String(cfg.mensaje || '').trim();
    let url = '';
    if(c.tipo === 'wa') url = 'https://wa.me/?text=' + encodeURIComponent(text);
    else if(c.tipo === 'facebook') url = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link) + '&quote=' + encodeURIComponent(msg);
    else if(c.tipo === 'x') url = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(msg) + '&url=' + encodeURIComponent(link);
    else if(c.tipo === 'telegram') url = 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(msg);
    else if(c.tipo === 'email') url = 'mailto:?subject=' + encodeURIComponent('Violeta Mendoza Sarabia · Concejo de Bogotá 2027') + '&body=' + encodeURIComponent(text);
    if(url){ window.open(url, '_blank', 'noopener'); return; }
    copyText(text).then(ok => {
      notify(ok ? 'Mensaje y enlace copiados. Pégalos en ' + c.nombre + '.' : 'No se pudo copiar. Selecciona el enlace y cópialo manualmente.', ok ? 'ok' : 'warn');
    });
  }

  const waInput = $('difusion-wa');
  if(waInput){
    waInput.addEventListener('input', e => {
      cfg.whatsapp = normalizeWa(e.target.value);
      saveCfg();
      renderStatus();
      renderLink();
    });
    waInput.addEventListener('change', e => {
      cfg.whatsapp = normalizeWa(e.target.value);
      e.target.value = cfg.whatsapp;
      saveCfg();
      renderStatus();
      renderLink();
    });
  }
  const baseInput = $('difusion-base');
  if(baseInput){
    baseInput.addEventListener('input', e => {
      cfg.base = e.target.value;
      saveCfg();
      renderStatus();
      renderLink();
    });
    baseInput.addEventListener('change', e => {
      cfg.base = normalizeBase(e.target.value);
      e.target.value = cfg.base;
      saveCfg();
      renderStatus();
      renderLink();
    });
  }
  const msgInput = $('difusion-mensaje');
  if(msgInput){
    msgInput.addEventListener('input', e => {
      cfg.mensaje = e.target.value;
      saveCfg();
      renderLink();
    });
  }

  const saveBtn = $('difusion-save');
  if(saveBtn) saveBtn.addEventListener('click', () => {
    cfg.whatsapp = normalizeWa(cfg.whatsapp);
    cfg.base = normalizeBase(cfg.base);
    saveCfg();
    syncInputs();
    renderStatus();
    renderLink();
    notify('Configuración guardada en este navegador.', 'ok');
  });

  const resetMsg = $('difusion-reset-msg');
  if(resetMsg) resetMsg.addEventListener('click', () => {
    cfg.mensaje = DF.mensaje;
    saveCfg();
    syncInputs();
    renderLink();
    notify('Mensaje restablecido.', 'ok');
  });

  const copyBtn = $('difusion-copy');
  if(copyBtn) copyBtn.addEventListener('click', async () => {
    const link = linkFor('general');
    if(!link){ notify('Completa la URL pública y el WhatsApp para generar el enlace.', 'warn'); return; }
    if(!baseOk()){ notify('El enlace es local. Publícalo antes de compartirlo.', 'warn'); return; }
    const ok = await copyText(link);
    notify(ok ? 'Enlace copiado. Ya puedes pegarlo en WhatsApp o en tus redes.' : 'No se pudo copiar el enlace.', ok ? 'ok' : 'warn');
  });

  const openBtn = $('difusion-open');
  if(openBtn) openBtn.addEventListener('click', () => {
    const link = linkFor('general');
    window.open(link || 'registro.html', '_blank', 'noopener');
  });

  const nativeBtn = $('difusion-native');
  if(nativeBtn) nativeBtn.addEventListener('click', async () => {
    const link = linkFor('general');
    if(!link){ notify('Primero configura la URL pública.', 'warn'); return; }
    if(!baseOk()){ notify('El enlace es local. Publícalo antes de compartirlo.', 'warn'); return; }
    const data = { title: 'Violeta Mendoza Sarabia · Concejo de Bogotá 2027', text: String(cfg.mensaje || '').trim(), url: link };
    if(navigator.share){
      try { await navigator.share(data); return; } catch(e){}
    }
    const ok = await copyText(fullText(link));
    notify(ok ? 'Mensaje copiado. Pégalo en la red que quieras.' : 'No se pudo compartir.', ok ? 'ok' : 'warn');
  });

  const channels = $('difusion-channels');
  if(channels) channels.addEventListener('click', e => {
    const btn = e.target.closest('button[data-canal]');
    if(!btn) return;
    shareChannel(btn.dataset.canal);
  });

  const templates = $('difusion-templates');
  if(templates) templates.addEventListener('click', e => {
    const btn = e.target.closest('button[data-plantilla]');
    if(!btn) return;
    const p = DF.plantillas[Number(btn.dataset.plantilla)];
    if(!p) return;
    cfg.mensaje = p.texto;
    saveCfg();
    syncInputs();
    renderLink();
    notify('Plantilla aplicada. Puedes editarla antes de compartir.', 'ok');
  });

  async function handleInstall(){
    if(location.protocol === 'file:'){
      notify('Cierra esta pestaña y ejecuta INICIAR.bat (está en la carpeta de la app). Ese archivo abre la aplicación en Chrome o Edge desde 127.0.0.1, que sí permite instalarla.', 'warn');
      return;
    }
    if(!(window.KV_PWA && window.KV_PWA.promptInstall)){
      notify('Este navegador no permite la instalación automática. Abre la app en Chrome o Edge y usa el menú → Instalar aplicación.', 'warn');
      return;
    }
    if(!window.KV_PWA.canInstall()){
      notify('Usa el menú del navegador (los tres puntos) → Instalar aplicación o Instalar esta página como aplicación. En Edge: Aplicaciones → Instalar este sitio como aplicación.', 'warn');
      return;
    }
    const ok = await window.KV_PWA.promptInstall();
    notify(ok ? 'Aplicación instalada.' : 'La instalación no se completó.', ok ? 'ok' : 'warn');
    updateInstall();
  }
  const installBtn = $('difusion-install');
  if(installBtn) installBtn.addEventListener('click', handleInstall);
  const heroInstall = $('hero-install');
  if(heroInstall) heroInstall.addEventListener('click', handleInstall);

  window.addEventListener('kv-installable', updateInstall);
  window.addEventListener('kv-installed', updateInstall);
  window.addEventListener('storage', e => {
    if(!e.key || e.key === DIF_KEY){
      cfg = readCfg();
      syncInputs();
      renderStatus();
      renderLink();
    }
  });

  // ---------- Respaldo completo ----------
  const BACKUP_KEYS = [
    'kv_agenda_propuestas_v1',
    'kv_simpatizantes_v1',
    'kv_meta_simpatizantes_v1',
    'kv_equipo_estructura_v1',
    'kv_ia_bitacora_v1',
    'kv_firmas_avance_v1',
    'kv_ediles_barrios_v1',
    'kv_ediles_lideres_v1',
    DIF_KEY
  ];
  const BACKUP_META_KEY = 'kv_respaldo_meta_v1';

  function backupStatus(type, text){
    const box = $('difusion-backup-status');
    if(!box) return;
    box.innerHTML = '';
    const item = document.createElement('div');
    item.className = 'difusion-status-item ' + type;
    item.textContent = text;
    box.appendChild(item);
  }
  function backupMeta(){
    const el = $('difusion-backup-meta');
    if(!el) return;
    try {
      const m = JSON.parse(localStorage.getItem(BACKUP_META_KEY) || '{}') || {};
      el.textContent = m.fecha ? 'Último respaldo descargado: ' + m.fecha + ' · ' + (m.registros || 0) + (Number(m.registros) === 1 ? ' simpatizante.' : ' simpatizantes.') : 'Aún no has descargado un respaldo en este equipo.';
    } catch(e){ el.textContent = ''; }
  }
  function todayLabel(){
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function downloadBackup(){
    const data = {};
    BACKUP_KEYS.forEach(k => {
      const v = localStorage.getItem(k);
      if(v != null){
        try { data[k] = JSON.parse(v); } catch(e){ data[k] = v; }
      }
    });
    const sups = Array.isArray(data['kv_simpatizantes_v1']) ? data['kv_simpatizantes_v1'].length : 0;
    const payload = {
      app: 'Violeta Mendoza Sarabia 2027',
      version: 1,
      exportado: new Date().toISOString(),
      simpatizantes: sups,
      data
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'respaldo-campana-violeta-2027-' + todayLabel() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    try {
      localStorage.setItem(BACKUP_META_KEY, JSON.stringify({ fecha: new Date().toLocaleString('es-CO'), registros: sups }));
    } catch(e){}
    backupMeta();
    backupStatus('ok', 'Respaldo descargado con ' + sups + (sups === 1 ? ' simpatizante' : ' simpatizantes') + ' y la configuración de la campaña.');
  }
  function mergeSimpatizantes(incoming){
    if(!Array.isArray(incoming) || !incoming.length) return 0;
    let current = [];
    try { current = JSON.parse(localStorage.getItem('kv_simpatizantes_v1') || '[]') || []; } catch(e){ current = []; }
    if(!Array.isArray(current)) current = [];
    const normDoc = (v) => String(v || '').replace(/\D/g, '');
    const normTel = (v) => String(v || '').replace(/\D/g, '');
    const seenId = new Set(current.map(s => s.id));
    const seenDoc = new Set(current.map(s => normDoc(s.documento)).filter(Boolean));
    const seenTel = new Set(current.map(s => normTel(s.telefono)).filter(Boolean));
    let added = 0;
    incoming.forEach(s => {
      if(!s || typeof s !== 'object' || !s.nombre) return;
      const doc = normDoc(s.documento);
      const tel = normTel(s.telefono);
      if((s.id && seenId.has(s.id)) || (doc && seenDoc.has(doc)) || (tel && seenTel.has(tel))) return;
      current.push(s);
      if(s.id) seenId.add(s.id);
      if(doc) seenDoc.add(doc);
      if(tel) seenTel.add(tel);
      added++;
    });
    if(added){
      try { localStorage.setItem('kv_simpatizantes_v1', JSON.stringify(current)); } catch(e){}
    }
    return added;
  }
  function restoreBackup(file){
    const reader = new FileReader();
    reader.onload = () => {
      let payload;
      try { payload = JSON.parse(String(reader.result || '{}')); }
      catch(e){ backupStatus('warn', 'El archivo no es un respaldo válido de esta aplicación.'); return; }
      const data = payload && payload.data;
      if(!data || typeof data !== 'object'){ backupStatus('warn', 'El archivo no contiene datos de la campaña.'); return; }
      const sups = data['kv_simpatizantes_v1'];
      const total = Array.isArray(sups) ? sups.length : 0;
      if(!confirm('Se restaurará el respaldo con ' + total + ' simpatizantes. Los registros actuales no se borran: los que ya existan se conservan y se agregan los nuevos. ¿Continuar?')) return;
      let added = 0;
      BACKUP_KEYS.forEach(k => {
        if(k === 'kv_simpatizantes_v1') return;
        if(data[k] == null) return;
        try { localStorage.setItem(k, JSON.stringify(data[k])); } catch(e){}
      });
      added = mergeSimpatizantes(sups);
      backupStatus('ok', 'Respaldo restaurado. Se agregaron ' + added + ' simpatizantes nuevos. Recargando la aplicación...');
      setTimeout(() => location.reload(), 900);
    };
    reader.onerror = () => backupStatus('warn', 'No se pudo leer el archivo. Inténtalo de nuevo.');
    reader.readAsText(file);
  }
  const backupExport = $('difusion-backup-export');
  if(backupExport) backupExport.addEventListener('click', downloadBackup);
  const backupImport = $('difusion-backup-import');
  const backupFile = $('difusion-backup-file');
  if(backupImport && backupFile){
    backupImport.addEventListener('click', () => backupFile.click());
    backupFile.addEventListener('change', () => {
      const f = backupFile.files && backupFile.files[0];
      if(f) restoreBackup(f);
      backupFile.value = '';
    });
  }
  backupMeta();

  syncInputs();
  renderStatus();
  renderTemplates();
  renderPublishSteps();
  renderLink();
})();

// Identidad visual: copiar códigos de color al portapapeles
(function(){
  const swatches = document.querySelectorAll('.idv-swatch[data-hex]');
  if(!swatches.length) return;

  function fallbackCopy(text){
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch(e){}
    ta.remove();
  }

  swatches.forEach(btn => {
    btn.addEventListener('click', () => {
      const hex = btn.getAttribute('data-hex') || '';
      if(!hex) return;
      try {
        if(navigator.clipboard && navigator.clipboard.writeText){
          navigator.clipboard.writeText(hex).catch(() => fallbackCopy(hex));
        } else {
          fallbackCopy(hex);
        }
      } catch(e){
        fallbackCopy(hex);
      }
      const hexEl = btn.querySelector('.idv-swatch-hex');
      const original = hexEl ? hexEl.textContent : '';
      btn.classList.add('copied');
      if(hexEl) hexEl.textContent = '¡Copiado!';
      setTimeout(() => {
        btn.classList.remove('copied');
        if(hexEl) hexEl.textContent = original;
      }, 1400);
    });
  });
})();
