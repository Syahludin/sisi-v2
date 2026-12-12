<?php
/**
 * Pustaka bersama aksi Hartek / Inspeksi Jaringan / Inspeksi Gardu / Temuan / WO di inspeksi.php (galat domain, tanggal, kode berantai, validasi,
 * induk milik tim, kiriman ulang, header buat / ubah umum). Nama berawalan hartek* dari tahap pertama (Hartek); aturan dipindah dari 0701_Hartek.js: hanya petugas tim HARTEK, tulis hari ini saja, satu header AKTIF per tim per hari
 * (perangkat lain tim yang sama bergabung), kode berantai HAR-<ULP><YYMMDD><NNN>[-PNY|GRD|NTK.NNN[-PKJ.NNN[-MAT|GND|PMR.NNN]]],
 * kiriman ulang aman lewat idBaris. Kode galat sama dengan Apps Script (kode, bukan teks).
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const HARTEK_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const HARTEK_JENIS_PG = ['jaringan' => 'Jaringan', 'gardu' => 'Gardu', 'non - teknik' => 'Non - Teknik', 'non-teknik' => 'Non - Teknik', 'non teknik' => 'Non - Teknik'];

/** Kode galat domain: http menurut jenisnya (kode tetap yang dipetakan klien). */
function hartekGalat(string $kode, string $detail = '', ?string $field = null): TiangGalat
{
    $http = match ($kode) {
        'AKSES_DITOLAK', 'BUKAN_MILIK_TIM', 'BUKAN_MILIK_ANDA', 'TANGGAL_DI_LUAR_BATAS' => 403,
        'DATA_TIDAK_DITEMUKAN' => 404,
        'ID_DIPAKAI', 'C4A_SUDAH_TERTAUT', 'LAPORAN_UTAMA_SUDAH_DIBUAT', 'GARDU_GANDA', 'SUDAH_BATAL', 'KONFLIK_REVISION', 'TERKUNCI_WO', 'REALISASI_GANDA', 'SECTION_TERKUNCI', 'WO_SUDAH_DIMULAI', 'WO_SUDAH_DITERUSKAN', 'PENGUKURAN_H1_BELUM_LENGKAP', 'TIER_TERKUNCI', 'GARDU_TERKUNCI', 'URUTAN_PENGUKURAN', 'GARDU_PUNYA_TEMUAN', 'WO_SUDAH_SELESAI', 'WO_BELUM_DITERUSKAN', 'WO_PINDAH_DI_MENU_PINDAH', 'WO_GANDA_MENUNGGU', 'WO_DIPINDAH', 'WO_BELUM_DIMULAI', 'WO_MENUNGGU_VERIFIKASI', 'WO_GANDA_SUDAH_DIPUTUSKAN', 'FOTO_SEBELUM_BELUM_ADA', 'FOTO_SESUDAH_SUDAH_ADA', 'FOTO_SUDAH_ADA', 'TIANG_TERKUNCI', 'WO_MASIH_ADA_PEKERJAAN', 'WO_ADA_KLAIM', 'UNIQUEID_BENTROK', 'UNIQUEID_SUDAH_ADA', 'LAPORAN_SUDAH_DIKIRIM', 'ITEM_PUNYA_TEMUAN_TERBUKA', 'TITIK_BELUM_DIJAWAB', 'KM_AWAL_BELUM_ADA', 'FOTO_TERBARU_BELUM_ADA', 'TIER1_BELUM_DITUTUP', 'TIER_LAIN_HARI_INI', 'TIER_BEDA_HEADER' => 409,
        'CONFIG_TIDAK_LENGKAP' => 503,
        default => 400,
    };
    return new TiangGalat($http, $kode, [['field' => $field ?? $detail, 'pesan' => $detail !== '' ? $detail : $kode]]);
}

function hartekHariIni(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta')))->format('Y-m-d');
}

function hartekNamaHari(string $tanggal): string
{
    return HARTEK_HARI[(int)(new DateTimeImmutable($tanggal . 'T00:00:00+07:00'))->format('w')];
}

/** Pengaturan ULP (KODE_ULP, ULP_NAMA) dari salinan master `_pengaturan` yang diisi Apps Script. */
function hartekUlp(PDO $pdo): array
{
    $u = masterBaca($pdo, '_pengaturan', 'ulp');
    if ($u === null || teks($u['KODE_ULP'] ?? null) === '') throw hartekGalat('CONFIG_TIDAK_LENGKAP', 'KODE_ULP');
    return ['kode' => teks($u['KODE_ULP']), 'nama' => teks($u['ULP_NAMA'] ?? null)];
}

/** Tanggal baris sebagai yyyy-MM-dd: utama dari kode_header (HAR-<ULP><YYMMDD>...), cadangan sel tanggal (ISO dibaca dalam zona Jakarta). */
function hartekTanggal(PDO $pdo, array $r, ?array $awalanKode = null): string
{
    $kode = teks($r['kode_header'] ?? null);
    foreach ($awalanKode ?? ['HAR-'] as $a) {
        $awal = $a . hartekUlp($pdo)['kode'];
        if (str_starts_with($kode, $awal) && preg_match('/^(\d{2})(\d{2})(\d{2})\d{3,}/', substr($kode, strlen($awal)), $m)) {
            $iso = "20{$m[1]}-{$m[2]}-{$m[3]}";
            $d = DateTimeImmutable::createFromFormat('!Y-m-d', $iso, new DateTimeZone('UTC'));
            if ($d && $d->format('Y-m-d') === $iso) return $iso;
        }
    }
    $t = teks($r['tanggal'] ?? null);
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $t)) return $t;
    try { return (new DateTimeImmutable($t))->setTimezone(new DateTimeZone('Asia/Jakarta'))->format('Y-m-d'); } catch (Throwable $e) { return ''; }
}

