<?php
/**
 * Rekap Laporan Petugas dari MySQL (10 Des 2026, Ketua: "sebagian data seharusnya lebih cepat muncul karena memakai PHP").
 * Bagian ini = Hartek + Inspeksi (Gardu / Jaringan) dan Rekap Temuan; ROW tetap dari Apps Script (sumbernya Sheet).
 * Bentuk jawaban sama dengan getRekapLaporanPetugas / getRekapTemuanPetugas di 0807_Rekap_Petugas.js; web memanggil keduanya paralel
 * lewat inspeksi.php dan menampilkan tiap bagian begitu jawabannya tiba. Hanya membaca, dibatasi rentang maks 31 hari.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/inspeksi_umum.php';

const REKAP_MAKS_HARI = 31;
const REKAP_STATUS_WO = ['' => 'Belum diteruskan', 'TERKIRIM' => 'WO terkirim', 'DIKERJAKAN' => 'Dikerjakan', 'SELESAI' => 'Selesai'];

function rekapWajib(array $tiket): void
{
    if (!in_array($tiket['role'] ?? '', ['ADMIN', 'ADMIN_ES', 'SUPER'], true)) throw hartekGalat('AKSES_DITOLAK', 'rekap petugas');
}

function rkTeks($v): string
{
    return $v === null ? '' : trim((string)$v);
}

/** Tanggal baris -> yyyy-mm-dd ('' bila kosong / tak terbaca). */
function rkTgl($v): string
{
    $s = rkTeks($v);
    if (preg_match('/^(\d{4}-\d{2}-\d{2})/', $s, $m)) return $m[1];
    if ($s === '') return '';
    try { return (new DateTimeImmutable($s))->setTimezone(new DateTimeZone('Asia/Jakarta'))->format('Y-m-d'); } catch (Throwable $e) { return ''; }
}

function rkAngka($v): ?float
{
    if ($v === null || $v === '') return null;
    return is_numeric($v) ? (float)$v : null;
}

/** Jam hh:mm dari waktu ISO / teks (kosong = ''). */
function rkJam($v): string
{
    return preg_match('/(\d{2}:\d{2})/', rkTeks($v), $m) ? $m[1] : '';
}

