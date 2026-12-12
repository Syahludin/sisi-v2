<?php
/**
 * Modul inspeksi gardu / jaringan, hartek, temuan, dan WO di Hostinger
 * (docs/superpowers/specs/2026-11-25-inspeksi-hartek-hostinger-design.md): pustaka bersama inspeksi.php.
 * Skema ins_* (nama kolom = header tab Apps Script, tanpa kolom nomor, diganti urut). Pustaka umum (tiket, galat, rem laju, foto, operasi
 * idempoten, audit, pencabutan akun) dipakai dari tiang_lib.php: tabel tiang_op / tiang_foto / tiang_audit / tiang_cabut / tiang_laju
 * bersifat umum (pemilik foto dibedakan kolom `pemilik`), jadi tidak diduplikasi.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/tiang_lib.php';
require_once __DIR__ . '/inspeksi_kolom.php';

// 4 Des 2026: versi 4 = tabel ins_jar_km (dicabut di H11; tabel lama di server tidak di-DROP)
// 4 Des 2026 (malam): versi 5 = kolom tier di ins_jar_header (satu header per Tier). Versi harus naik, kalau tidak ALTER TABLE ADD COLUMN tidak pernah berjalan.
// 10 Des 2026: versi 6 = kolom foto_tl_sebelum/pekerjaan/sesudah_file_id di ins_temuan (foto tindak lanjut ke salinan Sheet)
const SKEMA_INSPEKSI_VERSI = '6';
const INSPEKSI_BODY_MAKS = TIANG_BODY_MAKS;

const INSPEKSI_DOUBLE = ['lat', 'lng', 'lat_awal', 'lng_awal', 'lat_akhir', 'lng_akhir', 'jumlah', 'jumlah_pekerjaan', 'jumlah_temuan', 'jumlah_temuan_lanjutan',
    'jumlah_gawang', 'total_tiang', 'km_awal', 'km_akhir', 'hasil_sebelum', 'hasil_sesudah', 'seb_r', 'seb_s', 'seb_t', 'ses_r', 'ses_s', 'ses_t',
    // 3 Des 2026: inspeksi per tiang (ins_tiang*) dan panjang realisasi
    'panjang_km', 'akurasi_m', 'urutan_jalur', 'urutan_inspeksi', 'jumlah_item_baik', 'jumlah_item_temuan', 'jumlah_item_tidak_dicek', 'jumlah_temuan_baru',
    'jumlah_temuan_terbuka', 'jumlah_titik_suhu', 'jumlah_waspada', 'jumlah_kritis', 'beban_a', 'suhu_c', 'acuan_c', 'dt_c', 'dt_waspada_c', 'dt_kritis_c',
    'jarak_dari_tiang_m', 'titik_ke'];
const INSPEKSI_TEKS_PANJANG = ['wa_text', 'kendala', 'deskripsi', 'catatan', 'catatan_admin', 'rincian', 'foto_meta', 'tindak_lanjut', 'keterangan_tindak_lanjut',
    'pekerjaan', 'pekerjaan_lainnya', 'alamat', 'bantu', 'keterangan', 'alasan_tidak_ditemukan'];

/** Tipe kolom: id (*_id selain foto_*) VARCHAR(40); *_link VARCHAR(255); waktu / tanggal VARCHAR(30); angka tertentu DOUBLE; revision INT; teks panjang TEXT; selebihnya VARCHAR(120). */
function tipeKolomIns(string $k, bool $mysql): string
{
    if ($k === 'revision' || $k === 'urut') return 'INT';
    if (in_array($k, INSPEKSI_DOUBLE, true)) return 'DOUBLE';
    if ($k === 'kapasitas_kva' || preg_match('/^(lwbp|wbp)_(tegangan|beban|pembebanan|persentase|ketidakseimbangan)/', $k)) return 'DOUBLE';
    if (in_array($k, INSPEKSI_TEKS_PANJANG, true)) return 'TEXT';
    if (str_ends_with($k, '_link')) return 'VARCHAR(255)';
    if ($k === 'tanggal' || str_starts_with($k, 'timestamp') || str_starts_with($k, 'waktu') || str_ends_with($k, '_waktu') || str_ends_with($k, '_pada')) return 'VARCHAR(30)';
    if (str_ends_with($k, '_id') && !str_starts_with($k, 'foto_')) return 'VARCHAR(40)';
    return 'VARCHAR(120)';
}

