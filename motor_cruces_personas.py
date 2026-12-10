# -*- coding: utf-8 -*-
"""Cruces autorizados de nombres de personas naturales contra fuentes externas.

Este módulo NO scrapea ni consulta bases privadas por defecto. Cada fuente
requiere (1) habilitación explícita, (2) una base legal / autorización,
(3) una URL de API oficial o contractual y (4) credenciales cuando la fuente
las exija. El llamador también debe confirmar que la consulta está autorizada.

Contrato HTTP esperado (adaptable por proveedor con una capa intermedia):
    POST <URL>
    Authorization: Bearer <TOKEN>          # si existe TOKEN
    X-Api-Key: <API_KEY>                   # si existe API_KEY
    {"nombre": "Nombre Apellido", "tipo_persona": "natural",
     "finalidad": "...", "base_legal": "...", "max_resultados": 3}

Respuesta aceptada:
    {"resultados": [{"nombre": "...", "documento": "...",
                     "id": "...", "coincidencia": "..."}]}
También se aceptan listas directas y claves results/matches/coincidencias/data.
No se devuelven campos sensibles crudos (documento, cuentas, deuda, historial,
direcciones, teléfonos, correos, saldos, etc.); los identificadores se
enmascaran y solo se informa evidencia mínima de coincidencia.
"""

from __future__ import annotations

import os
import re
import threading
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from difflib import SequenceMatcher
from typing import Any
from urllib.parse import urlparse

import requests as _requests

SOURCE_KEYS = ("registraduria", "ruaf", "datacredito", "bancos")

SOURCES: dict[str, dict[str, Any]] = {
    "registraduria": {
        "nombre": "Registraduría",
        "descripcion": "Base autorizada de Registraduría · consulta por nombre; no sustituye certificados oficiales.",
        "url_env": ("REGISTRADURIA_NOMBRES_URL", "REGISTRADURIA_NOMBRES_API_URL", "REGISTRADURIA_PERSONAS_URL"),
        "token_env": ("REGISTRADURIA_API_TOKEN", "REGISTRADURIA_NOMBRES_TOKEN", "REGISTRADURIA_API_KEY"),
        "api_key_env": ("REGISTRADURIA_API_KEY",),
        "requisito": "API oficial/autorizada para consulta por nombre. La consulta de puesto de votación por documento (censo.py) no permite cruzar nombres.",
    },
    "ruaf": {
        "nombre": "RUAF",
        "descripcion": "Registro o base afiliada autorizada (RUAF); consulta mínima por nombre.",
        "url_env": ("RUAF_API_URL", "RUAF_URL"),
        "token_env": ("RUAF_API_TOKEN", "RUAF_TOKEN"),
        "api_key_env": ("RUAF_API_KEY",),
        "requisito": "Convenio/API autorizada, finalidad informada y permiso sobre el registro RUAF.",
    },
    "datacredito": {
        "nombre": "Datacrédito",
        "descripcion": "Consulta autorizada en Datacrédito; solo evidencia mínima de coincidencia, sin exponer historial crediticio.",
        "url_env": ("DATACREDITO_API_URL", "DATACREDITO_URL"),
        "token_env": ("DATACREDITO_API_TOKEN", "DATACREDITO_TOKEN"),
        "api_key_env": ("DATACREDITO_API_KEY", "DATACREDITO_CLIENT_ID"),
        "requisito": "Contrato Datacrédito, autorización del titular, base legal, finalidad y límite de consulta.",
    },
    "bancos": {
        "nombre": "Bancos",
        "descripcion": "Consulta bancaria autorizada; no devuelve cuentas, saldos ni movimientos.",
        "url_env": ("BANCOS_API_URL", "BANCOS_URL", "BANKS_API_URL"),
        "token_env": ("BANCOS_API_TOKEN", "BANCOS_TOKEN", "BANKS_API_TOKEN"),
        "api_key_env": ("BANCOS_API_KEY", "BANKS_API_KEY"),
        "requisito": "API bancaria/intermediario autorizado; autorización expresa del titular; no acceso a cuentas ni movimientos.",
    },
}

