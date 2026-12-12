<?php
/**
 * Aksi inspeksi per tiang (Inspeksi Jaringan, petugas tim INSPEKSI_JARINGAN) di inspeksi.php.
 * Rencana: docs/superpowers/plans/2026-12-02-inspeksi-tiang-realisasi-tugas.md tahap C; aturan: spec 2026-12-01-realisasi-tiang-design.md
 * (v19-v27). Tabel: ins_tiang (satu baris per tanggal + tiang + penyulang + tier), ins_tiang_item (Papan Periksa Tier 1), ins_tiang_suhu (Tier 2),
 * temuan otomatis ke ins_temuan (kode <realisasi>-TJR.nnn). Simpan ulang dengan kunci sama = menimpa (kode tetap bila temuannya sama).
 * Panjang realisasi TIDAK dihitung di sini: km akhir (insHeaderUbah) hanya menandai status_panjang = MENUNGGU, Apps Script (0713_InsJar_Panjang.js) menghitungnya.
 * 4 Des 2026 (rilis R1, keputusan Ketua K7, K12-K16): km kendaraan per tanggal + tim + Tier. Aksi simpanKmTier dan tabel ins_jar_km sudah dicabut (H11).
 * 4 Des 2026 (malam, keputusan Ketua K18-K26, rencana 4A): km pindah ke header ins_jar_header (SATU header per Tier, kolom tier). simpanInspeksiTiang
 * TIDAK membuat header lagi: tanpa header Tier itu ber-km awal = KM_AWAL_BELUM_ADA (K21); koordinat header diisi server dari tiang pertama / terakhir (K25);
 * km akhir (insHeaderUbah) menutup header lewat tiangInsTutupHeader. Tiang "Tidak ditemukan" ikut Tier kerja (Q1, mengubah v22-1).
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/inspeksi_umum.php';

const TIANG_INS_HASIL = ['BAIK', 'PERLU_PERBAIKAN', 'TIDAK_DITEMUKAN'];
const TIANG_INS_STATUS_ITEM = ['BAIK', 'ADA_TEMUAN', 'TIDAK_DICEK'];
const TIANG_INS_KOMPONEN = ['ISOLATOR', 'ARRESTER', 'SWITCHING', 'SAMBUNGAN', 'JOINT'];
/** item_id temuan Tier 2 menurut komponen + fasa (aturan v21 B): supaya temuan Tier 2 tampil terkunci di Papan Periksa Tier 1. */
const TIANG_INS_ITEM_SUHU = [
    'ISOLATOR' => ['R' => '01', 'S' => '02', 'T' => '03'], 'ARRESTER' => ['R' => '14', 'S' => '19', 'T' => '20'],
    'SAMBUNGAN' => ['R' => '11', 'S' => '12', 'T' => '13'], 'JOINT' => ['R' => '11', 'S' => '12', 'T' => '13'], 'SWITCHING' => ['R' => '15', 'S' => '21', 'T' => '22'],
];

function tiangInsWajibPetugas(array $tiket): array
{
    return insWajibPetugas($tiket, 'INSPEKSI_JARINGAN');
}

function tiangInsTierAngka(string $tier): string
{
    return $tier === 'Tier 2' ? '2' : '1';
}

function tiangInsYa($v): bool
{
    return in_array(strtoupper(trim((string)$v)), ['YA', 'TRUE', '1'], true) || $v === true;
}

/* ===== master dari salinan ===== */

/** item_id => baris db_Checklist_Tiang aktif. */
function tiangInsChecklist(PDO $pdo): array
{
    $h = [];
    foreach (hartekMasterSemua($pdo, 'db_Checklist_Tiang') as $r) {
        $id = teks($r['item_id'] ?? null);
        if ($id === '' || !hartekAktif($r['aktif'] ?? null)) continue;
        $h[$id] = $r;
    }
    return $h;
}

/** jenis_temuan_id => jenis temuan Jaringan aktif dengan kelompok Papan Periksa. */
function tiangInsJenis(PDO $pdo): array
{
    $h = [];
    foreach (hartekMasterSemua($pdo, 'db_Jenis_Temuan') as $r) {
        $id = teks($r['jenis_temuan_id'] ?? null);
        if ($id === '' || !hartekAktif($r['aktif'] ?? null) || teks($r['jenis_temuan'] ?? null) === '') continue;
        $obj = array_map('strtolower', insKriteriaMaster($r['objek_inspeksi'] ?? null, INSPEKSI_OBJEK));
        if (!in_array('jaringan', $obj, true)) continue;
        $h[$id] = [
            'jenisTemuanId' => $id, 'nama' => trim((string)$r['jenis_temuan']), 'kelompok' => teks($r['kelompok_checklist'] ?? null),
            'item' => array_values(array_filter(array_map('trim', preg_split('/[;,|&]+/', teks($r['item_checklist'] ?? null)) ?: []), fn ($x) => $x !== '')),
            'tier' => teks($r['tier'] ?? null), 'pakaiJumlah' => tiangInsYa($r['pakai_jumlah'] ?? null), 'satuan' => teks($r['satuan'] ?? null),
        ];
    }
    return $h;
}

function aksiGetMasterInspeksiTiang(array $d, array $tiket): array
{
    tiangInsWajibPetugas($tiket);
    $pdo = db();
    $urut = function (array $a): array { usort($a, fn ($x, $y) => (hartekUrutNum($x['urutan'] ?? null) <=> hartekUrutNum($y['urutan'] ?? null))); return $a; };
    $checklist = [];
    foreach ($urut(array_values(tiangInsChecklist($pdo))) as $r) {
        $checklist[] = ['itemId' => teks($r['item_id']), 'kelompok' => teks($r['kelompok']), 'subKelompok' => teks($r['sub_kelompok'] ?? null), 'label' => teks($r['label']),
            'fasa' => teks($r['fasa'] ?? null), 'fasaNama' => teks($r['fasa_nama'] ?? null), 'perluPeralatan' => teks($r['perlu_peralatan'] ?? null), 'tier' => teks($r['tier'] ?? null),
            'dipakaiBersama' => tiangInsYa($r['dipakai_bersama'] ?? null)];
    }
    $batas = [];
    foreach (hartekMasterSemua($pdo, 'db_Batas_Suhu') as $r) {
        if (!hartekAktif($r['aktif'] ?? null)) continue;
        $batas[] = ['komponen' => teks($r['komponen']), 'nama' => teks($r['nama_komponen'] ?? null), 'perluPeralatan' => teks($r['perlu_peralatan'] ?? null),
            'dtWaspadaC' => (float)($r['dt_waspada_c'] ?? 10), 'dtKritisC' => (float)($r['dt_kritis_c'] ?? 25), 'jenisTemuanId' => teks($r['jenis_temuan_id'] ?? null)];
    }
    $sambungan = [];
    foreach ($urut(hartekMasterSemua($pdo, 'db_Jenis_Sambungan')) as $r) {
        if (!hartekAktif($r['aktif'] ?? null) || teks($r['jenis_sambungan_id'] ?? null) === '') continue;
        $sambungan[] = ['jenisSambunganId' => teks($r['jenis_sambungan_id']), 'lokasi' => teks($r['lokasi']), 'nama' => teks($r['nama'])];
    }
    return ['checklist' => $checklist, 'jenisTemuan' => array_values(tiangInsJenis($pdo)), 'batasSuhu' => $batas, 'jenisSambungan' => $sambungan, 'tier' => INSJAR_TIER];
}

/* ===== header + realisasi ===== */

/**
 * Header hari ini milik tim untuk Tier itu (AKTIF, kolom tier = $tier); null bila belum ada. TIDAK membuat header (K21: header dibuat HP lewat buatHeaderInsJar
 * bersama km awalnya).
 */
function tiangInsHeaderHariIni(PDO $pdo, array $p, string $tier): ?array
{
    $q = $pdo->prepare('SELECT * FROM ins_jar_header WHERE tim_id = ? ORDER BY urut');
    $q->execute([$p['timId']]);
    foreach ($q->fetchAll() as $h) {
        if (hartekTanggal($pdo, $h, INSJAR_HEADER['tanggalAwalan']) === hartekHariIni() && teks($h['status']) === 'AKTIF' && teks($h['tier'] ?? null) === $tier) return $h;
    }
    return null;
}

/** Realisasi penyulang + tier pada header (dibuat saat simpan pertama, aturan v19-5 / v22-1). Dipanggil DI DALAM transaksi. */
function tiangInsRealisasi(PDO $pdo, array $hdr, array $p, string $penyulang, string $section, string $tier): array
{
    $q = $pdo->prepare('SELECT * FROM ins_jar_realisasi WHERE header_id = ? ORDER BY urut');
    $q->execute([(string)$hdr['header_id']]);
    foreach ($q->fetchAll() as $r) {
        if (trim((string)$r['penyulang']) === $penyulang && trim((string)($r['tier'] ?? '')) === $tier) return $r;
    }
    $lok = insLokasiJaringan($pdo, $penyulang, $section, false);
    $awalan = $hdr['kode_header'] . '-PNY.';
    $kode = $awalan . hartekUrutKode($pdo, 'ins_jar_realisasi', 'kode_realisasi', $awalan);
    $id = uuidV4();
    hartekSimpan($pdo, 'ins_jar_realisasi', hartekAuditKolom([
        'kode_header' => $hdr['kode_header'], 'kode_realisasi' => $kode, 'tanggal' => hartekTanggal($pdo, $hdr, INSJAR_HEADER['tanggalAwalan']), 'hari' => $hdr['hari'], 'ulp' => $hdr['ulp'],
        'tim' => $hdr['tim'], 'penyulang' => $lok['penyulang'], 'tier' => $tier, 'section' => $lok['section'], 'total_tiang' => 0, 'jumlah_temuan' => 0,
        'km_awal' => ($hdr['km_awal'] ?? '') === '' ? null : $hdr['km_awal'],   // salinan km awal header Tier ini (dibaca Laporan Utama dan 0713)
        'realisasi_id' => $id, 'header_id' => $hdr['header_id'], 'tim_id' => $p['timId'],
    ], $p, sekarangIsoTiang()));
    hartekAudit($pdo, $p, 'INSJAR_REALISASI_SIMPAN', $kode, $lok['penyulang'] . ' ' . $tier);
    return hartekCari($pdo, 'ins_jar_realisasi', 'realisasi_id', $id);
}

/* ===== temuan terbuka (kunci temuan dobel, aturan v19) ===== */

function tiangInsTemuanTerbukaSql(): string
{
    return "COALESCE(status_wo, '') NOT IN ('SELESAI', 'BATAL') AND COALESCE(status, '') NOT IN ('Selesai', 'BATAL')";
}

/** Temuan terbuka satu tiang (semua penyulang). */
function tiangInsTemuanTerbuka(PDO $pdo, string $tiangId): array
{
    $q = $pdo->prepare('SELECT * FROM ins_temuan WHERE tiang_id = ? AND ' . tiangInsTemuanTerbukaSql() . ' ORDER BY urut');
    $q->execute([$tiangId]);
    return $q->fetchAll();
}

