# -*- coding: utf-8 -*-
"""Consulta del lugar de votación en la Registraduría Nacional.

La Registraduría está detrás de Cloudflare y bloquea las peticiones directas
desde el VPS. Un Chromium real ejecutado bajo Xvfb resuelve el reto, obtiene
la cookie ``cf_clearance`` y consulta la API oficial desde la misma página.
Este módulo mantiene un navegador vivo en un hilo para que, después del
arranque inicial, cada consulta tarde décimas de segundo.

La consulta es informativa: no reemplaza el trámite oficial ni constituye
una certificación de la Registraduría.
"""

import copy
import json
import queue
import threading
import time
import unicodedata
import uuid
from datetime import datetime, timedelta, timezone

URL_OFICIAL = "https://consultacenso.registraduria.gov.co/"
API_CONSULTA = "/back/api/consulta"
ELECCION = "LUGAR DE VOTACION ACTUAL"
FUENTE = "Registraduría Nacional del Estado Civil — Consulta Lugar de Votación"
CACHE_TTL = 6 * 60 * 60
CACHE_MAX = 800
ESPERA_MAX = 75


def _ahora():
    """Fecha y hora de Colombia (UTC-5) en formato ISO."""
    return datetime.now(timezone(timedelta(hours=-5))).isoformat(timespec="seconds")


def _norm(valor):
    texto = unicodedata.normalize("NFD", str(valor or ""))
    texto = "".join(c for c in texto if unicodedata.category(c) != "Mn")
    return " ".join(texto.lower().split())


def _es_bogota(datos):
    depto = _norm(datos.get("nom_depto") or datos.get("DEPARTAMENTO"))
    municipio = _norm(datos.get("nom_mun") or datos.get("MUNICIPIO"))
    return "bogota" in depto or "bogota" in municipio


def _resultado_base(documento):
    return {
        "ok": True,
        "documento": documento,
        "encontrado": False,
        "novedad": False,
        "votaBogota": None,
        "observacion": "",
        "mensaje": "",
        "descripcion": "",
        "data": None,
        "mapa": None,
        "eleccion": ELECCION,
        "fuente": FUENTE,
        "consultadoEn": _ahora(),
    }


def error(documento, detalle=""):
    """Resultado uniforme cuando no se pudo completar la consulta."""
    resultado = _resultado_base(documento)
    resultado.update({
        "ok": False,
        "observacion": "Consulta no disponible",
        "mensaje": (
            "No se pudo consultar la Registraduría en este momento. "
            "Inténtalo de nuevo en unos minutos."
        ),
        "descripcion": str(detalle or "")[:400],
    })
    return resultado


def _normalizar(payload, documento):
    resultado = _resultado_base(documento)
    if not isinstance(payload, dict):
        return error(documento, "Respuesta inesperada de la Registraduría.")

    if payload.get("ok") is False:
        resultado.update({
            "ok": False,
            "observacion": "Consulta no disponible",
            "mensaje": payload.get("error") or (
                "La Registraduría no pudo completar la consulta."
            ),
        })
        return resultado

    if payload.get("encontrado"):
        datos = payload.get("data") or {}
        vota = _es_bogota(datos)
        resultado.update({
            "encontrado": True,
            "data": datos,
            "mapa": payload.get("mapa") or None,
            "mensaje": payload.get("mensaje") or "",
            "votaBogota": vota,
            "observacion": "Vota en Bogotá" if vota else "No vota en Bogotá",
        })
        return resultado

    if payload.get("novedad"):
        resultado.update({
            "novedad": True,
            "mensaje": payload.get("mensaje") or "",
            "descripcion": payload.get("descripcion") or "",
            "observacion": "Novedad en el censo",
        })
        return resultado

    resultado.update({
        "mensaje": payload.get("mensaje") or (
            "El documento no aparece en el censo para esta elección."
        ),
        "observacion": "Sin registro en el censo",
    })
    return resultado


