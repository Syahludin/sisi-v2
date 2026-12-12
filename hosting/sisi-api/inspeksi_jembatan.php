<?php
/**
 * Jembatan realisasi WO ke modul yang masih di Sheet (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md Task 8).
 * WO tim ROW / YANDAL yang Selesai dicatat di ins_jembatan (satu baris per pekerjaan, unik tl_id + modul) dalam transaksi yang sama dengan
 * penyelesaian, lalu satu panggilan ke Apps Script (config `jembatan_url` = URL web app) menulis row_Eksekusi / yan_P0 secara idempoten menurut tl_id.
 * Gagal = MENUNGGU (jeda bertambah), maks 5 percobaan, sesudahnya GAGAL. Hartek tidak memakai jembatan (tabelnya sudah di MySQL).
 * Tanda: tubuh {action, waktu, tanda, payload (teks JSON)}; tanda = HMAC(rahasia, waktu + '.' + sha256 hex payload). Apps Script tidak bisa membaca header.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const JEMBATAN_MAKS_COBA = 5;
const JEMBATAN_TIMEOUT_DETIK = 45;   // penulisan realisasi ROW di Apps Script bisa 20-40 detik sekali jalan
// 10 Des 2026: satu panggilan hanya mengirim selama anggaran ini. Antrean puluhan temuan bisa lewat batas waktu PHP
// dan berakhir 500 KESALAHAN_SERVER; sisanya dibiarkan MENUNGGU untuk panggilan berikutnya (dilaporkan sebagai 'sisa').
const JEMBATAN_ANGGARAN_DETIK = 45;

function jembatanSekarang(int $tambahMenit = 0): string
{
    return gmdate('Y-m-d\TH:i:s\Z', time() + $tambahMenit * 60);
}

/** Catat pekerjaan WO untuk dikirim; sudah ada (tl_id + modul) = tidak ditulis ulang. */
function jembatanCatat(PDO $pdo, array $t, array $tl, string $modul, array $p): void
{
    $q = $pdo->prepare('SELECT 1 FROM ins_jembatan WHERE tl_id = ? AND modul = ?');
    $q->execute([(string)$tl['tl_id'], $modul]);
    if ($q->fetchColumn()) return;
    $sekarang = jembatanSekarang();
    $pdo->prepare('INSERT INTO ins_jembatan (jembatan_id, kode_temuan, temuan_id, tl_id, modul, status, percobaan, coba_lagi_setelah, galat, sesi, dibuat_pada, diubah_pada)'
        . ' VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)')->execute([uuidV4(), teks($t['kode_temuan']), (string)$t['temuan_id'], (string)$tl['tl_id'], $modul, 'MENUNGGU', '', '',
        json_encode(['userId' => $p['userId'], 'timId' => $p['timId'], 'timNama' => $p['timNama'], 'nama' => $p['nama'], 'username' => $p['nama'], 'jenisTim' => $modul], JSON_UNESCAPED_UNICODE),
        $sekarang, $sekarang]);
}

/** Baris DB -> objek ala baris Sheet: kosong (NULL) = teks kosong. */
function jembatanBarisSheet(array $r): array
{
    unset($r['urut']);
    $hasil = [];
    foreach ($r as $k => $v) {
        // kolom angka dikirim sebagai angka (sel Sheet tidak boleh jadi teks); kosong = teks kosong (semantik Sheet)
        $hasil[$k] = $v === null ? '' : (is_string($v) && is_numeric($v) && tipeKolomIns((string)$k, false) === 'DOUBLE' ? $v + 0 : $v);
    }
    return $hasil;
}