/** Apakah temuan terbuka [$t] menghalangi (item, jenis) di penyulang ini: kelompok dipakai bersama = tanpa penyulang. */
function tiangInsKunciSama(array $t, string $itemId, string $jenisId, string $penyulang, bool $bersama): bool
{
    if (teks($t['item_id'] ?? null) !== $itemId || teks($t['jenis_temuan_id'] ?? null) !== $jenisId) return false;
    return $bersama || trim((string)$t['penyulang']) === $penyulang;
}

function aksiGetTemuanTerbukaTiang(array $data, array $tiket): array
{
    tiangInsWajibPetugas($tiket);
    $ids = $data['tiangIds'] ?? null;
    if (!is_array($ids) || count($ids) > 300) throw hartekGalat('DATA_TIDAK_VALID', 'tiangIds');
    $pdo = db();
    $hasil = [];
    foreach ($ids as $id) {
        if (!is_string($id) || $id === '' || strlen($id) > 40) throw hartekGalat('DATA_TIDAK_VALID', 'tiangIds');
        foreach (tiangInsTemuanTerbuka($pdo, $id) as $t) {
            $hasil[] = ['temuanId' => (string)$t['temuan_id'], 'kodeTemuan' => teks($t['kode_temuan']), 'tiangId' => $id, 'penyulang' => teks($t['penyulang']), 'itemId' => teks($t['item_id']),
                'jenisTemuanId' => teks($t['jenis_temuan_id']), 'jenisTemuan' => teks($t['jenis_temuan']), 'jumlah' => (float)($t['jumlah'] ?? 1), 'fasa' => teks($t['fasa']),
                'statusWo' => teks($t['status_wo']), 'status' => teks($t['status']), 'tanggal' => teks($t['tanggal']), 'tim' => teks($t['tim']), 'tingkatSuhu' => teks($t['tingkat_suhu'])];
        }
    }
    return ['temuan' => $hasil];
}

/* ===== simpan inspeksi satu tiang ===== */

const TIANG_INS_SKEMA = [
    'idLokal' => ['t' => 'uuid', 'wajib' => true], 'tiangId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40], 'nomorTiang' => ['t' => 'teks', 'maks' => 30],
    'penyulang' => ['t' => 'teks', 'wajib' => true, 'maks' => 80], 'section' => ['t' => 'teks', 'maks' => 80], 'segmen' => ['t' => 'teks', 'maks' => 60],
    'sectionId' => ['t' => 'teks', 'maks' => 40], 'segmenId' => ['t' => 'teks', 'maks' => 40],
    'tier' => ['t' => 'pilihan', 'pilihan' => INSJAR_TIER, 'wajib' => true], 'hasil' => ['t' => 'pilihan', 'pilihan' => TIANG_INS_HASIL, 'wajib' => true],
    'urutanJalur' => ['t' => 'angka', 'bulat' => true, 'min' => 0, 'max' => 99999], 'koordinat' => ['t' => 'koordinat'],
    'akurasiM' => ['t' => 'angka', 'min' => 0, 'max' => 100000], 'sumberKoordinat' => ['t' => 'pilihan', 'pilihan' => ['GPS', 'PETA', 'ASET']],
    'keterangan' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true], 'alasanTidakDitemukan' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true],
    'statusVerifikasiTiang' => ['t' => 'teks', 'maks' => 30], 'penghubung' => ['t' => 'bool'], 'adaPerubahanData' => ['t' => 'bool'],
    'indukTiangId' => ['t' => 'teks', 'maks' => 40], 'indukStatus' => ['t' => 'teks', 'maks' => 40],
    'bebanA' => ['t' => 'angka', 'min' => 0, 'max' => 100000], 'tanpaSambungan' => ['t' => 'bool'], 'alatUkur' => ['t' => 'teks', 'maks' => 60],
    'arresterDiukur' => ['t' => 'bool'], 'switchingDiukur' => ['t' => 'bool'],
    // 3 Des 2026 (aturan offline H4): foto dikirim terpisah lewat unggahFotoInspeksiTiang dengan idLokal yang sama; data boleh tanpa foto
    'fotoMenyusul' => ['t' => 'bool'],
    // 11 Des 2026: Tier 1 mode baru (HP): kiriman butuh foto tiang + konstruksi yang diganti HARI INI lewat kirimFotoTiangPetugas (APK lama tidak mengirim penanda ini)
    'wajibFotoTerbaru' => ['t' => 'bool'],
];

/** 11 Des 2026: foto tiang DAN foto konstruksi tiang ini terakhir diganti hari ini (WIB)? Penanda waktu = UTC ISO dari kirimFotoTiangPetugas. */
function tiangFotoTerbaruHariIni(PDO $pdo, string $tiangId): bool
{
    $q = $pdo->prepare('SELECT foto_tiang_pada, foto_kepala_pada FROM tiang_tiang WHERE tiang_id = ? AND aktif = 1');
    $q->execute([$tiangId]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    if (!$r) return false;
    $hariIni = hartekHariIni();
    foreach (['foto_tiang_pada', 'foto_kepala_pada'] as $kol) {
        $pada = teks($r[$kol] ?? null);
        if ($pada === '') return false;
        try {
            $hari = (new DateTimeImmutable($pada))->setTimezone(new DateTimeZone('Asia/Jakarta'))->format('Y-m-d');
        } catch (Throwable $e) {
            return false;
        }
        if ($hari !== $hariIni) return false;
    }
    return true;
}

const TIANG_INS_SKEMA_ITEM = ['itemId' => ['t' => 'teks', 'wajib' => true, 'maks' => 20], 'status' => ['t' => 'pilihan', 'pilihan' => TIANG_INS_STATUS_ITEM, 'wajib' => true],
    'keterangan' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true]];
const TIANG_INS_SKEMA_TEMUAN = ['jenisTemuanId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60], 'keterangan' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true],
    'jumlah' => ['t' => 'angka', 'bulat' => true, 'min' => 1, 'max' => 999]];
const TIANG_INS_SKEMA_SUHU = [
    'komponen' => ['t' => 'pilihan', 'pilihan' => TIANG_INS_KOMPONEN, 'wajib' => true], 'lokasi' => ['t' => 'pilihan', 'pilihan' => ['TIANG', 'GAWANG'], 'wajib' => true],
    'fasa' => ['t' => 'pilihan', 'pilihan' => ['R', 'S', 'T'], 'wajib' => true], 'suhuC' => ['t' => 'angka', 'wajib' => true, 'min' => -50, 'max' => 500],
    'acuanC' => ['t' => 'angka', 'wajib' => true, 'min' => -50, 'max' => 500], 'sumberAcuan' => ['t' => 'pilihan', 'pilihan' => ['FASA_LAIN', 'KONDUKTOR'], 'wajib' => true],
    'jenisSambunganId' => ['t' => 'teks', 'maks' => 40], 'gawangDari' => ['t' => 'teks', 'maks' => 30], 'gawangKe' => ['t' => 'teks', 'maks' => 30],
    'jarakDariTiangM' => ['t' => 'angka', 'min' => 0, 'max' => 100000], 'titikKe' => ['t' => 'angka', 'bulat' => true, 'min' => 1, 'max' => 99], 'jamUkur' => ['t' => 'teks', 'maks' => 8],
    'titikSama' => ['t' => 'pilihan', 'pilihan' => ['SAMA', 'LAIN']], 'keterangan' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true],
];

