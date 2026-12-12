<?php
/**
 * Aksi Hartek di inspeksi.php (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md Task 4). Aturan dipindah APA ADANYA dari
 * backend/src/modules/07_Inspeksi/0701_Hartek.js: hanya petugas tim HARTEK, tulis hari ini saja, satu header AKTIF per tim per hari
 * (perangkat lain tim yang sama bergabung), kode berantai HAR-<ULP><YYMMDD><NNN>[-PNY|GRD|NTK.NNN[-PKJ.NNN[-MAT|GND|PMR.NNN]]],
 * kiriman ulang aman lewat idBaris. Kode galat sama dengan Apps Script (kode, bukan teks).
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/inspeksi_umum.php';

/* ===== header Hartek: buat / ubah (logika bersama di inspeksi_umum.php) ===== */

const HARTEK_HEADER = ['tabel' => 'ins_hartek_header', 'awalan' => 'HAR', 'tanggalAwalan' => ['HAR-'], 'auditBuat' => 'HARTEK_HEADER_BUAT',
    'auditGabung' => 'HARTEK_HEADER_GABUNG', 'auditUbah' => 'HARTEK_HEADER_UBAH', 'ketat' => false];

function aksiBuatHeaderHartek(array $data, array $tiket): array
{
    return insHeaderBuat($data, hartekWajibPetugas($tiket), HARTEK_HEADER);
}

function aksiUbahHeaderHartek(array $data, array $tiket): array
{
    return insHeaderUbah($data, hartekWajibPetugas($tiket), HARTEK_HEADER);
}

function aksiGetJaringanHartek(array $d, array $tiket): array
{
    hartekWajibPetugas($tiket);
    return insPetaJaringan(db());
}

/* ===== master Hartek (dari salinan) ===== */

const HARTEK_PEMERATAAN_JENIS = ['pemerataan beban gardu', 'pembagian beban gardu'];
const HARTEK_KOLOM_GASPOL = [
    'harkomIsolator' => 'HARKOM · Isolator', 'harkomArrester' => 'HARKOM · Arrester', 'harkomFco' => 'HARKOM · FCO', 'harkomSutm' => 'HARKOM · SUTM',
    'harkonsTiang' => 'HARKONS · Tiang', 'harkonsSutm' => 'HARKONS · SUTM', 'harkonsGw' => 'HARKONS · GW', 'harkonsGsw' => 'HARKONS · GSW',
    'groundingTm' => 'HARKONS · Grounding TM', 'harkeypoint' => 'HARKONS · Keypoint', 'penghalangHewan' => 'HARKONS · Penghalang hewan',
    'rekonektorSutm' => 'HARKONS · Rekonektor SUTM', 'rehabSutm' => 'HARKONS · Rehab SUTM', 'penyulangBaruSutm' => 'HARKONS · Penyulang baru SUTM',
    'manajemenGardu' => 'Gardu · Manajemen gardu', 'tapChanger' => 'Gardu · Tap changer', 'penyeimbanganBeban' => 'Gardu · Penyeimbangan beban',
    'groundingGardu' => 'Gardu · Grounding gardu', 'coverGardu' => 'Gardu · Cover gardu', 'lostContactPhbTr' => 'Gardu · Lost contact PHB TR',
    'jurusanBaruPecahBeban' => 'SUTR/SR · Jurusan baru / pecah beban', 'rekonektorSutr' => 'SUTR/SR · Rekonektor SUTR',
    'srSeri' => 'SUTR/SR · SR seri', 'rekonektorSr' => 'SUTR/SR · Rekonektor SR', 'cfa' => 'Lainnya · CFA', 'pemasanganAvr' => 'Lainnya · Pemasangan AVR',
];

/** Kolom GASPOL baku ('' bila kosong / tidak dikenal); huruf besar / kecil bebas, yang disimpan selalu nama baku. */
function hartekKolomGaspol($v): string
{
    $k = strtolower(trim((string)($v ?? '')));
    if ($k === '') return '';
    foreach (array_keys(HARTEK_KOLOM_GASPOL) as $baku) if (strtolower($baku) === $k) return $baku;
    return '';
}

/** Jenis PG master pekerjaan: baku, '' = semua jenis, null = isian tidak dikenal. */
function hartekJenisMasterPg($v): ?string
{
    $k = strtolower(trim((string)preg_replace('/\s+/', ' ', (string)($v ?? ''))));
    if ($k === '') return '';
    return HARTEK_JENIS_PG[$k] ?? null;
}

function hartekJenisMaster(PDO $pdo, bool $aktifSaja): array
{
    return array_values(array_filter(hartekMasterSemua($pdo, 'db_Jenis_Pekerjaan'), fn ($r) => teks($r['jenis_id'] ?? null) !== ''
        && strtoupper(teks($r['modul'] ?? null)) === 'HARTEK' && teks($r['nama'] ?? null) !== '' && (!$aktifSaja || hartekAktif($r['aktif'] ?? null))));
}

