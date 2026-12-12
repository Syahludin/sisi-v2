<?php
/**
 * Aksi BACA modul tiang. Bentuk jawaban sama dengan Apps Script (99_Verifikasi_Tiang.js, 98_Segmen.js, 96_Master_Switching.js);
 * tests/tiang-php.test.js membandingkan keduanya untuk data yang sama. Dimuat oleh tiangAksi() (tiang_lib.php).
 */
declare(strict_types=1);

require_once __DIR__ . '/tiang_master.php';

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const TIANG_KODE_LAIN = 'LAINNYA';
const TIANG_POSISI = ['ATAS', 'TENGAH', 'BAWAH'];
const TIANG_STATUS_INDUK = ['BENAR', 'DIGANTI', 'TITIK_AWAL'];
const TIANG_MENU = 'OPS_VERIFIKASI_TIANG';
const SWITCHING_MENU = 'OPS_MASTER_SWITCHING';

/** Isian sirkuit: [nama API, kolom, tipe t = teks / a = angka]. Urutan = TIANG_ISIAN_SIRKUIT_ di Apps Script. */
const TIANG_ISIAN_SIRKUIT = [
    ['penyulang', 'penyulang', 't'], ['posisi', 'posisi', 't'], ['konstruksiId', 'konstruksi_id', 't'], ['sectionId', 'section_id', 't'],
    ['segmenId', 'segmen_id', 't'], ['indukTiangId', 'induk_tiang_id', 't'], ['peranTitik', 'peran_titik', 't'], ['switchingId', 'switching_id', 't'],
    ['switchingDiTiang', 'switching_di_tiang', 't'], ['jenisKabel', 'jenis_kabel', 't'], ['ukuranMm2', 'ukuran_mm2', 'a'],
    ['indukStatus', 'induk_status', 't'], ['indukKeterangan', 'induk_keterangan', 't'], ['switchingKeterangan', 'switching_keterangan', 't'],
];

/** Isian segmen: [nama API, kolom, tipe]. */
const SEGMEN_ISIAN = [
    ['nama', 'nama', 't'], ['penyulang', 'penyulang', 't'], ['sectionId', 'section_id', 't'], ['urutan', 'urutan', 'a'], ['indukSegmenId', 'induk_segmen_id', 't'],
    ['awalJenis', 'awal_jenis', 't'], ['awalNama', 'awal_nama', 't'], ['awalSwitchingId', 'awal_switching_id', 't'],
    ['akhirJenis', 'akhir_jenis', 't'], ['akhirNama', 'akhir_nama', 't'], ['akhirSwitchingId', 'akhir_switching_id', 't'],
    ['segmenItb', 'segmen_itb', 't'], ['catatan', 'catatan', 't'], ['jenisSegmen', 'jenis_segmen', 't'], ['jenisKabel', 'jenis_kabel', 't'],
    ['ukuranMm2', 'ukuran_mm2', 'a'], ['panjangKabelM', 'panjang_kabel_m', 'a'], ['penghantarId', 'penghantar_id', 't'],
];

/** Isian switching: [nama API, kolom, tipe t / a / b]. */
const SWITCHING_ISIAN = [
    ['jenis', 'jenis', 't'], ['nama', 'nama', 't'], ['penyulang', 'penyulang', 't'], ['sectionId', 'section_id', 't'], ['kodeAset', 'kode_aset', 't'],
    ['merkKontroler', 'merk_kontroler', 't'], ['tipeKontroler', 'tipe_kontroler', 't'], ['versiFirmware', 'versi_firmware', 't'],
    ['rasioCt', 'rasio_ct', 't'], ['rasioVt', 'rasio_vt', 't'], ['merk', 'merk', 't'], ['tipe', 'tipe', 't'], ['nomorSeri', 'nomor_seri', 't'],
    ['tahunPasang', 'tahun_pasang', 'a'], ['ratingKv', 'rating_kv', 'a'], ['ratingA', 'rating_a', 'a'], ['kapasitasPutusKa', 'kapasitas_putus_ka', 'a'],
    ['media', 'media', 't'], ['penggerak', 'penggerak', 't'], ['tiangId', 'tiang_id', 't'], ['switchingHuluId', 'switching_hulu_id', 't'],
    ['posisiNormal', 'posisi_normal', 't'], ['titikHubung', 'titik_hubung', 'b'], ['tiangSisiA', 'tiang_sisi_a', 't'], ['tiangSisiB', 'tiang_sisi_b', 't'],
    ['penyulangSisiB', 'penyulang_sisi_b', 't'], ['bisaTrip', 'bisa_trip', 'b'], ['catatGangguan', 'catat_gangguan', 'b'], ['bacaArus', 'baca_arus', 'b'],
    ['bacaTegangan', 'baca_tegangan', 'b'], ['terhubungScada', 'terhubung_scada', 'b'], ['kodeRtu', 'kode_rtu', 't'], ['mediaKomunikasi', 'media_komunikasi', 't'],
    ['fungsiFco', 'fungsi_fco', 't'], ['fuseTipe', 'fuse_tipe', 't'], ['fuseRating', 'fuse_rating', 't'], ['statusOperasi', 'status_operasi', 't'],
    ['kondisi', 'kondisi', 't'], ['catatan', 'catatan', 't'],
];

function nilaiIsian(array $r, string $kolom, string $tipe)
{
    return match ($tipe) { 'a' => angka($r[$kolom] ?? null), 'b' => aktif($r[$kolom] ?? null), default => teks($r[$kolom] ?? null) };
}

/** Semua baris tabel, urut baris sheet (urut) lalu kunci. */
function barisTiang(PDO $pdo, string $tabel, string $where = '', array $param = []): array
{
    $q = $pdo->prepare("SELECT * FROM $tabel" . ($where !== '' ? " WHERE $where" : '') . ' ORDER BY urut, ' . TIANG_KUNCI[$tabel][0]);
    $q->execute($param);
    return $q->fetchAll();
}

/** Sirkuit aktif dikelompokkan per tiang_id. [$idTiang] = batasi ke tiang itu (null = semua). */
function sirkuitAktifPerTiang(PDO $pdo, ?string $subKueriTiang = null, array $param = []): array
{
    $per = [];
    $where = 'aktif = 1' . ($subKueriTiang !== null ? " AND tiang_id IN ($subKueriTiang)" : '');
    foreach (barisTiang($pdo, 'tiang_sirkuit', $where, $param) as $r) $per[teks($r['tiang_id'])][] = $r;
    return $per;
}

function kodeJalurTiang(array $r): string
{
    return teks($r['kode_nama_aset'] ?? null) ?: TIANG_KODE_LAIN;
}

function sirkuitKeApi(array $r, ?array $tiang): array
{
    $o = ['sirkuitId' => teks($r['sirkuit_id'])];
    foreach (TIANG_ISIAN_SIRKUIT as [$api, $kol, $tipe]) $o[$api] = nilaiIsian($r, $kol, $tipe);
    // data lama: konstruksi satu per tiang disalin ke tiap penyulang; posisi lama (KIRI / KANAN) dikosongkan agar dipilih ulang
    if (!$o['konstruksiId'] && $tiang) $o['konstruksiId'] = teks($tiang['konstruksi_lapangan'] ?? null);
    if (!in_array($o['posisi'], TIANG_POSISI, true)) $o['posisi'] = '';
    $o['gawangM'] = angka($r['gawang_m'] ?? null);
    $o['segmenAset'] = teks($r['segmen_aset'] ?? null);
    $o['tandaCekGawang'] = teks($r['tanda_cek_gawang'] ?? null);
    $o['statusVerifikasi'] = teks($r['status_verifikasi'] ?? null) ?: 'BELUM';
    return $o;
}