function aksiSimpanInspeksiTiang(array $data, array $tiket): array
{
    $p = tiangInsWajibPetugas($tiket);
    $item = $data['item'] ?? [];
    $suhu = $data['suhu'] ?? [];
    unset($data['item'], $data['suhu']);
    if (!is_array($item) || !is_array($suhu) || count($item) > 60 || count($suhu) > 120) throw hartekGalat('DATA_TIDAK_VALID', 'item');
    $d = hartekValidasi($data, TIANG_INS_SKEMA);
    $tidakDitemukan = $d['hasil'] === 'TIDAK_DITEMUKAN';
    if ($tidakDitemukan) {
        if (!isset($d['alasanTidakDitemukan'])) throw hartekGalat('FIELD_WAJIB', 'alasanTidakDitemukan');
        if ($item || $suhu) throw hartekGalat('DATA_TIDAK_VALID', 'tiang tidak ditemukan tanpa checklist');
        // Q1 (Ketua 4 Des 2026, mengubah v22-1): ikut Tier kerja (header Tier yang dikirim), tidak lagi dipaksa Tier 1; kolom tier baris tiang tetap dikosongkan
    } elseif (!isset($d['koordinat'])) {
        throw hartekGalat('FIELD_WAJIB', 'koordinat');
    }
    if ($d['tier'] === 'Tier 1' && !$tidakDitemukan && !$item) throw hartekGalat('FIELD_WAJIB', 'item');
    if ($d['tier'] === 'Tier 2' && $item) throw hartekGalat('DATA_TIDAK_VALID', 'item hanya untuk Tier 1');
    if ($d['tier'] === 'Tier 1' && $suhu) throw hartekGalat('DATA_TIDAK_VALID', 'suhu hanya untuk Tier 2');

    $pdo = db();
    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $item, $suhu, $tidakDitemukan): array {
        $penyulang = insLokasiJaringan($pdo, $d['penyulang'], '', false)['penyulang'];
        // 6 Des 2026: segmen tiang pada penyulang ini diisi server dari master bila HP tidak mengirimnya (kolom segmen ins_tiang, ins_temuan, ins_tiang_suhu)
        if (teks($d['segmen'] ?? null) === '') {
            $sgMaster = insSegmenTiang($pdo, teks($d['tiangId'] ?? null), $penyulang);
            if ($sgMaster !== '') $d['segmen'] = $sgMaster;
        }
        if (!empty($d['wajibFotoTerbaru']) && $d['tier'] === 'Tier 1' && !$tidakDitemukan && !tiangFotoTerbaruHariIni($pdo, teks($d['tiangId']))) {
            throw hartekGalat('FOTO_TERBARU_BELUM_ADA', 'Foto Tiang dan Foto Konstruksi terbaru wajib diambil dulu.', 'foto');
        }
        // K21: header Tier ini wajib sudah ada dan ber-km awal (dibuat HP di awal); server TIDAK membuat header. Header yang km akhirnya terisi terkunci untuk semua penyulang
        $hdr = tiangInsHeaderHariIni($pdo, $p, $d['tier']);
        if ($hdr === null || !tiangInsAdaAngka($hdr['km_awal'] ?? null)) throw hartekGalat('KM_AWAL_BELUM_ADA', $d['tier']);
        // 6 Des 2026 (Ketua): di STAGING data inspeksi tetap boleh diubah walau km akhir sudah diisi (untuk uji); production tetap terkunci
        $bolehUbahTutup = (konfig()['env'] ?? '') === 'staging';
        if (!$bolehUbahTutup && insHeaderDitutup($hdr)) throw hartekGalat('LAPORAN_SUDAH_DIKIRIM', $d['tier']);
        $real = tiangInsRealisasi($pdo, $hdr, $p, $penyulang, $d['section'] ?? '', $d['tier']);
        if (!$bolehUbahTutup && teks($real['ditutup_pada'] ?? null) !== '') throw hartekGalat('LAPORAN_SUDAH_DIKIRIM', teks($real['kode_realisasi']));
        $tanggal = hartekTanggal($pdo, $real, INSJAR_HEADER['tanggalAwalan']);
        $tierKolom = $tidakDitemukan ? '' : tiangInsTierAngka($d['tier']);

        // kunci timpa: tanggal + tiang + penyulang + tier (aturan v21 D)
        // tiang tidak ditemukan (tier kolom kosong) hanya menimpa baris pada realisasi yang sama: Tier lain = laporan lain (Q1)
        $q = $pdo->prepare('SELECT * FROM ins_tiang WHERE tanggal = ? AND tiang_id = ? AND penyulang = ? AND COALESCE(tier, \'\') = ?' . ($tidakDitemukan ? ' AND realisasi_id = ?' : ''));
        $q->execute(array_merge([$tanggal, $d['tiangId'], $penyulang, $tierKolom], $tidakDitemukan ? [(string)$real['realisasi_id']] : []));
        $lama = $q->fetch() ?: null;
        if ($lama === null) {
            $dobel = hartekCari($pdo, 'ins_tiang', 'tiang_realisasi_id', $d['idLokal']);
            if ($dobel !== null) throw hartekGalat('ID_DIPAKAI', $d['idLokal']);
        } elseif ((string)$lama['tim_id'] !== $p['timId']) {
            throw hartekGalat('BUKAN_MILIK_TIM', 'tiang');
        }
        $id = $lama !== null ? (string)$lama['tiang_realisasi_id'] : $d['idLokal'];

        $kodeTiang = $lama !== null ? (string)$lama['kode_tiang_realisasi'] : (function () use ($pdo, $real): string {
            $awalan = $real['kode_realisasi'] . '-TTI.';
            return $awalan . hartekUrutKode($pdo, 'ins_tiang', 'kode_tiang_realisasi', $awalan);
        })();

        $sekarang = sekarangIsoTiang();
        $baris = [
            'kode_header' => $real['kode_header'], 'kode_realisasi' => $real['kode_realisasi'], 'kode_tiang_realisasi' => $kodeTiang, 'tanggal' => $tanggal, 'jam' => substr($sekarang, 11, 8),
            'hari' => hartekNamaHari($tanggal), 'ulp' => $real['ulp'], 'tim' => $real['tim'], 'penyulang' => $penyulang, 'tier' => $tierKolom, 'section' => $d['section'] ?? teks($real['section']),
            'segmen' => $d['segmen'] ?? '', 'nomor_tiang' => insNomorTiang($d['nomorTiang'] ?? null), 'urutan_jalur' => $d['urutanJalur'] ?? null,
            'urutan_inspeksi' => tiangInsUrutanInspeksi($pdo, (string)$real['realisasi_id']),
            'hasil' => $d['hasil'], 'keterangan' => $d['keterangan'] ?? '', 'alasan_tidak_ditemukan' => $d['alasanTidakDitemukan'] ?? '',
            'lat' => $d['koordinat']['lat'] ?? null, 'lng' => $d['koordinat']['lng'] ?? null, 'akurasi_m' => $d['akurasiM'] ?? null, 'sumber_koordinat' => $d['sumberKoordinat'] ?? '',
            'penghubung' => !empty($d['penghubung']) ? 'TRUE' : 'FALSE', 'status_verifikasi_tiang' => $d['statusVerifikasiTiang'] ?? '',
            'ada_perubahan_data' => !empty($d['adaPerubahanData']) ? 'YA' : 'TIDAK', 'induk_tiang_id' => $d['indukTiangId'] ?? '', 'induk_status' => $d['indukStatus'] ?? '',
            'beban_a' => $d['bebanA'] ?? null, 'tanpa_sambungan' => !empty($d['tanpaSambungan']) ? 'YA' : 'TIDAK', 'alat_ukur' => $d['alatUkur'] ?? '',
            'arrester_diukur' => !empty($d['arresterDiukur']) ? 'YA' : 'TIDAK', 'switching_diukur' => !empty($d['switchingDiukur']) ? 'YA' : 'TIDAK',
            'tiang_realisasi_id' => $id, 'tiang_id' => $d['tiangId'], 'realisasi_id' => $real['realisasi_id'], 'header_id' => $real['header_id'], 'tim_id' => $p['timId'],
            'section_id' => $d['sectionId'] ?? '', 'segmen_id' => $d['segmenId'] ?? '',
        ];
        if ($lama !== null) $baris['urutan_inspeksi'] = $lama['urutan_inspeksi'];

        // temuan lama baris ini (untuk dibandingkan) dan titik ukur lama (kode temuan Tier 2 dipertahankan)
        $q = $pdo->prepare('SELECT * FROM ins_temuan WHERE tiang_realisasi_id = ? ORDER BY urut');
        $q->execute([$id]);
        $temuanLama = [];
        foreach ($q->fetchAll() as $t) $temuanLama[(string)$t['temuan_id']] = $t;
        $pakai = [];   // temuan_id yang masih dipakai isian terakhir

        $ringkas = ['baik' => 0, 'temuan' => 0, 'tidakDicek' => 0, 'baru' => 0, 'ditautkan' => []];
        $barisItem = [];
        $barisSuhu = [];
        if ($d['tier'] === 'Tier 1' && !$tidakDitemukan) {
            $barisItem = tiangInsProsesItem($pdo, $item, $d, $penyulang, $real, $tanggal, $id, $kodeTiang, $p, $dibuat, $temuanLama, $pakai, $ringkas);
        } elseif ($d['tier'] === 'Tier 2' && !$tidakDitemukan) {
            $barisSuhu = tiangInsProsesSuhu($pdo, $suhu, $d, $penyulang, $real, $tanggal, $id, $kodeTiang, $p, $dibuat, $temuanLama, $pakai, $ringkas);
        }

        // temuan lama yang tidak ada lagi: hanya dihapus bila belum ditindaklanjuti (aturan v21 D)
        foreach ($temuanLama as $tid => $t) {
            if (isset($pakai[$tid])) continue;
            if (teks($t['status_wo'] ?? null) !== '' || teks($t['status']) !== INSJAR_STATUS_TEMUAN) continue;
            $pdo->prepare('DELETE FROM ins_temuan WHERE temuan_id = ?')->execute([$tid]);
            $pdo->prepare('DELETE FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ?')->execute(['TEMUAN', $tid]);
        }
        $baris['jumlah_item_baik'] = $ringkas['baik'];
        $baris['jumlah_item_temuan'] = $ringkas['temuan'];
        $baris['jumlah_item_tidak_dicek'] = $ringkas['tidakDicek'];
        $baris['jumlah_titik_suhu'] = count($barisSuhu);
        $baris['jumlah_waspada'] = count(array_filter($barisSuhu, fn ($s) => $s['status'] === 'WASPADA'));
        $baris['jumlah_kritis'] = count(array_filter($barisSuhu, fn ($s) => $s['status'] === 'KRITIS'));
        $q = $pdo->prepare('SELECT COUNT(*) FROM ins_temuan WHERE tiang_realisasi_id = ?');
        $q->execute([$id]);
        $jumlahTemuan = (int)$q->fetchColumn();   // sesudah semua tulis: temuan baris ini, termasuk yang dipertahankan
        $baris['jumlah_temuan'] = $jumlahTemuan;
        $baris['ada_temuan'] = $jumlahTemuan > 0 ? 'YA' : 'TIDAK';

        // timpa baris tiang + rincian
        $pdo->prepare('DELETE FROM ins_tiang_item WHERE tiang_realisasi_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM ins_tiang_suhu WHERE tiang_realisasi_id = ?')->execute([$id]);
        if ($lama !== null) {
            $pdo->prepare('DELETE FROM ins_tiang WHERE tiang_realisasi_id = ?')->execute([$id]);
            $baris['dibuat_oleh'] = $lama['dibuat_oleh'];
            $baris['timestamp'] = $lama['timestamp'];
            $baris['revision'] = (int)$lama['revision'] + 1;
            $baris['diubah_oleh'] = $p['userId'];
            $baris['timestamp_update'] = $sekarang;
            $baris['urut'] = (int)$lama['urut'];
            isiBarisIns($pdo, 'ins_tiang', [$baris]);
        } else {
            hartekSimpan($pdo, 'ins_tiang', hartekAuditKolom($baris, $p, $sekarang));
        }
        foreach ($barisItem as $b) hartekSimpan($pdo, 'ins_tiang_item', hartekAuditKolom($b, $p, $sekarang));
        foreach ($barisSuhu as $b) hartekSimpan($pdo, 'ins_tiang_suhu', hartekAuditKolom($b, $p, $sekarang));

        tiangInsHitungRealisasi($pdo, (string)$real['realisasi_id']);
        if (isset($d['koordinat'])) tiangInsKoordinatHeader($pdo, $hdr, $d['koordinat']);   // K25: koordinat header dari tiang, bukan dari petugas
        if ($tidakDitemukan) tiangInsTandaiCek($pdo, $d['tiangId'], $d['alasanTidakDitemukan'], $p);
        hartekAudit($pdo, $p, 'INSJAR_TIANG_SIMPAN', $kodeTiang, $d['hasil'] . ' ' . $penyulang . ($tierKolom !== '' ? ' T' . $tierKolom : ''));
        // 5 Des 2026 (S10): daftar temuan baris ini beserta kode TJR, untuk layar "Tersimpan" di HP
        $q = $pdo->prepare('SELECT * FROM ins_temuan WHERE tiang_realisasi_id = ? ORDER BY urut');
        $q->execute([$id]);
        $daftarTemuan = [];
        foreach ($q->fetchAll() as $tm) {
            $daftarTemuan[] = ['temuanId' => (string)$tm['temuan_id'], 'kodeTemuan' => teks($tm['kode_temuan']), 'itemId' => teks($tm['item_id']), 'jenisTemuanId' => teks($tm['jenis_temuan_id']),
                'jenisTemuan' => teks($tm['jenis_temuan']), 'jumlah' => (float)($tm['jumlah'] ?? 1), 'fasa' => teks($tm['fasa']), 'baru' => in_array($pakai[(string)$tm['temuan_id']] ?? '', ['BARU', 'LAMA_SENDIRI'], true)];
        }
        return ['tiangRealisasiId' => $id, 'kodeTiangRealisasi' => $kodeTiang, 'realisasiId' => (string)$real['realisasi_id'], 'kodeRealisasi' => (string)$real['kode_realisasi'],
            'temuan' => $daftarTemuan,
            'jumlahTemuan' => $jumlahTemuan, 'temuanBaru' => $ringkas['baru'], 'ditautkan' => $ringkas['ditautkan'], 'menimpa' => $lama !== null,
            'itemBaik' => $ringkas['baik'], 'itemTemuan' => $ringkas['temuan'], 'itemTidakDicek' => $ringkas['tidakDicek'], 'titikSuhu' => count($barisSuhu)];
    });
}

function tiangInsAdaAngka($v): bool
{
    return $v !== null && $v !== '';
}

/**
 * K25: koordinat_awal header = tiang pertama yang diinspeksi (hanya bila masih kosong), koordinat_akhir = tiang yang terakhir disimpan. Tulis langsung TANPA
 * menaikkan revision header (revision milik HP untuk ubahHeader). Format hartekTeksKoordinat. Dipanggil DI DALAM transaksi simpan.
 */
