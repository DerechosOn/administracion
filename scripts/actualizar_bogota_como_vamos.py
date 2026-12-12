# -*- coding: utf-8 -*-
"""Copia verificada de los datos públicos de Bogotá Cómo Vamos.

Descarga `Empaquetado_EPC_2026.zip`, preserva el paquete original y extrae
**todas** las celdas (incluidas vacías) de:
  - Frec. Absolutas Expandidas
  - Frec. Relativas Expandidas
  - Frec. Absolutas Muestrales

También conserva rangos de celdas combinadas, fórmulas cacheadas, formatos,
metadatos de origen y enlace al tablero Power BI. No inventa `Sin dato=0`.
No descarga datos privados ni scrapea contenido protegido.
"""
from __future__ import annotations

import hashlib
import html as html_lib
import io
import json
import os
import re
import shutil
import tempfile
import zipfile
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Any

import requests
from openpyxl import load_workbook

REPO_DIR = Path(__file__).resolve().parent.parent
CAMPANA_DIR = REPO_DIR / "campana_web"
OUTPUT_PATH = CAMPANA_DIR / "data" / "bogota-como-vamos.json"
DOWNLOAD_DIR = CAMPANA_DIR / "downloads"
ORIGINAL_ZIP_PATH = DOWNLOAD_DIR / "Empaquetado_EPC_2026.zip"
ORIGINAL_XLSX_PATH = DOWNLOAD_DIR / "EPC_tabla_2026.xlsx"

PAGE_URL = "https://bogotacomovamos.org/datos/"
DASHBOARD_URL = "https://bogotacomovamos.org/datos/#cifras"
SOURCE_URL = PAGE_URL
FALLBACK_DOWNLOAD_URL = "https://bogotacomovamos.org/?sdm_process_download=1&download_id=24824"
TABLE_WORKBOOK = "EPC_tabla_2026.xlsx"
MICRODATA_WORKBOOK = "EPC_2026_microdatos.xlsx"
QUESTIONNAIRE_PDF = "EPC_2026_formulario.pdf"
SHEETS = ("Frec. Absolutas Expandidas", "Frec. Relativas Expandidas", "Frec. Absolutas Muestrales")
UTC_LOCAL = timezone(timedelta(hours=-5))


def _json_value(value: Any) -> Any:
    if value is None or isinstance(value, (str, bool, int)):
        return value
    if isinstance(value, float):
        if value != value or value in (float("inf"), float("-inf")):
            return None
        return value
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    return str(value)


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=path.name + ".", dir=str(path.parent))
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def _session() -> requests.Session:
    session = requests.Session()
    session.headers.update({"User-Agent": "DerechosOn-Campana/BogotaComoVamos", "Accept": "*/*"})
    return session


def _download_url(page_html: str) -> str:
    # Liferay/WordPress emite `&amp;`; se desescapa antes de extraer el enlace.
    cleaned = html_lib.unescape(page_html or "")
    patterns = [
        r"href=[\"']([^\"']*sdm_process_download=1[^\"']*download_id=\d+[^\"']*)[\"']",
        r"(https?://[^\s\"'<>]+sdm_process_download=1[^\s\"'<>]+download_id=\d+[^\s\"'<>]*)",
    ]
    for pattern in patterns:
        match = re.search(pattern, cleaned, re.I)
        if match:
            url = match.group(1).strip()
            if url.startswith("//"):
                return "https:" + url
            if url.startswith("/"):
                return "https://bogotacomovamos.org" + url
            return url
    return FALLBACK_DOWNLOAD_URL


def _powerbi_embed_url(page_html: str) -> str:
    match = re.search(r"https://app\.powerbi\.com/view\?r=[A-Za-z0-9_=\-\.]+", html_lib.unescape(page_html or ""), re.I)
    return match.group(0) if match else ""


