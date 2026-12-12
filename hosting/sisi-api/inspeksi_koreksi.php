<?php
/**
 * Koreksi Data (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md Task 10): admin mengoreksi baris tabel ins_* lewat web,
 * menggantikan mengedit Sheet salinan (yang ditimpa tarikan 10 menit). Hanya kolom di KOREKSI_KOLOM_AMAN yang ada di tabel itu; foto, id (kecuali tim_id),
 * revision, dan waktu tidak pernah boleh. Tiap koreksi menaikkan revision, mengisi timestamp_update (tarikan membawanya), dan tercatat di tiang_audit
 * (aksi KOREKSI, objek "<tabel>:<kunci>", detail JSON {alasan, perubahan: {kolom: {lama, baru}}}).
 * Daftar kolom aman awal; dikonfirmasi dengan contoh koreksi dari Master Guswan sebelum production.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/inspeksi_umum.php';

// 10 Des 2026 (Ketua): admin hanya mengisi NAMA tim; tim_id menyesuaikan sendiri dari master db_Tim saat ditulis (bukan kolom koreksi)
const KOREKSI_KOLOM_AMAN = ['status', 'tanggal', 'penyulang', 'section', 'no_gardu', 'jumlah', 'jumlah_pekerjaan', 'koordinat', 'deskripsi', 'tim'];
const KOREKSI_WAJIB = ['status', 'tanggal', 'tim'];
const KOREKSI_CARI = ['kode_header', 'kode_temuan', 'kode_tl', 'kode_pg', 'kode_pekerjaan', 'kode_material', 'kode_realisasi', 'kode_pengukuran', 'kode_grounding', 'kode_pemerataan',
    'penyulang', 'section', 'no_gardu', 'tim', 'deskripsi'];
const KOREKSI_HALAMAN = 20;

function koreksiWajibAdmin(array $tiket): array
{
    return insWajibAdmin($tiket);
}

/** Kolom yang boleh dikoreksi di [$tabel] (urutan = KOREKSI_KOLOM_AMAN). */
function koreksiKolomBoleh(string $tabel): array
{
    // jumlah_pekerjaan di ins_temuan = hitungan sistem; hanya di pekerjaan Hartek ia isian
    return array_values(array_filter(KOREKSI_KOLOM_AMAN, fn ($k) => in_array($k, INSPEKSI_KOLOM[$tabel], true) && ($k !== 'jumlah_pekerjaan' || $tabel === 'ins_hartek_pekerjaan')));
}

function koreksiTabelSah(string $tabel): string
{
    if (!isset(INSPEKSI_KOLOM[$tabel])) throw hartekGalat('DATA_TIDAK_VALID', 'tabel');
    return $tabel;
}

function aksiGetKoreksiTabel(array $data, array $tiket): array
{
    koreksiWajibAdmin($tiket);
    $hasil = [];
    foreach (array_keys(INSPEKSI_KOLOM) as $t) $hasil[] = ['nama' => $t, 'kunci' => INSPEKSI_KUNCI[$t], 'kolomBoleh' => koreksiKolomBoleh($t)];
    return ['tabel' => $hasil];
}

/** Baris DB -> baris jawaban: NULL = teks kosong, `urut` tetap ikut (urutan terbaru). */
function koreksiBaris(array $r): array
{
    return array_map(fn ($v) => $v === null ? '' : $v, $r);
}

function aksiCariKoreksi(array $data, array $tiket): array
{
    koreksiWajibAdmin($tiket);
    $d = hartekValidasi($data, ['tabel' => ['t' => 'teks', 'wajib' => true, 'maks' => 40], 'cari' => ['t' => 'teks', 'maks' => 80], 'status' => ['t' => 'teks', 'maks' => 60],
        'tanggal' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'halaman' => ['t' => 'angka', 'min' => 1, 'max' => 100000, 'bulat' => true]]);
    $tabel = koreksiTabelSah($d['tabel']);
    $kolom = INSPEKSI_KOLOM[$tabel];
    $kunci = INSPEKSI_KUNCI[$tabel];
    $where = [];
    $nilai = [];
    if (($d['cari'] ?? '') !== '') {
        $cocok = array_values(array_filter(KOREKSI_CARI, fn ($k) => in_array($k, $kolom, true)));
        if (in_array($kunci, $kolom, true)) $cocok[] = $kunci;
        $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], strtolower($d['cari'])) . '%';
        $where[] = '(' . implode(' OR ', array_map(fn ($k) => "LOWER($k) LIKE ? ESCAPE '\\'", $cocok)) . ')';
        foreach ($cocok as $_) $nilai[] = $like;
    }
    if (isset($d['status']) && in_array('status', $kolom, true)) { $where[] = 'status = ?'; $nilai[] = $d['status']; }
    if (isset($d['tanggal']) && in_array('tanggal', $kolom, true)) { $where[] = 'tanggal LIKE ?'; $nilai[] = $d['tanggal'] . '%'; }
    $sql = ' FROM ' . $tabel . ($where ? ' WHERE ' . implode(' AND ', $where) : '');
    $pdo = db();
    $q = $pdo->prepare('SELECT COUNT(*)' . $sql);
    $q->execute($nilai);
    $total = (int)$q->fetchColumn();
    $halaman = (int)($d['halaman'] ?? 1);
    $q = $pdo->prepare('SELECT *' . $sql . ' ORDER BY urut DESC LIMIT ' . KOREKSI_HALAMAN . ' OFFSET ' . (($halaman - 1) * KOREKSI_HALAMAN));
    $q->execute($nilai);
    return ['tabel' => $tabel, 'kunci' => $kunci, 'kolomBoleh' => koreksiKolomBoleh($tabel), 'total' => $total, 'halaman' => $halaman, 'perHalaman' => KOREKSI_HALAMAN,
        'baris' => array_map('koreksiBaris', $q->fetchAll())];
}