function tiangInsKoordinatHeader(PDO $pdo, array $hdr, array $koordinat): void
{
    $teks = hartekTeksKoordinat($koordinat);
    $u = ['koordinat_akhir' => $teks, 'timestamp_update' => sekarangIsoTiang()];
    if (teks($hdr['koordinat_awal'] ?? null) === '') $u['koordinat_awal'] = $teks;
    $set = [];
    foreach ($u as $kolom => $v) $set[] = "$kolom = ?";
    $pdo->prepare('UPDATE ins_jar_header SET ' . implode(', ', $set) . ' WHERE header_id = ?')->execute(array_merge(array_values($u), [(string)$hdr['header_id']]));
}

/** Jarak dua titik (km), haversine — sama dengan perhitungan C4A. */
function tiangJarakKm(float $lat1, float $lng1, float $lat2, float $lng2): float
{
    $r = 6371.0088;
    $p1 = deg2rad($lat1);
    $p2 = deg2rad($lat2);
    $dp = deg2rad($lat2 - $lat1);
    $dl = deg2rad($lng2 - $lng1);
    $a = sin($dp / 2) ** 2 + cos($p1) * cos($p2) * sin($dl / 2) ** 2;
    return 2 * $r * asin(min(1.0, sqrt($a)));
}

/** Koordinat sah dari pasangan nilai; kosong / bukan angka / (0,0) / di luar rentang = null. */
function tiangKoordSah($lat, $lng): ?array
{
    if ($lat === null || $lng === null || $lat === '' || $lng === '') return null;
    if (!is_numeric($lat) || !is_numeric($lng)) return null;
    $a = (float)$lat;
    $b = (float)$lng;
    if ($a == 0.0 && $b == 0.0) return null;
    if (abs($a) > 90 || abs($b) > 180) return null;
    return ['lat' => $a, 'lng' => $b];
}

/**
 * Panjang jaringan dari koordinat tiang memakai MST (Prim) — bukan jumlah jarak urutan kunjungan.
 * Urutan/induk tiang yang zig-zag tidak lagi membengkakkan hasil (kasus Palas: 68,97 km -> 4,39 km).
 * Hasil = km.
 */
function tiangPanjangMst(array $titik): float
{
    $n = count($titik);
    if ($n < 2) return 0.0;
    $masuk = array_fill(0, $n, false);
    $terbaik = array_fill(0, $n, INF);
    $terbaik[0] = 0.0;
    $total = 0.0;
    for ($i = 0; $i < $n; $i++) {
        $pilih = -1;
        for ($j = 0; $j < $n; $j++) {
            if ($masuk[$j]) continue;
            if ($pilih < 0 || $terbaik[$j] < $terbaik[$pilih]) $pilih = $j;
        }
        if ($pilih < 0) break;
        $masuk[$pilih] = true;
        if (is_finite($terbaik[$pilih])) $total += $terbaik[$pilih];
        for ($k = 0; $k < $n; $k++) {
            if ($masuk[$k]) continue;
            $d = tiangJarakKm($titik[$pilih]['lat'], $titik[$pilih]['lng'], $titik[$k]['lat'], $titik[$k]['lng']);
            if ($d < $terbaik[$k]) $terbaik[$k] = $d;
        }
    }
    return $total;
}

/** Koordinat master tiang (tiang_tiang) untuk sekumpulan id: [id => ['lat'=>, 'lng'=>]]. */
function tiangKoordMaster(PDO $pdo, array $ids): array
{
    $ids = array_values(array_unique(array_filter(array_map('strval', $ids), fn ($x) => $x !== '')));
    if (!$ids) return [];
    $hasil = [];
    foreach (array_chunk($ids, 200) as $potong) {
        $tanda = implode(',', array_fill(0, count($potong), '?'));
        $q = $pdo->prepare('SELECT tiang_id, lat, lng, lat_gis, lng_gis, lat_aset, lng_aset FROM tiang_tiang WHERE tiang_id IN (' . $tanda . ')');
        $q->execute($potong);
        foreach ($q->fetchAll() as $r) {
            $k = tiangKoordSah($r['lat'] ?? null, $r['lng'] ?? null)
                ?: (tiangKoordSah($r['lat_gis'] ?? null, $r['lng_gis'] ?? null) ?: tiangKoordSah($r['lat_aset'] ?? null, $r['lng_aset'] ?? null));
            if ($k) $hasil[(string)$r['tiang_id']] = $k;
        }
    }
    return $hasil;
}

/**
 * Panjang realisasi satu header, dihitung SEKETIKA saat laporan harian (Tier) ditutup — tanpa pemicu.
 * Sumber: baris ins_tiang header itu (koordinat yang dicatat petugas, lalu master tiang), induk tiang untuk pengganti
 * bila tiang tanpa koordinat. Ditulis ke ins_jar_realisasi: panjang_km, metode_panjang, status_panjang, tiang_awal_id, tiang_akhir_id.
 * Status: SELESAI | PENGGANTI | NOL (satu tiang) | STANDAR (koordinat tidak wajar -> 0,05 km/tiang) | BUTUH_DATA.
 * Hasil = jumlah realisasi yang dihitung.
 */
function tiangHitungPanjangHeader(PDO $pdo, string $headerId, array $p): int
{
    $q = $pdo->prepare('SELECT realisasi_id, kode_realisasi FROM ins_jar_realisasi WHERE header_id = ?');
    $q->execute([$headerId]);
    $realisasi = $q->fetchAll();
    if (!$realisasi) return 0;
    $n = 0;
    $sekarang = sekarangIsoTiang();
    foreach ($realisasi as $real) {
        $rid = (string)$real['realisasi_id'];
        $q = $pdo->prepare('SELECT tiang_id, nomor_tiang, urut, lat, lng, induk_tiang_id FROM ins_tiang WHERE realisasi_id = ? ORDER BY urut');
        $q->execute([$rid]);
        $baris = $q->fetchAll();
        if (!$baris) continue;   // realisasi manual (tanpa tiang) tidak dihitung
        $master = tiangKoordMaster($pdo, array_map(fn ($b) => (string)($b['tiang_id'] ?? ''), $baris));
        $titik = [];
        $tanpa = [];
        $pengganti = [];
        $awalId = '';
        $akhirId = '';
        foreach ($baris as $b) {
            $id = (string)($b['tiang_id'] ?? '');
            $k = tiangKoordSah($b['lat'] ?? null, $b['lng'] ?? null) ?: ($master[$id] ?? null);
            if (!$k) {
                // tiang tanpa koordinat: pakai tiang terverifikasi sebelumnya (induk) yang punya koordinat
                $lihat = (string)($b['induk_tiang_id'] ?? '');
                for ($lompat = 0; $lihat !== '' && $lompat < 20 && !$k; $lompat++) {
                    $ada = tiangKoordMaster($pdo, [$lihat]);
                    $k = $ada[$lihat] ?? null;
                    if ($k) { $pengganti[] = (string)($b['nomor_tiang'] ?? $id) . ' diganti ' . $lihat; break; }
                    $qm = $pdo->prepare('SELECT induk_tiang_id FROM tiang_sirkuit WHERE tiang_id = ? AND induk_tiang_id <> ? ORDER BY sirkuit_id LIMIT 1');
                    $qm->execute([$lihat, '']);
                    $lihatBaru = (string)($qm->fetchColumn() ?: '');
                    if ($lihatBaru === $lihat) break;
                    $lihat = $lihatBaru;
                }
            }
            if (!$k) { $tanpa[] = (string)($b['nomor_tiang'] ?? $id); continue; }
            $titik[] = $k;
            if ($awalId === '') $awalId = $id;
            $akhirId = $id;
        }
        $jumlah = count($baris);
        $panjang = null;
        $metode = '';
        $status = 'BUTUH_DATA';
        if ($jumlah === 1 && count($titik) === 1) {
            $panjang = 0; $metode = 'NOL'; $status = 'SELESAI';
        } elseif (count($titik) >= 2) {
            $km = tiangPanjangMst($titik);
            $rerata = $km * 1000 / $jumlah;
            if ($rerata > 250) {
                $panjang = round($jumlah * 0.05, 2); $metode = 'STANDAR'; $status = 'STANDAR';
            } else {
                $panjang = round($km, 3); $metode = 'JARAK_TIANG'; $status = $pengganti ? 'PENGGANTI' : 'SELESAI';
            }
        }
        $pdo->prepare('UPDATE ins_jar_realisasi SET panjang_km = ?, metode_panjang = ?, status_panjang = ?, tiang_awal_id = ?, tiang_akhir_id = ?, timestamp_update = ?, diubah_oleh = ? WHERE realisasi_id = ?')
            ->execute([$panjang === null ? null : $panjang, $metode, $status, $awalId, $akhirId, $sekarang, 'SISTEM', $rid]);
        $n++;
    }
    if ($n > 0) hartekAudit($pdo, $p, 'INSJAR_PANJANG_HITUNG', $headerId, $n . ' realisasi (' . ($tanpa ? 'tanpa koordinat: ' . implode(', ', array_slice($tanpa, 0, 5)) : 'lengkap') . ')');
    return $n;
}

/**
 * Kait insHeaderUbah (konfigurasi INSJAR_HEADER.sesudahUbah), di dalam transaksinya. $u = kolom header yang akan ditulis.
 * - km awal berubah: salin ke semua realisasi header itu (Laporan Utama membaca realisasi).
 * - km akhir terisi = header ditutup: realisasi yang punya baris ins_tiang menerima km awal / akhir / kendala / ditutup_pada dan status_panjang = MENUNGGU
 *   (0713 menghitung panjangnya; realisasi manual tanpa tiang tidak disentuh supaya tidak jadi BUTUH_DATA / GAGAL). Koordinat header dikunci ulang dari
 *   ins_tiang (pertama / terakhir menurut urut). Mengembalikan kolom header tambahan (koordinat) yang ikut ditulis insHeaderUbah.
 */
