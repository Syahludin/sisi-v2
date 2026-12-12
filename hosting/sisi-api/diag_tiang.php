<?php
declare(strict_types=1);
require __DIR__ . '/_lib.php';
require __DIR__ . '/tiang_lib.php';
if (($_GET['k'] ?? '') !== 'WufyCQGPHdfmEYbdYfypDw') { http_response_code(404); exit; }
$pdo = db();
$q = fn (string $sql, array $p = []) => (function () use ($pdo, $sql, $p) { $s = $pdo->prepare($sql); $s->execute($p); return $s->fetchAll(PDO::FETCH_ASSOC); })();
$out = [];
$out['status'] = $q("SELECT status_verifikasi, COUNT(*) AS n FROM tiang_tiang WHERE aktif = 1 GROUP BY status_verifikasi");
$out['nomor_kosong'] = $q("SELECT COUNT(*) AS n FROM tiang_tiang WHERE aktif = 1 AND nomor_tiang LIKE '%.%' AND TRIM(COALESCE(nomor_kunci, '')) = ''");
$out['kunci_kembar'] = $q("SELECT nomor_kunci, COUNT(*) AS n FROM tiang_tiang WHERE TRIM(COALESCE(nomor_kunci, '')) <> '' GROUP BY nomor_kunci HAVING COUNT(*) > 1");
// ?n=NOMOR (9 Des 2026): telusuri bentrok nomor tiang — persis aturan aksiSimpanVerifikasiTiang (nomor_tiang / nama / nomor_kunci).
$n = strtoupper(trim((string)($_GET['n'] ?? '')));
if ($n !== '') {
    $kunci = kunciNomorTiang($n);
    $out['dicari'] = ['nomor' => $n, 'nomor_kunci' => $kunci];
    $out['bentrok'] = $q("SELECT tiang_id, nomor_tiang, nama, nomor_kunci, aktif, status_verifikasi, kode_nama_aset
        FROM tiang_tiang WHERE nomor_tiang = ? OR nama = ?" . ($kunci !== null ? ' OR nomor_kunci = ?' : '') . " ORDER BY aktif DESC, tiang_id LIMIT 20",
        $kunci !== null ? [$n, $n, $kunci] : [$n, $n]);
}
// ?q=nama (9 Des 2026): baris yang NAMA-nya berbentuk nomor baru (mengandung titik) — sumber galat "nomor sudah dipakai"
// yang tidak terlihat di daftar tiang (pemeriksa membandingkan nama = nomor juga).
if (($_GET['q'] ?? '') === 'nama') {
    $out['nama_bernomor'] = $q("SELECT COUNT(*) AS n FROM tiang_tiang WHERE nama LIKE '%.%' AND TRIM(COALESCE(nomor_tiang, '')) = ''");
    $out['contoh_nama_bernomor'] = $q("SELECT tiang_id, nama, nomor_tiang, nomor_kunci, aktif, status_verifikasi FROM tiang_tiang
        WHERE nama LIKE '%.%' AND TRIM(COALESCE(nomor_tiang, '')) = '' ORDER BY aktif DESC, tiang_id LIMIT 8");
    $out['nama_sama_nomor_lain'] = $q("SELECT a.tiang_id, a.nama, b.tiang_id AS tiang_pemilik_nomor, b.nomor_tiang
        FROM tiang_tiang a JOIN tiang_tiang b ON b.nomor_tiang = a.nama AND b.tiang_id <> a.tiang_id LIMIT 8");
}
// ?q=nomor (9 Des 2026): nomor tiang yang teksnya tidak kanonik (huruf kecil / spasi) — pemicu palsu NOMOR_TIANG_TERKUNCI
if (($_GET['q'] ?? '') === 'nomor') {
    $out['nomor_tidak_kanonik'] = $q("SELECT tiang_id, nomor_tiang, nama, status_verifikasi, aktif FROM tiang_tiang
        WHERE TRIM(COALESCE(nomor_tiang, '')) <> '' AND (nomor_tiang <> UPPER(nomor_tiang) OR nomor_tiang <> TRIM(nomor_tiang) OR nomor_tiang LIKE '% %')
        ORDER BY status_verifikasi, tiang_id LIMIT 20");
    $out['jumlah_nomor_tidak_kanonik'] = $q("SELECT COUNT(*) AS n FROM tiang_tiang
        WHERE TRIM(COALESCE(nomor_tiang, '')) <> '' AND (nomor_tiang <> UPPER(nomor_tiang) OR nomor_tiang <> TRIM(nomor_tiang) OR nomor_tiang LIKE '% %')");
    $out['pola_lama'] = $q("SELECT COUNT(*) AS n FROM tiang_tiang WHERE aktif = 1 AND nomor_tiang <> '' AND nomor_tiang NOT LIKE '%.%'");
}
$f = sys_get_temp_dir() . '/sisi_tiang.log';
$out['log_terakhir'] = is_file($f) ? array_slice(array_reverse(array_filter(explode("\n", (string)file_get_contents($f)))), 0, 6) : [];
echo json_encode(['ok' => true, 'data' => $out], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
