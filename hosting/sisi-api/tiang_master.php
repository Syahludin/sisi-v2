<?php
/**
 * 9 Des 2026 (Ketua): master data dropdown yang bisa diolah dari halaman Pengaturan web.
 * Berisi daftar putih master, normalisasi nama, dan pembuat kunci. Tanpa koneksi DB supaya bisa diuji sebagai teks.
 * Dimuat oleh tiangAksi() (tiang_lib.php) lewat tiang_aksi_baca.php / tiang_aksi_tulis.php.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

/**
 * tabel  : nama tabel MySQL
 * kunci  : kolom kunci utama (id)
 * nama   : kolom yang tampil sebagai pilihan
 * prefix : awalan kunci baru
 * extra  : kolom tambahan yang boleh diisi dari web
 * urut   : punya kolom urutan?
 */
const MASTER_TIANG = [
    'ukuran' => [
        'tabel' => 'tiang_ukuran', 'kunci' => 'ukuran_id', 'nama' => 'nama', 'prefix' => 'U', 'urut' => true,
        'label' => 'Ukuran tiang', 'extra' => ['keterangan'],
    ],
    'konstruksi' => [
        'tabel' => 'tiang_konstruksi', 'kunci' => 'konstruksi_id', 'nama' => 'nama', 'prefix' => 'K', 'urut' => true,
        'label' => 'Konstruksi', 'extra' => ['kode', 'keterangan', 'susunan', 'gmd_m'],
        // 9 Des 2026: konstruksiId divalidasi server sebagai UUID (skema simpanVerifikasiTiang), jadi kunci baru = UUID v4
        'uuid' => true,
    ],
    'jaringan' => [
        'tabel' => 'tiang_jaringan', 'kunci' => 'section_id', 'nama' => 'penyulang', 'prefix' => 'S', 'urut' => true,
        'label' => 'Section / penyulang', 'extra' => ['section', 'parent_section_id'],
    ],
    'peralatan' => [
        'tabel' => 'db_jenis_peralatan', 'kunci' => 'peralatan_id', 'nama' => 'jenis_peralatan', 'prefix' => 'P', 'urut' => false,
        'label' => 'Peralatan jaringan', 'extra' => ['tingkat', 'dipakai', 'keterangan'],
    ],
];

const MASTER_TINGKAT = ['TIANG', 'PENYULANG', 'GARDU'];
const MASTER_DIPAKAI = ['INSJAR', 'HARTEK', 'KEDUANYA'];

function masterDef(string $k): array
{
    if (!isset(MASTER_TIANG[$k])) throw new TiangGalat(422, 'MASTER_TABEL_TIDAK_DIKENAL');
    return MASTER_TIANG[$k] + ['kode' => $k];
}

/** Nama master: trim + rapatkan spasi ganda (tanpa mengubah huruf). */
function normalNamaMaster($v): string
{
    $s = trim((string)$v);
    return preg_replace('/\s+/u', ' ', $s) ?? $s;
}

/** Nama peralatan bisa datang dengan beberapa nama kolom; ambil yang pertama berisi. */
function namaPeralatanMaster(array $r): string
{
    foreach (['jenis_peralatan', 'nama_peralatan', 'nama'] as $k) {
        $v = normalNamaMaster($r[$k] ?? '');
        if ($v !== '') return $v;
    }
    return '';
}

/** Nama baris menurut definisi master (peralatan punya kolom cadangan). */
function namaBarisMaster(string $master, array $r): string
{
    if ($master === 'peralatan') return namaPeralatanMaster($r);
    $def = masterDef($master);
    return normalNamaMaster($r[$def['nama']] ?? '');
}

/** Apakah [nama] sudah dipakai baris lain (tanpa beda huruf besar/kecil). [kunciAbaikan] = baris yang sedang diubah. */
function namaMasterDobel(array $rows, string $nama, string $kunciAbaikan = ''): bool
{
    $cari = mb_strtolower(normalNamaMaster($nama));
    foreach ($rows as $r) {
        $kunci = (string)($r['kunci'] ?? '');
        if ($kunci !== '' && $kunci === $kunciAbaikan) continue;
        if (mb_strtolower(normalNamaMaster($r['nama'] ?? '')) === $cari) return true;
    }
    return false;
}

/** UUID v4 untuk master yang kuncinya divalidasi sebagai uuid (konstruksi). */
function uuidMaster(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);   // versi 4
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);   // varian 10xx
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

/** Kunci baru: prefix + 4 digit nomor berikut (U0007). Unik terhadap semua kunci yang ada. */
function kunciMasterBaru(string $prefix, array $kunciAda): string
{
    $maks = 0;
    foreach ($kunciAda as $k) {
        $k = (string)$k;
        if (preg_match('/^' . preg_quote($prefix, '/') . '(\d+)$/', $k, $m)) $maks = max($maks, (int)$m[1]);
    }
    $n = $maks + 1;
    while (in_array($prefix . str_pad((string)$n, 4, '0', STR_PAD_LEFT), $kunciAda, true)) $n++;
    return $prefix . str_pad((string)$n, 4, '0', STR_PAD_LEFT);
}

/** Nilai kolom tambahan menurut jenis master; [] = bukan kolom master ini. */
function nilaiEkstraMaster(string $master, string $kolom, $v)
{
    $def = masterDef($master);
    if (!in_array($kolom, $def['extra'], true)) return null;
    if ($kolom === 'tingkat') {
        $t = strtoupper(normalNamaMaster($v));
        if ($t === '') return '';
        if (!in_array($t, MASTER_TINGKAT, true)) throw new TiangGalat(422, 'MASTER_NILAI_TIDAK_VALID');
        return $t;
    }
    if ($kolom === 'dipakai') {
        $t = strtoupper(normalNamaMaster($v));
        if ($t === '') return '';
        if (!in_array($t, MASTER_DIPAKAI, true)) throw new TiangGalat(422, 'MASTER_NILAI_TIDAK_VALID');
        return $t;
    }
    $s = normalNamaMaster($v);
    return mb_substr($s, 0, 200);
}