GLOBAL_ENABLED_ENV = "MOTOR_CRUCES_PERSONAS_HABILITADOS"
USER_AUTH_ENV = "MOTOR_CRUCES_PERSONAS_AUTORIZADOS"
LEGAL_BASIS_ENV = "MOTOR_CRUCES_BASE_LEGAL"
PURPOSE_ENV = "MOTOR_CRUCES_FINALIDAD"
MAX_NAMES_ENV = "MOTOR_CRUCES_MAX_NOMBRES"
MAX_RESULTS_ENV = "MOTOR_CRUCES_MAX_RESULTADOS"
TIMEOUT_ENV = "MOTOR_CRUCES_TIMEOUT"

DEFAULT_PURPOSE = "prospección comercial autorizada; verificación de identidad; prevención de fraude; mínimo dato necesario"

_SENSITIVE_FIELDS_NEVER_RETURNED = (
    "documento", "cedula", "numero_documento", "num_doc", "nit", "id",
    "cuenta", "cuentas", "saldo", "saldos", "deuda", "historial",
    "historial_crediticio", "movimientos", "transacciones", "telefono",
    "correo", "email", "direccion", "score_crediticio",
)

_PRINT_LOCK = threading.Lock()


def _truthy(value: Any) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "si", "sí", "yes", "on", "habilitado", "autorizado"}


def _env(names: tuple[str, ...] | list[str], default: str = "") -> str:
    for name in names:
        value = (os.environ.get(name) or "").strip()
        if value:
            return value
    return default


def _norm_name(value: Any) -> str:
    text = "" if value is None else str(value)
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = re.sub(r"[^a-zA-Z0-9]+", " ", text.lower()).strip()
    return re.sub(r"\s+", " ", text)


def _name_key(value: Any) -> str:
    return _norm_name(value)


def _name_tokens(value: Any) -> list[str]:
    return [token for token in _norm_name(value).split(" ") if token]


def _match_name(query: str, returned: str) -> dict[str, Any]:
    """Coincidencia prudente; nunca afirma identidad solo por similitud de nombre."""
    q = _norm_name(query)
    r = _norm_name(returned)
    if not q or not r:
        return {"tipo": "reportada_por_fuente", "confianza": None, "exacta": False}
    if q == r:
        return {"tipo": "exacta", "confianza": 1.0, "exacta": True}
    q_tokens = set(_name_tokens(query))
    r_tokens = set(_name_tokens(returned))
    if q_tokens and r_tokens and (q_tokens.issubset(r_tokens) or r_tokens.issubset(q_tokens)):
        return {"tipo": "posible", "confianza": 0.9, "exacta": False}
    ratio = SequenceMatcher(None, q, r).ratio()
    if ratio >= 0.88:
        return {"tipo": "aproximada", "confianza": round(ratio, 3), "exacta": False}
    return {"tipo": "reportada_por_fuente", "confianza": round(ratio, 3), "exacta": False}


def _mascara(value: Any) -> str:
    if value is None or value == "":
        return ""
    raw = str(value).strip()
    digits = "".join(ch for ch in raw if ch.isdigit())
    suffix_source = digits or raw
    if len(suffix_source) <= 4:
        return "*" * len(suffix_source)
    return "*" * max(4, len(suffix_source) - 4) + suffix_source[-4:]


def _safe_text(value: Any, max_len: int = 120) -> str:
    if value is None:
        return ""
    text = re.sub(r"\s+", " ", str(value)).strip()
    return text[:max_len]


