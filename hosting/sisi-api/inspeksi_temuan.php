<?php

/**

 * Aksi Inspeksi Jaringan (petugas tim INSPEKSI_JARINGAN) dan Temuan di inspeksi.php

 * (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md Task 5). Aturan dipindah APA ADANYA dari backend/src/modules/07_Inspeksi/0703_InsJar.js:

 * satu header AKTIF per tim per hari per Tier (4 Des 2026; perangkat lain bergabung), penyulang utama (realisasi) = penyulang + tier + section tanpa ganda,

 * temuan menempel ke penyulang utama, tulis hari ini saja, kiriman ulang aman lewat idBaris.

 */

declare(strict_types=1);



if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }



require_once __DIR__ . '/inspeksi_umum.php';



function insjarWajibPetugas(array $tiket): array

{

    return insWajibPetugas($tiket, 'INSPEKSI_JARINGAN');

}



function aksiGetMasterInsJar(array $d, array $tiket): array

{

    insjarWajibPetugas($tiket);

    $pdo = db();

    return ['objekInspeksi' => ['Jaringan'], 'penyulang' => insPetaJaringan($pdo)['penyulang'], 'jenisTemuan' => insJenisTemuanAktif($pdo, 'Jaringan', ''), 'tier' => INSJAR_TIER];

}



function aksiGetInsJarHarian(array $data, array $tiket): array

