# -*- coding: utf-8 -*-
"""Carga y actualización mensual de la analítica de Bogotá.

La instantánea verificada incluida con la aplicación es el respaldo inicial.
En producción las actualizaciones se escriben en DATA_DIR y la vista siempre
usa el último JSON disponible; si una fuente oficial falla, no se borran los
datos anteriores.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
CAMPANA_DIR = BASE_DIR / "campana_web"
SCRIPT_PATH = BASE_DIR / "scripts" / "actualizar_analitica_bogota.py"
UTC_LOCAL = timezone(timedelta(hours=-5))
DATA_DIR = Path(os.environ.get("DATA_DIR") or BASE_DIR).expanduser().resolve()
OUTPUT_PATH = DATA_DIR / "analitica-bogota.json"
HISTORY_PATH = DATA_DIR / "analitica-bogota-history.json"
FALLBACK_PATH = CAMPANA_DIR / "data" / "analitica-bogota.json"

_UPDATE_LOCK = threading.Lock()
_SCHEDULER_LOCK = threading.Lock()
_SCHEDULER_STARTED = False


def _read_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        value = json.load(handle)
    if not isinstance(value, dict):
        raise ValueError(f"El archivo {path} no contiene un objeto JSON.")
    return value


def cargar() -> dict[str, Any]:
    """Devuelve la instantánea más reciente sin exigir conexión a la fuente."""
    if OUTPUT_PATH.exists():
        return _read_json(OUTPUT_PATH)
    if FALLBACK_PATH.exists():
        return _read_json(FALLBACK_PATH)
    return {
        "ok": False,
        "titulo": "Analítica de datos de Bogotá",
        "actualizadoEn": None,
        "actualizadoMes": None,
        "localidades": [],
        "totales": {},
        "fuentes": [],
        "historicoMensual": [],
        "errores": [{"fuente": "snapshot", "error": "Aún no hay una instantánea publicada."}],
    }


def actualizar() -> dict[str, Any]:
    """Ejecuta el pipeline oficial y conserva la instantánea previa si falla."""
    if not _UPDATE_LOCK.acquire(blocking=False):
        return {"ok": False, "mensaje": "Ya hay una actualización en curso.", "data": cargar()}
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        command = [
            sys.executable,
            str(SCRIPT_PATH),
            "--output", str(OUTPUT_PATH),
            "--history", str(HISTORY_PATH),
        ]
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        subprocess.run(command, check=True, timeout=20 * 60, env=env)
        return {"ok": True, "data": cargar()}
    except subprocess.CalledProcessError as exc:
        return {"ok": False, "mensaje": f"No se pudo actualizar la analítica (código {exc.returncode}). Se conserva la última instantánea.", "data": cargar()}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "mensaje": str(exc), "data": cargar()}
    finally:
        _UPDATE_LOCK.release()


def _month_key(value: str | None = None) -> str:
    if value:
        return value[:7]
    return datetime.now(UTC_LOCAL).strftime("%Y-%m")


def actualizacion_mensual_due() -> bool:
    current_month = _month_key()
    try:
        payload = cargar()
    except (OSError, ValueError, json.JSONDecodeError):
        return True
    if payload.get("actualizadoMes") != current_month:
        return True
    if payload.get("ok") is False:
        return True
    # Si la instantánea es del mes pero no hay salida persistente, hay que copiar
    # el respaldo incluido o volver a descargar. No se reescribe innecesariamente.
    return not OUTPUT_PATH.exists() and bool(FALLBACK_PATH.exists())


def _scheduler_loop() -> None:
    check_seconds = max(3600, int(os.environ.get("CAMPANA_ANALITICA_CHECK_SECONDS") or 12 * 3600))
    while True:
        try:
            if actualizacion_mensual_due():
                resultado = actualizar()
                if not resultado.get("ok"):
                    print("[analitica-bogota] actualización mensual pendiente:", resultado.get("mensaje"), file=sys.stderr)
        except Exception as exc:  # noqa: BLE001
            print("[analitica-bogota] error del scheduler:", exc, file=sys.stderr)
        time.sleep(check_seconds)


def iniciar_actualizacion_mensual() -> None:
    """Inicia verificación mensual; no duplica hilos en el proceso Flask."""
    global _SCHEDULER_STARTED
    if os.environ.get("CAMPANA_ANALITICA_AUTOUPDATE", "1").lower() in {"0", "false", "no", "off"}:
        return
    with _SCHEDULER_LOCK:
        if _SCHEDULER_STARTED:
            return
        _SCHEDULER_STARTED = True
        thread = threading.Thread(target=_scheduler_loop, name="analitica-bogota-mensual", daemon=True)
        thread.start()


def _print_error(message: str) -> None:
    print(message, file=sys.stderr)