function aksiGetJenisPekerjaanHartek(array $d, array $tiket): array
{
    hartekWajibPetugas($tiket);
    $rows = hartekJenisMaster(db(), true);
    usort($rows, fn ($a, $b) => (hartekUrutNum($a['urutan'] ?? null) <=> hartekUrutNum($b['urutan'] ?? null)) ?: hartekBanding(trim((string)$a['nama']), trim((string)$b['nama'])));
    $jenis = [];
    foreach ($rows as $r) {
        $jm = hartekJenisMasterPg($r['jenis_pekerjaan'] ?? null);
        if ($jm === null) continue;   // jenis tidak dikenal = disembunyikan
        $nama = trim((string)$r['nama']);
        $kg = hartekKolomGaspol($r['kolom_gaspol'] ?? null);
        $jenis[] = ['jenisId' => (string)$r['jenis_id'], 'nama' => $nama, 'satuan' => teks($r['satuan'] ?? null), 'jenisPekerjaan' => $jm,
            'kolomGaspol' => $kg, 'labelGaspol' => $kg !== '' ? HARTEK_KOLOM_GASPOL[$kg] : '', 'pemerataan' => in_array(strtolower($nama), HARTEK_PEMERATAAN_JENIS, true)];
    }
    return ['jenis' => $jenis];
}

/** Pekerjaan master HARTEK aktif lewat jenisId (utama) atau nama (cadangan); [jenisPg] membatasi jenis lokasi. */
function hartekJenisPekerjaan(PDO $pdo, ?string $jenisId, ?string $nama, string $jenisPg): array
{
    $kunci = fn ($v) => strtolower(trim((string)preg_replace('/\s+/', ' ', (string)($v ?? ''))));
    $semua = array_values(array_filter(hartekJenisMaster($pdo, true), fn ($r) => hartekJenisMasterPg($r['jenis_pekerjaan'] ?? null) !== null));
    $cocok = null;
    if ($jenisId !== null && $jenisId !== '') {
        foreach ($semua as $r) if ((string)$r['jenis_id'] === $jenisId) { $cocok = $r; break; }
    } else {
        $nm = array_values(array_filter($semua, fn ($r) => $kunci($r['nama']) === $kunci($nama)));
        foreach ($nm as $r) if (hartekJenisMasterPg($r['jenis_pekerjaan'] ?? null) === $jenisPg) { $cocok = $r; break; }
        if ($cocok === null) foreach ($nm as $r) if (hartekJenisMasterPg($r['jenis_pekerjaan'] ?? null) === '') { $cocok = $r; break; }
        if ($cocok === null && $nm) $cocok = $nm[0];
    }
    if ($cocok === null) throw hartekGalat('PEKERJAAN_TIDAK_DIKENAL', (string)($jenisId ?: $nama ?: ''));
    $jm = hartekJenisMasterPg($cocok['jenis_pekerjaan'] ?? null);
    if ($jenisPg !== '' && $jm !== null && $jm !== '' && $jm !== $jenisPg) throw hartekGalat('PEKERJAAN_BEDA_JENIS', trim((string)$cocok['nama']) . ' hanya untuk ' . $jm);
    return ['jenisId' => (string)$cocok['jenis_id'], 'nama' => trim((string)$cocok['nama']), 'satuan' => teks($cocok['satuan'] ?? null), 'kolomGaspol' => hartekKolomGaspol($cocok['kolom_gaspol'] ?? null)];
}

/** Material aktif yang diizinkan untuk tim (db_Material_Tim aktif + db_Material aktif). */
function hartekMaterialUntukTim(PDO $pdo, string $timId): array
{
    $boleh = [];
    foreach (hartekMasterSemua($pdo, 'db_Material_Tim') as $i) {
        if (hartekAktif($i['aktif'] ?? null) && (string)($i['tim_id'] ?? '') === $timId) $boleh[(string)($i['material_id'] ?? '')] = true;
    }
    return array_values(array_filter(hartekMasterSemua($pdo, 'db_Material'), fn ($m) => teks($m['material_id'] ?? null) !== '' && hartekAktif($m['aktif'] ?? null) && isset($boleh[(string)$m['material_id']])));
}

function hartekDaftarNama(PDO $pdo, string $tab, array $kolomNama, string $kolomId, string $kunciId, string $kunciNama): array
{
    $hasil = [];
    foreach (hartekMasterSemua($pdo, $tab) as $r) {
        if (!hartekAktif($r['aktif'] ?? null)) continue;
        $nm = '';
        foreach ($kolomNama as $k) if (teks($r[$k] ?? null) !== '') { $nm = teks($r[$k]); break; }
        if ($nm === '') continue;
        $hasil[] = [$kunciId => teks($r[$kolomId] ?? null) !== '' ? teks($r[$kolomId]) : $nm, $kunciNama => $nm];
    }
    return $hasil;
}

function aksiGetMaterialHartek(array $d, array $tiket): array
{
    $p = hartekWajibPetugas($tiket);
    $pdo = db();
    $mat = array_map(fn ($r) => ['materialId' => (string)$r['material_id'], 'nama' => trim((string)$r['nama_material']), 'satuan' => teks($r['satuan'] ?? null)],
        array_values(array_filter(hartekMaterialUntukTim($pdo, $p['timId']), fn ($r) => trim((string)($r['nama_material'] ?? '')) !== '')));
    usort($mat, fn ($a, $b) => hartekBanding($a['nama'], $b['nama']));
    return ['material' => $mat,
        'kepemilikan' => hartekDaftarNama($pdo, 'db_Kepemilikan_Material', ['kepemilikan', 'nama_kepemilikan', 'nama'], 'kepemilikan_id', 'kepemilikanId', 'nama'),
        'jenisPeralatan' => hartekDaftarNama($pdo, 'db_jenis_peralatan', ['jenis_peralatan', 'nama_peralatan', 'nama'], 'peralatan_id', 'peralatanId', 'nama')];
}

/* ===== gardu ===== */

function hartekGardu(PDO $pdo, string $noGardu): ?array
{
    $q = $pdo->prepare('SELECT data FROM ins_salinan_master WHERE tabel = ? AND data LIKE ?');
    $q->execute(['db_Gardu', '%' . $noGardu . '%']);
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $j) {
        $g = json_decode((string)$j, true);
        if (is_array($g) && strtoupper(trim((string)($g['No Gardu'] ?? ''))) === $noGardu) return $g;
    }
    return null;
}

