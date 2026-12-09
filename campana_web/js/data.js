// Datos de la aplicación - Elecciones Concejo de Bogotá 2027
// Aspirante: Violeta Mendoza Sarabia

window.APP_DATA = {

  candidata: {
    nombre: "Violeta Mendoza Sarabia",
    cargo: "Aspirante al Concejo de Bogotá 2027",
    slogan: "Bogotá se transforma con voz propia",
    bio: "Líder comunitaria y gestora social con amplia trayectoria en trabajo territorial en las localidades de Bogotá. Promotora de la participación ciudadana, la transparencia pública y el desarrollo social incluyente.",
    // Partido y número de tarjetón pendientes de definición.
    // Cuando se confirmen, completar estos campos y volver a mostrarlos en la cabecera.
    partido: null,
    numero: null,
    foto: null
  },

  // Consulta del puesto de votación en la Registraduría Nacional.
  // La consulta se hace desde el servidor porque el sitio oficial bloquea
  // las peticiones del navegador (CORS y protección anti-bot).
  censo: {
    endpoint: "api/censo",
    timeoutMs: 90000,
    aviso: "El puesto de votación se consulta en la Registraduría Nacional. Es información de referencia y no reemplaza el trámite oficial."
  },

  localidades: [
    { id: "usaquen", nombre: "Usaquén", numero: 1, zona: "Norte", poblacion: 500000, censo: 377705, participacion: 58.2, puestos: 57, area: 65.3, color: "#4e79a7" },
    { id: "chapinero", nombre: "Chapinero", numero: 2, zona: "Centro-Norte", poblacion: 140000, censo: 229686, participacion: 56.4, puestos: 31, area: 33.8, color: "#f28e2b" },
    { id: "santa-fe", nombre: "Santa Fe", numero: 3, zona: "Centro", poblacion: 110000, censo: 148020, participacion: 51.8, puestos: 24, area: 44.8, color: "#e15759" },
    { id: "san-cristobal", nombre: "San Cristóbal", numero: 4, zona: "Sur", poblacion: 420000, censo: 336872, participacion: 49.6, puestos: 46, area: 48.7, color: "#76b7b2" },
    { id: "usme", nombre: "Usme", numero: 5, zona: "Sur", poblacion: 470000, censo: 321560, participacion: 48.3, puestos: 42, area: 215.0, color: "#59a14f" },
    { id: "tunjuelito", nombre: "Tunjuelito", numero: 6, zona: "Sur", poblacion: 220000, censo: 178644, participacion: 50.7, puestos: 23, area: 9.3, color: "#edc948" },
    { id: "bosa", nombre: "Bosa", numero: 7, zona: "Sur-Occidente", poblacion: 730000, censo: 438955, participacion: 49.1, puestos: 55, area: 23.9, color: "#b07aa1" },
    { id: "kennedy", nombre: "Kennedy", numero: 8, zona: "Occidente", poblacion: 1100000, censo: 714577, participacion: 50.5, puestos: 88, area: 38.6, color: "#ff9da7" },
    { id: "fontibon", nombre: "Fontibón", numero: 9, zona: "Occidente", poblacion: 400000, censo: 290935, participacion: 53.2, puestos: 38, area: 33.3, color: "#9c755f" },
    { id: "engativa", nombre: "Engativá", numero: 10, zona: "Occidente", poblacion: 900000, censo: 597182, participacion: 54.8, puestos: 74, area: 35.9, color: "#bab0ac" },
    { id: "suba", nombre: "Suba", numero: 11, zona: "Norte-Occidente", poblacion: 1300000, censo: 775827, participacion: 54.1, puestos: 96, area: 100.5, color: "#8cd17d" },
    { id: "barrios-unidos", nombre: "Barrios Unidos", numero: 12, zona: "Centro-Norte", poblacion: 240000, censo: 188853, participacion: 57.3, puestos: 29, area: 11.9, color: "#499894" },
    { id: "teusaquillo", nombre: "Teusaquillo", numero: 13, zona: "Centro", poblacion: 150000, censo: 168436, participacion: 59.6, puestos: 27, area: 14.2, color: "#86bcb6" },
    { id: "los-martires", nombre: "Los Mártires", numero: 14, zona: "Centro", poblacion: 100000, censo: 107187, participacion: 52.4, puestos: 18, area: 6.5, color: "#d37295" },
    { id: "antonio-narino", nombre: "Antonio Nariño", numero: 15, zona: "Centro-Sur", poblacion: 110000, censo: 96978, participacion: 53.1, puestos: 16, area: 4.9, color: "#fabfd2" },
    { id: "puente-aranda", nombre: "Puente Aranda", numero: 16, zona: "Centro-Sur", poblacion: 270000, censo: 250102, participacion: 52.9, puestos: 35, area: 17.3, color: "#79706e" },
    { id: "la-candelaria", nombre: "La Candelaria", numero: 17, zona: "Centro", poblacion: 24000, censo: 32666, participacion: 54.7, puestos: 9, area: 1.8, color: "#d4a6c8" },
    { id: "rafael-uribe", nombre: "Rafael Uribe Uribe", numero: 18, zona: "Sur", poblacion: 370000, censo: 270519, participacion: 50.2, puestos: 38, area: 13.5, color: "#ff9d9a" },
    { id: "ciudad-bolivar", nombre: "Ciudad Bolívar", numero: 19, zona: "Sur", poblacion: 780000, censo: 474683, participacion: 47.4, puestos: 62, area: 130.0, color: "#a0cbe8" },
    { id: "sumapaz", nombre: "Sumapaz", numero: 20, zona: "Rural", poblacion: 30000, censo: 11229, participacion: 66.0, puestos: 5, area: 780.9, color: "#cfcfcf" }
  ],

  // Configuración del registro de simpatizantes
  simpatizantes: {
    metaDefault: 1000,
    tipos: ["Simpatizante", "Voluntario/a", "Líder comunitario/a"],
    aviso: "Los registros se guardan únicamente en este navegador (localStorage). Para consultar el puesto de votación, el número de documento se envía a la Registraduría a través de esta aplicación; la respuesta también queda guardada aquí. Exporta un respaldo con frecuencia: si borras los datos del navegador, se pierden."
  },

  // Configuración del registro de equipo (estructura de la campaña)
  equipo: {
    tipos: ["Candidato/a", "Gerente de campaña", "Estratega político", "Estratega digital", "Programático/a", "Coordinador/a", "Voluntario/a", "Otro"],
    coordinaciones: [
      "Territorio y localidades",
      "Juventud",
      "Mujeres y equidad de género",
      "Comunidades y población diversa",
      "Comunicaciones",
      "Redes sociales",
      "Voluntariado",
      "Organización y logística",
      "Agenda y eventos",
      "Formación",
      "Financiación",
      "Datos y tecnología",
      "Testigos electorales",
      "Sector empresarial",
      "Sector sindical",
      "Otro"
    ]
  },

  // Centro de difusión y formulario público para compartir por WhatsApp y redes.
  // El número de WhatsApp se configura dentro de la app y no se escribe en el código.
  difusion: {
    whatsapp: "",
    mensaje: "Hola, soy Violeta Mendoza Sarabia, aspirante al Concejo de Bogotá 2027. Estoy recorriendo la ciudad y construyendo una agenda con la gente. Si quieres sumarte a la campaña, déjame tus datos en este enlace:",
    plantillas: [
      { nombre: "Cercana", texto: "Hola, soy Violeta Mendoza Sarabia. Estoy recorriendo Bogotá para construir una agenda con la gente y necesito tu voz. Si quieres sumarte a la campaña, regístrate aquí:" },
      { nombre: "Barrio", texto: "Tu barrio y tu localidad tienen mucho que decir en el Concejo de Bogotá. Súmate a la campaña de Violeta Mendoza Sarabia y cuéntanos qué le hace falta a tu territorio. Regístrate en un minuto:" },
      { nombre: "Jóvenes", texto: "Bogotá se transforma cuando la gente participa. Si quieres que las ideas de tu generación lleguen al Concejo, súmate a esta campaña. Regístrate aquí:" },
      { nombre: "Institucional", texto: "Violeta Mendoza Sarabia, aspirante al Concejo de Bogotá 2027, abre este espacio para escuchar a la ciudadanía y organizar la campaña. Puedes registrar tu apoyo y tus propuestas en el siguiente enlace:" }
    ],
    canales: [
      { id: "whatsapp", nombre: "WhatsApp", badge: "WA", tipo: "wa", accion: "Compartir por WhatsApp", detalle: "Estados, grupos y chats." },
      { id: "facebook", nombre: "Facebook", badge: "FB", tipo: "facebook", accion: "Compartir en Facebook", detalle: "Muro, página o grupos." },
      { id: "instagram", nombre: "Instagram", badge: "IG", tipo: "copy", accion: "Copiar mensaje", detalle: "Historias, bio o mensaje directo." },
      { id: "x", nombre: "X / Twitter", badge: "X", tipo: "x", accion: "Publicar en X", detalle: "Publicación o hilo." },
      { id: "telegram", nombre: "Telegram", badge: "TG", tipo: "telegram", accion: "Compartir en Telegram", detalle: "Chats, grupos y canales." },
      { id: "tiktok", nombre: "TikTok", badge: "TT", tipo: "copy", accion: "Copiar mensaje", detalle: "Bio, comentario o mensaje." },
      { id: "email", nombre: "Correo", badge: "@", tipo: "email", accion: "Enviar por correo", detalle: "Contactos y listas." },
      { id: "presencial", nombre: "Presencial", badge: "QR", tipo: "copy", accion: "Copiar enlace", detalle: "Para dictar o pegar en campo." }
    ],
    publicacion: [
      "Publica la carpeta completa en un hosting estático: Netlify Drop, GitHub Pages, Vercel o el dominio de la campaña.",
      "Abre la URL publicada y entra a Centro de Difusión. Pega esa URL en “URL pública de la aplicación”.",
      "Configura el WhatsApp de la campaña con indicativo del país, sin +, espacios ni guiones.",
      "Copia el enlace del formulario y compártelo por WhatsApp, Facebook, Instagram, X, Telegram o correo.",
      "Cuando llegue un registro por WhatsApp, pégalo en “Recibir registros” para incorporarlo al mapa y a la base local."
    ],
    aviso: "Sin un servidor, el formulario no envía los datos automáticamente a tu computador: la persona los envía por WhatsApp al número de la campaña. El enlace solo funciona en otros celulares si la aplicación está publicada en internet; un enlace localhost o de archivo no sirve para compartir."
  },

  // Ruta de inscripción por firmas como grupo significativo de ciudadanos.
  // Los simpatizantes registrados en la app no son firmas oficiales.
  firmas: {
    circunscripcion: "Bogotá D.C. — Concejo",
    curulesTotales: 45,
    curulesCifra: 44,
    curulOposicion: 1,
    censo2023: 6010616,
    censo2027Default: 6250000,
    porcentajeFirmas: 0.20,
    topeFirmas: 50000,
    margenDefault: 0.20,
    tasaValidezDefault: 0.85,
    divisorDefault: 45,
    divisorAlterno: 44,
    notaDivisor: "La ley habla de 'curules o cargos a proveer'. El Concejo tiene 45 curules: 44 se asignan por cifra repartidora y 1 es la curul de oposición. La plataforma calcula con 45 por defecto y muestra el escenario de 44 como referencia conservadora. La autoridad electoral confirma el dato oficial al momento del registro.",
    requisitos: [
      "Conformar un comité integrado por tres ciudadanos y registrarlo ante la Registraduría antes de iniciar la recolección.",
      "Incluir en los formularios los nombres de los integrantes del comité y de la aspirante o candidatos que se postulan.",
      "Recolectar firmas válidas equivalentes al menos al 20% del resultado de dividir el censo electoral entre las curules a proveer.",
      "Respetar el tope legal: no se pueden exigir más de 50.000 firmas por candidato.",
      "Entregar las firmas dentro del plazo y con los requisitos formales: nombre, cédula y firma manuscrita legibles.",
      "Esperar la certificación de la Registraduría sobre el número de firmas válidas, a más tardar el 20 de septiembre de 2027."
    ],
    plazos: [
      { fecha: "2026-10-31", titulo: "Inicio del registro de comités y de la recolección", detalle: "Se abre el registro de comités inscriptores de GSC, movimientos sociales y comités promotores del voto en blanco, y comienza el periodo de recolección de apoyos. Ese mismo día inicia la inscripción para actualizar el puesto de votación." },
      { fecha: "2027-06-30", titulo: "Cierre del registro de comités", detalle: "Último día para registrar el comité inscriptor, un mes antes del cierre de la inscripción de candidatos." },
      { fecha: "2027-07-31", titulo: "Cierre de inscripción y entrega de firmas", detalle: "Vence la inscripción de candidatos y la entrega de firmas de apoyo. El censo electoral definitivo se conforma a partir del 30 de septiembre de 2027." },
      { fecha: "2027-08-31", titulo: "Cierre de actualización del puesto de votación", detalle: "Último día para inscribirse y cambiar el puesto de votación por cambio de residencia." },
      { fecha: "2027-09-20", titulo: "Certificación de firmas válidas", detalle: "La Registraduría expide la certificación sobre el cumplimiento o no del número mínimo de firmas válidas." },
      { fecha: "2027-09-30", titulo: "Censo electoral definitivo", detalle: "A partir de esta fecha se conforma el censo electoral definitivo y se reflejan los cambios de puesto de votación." },
      { fecha: "2027-10-31", titulo: "Elecciones territoriales", detalle: "Jornada de votación para concejales, alcaldes, ediles, gobernadores y diputados." }
    ],
    umbral: {
      titulo: "Umbral electoral del 3%",
      aplicaConcejo: false,
      explicacion: "El 3% es un umbral de votación propio de otras elecciones. No se aplica a la asignación de curules del Concejo de Bogotá: en el Concejo las curules se asignan por cifra repartidora (D'Hondt) entre las listas, sin ese umbral.",
      ejemplo2023: { lista: "Bogotá Más Fuerte", votos: 52581, votosValidos: 2797152, porcentaje: 1.88, curules: 1 },
      nota: "El umbral de firmas para inscribir el GSC es un requisito de entrada y es distinto del umbral de votación. No deben confundirse."
    },
    fuentes: [
      { titulo: "Registraduría — Inscripción mediante firmas", url: "https://www.registraduria.gov.co/Como-se-realiza-la-inscripcion-mediante-firmas.html", uso: "Comité de tres ciudadanos, fórmula del 20% y tope de 50.000 firmas." },
      { titulo: "Registraduría — Calendario electoral 2027", url: "https://www.registraduria.gov.co/Registraduria-Nacional-fijo-el-calendario-electoral-para-las-elecciones.html", uso: "Fechas de registro de comités, recolección, inscripción y elección del 31 de octubre de 2027." },
      { titulo: "Registraduría — Resolución 12343 de 2026", url: "https://www.registraduria.gov.co/IMG/pdf/20261029_resolucion_12343_28_10_2026.pdf", uso: "Procedimiento de registro de comités y verificación de firmas; certificación hasta el 20 de septiembre de 2027." },
      { titulo: "Minjusticia — Grupo significativo de ciudadanos", url: "https://www.minjusticia.gov.co/programas-co/LegalApp/Paginas/%C2%BFC%C3%B3mo-constituyo-un-grupo-significativo-de-ciudadanos.aspx", uso: "Definición: organización política temporal, sin intención de mantenerse en el tiempo." },
      { titulo: "Registraduría — Resultados 2023", url: "https://www.registraduria.gov.co/", uso: "Votación válida de 2023 y ejemplo de Bogotá Más Fuerte (1,88% y 1 curul)." }
    ],
    aviso: "Los simpatizantes registrados en esta plataforma no son firmas oficiales. Una firma válida exige formulario, cédula, nombre y firma manuscrita, y solo cuenta si la persona está en el censo electoral y la Registraduría la valida. Esta sección es una herramienta de planeación; no es un trámite ante la Registraduría ni asesoría jurídica."
  },

  // Integrantes del Concejo de Bogotá, período 2024-2027 (45 curules).
  // Votación de 2023 por lista y por candidato, según Registraduría Nacional del Estado Civil.
  // Incluye los reemplazos posesionados en 2025 y 2026. No se incluyen métricas no verificadas.
  partidos: [
    { id: "verde", nombre: "Alianza Verde", sigla: "AV", color: "#16a34a", curules: 8, votos2023: 419884, tendencia: "Mayor bancada", ideologia: "Centro-Izquierda" },
    { id: "nl", nombre: "Nuevo Liberalismo – En Marcha", sigla: "NL", color: "#06b6d4", curules: 8, votos2023: 401187, tendencia: "Segunda bancada", ideologia: "Centro" },
    { id: "pacto", nombre: "Pacto Histórico", sigla: "PH", color: "#dc2626", curules: 8, votos2023: 376733, tendencia: "7 electos + 1 curul de oposición", ideologia: "Izquierda" },
    { id: "cd", nombre: "Centro Democrático", sigla: "CD", color: "#1e3a8a", curules: 7, votos2023: 358140, tendencia: "Estable", ideologia: "Derecha" },
    { id: "liberal", nombre: "Partido Liberal Colombiano", sigla: "PLC", color: "#e11d48", curules: 6, votos2023: 296637, tendencia: "Estable", ideologia: "Centro" },
    { id: "cr", nombre: "Cambio Radical – MIRA", sigla: "CR", color: "#0ea5e9", curules: 4, votos2023: 217085, tendencia: "Coalición", ideologia: "Centro" },
    { id: "lara", nombre: "Movimiento Lara (Bogotá + Lara)", sigla: "LARA", color: "#f59e0b", curules: 2, votos2023: 138445, tendencia: "Estable", ideologia: "Centro" },
    { id: "conservador", nombre: "Partido Conservador – Colombia Justa Libres", sigla: "PCC", color: "#1d4ed8", curules: 1, votos2023: 85834, tendencia: "Coalición", ideologia: "Centro-Derecha" },
    { id: "bmf", nombre: "Bogotá Más Fuerte (Salvación Nacional – Fuerza Ciudadana)", sigla: "BMF", color: "#7c3aed", curules: 1, votos2023: 52581, tendencia: "Coalición", ideologia: "Centro" }
  ],

  concejales: [
    // Alianza Verde (8)
    { id: 1, nombre: "Julián Felipe Triana Vargas", partido: "AV", votos: 33428, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 2, nombre: "Edward Aníbal Arias Rubio", partido: "AV", votos: 32149, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 3, nombre: "Andrés Ernesto García Vargas", partido: "AV", votos: 24870, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 4, nombre: "Julián David Rodríguez Sastoque", partido: "AV", votos: 24838, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 5, nombre: "Andrés Leandro Castellanos Serrano", partido: "AV", votos: 23349, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 6, nombre: "María Clara Name Ramírez", partido: "AV", votos: 22827, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 7, nombre: "Andrés Darío Onzaga Niño", partido: "AV", votos: 20288, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 8, nombre: "Julián Espinosa Ortiz", partido: "AV", votos: 19537, curul: "Voto preferente", estado: "En ejercicio", nota: null },

    // Nuevo Liberalismo – En Marcha (8)
    { id: 9, nombre: "Juan Manuel Díaz Martínez", partido: "NL", votos: 21634, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 10, nombre: "Jesús David Araque Mejía", partido: "NL", votos: 16033, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 11, nombre: "Ricardo Andrés Correa Mojica", partido: "NL", votos: 13725, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 12, nombre: "Cristina Calderón Restrepo", partido: "NL", votos: 13031, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 13, nombre: "Juan David Quintero Rubio", partido: "NL", votos: 12628, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 14, nombre: "Fernando López Gutiérrez", partido: "NL", votos: 10892, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 15, nombre: "David Hernando Saavedra Murcia", partido: "NL", votos: 9320, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 16, nombre: "Elkin Jwiseb Huertas Carrasquilla", partido: "NL", votos: 7887, curul: "Voto preferente", estado: "Reemplazo desde el 12 de diciembre de 2025", nota: "Asumió tras la renuncia de Juan Javier Baena (4 de diciembre de 2025)." },

    // Pacto Histórico (7 electos + curul de oposición)
    { id: 17, nombre: "Heidy Lorena Sánchez Barreto", partido: "PH", votos: 0, curul: "Lista cerrada", estado: "En ejercicio", nota: null },
    { id: 18, nombre: "Ana Teresa Bernal Montañez", partido: "PH", votos: 0, curul: "Lista cerrada", estado: "En ejercicio", nota: null },
    { id: 19, nombre: "Rocío Dussán Pérez", partido: "PH", votos: 0, curul: "Lista cerrada", estado: "En ejercicio", nota: null },
    { id: 20, nombre: "Óscar Fernando Bastidas Jacanamijoy", partido: "PH", votos: 0, curul: "Lista cerrada", estado: "En ejercicio", nota: null },
    { id: 21, nombre: "José del Carmen Cuesta Novoa", partido: "PH", votos: 0, curul: "Lista cerrada", estado: "En ejercicio", nota: null },
    { id: 22, nombre: "Quena María Ribadeneira Miño", partido: "PH", votos: 0, curul: "Lista cerrada", estado: "En ejercicio", nota: null },
    { id: 23, nombre: "Donka Atanassova Iakimova", partido: "PH", votos: 0, curul: "Lista cerrada", estado: "En ejercicio", nota: null },
    { id: 24, nombre: "Jairo Alonso Avellaneda García", partido: "PH", votos: 0, curul: "Curul de oposición", estado: "Reemplazo desde el 13 de junio de 2025", nota: "Asumió tras la renuncia de Juan Daniel Oviedo (31 de mayo de 2025). La curul se asignó al Pacto Histórico por cifra repartidora." },

    // Centro Democrático (7)
    { id: 25, nombre: "Sandra Consuelo Forero Ramírez", partido: "CD", votos: 32719, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 26, nombre: "Diana Marcela Diago Guaqueta", partido: "CD", votos: 28458, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 27, nombre: "Óscar Jaime Ramírez Vahos", partido: "CD", votos: 25339, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 28, nombre: "Julián Uscátegui Pastrana", partido: "CD", votos: 18504, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 29, nombre: "Humberto Rafael Amín Martelo", partido: "CD", votos: 16518, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 30, nombre: "Andrés Giovanni Barrios Bernal", partido: "CD", votos: 13416, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 31, nombre: "Andrea Carolina Hernández Ucrós", partido: "CD", votos: 12081, curul: "Voto preferente", estado: "Reemplazo desde el 12 de diciembre de 2025", nota: "Asumió tras la renuncia de Daniel Felipe Briceño (4 de diciembre de 2025)." },

    // Partido Liberal Colombiano (6)
    { id: 32, nombre: "Samir José Abisambra Vesga", partido: "PLC", votos: 52581, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 33, nombre: "Germán Augusto García Maya", partido: "PLC", votos: 30054, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 34, nombre: "Darío Fernando Cepeda Peña", partido: "PLC", votos: 21153, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 35, nombre: "María Victoria Vargas Silva", partido: "PLC", votos: 21024, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 36, nombre: "Armando de los Milagros Gutiérrez González", partido: "PLC", votos: 20972, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 37, nombre: "Álvaro Acevedo Leguizamón", partido: "PLC", votos: 19808, curul: "Voto preferente", estado: "Reemplazo desde el 16 de septiembre de 2026", nota: "Asumió tras la renuncia de Clara Lucía Sandoval Moreno, efectiva el 16 de septiembre de 2026 (Resolución 002 de 2026 del Concejo, 21 de septiembre de 2026)." },

    // Cambio Radical – MIRA (4)
    { id: 38, nombre: "Rolando Alberto González García", partido: "CR", votos: 29856, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 39, nombre: "Fabián Andrés Puentes Sierra", partido: "CR", votos: 28369, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 40, nombre: "Samir Bedoya Piraquive", partido: "CR", votos: 26887, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 41, nombre: "Rubén Darío Torrado Pacheco", partido: "CR", votos: 23598, curul: "Voto preferente", estado: "En ejercicio", nota: null },

    // Movimiento Lara (2)
    { id: 42, nombre: "Edison Julián Forero Castelblanco", partido: "LARA", votos: 69230, curul: "Voto preferente", estado: "En ejercicio", nota: null },
    { id: 43, nombre: "Ángelo Schiavenato Rivadeneira", partido: "LARA", votos: 11000, curul: "Voto preferente", estado: "En ejercicio", nota: null },

    // Partido Conservador – Colombia Justa Libres (1)
    { id: 44, nombre: "Nelson Enrique Cubides Salazar", partido: "PCC", votos: 14864, curul: "Voto preferente", estado: "Reemplazo desde el 24 de octubre de 2026", nota: "Asumió tras la renuncia de Marco Fidel Acosta Rico, efectiva el 24 de octubre de 2026 (Resolución 004 de 2026 del Concejo, 27 de octubre de 2026)." },

    // Bogotá Más Fuerte (1)
    { id: 45, nombre: "Emel Rojas Castillo", partido: "BMF", votos: 11825, curul: "Voto preferente", estado: "En ejercicio", nota: null }
  ],

  calendario: [
    { fecha: "2026-10-31", titulo: "Inicio del calendario electoral", tipo: "inscripcion", descripcion: "Se abre la inscripción para actualizar el puesto de votación y el registro de comités inscriptores de GSC, movimientos sociales y comités promotores del voto en blanco. También comienza la recolección de firmas." },
    { fecha: "2027-06-30", titulo: "Cierre del registro de comités e inicio de inscripción de candidaturas", tipo: "inscripcion", descripcion: "Vence el registro de comités inscriptores y se abre la inscripción de candidatos y listas para las elecciones territoriales." },
    { fecha: "2027-07-31", titulo: "Cierre de inscripción y entrega de firmas", tipo: "inscripcion", descripcion: "Último día para inscribir candidaturas y entregar las firmas de apoyo de GSC, movimientos sociales y comités del voto en blanco." },
    { fecha: "2027-08-31", titulo: "Cierre de actualización del puesto de votación", tipo: "oficial", descripcion: "Último día para inscribirse y cambiar el puesto de votación por cambio de residencia." },
    { fecha: "2027-09-20", titulo: "Certificación de firmas válidas", tipo: "oficial", descripcion: "La Registraduría certifica el cumplimiento del número mínimo de firmas válidas." },
    { fecha: "2027-09-30", titulo: "Censo electoral definitivo", tipo: "oficial", descripcion: "A partir de esta fecha se conforma el censo electoral definitivo y se reflejan los cambios de puesto de votación." },
    { fecha: "2027-10-16", titulo: "Sorteo y publicación de jurados de votación", tipo: "oficial", descripcion: "Plazo máximo para sortear y publicar las listas de jurados de votación." },
    { fecha: "2027-10-31", titulo: "Día de elecciones", tipo: "eleccion", descripcion: "Elecciones de autoridades locales: gobernadores, alcaldes, diputados, concejales y ediles." }
  ],

  // Festivos nacionales de Colombia para 2026 y 2027.
  // Incluye los días trasladados por la Ley Emiliani y el festivo de la
  // Virgen de Chiquinquirá. Fuente: calendario nacional de festivos.
  festivos: [
    { fecha: "2026-01-01", nombre: "Año Nuevo" },
    { fecha: "2026-01-12", nombre: "Reyes Magos" },
    { fecha: "2026-03-23", nombre: "Día de San José" },
    { fecha: "2026-04-02", nombre: "Jueves Santo" },
    { fecha: "2026-04-03", nombre: "Viernes Santo" },
    { fecha: "2026-05-01", nombre: "Día del Trabajo" },
    { fecha: "2026-05-18", nombre: "Ascensión de Jesús" },
    { fecha: "2026-06-08", nombre: "Corpus Christi" },
    { fecha: "2026-06-15", nombre: "Sagrado Corazón de Jesús" },
    { fecha: "2026-06-29", nombre: "San Pedro y San Pablo" },
    { fecha: "2026-07-13", nombre: "Virgen de Chiquinquirá" },
    { fecha: "2026-07-20", nombre: "Día de la Independencia" },
    { fecha: "2026-08-07", nombre: "Batalla de Boyacá" },
    { fecha: "2026-08-17", nombre: "Asunción de la Virgen" },
    { fecha: "2026-10-12", nombre: "Día de la Raza" },
    { fecha: "2026-11-02", nombre: "Todos los Santos" },
    { fecha: "2026-11-16", nombre: "Independencia de Cartagena" },
    { fecha: "2026-12-08", nombre: "Inmaculada Concepción" },
    { fecha: "2026-12-25", nombre: "Navidad" },
    { fecha: "2027-01-01", nombre: "Año Nuevo" },
    { fecha: "2027-01-11", nombre: "Reyes Magos" },
    { fecha: "2027-03-22", nombre: "Día de San José" },
    { fecha: "2027-03-25", nombre: "Jueves Santo" },
    { fecha: "2027-03-26", nombre: "Viernes Santo" },
    { fecha: "2027-05-01", nombre: "Día del Trabajo" },
    { fecha: "2027-05-10", nombre: "Ascensión de Jesús" },
    { fecha: "2027-05-31", nombre: "Corpus Christi" },
    { fecha: "2027-06-07", nombre: "Sagrado Corazón de Jesús" },
    { fecha: "2027-07-05", nombre: "San Pedro y San Pablo" },
    { fecha: "2027-07-12", nombre: "Virgen de Chiquinquirá" },
    { fecha: "2027-07-20", nombre: "Día de la Independencia" },
    { fecha: "2027-08-07", nombre: "Batalla de Boyacá" },
    { fecha: "2027-08-16", nombre: "Asunción de la Virgen" },
    { fecha: "2027-10-18", nombre: "Día de la Raza" },
    { fecha: "2027-11-01", nombre: "Todos los Santos" },
    { fecha: "2027-11-15", nombre: "Independencia de Cartagena" },
    { fecha: "2027-12-08", nombre: "Inmaculada Concepción" },
    { fecha: "2027-12-25", nombre: "Navidad" }
  ],

  // Configuración del espacio de construcción de agenda programática
  construccionAgenda: {
    ejes: [
      "Movilidad y espacio público",
      "Seguridad y convivencia",
      "Hábitat, vivienda y ambiente",
      "Educación",
      "Salud",
      "Cultura, deporte y recreación",
      "Desarrollo económico y empleo",
      "Mujeres y equidad de género",
      "Juventud",
      "Cuidado y bienestar social",
      "Transparencia y participación",
      "Hacienda y gestión pública"
    ],
    estados: ["Idea", "En discusión", "Priorizada", "Aprobada", "Descartada"],
    prioridades: ["Alta", "Media", "Baja"],
    origenes: ["Ciudadanía", "Equipo de campaña", "Aspirante", "Mesa técnica", "Concejo / control político"],
    aviso: "Este espacio organiza propuestas de campaña. No reemplaza los canales oficiales de participación ni compromete votos en el Concejo. Los datos se guardan únicamente en este navegador."
  },

  // Actividad por localidad por mes (ejercicio mes a mes)
  // meses: enero a diciembre (índice 0-11). Año 2027 para campaña.
  actividadMensual: {
    // localidadId -> array de 12 valores (eventos/visitas por mes)
    "usaquen": [2,3,4,3,2,3,4,5,3,2,4,5],
    "chapinero": [1,2,2,3,2,2,3,4,2,1,3,4],
    "santa-fe": [1,1,2,2,1,2,2,3,2,1,2,3],
    "san-cristobal": [2,2,3,3,2,3,3,4,3,2,3,4],
    "usme": [3,3,4,4,3,4,4,5,4,3,4,5],
    "tunjuelito": [1,2,2,2,1,2,2,3,2,1,2,3],
    "bosa": [4,4,5,5,4,5,5,6,5,4,5,6],
    "kennedy": [5,5,6,6,5,6,6,7,6,5,6,7],
    "fontibon": [2,2,3,3,2,3,3,4,3,2,3,4],
    "engativa": [4,4,5,5,4,5,5,6,5,4,5,6],
    "suba": [5,5,6,6,5,6,6,7,6,5,6,7],
    "barrios-unidos": [1,2,2,2,1,2,2,3,2,1,2,3],
    "teusaquillo": [1,1,2,2,1,2,2,3,2,1,2,3],
    "los-martires": [1,1,1,2,1,1,2,2,1,1,2,2],
    "antonio-narino": [1,1,2,2,1,2,2,3,2,1,2,3],
    "puente-aranda": [2,2,3,3,2,3,3,4,3,2,3,4],
    "la-candelaria": [1,1,1,1,1,1,1,2,1,1,1,2],
    "rafael-uribe": [2,3,3,3,2,3,3,4,3,2,3,4],
    "ciudad-bolivar": [4,4,5,5,4,5,5,6,5,4,5,6],
    "sumapaz": [1,1,1,1,1,1,1,2,1,1,1,2]
  },

  // ============================================================
  // SEGUIMIENTO IA - Simulador local de escenarios electorales
  // ============================================================
  // No es una encuesta ni un resultado oficial. Es un modelo
  // explicable de asignación de curules por cifra repartidora
  // (D'Hondt) construido sobre la votación oficial de 2023.
  ia: {
    meta: {
      eleccion: "Concejo de Bogotá 2027",
      curulesCifra: 44,
      curulOposicion: 1,
      curulesTotales: 45,
      baseAnio: 2023,
      votosValidos2023: 2797152,
      votosTotales2023: 2973490,
      censo2023: 6010616,
      participacion2023: 49.47,
      validez2023: 94.07,
      votosListasConCurules2023: 2346526,
      otrasListas2023: 450626,
      censo2027Default: 6250000,
      participacionDefault: 49.5,
      validezDefault: 94.1,
      nota: "Los escenarios son ejercicios de simulación. No son encuestas, no predicen el resultado oficial y no reemplazan la información de la Registraduría Nacional del Estado Civil."
    },

    // Listas modeladas. votos2023 corresponde a la elección de Concejo de 2023.
    // "otras" es un pool residual que no participa en la asignación de curules.
    parties: [
      { id: "av", sigla: "AV", nombre: "Alianza Verde", color: "#16a34a", votos2023: 419884, curules2023: 8, tipo: "historico", nota: "Mayor bancada en 2023." },
      { id: "nl", sigla: "NL", nombre: "Nuevo Liberalismo – En Marcha", color: "#06b6d4", votos2023: 401187, curules2023: 8, tipo: "historico", nota: "Segunda bancada en 2023; 8 concejales en ejercicio." },
      { id: "ph", sigla: "PH", nombre: "Pacto Histórico", color: "#dc2626", votos2023: 376733, curules2023: 8, tipo: "historico", nota: "7 curules por cifra repartidora + 1 curul de oposición." },
      { id: "cd", sigla: "CD", nombre: "Centro Democrático", color: "#1e3a8a", votos2023: 358140, curules2023: 7, tipo: "historico", nota: "Bancada de derecha con estructura consolidada." },
      { id: "plc", sigla: "PLC", nombre: "Partido Liberal Colombiano", color: "#e11d48", votos2023: 296637, curules2023: 6, tipo: "historico", nota: "6 curules; maquinaria y presencia territorial." },
      { id: "cr", sigla: "CR", nombre: "Cambio Radical – MIRA", color: "#0ea5e9", votos2023: 217085, curules2023: 4, tipo: "historico", nota: "Coalición con MIRA." },
      { id: "lara", sigla: "LARA", nombre: "Movimiento Lara (Bogotá + Lara)", color: "#f59e0b", votos2023: 138445, curules2023: 2, tipo: "historico", nota: "Movimiento distrital con voto personal." },
      { id: "pcc", sigla: "PCC", nombre: "Partido Conservador – Colombia Justa Libres", color: "#1d4ed8", votos2023: 85834, curules2023: 1, tipo: "historico", nota: "Coalición de centro-derecha." },
      { id: "bmf", sigla: "BMF", nombre: "Bogotá Más Fuerte (SN – Fuerza Ciudadana)", color: "#7c3aed", votos2023: 52581, curules2023: 1, tipo: "historico", nota: "Coalición de 2023; no se proyecta como lista propia en 2027." },
      { id: "def", sigla: "DEF", nombre: "Defensores de la Patria", color: "#ea580c", votos2023: 0, curules2023: 0, tipo: "nuevo", nota: "Partido legalizado por el CNE el 3 de agosto de 2026; sin votación propia de Concejo en 2023." },
      { id: "sn", sigla: "SN", nombre: "Salvación Nacional", color: "#a855f7", votos2023: 0, curules2023: 0, tipo: "nuevo", nota: "En 2023 compitió dentro de Bogotá Más Fuerte; en 2027 se modela como lista propia." },
      { id: "otras", sigla: "OTR", nombre: "Otras listas", color: "#64748b", votos2023: 450626, curules2023: 0, tipo: "residual", excluir: true, nota: "Pool residual de listas pequeñas. En 2023 no obtuvo curules por su fragmentación; no se incluye en la asignación." }
    ],

    // Escenarios precargados. Los porcentajes son sobre votos válidos y suman 100.
    // "base" usa la votación real de 2023; los demás son escenarios ilustrativos.
    presets: [
      {
        id: "base",
        nombre: "Base 2023",
        descripcion: "Votación oficial de 2023. Reproduce la composición de 44 curules por cifra repartidora más la curul de oposición del Pacto Histórico.",
        usaBase2023: true,
        fusion: false,
        opposition: "ph",
        censo: 6010616,
        participacion: 49.47,
        validez: 94.07,
        shares: null
      },
      {
        id: "proyeccion",
        nombre: "Proyección 2027 (central)",
        descripcion: "Escenario central: NL lidera, la derecha compite dividida y el voto de opinión se dispersa entre AV, PLC y CR.",
        fusion: false,
        opposition: "none",
        censo: 6250000,
        participacion: 49.5,
        validez: 94.1,
        shares: { av: 14.0, nl: 17.5, ph: 12.5, cd: 11.0, plc: 9.5, cr: 7.0, lara: 4.5, pcc: 2.5, bmf: 0, def: 7.5, sn: 3.5, otras: 10.5 }
      },
      {
        id: "unida",
        nombre: "Derecha unida",
        descripcion: "Se aprueba la fusión DEF + SN y la derecha concentra el voto opositor. La lista fusionada disputa la primera bancada.",
        fusion: true,
        opposition: "none",
        censo: 6250000,
        participacion: 49.5,
        validez: 94.1,
        shares: { av: 12.0, nl: 14.0, ph: 11.5, cd: 9.0, plc: 8.5, cr: 6.0, lara: 4.0, pcc: 2.5, bmf: 0, def: 18.0, sn: 3.0, otras: 11.5 }
      },
      {
        id: "fragmentada",
        nombre: "Derecha fragmentada",
        descripcion: "DEF y SN compiten por separado y el Centro Democrático retiene parte del voto de derecha. Mayor dispersión y más competencia por la última curul.",
        fusion: false,
        opposition: "none",
        censo: 6250000,
        participacion: 49.5,
        validez: 94.1,
        shares: { av: 13.0, nl: 16.0, ph: 12.0, cd: 12.5, plc: 9.0, cr: 7.0, lara: 4.5, pcc: 2.5, bmf: 0, def: 8.0, sn: 4.5, otras: 11.0 }
      },
      {
        id: "nl_fuerte",
        nombre: "NL fuerte",
        descripcion: "Nuevo Liberalismo capitaliza su perfil independiente y su resultado de 2026. Crece a costa del centro y de la izquierda moderada.",
        fusion: false,
        opposition: "none",
        censo: 6250000,
        participacion: 49.5,
        validez: 94.1,
        shares: { av: 12.5, nl: 21.5, ph: 11.5, cd: 10.0, plc: 9.0, cr: 7.0, lara: 4.5, pcc: 2.5, bmf: 0, def: 7.5, sn: 3.5, otras: 10.5 }
      }
    ],

    fusion: {
      titulo: "Fusión Defensores de la Patria + Salvación Nacional",
      estado: "Pendiente de aprobación del CNE",
      resumen: "En octubre y noviembre de 2026 ambos partidos solicitaron una fusión por absorción. Salvación Nacional absorbería a Defensores de la Patria y la colectividad adoptaría el nombre de Partido Político Defensores de la Patria. La junta estaría integrada por Enrique Gómez, Camilo Noguera y Carlos Augusto Suárez. El proceso está en manos del CNE.",
      efecto: "En el simulador, el interruptor de fusión suma las votaciones de DEF y SN en una sola lista para la asignación de curules. Si la fusión no se aprueba, cada partido compite por separado."
    },

    analysis: {
      nl: {
        id: "nl",
        nombre: "Nuevo Liberalismo",
        sigla: "NL",
        color: "#06b6d4",
        resumen: "Segunda bancada del Concejo en 2023 y una de las estructuras de centro con mayor capacidad de competir en Bogotá. Su resultado de 2027 depende de cuánto retenga el voto de opinión y de cómo se ubique frente al gobierno nacional.",
        datos: [
          "2023: 401.187 votos (14,3% de los válidos) y 8 curules.",
          "2026: concurrió al Senado en la coalición Ahora Colombia (MIRA, NL y Dignidad y Compromiso), que obtuvo 5 curules.",
          "Elkin Huertas asumió el 12 de diciembre de 2025 en reemplazo de Juan Javier Baena.",
          "El 7 de septiembre de 2026 el partido se declaró independiente del gobierno nacional."
        ],
        fortalezas: [
          "Estructura consolidada: 8 curules y presencia territorial en las 20 localidades.",
          "Perfil de centro que le permite captar voto de opinión y de clases medias urbanas.",
          "Visibilidad nacional tras su participación en Ahora Colombia y su distancia del gobierno."
        ],
        riesgos: [
          "Competencia directa por el voto de centro con Alianza Verde, Liberal y Cambio Radical.",
          "El desgaste de las coaliciones nacionales puede diluir su identidad programática.",
          "La fusión de la derecha puede polarizar la elección y reducir el espacio del centro."
        ],
        lectura: "En los escenarios cargados, NL se mueve entre 7 y 11 curules. El escenario central le asigna 9: gana una curul frente a 2023, pero no alcanza a definir por sí solo la mayoría del Concejo."
      },
      def: {
        id: "def",
        nombre: "Defensores de la Patria",
        sigla: "DEF",
        color: "#ea580c",
        resumen: "Partido nuevo, sin votación propia en el Concejo, pero con el respaldo presidencial más alto de la última elección. Su techo en Bogotá es incierto: depende de si logra convertir el voto presidencial en voto distrital y de la fusión con Salvación Nacional.",
        datos: [
          "Fundado el 16 de julio de 2025; personería jurídica otorgada por el CNE el 3 de agosto de 2026 (Resolución 3564 de 2026).",
          "Es el partido del presidente Abelardo de la Espriella desde el 7 de agosto de 2026; su director es Camilo Noguera Abello.",
          "No tiene votación propia de Concejo en 2023: en 2027 sería su primera elección distrital.",
          "La candidatura presidencial de Abelardo de la Espriella obtuvo cerca de 10,3 millones de votos en primera vuelta (43,7%) y 13 millones en la segunda (49,66%) a nivel nacional."
        ],
        fortalezas: [
          "Respaldo presidencial y alta visibilidad nacional.",
          "Capacidad de atraer voto de derecha y voto antipolítico.",
          "La fusión con Salvación Nacional, si se aprueba, le aporta estructura y votos en Bogotá."
        ],
        riesgos: [
          "No tiene candidatos ni estructura distrital probada.",
          "El voto presidencial no se transfiere automáticamente al Concejo.",
          "La fusión está pendiente de aprobación del CNE y puede judicializarse."
        ],
        lectura: "Sin fusión, los escenarios le dan entre 4 y 9 curules; con fusión, la lista combinada puede llegar a 11. El dato clave no es su techo nacional, sino cuántos votos logra territorializar en Bogotá."
      },
      sn: {
        id: "sn",
        nombre: "Salvación Nacional",
        sigla: "SN",
        color: "#a855f7",
        resumen: "Partido con estructura senatorial y un voto conservador concentrado en el norte de Bogotá. Su fuerza es intensiva, no extensiva: pesa en Usaquén, Chapinero, Teusaquillo, Barrios Unidos y Suba, pero tiene poca base en el sur.",
        datos: [
          "Liderado por el senador Enrique Gómez Martínez; en 2026 eligió 4 senadores.",
          "Gómez obtuvo 141.516 votos al Senado; 42.558 en Bogotá (30,1% de su votación), con mayor peso en Usaquén (2,08%), Chapinero (1,91%), Teusaquillo (1,50%), Barrios Unidos (1,41%) y Suba (1,37%).",
          "En 2023 compitió en el Concejo dentro de la coalición Bogotá Más Fuerte (SN – Fuerza Ciudadana): 52.581 votos y 1 curul (Emel Rojas).",
          "Desde octubre de 2026 negoció con Defensores de la Patria una fusión por absorción, pendiente de aprobación del CNE."
        ],
        fortalezas: [
          "4 senadores y una estructura nacional en funcionamiento.",
          "Voto concentrado y leal en el norte de Bogotá.",
          "La fusión con Defensores puede convertirlo en la principal lista de derecha."
        ],
        riesgos: [
          "Bajo piso electoral propio en el Concejo: en 2023 solo compitió dentro de Bogotá Más Fuerte.",
          "Su fortaleza territorial es limitada en las localidades más populosas.",
          "La fusión puede diluir su marca y su identidad."
        ],
        lectura: "Por separado, los escenarios le dan entre 1 y 2 curules; si se fusiona con Defensores, su votación se suma a la lista combinada y deja de competir como SN. Su peso real se concentra en el norte de la ciudad."
      }
    },

    methodology: [
      "La base es la votación oficial de 2023 de las 9 listas que obtuvieron curules, más Otras listas como pool residual.",
      "Los porcentajes se expresan sobre votos válidos y se normalizan a 100% para el cálculo.",
      "Las curules se asignan por cifra repartidora (método D'Hondt) sobre 44 curules; la curul de oposición se suma aparte si se asigna.",
      "No se aplica umbral del 3%: en el Concejo de Bogotá no existe ese umbral y en 2023 Bogotá Más Fuerte obtuvo una curul con 1,88%.",
      "Otras listas no participa en la asignación porque en 2023 representó un conjunto fragmentado de listas sin curul.",
      "Los escenarios son ejercicios de simulación, no encuestas ni proyecciones oficiales."
    ],

    assistantTopics: [
      "¿Cuál es el cuociente electoral?",
      "¿Cómo quedan las curules?",
      "Analiza Nuevo Liberalismo",
      "Analiza Defensores de la Patria",
      "Analiza Salvación Nacional",
      "¿Cómo afecta la fusión?",
      "¿Qué pasa con la curul de oposición?",
      "¿Se aplica umbral del 3%?",
      "¿Cómo afecta la participación?"
    ],

    sources: [
      { titulo: "Registraduría Nacional del Estado Civil", url: "https://www.registraduria.gov.co/", uso: "Votación oficial de 2023 y censo electoral." },
      { titulo: "Concejo de Bogotá", url: "https://concejodebogota.gov.co/", uso: "Composición, reemplazos y Resoluciones 002 y 004 de 2026." },
      { titulo: "El Espectador (1 nov 2026)", url: "https://www.elespectador.com/politica/esta-es-la-ruta-de-salvacion-nacional-y-defensores-para-entrar-de-lleno-en-elecciones-2027", uso: "Ruta de fusión SN – Defensores para 2027." },
      { titulo: "Cambio (nov 2026)", url: "https://cambiocolombia.com/poder/articulo/2026/11/salvacion-nacional-y-defensores-de-la-patria-buscan-fusionarse-para-las-elecciones-regionales-de-2027", uso: "Detalles de la fusión por absorción." },
      { titulo: "Portafolio (ago 2026)", url: "https://www.portafolio.co/economia/gobierno/defensores-de-la-patria-recibe-la-personeria-juridica-del-cne-y-sera-partido-politico-499601", uso: "Personería jurídica de Defensores de la Patria." },
      { titulo: "Gobierno de Bogotá – Recomposición política 2026", url: "http://www.gobiernobogota.gov.co/sites/default/files/2026-10/DINVOAPO-0306-RECOMPOSICION_POLITICA_2026.pdf", uso: "Contexto de recomposición política distrital." },
      { titulo: "Partido Nuevo Liberalismo", url: "https://nuevoliberalismo.org/", uso: "Información del partido y elecciones 2026." }
    ]
  }
};
