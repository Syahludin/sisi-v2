import { buatZip } from './zipSimpan.js';

/**
 * Penulis .xlsx kecil tanpa pustaka: satu atau beberapa lembar, teks disimpan sebagai inlineStr, angka tetap angka.
 * Dipakai menu Rekap Laporan Petugas (9 Des 2026) — berkas .xlsx bisa langsung dibuka Excel/LibreOffice.
 * sheets: [{ nama: 'Rekap ROW', baris: [[sel, ...], ...] }]
 */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const enc = new TextEncoder();

function namaLembar(nama, i) {
  const bersih = String(nama || 'Sheet').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
  return bersih || 'Sheet' + (i + 1);
}

function hurufKolom(i) {
  let s = '';
  let n = i + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function selXml(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number' && isFinite(v)) return '<v>' + v + '</v>';
  return '<is><t xml:space="preserve">' + esc(v) + '</t></is>';
}

function lembarXml(baris) {
  const isi = baris.map((row, r) => {
    const sel = (row || []).map((v, c) => {
      const x = selXml(v);
      if (!x) return '';
      const tipe = (typeof v === 'number' && isFinite(v)) ? '' : ' t="inlineStr"';
      return '<c r="' + hurufKolom(c) + (r + 1) + '"' + tipe + '>' + x + '</c>';
    }).join('');
    return sel ? '<row r="' + (r + 1) + '">' + sel + '</row>' : '';
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + isi + '</sheetData></worksheet>';
}

export function buatXlsx(sheets) {
  const daftar = (sheets || []).map((s, i) => ({ nama: namaLembar(s.nama, i), baris: s.baris || [] }));
  if (!daftar.length) throw new Error('Tidak ada lembar untuk ditulis.');
  const berkas = [];
  const tambah = (nama, teks) => berkas.push({ nama, data: enc.encode(teks) });

  tambah('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    daftar.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
    '</Types>');
  tambah('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  tambah('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    daftar.map((s, i) => '<sheet name="' + esc(s.nama) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') +
    '</sheets></workbook>');
  tambah('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    daftar.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
    '</Relationships>');
  daftar.forEach((s, i) => tambah('xl/worksheets/sheet' + (i + 1) + '.xml', lembarXml(s.baris)));
  return buatZip(berkas);
}