{

    $p = insjarWajibPetugas($tiket);

    $d = hartekValidasi($data, ['tanggal' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/']]);

    return insJarHarianDoc(db(), $p['timId'], $d['tanggal'] ?? hartekHariIni());

}



/**

 * Dokumen laporan Inspeksi Jaringan satu tim pada satu tanggal (bentuk jawaban getInsJarHarian). Dipakai aksi petugas DAN ekspor_inspeksi.php

 * (jenis insjar_harian): Apps Script menyegel laporan terhadap data MySQL yang sama dengan yang dibaca HP, bukan terhadap Sheet salinan 10 menit.

 */

function insJarHarianDoc(PDO $pdo, string $timId, string $tanggal): array

{

    $q = $pdo->prepare('SELECT * FROM ins_jar_header WHERE tim_id = ? ORDER BY urut');

    $q->execute([$timId]);

    $headers = [];   // 4 Des 2026: satu header per Tier = beberapa header sehari (urut pembuatan)

    foreach ($q->fetchAll() as $h) {

        if (hartekTanggal($pdo, $h, INSJAR_HEADER['tanggalAwalan']) !== $tanggal || teks($h['status']) !== 'AKTIF') continue;

        $temu = hartekPerHeader($pdo, 'ins_temuan', (string)$h['header_id']);

        $tiangHeader = hartekPerHeader($pdo, 'ins_tiang', (string)$h['header_id']);

        $realisasi = [];

        foreach (hartekPerHeader($pdo, 'ins_jar_realisasi', (string)$h['header_id']) as $r) {

            $realisasi[] = [

                'realisasiId' => (string)$r['realisasi_id'], 'kodeRealisasi' => teks($r['kode_realisasi']), 'penyulang' => teks($r['penyulang']), 'tier' => teks($r['tier']),

                'section' => teks($r['section']), 'totalTiang' => ns($r['total_tiang']), 'revision' => hartekRev($r['revision']),

                // 6 Des 2026 (laporan WA per segmen): rincian tiang + jarak per segmen dari tiang yang diinspeksi, dan panjang realisasi (jarak jalan, bila sudah dihitung)

                'segmenRinci' => insRincianSegmen(array_values(array_filter($tiangHeader, fn ($x) => (string)$x['realisasi_id'] === (string)$r['realisasi_id'])), $pdo),

                'kmTiang' => insJarakRantaiTiang(array_values(array_filter($tiangHeader, fn ($x) => (string)$x['realisasi_id'] === (string)$r['realisasi_id']))),

                'panjangKm' => ns($r['panjang_km']), 'statusPanjang' => teks($r['status_panjang']),

                'temuan' => array_values(array_map(function ($t) use ($pdo) {

                    $o = insTemuanKeHp($pdo, $t);

                    if ($o['segmen'] === '') $o['segmen'] = insSegmenTiang($pdo, teks($t['tiang_id'] ?? null), teks($t['penyulang'] ?? null));   // temuan lama tanpa segmen

                    return $o;

                }, array_filter($temu, fn ($t) => (string)$t['realisasi_id'] === (string)$r['realisasi_id']))),

            ];

        }

        $headers[] = [

            'headerId' => (string)$h['header_id'], 'kodeHeader' => (string)$h['kode_header'], 'hari' => teks($h['hari']), 'revision' => hartekRev($h['revision']),

            'koordinatAwal' => teks($h['koordinat_awal']), 'koordinatAkhir' => teks($h['koordinat_akhir']), 'kmAwal' => ns($h['km_awal']), 'kmAkhir' => ns($h['km_akhir']), 'kendala' => teks($h['kendala']),

            'tier' => teks($h['tier'] ?? null), 'realisasi' => $realisasi,

        ];

    }

    if (!$headers) return ['tanggal' => $tanggal, 'header' => null, 'realisasi' => [], 'headers' => []];

    // header + realisasi = header pertama (masa peralihan, APK <= 1.0.96 hanya membaca satu header); APK baru membaca headers[]

    $pertama = $headers[0];

    unset($pertama['realisasi']);

    return ['tanggal' => $tanggal, 'header' => $pertama, 'realisasi' => $headers[0]['realisasi'], 'headers' => $headers];

}



/** Jarak garis lurus dua titik (km), rumus haversine. */

function insJarakKm(float $lat1, float $lng1, float $lat2, float $lng2): float

{

    $r = 6371.0088;

    $p1 = deg2rad($lat1);

    $p2 = deg2rad($lat2);

    $dp = $p2 - $p1;

    $dl = deg2rad($lng2 - $lng1);

    $a = sin($dp / 2) ** 2 + cos($p1) * cos($p2) * sin($dl / 2) ** 2;

    return 2 * $r * asin(min(1.0, sqrt($a)));

}



/**

 * Rincian per segmen satu realisasi (laporan WA, 6 Des 2026): [{segmen, tiang, km}] urut kemunculan hulu -> hilir (urutan_jalur, lalu urutan_inspeksi).

 * tiang = jumlah tiang berbeda yang ditemukan (hasil TIDAK_DITEMUKAN tidak dihitung). km = jumlah jarak garis lurus tiang ke tiang BERURUTAN di segmen

 * yang sama (jarak antar segmen tidak dihitung; tiang tanpa koordinat memutus rantai). Segmen kosong dikumpulkan sebagai ''.

 */

/**

 * Total jarak (km) antar tiang BERURUTAN dalam satu realisasi, tanpa memandang segmen (8 Des 2026, permintaan Ketua:

 * "kms penyulang = total keseluruhan jarak antar tiang dari penyulang yang diinspeksi hari itu"). Aturannya sama dengan

 * insRincianSegmen: urut urutan_jalur lalu urutan_inspeksi, tiang TIDAK_DITEMUKAN dilewati, tiang tanpa koordinat memutus rantai.

 */

function insJarakRantaiTiang(array $baris): float

{

    $baris = insUrutTiangPeriksa($baris);

    $km = 0.0;

    $akhir = null;

    $sudah = [];

    foreach ($baris as $b) {

        $id = teks($b['tiang_id'] ?? null) ?: teks($b['kode_tiang_realisasi'] ?? null);

        if ($id !== '' && isset($sudah[$id])) continue;

        $sudah[$id] = true;

        $lat = $b['lat'] ?? null;

        $lng = $b['lng'] ?? null;

        if (!is_numeric($lat) || !is_numeric($lng) || ((float)$lat == 0.0 && (float)$lng == 0.0)) { $akhir = null; continue; }

        if ($akhir !== null) $km += insJarakKm($akhir[0], $akhir[1], (float)$lat, (float)$lng);

        $akhir = [(float)$lat, (float)$lng];

    }

    return round($km, 3);

}



/** Baris tiang yang diinspeksi (bukan TIDAK_DITEMUKAN) urut hulu -> hilir: urutan_jalur lalu urutan_inspeksi. */

function insUrutTiangPeriksa(array $baris): array

{

    $baris = array_values(array_filter($baris, fn ($b) => teks($b['hasil'] ?? null) !== 'TIDAK_DITEMUKAN'));

    usort($baris, fn ($a, $b) => ((int)($a['urutan_jalur'] ?? 0) <=> (int)($b['urutan_jalur'] ?? 0)) ?: ((int)($a['urutan_inspeksi'] ?? 0) <=> (int)($b['urutan_inspeksi'] ?? 0)));

    return $baris;

}



function insRincianSegmen(array $baris, ?PDO $pdo = null): array

{

    $baris = insUrutTiangPeriksa($baris);

    $hasil = [];

    $sudah = [];

    $akhir = [];   // titik terakhir per segmen

    foreach ($baris as $b) {

        $id = teks($b['tiang_id'] ?? null) ?: teks($b['kode_tiang_realisasi'] ?? null);

        if ($id !== '' && isset($sudah[$id])) continue;

        $sudah[$id] = true;

        $sg = teks($b['segmen'] ?? null);

        // baris lama (sebelum kolom segmen terisi): ambil dari master segmen tiang pada penyulang itu

        if ($sg === '' && $pdo !== null) $sg = insSegmenTiang($pdo, teks($b['tiang_id'] ?? null), teks($b['penyulang'] ?? null));

        if (!isset($hasil[$sg])) $hasil[$sg] = ['segmen' => $sg, 'tiang' => 0, 'km' => 0.0];

        $hasil[$sg]['tiang']++;

        $lat = $b['lat'] ?? null;

        $lng = $b['lng'] ?? null;

        if (!is_numeric($lat) || !is_numeric($lng) || ((float)$lat == 0.0 && (float)$lng == 0.0)) {

            $akhir[$sg] = null;

            continue;

        }

        if (($akhir[$sg] ?? null) !== null) $hasil[$sg]['km'] += insJarakKm($akhir[$sg][0], $akhir[$sg][1], (float)$lat, (float)$lng);

        $akhir[$sg] = [(float)$lat, (float)$lng];

    }

    return array_values(array_map(fn ($x) => ['segmen' => $x['segmen'], 'tiang' => $x['tiang'], 'km' => round($x['km'], 3)], $hasil));

}



/**

 * 8 Des 2026 (Ketua): ADMIN membuka kembali laporan Tier yang sudah diisi KM akhir, HANYA untuk tanggal hari ini.

 * Yang dikosongkan: km_akhir + kendala header, ditutup_pada + status_panjang + metode_panjang semua realisasi header itu.

 * km_awal dan seluruh data inspeksi (tiang / temuan / foto) TIDAK disentuh, jadi petugas bisa melanjutkan lalu menutup lagi.

 * Angka km lama tercatat di log audit. Khusus ADMIN / SUPER (registri tanpa flag petugas).

 */

/**

 * 9 Des 2026 (Ketua): admin membuka layar laporan Inspeksi Jaringan satu tim dari Operasi -> Laporan per Tim. Mengembalikan

 * header hari itu per Tier (km awal / km akhir / ditutup / jumlah penyulang) supaya admin bisa memilih yang mau dibuka kembali.

 */

function aksiGetInsJarAdminHariIni(array $data, array $tiket): array

{

    $d = hartekValidasi($data, ['timId' => ['t' => 'teks', 'wajib' => true, 'maks' => 40], 'tanggal' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/']]);

    $tanggal = $d['tanggal'] ?? hartekHariIni();

    $pdo = db();

    $q = $pdo->prepare('SELECT * FROM ins_jar_header WHERE tim_id = ? ORDER BY urut');

    $q->execute([$d['timId']]);

    $hitung = $pdo->prepare('SELECT COUNT(*) AS penyulang, COALESCE(SUM(total_tiang), 0) AS tiang FROM ins_jar_realisasi WHERE header_id = ?');

    $tier = [];

    foreach ($q->fetchAll() as $h) {

        if (hartekTanggal($pdo, $h, INSJAR_HEADER['tanggalAwalan']) !== $tanggal || teks($h['status']) !== 'AKTIF') continue;

        $hitung->execute([(string)$h['header_id']]);

        $j = $hitung->fetch() ?: ['penyulang' => 0, 'tiang' => 0];

        $tier[] = ['headerId' => (string)$h['header_id'], 'kodeHeader' => teks($h['kode_header']), 'tier' => teks($h['tier'] ?? null),

            'kmAwal' => ns($h['km_awal']), 'kmAkhir' => ns($h['km_akhir']), 'kendala' => teks($h['kendala']), 'ditutup' => insHeaderDitutup($h),

            'penyulang' => (int)$j['penyulang'], 'totalTiang' => (int)$j['tiang'], 'revision' => hartekRev($h['revision'] ?? 0)];

    }

    return ['tanggal' => $tanggal, 'timId' => $d['timId'], 'tier' => $tier];

}



function aksiBukaKembaliHeaderInsJar(array $data, array $tiket): array

{

    $d = hartekValidasi($data, ['headerId' => ['t' => 'uuid', 'wajib' => true]]);

    $pdo = db();

    $q = $pdo->prepare('SELECT * FROM ins_jar_header WHERE header_id = ?');

    $q->execute([$d['headerId']]);

    $h = $q->fetch();

    if (!$h || teks($h['status'] ?? null) !== 'AKTIF') throw hartekGalat('DATA_TIDAK_DITEMUKAN', $d['headerId']);

    if (!insHeaderDitutup($h)) throw hartekGalat('LAPORAN_BELUM_DITUTUP', teks($h['kode_header']));

    if (hartekTanggal($pdo, $h, INSJAR_HEADER['tanggalAwalan']) !== hartekHariIni()) throw hartekGalat('LAPORAN_BUKAN_HARI_INI', teks($h['kode_header']));

    $kmAwal = teks($h['km_awal'] ?? null);

    $kmAkhir = teks($h['km_akhir'] ?? null);

    $p = ['userId' => (string)($tiket['u'] ?? '')];

    $sekarang = sekarangIsoTiang();

    denganTransaksi($pdo, function () use ($pdo, $d, $p, $sekarang, $h, $kmAwal, $kmAkhir): void {

        $pdo->prepare('UPDATE ins_jar_header SET km_akhir = NULL, kendala = NULL, timestamp_update = ?, diubah_oleh = ?, revision = revision + 1 WHERE header_id = ?')

            ->execute([$sekarang, $p['userId'], $d['headerId']]);

        $pdo->prepare("UPDATE ins_jar_realisasi SET ditutup_pada = NULL, status_panjang = '', metode_panjang = '', timestamp_update = ?, diubah_oleh = ?, revision = revision + 1 WHERE header_id = ?")

            ->execute([$sekarang, $p['userId'], $d['headerId']]);

        hartekAudit($pdo, $p, 'INSJAR_BUKA_KEMBALI', teks($h['kode_header'] ?? null), 'km ' . $kmAwal . ' - ' . $kmAkhir . ' dibuka kembali oleh admin');

    });

    return ['headerId' => $d['headerId'], 'kodeHeader' => teks($h['kode_header'] ?? null), 'kmAwal' => $kmAwal, 'kmAkhirLama' => $kmAkhir,

        'ditutup' => false, 'revision' => hartekRev($h['revision'] ?? 0) + 1];

}



function aksiBuatHeaderInsJar(array $data, array $tiket): array

{

    return insHeaderBuat($data, insjarWajibPetugas($tiket), INSJAR_HEADER);

}



function aksiUbahHeaderInsJar(array $data, array $tiket): array

{

    return insHeaderUbah($data, insjarWajibPetugas($tiket), INSJAR_HEADER);

}



/* ===== penyulang utama (realisasi) ===== */



const INSJAR_SKEMA_REALISASI = [

    'tier' => ['t' => 'pilihan', 'pilihan' => INSJAR_TIER], 'section' => ['t' => 'teks', 'maks' => 80], 'totalTiang' => ['t' => 'angka', 'min' => 0, 'max' => 9999, 'bulat' => true],

];



/** Penyulang + tier + section yang sama tidak boleh dua kali di satu header. */

function insjarCekRealisasiGanda(PDO $pdo, string $headerId, string $penyulang, string $tier, string $section, ?string $kecualiId): void

{

    $q = $pdo->prepare('SELECT realisasi_id, penyulang, tier, section FROM ins_jar_realisasi WHERE header_id = ?');

    $q->execute([$headerId]);

    foreach ($q->fetchAll() as $r) {

        if ($kecualiId !== null && (string)$r['realisasi_id'] === $kecualiId) continue;

        if (trim((string)$r['penyulang']) === $penyulang && trim((string)($r['tier'] ?? '')) === $tier && trim((string)($r['section'] ?? '')) === $section) {

            throw hartekGalat('REALISASI_GANDA', $penyulang . ($tier !== '' ? ' ' . $tier : '') . ($section !== '' ? ' ' . $section : ''));

        }

    }

}



function aksiSimpanRealisasiInsJar(array $data, array $tiket): array

{

    $p = insjarWajibPetugas($tiket);

    $d = hartekValidasi($data, INSJAR_SKEMA_REALISASI + ['headerId' => ['t' => 'uuid', 'wajib' => true], 'penyulang' => ['t' => 'teks', 'wajib' => true, 'maks' => 80], 'idBaris' => ['t' => 'uuid']]);

    if (!isset($d['tier'])) throw hartekGalat('FIELD_WAJIB', 'tier');

    if (!isset($d['section'])) throw hartekGalat('FIELD_WAJIB', 'section');

    if (!isset($d['totalTiang'])) throw hartekGalat('FIELD_WAJIB', 'totalTiang');

    $pdo = db();

    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {

        $ulang = hartekBarisUlang($pdo, 'ins_jar_realisasi', 'realisasi_id', $d['idBaris'] ?? null, $p);

        if ($ulang) return ['realisasiId' => (string)$ulang['realisasi_id'], 'kodeRealisasi' => (string)$ulang['kode_realisasi'], 'duplikat' => true];

        $hdr = hartekIndukMilikTim($pdo, 'ins_jar_header', 'header_id', $d['headerId'], $p, 'header', INSJAR_HEADER['tanggalAwalan']);

        if (teks($hdr['tier'] ?? null) !== '' && $d['tier'] !== teks($hdr['tier'])) throw hartekGalat('TIER_BEDA_HEADER', $d['tier']);   // header ber-Tier hanya memuat Tier-nya

        $pen = insLokasiJaringan($pdo, $d['penyulang'], '', false)['penyulang'];

        $sec = insLokasiJaringan($pdo, $pen, $d['section'], true)['section'];

        insjarCekRealisasiGanda($pdo, (string)$hdr['header_id'], $pen, $d['tier'], $sec, null);

        $awalan = $hdr['kode_header'] . '-PNY.';

        $kode = $awalan . hartekUrutKode($pdo, 'ins_jar_realisasi', 'kode_realisasi', $awalan);

        $id = $d['idBaris'] ?? uuidV4();

        hartekSimpan($pdo, 'ins_jar_realisasi', hartekAuditKolom([

            'kode_header' => $hdr['kode_header'], 'kode_realisasi' => $kode, 'tanggal' => hartekTanggal($pdo, $hdr, INSJAR_HEADER['tanggalAwalan']), 'hari' => $hdr['hari'], 'ulp' => $hdr['ulp'],

            'tim' => $hdr['tim'], 'penyulang' => $pen, 'tier' => $d['tier'], 'section' => $sec, 'total_tiang' => $d['totalTiang'], 'jumlah_temuan' => 0,

            'realisasi_id' => $id, 'header_id' => $hdr['header_id'], 'tim_id' => $p['timId'],

        ], $p, sekarangIsoTiang()));

        hartekAudit($pdo, $p, 'INSJAR_REALISASI_SIMPAN', $kode, $pen . ' ' . $d['tier']);

        return ['realisasiId' => $id, 'kodeRealisasi' => $kode];

    });

}



/** Ubah penyulang utama hari ini (tier, section, total tiang); penyulang tidak bisa diubah. Revision wajib; section dikunci bila sudah ada temuan. */

function aksiUbahRealisasiInsJar(array $data, array $tiket): array

{

    $p = insjarWajibPetugas($tiket);

    $d = hartekValidasi($data, INSJAR_SKEMA_REALISASI + ['realisasiId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0]]);

    $pdo = db();

    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {

        $r = hartekIndukMilikTim($pdo, 'ins_jar_realisasi', 'realisasi_id', $d['realisasiId'], $p, 'penyulang utama', INSJAR_HEADER['tanggalAwalan']);

        if ((int)$r['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['realisasiId']);

        $pen = trim((string)$r['penyulang']);

        $u = [];

        $tierBaru = $d['tier'] ?? teks($r['tier']);

        $secBaru = isset($d['section']) ? insLokasiJaringan($pdo, $pen, $d['section'], true)['section'] : teks($r['section']);

        if (isset($d['tier'])) {

            $hdrR = hartekCari($pdo, 'ins_jar_header', 'header_id', (string)$r['header_id']);

            if ($hdrR !== null && teks($hdrR['tier'] ?? null) !== '' && $d['tier'] !== teks($hdrR['tier'])) throw hartekGalat('TIER_BEDA_HEADER', $d['tier']);

        }

        if (isset($d['tier']) || isset($d['section'])) insjarCekRealisasiGanda($pdo, (string)$r['header_id'], $pen, $tierBaru, $secBaru, $d['realisasiId']);

        if (isset($d['tier'])) $u['tier'] = $d['tier'];

        if (isset($d['section']) && $secBaru !== teks($r['section'])) {

            $q = $pdo->prepare('SELECT COUNT(*) FROM ins_temuan WHERE realisasi_id = ?');

            $q->execute([$d['realisasiId']]);

            if ((int)$q->fetchColumn() > 0) throw hartekGalat('SECTION_TERKUNCI', $d['realisasiId']);

            $u['section'] = $secBaru;

        }

        if (isset($d['totalTiang'])) $u['total_tiang'] = $d['totalTiang'];

        if (!$u) throw hartekGalat('FIELD_WAJIB', 'totalTiang');

        $u['timestamp_update'] = sekarangIsoTiang();

        $u['diubah_oleh'] = $p['userId'];

        hartekUbah($pdo, 'ins_jar_realisasi', 'realisasi_id', $d['realisasiId'], $u, (int)$d['revision']);

        hartekAudit($pdo, $p, 'INSJAR_REALISASI_UBAH', (string)$r['kode_realisasi'], implode(', ', array_keys($u)));

        return ['realisasiId' => $d['realisasiId'], 'kodeRealisasi' => (string)$r['kode_realisasi'], 'revision' => (int)$d['revision'] + 1];

    });

}



/* ===== temuan petugas (Inspeksi Jaringan) ===== */







function aksiSimpanTemuanInsJar(array $data, array $tiket): array

{

    $p = insjarWajibPetugas($tiket);

    $foto = $data['foto'] ?? null;

    unset($data['foto']);

    $d = hartekValidasi($data, INSJAR_SKEMA_TEMUAN + ['realisasiId' => ['t' => 'uuid', 'wajib' => true], 'idBaris' => ['t' => 'uuid']]);

    $fotoSiap = hartekBacaFoto($foto, 'TEMUAN');

    $pdo = db();

    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $fotoSiap): array {

        $ulang = hartekBarisUlang($pdo, 'ins_temuan', 'temuan_id', $d['idBaris'] ?? null, $p);

        if ($ulang) return ['temuanId' => (string)$ulang['temuan_id'], 'kodeTemuan' => (string)$ulang['kode_temuan'], 'duplikat' => true];

        $real = hartekIndukMilikTim($pdo, 'ins_jar_realisasi', 'realisasi_id', $d['realisasiId'], $p, 'penyulang utama', INSJAR_HEADER['tanggalAwalan']);

        $tierInspeksi = $d['tierInspeksi'] ?? teks($real['tier']);

        $lokasi = insLokasiJaringan($pdo, (string)$real['penyulang'], (string)$real['section'], true);

        $jenis = insJenisTemuan($pdo, $d['jenisTemuanId'], 'Jaringan', $tierInspeksi);

        $awalan = $real['kode_realisasi'] . '-TJR.';

        $kode = $awalan . hartekUrutKode($pdo, 'ins_temuan', 'kode_temuan', $awalan);

        $id = $d['idBaris'] ?? uuidV4();

        $tanggal = hartekTanggal($pdo, $real, INSJAR_HEADER['tanggalAwalan']);

        hartekSimpan($pdo, 'ins_temuan', hartekAuditKolom([

            'kode_header' => $real['kode_header'], 'kode_realisasi' => $real['kode_realisasi'], 'kode_temuan' => $kode, 'tanggal' => $tanggal, 'hari' => hartekNamaHari($tanggal),

            'ulp' => $real['ulp'], 'tim' => $real['tim'], 'objek_inspeksi' => 'Jaringan', 'tier_inspeksi' => $tierInspeksi, 'penyulang' => $lokasi['penyulang'], 'tier' => $real['tier'],

            'section' => $lokasi['section'], 'segmen' => $d['segmen'] ?? '', 'nomor_tiang' => insNomorTiang($d['nomorTiang'] ?? null), 'jenis_temuan' => $jenis['nama'],

            'deskripsi' => $d['deskripsi'] ?? '', 'koordinat' => hartekTeksKoordinat($d['koordinat'] ?? null), 'lat' => $d['koordinat']['lat'] ?? null, 'lng' => $d['koordinat']['lng'] ?? null,

            'status' => INSJAR_STATUS_TEMUAN, 'sumber' => 'INSPEKSI', 'temuan_id' => $id, 'jenis_temuan_id' => $jenis['jenisTemuanId'], 'section_id' => $lokasi['sectionId'],

            'realisasi_id' => $real['realisasi_id'], 'header_id' => $real['header_id'], 'tim_id' => $p['timId'],

        ], $p, sekarangIsoTiang()));

        // jumlah temuan realisasi = jumlah baris temuan; ditulis TANPA menaikkan revision realisasi (form ubah penyulang utama di HP tidak bentrok)

        $q = $pdo->prepare('SELECT COUNT(*) FROM ins_temuan WHERE realisasi_id = ?');

        $q->execute([(string)$real['realisasi_id']]);

        $jumlah = (int)$q->fetchColumn();

        $pdo->prepare('UPDATE ins_jar_realisasi SET jumlah_temuan = ? WHERE realisasi_id = ?')->execute([$jumlah, (string)$real['realisasi_id']]);

        hartekAudit($pdo, $p, 'INSJAR_TEMUAN_SIMPAN', $kode, $jenis['nama']);

        $hasil = ['temuanId' => $id, 'kodeTemuan' => $kode, 'jumlahTemuan' => $jumlah, 'revision' => 1];

        if ($fotoSiap) $hasil['foto'] = hartekSimpanFoto($pdo, 'TEMUAN', $id, (string)$real['kode_header'], $fotoSiap, $dibuat);

        return $hasil;

    });

}



/** Ubah temuan petugas (hari ini, tim sendiri). Isian LENGKAP seperti form: yang tidak dikirim dikosongkan; penyulang, kode, foto tidak berubah. Revision wajib. */

function aksiUbahTemuanInsJar(array $data, array $tiket): array

{

    $p = insjarWajibPetugas($tiket);

    $d = hartekValidasi($data, INSJAR_SKEMA_TEMUAN + ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0]]);

    $pdo = db();

    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {

        $t = hartekIndukMilikTim($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $p, 'temuan', INSJAR_HEADER['tanggalAwalan']);

        insCekTemuanBolehDiubah($t);

        if ((int)$t['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['temuanId']);

        $tierInspeksi = $d['tierInspeksi'] ?? (teks($t['tier_inspeksi']) !== '' ? teks($t['tier_inspeksi']) : teks($t['tier']));

        $jenis = insJenisTemuan($pdo, $d['jenisTemuanId'], 'Jaringan', $tierInspeksi);

        $u = [

            'tier_inspeksi' => $tierInspeksi, 'jenis_temuan' => $jenis['nama'], 'jenis_temuan_id' => $jenis['jenisTemuanId'],

            'nomor_tiang' => insNomorTiang($d['nomorTiang'] ?? null), 'segmen' => $d['segmen'] ?? '', 'deskripsi' => $d['deskripsi'] ?? '',

            'koordinat' => hartekTeksKoordinat($d['koordinat'] ?? null), 'lat' => $d['koordinat']['lat'] ?? null, 'lng' => $d['koordinat']['lng'] ?? null,

            'timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $p['userId'],

        ];

        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $u, (int)$d['revision']);

        hartekAudit($pdo, $p, 'INSJAR_TEMUAN_UBAH', (string)$t['kode_temuan'], $jenis['nama']);

        $baru = hartekCari($pdo, 'ins_temuan', 'temuan_id', $d['temuanId']);

        return ['temuanId' => $d['temuanId'], 'kodeTemuan' => teks($t['kode_temuan']), 'revision' => $rev, 'temuan' => insTemuanKeHp($pdo, $baru)];

    });

}



/* ===== Input Temuan Inspeksi (admin) ===== */



const INSJAR_KET_TL = ['P0', 'Perlu Padam', 'Tidak Padam'];

const INSJAR_ADMIN_MUNDUR_HARI = 31;

const TEMUAN_RENTANG_MAKS_HARI = 92;



function aksiGetMasterTemuanInspeksi(array $d, array $tiket): array

{

    insWajibAdmin($tiket);

    $pdo = db();

    return ['objekInspeksi' => INSPEKSI_OBJEK, 'penyulang' => insPetaJaringan($pdo)['penyulang'], 'jenisTemuan' => insJenisTemuanAktif($pdo, '', ''), 'tier' => INSJAR_TIER,

        'gardu' => insDaftarGarduAktif($pdo)];

}



/** Temuan yang dibatalkan WO / dihapus admin tidak tampil di daftar. */

function insTemuanBatal(array $t): bool

{

    return teks($t['status_wo'] ?? null) === 'BATAL' || teks($t['status'] ?? null) === 'BATAL';

}



function aksiGetTemuanInspeksi(array $data, array $tiket): array

{

    insWajibAdmin($tiket);

    $d = hartekValidasi($data, ['tanggal' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'penyulang' => ['t' => 'teks', 'maks' => 80],

        'dari' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'sampai' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/']]);

    $pdo = db();

    $semua = array_map(fn ($t) => ['t' => $t, 'tg' => hartekTanggal($pdo, $t, INSJAR_HEADER['tanggalAwalan'])],

        array_filter($pdo->query('SELECT * FROM ins_temuan ORDER BY urut')->fetchAll(), fn ($t) => !insTemuanBatal($t)));

    $cocokPenyulang = fn ($x) => !isset($d['penyulang']) || trim((string)$x['t']['penyulang']) === $d['penyulang'];

    if (isset($d['dari']) || isset($d['sampai'])) {

        if (!isset($d['dari']) || !isset($d['sampai'])) throw hartekGalat('FIELD_WAJIB', isset($d['dari']) ? 'sampai' : 'dari');

        if ($d['dari'] > $d['sampai']) throw hartekGalat('RENTANG_TIDAK_VALID', $d['dari'] . '>' . $d['sampai']);

        $hari = (int)round((strtotime($d['sampai'] . 'T00:00:00Z') - strtotime($d['dari'] . 'T00:00:00Z')) / 86400) + 1;

        if ($hari > TEMUAN_RENTANG_MAKS_HARI) throw hartekGalat('RENTANG_TERLALU_PANJANG', (string)$hari);

        $rows = array_values(array_filter($semua, fn ($x) => $x['tg'] >= $d['dari'] && $x['tg'] <= $d['sampai'] && $cocokPenyulang($x)));

        usort($rows, fn ($a, $b) => ($b['tg'] <=> $a['tg']) ?: strcmp((string)$a['t']['kode_temuan'], (string)$b['t']['kode_temuan']));

        return ['dari' => $d['dari'], 'sampai' => $d['sampai'], 'diambil' => sekarangIsoTiang(), 'temuan' => array_map(fn ($x) => insTemuanKeHp($pdo, $x['t']), $rows),

            'urutanSection' => insPetaJaringan($pdo)['penyulang']];

    }

    $tanggal = $d['tanggal'] ?? hartekHariIni();

    $rows = array_values(array_filter($semua, fn ($x) => $x['tg'] === $tanggal && $cocokPenyulang($x)));

    usort($rows, fn ($a, $b) => strcmp((string)$a['t']['kode_temuan'], (string)$b['t']['kode_temuan']));

    return ['tanggal' => $tanggal, 'temuan' => array_map(fn ($x) => insTemuanKeHp($pdo, $x['t']), $rows)];

}



/** Tanggal temuan admin: kosong = hari ini; tidak boleh lewat hari ini atau lebih dari 31 hari ke belakang. */

function insTanggalTemuanAdmin(?string $tanggal): string

{

    $hariIni = hartekHariIni();

    if ($tanggal === null || $tanggal === '') return $hariIni;

    $selisih = (strtotime($hariIni . 'T00:00:00Z') - strtotime($tanggal . 'T00:00:00Z')) / 86400;

    if ($selisih < 0 || $selisih > INSJAR_ADMIN_MUNDUR_HARI) throw hartekGalat('TANGGAL_DI_LUAR_BATAS', 'tanggal');

    return $tanggal;

}



/** Kode PEG: header bersama per tanggal (001), PNY sama untuk penyulang sama, TJR naik. */

function insKodeTemuanAdmin(PDO $pdo, string $tanggal, string $penyulang): array

{

    $ulp = hartekUlp($pdo)['kode'];

    $kodeHeader = 'PEG-' . $ulp . substr($tanggal, 2, 2) . substr($tanggal, 5, 2) . substr($tanggal, 8, 2) . '001';

    $awalPny = $kodeHeader . '-PNY.';

    $q = $pdo->prepare('SELECT kode_realisasi, penyulang FROM ins_temuan WHERE kode_realisasi LIKE ?');

    $q->execute([str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $awalPny) . '%']);

    $pnyPenyulang = null;

    $maks = 0;

    foreach ($q->fetchAll() as $r) {

        $kp = (string)$r['kode_realisasi'];

        if (!str_starts_with($kp, $awalPny)) continue;

        $n = (int)substr($kp, strlen($awalPny));

        if ($n > $maks) $maks = $n;

        if ($pnyPenyulang === null && trim((string)$r['penyulang']) === $penyulang) $pnyPenyulang = $n;

    }

    $kodeReal = $awalPny . str_pad((string)($pnyPenyulang ?? $maks + 1), 3, '0', STR_PAD_LEFT);

    $awalTjr = $kodeReal . '-TJR.';

    return ['kodeHeader' => $kodeHeader, 'kodeRealisasi' => $kodeReal, 'kodeTemuan' => $awalTjr . hartekUrutKode($pdo, 'ins_temuan', 'kode_temuan', $awalTjr)];

}



function aksiSimpanTemuanInspeksi(array $data, array $tiket): array

{

    $p = insWajibAdmin($tiket);

    $foto = $data['foto'] ?? null;

    unset($data['foto']);

    $d = hartekValidasi($data, INSJAR_SKEMA_TEMUAN + [

        'section' => ['t' => 'teks', 'maks' => 80], 'penyulang' => ['t' => 'teks', 'maks' => 80], 'garduId' => ['t' => 'teks', 'maks' => 60],

        'tanggal' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'idBaris' => ['t' => 'uuid'],

        'c4aId' => ['t' => 'teks', 'maks' => 40, 'pola' => '/^[0-9a-f]{8}$/i'], 'uniqueid' => ['t' => 'teks', 'maks' => 40, 'pola' => '/^[0-9a-f]{8}$/i'],

        'ketTindakLanjut' => ['t' => 'pilihan', 'pilihan' => INSJAR_KET_TL],

    ]);

    // temuan Laporan C4A (c4aId) ditangani Apps Script (laporan C4A tetap di Sheet); jembatannya dibuat di Task 9

    if (isset($d['c4aId'])) throw new TiangGalat(501, 'C4A_DI_APPS_SCRIPT', [['field' => 'c4aId', 'pesan' => 'Temuan Laporan C4A disimpan lewat Apps Script.']]);

    if (isset($d['uniqueid'])) throw hartekGalat('FIELD_TIDAK_DIKENAL', 'uniqueid');

    $objek = $d['objekInspeksi'] ?? 'Jaringan';

    $jenisGardu = $objek === 'Gardu';

    if ($jenisGardu) {

        if (!isset($d['garduId'])) throw hartekGalat('FIELD_WAJIB', 'garduId');

    } else {

        if (isset($d['garduId'])) throw hartekGalat('FIELD_TIDAK_DIKENAL', 'garduId');

        if (!isset($d['penyulang'])) throw hartekGalat('FIELD_WAJIB', 'penyulang');

    }

    $tanggal = insTanggalTemuanAdmin($d['tanggal'] ?? null);

    $fotoSiap = hartekBacaFoto($foto, 'TEMUAN');

    $pdo = db();

    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $fotoSiap, $objek, $jenisGardu, $tanggal): array {

        $ulang = hartekBarisUlang($pdo, 'ins_temuan', 'temuan_id', $d['idBaris'] ?? null, $p + ['timId' => $p['timId']]);

        if ($ulang) return ['temuanId' => (string)$ulang['temuan_id'], 'kodeTemuan' => (string)$ulang['kode_temuan'], 'duplikat' => true];

        $gardu = null;

        if ($jenisGardu) {

            $gardu = insGarduAktifById($pdo, $d['garduId']);

            $lokasi = insLokasiGarduTemuanAdmin($pdo, $gardu);

        } else {

            $lokasi = insLokasiJaringan($pdo, $d['penyulang'], $d['section'] ?? '', true);

        }

        $tierInspeksi = $d['tierInspeksi'] ?? '';

        $jenis = insJenisTemuan($pdo, $d['jenisTemuanId'], $objek, $tierInspeksi);

        $k = insKodeTemuanAdmin($pdo, $tanggal, $lokasi['penyulang']);

        $id = $d['idBaris'] ?? uuidV4();

        $ulp = hartekUlp($pdo);

        hartekSimpan($pdo, 'ins_temuan', hartekAuditKolom([

            'kode_header' => $k['kodeHeader'], 'kode_realisasi' => $k['kodeRealisasi'], 'kode_temuan' => $k['kodeTemuan'], 'tanggal' => $tanggal, 'hari' => hartekNamaHari($tanggal),

            'ulp' => $ulp['nama'], 'tim' => $p['timNama'], 'objek_inspeksi' => $objek, 'tier_inspeksi' => $tierInspeksi, 'penyulang' => $lokasi['penyulang'], 'tier' => '',

            'section' => $lokasi['section'], 'segmen' => $objek === 'Jaringan' ? ($d['segmen'] ?? '') : '', 'nomor_tiang' => insNomorTiang($d['nomorTiang'] ?? null), 'jenis_temuan' => $jenis['nama'],

            'deskripsi' => $d['deskripsi'] ?? '', 'koordinat' => hartekTeksKoordinat($d['koordinat'] ?? null), 'lat' => $d['koordinat']['lat'] ?? null, 'lng' => $d['koordinat']['lng'] ?? null,

            'status' => INSJAR_STATUS_TEMUAN, 'sumber' => 'ADMIN', 'temuan_id' => $id, 'jenis_temuan_id' => $jenis['jenisTemuanId'], 'section_id' => $lokasi['sectionId'],

            'realisasi_id' => '', 'header_id' => '', 'tim_id' => $p['timId'], 'no_gardu' => $gardu ? teks($gardu['No Gardu']) : '', 'gardu_id' => $gardu ? (string)$gardu['gardu_id'] : '',

            'keterangan_tindak_lanjut' => $d['ketTindakLanjut'] ?? '',

        ], $p, sekarangIsoTiang()));

        hartekAudit($pdo, $p, 'INSJAR_TEMUAN_ADMIN', $k['kodeTemuan'], $jenis['nama']);

        $hasil = ['temuanId' => $id, 'kodeTemuan' => $k['kodeTemuan'], 'tanggal' => $tanggal];

        if ($fotoSiap) $hasil['foto'] = hartekSimpanFoto($pdo, 'TEMUAN', $id, $k['kodeHeader'], $fotoSiap, $dibuat);

        return $hasil;

    });

}



/* ===== 9-10 Des 2026: lengkapi kolom temuan yang kosong (FK + foto tindak lanjut) ===== */

const INS_TEMUAN_FK_KOLOM = ['tim_id', 'realisasi_id', 'header_id'];
const INS_TEMUAN_FOTO_KOLOM = ['foto_tl_sebelum_path' => 'SEBELUM', 'foto_tl_pekerjaan_path' => 'PEKERJAAN', 'foto_tl_sesudah_path' => 'SESUDAH'];

/** Baris temuan yang masih punya kolom kosong (FK atau foto tindak lanjut). */
function insTemuanKosong(PDO $pdo): array
{
    $cek = [];
    foreach (INS_TEMUAN_FK_KOLOM as $k) $cek[] = "IFNULL($k,'') = ''";
    foreach (array_keys(INS_TEMUAN_FOTO_KOLOM) as $k) $cek[] = "IFNULL($k,'') = ''";
    $sql = 'SELECT * FROM ins_temuan WHERE ' . implode(' OR ', $cek) . ' ORDER BY urut';
    return $pdo->query($sql)->fetchAll();
}

/**
 * Usul pengisian satu temuan. FK: tim_id dari tim tindak lanjut (WO), realisasi_id/header_id dari realisasi berkode sama.
 * Foto tindak lanjut: diambil dari baris WO (ins_tindak_lanjut) milik temuan — slot terakhir yang terisi.
 * Yang sudah terisi tidak diusulkan ulang. [asal] mencatat sumbernya supaya admin tahu tanpa menebak.
 */
function insUsulFkTemuan(PDO $pdo, array $t): array
{
    $terisi = fn (string $k): string => teks($t[$k] ?? null);
    $usul = []; $asal = [];
    if ($terisi('tim_id') === '') {
        $tl = teks($t['tim_tindak_lanjut_id'] ?? null);
        if ($tl !== '') { $usul['tim_id'] = $tl; $asal[] = 'tim tindak lanjut'; }
    }
    if ($terisi('realisasi_id') === '' || $terisi('header_id') === '') {
        $kode = teks($t['kode_realisasi'] ?? null);
        if ($kode !== '') {
            foreach (['ins_jar_realisasi', 'ins_du_realisasi'] as $tabel) {
                $q = $pdo->prepare('SELECT realisasi_id, header_id FROM ' . $tabel . ' WHERE kode_realisasi = ? LIMIT 1');
                $q->execute([$kode]);
                $r = $q->fetch();
                if ($r === false) continue;
                if ($terisi('realisasi_id') === '') { $usul['realisasi_id'] = (string)$r['realisasi_id']; $asal[] = 'realisasi ' . $kode; }
                if ($terisi('header_id') === '') $usul['header_id'] = (string)$r['header_id'];
                break;
            }
        }
    }
    $tlKurang = false;
    foreach (array_keys(INS_TEMUAN_FOTO_KOLOM) as $k) if ($terisi($k) === '') { $tlKurang = true; break; }
    if ($tlKurang) {
        $q = $pdo->prepare('SELECT tl_id FROM ins_tindak_lanjut WHERE temuan_id = ? ORDER BY urut');
        $q->execute([(string)($t['temuan_id'] ?? '')]);
        $foto = woFotoTindakLanjut($pdo, array_map(fn ($x) => (string)$x['tl_id'], $q->fetchAll()));
        foreach (INS_TEMUAN_FOTO_KOLOM as $kolom => $slot) {
            if ($terisi($kolom) !== '' || !isset($foto[$kolom])) continue;
            $usul[$kolom] = $foto[$kolom];
            $asal[] = 'foto tindak lanjut';
        }
        $asal = array_values(array_unique($asal));
    }
    return ['usul' => $usul, 'asal' => $asal, 'akanDiubah' => count($usul) > 0];
}

/** Pratinjau (tanpa menulis): kolom kosong apa yang akan diisi untuk tiap temuan. */
function aksiCekFkTemuanPeg(array $data, array $tiket): array
{
    insWajibAdmin($tiket);
    $pdo = db();
    $baris = array_map(function (array $t) use ($pdo): array {
        $u = insUsulFkTemuan($pdo, $t);
        return ['temuanId' => (string)$t['temuan_id'], 'kodeTemuan' => teks($t['kode_temuan']), 'tanggal' => teks($t['tanggal']),
            'penyulang' => teks($t['penyulang']), 'timTindakLanjut' => teks($t['tim_tindak_lanjut']),
            'timId' => $u['usul']['tim_id'] ?? '', 'realisasiId' => $u['usul']['realisasi_id'] ?? '', 'headerId' => $u['usul']['header_id'] ?? '',
            'foto' => count(array_intersect_key($u['usul'], INS_TEMUAN_FOTO_KOLOM)), 'asal' => $u['asal'], 'akanDiubah' => $u['akanDiubah']];
    }, insTemuanKosong($pdo));
    return ['jumlah' => count($baris), 'akanDiubah' => count(array_filter($baris, fn ($b) => $b['akanDiubah'])), 'baris' => $baris];
}

/** Isi kolom yang kosong saja (tidak menimpa isian lama). Aman diulang. */
function aksiIsiFkTemuanPeg(array $data, array $tiket): array
{
    $p = insWajibAdmin($tiket);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $p): array {
        $sekarang = sekarangIsoTiang();
        $diubah = 0; $dilewati = 0;
        foreach (insTemuanKosong($pdo) as $t) {
            $u = insUsulFkTemuan($pdo, $t);
            if (!$u['akanDiubah']) { $dilewati++; continue; }
            $isi = [];
            foreach ($u['usul'] as $k => $v) if (teks($t[$k] ?? null) === '' && $v !== '') $isi[$k] = $v;
            if (!$isi) { $dilewati++; continue; }
            $isi['timestamp_update'] = $sekarang;
            $isi['diubah_oleh'] = $p['userId'];
            hartekUbah($pdo, 'ins_temuan', 'temuan_id', (string)$t['temuan_id'], $isi, hartekRev($t['revision']));
            hartekAudit($pdo, $p, 'INSJAR_TEMUAN_KOLOM_ISI', teks($t['kode_temuan']), implode(', ', array_keys($isi)) . ' <- ' . implode(' + ', $u['asal']));
            $diubah++;
        }
        return ['diubah' => $diubah, 'dilewati' => $dilewati];
    });
}

