<?php
/**
 * Aksi TULIS modul tiang. simpanVerifikasiTiang = port 99_Verifikasi_Tiang.js simpanVerifikasiTiang_ / isianSirkuit_ / bacaSirkuitKiriman_
 * (aturan bisnis sama), dengan perbedaan yang disetujui (rancangan S§8): semua masalah isian dikumpulkan sekaligus (422), tanpa kunci
 * global (transaksi per tiang), `revision` hanya diperiksa bila dikirim, `opId` membuat kirim ulang tidak menggandakan data.
 * Dimuat oleh tiangAksi() (tiang_lib.php).
 */
declare(strict_types=1);

require_once __DIR__ . '/tiang_master.php';

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const TIANG_STATUS = ['TERVERIFIKASI', 'PERLU_PERBAIKAN', 'TIDAK_DITEMUKAN'];
const TIANG_STATUS_DATA_AWAL = 'DATA_AWAL';   // data awal petugas, menunggu verifikasi admin (belum tampil di peta)
const TIANG_KATEGORI = ['SISIP', 'DOUBLE_GARDU', 'DOUBLE_KOOI', 'LAINNYA'];
const TIANG_DATA_AWAL_MENU = 'OPS_TIANG_DATA_AWAL';
const TIANG_SISI_JALAN = ['KIRI', 'KANAN'];
const TIANG_JENIS = ['BETON', 'BESI', 'KAYU'];
const TIANG_TOLERANSI_M = 10;
const TIANG_SIRKUIT_MAKS = 3;
const POLA_ID_TIANG = '/^[0-9A-Za-z._-]{1,40}$/';
/** Konstruksi: UUID dari impor spreadsheet ATAU kunci buatan menu Pengaturan web (mis. K0001). 9 Des 2026 (Ketua). */
const POLA_KONSTRUKSI_ID = '/^([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|[0-9A-Za-z_-]{1,40})$/i';
const POLA_OP_ID = '/^[0-9A-Za-z._:-]{6,64}$/';

/** Label isian sirkuit untuk pesan galat. */
const LABEL_SIRKUIT = [
    'penyulang' => 'Penyulang', 'posisi' => 'Posisi', 'konstruksiId' => 'Konstruksi', 'sectionId' => 'Section', 'segmenId' => 'Segmen',
    'indukTiangId' => 'Tiang Hulu', 'peranTitik' => 'Peran Titik', 'switchingId' => 'Switching Hulu', 'switchingDiTiang' => 'Switching di Tiang',
    'jenisKabel' => 'Jenis Kabel', 'ukuranMm2' => 'Ukuran mm²', 'indukStatus' => 'Konfirmasi Tiang Hulu', 'indukKeterangan' => 'Keterangan Tiang Hulu',
    'switchingKeterangan' => 'Keterangan Tanpa Switching', 'sirkuitId' => 'ID sirkuit',
];

function skemaSirkuitTiang(): array
{
    return [
        'sirkuitId' => ['t' => 'uuid'],
        'penyulang' => ['t' => 'teks', 'wajib' => true, 'maks' => 80],
        'posisi' => ['t' => 'pilihan', 'pilihan' => TIANG_POSISI],
        'konstruksiId' => ['t' => 'teks', 'maks' => 40, 'pola' => POLA_KONSTRUKSI_ID],   // UUID (impor sheet) atau kunci master web (K0001)
        'sectionId' => ['t' => 'teks', 'maks' => 64, 'pola' => '/^[0-9A-Za-z_-]+$/'],
        'segmenId' => ['t' => 'teks', 'maks' => 20, 'pola' => '/^SGM-\d{4,}$/'],
        'indukTiangId' => ['t' => 'teks', 'maks' => 40, 'pola' => POLA_ID_TIANG],
        'peranTitik' => ['t' => 'pilihan', 'pilihan' => ['biasa', 'switching', 'gardu', 'percabangan', 'ujung']],
        'switchingId' => ['t' => 'teks', 'maks' => 20, 'pola' => '/^SWC-\d{4,}$/'],
        'switchingDiTiang' => ['t' => 'teks', 'maks' => 20, 'pola' => '/^SWC-\d{4,}$/'],
        'jenisKabel' => ['t' => 'teks', 'maks' => 30],
        'ukuranMm2' => ['t' => 'angka', 'min' => 0, 'max' => 1000],
        'indukStatus' => ['t' => 'pilihan', 'pilihan' => TIANG_STATUS_INDUK],
        'indukKeterangan' => ['t' => 'teks', 'maks' => 120],
        'switchingKeterangan' => ['t' => 'teks', 'maks' => 120],
        // 9 Des 2026 (Ketua): HP mengirim status per penyulang (DATA_AWAL dari petugas, TERVERIFIKASI dari admin).
        // Dulu kunci ini tidak dikenal -> 422 "Isian statusVerifikasi tidak dikenal" sehingga data awal tidak pernah tersimpan.
        // Nilainya TIDAK dipakai: status yang disimpan tetap status tiang ($d['statusVerifikasi']).
        'statusVerifikasi' => ['t' => 'pilihan', 'pilihan' => array_merge(TIANG_STATUS, [TIANG_STATUS_DATA_AWAL])],
    ];
}

function skemaTiangSimpan(): array
{
    return [
        'opId' => ['t' => 'teks', 'wajib' => true, 'maks' => 64, 'pola' => POLA_OP_ID, 'label' => 'ID operasi'],
        'tiangId' => ['t' => 'teks', 'maks' => 40, 'pola' => POLA_ID_TIANG, 'label' => 'ID tiang'],
        'revision' => ['t' => 'angka', 'bulat' => true, 'min' => 1, 'label' => 'Revisi'],
        'statusVerifikasi' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => TIANG_STATUS, 'label' => 'Hasil Verifikasi'],
        'koordinat' => ['t' => 'koordinat', 'label' => 'Koordinat Tiang'],
        'akurasiM' => ['t' => 'angka', 'min' => 0, 'max' => 500, 'label' => 'Akurasi'],
        'jenisTiang' => ['t' => 'pilihan', 'pilihan' => TIANG_JENIS, 'label' => 'Fisik Tiang'],
        'ukuranTiang' => ['t' => 'teks', 'maks' => 40, 'label' => 'Ukuran Tiang'],
        'konstruksiId' => ['t' => 'teks', 'maks' => 40, 'pola' => POLA_KONSTRUKSI_ID, 'label' => 'Konstruksi'],
        'sisiJalan' => ['t' => 'pilihan', 'pilihan' => TIANG_SISI_JALAN, 'label' => 'Lokasi Sisi Tiang'],
        'dasarKoordinat' => ['t' => 'pilihan', 'pilihan' => ['TERDAFTAR', 'LAPANGAN'], 'label' => 'Dasar Koordinat'],
        // 8 Des 2026: terima juga bentuk huruf besar / sumber lain dari HP lama supaya titik petugas tidak ditolak atau hilang
        'sumberKoordinat' => ['t' => 'pilihan', 'pilihan' => ['GPS', 'PETA', 'LAPANGAN', 'ASET'], 'label' => 'Sumber Koordinat'],
        'nama' => ['t' => 'teks', 'maks' => 80, 'label' => 'Nama Tiang'],
        'kode' => ['t' => 'teks', 'maks' => 3, 'pola' => '/^[A-Z]{3}$/', 'label' => 'Kode Jalur'],
        'nomorTiang' => ['t' => 'teks', 'maks' => 40, 'label' => 'Nomor Tiang'],
        'kategoriTiang' => ['t' => 'pilihan', 'pilihan' => TIANG_KATEGORI, 'label' => 'Kategori Tiang'],
        'kategoriLain' => ['t' => 'teks', 'maks' => 80, 'label' => 'Kategori Lain-lain'],
        'refSebelumId' => ['t' => 'teks', 'maks' => 40, 'pola' => POLA_ID_TIANG, 'label' => 'Tiang Sebelum'],
        'refSesudahId' => ['t' => 'teks', 'maks' => 40, 'pola' => POLA_ID_TIANG, 'label' => 'Tiang Sesudah'],
        // 3 Des 2026: usulan perubahan (kirimUsulanTiang): alasan wajib di sana; versiHp = isian HP yang tertahan (layar Pilih Data yang Dipakai)
        'alasan' => ['t' => 'teks', 'maks' => 300, 'multiBaris' => true, 'label' => 'Alasan Perubahan'],
        'versiHp' => ['t' => 'teks', 'maks' => 2000, 'multiBaris' => true, 'label' => 'Versi HP'],
    ];
}

/** Sirkuit kiriman (1-3, sirkuitId unik) divalidasi dan dikumpulkan masalahnya; hasil daftar sirkuit bersih. */
function bacaSirkuitKiriman($daftar, KumpulGalat $g): array
{
    if ($daftar === null) { $g->tambah('sirkuit0', 'Penyulang wajib diisi.'); return []; }
    if (!is_array($daftar) || !array_is_list($daftar)) { $g->tambah('sirkuit0', 'Data penyulang harus berupa daftar.'); return []; }
    if (!$daftar) { $g->tambah('sirkuit0', 'Penyulang wajib diisi.'); return []; }
    if (count($daftar) > TIANG_SIRKUIT_MAKS) { $g->tambah('sirkuit0', 'Penyulang maksimal ' . TIANG_SIRKUIT_MAKS . '.'); return []; }
    $hasil = [];
    $lihat = [];
    foreach ($daftar as $i => $x) {
        if (!is_array($x) || array_is_list($x) && $x) { $g->tambah('sirkuit' . $i, 'Isian penyulang ' . ($i + 1) . ' tidak sah.'); $hasil[] = []; continue; }
        $awal = count($daftar) > 1 ? 'Penyulang ' . ($i + 1) . ': ' : '';
        $s = [];
        foreach (skemaSirkuitTiang() as $k => $a) {
            $v = validasiTiang(array_intersect_key($x, [$k => 1]), [$k => $a + ['label' => LABEL_SIRKUIT[$k]]], $g, 'sirkuit' . $i, $awal);
            $s += $v;
        }
        foreach (array_diff(array_keys($x), array_keys(skemaSirkuitTiang())) as $k) $g->tambah('sirkuit' . $i, $awal . 'Isian "' . $k . '" tidak dikenal.');
        if (isset($s['sirkuitId'])) {
            if (isset($lihat[$s['sirkuitId']])) $g->tambah('sirkuit' . $i, $awal . 'ID sirkuit ganda.');
            $lihat[$s['sirkuitId']] = true;
        }
        $hasil[] = $s;
    }
    return $hasil;
}

/** Jaringan aktif: penyulang (kunci HURUF BESAR -> nama) dan section. */
function jaringanKonteks(PDO $pdo): array
{
    $jar = ['penyulang' => [], 'section' => []];
    foreach (barisTiang($pdo, 'tiang_jaringan') as $r) {
        $pny = teks($r['penyulang']);
        $id = teks($r['section_id']);
        if ($pny === '' || $id === '' || !aktif($r['aktif'])) continue;
        $jar['penyulang'][strtoupper($pny)] = $pny;
        $jar['section'][$id] = ['penyulang' => $pny, 'section' => teks($r['section'])];
    }
    return $jar;
}

/** Sirkuit kiriman -> kolom DB, dicek terhadap master (isianSirkuit_). Masalah dikumpulkan ke [$g]. */
function isianSirkuitTiang(array $s, int $i, array $ctx, KumpulGalat $g): array
{
    $f = 'sirkuit' . $i;
    $awal = $ctx['banyak'] > 1 ? 'Penyulang ' . ($i + 1) . ': ' : '';
    $u = [];
    foreach (TIANG_ISIAN_SIRKUIT as [$api, $kol]) $u[$kol] = $s[$api] ?? '';
    $pny = $ctx['jar']['penyulang'][strtoupper((string)$u['penyulang'])] ?? null;
    if ($pny === null) { $g->tambah($f, $awal . 'Penyulang "' . $u['penyulang'] . '" tidak dikenal.'); return $u; }
    $u['penyulang'] = $pny;
    if ($u['section_id'] !== '' && (!isset($ctx['jar']['section'][$u['section_id']]) || $ctx['jar']['section'][$u['section_id']]['penyulang'] !== $pny)) {
        $g->tambah($f, $awal . 'Section tidak sesuai penyulang.');
    }
    if ($u['segmen_id'] !== '') {
        $sg = $ctx['segmen'][$u['segmen_id']] ?? null;
        if (!$sg) $g->tambah($f, $awal . 'Segmen ' . $u['segmen_id'] . ' tidak ditemukan.');
        elseif ($sg['penyulang'] !== $pny) $g->tambah($f, $awal . 'Segmen beda penyulang.');
        elseif ($sg['kabelTanah']) $g->tambah($f, $awal . 'Segmen kabel tanah tidak berisi tiang.');
        elseif ($u['section_id'] === '') $u['section_id'] = $sg['sectionId'];
    }
    foreach (['switching_id', 'switching_di_tiang'] as $k) {
        if ($u[$k] !== '' && !isset($ctx['switching'][$u[$k]])) $g->tambah($f, $awal . 'Switching ' . $u[$k] . ' tidak ditemukan.');
    }
    $u['gawang_m'] = '';
    if ($u['induk_tiang_id'] !== '') {
        $p = $ctx['tiang'][$u['induk_tiang_id']] ?? null;
        if ($u['induk_tiang_id'] === $ctx['tiangId']) $g->tambah($f, $awal . 'Tiang Hulu tidak boleh tiang itu sendiri.');
        elseif (!$p) $g->tambah($f, $awal . 'Tiang Hulu ' . $u['induk_tiang_id'] . ' tidak ditemukan.');
        elseif ($ctx['verif'] && teks($p['status_verifikasi']) !== 'TERVERIFIKASI') $g->tambah($f, $awal . 'Tiang Hulu belum terverifikasi.');
        else {
            $la = angka($p['lat']);
            $ga = angka($p['lng']);
            if ($la !== null && $ga !== null && $ctx['lat'] !== null) $u['gawang_m'] = round(jarakMeter((float)$la, (float)$ga, $ctx['lat'], $ctx['lng']) * 10) / 10;
        }
    }
    return $u;
}

/** ID tiang baru BARU-nnnn (4 digit, lebih panjang bila lewat 9999) dari id terbesar yang ada. */
/** Baca mengunci: di MySQL (REPEATABLE READ) SELECT biasa memakai potret awal transaksi, sehingga coba ulang tetap memilih nomor yang sama. */
function idTiangBaru(PDO $pdo): string
{
    $maks = 0;
    foreach ($pdo->query(kunciUntukUbah($pdo, "SELECT tiang_id FROM tiang_tiang WHERE tiang_id LIKE 'BARU-%'"))->fetchAll(PDO::FETCH_COLUMN) as $id) {
        if (preg_match('/^BARU-(\d+)$/', (string)$id, $m) && (int)$m[1] > $maks) $maks = (int)$m[1];
    }
    return 'BARU-' . str_pad((string)($maks + 1), 4, '0', STR_PAD_LEFT);
}

function kunciUntukUbah(PDO $pdo, string $sql): string
{
    return $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? $sql . ' FOR UPDATE' : $sql;
}

function bedaKolom(array $lama, array $u): string
{
    $abai = ['diubah_pada' => 1, 'diubah_oleh' => 1, 'verifikasi_terakhir' => 1];
    $b = [];
    foreach ($u as $k => $v) {
        if (isset($abai[$k])) continue;
        $a = teks($lama[$k] ?? null);
        $n = teks(is_float($v) ? angkaTeks($v) : $v);
        if ($a !== $n) $b[] = $k . ': ' . ($a ?: '-') . ' -> ' . ($n ?: '-');
    }
    return implode('; ', $b);
}

/**
 * 1 Des 2026: validasi peralatan kiriman → teks 'id|id'. Id yang SUDAH tercatat di tiang tetap diterima walau master berubah.
 * 3 Des 2026: [$tingkat] TIANG / PENYULANG membatasi pilihan master (null = semua, perilaku lama); [$field] = kunci galat (sirkuit<i>).
 */
function tiangPeralatanSimpan($daftar, array $lamaIds, KumpulGalat $g, ?string $tingkat = null, string $field = 'peralatan'): string
{
    if (!is_array($daftar) || !array_is_list($daftar)) {
        $g->tambah($field, 'Data peralatan harus berupa daftar.');
        return implode('|', $lamaIds);
    }
    $sah = [];
    foreach (daftarPeralatanTiang(db()) as $x) if ($tingkat === null || $x['tingkat'] === $tingkat) $sah[$x['peralatanId']] = true;
    foreach ($lamaIds as $id) $sah[$id] = true;
    $hasil = [];
    foreach ($daftar as $v) {
        $id = trim((string)$v);
        if ($id === '') continue;
        if (isset($hasil[$id])) { $g->tambah($field, 'Peralatan tidak boleh ganda.'); continue; }
        if (!isset($sah[$id])) { $g->tambah($field, $tingkat === 'PENYULANG' ? 'Peralatan ini bukan peralatan penyulang.' : ($tingkat === 'TIANG' ? 'Peralatan ini bukan peralatan tiang.' : 'Peralatan tidak ada di master inspeksi.')); continue; }
        $hasil[$id] = true;
    }
    if (count($hasil) > 10) $g->tambah($field, 'Peralatan maksimal 10.');
    return implode('|', array_keys($hasil));
}

/**
 * Ringkasan beda usulan untuk catatan perubahan + layar admin: ["Fisik: BETON -> BESI", "Penyulang PALAS: ukuran_mm2: 70 -> 150", ...].
 * [$ubahS] = [[baris lama, kolom baru]], [$baruS] = sirkuit baru, [$u] = kolom tiang baru.
 */
