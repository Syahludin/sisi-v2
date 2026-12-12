<?php
/**
 * POST ekspor_inspeksi.php (khusus Apps Script, bertanda HMAC): bahan tarikan 10 menit ke Sheet salinan dan arsip foto baru ke Drive.
 *   { jenis: 'hitung' }                                    -> { tabel: {nama: jumlah}, versi: {nama: 'jumlah|maks timestamp_update'} }
 *   { jenis: 'tabel', tabel, batas?, kursor?, dari?, sampai? } -> { baris: [{nomor, ...kolom sheet}], kursor: string|null }  (keyset urut + id, batas maks 500; dari+sampai yyyy-mm-dd menyaring kolom tanggal bila tabelnya punya)
 *   { jenis: 'foto_belum_diarsip', batas? }                -> { foto: [{pemilik, id, slot, kode, path, sha256, bytes}] }  (maks 20)
 *   { jenis: 'foto_unduh', pemilik, id, slot }             -> { data: base64, bytes, sha256 }  (404 FOTO_TIDAK_ADA)
 *   { jenis: 'foto_tandai', pemilik, id, slot, drive_file_id } -> { ok }  (isi *_file_id + *_link baris, tanda diarsip; revision TIDAK naik)
 *   { jenis: 'insjar_harian', tim_id, tanggal }            -> dokumen laporan Inspeksi Jaringan tim itu (sama dengan getInsJarHarian), untuk segel sinkron atomik (6 Des 2026)
 *   { jenis: 'insjar_tiang', realisasi_id }               -> tiang yang diinspeksi pada satu realisasi + acuan foto db_Tiang (10 Des 2026)
 */
declare(strict_types=1);
require __DIR__ . '/_lib.php';
require __DIR__ . '/inspeksi_lib.php';
require_once __DIR__ . '/inspeksi_temuan.php';   // insJarHarianDoc (segel sinkron atomik Inspeksi Jaringan)

const EKSPOR_INS_HALAMAN_MAKS = 500;
const EKSPOR_INS_FOTO_MAKS = 20;

jalankan(function (): void {
    cors('POST');
    $body = wajibTandaAppsScript();
    $d = json_decode($body, true);
    if (!is_array($d) || !is_string($d['jenis'] ?? null)) galat(400, 'DATA_TIDAK_VALID');
    $pdo = db();
    try {
        $hasil = match ($d['jenis']) {
            'hitung' => eksporHitungIns($pdo),
            'tabel' => eksporTabelIns($pdo, $d),
            'foto_belum_diarsip' => eksporFotoBelumIns($pdo, $d),
            'foto_unduh' => eksporFotoUnduhIns($pdo, $d),
            'foto_tandai' => eksporFotoTandaiIns($pdo, $d),
            'insjar_harian' => eksporInsJarHarianIns($pdo, $d),
            'insjar_tiang' => eksporInsJarTiangIns($pdo, $d),
            default => throw new TiangGalat(400, 'DATA_TIDAK_VALID'),
        };
    } catch (TiangGalat $e) {
        $e->kirim();
    }
    jawab(200, ['ok' => true, 'data' => $hasil]);
});

function eksporInsJarHarianIns(PDO $pdo, array $d): array
{
    $tim = $d['tim_id'] ?? null;
    $tgl = $d['tanggal'] ?? null;
    if (!is_string($tim) || $tim === '' || strlen($tim) > 80 || !is_string($tgl) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $tgl)) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    return insJarHarianDoc($pdo, $tim, $tgl);
}


/**
 * Tiang yang diinspeksi pada satu realisasi Inspeksi Jaringan, dengan acuan foto dari db_Tiang (tiang_tiang).
 * Foto tim inspeksi MENGGANTIKAN acuan tiang; waktu + nama pengganti ikut dikirim sebagai catatan di web.
 */