/* ===== foto temuan dibaca lewat server ===== */



function aksiGetFotoTemuanInspeksi(array $data, array $tiket): array

{

    insWajibAdmin($tiket);

    return insFotoTemuan($data, fn () => true);

}



function aksiGetFotoTemuanInsJar(array $data, array $tiket): array

{

    $p = insjarWajibPetugas($tiket);

    return insFotoTemuan($data, fn ($t) => (string)$t['tim_id'] === $p['timId']);

}



/* ===== foto temuan satu per satu (antrean HP: foto menyusul sesudah temuan tersimpan) ===== */



/**

 * Pasang satu foto (slot TEMUAN / TIANG) ke temuan yang sudah ada. [$ambil] ($pdo, temuanId) -> baris temuan yang boleh dikerjakan pemanggil

 * (melempar 403 / 404). Slot yang sudah terisi = DUPLIKAT dan jawaban memuat sha256 YANG TERSIMPAN (HP menghapus foto lokal hanya bila sama).

 * Jawaban { temuanId, slot, link, status: OK | DUPLIKAT, revision, sha256 }; revision temuan naik (HP memakainya untuk ubah berikutnya).

 */

function insUnggahFotoTemuan(array $data, array $p, callable $ambil): array

{

    $d = hartekValidasi(array_diff_key($data, ['sha256' => 1, 'ukuranByte' => 1, 'data' => 1]), ['temuanId' => ['t' => 'uuid', 'wajib' => true],

        'slot' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => array_keys(INSPEKSI_FOTO['TEMUAN']['slot'])]]);

    $foto = hartekBacaFoto([$d['slot'] => array_intersect_key($data, ['sha256' => 1, 'ukuranByte' => 1, 'data' => 1])], 'TEMUAN')[$d['slot']];

    $pdo = db();

    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $foto, $ambil): array {

        $t = $ambil($pdo, $d['temuanId']);

        $awalan = INSPEKSI_FOTO['TEMUAN']['slot'][$d['slot']];

        $q = $pdo->prepare('SELECT sha256 FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?');

        $q->execute(['TEMUAN', $d['temuanId'], $d['slot']]);

        $ada = $q->fetchColumn();

        $link = teks($t[$awalan . '_link'] ?? null);

        if ($ada !== false || $link !== '') {

            return ['temuanId' => $d['temuanId'], 'slot' => $d['slot'], 'link' => $link, 'status' => 'DUPLIKAT', 'revision' => hartekRev($t['revision']), 'sha256' => $ada === false ? '' : (string)$ada];

        }

        hartekSimpanFoto($pdo, 'TEMUAN', $d['temuanId'], (string)($t['kode_header'] ?? '') !== '' ? (string)$t['kode_header'] : 'TEMUAN', [$d['slot'] => $foto], $dibuat);

        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], ['timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $p['userId']], hartekRev($t['revision']));

        hartekAudit($pdo, $p, 'TEMUAN_FOTO_UPLOAD', teks($t['kode_temuan']), $d['slot']);

        return ['temuanId' => $d['temuanId'], 'slot' => $d['slot'], 'link' => '', 'status' => 'OK', 'revision' => $rev, 'sha256' => $foto['sha256']];

    });

}



