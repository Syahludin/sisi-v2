<?php
/**
 * POST internal_inspeksi.php (khusus Apps Script, bertanda HMAC): penulisan yang dilakukan modul lain yang masih di Sheet (C4A) ke data inspeksi.
 *   { aksi: 'isi_uniqueid', temuanId, uniqueid }  -> { sama: bool }
 *       Hanya mengisi uniqueid (migrasi C4A tahap 1, tanpa c4a_id). Idempoten; sudah ada uniqueid lain = 409 UNIQUEID_SUDAH_ADA; dipakai temuan lain = 409 UNIQUEID_BENTROK.
 *   { aksi: 'tautan_c4a', temuanId, c4aId, uniqueid }  -> { sama: bool }
 *   { aksi: 'simpan_temuan_c4a', idBaris, c4aId, uniqueid, tanggal, penyulang, section, sectionId, tierInspeksi?, jenisTemuanId, nomorTiang?, segmen?, deskripsi?, koordinat?,
 *     ketTindakLanjut?, timId, userId, nama } -> { temuanId, kodeTemuan, tanggal, c4aId, uniqueid, jumlahTemuan } | { temuanId, kodeTemuan, duplikat: true }
 *       Temuan Laporan C4A: laporan tetap di Sheet (Apps Script memeriksanya dan memberi tanggal / penyulang / section), temuannya disimpan di sini.
 *   { aksi: 'ubah_temuan_c4a', temuanId, revision, userId, role, jenisTemuanId, nomorTiang?, deskripsi?, koordinat?, ketTindakLanjut } -> { temuanId, kodeTemuan, revision, temuan }
 *   { aksi: 'jembatan_ulangi' } -> { diproses, terkirim, gagal, sisa }
 *   { aksi: 'jembatan_ambil', maks } -> { grup: [{temuan_id, modul, payload}], sisa }   (jalur tarik: Apps Script menulis sendiri)
 *   { aksi: 'jembatan_selesai', grup, hasil, galat } -> { terkirim, gagal, sisa }
 *   { aksi: 'jembatan_reset', modul? } -> { direset }   (pulihkan baris GAGAL: percobaan 0, status MENUNGGU)
 *       Kirim ulang realisasi WO ROW / Yandal yang belum sampai ke Apps Script (inspeksi_jembatan.php), maks 5 percobaan.
 *       Mengisi c4a_id + uniqueid pada temuan (penghubung ke Laporan C4A di Sheet). Idempoten; tertaut ke c4a_id lain = 409 C4A_SUDAH_TERTAUT.
 */
declare(strict_types=1);
require __DIR__ . '/_lib.php';
require __DIR__ . '/inspeksi_lib.php';
require_once __DIR__ . '/inspeksi_umum.php';
require_once __DIR__ . '/inspeksi_jembatan.php';

/** Isi temuan bersama (simpan / ubah C4A): sama dengan skema temuan admin. */
const C4A_SKEMA_ISI = ['jenisTemuanId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60], 'nomorTiang' => ['t' => 'teks', 'maks' => 30], 'deskripsi' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true],
    'koordinat' => ['t' => 'koordinat'], 'ketTindakLanjut' => ['t' => 'pilihan', 'pilihan' => ['P0', 'Perlu Padam', 'Tidak Padam']],
    // 9 Des 2026 (Ketua, mockup C4A langkah 3): temuan bisa DITAUTKAN ke tiang + bagian/fasa yang bermasalah
    'tiangId' => ['t' => 'teks', 'maks' => 40], 'itemId' => ['t' => 'teks', 'maks' => 40], 'fasa' => ['t' => 'pilihan', 'pilihan' => ['R', 'S', 'T']]];

