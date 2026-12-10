# -*- coding: utf-8 -*-
"""Integración mensual de analítica de datos de Bogotá para la campaña.

Descarga fuentes oficiales de Datos Abiertos Bogotá, agrega por las 20
localidades y escribe una instantánea. No inventa series mensuales cuando la
fuente publica con periodicidad anual o trimestral: en ese caso se registra
la periodicidad real y el periodo de origen.
"""

from __future__ import annotations

import csv
import io
import json
import math
import os
import re
import shutil
import sys
import tempfile
import threading
import time
import unicodedata
import zipfile
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Iterable

import requests
import openpyxl

BASE_DIR = Path(__file__).resolve().parent
CAMPANA_DIR = BASE_DIR / "campana_web"
CKAN = "https://datosabiertos.bogota.gov.co"
CKAN_API = CKAN + "/api/3/action"
DATOS_ABIERTOS = CKAN + "/dataset"
UTC_LOCAL = timezone(timedelta(hours=-5))

# Las 20 localidades de Bogotá, alineadas con campana_web/js/data.js.
LOCALIDADES: list[dict[str, Any]] = [
    {"id": "usaquen", "nombre": "Usaquén", "numero": 1, "codigoEm": "01"},
    {"id": "chapinero", "nombre": "Chapinero", "numero": 2, "codigoEm": "02"},
    {"id": "santa-fe", "nombre": "Santa Fe", "numero": 3, "codigoEm": "03"},
    {"id": "san-cristobal", "nombre": "San Cristóbal", "numero": 4, "codigoEm": "04"},
    {"id": "usme", "nombre": "Usme", "numero": 5, "codigoEm": "05"},
    {"id": "tunjuelito", "nombre": "Tunjuelito", "numero": 6, "codigoEm": "06"},
    {"id": "bosa", "nombre": "Bosa", "numero": 7, "codigoEm": "07"},
    {"id": "kennedy", "nombre": "Kennedy", "numero": 8, "codigoEm": "08"},
    {"id": "fontibon", "nombre": "Fontibón", "numero": 9, "codigoEm": "09"},
    {"id": "engativa", "nombre": "Engativá", "numero": 10, "codigoEm": "10"},
    {"id": "suba", "nombre": "Suba", "numero": 11, "codigoEm": "11"},
    {"id": "barrios-unidos", "nombre": "Barrios Unidos", "numero": 12, "codigoEm": "12"},
    {"id": "teusaquillo", "nombre": "Teusaquillo", "numero": 13, "codigoEm": "13"},
    {"id": "los-martires", "nombre": "Los Mártires", "numero": 14, "codigoEm": "14"},
    {"id": "antonio-narino", "nombre": "Antonio Nariño", "numero": 15, "codigoEm": "15"},
    {"id": "puente-aranda", "nombre": "Puente Aranda", "numero": 16, "codigoEm": "16"},
    {"id": "la-candelaria", "nombre": "La Candelaria", "numero": 17, "codigoEm": "17"},
    {"id": "rafael-uribe", "nombre": "Rafael Uribe Uribe", "numero": 18, "codigoEm": "18"},
    {"id": "ciudad-bolivar", "nombre": "Ciudad Bolívar", "numero": 19, "codigoEm": "19"},
    {"id": "sumapaz", "nombre": "Sumapaz", "numero": 20, "codigoEm": "20"},
]

LOC_IDS = {loc["id"] for loc in LOCALIDADES}
LOC_BY_NUMERO = {int(loc["numero"]): loc["id"] for loc in LOCALIDADES}
LOC_BY_CODIGO = {str(loc["codigoEm"]).zfill(2): loc["id"] for loc in LOCALIDADES}


def _norm(value: Any) -> str:
    text = "" if value is None else str(value)
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = re.sub(r"[^a-zA-Z0-9]+", " ", text.lower()).strip()
    return re.sub(r"\s+", " ", text)


LOC_BY_NORM: dict[str, str] = {_norm(loc["nombre"]): loc["id"] for loc in LOCALIDADES}
LOC_ALIASES = {
    "santa fe": "santa-fe",
    "san cristobal": "san-cristobal",
    "san cristobal": "san-cristobal",
    "usaquen": "usaquen",
    "engativa": "engativa",
    "fontibon": "fontibon",
    "los martires": "los-martires",
    "antonio narino": "antonio-narino",
    "ciudad bolivar": "ciudad-bolivar",
    "ciudad bolivar rural": "ciudad-bolivar",
    "rafael uribe uribe": "rafael-uribe",
    "la candelaria": "la-candelaria",
    "candelaria": "la-candelaria",
    "sumapaz rural": "sumapaz",
    "sumapaz": "sumapaz",
    "bogota": None,  # type: ignore[dict-item]
    "bogota d c": None,  # type: ignore[dict-item]
    "bogota dc": None,  # type: ignore[dict-item]
}
for _name, _id in LOC_ALIASES.items():
    if _id:
        LOC_BY_NORM[_name] = _id


def _loc_id(name: Any) -> str | None:
    norm = _norm(name)
    if norm in LOC_BY_NORM:
        return LOC_BY_NORM[norm]
    return None


def _num(value: Any, default: float = 0.0) -> float:
    if value is None:
        return default
    if isinstance(value, (int, float)) and math.isfinite(float(value)):
        return float(value)
    text = str(value).strip()
    if not text or text.lower() in {"nan", "na", "n/a", "no aplica", "-"}:
        return default
    # Colombia suele usar coma decimal. Si hay puntos, distinguimos miles.
    if "," in text:
        text = text.replace(".", "").replace(",", ".")
    try:
        out = float(text)
        return out if math.isfinite(out) else default
    except (TypeError, ValueError):
        return default


def _int(value: Any) -> int:
    return int(round(_num(value)))


def _clean(text: str) -> str:
    """Repara el mojibake frecuente de CSV heredados sin alterar UTF-8 sano."""
    if not text:
        return text
    if "Ã" in text or "Â" in text or "�" in text:
        try:
            return text.encode("latin1", errors="ignore").decode("utf-8", errors="replace")
        except UnicodeEncodeError:
            return text
    return text


