<?php
/**
 * Penomoran tiang berformat baru (docs/superpowers/specs/2026-11-23-verifikasi-tiang-alur-design.md): awalan 3 huruf + 4 angka, lalu
 * .C#### (cabang) dan .B#### (tiang), akhiran huruf = tiang sisip / berdekatan. Pola sama dengan uraiNamaTiang_ (1104_Tiang_Itb.js).
 * Dimuat oleh tiang_lib.php. Nomor hanya USULAN: admin yang menetapkan saat verifikasi.
 */

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const TIANG_JARAK_DEKAT_M = 5;

/** PLS0001.C0215.B0071A -> ['awalan' => 'PLS0001', 'segmen' => ['C0215', 'B0071'], 'sisip' => 'A']; tidak berpola = null. */
function pecahNomorTiang(string $nomor): ?array
{
    if (!preg_match('/^([A-Z]{3}\d{4})((?:\.[A-Z]\d{4})*)([A-Z]{1,2})?$/', strtoupper(trim($nomor)), $m)) return null;
    return ['awalan' => $m[1], 'segmen' => $m[2] === '' ? [] : explode('.', substr($m[2], 1)), 'sisip' => $m[3] ?? ''];
}

/** Nomor tanpa akhiran sisip (PLS0001.C0215.B0071). */
function dasarNomorTiang(array $p): string
{
    return implode('.', array_merge([$p['awalan']], $p['segmen']));
}

/** Huruf sisip pertama yang belum terpakai: A..Z, lalu AA, AB, ... */
function hurufSisipBerikut(array $terpakai): string
{
    $pakai = array_flip(array_map('strtoupper', $terpakai));
    for ($n = 1;; $n++) {
        $h = '';
        for ($i = $n; $i > 0; $i = intdiv($i - 1, 26)) $h = chr(65 + ($i - 1) % 26) . $h;
        if (!isset($pakai[$h])) return $h;
    }
}

/** Nomor berpola milik sebuah baris tiang: nomor_tiang bila sudah ada, kalau tidak nama ITB. */
function polaNomorBaris(array $r): ?array
{
    foreach (['nomor_tiang', 'nama'] as $k) {
        $p = pecahNomorTiang((string)($r[$k] ?? ''));
        if ($p !== null) return $p;
    }
    return null;
}

/** Kode cabang C#### berikutnya yang belum terpakai pada jalur berawalan $awalan. */
function kodeCabangBerikut(PDO $pdo, string $awalan): string
{
    $q = $pdo->prepare('SELECT nomor_tiang, nama FROM tiang_tiang WHERE nomor_tiang LIKE ? OR nama LIKE ?');
    $q->execute([$awalan . '.%', $awalan . '.%']);
    $maks = 0;
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        foreach (['nomor_tiang', 'nama'] as $k) {
            $p = pecahNomorTiang((string)($r[$k] ?? ''));
            if ($p === null || $p['awalan'] !== strtoupper($awalan)) continue;
            foreach ($p['segmen'] as $s) if ($s[0] === 'C') $maks = max($maks, (int)substr($s, 1));
        }
    }
    return 'C' . str_pad((string)($maks + 1), 4, '0', STR_PAD_LEFT);
}

/** Huruf sisip yang sudah dipakai tiang lain (selain $selfId) pada dasar nomor yang sama. */
function sisipTerpakai(PDO $pdo, array $dasar, string $selfId): array
{
    $d = dasarNomorTiang($dasar);
    $q = $pdo->prepare('SELECT nomor_tiang, nama FROM tiang_tiang WHERE tiang_id <> ? AND (nomor_tiang LIKE ? OR nama LIKE ?)');
    $q->execute([$selfId, $d . '%', $d . '%']);
    $hasil = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        foreach (['nomor_tiang', 'nama'] as $k) {
            $p = pecahNomorTiang((string)($r[$k] ?? ''));
            if ($p !== null && $p['sisip'] !== '' && dasarNomorTiang($p) === $d) $hasil[] = $p['sisip'];
        }
    }
    return $hasil;
}