function hartekJenisPgBaku(string $jenis): string
{
    $k = strtolower(trim((string)preg_replace('/\s+/', ' ', $jenis)));
    if (!isset(HARTEK_JENIS_PG[$k])) throw hartekGalat('PILIHAN_TIDAK_VALID', 'jenisPekerjaan');
    return HARTEK_JENIS_PG[$k];
}

function hartekTagObjek(string $jenis): string
{
    $j = strtolower(trim($jenis));
    if ($j === 'jaringan') return 'PNY';
    if (in_array($j, ['non - teknik', 'non-teknik', 'non teknik'], true)) return 'NTK';
    return 'GRD';
}

/** Nomor urut berikut (>= 3 digit) untuk kode berawalan $awalan pada kolom $kolom tabel $tabel. */
function hartekUrutKode(PDO $pdo, string $tabel, string $kolom, string $awalan): string
{
    $q = $pdo->prepare("SELECT $kolom FROM $tabel WHERE $kolom LIKE ?");
    $q->execute([str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $awalan) . '%']);
    $maks = 0;
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $k) {
        if (!str_starts_with((string)$k, $awalan)) continue;
        $n = (int)substr((string)$k, strlen($awalan));
        if ($n > $maks) $maks = $n;
    }
    return str_pad((string)($maks + 1), 3, '0', STR_PAD_LEFT);
}

function hartekCari(PDO $pdo, string $tabel, string $kolom, string $nilai): ?array
{
    $q = $pdo->prepare("SELECT * FROM $tabel WHERE $kolom = ?");
    $q->execute([$nilai]);
    $r = $q->fetch();
    return $r === false ? null : $r;
}

function hartekAudit(PDO $pdo, array $p, string $aksi, string $objek, string $detail): void
{
    $pdo->prepare('INSERT INTO tiang_audit (waktu, user_id, aksi, objek, detail) VALUES (?, ?, ?, ?, ?)')
        ->execute([sekarangIsoTiang(), $p['userId'], $aksi, $objek, $detail]);
}

/** Validasi skema; ada masalah = 422 dengan semua masalah sekaligus. */
function hartekValidasi(array $data, array $skema): array
{
    $g = new KumpulGalat();
    $hasil = validasiTiang($data, $skema, $g);
    lemparBilaAda($g);
    return $hasil;
}

/** Induk milik tim sesi dan dari hari ini (header: juga harus AKTIF). */
function hartekIndukMilikTim(PDO $pdo, string $tabel, string $kolomId, string $id, array $p, string $nama, ?array $awalanKode = null): array
{
    $r = hartekCari($pdo, $tabel, $kolomId, $id);
    if ($r === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', $nama);
    if ((string)$r['tim_id'] !== $p['timId']) throw hartekGalat('BUKAN_MILIK_TIM', $nama);
    if (hartekTanggal($pdo, $r, $awalanKode) !== hartekHariIni()) throw hartekGalat('TANGGAL_DI_LUAR_BATAS', $nama);
    if ($kolomId === 'header_id' && teks($r['status'] ?? 'AKTIF') !== 'AKTIF') throw hartekGalat('SUDAH_BATAL', $nama);
    return $r;
}

/** Kiriman ulang: id baris sudah ada = baris itu (milik tim sendiri) atau ID_DIPAKAI (milik tim lain); null = belum ada. */
function hartekBarisUlang(PDO $pdo, string $tabel, string $kolomId, ?string $idBaris, array $p): ?array
{
    if ($idBaris === null || $idBaris === '') return null;
    $r = hartekCari($pdo, $tabel, $kolomId, $idBaris);
    if ($r === null) return null;
    if ((string)$r['tim_id'] !== $p['timId']) throw hartekGalat('ID_DIPAKAI', $idBaris);
    return $r;
}

function hartekAuditKolom(array $baris, array $p, string $sekarang): array
{
    return $baris + ['dibuat_oleh' => $p['userId'], 'diubah_oleh' => $p['userId'], 'timestamp' => $sekarang, 'timestamp_update' => $sekarang, 'revision' => 1];
}

function hartekSimpan(PDO $pdo, string $tabel, array $baris): void
{
    $baris['urut'] = (int)$pdo->query("SELECT COALESCE(MAX(urut), 0) FROM $tabel")->fetchColumn() + 1;
    isiBarisIns($pdo, $tabel, [$baris]);
}

function hartekUbah(PDO $pdo, string $tabel, string $kolomId, string $id, array $u, ?int $revisi = null): int
{
    $set = [];
    $nilai = [];
    foreach ($u as $k => $v) { $set[] = "$k = ?"; $nilai[] = $v; }
    $set[] = 'revision = COALESCE(revision, 0) + 1';   // baris dari Sheet tanpa revision (NULL) tetap bisa diubah
    $sql = "UPDATE $tabel SET " . implode(', ', $set) . " WHERE $kolomId = ?";
    $nilai[] = $id;
    if ($revisi !== null) { $sql .= ' AND (revision = ?' . ($revisi === 0 ? ' OR revision IS NULL' : '') . ')'; $nilai[] = $revisi; }
    $q = $pdo->prepare($sql);
    $q->execute($nilai);
    if ($q->rowCount() !== 1) throw hartekGalat('KONFLIK_REVISION', $id);
    return ($revisi ?? 0) + 1;
}

function ns($v)
{
    return $v === null ? '' : $v;
}

/* ===== master dari salinan ===== */

function hartekMasterSemua(PDO $pdo, string $tab): array
{
    $q = $pdo->prepare('SELECT data FROM ins_salinan_master WHERE tabel = ? ORDER BY kunci');
    $q->execute([$tab]);
    return array_map(fn ($d) => json_decode((string)$d, true) ?: [], $q->fetchAll(PDO::FETCH_COLUMN));
}

function hartekAktif($v): bool
{
    return $v === true || $v === 1 || $v === '1' || strtoupper(trim((string)$v)) === 'TRUE';
}

function hartekJaringanAktif(PDO $pdo): array
{
    return array_values(array_filter(hartekMasterSemua($pdo, 'db_Jaringan'), fn ($r) => teks($r['section_id'] ?? null) !== '' && hartekAktif($r['aktif'] ?? null)
        && teks($r['penyulang'] ?? null) !== '' && teks($r['section'] ?? null) !== ''));
}

const HARTEK_SKEMA_HEADER = [
    'koordinatAwal' => ['t' => 'koordinat'], 'koordinatAkhir' => ['t' => 'koordinat'],
    'kmAwal' => ['t' => 'angka', 'min' => 0, 'max' => 100000], 'kmAkhir' => ['t' => 'angka', 'min' => 0, 'max' => 100000],
    'kendala' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true],
];