def _session() -> requests.Session:
    session = requests.Session()
    session.headers.update({
        "User-Agent": "DerechosOn-Campana/AnaliticaBogota (+https://derechoson.online)",
        "Accept": "*/*",
    })
    return session


def _request(url: str, *, timeout: int = 120, retries: int = 3, session: requests.Session | None = None) -> requests.Response:
    own = session is None
    http = session or _session()
    last_error: Exception | None = None
    for attempt in range(max(1, retries)):
        try:
            response = http.get(url, timeout=timeout)
            response.raise_for_status()
            return response
        except Exception as exc:  # noqa: BLE001 - la fuente puede estar temporalmente caída
            last_error = exc
            if attempt + 1 < retries:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"No se pudo descargar {url}: {last_error}") from last_error
    if own:
        http.close()


def _ckan_package(name: str) -> dict[str, Any]:
    response = _request(f"{CKAN_API}/package_show?id={name}", timeout=60)
    payload = response.json()
    if not payload.get("success"):
        raise RuntimeError(f"CKAN no devolvió el conjunto {name}")
    return payload["result"]


def _package_candidates(package_name: str, formats: Iterable[str], year_re: re.Pattern[str], *, exact_name: str | None = None) -> list[tuple[int, dict[str, Any]]]:
    package = _ckan_package(package_name)
    wanted = {fmt.upper() for fmt in formats}
    candidates: list[tuple[int, dict[str, Any]]] = []
    for resource in package.get("resources") or []:
        if str(resource.get("format") or "").upper() not in wanted:
            # Encuesta Multipropósito 2025 publica CSV conteniendo un ZIP.
            if not (package_name == "emencuesta-multiproposito-2025-bogota-cundinamarca11" and str(resource.get("format") or "").upper() == "CSV"):
                continue
        blob = " ".join(str(resource.get(k) or "") for k in ("name", "url", "description"))
        if exact_name and exact_name not in _norm(blob):
            continue
        match = year_re.search(blob)
        year = int(match.group(1)) if match else int(match.group(0)) if match and match.group(0).isdigit() else 0
        if year == 0:
            name_norm = _norm(resource.get("name"))
            m = re.search(r"(20\d{2})", str(resource.get("url") or ""))
            year = int(m.group(1)) if m else (2025 if "2025" in name_norm else 0)
        candidates.append((year, resource))
    return sorted(candidates, key=lambda item: item[0], reverse=True)


def _find_resource(package_name: str, *, formats: Iterable[str], year_re: re.Pattern[str] | None = None, name_patterns: list[str] | None = None) -> tuple[int, dict[str, Any]]:
    package = _ckan_package(package_name)
    wanted = {fmt.upper() for fmt in formats}
    current_year = datetime.now(UTC_LOCAL).year
    candidates: list[tuple[int, dict[str, Any]]] = []
    for resource in package.get("resources") or []:
        fmt = str(resource.get("format") or "").upper()
        if fmt not in wanted:
            if not (package_name == "emencuesta-multiproposito-2025-bogota-cundinamarca11" and fmt == "CSV"):
                continue
        blob = " ".join(str(resource.get(k) or "") for k in ("name", "url", "description"))
        norm = _norm(blob)
        if name_patterns and not any(pattern in norm for pattern in name_patterns):
            continue
        year = 0
        if year_re:
            match = year_re.search(blob)
            if match:
                year = int(match.group(1))
        if not year:
            match = re.search(r"(20\d{2})", blob)
            year = int(match.group(1)) if match else 0
        candidates.append((year, resource))
    if not candidates:
        raise RuntimeError(f"No hay recurso compatible en {package_name}")
    candidates.sort(key=lambda item: item[0], reverse=True)
    current_or_older = [item for item in candidates if item[0] and item[0] <= current_year]
    if current_or_older:
        return current_or_older[0]
    return candidates[0]


def _find_resource_exact(package_name: str, formats: Iterable[str], resource_name: str, url_part: str = "") -> dict[str, Any]:
    package = _ckan_package(package_name)
    wanted = {fmt.upper() for fmt in formats}
    norm_name = _norm(resource_name)
    for resource in package.get("resources") or []:
        if str(resource.get("format") or "").upper() not in wanted:
            continue
        name = _norm(resource.get("name"))
        url = str(resource.get("url") or "").lower()
        if norm_name in name and (not url_part or url_part in url):
            return resource
        if url_part and url_part in url:
            return resource
    raise RuntimeError(f"No se encontró {resource_name} en {package_name}")


def _empty_record(loc: dict[str, Any]) -> dict[str, Any]:
    keys = [
        "empleoOcupados", "empleoDesocupados", "empleoPet", "empleoPoblacionEdadTrabajar",
        "tasaOcupacion", "tasaDesempleo", "empleoOcupadosPorCienHabitantes", "empleoPeriodo",
        "mujeresCabezaFamilia", "mujeresCabezaFamiliaPct", "hogaresCabezaFamilia", "hogaresCabezaMujer",
        "hogaresCabezaHombre", "hogaresCabezaMujerPct", "hogaresPeriodo",
        "adultosMayores", "adultosMayoresHombres", "adultosMayoresMujeres", "adultosMayoresPeriodo",
        "pobreza", "pobrezaMonetaria", "pobrezaMonetariaExtrema", "pobrezaPeriodo",
        "pobrezaMonetariaPeriodo", "pobrezaMonetariaExtremaPeriodo", "pobrezaPrivaciones",
        "recicladoresOficio", "recicladoresOficioMujeres", "recicladoresOficioHombres",
        "recicladoresCabezaFamilia", "recicladoresAdultosMayores", "recicladoresPeriodo",
        "recicladoresDisponible", "recicladoresFuente",
        "asociacionesRecicladores", "asociacionesRuor", "asociacionesNoInclusion", "asociacionesRetirada",
        "asociacionesAfiliados", "asociacionesMujeresLideres", "asociacionesHombresLideres",
        "asociacionesPeriodo", "asociacionesDisponible", "asociacionesFuente",
    ]
    record = {"id": loc["id"], "nombre": loc["nombre"], "numero": loc["numero"], "localidad": loc["nombre"]}
    for key in keys:
        record[key] = None
    record["recicladoresDisponible"] = False
    record["asociacionesDisponible"] = False
    return record


