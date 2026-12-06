// Formulario público de registro · Violeta Mendoza Sarabia · Concejo de Bogotá 2027
// Guarda el registro en este dispositivo (localStorage) y arma el mensaje para enviarlo por WhatsApp.
(function(){
  const D = window.APP_DATA;
  if(!D) return;

  const SUP_KEY = 'kv_simpatizantes_v1';
  const DIF_KEY = 'kv_difusion_v1';
  const TIPOS = (D.simpatizantes && D.simpatizantes.tipos) || ['Simpatizante', 'Voluntario/a', 'Líder comunitario/a'];
  const params = new URLSearchParams(location.search);
  const ref = String(params.get('ref') || '').trim().slice(0, 40);
  const refNames = {
    whatsapp: 'WhatsApp', facebook: 'Facebook', instagram: 'Instagram', x: 'X / Twitter',
    telegram: 'Telegram', tiktok: 'TikTok', email: 'Correo', presencial: 'Presencial', general: 'Enlace directo'
  };

  const $ = (id) => document.getElementById(id);
  const form = $('reg-form');
  const localWarning = $('reg-local-warning');
  const statusBox = $('reg-form-status');
  const success = $('reg-success');
  const card = $('reg-card');

  const els = {
    nombre: $('reg-nombre'), tel: $('reg-tel'), email: $('reg-email'), doc: $('reg-doc'),
    localidad: $('reg-localidad'), barrio: $('reg-barrio'), tipo: $('reg-tipo'),
    notas: $('reg-notas'), consent: $('reg-consent'), web: $('reg-web')
  };

  function readWa(){
    const fromUrl = String(params.get('wa') || '').replace(/\D/g, '');
    if(fromUrl.length >= 10 && fromUrl.length <= 15) return fromUrl;
    try {
      const cfg = JSON.parse(localStorage.getItem(DIF_KEY) || '{}') || {};
      const n = String(cfg.whatsapp || '').replace(/\D/g, '');
      return (n.length >= 10 && n.length <= 15) ? n : '';
    } catch(e){ return ''; }
  }
  const campaignWa = readWa();

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }
  function normDoc(v){ return String(v || '').replace(/\D/g, ''); }
  function clean(v){ return String(v == null ? '' : v).trim().replace(/\s+/g, ' '); }

  // Localidades
  if(els.localidad){
    els.localidad.innerHTML = '<option value="">Selecciona tu localidad</option>' +
      D.localidades.slice().sort((a, b) => a.numero - b.numero).map(l =>
        `<option value="${esc(l.id)}">${esc(l.numero + '. ' + l.nombre)}</option>`
      ).join('');
  }
  // Tipos de apoyo
  if(els.tipo){
    els.tipo.innerHTML = TIPOS.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  }

  // Canal de origen
  const sourceEl = $('reg-source');
  if(sourceEl) sourceEl.textContent = ref ? ('Llegaste por ' + (refNames[ref] || ref)) : 'Enlace directo';

  // Aviso si se abre como archivo local
  if(localWarning && location.protocol === 'file:') localWarning.hidden = false;

  // Si no hay WhatsApp configurado, el botón principal cambia de sentido.
  const submitBtn = $('reg-submit');
  if(submitBtn && !campaignWa){
    submitBtn.textContent = 'Registrarme y guardar mis datos';
  }

  function setStatus(text, type){
    if(!statusBox) return;
    statusBox.textContent = text || '';
    statusBox.className = 'reg-form-status ' + (type || 'warn');
    statusBox.hidden = !text;
  }

  function locLabel(id){
    const l = D.localidades.find(x => x.id === id);
    return l ? (l.numero + '. ' + l.nombre) : id;
  }
  function fmtDate(iso){
    const d = new Date(iso);
    if(isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-CO', { day:'2-digit', month:'2-digit', year:'numeric' }) + ' ' +
      d.toLocaleTimeString('es-CO', { hour:'2-digit', minute:'2-digit' });
  }

  function buildRecord(){
    return {
      nombre: clean(els.nombre.value),
      documento: clean(els.doc.value),
      telefono: clean(els.tel.value),
      email: clean(els.email.value),
      localidad: els.localidad.value,
      barrio: clean(els.barrio.value),
      tipo: els.tipo.value || TIPOS[0],
      notas: clean(els.notas.value),
      consentimiento: !!els.consent.checked,
      canal: ref || 'directo'
    };
  }

  function validate(rec){
    if(rec.nombre.length < 3) return 'Escribe tu nombre completo.';
    if(rec.nombre.split(' ').length < 2) return 'Escribe nombre y apellido para poder identificarte.';
    const tel = rec.telefono.replace(/\D/g, '');
    if(tel.length < 7) return 'Escribe un teléfono o WhatsApp válido.';
    if(!rec.email) return 'Escribe tu correo electrónico.';
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rec.email)) return 'Revisa el correo electrónico.';
    if(!rec.documento) return 'Escribe tu cédula o documento.';
    if(!rec.localidad) return 'Selecciona tu localidad.';
    if(!rec.barrio) return 'Escribe tu barrio o dirección.';
    if(!rec.tipo) return 'Selecciona el tipo de apoyo.';
    if(!rec.notas) return 'Cuéntanos qué le hace falta a tu barrio o localidad.';
    if(!rec.consentimiento) return 'Debes autorizar el tratamiento de tus datos para continuar.';
    return '';
  }

  function readSup(){
    try {
      const arr = JSON.parse(localStorage.getItem(SUP_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch(e){ return []; }
  }
  function saveRecord(rec){
    const list = readSup();
    const doc = normDoc(rec.documento);
    const tel = rec.telefono.replace(/\D/g, '');
    let prev = null;
    if(doc) prev = list.find(s => normDoc(s.documento) === doc) || null;
    if(!prev && tel) prev = list.find(s => String(s.telefono || '').replace(/\D/g, '') === tel) || null;
    if(!prev && !doc && !tel) prev = list.find(s => clean(s.nombre).toLowerCase() === rec.nombre.toLowerCase()) || null;

    const entry = {
      id: prev ? prev.id : 'sup-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      nombre: rec.nombre,
      documento: rec.documento,
      telefono: rec.telefono,
      email: rec.email,
      localidad: rec.localidad,
      barrio: rec.barrio,
      tipo: rec.tipo,
      notas: rec.notas,
      consentimiento: true,
      origen: 'Formulario',
      canal: rec.canal,
      fecha: prev ? (prev.fecha || new Date().toISOString()) : new Date().toISOString(),
      actualizado: new Date().toISOString()
    };

    const next = prev ? list.map(s => s.id === prev.id ? entry : s) : list.concat(entry);
    try {
      localStorage.setItem(SUP_KEY, JSON.stringify(next));
    } catch(e){
      return { ok: false, error: 'No se pudo guardar en este dispositivo. Puede que el almacenamiento esté lleno o bloqueado.' };
    }
    return { ok: true, entry, updated: !!prev };
  }

  function buildMessage(rec){
    const lines = [
      'NUEVO SIMPATIZANTE — VIOLETA MENDOZA SARABIA 2027',
      'Nombre: ' + rec.nombre,
      'Documento: ' + (rec.documento || 'No indicado'),
      'Teléfono: ' + (rec.telefono || 'No indicado'),
      'Correo: ' + (rec.email || 'No indicado'),
      'Localidad: ' + locLabel(rec.localidad),
      'Barrio / dirección: ' + (rec.barrio || 'No indicado'),
      'Tipo de apoyo: ' + rec.tipo,
      'Canal: ' + (refNames[rec.canal] || rec.canal || 'Directo'),
      'Observaciones: ' + (rec.notas || 'Sin observaciones'),
      'Consentimiento: Sí (Ley 1581 de 2012)',
      'Fecha: ' + fmtDate(new Date().toISOString())
    ];
    return lines.join('\n');
  }

  function waUrlFor(message){
    const text = encodeURIComponent(message);
    return campaignWa ? ('https://wa.me/' + campaignWa + '?text=' + text) : ('https://wa.me/?text=' + text);
  }

  let lastMessage = '';
  let lastRecord = null;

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
    lastRecord = rec;
    if(card) card.hidden = true;
    if(success) success.hidden = false;
    const thanks = $('reg-thanks');
    if(thanks) thanks.textContent = rec.nombre.split(' ')[0] || 'vecino/a';
    const text = $('reg-success-text');
    if(text){
      text.textContent = updated
        ? 'Actualizamos tus datos en este dispositivo. Para que la campaña los reciba, envía el mensaje por WhatsApp.'
        : 'Tu registro quedó guardado en este dispositivo. Para que la campaña lo reciba, envía el mensaje por WhatsApp.';
    }
    const wa = $('reg-wa');
    if(wa){
      if(campaignWa){
        wa.href = waUrlFor(lastMessage);
        wa.target = '_blank';
        wa.rel = 'noopener';
        wa.hidden = false;
      } else {
        wa.hidden = true;
      }
    }
    const hint = $('reg-success-hint');
    if(hint){
      hint.textContent = campaignWa
        ? 'Al abrir WhatsApp, solo pulsa enviar: el mensaje ya lleva todos tus datos.'
        : 'La campaña aún no configuró su WhatsApp. Usa “Copiar mis datos” y envíalos por el chat que te compartió este enlace.';
    }
    setStatus('', 'ok');
    const sStatus = $('reg-success-status');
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

    // Intento de abrir WhatsApp dentro del gesto del usuario. Si el navegador lo bloquea,
    // el botón visible de la pantalla de confirmación sigue disponible.
    if(campaignWa){
      const url = waUrlFor(lastMessage);
      const win = window.open(url, '_blank');
      if(win){
        win.opener = null;
      } else {
        const sStatus = $('reg-success-status');
        if(sStatus){
          sStatus.textContent = 'Tu navegador bloqueó la ventana de WhatsApp. Pulsa el botón verde para continuar.';
          sStatus.className = 'reg-form-status warn';
          sStatus.hidden = false;
        }
      }
    }
  });

  const copyBtn = $('reg-copy');
  if(copyBtn) copyBtn.addEventListener('click', async () => {
    const ok = await copyText(lastMessage);
    const box = $('reg-success-status');
    if(box){
      box.textContent = ok ? 'Datos copiados. Pégalos en el chat de la campaña.' : 'No se pudo copiar. Selecciona el texto manualmente.';
      box.className = 'reg-form-status ' + (ok ? 'ok' : 'warn');
      box.hidden = false;
    }
  });

  const editBtn = $('reg-edit');
  if(editBtn) editBtn.addEventListener('click', () => {
    if(success) success.hidden = true;
    if(card) card.hidden = false;
    if(card) card.scrollIntoView({ behavior:'smooth', block:'start' });
    if(els.consent) els.consent.checked = true;
    if(els.nombre) els.nombre.focus({ preventScroll:true });
  });

  const newBtn = $('reg-new');
  if(newBtn) newBtn.addEventListener('click', () => {
    if(form) form.reset();
    if(els.tipo) els.tipo.selectedIndex = 0;
    if(els.localidad) els.localidad.selectedIndex = 0;
    lastMessage = '';
    lastRecord = null;
    setStatus('', 'ok');
    if(success) success.hidden = true;
    if(card) card.hidden = false;
    if(card) card.scrollIntoView({ behavior:'smooth', block:'start' });
    if(els.nombre) els.nombre.focus({ preventScroll:true });
  });

  // Formato de teléfono cómodo: solo dígitos y espacios visuales al escribir.
  if(els.tel){
    els.tel.addEventListener('blur', () => {
      const digits = els.tel.value.replace(/\D/g, '');
      if(digits.length >= 7) els.tel.value = digits;
    });
  }

  // Guardar un borrador mientras se escribe evita perder los datos si se recarga la página.
  const DRAFT_KEY = 'kv_registro_borrador_v1';
  const draftFields = ['nombre','tel','email','doc','localidad','barrio','tipo','notas'];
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