function bedaUsulanTiang(array $lama, array $u, array $ubahS, array $baruS): array
{
    $abai = ['status_verifikasi' => 1, 'verifikasi_terakhir' => 1, 'diverifikasi_oleh' => 1, 'diubah_pada' => 1, 'diubah_oleh' => 1, 'tanda_cek' => 1, 'perlu_review' => 1, 'tanda_cek_gawang' => 1, 'aktif' => 1];
    $teks = function (array $a, array $b) use ($abai): array {
        $o = [];
        foreach ($b as $k => $v) {
            if (isset($abai[$k])) continue;
            $x = teks($a[$k] ?? null);
            $y = teks(is_float($v) ? angkaTeks($v) : (is_bool($v) ? ($v ? '1' : '0') : $v));
            if ($x !== $y) $o[] = $k . ': ' . ($x ?: '-') . ' -> ' . ($y ?: '-');
        }
        return $o;
    };
    $hasil = $teks($lama, $u);
    foreach ($ubahS as [$r, $us]) {
        $nama = 'Penyulang ' . teks($r['penyulang']);
        if (array_key_exists('aktif', $us) && $us['aktif'] === false) { $hasil[] = $nama . ': dihapus dari tiang'; continue; }
        foreach ($teks($r, $us) as $b) $hasil[] = $nama . ': ' . $b;
    }
    foreach ($baruS as $us) $hasil[] = 'Penyulang baru: ' . teks($us['penyulang'] ?? '');
    return $hasil;
}

function catatAuditTiang(PDO $pdo, string $user, string $aksi, string $objek, string $detail): void
{
    $pdo->prepare('INSERT INTO tiang_audit (waktu, user_id, aksi, objek, detail) VALUES (?, ?, ?, ?, ?)')
        ->execute([sekarangIsoTiang(), $user, $aksi, mb_substr($objek, 0, 120), mb_substr($detail, 0, 500)]);
}

/**
 * simpanVerifikasiTiang { opId, tiangId?, revision?, statusVerifikasi, koordinat?, akurasiM?, jenisTiang?, ukuranTiang?, sisiJalan?, konstruksiId?,
 * dasarKoordinat?, sumberKoordinat?, nama?, kode?, sirkuit: [...] } -> { tiang, selisihM }. Tanpa tiangId = tiang baru (nama + koordinat wajib).
 * TIDAK_DITEMUKAN: hanya status yang dicatat. Terverifikasi = data wajib lengkap + induk dikonfirmasi.
 */
function aksiSimpanVerifikasiTiang(array $data, array $tiket): array
{
    return simpanVerifikasiTiangInti($data, $tiket, false);
}

/**
 * kirimDataAwalTiang (petugas inspeksi jaringan): isian sama dengan verifikasi, tetapi hasilnya selalu status DATA_AWAL (menunggu admin),
 * nomor tiang tidak bisa diisi, tiang TERVERIFIKASI / data awal petugas lain ditolak. Tanpa tiangId = tiang baru dari lapangan:
 * kategori + tiang sebelum / sesudah wajib, ditandai perlu_review.
 */
function aksiKirimDataAwalTiang(array $data, array $tiket): array
{
    return simpanVerifikasiTiangInti($data, $tiket, true);
}

/**
 * kirimUsulanTiang (petugas inspeksi jaringan, 3 Des 2026; Ketua 2 Des): perubahan data tiang TERVERIFIKASI dikirim sebagai USULAN.
 * Isian sama dengan verifikasi dan dicek lengkap seperti Terverifikasi, tetapi data tiang TIDAK diubah: isian + ringkasan beda disimpan di
 * kolom usulan_* dan dicatat di tiang_audit (siapa, kapan, kolom lama -> baru, alasan). Admin memutuskan lewat putuskanUsulanTiang.
 * Foto tidak ikut usulan (foto lama tetap). Usulan baru dari siapa pun menggantikan usulan yang belum diputuskan (keduanya tercatat di audit).
 */
function aksiKirimUsulanTiang(array $data, array $tiket): array
{
    return simpanVerifikasiTiangInti($data, $tiket, false, 'USULAN');
}

/**
 * putuskanUsulanTiang { opId, tiangId, keputusan: SETUJU | TOLAK, catatan? } (admin): SETUJU = isian usulan diterapkan seperti verifikasi admin
 * (status TERVERIFIKASI, dicek ulang terhadap keadaan sekarang); TOLAK = data tiang tetap. Keduanya mengosongkan usulan dan dicatat di tiang_audit.
 */
/**
 * kirimFotoTiangPetugas (10 Des 2026, Ketua): petugas Inspeksi Jaringan mengirim tiga data saja — Foto Tiang, Foto Konstruksi,
 * dan titik (GPS otomatis). Foto MENGGANTIKAN acuan db_Tiang (berkas lama tetap tersimpan) dan waktu + nama tim pengganti dicatat;
 * data lain (fisik, ukuran, sisi, penyulang) tidak diubah. Tidak membuat usulan. Tiang TERVERIFIKASI: status + titik tidak berubah (koordinat opsional);
 * tiang yang belum punya data awal (BELUM / PERLU_PERBAIKAN) menjadi DATA_AWAL milik pengirim.
 * { opId, tiangId, koordinat, akurasiM?, sumberKoordinat?, foto: { TIANG, KEPALA } }
 */
/**
 * 11 Des 2026: `sirkuit` opsional kirimFotoTiangPetugas -> kolom tiang_sirkuit (1-3 penyulang; hanya penyulang / section / segmen, kolom lain kosong
 * seperti data awal tiang baru). Validasi sama dengan jalur data awal (bacaSirkuitKiriman + isianSirkuitTiang) + penyulang tidak kembar +
 * segmen milik section. Melempar 422 DATA_TIDAK_VALID (field sirkuit<i>) bila ada masalah.
 */
function siapkanSirkuitFotoTiang(PDO $pdo, string $tiangId, $kiriman): array
{
    $g = new KumpulGalat();
    $daftar = bacaSirkuitKiriman($kiriman, $g);
    $murni = [];
    foreach ($daftar as $i => $s) {
        // hanya tiga isian ini yang diterima di sini; isian lain (induk, kabel, konstruksi, peralatan) ditolak seperti kunci tak dikenal
        foreach (array_diff(array_keys($s), ['penyulang', 'sectionId', 'segmenId']) as $k) $g->tambah('sirkuit' . $i, 'Isian "' . $k . '" tidak dikenal.');
        $murni[$i] = array_intersect_key($s, ['penyulang' => 1, 'sectionId' => 1, 'segmenId' => 1]);
    }
    lemparBilaAda($g);
    $segmen = [];
    foreach (barisTiang($pdo, 'tiang_segmen') as $r) {
        if (teks($r['segmen_id']) !== '' && aktif($r['aktif'])) {
            $segmen[teks($r['segmen_id'])] = ['penyulang' => teks($r['penyulang']), 'sectionId' => teks($r['section_id']), 'kabelTanah' => teks($r['jenis_segmen']) === 'KABEL_TANAH'];
        }
    }
    $ctx = ['jar' => jaringanKonteks($pdo), 'segmen' => $segmen, 'switching' => [], 'tiang' => [], 'tiangId' => $tiangId, 'banyak' => count($murni), 'lat' => null, 'lng' => null, 'verif' => false];
    $hasil = [];
    $lihat = [];
    foreach ($murni as $i => $s) {
        $awal = $ctx['banyak'] > 1 ? 'Penyulang ' . ($i + 1) . ': ' : '';
        $us = isianSirkuitTiang($s, $i, $ctx, $g);
        $kunci = strtoupper(trim((string)$us['penyulang']));
        if ($kunci !== '' && isset($lihat[$kunci])) $g->tambah('sirkuit' . $i, $awal . 'Penyulang tidak boleh kembar.');
        $lihat[$kunci] = true;
        $sg = ($s['segmenId'] ?? '') !== '' ? ($segmen[$s['segmenId']] ?? null) : null;
        if ($sg && ($s['sectionId'] ?? '') !== '' && $sg['sectionId'] !== '' && $sg['sectionId'] !== $s['sectionId']) $g->tambah('sirkuit' . $i, $awal . 'Segmen bukan milik section.');
        $hasil[] = $us;
    }
    lemparBilaAda($g);
    return $hasil;
}

function aksiKirimFotoTiangPetugas(array $data, array $tiket): array
{
    $g = new KumpulGalat();
    $isianSaja = $data;
    unset($isianSaja['foto']);   // foto + sirkuit dibaca terpisah (bacaFotoKiriman / bacaSirkuitKiriman); validasiTiang menolak kunci yang tidak ada di skema
    unset($isianSaja['sirkuit']);
    $sirkuitData = $data['sirkuit'] ?? null;   // 11 Des 2026: opsional; baru dicek setelah status tiang diketahui (tiang TERVERIFIKASI mengabaikannya)
    $d = validasiTiang($isianSaja, [
        'opId' => ['t' => 'teks', 'wajib' => true, 'maks' => 64, 'pola' => POLA_OP_ID, 'label' => 'ID operasi'],
        'tiangId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40, 'pola' => POLA_ID_TIANG, 'label' => 'ID tiang'],
        'koordinat' => ['t' => 'koordinat', 'label' => 'Koordinat'],   // wajib kecuali tiang TERVERIFIKASI (dicek di bawah, 11 Des 2026)
        'akurasiM' => ['t' => 'angka', 'min' => 0, 'maks' => 5000, 'label' => 'Akurasi'],
        'sumberKoordinat' => ['t' => 'pilihan', 'pilihan' => ['GPS', 'PETA', 'LAPANGAN', 'ASET'], 'label' => 'Sumber koordinat'],
    ], $g);
    $koor = $d['koordinat'] ?? null;
    $fotoBaru = bacaFotoKiriman($data['foto'] ?? null, $g);
    foreach (array_keys(FOTO_SLOT_TIANG) as $slot) {
        if (!isset($fotoBaru[$slot])) $g->tambah('foto', ($slot === 'TIANG' ? 'Foto Tiang' : 'Foto Konstruksi') . ' wajib diambil.');
    }
    lemparBilaAda($g);

    $pdo = db();
    $user = (string)$tiket['u'];
    $oleh = trim((string)($tiket['nm'] ?? ''));
    if ($oleh === '') $oleh = trim((string)($tiket['tim'] ?? ''));
    $sekarang = sekarangIsoTiang();
    $dibuat = [];
    $hapusNanti = [];
    $hasil = null;
    try {
        $hasil = denganOperasi($pdo, $d['opId'], function () use ($pdo, $d, $koor, $fotoBaru, $sirkuitData, $user, $oleh, $sekarang, &$dibuat, &$hapusNanti) {
            $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ? AND aktif = 1');
            $q->execute([$d['tiangId']]);
            $lama = $q->fetch(PDO::FETCH_ASSOC) ?: null;
            if (!$lama) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
            // 11 Des 2026 (Ketua): tiang TERVERIFIKASI -> foto terbaru langsung menggantikan acuan, tetapi titik TIDAK ditimpa di sini:
            // koordinat HP baru ikut usulan perubahan (kirimUsulanTiang) dan diputuskan admin. Tiang belum terverifikasi: koordinat tetap wajib.
            $terverifikasi = teks($lama['status_verifikasi']) === 'TERVERIFIKASI';
            if (!$terverifikasi && $koor === null) throw new TiangGalat(422, 'DATA_TIDAK_VALID', [['field' => 'koordinat', 'pesan' => 'Koordinat wajib diisi.']]);
            // 11 Des 2026: penyulang (1-3) ikut ditulis hanya untuk tiang belum terverifikasi / DATA_AWAL milik pengirim yang sama; selain itu diabaikan.
            $statusLama = teks($lama['status_verifikasi']);
            $boleh = !$terverifikasi && ($statusLama === '' || in_array($statusLama, ['BELUM', 'PERLU_PERBAIKAN'], true)
                || ($statusLama === TIANG_STATUS_DATA_AWAL && teks($lama['data_awal_oleh']) === $user));
            $sirkuitBaru = ($boleh && $sirkuitData !== null) ? siapkanSirkuitFotoTiang($pdo, $d['tiangId'], $sirkuitData) : null;
            $konfirmasi = simpanFotoPaket($pdo, 'TIANG', $d['tiangId'], kodeJalurTiang($lama), $fotoBaru, FOTO_SLOT_TIANG,
                'tiang_tiang', 'tiang_id', $sekarang, $dibuat, $hapusNanti);
            $ubah = $terverifikasi ? [] : [
                'lat' => (string)$koor['lat'],
                'lng' => (string)$koor['lng'],
                'sumber_koordinat' => (string)($d['sumberKoordinat'] ?? 'GPS'),
                'akurasi_m' => isset($d['akurasiM']) ? (string)$d['akurasiM'] : '',
            ];
            // 11 Des 2026: tiang yang belum punya data awal menjadi DATA_AWAL (foto + titik petugas, menunggu admin; spec 2026-12-09 §5.1).
            // Tiang DATA_AWAL (milik siapa pun) dan TERVERIFIKASI tidak diubah statusnya.
            if (!$terverifikasi && in_array(teks($lama['status_verifikasi']), ['', 'BELUM', 'PERLU_PERBAIKAN'], true)) {
                $ubah['status_verifikasi'] = TIANG_STATUS_DATA_AWAL;
                $ubah['data_awal_oleh'] = $user;
                $ubah['data_awal_nama'] = $oleh;
                $ubah['data_awal_pada'] = $sekarang;
            }
            foreach (array_keys($fotoBaru) as $slot) {
                $ubah[$slot === 'TIANG' ? 'foto_tiang_pada' : 'foto_kepala_pada'] = $sekarang;
                $ubah[$slot === 'TIANG' ? 'foto_tiang_oleh' : 'foto_kepala_oleh'] = $oleh;
            }
            ubahBarisTiang($pdo, 'tiang_tiang', 'tiang_id', $d['tiangId'], $ubah + ['revision' => (int)($lama['revision'] ?? 0) + 1]);
            if ($sirkuitBaru !== null) {
                $statusBaris = $ubah['status_verifikasi'] ?? $statusLama;
                foreach (barisTiang($pdo, 'tiang_sirkuit', 'tiang_id = ? AND aktif = 1', [$d['tiangId']]) as $r) {
                    ubahBarisTiang($pdo, 'tiang_sirkuit', 'sirkuit_id', teks($r['sirkuit_id']), ['aktif' => false, 'diubah_pada' => $sekarang, 'diubah_oleh' => $user, 'revision' => (int)$r['revision'] + 1]);
                }
                foreach ($sirkuitBaru as $us) {
                    sisipBarisTiang($pdo, 'tiang_sirkuit', ['sirkuit_id' => uuidV4(), 'tiang_id' => $d['tiangId'], 'segmen_aset' => '', 'revision' => 1, 'urut' => urutBerikut($pdo, 'tiang_sirkuit'),
                        'status_verifikasi' => $statusBaris, 'aktif' => true, 'diubah_pada' => $sekarang, 'diubah_oleh' => $user] + $us);
                }
            }
            catatAuditTiang($pdo, $user, 'TIANG_FOTO_INSPEKSI', $d['tiangId'],
                $d['tiangId'] . ' foto diganti petugas inspeksi (' . $oleh . '): ' . implode(', ', array_keys($fotoBaru)) . ' @ ' . $sekarang . ($terverifikasi ? ' (terverifikasi: titik tidak diubah)' : '')
                . ($sirkuitBaru !== null ? ' | penyulang: ' . implode(', ', array_column($sirkuitBaru, 'penyulang')) : ''));
            $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ?');
            $q->execute([$d['tiangId']]);
            return [
                'tiang' => tiangKeApi($q->fetch(), barisTiang($pdo, 'tiang_sirkuit', 'tiang_id = ? AND aktif = 1', [$d['tiangId']])),
                'foto' => (object)$konfirmasi,
                'digantiPada' => $sekarang,
                'digantiOleh' => $oleh,
            ];
        });
    } catch (Throwable $e) {
        foreach ($dibuat as $f) @unlink($f);
        throw $e;
    }
    foreach ($hapusNanti as $rel) hapusBerkasFotoBilaYatim($pdo, $rel);
    return $hasil;
}

function aksiPutuskanUsulanTiang(array $data, array $tiket): array
{
    $g = new KumpulGalat();
    $d = validasiTiang($data, [
        'opId' => ['t' => 'teks', 'wajib' => true, 'maks' => 64, 'pola' => POLA_OP_ID, 'label' => 'ID operasi'],
        'tiangId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40, 'pola' => POLA_ID_TIANG, 'label' => 'ID tiang'],
        'keputusan' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => ['SETUJU', 'TOLAK'], 'label' => 'Keputusan'],
        'catatan' => ['t' => 'teks', 'maks' => 300, 'multiBaris' => true, 'label' => 'Catatan'],
    ], $g);
    lemparBilaAda($g);
    $pdo = db();
    $user = (string)$tiket['u'];
    $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ? AND aktif = 1');
    $q->execute([$d['tiangId']]);
    $r = $q->fetch();
    if (!$r) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
    $usulan = usulanTiangKeApi($r);
    if ($usulan === null) throw new TiangGalat(409, 'USULAN_TIDAK_ADA');
    $catatan = trim((string)($d['catatan'] ?? ''));
    if ($d['keputusan'] === 'TOLAK') {
        return denganOperasi($pdo, $d['opId'], function () use ($pdo, $d, $user, $usulan, $catatan) {
            $pdo->prepare("UPDATE tiang_tiang SET usulan_data = NULL, usulan_oleh = NULL, usulan_pada = NULL, usulan_alasan = NULL WHERE tiang_id = ?")->execute([$d['tiangId']]);
            catatAuditTiang($pdo, $user, 'TIANG_USULAN_TOLAK', $d['tiangId'], $d['tiangId'] . ' usulan ' . $usulan['oleh'] . ' ' . $usulan['pada'] . ' ditolak'
                . ($catatan !== '' ? ': ' . $catatan : '') . ' | ' . implode('; ', $usulan['beda']));
            $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ?');
            $q->execute([$d['tiangId']]);
            return ['tiang' => tiangKeApi($q->fetch(), barisTiang($pdo, 'tiang_sirkuit', 'tiang_id = ? AND aktif = 1', [$d['tiangId']])), 'keputusan' => 'TOLAK'];
        });
    }
    $isian = is_array($usulan['data']) ? $usulan['data'] : [];
    unset($isian['alasan'], $isian['versiHp'], $isian['revision'], $isian['foto']);
    $isian['opId'] = $d['opId'];
    $isian['tiangId'] = $d['tiangId'];
    $isian['statusVerifikasi'] = 'TERVERIFIKASI';
    $isian['catatanSetuju'] = $catatan;
    return simpanVerifikasiTiangInti($isian, $tiket, false, 'SETUJU') + ['keputusan' => 'SETUJU'];
}