/**
 * Kekurangan data satu tiang (bentuk API) agar boleh Terverifikasi: [[field form, label]]; [] = lengkap (kurangLengkapTiang_).
 * Field mengikuti kunci form HP: jenis, ukuran, sisi, foto, posisi, sirkuit<i>.
 */
function kurangTiangField(array $t): array
{
    $k = [];
    if (!$t['jenisTiang']) $k[] = ['jenis', 'Jenis Tiang'];
    if (!$t['ukuranTiang']) $k[] = ['ukuran', 'Ukuran Tiang'];
    if (!$t['sisiJalan']) $k[] = ['sisi', 'Sisi Jalan'];
    if (isset($t['foto'])) {
        if (!$t['foto']['TIANG']) $k[] = ['foto', 'Foto Full Tiang'];
        if (!$t['foto']['KEPALA']) $k[] = ['foto', 'Foto Konstruksi SUTM'];
    }
    $s = $t['sirkuit'] ?? [];
    if (!$s) $k[] = ['sirkuit0', 'Penyulang'];
    foreach ($s as $i => $c) {
        $p = count($s) > 1 ? 'Penyulang ' . ($i + 1) . ': ' : '';
        $f = 'sirkuit' . $i;
        foreach ([['penyulang', 'Penyulang'], ['sectionId', 'Section'], ['segmenId', 'Segmen'], ['konstruksiId', 'Konstruksi'], ['peranTitik', 'Peran Titik'], ['jenisKabel', 'Jenis Kabel']] as [$kunci, $n]) {
            if (!$c[$kunci]) $k[] = [$f, $p . $n];
        }
        if (count($s) > 1 && !$c['posisi']) $k[] = ['posisi', $p . 'Posisi'];
        if (!$c['ukuranMm2']) $k[] = [$f, $p . 'Ukuran mm²'];
        if ($c['indukStatus'] === 'TITIK_AWAL') {
            if ($c['indukTiangId']) $k[] = [$f, $p . 'Tiang Awal Tidak Boleh Punya Induk'];
            if (!$c['indukKeterangan']) $k[] = [$f, $p . 'Keterangan Tiang Awal SKTM'];
        } elseif (!in_array($c['indukStatus'], TIANG_STATUS_INDUK, true) || !$c['indukTiangId']) {
            $k[] = [$f, $p . 'Konfirmasi Tiang Hulu'];
        }
        if (!$c['switchingId'] && !$c['switchingKeterangan']) $k[] = [$f, $p . 'Switching Hulu atau Keterangan Tanpa Switching'];
    }
    return $k;
}

/** Label kekurangan saja (kurangLengkapTiang_). */
function kurangLengkapTiang(array $t): array
{
    return array_column(kurangTiangField($t), 1);
}

/**
 * 6 Des 2026: baris master db_jenis_peralatan. Salinannya disimpan Apps Script ke ins_salinan_master (tabel = 'db_jenis_peralatan', kolom data = JSON baris
 * sheet), BUKAN ke tabel bernama db_jenis_peralatan: dulu kueri ke tabel itu selalu gagal sehingga HP menampilkan "Belum ada master peralatan".
 * Tabel lama db_jenis_peralatan tetap dicoba sebagai cadangan (bila suatu saat ada).
 */
function barisMasterPeralatan(PDO $pdo): array
{
    try {
        $q = $pdo->prepare('SELECT data FROM ins_salinan_master WHERE tabel = ? ORDER BY kunci');
        $q->execute(['db_jenis_peralatan']);
        $rows = array_values(array_filter(array_map(fn ($d) => json_decode((string)$d, true), $q->fetchAll(PDO::FETCH_COLUMN)), 'is_array'));
        if ($rows) return $rows;
    } catch (Throwable $e) {
        // tabel salinan belum ada: coba cadangan di bawah
    }
    try {
        return $pdo->query('SELECT * FROM db_jenis_peralatan')->fetchAll();
    } catch (Throwable $e) {
        return [];
    }
}

/** 1 Des 2026: peta peralatan_id => nama (db_jenis_peralatan), untuk menampilkan nama peralatan tiang tanpa kueri berulang. */
function petaPeralatanTiang(): array
{
    return array_map(fn ($x) => $x['nama'], petaPeralatanLengkap());
}

/** 3 Des 2026: peta peralatan_id => ['nama', 'tingkat'] (satu kueri per permintaan). */
function petaPeralatanLengkap(): array
{
    static $peta = null;
    if ($peta !== null) return $peta;
    $peta = [];
    try {
        foreach (barisMasterPeralatan(db()) as $r) {
            $id = teks($r['peralatan_id'] ?? null);
            if ($id === '') continue;
            $nm = teks($r['jenis_peralatan'] ?? null) ?: teks($r['nama_peralatan'] ?? null) ?: teks($r['nama'] ?? null);
            $peta[$id] = ['nama' => $nm, 'tingkat' => tingkatPeralatan($r['tingkat'] ?? null, $nm)];
        }
    } catch (Throwable $e) {
        $peta = [];
    }
    return $peta;
}

/**
 * 3 Des 2026 (aturan v21-J): TIANG (GSW, IGSW -> tiang_tiang.peralatan_tiang) / PENYULANG (Arrester, Gardu, Switching, Lainnya ->
 * tiang_sirkuit.peralatan_sirkuit). Kolom master `tingkat` kosong = menurut nama. Cermin tingkatPeralatan_ (0701_Hartek.js).
 */
function tingkatPeralatan($tingkat, string $nama): string
{
    $t = strtoupper(teks($tingkat));
    if ($t === 'TIANG' || $t === 'PENYULANG') return $t;
    return preg_match('/^I?GSW\b/i', trim($nama)) ? 'TIANG' : 'PENYULANG';
}

/** Daftar id peralatan tersimpan (dipisah '|') pada satu baris tiang. */
function peralatanBarisTiang(array $r): array
{
    return pecahIdPeralatan($r['peralatan_tiang'] ?? null);
}

function pecahIdPeralatan($v): array
{
    return array_values(array_filter(array_map('trim', explode('|', teks($v))), fn ($x) => $x !== ''));
}

/**
 * Peralatan satu penyulang (sirkuit) untuk API. Data lama (sebelum 3 Des 2026) mencatat semua peralatan di tiang: id tingkat PENYULANG
 * yang masih ada di peralatan_tiang dibaca sebagai peralatan tiap penyulang (aturan v19-7: 1 penyulang = miliknya; 2+ penyulang = semua
 * penyulang, ditandai perlu dicek). Tidak ditulis balik: tersimpan per penyulang saat tiang disimpan dengan form baru.
 */