function eksporInsJarTiangIns(PDO $pdo, array $d): array
{
    $rid = $d['realisasi_id'] ?? null;
    if (!is_string($rid) || $rid === '' || strlen($rid) > 40) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    $q = $pdo->prepare('SELECT t.tiang_id, t.nomor_tiang, t.jam, t.hasil, t.lat, t.lng, t.segmen, t.section,
            t.ada_temuan, t.jumlah_temuan, t.tiang_realisasi_id,
            ti.foto_tiang_id, ti.foto_kepala_id, ti.foto_tiang_pada, ti.foto_kepala_pada, ti.foto_tiang_oleh, ti.foto_kepala_oleh
        FROM ins_tiang t LEFT JOIN tiang_tiang ti ON ti.tiang_id = t.tiang_id
        WHERE t.realisasi_id = ? ORDER BY t.urutan_inspeksi, t.jam, t.nomor_tiang LIMIT 500');
    $q->execute([$rid]);
    $tiang = [];
    foreach ($q->fetchAll() as $r) {
        $tiang[] = [
            'tiangId' => (string)($r['tiang_id'] ?? ''),
            'nomor' => (string)($r['nomor_tiang'] ?? ''),
            'jam' => (string)($r['jam'] ?? ''),
            'hasil' => (string)($r['hasil'] ?? ''),
            'lat' => $r['lat'] === null ? null : (float)$r['lat'],
            'lng' => $r['lng'] === null ? null : (float)$r['lng'],
            'segmen' => (string)($r['segmen'] ?? ''),
            'adaTemuan' => (string)($r['ada_temuan'] ?? '') === '1' || (int)($r['jumlah_temuan'] ?? 0) > 0,
            'foto' => [
                'TIANG' => teks($r['foto_tiang_id'] ?? null) !== '',
                'KEPALA' => teks($r['foto_kepala_id'] ?? null) !== '',
            ],
            'fotoPada' => ['TIANG' => (string)($r['foto_tiang_pada'] ?? ''), 'KEPALA' => (string)($r['foto_kepala_pada'] ?? '')],
            'fotoOleh' => ['TIANG' => (string)($r['foto_tiang_oleh'] ?? ''), 'KEPALA' => (string)($r['foto_kepala_oleh'] ?? '')],
        ];
    }
    return ['tiang' => $tiang];
}

function eksporHitungIns(PDO $pdo): array
{
    $tabel = [];
    $versi = [];
    foreach (INSPEKSI_KOLOM as $t => $kolom) {
        $ada = in_array('timestamp_update', $kolom, true);
        $r = $pdo->query('SELECT COUNT(*) AS n' . ($ada ? ', MAX(timestamp_update) AS m' : '') . " FROM $t")->fetch();
        $tabel[$t] = (int)$r['n'];
        $versi[$t] = $r['n'] . '|' . ($ada ? (string)($r['m'] ?? '') : '');
    }
    return ['tabel' => $tabel, 'versi' => $versi];
}

function eksporTabelIns(PDO $pdo, array $d): array
{
    $t = $d['tabel'] ?? null;
    if (!is_string($t) || !isset(INSPEKSI_KOLOM[$t])) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    $batas = max(1, min(EKSPOR_INS_HALAMAN_MAKS, (int)($d['batas'] ?? EKSPOR_INS_HALAMAN_MAKS)));
    $kunci = INSPEKSI_KUNCI[$t];
    $args = [];
    $kondisi = [];
    // 10 Des 2026: rekap petugas hanya butuh satu rentang tanggal; tanpa saringan ini seluruh tabel (ribuan baris ins_tiang) ditarik per halaman 500
    $dari = $d['dari'] ?? null;
    $sampai = $d['sampai'] ?? null;
    if ($dari !== null || $sampai !== null) {
        if (!is_string($dari) || !is_string($sampai) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dari) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $sampai)) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
        if (in_array('tanggal', INSPEKSI_KOLOM[$t], true)) {
            $kondisi[] = 'SUBSTR(tanggal, 1, 10) BETWEEN ? AND ?';
            $args[] = $dari;
            $args[] = $sampai;
        }
    }
    if (isset($d['kursor']) && $d['kursor'] !== null) {
        $k = json_decode((string)base64_decode((string)$d['kursor'], true), true);
        if (!is_array($k) || count($k) !== 2) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
        $kondisi[] = "(urut > ? OR (urut = ? AND $kunci > ?))";
        array_push($args, (int)$k[0], (int)$k[0], (string)$k[1]);
    }
    $syarat = $kondisi ? ' WHERE ' . implode(' AND ', $kondisi) : '';
    $q = $pdo->prepare('SELECT ' . implode(', ', INSPEKSI_KOLOM[$t]) . ", urut FROM $t$syarat ORDER BY urut, $kunci LIMIT " . ($batas + 1));
    $q->execute($args);
    $baris = $q->fetchAll();
    $kursor = null;
    if (count($baris) > $batas) {
        array_pop($baris);
        $akhir = $baris[count($baris) - 1];
        $kursor = base64_encode(json_encode([(int)$akhir['urut'], (string)$akhir[$kunci]]));
    }
    $keluar = array_map(function (array $b): array {
        $o = ['nomor' => (int)$b['urut']];
        unset($b['urut']);
        return $o + $b;
    }, $baris);
    return ['baris' => $keluar, 'kursor' => $kursor];
}