/** [$mode]: '' = verifikasi admin / data awal petugas; 'USULAN' = kirimUsulanTiang; 'SETUJU' = admin menerapkan usulan. */
 /**
 * 9 Des 2026 (Ketua): nomor tiang dibuat SAAT INPUT, memakai penyulang yang dipilih petugas/admin — bukan dari data awal.
 * Token penyulang dibuat otomatis bila belum ada. Jalur utama bila tiang tidak punya induk bernomor baru; selain itu
 * cabang: induk = nomor tiang induk, arah = kuadran bearing induk->tiang. Null bila penyulang kosong.
 */
function nomorOtomatisTiang(PDO $pdo, string $penyulang, string $indukId, ?array $koor): ?string
{
    $penyulang = trim($penyulang);
    if ($penyulang === '') return null;
    $dasar = tokenPenyulang($penyulang);
    if (strlen($dasar) < 3 || strlen($dasar) > 12) return null;
    $q = $pdo->prepare('SELECT token FROM tiang_penyulang WHERE nama = ?');
    $q->execute([$penyulang]);
    $token = (string)($q->fetchColumn() ?: '');
    if ($token === '') {
        $pakai = array_flip($pdo->query('SELECT token FROM tiang_penyulang')->fetchAll(PDO::FETCH_COLUMN, 0));
        $token = $dasar;
        for ($n = 2; isset($pakai[$token]); $n++) {
            $sufiks = (string)$n;
            $token = substr($dasar, 0, 12 - strlen($sufiks)) . $sufiks;
        }
        $pdo->prepare('INSERT INTO tiang_penyulang (token, nama, dibuat_pada) VALUES (?, ?, ?)')->execute([$token, $penyulang, sekarangIsoTiang()]);
    }
    $induk = '';
    $arah = '';
    if ($indukId !== '') {
        $iq = $pdo->prepare('SELECT nomor_tiang, lat, lng, lat_aset, lng_aset FROM tiang_tiang WHERE tiang_id = ?');
        $iq->execute([$indukId]);
        $ir = $iq->fetch(PDO::FETCH_ASSOC) ?: null;
        $p = $ir ? pecahNomorTiangBaru((string)($ir['nomor_tiang'] ?? '')) : null;
        if ($p !== null) {
            $induk = $p['utama'] ? $p['nomor'] : $p['induk'];   // cabang dari cabang tetap di induk jalur utama
            $ik = koordinatTerdaftar($ir) ?? null;
            if ($ik === null && angka($ir['lat'] ?? null) !== null) $ik = [angka($ir['lat']), angka($ir['lng'])];
            $arah = arahNomorTiang($ik, $koor);
        }
    }
    // 8 Des 2026 (bug 1062 'PALAS|0001'): kolom nomor_tiang berformat TITIK (PALAS.0001) — pemisah '|' hanya milik nomor_kunci,
    // jadi pencarian grup dengan '|' selalu kosong dan setiap tiang baru diusulkan nomor 0001 lagi. Induk/arah tetap disaring
    // di usulNomorBaru (seGrup). Tanpa saringan aktif: indeks unik nomor_kunci berlaku juga untuk baris nonaktif, jadi nomor
    // milik baris nonaktif tetap dihitung terpakai.
    $lama = [];
    $lq = $pdo->prepare('SELECT nomor_tiang FROM tiang_tiang WHERE nomor_tiang LIKE ?');
    $lq->execute([$token . '.%']);
    foreach ($lq->fetchAll(PDO::FETCH_COLUMN, 0) as $n) $lama[] = (string)$n;
    $dekat = [];
    if ($koor !== null) {
        $dq = $pdo->prepare('SELECT nomor_tiang, lat, lng FROM tiang_tiang WHERE aktif = 1 AND nomor_tiang LIKE ? AND lat IS NOT NULL AND lng IS NOT NULL');
        $dq->execute([$token . '.%']);
        foreach ($dq->fetchAll(PDO::FETCH_ASSOC) as $r) {
            if (trim((string)$r['nomor_tiang']) === '') continue;
            if (jarakMeter((float)$r['lat'], (float)$r['lng'], $koor[0], $koor[1]) < TIANG_JARAK_DEKAT_M) $dekat[] = (string)$r['nomor_tiang'];
        }
    }
    return usulNomorBaru($lama, $dekat, $token, $induk, $arah);
}