def _safe(name: str, fn: Callable[[], dict[str, list[Any]] | None], errors: list[dict[str, str]]) -> dict[str, list[Any]]:
    try:
        result = fn() or {}
        return result
    except Exception as exc:  # noqa: BLE001 - una fuente caída no debe invalidar las demás
        message = str(exc)
        errors.append({"fuente": name, "error": message})
        print(f"[analitica-bogota] {name}: {message}", file=sys.stderr)
        return {}


def _apply(records: dict[str, dict[str, Any]], key: str, updates: list[tuple[str, dict[str, Any]]]) -> None:
    for loc_id, values in updates:
        if loc_id in records:
            records[loc_id].update(values)


def _csv_dialect(sample: str) -> csv.Dialect:
    try:
        return csv.Sniffer().sniff(sample, delimiters=";,\t")
    except csv.Error:
        dialect = csv.get_dialect("excel")
        dialect.delimiter = ";"  # type: ignore[misc]
        return dialect


def _read_delimited(content: bytes, *, preferred_delimiter: str = ";") -> list[dict[str, str]]:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        # Algunos CSV heredados de la Administración son Latin-1/Windows-1252.
        try:
            text = content.decode("cp1252")
        except UnicodeDecodeError:
            text = content.decode("latin1")
    # Fuente `osb_*`: siempre separado por punto y coma. Otras fuentes: coma.
    first_line = text.splitlines()[0] if text.splitlines() else ""
    delimiter = preferred_delimiter
    if preferred_delimiter == ";" and first_line.count(",") > first_line.count(";"):
        delimiter = ","
    elif preferred_delimiter == "," and first_line.count(";") > first_line.count(","):
        delimiter = ";"
    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    return [{(k or "").strip(): (v or "").strip() for k, v in row.items() if k} for row in reader]


def _source_pobreza() -> list[tuple[str, dict[str, Any]]]:
    resource = _find_resource_exact(
        "pobreza-y-desigualdad-en-bogota-d-c",
        ["CSV"],
        "pobreza y desigualdad en bogotá",
        "osb_demografia-pobrezaygini.csv",
    )
    rows = _read_delimited(_request(resource["url"], timeout=90).content, preferred_delimiter=";")
    grouped: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    privaciones: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        loc_id = _loc_id(row.get("Localidad"))
        if not loc_id:
            continue
        if _norm(row.get("Sexo")) != "ambos sexos":
            continue
        year = _norm(row.get("Año") or row.get("ANO") or row.get("Ano"))
        indicator = _norm(row.get("Indicador"))
        value = _num(row.get("Valor"), default=float("nan"))
        if math.isnan(value):
            continue
        if indicator in {"ipm", "pobreza monetaria", "pobreza monetaria extrema"}:
            grouped[(indicator, loc_id)].append({"year": year, "value": str(value)})
        elif indicator == "privaciones":
            privaciones[(row.get("Categoría") or row.get("Categoria") or "", loc_id)].append({"year": year, "value": str(value)})

    def latest(entries: list[dict[str, str]]) -> tuple[int, float] | None:
        if not entries:
            return None
        parsed = [(int(_num(e["year"], -1)), float(e["value"])) for e in entries if _num(e["year"], -1) >= 0]
        return max(parsed, key=lambda item: item[0]) if parsed else None

    out: list[tuple[str, dict[str, Any]]] = []
    for loc in LOCALIDADES:
        loc_id = loc["id"]
        ipm = latest(grouped.get(("ipm", loc_id), []))
        monetaria = latest(grouped.get(("pobreza monetaria", loc_id), []))
        extrema = latest(grouped.get(("pobreza monetaria extrema", loc_id), []))
        values: dict[str, Any] = {}
        # Este conjunto por localidad sí publica pobreza monetaria; el IPM
        # multidimensional disponible adicional es agregado para Bogotá D.C.
        if monetaria:
            values["pobreza"] = monetaria[1]
            values["pobrezaPeriodo"] = str(monetaria[0])
        elif ipm:
            values["pobreza"] = ipm[1]
            values["pobrezaPeriodo"] = str(ipm[0])
        if ipm:
            values["pobrezaMultidimensionalBogota"] = ipm[1]
            values["pobrezaMultidimensionalBogotaPeriodo"] = str(ipm[0])
        if monetaria:
            values["pobrezaMonetaria"] = monetaria[1]
            values["pobrezaMonetariaPeriodo"] = str(monetaria[0])
        if extrema:
            values["pobrezaMonetariaExtrema"] = extrema[1]
            values["pobrezaMonetariaExtremaPeriodo"] = str(extrema[0])
        # Si existe el año más reciente, acompaña con sus privaciones componentes.
        anchor = monetaria or ipm
        if anchor:
            categories = []
            for (category, ploc), entries in privaciones.items():
                if ploc != loc_id:
                    continue
                picked = latest(entries)
                if picked and picked[0] == anchor[0]:
                    categories.append({"categoria": category, "valor": picked[1]})
            if categories:
                values["pobrezaPrivaciones"] = sorted(categories, key=lambda item: item["valor"], reverse=True)
        values["pobrezaFuente"] = "pobreza-y-desigualdad-en-bogota-d-c"
        out.append((loc_id, values))
    return out


