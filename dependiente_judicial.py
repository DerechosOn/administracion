# -*- coding: utf-8 -*-
"""Dependiente Judicial 2.0.

Vigilancia diaria de procesos y micrositios oficiales de Rama Judicial.

- `ramajudicial`: API pública `Procesos/Consulta/NumeroRadicacion` y
  `Procesos/Consulta/NombreRazonSocial`.
- `micrositio`: página/micrositio oficial `*.ramajudicial.gov.co`, con
  snapshot, matching y diff; sin login, scraping privado, CAPTCHA ni SSRF.
- `Publicaciones Procesales` puede usarse como micrositio cuando corresponda.
- `SIUGJ Consultar procesos`: fuente pública complementaria oficial; consulta
  manual con verificaciones del portal (incl. reCAPTCHA); no se elude CAPTCHA,
  no se automatiza acceso condicionado ni se consulta información privada.
- `procesos`, `actuaciones`, `expedientes` locales pueden quedar vinculados
  por `proceso_id`; no se inventan actuaciones ni novedades.

Una fuente con error no equivale a `sin cambios` ni a `sin registro`.
"""

from __future__ import annotations

import csv
import hashlib
import html
import io
import json
import os
import re
import threading
import time
import unicodedata
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from typing import Any
from urllib.parse import urljoin, urlparse

import requests as _requests

import db
import ramajudicial

UTC_LOCAL = timezone(timedelta(hours=-5))
TITLE = "Dependiente Judicial 2.0"
SOURCE_RAMA = "ramajudicial"
SOURCE_MICROSITIO = "micrositio"
SOURCES = (SOURCE_RAMA, SOURCE_MICROSITIO)
OWNER_ADMIN = "admin"
OWNER_ABOGADO = "abogado"

# SIUGJ · Consultar procesos. Fuente pública complementaria de la Rama
# Judicial. Su formulario exige verificación reCAPTCHA para ejecutar búsquedas;
# se ofrece como fuente oficial para consulta/revisión, no se automatiza ni se
# intenta eludir esa verificación. El portal no sustituye el radicado 23 ni la
# revisión del expediente. Criterios publicados por SIUGJ: nombre completo
# exacto, documento de identidad o CUP (mínimo 8 caracteres); documento y CUP
# se buscan por prefijo.
SOURCE_SIUGJ = "siugj"
SIUGJ_CONSULTA_PROCESO_URL = "https://siugj.ramajudicial.gov.co/principalPortal/consultarProceso.php"
SIUGJ_CONSULTA_URL = SIUGJ_CONSULTA_PROCESO_URL
SIUGJ_URL = SIUGJ_CONSULTA_PROCESO_URL
FUENTES_CONSULTA = (
    {
        "clave": SOURCE_SIUGJ,
        "nombre": "SIUGJ · Consultar procesos",
        "url": SIUGJ_CONSULTA_PROCESO_URL,
        "criterio": "Nombre completo exacto, documento de identidad o CUP; mínimo 8 caracteres; documento y CUP se buscan por prefijo.",
        "acceso": "Consulta pública con verificación reCAPTCHA; revisión manual, sin automatización ni evasión.",
        "automatico": False,
    },
)
SIUGJ_METODOLOGIA = (
    "SIUGJ Consultar procesos (https://siugj.ramajudicial.gov.co/principalPortal/consultarProceso.php): "
    "fuente oficial complementaria para revisión manual por nombre completo exacto, documento de identidad o CUP; "
    "mínimo 8 caracteres; documento y CUP se buscan por prefijo; requiere reCAPTCHA; "
    "no se automatiza, no se evade verificación, no se consulta información privada y "
    "ni `sin coincidencia` ni `sin datos` pueden inferirse sin respuesta verificada."
)

MAX_MICROSITE_BYTES = 1_500_000
MAX_SNIPPETS = 8
MAX_LINKS = 40

_SCHEDULER_LOCK = threading.Lock()
_SCHEDULER_STARTED = False
_SCAN_LOCK = threading.Lock()


def _ahora() -> datetime:
    return datetime.now(UTC_LOCAL)


def _stamp() -> str:
    return _ahora().isoformat(timespec="seconds")


def _today() -> str:
    return _ahora().date().isoformat()


def _json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)


def _canonical(value: Any) -> str:
    return _json(value)


def _hash(value: Any) -> str:
    return hashlib.sha256(_canonical(value).encode("utf-8")).hexdigest()


def _safe(value: Any, max_len: int = 1000) -> str:
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value)).strip()[:max_len]


def _norm(value: Any) -> str:
    text = unicodedata.normalize("NFD", "" if value is None else str(value))
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-zA-Z0-9]+", " ", text.lower())).strip()


def _radicado(value: str) -> str:
    digits = "".join(ch for ch in (value or "") if ch.isdigit())
    return digits


def _micrositio_valido(url: str) -> bool:
    try:
        parsed = urlparse((url or "").strip())
        if parsed.scheme != "https":
            return False
        if parsed.username or parsed.password:
            return False
        host = (parsed.hostname or "").lower().rstrip(".")
        if not (host == "ramajudicial.gov.co" or host.endswith(".ramajudicial.gov.co")):
            return False
        if parsed.port not in (None, 443):
            return False
        return True
    except (ValueError, TypeError):
        return False