function simpanVerifikasiTiangInti(array $data, array $tiket, bool $petugas, string $mode = ''): array
{
    $pdo = db();
    $user = (string)$tiket['u'];
    // 8 Des 2026 (Ketua): nama pengirim ikut disimpan supaya admin melihat nama, bukan id hash (peta tiang_pengguna juga diisi)
    $namaUser = mb_substr(trim((string)($tiket['nm'] ?? '')), 0, 120);
    $g = new KumpulGalat();
    $usul = $mode === 'USULAN';
    $catatanSetuju = $mode === 'SETUJU' ? trim((string)($data['catatanSetuju'] ?? '')) : '';
    unset($data['catatanSetuju']);
    $kiriman = $data['sirkuit'] ?? null;
    $alatKirim = array_key_exists('peralatan', $data) ? $data['peralatan'] : null;   // 1 Des 2026: null = tidak diubah
    $alatKetKirim = array_key_exists('peralatanKeterangan', $data) ? $data['peralatanKeterangan'] : null;
    // 3 Des 2026: peralatan per penyulang ikut di tiap sirkuit (form baru); dipisah sebelum validasi sirkuit (kunci tak dikenal ditolak)
    $alatSirkuit = [];
    $formBaru = false;
    if (is_array($kiriman) && array_is_list($kiriman)) {
        foreach ($kiriman as $i => $x) {
            if (!is_array($x)) continue;
            $alatSirkuit[$i] = ['ids' => array_key_exists('peralatan', $x) ? $x['peralatan'] : null, 'ket' => array_key_exists('peralatanKeterangan', $x) ? $x['peralatanKeterangan'] : null];
            if (array_key_exists('peralatan', $x)) $formBaru = true;
            unset($kiriman[$i]['peralatan'], $kiriman[$i]['peralatanKeterangan']);
        }
    }
    $sisa = $data;
    unset($sisa['sirkuit'], $sisa['foto'], $sisa['peralatan'], $sisa['peralatanKeterangan']);
    if ($petugas) { unset($sisa['nomorTiang'], $sisa['nama']); $sisa['statusVerifikasi'] = 'PERLU_PERBAIKAN'; }   // status dipaksa DATA_AWAL di bawah; nama / nomor bukan isian petugas
    if ($usul) { unset($sisa['nomorTiang'], $sisa['nama'], $sisa['kode']); $sisa['statusVerifikasi'] = 'TERVERIFIKASI'; }   // usulan dicek selengkap Terverifikasi
    $d = validasiTiang($sisa, skemaTiangSimpan(), $g);
    if ($petugas) $d['statusVerifikasi'] = TIANG_STATUS_DATA_AWAL;
    if ($usul) {
        if (empty($d['tiangId'])) $g->tambah('tiangId', 'Usulan perubahan hanya untuk tiang yang sudah ada.');
        if (trim((string)($d['alasan'] ?? '')) === '') $g->tambah('alasan', 'Alasan Perubahan wajib diisi.');
        if (isset($data['foto'])) $g->tambah('foto', 'Foto tidak bisa diubah lewat usulan. Foto lama tetap dipakai.');
    }
        if (!empty($d['nomorTiang'])) {
        // pola baru BIKANG.0071[A] atau BIKANG.0071-B.0021[A] (9 Des 2026) atau pola lama PLS0001.C0215.B0071[A] (masa transisi)
        $teksNomor = strtoupper(trim((string)$d['nomorTiang']));
        $nomorAsli = $teksNomor;   // teks yang dikirim; disimpan sebagai nomor_lama bila tiang baru memakai pola lama
        $baru = pecahNomorTiangBaru($teksNomor);
        $lama = $baru === null ? pecahNomorTiang($teksNomor) : null;
        if ($baru !== null && $baru['nomor'] !== '0000') $d['nomorTiang'] = $teksNomor;
        elseif ($lama !== null) $d['nomorTiang'] = dasarNomorTiang($lama) . $lama['sisip'];
        else $g->tambah('nomorTiang', 'Nomor Tiang harus berpola BIKANG.0071 atau BIKANG.0071-B.0021 (atau pola lama PLS0001.C0215.B0071).');
    }
    $hilang = ($d['statusVerifikasi'] ?? '') === 'TIDAK_DITEMUKAN';
    $baru = empty($d['tiangId']);
    if ($petugas && $baru) {
        if (empty($d['kategoriTiang'])) $g->tambah('kategoriTiang', 'Kategori Tiang wajib diisi.');
        if (($d['kategoriTiang'] ?? '') === 'LAINNYA' && trim((string)($d['kategoriLain'] ?? '')) === '') $g->tambah('kategoriLain', 'Kategori Lain-lain wajib diisi.');
        foreach (['refSebelumId' => 'Tiang Sebelum', 'refSesudahId' => 'Tiang Sesudah'] as $k => $label) if (empty($d[$k])) $g->tambah($k, $label . ' wajib diisi.');
        if (!empty($d['refSebelumId']) && ($d['refSebelumId'] === ($d['refSesudahId'] ?? ''))) $g->tambah('refSesudahId', 'Tiang Sesudah harus berbeda dari Tiang Sebelum.');
    }
    if ($baru && ($hilang || (empty($d['nama']) && !$petugas))) $g->tambah($hilang ? 'status' : 'nama', $hilang ? 'Tiang tidak ditemukan harus dipilih dari tiang yang ada.' : 'Nama Tiang wajib diisi.');
    if (!$hilang && isset($d['statusVerifikasi']) && empty($d['koordinat'])) $g->tambah('koordinat', 'Koordinat Tiang wajib diisi.');
    $sirkuitKirim = $hilang && $kiriman === null ? [] : bacaSirkuitKiriman($kiriman, $g);
    foreach ($sirkuitKirim as &$s) if (empty($s['konstruksiId']) && !empty($d['konstruksiId'])) $s['konstruksiId'] = $d['konstruksiId'];
    unset($s);
    $fotoBaru = bacaFotoKiriman($data['foto'] ?? null, $g);
    lemparBilaAda($g);

    $dibuat = [];
    $hapusNanti = [];
    try {
    // 3 Des 2026: $alatKirim / $alatKetKirim dulu TIDAK ikut `use` (nilainya null di dalam), sehingga peralatan tiang tidak pernah tersimpan lewat PHP
    $hasil = denganOperasi($pdo, $d['opId'], function () use ($pdo, $d, $sirkuitKirim, $hilang, $baru, $petugas, $user, $g, $fotoBaru, &$dibuat, &$hapusNanti,
        $alatKirim, $alatKetKirim, $alatSirkuit, $formBaru, $usul, $mode, $catatanSetuju) {
        $konstruksi = array_column(daftarKonstruksi($pdo), 'konstruksiId', 'konstruksiId');
        foreach ($sirkuitKirim as $i => $s) if (!empty($s['konstruksiId']) && !isset($konstruksi[$s['konstruksiId']])) $g->tambah('sirkuit' . $i, 'Konstruksi tidak ditemukan.');
        $segmen = [];
        foreach (barisTiang($pdo, 'tiang_segmen') as $r) {
            if (teks($r['segmen_id']) !== '' && aktif($r['aktif'])) {
                $segmen[teks($r['segmen_id'])] = ['penyulang' => teks($r['penyulang']), 'sectionId' => teks($r['section_id']), 'kabelTanah' => teks($r['jenis_segmen']) === 'KABEL_TANAH'];
            }
        }
        $switching = [];
        foreach (barisTiang($pdo, 'tiang_switching') as $r) if (aktif($r['aktif']) && teks($r['switching_id']) !== '') $switching[teks($r['switching_id'])] = true;
        $jar = jaringanKonteks($pdo);

        $id = $d['tiangId'] ?? '';
        $lama = null;
        if (!$baru) {
            $q = $pdo->prepare(kunciUntukUbah($pdo, 'SELECT * FROM tiang_tiang WHERE tiang_id = ?'));
            $q->execute([$id]);
            $lama = $q->fetch() ?: null;
            if (!$lama) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
            if (isset($d['revision']) && (int)$lama['revision'] !== (int)$d['revision']) throw new TiangGalat(409, 'KONFLIK_REVISION');
            // usulan: tiang terverifikasi, atau data awal petugas lain (layar Pilih Data yang Dipakai saat data HP tertahan)
            if ($usul && !in_array(teks($lama['status_verifikasi']), ['TERVERIFIKASI', TIANG_STATUS_DATA_AWAL], true)) throw new TiangGalat(409, 'TIANG_BELUM_TERVERIFIKASI');
            if ($petugas) {
                if (teks($lama['status_verifikasi']) === 'TERVERIFIKASI') throw new TiangGalat(409, 'TIANG_SUDAH_TERVERIFIKASI');
                if (teks($lama['status_verifikasi']) === TIANG_STATUS_DATA_AWAL && teks($lama['data_awal_oleh']) !== $user) throw new TiangGalat(409, 'DATA_AWAL_MILIK_LAIN');
            }
        }
        $kodeBaru = (string)($d['kode'] ?? '');
        if ($petugas && $baru) {
            foreach (['refSebelumId' => 'Tiang Sebelum', 'refSesudahId' => 'Tiang Sesudah'] as $k => $label) {
                $ref = barisTiang($pdo, 'tiang_tiang', 'aktif = 1 AND tiang_id = ?', [$d[$k]])[0] ?? null;
                if (!$ref) { $g->tambah($k, $label . ' tidak ditemukan.'); continue; }
                if ($kodeBaru === '' && kodeJalurTiang($ref) !== TIANG_KODE_LAIN) $kodeBaru = kodeJalurTiang($ref);
            }
            lemparBilaAda($g);
        }
        $tiang = [];
        foreach ($pdo->query('SELECT tiang_id, status_verifikasi, lat, lng FROM tiang_tiang')->fetchAll() as $r) $tiang[teks($r['tiang_id'])] = $r;
        $sekarang = sekarangIsoTiang();
        $u = ['status_verifikasi' => $d['statusVerifikasi'], 'verifikasi_terakhir' => $sekarang, 'diverifikasi_oleh' => $user, 'diubah_pada' => $sekarang, 'diubah_oleh' => $user];
        // 1 Des 2026: peralatan di tiang (dikirim hanya bila ada, atau bila tiang ini sebelumnya punya)
        // 3 Des 2026: form baru (peralatan di tiap penyulang) = peralatan_tiang hanya tingkat TIANG; id tingkat PENYULANG lama pindah ke sirkuit
        $lamaAlat = $lama ? peralatanBarisTiang($lama) : [];
        if ($formBaru) {
            $petaAlat = petaPeralatanLengkap();
            $lamaTiang = array_values(array_filter($lamaAlat, fn ($id) => ($petaAlat[$id]['tingkat'] ?? 'PENYULANG') === 'TIANG'));
            $u['peralatan_tiang'] = $alatKirim !== null ? tiangPeralatanSimpan($alatKirim, $lamaTiang, $g, 'TIANG') : implode('|', $lamaTiang);
        } elseif ($alatKirim !== null) {
            $u['peralatan_tiang'] = tiangPeralatanSimpan($alatKirim, $lamaAlat, $g);
        }
        if ($alatKetKirim !== null) $u['peralatan_keterangan'] = mb_substr(trim((string)$alatKetKirim), 0, 120);
        $selisih = null;
        $pakaiAset = false;
        if (!$hilang) {
            $jarak = null;
            $terdaftar = $lama ? koordinatTerdaftar($lama) : null;
            if ($terdaftar) $jarak = jarakMeter($terdaftar[0], $terdaftar[1], $d['koordinat']['lat'], $d['koordinat']['lng']);
            if ($jarak !== null && $jarak > TIANG_TOLERANSI_M) {
                if (empty($d['dasarKoordinat'])) $g->tambah('dasar', 'Selisih koordinat lebih dari ' . TIANG_TOLERANSI_M . ' m: pilih koordinat yang dipakai.');
                $pakaiAset = ($d['dasarKoordinat'] ?? '') === 'TERDAFTAR';
            }
            $selisih = $jarak === null ? null : (int)round($jarak);
            $u['lat'] = $pakaiAset ? $terdaftar[0] : $d['koordinat']['lat'];
            $u['lng'] = $pakaiAset ? $terdaftar[1] : $d['koordinat']['lng'];
            $dariPeta = !$pakaiAset && strtoupper((string)($d['sumberKoordinat'] ?? '')) === 'PETA';
            $u['sumber_koordinat'] = $pakaiAset ? 'aset' : ($dariPeta ? 'peta' : 'lapangan');
            $u['akurasi_m'] = $pakaiAset || $dariPeta || !isset($d['akurasiM']) ? null : $d['akurasiM'];
            $u['jenis_tiang'] = $d['jenisTiang'] ?? '';
            $u['ukuran_tiang'] = $d['ukuranTiang'] ?? '';
            $u['sisi_jalan'] = $d['sisiJalan'] ?? '';
            $u['jumlah_sirkuit'] = count($sirkuitKirim);
        }
        if ($d['statusVerifikasi'] === 'TERVERIFIKASI') { $u['tanda_cek'] = ''; $u['perlu_review'] = ''; }
        // 9 Des 2026 (Ketua): nomor dibuat SAAT INPUT dari penyulang yang dipilih petugas/admin (bukan data awal).
        if (empty($d['nomorTiang']) && $d['statusVerifikasi'] !== 'TIDAK_DITEMUKAN') {
            $pnyPilih = '';
            foreach ($sirkuitKirim as $sc) { if (trim((string)($sc['penyulang'] ?? '')) !== '') { $pnyPilih = trim((string)$sc['penyulang']); break; } }
            $koorBaru = isset($u['lat'], $u['lng']) ? [(float)$u['lat'], (float)$u['lng']]
                : (isset($d['koordinat']) ? [(float)$d['koordinat']['lat'], (float)$d['koordinat']['lng']] : null);
            $indukNomor = trim((string)($d['refSebelumId'] ?? ''));
            if ($indukNomor === '' && !$baru) {
                $sk = $pdo->prepare("SELECT induk_tiang_id FROM tiang_sirkuit WHERE tiang_id = ? AND aktif = 1 AND TRIM(COALESCE(induk_tiang_id, '')) <> '' ORDER BY sirkuit_id LIMIT 1");
                $sk->execute([$id]);
                $indukNomor = trim((string)($sk->fetchColumn() ?: ''));
            }
            $otomatis = nomorOtomatisTiang($pdo, $pnyPilih, $indukNomor, $koorBaru);
            // 8 Des 2026: dua petugas bisa menghitung nomor yang sama (atau nomor lama sudah memakai kunci itu), jadi nomor
            // dari server wajib dicek ke nomor_kunci dan dinaikkan sampai bebas sebelum dipakai.
            for ($c = 0; $otomatis !== null && $c < 50; $c++) {
                if (!nomorKunciTerpakai($pdo, kunciNomorTiang($otomatis))) break;
                $otomatis = nomorBerikutTiang($otomatis);
            }
            if ($otomatis !== null && nomorKunciTerpakai($pdo, kunciNomorTiang($otomatis))) throw new TiangGalat(409, 'NOMOR_TIANG_SUDAH_ADA');
            if ($otomatis !== null) {
                $u['nomor_tiang'] = $otomatis;
                $u['nomor_kunci'] = kunciNomorTiang($otomatis);
                if (trim((string)($lama['nomor_tiang'] ?? '')) === '' && trim((string)($lama['nama'] ?? '')) !== '') $u['nomor_lama'] = (string)$lama['nama'];
            }
        }

        if (!empty($d['nomorTiang'])) {
            // nomor terkunci setelah TERVERIFIKASI: koreksi hanya lewat gantiNomorTiang (alasan + audit)
            $cur = $pdo->prepare('SELECT nama, nomor_tiang, nomor_lama, status_verifikasi FROM tiang_tiang WHERE tiang_id = ?');
            $cur->execute([$id]);
            $c = $cur->fetch(PDO::FETCH_ASSOC) ?: [];
            $nomorSekarang = trim((string)($c['nomor_tiang'] ?? ''));
            // 9 Des 2026 (Ketua): NOMOR TIANG justru HARUS bisa diubah admin lewat Edit (mis. salah ketik / penomoran lama);
            // yang tidak boleh diubah adalah NAMA / nomor ITB. Kunci nomor sesudah TERVERIFIKASI DICABUT — perubahan nomor tetap
            // dijaga keunikannya (NOMOR_TIANG_SUDAH_ADA + indeks unik) dan nomor lama disimpan di nomor_lama untuk jejak.
            $normNomor = static fn(string $v): string => preg_replace('/\s+/', '', strtoupper(trim($v)));
            $kunciLama = kunciNomorTiang($nomorSekarang);
            $kunciBaru = kunciNomorTiang($d['nomorTiang']);
            $ubahNomor = $nomorSekarang === ''
                ? false
                : (($kunciLama !== null && $kunciBaru !== null)
                    ? $kunciLama !== $kunciBaru
                    : $normNomor($nomorSekarang) !== $normNomor($d['nomorTiang']));
            $kunci = kunciNomorTiang($d['nomorTiang']);   // null = pola lama (tidak masuk indeks unik)
            // 9 Des 2026 (Ketua): "sudah dipakai" tanpa menyebut tiang mana membuat admin menebak, padahal daftar tiang yang
            // dilihatnya (aktif) tidak memuat nomor itu. Galat kini membawa tiang bentrok + statusnya; baris NONAKTIF ikut
            // dilaporkan karena indeks unik nomor_kunci berlaku untuknya juga.
            $sql = 'SELECT tiang_id, nomor_tiang, nama, status_verifikasi, aktif FROM tiang_tiang WHERE tiang_id <> ? AND (nomor_tiang = ? OR nama = ?'
                . ($kunci !== null ? ' OR nomor_kunci = ?' : '') . ') ORDER BY aktif DESC, tiang_id LIMIT 1';
            $param = [$id, $d['nomorTiang'], $d['nomorTiang']];
            if ($kunci !== null) $param[] = $kunci;
            $q = $pdo->prepare($sql);
            $q->execute($param);
            $bentrok = $q->fetch(PDO::FETCH_ASSOC);
            if ($bentrok) {
                $ket = trim((string)($bentrok['nomor_tiang'] ?? '')) !== '' ? (string)$bentrok['nomor_tiang'] : (string)($bentrok['nama'] ?? '');
                throw new TiangGalat(422, 'NOMOR_TIANG_SUDAH_ADA', [[
                    'field' => 'nomorTiang',
                    'pesan' => 'Dipakai tiang ' . ($ket === '' ? $bentrok['tiang_id'] : $ket) . ' · ' . $bentrok['tiang_id']
                        . ' (status ' . (trim((string)($bentrok['status_verifikasi'] ?? '')) ?: 'BELUM')
                        . (aktif($bentrok['aktif'] ?? false) ? '' : ', NONAKTIF') . ').',
                ]]);
            }
            $u['nomor_tiang'] = $d['nomorTiang'];
            $u['nomor_kunci'] = $kunci;
            if ($c === [] && $kunci === null) $u['nomor_lama'] = $nomorAsli;   // tiang baru berpola lama: teks asli tetap tersimpan
            // nomor lama tidak hilang: saat bentuk berganti, nomor yang lama disimpan di nomor_lama (bila belum ada)
            if ($ubahNomor && trim((string)($c['nomor_lama'] ?? '')) === '') {
                $u['nomor_lama'] = $nomorSekarang !== '' ? $nomorSekarang : (string)($c['nama'] ?? '');
            }
        }
        // 9 Des 2026 (Ketua): NAMA / nomor ITB TIDAK boleh diganti (referensi data aset) — blok penulisan nama untuk tiang
        // yang sudah ada dicabut lagi; nama hanya diisi saat tiang baru dibuat.
        if ($petugas) {
            unset($u['verifikasi_terakhir'], $u['diverifikasi_oleh']);   // dicatat admin saat verifikasi
            $u['data_awal_oleh'] = $user;
            $u['data_awal_nama'] = $namaUser;
            $u['data_awal_pada'] = $sekarang;
            if ($baru) $u += ['perlu_review' => '1', 'kategori_tiang' => $d['kategoriTiang'], 'kategori_lain' => $d['kategoriTiang'] === 'LAINNYA' ? trim((string)$d['kategoriLain']) : '',
                'ref_sebelum_id' => $d['refSebelumId'], 'ref_sesudah_id' => $d['refSesudahId']];
        }

        $milik = $id !== '' ? barisTiang($pdo, 'tiang_sirkuit', 'tiang_id = ?', [$id]) : [];
        $petaSirkuit = [];
        foreach ($milik as $r) $petaSirkuit[teks($r['sirkuit_id'])] = $r;
        $verif = $d['statusVerifikasi'] === 'TERVERIFIKASI';
        // foto yang sudah ada di server (atau diimpor) dihitung; foto baru dalam paket ini menambah / mengganti
        $fotoAda = ['TIANG' => isset($fotoBaru['TIANG']) || ($lama && teks($lama['foto_tiang_id']) !== ''), 'KEPALA' => isset($fotoBaru['KEPALA']) || ($lama && teks($lama['foto_kepala_id']) !== '')];
        if ($usul) $fotoAda = ['TIANG' => true, 'KEPALA' => true];   // foto tidak ikut usulan (foto lama tetap; admin melengkapinya)
        $ctx = ['jar' => $jar, 'segmen' => $segmen, 'switching' => $switching, 'tiang' => $tiang, 'tiangId' => $id, 'banyak' => count($sirkuitKirim),
            'lat' => $hilang ? null : $u['lat'], 'lng' => $hilang ? null : $u['lng'], 'verif' => $verif];
        $usSemua = [];
        foreach ($sirkuitKirim as $i => $s) $usSemua[] = isianSirkuitTiang($s, $i, $ctx, $g);
        if ($formBaru) {   // 3 Des 2026: peralatan tingkat PENYULANG per sirkuit (id yang sudah tercatat di sirkuit itu tetap diterima)
            foreach ($sirkuitKirim as $i => $s) {
                $a = $alatSirkuit[$i] ?? ['ids' => null, 'ket' => null];
                $lamaIds = isset($s['sirkuitId'], $petaSirkuit[$s['sirkuitId']]) ? pecahIdPeralatan($petaSirkuit[$s['sirkuitId']]['peralatan_sirkuit'] ?? null) : [];
                $usSemua[$i]['peralatan_sirkuit'] = tiangPeralatanSimpan($a['ids'] ?? [], $lamaIds, $g, 'PENYULANG', 'sirkuit' . $i);
                $usSemua[$i]['peralatan_keterangan'] = mb_substr(trim((string)($a['ket'] ?? '')), 0, 120);
            }
        }
        if (count($usSemua) === 1) $usSemua[0]['posisi'] = TIANG_POSISI[0];
        else foreach ($usSemua as $n => $us) {
            foreach ($usSemua as $m => $o) if ($m < $n && $us['posisi'] !== '' && $o['posisi'] === $us['posisi']) { $g->tambah('posisi', 'Posisi penyulang tidak boleh kembar.'); break; }
        }
        foreach ($sirkuitKirim as $i => $s) {
            if (isset($s['sirkuitId']) && !isset($petaSirkuit[$s['sirkuitId']])) $g->tambah('sirkuit' . $i, 'Sirkuit tidak ditemukan pada tiang ini.');
        }
        // Terverifikasi = data wajib lengkap + induk dikonfirmasi (nilai sesudah section diisi dari segmen) + kedua foto
        if ($verif && !$g->ada()) {
            $api = [];
            foreach ($usSemua as $us) {
                $o = [];
                foreach (TIANG_ISIAN_SIRKUIT as [$nama, $kol, $tipe]) $o[$nama] = $tipe === 'a' ? angka($us[$kol]) : teks($us[$kol]);
                $api[] = $o;
            }
            foreach (kurangTiangField(['jenisTiang' => $d['jenisTiang'] ?? '', 'ukuranTiang' => $d['ukuranTiang'] ?? '', 'sisiJalan' => $d['sisiJalan'] ?? '', 'foto' => $fotoAda, 'sirkuit' => $api]) as [$field, $label]) {
                $g->tambah($field, $label . ' wajib diisi.');
            }
        }
        lemparBilaAda($g);

        $ubahS = [];
        $baruS = [];
        $dipakai = [];
        foreach ($sirkuitKirim as $n => $s) {
            $us = $usSemua[$n];
            $us['status_verifikasi'] = $d['statusVerifikasi'];
            if ($verif) $us['tanda_cek_gawang'] = '';
            $us['aktif'] = true;
            $us['diubah_pada'] = $sekarang;
            $us['diubah_oleh'] = $user;
            if (isset($s['sirkuitId'])) { $dipakai[$s['sirkuitId']] = true; $ubahS[] = [$petaSirkuit[$s['sirkuitId']], $us]; }
            else $baruS[] = $us;
        }
        if (!$hilang) {
            foreach ($milik as $r) if (!isset($dipakai[teks($r['sirkuit_id'])]) && aktif($r['aktif'])) $ubahS[] = [$r, ['aktif' => false, 'diubah_pada' => $sekarang, 'diubah_oleh' => $user]];
        } elseif (!$sirkuitKirim) {
            foreach ($milik as $r) if (aktif($r['aktif'])) $ubahS[] = [$r, ['status_verifikasi' => 'TIDAK_DITEMUKAN', 'diubah_pada' => $sekarang, 'diubah_oleh' => $user]];
        }

        if ($usul) {   // 3 Des 2026: usulan = data tiang tidak diubah; isian + beda + alasan disimpan, catatan perubahan ditulis
            $beda = bedaUsulanTiang($lama, $u, $ubahS, $baruS);
            if (!$beda) throw new TiangGalat(409, 'USULAN_TANPA_PERUBAHAN');
            $sebelum = usulanTiangKeApi($lama);
            $isian = $d;
            unset($isian['opId'], $isian['revision']);
            $isian['sirkuit'] = [];
            foreach ($sirkuitKirim as $i => $s) {
                $a = $alatSirkuit[$i] ?? ['ids' => null, 'ket' => null];
                $isian['sirkuit'][] = $s + ($a['ids'] !== null ? ['peralatan' => array_values((array)$a['ids'])] : []) + ($a['ket'] !== null ? ['peralatanKeterangan' => (string)$a['ket']] : []);
            }
            if ($alatKirim !== null) $isian['peralatan'] = $alatKirim;
            if ($alatKetKirim !== null) $isian['peralatanKeterangan'] = $alatKetKirim;
            $alasan = trim((string)$d['alasan']);
            $pdo->prepare('UPDATE tiang_tiang SET usulan_data = ?, usulan_oleh = ?, usulan_oleh_nama = ?, usulan_pada = ?, usulan_alasan = ? WHERE tiang_id = ?')
                ->execute([json_encode(['data' => $isian, 'beda' => $beda], JSON_UNESCAPED_UNICODE), $user, $namaUser, $sekarang, $alasan, $id]);
            catatAuditTiang($pdo, $user, 'TIANG_USULAN', $id, $id . ' alasan: ' . $alasan . ' | ' . implode('; ', $beda)
                . (!empty($d['versiHp']) ? ' | versi HP: ' . $d['versiHp'] : '') . ($sebelum ? ' | menggantikan usulan ' . $sebelum['oleh'] . ' ' . $sebelum['pada'] : ''));
            $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ?');
            $q->execute([$id]);
            return ['tiang' => tiangKeApi($q->fetch(), barisTiang($pdo, 'tiang_sirkuit', 'tiang_id = ? AND aktif = 1', [$id])), 'selisihM' => $selisih, 'foto' => (object)[], 'usulan' => true];
        }

        if ($lama) {
            $beda = bedaKolom($lama, $u);
            ubahBarisTiang($pdo, 'tiang_tiang', 'tiang_id', $id, $u + ['revision' => (int)$lama['revision'] + 1]);
            catatAuditTiang($pdo, $user, 'TIANG_VERIFIKASI', $id,
                $id . ' ' . $d['statusVerifikasi'] . ($selisih !== null ? ' selisih ' . $selisih . ' m' : '') . ($pakaiAset ? ' dasar koordinat terdaftar' : '') . ($beda ? ': ' . $beda : ''));
        } else {
            for ($coba = 0;; $coba++) {
                $id = idTiangBaru($pdo);
                try {
                    sisipBarisTiang($pdo, 'tiang_tiang', ['tiang_id' => $id, 'nama' => $d['nama'] ?? '', 'kode_nama_aset' => $kodeBaru, 'lat_aset' => '', 'lng_aset' => '', 'status_aset' => 'BARU',
                        'keterangan_sumber' => 'Tiang baru dari lapangan', 'tanda_cek' => '', 'aktif' => true, 'revision' => 1, 'urut' => urutBerikut($pdo, 'tiang_tiang')] + $u);
                    break;
                } catch (PDOException $e) {
                    // 8 Des 2026: bentrok nomor tiang bukan galat acak — mengulang dengan tiang_id baru tidak menolong (nomornya
                    // sama). Beri galat domain supaya HP menampilkan pesan jelas, bukan "Kesalahan server".
                    $pesanDb = (string)$e->getMessage();
                    if (str_contains($pesanDb, 'ux_tiang_nomor_kunci') || str_contains($pesanDb, 'nomor_kunci')) throw new TiangGalat(409, 'NOMOR_TIANG_SUDAH_ADA');
                    if ((string)$e->getCode() !== '23000' || $coba >= 3) throw $e;
                }
            }
            catatAuditTiang($pdo, $user, $petugas ? 'TIANG_BARU_PETUGAS' : 'TIANG_BARU', $id, $id . ' ' . ($d['nama'] ?? '') . ' (' . ($kodeBaru ?: TIANG_KODE_LAIN) . ')');
        }
        foreach ($ubahS as [$r, $us]) ubahBarisTiang($pdo, 'tiang_sirkuit', 'sirkuit_id', teks($r['sirkuit_id']), $us + ['revision' => (int)$r['revision'] + 1]);
        foreach ($baruS as $us) {
            sisipBarisTiang($pdo, 'tiang_sirkuit', ['sirkuit_id' => uuidV4(), 'tiang_id' => $id, 'segmen_aset' => '', 'revision' => 1, 'urut' => urutBerikut($pdo, 'tiang_sirkuit')] + $us);
        }

        if ($mode === 'SETUJU') {   // 3 Des 2026: usulan petugas diterapkan admin -> usulan dikosongkan, keputusan dicatat
            $sebelum = usulanTiangKeApi($lama ?? []);
            $pdo->prepare('UPDATE tiang_tiang SET usulan_data = NULL, usulan_oleh = NULL, usulan_pada = NULL, usulan_alasan = NULL WHERE tiang_id = ?')->execute([$id]);
            catatAuditTiang($pdo, $user, 'TIANG_USULAN_SETUJU', $id, $id . ' usulan ' . ($sebelum['oleh'] ?? '') . ' ' . ($sebelum['pada'] ?? '') . ' disetujui'
                . ($catatanSetuju !== '' ? ': ' . $catatanSetuju : ''));
        }
        if ($petugas) {   // usulan nomor saat data awal masuk (admin menghitung ulang saat verifikasi: getUsulNomorTiang)
            $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ?');
            $q->execute([$id]);
            $usul = usulNomorTiang($pdo, $q->fetch());
            $pdo->prepare('UPDATE tiang_tiang SET nomor_usulan = ? WHERE tiang_id = ?')->execute([$usul['nomor'], $id]);
        }
        $konfirmasi = $fotoBaru ? simpanFotoPaket($pdo, 'TIANG', $id, $lama ? kodeJalurTiang($lama) : ($kodeBaru ?: TIANG_KODE_LAIN), $fotoBaru, FOTO_SLOT_TIANG, 'tiang_tiang', 'tiang_id', $sekarang, $dibuat, $hapusNanti) : [];
        $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ?');
        $q->execute([$id]);
        $hasil = ['tiang' => tiangKeApi($q->fetch(), barisTiang($pdo, 'tiang_sirkuit', 'tiang_id = ? AND aktif = 1', [$id])), 'selisihM' => $selisih, 'foto' => (object)$konfirmasi];
        return $hasil;
    });
    } catch (Throwable $e) {
        foreach ($dibuat as $f) @unlink($f);   // paket gagal: berkas baru ikut dibuang
        throw $e;
    }
    foreach ($hapusNanti as $rel) hapusBerkasFotoBilaYatim($pdo, $rel);
    return $hasil;
}

