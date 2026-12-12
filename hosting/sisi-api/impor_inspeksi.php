<?php
/**
 * POST impor_inspeksi.php (khusus Apps Script, bertanda HMAC): impor awal dan impor ulang data inspeksi / hartek / temuan / WO dari spreadsheet.
 * Idempoten: upsert per kunci id, bisa diulang.
 *   { tabel: 'ins_*', baris: [{kolom sheet...}], urutAwal? }  -> { ditulis, ditolak: [{baris, alasan}] }
 *       Baris yang kolom id-nya bukan teks utuh (angka, tanggal, notasi ilmiah hasil Sheets) atau kosong pada baris berisi DITOLAK dengan alasan;
 *       baris yang seluruh selnya kosong dilewati tanpa laporan.
 *   { tabel: 'master:<tab>', kunci: '<kolom id>', baris: [...] }  -> { ditulis }  (salinan master di ins_salinan_master)
 * Foto lama (Drive -> Hostinger), 0717_Inspeksi_Impor_Foto.js; pemilik = kunci INSPEKSI_FOTO (TEMUAN, TL, ...), baris induknya harus sudah diimpor:
 *   { jenis: 'foto_ada', pemilik }                                  -> { ada: ['<id>|<slot>', ...] }
 *   { jenis: 'foto', pemilik, id, slot, sha256, ukuranByte, data }  -> { path, sha256, bytes, sudah }
 *       Idempoten: slot yang sudah punya foto (impor sebelumnya atau foto dari HP) tidak ditimpa (sudah = true). Foto baru ditandai SUDAH diarsip
 *       (diarsip_pada + drive_file_id = id Drive di baris data) supaya arsip balik ke Drive tidak mengunduhnya lagi; kolom *_file_id / *_link dan
 *       revision baris data TIDAK diubah.
 */
declare(strict_types=1);
require __DIR__ . '/_lib.php';
require __DIR__ . '/inspeksi_lib.php';

const IMPOR_INS_BARIS_MAKS = 500;
const IMPOR_INS_BODY_MAKS = 8 * 1024 * 1024;
const IMPOR_INS_POLA_ID = '/^[0-9A-Za-z._-]{1,40}$/';

jalankan(function (): void {
    cors('POST');
    $body = wajibTandaAppsScript();
    if (strlen($body) > IMPOR_INS_BODY_MAKS) galat(413, 'PAYLOAD_TERLALU_BESAR');
    $d = json_decode($body, true);
    if (is_array($d) && is_string($d['jenis'] ?? null)) {
        try {
            $hasil = match ($d['jenis']) {
                'foto_ada' => imporFotoAdaIns(db(), $d),
                'foto' => imporFotoIns(db(), $d),
                default => throw new TiangGalat(400, 'DATA_TIDAK_VALID'),
            };
        } catch (TiangGalat $e) {
            $e->kirim();
        }
        jawab(200, ['ok' => true, 'data' => $hasil]);
        return;
    }
    if (!is_array($d) || !is_string($d['tabel'] ?? null) || !is_array($d['baris'] ?? null) || count($d['baris']) > IMPOR_INS_BARIS_MAKS) galat(400, 'DATA_TIDAK_VALID');
    $pdo = db();
    try {
        $hasil = str_starts_with($d['tabel'], 'master:') ? imporMasterIns($pdo, $d) : imporTabelIns($pdo, $d);
    } catch (TiangGalat $e) {
        $e->kirim();
    }
    jawab(200, ['ok' => true, 'data' => $hasil]);
});

function barisKosongIns(array $b): bool
{
    foreach ($b as $v) if ($v !== null && $v !== '') return false;
    return true;
}

function imporTabelIns(PDO $pdo, array $d): array
{
    $tabel = $d['tabel'];
    if (!isset(INSPEKSI_KOLOM[$tabel])) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    $kunci = INSPEKSI_KUNCI[$tabel];
    $terima = [];
    $ditolak = [];
    foreach (array_values($d['baris']) as $i => $b) {
        if (!is_array($b) || (array_is_list($b) && $b)) { $ditolak[] = ['baris' => $i + 1, 'alasan' => 'baris bukan objek']; continue; }
        if (barisKosongIns($b)) continue;
        $v = $b[$kunci] ?? null;
        if ($v === null || $v === '') { $ditolak[] = ['baris' => $i + 1, 'alasan' => "kolom $kunci kosong pada baris berisi"]; continue; }
        if (!is_string($v) || !preg_match(IMPOR_INS_POLA_ID, $v) || preg_match('/^\d+(\.\d+)?[eE][+-]?\d+$/', $v)) {
            $ditolak[] = ['baris' => $i + 1, 'alasan' => "kolom $kunci bukan teks utuh (" . (is_string($v) ? mb_substr($v, 0, 30) : gettype($v)) . '): periksa format kolom di Sheet'];
            continue;
        }
        $terima[] = $b;
    }
    $urutAwal = max(1, (int)($d['urutAwal'] ?? 1));
    $ditulis = $terima ? denganTransaksi($pdo, fn () => isiBarisIns($pdo, $tabel, $terima, $urutAwal)) : 0;
    return ['ditulis' => $ditulis, 'ditolak' => $ditolak];
}