def _sheet_payload(ws: Any, ws_formula: Any) -> dict[str, Any]:
    max_row = int(ws.max_row or 0)
    max_col = int(ws.max_column or 0)
    rows: list[list[Any]] = []
    for row in ws.iter_rows(min_row=1, max_row=max_row, max_col=max_col, values_only=True):
        rows.append([_json_value(value) for value in row])

    formulas: list[dict[str, str]] = []
    try:
        for formula_row in ws_formula.iter_rows(min_row=1, max_row=max_row, max_col=max_col):
            for cell in formula_row:
                if isinstance(cell.value, str) and cell.value.startswith("="):
                    formulas.append({"cell": cell.coordinate, "formula": cell.value})
    except Exception:
        pass

    merged = [str(item) for item in ws.merged_cells.ranges]
    merged.sort()
    number_formats: list[dict[str, str]] = []
    try:
        for cell_row in ws.iter_rows(min_row=1, max_row=max_row, max_col=max_col):
            for cell in cell_row:
                fmt = cell.number_format or "General"
                if fmt != "General":
                    number_formats.append({"cell": cell.coordinate, "format": fmt})
    except Exception:
        pass

    total_cells = len(rows) * max_col
    non_empty_cells = sum(1 for row in rows for value in row if value is not None and value != "")
    return {
        "name": ws.title,
        "rows": rows,
        "max_row": max_row,
        "max_column": max_col,
        "total_cells": total_cells,
        "non_empty_cells": non_empty_cells,
        "merged_cells": merged,
        "formulas": formulas,
        "number_formats": number_formats,
    }