/** Satu panggilan ke Apps Script. Hasil = data jawaban; galat apa pun = RuntimeException (pesan = kode / HTTP). */
function jembatanPost(string $payload): array
{
    // alamat bukan rahasia: config.php (bila diisi) atau berkas jembatan_url.php di folder API (return 'https://.../exec';), supaya tidak perlu mengubah config berisi sandi
    $url = (string)(konfig()['jembatan_url'] ?? '');
    if ($url === '' && is_file(__DIR__ . '/jembatan_url.php')) $url = (string)(require __DIR__ . '/jembatan_url.php');
    if ($url === '') throw new RuntimeException('JEMBATAN_URL_KOSONG');
    $waktu = (string)time();
    $tanda = hash_hmac('sha256', $waktu . '.' . hash('sha256', $payload), konfig()['rahasia']);
    $body = json_encode(['action' => 'jembatanWo', 'waktu' => $waktu, 'tanda' => $tanda, 'payload' => $payload]);
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => ['Content-Type: application/json'], CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3, CURLOPT_TIMEOUT => JEMBATAN_TIMEOUT_DETIK, CURLOPT_CONNECTTIMEOUT => 8]);
    $isi = curl_exec($c);
    $http = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    $galat = curl_error($c);
    curl_close($c);
    if ($isi === false) throw new RuntimeException('JEMBATAN_TIDAK_TERJANGKAU ' . $galat);
    $j = json_decode((string)$isi, true);
    if ($http !== 200 || !is_array($j)) throw new RuntimeException('JEMBATAN_HTTP_' . $http);
    if (($j['ok'] ?? false) !== true) throw new RuntimeException((string)($j['kode'] ?? 'JEMBATAN_DITOLAK'));
    return (array)($j['data'] ?? []);
}

/**
 * Antre satu kerja penulisan balik ke Sheet (Master Gardu): modul UKUR_L / UKUR_W (pengukuran terakhir -> db_Gardu, [idKerja] = pengukuran_id)
 * atau TRAFO (merk / kapasitas -> db_Gardu, [idKerja] = gardu_id; [data] = {garduId, kapasitasKva, merkTrafo}). [grup] = pengelompokan kirim
 * (realisasi_id / gardu_id). Baris yang sudah ada dikembalikan ke MENUNGGU (isi terbaru dibaca saat kirim), jadi simpan ulang tidak tertinggal.
 */
function jembatanAntre(PDO $pdo, string $modul, string $idKerja, string $grup, string $kode, array $p, array $data = []): void
{
    $sekarang = jembatanSekarang();
    $sesi = json_encode(['userId' => $p['userId'], 'timId' => $p['timId'], 'timNama' => $p['timNama'], 'nama' => $p['nama'] ?? $p['userId'], 'username' => $p['nama'] ?? $p['userId'],
        'jenisTim' => 'INSPEKSI_GARDU', 'data' => $data], JSON_UNESCAPED_UNICODE);
    $q = $pdo->prepare('SELECT jembatan_id FROM ins_jembatan WHERE tl_id = ? AND modul = ?');
    $q->execute([$idKerja, $modul]);
    $ada = $q->fetchColumn();
    if ($ada !== false) {
        $pdo->prepare('UPDATE ins_jembatan SET temuan_id = ?, status = ?, percobaan = 0, coba_lagi_setelah = ?, galat = ?, sesi = ?, diubah_pada = ? WHERE jembatan_id = ?')
            ->execute([$grup, 'MENUNGGU', '', '', $sesi, $sekarang, $ada]);
        return;
    }
    $pdo->prepare('INSERT INTO ins_jembatan (jembatan_id, kode_temuan, temuan_id, tl_id, modul, status, percobaan, coba_lagi_setelah, galat, sesi, dibuat_pada, diubah_pada)'
        . ' VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)')->execute([uuidV4(), $kode, $grup, $idKerja, $modul, 'MENUNGGU', '', '', $sesi, $sekarang, $sekarang]);
}