/** Kolom DB yang boleh diisi dari sheet / form untuk satu tabel (urut = urutan baris, diisi sistem). */
function kolomIns(string $tabel): array
{
    return INSPEKSI_KOLOM[$tabel];
}

/** Tabel ins_* dibuat bila belum ada (versi tercatat di sinkron_info supaya DDL tidak diulang). */
function skemaInspeksi(PDO $pdo): void
{
    $q = $pdo->prepare('SELECT isi FROM sinkron_info WHERE modul = ?');
    $q->execute(['skema_inspeksi']);
    if ($q->fetchColumn() === SKEMA_INSPEKSI_VERSI) return;
    $mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $akhir = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $indeks = [
        'ins_hartek_header' => [['kode_header'], ['tanggal'], ['tim_id']],
        'ins_hartek_penyulanggardu' => [['header_id']], 'ins_hartek_pekerjaan' => [['pg_id'], ['header_id']], 'ins_hartek_material' => [['pekerjaan_id']],
        'ins_hartek_grounding' => [['pekerjaan_id']], 'ins_hartek_pemerataanbeban' => [['pekerjaan_id']],
        'ins_jar_header' => [['kode_header'], ['tanggal'], ['tim_id']], 'ins_jar_realisasi' => [['header_id']],
        'ins_tiang' => [['realisasi_id'], ['tiang_id'], ['tanggal'], ['kode_tiang_realisasi']], 'ins_tiang_item' => [['tiang_realisasi_id']], 'ins_tiang_suhu' => [['tiang_realisasi_id']],
        'ins_du_header' => [['kode_header'], ['tanggal'], ['tim_id']], 'ins_du_realisasi' => [['header_id'], ['gardu_id']], 'ins_du_pengukuran' => [['realisasi_id']],
        'ins_temuan' => [['kode_temuan'], ['tanggal'], ['status'], ['status_wo'], ['tim_tindak_lanjut_id'], ['realisasi_id']],
        'ins_tindak_lanjut' => [['kode_temuan'], ['temuan_id'], ['tim_id']],
        'ins_wo_riwayat' => [['kode_temuan']], 'ins_wo_ganda' => [['kode_temuan']],
    ];
    foreach (INSPEKSI_KOLOM as $tabel => $kolom) {
        $def = [];
        foreach ($kolom as $k) $def[] = "$k " . tipeKolomIns($k, $mysql) . ($k === INSPEKSI_KUNCI[$tabel] ? ' NOT NULL' : ' NULL');
        $def[] = 'urut INT NOT NULL DEFAULT 0';
        $def[] = 'PRIMARY KEY (' . INSPEKSI_KUNCI[$tabel] . ')';
        $inline = [];
        foreach ($indeks[$tabel] ?? [] as $i) {
            if (array_diff($i, $kolom) === []) $inline[] = 'INDEX ix_' . $tabel . '_' . implode('_', $i) . ' (' . implode(', ', $i) . ')';
        }
        $pdo->exec("CREATE TABLE IF NOT EXISTS $tabel (" . implode(', ', array_merge($def, $mysql ? $inline : [])) . ")$akhir");
        $ada = $mysql ? $pdo->query("SHOW COLUMNS FROM $tabel")->fetchAll(PDO::FETCH_COLUMN, 0) : $pdo->query("PRAGMA table_info($tabel)")->fetchAll(PDO::FETCH_COLUMN, 1);
        foreach ($kolom as $k) {
            if (!in_array($k, $ada, true)) $pdo->exec("ALTER TABLE $tabel ADD COLUMN $k " . tipeKolomIns($k, $mysql) . ' NULL');
        }
        if (!$mysql) foreach ($indeks[$tabel] ?? [] as $i) {
            if (array_diff($i, $kolom) === []) $pdo->exec('CREATE INDEX IF NOT EXISTS ix_' . $tabel . '_' . implode('_', $i) . " ON $tabel (" . implode(', ', $i) . ')');
        }
    }
    // salinan master (tim, gardu, user, jenis temuan, ...) yang diisi Apps Script: validasi PHP membaca dari sini
    $pdo->exec('CREATE TABLE IF NOT EXISTS ins_salinan_master (tabel VARCHAR(40) NOT NULL, kunci VARCHAR(80) NOT NULL, data MEDIUMTEXT NOT NULL,'
        . ' diubah_pada VARCHAR(30) NOT NULL, PRIMARY KEY (tabel, kunci))' . $akhir);
    // jembatan realisasi WO ke ROW / Yandal (inspeksi_jembatan.php): bukan tabel Sheet, tidak ikut impor / tarik
    $pdo->exec('CREATE TABLE IF NOT EXISTS ins_jembatan (jembatan_id VARCHAR(40) NOT NULL, kode_temuan VARCHAR(120) NULL, temuan_id VARCHAR(40) NOT NULL, tl_id VARCHAR(40) NOT NULL,'
        . ' modul VARCHAR(10) NOT NULL, status VARCHAR(12) NOT NULL, percobaan INT NOT NULL DEFAULT 0, coba_lagi_setelah VARCHAR(30) NULL, galat VARCHAR(255) NULL, sesi TEXT NULL,'
        . ' dibuat_pada VARCHAR(30) NULL, diubah_pada VARCHAR(30) NULL, PRIMARY KEY (jembatan_id), UNIQUE (tl_id, modul))' . $akhir);
    $pdo->prepare('DELETE FROM sinkron_info WHERE modul = ?')->execute(['skema_inspeksi']);
    $pdo->prepare('INSERT INTO sinkron_info (modul, isi) VALUES (?, ?)')->execute(['skema_inspeksi', SKEMA_INSPEKSI_VERSI]);
}