function peralatanSirkuitKeApi(array $c, array $tiang, int $jumlahSirkuit): array
{
    $peta = petaPeralatanLengkap();
    $ids = pecahIdPeralatan($c['peralatan_sirkuit'] ?? null);
    $turunan = false;
    if (!$ids) {
        foreach (peralatanBarisTiang($tiang) as $id) if (($peta[$id]['tingkat'] ?? 'PENYULANG') === 'PENYULANG') $ids[] = $id;
        $turunan = (bool)$ids;
    }
    return ['peralatan' => $ids, 'peralatanNama' => array_values(array_filter(array_map(fn ($id) => (string)($peta[$id]['nama'] ?? ''), $ids), fn ($x) => $x !== '')),
        'peralatanKeterangan' => teks($c['peralatan_keterangan'] ?? null), 'peralatanTurunan' => $turunan, 'peralatanPerluCek' => $turunan && $jumlahSirkuit > 1,
        // Switching tercatat juga lewat switching_di_tiang (master switching): dipakai item Switching / komponen suhu Switching
        'adaSwitching' => teks($c['switching_di_tiang'] ?? null) !== ''];
}

function tiangKeApi(array $r, array $sirkuit): array
{
    $kt = koordinatTerdaftar($r);   // latAset / lngAset = koordinat TERDAFTAR (GIS dulu, lalu ITB; nama kunci tetap demi kontrak HP / web)
    $o = [
        'tiangId' => teks($r['tiang_id']), 'nama' => teks($r['nama']), 'kode' => kodeJalurTiang($r),
        'latAset' => $kt[0] ?? null, 'lngAset' => $kt[1] ?? null, 'lat' => angka($r['lat']), 'lng' => angka($r['lng']),
        'sumberKoordinat' => teks($r['sumber_koordinat']), 'jenisTiangAset' => teks($r['jenis_tiang_aset']), 'ukuranTiangAset' => teks($r['ukuran_tiang_aset']),
        'jenisTiang' => teks($r['jenis_tiang']), 'ukuranTiang' => teks($r['ukuran_tiang']), 'sisiJalan' => teks($r['sisi_jalan']),
        'jumlahSirkuit' => angka($r['jumlah_sirkuit']) ?: 1, 'tandaCek' => teks($r['tanda_cek']), 'statusVerifikasi' => teks($r['status_verifikasi']) ?: 'BELUM',
        'verifikasiTerakhir' => teks($r['verifikasi_terakhir']), 'keteranganSumber' => teks($r['keterangan_sumber']),
        'foto' => ['TIANG' => teks($r['foto_tiang_id']) !== '', 'KEPALA' => teks($r['foto_kepala_id']) !== ''], 'revision' => (int)($r['revision'] ?? 0),
        // 11 Des 2026: kapan + siapa terakhir mengganti foto (History Tiang HP: "foto sebelumnya · tanggal"); kosong = foto asli
        'fotoTiangPada' => teks($r['foto_tiang_pada'] ?? null), 'fotoTiangOleh' => teks($r['foto_tiang_oleh'] ?? null),
        'fotoKepalaPada' => teks($r['foto_kepala_pada'] ?? null), 'fotoKepalaOleh' => teks($r['foto_kepala_oleh'] ?? null),
        'sirkuit' => array_map(fn ($c) => sirkuitKeApi($c, $r) + peralatanSirkuitKeApi($c, $r, count($sirkuit)), $sirkuit),
    ];
    // alur verifikasi baru: nomor berformat baru (nama = nomor ITB, tetap), kategori tiang baru, tanda review, kunci setelah TERVERIFIKASI
    // 9 Des 2026: nomor baru <TOKEN>.<JALUR>-<JURUSAN>.<NOMOR>; nomor lama disimpan apa adanya, token diambil dari nomor baru
    $nomorBaru = pecahNomorTiangBaru(teks($r['nomor_tiang']));
    $o += ['nomorTiang' => teks($r['nomor_tiang']), 'nomorLama' => teks($r['nomor_lama'] ?? null), 'tokenPenyulang' => $nomorBaru['token'] ?? '',
        'nomorUsulan' => teks($r['nomor_usulan']), 'kategoriTiang' => teks($r['kategori_tiang']), 'kategoriLain' => teks($r['kategori_lain']),
        'refSebelumId' => teks($r['ref_sebelum_id']), 'refSesudahId' => teks($r['ref_sesudah_id']), 'perluReview' => teks($r['perlu_review']) === '1',
        'dataAwalOleh' => teks($r['data_awal_oleh']), 'dataAwalNama' => teks($r['data_awal_nama'] ?? null),
        'dataAwalPada' => teks($r['data_awal_pada']), 'akurasiM' => angka($r['akurasi_m']), 'terkunci' => $o['statusVerifikasi'] === 'TERVERIFIKASI'];
    // 1 Des 2026: peralatan di tiang — id untuk chip, nama untuk daftar/rincian, keterangan bebas
    $alat = peralatanBarisTiang($r);
    $petaAlat = petaPeralatanTiang();
    $o += ['peralatan' => $alat, 'peralatanNama' => array_values(array_filter(array_map(fn ($id) => (string)($petaAlat[$id] ?? ''), $alat), fn ($x) => $x !== '')),
        'peralatanKeterangan' => teks($r['peralatan_keterangan'] ?? null)];
    // 3 Des 2026: peralatan tingkat TIANG saja (GSW / IGSW) untuk form baru; tanda cek lapangan; usulan perubahan menunggu admin
    $o['peralatanTiang'] = array_values(array_filter($alat, fn ($id) => (petaPeralatanLengkap()[$id]['tingkat'] ?? 'PENYULANG') === 'TIANG'));
    $o['perluCekLapangan'] = strtoupper(teks($r['perlu_cek_lapangan'] ?? null)) === 'YA';
    $o['usulan'] = usulanTiangKeApi($r);
    if (count($o['sirkuit']) === 1) $o['sirkuit'][0]['posisi'] = TIANG_POSISI[0];
    if ($o['statusVerifikasi'] === 'TERVERIFIKASI') $o['kurang'] = kurangLengkapTiang($o);   // hijau di HP hanya bila kosong
    return $o;
}

function daftarKonstruksi(PDO $pdo): array
{
    $rows = array_filter(barisTiang($pdo, 'tiang_konstruksi'), fn ($r) => teks($r['konstruksi_id']) !== '' && teks($r['kode']) !== '' && aktif($r['aktif']));
    usort($rows, fn ($a, $b) => (angka($a['urutan']) ?: 0) <=> (angka($b['urutan']) ?: 0));
    return array_map(fn ($r) => ['konstruksiId' => teks($r['konstruksi_id']), 'kode' => teks($r['kode']), 'nama' => teks($r['nama']) ?: teks($r['kode'])], $rows);
}

function daftarUkuranTiang(PDO $pdo): array
{
    $rows = array_filter(barisTiang($pdo, 'tiang_ukuran'), fn ($r) => teks($r['nama']) !== '' && aktifAtauKosong($r['aktif']));
    usort($rows, fn ($a, $b) => (angka($a['urutan']) ?: 0) <=> (angka($b['urutan']) ?: 0));
    return array_map(fn ($r) => teks($r['nama']), array_values($rows));
}

/** 1 Des 2026: peralatan yang boleh dipilih di tiang = db_jenis_peralatan aktif dengan kolom `dipakai` = INSJAR / KEDUANYA.
 *  Kolom kosong / HARTEK = bukan untuk tiang (perilaku lama Hartek tidak berubah). Bila tab belum ada di MySQL,
 *  hasilnya kosong dan HP menampilkan catatan "master belum diisi", bukan galat. */
