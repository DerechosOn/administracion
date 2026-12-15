# -*- coding: utf-8 -*-
"""Persistencia del panel de campaña en la base SQLite de Derechos On.

Los datos del panel de Violeta dejan de depender únicamente de localStorage.
Se guardan en la misma base del sitio (DATA_DIR/derechos.db), detrás de la
sesión de campaña. El navegador conserva una copia local como caché.
"""

import json
import sqlite3
import threading
from datetime import datetime, timezone, timedelta

import db

# Misma ruta que usan los demás paneles de Derechos On.
DB_PATH = db.DB_PATH
LOCK = threading.RLock()

CLAVES = (
    "kv_agenda_propuestas_v1",
    "kv_simpatizantes_v1",
    "kv_meta_simpatizantes_v1",
    "kv_equipo_estructura_v1",
    "kv_equipo_solicitudes_v1",
    "kv_ia_bitacora_v1",
    "kv_firmas_avance_v1",
    "kv_difusion_v1",
    "kv_respaldo_meta_v1",
    "kv_registro_borrador_v1",
    "kv_equipo_borrador_v1",
    "kv_ediles_barrios_v1",
    "kv_ediles_lideres_v1",
)
CLAVES_SET = frozenset(CLAVES)
MAX_VALOR = 4 * 1024 * 1024


def _ahora():
    return datetime.now(timezone(timedelta(hours=-5))).isoformat(timespec="seconds")


def _conectar():
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 15000")
    return conn


def iniciar():
    """Crea la tabla de estado sin depender de que se ejecute __main__."""
    with LOCK:
        conn = _conectar()
        try:
            conn.execute(
                "CREATE TABLE IF NOT EXISTS campana_estado ("
                "clave TEXT PRIMARY KEY,"
                "valor TEXT NOT NULL,"
                "actualizado TEXT NOT NULL)"
            )
            conn.commit()
        finally:
            conn.close()


def cargar():
    """Devuelve el estado completo guardado en el servidor."""
    iniciar()
    estado = {}
    actualizado = {}
    with LOCK:
        conn = _conectar()
        try:
            filas = conn.execute(
                "SELECT clave, valor, actualizado FROM campana_estado"
            ).fetchall()
        finally:
            conn.close()
    for fila in filas:
        clave = fila["clave"]
        if clave not in CLAVES_SET:
            continue
        try:
            estado[clave] = json.loads(fila["valor"])
        except (TypeError, ValueError):
            continue
        actualizado[clave] = fila["actualizado"]
    return {
        "ok": True,
        "estado": estado,
        "actualizado": actualizado,
        "servidor": _ahora(),
    }


def guardar(cambios):
    """Guarda sólo claves permitidas. Devuelve las fechas resultantes."""
    if not isinstance(cambios, dict) or not cambios:
        raise ValueError("No se recibieron cambios válidos.")

    ahora = _ahora()
    normalizados = []
    for clave, valor in cambios.items():
        if clave not in CLAVES_SET:
            raise ValueError("Clave no permitida: %s" % clave)
        try:
            texto = json.dumps(valor, ensure_ascii=False, separators=(",", ":"))
        except (TypeError, ValueError):
            raise ValueError("El valor de %s no es serializable." % clave)
        if len(texto.encode("utf-8")) > MAX_VALOR:
            raise ValueError("El valor de %s es demasiado grande." % clave)
        normalizados.append((clave, texto, ahora))

    iniciar()
    with LOCK:
        conn = _conectar()
        try:
            conn.executemany(
                "INSERT OR REPLACE INTO campana_estado "
                "(clave, valor, actualizado) VALUES (?, ?, ?)",
                normalizados,
            )
            conn.commit()
        finally:
            conn.close()

    respuesta = cargar()
    return {
        "ok": True,
        "guardados": [clave for clave, _, _ in normalizados],
        "actualizado": respuesta["actualizado"],
        "servidor": ahora,
    }
