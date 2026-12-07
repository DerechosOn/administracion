// Consulta del puesto de votación en la Registraduría Nacional.
// El navegador llama a nuestra aplicación (/campana/api/censo) porque el sitio
// oficial bloquea las peticiones directas entre orígenes (CORS y anti-bot).
(function(){
  const D = window.APP_DATA || {};
  const CFG = D.censo || {};
  const ENDPOINT = CFG.endpoint || 'api/censo';
  const TIMEOUT = CFG.timeoutMs || 90000;

  function campo(censo, ...claves){
    const datos = (censo && censo.data) || {};
    for(const clave of claves){
      const valor = datos[clave];
      if(valor !== undefined && valor !== null && String(valor).trim() !== ''){
        return String(valor).trim();
      }
    }
    return '';
  }

  function resumen(censo){
    if(!censo){
      return {
        estado: 'pendiente', clase: 'warn',
        titulo: 'Consulta pendiente',
        detalle: 'Todavía no se ha consultado el puesto de votación.',
        observacion: 'Consulta pendiente',
        votaBogota: null
      };
    }
    if(!censo.ok){
      return {
        estado: 'error', clase: 'warn',
        titulo: 'Consulta no disponible',
        detalle: censo.mensaje || 'No se pudo consultar la Registraduría.',
        observacion: censo.observacion || 'Consulta no disponible',
        votaBogota: null
      };
    }
    if(censo.encontrado){
      const puesto = campo(censo, 'nom_puesto', 'PUESTO');
      const municipio = campo(censo, 'nom_mun', 'MUNICIPIO');
      const departamento = campo(censo, 'nom_depto', 'DEPARTAMENTO');
      const mesa = campo(censo, 'mesa', 'MESA');
      const direccion = campo(censo, 'direccion', 'DIRECCION');
      const lugar = [municipio, departamento].filter(Boolean).join(', ');
      return {
        estado: 'encontrado',
        clase: censo.votaBogota ? 'ok' : 'no',
        titulo: puesto || 'Puesto de votación',
        detalle: [mesa ? 'Mesa ' + mesa : '', lugar, direccion].filter(Boolean).join(' · '),
        observacion: censo.observacion || (censo.votaBogota ? 'Vota en Bogotá' : 'No vota en Bogotá'),
        votaBogota: !!censo.votaBogota
      };
    }
    if(censo.novedad){
      return {
        estado: 'novedad', clase: 'warn',
        titulo: 'Novedad en el censo',
        detalle: censo.descripcion || censo.mensaje || '',
        observacion: censo.observacion || 'Novedad en el censo',
        votaBogota: null
      };
    }
    return {
      estado: 'sin_registro', clase: 'neutral',
      titulo: 'Sin registro en el censo',
      detalle: censo.mensaje || 'El documento no aparece en el censo para esta elección.',
      observacion: censo.observacion || 'Sin registro en el censo',
      votaBogota: null
    };
  }

  function errorCliente(documento, mensaje){
    return {
      ok: false, documento: documento, encontrado: false,
      observacion: 'Consulta no disponible',
      mensaje: mensaje || 'No se pudo consultar la Registraduría.'
    };
  }

  async function esperarJob(job, signal, documento){
    let fallos = 0;
    for(;;){
      await new Promise(resolve => setTimeout(resolve, 1200));
      let respuesta = null;
      try {
        respuesta = await fetch(ENDPOINT + '/' + encodeURIComponent(job), {
          headers: { 'Accept': 'application/json' },
          credentials: 'same-origin',
          signal
        });
      } catch(e){
        throw e;
      }
      let datos = null;
      try { datos = await respuesta.json(); } catch(e){}
      if(datos && datos.pendiente) continue;
      if(datos && datos.resultado) return datos.resultado;
      if(datos && datos.ok === false){
        return Object.assign(errorCliente(documento, datos.error), datos);
      }
      fallos++;
      if(respuesta.status === 404 || fallos >= 4){
        return errorCliente(documento, 'La consulta expiró. Inténtalo de nuevo.');
      }
    }
  }

  async function consultar(documento, opciones){
    const doc = String(documento || '').replace(/\D/g, '');
    const forzar = !!(opciones && opciones.forzar);
    if(!doc){
      return {
        ok: false, documento: doc, encontrado: false,
        observacion: 'Consulta no disponible',
        mensaje: 'Escribe un número de documento válido.'
      };
    }

    const control = new AbortController();
    const temporizador = setTimeout(() => control.abort(), TIMEOUT);
    try {
      const respuesta = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(forzar ? { documento: doc, forzar: true } : { documento: doc }),
        credentials: 'same-origin',
        signal: control.signal
      });
      let datos = null;
      try { datos = await respuesta.json(); } catch(e){}
      if(!datos){
        return {
          ok: false, documento: doc, encontrado: false,
          observacion: 'Consulta no disponible',
          mensaje: 'La consulta no devolvió una respuesta válida.'
        };
      }
      if(!respuesta.ok || datos.ok === false){
        return Object.assign({
          documento: doc, encontrado: false,
          observacion: 'Consulta no disponible'
        }, datos, {
          ok: false,
          mensaje: datos.error || datos.mensaje || 'No se pudo consultar la Registraduría.'
        });
      }
      if(datos.pendiente && datos.job){
        return await esperarJob(datos.job, control.signal, doc);
      }
      return datos.resultado || datos;
    } catch(e){
      const agotado = e && e.name === 'AbortError';
      return {
        ok: false, documento: doc, encontrado: false,
        observacion: 'Consulta no disponible',
        mensaje: agotado
          ? 'La consulta tardó demasiado. Inténtalo de nuevo.'
          : 'No se pudo conectar con la consulta de la Registraduría.'
      };
    } finally {
      clearTimeout(temporizador);
    }
  }

  window.CENSO = {
    endpoint: ENDPOINT,
    consultar,
    resumen,
    campo
  };
})();