function daftarPeralatanTiang(PDO $pdo): array
{
    $rows = barisMasterPeralatan($pdo);
    $hasil = [];
    foreach ($rows as $r) {
        if (!aktif($r['aktif'] ?? null)) continue;
        $id = teks($r['peralatan_id'] ?? null);
        $nm = teks($r['jenis_peralatan'] ?? null);
        if ($nm === '') $nm = teks($r['nama_peralatan'] ?? null);
        if ($nm === '') $nm = teks($r['nama'] ?? null);
        if ($id === '' || $nm === '') continue;
        $pakai = strtoupper(teks($r['dipakai'] ?? null));
        if ($pakai !== 'INSJAR' && $pakai !== 'KEDUANYA') continue;
        $hasil[] = ['peralatanId' => $id, 'nama' => $nm, 'tingkat' => tingkatPeralatan($r['tingkat'] ?? null, $nm)];
    }
    usort($hasil, fn ($a, $b) => bandingNama($a['nama'], $b['nama']));
    return $hasil;
}

/**
 * 3 Des 2026: usulan perubahan data tiang yang menunggu admin -> { oleh, pada, alasan, beda: [teks], data: isian } atau null.
 * `usulan_data` = JSON { data, beda } yang ditulis kirimUsulanTiang.
 */
/** [$nama] = peta user_id -> nama (tiang_pengguna); 'olehNama' kosong bila belum tercatat. */
function usulanTiangKeApi(array $r, array $nama = []): ?array
{
    if (teks($r['usulan_pada'] ?? null) === '') return null;
    $j = json_decode(teks($r['usulan_data'] ?? null), true);
    $j = is_array($j) ? $j : [];
    $oleh = teks($r['usulan_oleh'] ?? null);
    return ['oleh' => $oleh, 'olehNama' => teks($r['usulan_oleh_nama'] ?? null) ?: ($nama[$oleh] ?? ''), 'pada' => teks($r['usulan_pada']), 'alasan' => teks($r['usulan_alasan'] ?? null),
        'beda' => array_values(array_map('strval', (array)($j['beda'] ?? []))), 'data' => is_array($j['data'] ?? null) ? $j['data'] : (object)[]];
}

/** Perbandingan nama seperti localeCompare untuk huruf Latin: tanpa beda besar-kecil dulu, lalu besar-kecil. */
function bandingNama(string $a, string $b): int
{
    return strcasecmp($a, $b) ?: strcmp($b, $a);
}

/** Penyulang + section aktif dari tiang_jaringan (jaringanSwitching_). */
function jaringanTiang(PDO $pdo): array
{
    $daftar = [];
    foreach (barisTiang($pdo, 'tiang_jaringan') as $r) {
        $pny = teks($r['penyulang']);
        $id = teks($r['section_id']);
        if ($pny === '' || $id === '' || !aktif($r['aktif'])) continue;
        $daftar[] = ['sectionId' => $id, 'penyulang' => $pny, 'section' => teks($r['section']), 'urutan' => angka($r['urutan'])];
    }
    usort($daftar, fn ($a, $b) => bandingNama($a['penyulang'], $b['penyulang']) ?: (($a['urutan'] ?: 0) <=> ($b['urutan'] ?: 0)) ?: bandingNama($a['section'], $b['section']));
    return array_map(fn ($x) => ['sectionId' => $x['sectionId'], 'penyulang' => $x['penyulang'], 'section' => $x['section']], $daftar);
}

function switchingAktifRingkas(PDO $pdo): array
{
    $o = [];
    foreach (barisTiang($pdo, 'tiang_switching') as $r) {
        if (teks($r['switching_id']) === '' || !aktif($r['aktif'])) continue;
        $o[] = ['switchingId' => teks($r['switching_id']), 'jenis' => teks($r['jenis']), 'nama' => teks($r['nama']), 'penyulang' => teks($r['penyulang'])];
    }
    return $o;
}

function segmenKeApi(array $r, array $hitung): array
{
    $o = ['segmenId' => teks($r['segmen_id'])];
    foreach (SEGMEN_ISIAN as [$api, $kol, $tipe]) $o[$api] = nilaiIsian($r, $kol, $tipe);
    $o['jenisSegmen'] = $o['jenisSegmen'] ?: 'UDARA';
    $o['statusData'] = teks($r['status_data']);
    $o['jumlahTiang'] = $hitung[$o['segmenId']]['jumlah'] ?? 0;
    $o['jumlahTerverifikasi'] = $hitung[$o['segmenId']]['terverifikasi'] ?? 0;
    $o['aktif'] = aktif($r['aktif']);
    $o['revision'] = (int)($r['revision'] ?? 0);
    return $o;
}

function aksiGetSegmen(array $d, array $tiket): array
{
    $pdo = db();
    $hitung = [];
    foreach (barisTiang($pdo, 'tiang_sirkuit', 'aktif = 1') as $r) {
        $id = teks($r['segmen_id']);
        if ($id === '') continue;
        $hitung[$id]['jumlah'] = ($hitung[$id]['jumlah'] ?? 0) + 1;
        $hitung[$id]['terverifikasi'] = ($hitung[$id]['terverifikasi'] ?? 0) + (teks($r['status_verifikasi']) === 'TERVERIFIKASI' ? 1 : 0);
    }
    $segmen = [];
    foreach (barisTiang($pdo, 'tiang_segmen') as $r) {
        if (teks($r['segmen_id']) === '') continue;
        $segmen[] = segmenKeApi($r, $hitung);
    }
    return ['segmen' => $segmen, 'jaringan' => jaringanTiang($pdo), 'switching' => switchingAktifRingkas($pdo)];
}

function aksiGetVerifikasiTiang(array $d, array $tiket): array
{
    $pdo = db();
    $sirkuit = sirkuitAktifPerTiang($pdo);
    $jalur = [];
    foreach (barisTiang($pdo, 'tiang_tiang', 'aktif = 1') as $r) {
        $id = teks($r['tiang_id']);
        if ($id === '') continue;
        $k = kodeJalurTiang($r);
        $jalur[$k] ??= ['kode' => $k, 'jumlah' => 0, 'terverifikasi' => 0, 'perluDilengkapi' => 0, 'perluPerbaikan' => 0, 'tidakDitemukan' => 0, 'bertanda' => 0];
        $st = teks($r['status_verifikasi']);
        $jalur[$k]['jumlah']++;
        // Terverifikasi dihitung hanya bila datanya lengkap (termasuk foto); kurang = Perlu Dilengkapi, bukan progres
        if ($st === 'TERVERIFIKASI') {
            if (tiangKeApi($r, $sirkuit[$id] ?? [])['kurang']) $jalur[$k]['perluDilengkapi']++; else $jalur[$k]['terverifikasi']++;
        } elseif ($st === 'PERLU_PERBAIKAN') $jalur[$k]['perluPerbaikan']++;
        elseif ($st === 'TIDAK_DITEMUKAN') $jalur[$k]['tidakDitemukan']++;
        if (teks($r['tanda_cek']) !== '') $jalur[$k]['bertanda']++;
    }
    $kunci = array_keys($jalur);
    sort($kunci, SORT_STRING);
    return ['jalur' => array_map(fn ($k) => $jalur[$k], $kunci)] + aksiGetPilihanTiang([], $tiket);
}