function hartekTeksKoordinat(?array $k): string
{
    return $k === null ? '' : sprintf('%.6f, %.6f', $k['lat'], $k['lng']);
}

/** Validasi isian header (+ kendala maks 5 baris) lalu aturan KM akhir >= awal ($kmKetat = true: KM akhir harus LEBIH BESAR dari awal, hanya Inspeksi Jaringan, K26). */
function hartekIsianHeader(array $data, array $tambah, bool $kmKetat = false): array
{
    $d = hartekValidasi($data, HARTEK_SKEMA_HEADER + $tambah);
    if (isset($d['kendala']) && substr_count($d['kendala'], "\n") + 1 > 5) throw new TiangGalat(422, 'DATA_TIDAK_VALID', [['field' => 'kendala', 'pesan' => 'Kendala maksimal 5 baris.']]);
    if (isset($d['kmAwal'], $d['kmAkhir']) && ($kmKetat ? $d['kmAkhir'] <= $d['kmAwal'] : $d['kmAkhir'] < $d['kmAwal'])) throw hartekGalat('KM_AKHIR_KURANG', 'kmAkhir');
    return $d;
}

function hartekPerangkatBuat(PDO $pdo, string $kode, string $aksi = 'HARTEK_HEADER_BUAT'): string
{
    $q = $pdo->prepare('SELECT detail FROM tiang_audit WHERE aksi = ? AND objek = ? ORDER BY id LIMIT 1');
    $q->execute([$aksi, $kode]);
    return teks($q->fetchColumn() ?: '');
}

/* ===== peta jaringan + header buat / ubah (bersama Hartek, Inspeksi Jaringan, Inspeksi Gardu) ===== */

/** { penyulang: [{nama, section: [...]}] }: penyulang urut nama, section urut kolom urutan (kosong di akhir) lalu nama. */
function insPetaJaringan(PDO $pdo): array
{
    $peta = [];
    foreach (hartekJaringanAktif($pdo) as $r) {
        $p = trim((string)$r['penyulang']);
        $s = trim((string)$r['section']);
        $u = ($r['urutan'] ?? '') === '' || !is_numeric($r['urutan'] ?? null) ? 1e9 : (float)$r['urutan'];
        if (!isset($peta[$p][$s]) || $u < $peta[$p][$s]) $peta[$p][$s] = $u;
    }
    ksort($peta, SORT_STRING);
    $hasil = [];
    foreach ($peta as $p => $sec) {
        $kunci = array_map('strval', array_keys($sec));
        usort($kunci, fn ($a, $b) => ($sec[$a] <=> $sec[$b]) ?: strcmp($a, $b));
        $hasil[] = ['nama' => (string)$p, 'section' => $kunci];
    }
    return ['penyulang' => $hasil];
}

/**
 * Konfigurasi header satu modul: tabel, awalan kode (HAR / IJR / ...), awalan kode yang menentukan tanggal baris, nama audit,
 * ketat (true = ubah header memakai aturan induk milik tim: AKTIF + hari ini + KM gabungan lama + baru, seperti Inspeksi Jaringan).
 * perTier (hanya INSJAR_HEADER, 4 Des 2026): SATU header per tim + tanggal + Tier (kolom tier; kosong = kunci tersendiri, APK lama tetap satu per hari).
 *   6 Des 2026: tiap Tier hanya SATU kali per hari per tim; Tier 1 dan Tier 2 boleh di hari yang sama, urutan bebas (aturan TIER1_BELUM_DITUTUP dan TIER_LAIN_HARI_INI dicabut).
 * kmAkhirLebihBesar: km akhir harus > km awal (K26). sesudahUbah: nama fungsi ($pdo, $header, $u, $p) yang dipanggil di dalam transaksi saat km awal / km akhir berubah (kait tutup);
 *   ia mengembalikan kolom header tambahan yang ikut ditulis.
 */
