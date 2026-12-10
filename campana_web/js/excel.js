// Generador de libros .xlsx para la campaña, sin dependencias externas.
// Construye un paquete Open XML (ZIP sin compresión) con dos hojas:
//   - Simpatizantes: tabla con filtros, formato condicional y logo.
//   - Resumen: indicadores, estado del censo y distribución territorial.
// Expone window.CAMPANA_XLSX.build(opciones) -> Promise<Blob>.
(function(){
  'use strict';

  const EMU = 9525;
  const PURPLE = '5B2A86';
  const GREEN = '1F8A4C';
  const RED = 'B03A2E';
  const DARK = '3D3746';
  const MUTED = '6B6577';
  const LINE = 'D9D2E4';

  // ---------------------------------------------------------------- ZIP
  const CRC_TABLE = (function(){
    const t = new Uint32Array(256);
    for(let n = 0; n < 256; n++){
      let c = n;
      for(let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes){
    let c = 0xFFFFFFFF;
    for(let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function concat(list){
    let total = 0;
    for(const a of list) total += a.length;
    const out = new Uint8Array(total);
    let p = 0;
    for(const a of list){ out.set(a, p); p += a.length; }
    return out;
  }
  function dosTime(d){
    return ((d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)) & 0xFFFF;
  }
  function dosDate(d){
    return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  }
  function zip(files){
    const enc = new TextEncoder();
    const now = new Date();
    const time = dosTime(now);
    const date = dosDate(now);
    const parts = [];
    const central = [];
    let offset = 0;

    for(const f of files){
      const name = enc.encode(f.name);
      const data = f.data;
      const crc = crc32(data);

      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // nombres en UTF-8
      lv.setUint16(8, 0, true);      // método: sin compresión
      lv.setUint16(10, time, true);
      lv.setUint16(12, date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      local.set(name, 30);
      parts.push(local, data);

      const cen = new Uint8Array(46 + name.length);
      const cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, time, true);
      cv.setUint16(14, date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cen.set(name, 46);
      central.push(cen);
      offset += local.length + data.length;
    }

    const centralSize = central.reduce((a, b) => a + b.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    return concat(parts.concat(central, [end]));
  }

  // ---------------------------------------------------------------- XML
  function xmlEsc(v){
    return String(v == null ? '' : v)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }
  function colName(index){
    let n = index + 1;
    let s = '';
    while(n > 0){
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }
  function utf8(s){ return new TextEncoder().encode(s); }
  function excelSerial(date){
    return (Date.UTC(
      date.getFullYear(), date.getMonth(), date.getDate(),
      date.getHours(), date.getMinutes(), date.getSeconds()
    ) / 86400000) + 25569;
  }
  function parseDate(value){
    if(value == null || value === '') return null;
    if(value instanceof Date) return isNaN(value.getTime()) ? null : value;
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }
  function fmtLargo(date){
    const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
    return `${date.getDate()} de ${meses[date.getMonth()]} de ${date.getFullYear()}, ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
  }
  function fmtNum(n){
    return Number(n || 0).toLocaleString('es-CO');
  }
  function pct(part, whole){
    return whole > 0 ? part / whole : 0;
  }

  // ---------------------------------------------------------------- estilos
  const F = (size, color, bold, italic) => ({ size, color, bold: !!bold, italic: !!italic });
  const fonts = [
    F(10, DARK),          // 0 base
    F(10, 'FFFFFF', true),// 1 encabezado
    F(18, PURPLE, true),  // 2 título
    F(11, DARK, true),    // 3 subtítulo
    F(9, MUTED),          // 4 metadato
    F(9, 'FFFFFF', true), // 5 sección
    F(22, PURPLE, true),  // 6 KPI
    F(10, DARK, true),    // 7 total
    F(9, MUTED, false, true), // 8 nota
    F(9, GREEN, true),    // 9 verde pequeño
    F(9, PURPLE, true),   // 10 morado pequeño
    F(9, MUTED, true),    // 11 etiqueta KPI
    F(22, GREEN, true),   // 12 KPI verde
    F(22, RED, true),     // 13 KPI rojo
    F(16, GREEN, true),   // 14 KPI verde pequeño
    F(16, RED, true),     // 15 KPI rojo pequeño
    F(16, MUTED, true),   // 16 KPI gris
  ];
  const fills = [
    null,
    'gray125',
    PURPLE,
    'F3EEF9',
    GREEN,
    'FBF9FD',
    'E9E1F3',
    'E8F4EC',
    'FBEDEC',
    'F4F1F8',
  ];
  const numFmts = [
    'dd/mm/yyyy',        // 164
    'dd/mm/yyyy hh:mm',  // 165
    '0.0%',              // 166
    '#,##0',             // 167
  ];
  const ALIGN = (horizontal, vertical, wrap) => ({ horizontal, vertical, wrap: !!wrap });

  // nombre: [fontId, fillId, borderId, numFmtId, alignment]
  const xfDefs = [
    ['default',       0, 0, 0, 0, ALIGN('left', 'center', false)],
    ['header',        1, 2, 2, 0, ALIGN('center', 'center', true)],
    ['text',          0, 0, 0, 0, ALIGN('left', 'center', true)],
    ['textCenter',    0, 0, 0, 0, ALIGN('center', 'center', true)],
    ['band',          0, 5, 0, 0, ALIGN('left', 'center', true)],
    ['bandCenter',    0, 5, 0, 0, ALIGN('center', 'center', true)],
    ['title',         2, 0, 0, 0, ALIGN('left', 'center', false)],
    ['subtitle',      3, 0, 0, 0, ALIGN('left', 'center', false)],
    ['meta',          4, 0, 0, 0, ALIGN('left', 'center', false)],
    ['section',       5, 4, 0, 0, ALIGN('left', 'center', false)],
    ['kpiLabel',     11, 3, 2, 0, ALIGN('center', 'center', true)],
    ['kpiValue',      6, 3, 2, 167, ALIGN('center', 'center', false)],
    ['kpiPercent',    6, 3, 2, 166, ALIGN('center', 'center', false)],
    ['kpiGreen',     12, 7, 2, 0, ALIGN('center', 'center', false)],
    ['kpiRed',       13, 8, 2, 0, ALIGN('center', 'center', false)],
    ['kpiGray',      16, 9, 2, 0, ALIGN('center', 'center', false)],
    ['tableCell',     0, 0, 2, 0, ALIGN('left', 'center', true)],
    ['tableCenter',   0, 0, 2, 0, ALIGN('center', 'center', true)],
    ['tableBand',     0, 5, 2, 0, ALIGN('left', 'center', true)],
    ['tableCenterBand', 0, 5, 2, 0, ALIGN('center', 'center', true)],
    ['totalLabel',    7, 6, 2, 0, ALIGN('left', 'center', false)],
    ['totalValue',    7, 6, 2, 167, ALIGN('center', 'center', false)],
    ['totalPercent',  7, 6, 2, 166, ALIGN('center', 'center', false)],
    ['date',          0, 0, 2, 164, ALIGN('center', 'center', false)],
    ['dateBand',      0, 5, 2, 164, ALIGN('center', 'center', false)],
    ['dateTime',      0, 0, 2, 165, ALIGN('center', 'center', false)],
    ['dateTimeBand',  0, 5, 2, 165, ALIGN('center', 'center', false)],
    ['percent',       0, 0, 2, 166, ALIGN('center', 'center', false)],
    ['percentBand',   0, 5, 2, 166, ALIGN('center', 'center', false)],
    ['number',        0, 0, 2, 167, ALIGN('center', 'center', false)],
    ['numberBand',    0, 5, 2, 167, ALIGN('center', 'center', false)],
    ['note',          8, 0, 0, 0, ALIGN('left', 'center', false)],
    ['noteWrap',      8, 0, 0, 0, ALIGN('left', 'top', true)],
    ['noteCenter',    8, 0, 0, 0, ALIGN('center', 'center', false)],
  ];
  const STY = {};
  xfDefs.forEach((d, i) => { STY[d[0]] = i; });

  function stylesXml(){
    const fontsXml = fonts.map(f => {
      let s = '<font>';
      if(f.bold) s += '<b/>';
      if(f.italic) s += '<i/>';
      s += `<sz val="${f.size}"/><color rgb="FF${f.color}"/><name val="Calibri"/><family val="2"/>`;
      return s + '</font>';
    }).join('');

    const fillsXml = fills.map(f => {
      if(f === null) return '<fill><patternFill patternType="none"/></fill>';
      if(f === 'gray125') return '<fill><patternFill patternType="gray125"/></fill>';
      return `<fill><patternFill patternType="solid"><fgColor rgb="FF${f}"/><bgColor indexed="64"/></patternFill></fill>`;
    }).join('');

    const border = inner => `<border><left${inner}><color rgb="FF${LINE}"/></left>`
      + `<right${inner}><color rgb="FF${LINE}"/></right>`
      + `<top${inner}><color rgb="FF${LINE}"/></top>`
      + `<bottom${inner}><color rgb="FF${LINE}"/></bottom><diagonal/></border>`;
    const bordersXml = [
      '<border><left/><right/><top/><bottom/><diagonal/></border>',
      border(''),
      border(' style="thin"'),
      '<border><left/><right/><top/><bottom style="medium"><color rgb="FF5B2A86"/></bottom><diagonal/></border>',
    ].join('');

    const xfsXml = xfDefs.map(d => {
      const [, fontId, fillId, borderId, numFmtId, al] = d;
      let attrs = ` numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"`;
      if(fontId) attrs += ' applyFont="1"';
      if(fillId) attrs += ' applyFill="1"';
      if(borderId) attrs += ' applyBorder="1"';
      if(numFmtId) attrs += ' applyNumberFormat="1"';
      let alXml = '';
      if(al){
        attrs += ' applyAlignment="1"';
        alXml = `<alignment horizontal="${al.horizontal}" vertical="${al.vertical}"${al.wrap ? ' wrapText="1"' : ''}/>`;
      }
      return alXml ? `<xf${attrs}>${alXml}</xf>` : `<xf${attrs}/>`;
    }).join('');

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + `<numFmts count="${numFmts.length}">${numFmts.map((code, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xmlEsc(code)}"/>`).join('')}</numFmts>`
      + `<fonts count="${fonts.length}">${fontsXml}</fonts>`
      + `<fills count="${fills.length}">${fillsXml}</fills>`
      + `<borders count="4">${bordersXml}</borders>`
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + `<cellXfs count="${xfDefs.length}">${xfsXml}</cellXfs>`
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '<dxfs count="3">'
      + '<dxf><font><b/><color rgb="FF1F8A4C"/></font></dxf>'
      + '<dxf><font><b/><color rgb="FFB03A2E"/></font></dxf>'
      + '<dxf><font><color rgb="FFA8A2B2"/></font></dxf>'
      + '</dxfs>'
      + '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>'
      + '</styleSheet>';
  }

  // ---------------------------------------------------------------- hojas
  function newSheet(name){
    return {
      name,
      rows: [],
      widths: [],
      merges: [],
      maxCol: 0,
      freeze: 0,
      filter: null,
      cond: [],
      drawing: null,
      printTitles: null,
      landscape: true,
      fitWidth: 1,
      fitHeight: 0,
    };
  }
  function rowOf(sh, r){
    while(sh.rows.length < r) sh.rows.push({ h: null, cells: {} });
    return sh.rows[r - 1];
  }
  function put(sh, r, c, value, style){
    rowOf(sh, r).cells[c] = { v: value, s: style };
    if(c > sh.maxCol) sh.maxCol = c;
  }
  function height(sh, r, h){
    rowOf(sh, r).h = h;
  }
  function merge(sh, ref){
    sh.merges.push(ref);
  }
  function block(sh, r1, c1, r2, c2, value, style){
    for(let r = r1; r <= r2; r++){
      for(let c = c1; c <= c2; c++) put(sh, r, c, (r === r1 && c === c1) ? value : null, style);
    }
    merge(sh, colName(c1) + r1 + ':' + colName(c2) + r2);
  }
  function cellXml(ref, cell){
    const s = cell.s != null ? ` s="${cell.s}"` : '';
    let v = cell.v;
    if(v == null || v === '') return `<c r="${ref}"${s}/>`;
    if(v instanceof Date) v = excelSerial(v);
    if(typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${s} t="n"><v>${v}</v></c>`;
    if(typeof v === 'boolean') return `<c r="${ref}"${s} t="b"><v>${v ? 1 : 0}</v></c>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  }
  function sheetXml(sh, tabSelected){
    const maxRow = Math.max(sh.rows.length, 1);
    const maxCol = Math.max(sh.maxCol + 1, 1);
    const dim = `A1:${colName(maxCol - 1)}${maxRow}`;

    const rowsXml = sh.rows.map((row, i) => {
      if(!row) return '';
      const r = i + 1;
      const hasCells = Object.keys(row.cells).length > 0;
      const attrs = ` r="${r}"${row.h ? ` ht="${row.h}" customHeight="1"` : ''}`;
      if(!hasCells) return `<row${attrs}/>`;
      const cells = Object.keys(row.cells)
        .map(Number).sort((a, b) => a - b)
        .map(c => cellXml(colName(c) + r, row.cells[c]))
        .join('');
      return `<row${attrs}>${cells}</row>`;
    }).join('');

    const colsXml = sh.widths.length
      ? '<cols>' + sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>'
      : '';

    const freezeXml = sh.freeze
      ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/>`
        + `<selection pane="bottomLeft" activeCell="A${sh.freeze + 1}" sqref="A${sh.freeze + 1}"/>`
      : '<selection activeCell="A1" sqref="A1"/>';

    const filterXml = sh.filter ? `<autoFilter ref="${sh.filter}"/>` : '';
    const mergesXml = sh.merges.length
      ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';

    let priority = 1;
    const condXml = sh.cond.map(group => {
      const rules = group.rules.map(rule => {
        if(rule.type === 'dataBar'){
          return `<cfRule type="dataBar" priority="${priority++}"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="FF8B5FBF"/></dataBar></cfRule>`;
        }
        if(rule.type === 'cellIs'){
          return `<cfRule type="cellIs" dxfId="${rule.dxf}" priority="${priority++}" operator="${rule.operator}"><formula>${xmlEsc(rule.formula)}</formula></cfRule>`;
        }
        return `<cfRule type="containsText" dxfId="${rule.dxf}" priority="${priority++}" operator="containsText" text="${xmlEsc(rule.text)}"><formula>${xmlEsc(rule.formula)}</formula></cfRule>`;
      }).join('');
      return `<conditionalFormatting sqref="${group.sqref}">${rules}</conditionalFormatting>`;
    }).join('');

    const drawingXml = sh.drawing ? '<drawing r:id="rId1"/>' : '';
    const orientation = sh.landscape ? 'landscape' : 'portrait';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
      + `<dimension ref="${dim}"/>`
      + '<sheetViews><sheetView showGridLines="0" tabSelected="' + (tabSelected ? 1 : 0) + '" workbookViewId="0">' + freezeXml + '</sheetView></sheetViews>'
      + '<sheetFormatPr defaultRowHeight="15"/>'
      + colsXml
      + `<sheetData>${rowsXml}</sheetData>`
      + filterXml
      + mergesXml
      + condXml
      + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>'
      + `<pageSetup paperSize="9" orientation="${orientation}" fitToWidth="${sh.fitWidth}" fitToHeight="${sh.fitHeight}"/>`
      + drawingXml
      + '</worksheet>';
  }

  // ---------------------------------------------------------------- dibujo del logo
  function drawingXml(widthPx, heightPx, desc){
    const cx = Math.round(widthPx * EMU);
    const cy = Math.round(heightPx * EMU);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + '<xdr:oneCellAnchor>'
      + '<xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>'
      + `<xdr:ext cx="${cx}" cy="${cy}"/>`
      + '<xdr:pic>'
      + `<xdr:nvPicPr><xdr:cNvPr id="1" name="${xmlEsc(desc)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>`
      + '<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'
      + '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>'
      + '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';
  }

  // ---------------------------------------------------------------- datos
  const CENSO_ETIQUETAS = {
    encontrado: 'Encontrado',
    novedad: 'Novedad',
    sin_registro: 'Sin registro',
    pendiente: 'Sin consultar',
    error: 'Error de consulta',
  };

  function agruparPorLocalidad(registros, localidades, meta){
    const totalCenso = localidades.reduce((a, l) => a + (Number(l.censo) || 0), 0) || 1;
    return localidades.map(l => {
      const regs = registros.filter(r => r.localidadId === l.id);
      return {
        numero: l.numero,
        nombre: l.nombre,
        registros: regs.length,
        vota: regs.filter(r => r.votaBogota === true).length,
        no: regs.filter(r => r.votaBogota === false).length,
        pendiente: regs.filter(r => r.votaBogota !== true && r.votaBogota !== false).length,
        metaLocal: meta * (Number(l.censo) || 0) / totalCenso,
      };
    }).sort((a, b) => a.numero - b.numero);
  }

  function agruparPorTipo(registros){
    const map = new Map();
    registros.forEach(r => {
      const tipo = String(r.tipo || 'Simpatizante').trim() || 'Simpatizante';
      map.set(tipo, (map.get(tipo) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([tipo, registros]) => ({ tipo, registros }))
      .sort((a, b) => b.registros - a.registros || a.tipo.localeCompare(b.tipo, 'es'));
  }

  function datosResumen(registros, localidades, meta){
    const total = registros.length;
    const vota = registros.filter(r => r.votaBogota === true).length;
    const no = registros.filter(r => r.votaBogota === false).length;
    const sinRegistro = registros.filter(r => r.estadoCenso === 'sin_registro').length;
    const pendiente = total - vota - no - sinRegistro;
    const locs = agruparPorLocalidad(registros, localidades, meta);
    const conRegistro = locs.filter(l => l.registros > 0).length;
    const sinUbicarRegs = registros.filter(r => !r.localidadId);
    const sinUbicar = sinUbicarRegs.length;
    const sinUbicarVota = sinUbicarRegs.filter(r => r.votaBogota === true).length;
    const sinUbicarNo = sinUbicarRegs.filter(r => r.votaBogota === false).length;
    return {
      total, vota, no, sinRegistro, pendiente, locs, conRegistro, sinUbicar,
      sinUbicarVota, sinUbicarNo,
      sinUbicarPendiente: sinUbicar - sinUbicarVota - sinUbicarNo,
      tipos: agruparPorTipo(registros),
      meta,
      avance: pct(total, meta),
    };
  }

  // ---------------------------------------------------------------- hoja 1
  const HEADERS = [
    '#', 'Nombre completo', 'Documento', 'Teléfono', 'Correo electrónico',
    'Localidad de voto', 'Localidad de registro', 'Barrio / dirección', 'Tipo de apoyo', 'Observaciones',
    'Departamento', 'Municipio', 'Puesto de votación', 'Dirección del puesto',
    'Mesa', 'NUIP', 'Observación del voto', 'Estado del censo',
    'Fecha de consulta', 'Fecha de registro',
  ];
  const WIDTHS = [5, 30, 14, 15, 26, 18, 18, 24, 16, 28, 14, 14, 30, 30, 8, 12, 20, 14, 17, 17];

  function altoFila(s, widths){
    const campos = [
      [s.nombre, 30], [s.email, 26], [s.localidadVoto, 18], [s.localidadRegistro, 18],
      [s.barrio, 24], [s.tipo, 16], [s.notas, 28],
      [s.puesto, 30], [s.direccionPuesto, 30], [s.observacionVoto, 20],
    ];
    let lineas = 1;
    for(const [texto, ancho] of campos){
      const t = String(texto == null ? '' : texto);
      if(!t) continue;
      const capacidad = Math.max(6, Math.round(ancho * 1.05));
      lineas = Math.max(lineas, Math.ceil(t.length / capacidad));
    }
    return Math.min(54, Math.max(18, lineas * 12 + 4));
  }

  function hojaSimpatizantes(registros, meta, generado){
    const sh = newSheet('Simpatizantes');
    sh.widths = WIDTHS;
    sh.freeze = 5;
    sh.landscape = true;
    sh.fitWidth = 2;
    sh.fitHeight = 0;
    sh.printTitles = true;

    height(sh, 1, 27);
    height(sh, 2, 18);
    height(sh, 3, 16);
    height(sh, 4, 7);
    height(sh, 5, 30);

    put(sh, 1, 2, 'REGISTRO DE SIMPATIZANTES', STY.title);
    merge(sh, 'C1:T1');
    put(sh, 2, 2, 'Violeta Mendoza Sarabia · Concejo de Bogotá 2027', STY.subtitle);
    merge(sh, 'C2:T2');
    put(sh, 3, 2, `Generado el ${fmtLargo(generado)} · ${fmtNum(registros.length)} ${registros.length === 1 ? 'registro' : 'registros'} · Campaña Ruta Violeta`, STY.meta);
    merge(sh, 'C3:T3');

    HEADERS.forEach((h, i) => put(sh, 5, i, h, STY.header));

    registros.forEach((s, i) => {
      const r = 6 + i;
      const band = i % 2 === 1;
      const left = band ? STY.tableBand : STY.tableCell;
      const center = band ? STY.tableCenterBand : STY.tableCenter;
      const cells = [
        [i + 1, center],
        [s.nombre, left],
        [s.documento, center],
        [s.telefono, center],
        [s.email, left],
        [s.localidadVoto, left],
        [s.localidadRegistro, left],
        [s.barrio, left],
        [s.tipo, left],
        [s.notas, left],
        [s.departamento, left],
        [s.municipio, left],
        [s.puesto, left],
        [s.direccionPuesto, left],
        [s.mesa, center],
        [s.nuip, center],
        [s.observacionVoto, left],
        [CENSO_ETIQUETAS[s.estadoCenso] || 'Sin consultar', center],
        [parseDate(s.fechaConsulta), band ? STY.dateTimeBand : STY.dateTime],
        [parseDate(s.fechaRegistro), band ? STY.dateBand : STY.date],
      ];
      cells.forEach(([value, style], c) => put(sh, r, c, value, style));
      height(sh, r, altoFila(s, WIDTHS));
    });

    const last = 5 + registros.length;
    sh.filter = `A5:T${last}`;
    sh.cond.push({
      sqref: `Q6:Q${last}`,
      rules: [
        { type:'containsText', dxf:1, text:'No vota', formula:`NOT(ISERROR(SEARCH("No vota",Q6)))` },
        { type:'containsText', dxf:0, text:'Vota en', formula:`NOT(ISERROR(SEARCH("Vota en",Q6)))` },
      ],
    });
    return sh;
  }

  // ---------------------------------------------------------------- hoja 2
  function hojaResumen(registros, localidades, meta, generado){
    const sh = newSheet('Resumen');
    sh.widths = [3, 26, 12, 12, 13, 13, 12, 12, 12];
    sh.landscape = false;
    sh.fitHeight = 2;
    const data = datosResumen(registros, localidades, meta);

    height(sh, 1, 26);
    height(sh, 2, 18);
    height(sh, 3, 16);
    height(sh, 4, 7);
    put(sh, 1, 2, 'RESUMEN DEL REGISTRO', STY.title);
    merge(sh, 'C1:I1');
    put(sh, 2, 2, 'Violeta Mendoza Sarabia · Concejo de Bogotá 2027', STY.subtitle);
    merge(sh, 'C2:I2');
    put(sh, 3, 2, `Generado el ${fmtLargo(generado)} · Campaña Ruta Violeta`, STY.meta);
    merge(sh, 'C3:I3');

    // Primera fila de indicadores.
    height(sh, 5, 24);
    height(sh, 6, 18);
    height(sh, 7, 18);
    block(sh, 5, 1, 5, 2, 'TOTAL REGISTRADOS', STY.kpiLabel);
    block(sh, 6, 1, 7, 2, data.total, STY.kpiValue);
    block(sh, 5, 3, 5, 4, 'META TOTAL', STY.kpiLabel);
    block(sh, 6, 3, 7, 4, data.meta, STY.kpiValue);
    block(sh, 5, 5, 5, 6, 'AVANCE DE META', STY.kpiLabel);
    block(sh, 6, 5, 7, 6, data.avance, STY.kpiPercent);
    block(sh, 5, 7, 5, 8, 'LOCALIDADES CON REGISTRO', STY.kpiLabel);
    block(sh, 6, 7, 7, 8, `${data.conRegistro} / ${localidades.length}`, STY.kpiValue);

    // Segunda fila: estado del censo.
    height(sh, 8, 7);
    height(sh, 9, 24);
    height(sh, 10, 18);
    height(sh, 11, 18);
    block(sh, 9, 1, 9, 2, 'VOTAN EN BOGOTÁ', STY.kpiLabel);
    block(sh, 10, 1, 11, 2, data.vota, STY.kpiGreen);
    block(sh, 9, 3, 9, 4, 'NO VOTAN EN BOGOTÁ', STY.kpiLabel);
    block(sh, 10, 3, 11, 4, data.no, STY.kpiRed);
    block(sh, 9, 5, 9, 6, 'SIN REGISTRO EN EL CENSO', STY.kpiLabel);
    block(sh, 10, 5, 11, 6, data.sinRegistro, STY.kpiGray);
    block(sh, 9, 7, 9, 8, 'PENDIENTES / NOVEDAD', STY.kpiLabel);
    block(sh, 10, 7, 11, 8, data.pendiente, STY.kpiGray);

    // Tabla de estado del censo.
    let r = 13;
    height(sh, 12, 8);
    height(sh, r, 20);
    put(sh, r, 1, 'ESTADO DE LA CONSULTA DEL CENSO', STY.section);
    merge(sh, `B${r}:I${r}`);
    r++;
    height(sh, r, 24);
    ['Estado', 'Registros', '% del total'].forEach((h, i) => put(sh, r, 1 + i, h, STY.header));
    merge(sh, `D${r}:I${r}`);
    r++;
    const estados = [
      ['Votan en Bogotá', data.vota],
      ['No votan en Bogotá', data.no],
      ['Sin registro en el censo', data.sinRegistro],
      ['Pendientes / novedad', data.pendiente],
    ];
    estados.forEach(([label, value], i) => {
      const band = i % 2 === 1;
      height(sh, r, 18);
      put(sh, r, 1, label, band ? STY.tableBand : STY.tableCell);
      put(sh, r, 2, value, band ? STY.numberBand : STY.number);
      put(sh, r, 3, pct(value, data.total), band ? STY.percentBand : STY.percent);
      r++;
    });
    height(sh, r, 18);
    put(sh, r, 1, 'Total registrados', STY.totalLabel);
    put(sh, r, 2, data.total, STY.totalValue);
    put(sh, r, 3, data.total ? 1 : 0, STY.totalPercent);
    r++;

    // Distribución por localidad de voto.
    r += 2;
    height(sh, r, 20);
    put(sh, r, 1, 'DISTRIBUCIÓN POR LOCALIDAD DE VOTO', STY.section);
    merge(sh, `B${r}:I${r}`);
    r++;
    const locHead = ['Localidad', 'Registros', '% del total', 'Meta local', 'Avance meta', 'Votan', 'No votan', 'Pendientes'];
    height(sh, r, 28);
    locHead.forEach((h, i) => put(sh, r, 1 + i, h, STY.header));
    r++;
    const locStart = r;
    data.locs.forEach((l, i) => {
      const band = i % 2 === 1;
      height(sh, r, 16);
      put(sh, r, 1, `${l.numero}. ${l.nombre}`, band ? STY.tableBand : STY.tableCell);
      put(sh, r, 2, l.registros, band ? STY.numberBand : STY.number);
      put(sh, r, 3, pct(l.registros, data.total), band ? STY.percentBand : STY.percent);
      put(sh, r, 4, Math.round(l.metaLocal), band ? STY.numberBand : STY.number);
      put(sh, r, 5, pct(l.registros, l.metaLocal), band ? STY.percentBand : STY.percent);
      put(sh, r, 6, l.vota, band ? STY.numberBand : STY.number);
      put(sh, r, 7, l.no, band ? STY.numberBand : STY.number);
      put(sh, r, 8, l.pendiente, band ? STY.numberBand : STY.number);
      r++;
    });
    const locEnd = r - 1;
    if(data.sinUbicar > 0){
      height(sh, r, 18);
      put(sh, r, 1, 'No votan en Bogotá / sin ubicar', STY.note);
      put(sh, r, 2, data.sinUbicar, STY.number);
      put(sh, r, 3, pct(data.sinUbicar, data.total), STY.percent);
      put(sh, r, 4, '—', STY.tableCenter);
      put(sh, r, 5, '—', STY.tableCenter);
      put(sh, r, 6, data.sinUbicarVota, STY.number);
      put(sh, r, 7, data.sinUbicarNo, STY.number);
      put(sh, r, 8, data.sinUbicarPendiente, STY.number);
      r++;
    }
    height(sh, r, 18);
    put(sh, r, 1, 'Total', STY.totalLabel);
    put(sh, r, 2, data.total, STY.totalValue);
    put(sh, r, 3, data.total ? 1 : 0, STY.totalPercent);
    put(sh, r, 4, Math.round(data.locs.reduce((a, l) => a + l.metaLocal, 0)), STY.totalValue);
    put(sh, r, 5, data.avance, STY.totalPercent);
    put(sh, r, 6, data.vota, STY.totalValue);
    put(sh, r, 7, data.no, STY.totalValue);
    put(sh, r, 8, data.pendiente, STY.totalValue);
    r++;

    height(sh, r, 34);
    put(sh, r, 1, 'La distribución usa la localidad donde vota cada simpatizante según el censo. Si aún no hay censo se usa la localidad de registro. Quienes votan fuera de Bogotá no suman en las localidades.', STY.noteWrap);
    merge(sh, `B${r}:I${r}`);
    r++;

    sh.cond.push({
      sqref: `C${locStart}:C${locEnd}`,
      rules: [{ type:'dataBar' }],
    });

    // Tipo de apoyo.
    r += 2;
    height(sh, r, 20);
    put(sh, r, 1, 'TIPO DE APOYO', STY.section);
    merge(sh, `B${r}:I${r}`);
    r++;
    height(sh, r, 24);
    ['Tipo de apoyo', 'Registros', '% del total'].forEach((h, i) => put(sh, r, 1 + i, h, STY.header));
    merge(sh, `D${r}:I${r}`);
    r++;
    data.tipos.forEach((t, i) => {
      const band = i % 2 === 1;
      height(sh, r, 18);
      put(sh, r, 1, t.tipo, band ? STY.tableBand : STY.tableCell);
      put(sh, r, 2, t.registros, band ? STY.numberBand : STY.number);
      put(sh, r, 3, pct(t.registros, data.total), band ? STY.percentBand : STY.percent);
      r++;
    });
    height(sh, r, 18);
    put(sh, r, 1, 'Total', STY.totalLabel);
    put(sh, r, 2, data.total, STY.totalValue);
    put(sh, r, 3, data.total ? 1 : 0, STY.totalPercent);
    r += 2;

    height(sh, r, 44);
    put(sh, r, 1, 'Documento generado automáticamente por la aplicación de campaña. La información del censo electoral proviene de la consulta a la Registraduría Nacional del Estado Civil y puede variar. Los datos personales deben tratarse conforme a la Ley 1581 de 2012.', STY.noteWrap);
    merge(sh, `B${r}:I${r}`);

    return sh;
  }

  // ---------------------------------------------------------------- informe genérico
  function buildGeneric(opts){
    return Promise.resolve().then(async () => {
      opts = opts || {};
      const title = opts.title || 'Informe ejecutivo';
      const subtitle = opts.subtitle || 'Violeta Mendoza Sarabia · Concejo de Bogotá 2027';
      const generated = opts.generated instanceof Date ? opts.generated : new Date();
      const fields = Array.isArray(opts.fields) ? opts.fields : [];
      const records = Array.isArray(opts.records) ? opts.records : [];
      const kpis = Array.isArray(opts.kpis) ? opts.kpis : [];
      const sources = Array.isArray(opts.sources) ? opts.sources : [];
      const notes = Array.isArray(opts.notes) ? opts.notes : [];
      const methodology = Array.isArray(opts.methodology) ? opts.methodology : [];
      const scope = opts.scope || 'Bogotá D.C. · todas las localidades';
      const period = opts.period || '';
      const logo = opts.logoUrl ? await fetchLogo(opts.logoUrl) : null;

      // Hoja 1 · Resumen ejecutivo con logo institucional y KPIs.
      const resumen = newSheet('Resumen');
      resumen.widths = [15,15,15,15,15,15,15,15,15];
      resumen.landscape = true;
      resumen.fitWidth = 1;
      resumen.fitHeight = 0;
      height(resumen, 1, 36);
      height(resumen, 2, 20);
      height(resumen, 3, 18);
      merge(resumen, 'A1:D3');
      put(resumen, 1, 0, null, STY.text);
      put(resumen, 1, 4, title, STY.title); merge(resumen, 'E1:I1');
      put(resumen, 2, 4, subtitle, STY.subtitle); merge(resumen, 'E2:I2');
      put(resumen, 3, 4, [scope, period].filter(Boolean).join(' · '), STY.meta); merge(resumen, 'E3:I3');
      put(resumen, 4, 4, 'Generado ' + fmtLargo(generated) + ' · Actualización mensual · Fuentes oficiales', STY.meta); merge(resumen, 'E4:I4');
      height(resumen, 4, 18);

      kpis.slice(0, 6).forEach((kpi, i) => {
        const row = 6 + Math.floor(i / 3) * 4;
        const col = (i % 3) * 3;
        const c1 = colName(col);
        const c3 = colName(col + 2);
        const left = colName(col);
        const right = colName(col + 1);
        height(resumen, row, 28); height(resumen, row + 1, 30); height(resumen, row + 2, 30);
        put(resumen, row, col, kpi.label || '', STY.kpiLabel); merge(resumen, `${c1}${row}:${c3}${row}`);
        let value = kpi.value;
        const numeric = typeof value === 'number' && isFinite(value);
        if(numeric && kpi.type === 'percent') value = value / 100;
        const valueStyle = kpi.type === 'percent' ? STY.kpiPercent : STY.kpiValue;
        put(resumen, row + 1, col, numeric ? value : (value == null || value === '' ? 'Sin dato' : value), valueStyle);
        merge(resumen, `${left}${row + 1}:${right}${row + 1}`);
        put(resumen, row + 2, col, kpi.foot || '', STY.meta); merge(resumen, `${c1}${row + 2}:${c3}${row + 2}`);
      });

      const notesRow = kpis.length > 3 ? 15 : 11;
      put(resumen, notesRow, 0, 'Notas ejecutivas', STY.section); merge(resumen, `A${notesRow}:I${notesRow}`);
      notes.slice(0, 8).forEach((note, i) => {
        const r = notesRow + 1 + i;
        height(resumen, r, 30);
        put(resumen, r, 0, '• ' + note, STY.noteWrap); merge(resumen, `A${r}:I${r}`);
      });

      // Hoja 2 · Matriz por localidad, filtros, formato condicional e impresión.
      const matriz = newSheet('Por localidad');
      matriz.landscape = true;
      matriz.fitWidth = 1;
      matriz.fitHeight = 0;
      matriz.freeze = 4;
      matriz.widths = fields.map(f => f.width || 18);
      merge(matriz, 'A1:D3');
      put(matriz, 1, 0, null, STY.text);
      if(fields.length > 4){
        put(matriz, 1, 4, title, STY.title); merge(matriz, `E1:${colName(Math.min(fields.length - 1, 8))}1`);
        put(matriz, 2, 4, scope + (period ? ' · ' + period : ''), STY.subtitle); merge(matriz, `E2:${colName(Math.min(fields.length - 1, 8))}2`);
      }
      const headerRow = 5;
      const dataStart = headerRow + 1;
      height(matriz, headerRow, 34);
      fields.forEach((field, c) => put(matriz, headerRow, c, field.label || field.key || '', STY.header));
      records.forEach((record, i) => {
        const r = dataStart + i;
        const band = i % 2 === 1;
        height(matriz, r, 28);
        fields.forEach((field, c) => {
          const raw = record[field.key];
          let value = raw;
          const numeric = typeof value === 'number' && isFinite(value);
          if(!hasOwnValue(raw)) value = 'Sin dato';
          if(numeric && field.type === 'percent') value = raw / 100;
          let style;
          if(numeric && field.type === 'percent') style = band ? STY.percentBand : STY.percent;
          else if(numeric) style = band ? STY.numberBand : STY.number;
          else style = band ? STY.tableBand : STY.tableCell;
          put(matriz, r, c, value, style);
        });
      });
      if(fields.length){
        const lastRow = Math.max(dataStart, dataStart + records.length - 1);
        const lastCol = colName(fields.length - 1);
        matriz.filter = `A${headerRow}:${lastCol}${lastRow}`;
        fields.forEach((field, c) => {
          if(field.type !== 'number' && field.type !== 'percent') return;
          if(!records.length) return;
          const col = colName(c);
          matriz.cond.push({ sqref:`${col}${dataStart}:${col}${lastRow}`, rules:[{ type:'dataBar' }] });
        });
      }

      // Hoja 3 · Fuentes oficiales.
      const fuentes = newSheet('Fuentes');
      fuentes.landscape = true;
      fuentes.fitWidth = 1;
      fuentes.widths = [28,42,34,24,24,52];
      const sourceHeaders = ['Fuente','Indicador','Entidad','Periodo','Actualización','URL'];
      sourceHeaders.forEach((h, c) => put(fuentes, 1, c, h, STY.header));
      sources.forEach((source, i) => {
        const r = i + 2;
        const band = i % 2 === 1;
        const st = band ? STY.tableBand : STY.tableCell;
        height(fuentes, r, 34);
        put(fuentes, r, 0, source.nombre || source.fuente || '', st);
        put(fuentes, r, 1, source.indicador || '', st);
        put(fuentes, r, 2, source.fuente || 'Datos Abiertos Bogotá', st);
        put(fuentes, r, 3, source.periodo || 'Último publicado', st);
        put(fuentes, r, 4, source.periodicidadFuente || source.periodicidad || 'Revisión mensual', st);
        put(fuentes, r, 5, source.url || '', st);
      });
      if(sources.length) fuentes.filter = `A1:F${sources.length + 1}`;

      // Hoja 4 · Metodología, periodicidad y transparencia.
      const metodo = newSheet('Metodología');
      metodo.landscape = true;
      metodo.fitWidth = 1;
      metodo.widths = [28,110];
      put(metodo, 1, 0, 'Tema', STY.header);
      put(metodo, 1, 1, 'Criterio', STY.header);
      const baseNotes = [
        '“Sin dato” no equivale a cero. Las celdas vacías o marcadas como sin dato indican que la fuente no publica un valor verificado.',
        'La actualización automática revisa y descarga nuevas versiones cada mes. La periodicidad interna de cada fuente puede ser anual o trimestral; no se interpolan meses.',
        'No incluye datos de contacto individuales. Las fuentes públicas se atribuyen a sus entidades publicadoras.',
        'Ausencia de registros en localidades no se interpreta automáticamente como ausencia real cuando la fuente no cubre la localidad.',
      ];
      methodology.concat(baseNotes).forEach((note, i) => {
        const r = i + 2;
        height(metodo, r, 34);
        put(metodo, r, 0, i < methodology.length ? 'Indicador / método' : 'Regla', STY.tableCell);
        put(metodo, r, 1, note, STY.tableCell);
      });

      const sheets = [resumen, matriz, fuentes, metodo];
      if(logo){
        resumen.drawing = { width: 210, height: 73, name: 'Logo Ruta Violeta' };
        matriz.drawing = { width: 190, height: 66, name: 'Logo Ruta Violeta' };
      }
      const files = buildParts(sheets, logo, "'Por localidad'!$5:$5", 1);
      return new Blob([zip(files)], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    });
  }

  function hasOwnValue(value){
    return value !== null && value !== undefined && value !== '' && value !== 'Sin dato';
  }

  // ---------------------------------------------------------------- libro
  async function fetchLogo(url){
    try{
      const res = await fetch(url, { cache: 'force-cache' });
      if(!res.ok) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if(bytes.length < 8 || bytes[0] !== 0x89 || bytes[1] !== 0x50) return null;
      return bytes;
    }catch(e){
      return null;
    }
  }

  function buildParts(sheets, logo, printTitles, printTitlesLocalSheetId){
    const hasDrawing = !!logo;
    const files = [];

    const sheetNames = sheets.map(s => s.name);
    const printTitlesSheetId = printTitlesLocalSheetId == null ? 0 : printTitlesLocalSheetId;
    const printTitlesDefined = printTitles === null
      ? ''
      : `<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="${printTitlesSheetId}">${xmlEsc(printTitles || 'Simpatizantes!$4:$5')}</definedName></definedNames>`;
    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + '<bookViews><workbookView activeTab="0"/></bookViews>'
      + `<sheets>${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>`
      + printTitlesDefined
      + '<calcPr calcId="171027" fullCalcOnLoad="1"/>'
      + '</workbook>';

    const workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
      + '</Relationships>';

    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Default Extension="png" ContentType="image/png"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + (hasDrawing ? sheets.map((s, i) => `<Override PartName="/xl/drawings/drawing${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('') : '')
      + '</Types>';

    files.push({ name:'[Content_Types].xml', data: utf8(contentTypes) });
    files.push({ name:'_rels/.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') });
    files.push({ name:'xl/workbook.xml', data: utf8(workbook) });
    files.push({ name:'xl/_rels/workbook.xml.rels', data: utf8(workbookRels) });
    files.push({ name:'xl/styles.xml', data: utf8(stylesXml()) });

    sheets.forEach((sh, i) => {
      files.push({ name:`xl/worksheets/sheet${i + 1}.xml`, data: utf8(sheetXml(sh, i === 0)) });
      if(hasDrawing && sh.drawing){
        files.push({
          name:`xl/worksheets/_rels/sheet${i + 1}.xml.rels`,
          data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' + (i + 1) + '.xml"/></Relationships>'),
        });
        files.push({
          name:`xl/drawings/drawing${i + 1}.xml`,
          data: utf8(drawingXml(sh.drawing.width, sh.drawing.height, sh.drawing.name)),
        });
        files.push({
          name:`xl/drawings/_rels/drawing${i + 1}.xml.rels`,
          data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/></Relationships>'),
        });
      }
    });

    if(hasDrawing){
      files.push({ name:'xl/media/image1.png', data: logo });
    }
    return files;
  }

  async function build(opts){
    opts = opts || {};
    const registros = Array.isArray(opts.registros) ? opts.registros : [];
    const localidades = Array.isArray(opts.localidades) ? opts.localidades : [];
    const meta = Number(opts.meta) || 0;
    const generado = opts.generado instanceof Date ? opts.generado : new Date();
    const logo = opts.logoUrl ? await fetchLogo(opts.logoUrl) : null;

    const sh1 = hojaSimpatizantes(registros, meta, generado);
    const sh2 = hojaResumen(registros, localidades, meta, generado);
    if(logo){
      sh1.drawing = { width: 210, height: 73, name: 'Logo Ruta Violeta' };
      sh2.drawing = { width: 190, height: 66, name: 'Logo Ruta Violeta' };
    }

    const files = buildParts([sh1, sh2], logo);
    return new Blob([zip(files)], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  window.CAMPANA_XLSX = { build, buildGeneric };
})();