function tiangInsTutupHeader(PDO $pdo, array $h, array $u, array $p): array
{
    $headerId = (string)$h['header_id'];
    $sekarang = sekarangIsoTiang();
    $tutup = isset($u['km_akhir']);
    $awal = $u['km_awal'] ?? ($h['km_awal'] ?? null);
    $s = [];
    if (isset($u['km_awal'])) $s['km_awal'] = $u['km_awal'];
    if ($tutup) $s = ['km_awal' => $awal, 'km_akhir' => $u['km_akhir'], 'kendala' => $u['kendala'] ?? teks($h['kendala'] ?? null), 'ditutup_pada' => $sekarang,
        'status_panjang' => 'MENUNGGU', 'metode_panjang' => ''];
    $tambah = [];
    if ($s) {
        $s += ['timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']];
        $set = [];
        foreach ($s as $kolom => $v) $set[] = "$kolom = ?";
        $sql = 'UPDATE ins_jar_realisasi SET ' . implode(', ', $set) . ', revision = revision + 1 WHERE header_id = ?'
            . ($tutup ? ' AND EXISTS (SELECT 1 FROM ins_tiang t WHERE t.realisasi_id = ins_jar_realisasi.realisasi_id)' : '');
        $pdo->prepare($sql)->execute(array_merge(array_values($s), [$headerId]));
    }
    if ($tutup) {
        $q = $pdo->prepare('SELECT lat, lng FROM ins_tiang WHERE header_id = ? AND lat IS NOT NULL AND lng IS NOT NULL ORDER BY urut');
        $q->execute([$headerId]);
        $titik = $q->fetchAll();
        if ($titik) {
            $tambah['koordinat_awal'] = hartekTeksKoordinat(['lat' => (float)$titik[0]['lat'], 'lng' => (float)$titik[0]['lng']]);
            $akhir = $titik[count($titik) - 1];
            $tambah['koordinat_akhir'] = hartekTeksKoordinat(['lat' => (float)$akhir['lat'], 'lng' => (float)$akhir['lng']]);
        }
        hartekAudit($pdo, $p, 'INSJAR_KM_TUTUP', (string)$h['kode_header'], teks($h['tier'] ?? null) . ' km ' . $awal . ' - ' . $u['km_akhir']);
        // 9 Des 2026 (Ketua): panjang (kmS) realisasi dihitung SEKETIKA saat laporan harian ditutup (tanpa pemicu).
        try { tiangHitungPanjangHeader($pdo, $headerId, $p); }
        catch (Throwable $e) { error_log('panjang insjar ' . $headerId . ': ' . $e->getMessage()); }   // laporan tetap tersimpan
    }
    return $tambah;
}

/** Urutan kunjungan petugas dalam satu realisasi (1, 2, 3, ...). */
function tiangInsUrutanInspeksi(PDO $pdo, string $realisasiId): int
{
    $q = $pdo->prepare('SELECT COALESCE(MAX(urutan_inspeksi), 0) FROM ins_tiang WHERE realisasi_id = ?');
    $q->execute([$realisasiId]);
    return (int)$q->fetchColumn() + 1;
}

/** total_tiang = tiang unik per realisasi (tiang tidak ditemukan hanya dihitung bila tiang itu pernah diinspeksi, aturan v22-2); jumlah_temuan = baris temuan. */
function tiangInsHitungRealisasi(PDO $pdo, string $realisasiId): void
{
    $q = $pdo->prepare('SELECT tiang_id, hasil FROM ins_tiang WHERE realisasi_id = ?');
    $q->execute([$realisasiId]);
    $unik = [];
    foreach ($q->fetchAll() as $r) {
        $id = (string)$r['tiang_id'];
        if ($r['hasil'] === 'TIDAK_DITEMUKAN') {
            $h = $pdo->prepare("SELECT COUNT(*) FROM ins_tiang WHERE tiang_id = ? AND hasil <> 'TIDAK_DITEMUKAN' AND realisasi_id <> ?");
            $h->execute([$id, $realisasiId]);
            if ((int)$h->fetchColumn() === 0 && !isset($unik[$id])) continue;
        }
        $unik[$id] = true;
    }
    $q = $pdo->prepare('SELECT COUNT(*) FROM ins_temuan WHERE realisasi_id = ?');
    $q->execute([$realisasiId]);
    $pdo->prepare('UPDATE ins_jar_realisasi SET total_tiang = ?, jumlah_temuan = ? WHERE realisasi_id = ?')->execute([count($unik), (int)$q->fetchColumn(), $realisasiId]);
}

/** Tiang tidak ditemukan: tanda ke admin di tiang_tiang + catatan di tiang_audit (aturan v21 E). */
function tiangInsTandaiCek(PDO $pdo, string $tiangId, string $alasan, array $p): void
{
    $pdo->prepare("UPDATE tiang_tiang SET perlu_cek_lapangan = 'YA' WHERE tiang_id = ?")->execute([$tiangId]);
    hartekAudit($pdo, $p, 'TIANG_TIDAK_DITEMUKAN', $tiangId, 'Tiang tidak ditemukan - menunggu cek admin: ' . mb_substr($alasan, 0, 200));
}

/* ----- Tier 1: Papan Periksa ----- */

function tiangInsProsesItem(PDO $pdo, array $item, array $d, string $penyulang, array $real, string $tanggal, string $id, string $kodeTiang, array $p, array &$dibuat,
    array $temuanLama, array &$pakai, array &$ringkas): array
{
    $checklist = tiangInsChecklist($pdo);
    $jenis = tiangInsJenis($pdo);
    $terbuka = tiangInsTemuanTerbuka($pdo, $d['tiangId']);
    $sudah = [];
    $hasil = [];
    foreach ($item as $i => $it) {
        if (!is_array($it)) throw hartekGalat('DATA_TIDAK_VALID', 'item ' . $i);
        $temuan = $it['temuan'] ?? [];
        unset($it['temuan']);
        if (!is_array($temuan) || count($temuan) > 10) throw hartekGalat('DATA_TIDAK_VALID', 'temuan item ' . $i);
        $v = hartekValidasi($it, TIANG_INS_SKEMA_ITEM);
        $m = $checklist[$v['itemId']] ?? null;
        if ($m === null || ($m['tier'] ?? '') === '2') throw hartekGalat('DATA_TIDAK_VALID', 'item ' . $v['itemId']);
        if (isset($sudah[$v['itemId']])) throw hartekGalat('DATA_TIDAK_VALID', 'item ganda ' . $v['itemId']);
        $sudah[$v['itemId']] = true;
        $bersama = tiangInsYa($m['dipakai_bersama'] ?? null);
        $nTerbuka = 0;   // temuan terbuka (bukan milik baris ini) yang melekat pada item ini di penyulang ini
        foreach ($terbuka as $t) {
            if (teks($t['item_id'] ?? null) !== $v['itemId'] || isset($temuanLama[(string)$t['temuan_id']])) continue;
            if ($bersama || trim((string)$t['penyulang']) === $penyulang) $nTerbuka++;
        }
        $punyaTerbuka = $nTerbuka > 0;
        if ($v['status'] !== 'ADA_TEMUAN' && ($temuan || $punyaTerbuka)) {
            throw hartekGalat($punyaTerbuka ? 'ITEM_PUNYA_TEMUAN_TERBUKA' : 'DATA_TIDAK_VALID', 'item ' . $v['itemId']);
        }
        if ($v['status'] === 'ADA_TEMUAN' && !$temuan && !$punyaTerbuka) throw hartekGalat('FIELD_WAJIB', 'temuan item ' . $v['itemId']);
        $baru = 0;
        foreach ($temuan as $j => $tm) {
            if (!is_array($tm)) throw hartekGalat('DATA_TIDAK_VALID', 'temuan ' . $j);
            $foto = $tm['foto'] ?? null;
            unset($tm['foto']);
            $tv = hartekValidasi($tm, TIANG_INS_SKEMA_TEMUAN);
            $jt = $jenis[$tv['jenisTemuanId']] ?? null;
            if ($jt === null || $jt['kelompok'] !== teks($m['kelompok']) || ($jt['item'] && !in_array($v['itemId'], $jt['item'], true)) || ($jt['tier'] !== '' && $jt['tier'] !== '1')) {
                throw hartekGalat('JENIS_TEMUAN_TIDAK_VALID', $tv['jenisTemuanId']);
            }
            $jumlah = $jt['pakaiJumlah'] ? ($tv['jumlah'] ?? null) : 1;
            if ($jumlah === null) throw hartekGalat('FIELD_WAJIB', 'jumlah ' . $jt['nama']);
            // satu jenis hanya sekali per item dalam satu kiriman
            if (isset($sudah[$v['itemId'] . '|' . $jt['jenisTemuanId']])) throw hartekGalat('DATA_TIDAK_VALID', 'jenis ganda ' . $jt['nama']);
            $sudah[$v['itemId'] . '|' . $jt['jenisTemuanId']] = true;

            $sendiri = null;
            foreach ($temuanLama as $tid => $t) {
                if (teks($t['item_id'] ?? null) === $v['itemId'] && teks($t['jenis_temuan_id'] ?? null) === $jt['jenisTemuanId']) { $sendiri = $t; break; }
            }
            if ($sendiri === null) {
                $dobel = null;
                foreach ($terbuka as $t) if (tiangInsKunciSama($t, $v['itemId'], $jt['jenisTemuanId'], $penyulang, $bersama)) { $dobel = $t; break; }
                if ($dobel !== null) { $ringkas['ditautkan'][] = teks($dobel['kode_temuan']); continue; }
            }
            $fotoSiap = $foto !== null ? hartekBacaFoto($foto, 'TEMUAN') : [];
            // 6 Des 2026 (Ketua): temuan baru wajib foto temuan saja; foto tiang tidak diambil lagi, server menyalin foto tiang data verifikasi ke slot TIANG temuan (insSalinFotoTiang)
            if ($sendiri === null && empty($d['fotoMenyusul'])) {
                if (empty($fotoSiap['TEMUAN'])) throw hartekGalat('FIELD_WAJIB', 'foto temuan ' . $jt['nama']);
            }
            $deskripsi = trim(teks($m['label']) . ($tv['keterangan'] ?? '' ? ' - ' . $tv['keterangan'] : ''));
            if ($sendiri !== null) {
                $tid = (string)$sendiri['temuan_id'];
                $pakai[$tid] = 'LAMA_SENDIRI';
                $pdo->prepare('UPDATE ins_temuan SET deskripsi = ?, jumlah = ?, timestamp_update = ?, diubah_oleh = ?, revision = revision + 1 WHERE temuan_id = ?')
                    ->execute([$deskripsi, $jumlah, sekarangIsoTiang(), $p['userId'], $tid]);
                if ($fotoSiap) hartekSimpanFoto($pdo, 'TEMUAN', $tid, (string)$real['kode_header'], $fotoSiap, $dibuat);
            } else {
                $tid = tiangInsTulisTemuan($pdo, $d, $penyulang, $real, $tanggal, $id, $m, $jt, $deskripsi, $jumlah, '', '', '', $p);
                $pakai[$tid] = 'BARU';
                $ringkas['baru']++;
                hartekSimpanFoto($pdo, 'TEMUAN', $tid, (string)$real['kode_header'], $fotoSiap, $dibuat);
            }
            $baru++;
        }
        $status = $v['status'];
        if ($status === 'BAIK') $ringkas['baik']++; elseif ($status === 'ADA_TEMUAN') $ringkas['temuan']++; else $ringkas['tidakDicek']++;
        $hasil[] = ['kode_tiang_realisasi' => $kodeTiang, 'item_id' => $v['itemId'], 'label' => teks($m['label']), 'kelompok' => teks($m['kelompok']), 'fasa' => teks($m['fasa'] ?? null),
            'status' => $status, 'keterangan' => $v['keterangan'] ?? '', 'jumlah_temuan_baru' => $baru, 'jumlah_temuan_terbuka' => $nTerbuka,
            'item_realisasi_id' => uuidV4(), 'tiang_realisasi_id' => $id, 'tiang_id' => $d['tiangId'], 'realisasi_id' => (string)$real['realisasi_id']];
    }
    // semua item Papan Periksa Tier 1 wajib terisi, kecuali yang bergantung pada peralatan penyulang (perlu_peralatan terisi)
    $kurang = [];
    foreach ($checklist as $iid => $m) {
        if (($m['tier'] ?? '') === '2' || teks($m['perlu_peralatan'] ?? null) !== '' || isset($sudah[$iid])) continue;
        $kurang[] = teks($m['label']);
    }
    if ($kurang) throw hartekGalat('ITEM_BELUM_LENGKAP', implode(', ', array_slice($kurang, 0, 5)));
    return $hasil;
}