def _result_list(payload: Any) -> list[Any]:
    if payload is None:
        return []
    if isinstance(payload, list):
        return payload
    if not isinstance(payload, dict):
        return []
    for key in ("resultados", "results", "matches", "coincidencias", "data", "records", "items", "hits"):
        value = payload.get(key)
        if isinstance(value, list):
            return value
    for key in ("resultado", "match", "coincidencia"):
        value = payload.get(key)
        if isinstance(value, dict):
            return [value]
    # Respuestas booleanas simples: sin datos personales adicionales.
    for key in ("encontrado", "found", "coincide", "match", "hit"):
        if payload.get(key) is True:
            return [payload]
    return []


def _returned_name(item: Any) -> str:
    if not isinstance(item, dict):
        return _safe_text(item)
    for key in (
        "nombre", "nombre_completo", "nombreCompleto", "nombre_apellido",
        "nombres_apellidos", "apellidos_nombres", "full_name", "name",
        "razon_social", "persona", "nombrePersona",
    ):
        value = item.get(key)
        if value:
            if isinstance(value, dict):
                for subkey in ("nombre", "nombre_completo", "name", "full_name"):
                    if value.get(subkey):
                        return _safe_text(value[subkey])
            return _safe_text(value)
    return ""


def _item_explicitly_not_match(item: Any) -> bool:
    if not isinstance(item, dict):
        return False
    for key in ("encontrado", "found", "coincide", "match", "hit"):
        if item.get(key) is False:
            return True
    return False


def _masked_identifier(item: Any) -> str:
    if not isinstance(item, dict):
        return ""
    for key in ("documento", "cedula", "numero_documento", "num_doc", "nit", "id", "identificador", "referencia"):
        if item.get(key):
            return _mascara(item[key])
    return ""


def _provided_match(item: Any) -> tuple[str, float | None]:
    if not isinstance(item, dict):
        return "", None
    label = _safe_text(item.get("tipo_coincidencia") or item.get("match_type"), 80)
    raw_score = item.get("confianza", item.get("score", item.get("match_score", item.get("puntaje"))))
    score = None
    try:
        score = float(raw_score)
        if score > 1:
            score = score / 100.0
        score = max(0.0, min(1.0, score))
    except (TypeError, ValueError):
        score = None
    return label, score


def _minimal_match(query_name: str, item: Any) -> dict[str, Any]:
    returned_name = _returned_name(item)
    computed = _match_name(query_name, returned_name) if returned_name else {"tipo": "reportada_por_fuente", "confianza": None, "exacta": False}
    provided_label, provided_score = _provided_match(item)
    match_type = computed["tipo"]
    confidence = computed.get("confianza")
    if provided_score is not None:
        confidence = provided_score
    if provided_label and match_type == "reportada_por_fuente":
        match_type = provided_label[:60]
    out = {
        "nombre_consultado": query_name,
        "nombre_coincidente": returned_name or query_name,
        "tipo_coincidencia": match_type,
        "confianza": confidence,
        "identificador_enmascarado": _masked_identifier(item),
        # No devolver documento, saldo, deuda, cuenta, historial, contacto, dirección,
        # movimientos ni respuesta cruda del proveedor.
    }
    if isinstance(item, dict):
        for key in ("estado", "categoria", "tipo", "fecha", "origen"):
            if item.get(key):
                out[key] = _safe_text(item[key], 80)
    return out


def _source_configured(source: dict[str, Any]) -> bool:
    return bool(_env(source["url_env"]))


def _safe_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    if parsed.scheme == "https":
        return True
    if parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}:
        return True
    return False


def _legal_ready() -> tuple[bool, str]:
    if not _truthy(os.environ.get(GLOBAL_ENABLED_ENV)):
        return False, "Motor de cruces no habilitado. Requiere configuración explícita."
    if not (os.environ.get(LEGAL_BASIS_ENV) or "").strip():
        return False, "Falta base legal: define MOTOR_CRUCES_BASE_LEGAL."
    return True, ""