def iniciar() -> None:
    """Crea tablas persistentes; no destruye registros ni reportes previos."""
    db.ejecutar(
        """
        CREATE TABLE IF NOT EXISTS dependiente_judicial_vigilancias (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner_tipo TEXT NOT NULL,
            owner_id INTEGER NOT NULL DEFAULT 0,
            nombre TEXT DEFAULT '',
            radicado TEXT DEFAULT '',
            despacho TEXT DEFAULT '',
            micrositio TEXT DEFAULT '',
            proceso_id INTEGER DEFAULT NULL,
            notas TEXT DEFAULT '',
            activo INTEGER NOT NULL DEFAULT 1,
            creado_el TEXT NOT NULL,
            actualizado_el TEXT NOT NULL
        )
        """
    )
    db.ejecutar("CREATE INDEX IF NOT EXISTS idx_dj_vigilancias_owner ON dependiente_judicial_vigilancias(owner_tipo, owner_id, activo)")
    db.ejecutar("CREATE INDEX IF NOT EXISTS idx_dj_vigilancias_radicado ON dependiente_judicial_vigilancias(radicado)")
    db.ejecutar(
        """
        CREATE TABLE IF NOT EXISTS dependiente_judicial_snapshots (
            watch_id INTEGER NOT NULL,
            fuente TEXT NOT NULL,
            snapshot_fecha TEXT NOT NULL,
            capturado_el TEXT NOT NULL,
            payload_json TEXT NOT NULL DEFAULT '{}',
            payload_hash TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (watch_id, fuente, snapshot_fecha)
        )
        """
    )
    db.ejecutar(
        """
        CREATE TABLE IF NOT EXISTS dependiente_judicial_alertas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            watch_id INTEGER NOT NULL,
            owner_tipo TEXT NOT NULL,
            owner_id INTEGER NOT NULL DEFAULT 0,
            fecha_reporte TEXT NOT NULL,
            fecha_detectada TEXT NOT NULL,
            fuente TEXT NOT NULL,
            tipo TEXT NOT NULL,
            severidad TEXT NOT NULL DEFAULT 'media',
            titulo TEXT NOT NULL,
            detalle TEXT NOT NULL DEFAULT '',
            url TEXT DEFAULT '',
            payload_json TEXT DEFAULT '{}',
            creado_el TEXT NOT NULL
        )
        """
    )
    db.ejecutar("CREATE INDEX IF NOT EXISTS idx_dj_alertas_owner_fecha ON dependiente_judicial_alertas(owner_tipo, owner_id, fecha_reporte)")
    db.ejecutar("CREATE INDEX IF NOT EXISTS idx_dj_alertas_watch_fecha ON dependiente_judicial_alertas(watch_id, fecha_reporte)")
    db.ejecutar(
        """
        CREATE TABLE IF NOT EXISTS dependiente_judicial_reportes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner_tipo TEXT NOT NULL,
            owner_id INTEGER NOT NULL DEFAULT 0,
            fecha TEXT NOT NULL,
            titulo TEXT NOT NULL,
            resumen TEXT DEFAULT '',
            payload_json TEXT NOT NULL DEFAULT '{}',
            creado_el TEXT NOT NULL,
            UNIQUE(owner_tipo, owner_id, fecha)
        )
        """
    )


def crear_vigilancia(owner_tipo: str, owner_id: int, datos: dict[str, Any]) -> int:
    """Agrega un proceso indicado. Requiere radicado, nombre o micrositio."""
    radicado = _radicado(_safe(datos.get("radicado"), 120))
    nombre = _safe(datos.get("nombre"), 240)
    micrositio = _safe(datos.get("micrositio"), 800)
    despacho = _safe(datos.get("despacho"), 300)
    notas = _safe(datos.get("notas"), 2000)
    proceso_id = datos.get("proceso_id")
    try:
        proceso_id = int(proceso_id) if proceso_id else None
    except (TypeError, ValueError):
        proceso_id = None

    if not radicado and not nombre and not micrositio and not proceso_id:
        raise ValueError("Indica radicado, nombre del proceso, proceso local o micrositio.")
    if micrositio and not _micrositio_valido(micrositio):
        raise ValueError("El micrositio debe ser HTTPS y pertenecer a *.ramajudicial.gov.co.")
    if radicado and len(radicado) not in {23}:
        # Se permite consultar temporalmente, pero se informa claramente que
        # el API público espera 23 dígitos.
        datos.setdefault("_aviso_radicado", True)

    ahora = _stamp()
    nuevo_id = db.ejecutar(
        """
        INSERT INTO dependiente_judicial_vigilancias
            (owner_tipo, owner_id, nombre, radicado, despacho, micrositio, proceso_id, notas, activo, creado_el, actualizado_el)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        """,
        (owner_tipo, int(owner_id or 0), nombre, radicado, despacho, micrositio, proceso_id, notas, ahora, ahora),
    )
    return int(nuevo_id)


def crear_vigilancias_desde_texto(owner_tipo: str, owner_id: int, texto: str, micrositio: str = "", nombre_base: str = "", despacho: str = "") -> tuple[int, int]:
    """Crea una vigilancia por línea; acepta radicados, nombres y URLs.

    Una línea puede contener un radicado de 23 dígitos; si no, se trata como
    nombre/proceso indicado. `micrositio`, `nombre_base` y `despacho` aplican
    a líneas que no sean URLs. Devuelve (creados, fallidos).
    """
    creados = fallidos = 0
    for raw_line in (texto or "").splitlines():
        linea = raw_line.strip()
        if not linea or linea.lower().startswith(("radicado", "nombre", "proceso")):
            continue
        datos: dict[str, Any] = {"despacho": despacho, "notas": "Creado desde Dependiente Judicial 2.0"}
        if _micrositio_valido(linea):
            datos["micrositio"] = linea
            datos["nombre"] = nombre_base or "Micrositio judicial indicado"
        else:
            digits = _radicado(linea)
            if len(digits) == 23:
                datos["radicado"] = digits
                datos["nombre"] = nombre_base or linea.replace(digits, "").strip(" -·|") or "Proceso indicado"
            else:
                datos["nombre"] = linea
        if micrositio:
            datos["micrositio"] = micrositio
        try:
            crear_vigilancia(owner_tipo, owner_id, datos)
            creados += 1
        except ValueError:
            fallidos += 1
    return creados, fallidos