function insHeaderBuat(array $data, array $p, array $k): array
{
    $perTier = !empty($k['perTier']);
    $d = hartekIsianHeader($data, ['headerId' => ['t' => 'uuid']] + ($perTier ? ['tier' => ['t' => 'pilihan', 'pilihan' => INSJAR_TIER]] : []), !empty($k['kmAkhirLebihBesar']));
    $tier = $perTier ? ($d['tier'] ?? '') : '';
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p, $k, $perTier, $tier): array {
        $hariIni = hartekHariIni();
        $kunci = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
        $q = $pdo->prepare('SELECT * FROM ' . $k['tabel'] . ' WHERE tim_id = ?' . $kunci);
        $q->execute([$p['timId']]);
        $aktifHariIni = [];
        foreach ($q->fetchAll() as $h) {
            $s = teks($h['status']);
            if (hartekTanggal($pdo, $h, $k['tanggalAwalan']) === $hariIni && ($s === 'AKTIF' || (!empty($k['statusKosongAktif']) && $s === ''))) $aktifHariIni[] = $h;
        }
        $ada = null;
        foreach ($aktifHariIni as $h) {
            if (!$perTier || teks($h['tier'] ?? null) === $tier) { $ada = $h; break; }
        }
        if ($ada !== null) {
            if (isset($d['headerId']) && (string)$ada['header_id'] === $d['headerId']) {
                return ['headerId' => (string)$ada['header_id'], 'kodeHeader' => (string)$ada['kode_header'], 'tanggal' => $hariIni, 'duplikat' => true];
            }
            $asal = hartekPerangkatBuat($pdo, (string)$ada['kode_header'], $k['auditBuat']);
            if ($asal === '' || $asal === $p['deviceId']) throw hartekGalat('LAPORAN_UTAMA_SUDAH_DIBUAT', (string)$ada['kode_header']);
            hartekAudit($pdo, $p, $k['auditGabung'], (string)$ada['kode_header'], 'perangkat ' . $p['deviceId'] . ' ikut header pertama');
            return ['headerId' => (string)$ada['header_id'], 'kodeHeader' => (string)$ada['kode_header'], 'tanggal' => $hariIni, 'duplikat' => false, 'digabung' => true];
        }
        // 6 Des 2026 (Ketua): tiap Tier (1 dan 2) hanya SATU kali per hari per tim (header Tier yang sama = LAPORAN_UTAMA_SUDAH_DIBUAT);
        // Tier 1 dan Tier 2 boleh di hari yang sama, urutan bebas (menggantikan aturan satu Tier per hari).
        if (!empty($k['sebelumBuat'])) ($k['sebelumBuat'])($pdo, $p);   // mis. Inspeksi Gardu: tunggakan WBP laporan sebelumnya memblokir laporan baru
        if (isset($d['headerId']) && hartekCari($pdo, $k['tabel'], 'header_id', $d['headerId']) !== null) throw hartekGalat('ID_DIPAKAI', $d['headerId']);
        $ulp = hartekUlp($pdo);
        $awalan = $k['awalan'] . '-' . $ulp['kode'] . substr($hariIni, 2, 2) . substr($hariIni, 5, 2) . substr($hariIni, 8, 2);
        $kode = $awalan . hartekUrutKode($pdo, $k['tabel'], 'kode_header', $awalan);
        $id = $d['headerId'] ?? uuidV4();
        hartekSimpan($pdo, $k['tabel'], hartekAuditKolom([
            'kode_header' => $kode, 'ulp' => $ulp['nama'], 'hari' => hartekNamaHari($hariIni), 'tanggal' => $hariIni, 'tim' => $p['timNama'],
            'koordinat_awal' => hartekTeksKoordinat($d['koordinatAwal'] ?? null), 'koordinat_akhir' => hartekTeksKoordinat($d['koordinatAkhir'] ?? null),
            'km_awal' => $d['kmAwal'] ?? null, 'km_akhir' => $d['kmAkhir'] ?? null, 'kendala' => $d['kendala'] ?? '', 'wa_text' => '',
            'input_by' => $p['userId'], 'header_id' => $id, 'tim_id' => $p['timId'], 'status' => 'AKTIF', 'waktu_perangkat' => '',
        ] + ($perTier ? ['tier' => $tier] : []), $p, sekarangIsoTiang()));
        hartekAudit($pdo, $p, $k['auditBuat'], $kode, $p['deviceId']);
        return ['headerId' => $id, 'kodeHeader' => $kode, 'tanggal' => $hariIni, 'duplikat' => false];
    });
}

/** Header ditutup = km akhir terisi. */
function insHeaderDitutup(array $h): bool
{
    return ($h['km_akhir'] ?? null) !== null && $h['km_akhir'] !== '';
}