/** "lat, lng" dari kolom Lat / Long db_Gardu; kosong / di luar area / (0,0) = ''. */
function hartekKoordinatGardu(array $g): string
{
    $lat = str_replace(',', '.', trim((string)($g['Lat'] ?? '')));
    $lng = str_replace(',', '.', trim((string)($g['Long'] ?? '')));
    if ($lat === '' || !is_numeric($lat) || !is_numeric($lng) || ((float)$lat === 0.0 && (float)$lng === 0.0)) return '';
    $la = (float)$lat;
    $ln = (float)$lng;
    if ($la < TIANG_AREA['latMin'] || $la > TIANG_AREA['latMax'] || $ln < TIANG_AREA['lngMin'] || $ln > TIANG_AREA['lngMax']) return '';
    return sprintf('%.6f, %.6f', $la, $ln);
}

function hartekTagDariKodePg(string $kode): string
{
    return preg_match('/-(PNY|GRD|NTK)\./', $kode, $m) ? $m[1] : '';
}

/** Satu gardu boleh dipakai dua kali dalam satu header HANYA bila satunya GRD dan satunya NTK. */
function hartekCekGarduGanda(PDO $pdo, string $headerId, string $garduId, string $tagBaru): void
{
    if ($garduId === '') return;
    $q = $pdo->prepare('SELECT kode_pg, no_gardu FROM ins_hartek_penyulanggardu WHERE header_id = ? AND gardu_id = ?');
    $q->execute([$headerId, $garduId]);
    $ada = $q->fetchAll();
    if (!$ada) return;
    $tags = array_map(fn ($r) => hartekTagDariKodePg((string)$r['kode_pg']), $ada);
    $tags[] = $tagBaru;
    sort($tags);
    if (count($ada) === 1 && implode('|', $tags) === 'GRD|NTK') return;
    throw hartekGalat('GARDU_GANDA', (string)($ada[0]['no_gardu'] ?: $garduId));
}

/* ===== PG, pekerjaan ===== */

function aksiSimpanPgHartek(array $data, array $tiket): array
{
    $p = hartekWajibPetugas($tiket);
    $d = hartekValidasi($data, [
        'headerId' => ['t' => 'uuid', 'wajib' => true], 'jenisPekerjaan' => ['t' => 'teks', 'wajib' => true, 'maks' => 80], 'penyulang' => ['t' => 'teks', 'maks' => 80],
        'section' => ['t' => 'teks', 'maks' => 80], 'noGardu' => ['t' => 'teks', 'maks' => 20], 'daerah' => ['t' => 'teks', 'maks' => 200],
        'jumlahGawang' => ['t' => 'angka', 'min' => 0, 'max' => 9999, 'bulat' => true], 'koordinat' => ['t' => 'koordinat'], 'idBaris' => ['t' => 'uuid'],
    ]);
    hartekJenisPgBaku($d['jenisPekerjaan']);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $ulang = hartekBarisUlang($pdo, 'ins_hartek_penyulanggardu', 'pg_id', $d['idBaris'] ?? null, $p);
        if ($ulang) return ['pgId' => (string)$ulang['pg_id'], 'kodePg' => (string)$ulang['kode_pg'], 'duplikat' => true];
        $hdr = hartekIndukMilikTim($pdo, 'ins_hartek_header', 'header_id', $d['headerId'], $p, 'header');
        $jenisPg = hartekJenisPgBaku($d['jenisPekerjaan']);
        $tag = hartekTagObjek($jenisPg);
        $jaringan = $tag === 'PNY';
        $pen = $d['penyulang'] ?? '';
        $sec = $d['section'] ?? '';
        $dae = $d['daerah'] ?? '';
        $gardu = '';
        $noGardu = '';
        $garduKoor = '';
        if (!$jaringan) {
            $noGardu = strtoupper(trim($d['noGardu'] ?? ''));
            if ($noGardu === '') throw hartekGalat('FIELD_WAJIB', 'noGardu');
            $g = hartekGardu($pdo, $noGardu);
            if ($g === null) throw hartekGalat('GARDU_TIDAK_ADA', $noGardu);
            $gardu = teks($g['gardu_id'] ?? null);
            $pen = teks($g['Penyulang'] ?? null);
            $sec = teks($g['Section'] ?? null);
            $dae = teks($g['Alamat'] ?? null);
            $garduKoor = hartekKoordinatGardu($g);
        } else {
            if ($pen === '' || $sec === '') throw hartekGalat('FIELD_WAJIB', $pen === '' ? 'penyulang' : 'section');
            $masterP = array_values(array_filter(hartekJaringanAktif($pdo), fn ($r) => trim((string)$r['penyulang']) === trim($pen)));
            if (!$masterP) throw hartekGalat('PENYULANG_TIDAK_VALID', $pen);
            $masterS = null;
            foreach ($masterP as $r) if (trim((string)$r['section']) === trim($sec)) { $masterS = $r; break; }
            if ($masterS === null) throw hartekGalat('SECTION_TIDAK_VALID', $sec);
            $pen = trim((string)$masterS['penyulang']);
            $sec = trim((string)$masterS['section']);
            if ($dae === '') throw hartekGalat('FIELD_WAJIB', 'daerah');
            if (!isset($d['jumlahGawang'])) throw hartekGalat('FIELD_WAJIB', 'jumlahGawang');
        }
        hartekCekGarduGanda($pdo, (string)$hdr['header_id'], $gardu, $tag);
        $awalan = $hdr['kode_header'] . '-' . $tag . '.';
        $kode = $awalan . hartekUrutKode($pdo, 'ins_hartek_penyulanggardu', 'kode_pg', $awalan);
        $id = $d['idBaris'] ?? uuidV4();
        hartekSimpan($pdo, 'ins_hartek_penyulanggardu', hartekAuditKolom([
            'pg_id' => $id, 'kode_pg' => $kode, 'header_id' => $hdr['header_id'], 'kode_header' => $hdr['kode_header'], 'tim_id' => $p['timId'],
            'tanggal' => hartekTanggal($pdo, $hdr), 'hari' => $hdr['hari'], 'ulp' => $hdr['ulp'], 'jenis_pekerjaan' => $jenisPg,
            'penyulang' => $pen, 'section' => $sec, 'gardu_id' => $gardu, 'no_gardu' => $noGardu, 'daerah' => $dae,
            'jumlah_gawang' => $jaringan ? ($d['jumlahGawang'] ?? null) : null, 'koordinat' => isset($d['koordinat']) ? hartekTeksKoordinat($d['koordinat']) : $garduKoor,
        ], $p, sekarangIsoTiang()));
        hartekAudit($pdo, $p, 'HARTEK_PG_SIMPAN', $kode, $jenisPg);
        return ['pgId' => $id, 'kodePg' => $kode];
    });
}