/* ===== simpanSegmen (98_Segmen.js simpanSegmen_) ===== */

const SGM_AWAL = ['GI', 'SWITCHING', 'GARDU', 'PERCABANGAN', 'UJUNG_KABEL'];
const SGM_AKHIR = ['SWITCHING', 'GARDU', 'PERCABANGAN', 'UJUNG_KABEL', 'UJUNG'];
const SGM_KABEL = ['N2XSEBY - 1 CORE', 'NA2XSEYBY - 3 CORE'];
const SGM_MAKS_BARIS = 5000;
const SWC_MAKS_BARIS = 3000;

function skemaSegmenSimpan(): array
{
    return [
        'opId' => ['t' => 'teks', 'wajib' => true, 'maks' => 64, 'pola' => POLA_OP_ID, 'label' => 'ID operasi'],
        'segmenId' => ['t' => 'teks', 'maks' => 20, 'pola' => '/^SGM-\d{4,}$/', 'label' => 'ID segmen'],
        'revision' => ['t' => 'angka', 'bulat' => true, 'min' => 1, 'label' => 'Revisi'],
        'aktif' => ['t' => 'bool', 'label' => 'Aktif'],
        'nama' => ['t' => 'teks', 'wajib' => true, 'maks' => 100, 'label' => 'Nama Segmen'],
        'penyulang' => ['t' => 'teks', 'wajib' => true, 'maks' => 80, 'label' => 'Penyulang'],
        'sectionId' => ['t' => 'teks', 'wajib' => true, 'maks' => 64, 'pola' => '/^[0-9A-Za-z_-]+$/', 'label' => 'Section'],
        'urutan' => ['t' => 'angka', 'bulat' => true, 'min' => 1, 'max' => 99999, 'label' => 'Urutan'],
        'indukSegmenId' => ['t' => 'teks', 'maks' => 20, 'pola' => '/^SGM-\d{4,}$/', 'label' => 'Segmen Induk'],
        'awalJenis' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => SGM_AWAL, 'label' => 'Jenis Titik Awal'],
        'awalNama' => ['t' => 'teks', 'wajib' => true, 'maks' => 80, 'label' => 'Nama Titik Awal'],
        'awalSwitchingId' => ['t' => 'teks', 'maks' => 20, 'pola' => '/^SWC-\d{4,}$/', 'label' => 'Switching Awal'],
        'akhirJenis' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => SGM_AKHIR, 'label' => 'Jenis Titik Akhir'],
        'akhirNama' => ['t' => 'teks', 'wajib' => true, 'maks' => 80, 'label' => 'Nama Titik Akhir'],
        'akhirSwitchingId' => ['t' => 'teks', 'maks' => 20, 'pola' => '/^SWC-\d{4,}$/', 'label' => 'Switching Akhir'],
        'segmenItb' => ['t' => 'teks', 'maks' => 200, 'label' => 'Segmen ITB'],
        'catatan' => ['t' => 'teks', 'maks' => 300, 'multiBaris' => true, 'maksBaris' => 6, 'label' => 'Catatan'],
        'jenisSegmen' => ['t' => 'pilihan', 'pilihan' => ['UDARA', 'KABEL_TANAH'], 'label' => 'Jenis Segmen'],
        'jenisKabel' => ['t' => 'pilihan', 'pilihan' => SGM_KABEL, 'label' => 'Jenis Kabel'],
        'ukuranMm2' => ['t' => 'angka', 'min' => 1, 'max' => 2000, 'label' => 'Ukuran mm²'],
        'panjangKabelM' => ['t' => 'angka', 'min' => 0.1, 'max' => 100000, 'label' => 'Panjang Kabel'],
        'penghantarId' => ['t' => 'teks', 'maks' => 40, 'pola' => '/^[0-9A-Za-z._-]+$/', 'label' => 'Penghantar'],
    ];
}

function idBerikutTiang(PDO $pdo, string $tabel, string $kolom, string $awalan): string
{
    $maks = 0;
    foreach ($pdo->query(kunciUntukUbah($pdo, "SELECT $kolom FROM $tabel"))->fetchAll(PDO::FETCH_COLUMN) as $v) {
        if (preg_match('/^' . $awalan . '-(\d+)$/', teks($v), $m) && (int)$m[1] > $maks) $maks = (int)$m[1];
    }
    return $awalan . '-' . str_pad((string)($maks + 1), 4, '0', STR_PAD_LEFT);
}

/** simpanSegmen { opId, segmenId?, revision?, aktif?, ...isian } -> { segmen } (jumlah tiang 0 di jawaban simpan, seperti Apps Script). */
function aksiSimpanSegmen(array $data, array $tiket): array
{
    $pdo = db();
    $user = (string)$tiket['u'];
    $g = new KumpulGalat();
    $d = validasiTiang($data, skemaSegmenSimpan(), $g);
    if (isset($data['catatan']) && is_string($data['catatan']) && isset($d['catatan']) && count(explode("\n", $d['catatan'])) > 6) $g->tambah('catatan', 'Catatan maksimal 6 baris.');
    lemparBilaAda($g);
    $hasil = denganOperasi($pdo, $d['opId'], function () use ($pdo, $d, $user, $g) {
        $jar = jaringanKonteks($pdo);
        $switching = [];
        foreach (barisTiang($pdo, 'tiang_switching') as $r) if (aktif($r['aktif'])) $switching[teks($r['switching_id'])] = true;
        $rows = array_values(array_filter(barisTiang($pdo, 'tiang_segmen'), fn ($r) => teks($r['segmen_id']) !== ''));
        $baru = empty($d['segmenId']);
        $lama = null;
        if (!$baru) {
            $q = $pdo->prepare(kunciUntukUbah($pdo, 'SELECT * FROM tiang_segmen WHERE segmen_id = ?'));
            $q->execute([$d['segmenId']]);
            $lama = $q->fetch() ?: null;
            if (!$lama) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
            if (isset($d['revision']) && (int)$lama['revision'] !== (int)$d['revision']) throw new TiangGalat(409, 'KONFLIK_REVISION');
        } elseif (count($rows) >= SGM_MAKS_BARIS) throw new TiangGalat(422, 'TERLALU_BANYAK');
        $id = $baru ? idBerikutTiang($pdo, 'tiang_segmen', 'segmen_id', 'SGM') : $d['segmenId'];
        $u = [];
        foreach (SEGMEN_ISIAN as [$api, $kol]) $u[$kol] = $d[$api] ?? '';
        $pny = $jar['penyulang'][strtoupper((string)$u['penyulang'])] ?? null;
        if ($pny === null) { $g->tambah('penyulang', 'Penyulang "' . $u['penyulang'] . '" tidak dikenal.'); lemparBilaAda($g); }
        $u['penyulang'] = $pny;
        $sec = $jar['section'][$u['section_id']] ?? null;
        if (!$sec) $g->tambah('sectionId', 'Section tidak ditemukan.');
        elseif ($sec['penyulang'] !== $pny) $g->tambah('sectionId', 'Section tidak sesuai penyulang.');
        foreach (['awal_switching_id' => 'awalSwitchingId', 'akhir_switching_id' => 'akhirSwitchingId'] as $kol => $api) {
            if ($u[$kol] !== '' && !isset($switching[$u[$kol]])) $g->tambah($api, 'Switching ' . $u[$kol] . ' tidak ditemukan.');
        }
        if ($u['induk_segmen_id'] !== '') {
            $induk = null;
            foreach ($rows as $r) if (teks($r['segmen_id']) === $u['induk_segmen_id'] && aktif($r['aktif'])) { $induk = $r; break; }
            if (!$induk || $u['induk_segmen_id'] === $id) $g->tambah('indukSegmenId', 'Segmen induk tidak valid.');
            elseif (teks($induk['penyulang']) !== $pny) $g->tambah('indukSegmenId', 'Segmen induk beda penyulang.');
        }
        $nama = mb_strtoupper((string)$u['nama']);
        foreach ($rows as $r) {
            if (teks($r['segmen_id']) === $id || !aktif($r['aktif'])) continue;
            if (teks($r['section_id']) === $u['section_id'] && mb_strtoupper(teks($r['nama'])) === $nama) $g->tambah('nama', 'Nama segmen "' . $u['nama'] . '" sudah dipakai di section ini.');
        }
        if ($u['urutan'] === '') {
            $maks = 0;
            foreach ($rows as $r) if (teks($r['penyulang']) === $pny) $maks = max($maks, (int)(angka($r['urutan']) ?? 0));
            $u['urutan'] = $maks + 10;
        }
        $u['jenis_segmen'] = $u['jenis_segmen'] ?: 'UDARA';
        if ($u['jenis_segmen'] === 'KABEL_TANAH') {
            $q = $pdo->prepare('SELECT COUNT(*) FROM tiang_sirkuit WHERE aktif = 1 AND segmen_id = ?');
            $q->execute([$id]);
            $isi = (int)$q->fetchColumn();
            if ($isi) $g->tambah('jenisSegmen', 'Segmen kabel tanah tidak boleh berisi tiang (' . $isi . ' tiang terdaftar).');
            $u['status_data'] = $u['jenis_kabel'] !== '' && $u['ukuran_mm2'] !== '' && $u['panjang_kabel_m'] !== '' ? 'LENGKAP' : 'KURANG';
        } else {
            foreach (['jenis_kabel', 'ukuran_mm2', 'panjang_kabel_m', 'penghantar_id'] as $k) $u[$k] = '';
            $u['status_data'] = '';
        }
        lemparBilaAda($g);
        $u['aktif'] = $d['aktif'] ?? ($lama ? aktif($lama['aktif']) : true);
        $u['diubah_pada'] = sekarangIsoTiang();
        $u['diubah_oleh'] = $user;
        if ($lama) {
            $beda = bedaKolom($lama, $u);
            ubahBarisTiang($pdo, 'tiang_segmen', 'segmen_id', $id, $u + ['revision' => (int)$lama['revision'] + 1]);
            catatAuditTiang($pdo, $user, 'SEGMEN_UBAH', $id, $id . ': ' . ($beda ?: 'tanpa perubahan isian'));
        } else {
            sisipBarisTiang($pdo, 'tiang_segmen', ['segmen_id' => $id, 'revision' => 1, 'status_verifikasi' => 'BELUM', 'urut' => urutBerikut($pdo, 'tiang_segmen')] + $u);
            catatAuditTiang($pdo, $user, 'SEGMEN_BARU', $id, $id . ' ' . $u['nama'] . ' (' . $pny . ')');
        }
        $q = $pdo->prepare('SELECT * FROM tiang_segmen WHERE segmen_id = ?');
        $q->execute([$id]);
        return ['segmen' => segmenKeApi($q->fetch(), [])];
    });
    return $hasil;
}

/* ===== simpanSwitching (96_Master_Switching.js simpanSwitching_ / isianSwitching_) ===== */

const SWC_JENIS = ['PMT', 'ACR', 'SSO', 'LBS', 'FCO', 'DS'];
const SWC_BISA_TRIP = ['PMT' => true, 'ACR' => true, 'FCO' => true];
const SWC_KOLOM_FCO = ['fungsi_fco', 'fuse_tipe', 'fuse_rating'];
const SWC_BOOL = ['titik_hubung', 'bisa_trip', 'catat_gangguan', 'baca_arus', 'baca_tegangan', 'terhubung_scada'];

function skemaSwitchingSimpan(): array
{
    $p = fn ($m, $o = []) => ['t' => 'teks', 'maks' => $m] + $o;
    return [
        'opId' => ['t' => 'teks', 'wajib' => true, 'maks' => 64, 'pola' => POLA_OP_ID, 'label' => 'ID operasi'],
        'switchingId' => $p(20, ['pola' => '/^SWC-\d{4,}$/', 'label' => 'ID switching']),
        'revision' => ['t' => 'angka', 'bulat' => true, 'min' => 1, 'label' => 'Revisi'],
        'koordinat' => ['t' => 'koordinat', 'wajib' => true, 'label' => 'Koordinat'],
        'statusVerifikasi' => ['t' => 'pilihan', 'pilihan' => ['TERVERIFIKASI', 'PERLU_PERBAIKAN'], 'label' => 'Status Verifikasi'],
        'aktif' => ['t' => 'bool', 'label' => 'Aktif'],
        'jenis' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => SWC_JENIS, 'label' => 'Jenis'],
        'nama' => $p(80, ['wajib' => true, 'label' => 'Nama']),
        'penyulang' => $p(80, ['wajib' => true, 'label' => 'Penyulang']),
        'sectionId' => $p(64, ['pola' => '/^[0-9A-Za-z_-]+$/', 'label' => 'Section']),
        'kodeAset' => $p(40, ['label' => 'Kode Aset']), 'merkKontroler' => $p(60, ['label' => 'Merk Kontroler']), 'tipeKontroler' => $p(60, ['label' => 'Tipe Kontroler']),
        'versiFirmware' => $p(40, ['label' => 'Versi Firmware']), 'rasioCt' => $p(30, ['label' => 'Rasio CT']), 'rasioVt' => $p(30, ['label' => 'Rasio VT']),
        'merk' => $p(60, ['label' => 'Merk']), 'tipe' => $p(60, ['label' => 'Tipe']), 'nomorSeri' => $p(60, ['label' => 'Nomor Seri']),
        'tahunPasang' => ['t' => 'angka', 'bulat' => true, 'min' => 1950, 'max' => 2100, 'label' => 'Tahun Pasang'],
        'ratingKv' => ['t' => 'angka', 'min' => 0, 'max' => 1000, 'label' => 'Rating kV'],
        'ratingA' => ['t' => 'angka', 'min' => 0, 'max' => 100000, 'label' => 'Rating A'],
        'kapasitasPutusKa' => ['t' => 'angka', 'min' => 0, 'max' => 1000, 'label' => 'Kapasitas Putus'],
        'media' => ['t' => 'pilihan', 'pilihan' => ['VAKUM', 'SF6', 'MINYAK', 'UDARA'], 'label' => 'Media'],
        'penggerak' => ['t' => 'pilihan', 'pilihan' => ['MANUAL', 'MOTOR'], 'label' => 'Penggerak'],
        'tiangId' => $p(40, ['pola' => POLA_ID_TIANG, 'label' => 'Tiang']),
        'switchingHuluId' => $p(20, ['pola' => '/^SWC-\d{4,}$/', 'label' => 'Switching Hulu']),
        'posisiNormal' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => ['NC', 'NO'], 'label' => 'Posisi Normal'],
        'titikHubung' => ['t' => 'bool', 'label' => 'Titik Hubung'],
        'tiangSisiA' => $p(40, ['pola' => POLA_ID_TIANG, 'label' => 'Tiang Sisi A']), 'tiangSisiB' => $p(40, ['pola' => POLA_ID_TIANG, 'label' => 'Tiang Sisi B']),
        'penyulangSisiB' => $p(80, ['label' => 'Penyulang Sisi B']),
        'bisaTrip' => ['t' => 'bool', 'label' => 'Bisa Trip'], 'catatGangguan' => ['t' => 'bool', 'label' => 'Catat Gangguan'], 'bacaArus' => ['t' => 'bool', 'label' => 'Baca Arus'],
        'bacaTegangan' => ['t' => 'bool', 'label' => 'Baca Tegangan'], 'terhubungScada' => ['t' => 'bool', 'label' => 'Terhubung SCADA'],
        'kodeRtu' => $p(40, ['label' => 'Kode RTU']),
        'mediaKomunikasi' => ['t' => 'pilihan', 'pilihan' => ['GSM', 'RADIO', 'FO'], 'label' => 'Media Komunikasi'],
        'fungsiFco' => ['t' => 'pilihan', 'pilihan' => ['CABANG', 'GARDU'], 'label' => 'Fungsi FCO'],
        'fuseTipe' => ['t' => 'pilihan', 'pilihan' => ['K', 'T', 'H'], 'label' => 'Tipe Fuse'], 'fuseRating' => $p(20, ['label' => 'Rating Fuse']),
        'statusOperasi' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => ['OPERASI', 'TIDAK_OPERASI', 'DIBONGKAR'], 'label' => 'Status Operasi'],
        'kondisi' => ['t' => 'pilihan', 'pilihan' => ['BAIK', 'PERLU_PERBAIKAN', 'RUSAK'], 'label' => 'Kondisi'],
        'catatan' => ['t' => 'teks', 'maks' => 300, 'multiBaris' => true, 'maksBaris' => 6, 'label' => 'Catatan'],
    ];
}

