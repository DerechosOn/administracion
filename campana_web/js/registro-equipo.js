// Formulario público de registro de equipo · Violeta Mendoza Sarabia · Concejo de Bogotá 2027
// Guarda el registro en este dispositivo (localStorage) y arma el mensaje para enviarlo por WhatsApp.
(function(){
  const D = window.APP_DATA;
  if(!D) return;

  const REQ_KEY = 'kv_equipo_solicitudes_v1';
  const DIF_KEY = 'kv_difusion_v1';
  const TIPOS = (D.equipo && D.equipo.tipos) || ['Candidato/a','Gerente de campaña','Estratega político','Estratega digital','Programático/a','Coordinador/a','Voluntario/a','Otro'];
  const COORD = (D.equipo && D.equipo.coordinaciones) || ['Territorio y localidades','Juventud','Mujeres y equidad de género','Comunidades y población diversa','Comunicaciones','Redes sociales','Voluntariado','Organización y logística','Agenda y eventos','Formación','Financiación','Datos y tecnología','Testigos electorales','Sector empresarial','Sector sindical','Otro'];
  const params = new URLSearchParams(location.search);
  const ref = String(params.get('ref') || '').trim().slice(0, 40);
  const refNames = {
    whatsapp: 'WhatsApp', equipo: 'Equipo de campaña', facebook: 'Facebook', instagram: 'Instagram',
    x: 'X / Twitter', telegram: 'Telegram', tiktok: 'TikTok', email: 'Correo', general: 'Enlace directo'
  };

  const $ = (id) => document.getElementById(id);
  const form = $('eqr-form');
  const localWarning = $('eqr-local-warning');
  const statusBox = $('eqr-form-status');
  const success = $('eqr-success');
  const card = $('eqr-card');

  const els = {
    nombre: $('eqr-nombre'), profesion: $('eqr-profesion'), tipo: $('eqr-tipo'),
    coord: $('eqr-coord'), coordWrap: $('eqr-coord-wrap'),
    coordOtro: $('eqr-coord-otro'), coordOtroWrap: $('eqr-coord-otro-wrap'),
    otro: $('eqr-otro'), otroWrap: $('eqr-otro-wrap'), cel: $('eqr-cel'),
    email: $('eqr-email'), consent: $('eqr-consent'), web: $('eqr-web')
  };

  function readWa(){
    const fromUrl = String(params.get('wa') || '').replace(/\D/g, '');
    if(fromUrl.length >= 10 && fromUrl.length <= 15) return fromUrl;
    try {
      const cfg = JSON.parse(localStorage.getItem(DIF_KEY) || '{}') || {};
      let n = String(cfg.whatsapp || (D.difusion && D.difusion.whatsapp) || '').replace(/\D/g, '');
      if(n.length === 10 && n.charAt(0) === '3') n = '57' + n;
      return (n.length >= 10 && n.length <= 15) ? n : '';
    } catch(e){ return ''; }
  }
  const campaignWa = readWa();

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }
  function clean(v){ return String(v == null ? '' : v).trim().replace(/\s+/g, ' '); }

  // Tipos de colaborador
  if(els.tipo){
    els.tipo.innerHTML = '<option value="">Selecciona el tipo</option>' +
      TIPOS.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  }
  if(els.coord){
    els.coord.innerHTML = '<option value="">Selecciona el rol</option>' +
      COORD.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('');
  }
  function syncOtro(){
    const tipo = els.tipo ? els.tipo.value : '';
    const esOtro = tipo === 'Otro';
    const esCoord = tipo === 'Coordinador/a';
    if(els.otroWrap) els.otroWrap.hidden = !esOtro;
    if(!esOtro && els.otro) els.otro.value = '';
    if(els.coordWrap) els.coordWrap.hidden = !esCoord;
    if(!esCoord){
      if(els.coord) els.coord.value = '';
      if(els.coordOtro) els.coordOtro.value = '';
    }
    const coordOtro = esCoord && els.coord && els.coord.value === 'Otro';
    if(els.coordOtroWrap) els.coordOtroWrap.hidden = !coordOtro;
    if(!coordOtro && els.coordOtro) els.coordOtro.value = '';
  }
  if(els.tipo) els.tipo.addEventListener('change', syncOtro);
  if(els.coord) els.coord.addEventListener('change', syncOtro);

  // Canal de origen
  const sourceEl = $('eqr-source');
  if(sourceEl) sourceEl.textContent = ref ? ('Llegaste por ' + (refNames[ref] || ref)) : 'Enlace directo';

  // Aviso si se abre como archivo local
  if(localWarning && location.protocol === 'file:') localWarning.hidden = false;

  // Si no hay WhatsApp configurado, el botón principal cambia de sentido.
  const submitBtn = $('eqr-submit');
  if(submitBtn && !campaignWa){
    submitBtn.textContent = 'Registrarme y guardar mis datos';
  }

  function setStatus(text, type){
    if(!statusBox) return;
    statusBox.textContent = text || '';
    statusBox.className = 'reg-form-status ' + (type || 'warn');
    statusBox.hidden = !text;
  }

  function fmtDate(iso){
    const d = new Date(iso);
    if(isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-CO', { day:'2-digit', month:'2-digit', year:'numeric' }) + ' ' +
      d.toLocaleTimeString('es-CO', { hour:'2-digit', minute:'2-digit' });
  }

  function buildRecord(){
    const tipo = els.tipo.value || '';
    return {
      nombre: clean(els.nombre.value),
      profesion: clean(els.profesion.value),
      tipo,
      tipoDetalle: tipo === 'Otro' ? clean(els.otro.value) : '',
      coordinacion: tipo === 'Coordinador/a' && els.coord ? els.coord.value : '',
      coordinacionDetalle: tipo === 'Coordinador/a' && els.coord && els.coord.value === 'Otro' && els.coordOtro ? clean(els.coordOtro.value) : '',
      celular: clean(els.cel.value),
      email: clean(els.email.value),
      consentimiento: !!els.consent.checked,
      canal: ref || 'directo'
    };
  }

  function validate(rec){
    if(rec.nombre.length < 3) return 'Escribe tu nombre completo.';
    if(!rec.profesion) return 'Escribe tu profesión u ocupación.';
    if(!rec.tipo) return 'Selecciona el tipo de colaborador.';
    if(rec.tipo === 'Coordinador/a'){
      if(!rec.coordinacion) return 'Selecciona el rol de coordinación.';
      if(rec.coordinacion === 'Otro' && rec.coordinacionDetalle.length < 3) return 'Describe tu rol de coordinación.';
    }
    const cel = rec.celular.replace(/\D/g, '');
    if(cel.length < 7) return 'Escribe un número de celular válido.';
    if(!rec.email) return 'Escribe tu correo electrónico.';
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rec.email)) return 'Revisa el correo electrónico.';
    if(!rec.consentimiento) return 'Debes autorizar el tratamiento de tus datos para continuar.';
    return '';
  }

  function readReq(){
    try {
      const arr = JSON.parse(localStorage.getItem(REQ_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch(e){ return []; }
  }
  function saveRecord(rec){
    const list = readReq();
    const email = rec.email.toLowerCase();
    const cel = rec.celular.replace(/\D/g, '');
    let prev = email ? list.find(s => String(s.email || '').toLowerCase() === email) : null;
    if(!prev && cel) prev = list.find(s => String(s.celular || '').replace(/\D/g, '') === cel) || null;

    const entry = {
      id: prev ? prev.id : 'eqr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      nombre: rec.nombre,
      profesion: rec.profesion,
      tipo: rec.tipo,
      tipoDetalle: rec.tipoDetalle,
      coordinacion: rec.coordinacion,
      coordinacionDetalle: rec.coordinacionDetalle,
      celular: rec.celular,
      email: rec.email,
      consentimiento: true,
      origen: 'Formulario público',
      canal: rec.canal,
      fecha: prev ? (prev.fecha || new Date().toISOString()) : new Date().toISOString(),
      actualizado: new Date().toISOString()
    };

    const next = prev ? list.map(s => s.id === prev.id ? entry : s) : list.concat(entry);
    try {
      localStorage.setItem(REQ_KEY, JSON.stringify(next));
    } catch(e){
      return { ok: false, error: 'No se pudo guardar en este dispositivo. Puede que el almacenamiento esté lleno o bloqueado.' };
    }
    return { ok: true, entry, updated: !!prev };
  }

  function buildMessage(rec){
    const lines = [
      '*NUEVO INTEGRANTE DE EQUIPO — VIOLETA MENDOZA SARABIA 2027*',
      '',
      'Nombre completo: ' + rec.nombre,
      'Profesión: ' + rec.profesion,
      'Tipo de colaborador: ' + rec.tipo
    ];
    if(rec.tipo === 'Coordinador/a' && rec.coordinacion){
      lines.push('Rol de coordinación: ' + rec.coordinacion);
      if(rec.coordinacion === 'Otro' && rec.coordinacionDetalle) lines.push('Detalle de coordinación: ' + rec.coordinacionDetalle);
    }
    if(rec.tipo === 'Otro' && rec.tipoDetalle) lines.push('Rol: ' + rec.tipoDetalle);
    lines.push(
      'Celular: ' + rec.celular,
      'Correo: ' + rec.email,
      'Consentimiento: Sí (Ley 1581 de 2012)',
      'Fecha: ' + fmtDate(new Date().toISOString())
    );
    return lines.join('\n');
  }

  function waUrlFor(message){
    const text = encodeURIComponent(message);
    return campaignWa ? ('https://wa.me/' + campaignWa + '?text=' + text) : ('https://wa.me/?text=' + text);
  }

  let lastMessage = '';

  async function copyText(text){
    if(!text) return false;
    try { await navigator.clipboard.writeText(text); return true; } catch(e){}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch(e){}
    ta.remove();
    return ok;
  }

  function showSuccess(rec, updated){
    if(card) card.hidden = true;
    if(success) success.hidden = false;
    const thanks = $('eqr-thanks');
    if(thanks) thanks.textContent = rec.nombre.split(' ')[0] || 'integrante';
    const text = $('eqr-success-text');
    if(text){
      text.textContent = updated
        ? 'Actualizamos tus datos en este dispositivo. Para que la campaña los reciba, envía el mensaje por WhatsApp.'
        : 'Tu registro quedó guardado en este dispositivo. Para que la campaña lo reciba, envía el mensaje por WhatsApp.';
    }
    const wa = $('eqr-wa');
    if(wa){
      wa.href = waUrlFor(lastMessage);
      wa.target = '_blank';
      wa.rel = 'noopener';
      wa.hidden = false;
    }
    const hint = $('eqr-success-hint');
    if(hint){
      hint.textContent = campaignWa
        ? 'Al abrir WhatsApp, solo pulsa enviar: el mensaje ya lleva todos tus datos.'
        : 'La campaña no incluyó su WhatsApp en este enlace. Pulsa “Enviar por WhatsApp” y elige el contacto que te compartió el formulario.';
    }
    const sStatus = $('eqr-success-status');
    if(sStatus){ sStatus.hidden = true; sStatus.textContent = ''; }
    if(success) success.scrollIntoView({ behavior:'smooth', block:'start' });
  }

  if(form) form.addEventListener('submit', e => {
    e.preventDefault();
    if(els.web && els.web.value){ return; } // honeypot
    const rec = buildRecord();
    const error = validate(rec);
    if(error){ setStatus(error, 'warn'); return; }

    const saved = saveRecord(rec);
    if(!saved.ok){ setStatus(saved.error, 'warn'); return; }

    lastMessage = buildMessage(rec);
    showSuccess(rec, saved.updated);

    // Intento de abrir WhatsApp dentro del gesto del usuario.
    if(campaignWa){
      const url = waUrlFor(lastMessage);
      const win = window.open(url, '_blank');
      if(win){
        win.opener = null;
      } else {
        const sStatus = $('eqr-success-status');
        if(sStatus){
          sStatus.textContent = 'Tu navegador bloqueó la ventana de WhatsApp. Pulsa el botón verde para continuar.';
          sStatus.className = 'reg-form-status warn';
          sStatus.hidden = false;
        }
      }
    }
  });

  const copyBtn = $('eqr-copy');
  if(copyBtn) copyBtn.addEventListener('click', async () => {
    const ok = await copyText(lastMessage);
    const box = $('eqr-success-status');
    if(box){
      box.textContent = ok ? 'Datos copiados. Pégalos en el chat de la campaña.' : 'No se pudo copiar. Selecciona el texto manualmente.';
      box.className = 'reg-form-status ' + (ok ? 'ok' : 'warn');
      box.hidden = false;
    }
  });

  const editBtn = $('eqr-edit');
  if(editBtn) editBtn.addEventListener('click', () => {
    if(success) success.hidden = true;
    if(card) card.hidden = false;
    if(card) card.scrollIntoView({ behavior:'smooth', block:'start' });
    if(els.consent) els.consent.checked = true;
    if(els.nombre) els.nombre.focus({ preventScroll:true });
  });

  const newBtn = $('eqr-new');
  if(newBtn) newBtn.addEventListener('click', () => {
    if(form) form.reset();
    if(els.tipo) els.tipo.selectedIndex = 0;
    syncOtro();
    lastMessage = '';
    setStatus('', 'ok');
    if(success) success.hidden = true;
    if(card) card.hidden = false;
    if(card) card.scrollIntoView({ behavior:'smooth', block:'start' });
    if(els.nombre) els.nombre.focus({ preventScroll:true });
  });

  // Formato de teléfono cómodo: solo dígitos al salir del campo.
  if(els.cel){
    els.cel.addEventListener('blur', () => {
      const digits = els.cel.value.replace(/\D/g, '');
      if(digits.length >= 7) els.cel.value = digits;
    });
  }

  // Borrador para no perder los datos si se recarga la página.
  const DRAFT_KEY = 'kv_equipo_borrador_v1';
  const draftFields = ['nombre','profesion','tipo','coord','coordOtro','otro','cel','email'];
  function saveDraft(){
    try {
      const data = {};
      draftFields.forEach(k => { if(els[k]) data[k] = els[k].value; });
      localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    } catch(e){}
  }
  function loadDraft(){
    try {
      const data = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') || {};
      draftFields.forEach(k => {
        if(els[k] && typeof data[k] === 'string' && data[k] && !els[k].value) els[k].value = data[k];
      });
      syncOtro();
    } catch(e){}
  }
  loadDraft();
  draftFields.forEach(k => {
    if(els[k]) els[k].addEventListener('input', saveDraft);
  });
  if(form) form.addEventListener('submit', () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch(e){}
  });
})();