def vigilancias(owner_tipo: str | None = None, owner_id: int | None = None, incluir_inactivas: bool = False, admin_todas: bool = False) -> list[dict[str, Any]]:
    sql = "SELECT v.*, p.titulo AS proceso_titulo, p.despacho AS proceso_despacho, p.estado AS proceso_estado FROM dependiente_judicial_vigilancias v LEFT JOIN procesos p ON p.id = v.proceso_id WHERE 1=1"
    params: list[Any] = []
    if not incluir_inactivas:
        sql += " AND v.activo = 1"
    if not admin_todas:
        sql += " AND v.owner_tipo = ? AND v.owner_id = ?"
        params.extend([owner_tipo or OWNER_ADMIN, int(owner_id or 0)])
    elif owner_tipo:
        sql += " AND v.owner_tipo = ? AND v.owner_id = ?"
        params.extend([owner_tipo, int(owner_id or 0)])
    sql += " ORDER BY v.activo DESC, v.id DESC"
    return db.consultar(sql, tuple(params))


def vigilancia_por_id(watch_id: int) -> dict[str, Any] | None:
    filas = db.consultar("SELECT * FROM dependiente_judicial_vigilancias WHERE id = ?", (int(watch_id),))
    return filas[0] if filas else None


def pausar_vigilancia(watch_id: int, owner_tipo: str, owner_id: int, admin: bool = False) -> bool:
    sql = "UPDATE dependiente_judicial_vigilancias SET activo = 0, actualizado_el = ? WHERE id = ?"
    params: list[Any] = [_stamp(), int(watch_id)]
    if not admin:
        sql += " AND owner_tipo = ? AND owner_id = ?"
        params.extend([owner_tipo, int(owner_id or 0)])
    db.ejecutar(sql, tuple(params))
    return True


def eliminar_vigilancia(watch_id: int, owner_tipo: str, owner_id: int, admin: bool = False) -> bool:
    """Elimina vigilancia propia. No borra procesos judiciales externos."""
    sql = "DELETE FROM dependiente_judicial_vigilancias WHERE id = ?"
    params: list[Any] = [int(watch_id)]
    if not admin:
        sql += " AND owner_tipo = ? AND owner_id = ?"
        params.extend([owner_tipo, int(owner_id or 0)])
    db.ejecutar(sql, tuple(params))
    return True


def _rama_record(p: dict[str, Any]) -> dict[str, Any]:
    return {
        "idProceso": p.get("idProceso") or "",
        "idConexion": p.get("idConexion") or "",
        "llaveProceso": _safe(p.get("llaveProceso") or p.get("numeroRadicacion"), 80),
        "fechaProceso": _safe(p.get("fechaProceso"), 40),
        "fechaUltimaActuacion": _safe(p.get("fechaUltimaActuacion"), 40),
        "despacho": _safe(p.get("despacho"), 300),
        "departamento": _safe(p.get("departamento"), 100),
        "sujetosProcesales": _safe(p.get("sujetosProcesales"), 2500),
        "esPrivado": bool(p.get("esPrivado")),
        "idConexionExtra": _safe(p.get("idConexion"), 40),
    }


def _rama_sort_key(record: dict[str, Any]) -> str:
    return _canonical(record)


def _scan_ramajudicial(watch: dict[str, Any]) -> dict[str, Any]:
    query_radicado = _safe(watch.get("radicado"), 80)
    query_nombre = _safe(watch.get("nombre"), 240)
    query = query_radicado or query_nombre or _safe(watch.get("proceso_titulo"), 240)

    # Proceso local indicado sin radicado/nombre externo.
    if not query_radicado and not query_nombre and watch.get("proceso_id"):
        local = db.consultar(
            "SELECT p.* FROM procesos p WHERE p.id = ?",
            (int(watch["proceso_id"]),),
        )
        if local:
            query_nombre = _safe(local[0].get("titulo"), 240)
            query = query_nombre
            if not watch.get("despacho"):
                watch = dict(watch, despacho=local[0].get("despacho") or "")

    payload_base = {"query": query, "query_radicado": query_radicado, "query_nombre": query_nombre, "fuente_url": "https://consultaprocesos.ramajudicial.gov.co/Procesos/Index"}
    if not query:
        return {**payload_base, "ok": True, "estado": "no_query", "matches": [], "mensaje": "No hay radicado, nombre ni proceso local para consultar en Rama Judicial."}

    if query_radicado:
        resultado = ramajudicial.consultar_radicado_resultado(query_radicado, limite=50, solo_activos=False)
        fuente_url = "https://consultaprocesos.ramajudicial.gov.co/Procesos/NumeroRadicacion"
    else:
        resultado = ramajudicial.consultar_nombre_resultado(query_nombre or query, limite=50, solo_activos=False)
        fuente_url = "https://consultaprocesos.ramajudicial.gov.co/Procesos/NombreRazonSocial"

    if not resultado.get("ok"):
        return {**payload_base, "ok": False, "estado": "error", "matches": [], "mensaje": resultado.get("mensaje") or "Rama Judicial no respondió.", "fuente_url": fuente_url}

    raw_matches = [_rama_record(p) for p in resultado.get("procesos") or [] if isinstance(p, dict)]
    raw_matches.sort(key=_rama_sort_key)
    estado = "coincidencia" if raw_matches else "sin_datos"
    return {**payload_base, "ok": True, "estado": estado, "matches": raw_matches, "mensaje": resultado.get("mensaje") or "", "fuente_url": fuente_url}