function aksiSimpanPekerjaanHartek(array $data, array $tiket): array
{
    $p = hartekWajibPetugas($tiket);
    $d = hartekValidasi($data, [
        'pgId' => ['t' => 'uuid', 'wajib' => true], 'jenisId' => ['t' => 'teks', 'maks' => 60], 'pekerjaan' => ['t' => 'teks', 'maks' => 200],
        'jumlahPekerjaan' => ['t' => 'angka', 'min' => 0, 'max' => 999999], 'satuanPekerjaan' => ['t' => 'teks', 'maks' => 30], 'idBaris' => ['t' => 'uuid'],
    ]);
    if (!isset($d['jenisId']) && !isset($d['pekerjaan'])) throw hartekGalat('FIELD_WAJIB', 'jenisId');
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $ulang = hartekBarisUlang($pdo, 'ins_hartek_pekerjaan', 'pekerjaan_id', $d['idBaris'] ?? null, $p);
        if ($ulang) return ['pekerjaanId' => (string)$ulang['pekerjaan_id'], 'kodePekerjaan' => (string)$ulang['kode_pekerjaan'], 'pekerjaan' => teks($ulang['pekerjaan']),
            'jenisId' => teks($ulang['jenis_id']), 'kolomGaspol' => hartekKolomGaspol($ulang['kolom_gaspol']), 'duplikat' => true];
        $pg = hartekIndukMilikTim($pdo, 'ins_hartek_penyulanggardu', 'pg_id', $d['pgId'], $p, 'penyulang/gardu');
        $jenis = hartekJenisPekerjaan($pdo, $d['jenisId'] ?? null, $d['pekerjaan'] ?? null, hartekJenisMasterPg($pg['jenis_pekerjaan']) ?? '');
        if (!isset($d['jumlahPekerjaan'])) throw hartekGalat('FIELD_WAJIB', 'jumlahPekerjaan');
        $awalan = $pg['kode_pg'] . '-PKJ.';
        $kode = $awalan . hartekUrutKode($pdo, 'ins_hartek_pekerjaan', 'kode_pekerjaan', $awalan);
        $id = $d['idBaris'] ?? uuidV4();
        hartekSimpan($pdo, 'ins_hartek_pekerjaan', hartekAuditKolom([
            'pekerjaan_id' => $id, 'kode_pekerjaan' => $kode, 'pg_id' => $pg['pg_id'], 'kode_pg' => $pg['kode_pg'], 'header_id' => $pg['header_id'], 'kode_header' => $pg['kode_header'],
            'tim_id' => $p['timId'], 'tanggal' => hartekTanggal($pdo, $pg), 'hari' => $pg['hari'], 'ulp' => $pg['ulp'], 'jenis_pekerjaan' => $pg['jenis_pekerjaan'],
            'penyulang' => $pg['penyulang'], 'section' => $pg['section'], 'no_gardu' => $pg['no_gardu'], 'pekerjaan' => $jenis['nama'], 'jenis_id' => $jenis['jenisId'],
            'jumlah_pekerjaan' => $d['jumlahPekerjaan'], 'satuan_pekerjaan' => $jenis['satuan'] !== '' ? $jenis['satuan'] : ($d['satuanPekerjaan'] ?? ''), 'kolom_gaspol' => $jenis['kolomGaspol'],
        ], $p, sekarangIsoTiang()));
        hartekAudit($pdo, $p, 'HARTEK_PEKERJAAN_SIMPAN', $kode, $jenis['nama']);
        return ['pekerjaanId' => $id, 'kodePekerjaan' => $kode, 'pekerjaan' => $jenis['nama'], 'jenisId' => $jenis['jenisId'], 'kolomGaspol' => $jenis['kolomGaspol']];
    });
}

/** Pekerjaan sudah tercatat dari WO (tindak lanjut TERCATAT, tl_id sama atau ada di rincian JSON) = terkunci. */
function hartekPekerjaanDariWo(PDO $pdo, string $id): bool
{
    $q = $pdo->query("SELECT tl_id, rincian FROM ins_tindak_lanjut WHERE status = 'TERCATAT'");
    foreach ($q->fetchAll() as $x) {
        if ((string)$x['tl_id'] === $id) return true;
        $r = teks($x['rincian'] ?? null) !== '' ? json_decode((string)$x['rincian'], true) : null;
        foreach ((is_array($r) ? ($r['pekerjaan'] ?? []) : []) as $pk) if ((string)($pk['id'] ?? '') === $id) return true;
    }
    return false;
}