def _source_adultos_mayores() -> list[tuple[str, dict[str, Any]]]:
    resource = _find_resource_exact(
        "poblacion-mayor-de-60-anos-en-bogota-d-c-2005-2035",
        ["CSV"],
        "población mayor de 60 años en bogotá",
        "osb_vej_poblacion-localidad.csv",
    )
    rows = _read_delimited(_request(resource["url"], timeout=120).content, preferred_delimiter=";")
    current_year = datetime.now(UTC_LOCAL).year
    years_by_loc: dict[str, set[int]] = defaultdict(set)
    totals: dict[tuple[str, int], dict[str, int]] = defaultdict(lambda: {"total": 0, "hombres": 0, "mujeres": 0})
    for row in rows:
        code_raw = str(row.get("CODIGO_LOCALIDAD") or row.get("CODIGO") or "").strip()
        code = _int(code_raw)
        loc_id = LOC_BY_NUMERO.get(code)
        if not loc_id:
            continue
        year = _int(row.get("ANO") or row.get("AÑO") or row.get("Ano"))
        age = _int(row.get("EDAD"))
        if not year or age < 60:
            continue
        amount = _int(row.get("POBLACION"))
        years_by_loc[loc_id].add(year)
        bucket = totals[(loc_id, year)]
        bucket["total"] += amount
        sexo = _norm(row.get("SEXO"))
        if sexo == "hombres":
            bucket["hombres"] += amount
        elif sexo == "mujeres":
            bucket["mujeres"] += amount

    out: list[tuple[str, dict[str, Any]]] = []
    for loc in LOCALIDADES:
        loc_id = loc["id"]
        years = years_by_loc.get(loc_id, set())
        older = [year for year in years if year <= current_year]
        selected_year = max(older) if older else (max(years) if years else None)
        if selected_year is None:
            out.append((loc_id, {"adultosMayoresFuente": "poblacion-mayor-de-60-anos-en-bogota-d-c-2005-2035"}))
            continue
        bucket = totals[(loc_id, selected_year)]
        out.append((loc_id, {
            "adultosMayores": bucket["total"],
            "adultosMayoresHombres": bucket["hombres"],
            "adultosMayoresMujeres": bucket["mujeres"],
            "adultosMayoresPeriodo": str(selected_year),
            "adultosMayoresFuente": "poblacion-mayor-de-60-anos-en-bogota-d-c-2005-2035",
        }))
    return out


def _xlsx_rows(data: bytes) -> tuple[list[dict[str, Any]], list[Any]]:
    workbook = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
    sheet = workbook.active
    iterator = sheet.iter_rows(values_only=True)
    try:
        header = list(next(iterator))
    except StopIteration:
        return [], []
    header_names = [str(h).strip() if h is not None else "" for h in header]
    rows = [dict(zip(header_names, values)) for values in iterator]
    return rows, header


def _resource_year(resource: dict[str, Any]) -> int:
    blob = " ".join(str(resource.get(k) or "") for k in ("name", "url", "description"))
    match = re.search(r"(20\d{2})", blob)
    return int(match.group(1)) if match else 0


def _source_recicladores() -> list[tuple[str, dict[str, Any]]]:
    package_name = "registro-unico-de-recicladores-de-oficio-ruro_aprovechamiento"
    package = _ckan_package(package_name)
    zip_resources = [r for r in package.get("resources") or [] if str(r.get("format") or "").upper() == "ZIP"]
    if not zip_resources:
        raise RuntimeError("RURO no publica recursos ZIP")
    zip_resources.sort(key=_resource_year, reverse=True)
    current_year = datetime.now(UTC_LOCAL).year
    older = [r for r in zip_resources if _resource_year(r) and _resource_year(r) <= current_year]
    resource = (older or zip_resources)[0]
    year = _resource_year(resource) or None
    archive = zipfile.ZipFile(io.BytesIO(_request(resource["url"], timeout=120).content))
    xlsx_names = [name for name in archive.namelist() if name.lower().endswith(".xlsx") and not name.startswith("__MACOSX")]
    if not xlsx_names:
        raise RuntimeError("El ZIP de RURO no contiene archivos XLSX")

    accum: dict[str, dict[str, Any]] = defaultdict(lambda: {
        "recicladoresOficio": 0,
        "recicladoresOficioMujeres": 0,
        "recicladoresOficioHombres": 0,
        "recicladoresCabezaFamilia": 0,
        "recicladoresAdultosMayores": 0,
        "rows": 0,
    })
    for member in xlsx_names:
        rows, _ = _xlsx_rows(archive.read(member))
        for row in rows:
            raw_name = row.get("Nom_Localidad") or row.get("Nom Localidad") or row.get("Localidad") or row.get("Nom_Localidad")
            loc_id = _loc_id(raw_name)
            if not loc_id:
                continue
            bucket = accum[loc_id]
            bucket["rows"] += 1
            bucket["recicladoresOficio"] += _int(row.get("#Recicladores"))
            bucket["recicladoresOficioMujeres"] += _int(row.get("#Mujeres"))
            bucket["recicladoresOficioHombres"] += _int(row.get("#Hombres"))
            bucket["recicladoresCabezaFamilia"] += _int(row.get("#Cabeza_Hogar"))
            range_age = _norm(row.get("Rangos_Edad"))
            if any(token in range_age for token in ("mayores", "adulto mayor")) and "jovenes" not in range_age:
                bucket["recicladoresAdultosMayores"] += _int(row.get("#Recicladores"))

    out: list[tuple[str, dict[str, Any]]] = []
    source_url = resource.get("url") or ""
    for loc in LOCALIDADES:
        loc_id = loc["id"]
        bucket = accum.get(loc_id)
        disponible = bool(bucket and bucket.get("rows"))
        values: dict[str, Any] = {
            "recicladoresDisponible": disponible,
            "recicladoresFuente": source_url,
            "recicladoresPeriodo": str(year) if year else "Fuente publicada",
        }
        if disponible:
            values.update({k: v for k, v in bucket.items() if k != "rows"})
        out.append((loc_id, values))
    return out