def _cell(source_key: str, state: str, message: str = "", matches: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    source = SOURCES[source_key]
    return {
        "clave": source_key,
        "fuente": source["nombre"],
        "estado": state,
        "coincidencias": matches or [],
        "mensaje": message or source["descripcion"],
        "nro_coincidencias": len(matches or []),
    }


def _not_ready_cell(source_key: str, state: str, message: str) -> dict[str, Any]:
    return _cell(source_key, state, message)


def _query_provider(source_key: str, nombre: str, legal_basis: str, purpose: str) -> dict[str, Any]:
    source = SOURCES[source_key]
    url = _env(source["url_env"])
    if not url:
        return _not_ready_cell(source_key, "no_configurado", source["requisito"])
    if not _safe_url(url):
        return _not_ready_cell(source_key, "error", "La URL de la fuente debe ser HTTPS (o localhost para pruebas).")

    token = _env(source.get("token_env", []))
    api_key = _env(source.get("api_key_env", []))
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "User-Agent": "DerechosOn-MotorComercial/1.0",
    }
    if token:
        headers["Authorization"] = "Bearer " + token
    if api_key:
        headers["X-Api-Key"] = api_key
    payload = {
        "nombre": nombre,
        "nombre_completo": nombre,
        "tipo_persona": "natural",
        "finalidad": purpose,
        "base_legal": legal_basis,
        "max_resultados": _max_results(),
        # Deliberadamente no se envía documento, cédula, NIT, cuenta, correo,
        # teléfono ni dirección. La fuente no recibe más dato que el nombre.
    }
    method = (_env((source_key.upper() + "_METHOD",), "POST") or "POST").upper()
    timeout = _timeout()
    try:
        if method == "GET":
            response = _requests.get(
                url,
                params={"nombre": nombre, "tipo_persona": "natural", "max_resultados": _max_results()},
                headers=headers,
                timeout=timeout,
                allow_redirects=False,
            )
        else:
            response = _requests.post(url, json=payload, headers=headers, timeout=timeout, allow_redirects=False)
        if response.status_code < 200 or response.status_code >= 300:
            return _not_ready_cell(source_key, "error", "La fuente respondió HTTP %s; no se infiere ausencia de registros." % response.status_code)
        try:
            raw = response.json()
        except ValueError:
            return _not_ready_cell(source_key, "error", "La fuente no devolvió JSON válido.")
    except _requests.Timeout:
        return _not_ready_cell(source_key, "error", "Tiempo de espera agotado; no se infiere ausencia de registros.")
    except _requests.RequestException:
        return _not_ready_cell(source_key, "error", "No se pudo conectar con la fuente; no se infiere ausencia de registros.")

    if isinstance(raw, dict) and (raw.get("ok") is False or raw.get("success") is False):
        return _not_ready_cell(source_key, "error", "La fuente informó un error; no se infiere ausencia de registros.")
    items = _result_list(raw)
    matches: list[dict[str, Any]] = []
    for item in items:
        if _item_explicitly_not_match(item):
            continue
        matches.append(_minimal_match(nombre, item))
        if len(matches) >= _max_results():
            break
    state = "coincidencia" if matches else "sin_coincidencia"
    message = "Coincidencia(s) mínima(s); verificar identidad por canales autorizados." if matches else "Consulta realizada sin coincidencias; no equivale a certificación legal."
    return _cell(source_key, state, message, matches)


def _max_results() -> int:
    try:
        return max(1, min(10, int(os.environ.get(MAX_RESULTS_ENV) or 3)))
    except (TypeError, ValueError):
        return 3


def _max_names() -> int:
    try:
        return max(1, min(100, int(os.environ.get(MAX_NAMES_ENV) or 30)))
    except (TypeError, ValueError):
        return 30


def _timeout() -> float:
    try:
        return max(1.0, min(60.0, float(os.environ.get(TIMEOUT_ENV) or 8)))
    except (TypeError, ValueError):
        return 8.0


def _unique_names(nombres: list[str]) -> list[str]:
    output: list[str] = []
    seen: set[str] = set()
    for nombre in nombres:
        clean = _safe_text(nombre, 160)
        key = _name_key(clean)
        if not key or key in seen:
            continue
        # Ignora términos que claramente no son nombres de persona.
        if len(clean) < 3:
            continue
        seen.add(key)
        output.append(clean)
        if len(output) >= _max_names():
            break
    return output