function aksiUbahPekerjaanHartek(array $data, array $tiket): array
{
    $p = hartekWajibPetugas($tiket);
    $d = hartekValidasi($data, [
        'pekerjaanId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0], 'jenisId' => ['t' => 'teks', 'maks' => 60],
        'pekerjaan' => ['t' => 'teks', 'maks' => 200], 'jumlahPekerjaan' => ['t' => 'angka', 'wajib' => true, 'min' => 0, 'max' => 999999], 'satuanPekerjaan' => ['t' => 'teks', 'maks' => 30],
    ]);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $pk = hartekIndukMilikTim($pdo, 'ins_hartek_pekerjaan', 'pekerjaan_id', $d['pekerjaanId'], $p, 'pekerjaan');
        if (hartekPekerjaanDariWo($pdo, $d['pekerjaanId'])) throw hartekGalat('TERKUNCI_WO', (string)$pk['kode_pekerjaan']);
        if ((int)$pk['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['pekerjaanId']);
        $u = ['jumlah_pekerjaan' => $d['jumlahPekerjaan'], 'timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $p['userId']];
        $hasil = ['pekerjaanId' => $d['pekerjaanId'], 'kodePekerjaan' => (string)$pk['kode_pekerjaan'], 'revision' => (int)$d['revision'] + 1];
        if (isset($d['jenisId']) || isset($d['pekerjaan'])) {
            $jenis = hartekJenisPekerjaan($pdo, $d['jenisId'] ?? null, $d['pekerjaan'] ?? null, hartekJenisMasterPg($pk['jenis_pekerjaan']) ?? '');
            $u['pekerjaan'] = $jenis['nama'];
            $u['jenis_id'] = $jenis['jenisId'];
            $u['satuan_pekerjaan'] = $jenis['satuan'] !== '' ? $jenis['satuan'] : ($d['satuanPekerjaan'] ?? teks($pk['satuan_pekerjaan']));
            $u['kolom_gaspol'] = $jenis['kolomGaspol'];
            $hasil += ['pekerjaan' => $jenis['nama'], 'jenisId' => $jenis['jenisId'], 'satuanPekerjaan' => $u['satuan_pekerjaan'], 'kolomGaspol' => $jenis['kolomGaspol']];
        }
        hartekUbah($pdo, 'ins_hartek_pekerjaan', 'pekerjaan_id', $d['pekerjaanId'], $u, (int)$d['revision']);
        hartekAudit($pdo, $p, 'HARTEK_PEKERJAAN_UBAH', (string)$pk['kode_pekerjaan'], implode(', ', array_keys($u)));
        return $hasil;
    });
}

/* ===== material, grounding, pemerataan ===== */

function aksiSimpanMaterialHartek(array $data, array $tiket): array
{
    $p = hartekWajibPetugas($tiket);
    $d = hartekValidasi($data, [
        'pekerjaanId' => ['t' => 'uuid', 'wajib' => true], 'materialId' => ['t' => 'teks', 'maks' => 60], 'material' => ['t' => 'teks', 'maks' => 200],
        'jumlah' => ['t' => 'angka', 'wajib' => true, 'min' => 0, 'max' => 999999], 'satuan' => ['t' => 'teks', 'maks' => 30],
        'kepemilikan' => ['t' => 'teks', 'wajib' => true, 'maks' => 60], 'idBaris' => ['t' => 'uuid'],
    ]);
    if (!isset($d['materialId']) && !isset($d['material'])) throw hartekGalat('FIELD_WAJIB', 'materialId');
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $ulang = hartekBarisUlang($pdo, 'ins_hartek_material', 'material_id', $d['idBaris'] ?? null, $p);
        if ($ulang) return ['materialId' => (string)$ulang['material_id'], 'kodeMaterial' => (string)$ulang['kode_material'], 'duplikat' => true];
        $pk = hartekIndukMilikTim($pdo, 'ins_hartek_pekerjaan', 'pekerjaan_id', $d['pekerjaanId'], $p, 'pekerjaan');
        $master = null;
        foreach (hartekMaterialUntukTim($pdo, $p['timId']) as $r) {
            if (trim((string)($r['nama_material'] ?? '')) === '') continue;
            $cocok = isset($d['materialId']) ? (string)$r['material_id'] === $d['materialId'] : strtolower(trim((string)$r['nama_material'])) === strtolower(trim($d['material']));
            if ($cocok) { $master = $r; break; }
        }
        if ($master === null) throw hartekGalat('MATERIAL_TIDAK_VALID', (string)($d['materialId'] ?? $d['material']));
        $milik = trim($d['kepemilikan']);
        $daftar = hartekDaftarNama($pdo, 'db_Kepemilikan_Material', ['kepemilikan', 'nama_kepemilikan', 'nama'], 'kepemilikan_id', 'kepemilikanId', 'nama');
        if ($daftar) {
            $cocokM = null;
            foreach ($daftar as $x) if (strtolower($x['nama']) === strtolower($milik) || $x['kepemilikanId'] === $milik) { $cocokM = $x; break; }
            if ($cocokM === null) throw hartekGalat('KEPEMILIKAN_TIDAK_VALID', $milik);
            $milik = $cocokM['nama'];
        }
        $awalan = $pk['kode_pekerjaan'] . '-MAT.';
        $kode = $awalan . hartekUrutKode($pdo, 'ins_hartek_material', 'kode_material', $awalan);
        $id = $d['idBaris'] ?? uuidV4();
        hartekSimpan($pdo, 'ins_hartek_material', hartekAuditKolom([
            'material_id' => $id, 'kode_material' => $kode, 'pekerjaan_id' => $pk['pekerjaan_id'], 'kode_pekerjaan' => $pk['kode_pekerjaan'], 'pg_id' => $pk['pg_id'],
            'header_id' => $pk['header_id'], 'kode_header' => $pk['kode_header'], 'tim_id' => $p['timId'], 'tanggal' => hartekTanggal($pdo, $pk),
            'material' => trim((string)$master['nama_material']), 'master_material_id' => (string)($master['material_id'] ?? ''), 'jumlah' => $d['jumlah'],
            'satuan' => teks($master['satuan'] ?? null) !== '' ? teks($master['satuan']) : ($d['satuan'] ?? ''), 'kepemilikan' => $milik,
        ], $p, sekarangIsoTiang()));
        hartekAudit($pdo, $p, 'HARTEK_MATERIAL_SIMPAN', $kode, trim((string)$master['nama_material']));
        return ['materialId' => $id, 'kodeMaterial' => $kode];
    });
}