/** simpanSwitching { opId, switchingId?, revision?, koordinat, statusVerifikasi?, aktif?, foto?, ...isian } -> { switching, foto }. */
function aksiSimpanSwitching(array $data, array $tiket): array
{
    $pdo = db();
    $user = (string)$tiket['u'];
    $g = new KumpulGalat();
    $sisa = $data;
    unset($sisa['foto']);
    $d = validasiTiang($sisa, skemaSwitchingSimpan(), $g);
    if (isset($d['catatan']) && count(explode("\n", $d['catatan'])) > 6) $g->tambah('catatan', 'Catatan maksimal 6 baris.');
    $fotoBaru = bacaFotoKiriman($data['foto'] ?? null, $g, FOTO_SLOT_SWITCHING);
    lemparBilaAda($g);
    $dibuat = [];
    $hapusNanti = [];
    try {
        $hasil = denganOperasi($pdo, $d['opId'], function () use ($pdo, $d, $user, $g, $fotoBaru, &$dibuat, &$hapusNanti) {
            $jar = jaringanKonteks($pdo);
            $rows = array_values(array_filter(barisTiang($pdo, 'tiang_switching'), fn ($r) => teks($r['switching_id']) !== ''));
            $baru = empty($d['switchingId']);
            $lama = null;
            if (!$baru) {
                $q = $pdo->prepare(kunciUntukUbah($pdo, 'SELECT * FROM tiang_switching WHERE switching_id = ?'));
                $q->execute([$d['switchingId']]);
                $lama = $q->fetch() ?: null;
                if (!$lama) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
                if (isset($d['revision']) && (int)$lama['revision'] !== (int)$d['revision']) throw new TiangGalat(409, 'KONFLIK_REVISION');
            } elseif (count($rows) >= SWC_MAKS_BARIS) throw new TiangGalat(422, 'TERLALU_BANYAK');
            $id = $baru ? idBerikutTiang($pdo, 'tiang_switching', 'switching_id', 'SWC') : $d['switchingId'];
            $u = [];
            foreach (SWITCHING_ISIAN as [$api, $kol, $tipe]) {
                $v = $d[$api] ?? null;
                $u[$kol] = $v ?? ($tipe === 'b' ? false : '');
            }
            $pny = $jar['penyulang'][strtoupper((string)$u['penyulang'])] ?? null;
            if ($pny === null) { $g->tambah('penyulang', 'Penyulang "' . $u['penyulang'] . '" tidak dikenal.'); lemparBilaAda($g); }
            $u['penyulang'] = $pny;
            if ($u['section_id'] !== '') {
                $sec = $jar['section'][$u['section_id']] ?? null;
                if (!$sec) $g->tambah('sectionId', 'Section tidak ditemukan.');
                elseif ($sec['penyulang'] !== $pny) $g->tambah('sectionId', 'Section tidak sesuai penyulang.');
            }
            if ($u['titik_hubung']) {
                $b = $jar['penyulang'][strtoupper((string)$u['penyulang_sisi_b'])] ?? null;
                if ($b === null) $g->tambah('penyulangSisiB', 'Penyulang sisi B tidak dikenal.');
                elseif ($b === $pny) $g->tambah('penyulangSisiB', 'Penyulang sisi B sama dengan penyulang.');
                else $u['penyulang_sisi_b'] = $b;
            } else {
                $u['tiang_sisi_a'] = '';
                $u['tiang_sisi_b'] = '';
                $u['penyulang_sisi_b'] = '';
            }
            if (!array_key_exists('bisaTrip', $d)) $u['bisa_trip'] = !empty(SWC_BISA_TRIP[$u['jenis']]);
            if ($u['jenis'] !== 'FCO') foreach (SWC_KOLOM_FCO as $k) $u[$k] = '';
            if (!$u['terhubung_scada']) { $u['kode_rtu'] = ''; $u['media_komunikasi'] = ''; }
            $peta = [];
            foreach ($rows as $r) $peta[teks($r['switching_id'])] = $r;
            if ($u['switching_hulu_id'] !== '') {
                if ($u['switching_hulu_id'] === ($d['switchingId'] ?? '')) $g->tambah('switchingHuluId', 'Switching hulu tidak boleh diri sendiri.');
                elseif (!isset($peta[$u['switching_hulu_id']]) || !aktif($peta[$u['switching_hulu_id']]['aktif'])) $g->tambah('switchingHuluId', 'Switching hulu tidak ditemukan.');
                else {
                    $lihat = [];
                    $cur = $u['switching_hulu_id'];
                    while ($cur !== '' && isset($peta[$cur]) && !isset($lihat[$cur])) {
                        if (!empty($d['switchingId']) && $cur === $d['switchingId']) { $g->tambah('switchingHuluId', 'Rantai hulu berputar.'); break; }
                        $lihat[$cur] = true;
                        $cur = teks($peta[$cur]['switching_hulu_id']);
                    }
                }
            }
            $nama = mb_strtoupper((string)$u['nama']);
            foreach ($rows as $r) {
                if (teks($r['switching_id']) === $id || !aktif($r['aktif'])) continue;
                if (mb_strtoupper(teks($r['penyulang'])) === mb_strtoupper($pny) && mb_strtoupper(teks($r['nama'])) === $nama) $g->tambah('nama', 'Nama switching "' . $u['nama'] . '" sudah dipakai di penyulang ini.');
            }
            lemparBilaAda($g);
            $sekarang = sekarangIsoTiang();
            $u['lat'] = $d['koordinat']['lat'];
            $u['lng'] = $d['koordinat']['lng'];
            $u['status_verifikasi'] = $d['statusVerifikasi'] ?? 'TERVERIFIKASI';
            $u['verifikasi_terakhir'] = $sekarang;
            $u['aktif'] = $d['aktif'] ?? ($lama ? aktif($lama['aktif']) : true);
            $u['diubah_pada'] = $sekarang;
            $u['diubah_oleh'] = $user;
            $semua = array_map(fn ($r) => $lama && teks($r['switching_id']) === $id ? array_merge($r, $u) : $r, $rows);
            if (!$lama) $semua[] = array_merge(['switching_id' => $id], $u);
            $u['proteksi_hulu_id'] = proteksiHuluSwitching($semua)[$id] ?? '';
            if ($lama) {
                $beda = bedaKolom($lama, $u);
                ubahBarisTiang($pdo, 'tiang_switching', 'switching_id', $id, $u + ['revision' => (int)$lama['revision'] + 1]);
                catatAuditTiang($pdo, $user, 'SWITCHING_UBAH', $id, $id . ': ' . ($beda ?: 'tanpa perubahan isian (verifikasi ulang)'));
            } else {
                sisipBarisTiang($pdo, 'tiang_switching', ['switching_id' => $id, 'revision' => 1, 'foto_unit_id' => '', 'foto_nameplate_id' => '', 'foto_kontroler_id' => '', 'sirkuit_id' => '',
                    'urut' => urutBerikut($pdo, 'tiang_switching')] + $u);
                catatAuditTiang($pdo, $user, 'SWITCHING_BARU', $id, $id . ' ' . $u['jenis'] . ' ' . $u['nama'] . ' (' . $u['penyulang'] . ')');
            }
            $konfirmasi = $fotoBaru ? simpanFotoPaket($pdo, 'SWITCHING', $id, 'Switching', $fotoBaru, FOTO_SLOT_SWITCHING, 'tiang_switching', 'switching_id', $sekarang, $dibuat, $hapusNanti) : [];
            $q = $pdo->prepare('SELECT * FROM tiang_switching WHERE switching_id = ?');
            $q->execute([$id]);
            return ['switching' => switchingKeApi($q->fetch(), $u['proteksi_hulu_id']), 'foto' => (object)$konfirmasi];
        });
    } catch (Throwable $e) {
        foreach ($dibuat as $f) @unlink($f);
        throw $e;
    }
    foreach ($hapusNanti as $rel) hapusBerkasFotoBilaYatim($pdo, $rel);
    return $hasil;
}

/**
 * uploadFotoSwitching { opId, switchingId, slot UNIT | NAMEPLATE | KONTROLER, sha256, ukuranByte, data } -> { switching, foto }.
 * Foto susulan untuk switching yang sudah ada (rincian switching). Tidak menaikkan `revision`; foto yang diganti dibuang berkasnya.
 */
function aksiUploadFotoSwitching(array $data, array $tiket): array
{
    $pdo = db();
    $user = (string)$tiket['u'];
    $g = new KumpulGalat();
    $fotoKolom = ['sha256' => 1, 'ukuranByte' => 1, 'data' => 1];
    $d = validasiTiang(array_diff_key($data, $fotoKolom), [
        'opId' => ['t' => 'teks', 'wajib' => true, 'maks' => 64, 'pola' => POLA_OP_ID, 'label' => 'ID operasi'],
        'switchingId' => ['t' => 'teks', 'wajib' => true, 'maks' => 20, 'pola' => '/^SWC-\d{4,}$/', 'label' => 'ID switching'],
        'slot' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => array_keys(FOTO_SLOT_SWITCHING), 'label' => 'Slot foto'],
    ], $g);
    $fotoBaru = isset($d['slot']) ? bacaFotoKiriman([$d['slot'] => array_intersect_key($data, $fotoKolom)], $g, FOTO_SLOT_SWITCHING) : [];
    lemparBilaAda($g);
    $dibuat = [];
    $hapusNanti = [];
    try {
        $hasil = denganOperasi($pdo, $d['opId'], function () use ($pdo, $d, $user, $fotoBaru, &$dibuat, &$hapusNanti) {
            $q = $pdo->prepare(kunciUntukUbah($pdo, 'SELECT * FROM tiang_switching WHERE switching_id = ?'));
            $q->execute([$d['switchingId']]);
            if (!$q->fetch()) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
            $sekarang = sekarangIsoTiang();
            $konfirmasi = simpanFotoPaket($pdo, 'SWITCHING', $d['switchingId'], 'Switching', $fotoBaru, FOTO_SLOT_SWITCHING, 'tiang_switching', 'switching_id', $sekarang, $dibuat, $hapusNanti);
            ubahBarisTiang($pdo, 'tiang_switching', 'switching_id', $d['switchingId'], ['diubah_pada' => $sekarang, 'diubah_oleh' => $user]);
            catatAuditTiang($pdo, $user, 'SWITCHING_FOTO', $d['switchingId'], $d['switchingId'] . ' foto ' . $d['slot']);
            $rows = array_values(array_filter(barisTiang($pdo, 'tiang_switching'), fn ($r) => teks($r['switching_id']) !== ''));
            $hulu = proteksiHuluSwitching($rows);
            $q = $pdo->prepare('SELECT * FROM tiang_switching WHERE switching_id = ?');
            $q->execute([$d['switchingId']]);
            return ['switching' => switchingKeApi($q->fetch(), $hulu[$d['switchingId']] ?? ''), 'foto' => (object)$konfirmasi];
        });
    } catch (Throwable $e) {
        foreach ($dibuat as $f) @unlink($f);
        throw $e;
    }
    foreach ($hapusNanti as $rel) hapusBerkasFotoBilaYatim($pdo, $rel);
    return $hasil;
}

/** getFotoSwitching { switchingId, slot UNIT | NAMEPLATE | KONTROLER, ukuran? } -> foto (bentuk sama getFotoTiang). */
function aksiGetFotoSwitching(array $data, array $tiket): array
{
    $g = new KumpulGalat();
    $d = validasiTiang($data, [
        'switchingId' => ['t' => 'teks', 'wajib' => true, 'maks' => 20, 'pola' => '/^SWC-\d{4,}$/', 'label' => 'ID switching'],
        'slot' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => array_keys(FOTO_SLOT_SWITCHING), 'label' => 'Slot foto'],
        'ukuran' => ['t' => 'pilihan', 'pilihan' => ['KECIL', 'PENUH'], 'label' => 'Ukuran'],
    ], $g);
    lemparBilaAda($g);
    return jawabFotoBerkas(db(), 'SWITCHING', $d['switchingId'], $d['slot'], $d['ukuran'] ?? 'KECIL') + ['switchingId' => $d['switchingId']];
}

/** getFotoTiang { tiangId, slot TIANG | KEPALA, ukuran? KECIL | PENUH } -> { tiangId, slot, mime, kecil, ukuranByte, data base64 }. */
function aksiGetFotoTiang(array $data, array $tiket): array
{
    $g = new KumpulGalat();
    $d = validasiTiang($data, [
        'tiangId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40, 'pola' => POLA_ID_TIANG, 'label' => 'ID tiang'],
        'slot' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => array_keys(FOTO_SLOT_TIANG), 'label' => 'Slot foto'],
        'ukuran' => ['t' => 'pilihan', 'pilihan' => ['KECIL', 'PENUH'], 'label' => 'Ukuran'],
    ], $g);
    lemparBilaAda($g);
    return jawabFotoBerkas(db(), 'TIANG', $d['tiangId'], $d['slot'], $d['ukuran'] ?? 'KECIL') + ['tiangId' => $d['tiangId']];
}

/**
 * 9 Des 2026 (Ketua): isi peta kode penyulang (3 huruf) -> nama penyulang. Dipakai migrasi nomor tiang karena
 * tiang_sirkuit.penyulang hanya terisi sebagian, sedangkan kode_nama_aset selalu ada. Menulis tiang_awalan.
 * Data: { daftar: [{ kode: 'BIK', penyulang: 'Bikang' }, ...] }
 */
function aksiSimpanPenyulangKode(array $data, array $tiket): array
{
    $daftar = $data['daftar'] ?? null;
    if (!is_array($daftar) || !$daftar) throw new TiangGalat(422, 'DAFTAR_PENYULANG_KOSONG');
    if (count($daftar) > 200) throw new TiangGalat(422, 'DAFTAR_PENYULANG_TERLALU_BANYAK');
    $pdo = db();
    $user = (string)$tiket['u'];
    $sekarang = sekarangIsoTiang();
    $simpan = $gagal = 0;
    $tolak = [];
    return denganTransaksi($pdo, function () use ($pdo, $daftar, $user, $sekarang, &$simpan, &$gagal, &$tolak) {
        foreach ($daftar as $b) {
            $kode = strtoupper(trim((string)($b['kode'] ?? '')));
            $nama = trim((string)($b['penyulang'] ?? ''));
            if (!preg_match('/^[A-Z0-9]{2,6}$/', $kode) || $nama === '' || mb_strlen($nama) > 80) {
                $gagal++;
                $tolak[] = $kode . ' ' . $nama;
                continue;
            }
            $q = $pdo->prepare('SELECT revision FROM tiang_awalan WHERE awalan = ?');
            $q->execute([$kode]);
            $rev = $q->fetchColumn();
            if ($rev === false) {
                $pdo->prepare('INSERT INTO tiang_awalan (awalan, penyulang, aktif, revision, diubah_pada, diubah_oleh) VALUES (?, ?, 1, 1, ?, ?)')
                    ->execute([$kode, $nama, $sekarang, $user]);
            } else {
                $pdo->prepare('UPDATE tiang_awalan SET penyulang = ?, aktif = 1, revision = revision + 1, diubah_pada = ?, diubah_oleh = ? WHERE awalan = ?')
                    ->execute([$nama, $sekarang, $user, $kode]);
            }
            $simpan++;
        }
        catatAuditTiang($pdo, $user, 'TIANG_PENYULANG_KODE', 'tiang_awalan', $simpan . ' kode disimpan; ditolak ' . $gagal);
        return ['disimpan' => $simpan, 'ditolak' => $gagal, 'contohDitolak' => array_slice($tolak, 0, 10)];
    });
}


/**
 * 9 Des 2026 (diagnosa): data apa yang tersedia untuk menentukan penyulang tiang. BACA SAJA.
 * Dipanggil dari Apps Script (ADMIN_cekDataNomorTiang) untuk memutuskan sumber nama penyulang tanpa menebak.
 */