/** Nilai sel sheet -> nilai kolom DB: kosong = NULL, angka untuk kolom DOUBLE / INT, selebihnya teks. */
function nilaiKolomIns(string $kolom, $v)
{
    if ($v === null || $v === '') return null;
    if (in_array($kolom, INSPEKSI_DOUBLE, true)) return angka($v);
    if ($kolom === 'revision' || $kolom === 'urut') { $n = angka($v); return $n === null ? null : (int)$n; }
    return is_bool($v) ? ($v ? 'TRUE' : 'FALSE') : (string)$v;
}

/**
 * Upsert baris sheet ke tabel ins_*. `urut` = baris['urut'] / baris['nomor'] bila ada, selain itu [urutAwal] + indeks.
 * Baris dengan kunci kosong dilewati (pemanggil sudah menyaringnya). Hasil = jumlah baris ditulis.
 */
function isiBarisIns(PDO $pdo, string $tabel, array $baris, int $urutAwal = 1): int
{
    if (!isset(INSPEKSI_KOLOM[$tabel])) throw new InvalidArgumentException("tabel $tabel");
    $kolom = array_merge(INSPEKSI_KOLOM[$tabel], ['urut']);
    $kunci = INSPEKSI_KUNCI[$tabel];
    $mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $ubah = array_values(array_diff($kolom, [$kunci]));
    $upsert = $mysql
        ? ' ON DUPLICATE KEY UPDATE ' . implode(', ', array_map(fn ($k) => "$k = VALUES($k)", $ubah))
        : " ON CONFLICT($kunci) DO UPDATE SET " . implode(', ', array_map(fn ($k) => "$k = excluded.$k", $ubah));
    $q = $pdo->prepare("INSERT INTO $tabel (" . implode(', ', $kolom) . ') VALUES (' . implode(', ', array_fill(0, count($kolom), '?')) . ')' . $upsert);
    $n = 0;
    foreach (array_values($baris) as $i => $b) {
        if (teks($b[$kunci] ?? null) === '') continue;
        $nilai = [];
        foreach ($kolom as $k) {
            $nilai[] = $k === 'urut' ? (int)(angka($b['urut'] ?? $b['nomor'] ?? null) ?? ($urutAwal + $i)) : nilaiKolomIns($k, $b[$k] ?? null);
        }
        $q->execute($nilai);
        $n++;
    }
    return $n;
}

/**
 * Pemilik foto di tiang_foto (kolom `pemilik` maks 12 karakter) -> tabel ins_*, kunci, kolom kode (nama berkas Drive <kode>_<SLOT>.jpg), dan awalan kolom foto per slot
 * (`<awalan>_file_id` diisi id Drive sesudah diarsip, `<awalan>_link` tautan Drive). Foto baru berada di server (tiang_foto) sampai diarsip.
 */