/** Tulis satu baris ins_temuan dari inspeksi tiang; hasil temuan_id. */
function tiangInsTulisTemuan(PDO $pdo, array $d, string $penyulang, array $real, string $tanggal, string $tiangRealId, array $m, array $jt, string $deskripsi, $jumlah,
    string $fasa, string $tingkatSuhu, string $suhuId, array $p): string
{
    $lok = insLokasiJaringan($pdo, $penyulang, teks($real['section']), false);
    $awalan = $real['kode_realisasi'] . '-TJR.';
    $kode = $awalan . hartekUrutKode($pdo, 'ins_temuan', 'kode_temuan', $awalan);
    $tid = uuidV4();
    hartekSimpan($pdo, 'ins_temuan', hartekAuditKolom([
        'kode_header' => $real['kode_header'], 'kode_realisasi' => $real['kode_realisasi'], 'kode_temuan' => $kode, 'tanggal' => $tanggal, 'hari' => hartekNamaHari($tanggal),
        'ulp' => $real['ulp'], 'tim' => $real['tim'], 'objek_inspeksi' => 'Jaringan', 'tier_inspeksi' => $tingkatSuhu !== '' ? 'Tier 2' : 'Tier 1', 'penyulang' => $penyulang, 'tier' => $real['tier'],
        'section' => $d['section'] ?? $lok['section'], 'segmen' => $d['segmen'] ?? '', 'nomor_tiang' => insNomorTiang($d['nomorTiang'] ?? null), 'jenis_temuan' => $jt['nama'], 'deskripsi' => $deskripsi,
        'koordinat' => hartekTeksKoordinat($d['koordinat'] ?? null), 'lat' => $d['koordinat']['lat'] ?? null, 'lng' => $d['koordinat']['lng'] ?? null,
        'status' => INSJAR_STATUS_TEMUAN, 'sumber' => 'INSPEKSI', 'temuan_id' => $tid, 'jenis_temuan_id' => $jt['jenisTemuanId'], 'section_id' => $d['sectionId'] ?? $lok['sectionId'],
        'realisasi_id' => $real['realisasi_id'], 'header_id' => $real['header_id'], 'tim_id' => $p['timId'],
        'item_id' => teks($m['item_id']), 'jumlah' => $jumlah, 'tiang_id' => $d['tiangId'], 'tiang_realisasi_id' => $tiangRealId, 'fasa' => $fasa !== '' ? $fasa : teks($m['fasa'] ?? null),
        'tingkat_suhu' => $tingkatSuhu, 'suhu_id' => $suhuId,
    ], $p, sekarangIsoTiang()));
    insSalinFotoTiang($pdo, teks($d['tiangId'] ?? null), $tid);
    hartekAudit($pdo, $p, 'INSJAR_TEMUAN_SIMPAN', $kode, $jt['nama']);
    return $tid;
}

/* ----- Tier 2: suhu ----- */

/** Status dari selisih suhu dan batas: dt >= kritis = KRITIS, dt >= waspada = WASPADA, selain itu NORMAL. */
function tiangInsStatusSuhu(float $dt, float $waspada, float $kritis): string
{
    return $dt >= $kritis ? 'KRITIS' : ($dt >= $waspada ? 'WASPADA' : 'NORMAL');
}

function tiangInsProsesSuhu(PDO $pdo, array $suhu, array $d, string $penyulang, array $real, string $tanggal, string $id, string $kodeTiang, array $p,
    array &$dibuat, array $temuanLama, array &$pakai, array &$ringkas): array
{
    $batas = [];
    foreach (hartekMasterSemua($pdo, 'db_Batas_Suhu') as $r) if (hartekAktif($r['aktif'] ?? null)) $batas[teks($r['komponen'])] = $r;
    $jenis = tiangInsJenis($pdo);
    $checklist = tiangInsChecklist($pdo);
    $terbuka = tiangInsTemuanTerbuka($pdo, $d['tiangId']);
    // kunci titik ukur lama -> temuan lama (kode temuan dipertahankan saat menimpa) dan baris lama (suhu_id + foto termal dipertahankan)
    $q = $pdo->prepare('SELECT * FROM ins_tiang_suhu WHERE tiang_realisasi_id = ?');
    $q->execute([$id]);
    $titikLama = [];
    $barisLama = [];
    foreach ($q->fetchAll() as $s) {
        $barisLama[tiangInsKunciTitik($s)] = $s;
        if (teks($s['temuan_id'] ?? null) !== '' && teks($s['sumber_temuan'] ?? null) === 'BARU') $titikLama[tiangInsKunciTitik($s)] = (string)$s['temuan_id'];
    }
    $dipakaiLagi = [];

    $hasil = [];
    foreach ($suhu as $i => $s) {
        if (!is_array($s)) throw hartekGalat('DATA_TIDAK_VALID', 'suhu ' . $i);
        $foto = $s['foto'] ?? null;   // 3 Des 2026: foto termal {THERMAL: {sha256, ukuranByte, data}}
        unset($s['foto']);
        $v = hartekValidasi($s, TIANG_INS_SKEMA_SUHU);
        if (!isset($batas[$v['komponen']])) throw hartekGalat('DATA_TIDAK_VALID', 'batas suhu ' . $v['komponen']);
        $b = $batas[$v['komponen']];
        if ($v['lokasi'] === 'GAWANG' && $v['komponen'] !== 'JOINT') throw hartekGalat('DATA_TIDAK_VALID', 'gawang hanya untuk joint');
        $dt = round((float)$v['suhuC'] - (float)$v['acuanC'], 1);
        $status = tiangInsStatusSuhu($dt, (float)($b['dt_waspada_c'] ?? 10), (float)($b['dt_kritis_c'] ?? 25));
        $itemId = TIANG_INS_ITEM_SUHU[$v['komponen']][$v['fasa']];
        $m = $checklist[$itemId] ?? ['item_id' => $itemId, 'label' => $v['komponen'] . ' Fasa ' . $v['fasa'], 'kelompok' => '', 'fasa' => $v['fasa']];
        $kunciBaris = tiangInsKunciTitik(['komponen' => $v['komponen'], 'lokasi' => $v['lokasi'], 'fasa' => $v['fasa'], 'jenis_sambungan_id' => $v['jenisSambunganId'] ?? '',
            'gawang_dari' => $v['gawangDari'] ?? '', 'gawang_ke' => $v['gawangKe'] ?? '', 'titik_ke' => $v['titikKe'] ?? null]);
        $lamaBaris = isset($barisLama[$kunciBaris]) && !isset($dipakaiLagi[$kunciBaris]) ? $barisLama[$kunciBaris] : null;
        $dipakaiLagi[$kunciBaris] = true;
        $suhuId = $lamaBaris !== null ? (string)$lamaBaris['suhu_id'] : uuidV4();
        $fotoSiap = $foto !== null ? hartekBacaFoto($foto, 'SUHU') : [];
        $row = ['kode_suhu' => $kodeTiang . '-SUH.' . str_pad((string)($i + 1), 3, '0', STR_PAD_LEFT), 'kode_tiang_realisasi' => $kodeTiang, 'tanggal' => $tanggal, 'jam_ukur' => $v['jamUkur'] ?? '',
            'tim' => $real['tim'], 'penyulang' => $penyulang, 'section' => $d['section'] ?? teks($real['section']), 'segmen' => $d['segmen'] ?? '', 'nomor_tiang' => insNomorTiang($d['nomorTiang'] ?? null),
            'lokasi' => $v['lokasi'], 'gawang_dari' => $v['gawangDari'] ?? '', 'gawang_ke' => $v['gawangKe'] ?? '', 'jarak_dari_tiang_m' => $v['jarakDariTiangM'] ?? null, 'komponen' => $v['komponen'],
            'jenis_sambungan' => '', 'titik_ke' => $v['titikKe'] ?? null, 'fasa' => $v['fasa'], 'suhu_c' => $v['suhuC'], 'acuan_c' => $v['acuanC'], 'sumber_acuan' => $v['sumberAcuan'], 'dt_c' => $dt, 'status' => $status,
            'dt_waspada_c' => (float)($b['dt_waspada_c'] ?? 10), 'dt_kritis_c' => (float)($b['dt_kritis_c'] ?? 25), 'jenis_temuan_id' => '',
            // id Drive diisi arsip (INSPEKSI_FOTO SUHU); dipertahankan bila titik yang sama ditimpa tanpa foto baru
            'foto_thermal_file_id' => $fotoSiap ? '' : teks($lamaBaris['foto_thermal_file_id'] ?? null), 'foto_thermal_link' => $fotoSiap ? '' : teks($lamaBaris['foto_thermal_link'] ?? null), 'sumber_temuan' => '',
            'suhu_id' => $suhuId, 'tiang_realisasi_id' => $id, 'tiang_id' => $d['tiangId'], 'realisasi_id' => (string)$real['realisasi_id'], 'temuan_id' => '', 'batas_id' => teks($b['batas_id'] ?? null),
            'jenis_sambungan_id' => $v['jenisSambunganId'] ?? ''];
        if (in_array($v['komponen'], ['SAMBUNGAN', 'JOINT'], true)) {
            $js = null;
            foreach (hartekMasterSemua($pdo, 'db_Jenis_Sambungan') as $r) if (teks($r['jenis_sambungan_id'] ?? null) === ($v['jenisSambunganId'] ?? '-')) $js = $r;
            if ($js === null) throw hartekGalat('FIELD_WAJIB', 'jenisSambunganId');
            $row['jenis_sambungan'] = teks($js['nama']);
        }
        // foto termal wajib bila WASPADA / KRITIS: dari kiriman ini, foto titik yang sama sebelumnya, atau menyusul (aturan H4)
        if ($status !== 'NORMAL' && !$fotoSiap && empty($d['fotoMenyusul']) && !tiangInsAdaFoto($pdo, 'SUHU', $suhuId, 'THERMAL')
            && teks($lamaBaris['foto_thermal_file_id'] ?? null) === '') {
            throw hartekGalat('FIELD_WAJIB', 'foto termal ' . $v['komponen'] . ' fasa ' . $v['fasa']);
        }
        if ($fotoSiap) hartekSimpanFoto($pdo, 'SUHU', $suhuId, (string)$real['kode_header'], $fotoSiap, $dibuat);
        if ($status !== 'NORMAL') {
            $jt = $jenis[teks($b['jenis_temuan_id'] ?? null)] ?? null;
            if ($jt === null) throw hartekGalat('JENIS_TEMUAN_TIDAK_VALID', 'batas suhu ' . $v['komponen']);
            $row['jenis_temuan_id'] = $jt['jenisTemuanId'];
            $kunci = tiangInsKunciTitik($row);
            $lamaId = $titikLama[$kunci] ?? null;
            $terbukaSama = null;
            foreach ($terbuka as $t) {
                if (isset($temuanLama[(string)$t['temuan_id']]) || !tiangInsKunciSama($t, $itemId, $jt['jenisTemuanId'], $penyulang, false)) continue;
                $terbukaSama = $t; break;
            }
            $sambunganSama = null;   // sambungan / joint: titik yang sama dicari lewat baris suhu temuan terbuka (lokasi + jenis + fasa + gawang)
            if ($terbukaSama !== null && in_array($v['komponen'], ['SAMBUNGAN', 'JOINT'], true)) {
                $q = $pdo->prepare('SELECT * FROM ins_tiang_suhu WHERE temuan_id = ?');
                $q->execute([(string)$terbukaSama['temuan_id']]);
                $lainnya = $q->fetch();
                if ($lainnya && tiangInsKunciTitik($lainnya, false) === tiangInsKunciTitik($row, false)) $sambunganSama = $terbukaSama;
                $terbukaSama = null;
            }
            if ($lamaId !== null) {
                $pakai[$lamaId] = 'LAMA_SENDIRI';
                $row['temuan_id'] = $lamaId;
                $row['sumber_temuan'] = 'BARU';
                $pdo->prepare('UPDATE ins_temuan SET jumlah = 1, tingkat_suhu = ?, jenis_temuan_id = ?, jenis_temuan = ?, timestamp_update = ?, diubah_oleh = ?, revision = revision + 1 WHERE temuan_id = ?')
                    ->execute([$status, $jt['jenisTemuanId'], $jt['nama'], sekarangIsoTiang(), $p['userId'], $lamaId]);
                // foto termal juga menjadi foto temuan (temuan dibuat dari titik ini)
                if ($fotoSiap) hartekSimpanFoto($pdo, 'TEMUAN', $lamaId, (string)$real['kode_header'], ['TEMUAN' => $fotoSiap['THERMAL']], $dibuat);
            } elseif ($terbukaSama !== null) {   // peralatan: temuan terbuka yang sama = tautkan, tidak dibuat baru
                $row['temuan_id'] = (string)$terbukaSama['temuan_id'];
                $row['sumber_temuan'] = 'LAMA';
                $ringkas['ditautkan'][] = teks($terbukaSama['kode_temuan']);
            } elseif ($sambunganSama !== null && ($v['titikSama'] ?? '') === '') {
                throw hartekGalat('TITIK_BELUM_DIJAWAB', $row['jenis_sambungan'] . ' fasa ' . $v['fasa']);
            } elseif ($sambunganSama !== null && $v['titikSama'] === 'SAMA') {
                $row['temuan_id'] = (string)$sambunganSama['temuan_id'];
                $row['sumber_temuan'] = 'LAMA';
                $ringkas['ditautkan'][] = teks($sambunganSama['kode_temuan']);
            } else {
                $deskripsi = trim($row['komponen'] . ' Fasa ' . $v['fasa'] . ' dT ' . $dt . ' C (' . $status . ')' . (($v['keterangan'] ?? '') !== '' ? ' - ' . $v['keterangan'] : ''));
                $tid = tiangInsTulisTemuan($pdo, $d, $penyulang, $real, $tanggal, $id, $m, $jt, $deskripsi, 1, $v['fasa'], $status, $suhuId, $p);
                if ($fotoSiap) hartekSimpanFoto($pdo, 'TEMUAN', $tid, (string)$real['kode_header'], ['TEMUAN' => $fotoSiap['THERMAL']], $dibuat);
                $pakai[$tid] = 'BARU';
                $row['temuan_id'] = $tid;
                $row['sumber_temuan'] = 'BARU';
                $ringkas['baru']++;
            }
        }
        $hasil[] = $row;
    }
    // titik lama yang tidak dikirim lagi: foto termalnya ikut dibuang (barisnya dihapus pemanggil)
    foreach ($barisLama as $k => $s) {
        if (isset($dipakaiLagi[$k])) continue;
        $pdo->prepare('DELETE FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ?')->execute(['SUHU', (string)$s['suhu_id']]);
    }
    return $hasil;
}