function aksiCekDataNomorTiang(array $data, array $tiket): array
{
    $pdo = db();
    $satu = static function (string $sql) use ($pdo) {
        try { return (int)$pdo->query($sql)->fetchColumn(); } catch (Throwable $e) { return -1; }
    };
    $daftar = static function (string $sql) use ($pdo) {
        try { return array_values(array_filter(array_map('strval', $pdo->query($sql)->fetchAll(PDO::FETCH_COLUMN, 0)), static fn($v) => trim($v) !== '')); } catch (Throwable $e) { return []; }
    };
    return [
        'tiangAktif' => $satu('SELECT COUNT(*) FROM tiang_tiang WHERE aktif = 1'),
        'kodeAset' => $daftar("SELECT kode_nama_aset FROM tiang_tiang WHERE aktif = 1 AND TRIM(COALESCE(kode_nama_aset, '')) <> '' GROUP BY kode_nama_aset ORDER BY COUNT(*) DESC LIMIT 20"),
        'jumlahKodeAset' => $satu("SELECT COUNT(DISTINCT kode_nama_aset) FROM tiang_tiang WHERE aktif = 1 AND TRIM(COALESCE(kode_nama_aset, '')) <> ''"),
        'sirkuitBaris' => $satu('SELECT COUNT(*) FROM tiang_sirkuit'),
        'sirkuitAktif' => $satu('SELECT COUNT(*) FROM tiang_sirkuit WHERE aktif = 1'),
        'tiangBersirkuit' => $satu('SELECT COUNT(DISTINCT tiang_id) FROM tiang_sirkuit WHERE aktif = 1'),
        'penyulangSirkuit' => $daftar("SELECT DISTINCT TRIM(penyulang) FROM tiang_sirkuit WHERE aktif = 1 AND TRIM(COALESCE(penyulang, '')) <> '' ORDER BY 1 LIMIT 30"),
        'jumlahPenyulangSirkuit' => $satu("SELECT COUNT(DISTINCT TRIM(penyulang)) FROM tiang_sirkuit WHERE aktif = 1 AND TRIM(COALESCE(penyulang, '')) <> ''"),
        'tiangBerinduk' => $satu("SELECT COUNT(DISTINCT tiang_id) FROM tiang_sirkuit WHERE aktif = 1 AND TRIM(COALESCE(induk_tiang_id, '')) <> ''"),
        'awalanBaris' => $satu('SELECT COUNT(*) FROM tiang_awalan'),
        'awalanAktif' => $satu('SELECT COUNT(*) FROM tiang_awalan WHERE aktif = 1'),
        'awalanContoh' => $daftar('SELECT awalan FROM tiang_awalan ORDER BY awalan LIMIT 20'),
        'penyulangBeku' => $daftar('SELECT nama FROM tiang_penyulang ORDER BY nama LIMIT 30'),
        'jalurNomor' => $satu('SELECT COUNT(*) FROM tiang_jalur_nomor'),
        'nomorBaru' => $satu("SELECT COUNT(*) FROM tiang_tiang WHERE aktif = 1 AND nomor_tiang LIKE '%.%'"),
        'contoh' => (static function () use ($pdo) {
            try {
                return $pdo->query("SELECT tiang_id, nama, kode_nama_aset, nomor_tiang, nomor_lama FROM tiang_tiang WHERE aktif = 1 ORDER BY tiang_id LIMIT 8")->fetchAll(PDO::FETCH_ASSOC);
            } catch (Throwable $e) { return []; }
        })(),
    ];
}


/**
 * Migrasi nomor tiang baru (spec 2026-12-09 §4). Isi tiang_penyulang (token beku; bentrok -> sufiks angka, dicatat) dan
 * tiang_jalur_nomor (per token, kode jalur = awalan, urut A-Z, 0001...). Mengisi nomor_lama dari nomor_tiang/nama.
 * Idempoten: token/jalur yang sudah ada dipakai ulang, jadi ulang=true tidak menggandakan. Lalu penomoran tiang
 * (penomoranTiangMigrasi) mengisi nomor_tiang + nomor_kunci untuk tiang yang belum berpola baru.
 */
function aksiMigrasiNomorTiang(array $data, array $tiket): array
{
    $g = new KumpulGalat();
    validasiTiang($data, ['ulang' => ['t' => 'bool', 'label' => 'Ulang']], $g);
    lemparBilaAda($g);
    $pdo = db();
    $sekarang = sekarangIsoTiang();
    return denganTransaksi($pdo, function () use ($pdo, $sekarang) {
        $st = ['token' => 0, 'jalur' => 0, 'dinomori' => 0, 'dilewati' => 0, 'tanpaKoordinat' => 0, 'bentrok' => [],
            'sumber' => ['awalan' => 0, 'sirkuit' => 0]];
        $tokenNama = $pdo->query('SELECT nama, token FROM tiang_penyulang')->fetchAll(PDO::FETCH_KEY_PAIR);
        $tokenPakai = array_flip($pdo->query('SELECT token FROM tiang_penyulang')->fetchAll(PDO::FETCH_COLUMN, 0));
        // 9 Des 2026 (perbaikan setelah migrasi production menghasilkan 0): sumber nama penyulang = tiang_awalan AKTIF
        // DAN penyulang yang benar-benar dipakai sirkuit aktif. Dulu hanya tiang_awalan; di production tabel itu kosong,
        // sehingga semua tiang dianggap tanpa penyulang (dilewati 15.179).
        $namaAda = [];
        foreach ($pdo->query("SELECT DISTINCT TRIM(penyulang) FROM tiang_sirkuit WHERE aktif = 1 AND TRIM(COALESCE(penyulang, '')) <> ''")->fetchAll(PDO::FETCH_COLUMN, 0) as $p) {
            $p = trim((string)$p);
            if ($p !== '' && !isset($namaAda[$p])) { $namaAda[$p] = true; $st['sumber']['sirkuit']++; }
        }
        $awalan = $pdo->query('SELECT awalan, penyulang FROM tiang_awalan WHERE aktif = 1 ORDER BY awalan')->fetchAll(PDO::FETCH_ASSOC);
        $awalanNomor = [];
        foreach ($awalan as $r) {
            $n = trim((string)$r['penyulang']);
            if ($n === '') continue;
            if (!isset($namaAda[$n])) { $namaAda[$n] = true; $st['sumber']['awalan']++; }
            $awalanNomor[trim((string)$r['awalan'])] = $n;
        }
        // 9 Des 2026 (Ketua): peta kode 3 huruf -> nama penyulang diisi admin (tiang_awalan). Dibutuhkan karena
        // tiang_sirkuit.penyulang hanya terisi untuk sebagian kecil tiang; kode_nama_aset selalu ada.
        $petaKode = [];
        foreach ($awalanNomor as $kodeAwalan => $namaAwalan) {
            if ($kodeAwalan !== '') $petaKode[$kodeAwalan] = $namaAwalan;
            if ($namaAwalan !== '' && !isset($namaAda[$namaAwalan])) { $namaAda[$namaAwalan] = true; }
        }
        ksort($namaAda, SORT_NATURAL);
        foreach (array_keys($namaAda) as $nama) {
            if (isset($tokenNama[$nama])) continue;
            $dasar = tokenPenyulang((string)$nama);
            if (strlen($dasar) < 3 || strlen($dasar) > 12) { $st['bentrok'][] = $nama . ' -> (token tidak sah, dilewati)'; continue; }
            $token = $dasar;
            for ($n = 2; isset($tokenPakai[$token]); $n++) {
                $sufiks = (string)$n;
                $token = substr($dasar, 0, 12 - strlen($sufiks)) . $sufiks;
            }
            if ($token !== $dasar) $st['bentrok'][] = $nama . ' -> ' . $token;
            $pdo->prepare('INSERT INTO tiang_penyulang (token, nama, dibuat_pada) VALUES (?, ?, ?)')->execute([$token, $nama, $sekarang]);
            $tokenNama[$nama] = $token;
            $tokenPakai[$token] = true;
            $st['token']++;
        }
        // nomor jalur (referensi lama): hanya bila tiang_awalan tersedia; format baru tidak memakainya
        foreach ($awalanNomor as $kodeAwalan => $nama) {
            if ($kodeAwalan === '' || !isset($tokenNama[$nama])) continue;
            $cek = $pdo->prepare('SELECT 1 FROM tiang_jalur_nomor WHERE kode_jalur = ?');
            $cek->execute([$kodeAwalan]);
            if ($cek->fetchColumn()) continue;
            $q = $pdo->prepare('SELECT MAX(nomor) FROM tiang_jalur_nomor WHERE token_penyulang = ?');
            $q->execute([$tokenNama[$nama]]);
            $nomor = (int)$q->fetchColumn() + 1;
            if ($nomor > 9999) throw new TiangGalat(422, 'NOMOR_JALUR_PENUH');
            $pdo->prepare('INSERT INTO tiang_jalur_nomor (kode_jalur, token_penyulang, nomor) VALUES (?, ?, ?)')
                ->execute([$kodeAwalan, $tokenNama[$nama], sprintf('%04d', $nomor)]);
            $st['jalur']++;
        }
        $tiang = $pdo->query("SELECT tiang_id, nama, nomor_tiang, nomor_lama FROM tiang_tiang WHERE aktif = 1")->fetchAll(PDO::FETCH_ASSOC);
        $isi = $pdo->prepare('UPDATE tiang_tiang SET nomor_lama = ? WHERE tiang_id = ?');
        foreach ($tiang as $t) {
            if (trim((string)($t['nomor_lama'] ?? '')) === '') {
                $lama = trim((string)($t['nomor_tiang'] ?? '')) !== '' ? (string)$t['nomor_tiang'] : (string)($t['nama'] ?? '');
                if (trim($lama) !== '') $isi->execute([$lama, $t['tiang_id']]);
            }
        }
        penomoranTiangMigrasi($pdo, $tokenNama, $petaKode, $st);
        return $st;
    });
}

/**
 * Penomoran tiang baru (spec 2026-12-09 §4.1, format final). Per penyulang (token), pohon = rantai induk_tiang_id aktif.
 * (1) Akar = tiang tanpa induk aktif; dipilih akar dengan turunan terbanyak. Jalur utama = rantai dari akar; di tiap tiang
 *     rantai mengikuti anak dengan turunan terbanyak. Nomor TOKEN.0001... sepanjang rantai.
 * (2) Anak lain dari tiang jalur utama = awal cabang. Arah = kuadran bearing induk->tiang (arahNomorTiang).
 *     Grup cabang = (token, nomor utama asal, arah); turunan dengan arah lain masuk grup miliknya.
 *     Nomor TOKEN.UTAMA-ARAH.0001... per grup.
 * Tiang yang sudah berpola baru tidak dinomori ulang; nomor baru mulai setelah nomor terbesar grupnya (idempoten).
 * Tanpa koordinat = arah A dan dicatat (tanpaKoordinat). Tiang tanpa penyulang aktif, akar selain jalur utama, dan tiang
 * dalam siklus = dilewati. Nomor yang bentrok dengan nomor_kunci yang sudah ada = dilewati dan dicatat di bentrok.
 */
function penomoranTiangMigrasi(PDO $pdo, array $tokenNama, array $petaKode, array &$st): void
{
    $penyulang = [];   // tiang_id -> penyulang sirkuit aktif pertama
    $induk = [];       // tiang_id -> induk aktif pada baris sirkuit yang sama
    foreach ($pdo->query('SELECT tiang_id, penyulang, induk_tiang_id FROM tiang_sirkuit WHERE aktif = 1 ORDER BY sirkuit_id')->fetchAll(PDO::FETCH_ASSOC) as $s) {
        if (isset($penyulang[$s['tiang_id']])) continue;
        $penyulang[$s['tiang_id']] = trim((string)$s['penyulang']);
        $induk[$s['tiang_id']] = trim((string)($s['induk_tiang_id'] ?? ''));
    }
    $node = [];
    $pakai = [];   // nomor_kunci yang sudah ada
    $maks = [];    // grup -> nomor terbesar yang sudah ada; grup = TOKEN|NOMOR_UTAMA|ARAH (jalur utama: TOKEN||)
    foreach ($pdo->query('SELECT tiang_id, nama, nomor_tiang, nomor_lama, lat_aset, lng_aset, kode_nama_aset FROM tiang_tiang WHERE aktif = 1')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $id = (string)$r['tiang_id'];
        $sudah = pecahNomorTiangBaru((string)($r['nomor_tiang'] ?? ''));
        if ($sudah !== null) {
            $grup = $sudah['token'] . '|' . $sudah['induk'] . '|' . $sudah['arah'];
            $maks[$grup] = max($maks[$grup] ?? 0, (int)$sudah['nomor']);
            $pakai[kunciNomorTiang((string)$r['nomor_tiang'])] = true;
        }
                $namaPeny = trim((string)($penyulang[$id] ?? ''));
                if ($namaPeny === '' && isset($petaKode[trim((string)($r['kode_nama_aset'] ?? ''))])) {
                    $namaPeny = $petaKode[trim((string)($r['kode_nama_aset'] ?? ''))];
                }
                $token = $tokenNama[$namaPeny] ?? null;
                if ($token === null) {
                if ($sudah === null) $st['dilewati']++;
                continue;
        }
        $urut = trim((string)($r['nomor_lama'] ?? '')) ?: (trim((string)($r['nomor_tiang'] ?? '')) ?: (string)($r['nama'] ?? ''));
        $node[$id] = ['id' => $id, 'token' => $token, 'sudah' => $sudah, 'induk' => $induk[$id] ?? '', 'urut' => $urut, 'koor' => koordinatTerdaftar($r)];
    }

    $anak = [];
    foreach ($node as $n) {
        $i = $n['induk'];
        if ($i !== '' && isset($node[$i]) && $node[$i]['token'] === $n['token']) $anak[$i][] = $n['id'];
    }
    $turunan = [];   // id -> jumlah turunan
    $hitung = static function (string $id) use (&$hitung, &$turunan, $anak): int {
        if (isset($turunan[$id])) return $turunan[$id];
        $turunan[$id] = 0;   // penjaga siklus
        $jml = 0;
        foreach ($anak[$id] ?? [] as $kid) $jml += 1 + $hitung($kid);
        return $turunan[$id] = $jml;
    };
    foreach ($node as $id => $_) $hitung((string)$id);
    $urutan = static function (array $ids) use ($node, $turunan): array {
        usort($ids, static fn($a, $b) => ($turunan[$b] ?? 0) <=> ($turunan[$a] ?? 0)
            ?: strnatcmp($node[$a]['urut'], $node[$b]['urut']) ?: strcmp((string)$a, (string)$b));
        return $ids;
    };
    $akar = [];   // token -> id akar (tanpa induk aktif)
    foreach ($node as $n) {
        $i = $n['induk'];
        if ($i === '' || !isset($node[$i]) || $node[$i]['token'] !== $n['token']) $akar[$n['token']][] = $n['id'];
    }

    $nomorUtama = [];   // id jalur utama -> nomor 4 digit
    $tulis = [];        // id -> [nomor_tiang baru, tanpaKoordinat]
    $cabang = [];       // id -> [main, arah, jarak, tanpaKoor]
    $tercapai = [];     // id yang masuk jalur utama atau cabang
    foreach ($akar as $token => $ids) {
        // 9 Des 2026: SEMUA akar pada penyulang yang sama dinomori (dulu hanya akar terbesar;
        // akar lain beserta turunannya jadi dilewati sehingga banyak tiang tidak dapat nomor baru).
        foreach ($urutan($ids) as $curAkar) {
        $cur = $curAkar;
        $rantai = [$cur];
        while (($kids = $urutan($anak[$cur] ?? [])) !== []) {
            $cur = $kids[0];
            $rantai[] = $cur;
        }
        $mk = $token . '||';
        $utamaTok = [];
        foreach ($rantai as $id) {
            $s = $node[$id]['sudah'];
            if ($s !== null && !$s['utama']) break;   // sudah berpola cabang: rantai utama berhenti di sini
            if ($s !== null) {
                $nomorUtama[$id] = $s['nomor'];
            } else {
                $nomor = ($maks[$mk] ?? 0) + 1;
                if ($nomor > 9999) throw new TiangGalat(422, 'NOMOR_TIANG_PENUH');
                $maks[$mk] = $nomor;
                $nomorUtama[$id] = sprintf('%04d', $nomor);
                $tulis[$id] = [bentukNomorTiang($token, $nomor), false];
            }
            $utamaTok[] = $id;
            $tercapai[$id] = true;
        }
        // cabang: anak tiang jalur utama yang bukan jalur utama, lalu turunannya (BFS)
        $antrean = [];
        foreach ($utamaTok as $m) {
            foreach ($urutan($anak[$m] ?? []) as $kid) {
                if (!in_array($kid, $utamaTok, true)) $antrean[] = [$kid, $m, $m, 0.0];
            }
        }
        for ($i = 0; $i < count($antrean); $i++) {
            [$id, $parent, $main, $jarakInduk] = $antrean[$i];
            if (isset($cabang[$id])) continue;
            $pk = $node[$parent]['koor'];
            $ck = $node[$id]['koor'];
            $jarak = $jarakInduk + (($pk !== null && $ck !== null) ? jarakMeter($pk[0], $pk[1], $ck[0], $ck[1]) : 0.0);
            $cabang[$id] = ['main' => $main, 'arah' => arahNomorTiang($pk, $ck), 'jarak' => $jarak, 'tanpaKoor' => $pk === null || $ck === null];
            $tercapai[$id] = true;
            foreach ($urutan($anak[$id] ?? []) as $kid) $antrean[] = [$kid, $id, $main, $jarak];
        }
        }
    }

    $daftar = [];
    foreach ($cabang as $id => $c) {
        $daftar[] = ['id' => (string)$id, 'grup' => $node[$id]['token'] . '|' . $nomorUtama[$c['main']] . '|' . $c['arah'], 'c' => $c];
    }
    usort($daftar, static fn($a, $b) => strcmp($a['grup'], $b['grup'])
        ?: ($a['c']['jarak'] <=> $b['c']['jarak'])
        ?: strnatcmp($node[$a['id']]['urut'], $node[$b['id']]['urut'])
        ?: strcmp($a['id'], $b['id']));
    foreach ($daftar as $d) {
        $id = $d['id'];
        if ($node[$id]['sudah'] !== null) continue;   // sudah berpola baru: tidak dinomori ulang
        $nomor = ($maks[$d['grup']] ?? 0) + 1;
        if ($nomor > 9999) throw new TiangGalat(422, 'NOMOR_TIANG_PENUH');
        $maks[$d['grup']] = $nomor;
        $tulis[$id] = [bentukNomorTiang($node[$id]['token'], $nomor, $nomorUtama[$d['c']['main']], $d['c']['arah']), $d['c']['tanpaKoor']];
    }

    $ubah = $pdo->prepare('UPDATE tiang_tiang SET nomor_tiang = ?, nomor_kunci = ? WHERE tiang_id = ?');
    foreach ($tulis as $id => [$baru, $tanpaKoor]) {
        $kunci = kunciNomorTiang($baru);
        if (isset($pakai[$kunci])) {
            $st['bentrok'][] = $id . ' -> ' . $baru;
            $st['dilewati']++;
            continue;
        }
        $pakai[$kunci] = true;
        $ubah->execute([$baru, $kunci, $id]);
        $st['dinomori']++;
        if ($tanpaKoor) $st['tanpaKoordinat']++;
    }
    // tiang tanpa penyulang yang tidak tercapai (akar lain, siklus) = dilewati; yang sudah berpola tidak dihitung
    foreach ($node as $id => $n) {
        if ($n['sudah'] === null && !isset($tercapai[$id]) && !isset($tulis[$id])) $st['dilewati']++;
    }
}