def _source_asociaciones() -> list[tuple[str, dict[str, Any]]]:
    package_name = "registro-unico-organizaciones-recicladores-ruor-aprovechamiento"
    package = _ckan_package(package_name)
    xlsx = [r for r in package.get("resources") or [] if str(r.get("format") or "").upper() == "XLSX"]
    if not xlsx:
        raise RuntimeError("RUOR no publica recursos XLSX")
    xlsx.sort(key=_resource_year, reverse=True)
    current_year = datetime.now(UTC_LOCAL).year
    older = [r for r in xlsx if _resource_year(r) and _resource_year(r) <= current_year]
    resource = (older or xlsx)[0]
    year = _resource_year(resource) or None
    rows, _ = _xlsx_rows(_request(resource["url"], timeout=90).content)
    accum: dict[str, dict[str, int | bool]] = defaultdict(lambda: {
        "asociacionesRecicladores": 0,
        "asociacionesRuor": 0,
        "asociacionesNoInclusion": 0,
        "asociacionesRetirada": 0,
        "asociacionesAfiliados": 0,
        "asociacionesMujeresLideres": 0,
        "asociacionesHombresLideres": 0,
        "rows": False,
    })
    for row in rows:
        loc_id = _loc_id(row.get("NOMBRE LOCALIDAD") or row.get("NOMBRE_LOCALIDAD") or row.get("Localidad"))
        if not loc_id:
            continue
        bucket = accum[loc_id]
        bucket["rows"] = True
        bucket["asociacionesRecicladores"] = int(bucket["asociacionesRecicladores"]) + 1
        tipo = _norm(row.get("TIPO"))
        if tipo == "ruor":
            bucket["asociacionesRuor"] = int(bucket["asociacionesRuor"]) + max(1, _int(row.get("#OrganizacionesRUOR")))
        elif tipo == "no inclusion":
            bucket["asociacionesNoInclusion"] = int(bucket["asociacionesNoInclusion"]) + 1
        elif tipo == "retirada":
            bucket["asociacionesRetirada"] = int(bucket["asociacionesRetirada"]) + 1
        bucket["asociacionesAfiliados"] = int(bucket["asociacionesAfiliados"]) + _int(row.get("#AfiliadosRUOR"))
        bucket["asociacionesMujeresLideres"] = int(bucket["asociacionesMujeresLideres"]) + _int(row.get("# Mujeres Lideres"))
        bucket["asociacionesHombresLideres"] = int(bucket["asociacionesHombresLideres"]) + _int(row.get("# Hombres Lideres"))

    out: list[tuple[str, dict[str, Any]]] = []
    source_url = resource.get("url") or ""
    for loc in LOCALIDADES:
        loc_id = loc["id"]
        bucket = accum.get(loc_id)
        disponible = bool(bucket and bucket.get("rows"))
        values: dict[str, Any] = {
            "asociacionesDisponible": disponible,
            "asociacionesFuente": source_url,
            "asociacionesPeriodo": str(year) if year else "Fuente publicada",
        }
        if disponible:
            values.update({k: v for k, v in bucket.items() if k != "rows"})
        out.append((loc_id, values))
    return out


def _source_empleo_y_mujeres() -> list[tuple[str, dict[str, Any]]]:
    """Agrega EM2025 (853 MB CSV interno) en streaming, sin cargarlo en RAM."""
    package_name = "emencuesta-multiproposito-2025-bogota-cundinamarca11"
    package = _ckan_package(package_name)
    resource = None
    for item in package.get("resources") or []:
        url = str(item.get("url") or "").lower()
        name = _norm(item.get("name"))
        if "encuestamultiproposito_2025.zip" in url or ("encuesta multiproposito 2025" in name and "variables adicionales" not in name):
            resource = item
            break
    if resource is None:
        raise RuntimeError("No se encontró la base principal EM2025")
    raw = _request(resource["url"], timeout=240).content
    tmpdir = Path(tempfile.mkdtemp(prefix="analitica-bogota-"))
    try:
        if raw[:4] == b"PK\x03\x04":
            archive_path = tmpdir / "em2025.zip"
            archive_path.write_bytes(raw)
            archive = zipfile.ZipFile(archive_path)
            members = [name for name in archive.namelist() if name.lower().endswith(".csv")]
            if not members:
                raise RuntimeError("EM2025 no contiene CSV")
            member = members[0]
            extracted = tmpdir / "em2025.csv"
            with archive.open(member) as src, extracted.open("wb") as dst:
                shutil.copyfileobj(src, dst)
            stream = extracted.open("r", encoding="utf-8-sig", errors="replace", newline="")
        else:
            stream = io.StringIO(raw.decode("utf-8-sig", errors="replace"), newline="")

        empleo: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
        hogares: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
        try:
            reader = csv.DictReader(stream)
            for row in reader:
                if str(row.get("mpio") or "").strip() != "11001":
                    continue
                localidad_raw = str(row.get("localidad") or "")
                code = localidad_raw.split("_", 1)[0].zfill(2)
                loc_id = LOC_BY_CODIGO.get(code)
                if not loc_id:
                    continue
                weight = _num(row.get("fex_cal"))
                if weight <= 0:
                    continue
                activity = str(row.get("npckp1") or "").strip()
                age = _int(row.get("npcep4"))
                if age >= 12 and activity in {"1", "2", "3", "4", "5", "6"}:
                    bucket = empleo[loc_id]
                    bucket["poblacionEdadTrabajar"] += weight
                    if activity == "1":
                        bucket["ocupados"] += weight
                    elif activity == "2":
                        bucket["desocupados"] += weight
                    elif activity == "3":
                        bucket["estudiando"] += weight
                    elif activity == "4":
                        bucket["oficiosHogar"] += weight
                    elif activity == "5":
                        bucket["incapacitados"] += weight
                    elif activity == "6":
                        bucket["otraActividad"] += weight
                if str(row.get("npcep6") or "").strip() == "1":
                    hog = hogares[loc_id]
                    hog["total"] += weight
                    sexo = str(row.get("npcep5") or "").strip()
                    if sexo == "2":
                        hog["mujeres"] += weight
                    elif sexo == "1":
                        hog["hombres"] += weight
        finally:
            stream.close()
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)

    out: list[tuple[str, dict[str, Any]]] = []
    for loc in LOCALIDADES:
        loc_id = loc["id"]
        emp = empleo.get(loc_id, {})
        hog = hogares.get(loc_id, {})
        ocupados = emp.get("ocupados", 0.0)
        desocupados = emp.get("desocupados", 0.0)
        pet = ocupados + desocupados
        total_actividad = emp.get("poblacionEdadTrabajar", 0.0)
        total_hogares = hog.get("total", 0.0)
        mujeres = hog.get("mujeres", 0.0)
        values: dict[str, Any] = {
            "empleoPeriodo": "EM2025",
            "hogaresPeriodo": "EM2025",
        }
        if total_actividad > 0:
            values.update({
                "empleoOcupados": round(ocupados),
                "empleoDesocupados": round(desocupados),
                "empleoPet": round(pet),
                "empleoPoblacionEdadTrabajar": round(total_actividad),
                "tasaOcupacion": round(ocupados / total_actividad * 100, 2) if total_actividad else None,
                "tasaDesempleo": round(desocupados / pet * 100, 2) if pet else None,
                "empleoOcupadosPorCienHabitantes": None,
                # Indicadores laborales adicionales sin pasarlos por la UI base.
                "empleoEstudiando": round(emp.get("estudiando", 0.0)),
                "empleoOficiosHogar": round(emp.get("oficiosHogar", 0.0)),
                "empleoIncapacitados": round(emp.get("incapacitados", 0.0)),
                "empleoOtraActividad": round(emp.get("otraActividad", 0.0)),
                "empleoInactivos": round(max(0.0, total_actividad - pet)),
            })
        if total_hogares > 0:
            values.update({
                "hogaresCabezaFamilia": round(total_hogares),
                "hogaresCabezaMujer": round(mujeres),
                "hogaresCabezaHombre": round(hog.get("hombres", 0.0)),
                "hogaresCabezaMujerPct": round(mujeres / total_hogares * 100, 2),
                # Se nombra explícitamente la medida: hogares, no mujeres individuales.
                "mujeresCabezaFamilia": round(mujeres),
                "mujeresCabezaFamiliaPct": round(mujeres / total_hogares * 100, 2),
            })
        out.append((loc_id, values))
    return out