/** Isi panggilan ke Apps Script untuk satu unit kirim (WO: semua pekerjaan satu temuan; Gardu: satu baris). */
function jembatanSusun(PDO $pdo, string $modul, array $baris, array $sesi): array
{
    if (in_array($modul, ['ROW', 'YANDAL'], true)) {
        $t = hartekCari($pdo, 'ins_temuan', 'temuan_id', (string)$baris[0]['temuan_id']);
        $tls = [];
        foreach ($baris as $r) {
            $x = hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', (string)$r['tl_id']);
            if ($x !== null) $tls[] = jembatanBarisSheet($x);
        }
        if ($t === null || !$tls) throw new RuntimeException('DATA_TIDAK_DITEMUKAN');
        return ['modul' => $modul, 'kodeTemuan' => teks($baris[0]['kode_temuan']), 'sesi' => $sesi, 'temuan' => jembatanBarisSheet($t), 'tls' => $tls];
    }
    if ($modul === 'UKUR_L' || $modul === 'UKUR_W') {
        $pk = hartekCari($pdo, 'ins_du_pengukuran', 'pengukuran_id', (string)$baris[0]['tl_id']);
        if ($pk === null) throw new RuntimeException('DATA_TIDAK_DITEMUKAN');
        return ['modul' => 'GARDU_UKUR', 'periode' => $modul === 'UKUR_L' ? 'LWBP' : 'WBP', 'sesi' => $sesi, 'pengukuran' => jembatanBarisSheet($pk)];
    }
    if ($modul === 'TRAFO') {
        $d = (array)($sesi['data'] ?? []);
        return ['modul' => 'GARDU_TRAFO', 'sesi' => $sesi, 'garduId' => (string)($d['garduId'] ?? $baris[0]['tl_id']), 'kapasitasKva' => $d['kapasitasKva'] ?? null, 'merkTrafo' => $d['merkTrafo'] ?? null];
    }
    throw new RuntimeException('MODUL_TIDAK_DIKENAL');
}

/** Satu unit kirim: sukses = TERKIRIM (+ kode realisasi WO ke baris pekerjaan); gagal = percobaan + 1, jeda bertambah, habis = GAGAL. */
/** Koneksi siap pakai: baru bila koneksi lama sudah mati sesudah panggilan HTTP panjang. */
function jembatanKoneksi(PDO $lama): PDO
{
    try { $baru = dbBaru(); $baru->query('SELECT 1'); return $baru; } catch (Throwable $e) { return $lama; }
}