function hartekGroundingBoleh(string $nama): bool
{
    return str_contains(strtolower($nama), 'grounding');
}

/** Nama peralatan hasil grounding dari lokasi: Jaringan = nama switching dari section; Gardu = nomor gardu; selain itu isian. */
function hartekNamaPeralatan(string $jenisPg, string $section, string $noGardu, string $isian): string
{
    $j = strtolower(trim($jenisPg));
    if ($j === 'jaringan') {
        $s = trim($section);
        $i = strpos($s, ' - ');
        $sw = trim($i === false ? $s : substr($s, 0, $i));
        return $sw !== '' ? $sw : trim($isian);
    }
    if ($j === 'gardu') return strtoupper(trim($noGardu !== '' ? $noGardu : $isian));
    return trim($isian !== '' ? $isian : $noGardu);
}

function aksiSimpanGroundingHartek(array $data, array $tiket): array
{
    $p = hartekWajibPetugas($tiket);
    $foto = $data['foto'] ?? null;
    unset($data['foto']);
    $d = hartekValidasi($data, [
        'pekerjaanId' => ['t' => 'uuid', 'wajib' => true], 'jenisPeralatan' => ['t' => 'teks', 'wajib' => true, 'maks' => 80], 'namaPeralatan' => ['t' => 'teks', 'maks' => 120],
        'kondisiTanah' => ['t' => 'teks', 'maks' => 120], 'hasilSebelum' => ['t' => 'angka', 'min' => 0, 'max' => 99999], 'hasilSesudah' => ['t' => 'angka', 'min' => 0, 'max' => 99999],
        'idBaris' => ['t' => 'uuid'],
    ]);
    $fotoSiap = hartekBacaFoto($foto, 'HGROUND');
    $pdo = db();
    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $fotoSiap): array {
        $ulang = hartekBarisUlang($pdo, 'ins_hartek_grounding', 'grounding_id', $d['idBaris'] ?? null, $p);
        if ($ulang) return ['groundingId' => (string)$ulang['grounding_id'], 'kodeGrounding' => (string)$ulang['kode_grounding'], 'duplikat' => true];
        $pk = hartekIndukMilikTim($pdo, 'ins_hartek_pekerjaan', 'pekerjaan_id', $d['pekerjaanId'], $p, 'pekerjaan');
        if (!hartekGroundingBoleh((string)$pk['pekerjaan'])) throw hartekGalat('PEKERJAAN_TIDAK_SESUAI', 'grounding hanya untuk pekerjaan Grounding');
        $hanyaSesudah = hartekGroundingBoleh((string)$pk['pekerjaan']) && str_contains(strtolower((string)$pk['pekerjaan']), 'pasang');
        if (!isset($d['hasilSesudah'])) throw hartekGalat('FIELD_WAJIB', 'hasilSesudah');
        if (!$hanyaSesudah && !isset($d['hasilSebelum'])) throw hartekGalat('FIELD_WAJIB', 'hasilSebelum');
        if ($hanyaSesudah && isset($fotoSiap['SEBELUM'])) throw hartekGalat('PEKERJAAN_TIDAK_SESUAI', 'pasang grounding hanya foto sesudah');
        $alat = trim($d['jenisPeralatan']);
        $daftar = hartekDaftarNama($pdo, 'db_jenis_peralatan', ['jenis_peralatan', 'nama_peralatan', 'nama'], 'peralatan_id', 'peralatanId', 'nama');
        if ($daftar) {
            $cocok = null;
            foreach ($daftar as $x) if (strtolower($x['nama']) === strtolower($alat) || $x['peralatanId'] === $alat) { $cocok = $x; break; }
            if ($cocok === null) throw hartekGalat('JENIS_PERALATAN_TIDAK_VALID', $alat);
            $alat = $cocok['nama'];
        }
        $awalan = $pk['kode_pekerjaan'] . '-GND.';
        $kode = $awalan . hartekUrutKode($pdo, 'ins_hartek_grounding', 'kode_grounding', $awalan);
        $id = $d['idBaris'] ?? uuidV4();
        hartekSimpan($pdo, 'ins_hartek_grounding', hartekAuditKolom([
            'grounding_id' => $id, 'kode_grounding' => $kode, 'pekerjaan_id' => $pk['pekerjaan_id'], 'kode_pekerjaan' => $pk['kode_pekerjaan'], 'kode_pg' => $pk['kode_pg'], 'pg_id' => $pk['pg_id'],
            'header_id' => $pk['header_id'], 'kode_header' => $pk['kode_header'], 'tim_id' => $p['timId'], 'tanggal' => hartekTanggal($pdo, $pk), 'jenis_peralatan' => $alat,
            'nama_peralatan' => hartekNamaPeralatan((string)$pk['jenis_pekerjaan'], (string)$pk['section'], (string)$pk['no_gardu'], $d['namaPeralatan'] ?? ''),
            'kondisi_tanah' => $d['kondisiTanah'] ?? '', 'hasil_sebelum' => $hanyaSesudah ? null : $d['hasilSebelum'], 'hasil_sesudah' => $d['hasilSesudah'],
        ], $p, sekarangIsoTiang()));
        hartekAudit($pdo, $p, 'HARTEK_GROUNDING_SIMPAN', $kode, $alat);
        $hasil = ['groundingId' => $id, 'kodeGrounding' => $kode];
        if ($fotoSiap) $hasil['foto'] = hartekSimpanFoto($pdo, 'HGROUND', $id, (string)$pk['kode_header'], $fotoSiap, $dibuat);
        return $hasil;
    });
}