/** Ada foto [$slot] milik [$pemilik] / [$id] di server (belum / sudah diarsip). */
function tiangInsAdaFoto(PDO $pdo, string $pemilik, string $id, string $slot): bool
{
    $q = $pdo->prepare('SELECT 1 FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?');
    $q->execute([$pemilik, $id, $slot]);
    return (bool)$q->fetchColumn();
}

/**
 * unggahFotoInspeksiTiang { tiangRealisasiId, jenis: TEMUAN | THERMAL, itemId + jenisTemuanId (TEMUAN) | titik {komponen, lokasi, fasa,
 * jenisSambunganId, gawangDari, gawangKe, titikKe} (THERMAL), foto {sha256, ukuranByte, data} } (aturan offline H4, 3 Des 2026):
 * foto yang menyusul sesudah data baris tiang masuk (simpanInspeksiTiang dengan fotoMenyusul). Kunci = idLokal baris + item / titik,
 * jadi kirim ulang hanya mengganti foto yang sama. Foto termal titik yang menghasilkan temuan baru juga dipasang sebagai foto temuan.
 */
function aksiUnggahFotoInspeksiTiang(array $data, array $tiket): array
{
    $p = tiangInsWajibPetugas($tiket);
    $foto = $data['foto'] ?? null;
    $titik = $data['titik'] ?? null;
    unset($data['foto'], $data['titik']);
    $d = hartekValidasi($data, ['tiangRealisasiId' => ['t' => 'uuid', 'wajib' => true], 'jenis' => ['t' => 'pilihan', 'pilihan' => ['TEMUAN', 'THERMAL'], 'wajib' => true], 'slot' => ['t' => 'pilihan', 'pilihan' => ['TEMUAN', 'TIANG']],
        'itemId' => ['t' => 'teks', 'maks' => 20], 'jenisTemuanId' => ['t' => 'teks', 'maks' => 60]]);
    if (!is_array($foto)) throw hartekGalat('FIELD_WAJIB', 'foto');
    $pdo = db();
    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $foto, $titik): array {
        $baris = hartekCari($pdo, 'ins_tiang', 'tiang_realisasi_id', $d['tiangRealisasiId']);
        if ($baris === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'tiang');
        if ((string)$baris['tim_id'] !== $p['timId']) throw hartekGalat('BUKAN_MILIK_TIM', 'tiang');
        $folder = (string)$baris['kode_header'];
        if ($d['jenis'] === 'TEMUAN') {
            if (!isset($d['itemId'], $d['jenisTemuanId'])) throw hartekGalat('FIELD_WAJIB', 'itemId');
            $q = $pdo->prepare('SELECT temuan_id FROM ins_temuan WHERE tiang_realisasi_id = ? AND item_id = ? AND jenis_temuan_id = ?');
            $q->execute([$d['tiangRealisasiId'], $d['itemId'], $d['jenisTemuanId']]);
            $tid = $q->fetchColumn();
            // temuan dobel yang ditautkan ke temuan lama tidak punya baris sendiri: foto tidak dibutuhkan
            if ($tid === false) return ['diterima' => false, 'alasan' => 'TEMUAN_TIDAK_ADA'];
            $slot = $d['slot'] ?? 'TEMUAN';   // 6 Des 2026: TEMUAN (foto temuan) atau TIANG (foto tiang), keduanya ke db_temuan_inspeksi
            $siap = hartekBacaFoto([$slot => $foto], 'TEMUAN');
            $k = hartekSimpanFoto($pdo, 'TEMUAN', (string)$tid, $folder, $siap, $dibuat);
            return ['diterima' => true, 'temuanId' => (string)$tid, 'slot' => $slot, 'sha256' => $k[$slot]['sha256']];
        }
        if (!is_array($titik)) throw hartekGalat('FIELD_WAJIB', 'titik');
        $kunci = tiangInsKunciTitik(['komponen' => teks($titik['komponen'] ?? null), 'lokasi' => teks($titik['lokasi'] ?? null), 'fasa' => teks($titik['fasa'] ?? null),
            'jenis_sambungan_id' => teks($titik['jenisSambunganId'] ?? null), 'gawang_dari' => teks($titik['gawangDari'] ?? null), 'gawang_ke' => teks($titik['gawangKe'] ?? null),
            'titik_ke' => isset($titik['titikKe']) && is_numeric($titik['titikKe']) ? (int)$titik['titikKe'] : null]);
        $q = $pdo->prepare('SELECT * FROM ins_tiang_suhu WHERE tiang_realisasi_id = ?');
        $q->execute([$d['tiangRealisasiId']]);
        $row = null;
        foreach ($q->fetchAll() as $s) if (tiangInsKunciTitik($s) === $kunci) { $row = $s; break; }
        if ($row === null) return ['diterima' => false, 'alasan' => 'TITIK_TIDAK_ADA'];
        $siap = hartekBacaFoto(['THERMAL' => $foto], 'SUHU');
        $k = hartekSimpanFoto($pdo, 'SUHU', (string)$row['suhu_id'], $folder, $siap, $dibuat);
        if (teks($row['temuan_id'] ?? null) !== '' && teks($row['sumber_temuan'] ?? null) === 'BARU') {
            hartekSimpanFoto($pdo, 'TEMUAN', (string)$row['temuan_id'], $folder, ['TEMUAN' => $siap['THERMAL']], $dibuat);
        }
        return ['diterima' => true, 'suhuId' => (string)$row['suhu_id'], 'sha256' => $k['THERMAL']['sha256']];
    });
}

/** Identitas titik ukur (komponen, lokasi, fasa, sambungan, gawang, titik ke); $denganTitik = false memakai sebutan titik tanpa urutan. */
function tiangInsKunciTitik(array $s, bool $denganTitik = true): string
{
    $bagian = [teks($s['komponen'] ?? null), teks($s['lokasi'] ?? null), teks($s['fasa'] ?? null), teks($s['jenis_sambungan_id'] ?? null), teks($s['gawang_dari'] ?? null), teks($s['gawang_ke'] ?? null)];
    if ($denganTitik) $bagian[] = (string)($s['titik_ke'] ?? '');
    return implode('|', $bagian);
}

/* ===== km per Tier (form km di awal, rilis R1; keputusan Ketua K12-K16) ===== */

/* ===== baca harian (daftar tiang + Laporan Utama) ===== */

