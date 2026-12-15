// Persistencia del panel de campaña en la base de Derechos On.
// Expone window.CAMPANA_ESTADO_LISTO antes de cargar app.js.
(function(){
  'use strict';

  const API = '/campana/api/estado';
  const KEYS = [
    'kv_agenda_propuestas_v1',
    'kv_simpatizantes_v1',
    'kv_meta_simpatizantes_v1',
    'kv_equipo_estructura_v1',
    'kv_equipo_solicitudes_v1',
    'kv_ia_bitacora_v1',
    'kv_firmas_avance_v1',
    'kv_difusion_v1',
    'kv_respaldo_meta_v1',
    'kv_registro_borrador_v1',
    'kv_equipo_borrador_v1',
    'kv_ediles_barrios_v1',
    'kv_ediles_lideres_v1'
  ];
  const KEY_SET = Object.create(null);
  KEYS.forEach(k => { KEY_SET[k] = true; });

  let listo = false;
  let enviando = false;
  let reenviar = false;
  let temporizador = null;
  let cambios = {};
  let awaitController = null;

  function parse(value, fallback){
    try { return JSON.parse(value); } catch(e){ return fallback; }
  }

  function snapshotLocal(){
    const salida = {};
    KEYS.forEach(k => {
      const raw = localStorage.getItem(k);
      if(raw == null) return;
      salida[k] = parse(raw, raw);
    });
    return salida;
  }

  function aplicarServidor(estado){
    KEYS.forEach(k => {
      if(!Object.prototype.hasOwnProperty.call(estado, k)) return;
      try { localStorage.setItem(k, JSON.stringify(estado[k])); }
      catch(e){}
    });
  }

  function programarEnvio(){
    if(!listo) return;
    if(temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(enviar, 250);
  }

  async function enviar(){
    if(!listo) return;
    if(enviando){ reenviar = true; return; }
    const payload = cambios;
    cambios = {};
    if(!Object.keys(payload).length) return;
    enviando = true;
    try {
      const respuesta = await fetch(API, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ cambios: payload })
      });
      if(!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
      const data = await respuesta.json().catch(() => ({}));
      if(!data.ok) throw new Error(data.error || 'No se pudo guardar.');
      window.dispatchEvent(new CustomEvent('campana-estado-guardado', { detail: data }));
    } catch(e){
      Object.keys(payload).forEach(k => {
        if(!Object.prototype.hasOwnProperty.call(cambios, k)) cambios[k] = payload[k];
      });
      window.dispatchEvent(new CustomEvent('campana-estado-error', { detail: { error: String(e) } }));
      programarEnvio();
    } finally {
      enviando = false;
      if(reenviar){ reenviar = false; programarEnvio(); }
    }
  }

  // Cualquier escritura del panel se refleja en el servidor sin tocar cada
  // formulario por separado. Las escrituras internas de este módulo no cuentan.
  const setItem = Storage.prototype.setItem;
  let aplicando = false;
  Storage.prototype.setItem = function(k, v){
    const resultado = setItem.call(this, k, v);
    if(this === localStorage && KEY_SET[k] && !aplicando && listo){
      cambios[k] = parse(v, v);
      programarEnvio();
    }
    return resultado;
  };

  async function iniciar(){
    let estadoLocal = snapshotLocal();
    try {
      if(awaitController) awaitController.abort();
      awaitController = new AbortController();
      const respuesta = await fetch(API, {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: awaitController.signal
      });
      if(respuesta.ok){
        const data = await respuesta.json().catch(() => ({}));
        if(data.ok && data.estado){
          aplicando = true;
          aplicarServidor(data.estado);
          aplicando = false;
          // Migra lo que ya había en este navegador si el servidor no lo tenía.
          const faltantes = {};
          Object.keys(estadoLocal).forEach(k => {
            if(!Object.prototype.hasOwnProperty.call(data.estado, k)) faltantes[k] = estadoLocal[k];
          });
          if(Object.keys(faltantes).length){
            cambios = Object.assign({}, faltantes);
          }
        }
      }
    } catch(e){
      window.dispatchEvent(new CustomEvent('campana-estado-error', { detail: { error: String(e) } }));
    }
    listo = true;
    if(Object.keys(cambios).length) programarEnvio();
  }

  window.CAMPANA_ESTADO_LISTO = (async function(){
    try { await iniciar(); } catch(e){}
    return true;
  })();

  window.CAMPANA_ESTADO = {
    ready: window.CAMPANA_ESTADO_LISTO,
    snapshot: snapshotLocal,
    flush: () => { programarEnvio(); }
  };

  window.addEventListener('beforeunload', () => {
    if(Object.keys(cambios).length && navigator.sendBeacon){
      navigator.sendBeacon(API, new Blob([JSON.stringify({ cambios })], { type: 'application/json' }));
      cambios = {};
    }
  });
})();