function infoFotoIns(PDO $pdo, string $pemilik, string $id): ?array
{
    $def = INSPEKSI_FOTO[$pemilik] ?? null;
    if ($def === null) return null;
    $q = $pdo->prepare("SELECT {$def['kode']} AS kode FROM {$def['tabel']} WHERE {$def['kunci']} = ?");
    $q->execute([$id]);
    $r = $q->fetch();
    return $r === false ? null : ['def' => $def, 'kode' => teks($r['kode'])];
}

function eksporFotoBelumIns(PDO $pdo, array $d): array
{
    $batas = max(1, min(EKSPOR_INS_FOTO_MAKS, (int)($d['batas'] ?? EKSPOR_INS_FOTO_MAKS)));
    $lewati = max(0, (int)($d['lewati'] ?? 0));   // foto yang gagal diarsip di putaran ini dilewati supaya tidak menghalangi yang lain
    $in = implode(', ', array_fill(0, count(INSPEKSI_FOTO), '?'));
    $q = $pdo->prepare("SELECT pemilik, pemilik_id, slot, path, sha256, bytes FROM tiang_foto WHERE diarsip_pada IS NULL AND pemilik IN ($in) ORDER BY dibuat_pada, pemilik_id, slot LIMIT $batas OFFSET $lewati");
    $q->execute(array_keys(INSPEKSI_FOTO));
    $foto = [];
    foreach ($q->fetchAll() as $r) {
        $info = infoFotoIns($pdo, $r['pemilik'], $r['pemilik_id']);
        if ($info === null) continue;   // baris induk belum / tidak ada: tidak diarsip dulu
        $foto[] = ['pemilik' => $r['pemilik'], 'id' => $r['pemilik_id'], 'slot' => $r['slot'], 'kode' => $info['kode'], 'path' => $r['path'], 'sha256' => $r['sha256'], 'bytes' => (int)$r['bytes']];
    }
    return ['foto' => $foto];
}

function fotoRowIns(PDO $pdo, array $d): array
{
    foreach (['pemilik', 'id', 'slot'] as $k) if (!is_string($d[$k] ?? null) || $d[$k] === '') throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    $q = $pdo->prepare('SELECT path, sha256, bytes FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?');
    $q->execute([$d['pemilik'], $d['id'], $d['slot']]);
    $r = $q->fetch();
    if ($r === false || !isset(INSPEKSI_FOTO[$d['pemilik']])) throw new TiangGalat(404, 'FOTO_TIDAK_ADA');
    return $r;
}

function eksporFotoUnduhIns(PDO $pdo, array $d): array
{
    $r = fotoRowIns($pdo, $d);
    $isi = @file_get_contents(fotoDirTiang() . '/' . $r['path']);
    if ($isi === false) throw new TiangGalat(404, 'FOTO_TIDAK_ADA');
    return ['data' => base64_encode($isi), 'bytes' => strlen($isi), 'sha256' => $r['sha256']];
}

function eksporFotoTandaiIns(PDO $pdo, array $d): array
{
    fotoRowIns($pdo, $d);
    $drive = $d['drive_file_id'] ?? null;
    if (!is_string($drive) || !preg_match('/^[0-9A-Za-z_-]{1,120}$/', $drive)) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    $def = INSPEKSI_FOTO[$d['pemilik']];
    $awalan = $def['slot'][$d['slot']] ?? null;
    if ($awalan === null) throw new TiangGalat(400, 'DATA_TIDAK_VALID');
    denganTransaksi($pdo, function () use ($pdo, $d, $def, $awalan, $drive): void {
        // revision TIDAK naik: foto tidak mengubah data (pelajaran tiang)
        $pdo->prepare("UPDATE {$def['tabel']} SET {$awalan}_file_id = ?, {$awalan}_link = ? WHERE {$def['kunci']} = ?")
            ->execute([$drive, 'https://drive.google.com/file/d/' . $drive . '/view', $d['id']]);
        $pdo->prepare('UPDATE tiang_foto SET drive_file_id = ?, diarsip_pada = ? WHERE pemilik = ? AND pemilik_id = ? AND slot = ?')
            ->execute([$drive, sekarangIsoTiang(), $d['pemilik'], $d['id'], $d['slot']]);
    });
    return ['ok' => true];
}