def _summary(records: list[dict[str, Any]]) -> dict[str, Any]:
    def values(key: str) -> list[float]:
        return [float(r[key]) for r in records if isinstance(r.get(key), (int, float)) and math.isfinite(float(r[key]))]

    def total(key: str) -> int | float | None:
        vals = values(key)
        return round(sum(vals), 2) if vals else None

    def average(key: str) -> float | None:
        vals = values(key)
        return round(sum(vals) / len(vals), 2) if vals else None

    def weighted_average(key: str, weight_key: str) -> float | None:
        pairs = [
            (float(r[key]), float(r[weight_key]))
            for r in records
            if isinstance(r.get(key), (int, float)) and isinstance(r.get(weight_key), (int, float)) and r[weight_key] > 0
        ]
        denominator = sum(weight for _, weight in pairs)
        return round(sum(value * weight for value, weight in pairs) / denominator, 2) if denominator else average(key)

    def top(key: str) -> dict[str, Any] | None:
        candidates = [r for r in records if isinstance(r.get(key), (int, float)) and math.isfinite(float(r[key]))]
        if not candidates:
            return None
        winner = max(candidates, key=lambda r: float(r[key]))
        return {"id": winner["id"], "nombre": winner["nombre"], "valor": winner[key]}

    hogares_total = total("hogaresCabezaFamilia") or 0
    hogares_mujeres = total("hogaresCabezaMujer") or total("mujeresCabezaFamilia") or 0
    ocupados = total("empleoOcupados") or 0
    desocupados = total("empleoDesocupados") or 0
    poblacion_trabajar = total("empleoPoblacionEdadTrabajar") or 0
    return {
        "localidades": len(records),
        "localidadesConDatos": sum(1 for r in records if any(v is not None for k, v in r.items() if k not in {"id", "nombre", "numero", "localidad"})),
        "empleoOcupados": total("empleoOcupados"),
        "empleoDesocupados": total("empleoDesocupados"),
        "empleoPet": total("empleoPet"),
        "empleoPoblacionEdadTrabajar": total("empleoPoblacionEdadTrabajar"),
        "tasaOcupacion": round(ocupados / poblacion_trabajar * 100, 2) if poblacion_trabajar else None,
        "tasaDesempleo": round(desocupados / (ocupados + desocupados) * 100, 2) if (ocupados + desocupados) else None,
        "mujeresCabezaFamilia": total("mujeresCabezaFamilia"),
        "mujeresCabezaFamiliaPct": round(hogares_mujeres / hogares_total * 100, 2) if hogares_total else None,
        "hogaresCabezaFamilia": total("hogaresCabezaFamilia"),
        "hogaresCabezaMujer": total("hogaresCabezaMujer"),
        "hogaresCabezaHombre": total("hogaresCabezaHombre"),
        "hogaresCabezaMujerPct": round(hogares_mujeres / hogares_total * 100, 2) if hogares_total else None,
        "adultosMayores": total("adultosMayores"),
        "adultosMayoresHombres": total("adultosMayoresHombres"),
        "adultosMayoresMujeres": total("adultosMayoresMujeres"),
        "pobrezaPromedio": average("pobreza"),
        "pobrezaPromedioLocalidades": average("pobreza"),
        "pobrezaMonetariaPromedio": average("pobrezaMonetaria"),
        "pobrezaMax": max(values("pobreza"), default=None),
        "recicladoresOficio": total("recicladoresOficio"),
        "recicladoresOficioMujeres": total("recicladoresOficioMujeres"),
        "recicladoresCabezaFamilia": total("recicladoresCabezaFamilia"),
        "recicladoresAdultosMayores": total("recicladoresAdultosMayores"),
        "asociacionesRecicladores": total("asociacionesRecicladores"),
        "asociacionesRuor": total("asociacionesRuor"),
        "asociacionesNoInclusion": total("asociacionesNoInclusion"),
        "asociacionesAfiliados": total("asociacionesAfiliados"),
        "asociacionesMujeresLideres": total("asociacionesMujeresLideres"),
        "asociacionesHombresLideres": total("asociacionesHombresLideres"),
        "topPobreza": top("pobreza"),
        "topAdultosMayores": top("adultosMayores"),
        "topMujeresCabezaFamilia": top("mujeresCabezaFamilia"),
        "topRecicladoresOficio": top("recicladoresOficio"),
        "topAsociacionesRecicladores": top("asociacionesRecicladores"),
        "topTasaDesempleo": top("tasaDesempleo"),
    }