def actualizar(output_path: Path = OUTPUT_PATH, original_zip_path: Path = ORIGINAL_ZIP_PATH, original_xlsx_path: Path = ORIGINAL_XLSX_PATH) -> dict[str, Any]:
    http = _session()
    response = http.get(PAGE_URL, timeout=90)
    response.raise_for_status()
    page_html = response.text
    powerbi_embed_url = _powerbi_embed_url(page_html)

    download_url = _download_url(page_html)
    package = http.get(download_url, timeout=180)
    package.raise_for_status()
    package_bytes = package.content
    if not package_bytes.startswith(b"PK"):
        raise RuntimeError("Bogotá Cómo Vamos no devolvió un paquete ZIP válido.")

    # Preserva el paquete oficial completo: aggregated + microdata + formulario.
    _atomic_write(original_zip_path, package_bytes)

    with zipfile.ZipFile(io.BytesIO(package_bytes)) as archive:
        names = archive.namelist()
        table_name = next((name for name in names if name.replace("\\", "/").rsplit("/", 1)[-1] == TABLE_WORKBOOK), "")
        if not table_name:
            raise RuntimeError(f"No se encontró {TABLE_WORKBOOK}; archivos: {names}")
        xlsx_bytes = archive.read(table_name)
        package_files = [name for name in names if name and not name.endswith("/")]

    _atomic_write(original_xlsx_path, xlsx_bytes)

    with tempfile.TemporaryDirectory(prefix="bogota-como-vamos-") as temp_dir:
        xlsx_path = Path(temp_dir) / TABLE_WORKBOOK
        xlsx_path.write_bytes(xlsx_bytes)
        wb_data = load_workbook(xlsx_path, read_only=False, data_only=True)
        wb_formula = load_workbook(xlsx_path, read_only=False, data_only=False)
        try:
            missing = [sheet for sheet in SHEETS if sheet not in wb_data.sheetnames]
            if missing:
                raise RuntimeError(f"Faltan hojas {missing}; hojas disponibles: {wb_data.sheetnames}")
            sheets = [_sheet_payload(wb_data[name], wb_formula[name]) for name in SHEETS]
            workbook_sheets_all = list(wb_data.sheetnames)
        finally:
            wb_data.close()
            wb_formula.close()

    now = datetime.now(UTC_LOCAL).isoformat(timespec="seconds")
    payload: dict[str, Any] = {
        "ok": True,
        "titulo": "Bogotá Cómo Vamos · Encuesta de Percepción Ciudadana 2026",
        "seccion": "Bogotá Cómo Vamos",
        "fuente": "Bogotá Cómo Vamos",
        "fuenteUrl": PAGE_URL,
        "fuenteConsultada": PAGE_URL,
        "fuenteEnlace": PAGE_URL,
        "fuenteDashboardUrl": DASHBOARD_URL,
        "fuenteDashboardPowerBI": powerbi_embed_url,
        "fuenteDownloadUrl": download_url,
        "fuenteDownloadFilename": Path(package.headers.get("Content-Disposition", "").split("filename=")[-1].strip('\"') or "Empaquetado_EPC_2026.zip").name if package.headers.get("Content-Disposition", "").find("filename=") >= 0 else "Empaquetado_EPC_2026.zip",
        "fuentePaqueteLocal": "downloads/Empaquetado_EPC_2026.zip",
        "fuentePaqueteSha256": _sha256(package_bytes),
        "fuentePaqueteBytes": len(package_bytes),
        "fuentePaqueteArchivos": package_files,
        "fuenteTablaOriginalLocal": "downloads/EPC_tabla_2026.xlsx",
        "fuenteTablaWorkbook": TABLE_WORKBOOK,
        "fuenteMicrodatosWorkbook": MICRODATA_WORKBOOK,
        "fuenteFormularioPdf": QUESTIONNAIRE_PDF,
        "fuenteTablaSha256": _sha256(xlsx_bytes),
        "fuenteTablaBytes": len(xlsx_bytes),
        "fuenteWorkbookHojasTodas": workbook_sheets_all,
        "fuenteConsultadoEn": now,
        "extraidoEn": now,
        "actualizadoEn": now,
        "periodo": "Encuesta de Percepción Ciudadana 2026; series publicadas por Bogotá Cómo Vamos desde 2014 en el tablero original",
        "periodicidad": "Fuente externa; revisar periodicidad oficial de cada módulo. Esta integración actualiza al ejecutar el script; no interpola meses ni convierte Sin dato en cero.",
        "alcance": "Copia completa de celdas de hojas agregadas; paquete original con microdatos y formulario conservado para descarga.",
        "publicadoPorFuente": {
            "preguntas": "más de 100 preguntas",
            "modulos": 15,
            "datosDesde": 2014,
            "desagregaciones": ["Zona", "Género", "Estrato", "Edad"],
            "encuesta": "Encuesta de Percepción Ciudadana 2026",
            "fichaTecnicaUrl": "https://bogotacomovamos.org/wp-content/uploads/2026/11/Ficha-tecnica-Datos.webp",
            "downloadPageUrl": PAGE_URL,
        },
        "sheets": sheets,
        "hojas": sheets,
        "metodologia": [
            "Fuente primaria verificada: Bogotá Cómo Vamos, Encuesta de Percepción Ciudadana 2026.",
            "Se copian todas las celdas, incluidas vacías, sin convertir vacío en cero. Numérico 0 se conserva como 0; `Sin dato` significa sin dato verificado.",
            "Se conservan celdas combinadas, fórmulas, formatos numéricos, valores cacheados publicados, hojas y metadatos del paquete.",
            "Las hojas Frec. Absolutas Expandidas, Frec. Relativas Expandidas y Frec. Absolutas Muestrales se copian completas.",
            "El paquete original oficial se conserva íntegro; incluye microdatos, formulario y tabla. No se reexpanden ni reimputan valores.",
            "No se inventa periodicidad mensual. No se reemplaza el tablero original ni su cobertura; consultar ficha técnica y notas de Bogotá Cómo Vamos.",
        ],
        "limitaciones": [
            "La página anuncia más de 100 preguntas y 15 módulos; no se afirma que cada módulo tenga exactamente 100 filas sin verificarlo en la fuente.",
            "Los datos desde 2014 y desagregaciones anunciadas corresponden al tablero Power BI original; esta copia agregada contiene las hojas publicadas en EPC_tabla_2026.xlsx.",
            "No se copia microdata al renderer, pero sí permanece en el paquete original oficial descargable.",
            "No se extrae información de contacto individual ni se inventan campos ausentes.",
        ],
        "errores": [],
    }

    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    _atomic_write(output_path, serialized)
    return payload


if __name__ == "__main__":
    result = actualizar()
    print(json.dumps({
        "ok": result["ok"],
        "output": str(OUTPUT_PATH),
        "sheets": [{"name": s["name"], "rows": s["max_row"], "cols": s["max_column"], "non_empty": s["non_empty_cells"]} for s in result["sheets"]],
        "package_bytes": result["fuentePaqueteBytes"],
        "package_sha256": result["fuentePaqueteSha256"],
        "download": result["fuentePaqueteLocal"],
    }, ensure_ascii=False, indent=2))