class _Trabajador:
    """Hilo único con un Chromium vivo y una cola de consultas."""

    def __init__(self):
        self._trabajos = queue.Queue()
        self._inicio_lock = threading.Lock()
        self._cache_lock = threading.Lock()
        self._cache = {}
        self._hilo = None
        self._ultimo_error = ""

    def _iniciar(self):
        with self._inicio_lock:
            if self._hilo and self._hilo.is_alive():
                return
            self._hilo = threading.Thread(
                target=self._ejecutar,
                name="censo-registraduria",
                daemon=True,
            )
            self._hilo.start()

    def _ejecutar(self):
        while True:
            try:
                self._bucle_navegador()
            except Exception as exc:  # el navegador se cayó: se reinicia
                self._ultimo_error = "%s: %s" % (type(exc).__name__, exc)
                time.sleep(3)

    def _bucle_navegador(self):
        from playwright.sync_api import sync_playwright

        with sync_playwright() as playwright:
            navegador = playwright.chromium.launch(
                headless=False,
                args=[
                    "--disable-blink-features=AutomationControlled",
                    "--no-sandbox",
                    "--disable-dev-shm-usage",
                ],
            )
            try:
                contexto = navegador.new_context(
                    locale="es-CO",
                    timezone_id="America/Bogota",
                    viewport={"width": 1280, "height": 900},
                )
                contexto.add_init_script(
                    "Object.defineProperty(navigator,'webdriver',{get:()=>undefined});"
                )
                pagina = contexto.new_page()
                while True:
                    trabajo = self._trabajos.get()
                    if trabajo is None:
                        return
                    if time.time() - trabajo.get("creado", 0) > 150:
                        trabajo["resultado"] = error(
                            trabajo["documento"], "La consulta quedó demasiado tiempo en cola."
                        )
                        trabajo["evento"].set()
                        continue
                    if not navegador.is_connected():
                        self._trabajos.put(trabajo)
                        return
                    try:
                        trabajo["resultado"] = self._consultar_pagina(
                            pagina, trabajo["documento"]
                        )
                    except Exception as exc:
                        trabajo["resultado"] = error(
                            trabajo["documento"],
                            "%s: %s" % (type(exc).__name__, exc),
                        )
                    finally:
                        trabajo["evento"].set()
            finally:
                try:
                    navegador.close()
                except Exception:
                    pass

    def _pagina_lista(self, pagina):
        try:
            if pagina.evaluate("!!document.getElementById('documento')"):
                return True
        except Exception:
            pass

        try:
            pagina.goto(URL_OFICIAL, wait_until="domcontentloaded", timeout=60000)
        except Exception:
            pass

        try:
            pagina.wait_for_selector("#documento", timeout=60000)
            return True
        except Exception:
            return False

    def _consultar_pagina(self, pagina, documento):
        for intento in range(2):
            if not self._pagina_lista(pagina):
                continue

            try:
                salida = pagina.evaluate(
                    """async (documento) => {
                        try {
                            const respuesta = await fetch('/back/api/consulta', {
                                method: 'POST',
                                headers: {'Content-Type': 'application/json'},
                                body: JSON.stringify({
                                    documento,
                                    eleccionId: 0,
                                    captchaToken: 'dev'
                                })
                            });
                            return {status: respuesta.status, texto: await respuesta.text()};
                        } catch (e) {
                            return {error: String(e)};
                        }
                    }""",
                    documento,
                )
            except Exception as exc:
                salida = {"error": "%s: %s" % (type(exc).__name__, exc)}

            if salida.get("status") == 200 and salida.get("texto"):
                try:
                    return _normalizar(json.loads(salida["texto"]), documento)
                except Exception as exc:
                    return error(documento, "Respuesta ilegible: %s" % exc)

            if intento == 0:
                try:
                    pagina.reload(wait_until="domcontentloaded", timeout=60000)
                    pagina.wait_for_selector("#documento", timeout=60000)
                except Exception:
                    pass
                time.sleep(1)

        return error(documento, "La Registraduría no respondió a la consulta.")

    def cacheado(self, documento):
        """Devuelve el resultado en caché, si sigue vigente."""
        documento = "".join(c for c in str(documento or "") if c.isdigit())
        if not documento:
            return None
        with self._cache_lock:
            guardado = self._cache.get(documento)
            if guardado and time.time() - guardado[0] < CACHE_TTL:
                return copy.deepcopy(guardado[1])
        return None

    def consultar(self, documento, espera=ESPERA_MAX, forzar=False):
        documento = "".join(c for c in str(documento or "") if c.isdigit())
        if not documento:
            return error(documento, "Documento vacío.")

        ahora = time.time()
        if not forzar:
            with self._cache_lock:
                guardado = self._cache.get(documento)
                if guardado and ahora - guardado[0] < CACHE_TTL:
                    return copy.deepcopy(guardado[1])

        self._iniciar()
        trabajo = {
            "documento": documento,
            "creado": time.time(),
            "evento": threading.Event(),
            "resultado": None,
        }
        self._trabajos.put(trabajo)
        if not trabajo["evento"].wait(espera):
            return error(documento, "Tiempo de espera agotado.")

        resultado = trabajo["resultado"] or error(
            documento, "El navegador no devolvió un resultado."
        )
        if resultado.get("ok"):
            with self._cache_lock:
                self._cache[documento] = (time.time(), copy.deepcopy(resultado))
                if len(self._cache) > CACHE_MAX:
                    orden = sorted(self._cache.items(), key=lambda kv: kv[1][0])
                    for clave, _ in orden[:max(1, len(orden) - CACHE_MAX)]:
                        self._cache.pop(clave, None)
        return resultado