function aksiGetInspeksiTiangHarian(array $data, array $tiket): array
{
    $p = tiangInsWajibPetugas($tiket);
    $d = hartekValidasi($data, ['tanggal' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/']]);
    $tanggal = $d['tanggal'] ?? hartekHariIni();
    $pdo = db();
    $q = $pdo->prepare('SELECT * FROM ins_jar_header WHERE tim_id = ? ORDER BY urut');
    $q->execute([$p['timId']]);
    // 4 Des 2026: SATU header per Tier, jadi beberapa header sehari (urut pembuatan); header lama (tier kosong) ikut apa adanya
    $headers = [];
    foreach ($q->fetchAll() as $h) {
        if (hartekTanggal($pdo, $h, INSJAR_HEADER['tanggalAwalan']) !== $tanggal || teks($h['status']) !== 'AKTIF') continue;
        $headers[] = $h;
    }
    if (!$headers) return ['tanggal' => $tanggal, 'header' => null, 'headers' => [], 'laporan' => [], 'tiang' => []];
    $laporan = [];
    $tiang = [];
    $riwayat = $pdo->prepare("SELECT COUNT(*) FROM ins_tiang WHERE tiang_id = ? AND hasil <> 'TIDAK_DITEMUKAN' AND realisasi_id <> ?");
    foreach ($headers as $hdr) {
        $headerId = (string)$hdr['header_id'];
        $q = $pdo->prepare('SELECT * FROM ins_jar_realisasi WHERE header_id = ? ORDER BY urut');
        $q->execute([$headerId]);
        foreach ($q->fetchAll() as $r) {
            $laporan[] = ['headerId' => $headerId, 'realisasiId' => (string)$r['realisasi_id'], 'kodeRealisasi' => teks($r['kode_realisasi']), 'penyulang' => teks($r['penyulang']), 'tier' => teks($r['tier']),
                'section' => teks($r['section']), 'totalTiang' => ns($r['total_tiang']), 'jumlahTemuan' => ns($r['jumlah_temuan']), 'kmAwal' => ns($r['km_awal']), 'kmAkhir' => ns($r['km_akhir']),
                'kendala' => teks($r['kendala']), 'ditutupPada' => teks($r['ditutup_pada']), 'panjangKm' => ns($r['panjang_km']), 'statusPanjang' => teks($r['status_panjang']),
                'metodePanjang' => teks($r['metode_panjang']), 'revision' => hartekRev($r['revision'])];
        }
        $q = $pdo->prepare('SELECT * FROM ins_tiang WHERE header_id = ? ORDER BY urut');
        $q->execute([$headerId]);
        foreach ($q->fetchAll() as $t) {
            // 3 Des 2026: tiang tidak ditemukan dihitung hanya bila pernah diinspeksi sebelumnya (v22-2), sama dengan tiangInsHitungRealisasi
            $dihitung = true;
            if ($t['hasil'] === 'TIDAK_DITEMUKAN') {
                $riwayat->execute([(string)$t['tiang_id'], (string)$t['realisasi_id']]);
                $dihitung = (int)$riwayat->fetchColumn() > 0;
            }
            $tiang[] = ['headerId' => $headerId, 'dihitung' => $dihitung, 'tiangRealisasiId' => (string)$t['tiang_realisasi_id'], 'kodeTiangRealisasi' => teks($t['kode_tiang_realisasi']), 'realisasiId' => teks($t['realisasi_id']), 'tiangId' => teks($t['tiang_id']),
                'nomorTiang' => teks($t['nomor_tiang']), 'penyulang' => teks($t['penyulang']), 'tier' => teks($t['tier']), 'hasil' => teks($t['hasil']), 'adaTemuan' => teks($t['ada_temuan']),
                'jumlahTemuan' => ns($t['jumlah_temuan']), 'alasanTidakDitemukan' => teks($t['alasan_tidak_ditemukan']), 'jumlahWaspada' => ns($t['jumlah_waspada']), 'jumlahKritis' => ns($t['jumlah_kritis']),
                'penghubung' => teks($t['penghubung']), 'revision' => hartekRev($t['revision'])];
        }
    }
    $daftar = array_map(fn ($h) => ['headerId' => (string)$h['header_id'], 'kodeHeader' => (string)$h['kode_header'], 'tier' => teks($h['tier'] ?? null), 'kmAwal' => ns($h['km_awal']),
        'kmAkhir' => ns($h['km_akhir']), 'kendala' => teks($h['kendala']), 'revision' => hartekRev($h['revision']), 'ditutup' => insHeaderDitutup($h)], $headers);
    return ['tanggal' => $tanggal, 'header' => ['headerId' => $daftar[0]['headerId'], 'kodeHeader' => $daftar[0]['kodeHeader']], 'headers' => $daftar, 'laporan' => $laporan, 'tiang' => $tiang];
}

/**
 * 5 Des 2026 (S11): isian Tier 1 satu tiang pada satu penyulang yang SUDAH tersimpan hari ini (header Tier ini), supaya HP membukanya untuk diubah.
 * Hanya baris milik tim ini. Foto tidak ikut (tetap di server; simpan ulang tanpa foto baru mempertahankannya). -> { ada: false } bila belum ada.
 */
function aksiGetIsianInspeksiTiang(array $data, array $tiket): array
{
    $p = tiangInsWajibPetugas($tiket);
    $d = hartekValidasi($data, ['tiangId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40], 'penyulang' => ['t' => 'teks', 'wajib' => true, 'maks' => 80],
        'tier' => ['t' => 'pilihan', 'pilihan' => INSJAR_TIER, 'wajib' => true]]);
    $pdo = db();
    $hdr = tiangInsHeaderHariIni($pdo, $p, $d['tier']);
    if ($hdr === null) return ['ada' => false];
    $penyulang = insLokasiJaringan($pdo, $d['penyulang'], '', false)['penyulang'];
    $q = $pdo->prepare('SELECT * FROM ins_tiang WHERE header_id = ? AND tiang_id = ? AND penyulang = ? AND COALESCE(tier, \'\') = ? AND hasil <> \'TIDAK_DITEMUKAN\'');
    $q->execute([(string)$hdr['header_id'], $d['tiangId'], $penyulang, tiangInsTierAngka($d['tier'])]);
    $t = $q->fetch();
    if (!$t || (string)$t['tim_id'] !== $p['timId']) return ['ada' => false];
    $id = (string)$t['tiang_realisasi_id'];
    $q = $pdo->prepare('SELECT ditutup_pada FROM ins_jar_realisasi WHERE realisasi_id = ?');
    $q->execute([(string)$t['realisasi_id']]);
    $ditutup = teks($q->fetchColumn() ?: '') !== '';
    if ($d['tier'] === 'Tier 2') {   // 5 Des 2026: Tier 2 = titik suhu tersimpan (bukan item checklist)
        $q = $pdo->prepare('SELECT * FROM ins_tiang_suhu WHERE tiang_realisasi_id = ?');
        $q->execute([$id]);
        $suhu = [];
        foreach ($q->fetchAll() as $r) {
            $suhu[] = ['komponen' => teks($r['komponen']), 'lokasi' => teks($r['lokasi']), 'fasa' => teks($r['fasa']), 'suhuC' => ns($r['suhu_c']), 'acuanC' => ns($r['acuan_c']),
                'sumberAcuan' => teks($r['sumber_acuan']), 'jenisSambunganId' => teks($r['jenis_sambungan_id'] ?? null), 'gawangDari' => teks($r['gawang_dari']), 'gawangKe' => teks($r['gawang_ke']),
                'jarakDariTiangM' => ns($r['jarak_dari_tiang_m']), 'titikKe' => ns($r['titik_ke']), 'status' => teks($r['status']),
                'adaFoto' => teks($r['foto_thermal_file_id']) !== '' || teks($r['foto_thermal_link']) !== ''];
        }
        return ['ada' => true, 'tiangRealisasiId' => $id, 'hasil' => teks($t['hasil']), 'ditutup' => $ditutup, 'item' => [], 'suhu' => $suhu, 'identitas' => tiangInsIdentitas($pdo, $t),
            'bebanA' => ns($t['beban_a']), 'tanpaSambungan' => teks($t['tanpa_sambungan']) === 'YA'];
    }
    $checklist = tiangInsChecklist($pdo);
    $q = $pdo->prepare('SELECT * FROM ins_tiang_item WHERE tiang_realisasi_id = ?');
    $q->execute([$id]);
    $item = [];
    foreach ($q->fetchAll() as $r) $item[teks($r['item_id'])] = ['itemId' => teks($r['item_id']), 'status' => teks($r['status']), 'keterangan' => teks($r['keterangan']), 'temuan' => []];
    $q = $pdo->prepare('SELECT * FROM ins_temuan WHERE tiang_realisasi_id = ? ORDER BY urut');
    $q->execute([$id]);
    foreach ($q->fetchAll() as $tm) {
        $iid = teks($tm['item_id']);
        if (!isset($item[$iid])) continue;
        $awalan = teks($checklist[$iid]['label'] ?? '') . ' - ';
        $desk = teks($tm['deskripsi']);
        // 6 Des 2026: foto yang SUDAH ada di server (slot TEMUAN / TIANG) supaya HP tidak meminta foto ulang dan bisa menampilkannya (foto lokal HP dihapus setelah terkirim)
        $fb = hartekFotoBaris($pdo, 'TEMUAN', (string)$tm['temuan_id'], $tm);
        $fotoAda = array_values(array_unique(array_merge($fb['fotoServer'], array_keys((array)$fb['foto']))));
        $item[$iid]['temuan'][] = ['temuanId' => (string)$tm['temuan_id'], 'kodeTemuan' => teks($tm['kode_temuan']), 'jenisTemuanId' => teks($tm['jenis_temuan_id']),
            'jumlah' => (int)($tm['jumlah'] ?? 1), 'keterangan' => strpos($desk, $awalan) === 0 ? substr($desk, strlen($awalan)) : '', 'statusWo' => teks($tm['status_wo']), 'fotoServer' => $fotoAda];
    }
    return ['ada' => true, 'tiangRealisasiId' => $id, 'hasil' => teks($t['hasil']), 'ditutup' => $ditutup, 'item' => array_values($item), 'identitas' => tiangInsIdentitas($pdo, $t)];
}

/** Identitas tiang untuk header layar rincian di HP (6 Des 2026): nomor, penyulang, section, segmen, sisi jalan (data verifikasi), Tier, jam. */
function tiangInsIdentitas(PDO $pdo, array $t): array
{
    $sisi = '';
    try {
        $q = $pdo->prepare('SELECT sisi_jalan FROM tiang_tiang WHERE tiang_id = ?');
        $q->execute([teks($t['tiang_id'] ?? null)]);
        $sisi = teks($q->fetchColumn() ?: null);
    } catch (Throwable $e) {
        $sisi = '';
    }
    $segmen = teks($t['segmen'] ?? null) ?: insSegmenTiang($pdo, teks($t['tiang_id'] ?? null), teks($t['penyulang'] ?? null));
    return ['nomorTiang' => teks($t['nomor_tiang'] ?? null), 'penyulang' => teks($t['penyulang'] ?? null), 'section' => teks($t['section'] ?? null), 'segmen' => $segmen,
        'sisiJalan' => $sisi, 'tier' => teks($t['tier'] ?? null) === '2' ? 'Tier 2' : 'Tier 1', 'jam' => teks($t['jam'] ?? null)];
}

/* ===== registri ===== */

return [
    // 9 Des 2026 (Ketua): pemakai Laporan C4A (menu OPS_INPUT_TEMUAN) ikut boleh membaca master checklist + jenis temuan
    'getMasterInspeksiTiang' => ['menu' => ['OPS_INSJAR_INPUT', 'OPS_INPUT_TEMUAN'], 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetMasterInspeksiTiang'],
    'getTemuanTerbukaTiang' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetTemuanTerbukaTiang'],
    'getInspeksiTiangHarian' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetInspeksiTiangHarian'],
    'getIsianInspeksiTiang' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetIsianInspeksiTiang'],
    'simpanInspeksiTiang' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanInspeksiTiang'],
    'unggahFotoInspeksiTiang' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUnggahFotoInspeksiTiang'],
];