function aksiUploadFotoInsJar(array $data, array $tiket): array

{

    $p = insjarWajibPetugas($tiket);

    return insUnggahFotoTemuan($data, $p, fn ($pdo, $id) => hartekIndukMilikTim($pdo, 'ins_temuan', 'temuan_id', $id, $p, 'temuan', INSJAR_HEADER['tanggalAwalan']));

}



/** Admin (Input Temuan Inspeksi): hanya temuan sumber ADMIN, tanggal maks 31 hari ke belakang. */

function aksiUploadFotoTemuanInspeksi(array $data, array $tiket): array

{

    $p = insWajibAdmin($tiket);

    return insUnggahFotoTemuan($data, $p, function ($pdo, $id) {

        $t = hartekCari($pdo, 'ins_temuan', 'temuan_id', $id);

        if ($t === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'temuan');

        if (teks($t['sumber'] ?? null) !== 'ADMIN') throw hartekGalat('BUKAN_MILIK_TIM', 'temuan petugas');

        insTanggalTemuanAdmin(hartekTanggal(db(), $t, INSJAR_HEADER['tanggalAwalan']));

        return $t;

    });

}



/* ===== registri ===== */



return [

    'getMasterInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetMasterInsJar'],

    'getInsJarHarian' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetInsJarHarian'],

    'buatHeaderInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiBuatHeaderInsJar'],

    'ubahHeaderInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahHeaderInsJar'],

    // 8 Des 2026: ADMIN saja. 9 Des 2026: menu admin verifikasi tiang ikut diterima supaya admin bisa membuka dari Operasi.

    'bukaKembaliHeaderInsJar' => ['menu' => ['OPS_INSJAR_INPUT', 'OPS_VERIFIKASI_TIANG'], 'ubah' => true, 'fn' => 'aksiBukaKembaliHeaderInsJar'],

    'getInsJarAdminHariIni' => ['menu' => ['OPS_INSJAR_INPUT', 'OPS_VERIFIKASI_TIANG'], 'ubah' => false, 'fn' => 'aksiGetInsJarAdminHariIni'],

    'simpanRealisasiInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanRealisasiInsJar'],

    'ubahRealisasiInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahRealisasiInsJar'],

    'simpanTemuanInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanTemuanInsJar'],

    'ubahTemuanInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahTemuanInsJar'],

    'uploadFotoInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUploadFotoInsJar'],

    'uploadFotoTemuanInspeksi' => ['menu' => 'OPS_INPUT_TEMUAN', 'ubah' => true, 'fn' => 'aksiUploadFotoTemuanInspeksi'],

    'getFotoTemuanInsJar' => ['menu' => 'OPS_INSJAR_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetFotoTemuanInsJar'],

    'getMasterTemuanInspeksi' => ['menu' => 'OPS_INPUT_TEMUAN', 'ubah' => false, 'fn' => 'aksiGetMasterTemuanInspeksi'],

    'getTemuanInspeksi' => ['menu' => 'OPS_INPUT_TEMUAN', 'ubah' => false, 'fn' => 'aksiGetTemuanInspeksi'],

    'simpanTemuanInspeksi' => ['menu' => 'OPS_INPUT_TEMUAN', 'ubah' => true, 'fn' => 'aksiSimpanTemuanInspeksi'],

    'getFotoTemuanInspeksi' => ['menu' => 'OPS_INPUT_TEMUAN', 'ubah' => false, 'fn' => 'aksiGetFotoTemuanInspeksi'],
    // 9 Des 2026: lengkapi realisasi_id / header_id / tim_id temuan lama berkode PEG (pratinjau + terapkan)
    'cekFkTemuanPeg' => ['menu' => 'OPS_INPUT_TEMUAN', 'ubah' => false, 'fn' => 'aksiCekFkTemuanPeg'],
    'isiFkTemuanPeg' => ['menu' => 'OPS_INPUT_TEMUAN', 'ubah' => true, 'fn' => 'aksiIsiFkTemuanPeg'],

];