/** Tiang aktif terdekat (selain diri sendiri) dalam kotak ~11 m: [baris, jarakM] atau null. Koordinat lapangan, kalau kosong terdaftar. */
function tiangTerdekat(PDO $pdo, float $lat, float $lng, string $selfId): ?array
{
    $d = 0.0001;
    $q = $pdo->prepare('SELECT tiang_id, nama, nomor_tiang, lat, lng, lat_gis, lng_gis, lat_taksir, lng_taksir, lat_aset, lng_aset FROM tiang_tiang'
        . ' WHERE aktif = 1 AND tiang_id <> ? AND ((lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?) OR ((lat IS NULL OR lat = \'\')'
        . ' AND lat_aset BETWEEN ? AND ? AND lng_aset BETWEEN ? AND ?))');
    $q->execute([$selfId, $lat - $d, $lat + $d, $lng - $d, $lng + $d, $lat - $d, $lat + $d, $lng - $d, $lng + $d]);
    $terbaik = null;
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $la = angka($r['lat']); $ln = angka($r['lng']);
        $k = ($la !== null && $ln !== null) ? [(float)$la, (float)$ln] : koordinatTerdaftar($r);
        if ($k === null) continue;
        $j = jarakMeter($lat, $lng, $k[0], $k[1]);
        if ($terbaik === null || $j < $terbaik[1]) $terbaik = [$r, $j];
    }
    return $terbaik;
}

/**
 * Usulan nomor untuk $tiang (tiang_id, nama, lat, lng, kategori_tiang, ref_sebelum_id, ref_sesudah_id). Urutan dasar:
 * (1) tiang ITB biasa (tanpa kategori) yang namanya sudah berpola = namanya sendiri; (2) tiang lain < 5 m = nomornya + huruf sisip;
 * (3) tiang referensi sebelum (lalu sesudah) + huruf sisip. Tanpa dasar = nomor null + alasan di peringatan, bukan galat.
 * @return array{nomor: ?string, sisip: bool, terdekatId: ?string, jarakM: ?float, peringatan: string}
 */
function usulNomorTiang(PDO $pdo, array $tiang): array
{
    $hasil = ['nomor' => null, 'sisip' => false, 'terdekatId' => null, 'jarakM' => null, 'peringatan' => ''];
    $self = (string)($tiang['tiang_id'] ?? '');
    $kategori = trim((string)($tiang['kategori_tiang'] ?? ''));
    $sendiri = $kategori === '' ? pecahNomorTiang((string)($tiang['nama'] ?? '')) : null;
    $la = angka($tiang['lat'] ?? null); $ln = angka($tiang['lng'] ?? null);
    $dasar = null;
    if ($sendiri !== null) {
        $hasil['nomor'] = dasarNomorTiang($sendiri) . $sendiri['sisip'];
        $dasar = $sendiri;
    } else {
        if ($la !== null && $ln !== null) {
            $dekat = tiangTerdekat($pdo, (float)$la, (float)$ln, $self);
            if ($dekat !== null) {
                $hasil['terdekatId'] = (string)$dekat[0]['tiang_id'];
                $hasil['jarakM'] = round($dekat[1], 2);
                if ($dekat[1] < TIANG_JARAK_DEKAT_M) $dasar = polaNomorBaris($dekat[0]);
            }
        }
        if ($dasar === null) {
            foreach (['ref_sebelum_id', 'ref_sesudah_id'] as $k) {
                $id = trim((string)($tiang[$k] ?? ''));
                if ($id === '') continue;
                $q = $pdo->prepare('SELECT nomor_tiang, nama FROM tiang_tiang WHERE tiang_id = ?');
                $q->execute([$id]);
                $r = $q->fetch(PDO::FETCH_ASSOC);
                if ($r && ($dasar = polaNomorBaris($r)) !== null) break;
            }
        }
        if ($dasar === null) {
            $hasil['peringatan'] = ($la === null || $ln === null) && trim((string)($tiang['ref_sebelum_id'] ?? '')) === ''
                ? 'koordinat tiang belum ada dan tidak ada tiang referensi, nomor diisi manual'
                : 'tidak ada tiang berdekatan atau referensi yang bernomor, nomor diisi manual';
            return $hasil;
        }
        $huruf = hurufSisipBerikut(sisipTerpakai($pdo, $dasar, $self));
        $hasil['nomor'] = dasarNomorTiang($dasar) . $huruf;
        $hasil['sisip'] = true;
    }
    $q = $pdo->prepare('SELECT 1 FROM tiang_awalan WHERE awalan = ? AND aktif = 1');
    $q->execute([$dasar['awalan']]);
    if (!$q->fetchColumn()) $hasil['peringatan'] = 'awalan ' . $dasar['awalan'] . ' belum dipetakan ke penyulang';
    return $hasil;
}