/** getPilihanTiang (admin dan petugas data awal): pilihan isian form tiang (konstruksi, ukuran, penyulang / section, segmen, switching), tanpa daftar jalur. */
function aksiGetPilihanTiang(array $d, array $tiket): array
{
    $pdo = db();
    $s = aksiGetSegmen([], $tiket);
    return [
        'konstruksi' => daftarKonstruksi($pdo),
        'ukuran' => daftarUkuranTiang($pdo),
        'jaringan' => $s['jaringan'],
        'segmen' => array_values(array_map(fn ($x) => ['segmenId' => $x['segmenId'], 'nama' => $x['nama'], 'penyulang' => $x['penyulang'], 'sectionId' => $x['sectionId']],
            array_filter($s['segmen'], fn ($x) => $x['aktif']))),
        'switching' => $s['switching'],
        'peralatan' => daftarPeralatanTiang($pdo),   // 1 Des 2026: chip peralatan di tiang (INSJAR / KEDUANYA)
    ];
}

function aksiGetTiangJalur(array $d, array $tiket): array
{
    $kode = $d['kode'] ?? null;
    if (!is_string($kode) || !preg_match('/^([A-Z]{3}|LAINNYA)$/', $kode)) {
        $g = new KumpulGalat();
        $g->tambah('kode', 'Kode jalur wajib berupa 3 huruf besar atau LAINNYA.');
        $g->keluar();
    }
    $pdo = db();
    $filter = $kode === TIANG_KODE_LAIN
        ? "aktif = 1 AND COALESCE(TRIM(kode_nama_aset), '') IN ('', 'LAINNYA')"
        : 'aktif = 1 AND TRIM(kode_nama_aset) = ?';
    $param = $kode === TIANG_KODE_LAIN ? [] : [$kode];
    $sirkuit = sirkuitAktifPerTiang($pdo, "SELECT tiang_id FROM tiang_tiang WHERE $filter", $param);
    $tiang = [];
    foreach (barisTiang($pdo, 'tiang_tiang', $filter, $param) as $r) {
        if (teks($r['tiang_id']) !== '') $tiang[] = tiangKeApi($r, $sirkuit[teks($r['tiang_id'])] ?? []);
    }
    return ['kode' => $kode, 'tiang' => $tiang];
}

/**
 * getTiangDataAwal { kode?, cari?, semua? | tiangId } (petugas): tiang aktif untuk dipilih saat mengirim data awal, maks 300 baris ringkas (tanpa sirkuit / foto);
 * semua = true: seluruh tiang aktif (maks 30000) untuk daftar berkelompok + peta di HP.
 * Dengan tiangId = satu tiang LENGKAP (bentuk tiangKeApi, termasuk sirkuit) untuk mengisi form.
 * Tiang TERVERIFIKASI ikut tampil (petugas hanya melihat); pemeriksaan tulis ada di kirimDataAwalTiang.
 */
function aksiGetTiangDataAwal(array $d, array $tiket): array
{
    $pdo = db();
    $id = $d['tiangId'] ?? null;
    if ($id !== null) {
        if (!is_string($id) || !preg_match(POLA_ID_TIANG, $id)) { $g = new KumpulGalat(); $g->tambah('tiangId', 'ID tiang tidak valid.'); $g->keluar(); }
        $r = barisTiang($pdo, 'tiang_tiang', 'aktif = 1 AND tiang_id = ?', [$id])[0] ?? null;
        if (!$r) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
        return ['tiang' => [tiangKeApi($r, barisTiang($pdo, 'tiang_sirkuit', 'tiang_id = ? AND aktif = 1', [$id]))]];
    }
    $where = ['aktif = 1'];
    $param = [];
    $kode = $d['kode'] ?? null;
    if (is_string($kode) && $kode !== '') {
        if (!preg_match('/^([A-Z]{3}|LAINNYA)$/', $kode)) { $g = new KumpulGalat(); $g->tambah('kode', 'Kode jalur wajib berupa 3 huruf besar atau LAINNYA.'); $g->keluar(); }
        $where[] = $kode === TIANG_KODE_LAIN ? "COALESCE(TRIM(kode_nama_aset), '') IN ('', 'LAINNYA')" : 'TRIM(kode_nama_aset) = ?';
        if ($kode !== TIANG_KODE_LAIN) $param[] = $kode;
    }
    $cari = $d['cari'] ?? null;
    if (is_string($cari) && trim($cari) !== '') {
        $cari = preg_replace('/[%_]/', '', mb_substr(trim($cari), 0, 40));
        $where[] = '(nama LIKE ? OR nomor_tiang LIKE ?)';
        array_push($param, '%' . $cari . '%', '%' . $cari . '%');
    }
    $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE ' . implode(' AND ', $where) . ' ORDER BY urut, tiang_id LIMIT ' . (($d['semua'] ?? false) === true ? 30000 : 300));
    $q->execute($param);
    $tiang = [];
    foreach ($q->fetchAll() as $r) {
        [$lat, $lng] = [angka($r['lat']), angka($r['lng'])];
        if ($lat === null || $lng === null) [$lat, $lng] = koordinatTerdaftar($r) ?? [null, null];
        $tiang[] = ['tiangId' => teks($r['tiang_id']), 'nama' => teks($r['nama']), 'nomorTiang' => teks($r['nomor_tiang']), 'statusVerifikasi' => teks($r['status_verifikasi']) ?: 'BELUM',
            'lat' => $lat, 'lng' => $lng, 'perluReview' => teks($r['perlu_review']) === '1'];
    }
    return ['tiang' => $tiang];
}

/** getAntrianTiang (admin): tiang menunggu verifikasi (data awal petugas / tiang baru perlu review), terlama dulu. */
function aksiGetAntrianTiang(array $d, array $tiket): array
{
    $pdo = db();
    // 3 Des 2026: + usulan perubahan tiang terverifikasi (petugas inspeksi) dan tanda tiang tidak ditemukan (perlu_cek_lapangan)
    $q = $pdo->query("SELECT * FROM tiang_tiang WHERE aktif = 1 AND (status_verifikasi = 'DATA_AWAL' OR perlu_review = '1'"
        . " OR COALESCE(usulan_pada, '') <> '' OR perlu_cek_lapangan = 'YA') ORDER BY data_awal_pada, tiang_id");
    $baris = $q->fetchAll();
    $petaNama = [];
    try {
        // 8 Des 2026 (Ketua): antrean menampilkan NAMA petugas, bukan id hash
        $petaNama = namaPenggunaTiang($pdo, array_merge(array_column($baris, 'data_awal_oleh'), array_column($baris, 'usulan_oleh')));
    } catch (Throwable $e) { /* tabel nama belum ada: tampilkan id seperti dulu */ }
    $tiang = [];
    foreach ($baris as $r) {
        [$lat, $lng] = [angka($r['lat']), angka($r['lng'])];
        if ($lat === null || $lng === null) [$lat, $lng] = koordinatTerdaftar($r) ?? [null, null];
        $tiang[] = ['tiangId' => teks($r['tiang_id']), 'nama' => teks($r['nama']), 'kode' => kodeJalurTiang($r), 'nomorUsulan' => teks($r['nomor_usulan']), 'perluReview' => teks($r['perlu_review']) === '1',
            'kategoriTiang' => teks($r['kategori_tiang']), 'dataAwalOleh' => teks($r['data_awal_oleh']), 'dataAwalPada' => teks($r['data_awal_pada']),
            'dataAwalNama' => teks($r['data_awal_nama'] ?? null) ?: ($petaNama[teks($r['data_awal_oleh'] ?? null)] ?? ''), 'lat' => $lat, 'lng' => $lng,
            'statusVerifikasi' => teks($r['status_verifikasi']) ?: 'BELUM', 'usulan' => usulanTiangKeApi($r), 'perluCekLapangan' => strtoupper(teks($r['perlu_cek_lapangan'] ?? null)) === 'YA'];
    }
    return ['tiang' => $tiang];
}