def _history_update(history_path: Path, snapshot: dict[str, Any]) -> list[dict[str, Any]]:
    try:
        existing = json.loads(history_path.read_text(encoding="utf-8")) if history_path.exists() else []
    except (OSError, json.JSONDecodeError):
        existing = []
    if isinstance(existing, dict):
        existing = existing.get("historicoMensual") or []
    if not isinstance(existing, list):
        existing = []
    month = snapshot["actualizadoMes"]
    entry = {"periodoMes": month, "actualizadoEn": snapshot["actualizadoEn"], **snapshot["totales"]}
    replacement = [item for item in existing if isinstance(item, dict) and item.get("periodoMes") != month]
    replacement.append(entry)
    replacement.sort(key=lambda item: str(item.get("periodoMes") or ""))
    replacement = replacement[-240:]
    return replacement


def construir_snapshot() -> dict[str, Any]:
    records = {loc["id"]: _empty_record(loc) for loc in LOCALIDADES}
    errors: list[dict[str, str]] = []

    sources = [
        ("Empleo y mujeres cabeza de familia · EM2025", _source_empleo_y_mujeres),
        ("Pobreza y privaciones · IPM", _source_pobreza),
        ("Adultos mayores", _source_adultos_mayores),
        ("Recicladores de oficio · RURO", _source_recicladores),
        ("Asociaciones de recicladores · RUOR", _source_asociaciones),
    ]
    for name, fn in sources:
        result = _safe(name, fn, errors)
        _apply(records, name, result)

    ordered = [records[loc["id"]] for loc in LOCALIDADES]
    now = datetime.now(UTC_LOCAL)
    actualizado_mes = now.strftime("%Y-%m")
    snapshot: dict[str, Any] = {
        "ok": not errors,
        "titulo": "Analítica de datos de Bogotá",
        "candidata": "Violeta Mendoza Sarabia",
        "ciudad": "Bogotá D.C.",
        "actualizadoEn": now.isoformat(timespec="seconds"),
        "actualizadoMes": actualizado_mes,
        "actualizadoLegible": now.strftime("%d-%m-%Y %H:%M UTC-5"),
        "actualizacion": "Mensual",
        "periodicidad": "Revisión automática y descarga de fuentes cada mes; cada indicador conserva la periodicidad real de su fuente.",
        "proximaActualizacion": (now.replace(day=1, hour=0, minute=0, second=0, microsecond=0) + timedelta(days=32)).replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat(timespec="seconds"),
        "localidades": ordered,
        "totales": _summary(ordered),
        "fuentes": [
            {
                "nombre": "Empleo por localidad",
                "indicador": "Personas ocupadas, desocupadas, tasa de ocupación y tasa de desempleo",
                "fuente": "Encuesta Multipropósito Bogotá–Cundinamarca 2025 · Secretaría Distrital de Planeación · Datos Abiertos Bogotá",
                "url": CKAN + "/dataset/emencuesta-multiproposito-2025-bogota-cundinamarca11",
                "periodo": "EM 2025",
                "periodicidadFuente": "Anual; verificación automática mensual de actualizaciones",
            },
            {
                "nombre": "Mujeres cabeza de familia",
                "indicador": "Hogares con jefatura femenina y participación; se reporta como mujeres cabeza de familia",
                "fuente": "Encuesta Multipropósito 2025 · Datos Abiertos Bogotá",
                "url": CKAN + "/dataset/emencuesta-multiproposito-2025-bogota-cundinamarca11",
                "periodo": "EM 2025",
                "periodicidadFuente": "Anual; verificación automática mensual",
            },
            {
                "nombre": "Adultos mayores",
                "indicador": "Población de 60 años y más por localidad y sexo",
                "fuente": "Población mayor de 60 años · Secretaría Distrital de Salud · Datos Abiertos Bogotá",
                "url": CKAN + "/dataset/poblacion-mayor-de-60-anos-en-bogota-d-c-2005-2035",
                "periodo": "Proyecciones 2005–2035; último año disponible por localidad",
                "periodicidadFuente": "Anual; verificación automática mensual",
            },
            {
                "nombre": "Personas en estado de pobreza",
                "indicador": "Pobreza monetaria, pobreza monetaria extrema y privaciones por localidad; IPM agregado para Bogotá D.C. cuando existe",
                "fuente": "Pobreza y desigualdad en Bogotá D.C. · Secretaría Distrital de Salud · Datos Abiertos Bogotá",
                "url": CKAN + "/dataset/pobreza-y-desigualdad-en-bogota-d-c",
                "periodo": "Pobreza monetaria por localidad 2017/2021; IPM agregado Bogotá 2018-2025; último dato publicado por localidad",
                "periodicidadFuente": "Anual; verificación automática mensual de nuevos años",
            },
            {
                "nombre": "Asociaciones de recicladores",
                "indicador": "Organizaciones, inclusión RUOR, no inclusión, retiradas, afiliados y liderazgo femenino por localidad",
                "fuente": "Registro Único de Organizaciones de Recicladores · UAESP · Datos Abiertos Bogotá",
                "url": CKAN + "/dataset/registro-unico-organizaciones-recicladores-ruor-aprovechamiento",
                "periodo": "RUOR 2023 / último año publicado",
                "periodicidadFuente": "Trimestral; verificación automática mensual de actualizaciones",
            },
            {
                "nombre": "Recicladores de oficio en Bogotá",
                "indicador": "Recicladores, mujeres, hombres, hogares cabeza de familia, adultos mayores y distribución por localidad",
                "fuente": "Registro Único de Recicladores de Oficio · UAESP · Datos Abiertos Bogotá",
                "url": CKAN + "/dataset/registro-unico-de-recicladores-de-oficio-ruro_aprovechamiento",
                "periodo": "RURO 2023 / último año publicado",
                "periodicidadFuente": "Trimestral; verificación automática mensual de actualizaciones",
            },
            {
                "nombre": "Ciudad y localidades",
                "indicador": "Cobertura de las 20 localidades",
                "fuente": "Datos Abiertos Bogotá · DIVIPOLE / IDECA",
                "url": CKAN,
                "periodo": "Estructura territorial vigente",
                "periodicidadFuente": "Consulta mensual",
            },
        ],
        "metodologia": [
            "Agregación por localidad de residencia cuando la fuente la publica; en EM se usan los códigos de localidad de Datos Abiertos Bogotá.",
            "Empleo: ponderación con fex_cal de EM2025; personas de 12 años y más con actividad registrada. Tasa de ocupación = ocupados / población en edad de trabajar reportada. Tasa de desempleo = desocupados / población económicamente activa.",
            "Mujeres cabeza de familia: se mide rigurosamente hogares con jefatura femenina (npcep6=Jefe/a del hogar y npcep5=Femenino), expandido con fex_cal. No se confunde con el total de mujeres adultas.",
            "Adultos mayores: población de 60 años y más; se selecciona el último año disponible por localidad no posterior al año actual.",
            "Pobreza por localidad: el indicador principal es pobreza monetaria; se conserva pobreza monetaria extrema y privaciones. IPM = Índice de Pobreza Multidimensional aparece aparte cuando la fuente lo publica. Los valores son porcentaje, no número de personas pobres salvo que la fuente lo publique; no se inventan conteos.",
            "Recicladores de oficio: suma de #Recicladores y desagregados de RURO. Localidades sin archivo publicado se marcan como sin dato, no como cero.",
            "Asociaciones de recicladores: conteo de organizaciones por localidad en RUOR; `asociacionesRuor` cuenta inclusión formalizada; no inclusión y retirada se reportan aparte. Ausencia en la publicación no se interpreta automáticamente como ausencia real.",
            "Ausencia de valor = sin dato oficial verificado. Nunca se sustituye por cero.",
        ],
        "limitaciones": [
            "La disponibilidad oficial por localidad no implica periodicidad mensual. Algunos indicadores se actualizan anual o trimestral; el sistema revisa fuentes cada mes y conserva histórico mensual.",
            "RURO/RUOR no siempre incluyen todas las localidades; las cifras publicadas no permiten inferir que las localidades omitidas tengan cero organizaciones.",
            "Pobreza monetaria disponible por localidad para 2017/2021 en la fuente; IPM tiene cortes anuales agregados para Bogotá; no se imputan meses.",
            "Población adultos mayores incluye proyecciones oficiales; no equivale necesariamente a recuento censal del mes.",
        ],
        "errores": errors,
    }
    return snapshot