jalankan(function (): void {
    cors('POST');
    $body = wajibTandaAppsScript();
    $d = json_decode($body, true);
    if (!is_array($d) || !is_string($d['aksi'] ?? null)) galat(400, 'DATA_TIDAK_VALID');
    $pdo = db();
    try {
        $hasil = match ($d['aksi']) {
            'isi_uniqueid' => internalIsiUniqueid($pdo, $d),
            'tautan_c4a' => internalTautanC4a($pdo, $d),
            'jembatan_ulangi' => jembatanUlangi($pdo),
            // 10 Des 2026: jalur TARIK — Apps Script mengambil antrean, menulis realisasi sendiri, lalu melapor selesai
            'jembatan_ambil' => $d['maks'] ?? null ? jembatanAmbil($pdo, (int)$d['maks']) : jembatanAmbil($pdo),
            'jembatan_selesai' => jembatanSelesai($pdo, $d),
            'jembatan_reset' => jembatanReset($pdo, $d),
            'simpan_temuan_c4a' => internalSimpanTemuanC4a($pdo, $d),
            'ubah_temuan_c4a' => internalUbahTemuanC4a($pdo, $d),
            default => throw new TiangGalat(400, 'DATA_TIDAK_VALID'),
        };
    } catch (TiangGalat $e) {
        $e->kirim();
    } catch (Throwable $e) {
        // endpoint ini hanya bisa dipanggil Apps Script (bertanda). Sebabnya ditempel ke 'kode' karena kirimMysql_ hanya
        // menampilkan kode itu pada galat MYSQL_GAGAL (tanpa ini diagnosis butuh error log hPanel).
        $sebab = get_class($e) . ': ' . mb_substr($e->getMessage(), 0, 200);
        error_log('internal_inspeksi: ' . $sebab);
        jawab(500, ['ok' => false, 'kode' => 'KESALAHAN_SERVER ' . $sebab, 'galat' => $sebab]);
    }
    jawab(200, ['ok' => true, 'data' => $hasil]);
});