/**
 * getTiangInspeksi { kode } (petugas inspeksi jaringan, 3 Des 2026): satu jalur LENGKAP (bentuk tiangKeApi: sirkuit, peralatan per
 * penyulang, foto, usulan) untuk daftar tiang Inspeksi Tiang. getTiangJalur tetap khusus admin (petugas ditolak 403).
 */
function aksiGetTiangInspeksi(array $d, array $tiket): array
{
    if (isset($d['kode']) && $d['kode'] !== '') return aksiGetTiangJalur($d, $tiket);
    // semua = seluruh tiang aktif untuk simpanan lokal HP (5 Des 2026); versi sama = jawaban ringkas tanpa daftar
    if (($d['semua'] ?? false) === true) return aksiGetTiangSemua($d);
    // dengan penyulang = semua tiang penyulang itu (APK 1.0.99+); tanpa kode dan penyulang = daftar jalur + penyulang
    if (isset($d['penyulang']) && $d['penyulang'] !== '') {
        $p = $d['penyulang'];
        if (!is_string($p) || trim($p) === '' || mb_strlen(trim($p)) > 100) {
            $g = new KumpulGalat();
            $g->tambah('penyulang', 'Penyulang wajib diisi (maks 100 karakter).');
            $g->keluar();
        }
        return aksiGetTiangPenyulang(trim($p));
    }
    // tanpa kode = daftar jalur (kode + jumlah tiang): getPilihanTiang petugas tidak membawa jalur
    $jumlah = [];
    foreach (db()->query('SELECT kode_nama_aset FROM tiang_tiang WHERE aktif = 1')->fetchAll() as $r) {
        $k = kodeJalurTiang($r);
        $jumlah[$k] = ($jumlah[$k] ?? 0) + 1;
    }
    ksort($jumlah, SORT_STRING);
    return [
        'jalur' => array_map(fn ($k) => ['kode' => (string)$k, 'jumlah' => $jumlah[$k]], array_keys($jumlah)),
        'penyulang' => daftarPenyulangInspeksi(),
    ];
}

/** getTiangInspeksi { semua:true, versi? }: semua tiang aktif (LIMIT 30000) + versi data; versi sama = tanpa daftar. */
function aksiGetTiangSemua(array $d): array
{
    $pdo = db();
    $v = versiDataTiang($pdo);
    if (isset($d['versi']) && is_string($d['versi']) && $d['versi'] === $v) return ['semua' => true, 'versi' => $v, 'tidakBerubah' => true];
    $sirkuit = sirkuitAktifPerTiang($pdo, 'SELECT tiang_id FROM tiang_tiang WHERE aktif = 1');
    $tiang = [];
    foreach ($pdo->query('SELECT * FROM tiang_tiang WHERE aktif = 1 ORDER BY urut, tiang_id LIMIT 30000')->fetchAll() as $r) {
        if (teks($r['tiang_id']) !== '') $tiang[] = tiangKeApi($r, $sirkuit[teks($r['tiang_id'])] ?? []);
    }
    return ['semua' => true, 'versi' => $v, 'tiang' => $tiang];
}

/** Sidik data tiang: jumlah tiang/sirkuit aktif + waktu ubah terakhir kedua tabel. Berubah bila ada tambah, ubah, atau cabut. */
function versiDataTiang(PDO $pdo): string
{
    $r = $pdo->query('SELECT (SELECT COUNT(*) FROM tiang_tiang WHERE aktif = 1) AS nt, (SELECT MAX(diubah_pada) FROM tiang_tiang) AS mt,'
        . ' (SELECT COUNT(*) FROM tiang_sirkuit WHERE aktif = 1) AS ns, (SELECT MAX(diubah_pada) FROM tiang_sirkuit) AS ms')->fetch();
    return md5($r['nt'] . '|' . $r['mt'] . '|' . $r['ns'] . '|' . $r['ms']);
}

/** Penyulang aktif (huruf besar-kecil sama; penulisan pertama) dengan jumlah tiang aktif, urut nama. */
function daftarPenyulangInspeksi(): array
{
    $per = [];
    $q = db()->query('SELECT s.tiang_id, s.penyulang FROM tiang_sirkuit s JOIN tiang_tiang t ON t.tiang_id = s.tiang_id'
        . ' WHERE s.aktif = 1 AND t.aktif = 1');
    foreach ($q->fetchAll() as $r) {
        $nama = teks($r['penyulang']);
        if ($nama === '') continue;
        $k = strtoupper($nama);
        $per[$k]['nama'] ??= $nama;
        $per[$k]['tiang'][teks($r['tiang_id'])] = true;
    }
    $daftar = array_map(fn ($p) => ['nama' => $p['nama'], 'jumlah' => count($p['tiang'])], $per);
    usort($daftar, fn ($a, $b) => strnatcasecmp($a['nama'], $b['nama']));
    return $daftar;
}

/** Semua tiang aktif yang punya sirkuit aktif di penyulang itu (termasuk penyulang lain pada tiang yang sama). */
function aksiGetTiangPenyulang(string $penyulang): array
{
    $pdo = db();
    $sub = 'SELECT tiang_id FROM tiang_sirkuit WHERE aktif = 1 AND UPPER(TRIM(penyulang)) = UPPER(TRIM(?))';
    $filter = "aktif = 1 AND tiang_id IN ($sub)";
    $param = [$penyulang];
    $sirkuit = sirkuitAktifPerTiang($pdo, "SELECT tiang_id FROM tiang_tiang WHERE $filter", $param);
    $tiang = [];
    foreach (barisTiang($pdo, 'tiang_tiang', $filter, $param) as $r) {
        if (teks($r['tiang_id']) !== '') $tiang[] = tiangKeApi($r, $sirkuit[teks($r['tiang_id'])] ?? []);
    }
    return ['penyulang' => $penyulang, 'tiang' => $tiang];
}

/**
 * getUsulNomorTiang { tiangId } (admin): usulan nomor format final (spec 2026-12-09 §1, §2.1).
 * Token = penyulang aktif tiang (tiang_penyulang, beku). Tanpa induk aktif = jalur utama (TOKEN.NNNN).
 * Dengan induk aktif = cabang: induk jalur utama (induk bernomor utama) atau grup asal induk (induk cabang), arah = kuadran
 * bearing induk->tiang. Nomor berikutnya / huruf sisip dihitung usulNomorBaru.
 */
