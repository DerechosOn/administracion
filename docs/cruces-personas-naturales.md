# Cruces autorizados de personas naturales

Motor de agente comercial — **`admin_agente_motor_personas`** (`/admin/agente/motor/personas`).

## Qué hace

Para cada nombre a buscar y cada persona natural encontrada, construye una lista
mínima de nombres y cruza esos nombres contra cuatro conectores:

| Clave | Fuente | Requisitos |
|---|---|---|
| `registraduria` | Registraduría | API oficial o intermediario autorizado para consulta por **nombre**. La consulta de puesto de votación por documento incluida en `censo.py` no sirve para este cruce. |
| `ruaf` | RUAF | Convenio/API autorizada para consulta mínima por nombre y base legal aplicable. |
| `datacredito` | Datacrédito | Contrato Datacrédito, autorización del titular, base legal, finalidad, retención y límite de consulta. |
| `bancos` | Bancos | API bancaria o intermediario autorizado; autorización expresa del titular. No consultar cuentas ni movimientos. |

No hay scraping, credenciales hardcoded ni consultas públicas improvisadas.
Cualquier conector permanece **no configurado / no autorizado** hasta que la
organización proporcione documentación contractual y credenciales válidas.

## Controles obligatorios

1. `MOTOR_CRUCES_PERSONAS_HABILITADOS=1`
2. `MOTOR_CRUCES_BASE_LEGAL=...` — base legal aplicable (no inventar; verificar con asesoría jurídica)
3. `MOTOR_CRUCES_FINALIDAD=...` — finalidad específica y proporcional
4. Confirmación **por búsqueda** en la interfaz: “autorización expresa ...”
5. Para fuentes con datos sensibles, autorización del titular cuando la base legal la exija
6. Política interna de acceso, cifrado, auditoría, retención, corrección, eliminación y respuesta a titulares

No uses este cruce para discriminación, decisiones crediticias/laborales,
ventas contrarias a autorización, perfilado sensible ni verificación sin
consentimiento. Revisa normativa aplicable (Habeas Data, Ley 1581 de 2012,
protección de datos, secreto bancario, regulación de Datacrédito, contratos
RUAF/Registraduría/Bancos y permisos de la entidad).

## Variables por fuente

Valores de ejemplo, **no son URLs reales**; usar endpoints contractuales HTTPS.

```bash
REGISTRADURIA_NOMBRES_URL=https://api.authorized.example/registraduria/nombres
REGISTRADURIA_API_TOKEN=...
# aliases: REGISTRADURIA_NOMBRES_API_URL, REGISTRADURIA_NOMBRES_TOKEN, REGISTRADURIA_API_KEY

RUAF_API_URL=https://api.authorized.example/ruaf/nombres
RUAF_API_TOKEN=...
RUAF_API_KEY=...

DATACREDITO_API_URL=https://api.authorized.example/datacredito/nombres
DATACREDITO_API_TOKEN=...
DATACREDITO_API_KEY=...
# DATACREDITO_CLIENT_ID se puede usar como X-Api-Key; si el vendor exige OAuth,
# poner un adaptador contractual que entregue un Bearer token vigente.

BANCOS_API_URL=https://api.authorized.example/bancos/nombres
BANCOS_API_TOKEN=...
BANCOS_API_KEY=...
```

`MOTOR_CRUCES_TIMEOUT=8`, `MOTOR_CRUCES_MAX_RESULTADOS=3`,
`MOTOR_CRUCES_MAX_NOMBRES=30`. El conector solo acepta HTTPS (o `localhost`
para pruebas locales). Los nombres de métodos por fuente pueden configurarse,
por ejemplo `RUAF_METHOD=GET`; si el proveedor no acepta el contrato descrito
aquí, hace falta una capa adaptadora autorizada.

## Contrato HTTP mínimo

Petición `POST` (o `GET` con `nombre`, `tipo_persona`, `max_resultados`):

```json
{
  "nombre": "Nombre Apellido",
  "nombre_completo": "Nombre Apellido",
  "tipo_persona": "natural",
  "finalidad": "...",
  "base_legal": "...",
  "max_resultados": 3
}
```

Headers `Authorization: Bearer ...` y/o `X-Api-Key: ...` cuando aplique.

Respuestas aceptadas:

```json
{"resultados": [{"nombre": "Nombre Apellido", "documento": "..."}]}
```

También se aceptan `results`, `matches`, `coincidencias`, `data`, `records`,
`items`, lista directa, o `{ "encontrado": true, ... }`.

## Salida y minimización

Por nombre y fuente el motor informa `coincidencia`, `sin_coincidencia`,
`no_configurado`, `no_autorizado`, `error`, nombre consultado, nombre
coincidente, tipo de coincidencia (`exacta`, `posible`, `aproximada`,
`reportada_por_fuente`), confianza, identificador enmascarado y metadatos
mínimos (`estado`, `categoria`, `fecha`, `origen`).

Una coincidencia por nombre **no confirma identidad**. Verificar documento y
otros datos por canal autorizado. Un `sin_coincidencia` solo aplica a una
fuente configurada que respondió sin match; `no_configurado`, `no_autorizado`
y `error` no prueban ausencia de registro.

No se devuelven ni se registran documento, cédula, NIT, cuenta, saldo, deuda,
historial crediticio, movimientos, transacciones, contacto, dirección ni
respuesta cruda del proveedor. No se envía documento/cédula/NIT/correo/teléfono
a los conectores: únicamente el nombre más metadatos de finalidad/legales.

## Persistencia

Los resultados de la pantalla `Personas` se guardan en `busquedas_agente.detalle`
como `{ "resultados": [...], "cruces": [...] }`. Los registros anteriores con
lista simple siguen funcionando. Las búsquedas antiguas de empresas no se
alteran. Los errores y fuentes no configuradas se conservan; no se convierten
en `sin_coincidencia`.