/** Pola gabungan nomor tiang baru (spec 2026-12-09-penamaan-tiang-baru §1): utama TOKEN.NNNN, cabang TOKEN.NNNN-A.NNNN, + sisip. Sama dengan tests/fixtures/nomorTiangBaru.json. */
const POLA_NOMOR_BARU = '/^[A-Z][A-Z0-9]{2,11}\.\d{4}(?:-[A-D]\.\d{4})?(?:[A-Z]{1,2})?$/';

/** Token penyulang = nama huruf besar, hanya A-Z dan 0-9 (PUDING BESAR -> PUDINGBESAR). Panjang 3-12 diperiksa bentukNomorTiang. */
function tokenPenyulang(string $nama): string
{
    return preg_replace('/[^A-Z0-9]/', '', strtoupper(trim($nama)));
}

/**
 * Membentuk nomor baru: utama TOKEN.NNNN (induk dan arah kosong) atau cabang TOKEN.INDUK-ARAH.NNNN.
 * Di luar aturan = InvalidArgumentException; nomor di atas 9999 ditolak, tidak dipotong.
 */
function bentukNomorTiang(string $token, int $nomor, string $induk = '', string $arah = '', string $sisip = ''): string
{
    if (!preg_match('/^[A-Z][A-Z0-9]{2,11}$/', $token)) throw new InvalidArgumentException('TOKEN_PENYULANG_TIDAK_VALID');
    if ($nomor < 1) throw new InvalidArgumentException('NOMOR_TIANG_TIDAK_VALID');
    if ($nomor > 9999) throw new InvalidArgumentException('NOMOR_TIANG_PENUH');
    if ($sisip !== '' && !preg_match('/^[A-Z]{1,2}$/', $sisip)) throw new InvalidArgumentException('SISIP_TIDAK_VALID');
    if ($arah === '') {
        if ($induk !== '') throw new InvalidArgumentException('ARAH_WAJIB_UNTUK_CABANG');
        return sprintf('%s.%04d%s', $token, $nomor, $sisip);
    }
    if (!preg_match('/^\d{4}$/', $induk)) throw new InvalidArgumentException('INDUK_TIDAK_VALID');
    if (!preg_match('/^[A-D]$/', $arah)) throw new InvalidArgumentException('ARAH_TIDAK_VALID');
    return sprintf('%s.%s-%s.%04d%s', $token, $induk, $arah, $nomor, $sisip);
}

/**
 * TOKEN.NNNN -> utama; TOKEN.NNNN-A.NNNN -> cabang (induk = NNNN pertama). Sisip di akhiran. Bukan pola baru = null.
 * @return array{token: string, induk: string, arah: string, nomor: string, sisip: string, utama: bool}|null
 */
function pecahNomorTiangBaru(string $nomor): ?array
{
    if (!preg_match('/^([A-Z][A-Z0-9]{2,11})\.(\d{4})(?:-([A-D])\.(\d{4}))?([A-Z]{1,2})?$/', trim($nomor), $m)) return null;
    $sisip = $m[5] ?? '';
    if (!isset($m[3]) || $m[3] === '') return ['token' => $m[1], 'induk' => '', 'arah' => '', 'nomor' => $m[2], 'sisip' => $sisip, 'utama' => true];
    return ['token' => $m[1], 'induk' => $m[2], 'arah' => $m[3], 'nomor' => $m[4], 'sisip' => $sisip, 'utama' => false];
}

/** Kunci keunikan (tanpa sisip, dipakai indeks unik nomor_kunci): TOKEN|NNNN atau TOKEN|INDUK|ARAH|NNNN; null bila bukan pola baru. */
function kunciNomorTiang(string $nomor): ?string
{
    $p = pecahNomorTiangBaru($nomor);
    if ($p === null) return null;
    // 9 Des 2026: sisip IKUT di kunci unik. Tanpa itu BIKANG.0071A bentrok dengan BIKANG.0071
    // (indeks unik menolak tiang sisip, padahal sisip memang tiang berbeda di posisi berdekatan).
    $kunci = $p['utama'] ? $p['token'] . '|' . $p['nomor'] : $p['token'] . '|' . $p['induk'] . '|' . $p['arah'] . '|' . $p['nomor'];
    return $p['sisip'] === '' ? $kunci : $kunci . '|' . $p['sisip'];
}

/**
 * 8 Des 2026: apakah kunci nomor [kunci] sudah dipakai baris MANA PUN (termasuk nonaktif) — indeks unik nomor_kunci tidak
 * memandang kolom `aktif`, jadi nomor milik tiang nonaktif tetap tidak boleh dipakai ulang.
 */