function aksiGetUsulNomorTiang(array $d, array $tiket): array
{
    $id = $d['tiangId'] ?? null;
    if (!is_string($id) || !preg_match(POLA_ID_TIANG, $id)) { $g = new KumpulGalat(); $g->tambah('tiangId', 'ID tiang tidak valid.'); $g->keluar(); }
    $pdo = db();
    $q = $pdo->prepare('SELECT * FROM tiang_tiang WHERE tiang_id = ? AND aktif = 1');
    $q->execute([$id]);
    $r = $q->fetch();
    if (!$r) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
    $koor = koordinatTerdaftar($r);
    $awalan = polaNomorBaris($r)['awalan'] ?? null;
    $kodeCabang = $awalan !== null ? kodeCabangBerikut($pdo, $awalan) : null;   // kompatibel dengan klien lama
    $q = $pdo->prepare('SELECT p.token FROM tiang_sirkuit s JOIN tiang_penyulang p ON p.nama = s.penyulang WHERE s.tiang_id = ? AND s.aktif = 1 ORDER BY s.sirkuit_id LIMIT 1');
    $q->execute([$id]);
    $token = (string)($q->fetchColumn() ?: '');
    if ($token === '') return ['nomor' => null, 'token' => '', 'induk' => '', 'arah' => '', 'sisip' => false, 'terdekatId' => null, 'jarakM' => null,
        'peringatan' => 'penyulang belum dipetakan ke token, nomor diisi manual', 'kodeCabangBerikut' => $kodeCabang];

    // induk aktif: jalur utama asal = nomor utama induk, atau grup asal bila induk sendiri cabang
    $induk = '';
    $arah = '';
    $q = $pdo->prepare('SELECT t.* FROM tiang_sirkuit s JOIN tiang_tiang t ON t.tiang_id = s.induk_tiang_id WHERE s.tiang_id = ? AND s.aktif = 1 AND s.induk_tiang_id <> \'\' ORDER BY s.sirkuit_id LIMIT 1');
    $q->execute([$id]);
    $indukRow = $q->fetch(PDO::FETCH_ASSOC);
    if ($indukRow) {
        $pInduk = pecahNomorTiangBaru((string)($indukRow['nomor_tiang'] ?? ''));
        if ($pInduk === null) return ['nomor' => null, 'token' => $token, 'induk' => '', 'arah' => '', 'sisip' => false, 'terdekatId' => null, 'jarakM' => null,
            'peringatan' => 'induk belum bernomor baru, nomor diisi manual', 'kodeCabangBerikut' => $kodeCabang];
        $induk = $pInduk['utama'] ? $pInduk['nomor'] : $pInduk['induk'];
        $arah = arahNomorTiang(koordinatTerdaftar($indukRow), $koor);
    }

    $sekitar = $pdo->prepare('SELECT nomor_tiang FROM tiang_tiang WHERE aktif = 1 AND tiang_id <> ? AND nomor_tiang LIKE ?');
    $sekitar->execute([$id, $token . '.%']);
    $daftarSekitar = array_column($sekitar->fetchAll(PDO::FETCH_ASSOC), 'nomor_tiang');
    $dekat = [];
    $la = angka($r['lat']); $ln = angka($r['lng']);
    $terdekat = ($la !== null && $ln !== null) ? tiangTerdekat($pdo, (float)$la, (float)$ln, (string)$id) : null;
    if ($terdekat !== null && $terdekat[1] < TIANG_JARAK_DEKAT_M) $dekat[] = (string)$terdekat[0]['nomor_tiang'];
    $nomor = usulNomorBaru($daftarSekitar, $dekat, $token, $induk, $arah);
    $pecah = pecahNomorTiangBaru($nomor);
    return ['nomor' => $nomor, 'token' => $token, 'induk' => $induk, 'arah' => $arah, 'sisip' => $pecah['sisip'] !== '',
        'terdekatId' => $terdekat !== null ? (string)$terdekat[0]['tiang_id'] : null,
        'jarakM' => $terdekat !== null ? round($terdekat[1], 2) : null, 'peringatan' => '', 'kodeCabangBerikut' => $kodeCabang];
}

function aksiGetPetaTiang(array $d, array $tiket): array
{
    $pdo = db();
    $filter = "aktif = 1 AND status_verifikasi = 'TERVERIFIKASI'";
    $sirkuit = sirkuitAktifPerTiang($pdo, "SELECT tiang_id FROM tiang_tiang WHERE $filter");
    $titik = [];
    $ada = [];
    $tanpa = 0;
    foreach (barisTiang($pdo, 'tiang_tiang', $filter) as $r) {
        $id = teks($r['tiang_id']);
        if ($id === '') continue;
        $lat = angka($r['lat']);
        $lng = angka($r['lng']);
        if ($lat === null || $lng === null) { [$lat, $lng] = koordinatTerdaftar($r) ?? [null, null]; }
        if ($lat === null || $lng === null) { $tanpa++; continue; }
        $pny = [];
        foreach ($sirkuit[$id] ?? [] as $c) {
            $p = teks($c['penyulang']);
            if ($p !== '' && !in_array($p, $pny, true)) $pny[] = $p;
        }
        $ada[$id] = true;
        $titik[] = ['tiangId' => $id, 'nama' => teks($r['nama']), 'nomorTiang' => teks($r['nomor_tiang']),
            'kode' => kodeJalurTiang($r), 'lat' => $lat, 'lng' => $lng, 'penyulang' => $pny,
            'jenisTiang' => teks($r['jenis_tiang']), 'verifikasiTerakhir' => teks($r['verifikasi_terakhir'])];
    }
    $garis = [];
    foreach ($titik as $t) {
        foreach ($sirkuit[$t['tiangId']] ?? [] as $c) {
            $induk = teks($c['induk_tiang_id']);
            $p = teks($c['penyulang']);
            if ($induk !== '' && $p !== '' && isset($ada[$induk])) $garis[] = ['tiangId' => $t['tiangId'], 'indukTiangId' => $induk, 'penyulang' => $p];
        }
    }
    return ['titik' => $titik, 'garis' => $garis, 'tanpaKoordinat' => $tanpa];
}

/** Peta cek koordinat: semua tiang aktif, larik ringkas. Sama dengan getPetaKoordinatTiang_ di Apps Script. */
function aksiGetPetaKoordinatTiang(array $d, array $tiket): array
{
    $pdo = db();
    $awal = [];
    foreach (sirkuitAktifPerTiang($pdo) as $id => $baris) if ($id !== '') $awal[$id] = $baris[0];
    $an = fn($v) => angka($v) ?? '';
    $tiang = [];
    foreach (barisTiang($pdo, 'tiang_tiang', 'aktif = 1') as $r) {
        $id = teks($r['tiang_id']);
        if ($id === '') continue;
        $c = $awal[$id] ?? [];
        $g = angka($c['gawang_m'] ?? null);
        $tiang[] = [$id, teks($r['nama']), $an($r['lat_aset']), $an($r['lng_aset']), $an($r['lat_gis'] ?? null), $an($r['lng_gis'] ?? null),
            $an($r['lat_taksir'] ?? null), $an($r['lng_taksir'] ?? null), $an($r['lat']), $an($r['lng']), teks($r['sumber_koordinat'] ?? null),
            teks($c['induk_tiang_id'] ?? null), $g ?? '', teks($c['tanda_cek_gawang'] ?? null), teks($r['status_verifikasi'] ?? null)];
    }
    return ['tiang' => $tiang];
}