/** Nilai baru satu kolom -> nilai simpan (NULL = kosong) + kolom turunan. Salah = 422 lewat hartekValidasi / kolom wajib. */
function koreksiNilai(string $kolom, $v, array $kolomTabel): array
{
    $v = is_string($v) ? trim($v) : $v;
    if ($v === '' || $v === null) {
        if (in_array($kolom, KOREKSI_WAJIB, true)) throw new TiangGalat(422, 'DATA_TIDAK_VALID', [['field' => $kolom, 'pesan' => 'Tidak boleh dikosongkan.']]);
        return $kolom === 'koordinat' && in_array('lat', $kolomTabel, true) ? ['koordinat' => null, 'lat' => null, 'lng' => null] : [$kolom => null];
    }
    if ($kolom === 'tanggal') return [$kolom => hartekValidasi([$kolom => $v], [$kolom => ['t' => 'teks', 'wajib' => true, 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/']])[$kolom]];
    if ($kolom === 'jumlah' || $kolom === 'jumlah_pekerjaan') return [$kolom => hartekValidasi([$kolom => $v], [$kolom => ['t' => 'angka', 'wajib' => true, 'min' => 0, 'max' => 999999]])[$kolom]];
    if ($kolom === 'koordinat') {
        $k = hartekValidasi(['koordinat' => $v], ['koordinat' => ['t' => 'koordinat', 'wajib' => true]])['koordinat'];
        $u = ['koordinat' => hartekTeksKoordinat($k)];
        if (in_array('lat', $kolomTabel, true)) { $u['lat'] = $k['lat']; $u['lng'] = $k['lng']; }
        return $u;
    }
    if ($kolom === 'deskripsi') return [$kolom => hartekValidasi([$kolom => $v], [$kolom => ['t' => 'teks', 'wajib' => true, 'maks' => 2000, 'multiBaris' => true]])[$kolom]];
    return [$kolom => hartekValidasi([$kolom => $v], [$kolom => ['t' => 'teks', 'wajib' => true, 'maks' => 120]])[$kolom]];
}

/** [id, nama baku] tim dari nama (master db_Tim, tanpa beda huruf besar-kecil / spasi ganda). Tidak ada di master = TIM_TIDAK_DIKENAL. */
function koreksiTimId(PDO $pdo, string $nama): array
{
    $cari = mb_strtolower(preg_replace('/\s+/', ' ', trim($nama)));
    foreach (hartekMasterSemua($pdo, 'db_Tim') as $r) {
        $n = mb_strtolower(preg_replace('/\s+/', ' ', trim((string)($r['nama'] ?? ''))));
        if ($n !== '' && $n === $cari && trim((string)($r['tim_id'] ?? '')) !== '') return [trim((string)$r['tim_id']), trim((string)$r['nama'])];
    }
    throw new TiangGalat(422, 'TIM_TIDAK_DIKENAL', [['field' => 'tim', 'pesan' => 'Nama tim tidak ada di master tim.']]);
}

function koreksiSama($lama, $baru): bool
{
    if ($lama === null || $lama === '') return $baru === null || $baru === '';
    if ($baru === null) return false;
    return is_numeric($lama) && is_numeric($baru) ? (float)$lama === (float)$baru : (string)$lama === (string)$baru;
}

function aksiSimpanKoreksi(array $data, array $tiket): array
{
    $p = koreksiWajibAdmin($tiket);
    $d = hartekValidasi(array_diff_key($data, ['perubahan' => 1]), ['tabel' => ['t' => 'teks', 'wajib' => true, 'maks' => 40], 'kunci' => ['t' => 'teks', 'wajib' => true, 'maks' => 40],
        'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0], 'alasan' => ['t' => 'teks', 'wajib' => true, 'maks' => 300, 'multiBaris' => true]]);
    if (mb_strlen(trim($d['alasan'])) < 5) throw new TiangGalat(422, 'DATA_TIDAK_VALID', [['field' => 'alasan', 'pesan' => 'Alasan minimal 5 karakter.']]);
    $tabel = koreksiTabelSah($d['tabel']);
    $ubah = $data['perubahan'] ?? null;
    if (!is_array($ubah) || ($ubah && array_is_list($ubah)) || !$ubah) throw hartekGalat('FIELD_WAJIB', 'perubahan');
    $boleh = koreksiKolomBoleh($tabel);
    foreach (array_keys($ubah) as $k) if (!in_array($k, $boleh, true)) throw hartekGalat('KOLOM_TIDAK_BOLEH', (string)$k);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p, $tabel, $ubah): array {
        $r = hartekCari($pdo, $tabel, INSPEKSI_KUNCI[$tabel], $d['kunci']);
        if ($r === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', $tabel);
        if ((int)$r['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['kunci']);
        $set = [];
        $catat = [];
        foreach ($ubah as $kolom => $nilai) {
            foreach (koreksiNilai($kolom, $nilai, INSPEKSI_KOLOM[$tabel]) as $k => $v) $set[$k] = $v;
            if (!koreksiSama($r[$kolom] ?? null, $set[$kolom] ?? null)) $catat[$kolom] = ['lama' => $r[$kolom] ?? '', 'baru' => $set[$kolom] ?? ''];
        }
        // tim_id ikut nama tim: dicatat di audit sebagai perubahan turunan
        if (isset($set['tim']) && $set['tim'] !== null && in_array('tim_id', INSPEKSI_KOLOM[$tabel], true)) {
            [$set['tim_id'], $namaBaku] = koreksiTimId($pdo, (string)$set['tim']);
            $set['tim'] = $namaBaku;   // nama ditulis persis seperti master
            if (!koreksiSama($r['tim'] ?? null, $set['tim'])) $catat['tim'] = ['lama' => $r['tim'] ?? '', 'baru' => $set['tim']]; else unset($catat['tim']);
            if (!koreksiSama($r['tim_id'] ?? null, $set['tim_id'])) $catat['tim_id'] = ['lama' => $r['tim_id'] ?? '', 'baru' => $set['tim_id']];
        }
        if (!$catat) throw hartekGalat('TIDAK_ADA_PERUBAHAN', $tabel);
        $set['timestamp_update'] = sekarangIsoTiang();
        $set['diubah_oleh'] = $p['userId'];
        hartekUbah($pdo, $tabel, INSPEKSI_KUNCI[$tabel], $d['kunci'], $set, (int)$d['revision']);
        hartekAudit($pdo, $p, 'KOREKSI', $tabel . ':' . $d['kunci'], json_encode(['alasan' => trim($d['alasan']), 'perubahan' => $catat], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        return ['baris' => koreksiBaris(hartekCari($pdo, $tabel, INSPEKSI_KUNCI[$tabel], $d['kunci']))];
    });
}

/** Riwayat koreksi satu baris, terbaru dulu. */
function aksiGetRiwayatKoreksi(array $data, array $tiket): array
{
    koreksiWajibAdmin($tiket);
    $d = hartekValidasi($data, ['tabel' => ['t' => 'teks', 'wajib' => true, 'maks' => 40], 'kunci' => ['t' => 'teks', 'wajib' => true, 'maks' => 40]]);
    $tabel = koreksiTabelSah($d['tabel']);
    $q = db()->prepare('SELECT waktu, user_id, detail FROM tiang_audit WHERE aksi = ? AND objek = ? ORDER BY id DESC LIMIT 100');
    $q->execute(['KOREKSI', $tabel . ':' . $d['kunci']]);
    $riwayat = [];
    foreach ($q->fetchAll() as $r) {
        $x = json_decode((string)$r['detail'], true) ?: [];
        $riwayat[] = ['waktu' => (string)$r['waktu'], 'oleh' => (string)$r['user_id'], 'alasan' => (string)($x['alasan'] ?? ''), 'perubahan' => (object)($x['perubahan'] ?? [])];
    }
    return ['riwayat' => $riwayat];
}

return [
    'getKoreksiTabel' => ['menu' => 'OPS_KOREKSI_DATA', 'ubah' => false, 'fn' => 'aksiGetKoreksiTabel'],
    'cariKoreksi' => ['menu' => 'OPS_KOREKSI_DATA', 'ubah' => false, 'fn' => 'aksiCariKoreksi'],
    'getRiwayatKoreksi' => ['menu' => 'OPS_KOREKSI_DATA', 'ubah' => false, 'fn' => 'aksiGetRiwayatKoreksi'],
    'simpanKoreksi' => ['menu' => 'OPS_KOREKSI_DATA', 'ubah' => true, 'fn' => 'aksiSimpanKoreksi'],
];