/** Rentang tervalidasi { dari, sampai }; maks 31 hari. */
function rekapRentang(array $data): array
{
    $d = hartekValidasi(array_intersect_key($data, ['dari' => 1, 'sampai' => 1]), ['dari' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'sampai' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/']]);
    $dari = $d['dari'] ?? hartekHariIni();
    $sampai = $d['sampai'] ?? $dari;
    if ($dari > $sampai) [$dari, $sampai] = [$sampai, $dari];
    $selisih = (int)round((strtotime($sampai . ' 00:00:00 UTC') - strtotime($dari . ' 00:00:00 UTC')) / 86400) + 1;
    if ($selisih < 1 || $selisih > REKAP_MAKS_HARI) throw hartekGalat('RENTANG_TERLALU_PANJANG', (string)$selisih);
    return ['dari' => $dari, 'sampai' => $sampai];
}

/** Baris tabel ins_* pada rentang (kolom tanggal, 10 huruf pertama). */
function rekapBaca(PDO $pdo, string $tabel, array $r): array
{
    $q = $pdo->prepare("SELECT * FROM $tabel WHERE SUBSTR(tanggal, 1, 10) BETWEEN ? AND ? ORDER BY urut");
    $q->execute([$r['dari'], $r['sampai']]);
    return $q->fetchAll();
}

function rekapNamaTim(array $r): string
{
    return rkTeks($r['tim'] ?? null) !== '' ? rkTeks($r['tim']) : rkTeks($r['tim_id'] ?? null);
}

/**
 * getRekapLaporanInspeksi { dari, sampai, penyulang? } -> { rentang, hartek: {tim, rincian}, inspeksi: { gardu: {tim, rincian}, jaringan: {tim, rincian} } }
 */
function aksiGetRekapLaporanInspeksi(array $data, array $tiket): array
{
    rekapWajib($tiket);
    $r = rekapRentang($data);
    $peny = strtoupper(mb_substr(rkTeks($data['penyulang'] ?? null), 0, 80));
    $cocok = fn ($v) => $peny === '' || strtoupper(rkTeks($v)) === $peny;
    $pdo = db();

    // ---- Hartek ----
    $hH = rekapBaca($pdo, 'ins_hartek_header', $r);
    $hPg = array_values(array_filter(rekapBaca($pdo, 'ins_hartek_penyulanggardu', $r), fn ($p) => $cocok($p['penyulang'] ?? null)));
    $hKerja = array_values(array_filter(rekapBaca($pdo, 'ins_hartek_pekerjaan', $r), fn ($k) => $cocok($k['penyulang'] ?? null)));
    $hMat = rekapBaca($pdo, 'ins_hartek_material', $r);
    $matPekerjaan = [];
    foreach ($hMat as $m) {
        $nm = rkTeks($m['material'] ?? null);
        $pid = rkTeks($m['pekerjaan_id'] ?? null);
        if ($nm === '' || $pid === '') continue;
        $j = $m['jumlah'] ?? null;
        $matPekerjaan[$pid][] = $nm . (($j !== null && $j !== '') ? ' ×' . rtrim(rtrim(number_format((float)$j, 3, '.', ''), '0'), '.') : '');
    }
    $timHeader = [];
    foreach ($hH as $h) $timHeader[rkTeks($h['kode_header'] ?? null)] = rekapNamaTim($h);
    $pgNama = [];
    foreach ($hPg as $p) $pgNama[rkTeks($p['kode_pg'] ?? null)] = $p;
    $hTim = [];
    $hRincian = [];
    $baruHartek = fn (string $n, string $terakhir = ''): array => ['tim' => $n, 'pg' => 0, 'pekerjaan' => 0, 'material' => 0, 'temuan' => 0, 'status' => 'MENUNGGU', 'terakhir' => $terakhir];
    foreach ($hH as $h) {
        $n = rekapNamaTim($h);
        if (!isset($hTim[$n])) $hTim[$n] = $baruHartek($n, rkTeks($h['timestamp_update'] ?? null) !== '' ? rkTeks($h['timestamp_update']) : rkTeks($h['timestamp'] ?? null));
        if (rkTeks($h['km_akhir'] ?? null) !== '') $hTim[$n]['status'] = 'LENGKAP';
    }
    foreach ($hPg as $p) {
        $n = $timHeader[rkTeks($p['kode_header'] ?? null)] ?? rkTeks($p['tim_id'] ?? null);
        if (!isset($hTim[$n])) $hTim[$n] = $baruHartek($n);
        $hTim[$n]['pg']++;
    }
    foreach ($hKerja as $k) {
        $n = $timHeader[rkTeks($k['kode_header'] ?? null)] ?? rkTeks($k['tim_id'] ?? null);
        if (!isset($hTim[$n])) $hTim[$n] = $baruHartek($n);
        $hTim[$n]['pekerjaan']++;
        $pg = $pgNama[rkTeks($k['kode_pg'] ?? null)] ?? [];
        $hRincian[$n] ??= ['tim' => $n, 'baris' => []];
        $hRincian[$n]['baris'][] = [
            'pg' => rkTeks($k['jenis_pekerjaan'] ?? null) . (rkTeks($k['no_gardu'] ?? null) !== '' ? ' ' . rkTeks($k['no_gardu']) : ''),
            'kodePg' => rkTeks($k['kode_pg'] ?? null),
            'lokasi' => rkTeks($k['penyulang'] ?? null) . (rkTeks($k['section'] ?? null) !== '' ? ' · ' . rkTeks($k['section']) : ''),
            'pekerjaan' => rkTeks($k['pekerjaan'] ?? null), 'jumlah' => (float)($k['jumlah_pekerjaan'] ?? 0), 'satuan' => rkTeks($k['satuan_pekerjaan'] ?? null),
            'material' => implode(', ', $matPekerjaan[rkTeks($k['pekerjaan_id'] ?? null)] ?? []), 'temuan' => 0, 'petugas' => rkTeks($pg['tim'] ?? null),
        ];
    }
    $jenisMat = [];
    foreach ($hMat as $m) {
        $n = $timHeader[rkTeks($m['kode_header'] ?? null)] ?? rkTeks($m['tim_id'] ?? null);
        if (!isset($hTim[$n])) continue;
        $hTim[$n]['material']++;
        $nm = rkTeks($m['material'] ?? null);
        if ($nm !== '' && empty($jenisMat[$n][$nm])) { $jenisMat[$n][$nm] = true; $hTim[$n]['materialJenis'] = ($hTim[$n]['materialJenis'] ?? 0) + 1; }
    }
    // temuan yang ditangani tiap tim Hartek (WO diteruskan ke tim itu)
    foreach (rekapBaca($pdo, 'ins_temuan', $r) as $t) {
        if (!$cocok($t['penyulang'] ?? null)) continue;
        $n = rkTeks($t['tim_tindak_lanjut'] ?? null);
        if ($n !== '' && isset($hTim[$n])) $hTim[$n]['temuan']++;
    }

    // ---- Inspeksi Jaringan ----
    $segmen = [];
    foreach (rekapBaca($pdo, 'ins_tiang', $r) as $t) {
        $k = rkTeks($t['kode_realisasi'] ?? null);
        $s = rkTeks($t['segmen'] ?? null);
        if ($k === '' || $s === '') continue;
        if (!in_array($s, $segmen[$k] ?? [], true)) $segmen[$k][] = $s;
    }
    $ijTim = [];
    $ijRincian = [];
    foreach (rekapBaca($pdo, 'ins_jar_realisasi', $r) as $x) {
        if (!$cocok($x['penyulang'] ?? null)) continue;
        $n = rkTeks($x['tim'] ?? null);
        $ijTim[$n] ??= ['tim' => $n, 'realisasi' => 0, 'tiang' => 0, 'panjangKmS' => 0.0, 'temuan' => 0, 'status' => 'SELESAI', 'terakhir' => ''];
        $ijTim[$n]['realisasi']++;
        $ijTim[$n]['tiang'] += (int)($x['total_tiang'] ?? 0);
        $ijTim[$n]['panjangKmS'] += (float)($x['panjang_km'] ?? 0);
        $ijTim[$n]['temuan'] += (int)($x['jumlah_temuan'] ?? 0);
        $sp = rkTeks($x['status_panjang'] ?? null);
        if ($sp !== 'SELESAI' && $sp !== 'PENGGANTI') $ijTim[$n]['status'] = $sp !== '' ? $sp : 'MENUNGGU';
        $per = rkTeks($x['timestamp_update'] ?? null);
        if ($per > $ijTim[$n]['terakhir']) $ijTim[$n]['terakhir'] = $per;
        $kode = rkTeks($x['kode_realisasi'] ?? null);
        $ijRincian[$n] ??= ['tim' => $n, 'baris' => []];
        $ijRincian[$n]['baris'][] = [
            'kode' => $kode, 'tier' => rkTeks($x['tier'] ?? null), 'penyulang' => rkTeks($x['penyulang'] ?? null), 'section' => rkTeks($x['section'] ?? null),
            'tiang' => (int)($x['total_tiang'] ?? 0), 'kmAwal' => rkAngka($x['km_awal'] ?? null), 'kmAkhir' => rkAngka($x['km_akhir'] ?? null),
            'panjangKmS' => rkAngka($x['panjang_km'] ?? null), 'temuan' => (int)($x['jumlah_temuan'] ?? 0),
            'statusPanjang' => $sp !== '' ? $sp : 'MENUNGGU', 'tertutup' => rkTeks($x['ditutup_pada'] ?? null) !== '',
            'tanggal' => rkTeks($x['tanggal'] ?? null), 'tim' => $n, 'segmen' => implode(', ', $segmen[$kode] ?? []), 'realisasiId' => rkTeks($x['realisasi_id'] ?? null),
        ];
    }

    // ---- Inspeksi Gardu ----
    $ukur = [];
    foreach (rekapBaca($pdo, 'ins_du_pengukuran', $r) as $u) $ukur[rkTeks($u['realisasi_id'] ?? null)] = $u;
    $idTim = [];
    $idRincian = [];
    foreach (rekapBaca($pdo, 'ins_du_realisasi', $r) as $x) {
        if (!$cocok($x['penyulang'] ?? null)) continue;
        $n = rkTeks($x['tim'] ?? null);
        $idTim[$n] ??= ['tim' => $n, 'gardu' => 0, 'terukur' => 0, 'temuan' => 0, 'status' => 'LENGKAP', 'terakhir' => ''];
        $idTim[$n]['gardu']++;
        $su = rkTeks($x['status_ukur'] ?? null);
        if ($su !== '' && $su !== 'BELUM') $idTim[$n]['terukur']++;
        $idTim[$n]['temuan'] += (int)($x['jumlah_temuan'] ?? 0);
        $per = rkTeks($x['timestamp_update'] ?? null);
        if ($per > $idTim[$n]['terakhir']) $idTim[$n]['terakhir'] = $per;
        $u = $ukur[rkTeks($x['realisasi_id'] ?? null)] ?? [];
        $beban = function (string $pre) use ($u): ?float {
            $a = array_values(array_filter(array_map(fn ($f) => rkAngka($u[$pre . '_beban_' . $f] ?? null), ['r', 's', 't']), fn ($v) => $v !== null));
            return $a ? max($a) : null;
        };
        $idRincian[$n] ??= ['tim' => $n, 'baris' => []];
        $idRincian[$n]['baris'][] = [
            'gardu' => rkTeks($x['no_gardu'] ?? null), 'lokasi' => rkTeks($x['penyulang'] ?? null) . (rkTeks($x['section'] ?? null) !== '' ? ' · ' . rkTeks($x['section']) : ''),
            'tier' => rkTeks($x['tier'] ?? null), 'lwbp' => $beban('lwbp'), 'wbp' => $beban('wbp'), 'kondisi' => $su,
            'temuan' => (int)($x['jumlah_temuan'] ?? 0), 'petugas' => rkTeks($x['tim'] ?? null),
        ];
    }

    return [
        'rentang' => $r,
        'hartek' => ['tim' => array_values($hTim), 'rincian' => array_values($hRincian)],
        'inspeksi' => [
            'gardu' => ['tim' => array_values($idTim), 'rincian' => array_values($idRincian)],
            'jaringan' => ['tim' => array_values($ijTim), 'rincian' => array_values($ijRincian)],
        ],
    ];
}

/** Foto tindak lanjut: id Drive bila sudah diarsip, selain itu path berkas di server. */
function rekapFotoTl(array $lanjut, array $t, string $slot): string
{
    $kolom = ['SEBELUM' => 'foto_sebelum_file_id', 'PEKERJAAN' => 'foto_pekerjaan_file_id', 'SESUDAH' => 'foto_sesudah_file_id'][$slot];
    foreach ($lanjut as $x) if (rkTeks($x[$kolom] ?? null) !== '') return rkTeks($x[$kolom]);
    return rkTeks($t['foto_tl_' . strtolower($slot) . '_path'] ?? null);
}

/**
 * getRekapTemuanInspeksi { dari, sampai, objek: Gardu|Jaringan, penyulang?, jenisTemuan?, status? }
 * -> { rentang, objek, ..., ringkas, jenisTersedia, baris: [...] }; tiap baris juga membawa data penerusan + tindak lanjut (WO) untuk unduhan.
 */
function aksiGetRekapTemuanPetugas(array $data, array $tiket): array
{
    rekapWajib($tiket);
    $r = rekapRentang($data);
    $objek = rkTeks($data['objek'] ?? null) ?: 'Gardu';
    if (!in_array($objek, ['Gardu', 'Jaringan'], true)) throw hartekGalat('DATA_TIDAK_VALID', 'objek');
    $peny = strtoupper(mb_substr(rkTeks($data['penyulang'] ?? null), 0, 80));
    $jenis = mb_substr(rkTeks($data['jenisTemuan'] ?? null), 0, 120);
    $status = mb_substr(rkTeks($data['status'] ?? null), 0, 20);
    $pdo = db();
    $semua = array_values(array_filter(rekapBaca($pdo, 'ins_temuan', $r), fn ($t) => rkTeks($t['objek_inspeksi'] ?? null) === $objek && rkTeks($t['temuan_id'] ?? null) !== ''));
    $jenisTersedia = [];
    foreach ($semua as $t) if (rkTeks($t['jenis_temuan'] ?? null) !== '') $jenisTersedia[rkTeks($t['jenis_temuan'])] = true;
    $dipilih = array_values(array_filter($semua, function ($t) use ($peny, $jenis, $status) {
        if ($peny !== '' && strtoupper(rkTeks($t['penyulang'] ?? null)) !== $peny) return false;
        if ($jenis !== '' && rkTeks($t['jenis_temuan'] ?? null) !== $jenis) return false;
        if ($status !== '' && rkTeks($t['status_wo'] ?? null) !== $status) return false;
        return true;
    }));
    // tindak lanjut (pekerjaan WO) milik temuan terpilih
    $lanjut = [];
    $ids = array_map(fn ($t) => (string)$t['temuan_id'], $dipilih);
    foreach (array_chunk($ids, 200) as $paket) {
        $q = $pdo->prepare('SELECT * FROM ins_tindak_lanjut WHERE temuan_id IN (' . implode(',', array_fill(0, count($paket), '?')) . ') ORDER BY urut');
        $q->execute($paket);
        foreach ($q->fetchAll() as $x) $lanjut[rkTeks($x['temuan_id'])][] = $x;
    }
    $baris = [];
    foreach ($dipilih as $t) {
        $tl = array_values(array_filter($lanjut[rkTeks($t['temuan_id'])] ?? [], fn ($x) => strtoupper(rkTeks($x['status'] ?? null)) !== 'BATAL'));
        $pekerjaan = implode('; ', array_map(function ($x) {
            $p = rkTeks($x['pekerjaan'] ?? null) !== '' ? rkTeks($x['pekerjaan']) : rkTeks($x['pekerjaan_lainnya'] ?? null);
            $j = rkAngka($x['jumlah'] ?? null);
            return trim($p . ($j !== null ? ' ' . rtrim(rtrim(number_format($j, 3, '.', ''), '0'), '.') . (rkTeks($x['satuan'] ?? null) !== '' ? ' ' . rkTeks($x['satuan']) : '') : ''));
        }, $tl));
        $stWo = rkTeks($t['status_wo'] ?? null);
        $baris[] = [
            'temuanId' => (string)$t['temuan_id'], 'tanggal' => rkTgl($t['tanggal'] ?? null), 'kodeTemuan' => rkTeks($t['kode_temuan'] ?? null),
            'penyulang' => rkTeks($t['penyulang'] ?? null), 'section' => rkTeks($t['section'] ?? null), 'jenisTemuan' => rkTeks($t['jenis_temuan'] ?? null),
            'deskripsi' => rkTeks($t['deskripsi'] ?? null), 'statusWo' => $stWo, 'statusLabel' => REKAP_STATUS_WO[$stWo] ?? 'Belum diteruskan',
            // identitas inspeksi
            'timInspeksi' => rkTeks($t['tim'] ?? null), 'objek' => rkTeks($t['objek_inspeksi'] ?? null),
            'objekLokasi' => rkTeks($t['nomor_tiang'] ?? null) !== '' ? rkTeks($t['nomor_tiang']) : (rkTeks($t['no_gardu'] ?? null) !== '' ? 'Gardu ' . rkTeks($t['no_gardu']) : ''),
            'koordinat' => rkTeks($t['koordinat'] ?? null), 'petugas' => rkTeks($t['dibuat_oleh'] ?? null),
            'fotoTemuanId' => rkTeks($t['foto_temuan_file_id'] ?? null), 'fotoTambahanId' => rkTeks($t['foto_tiang_file_id'] ?? null),
            // penerusan WO + tindak lanjut (eksekusi)
            'diteruskanOleh' => rkTeks($t['diteruskan_oleh'] ?? null), 'waktuDiteruskan' => rkTeks($t['waktu_diteruskan'] ?? null),
            'timPengerjaan' => rkTeks($t['tim_tindak_lanjut'] ?? null), 'jenisTim' => rkTeks($t['jenis_tim_tindak_lanjut'] ?? null),
            'kodeWo' => rkTeks($tl[0]['kode_tl'] ?? null),
            'dimulaiOleh' => rkTeks($t['dimulai_oleh'] ?? null), 'waktuMulai' => rkTeks($t['waktu_mulai'] ?? null),
            'diselesaikanOleh' => rkTeks($t['diselesaikan_oleh'] ?? null), 'waktuSelesai' => rkTeks($t['waktu_selesai'] ?? null),
            'pekerjaan' => $pekerjaan, 'jumlahPekerjaan' => count($tl),
            'catatanTl' => rkTeks($t['keterangan_tindak_lanjut'] ?? null) !== '' ? rkTeks($t['keterangan_tindak_lanjut']) : rkTeks($tl[0]['catatan'] ?? null),
            'fotoSebelum' => rekapFotoTl($tl, $t, 'SEBELUM'), 'fotoPekerjaan' => rekapFotoTl($tl, $t, 'PEKERJAAN'), 'fotoSesudah' => rekapFotoTl($tl, $t, 'SESUDAH'),
        ];
    }
    usort($baris, fn ($a, $b) => [$a['tanggal'], $a['kodeTemuan']] <=> [$b['tanggal'], $b['kodeTemuan']]);
    $ringkas = ['total' => count($baris), 'belum' => 0, 'terkirim' => 0, 'dikerjakan' => 0, 'selesai' => 0];
    foreach ($baris as $b) {
        if ($b['statusWo'] === '') $ringkas['belum']++;
        elseif ($b['statusWo'] === 'TERKIRIM') $ringkas['terkirim']++;
        elseif ($b['statusWo'] === 'DIKERJAKAN') $ringkas['dikerjakan']++;
        elseif ($b['statusWo'] === 'SELESAI') $ringkas['selesai']++;
    }
    $jt = array_keys($jenisTersedia);
    sort($jt);
    return ['rentang' => $r, 'objek' => $objek, 'penyulang' => $peny, 'jenisTemuan' => $jenis, 'status' => $status, 'ringkas' => $ringkas, 'jenisTersedia' => $jt, 'baris' => $baris];
}

return [
    'getRekapLaporanInspeksi' => ['menu' => 'OPS_REKAP_PETUGAS', 'ubah' => false, 'adminEs' => true, 'fn' => 'aksiGetRekapLaporanInspeksi'],
    'getRekapTemuanInspeksi' => ['menu' => 'OPS_REKAP_PETUGAS', 'ubah' => false, 'adminEs' => true, 'fn' => 'aksiGetRekapTemuanPetugas'],
];