function insHeaderUbah(array $data, array $p, array $k): array
{
    $d = hartekIsianHeader($data, ['headerId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0]], !empty($k['kmAkhirLebihBesar']));
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p, $k): array {
        if (!empty($k['ketat'])) {
            $h = hartekIndukMilikTim($pdo, $k['tabel'], 'header_id', $d['headerId'], $p, 'header', $k['tanggalAwalan']);
        } else {
            $h = hartekCari($pdo, $k['tabel'], 'header_id', $d['headerId']);
            if ($h === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', $d['headerId']);
            if ((string)$h['tim_id'] !== $p['timId']) throw hartekGalat('BUKAN_MILIK_TIM', $d['headerId']);
            if (hartekTanggal($pdo, $h, $k['tanggalAwalan']) !== hartekHariIni()) throw hartekGalat('TANGGAL_DI_LUAR_BATAS', $d['headerId']);
        }
        // header ber-Tier yang sudah ditutup tidak dibuka lagi dari HP (koreksi lewat admin, Koreksi Data); header lama (tier kosong) tidak dibatasi
        $berTier = !empty($k['perTier']) && teks($h['tier'] ?? null) !== '';
        // 6 Des 2026 (Ketua): di STAGING header yang sudah ditutup tetap boleh diubah (km awal / km akhir / kendala); production tetap terkunci
        if ($berTier && (konfig()['env'] ?? '') !== 'staging' && insHeaderDitutup($h)) throw hartekGalat('LAPORAN_SUDAH_DIKIRIM', teks($h['tier']));
        $u = [];
        if (isset($d['koordinatAwal'])) $u['koordinat_awal'] = hartekTeksKoordinat($d['koordinatAwal']);
        if (isset($d['koordinatAkhir'])) $u['koordinat_akhir'] = hartekTeksKoordinat($d['koordinatAkhir']);
        if (isset($d['kmAwal'])) $u['km_awal'] = $d['kmAwal'];
        if (isset($d['kmAkhir'])) $u['km_akhir'] = $d['kmAkhir'];
        if (isset($d['kendala'])) $u['kendala'] = $d['kendala'];
        if (!$u) throw hartekGalat('FIELD_WAJIB', 'koordinatAwal');
        if (!empty($k['ketat'])) {   // KM gabungan nilai lama + baru juga dicek (mis. hanya KM akhir yang dikirim)
            $awal = $u['km_awal'] ?? ($h['km_awal'] === null || $h['km_awal'] === '' ? null : (float)$h['km_awal']);
            $akhir = $u['km_akhir'] ?? ($h['km_akhir'] === null || $h['km_akhir'] === '' ? null : (float)$h['km_akhir']);
            if ($awal !== null && $akhir !== null && (!empty($k['kmAkhirLebihBesar']) ? $akhir <= $awal : $akhir < $awal)) throw hartekGalat('KM_AKHIR_KURANG', 'kmAkhir');
            if ($berTier && isset($u['km_akhir']) && $awal === null) throw hartekGalat('KM_AWAL_BELUM_ADA', 'kmAwal');   // Tier ditutup hanya bila km awalnya ada
        }
        if (!empty($k['sesudahUbah']) && (isset($u['km_akhir']) || isset($u['km_awal']))) {   // km berubah: salin ke realisasi; km akhir baru terisi = tutup header (realisasi + koordinat dari tiang)
            if (!function_exists($k['sesudahUbah'])) throw hartekGalat('CONFIG_TIDAK_LENGKAP', $k['sesudahUbah']);
            $u += ($k['sesudahUbah'])($pdo, $h, $u, $p);
        }
        $u['timestamp_update'] = sekarangIsoTiang();
        $u['diubah_oleh'] = $p['userId'];
        hartekUbah($pdo, $k['tabel'], 'header_id', $d['headerId'], $u, (int)$d['revision']);
        hartekAudit($pdo, $p, $k['auditUbah'], (string)$h['kode_header'], implode(', ', array_keys($u)));
        return ['headerId' => $d['headerId'], 'kodeHeader' => (string)$h['kode_header'], 'revision' => (int)$d['revision'] + 1];
    });
}

function hartekUrutNum($v): float
{
    return ($v === '' || $v === null || !is_numeric($v)) ? 1e9 : (float)$v;
}

function hartekBanding(string $a, string $b): int
{
    return strcmp(mb_strtolower($a), mb_strtolower($b)) ?: strcmp($a, $b);
}

/** { SLOT: link Drive } (foto yang sudah diarsip) dan daftar slot yang masih di server Hostinger. */
function hartekFotoBaris(PDO $pdo, string $pemilik, string $id, array $r): array
{
    $link = [];
    foreach (INSPEKSI_FOTO[$pemilik]['slot'] as $slot => $awalan) {
        $l = teks($r[$awalan . '_link'] ?? null);
        if ($l !== '') $link[$slot] = $l;
    }
    $q = $pdo->prepare('SELECT slot FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ?');
    $q->execute([$pemilik, $id]);
    return ['foto' => (object)$link, 'fotoServer' => $q->fetchAll(PDO::FETCH_COLUMN)];
}

function hartekRev($v): int
{
    return (int)$v ?: 1;
}

/**
 * Nama segmen master (tiang_segmen) tempat tiang berada pada satu penyulang (tiang_sirkuit.segmen_id, dipilih admin saat verifikasi). '' bila belum ada.
 * 6 Des 2026: dipakai server untuk mengisi kolom segmen ins_tiang / ins_temuan (db_temuan_inspeksi) dan laporan WA, tidak bergantung pada kiriman HP.
 */
function insSegmenTiang(PDO $pdo, string $tiangId, string $penyulang): string
{
    static $cache = [];
    if ($tiangId === '') return '';
    $k = $tiangId . '|' . $penyulang;
    if (isset($cache[$k])) return $cache[$k];
    try {
        $q = $pdo->prepare("SELECT s.nama FROM tiang_sirkuit k JOIN tiang_segmen s ON s.segmen_id = k.segmen_id WHERE k.tiang_id = ? AND k.penyulang = ? AND k.segmen_id <> '' ORDER BY k.sirkuit_id LIMIT 1");
        $q->execute([$tiangId, $penyulang]);
        $cache[$k] = teks($q->fetchColumn() ?: null);
    } catch (Throwable $e) {
        $cache[$k] = '';
    }
    return $cache[$k];
}

/**
 * 6 Des 2026 (Ketua): foto tiang sebuah temuan = foto tiang data verifikasi (tiang_foto pemilik TIANG, slot TIANG), bukan foto baru per temuan.
 * Baris slot TIANG milik temuan dibuat menunjuk berkas yang sama (hapusBerkasFotoBilaYatim hanya menghapus berkas tanpa rujukan), sehingga arsip Drive
 * mengisi foto_tiang_file_id / foto_tiang_link db_temuan_inspeksi tanpa perubahan. Tidak menimpa foto tiang yang sudah ada di temuan; tiang tanpa foto = dilewati.
 */
function insSalinFotoTiang(PDO $pdo, string $tiangId, string $temuanId): void
{
    if ($tiangId === '' || $temuanId === '') return;
    $q = $pdo->prepare('SELECT 1 FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?');
    $q->execute(['TEMUAN', $temuanId, 'TIANG']);
    if ($q->fetchColumn()) return;
    $q = $pdo->prepare('SELECT path, sha256, bytes FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?');
    $q->execute(['TIANG', $tiangId, 'TIANG']);
    $f = $q->fetch();
    if (!$f) return;
    $pdo->prepare('INSERT INTO tiang_foto (pemilik, pemilik_id, slot, path, sha256, bytes, dibuat_pada) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute(['TEMUAN', $temuanId, 'TIANG', $f['path'], $f['sha256'], (int)$f['bytes'], sekarangIsoTiang()]);
}

function hartekPerHeader(PDO $pdo, string $tabel, string $headerId): array
{
    $q = $pdo->prepare("SELECT * FROM $tabel WHERE header_id = ? ORDER BY urut, " . INSPEKSI_KUNCI[$tabel]);
    $q->execute([$headerId]);
    return $q->fetchAll();
}

/** Petugas tim berjenis [$jenisTim] (tiket: role PETUGAS, jt, tim). */
function insWajibPetugas(array $tiket, string $jenisTim): array
{
    if (($tiket['role'] ?? '') !== 'PETUGAS' || ($tiket['jt'] ?? '') !== $jenisTim || ($tiket['tim'] ?? '') === '') throw hartekGalat('AKSES_DITOLAK', 'bukan petugas ' . $jenisTim);
    return ['userId' => (string)$tiket['u'], 'timId' => (string)$tiket['tim'], 'timNama' => (string)($tiket['tn'] ?? ''), 'deviceId' => (string)($tiket['dv'] ?? '')];
}

function hartekWajibPetugas(array $tiket): array
{
    return insWajibPetugas($tiket, 'HARTEK');
}

/* ===== foto dalam paket (dipakai Hartek dan Temuan) ===== */

/** `foto` kiriman -> [slot => hasil siapkan] (JPEG, sha256, ukuran dicek); slot hanya yang sah untuk $pemilik; masalah = 422 sekaligus. */
function hartekBacaFoto($foto, string $pemilik): array
{
    $g = new KumpulGalat();
    $hasil = bacaFotoKiriman($foto, $g, array_fill_keys(array_keys(INSPEKSI_FOTO[$pemilik]['slot']), true));
    lemparBilaAda($g);
    return $hasil;
}

/** Tulis berkas foto + catat tiang_foto (menggantikan yang lama pada slot sama). Berkas BARU dicatat di [$dibuat] supaya bisa dihapus bila transaksi gagal. */
function hartekSimpanFoto(PDO $pdo, string $pemilik, string $id, string $folder, array $foto, array &$dibuat): array
{
    $konfirmasi = [];
    $folder = preg_replace('/[^0-9A-Za-z_-]/', '_', $folder);
    if (trim($folder, '_') === '') $folder = 'LAINNYA';
    $sekarang = sekarangIsoTiang();
    foreach ($foto as $slot => $f) {
        $rel = $folder . '/' . $id . '_' . $slot . '_' . substr($f['sha256'], 0, 8) . '.jpg';
        tulisBerkasFoto($rel, $f, $dibuat);
        $pdo->prepare('DELETE FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?')->execute([$pemilik, $id, $slot]);
        $pdo->prepare('INSERT INTO tiang_foto (pemilik, pemilik_id, slot, path, sha256, bytes, dibuat_pada) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$pemilik, $id, $slot, $rel, $f['sha256'], strlen($f['simpan']), $sekarang]);
        $konfirmasi[$slot] = ['sha256' => $f['sha256'], 'bytes' => strlen($f['simpan'])];
    }
    return $konfirmasi;
}

/** Jalankan [$fn] dalam transaksi; berkas foto baru dihapus bila gagal (tidak ada berkas yatim). */
function hartekDenganFoto(PDO $pdo, callable $fn): array
{
    $dibuat = [];
    try {
        return denganTransaksi($pdo, function () use ($fn, &$dibuat) { return $fn($dibuat); });
    } catch (Throwable $e) {
        foreach ($dibuat as $berkas) { @unlink($berkas); @unlink(pathThumbFoto($berkas)); }
        throw $e;
    }
}

/* ===== bersama Inspeksi Jaringan / Gardu / Temuan ===== */

const INSJAR_HEADER = ['tabel' => 'ins_jar_header', 'awalan' => 'IJR', 'tanggalAwalan' => ['IJR-', 'PEG-', 'IGD-'], 'auditBuat' => 'INSJAR_HEADER_BUAT',
    'auditGabung' => 'INSJAR_HEADER_GABUNG', 'auditUbah' => 'INSJAR_HEADER_UBAH', 'ketat' => true,
    // 4 Des 2026 (K18-K26): satu header per Tier, km akhir > km awal, km akhir menutup header (kait di inspeksi_tiang.php)
    'perTier' => true, 'kmAkhirLebihBesar' => true, 'sesudahUbah' => 'tiangInsTutupHeader'];
const INSJAR_TIER = ['Tier 1', 'Tier 2'];
const INSPEKSI_OBJEK = ['Jaringan', 'Gardu'];
const INSJAR_STATUS_TEMUAN = 'Penugasan Tim';
/** Isian temuan bersama petugas (tanpa section: section = section penyulang utama). */
const INSJAR_SKEMA_TEMUAN = [
    'objekInspeksi' => ['t' => 'pilihan', 'pilihan' => INSPEKSI_OBJEK], 'tierInspeksi' => ['t' => 'pilihan', 'pilihan' => INSJAR_TIER],
    'jenisTemuanId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60], 'nomorTiang' => ['t' => 'teks', 'maks' => 30], 'segmen' => ['t' => 'teks', 'maks' => 60],
    'deskripsi' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true], 'koordinat' => ['t' => 'koordinat'],
];

/** Kriteria objek / tier di master jenis temuan: kosong = semua, pemisah koma / titik koma / | / &. */
function insKriteriaMaster($raw, array $semua): array
{
    $r = trim((string)($raw ?? ''));
    if ($r === '') return $semua;
    return array_values(array_filter(array_map('trim', preg_split('/[;,|&]+/', $r)), fn ($x) => $x !== ''));
}

/** Jenis temuan aktif (db_Jenis_Temuan) untuk objek (kosong = semua) dan tier (kosong = semua), urut urutan lalu nama. */
function insJenisTemuanAktif(PDO $pdo, string $objek, string $tier): array
{
    $obj = strtolower(trim($objek));
    $tr = trim($tier);
    $rows = array_values(array_filter(hartekMasterSemua($pdo, 'db_Jenis_Temuan'), function ($r) use ($obj, $tr) {
        $objs = array_map('strtolower', insKriteriaMaster($r['objek_inspeksi'] ?? null, INSPEKSI_OBJEK));
        $tiers = insKriteriaMaster($r['tier_inspeksi'] ?? null, INSJAR_TIER);
        return teks($r['jenis_temuan_id'] ?? null) !== '' && hartekAktif($r['aktif'] ?? null) && teks($r['jenis_temuan'] ?? null) !== ''
            && ($obj === '' || in_array($obj, $objs, true)) && ($tr === '' || in_array($tr, $tiers, true));
    }));
    usort($rows, fn ($a, $b) => (hartekUrutNum($a['urutan'] ?? null) <=> hartekUrutNum($b['urutan'] ?? null)) ?: hartekBanding(trim((string)$a['jenis_temuan']), trim((string)$b['jenis_temuan'])));
    return array_map(fn ($r) => [
        'jenisTemuanId' => (string)$r['jenis_temuan_id'], 'nama' => trim((string)$r['jenis_temuan']),
        'objekInspeksi' => insKriteriaMaster($r['objek_inspeksi'] ?? null, INSPEKSI_OBJEK), 'tierInspeksi' => insKriteriaMaster($r['tier_inspeksi'] ?? null, INSJAR_TIER),
        'uiwKode' => teks($r['uiw_kode'] ?? null), 'uiwKategori' => teks($r['uiw_kategori'] ?? null), 'uiwTemuan' => teks($r['uiw_temuan'] ?? null),
        'satuan' => teks($r['satuan'] ?? null),   // 26 Nov 2026: kolom satuan master jenis temuan
    ], $rows);
}

/** Penyulang + section dari db_Jaringan aktif (cocok persis, nama dari master). Section kosong = hanya penyulang. */
function insLokasiJaringan(PDO $pdo, string $penyulang, string $section, bool $wajibSection): array
{
    $pen = trim($penyulang);
    $sec = trim($section);
    if ($pen === '') throw hartekGalat('FIELD_WAJIB', 'penyulang');
    $masterP = array_values(array_filter(hartekJaringanAktif($pdo), fn ($r) => trim((string)$r['penyulang']) === $pen));
    if (!$masterP) throw hartekGalat('PENYULANG_TIDAK_VALID', $pen);
    if ($sec === '') {
        if ($wajibSection) throw hartekGalat('FIELD_WAJIB', 'section');
        return ['penyulang' => trim((string)$masterP[0]['penyulang']), 'section' => '', 'sectionId' => ''];
    }
    foreach ($masterP as $r) {
        if (trim((string)$r['section']) === $sec) return ['penyulang' => trim((string)$r['penyulang']), 'section' => trim((string)$r['section']), 'sectionId' => teks($r['section_id'] ?? null)];
    }
    throw hartekGalat('SECTION_TIDAK_VALID', $sec);
}

/** { SLOT: link Drive } temuan (TEMUAN, TIANG) dan slot yang masih di server Hostinger. */
function insTemuanKeHp(PDO $pdo, array $t): array
{
    $foto = hartekFotoBaris($pdo, 'TEMUAN', (string)$t['temuan_id'], $t);
    return [
        'temuanId' => (string)$t['temuan_id'], 'kodeTemuan' => teks($t['kode_temuan']), 'kodeRealisasi' => teks($t['kode_realisasi']),
        'tanggal' => hartekTanggal($pdo, $t, INSJAR_HEADER['tanggalAwalan']), 'objekInspeksi' => teks($t['objek_inspeksi']), 'tierInspeksi' => teks($t['tier_inspeksi']),
        'penyulang' => teks($t['penyulang']), 'tier' => teks($t['tier']), 'section' => teks($t['section']), 'segmen' => teks($t['segmen']), 'nomorTiang' => teks($t['nomor_tiang']),
        'jenisTemuan' => teks($t['jenis_temuan']), 'jenisTemuanId' => teks($t['jenis_temuan_id']), 'deskripsi' => teks($t['deskripsi']), 'koordinat' => teks($t['koordinat']),
        'status' => teks($t['status']), 'sumber' => teks($t['sumber']), 'tim' => teks($t['tim']), 'realisasiId' => teks($t['realisasi_id']), 'noGardu' => teks($t['no_gardu']),
        'garduId' => teks($t['gardu_id']), 'temuanAsalId' => teks($t['temuan_asal_id']), 'belumDiperbaiki' => teks($t['belum_diperbaiki']),
        'c4aId' => teks($t['c4a_id']), 'uniqueid' => teks($t['uniqueid']), 'ketTindakLanjut' => teks($t['keterangan_tindak_lanjut']), 'dibuatOleh' => teks($t['dibuat_oleh']),
        'wo' => ['status' => teks($t['status_wo']), 'timId' => teks($t['tim_tindak_lanjut_id']), 'tim' => teks($t['tim_tindak_lanjut']), 'jenisTim' => teks($t['jenis_tim_tindak_lanjut']),
            'catatanAdmin' => teks($t['catatan_admin']), 'diteruskanOleh' => teks($t['diteruskan_oleh']), 'waktuDiteruskan' => teks($t['waktu_diteruskan']),
            'dimulaiOleh' => teks($t['dimulai_oleh']), 'waktuMulai' => teks($t['waktu_mulai']), 'tindakLanjut' => teks($t['tindak_lanjut']), 'jumlahPekerjaan' => (float)($t['jumlah_pekerjaan'] ?? 0),
            'diselesaikanOleh' => teks($t['diselesaikan_oleh']), 'waktuSelesai' => teks($t['waktu_selesai'])],
        'revision' => hartekRev($t['revision']),
    ] + $foto;
}

function insJenisTemuan(PDO $pdo, string $jenisTemuanId, string $objek, string $tier): array
{
    foreach (insJenisTemuanAktif($pdo, $objek, $tier) as $j) if ($j['jenisTemuanId'] === $jenisTemuanId) return $j;
    throw hartekGalat('JENIS_TEMUAN_TIDAK_VALID', $jenisTemuanId);
}

/** Temuan tidak boleh diubah bila WO sudah diteruskan (TERKIRIM) atau dimulai / selesai (DIKERJAKAN, SELESAI). */
function insCekTemuanBolehDiubah(array $t): void
{
    $s = teks($t['status_wo'] ?? null);
    if ($s === 'DIKERJAKAN' || $s === 'SELESAI') throw hartekGalat('WO_SUDAH_DIMULAI', teks($t['kode_temuan']));
    if ($s === 'TERKIRIM') throw hartekGalat('WO_SUDAH_DITERUSKAN', teks($t['kode_temuan']));
}

function insNomorTiang(?string $v): string
{
    return $v !== null && $v !== '' ? strtoupper($v) : '';
}

function insKoordinatGardu(array $g): string
{
    $lat = $g['Lat'] ?? null;
    $lng = $g['Long'] ?? null;
    if ($lat === null || $lat === '' || $lng === null || $lng === '' || !is_numeric($lat) || !is_numeric($lng) || ((float)$lat === 0.0 && (float)$lng === 0.0)) return '';
    return sprintf('%.6f, %.6f', (float)$lat, (float)$lng);
}

/** Gardu AKTIF (db_Gardu) untuk temuan objek Gardu, urut nomor gardu. */
function insDaftarGarduAktif(PDO $pdo): array
{
    $hasil = [];
    foreach (hartekMasterSemua($pdo, 'db_Gardu') as $g) {
        if (teks($g['gardu_id'] ?? null) === '' || strtoupper(teks($g['Status Gardu'] ?? null)) !== 'AKTIF' || teks($g['No Gardu'] ?? null) === '') continue;
        $kva = $g['Kapasitas (kVA)'] ?? null;
        $hasil[] = ['garduId' => (string)$g['gardu_id'], 'noGardu' => teks($g['No Gardu']), 'penyulang' => teks($g['Penyulang'] ?? null), 'section' => teks($g['Section'] ?? null),
            'alamat' => teks($g['Alamat'] ?? null), 'kapasitasKva' => ($kva === null || $kva === '' || !is_numeric($kva)) ? null : $kva + 0, 'merk' => teks($g['Merk'] ?? null),
            'nomorSeri' => teks($g['Nomor Seri'] ?? null), 'tahun' => teks($g['Tahun'] ?? null), 'merkPhb' => teks($g['Merk PHB-TR'] ?? null), 'seriPhb' => teks($g['Nomor Seri PHB-TR'] ?? null),
            'tahunPhb' => teks($g['Tahun PHB-TR'] ?? null), 'koordinat' => insKoordinatGardu($g)];
    }
    usort($hasil, fn ($a, $b) => hartekBanding($a['noGardu'], $b['noGardu']));
    return $hasil;
}

function insGarduAktifById(PDO $pdo, string $garduId): array
{
    $cocok = array_values(array_filter(hartekMasterSemua($pdo, 'db_Gardu'), fn ($g) => (string)($g['gardu_id'] ?? '') === $garduId));
    if (!$cocok) throw hartekGalat('GARDU_TIDAK_DIKENAL', $garduId);
    if (count($cocok) > 1) throw hartekGalat('DATA_GANDA', $garduId);
    if (strtoupper(teks($cocok[0]['Status Gardu'] ?? null)) !== 'AKTIF') throw hartekGalat('GARDU_TIDAK_AKTIF', teks($cocok[0]['No Gardu'] ?? null));
    return $cocok[0];
}

/** Lokasi temuan admin objek Gardu = penyulang + section gardu; section di luar master tetap ditulis apa adanya (tanpa section_id). */
function insLokasiGarduTemuanAdmin(PDO $pdo, array $g): array
{
    $pen = teks($g['Penyulang'] ?? null);
    $sec = teks($g['Section'] ?? null);
    try {
        return insLokasiJaringan($pdo, $pen, $sec, false);
    } catch (TiangGalat $e) {
        if ($e->kode === 'SECTION_TIDAK_VALID') return ['penyulang' => insLokasiJaringan($pdo, $pen, '', false)['penyulang'], 'section' => $sec, 'sectionId' => ''];
        throw $e;
    }
}

/**
 * {temuanId, slot TEMUAN|TIANG, ukuran KECIL|PENUH}: foto baru dari berkas server (KECIL = thumbnail); foto lama yang hanya di Drive dijawab
 * { sumber: 'drive', fileId, link } supaya klien memakai jalur Apps Script lama; tidak ada = 404 FOTO_TIDAK_ADA.
 */
function insFotoTemuan(array $data, callable $boleh): array
{
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'slot' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => array_keys(INSPEKSI_FOTO['TEMUAN']['slot'])],
        'ukuran' => ['t' => 'pilihan', 'pilihan' => ['KECIL', 'PENUH']]]);
    $pdo = db();
    $t = hartekCari($pdo, 'ins_temuan', 'temuan_id', $d['temuanId']);
    if ($t === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'temuan');
    if (!$boleh($t)) throw hartekGalat('BUKAN_MILIK_TIM', 'temuan');
    try {
        return ['temuanId' => $d['temuanId']] + jawabFotoBerkas($pdo, 'TEMUAN', $d['temuanId'], $d['slot'], $d['ukuran'] ?? 'KECIL');
    } catch (TiangGalat $e) {
        $awalan = INSPEKSI_FOTO['TEMUAN']['slot'][$d['slot']];
        $fileId = teks($t[$awalan . '_file_id'] ?? null);
        if ($e->kode === 'FOTO_TIDAK_ADA' && $fileId !== '') return ['temuanId' => $d['temuanId'], 'slot' => $d['slot'], 'sumber' => 'drive', 'fileId' => $fileId, 'link' => teks($t[$awalan . '_link'] ?? null)];
        throw $e;
    }
}

/** Admin / SUPER saja (izinkanAksi sudah menyaring peran; dicek lagi di sini untuk aksi yang dipanggil langsung). */
function insWajibAdmin(array $tiket): array
{
    if (!in_array($tiket['role'] ?? '', ['ADMIN', 'SUPER'], true)) throw hartekGalat('AKSES_DITOLAK', 'input temuan inspeksi khusus admin');
    return ['userId' => (string)$tiket['u'], 'timId' => (string)($tiket['tim'] ?? ''), 'timNama' => (string)($tiket['nm'] ?? ''), 'deviceId' => (string)($tiket['dv'] ?? ''), 'role' => (string)$tiket['role']];
}