_TRABAJADOR = _Trabajador()

# Consultas asíncronas: la petición HTTP no se queda esperando al navegador.
# El cliente recibe un identificador y consulta el estado hasta que termina.
_JOBS = {}
_JOBS_LOCK = threading.Lock()
_JOBS_TTL = 10 * 60
_JOBS_MAX = 400


def _limpiar_jobs(ahora):
    viejos = [clave for clave, job in _JOBS.items()
              if ahora - job.get("creado", 0) > _JOBS_TTL]
    for clave in viejos:
        _JOBS.pop(clave, None)
    if len(_JOBS) > _JOBS_MAX:
        orden = sorted(_JOBS.items(), key=lambda kv: kv[1].get("creado", 0))
        for clave, _ in orden[:max(1, len(orden) - _JOBS_MAX)]:
            _JOBS.pop(clave, None)


def iniciar_consulta(documento, forzar=False):
    """Inicia una consulta y devuelve de inmediato.

    Si el documento está en caché, devuelve el resultado completo. Si no,
    devuelve ``pendiente`` junto con un identificador para consultar el estado.
    ``forzar`` ignora la caché para actualizar el puesto.
    """
    documento = "".join(c for c in str(documento or "") if c.isdigit())
    if not documento:
        return {"ok": False, "error": "Documento vacío."}

    if not forzar:
        guardado = _TRABAJADOR.cacheado(documento)
        if guardado is not None:
            return {
                "ok": True,
                "pendiente": False,
                "documento": documento,
                "resultado": guardado,
            }

    job = uuid.uuid4().hex
    ahora = time.time()
    with _JOBS_LOCK:
        _limpiar_jobs(ahora)
        _JOBS[job] = {
            "estado": "pendiente",
            "documento": documento,
            "creado": ahora,
            "resultado": None,
        }

    def ejecutar():
        resultado = _TRABAJADOR.consultar(documento, forzar=forzar)
        with _JOBS_LOCK:
            registro = _JOBS.get(job)
            if registro is not None:
                registro["resultado"] = resultado
                registro["estado"] = "listo"

    threading.Thread(target=ejecutar, name="censo-job-" + job[:8], daemon=True).start()
    return {
        "ok": True,
        "pendiente": True,
        "job": job,
        "documento": documento,
    }


def estado_consulta(job):
    """Devuelve el estado de una consulta asíncrona o ``None`` si no existe."""
    with _JOBS_LOCK:
        registro = _JOBS.get(job)
        if registro is None:
            return None
        if registro["estado"] == "pendiente":
            return {"ok": True, "pendiente": True, "job": job,
                    "documento": registro["documento"]}
        return {
            "ok": True,
            "pendiente": False,
            "job": job,
            "documento": registro["documento"],
            "resultado": registro["resultado"] or error(registro["documento"]),
        }


def consultar(documento, espera=ESPERA_MAX, forzar=False):
    """Consulta una cédula y devuelve el resultado normalizado."""
    return _TRABAJADOR.consultar(documento, espera=espera, forzar=forzar)