def _blank_row(nombre: str, states: dict[str, tuple[str, str]] | None = None) -> dict[str, Any]:
    states = states or {}
    row: dict[str, Any] = {"nombre_consultado": nombre, "nombre_key": _name_key(nombre)}
    for source_key in SOURCE_KEYS:
        state, message = states.get(source_key, ("no_configurado", ""))
        row[source_key] = _cell(source_key, state, message or SOURCES[source_key]["requisito"])
    return row


def cruzar_nombres(
    nombres: list[str],
    *,
    autorizado: bool = False,
    fuentes: list[str] | None = None,
) -> list[dict[str, Any]]:
    """Cruza nombres contra las cuatro fuentes si hay autorización + configuración.

    Devuelve una matriz por nombre. Un estado `sin_coincidencia` solo significa
    que una fuente configurada respondió sin match; `no_configurado`, `no_autorizado`
    y `error` nunca equivalen a ausencia de registro.
    """
    names = _unique_names(nombres)
    if not names:
        return []
    selected = set(fuentes or SOURCE_KEYS) & set(SOURCE_KEYS)
    if not selected:
        selected = set(SOURCE_KEYS)

    legal_ok, legal_message = _legal_ready()
    caller_ok = bool(autorizado)
    if not legal_ok or not caller_ok:
        if caller_ok and not legal_ok:
            state = "no_configurado"
            message = legal_message or "Requiere configuración explícita."
        else:
            state = "no_autorizado"
            message = (legal_message + " " if legal_message else "") + "Falta autorización explícita para consultar esta fuente con el nombre indicado."
        return [_blank_row(name, {key: (state, message) for key in SOURCE_KEYS}) for name in names]

    legal_basis = (os.environ.get(LEGAL_BASIS_ENV) or "").strip()
    purpose = (os.environ.get(PURPOSE_ENV) or DEFAULT_PURPOSE).strip()

    rows = {_name_key(name): _blank_row(name) for name in names}
    tasks: list[tuple[str, str]] = []
    for name in names:
        key = _name_key(name)
        for source_key in sorted(selected):
            if _source_configured(SOURCES[source_key]):
                tasks.append((name, source_key))
            else:
                rows[key][source_key] = _not_ready_cell(source_key, "no_configurado", SOURCES[source_key]["requisito"])

    # Fuentes no seleccionadas quedan `no_configurado`, no `sin_coincidencia`.
    if not tasks:
        return list(rows.values())

    max_workers = max(1, min(16, len(tasks)))
    with ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="cruce-personas") as executor:
        future_map = {
            executor.submit(_query_provider, source_key, name, legal_basis, purpose): (_name_key(name), source_key)
            for name, source_key in tasks
        }
        for future in as_completed(future_map):
            name_key, source_key = future_map[future]
            try:
                rows[name_key][source_key] = future.result()
            except Exception as exc:  # noqa: BLE001 - nunca convertir error en `sin_coincidencia`
                rows[name_key][source_key] = _not_ready_cell(source_key, "error", "Error interno de la fuente; no se infiere ausencia de registros.")
                # No registrar nombres ni respuesta cruda. Conservar solo tipo de error en logs internos.
                with _PRINT_LOCK:
                    print("[motor-cruces] error fuente=%s tipo=%s" % (source_key, type(exc).__name__))
    return list(rows.values())


def sources_summary() -> list[dict[str, Any]]:
    """Configuración segura para diagnóstico, sin exponer tokens ni URLs secretas."""
    legal_ok, _ = _legal_ready()
    return [
        {
            "clave": key,
            "fuente": source["nombre"],
            "url_configurada": _source_configured(source),
            "habilitada": legal_ok and _source_configured(source),
            "requisito": source["requisito"],
        }
        for key, source in SOURCES.items()
    ]