function imporMasterIns(PDO $pdo, array $d): array
{
    $tab = substr($d['tabel'], 7);
    $kunci = $d['kunci'] ?? null;
    if (!preg_match('/^[A-Za-z0-9_]{1,40}$/', $tab) || !is_string($kunci) || !preg_match('/^[A-Za-z0-9_]{1,40}$/', $kunci)) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    $mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $upsert = $mysql ? ' ON DUPLICATE KEY UPDATE data = VALUES(data), diubah_pada = VALUES(diubah_pada)'
        : ' ON CONFLICT(tabel, kunci) DO UPDATE SET data = excluded.data, diubah_pada = excluded.diubah_pada';
    $q = $pdo->prepare('INSERT INTO ins_salinan_master (tabel, kunci, data, diubah_pada) VALUES (?, ?, ?, ?)' . $upsert);
    $sekarang = sekarangIsoTiang();
    $n = denganTransaksi($pdo, function () use ($d, $kunci, $tab, $q, $sekarang): int {
        $n = 0;
        foreach (array_values($d['baris']) as $b) {
            if (!is_array($b) || teks($b[$kunci] ?? null) === '') continue;
            $q->execute([$tab, substr(teks($b[$kunci]), 0, 80), json_encode($b, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $sekarang]);
            $n++;
        }
        return $n;
    });
    return ['ditulis' => $n];
}

/** Definisi pemilik foto inspeksi dari kiriman (400 bila bukan kunci INSPEKSI_FOTO). */
function definisiFotoImporIns($pemilik): array
{
    if (!is_string($pemilik) || !isset(INSPEKSI_FOTO[$pemilik])) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    return INSPEKSI_FOTO[$pemilik];
}

function imporFotoAdaIns(PDO $pdo, array $d): array
{
    definisiFotoImporIns($d['pemilik'] ?? null);
    $q = $pdo->prepare('SELECT pemilik_id, slot FROM tiang_foto WHERE pemilik = ?');
    $q->execute([$d['pemilik']]);
    return ['ada' => array_map(fn ($r) => $r['pemilik_id'] . '|' . $r['slot'], $q->fetchAll())];
}

/** Folder berkas sama dengan foto baru: TL = WO_<kode temuan>, lainnya = kode_header (kosong: nama pemilik). */
function folderFotoImporIns(string $pemilik, array $baris): string
{
    if ($pemilik === 'TL') return 'WO_' . teks($baris['kode_temuan'] ?? null);
    $k = teks($baris['kode_header'] ?? null);
    return $k !== '' ? $k : $pemilik;
}

function imporFotoIns(PDO $pdo, array $d): array
{
    $def = definisiFotoImporIns($d['pemilik'] ?? null);
    $pemilik = $d['pemilik'];
    $id = $d['id'] ?? null;
    $slot = $d['slot'] ?? null;
    if (!is_string($id) || !preg_match(IMPOR_INS_POLA_ID, $id) || !is_string($slot) || !isset($def['slot'][$slot])) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    $q = $pdo->prepare("SELECT * FROM {$def['tabel']} WHERE {$def['kunci']} = ?");
    $q->execute([$id]);
    $baris = $q->fetch();
    if (!$baris) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN');
    $g = new KumpulGalat();
    $p = siapkanFotoTiang(['sha256' => $d['sha256'] ?? null, 'ukuranByte' => $d['ukuranByte'] ?? null, 'data' => $d['data'] ?? null], $slot, $g);
    lemparBilaAda($g);
    $sudah = $pdo->prepare('SELECT path, sha256, bytes FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?');
    $sudah->execute([$pemilik, $id, $slot]);
    $ada = $sudah->fetch();
    if ($ada) return ['path' => $ada['path'], 'sha256' => $ada['sha256'], 'bytes' => (int)$ada['bytes'], 'sudah' => true];
    $folder = preg_replace('/[^0-9A-Za-z_-]/', '_', folderFotoImporIns($pemilik, $baris));
    if (trim($folder, '_') === '') $folder = 'LAINNYA';
    $rel = $folder . '/' . $id . '_' . $slot . '_' . substr($p['sha256'], 0, 8) . '.jpg';
    $dibuat = [];
    $drive = teks($baris[$def['slot'][$slot] . '_file_id'] ?? null);
    try {
        denganTransaksi($pdo, function () use ($pdo, $pemilik, $id, $slot, $rel, $p, $drive, &$dibuat): void {
            tulisBerkasFoto($rel, $p, $dibuat);
            $sekarang = sekarangIsoTiang();
            // diarsip_pada terisi = sudah ada di Drive (sumbernya Drive); revision dan kolom data baris induk tidak disentuh
            $pdo->prepare('INSERT INTO tiang_foto (pemilik, pemilik_id, slot, path, sha256, bytes, dibuat_pada, diarsip_pada, drive_file_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
                ->execute([$pemilik, $id, $slot, $rel, $p['sha256'], strlen($p['simpan']), $sekarang, $sekarang, $drive !== '' ? $drive : null]);
        });
    } catch (Throwable $e) {
        foreach ($dibuat as $f) @unlink($f);
        throw $e;
    }
    return ['path' => $rel, 'sha256' => $p['sha256'], 'bytes' => strlen($p['simpan']), 'sudah' => false];
}