/**
 * Ganti nomor tiang yang sudah terverifikasi / tidak ditemukan (spec §2 butir 4). Alasan wajib, masuk audit TIANG_NOMOR_GANTI.
 * Nomor lama tidak hilang: disimpan di nomor_lama bila belum ada.
 */
function aksiGantiNomorTiang(array $data, array $tiket): array
{
    $g = new KumpulGalat();
    $d = validasiTiang($data, [
        'tiangId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40, 'pola' => POLA_ID_TIANG, 'label' => 'ID tiang'],
        'nomorBaru' => ['t' => 'teks', 'wajib' => true, 'maks' => 40, 'pola' => POLA_NOMOR_BARU, 'label' => 'Nomor Baru'],
        'alasan' => ['t' => 'teks', 'wajib' => true, 'maks' => 300, 'multiBaris' => true, 'label' => 'Alasan'],
    ], $g);
    lemparBilaAda($g);
    $p = pecahNomorTiangBaru($d['nomorBaru']);
    if ($p === null || $p['nomor'] === '0000') throw new TiangGalat(422, 'NOMOR_TIANG_TIDAK_VALID');
    $kunci = kunciNomorTiang($d['nomorBaru']);
    $pdo = db();
    $user = (string)$tiket['u'];
    return denganTransaksi($pdo, function () use ($pdo, $d, $user, $kunci) {
        $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ? AND aktif = 1');
        $q->execute([$d['tiangId']]);
        $r = $q->fetch(PDO::FETCH_ASSOC);
        if (!$r) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
        if (!in_array($r['status_verifikasi'], ['TERVERIFIKASI', 'TIDAK_DITEMUKAN'], true)) {
            throw new TiangGalat(409, 'STATUS_TIDAK_BOLEH_GANTI_NOMOR');
        }
        $sama = $pdo->prepare('SELECT tiang_id FROM tiang_tiang WHERE nomor_kunci = ? AND tiang_id <> ?');
        $sama->execute([$kunci, $d['tiangId']]);
        if ($sama->fetchColumn()) throw new TiangGalat(422, 'NOMOR_TIANG_SUDAH_ADA');
        $lama = (string)($r['nomor_tiang'] ?? '');
        $nomorLama = trim((string)($r['nomor_lama'] ?? '')) !== '' ? (string)$r['nomor_lama'] : ($lama !== '' ? $lama : (string)$r['nama']);
        try {
            $pdo->prepare('UPDATE tiang_tiang SET nomor_tiang = ?, nomor_kunci = ?, nomor_lama = ?, revision = revision + 1, diubah_pada = ?, diubah_oleh = ? WHERE tiang_id = ?')
                ->execute([$d['nomorBaru'], $kunci, $nomorLama, sekarangIsoTiang(), $user, $d['tiangId']]);
        } catch (PDOException $e) {
            // unik nomor_kunci: petugas kedua yang menyimpan nomor sama bersamaan ditolak, tidak menimpa
            if (str_contains(strtoupper($e->getMessage()), 'DUPLICATE') || str_contains(strtoupper($e->getMessage()), 'UNIQUE')) {
                throw new TiangGalat(422, 'NOMOR_TIANG_SUDAH_ADA');
            }
            throw $e;
        }
        catatAuditTiang($pdo, $user, 'TIANG_NOMOR_GANTI', $d['tiangId'], ($lama !== '' ? $lama : '-') . ' -> ' . $d['nomorBaru'] . ' | alasan: ' . $d['alasan']);
        $q->execute([$d['tiangId']]);
        return ['tiang' => tiangKeApi($q->fetch(), barisTiang($pdo, 'tiang_sirkuit', 'tiang_id = ? AND aktif = 1', [$d['tiangId']]))];
    });
}

/** 9 Des 2026 (Ketua): simpan / urutkan / aktifkan baris master dari halaman Pengaturan web. */
function masterKolomTulis(array $def): array
{
    return array_merge([$def['kunci'], $def['nama']], $def['extra'], $def['urut'] ? ['urutan'] : [], ['aktif', 'revision', 'diubah_pada', 'diubah_oleh']);
}

/**
 * 9 Des 2026 (Ketua): skema kolom nyata tabel master. Dipakai supaya INSERT hanya menyentuh kolom yang ada
 * (peralatan bisa berada di tabel yang berbeda antar lingkungan) dan kolom wajib yang belum diisi form tetap terisi.
 * Hasil: [{nama, wajib (NOT NULL tanpa default, bukan auto increment), tipe}]
 */
function masterSkemaKolom(PDO $pdo, string $tabel): array
{
    $mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    if ($mysql) {
        $rows = $pdo->query('SHOW COLUMNS FROM ' . $tabel)->fetchAll(PDO::FETCH_ASSOC);
        return array_map(fn ($r) => [
            'nama' => (string)$r['Field'],
            'wajib' => strtoupper((string)$r['Null']) === 'NO' && $r['Default'] === null
                && !str_contains(strtolower((string)($r['Extra'] ?? '')), 'auto_increment'),
            'tipe' => (string)($r['Type'] ?? ''),
        ], $rows);
    }
    $rows = $pdo->query('PRAGMA table_info(' . $tabel . ')')->fetchAll(PDO::FETCH_ASSOC);
    return array_map(fn ($r) => [
        'nama' => (string)$r['name'],
        'wajib' => (int)$r['notnull'] === 1 && $r['dflt_value'] === null && (int)$r['pk'] === 0,
        'tipe' => (string)($r['type'] ?? ''),
    ], $rows);
}

/** Nilai pangisi untuk kolom wajib yang tidak dikirim form: angka -> 0, selain itu ''. */
function masterNilaiWajib(string $tipe)
{
    return preg_match('/int|dec|num|double|float|real/i', $tipe) ? 0 : '';
}

function masterBarisSatu(PDO $pdo, string $master, string $kunci): ?array
{
    foreach (masterBarisTiang($pdo, $master) as $b) if ($b['kunci'] === $kunci) return $b;
    return null;
}

function aksiSimpanMasterTiang(array $d, array $tiket): array
{
    $master = teks($d['master'] ?? null);
    $def = masterDef($master);
    $pdo = db();
    if (!tabelMasterAda($pdo, $def['tabel'])) throw new TiangGalat(409, 'MASTER_BELUM_TERSEDIA');
    $nama = normalNamaMaster($d['nama'] ?? '');
    if ($nama === '') throw new TiangGalat(422, 'MASTER_NAMA_KOSONG');
    if (mb_strlen($nama) > 80) throw new TiangGalat(422, 'MASTER_NAMA_TERLALU_PANJANG');
    $kunci = teks($d['kunci'] ?? null);
    $baris = masterBarisTiang($pdo, $master);
    if (namaMasterDobel($baris, $nama, $kunci)) throw new TiangGalat(422, 'MASTER_NAMA_DOBEL');
    $kolom = masterKolomTulis($def);
    $user = (string)$tiket['u'];
    $sekarang = sekarangIsoTiang();
    $ekstra = [];
    foreach ($def['extra'] as $k) {
        if (array_key_exists($k, $d)) $ekstra[$k] = nilaiEkstraMaster($master, $k, $d[$k]);
    }
    // konstruksi: kolom `kode` sering wajib di tabel; turunkan dari nama bila admin tidak mengisinya
    if ($master === 'konstruksi' && ($ekstra['kode'] ?? '') === '') {
        $ekstra['kode'] = strtoupper(substr(preg_replace('/[^A-Za-z0-9]+/', '', $nama) ?? '', 0, 12));
    }
    return denganTransaksi($pdo, function () use ($pdo, $master, $def, $kolom, $nama, $kunci, $baris, $ekstra, $user, $sekarang, $d) {
        if ($def['urut']) {
            $urut = $d['urut'] ?? null;
            if ($urut === null || $urut === '') {
                $maks = 0;
                foreach ($baris as $b) $maks = max($maks, (int)$b['urutan']);
                $urut = $maks + 1;
            }
            $urut = max(0, (int)$urut);
        }
        $aktif = array_key_exists('aktif', $d) ? (aktif($d['aktif']) ? 1 : 0) : 1;
        if ($kunci === '') {
            $kunci = !empty($def['uuid']) ? uuidMaster() : kunciMasterBaru($def['prefix'], array_column($baris, 'kunci'));
            // kolom kunci = nama kolom (mis. konstruksi_id), bukan nilai kuncinya — dulu tertukar sehingga kunci terkirim NULL
            $nilai = [$def['kunci'] => $kunci, $def['nama'] => $nama] + $ekstra;
            if ($def['urut']) $nilai['urutan'] = $urut ?? 1;
            $nilai += ['aktif' => $aktif, 'revision' => 1, 'diubah_pada' => $sekarang, 'diubah_oleh' => $user];
            // hanya kolom yang benar-benar ada di tabel; kolom wajib yang belum diisi form diberi nilai netral
            $skema = masterSkemaKolom($pdo, $def['tabel']);
            $ada = array_column($skema, 'nama');
            // hanya kolom yang punya NILAI (atau wajib diisi netral); kolom opsional yang tidak diisi tidak dikirim
            $pakai = array_values(array_intersect(array_keys($nilai), $ada));
            foreach ($skema as $c) {
                if ($c['wajib'] && !in_array($c['nama'], $kolom, true) && !array_key_exists($c['nama'], $nilai)) {
                    $nilai[$c['nama']] = masterNilaiWajib($c['tipe']);
                    $pakai[] = $c['nama'];
                }
            }
            $sql = 'INSERT INTO ' . $def['tabel'] . ' (' . implode(', ', $pakai) . ') VALUES (' . implode(', ', array_fill(0, count($pakai), '?')) . ')';
            try { $pdo->prepare($sql)->execute(array_map(fn ($k) => $nilai[$k], $pakai)); }
            catch (PDOException $e) {
                // 9 Des 2026: sertakan pesan MySQL apa adanya (admin saja) supaya kolom yang kurang bisa langsung diketahui
                throw new TiangGalat(409, 'MASTER_KOLOM_TIDAK_LENGKAP', [[
                    'field' => $def['tabel'],
                    'pesan' => mb_substr(preg_replace('/\s+/', ' ', $e->getMessage()) ?? '', 0, 300),
                    'kolom' => implode(',', $pakai),
                ]]);
            }
        } else {
            $lama = masterBarisSatu($pdo, $master, $kunci);
            if ($lama === null) throw new TiangGalat(404, 'MASTER_BARIS_TIDAK_ADA');
            $set = [$def['nama'] . ' = ?'];
            $nilai = [$nama];
            foreach ($ekstra as $k => $v) { $set[] = "$k = ?"; $nilai[] = $v; }
            if ($def['urut'] && isset($urut)) { $set[] = 'urutan = ?'; $nilai[] = $urut; }
            $set[] = 'aktif = ?'; $nilai[] = $aktif;
            $set[] = 'revision = revision + 1';
            $set[] = 'diubah_pada = ?'; $nilai[] = $sekarang;
            $set[] = 'diubah_oleh = ?'; $nilai[] = $user;
            $nilai[] = $kunci;
            $pdo->prepare('UPDATE ' . $def['tabel'] . ' SET ' . implode(', ', $set) . ' WHERE ' . $def['kunci'] . ' = ?')->execute($nilai);
        }
        catatAuditTiang($pdo, $user, 'MASTER_UBAH', $def['tabel'] . ':' . $kunci,
            'master=' . $master . ' nama=' . $nama . ($def['urut'] ? ' urutan=' . ($urut ?? '-') : '') . ' aktif=' . $aktif . ' ekstra=' . json_encode($ekstra));
        $row = masterBarisSatu($pdo, $master, $kunci);
        return ['baris' => $row, 'kunci' => $kunci, 'waktu' => $sekarang];
    });
}

function aksiAturUrutanMasterTiang(array $d, array $tiket): array
{
    $master = teks($d['master'] ?? null);
    $def = masterDef($master);
    if (!$def['urut']) throw new TiangGalat(422, 'MASTER_TANPA_URUTAN');
    $kunci = teks($d['kunci'] ?? null);
    $arah = teks($d['arah'] ?? null);
    if (!in_array($arah, ['naik', 'turun'], true)) throw new TiangGalat(422, 'DATA_TIDAK_VALID');
    $pdo = db();
    $user = (string)$tiket['u'];
    $sekarang = sekarangIsoTiang();
    return denganTransaksi($pdo, function () use ($pdo, $master, $def, $kunci, $arah, $user, $sekarang) {
        $baris = masterBarisTiang($pdo, $master);
        $pos = null;
        foreach ($baris as $i => $b) if ($b['kunci'] === $kunci) { $pos = $i; break; }
        if ($pos === null) throw new TiangGalat(404, 'MASTER_BARIS_TIDAK_ADA');
        $tukar = $arah === 'naik' ? $pos - 1 : $pos + 1;
        if ($tukar < 0 || $tukar >= count($baris)) return ['baris' => $baris, 'waktu' => $sekarang];
        $tmp = $baris[$pos]; $baris[$pos] = $baris[$tukar]; $baris[$tukar] = $tmp;
        $q = $pdo->prepare('UPDATE ' . $def['tabel'] . ' SET urutan = ?, revision = revision + 1, diubah_pada = ?, diubah_oleh = ? WHERE ' . $def['kunci'] . ' = ?');
        foreach ($baris as $i => $b) $q->execute([$i + 1, $sekarang, $user, $b['kunci']]);
        catatAuditTiang($pdo, $user, 'MASTER_UBAH', $def['tabel'] . ':' . $kunci, 'urutan ' . $arah . ' (master=' . $master . ')');
        return ['baris' => masterBarisTiang($pdo, $master), 'waktu' => $sekarang];
    });
}

function aksiAktifMasterTiang(array $d, array $tiket): array
{
    $master = teks($d['master'] ?? null);
    $def = masterDef($master);
    $kunci = teks($d['kunci'] ?? null);
    if ($kunci === '') throw new TiangGalat(422, 'DATA_TIDAK_VALID');
    $aktif = aktif($d['aktif'] ?? false) ? 1 : 0;
    $pdo = db();
    $user = (string)$tiket['u'];
    $sekarang = sekarangIsoTiang();
    return denganTransaksi($pdo, function () use ($pdo, $master, $def, $kunci, $aktif, $user, $sekarang) {
        $q = $pdo->prepare('UPDATE ' . $def['tabel'] . ' SET aktif = ?, revision = revision + 1, diubah_pada = ?, diubah_oleh = ? WHERE ' . $def['kunci'] . ' = ?');
        $q->execute([$aktif, $sekarang, $user, $kunci]);
        if ($q->rowCount() === 0) throw new TiangGalat(404, 'MASTER_BARIS_TIDAK_ADA');
        catatAuditTiang($pdo, $user, 'MASTER_UBAH', $def['tabel'] . ':' . $kunci, 'aktif=' . $aktif . ' (master=' . $master . ')');
        return ['baris' => masterBarisSatu($pdo, $master, $kunci), 'waktu' => $sekarang];
    });
}

return [
    'cekDataNomorTiang' => ['menu' => TIANG_MENU, 'ubah' => false, 'fn' => 'aksiCekDataNomorTiang'],
    'simpanPenyulangKode' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiSimpanPenyulangKode'],
    'migrasiNomorTiang' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiMigrasiNomorTiang'],
    'gantiNomorTiang' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiGantiNomorTiang'],
    // 9 Des 2026 (Ketua): olah master dropdown dari halaman Pengaturan web
    'simpanMasterTiang' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiSimpanMasterTiang'],
    'aturUrutanMasterTiang' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiAturUrutanMasterTiang'],
    'aktifMasterTiang' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiAktifMasterTiang'],
    // 3 Des 2026: petugas data awal / inspeksi jaringan boleh melihat foto tiang (kartu Data Tiang di layar inspeksi tiang)
    'getFotoTiang' => ['menu' => [TIANG_MENU, TIANG_DATA_AWAL_MENU, 'OPS_INSJAR_INPUT'], 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetFotoTiang'],
    'simpanVerifikasiTiang' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiSimpanVerifikasiTiang'],
    'kirimDataAwalTiang' => ['menu' => [TIANG_DATA_AWAL_MENU, 'OPS_INSJAR_INPUT'], 'ubah' => true, 'petugas' => true, 'fn' => 'aksiKirimDataAwalTiang'],
    'kirimFotoTiangPetugas' => ['menu' => ['OPS_INSJAR_INPUT', 'OPS_VERIFIKASI_TIANG'], 'ubah' => true, 'petugas' => true, 'fn' => 'aksiKirimFotoTiangPetugas'],
    'kirimUsulanTiang' => ['menu' => [TIANG_DATA_AWAL_MENU, 'OPS_INSJAR_INPUT'], 'ubah' => true, 'petugas' => true, 'fn' => 'aksiKirimUsulanTiang'],
    'putuskanUsulanTiang' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiPutuskanUsulanTiang'],
    'simpanSegmen' => ['menu' => SWITCHING_MENU, 'ubah' => true, 'fn' => 'aksiSimpanSegmen'],
    'simpanSwitching' => ['menu' => SWITCHING_MENU, 'ubah' => true, 'fn' => 'aksiSimpanSwitching'],
    'getFotoSwitching' => ['menu' => SWITCHING_MENU, 'ubah' => false, 'fn' => 'aksiGetFotoSwitching'],
    'uploadFotoSwitching' => ['menu' => SWITCHING_MENU, 'ubah' => true, 'fn' => 'aksiUploadFotoSwitching'],
];