const INSPEKSI_FOTO = [
    'TEMUAN' => ['tabel' => 'ins_temuan', 'kunci' => 'temuan_id', 'kode' => 'kode_temuan', 'slot' => ['TEMUAN' => 'foto_temuan', 'TIANG' => 'foto_tiang']],
    'TL' => ['tabel' => 'ins_tindak_lanjut', 'kunci' => 'tl_id', 'kode' => 'kode_tl', 'slot' => ['SEBELUM' => 'foto_sebelum', 'PEKERJAAN' => 'foto_pekerjaan', 'SESUDAH' => 'foto_sesudah']],
    'HGROUND' => ['tabel' => 'ins_hartek_grounding', 'kunci' => 'grounding_id', 'kode' => 'kode_grounding', 'slot' => ['SEBELUM' => 'foto_sebelum', 'SESUDAH' => 'foto_sesudah']],
    'HPEMERATA' => ['tabel' => 'ins_hartek_pemerataanbeban', 'kunci' => 'pemerataan_id', 'kode' => 'kode_pemerataan', 'slot' => [
        'ARUS_R_SEBELUM' => 'foto_arus_r_sebelum', 'ARUS_S_SEBELUM' => 'foto_arus_s_sebelum', 'ARUS_T_SEBELUM' => 'foto_arus_t_sebelum',
        'ARUS_R_SESUDAH' => 'foto_arus_r_sesudah', 'ARUS_S_SESUDAH' => 'foto_arus_s_sesudah', 'ARUS_T_SESUDAH' => 'foto_arus_t_sesudah']],
    // 3 Des 2026: foto termal Inspeksi Tier 2 per titik ukur (wajib bila WASPADA / KRITIS); kunci suhu_id tetap saat menimpa titik yang sama
    'SUHU' => ['tabel' => 'ins_tiang_suhu', 'kunci' => 'suhu_id', 'kode' => 'kode_suhu', 'slot' => ['THERMAL' => 'foto_thermal']],
];

function daftarTabelInspeksi(): array
{
    return array_merge(array_keys(INSPEKSI_KOLOM), ['ins_salinan_master', 'ins_jembatan']);
}

/** Satu baris salinan master (data JSON -> array) atau null. */
function masterBaca(PDO $pdo, string $tabel, string $kunci): ?array
{
    $q = $pdo->prepare('SELECT data FROM ins_salinan_master WHERE tabel = ? AND kunci = ?');
    $q->execute([$tabel, $kunci]);
    $d = $q->fetchColumn();
    return is_string($d) ? (json_decode($d, true) ?: null) : null;
}

/**
 * Registri aksi inspeksi (sama bentuk dengan tiangAksi): nama => ['menu', 'ubah', 'petugas'?, 'fn'].
 * Modul memasang aksinya lewat berkas inspeksi_*.php yang mengembalikan array aksi.
 */
function inspeksiAksi(): array
{
    $aksi = [
        'inspeksiStatus' => ['menu' => ['OPS_HARTEK_INPUT', 'OPS_INSJAR_INPUT', 'OPS_INSDU_INPUT', 'OPS_INPUT_TEMUAN', 'OPS_PENERUSAN_WO', 'OPS_WO_TIM', 'OPS_KOREKSI_DATA'],
            'ubah' => false, 'petugas' => true, 'fn' => 'aksiInspeksiStatus'],
    ];
    foreach (['inspeksi_hartek.php', 'inspeksi_temuan.php', 'inspeksi_tiang.php', 'inspeksi_insdu.php', 'inspeksi_wo.php', 'inspeksi_koreksi.php', 'inspeksi_foto_zip.php', 'inspeksi_rekap.php'] as $berkas) {
        if (is_file(__DIR__ . '/' . $berkas)) $aksi = array_merge($aksi, require_once __DIR__ . '/' . $berkas);
    }
    return $aksi;
}

/** Jawaban berupa berkas: { tipe, nama, isi } atau { tipe, nama, berkas, hapus? } (berkas sementara dialirkan lalu dihapus). Mengakhiri permintaan. */
function kirimMentahInspeksi(array $m): void
{
    http_response_code(200);
    header('Content-Type: ' . $m['tipe']);
    header('Content-Disposition: attachment; filename="' . preg_replace('/[^0-9A-Za-z._-]/', '_', $m['nama']) . '"');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    if (isset($m['berkas'])) {
        header('Content-Length: ' . filesize($m['berkas']));
        readfile($m['berkas']);
        if (!empty($m['hapus'])) @unlink($m['berkas']);
    } else {
        header('Content-Length: ' . strlen($m['isi']));
        echo $m['isi'];
    }
    exit;
}

function aksiInspeksiStatus(array $d, array $tiket): array
{
    $pdo = db();
    $tabel = [];
    foreach (daftarTabelInspeksi() as $t) $tabel[$t] = (int)$pdo->query("SELECT COUNT(*) FROM $t")->fetchColumn();
    return ['versi' => API_VERSI, 'skema' => SKEMA_INSPEKSI_VERSI, 'env' => konfig()['env'] ?? '', 'tabel' => $tabel];
}