/** Proteksi hulu tiap switching: ke hulu lewat switching_hulu_id sampai switching aktif yang bisa_trip (proteksiHuluSwc_). */
function proteksiHuluSwitching(array $rows): array
{
    $peta = [];
    foreach ($rows as $r) if (teks($r['switching_id']) !== '') $peta[teks($r['switching_id'])] = $r;
    $hasil = [];
    foreach (array_keys($peta) as $id) {
        $lihat = [$id => true];
        $cur = teks($peta[$id]['switching_hulu_id']);
        $dapat = '';
        while ($cur !== '' && !isset($lihat[$cur]) && isset($peta[$cur])) {
            $lihat[$cur] = true;
            if (aktif($peta[$cur]['aktif']) && aktif($peta[$cur]['bisa_trip'])) { $dapat = $cur; break; }
            $cur = teks($peta[$cur]['switching_hulu_id']);
        }
        $hasil[$id] = $dapat;
    }
    return $hasil;
}

function switchingKeApi(array $r, string $proteksiHulu): array
{
    $o = ['switchingId' => teks($r['switching_id'])];
    foreach (SWITCHING_ISIAN as [$api, $kol, $tipe]) $o[$api] = nilaiIsian($r, $kol, $tipe);
    $o['lat'] = angka($r['lat']);
    $o['lng'] = angka($r['lng']);
    $o['koordinat'] = $o['lat'] !== null && $o['lng'] !== null ? angkaTeks($o['lat']) . ', ' . angkaTeks($o['lng']) : '';
    $o['proteksiHuluId'] = $proteksiHulu;
    $o['statusVerifikasi'] = teks($r['status_verifikasi']) ?: 'BELUM';
    $o['verifikasiTerakhir'] = teks($r['verifikasi_terakhir']);
    $o['foto'] = ['UNIT' => teks($r['foto_unit_id']) !== '', 'NAMEPLATE' => teks($r['foto_nameplate_id']) !== '', 'KONTROLER' => teks($r['foto_kontroler_id']) !== ''];
    $o['aktif'] = aktif($r['aktif']);
    $o['revision'] = (int)($r['revision'] ?? 0);
    $o['diubahPada'] = teks($r['diubah_pada']);
    return $o;
}

function aksiGetMasterSwitching(array $d, array $tiket): array
{
    $pdo = db();
    $rows = array_values(array_filter(barisTiang($pdo, 'tiang_switching'), fn ($r) => teks($r['switching_id']) !== ''));
    $hulu = proteksiHuluSwitching($rows);
    return [
        'switching' => array_map(fn ($r) => switchingKeApi($r, $hulu[teks($r['switching_id'])]), $rows),
        'jaringan' => jaringanTiang($pdo),
        'waktu' => gmdate('Y-m-d\TH:i:s\Z'),
    ];
}

/** 9 Des 2026 (Ketua): baris satu master untuk halaman Pengaturan (dan jumlah tiap master). */
function tabelMasterAda(PDO $pdo, string $tabel): bool
{
    try { $pdo->query("SELECT 1 FROM $tabel LIMIT 1"); return true; } catch (Throwable $e) { return false; }
}

function masterBarisTiang(PDO $pdo, string $master): array
{
    $def = masterDef($master);
    if (!tabelMasterAda($pdo, $def['tabel'])) throw new TiangGalat(409, 'MASTER_BELUM_TERSEDIA');
    $rows = $master === 'peralatan' ? barisMasterPeralatan($pdo) : barisTiang($pdo, $def['tabel']);
    $hasil = [];
    foreach ($rows as $r) {
        $kunci = teks($r[$def['kunci']] ?? null);
        $nama = namaBarisMaster($master, $r);
        if ($kunci === '' || $nama === '') continue;
        $o = ['kunci' => $kunci, 'nama' => $nama, 'urutan' => (int)($r['urutan'] ?? 0), 'aktif' => aktifAtauKosong($r['aktif'] ?? null)];
        foreach ($def['extra'] as $k) $o[$k] = teks($r[$k] ?? null);
        $hasil[] = $o;
    }
    usort($hasil, fn ($a, $b) => [$a['urutan'], mb_strtolower($a['nama'])] <=> [$b['urutan'], mb_strtolower($b['nama'])]);
    return $hasil;
}

function aksiGetMasterTiang(array $d, array $tiket): array
{
    $pdo = db();
    $master = teks($d['master'] ?? null);
    $daftar = [];
    foreach (MASTER_TIANG as $k => $def) {
        $ada = tabelMasterAda($pdo, $def['tabel']);
        $jumlah = -1;
        if ($ada) { try { $jumlah = count(masterBarisTiang($pdo, $k)); } catch (Throwable $e) { $jumlah = -1; } }
        $daftar[] = ['master' => $k, 'label' => $def['label'], 'jumlah' => $jumlah,
            'bolehUbah' => $k === 'peralatan' ? $ada : true];
    }
    $hasil = ['daftar' => $daftar, 'master' => $master, 'baris' => [], 'bolehUbah' => false];
    if ($master !== '') {
        $def = masterDef($master);
        $hasil['baris'] = masterBarisTiang($pdo, $master);
        $hasil['bolehUbah'] = $master === 'peralatan' ? tabelMasterAda($pdo, $def['tabel']) : true;
        $hasil['label'] = $def['label'];
        foreach (MASTER_TIANG[$master]['extra'] as $k) $hasil['kolomEkstra'][] = $k;
    }
    $hasil['waktu'] = gmdate('Y-m-d\TH:i:s\Z');
    return $hasil;
}

return [
    'getVerifikasiTiang' => ['menu' => TIANG_MENU, 'ubah' => false, 'fn' => 'aksiGetVerifikasiTiang'],
    'getTiangJalur' => ['menu' => TIANG_MENU, 'ubah' => false, 'fn' => 'aksiGetTiangJalur'],
    'getPilihanTiang' => ['menu' => [TIANG_MENU, 'OPS_TIANG_DATA_AWAL'], 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetPilihanTiang'],
    'getAntrianTiang' => ['menu' => TIANG_MENU, 'ubah' => false, 'fn' => 'aksiGetAntrianTiang'],
    'getUsulNomorTiang' => ['menu' => TIANG_MENU, 'ubah' => false, 'fn' => 'aksiGetUsulNomorTiang'],
    'getTiangDataAwal' => ['menu' => ['OPS_TIANG_DATA_AWAL', TIANG_MENU], 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetTiangDataAwal'],
    'getTiangInspeksi' => ['menu' => ['OPS_TIANG_DATA_AWAL', 'OPS_INSJAR_INPUT', TIANG_MENU], 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetTiangInspeksi'],
    // 9 Des 2026 (Ketua): Peta Aset di menu Data Aset memakai data yang sama (hanya tiang TERVERIFIKASI)
    'getPetaTiang' => ['menu' => [SWITCHING_MENU, 'OPS_DATA_ASET'], 'ubah' => false, 'fn' => 'aksiGetPetaTiang'],
    'getPetaKoordinatTiang' => ['menu' => SWITCHING_MENU, 'ubah' => false, 'fn' => 'aksiGetPetaKoordinatTiang'],
    'getSegmen' => ['menu' => SWITCHING_MENU, 'ubah' => false, 'fn' => 'aksiGetSegmen'],
    'getMasterSwitching' => ['menu' => SWITCHING_MENU, 'ubah' => false, 'fn' => 'aksiGetMasterSwitching'],
    'getMasterTiang' => ['menu' => TIANG_MENU, 'ubah' => false, 'fn' => 'aksiGetMasterTiang'],
];