function aksiSimpanPemerataanHartek(array $data, array $tiket): array
{
    $p = hartekWajibPetugas($tiket);
    $foto = $data['foto'] ?? null;
    unset($data['foto']);
    $arus = ['t' => 'angka', 'min' => 0, 'max' => 99999];
    $d = hartekValidasi($data, ['pekerjaanId' => ['t' => 'uuid', 'wajib' => true], 'alamat' => ['t' => 'teks', 'maks' => 200], 'sebR' => $arus, 'sebS' => $arus, 'sebT' => $arus,
        'sesR' => $arus, 'sesS' => $arus, 'sesT' => $arus, 'idBaris' => ['t' => 'uuid']]);
    $fotoSiap = hartekBacaFoto($foto, 'HPEMERATA');
    $pdo = db();
    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $fotoSiap): array {
        $ulang = hartekBarisUlang($pdo, 'ins_hartek_pemerataanbeban', 'pemerataan_id', $d['idBaris'] ?? null, $p);
        if ($ulang) return ['pemerataanId' => (string)$ulang['pemerataan_id'], 'kodePemerataan' => (string)$ulang['kode_pemerataan'], 'duplikat' => true];
        $pk = hartekIndukMilikTim($pdo, 'ins_hartek_pekerjaan', 'pekerjaan_id', $d['pekerjaanId'], $p, 'pekerjaan');
        if (!in_array(strtolower(trim((string)$pk['pekerjaan'])), HARTEK_PEMERATAAN_JENIS, true)) throw hartekGalat('PEKERJAAN_TIDAK_SESUAI', 'pemerataan hanya untuk Pemerataan / Pembagian Beban Gardu');
        $awalan = $pk['kode_pekerjaan'] . '-PMR.';
        $kode = $awalan . hartekUrutKode($pdo, 'ins_hartek_pemerataanbeban', 'kode_pemerataan', $awalan);
        $id = $d['idBaris'] ?? uuidV4();
        hartekSimpan($pdo, 'ins_hartek_pemerataanbeban', hartekAuditKolom([
            'pemerataan_id' => $id, 'kode_pemerataan' => $kode, 'pekerjaan_id' => $pk['pekerjaan_id'], 'kode_pekerjaan' => $pk['kode_pekerjaan'], 'kode_pg' => $pk['kode_pg'],
            'penyulang' => $pk['penyulang'], 'section' => $pk['section'], 'no_gardu' => $pk['no_gardu'], 'pg_id' => $pk['pg_id'], 'header_id' => $pk['header_id'],
            'kode_header' => $pk['kode_header'], 'tim_id' => $p['timId'], 'tanggal' => hartekTanggal($pdo, $pk), 'alamat' => $d['alamat'] ?? '',
            'seb_r' => $d['sebR'] ?? null, 'seb_s' => $d['sebS'] ?? null, 'seb_t' => $d['sebT'] ?? null, 'ses_r' => $d['sesR'] ?? null, 'ses_s' => $d['sesS'] ?? null, 'ses_t' => $d['sesT'] ?? null,
        ], $p, sekarangIsoTiang()));
        hartekAudit($pdo, $p, 'HARTEK_PEMERATAAN_SIMPAN', $kode, (string)$pk['pekerjaan']);
        $hasil = ['pemerataanId' => $id, 'kodePemerataan' => $kode];
        if ($fotoSiap) $hasil['foto'] = hartekSimpanFoto($pdo, 'HPEMERATA', $id, (string)$pk['kode_header'], $fotoSiap, $dibuat);
        return $hasil;
    });
}

/* ===== dokumen harian ===== */