function nomorKunciTerpakai(PDO $pdo, ?string $kunci): bool
{
    if ($kunci === null || $kunci === '') return false;
    $q = $pdo->prepare('SELECT 1 FROM tiang_tiang WHERE nomor_kunci = ? LIMIT 1');
    $q->execute([$kunci]);
    return (bool)$q->fetchColumn();
}

/** Nomor berikutnya pada grup yang sama (TOKEN.NNNN -> TOKEN.(NNNN+1)); induk/arah dipertahankan, akhiran sisip dilepas. */
function nomorBerikutTiang(string $nomor): string
{
    $p = pecahNomorTiangBaru($nomor);
    if ($p === null) throw new TiangGalat(422, 'NOMOR_TIANG_TIDAK_VALID');
    $n = (int)$p['nomor'] + 1;
    if ($n > 9999) throw new TiangGalat(422, 'NOMOR_TIANG_PENUH');
    return bentukNomorTiang($p['token'], $n, $p['induk'], $p['arah']);
}

/**
 * Usul nomor baru untuk titik calon. Tidak menyentuh database: pemanggil menyiapkan kedua daftar.
 * Grup = token + induk + arah (induk '' dan arah '' = jalur utama).
 * (1) nomor terbesar pada grup + 1 (1 bila belum ada);
 * (2) bila $nomorDekat memuat nomor berpola pada grup yang sama: nomor itu + huruf sisip berikut.
 * Nomor di atas 9999 = galat NOMOR_TIANG_PENUH, tidak dipotong.
 * @param string[] $nomorSekitar nomor yang sudah ada pada grup yang sama
 * @param string[] $nomorDekat  nomor tiang berjarak < TIANG_JARAK_DEKAT_M (5 m) dari titik calon
 * @throws TiangGalat(422, 'NOMOR_TIANG_PENUH') bila nomor pada grup itu sudah 9999
 */
function usulNomorBaru(array $nomorSekitar, array $nomorDekat, string $token, string $induk = '', string $arah = ''): string
{
    $seGrup = static function (string $nomor) use ($token, $induk, $arah): ?array {
        $p = pecahNomorTiangBaru($nomor);
        return $p !== null && $p['token'] === $token && $p['induk'] === $induk && $p['arah'] === $arah ? $p : null;
    };
    $pola = [];
    foreach ($nomorSekitar as $n) if (($p = $seGrup($n)) !== null) $pola[] = $p;
    $dekat = null;
    foreach ($nomorDekat as $n) if (($p = $seGrup($n)) !== null) { $dekat = $p; break; }

    if ($dekat !== null) {
        $sisip = [];
        foreach (array_merge($pola, [$dekat]) as $p) {
            if ($p['nomor'] === $dekat['nomor'] && $p['sisip'] !== '') $sisip[] = $p['sisip'];
        }
        return bentukNomorTiang($token, (int)$dekat['nomor'], $induk, $arah, hurufSisipBerikut($sisip));
    }

    $maks = 0;
    foreach ($pola as $p) $maks = max($maks, (int)$p['nomor']);
    if ($maks + 1 > 9999) throw new TiangGalat(422, 'NOMOR_TIANG_PENUH');
    return bentukNomorTiang($token, $maks + 1, $induk, $arah);
}

/**
 * Arah mata angin jalur tiang (spec 2026-12-09 §4.1): bearing dari tiang induk ke tiang, 0 = utara, searah jarum jam.
 * A = utara (315-45), B = timur (45-135), C = selatan (135-225), D = barat (225-315).
 * Koordinat [lat, lng] atau null: salah satu null -> A (pemanggil mencatat tanpa koordinat).
 */
function arahNomorTiang(?array $induk, ?array $tiang): string
{
    if ($induk === null || $tiang === null) return 'A';
    $lat1 = deg2rad($induk[0]); $lat2 = deg2rad($tiang[0]);
    $dLon = deg2rad($tiang[1] - $induk[1]);
    $y = sin($dLon) * cos($lat2);
    $x = cos($lat1) * sin($lat2) - sin($lat1) * cos($lat2) * cos($dLon);
    $theta = fmod(rad2deg(atan2($y, $x)) + 360, 360);
    $n = fmod($theta + 45, 360);
    return ['A', 'B', 'C', 'D'][(int)floor($n / 90)];
}