function jembatanKirimUnit(PDO $pdo, array $baris, array &$hasil): void
{
    $hasil['diproses'] += count($baris);
    $modul = (string)$baris[0]['modul'];
    $sesi = json_decode((string)$baris[0]['sesi'], true) ?: [];
    try {
        $data = jembatanPost(json_encode(jembatanSusun($pdo, $modul, $baris, $sesi), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        $kode = [];
        foreach ((array)($data['hasil'] ?? []) as $h) $kode[(string)($h['tlId'] ?? '')] = (string)($h['kode'] ?? '');
        $sekarang = jembatanSekarang();
        $pdo = jembatanKoneksi($pdo);   // panggilan HTTP panjang bisa mematikan koneksi lama (gone away)
        foreach ($baris as $r) {
            $pdo->prepare('UPDATE ins_jembatan SET status = ?, percobaan = percobaan + 1, galat = ?, coba_lagi_setelah = ?, diubah_pada = ? WHERE jembatan_id = ?')
                ->execute(['TERKIRIM', '', '', $sekarang, $r['jembatan_id']]);
            $hasil['kode'][(string)$r['tl_id']] = $kode[(string)$r['tl_id']] ?? '';
            if (in_array($modul, ['ROW', 'YANDAL'], true)) {
                hartekUbah($pdo, 'ins_tindak_lanjut', 'tl_id', (string)$r['tl_id'], ['kode_realisasi_modul' => $kode[(string)$r['tl_id']] ?? '', 'realisasi_modul_id' => (string)$r['tl_id'], 'timestamp_update' => sekarangIsoTiang()]);
            }
            $hasil['terkirim']++;
        }
    } catch (Throwable $e) {
        $sekarang = jembatanSekarang();
        try { $pdo = jembatanKoneksi($pdo); } catch (Throwable $e2) { /* tanpa DB: baris tetap MENUNGGU, dicoba lain waktu */ }
        foreach ($baris as $r) {
            $n = (int)$r['percobaan'] + 1;
            $habis = $n >= JEMBATAN_MAKS_COBA;
            $pdo->prepare('UPDATE ins_jembatan SET status = ?, percobaan = ?, galat = ?, coba_lagi_setelah = ?, diubah_pada = ? WHERE jembatan_id = ?')
                ->execute([$habis ? 'GAGAL' : 'MENUNGGU', $n, substr($e->getMessage(), 0, 250), $habis ? '' : jembatanSekarang(min(60, 2 ** $n)), $sekarang, $r['jembatan_id']]);
            if ($habis) $hasil['gagal']++;
        }
    }
}

/**
 * 10 Des 2026 (Ketua): jalur TARIK — Apps Script mengambil antrean, menulis realisasi sendiri, lalu melapor.
 * Dipakai karena jalur dorong (PHP memanggil Apps Script) putus di tengah jalan: Apps Script butuh 20-40 detik per temuan
 * untuk salin foto + tulis jendela ROW, sementara PHP dibatasi Hostinger (~30-60 detik) dan koneksi MySQL ikut mati.
 * Hanya MEMBACA: status tidak diubah di sini (diubah jembatanSelesai supaya bisa diulang tanpa menggandakan).
 * -> { grup: [{ temuan_id, modul, payload }], sisa }
 */
function jembatanAmbil(PDO $pdo, int $maks = 2): array
{
    $maks = max(1, min(5, $maks));
    $sql = 'SELECT * FROM ins_jembatan WHERE status = ? AND percobaan < ? AND (coba_lagi_setelah IS NULL OR coba_lagi_setelah = ? OR coba_lagi_setelah <= ?) ORDER BY dibuat_pada, tl_id';
    $q = $pdo->prepare($sql);
    $q->execute(['MENUNGGU', JEMBATAN_MAKS_COBA, '', jembatanSekarang()]);
    $semua = $q->fetchAll();
    $grup = [];
    $urut = [];
    foreach ($semua as $r) {
        $id = (string)$r['temuan_id'];
        if (!isset($urut[$id])) $urut[$id] = [];
        $urut[$id][] = $r;
    }
    $kunci = array_keys($urut);
    foreach (array_slice($kunci, 0, $maks) as $id) {
        $baris = $urut[$id];
        $modul = (string)$baris[0]['modul'];
        $sesi = json_decode((string)$baris[0]['sesi'], true) ?: [];
        try {
            $payload = jembatanSusun($pdo, $modul, $baris, $sesi);
        } catch (Throwable $e) {
            // susunan gagal (data kurang) = dicatat sebagai gagal supaya tidak menyumbat antrean
            jembatanTandaiGagal($pdo, $baris, 'SUSUN_GAGAL ' . mb_substr($e->getMessage(), 0, 200));
            continue;
        }
        $grup[] = ['temuan_id' => $id, 'modul' => $modul, 'payload' => $payload];
    }
    return ['grup' => $grup, 'sisa' => max(0, count($kunci) - count($grup))];
}

/** Tandai satu kelompok TERKIRIM (kode dari jawaban Apps Script). Baris lain di kelompok itu ikut karena satu panggilan. */
function jembatanTandaiTerkirim(PDO $pdo, array $baris, array $kode): void
{
    $sekarang = jembatanSekarang();
    foreach ($baris as $r) {
        $k = (string)($kode[(string)$r['tl_id']] ?? '');
        $pdo->prepare('UPDATE ins_jembatan SET status = ?, percobaan = percobaan + 1, galat = ?, coba_lagi_setelah = ?, diubah_pada = ? WHERE jembatan_id = ?')
            ->execute(['TERKIRIM', '', '', $sekarang, $r['jembatan_id']]);
        if (in_array((string)$r['modul'], ['ROW', 'YANDAL'], true)) {
            try {
                hartekUbah($pdo, 'ins_tindak_lanjut', 'tl_id', (string)$r['tl_id'], ['kode_realisasi_modul' => $k, 'realisasi_modul_id' => (string)$r['tl_id'], 'timestamp_update' => $sekarang]);
            } catch (Throwable $e) { error_log('jembatan: kode_realisasi_modul ' . $r['tl_id'] . ' gagal: ' . $e->getMessage()); }
        }
    }
}

/** Tandai satu kelompok gagal: percobaan naik, jeda bertambah, habis 5 = GAGAL. */
function jembatanTandaiGagal(PDO $pdo, array $baris, string $galat): void
{
    $sekarang = jembatanSekarang();
    foreach ($baris as $r) {
        $n = (int)$r['percobaan'] + 1;
        $habis = $n >= JEMBATAN_MAKS_COBA;
        $pdo->prepare('UPDATE ins_jembatan SET status = ?, percobaan = ?, galat = ?, coba_lagi_setelah = ?, diubah_pada = ? WHERE jembatan_id = ?')
            ->execute([$habis ? 'GAGAL' : 'MENUNGGU', $n, mb_substr($galat, 0, 250), $habis ? '' : jembatanSekarang(min(60, 2 ** $n)), $sekarang, $r['jembatan_id']]);
    }
}

/**
 * Laporan hasil dari Apps Script untuk jalur tarik: { grup (temuan_id), hasil: [{tlId, kode}], galat }.
 * galat kosong = TERKIRIM; galat terisi = percobaan naik. -> { terkirim, gagal, sisa }
 */
function jembatanSelesai(PDO $pdo, array $d): array
{
    $grup = (string)($d['grup'] ?? '');
    if ($grup === '') throw new TiangGalat(400, 'DATA_TIDAK_VALID', [['field' => 'grup', 'pesan' => 'wajib']]);
    $q = $pdo->prepare('SELECT * FROM ins_jembatan WHERE temuan_id = ? AND status = ? AND percobaan < ? ORDER BY dibuat_pada, tl_id');
    $q->execute([$grup, 'MENUNGGU', JEMBATAN_MAKS_COBA]);
    $baris = $q->fetchAll();
    if (!$baris) return ['terkirim' => 0, 'gagal' => 0, 'sisa' => jembatanSisa($pdo)];
    $galat = trim((string)($d['galat'] ?? ''));
    if ($galat === '') {
        $kode = [];
        foreach ((array)($d['hasil'] ?? []) as $h) $kode[(string)($h['tlId'] ?? '')] = (string)($h['kode'] ?? '');
        jembatanTandaiTerkirim($pdo, $baris, $kode);
    } else {
        jembatanTandaiGagal($pdo, $baris, $galat);
    }
    return ['terkirim' => $galat === '' ? count($baris) : 0, 'gagal' => $galat === '' ? 0 : count($baris), 'sisa' => jembatanSisa($pdo)];
}

/**
 * 10 Des 2026 (Ketua): pulihkan antrean yang sudah menyerah. Baris GAGAL berhenti permanen (batas 5 percobaan),
 * padahal sebabnya bisa sudah diperbaiki (mis. JEMBATAN_URL_KOSONG, URL/rahasia salah, SQL dipotong tenggat).
 * opsi { modul } membatasi satu modul. -> { direset }
 */
function jembatanReset(PDO $pdo, array $d = []): array
{
    $modul = strtoupper(trim((string)($d['modul'] ?? '')));
    $sekarang = jembatanSekarang();
    if ($modul !== '') {
        $q = $pdo->prepare("UPDATE ins_jembatan SET status = 'MENUNGGU', percobaan = 0, coba_lagi_setelah = '', galat = '', diubah_pada = ? WHERE status = 'GAGAL' AND modul = ?");
        $q->execute([$sekarang, $modul]);
    } else {
        $q = $pdo->prepare("UPDATE ins_jembatan SET status = 'MENUNGGU', percobaan = 0, coba_lagi_setelah = '', galat = '', diubah_pada = ? WHERE status = 'GAGAL'");
        $q->execute([$sekarang]);
    }
    return ['direset' => $q->rowCount()];
}

/** Jumlah kelompok yang masih bisa dikirim sekarang. */
function jembatanSisa(PDO $pdo): int
{
    $q = $pdo->prepare('SELECT COUNT(DISTINCT temuan_id) FROM ins_jembatan WHERE status = ? AND percobaan < ? AND (coba_lagi_setelah IS NULL OR coba_lagi_setelah = ? OR coba_lagi_setelah <= ?)');
    $q->execute(['MENUNGGU', JEMBATAN_MAKS_COBA, '', jembatanSekarang()]);
    return (int)$q->fetchColumn();
}

/**
 * Kirim baris MENUNGGU satu kelompok (temuan WO / realisasi / gardu) yang sudah jatuh tempo (percobaan < 5). Tidak melempar: hasil
 * {diproses, terkirim, gagal, kode: {idKerja: kode jawaban}}. [$abaikanJeda] = kirim sekarang walau jeda belum lewat (panggilan pertama sesudah simpan).
 */
function jembatanKirimTemuan(PDO $pdo, string $grup, bool $abaikanJeda = false): array
{
    $hasil = ['diproses' => 0, 'terkirim' => 0, 'gagal' => 0, 'kode' => []];
    $q = $pdo->prepare('SELECT * FROM ins_jembatan WHERE temuan_id = ? AND status = ? AND percobaan < ? ORDER BY dibuat_pada, tl_id');
    $q->execute([$grup, 'MENUNGGU', JEMBATAN_MAKS_COBA]);
    $jatuh = jembatanSekarang();
    $baris = array_values(array_filter($q->fetchAll(), fn ($r) => $abaikanJeda || teks($r['coba_lagi_setelah'] ?? null) === '' || teks($r['coba_lagi_setelah']) <= $jatuh));
    $wo = array_values(array_filter($baris, fn ($r) => in_array($r['modul'], ['ROW', 'YANDAL'], true)));
    if ($wo) jembatanKirimUnit($pdo, $wo, $hasil);
    foreach ($baris as $r) if (!in_array($r['modul'], ['ROW', 'YANDAL'], true)) jembatanKirimUnit($pdo, [$r], $hasil);
    return $hasil;
}

/** Semua kelompok yang punya baris MENUNGGU jatuh tempo (dipanggil tarikan 10 menit lewat internal_inspeksi.php). */
function jembatanUlangi(PDO $pdo): array
{
    @set_time_limit(110);   // jangan dibunuh di tengah jalan: satu temuan bisa 20-40 detik (salin foto + baca/tulis jendela ROW)
    @ini_set('max_execution_time', '110');
    $total = ['diproses' => 0, 'terkirim' => 0, 'gagal' => 0, 'sisa' => 0];
    $mulai = microtime(true);
    $sqlSiap = 'SELECT DISTINCT temuan_id FROM ins_jembatan WHERE status = ? AND percobaan < ? AND (coba_lagi_setelah IS NULL OR coba_lagi_setelah = ? OR coba_lagi_setelah <= ?)';
    $q = $pdo->prepare($sqlSiap);
    $q->execute(['MENUNGGU', JEMBATAN_MAKS_COBA, '', jembatanSekarang()]);
    $ids = array_values($q->fetchAll(PDO::FETCH_COLUMN));
    foreach ($ids as $i => $id) {
        if (microtime(true) - $mulai > JEMBATAN_ANGGARAN_DETIK) { $total['sisa'] = count($ids) - $i; break; }
        $pdoK = jembatanKoneksi($pdo);
        $h = jembatanKirimTemuan($pdoK, (string)$id);
        foreach (['diproses', 'terkirim', 'gagal'] as $k) $total[$k] += $h[$k];
    }
    // sisa yang masih jatuh tempo (anggaran habis) = dipanggil lagi nanti oleh pemicu 10 menit
    try {
        $q = jembatanKoneksi($pdo)->prepare($sqlSiap);
        $q->execute(['MENUNGGU', JEMBATAN_MAKS_COBA, '', jembatanSekarang()]);
        $total['sisa'] = max($total['sisa'], count($q->fetchAll(PDO::FETCH_COLUMN)));
    } catch (Throwable $e) { /* hitungan sisa gagal: anggaplah 0, pemicu berikutnya melanjutkan */ }
    return $total;
}

/** Status jembatan satu temuan untuk jawaban Selesai: TERKIRIM bila semua baris terkirim, selain itu MENUNGGU / GAGAL. */
function jembatanStatus(PDO $pdo, string $temuanId): string
{
    $q = $pdo->prepare('SELECT DISTINCT status FROM ins_jembatan WHERE temuan_id = ?');
    $q->execute([$temuanId]);
    $s = $q->fetchAll(PDO::FETCH_COLUMN);
    if (in_array('GAGAL', $s, true)) return 'GAGAL';
    return in_array('MENUNGGU', $s, true) ? 'MENUNGGU' : 'TERKIRIM';
}