/** Dokumen satu laporan Hartek (bentuk getHartekHarian). */
function hartekDokumen(PDO $pdo, array $h, string $tanggal): array
{
    $id = (string)$h['header_id'];
    $pk = hartekPerHeader($pdo, 'ins_hartek_pekerjaan', $id);
    $mt = hartekPerHeader($pdo, 'ins_hartek_material', $id);
    $gr = hartekPerHeader($pdo, 'ins_hartek_grounding', $id);
    $pm = hartekPerHeader($pdo, 'ins_hartek_pemerataanbeban', $id);
    $objek = [];
    foreach (hartekPerHeader($pdo, 'ins_hartek_penyulanggardu', $id) as $pg) {
        $pekerjaan = [];
        foreach (array_filter($pk, fn ($x) => (string)$x['pg_id'] === (string)$pg['pg_id']) as $x) {
            $kg = hartekKolomGaspol($x['kolom_gaspol']);
            $pid = (string)$x['pekerjaan_id'];
            $pekerjaan[] = [
                'pekerjaanId' => $pid, 'kodePekerjaan' => (string)$x['kode_pekerjaan'], 'pekerjaan' => teks($x['pekerjaan']), 'jenisId' => teks($x['jenis_id']),
                'jumlahPekerjaan' => ns($x['jumlah_pekerjaan']), 'satuanPekerjaan' => teks($x['satuan_pekerjaan']), 'revision' => hartekRev($x['revision']),
                'kolomGaspol' => $kg, 'labelGaspol' => $kg !== '' ? HARTEK_KOLOM_GASPOL[$kg] : '',
                'material' => array_values(array_map(fn ($m) => ['idBaris' => (string)$m['material_id'], 'kodeMaterial' => (string)$m['kode_material'], 'masterMaterialId' => teks($m['master_material_id']),
                    'material' => (string)$m['material'], 'jumlah' => ns($m['jumlah']), 'satuan' => teks($m['satuan']), 'kepemilikan' => teks($m['kepemilikan'])],
                    array_filter($mt, fn ($m) => (string)$m['pekerjaan_id'] === $pid))),
                'grounding' => array_values(array_map(fn ($g) => ['idBaris' => (string)$g['grounding_id'], 'kodeGrounding' => (string)$g['kode_grounding'], 'jenisPeralatan' => teks($g['jenis_peralatan']),
                    'namaPeralatan' => teks($g['nama_peralatan']), 'kondisiTanah' => teks($g['kondisi_tanah']), 'hasilSebelum' => ns($g['hasil_sebelum']), 'hasilSesudah' => ns($g['hasil_sesudah'])]
                    + hartekFotoBaris($pdo, 'HGROUND', (string)$g['grounding_id'], $g), array_filter($gr, fn ($g) => (string)$g['pekerjaan_id'] === $pid))),
                'pemerataan' => array_values(array_map(fn ($q) => ['idBaris' => (string)$q['pemerataan_id'], 'kodePemerataan' => (string)$q['kode_pemerataan'], 'noGardu' => teks($q['no_gardu']),
                    'alamat' => teks($q['alamat']), 'sebR' => ns($q['seb_r']), 'sebS' => ns($q['seb_s']), 'sebT' => ns($q['seb_t']), 'sesR' => ns($q['ses_r']), 'sesS' => ns($q['ses_s']), 'sesT' => ns($q['ses_t'])]
                    + hartekFotoBaris($pdo, 'HPEMERATA', (string)$q['pemerataan_id'], $q), array_filter($pm, fn ($q) => (string)$q['pekerjaan_id'] === $pid))),
            ];
        }
        $objek[] = [
            'pgId' => (string)$pg['pg_id'], 'kodePg' => (string)$pg['kode_pg'], 'jenisPekerjaan' => teks($pg['jenis_pekerjaan']), 'penyulang' => teks($pg['penyulang']),
            'section' => teks($pg['section']), 'noGardu' => teks($pg['no_gardu']), 'daerah' => teks($pg['daerah']), 'jumlahGawang' => ns($pg['jumlah_gawang']),
            'koordinat' => teks($pg['koordinat']), 'revision' => hartekRev($pg['revision']), 'pekerjaan' => $pekerjaan,
        ];
    }
    return ['tanggal' => $tanggal, 'header' => [
        'headerId' => $id, 'kodeHeader' => (string)$h['kode_header'], 'hari' => teks($h['hari']), 'revision' => hartekRev($h['revision']),
        'koordinatAwal' => teks($h['koordinat_awal']), 'koordinatAkhir' => teks($h['koordinat_akhir']), 'kmAwal' => ns($h['km_awal']), 'kmAkhir' => ns($h['km_akhir']), 'kendala' => teks($h['kendala']),
    ], 'objek' => $objek];
}

function aksiGetHartekHarian(array $data, array $tiket): array
{
    $p = hartekWajibPetugas($tiket);
    $d = hartekValidasi($data, ['tanggal' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/']]);
    $tanggal = $d['tanggal'] ?? hartekHariIni();
    $pdo = db();
    $q = $pdo->prepare('SELECT * FROM ins_hartek_header WHERE tim_id = ? ORDER BY urut');
    $q->execute([$p['timId']]);
    foreach ($q->fetchAll() as $h) {
        if (hartekTanggal($pdo, $h) === $tanggal && teks($h['status']) === 'AKTIF') return hartekDokumen($pdo, $h, $tanggal);
    }
    return ['tanggal' => $tanggal, 'header' => null, 'objek' => []];
}

/* ===== registri ===== */

return [
    'getJaringanHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetJaringanHartek'],
    'buatHeaderHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiBuatHeaderHartek'],
    'ubahHeaderHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahHeaderHartek'],
    'getJenisPekerjaanHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetJenisPekerjaanHartek'],
    'getMaterialHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetMaterialHartek'],
    'simpanPgHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanPgHartek'],
    'simpanPekerjaanHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanPekerjaanHartek'],
    'ubahPekerjaanHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahPekerjaanHartek'],
    'simpanMaterialHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanMaterialHartek'],
    'simpanGroundingHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanGroundingHartek'],
    'simpanPemerataanHartek' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanPemerataanHartek'],
    'getHartekHarian' => ['menu' => 'OPS_HARTEK_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetHartekHarian'],
];