function internalIsiUniqueid(PDO $pdo, array $d): array
{
    $g = new KumpulGalat();
    $v = validasiTiang($d + [], ['aksi' => ['t' => 'teks', 'maks' => 20], 'temuanId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40, 'pola' => '/^[0-9A-Za-z._-]{1,40}$/'],
        'uniqueid' => ['t' => 'teks', 'wajib' => true, 'maks' => 8, 'pola' => '/^[0-9a-f]{8}$/i']], $g);
    lemparBilaAda($g);
    return denganTransaksi($pdo, function () use ($pdo, $v): array {
        $t = hartekCari($pdo, 'ins_temuan', 'temuan_id', $v['temuanId']);
        if ($t === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', $v['temuanId']);
        $uid = strtolower($v['uniqueid']);
        $ada = teks($t['uniqueid'] ?? null);
        if ($ada === $uid) return ['sama' => true];
        if ($ada !== '') throw hartekGalat('UNIQUEID_SUDAH_ADA', $ada);
        $q = $pdo->prepare('SELECT 1 FROM ins_temuan WHERE uniqueid = ?');
        $q->execute([$uid]);
        if ($q->fetchColumn()) throw hartekGalat('UNIQUEID_BENTROK', $uid);
        hartekUbah($pdo, 'ins_temuan', 'temuan_id', $v['temuanId'], ['uniqueid' => $uid, 'timestamp_update' => sekarangIsoTiang()]);
        return ['sama' => false];
    });
}

function internalTautanC4a(PDO $pdo, array $d): array
{
    $g = new KumpulGalat();
    $v = validasiTiang($d + [], ['aksi' => ['t' => 'teks', 'maks' => 20], 'temuanId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40, 'pola' => '/^[0-9A-Za-z._-]{1,40}$/'],
        'c4aId' => ['t' => 'teks', 'wajib' => true, 'maks' => 8, 'pola' => '/^[0-9a-f]{8}$/i'], 'uniqueid' => ['t' => 'teks', 'wajib' => true, 'maks' => 8, 'pola' => '/^[0-9a-f]{8}$/i']], $g);
    lemparBilaAda($g);
    return denganTransaksi($pdo, function () use ($pdo, $v): array {
        $t = hartekCari($pdo, 'ins_temuan', 'temuan_id', $v['temuanId']);
        if ($t === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', $v['temuanId']);
        $ada = teks($t['c4a_id'] ?? null);
        if ($ada === strtolower($v['c4aId']) && teks($t['uniqueid'] ?? null) === strtolower($v['uniqueid'])) return ['sama' => true];
        if ($ada !== '' && $ada !== strtolower($v['c4aId'])) throw hartekGalat('C4A_SUDAH_TERTAUT', $ada);
        hartekUbah($pdo, 'ins_temuan', 'temuan_id', $v['temuanId'], ['c4a_id' => strtolower($v['c4aId']), 'uniqueid' => strtolower($v['uniqueid']), 'timestamp_update' => sekarangIsoTiang()]);
        return ['sama' => false];
    });
}

function internalSimpanTemuanC4a(PDO $pdo, array $d): array
{
    inspeksiAksi();   // memuat pustaka temuan (insKodeTemuanAdmin, insJenisTemuan, ...)
    $v = hartekValidasi($d, ['aksi' => ['t' => 'teks', 'maks' => 30], 'idBaris' => ['t' => 'uuid', 'wajib' => true],
        'c4aId' => ['t' => 'teks', 'wajib' => true, 'maks' => 8, 'pola' => '/^[0-9a-f]{8}$/i'], 'uniqueid' => ['t' => 'teks', 'wajib' => true, 'maks' => 8, 'pola' => '/^[0-9a-f]{8}$/i'],
        'tanggal' => ['t' => 'teks', 'wajib' => true, 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'penyulang' => ['t' => 'teks', 'wajib' => true, 'maks' => 80],
        'section' => ['t' => 'teks', 'maks' => 80], 'sectionId' => ['t' => 'teks', 'maks' => 60], 'tierInspeksi' => ['t' => 'pilihan', 'pilihan' => INSJAR_TIER], 'segmen' => ['t' => 'teks', 'maks' => 60],
        'timId' => ['t' => 'teks', 'maks' => 40], 'userId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40], 'nama' => ['t' => 'teks', 'maks' => 120]] + C4A_SKEMA_ISI);
    $p = ['userId' => $v['userId'], 'timId' => $v['timId'] ?? '', 'timNama' => $v['nama'] ?? ''];
    return denganTransaksi($pdo, function () use ($pdo, $v, $p): array {
        $ada = hartekCari($pdo, 'ins_temuan', 'temuan_id', $v['idBaris']);
        if ($ada !== null) {
            if (teks($ada['c4a_id'] ?? null) !== strtolower($v['c4aId'])) throw hartekGalat('ID_DIPAKAI', $v['idBaris']);
            return ['temuanId' => (string)$ada['temuan_id'], 'kodeTemuan' => teks($ada['kode_temuan']), 'duplikat' => true];
        }
        $q = $pdo->prepare('SELECT 1 FROM ins_temuan WHERE uniqueid = ?');
        $q->execute([strtolower($v['uniqueid'])]);
        if ($q->fetchColumn()) throw hartekGalat('UNIQUEID_BENTROK', $v['uniqueid']);
        $tier = $v['tierInspeksi'] ?? '';
        $jenis = insJenisTemuan($pdo, $v['jenisTemuanId'], 'Jaringan', $tier);
        $k = insKodeTemuanAdmin($pdo, $v['tanggal'], $v['penyulang']);
        $ulp = hartekUlp($pdo);
        hartekSimpan($pdo, 'ins_temuan', hartekAuditKolom([
            'kode_header' => $k['kodeHeader'], 'kode_realisasi' => $k['kodeRealisasi'], 'kode_temuan' => $k['kodeTemuan'], 'tanggal' => $v['tanggal'], 'hari' => hartekNamaHari($v['tanggal']),
            'ulp' => $ulp['nama'], 'tim' => $p['timNama'], 'objek_inspeksi' => 'Jaringan', 'tier_inspeksi' => $tier, 'penyulang' => $v['penyulang'], 'tier' => '', 'section' => $v['section'] ?? '',
            'segmen' => $v['segmen'] ?? '', 'nomor_tiang' => insNomorTiang($v['nomorTiang'] ?? null), 'jenis_temuan' => $jenis['nama'], 'deskripsi' => $v['deskripsi'] ?? '',
            'koordinat' => hartekTeksKoordinat($v['koordinat'] ?? null), 'lat' => $v['koordinat']['lat'] ?? null, 'lng' => $v['koordinat']['lng'] ?? null, 'status' => INSJAR_STATUS_TEMUAN,
            'sumber' => 'ADMIN', 'temuan_id' => $v['idBaris'], 'jenis_temuan_id' => $jenis['jenisTemuanId'], 'section_id' => $v['sectionId'] ?? '', 'realisasi_id' => '', 'header_id' => '',
            'tim_id' => $p['timId'], 'no_gardu' => '', 'gardu_id' => '', 'keterangan_tindak_lanjut' => $v['ketTindakLanjut'] ?? '', 'c4a_id' => strtolower($v['c4aId']), 'uniqueid' => strtolower($v['uniqueid']),
            // 9 Des 2026 (Ketua): tautan temuan C4A ke tiang + bagian/fasa yang bermasalah (mockup langkah 3)
            'tiang_id' => $v['tiangId'] ?? '', 'item_id' => $v['itemId'] ?? '', 'fasa' => $v['fasa'] ?? '',
        ], $p, sekarangIsoTiang()));
        hartekAudit($pdo, $p, 'C4A_TEMUAN', $k['kodeTemuan'], $jenis['nama']);
        $q = $pdo->prepare('SELECT COUNT(*) FROM ins_temuan WHERE c4a_id = ?');
        $q->execute([strtolower($v['c4aId'])]);
        return ['temuanId' => $v['idBaris'], 'kodeTemuan' => $k['kodeTemuan'], 'tanggal' => $v['tanggal'], 'c4aId' => strtolower($v['c4aId']), 'uniqueid' => strtolower($v['uniqueid']), 'jumlahTemuan' => (int)$q->fetchColumn()];
    });
}

function internalUbahTemuanC4a(PDO $pdo, array $d): array
{
    inspeksiAksi();
    $v = hartekValidasi($d, ['aksi' => ['t' => 'teks', 'maks' => 30], 'temuanId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0],
        'userId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40], 'role' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => ['ADMIN', 'SUPER']]] + C4A_SKEMA_ISI);
    if (!isset($v['ketTindakLanjut'])) throw hartekGalat('FIELD_WAJIB', 'ketTindakLanjut');
    $p = ['userId' => $v['userId'], 'timId' => '', 'timNama' => ''];
    return denganTransaksi($pdo, function () use ($pdo, $v, $p): array {
        $t = hartekCari($pdo, 'ins_temuan', 'temuan_id', $v['temuanId']);
        if ($t === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', $v['temuanId']);
        if (teks($t['sumber'] ?? null) !== 'ADMIN' || teks($t['c4a_id'] ?? null) === '') throw hartekGalat('AKSES_DITOLAK', 'hanya temuan admin C4A');
        if (teks($t['dibuat_oleh'] ?? null) !== $v['userId'] && $v['role'] !== 'SUPER') throw hartekGalat('BUKAN_MILIK_ANDA', $v['temuanId']);
        insCekTemuanBolehDiubah($t);
        if ((int)$t['revision'] !== (int)$v['revision']) throw hartekGalat('KONFLIK_REVISION', $v['temuanId']);
        $jenis = insJenisTemuan($pdo, $v['jenisTemuanId'], 'Jaringan', teks($t['tier_inspeksi']) !== '' ? teks($t['tier_inspeksi']) : teks($t['tier']));
        $u = ['jenis_temuan' => $jenis['nama'], 'jenis_temuan_id' => $jenis['jenisTemuanId'], 'nomor_tiang' => insNomorTiang($v['nomorTiang'] ?? null), 'deskripsi' => $v['deskripsi'] ?? '',
            'koordinat' => hartekTeksKoordinat($v['koordinat'] ?? null), 'lat' => $v['koordinat']['lat'] ?? null, 'lng' => $v['koordinat']['lng'] ?? null,
            'keterangan_tindak_lanjut' => $v['ketTindakLanjut'], 'timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $v['userId']];
        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $v['temuanId'], $u, (int)$v['revision']);
        hartekAudit($pdo, $p, 'C4A_TEMUAN_UBAH', teks($t['kode_temuan']), $jenis['nama'] . ' · ' . $v['ketTindakLanjut']);
        return ['temuanId' => $v['temuanId'], 'kodeTemuan' => teks($t['kode_temuan']), 'revision' => $rev, 'temuan' => insTemuanKeHp($pdo, hartekCari($pdo, 'ins_temuan', 'temuan_id', $v['temuanId']))];
    });
}