def escribir_snapshot(output_path: Path, history_path: Path | None = None) -> dict[str, Any]:
    snapshot = construir_snapshot()
    history_path = history_path or output_path.with_name("analitica-bogota-history.json")

    # Una fuente temporalmente caída no puede borrar cifras previamente verificadas.
    previous: dict[str, Any] = {}
    try:
        if output_path.exists():
            previous = json.loads(output_path.read_text(encoding="utf-8"))
        elif output_path.resolve() != FALLBACK_PATH.resolve() and FALLBACK_PATH.exists():
            previous = json.loads(FALLBACK_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        previous = {}
    if not isinstance(previous, dict):
        previous = {}
    if snapshot.get("errores") and isinstance(previous, dict):
        previous_locs = {item.get("id"): item for item in previous.get("localidades") or [] if isinstance(item, dict)}
        for record in snapshot["localidades"]:
            prev = previous_locs.get(record.get("id")) or {}
            for key, value in list(record.items()):
                missing = value is None or value == "" or (value is False and key.endswith("Disponible"))
                if missing and prev.get(key) not in (None, "", False):
                    record[key] = prev[key]
        snapshot["conservadosDeInstantaneaAnterior"] = True

    snapshot["totales"] = _summary(snapshot["localidades"])
    history = _history_update(history_path, snapshot)
    snapshot["historicoMensual"] = history
    snapshot["historico"] = history
    output_path.parent.mkdir(parents=True, exist_ok=True)
    temporary = output_path.with_suffix(output_path.suffix + ".tmp")
    temporary.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(output_path)
    history_path.parent.mkdir(parents=True, exist_ok=True)
    history_path.write_text(json.dumps(history, ensure_ascii=False, indent=2), encoding="utf-8")
    return snapshot


def snapshot_fallback() -> dict[str, Any]:
    return json.loads((CAMPANA_DIR / "data" / "analitica-bogota.json").read_text(encoding="utf-8"))


def main(argv: list[str] | None = None) -> int:
    import argparse

    parser = argparse.ArgumentParser(description="Actualizar analítica mensual de Bogotá desde fuentes oficiales.")
    parser.add_argument("--output", type=Path, default=CAMPANA_DIR / "data" / "analitica-bogota.json")
    parser.add_argument("--history", type=Path, default=None)
    args = parser.parse_args(argv)
    snapshot = escribir_snapshot(args.output, args.history)
    print(json.dumps({"ok": True, "actualizadoEn": snapshot["actualizadoEn"], "localidades": len(snapshot["localidades"]), "errores": snapshot["errores"], "output": str(args.output)}, ensure_ascii=False, indent=2))
    return 0 if snapshot["localidades"] and snapshot.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