class _ReadableHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.links: list[dict[str, str]] = []
        self._skip = 0
        self._base = ""

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag in {"script", "style", "noscript", "svg", "canvas"}:
            self._skip += 1
        if tag in {"p", "div", "section", "article", "tr", "li", "h1", "h2", "h3", "h4", "br"}:
            self.parts.append("\n")
        if tag == "a":
            attrs_dict = dict(attrs)
            href = attrs_dict.get("href") or ""
            if href:
                self._pending_link_href = href

    def handle_endtag(self, tag):
        if tag.lower() in {"script", "style", "noscript", "svg", "canvas"} and self._skip:
            self._skip -= 1
        if tag.lower() in {"p", "div", "section", "article", "tr", "li", "h1", "h2", "h3", "h4"}:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def _extract_html(raw_html: str, base_url: str) -> tuple[str, list[dict[str, str]]]:
    parser = _ReadableHTML()
    try:
        parser.feed(raw_html)
    except Exception:
        pass
    text = html.unescape(" ".join(parser.parts))
    text = re.sub(r"[ \t\r\f\v]+", " ", text)
    text = re.sub(r"\n\s+", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()

    links: list[dict[str, str]] = []
    for match in re.finditer(r"<a\s+[^>]*href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", raw_html, re.I | re.S):
        href, inner = match.groups()
        label = re.sub(r"<[^>]+>", " ", inner)
        label = _safe(html.unescape(label), 180)
        try:
            url = urljoin(base_url, html.unescape(href).strip())
        except ValueError:
            continue
        if not url.lower().startswith(("http://", "https://")):
            continue
        links.append({"url": url, "text": label})
        if len(links) >= MAX_LINKS:
            break
    return text, links


def _microsite_relevant_links(links: list[dict[str, str]], base_url: str, terms: list[str]) -> list[dict[str, str]]:
    try:
        base_host = (urlparse(base_url).hostname or "").lower()
    except ValueError:
        base_host = ""
    keywords = ("actuac", "proces", "publicac", "edicto", "notific", "sentencia", "providencia", "auto", "audiencia", "expediente", "radicado", "judicial")
    term_norms = [_norm(t) for t in terms if _norm(t)]
    output = []
    seen = set()
    for link in links:
        url = link.get("url") or ""
        try:
            parsed = urlparse(url)
            host = (parsed.hostname or "").lower()
        except ValueError:
            continue
        if not (host == base_host or (host == "ramajudicial.gov.co" or host.endswith(".ramajudicial.gov.co"))):
            continue
        if parsed.scheme != "https":
            continue
        label = _norm(link.get("text") or "")
        combined = _norm(url + " " + (link.get("text") or ""))
        relevant = any(k in combined for k in keywords) or any(t in combined for t in term_norms if len(t) >= 4)
        if not relevant:
            continue
        if url in seen:
            continue
        seen.add(url)
        output.append({"url": url, "text": link.get("text") or "", "label": label[:180]})
        if len(output) >= MAX_LINKS:
            break
    return output


def _snippets(text: str, terms: list[str]) -> list[str]:
    snippets = []
    seen = set()
    normalized = _norm(text)
    raw_clean = re.sub(r"\s+", " ", text).strip()
    needles = [_norm(t) for t in terms if _norm(t)]
    numeric_needles = ["".join(ch for ch in t if ch.isdigit()) for t in terms if len("".join(ch for ch in t if ch.isdigit())) >= 4]
    positions = []
    lower_raw = raw_clean.lower()
    for needle in needles + numeric_needles:
        if not needle:
            continue
        # Buscar sobre texto normalizado pierde offsets; búsqueda casefold simple
        # sobre original mantiene snippets útiles cuando hay match literal.
        idx = lower_raw.find(needle.lower())
        if idx < 0:
            idx = lower_raw.find(needle.lower().replace(" ", ""))
        if idx >= 0:
            positions.append(idx)
    if not positions:
        for kw in ("actuación", "actuacion", "sentencia", "auto", "audiencia", "edicto", "notificación", "notificacion", "publicación", "publicacion"):
            idx = lower_raw.find(kw)
            if idx >= 0:
                positions.append(idx)
    for idx in sorted(set(positions))[:MAX_SNIPPETS]:
        start = max(0, idx - 120)
        end = min(len(raw_clean), idx + 260)
        snippet = raw_clean[start:end].strip()
        if snippet and snippet not in seen:
            seen.add(snippet)
            snippets.append(snippet)
    if not snippets and raw_clean:
        snippets.append(raw_clean[:360])
    return snippets[:MAX_SNIPPETS]


def _query_match(text: str, watch: dict[str, Any]) -> bool:
    radicado = _radicado(_safe(watch.get("radicado"), 120))
    nombre = _safe(watch.get("nombre"), 240) or _safe(watch.get("proceso_titulo"), 240)
    page_digits = "".join(ch for ch in text if ch.isdigit())
    if radicado and radicado in page_digits:
        return True
    norm_text = _norm(text)
    tokens = [t for t in _norm(nombre).split(" ") if t]
    if len(tokens) >= 2:
        return all(token in norm_text for token in tokens)
    if len(tokens) == 1 and len(tokens[0]) >= 4:
        return tokens[0] in norm_text
    return False


def _scan_micrositio(watch: dict[str, Any]) -> dict[str, Any]:
    url = _safe(watch.get("micrositio"), 800)
    payload_base = {"micrositio_url": url, "fuente_url": url}
    if not url:
        return {**payload_base, "ok": True, "estado": "no_configurado", "match": False, "content_hash": "", "snippets": [], "links": [], "mensaje": "No se indicó micrositio oficial del juzgado."}
    if not _micrositio_valido(url):
        return {**payload_base, "ok": False, "estado": "error", "match": False, "content_hash": "", "snippets": [], "links": [], "mensaje": "URL no permitida. Solo HTTPS *.ramajudicial.gov.co."}

    try:
        respuesta = _requests.get(
            url,
            headers={"User-Agent": "DerechosOn-DependienteJudicial/2.0", "Accept": "text/html,application/xhtml+xml"},
            timeout=max(5, min(30, int(os.environ.get("DJ_MICROSITIO_TIMEOUT") or 15))),
            allow_redirects=True,
        )
    except _requests.Timeout:
        return {**payload_base, "ok": False, "estado": "error", "match": False, "content_hash": "", "snippets": [], "links": [], "mensaje": "Tiempo de espera agotado."}
    except _requests.RequestException:
        return {**payload_base, "ok": False, "estado": "error", "match": False, "content_hash": "", "snippets": [], "links": [], "mensaje": "No se pudo conectar con el micrositio."}

    if respuesta.status_code != 200:
        return {**payload_base, "ok": False, "estado": "error", "match": False, "content_hash": "", "snippets": [], "links": [], "mensaje": "Micrositio respondió HTTP %s." % respuesta.status_code}
    final_url = respuesta.url or url
    if not _micrositio_valido(final_url):
        return {**payload_base, "ok": False, "estado": "error", "match": False, "content_hash": "", "snippets": [], "links": [], "mensaje": "Redirección no permitida fuera de Rama Judicial."}
    content_type = (respuesta.headers.get("Content-Type") or "").lower()
    if content_type and not any(k in content_type for k in ("html", "text", "xhtml")):
        return {**payload_base, "ok": False, "estado": "error", "match": False, "content_hash": "", "snippets": [], "links": [], "mensaje": "El micrositio no devolvió HTML."}
    raw_bytes = respuesta.content[:MAX_MICROSITE_BYTES]
    encoding = respuesta.encoding or "utf-8"
    try:
        raw_html = raw_bytes.decode(encoding, errors="replace")
    except (LookupError, UnicodeDecodeError):
        raw_html = raw_bytes.decode("utf-8", errors="replace")

    text, raw_links = _extract_html(raw_html, final_url)
    terms = [_safe(watch.get("radicado"), 120), _safe(watch.get("nombre"), 240), _safe(watch.get("despacho"), 300)]
    query_radicado = _radicado(_safe(watch.get("radicado"), 120))
    page_digits = "".join(ch for ch in text if ch.isdigit())
    match = _query_match(text, watch)
    relevant_links = _microsite_relevant_links(raw_links, final_url, [t for t in terms if t])
    snippets = _snippets(text, [t for t in terms if t]) if match or query_radicado or watch.get("nombre") else _snippets(text, [])
    content_hash = _hash({"text": re.sub(r"\s+", " ", text).strip(), "links": sorted(l.get("url", "") for l in relevant_links)})

    return {
        **payload_base,
        "ok": True,
        "estado": "coincidencia" if match else "sin_datos",
        "match": match,
        "content_hash": content_hash,
        "snippets": snippets,
        "links": relevant_links,
        "mensaje": "Coincidencia en micrositio." if match else "Micrositio consultado sin coincidencia para el proceso; se vigilan cambios publicados.",
        "page_title": _safe((re.search(r"<title[^>]*>(.*?)</title>", raw_html, re.I | re.S) or [None, ""])[1], 180) if re.search(r"<title[^>]*>(.*?)</title>", raw_html, re.I | re.S) else "",
        "url_consultada": final_url,
    }


def _snapshot_previo(watch_id: int, fuente: str, fecha: str) -> dict[str, Any]:
    filas = db.consultar(
        """
        SELECT payload_json FROM dependiente_judicial_snapshots
        WHERE watch_id = ? AND fuente = ? AND snapshot_fecha <= ?
        ORDER BY snapshot_fecha DESC, capturado_el DESC LIMIT 1
        """,
        (int(watch_id), fuente, fecha),
    )
    if not filas:
        return {}
    try:
        value = json.loads(filas[0].get("payload_json") or "{}")
    except ValueError:
        return {}
    return value if isinstance(value, dict) else {}


def _snapshot_guardar(watch_id: int, fuente: str, fecha: str, payload: dict[str, Any]) -> None:
    db.ejecutar("DELETE FROM dependiente_judicial_snapshots WHERE watch_id = ? AND fuente = ? AND snapshot_fecha = ?", (int(watch_id), fuente, fecha))
    db.ejecutar(
        "INSERT INTO dependiente_judicial_snapshots (watch_id,fuente,snapshot_fecha,capturado_el,payload_json,payload_hash) VALUES (?,?,?,?,?,?)",
        (int(watch_id), fuente, fecha, _stamp(), _json(payload), _hash(payload)),
    )


def _alerta(watch: dict[str, Any], fecha: str, fuente: str, tipo: str, titulo: str, detalle: str, severidad: str = "media", url: str = "", payload: dict[str, Any] | None = None) -> None:
    db.ejecutar(
        """
        INSERT INTO dependiente_judicial_alertas
            (watch_id,owner_tipo,owner_id,fecha_reporte,fecha_detectada,fuente,tipo,severidad,titulo,detalle,url,payload_json,creado_el)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        """,
        (
            int(watch["id"]), watch.get("owner_tipo") or OWNER_ADMIN, int(watch.get("owner_id") or 0), fecha, _stamp(), fuente,
            tipo, severidad, _safe(titulo, 300), _safe(detalle, 3000), _safe(url, 800), _json(payload or {}), _stamp(),
        ),
    )


def _watch_label(watch: dict[str, Any]) -> str:
    return _safe(watch.get("nombre") or watch.get("radicado") or watch.get("micrositio") or watch.get("proceso_titulo") or ("Vigilancia #%s" % watch.get("id")), 240)


def _record_key(record: dict[str, Any]) -> str:
    return _canonical([record.get("llaveProceso"), record.get("idProceso"), record.get("idConexion"), record.get("despacho")])


def _record_changes(previous: list[dict[str, Any]], current: list[dict[str, Any]]) -> list[dict[str, Any]]:
    prev_by_key = {_record_key(r): r for r in previous if isinstance(r, dict)}
    curr_by_key = {_record_key(r): r for r in current if isinstance(r, dict)}
    changes: list[dict[str, Any]] = []
    fields = ["fechaUltimaActuacion", "fechaProceso", "despacho", "sujetosProcesales", "departamento", "idConexionExtra"]
    for key, curr in curr_by_key.items():
        if key not in prev_by_key:
            changes.append({"tipo": "proceso_nuevo", "clave": key, "campos": [], "detalle": "Apareció un proceso/resultado no visto en el corte anterior."})
            continue
        old = prev_by_key[key]
        for field in fields:
            old_value = _safe(old.get(field), 1200)
            new_value = _safe(curr.get(field), 1200)
            if old_value != new_value:
                changes.append({"tipo": "cambio", "clave": key, "campo": field, "antes": old_value, "ahora": new_value})
    for key in prev_by_key:
        if key not in curr_by_key:
            changes.append({"tipo": "proceso_retirado", "clave": key, "campos": [], "detalle": "Un proceso/resultado del corte anterior ya no aparece."})
    return changes


def _scan_fuente(watch: dict[str, Any], fuente: str, fecha: str) -> None:
    label = _watch_label(watch)
    previo = _snapshot_previo(int(watch["id"]), fuente, fecha)
    current = _scan_ramajudicial(watch) if fuente == SOURCE_RAMA else _scan_micrositio(watch)
    _snapshot_guardar(int(watch["id"]), fuente, fecha, current)

    fuente_url = current.get("fuente_url") or current.get("micrositio_url") or ""
    if current.get("ok") is False:
        _alerta(watch, fecha, fuente, "fuente_error", "%s · no se pudo verificar %s" % (label, fuente), current.get("mensaje") or "Fuente no disponible; no equivale a ausencia de cambios.", "media", fuente_url, current)
        return
    if current.get("estado") in {"no_query", "no_configurado"}:
        return

    if fuente == SOURCE_RAMA:
        previous_matches = previo.get("matches") or []
        current_matches = current.get("matches") or []
        previo_ok = bool(previo) and previo.get("ok") is not False and previo.get("estado") != "error"
        if current_matches:
            if not previo or not (previo.get("matches") or []):
                _alerta(watch, fecha, fuente, "nueva_coincidencia", "%s · información verificada en Rama Judicial" % label, "Se encontraron %d resultado(s)." % len(current_matches), "alta", fuente_url, current)
            elif _canonical(previous_matches) != _canonical(current_matches):
                changes = _record_changes(previous_matches, current_matches)
                if not changes:
                    _alerta(watch, fecha, fuente, "cambio", "%s · cambio en Rama Judicial" % label, "El resultado judicial cambió desde el último corte.", "alta", fuente_url, {"antes": previous_matches, "ahora": current_matches})
                for change in changes[:20]:
                    field = change.get("campo") or "resultados"
                    if change.get("tipo") == "cambio":
                        detalle = "%s: %s → %s" % (field, change.get("antes") or "—", change.get("ahora") or "—")
                        tipo = "nueva_actuacion" if field == "fechaUltimaActuacion" else "cambio"
                        severidad = "alta" if field in {"fechaUltimaActuacion", "fechaProceso"} else "media"
                    else:
                        detalle = change.get("detalle") or "Cambio en resultados."
                        tipo = change.get("tipo") or "cambio"
                        severidad = "media"
                    _alerta(watch, fecha, fuente, tipo, "%s · %s" % (label, field.replace("_", " ")), detalle, severidad, fuente_url, change)
        elif previo_ok and (previo.get("matches") or []):
            _alerta(watch, fecha, fuente, "resultado_retirado", "%s · resultado que aparecía antes ya no aparece" % label, "La consulta respondió sin resultados; verificar en la fuente. No se infiere anulación.", "alta", fuente_url, {"antes": previous_matches})
        return

    # Micrositio: cambios de contenido, coincidencias y enlaces relevantes.
    if not previo:
        if current.get("match"):
            _alerta(watch, fecha, fuente, "nueva_coincidencia", "%s · coincidencia en micrositio" % label, current.get("mensaje") or "Nueva información encontrada.", "alta", current.get("url_consultada") or fuente_url, current)
        return
    if _canonical(previo) == _canonical(current):
        return

    if current.get("match") and not previo.get("match"):
        _alerta(watch, fecha, fuente, "nueva_coincidencia", "%s · nueva coincidencia en micrositio" % label, current.get("mensaje") or "Apareció contenido para el proceso.", "alta", current.get("url_consultada") or fuente_url, current)
    if previo.get("match") and not current.get("match"):
        _alerta(watch, fecha, fuente, "resultado_retirado", "%s · coincidencia retirada del micrositio" % label, "El contenido relevante ya no aparece; verificar publicación original.", "alta", current.get("url_consultada") or fuente_url, current)

    prev_links = {l.get("url") for l in (previo.get("links") or []) if isinstance(l, dict)}
    curr_links = {l.get("url") for l in (current.get("links") or []) if isinstance(l, dict)}
    nuevos = sorted(curr_links - prev_links)
    retirados = sorted(prev_links - curr_links)
    if nuevos:
        _alerta(watch, fecha, fuente, "enlaces_nuevos", "%s · nuevos enlaces judiciales" % label, "\n".join(nuevos[:12]), "media", current.get("url_consultada") or fuente_url, {"nuevos": nuevos})
    if retirados:
        _alerta(watch, fecha, fuente, "enlaces_retirados", "%s · enlaces retirados" % label, "\n".join(retirados[:12]), "baja", current.get("url_consultada") or fuente_url, {"retirados": retirados})
    if current.get("content_hash") and previo.get("content_hash") and current.get("content_hash") != previo.get("content_hash"):
        _alerta(watch, fecha, fuente, "contenido_cambiado", "%s · contenido del micrositio modificado" % label, "El contenido publicado cambió. Revisar snippets y enlaces; no se infiere el tipo jurídico del cambio.", "media", current.get("url_consultada") or fuente_url, {"snippets": current.get("snippets") or []})


def _alertas_fecha(owner_tipo: str, owner_id: int, fecha: str, admin_todas: bool = False) -> list[dict[str, Any]]:
    sql = "SELECT a.*, v.nombre AS vigilancia, v.radicado, v.despacho AS vigilancia_despacho FROM dependiente_judicial_alertas a LEFT JOIN dependiente_judicial_vigilancias v ON v.id = a.watch_id WHERE a.fecha_reporte = ?"
    params: list[Any] = [fecha]
    if not admin_todas:
        sql += " AND a.owner_tipo = ? AND a.owner_id = ?"
        params.extend([owner_tipo, int(owner_id or 0)])
    sql += " ORDER BY CASE a.severidad WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END, a.id"
    return db.consultar(sql, tuple(params))


def _owner_reportes(owner_tipo: str, owner_id: int, limite: int = 30, admin_todas: bool = False) -> list[dict[str, Any]]:
    sql = "SELECT * FROM dependiente_judicial_reportes WHERE 1=1"
    params: list[Any] = []
    if not admin_todas:
        sql += " AND owner_tipo = ? AND owner_id = ?"
        params.extend([owner_tipo, int(owner_id or 0)])
    sql += " ORDER BY fecha DESC, id DESC LIMIT %d" % max(1, min(120, int(limite or 30)))
    return db.consultar(sql, tuple(params))


def construir_reporte(owner_tipo: str, owner_id: int, fecha: str | None = None, admin_todas: bool = False) -> dict[str, Any]:
    fecha = fecha or _today()
    alertas = _alertas_fecha(owner_tipo, owner_id, fecha, admin_todas=admin_todas)
    vigilados = vigilancias(owner_tipo, owner_id, admin_todas=admin_todas)
    por_tipo: dict[str, int] = {}
    por_fuente: dict[str, int] = {}
    por_severidad: dict[str, int] = {}
    for alerta in alertas:
        por_tipo[alerta.get("tipo") or "otro"] = por_tipo.get(alerta.get("tipo") or "otro", 0) + 1
        por_fuente[alerta.get("fuente") or "otra"] = por_fuente.get(alerta.get("fuente") or "otra", 0) + 1
        por_severidad[alerta.get("severidad") or "media"] = por_severidad.get(alerta.get("severidad") or "media", 0) + 1
    fuentes_con_error = sum(1 for a in alertas if a.get("tipo") == "fuente_error")
    return {
        "titulo": TITLE + " · Informe diario",
        "fecha": fecha,
        "generado_el": _stamp(),
        "owner_tipo": owner_tipo,
        "owner_id": owner_id,
        "procesos_vigilados": len(vigilados),
        "total_alertas": len(alertas),
        "alertas_alta": por_severidad.get("alta", 0),
        "alertas_media": por_severidad.get("media", 0),
        "alertas_baja": por_severidad.get("baja", 0),
        "fuentes_con_error": fuentes_con_error,
        "por_tipo": por_tipo,
        "por_fuente": por_fuente,
        "por_severidad": por_severidad,
        "alertas": alertas,
        "vigilancias": vigilados,
        "metodologia": [
            "Corte diario con snapshot persistente por vigilancia y fuente; cambios contra el último corte disponible.",
            "Rama Judicial pública; no se consultan procesos privados ni se infieren actuaciones sin respuesta verificada.",
            SIUGJ_METODOLOGIA,
            "Micrositios HTTPS oficiales *.ramajudicial.gov.co; HTML público, matching, hash, snippets y enlaces relevantes.",
            "Fuente con error, no configurada, sin datos, sin coincidencia, cambio confirmado y retiro son estados distintos.",
            "Una alerta indica cambio observado; no constituye análisis jurídico, confirmación procesal ni sustitución de expediente oficial.",
        ],
        "fuentes_consulta": list(FUENTES_CONSULTA),
    }


def ejecutar_diario(fecha: str | None = None, owner_tipo: str | None = None, owner_id: int | None = None, admin_todas: bool = True) -> list[dict[str, Any]]:
    """Escanea vigilancias activas y genera/actualiza informes diarios por owner."""
    iniciar()
    fecha = fecha or _today()
    if not _SCAN_LOCK.acquire(blocking=False):
        return []
    try:
        consultas = vigilancias(owner_tipo, owner_id, admin_todas=admin_todas if not owner_tipo else False)
        owners = {(w.get("owner_tipo") or OWNER_ADMIN, int(w.get("owner_id") or 0)) for w in consultas}
        if owner_tipo:
            owners.add((owner_tipo, int(owner_id or 0)))
        for watch in consultas:
            wid = int(watch["id"])
            db.ejecutar("DELETE FROM dependiente_judicial_alertas WHERE watch_id = ? AND fecha_reporte = ?", (wid, fecha))
            for fuente in SOURCES:
                try:
                    _scan_fuente(watch, fuente, fecha)
                except Exception as exc:
                    # Nunca convertir error interno en ausencia; no registrar datos privados.
                    print("[dependiente-judicial] error fuente=%s watch=%s tipo=%s" % (fuente, wid, type(exc).__name__))
                    _alerta(watch, fecha, fuente, "fuente_error", "%s · error interno verificando fuente" % _watch_label(watch), "No se pudo completar la verificación; no equivale a ausencia de cambios.", "media", payload={"error_tipo": type(exc).__name__})
        if not owners:
            owners.add((OWNER_ADMIN, 0))
        generated = []
        for owner, oid in sorted(owners):
            reporte = construir_reporte(owner, oid, fecha, admin_todas=False)
            resumen = "%d vigilancia(s) · %d alerta(s): %d alta, %d media, %d baja · %d fuente(s) con error." % (
                reporte["procesos_vigilados"], reporte["total_alertas"], reporte["alertas_alta"], reporte["alertas_media"], reporte["alertas_baja"], reporte["fuentes_con_error"]
            )
            db.ejecutar("DELETE FROM dependiente_judicial_reportes WHERE owner_tipo = ? AND owner_id = ? AND fecha = ?", (owner, oid, fecha))
            db.ejecutar(
                "INSERT INTO dependiente_judicial_reportes (owner_tipo,owner_id,fecha,titulo,resumen,payload_json,creado_el) VALUES (?,?,?,?,?,?,?)",
                (owner, oid, fecha, reporte["titulo"], resumen, _json(reporte), _stamp()),
            )
            generated.append(reporte)
        return generated
    finally:
        _SCAN_LOCK.release()


def reporte_guardado(owner_tipo: str, owner_id: int, fecha: str | None = None, admin_todas: bool = False) -> dict[str, Any]:
    iniciar()
    fecha = fecha or _today()
    if admin_todas:
        filas = db.consultar("SELECT * FROM dependiente_judicial_reportes WHERE fecha = ? ORDER BY id DESC LIMIT 1", (fecha,))
    else:
        filas = db.consultar("SELECT * FROM dependiente_judicial_reportes WHERE owner_tipo = ? AND owner_id = ? AND fecha = ? LIMIT 1", (owner_tipo, int(owner_id or 0), fecha))
    if filas:
        try:
            payload = json.loads(filas[0].get("payload_json") or "{}")
        except ValueError:
            payload = {}
        if isinstance(payload, dict):
            payload.setdefault("resumen_guardado", filas[0].get("resumen") or "")
            return payload
    return construir_reporte(owner_tipo, owner_id, fecha, admin_todas=admin_todas)


def reportes(owner_tipo: str, owner_id: int, limite: int = 30, admin_todas: bool = False) -> list[dict[str, Any]]:
    iniciar()
    return _owner_reportes(owner_tipo, owner_id, limite=limite, admin_todas=admin_todas)


def reporte_csv(reporte: dict[str, Any]) -> bytes:
    output = io.StringIO()
    fieldnames = ["fecha", "vigilancia", "radicado", "despacho", "fuente", "tipo", "severidad", "titulo", "detalle", "url", "fecha_detectada"]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    fecha = reporte.get("fecha") or _today()
    for a in reporte.get("alertas") or []:
        payload = a
        writer.writerow({
            "fecha": fecha,
            "vigilancia": _safe(a.get("vigilancia") or a.get("nombre") or "", 240),
            "radicado": _safe(a.get("radicado") or "", 80),
            "despacho": _safe(a.get("vigilancia_despacho") or a.get("despacho") or "", 300),
            "fuente": a.get("fuente") or "",
            "tipo": a.get("tipo") or "",
            "severidad": a.get("severidad") or "",
            "titulo": a.get("titulo") or "",
            "detalle": a.get("detalle") or "",
            "url": a.get("url") or "",
            "fecha_detectada": a.get("fecha_detectada") or "",
            **{k: payload.get(k, payload.get(k, "")) for k in []},
        })
    return ("\ufeff" + output.getvalue()).encode("utf-8")


def _scheduler_loop() -> None:
    check_seconds = max(300, int(os.environ.get("DJ_CHECK_SECONDS") or 3600))
    hora_min = max(0, min(23, int(os.environ.get("DJ_HORA_REPORTE") or 7)))
    while True:
        try:
            if os.environ.get("DJ_DISABLE", "").lower() not in {"1", "true", "si", "sí", "on"}:
                ahora = _ahora()
                if ahora.hour >= hora_min:
                    iniciar()
                    hoy = _today()
                    filas = db.consultar("SELECT id FROM dependiente_judicial_reportes WHERE fecha = ? LIMIT 1", (hoy,))
                    pendientes = db.consultar(
                        """
                        SELECT v.id FROM dependiente_judicial_vigilancias v
                        WHERE v.activo = 1 AND NOT EXISTS (
                            SELECT 1 FROM dependiente_judicial_snapshots s
                            WHERE s.watch_id = v.id AND s.snapshot_fecha = ?
                        ) LIMIT 1
                        """,
                        (hoy,),
                    )
                    if not filas or pendientes:
                        ejecutar_diario(fecha=hoy)
        except Exception as exc:
            print("[dependiente-judicial] scheduler error tipo=%s" % type(exc).__name__)
        time.sleep(check_seconds)


def iniciar_diario() -> None:
    """Scheduler diario; un solo hilo por proceso. Se puede desactivar DJ_DISABLE."""
    global _SCHEDULER_STARTED
    if os.environ.get("DJ_DISABLE", "").lower() in {"1", "true", "si", "sí", "on"}:
        return
    with _SCHEDULER_LOCK:
        if _SCHEDULER_STARTED:
            return
        _SCHEDULER_STARTED = True
        threading.Thread(target=_scheduler_loop, name="dependiente-judicial-diario", daemon=True).start()
