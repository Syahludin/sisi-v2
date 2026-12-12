<?php
/**
 * Aksi Inspeksi Gardu (petugas tim INSPEKSI_GARDU) di inspeksi.php (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md Task 6).
 * Aturan dipindah APA ADANYA dari backend/src/modules/07_Inspeksi/0704_InsDu.js: realisasi = gardu yang diinspeksi hari itu (db_Gardu AKTIF),
 * Tier 1 (atau Tier 1 & Tier 2) wajib ukur LWBP + WBP, Tier 2 saja tanpa ukur; WBP laporan sebelumnya yang belum lengkap memblokir laporan baru
 * (tunggakan); temuan gardu yang belum Selesai tidak disalin ulang, baris terakhir rantainya diberi belum_diperbaiki = YA.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/inspeksi_umum.php';
require_once __DIR__ . '/inspeksi_jembatan.php';

const INSDU_HEADER = ['tabel' => 'ins_du_header', 'awalan' => 'IGD', 'tanggalAwalan' => ['IGD-'], 'auditBuat' => 'INSDU_HEADER_BUAT', 'auditGabung' => 'INSDU_HEADER_GABUNG',
    'auditUbah' => 'INSDU_HEADER_UBAH', 'ketat' => true, 'statusKosongAktif' => true, 'sebelumBuat' => 'insduCekTunggakan'];
const INSDU_TIER_PILIHAN = ['Tier 1', 'Tier 2', 'Tier 1 & Tier 2'];
const INSDU_NILAI = [
    'teganganRS' => 'tegangan_rs', 'teganganRT' => 'tegangan_rt', 'teganganST' => 'tegangan_st', 'teganganRN' => 'tegangan_rn', 'teganganSN' => 'tegangan_sn', 'teganganTN' => 'tegangan_tn',
    'bebanR' => 'beban_r', 'bebanS' => 'beban_s', 'bebanT' => 'beban_t', 'bebanN' => 'beban_n',
];
const INSDU_COVER = [
    'coverFcoAtas' => ['cover_fco_atas', ['Lengkap', 'Belum Lengkap', 'Tidak Ada']], 'coverFcoBawah' => ['cover_fco_bawah', ['Lengkap', 'Belum Lengkap', 'Tidak Ada']],
    'coverBushingTm' => ['cover_bushing_tm', ['Lengkap', 'Belum Lengkap', 'Tidak Ada']], 'coverBushingTr' => ['cover_bushing_tr', ['Lengkap', 'Belum Lengkap', 'Tidak Ada']],
    'coverArrester' => ['cover_arrester', ['Lengkap', 'Belum Lengkap', 'Tidak Ada']], 'jumperanAtas' => ['jumperan_atas', ['A3C', 'A3CS', 'Protective Sleeve']],
    'jumperanBawah' => ['jumperan_bawah', ['A3C', 'A3CS', 'Protective Sleeve']],
];

function insduWajibPetugas(array $tiket): array
{
    return insWajibPetugas($tiket, 'INSPEKSI_GARDU');
}

function insAngka($v): int|float|null
{
    return ($v === '' || $v === null || !is_numeric($v)) ? null : $v + 0;
}

/** Tier realisasi sebagai daftar: 'Tier 1 & Tier 2' -> ['Tier 1', 'Tier 2']. */
function insduTierDaftar($v): array
{
    return array_values(array_filter(array_map('trim', explode('&', teks($v))), fn ($x) => in_array($x, INSJAR_TIER, true)));
}

/** Perlu ukur LWBP / WBP = tier memuat Tier 1; data lama tanpa tier dianggap perlu. */
function insduPerluUkur($tier): bool
{
    $l = insduTierDaftar($tier);
    return !$l || in_array('Tier 1', $l, true);
}

function insduBatal(?array $r): bool
{
    return $r !== null && teks($r['status_ukur'] ?? null) === 'BATAL';
}

function insduAdaPeriode(?array $p, string $periode): bool
{
    return $p !== null && teks($p[strtolower($periode) . '_waktu'] ?? null) !== '';
}

function insduStatusUkur(?array $p): string
{
    if (!insduAdaPeriode($p, 'LWBP')) return 'BELUM';
    return insduAdaPeriode($p, 'WBP') ? 'LENGKAP' : 'LWBP';
}

function insduStatusUkurRealisasi(array $r, ?array $p): string
{
    return insduPerluUkur($r['tier'] ?? null) ? insduStatusUkur($p) : 'TANPA_UKUR';
}

function insduMasukLaporan(array $r, ?array $p): bool
{
    return !insduBatal($r) && (!insduPerluUkur($r['tier'] ?? null) || insduAdaPeriode($p, 'LWBP'));
}

function insduPengukuran(PDO $pdo, string $realisasiId): ?array
{
    return hartekCari($pdo, 'ins_du_pengukuran', 'realisasi_id', $realisasiId);
}

function insduPeriodeKeHp(?array $p, string $periode): ?array
{
    if (!insduAdaPeriode($p, $periode)) return null;
    $a = strtolower($periode) . '_';
    $o = ['waktu' => teks($p[$a . 'waktu'])];
    foreach (INSDU_NILAI as $kunci => $kolom) $o[$kunci] = insAngka($p[$a . $kolom] ?? null);
    $o['kva'] = insAngka($p[$a . 'pembebanan_kva'] ?? null);
    $o['persen'] = insAngka($p[$a . 'persentase_beban'] ?? null);
    $o['kategori'] = teks($p[$a . 'kategori_beban'] ?? null);
    $o['tidakSeimbang'] = insAngka($p[$a . 'ketidakseimbangan'] ?? null);
    return $o;
}

function insduPengukuranKeHp(?array $p): ?array
{
    if ($p === null) return null;
    $cover = [];
    foreach (INSDU_COVER as $kunci => [$kolom]) $cover[$kunci] = teks($p[$kolom] ?? null);
    return ['pengukuranId' => (string)$p['pengukuran_id'], 'kodePengukuran' => teks($p['kode_pengukuran'] ?? null), 'revision' => hartekRev($p['revision'] ?? null),
        'lwbp' => insduPeriodeKeHp($p, 'LWBP'), 'wbp' => insduPeriodeKeHp($p, 'WBP'), 'cover' => $cover, 'catatan' => teks($p['catatan'] ?? null)];
}

/** Header aktif (status kosong = AKTIF, data lama). */
function insduHeaderAktif(array $h): bool
{
    $s = teks($h['status'] ?? null);
    return $s === 'AKTIF' || $s === '';
}

/**
 * Tunggakan: Laporan Utama TERAKHIR tim sebelum hari ini yang punya gardu perlu ukur (Tier 1) dengan WBP belum ada. kurang = 'LWBP' (belum diukur sama
 * sekali) / 'WBP'. Header hasil migrasi (dibuat_oleh MIGRASI) tidak dihitung. null = tidak ada tunggakan; laporan lebih lama tidak memblokir.
 */
function insduTunggakan(PDO $pdo, string $timId): ?array
{
    $hariIni = hartekHariIni();
    $q = $pdo->prepare('SELECT * FROM ins_du_header WHERE tim_id = ?');
    $q->execute([$timId]);
    $lalu = [];
    foreach ($q->fetchAll() as $h) {
        $tg = hartekTanggal($pdo, $h, INSDU_HEADER['tanggalAwalan']);
        if (insduHeaderAktif($h) && $tg !== '' && $tg < $hariIni && teks($h['dibuat_oleh'] ?? null) !== 'MIGRASI') $lalu[] = ['h' => $h, 'tg' => $tg];
    }
    if (!$lalu) return null;
    usort($lalu, fn ($a, $b) => strcmp($b['tg'], $a['tg']));
    $h = $lalu[0]['h'];
    $kurang = [];
    foreach (hartekPerHeader($pdo, 'ins_du_realisasi', (string)$h['header_id']) as $r) {
        if (insduBatal($r) || !insduPerluUkur($r['tier'] ?? null)) continue;
        $p = insduPengukuran($pdo, (string)$r['realisasi_id']);
        if (insduAdaPeriode($p, 'WBP')) continue;
        $kurang[] = [
            'realisasiId' => (string)$r['realisasi_id'], 'kodeRealisasi' => teks($r['kode_realisasi'] ?? null), 'noGardu' => teks($r['no_gardu'] ?? null), 'garduId' => teks($r['gardu_id'] ?? null),
            'penyulang' => teks($r['penyulang'] ?? null), 'alamat' => teks($r['alamat'] ?? null), 'kapasitasKva' => insAngka($r['kapasitas_kva'] ?? null), 'tier' => teks($r['tier'] ?? null),
            'revision' => hartekRev($r['revision'] ?? null), 'kurang' => insduAdaPeriode($p, 'LWBP') ? 'WBP' : 'LWBP', 'pengukuran' => insduPengukuranKeHp($p),
        ];
    }
    if (!$kurang) return null;
    return ['headerId' => (string)$h['header_id'], 'kodeHeader' => (string)$h['kode_header'], 'tanggal' => $lalu[0]['tg'], 'realisasi' => $kurang];
}

/** Hook insHeaderBuat: WBP laporan sebelumnya wajib lengkap dulu. */
function insduCekTunggakan(PDO $pdo, array $p): void
{
    $t = insduTunggakan($pdo, $p['timId']);
    if ($t) throw hartekGalat('PENGUKURAN_H1_BELUM_LENGKAP', $t['kodeHeader'] . ': ' . implode(', ', array_map(fn ($r) => $r['noGardu'], $t['realisasi'])));
}

/** Temuan gardu yang belum Selesai dari inspeksi sebelumnya: baris TERAKHIR tiap rantai (temuan_asal_id); rantai selesai / sudah dicatat hari ini dilewati. */
function insduTemuanTerbukaGardu(PDO $pdo, string $garduId, string $noGardu, string $tanggal): array
{
    $ng = strtoupper(trim($noGardu));
    $rantai = [];
    foreach ($pdo->query('SELECT * FROM ins_temuan ORDER BY urut')->fetchAll() as $t) {
        if (strtolower(teks($t['objek_inspeksi'] ?? null)) !== 'gardu') continue;
        $cocok = teks($t['gardu_id'] ?? null) !== '' ? (string)$t['gardu_id'] === $garduId : ($ng !== '' && strtoupper(teks($t['no_gardu'] ?? null)) === $ng);
        if (!$cocok) continue;
        $akar = teks($t['temuan_asal_id'] ?? null) !== '' ? teks($t['temuan_asal_id']) : (string)$t['temuan_id'];
        $rantai[$akar][] = $t + ['_tg' => hartekTanggal($pdo, $t, INSJAR_HEADER['tanggalAwalan'])];
    }
    $hasil = [];
    foreach ($rantai as $akar => $l) {
        if (array_filter($l, fn ($t) => strtolower(teks($t['status'] ?? null)) === 'selesai')) continue;
        if (array_filter($l, fn ($t) => $t['_tg'] === $tanggal)) continue;
        usort($l, fn ($a, $b) => strcmp($a['_tg'], $b['_tg']) ?: ((int)$a['urut'] <=> (int)$b['urut']));
        $terakhir = $l[count($l) - 1];
        unset($terakhir['_tg']);
        $hasil[] = ['akar' => $akar, 'terakhir' => $terakhir];
    }
    return $hasil;
}

function insduRealisasiKeHp(PDO $pdo, array $r): array
{
    $p = insduPengukuran($pdo, (string)$r['realisasi_id']);
    $tertinggal = array_map(fn ($x) => insTemuanKeHp($pdo, $x['terakhir']),
        insduTemuanTerbukaGardu($pdo, teks($r['gardu_id'] ?? null), teks($r['no_gardu'] ?? null), hartekTanggal($pdo, $r, INSDU_HEADER['tanggalAwalan'])));
    $q = $pdo->prepare('SELECT * FROM ins_temuan WHERE realisasi_id = ? ORDER BY urut');
    $q->execute([(string)$r['realisasi_id']]);
    return [
        'realisasiId' => (string)$r['realisasi_id'], 'kodeRealisasi' => teks($r['kode_realisasi'] ?? null), 'garduId' => teks($r['gardu_id'] ?? null), 'noGardu' => teks($r['no_gardu'] ?? null),
        'penyulang' => teks($r['penyulang'] ?? null), 'section' => teks($r['section'] ?? null), 'alamat' => teks($r['alamat'] ?? null), 'kapasitasKva' => insAngka($r['kapasitas_kva'] ?? null),
        'merkTrafo' => teks($r['merk_trafo'] ?? null), 'tier' => teks($r['tier'] ?? null), 'statusUkur' => insduStatusUkurRealisasi($r, $p), 'masukLaporan' => insduMasukLaporan($r, $p),
        'perluUkur' => insduPerluUkur($r['tier'] ?? null), 'revision' => hartekRev($r['revision'] ?? null), 'pengukuran' => insduPengukuranKeHp($p),
        'temuan' => array_map(fn ($t) => insTemuanKeHp($pdo, $t), $q->fetchAll()), 'temuanTertinggal' => $tertinggal,
    ];
}

/* ===== baca ===== */

function aksiGetMasterInsDu(array $d, array $tiket): array
{
    insduWajibPetugas($tiket);
    $pdo = db();
    return ['gardu' => insDaftarGarduAktif($pdo), 'jenisTemuan' => insJenisTemuanAktif($pdo, 'Gardu', ''), 'tier' => INSJAR_TIER, 'tierGardu' => INSDU_TIER_PILIHAN,
        'cover' => array_map(fn ($k, $c) => ['kunci' => $k, 'pilihan' => $c[1]], array_keys(INSDU_COVER), array_values(INSDU_COVER))];
}

function aksiGetInsDuHarian(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    hartekValidasi($data, []);
    $tanggal = hartekHariIni();
    $pdo = db();
    $tunggakan = insduTunggakan($pdo, $p['timId']);
    $q = $pdo->prepare('SELECT * FROM ins_du_header WHERE tim_id = ? ORDER BY urut');
    $q->execute([$p['timId']]);
    foreach ($q->fetchAll() as $h) {
        if (hartekTanggal($pdo, $h, INSDU_HEADER['tanggalAwalan']) !== $tanggal || !insduHeaderAktif($h)) continue;
        return ['tanggal' => $tanggal, 'header' => [
            'headerId' => (string)$h['header_id'], 'kodeHeader' => (string)$h['kode_header'], 'hari' => teks($h['hari']), 'revision' => hartekRev($h['revision']),
            'koordinatAwal' => teks($h['koordinat_awal']), 'koordinatAkhir' => teks($h['koordinat_akhir']), 'kmAwal' => ns($h['km_awal']), 'kmAkhir' => ns($h['km_akhir']), 'kendala' => teks($h['kendala']),
        ], 'realisasi' => array_map(fn ($r) => insduRealisasiKeHp($pdo, $r), hartekPerHeader($pdo, 'ins_du_realisasi', (string)$h['header_id'])), 'tunggakan' => $tunggakan];
    }
    return ['tanggal' => $tanggal, 'header' => null, 'realisasi' => [], 'tunggakan' => $tunggakan];
}

function aksiBuatHeaderInsDu(array $data, array $tiket): array
{
    return insHeaderBuat($data, insduWajibPetugas($tiket), INSDU_HEADER);
}

function aksiUbahHeaderInsDu(array $data, array $tiket): array
{
    return insHeaderUbah($data, insduWajibPetugas($tiket), INSDU_HEADER);
}

/* ===== gardu yang diinspeksi (realisasi) ===== */

/**
 * Penulisan balik ke Master Gardu (Sheet) lewat jembatan: [$antre] = kerja yang dicatat DALAM transaksi simpan ([modul, idKerja, grup, kode, data]);
 * dikirim sesudah commit (tidak menahan transaksi). Hasil { idKerja: kode jawaban Apps Script } (YA / TIDAK); gagal kirim = kosong, baris MENUNGGU
 * dicoba ulang pemicu 10 menit.
 */
function insduKirimJembatan(PDO $pdo, array $antre): array
{
    $kode = [];
    $grupSudah = [];
    foreach ($antre as [$modul, $id, $grup]) {
        if (isset($grupSudah[$grup . '|' . $modul])) continue;
        $grupSudah[$grup . '|' . $modul] = true;
        try { $kode += jembatanKirimTemuan($pdo, $grup, true)['kode']; } catch (Throwable $e) { /* dicatat di baris jembatan */ }
    }
    return $kode;
}

function aksiSimpanRealisasiInsDu(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    $d = hartekValidasi($data, [
        'headerId' => ['t' => 'uuid', 'wajib' => true], 'garduId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60], 'tier' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => INSDU_TIER_PILIHAN],
        'idBaris' => ['t' => 'uuid'], 'kapasitasKva' => ['t' => 'angka', 'min' => 1, 'max' => 5000], 'merkTrafo' => ['t' => 'teks', 'maks' => 60],
    ]);
    $pdo = db();
    $antre = [];
    $hasil = denganTransaksi($pdo, function () use ($pdo, $d, $p, &$antre): array {
        $ulang = hartekBarisUlang($pdo, 'ins_du_realisasi', 'realisasi_id', $d['idBaris'] ?? null, $p);
        if ($ulang) return ['realisasiId' => (string)$ulang['realisasi_id'], 'kodeRealisasi' => (string)$ulang['kode_realisasi'], 'duplikat' => true];
        $hdr = hartekIndukMilikTim($pdo, 'ins_du_header', 'header_id', $d['headerId'], $p, 'header', INSDU_HEADER['tanggalAwalan']);
        $g = insGarduAktifById($pdo, $d['garduId']);
        $q = $pdo->prepare('SELECT COUNT(*) FROM ins_du_realisasi WHERE header_id = ? AND gardu_id = ?');
        $q->execute([(string)$hdr['header_id'], (string)$g['gardu_id']]);
        if ((int)$q->fetchColumn() > 0) throw hartekGalat('GARDU_GANDA', teks($g['No Gardu']));
        $tanggal = hartekTanggal($pdo, $hdr, INSDU_HEADER['tanggalAwalan']);
        $awalan = $hdr['kode_header'] . '-GDU.';
        $kode = $awalan . hartekUrutKode($pdo, 'ins_du_realisasi', 'kode_realisasi', $awalan);
        $id = $d['idBaris'] ?? uuidV4();
        $sekarang = sekarangIsoTiang();
        // temuan belum selesai dari inspeksi gardu sebelumnya tidak disalin ulang; baris terakhir tiap rantai diberi penanda riwayat tertinggal
        $terbuka = insduTemuanTerbukaGardu($pdo, (string)$g['gardu_id'], teks($g['No Gardu']), $tanggal);
        foreach ($terbuka as $x) {
            $pdo->prepare("UPDATE ins_temuan SET belum_diperbaiki = 'YA', timestamp_update = ?, diubah_oleh = ? WHERE temuan_id = ?")->execute([$sekarang, $p['userId'], (string)$x['terakhir']['temuan_id']]);
        }
        $tertinggal = array_map(fn ($x) => insTemuanKeHp($pdo, hartekCari($pdo, 'ins_temuan', 'temuan_id', (string)$x['terakhir']['temuan_id'])), $terbuka);
        hartekSimpan($pdo, 'ins_du_realisasi', hartekAuditKolom([
            'kode_header' => $hdr['kode_header'], 'kode_realisasi' => $kode, 'tanggal' => $tanggal, 'hari' => $hdr['hari'], 'ulp' => $hdr['ulp'], 'tim' => $hdr['tim'],
            'no_gardu' => teks($g['No Gardu']), 'penyulang' => teks($g['Penyulang'] ?? null), 'section' => teks($g['Section'] ?? null), 'alamat' => teks($g['Alamat'] ?? null),
            'kapasitas_kva' => $d['kapasitasKva'] ?? ($g['Kapasitas (kVA)'] ?? null), 'merk_trafo' => $d['merkTrafo'] ?? teks($g['Merk'] ?? null), 'tier' => $d['tier'],
            'status_ukur' => insduStatusUkurRealisasi(['tier' => $d['tier']], null), 'jumlah_temuan' => 0, 'jumlah_temuan_lanjutan' => 0,
            'realisasi_id' => $id, 'header_id' => $hdr['header_id'], 'tim_id' => $p['timId'], 'gardu_id' => (string)$g['gardu_id'], 'section_id' => teks($g['section_id'] ?? null),
        ], $p, $sekarang));
        hartekAudit($pdo, $p, 'INSDU_REALISASI_SIMPAN', $kode, teks($g['No Gardu']) . ' ' . $d['tier'] . ($tertinggal ? ', tertinggal ' . count($tertinggal) : ''));
        // merk / kapasitas dari lapangan ikut ke Master Gardu (Sheet) lewat jembatan, dikirim sesudah commit
        if (isset($d['kapasitasKva']) || isset($d['merkTrafo'])) {
            jembatanAntre($pdo, 'TRAFO', (string)$g['gardu_id'], (string)$g['gardu_id'], teks($g['No Gardu']), $p, ['garduId' => (string)$g['gardu_id'], 'kapasitasKva' => $d['kapasitasKva'] ?? null, 'merkTrafo' => $d['merkTrafo'] ?? null]);
            $antre[] = ['TRAFO', (string)$g['gardu_id'], (string)$g['gardu_id']];
        }
        return ['realisasiId' => $id, 'kodeRealisasi' => $kode, 'temuanLanjutan' => [], 'temuanTertinggal' => $tertinggal, 'masterGardu' => false];
    });
    if ($antre) $hasil['masterGardu'] = (insduKirimJembatan($pdo, $antre)[$antre[0][1]] ?? '') === 'YA';
    return $hasil;
}

/* ===== hasil ukur ===== */

/** Pembebanan (kVA), persen terhadap kapasitas, kategori, dan ketidakseimbangan (%) dari arus + tegangan fasa-netral; sama dengan hasilUkurGardu_. */
function insduHasilUkur(array $n, $kva): array
{
    $r = (float)($n['bebanR'] ?? 0);
    $s = (float)($n['bebanS'] ?? 0);
    $t = (float)($n['bebanT'] ?? 0);
    $maks = max($r, $s, $t);
    $rata = ($r + $s + $t) / 3;
    $beban = ($r * (float)($n['teganganRN'] ?? 0) + $s * (float)($n['teganganSN'] ?? 0) + $t * (float)($n['teganganTN'] ?? 0)) / 1000;
    $kap = is_numeric($kva) ? (float)$kva : 0.0;
    $persen = $kap > 0 ? round($beban / $kap * 100, 2) : '';
    $kategori = '';
    if ($persen !== '') $kategori = $persen < 50 ? 'Underload' : ($persen < 80 ? 'Cukup' : ($persen < 100 ? 'Overload' : 'Buruk'));
    return ['kva' => round($beban, 2), 'persen' => $persen, 'kategori' => $kategori, 'tidakSeimbang' => $rata > 0 ? round(($maks - $rata) / $rata * 100, 2) : 0];
}

/** Isi kolom periode (lwbp_ / wbp_) satu baris pengukuran dari nilai + hasil. */
function insduKolomPeriode(string $periode, array $nilai, array $hasil, ?string $waktu): array
{
    $a = strtolower($periode) . '_';
    $u = [$a . 'waktu' => $waktu];
    foreach (INSDU_NILAI as $kunci => $kolom) $u[$a . $kolom] = $nilai[$kunci] ?? null;
    return $u + [$a . 'pembebanan_kva' => $hasil['kva'], $a . 'persentase_beban' => $hasil['persen'] === '' ? null : $hasil['persen'], $a . 'kategori_beban' => $hasil['kategori'], $a . 'ketidakseimbangan' => $hasil['tidakSeimbang']];
}

/** Nilai ukur satu periode yang sudah tersimpan -> larik kunci HP. */
function insduNilaiTersimpan(array $p, string $periode): array
{
    $a = strtolower($periode) . '_';
    $n = [];
    foreach (INSDU_NILAI as $kunci => $kolom) $n[$kunci] = (float)($p[$a . $kolom] ?? 0);
    return $n;
}

function insduHeaderDari(PDO $pdo, array $r): ?array
{
    return teks($r['header_id'] ?? null) === '' ? null : hartekCari($pdo, 'ins_du_header', 'header_id', (string)$r['header_id']);
}

/** Induk (realisasi / temuan) milik tim sesi, hari ini; headernya harus AKTIF (kosong = AKTIF). */
function insduInduk(PDO $pdo, string $tabel, string $kolomId, string $id, array $p, string $nama): array
{
    $r = hartekIndukMilikTim($pdo, $tabel, $kolomId, $id, $p, $nama, INSDU_HEADER['tanggalAwalan']);
    $h = insduHeaderDari($pdo, $r);
    if ($h !== null && !insduHeaderAktif($h)) throw hartekGalat('SUDAH_BATAL', $nama);
    return $r;
}

/** Perbarui ringkasan realisasi tanpa menaikkan revision (supaya form ubah gardu di HP tidak bentrok). */
function insduTulisRingkas(PDO $pdo, string $realisasiId, array $nilai): void
{
    $set = implode(', ', array_map(fn ($k) => "$k = ?", array_keys($nilai)));
    $pdo->prepare("UPDATE ins_du_realisasi SET $set WHERE realisasi_id = ?")->execute([...array_values($nilai), $realisasiId]);
}

function insduHitungTemuan(PDO $pdo, string $realisasiId): array
{
    $q = $pdo->prepare('SELECT sumber FROM ins_temuan WHERE realisasi_id = ?');
    $q->execute([$realisasiId]);
    $l = $q->fetchAll(PDO::FETCH_COLUMN);
    return ['jumlah_temuan' => count($l), 'jumlah_temuan_lanjutan' => count(array_filter($l, fn ($s) => (string)$s === 'LANJUTAN'))];
}

/* ===== ubah gardu ===== */

function aksiUbahRealisasiInsDu(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    $d = hartekValidasi($data, ['realisasiId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0],
        'garduId' => ['t' => 'teks', 'maks' => 60], 'tier' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => INSDU_TIER_PILIHAN],
        'kapasitasKva' => ['t' => 'angka', 'min' => 1, 'max' => 5000], 'merkTrafo' => ['t' => 'teks', 'maks' => 60]]);
    $pdo = db();
    $antre = [];
    $hasil = denganTransaksi($pdo, function () use ($pdo, $d, $p, &$antre): array {
        $r = insduInduk($pdo, 'ins_du_realisasi', 'realisasi_id', $d['realisasiId'], $p, 'gardu');
        if ((int)$r['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['realisasiId']);
        $pk = insduPengukuran($pdo, (string)$r['realisasi_id']);
        $adaUkur = insduAdaPeriode($pk, 'LWBP') || insduAdaPeriode($pk, 'WBP');
        $q = $pdo->prepare('SELECT * FROM ins_temuan WHERE realisasi_id = ?');
        $q->execute([(string)$r['realisasi_id']]);
        $temuan = $q->fetchAll();
        $tierBaru = insduTierDaftar($d['tier']);
        if ($adaUkur && !in_array('Tier 1', $tierBaru, true)) throw hartekGalat('TIER_TERKUNCI', 'pengukuran sudah ada');
        foreach ($temuan as $t) {
            $ti = teks($t['tier_inspeksi'] ?? null);
            if ($ti !== '' && !in_array($ti, $tierBaru, true)) throw hartekGalat('TIER_TERKUNCI', $ti . ' dipakai temuan ' . teks($t['kode_temuan']));
        }
        $sekarang = sekarangIsoTiang();
        $u = ['tier' => $d['tier']];
        if (isset($d['garduId']) && $d['garduId'] !== teks($r['gardu_id'])) {
            if ($adaUkur || $temuan) throw hartekGalat('GARDU_TERKUNCI', teks($r['no_gardu']));
            $g = insGarduAktifById($pdo, $d['garduId']);
            $q = $pdo->prepare('SELECT COUNT(*) FROM ins_du_realisasi WHERE header_id = ? AND gardu_id = ? AND realisasi_id <> ?');
            $q->execute([(string)$r['header_id'], (string)$g['gardu_id'], (string)$r['realisasi_id']]);
            if ((int)$q->fetchColumn() > 0) throw hartekGalat('GARDU_GANDA', teks($g['No Gardu']));
            $u += ['no_gardu' => teks($g['No Gardu']), 'penyulang' => teks($g['Penyulang'] ?? null), 'section' => teks($g['Section'] ?? null), 'alamat' => teks($g['Alamat'] ?? null),
                'kapasitas_kva' => $g['Kapasitas (kVA)'] ?? null, 'merk_trafo' => teks($g['Merk'] ?? null), 'gardu_id' => (string)$g['gardu_id'], 'section_id' => teks($g['section_id'] ?? null)];
            foreach (insduTemuanTerbukaGardu($pdo, (string)$g['gardu_id'], teks($g['No Gardu']), hartekTanggal($pdo, $r, INSDU_HEADER['tanggalAwalan'])) as $x) {
                $pdo->prepare("UPDATE ins_temuan SET belum_diperbaiki = 'YA', timestamp_update = ?, diubah_oleh = ? WHERE temuan_id = ?")->execute([$sekarang, $p['userId'], (string)$x['terakhir']['temuan_id']]);
            }
        }
        if (isset($d['merkTrafo']) && $d['merkTrafo'] !== teks($u['merk_trafo'] ?? $r['merk_trafo'])) $u['merk_trafo'] = $d['merkTrafo'];
        $kapSaatIni = (float)($u['kapasitas_kva'] ?? $r['kapasitas_kva']);
        if (isset($d['kapasitasKva']) && (float)$d['kapasitasKva'] !== $kapSaatIni) {
            $u['kapasitas_kva'] = $d['kapasitasKva'];
            if ($pk !== null) {   // kapasitas berubah = hasil ukur tiap periode dihitung ulang
                $pu = ['kapasitas_kva' => $d['kapasitasKva'], 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']];
                foreach (['LWBP', 'WBP'] as $per) {
                    if (!insduAdaPeriode($pk, $per)) continue;
                    $h = insduHasilUkur(insduNilaiTersimpan($pk, $per), $d['kapasitasKva']);
                    $a = strtolower($per) . '_';
                    $pu += [$a . 'pembebanan_kva' => $h['kva'], $a . 'persentase_beban' => $h['persen'] === '' ? null : $h['persen'], $a . 'kategori_beban' => $h['kategori']];
                }
                $set = implode(', ', array_map(fn ($k) => "$k = ?", array_keys($pu)));
                $pdo->prepare("UPDATE ins_du_pengukuran SET $set WHERE pengukuran_id = ?")->execute([...array_values($pu), (string)$pk['pengukuran_id']]);
                $pk = insduPengukuran($pdo, (string)$r['realisasi_id']);
            }
        }
        $u['status_ukur'] = insduStatusUkurRealisasi(['tier' => $d['tier']], $pk);
        $u['timestamp_update'] = $sekarang;
        $u['diubah_oleh'] = $p['userId'];
        $rev = hartekUbah($pdo, 'ins_du_realisasi', 'realisasi_id', (string)$r['realisasi_id'], $u, (int)$d['revision']);
        hartekAudit($pdo, $p, 'INSDU_REALISASI_UBAH', (string)$r['kode_realisasi'], teks($u['no_gardu'] ?? $r['no_gardu']) . ' ' . $d['tier']);
        $baru = hartekCari($pdo, 'ins_du_realisasi', 'realisasi_id', (string)$r['realisasi_id']);
        // merk / kapasitas ke Master Gardu (Sheet) lewat jembatan; kapasitas berubah = hasil ukur tiap periode ikut diterapkan ulang
        $garduAkhir = (string)($u['gardu_id'] ?? $r['gardu_id']);
        if (isset($d['kapasitasKva']) || isset($d['merkTrafo'])) {
            jembatanAntre($pdo, 'TRAFO', $garduAkhir, $garduAkhir, teks($r['no_gardu']), $p, ['garduId' => $garduAkhir, 'kapasitasKva' => $d['kapasitasKva'] ?? null, 'merkTrafo' => $d['merkTrafo'] ?? null]);
            $antre[] = ['TRAFO', $garduAkhir, $garduAkhir];
        }
        if (isset($d['kapasitasKva']) && (float)$d['kapasitasKva'] !== $kapSaatIni && $pk !== null) {
            foreach (['LWBP' => 'UKUR_L', 'WBP' => 'UKUR_W'] as $per => $modul) {
                if (!insduAdaPeriode($pk, $per)) continue;
                jembatanAntre($pdo, $modul, (string)$pk['pengukuran_id'], (string)$r['realisasi_id'], teks($r['no_gardu']), $p);
                $antre[] = [$modul, (string)$pk['pengukuran_id'], (string)$r['realisasi_id']];
            }
        }
        return ['realisasiId' => (string)$r['realisasi_id'], 'kodeRealisasi' => (string)$r['kode_realisasi'], 'revision' => $rev, 'realisasi' => insduRealisasiKeHp($pdo, $baru), 'masterGardu' => false];
    });
    if ($antre) {
        $kode = insduKirimJembatan($pdo, $antre);
        if ($antre[0][0] === 'TRAFO') $hasil['masterGardu'] = ($kode[$antre[0][1]] ?? '') === 'YA';
    }
    return $hasil;
}

/* ===== pengukuran LWBP / WBP + cover ===== */

function aksiSimpanPengukuranInsDu(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    $skema = ['realisasiId' => ['t' => 'uuid', 'wajib' => true], 'periode' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => ['LWBP', 'WBP']],
        'waktu' => ['t' => 'teks', 'maks' => 40, 'pola' => '/^\d{4}-\d{2}-\d{2}T/'], 'catatan' => ['t' => 'teks', 'maks' => 300, 'multiBaris' => true]];
    foreach (INSDU_NILAI as $kunci => $_) $skema[$kunci] = ['t' => 'angka', 'wajib' => true, 'min' => 0, 'max' => str_starts_with($kunci, 'beban') ? 3000 : 1000];
    foreach (INSDU_COVER as $kunci => [$_k, $pilihan]) $skema[$kunci] = ['t' => 'pilihan', 'pilihan' => $pilihan];
    $d = hartekValidasi($data, $skema);
    foreach (INSDU_COVER as $kunci => $_) {
        if ($d['periode'] === 'LWBP' && !isset($d[$kunci])) throw hartekGalat('FIELD_WAJIB', $kunci);
        if ($d['periode'] !== 'LWBP' && isset($d[$kunci])) throw hartekGalat('FIELD_TIDAK_DIKENAL', $kunci);
    }
    $waktu = null;
    if (isset($d['waktu'])) {
        try { $waktu = (new DateTimeImmutable($d['waktu']))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.v\Z'); } catch (Throwable $e) { throw hartekGalat('FORMAT_SALAH', 'waktu'); }
    }
    $pdo = db();
    $antre = [];
    $hasil = denganTransaksi($pdo, function () use ($pdo, $d, $p, $waktu, &$antre): array {
        $r = hartekCari($pdo, 'ins_du_realisasi', 'realisasi_id', $d['realisasiId']);
        if ($r === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'gardu');
        if ((string)$r['tim_id'] !== $p['timId']) throw hartekGalat('BUKAN_MILIK_TIM', 'gardu');
        $h = insduHeaderDari($pdo, $r);
        if (($h !== null && !insduHeaderAktif($h)) || insduBatal($r)) throw hartekGalat('SUDAH_BATAL', 'gardu');
        if (!insduPerluUkur($r['tier'] ?? null)) throw hartekGalat('TIER_TANPA_PENGUKURAN', teks($r['no_gardu']));
        $tglR = hartekTanggal($pdo, $r, INSDU_HEADER['tanggalAwalan']);
        $pk = insduPengukuran($pdo, (string)$r['realisasi_id']);
        if ($tglR !== hartekHariIni()) {   // susulan: hanya gardu tunggakan laporan terakhir (WBP, atau LWBP bila LWBP-nya juga belum ada)
            $tunggak = insduTunggakan($pdo, $p['timId']);
            $x = null;
            foreach ($tunggak['realisasi'] ?? [] as $y) if ($y['realisasiId'] === (string)$r['realisasi_id']) $x = $y;
            if ($x === null || ($d['periode'] === 'LWBP' && $x['kurang'] !== 'LWBP')) throw hartekGalat('TANGGAL_DI_LUAR_BATAS', 'gardu');
        }
        if ($d['periode'] === 'WBP' && !insduAdaPeriode($pk, 'LWBP')) throw hartekGalat('URUTAN_PENGUKURAN', 'LWBP dulu');
        $sekarang = sekarangIsoTiang();
        $hasil = insduHasilUkur($d, $r['kapasitas_kva'] ?? null);
        $u = insduKolomPeriode($d['periode'], $d, $hasil, $waktu ?? $sekarang);
        if ($d['periode'] === 'LWBP') foreach (INSDU_COVER as $kunci => [$kolom]) $u[$kolom] = $d[$kunci];
        if (isset($d['catatan'])) $u['catatan'] = $d['catatan'];
        if ($pk !== null) {
            $u['timestamp_update'] = $sekarang;
            $u['diubah_oleh'] = $p['userId'];
            hartekUbah($pdo, 'ins_du_pengukuran', 'pengukuran_id', (string)$pk['pengukuran_id'], $u);
        } else {
            hartekSimpan($pdo, 'ins_du_pengukuran', hartekAuditKolom([
                'kode_realisasi' => $r['kode_realisasi'], 'kode_pengukuran' => $r['kode_realisasi'] . '-UKR', 'tanggal' => $tglR, 'no_gardu' => $r['no_gardu'], 'kapasitas_kva' => $r['kapasitas_kva'],
                'pengukuran_id' => uuidV4(), 'realisasi_id' => $r['realisasi_id'], 'header_id' => $r['header_id'], 'tim_id' => $r['tim_id'], 'gardu_id' => $r['gardu_id'],
            ] + $u, $p, $sekarang));
        }
        $pk = insduPengukuran($pdo, (string)$r['realisasi_id']);
        insduTulisRingkas($pdo, (string)$r['realisasi_id'], ['status_ukur' => insduStatusUkurRealisasi($r, $pk)]);
        hartekAudit($pdo, $p, 'INSDU_UKUR_' . $d['periode'], (string)$r['kode_realisasi'], teks($r['no_gardu']));
        // pengukuran terakhir ikut ke db_Gardu (Sheet) lewat jembatan (dikirim sesudah commit; simpan ulang = nilai terbaru)
        $modul = $d['periode'] === 'LWBP' ? 'UKUR_L' : 'UKUR_W';
        jembatanAntre($pdo, $modul, (string)$pk['pengukuran_id'], (string)$r['realisasi_id'], teks($r['no_gardu']), $p);
        $antre[] = [$modul, (string)$pk['pengukuran_id'], (string)$r['realisasi_id']];
        return ['realisasiId' => (string)$r['realisasi_id'], 'periode' => $d['periode'], 'statusUkur' => insduStatusUkurRealisasi($r, $pk), 'masukLaporan' => insduMasukLaporan($r, $pk),
            'pengukuran' => insduPengukuranKeHp($pk), 'diterapkan' => 'TIDAK'];
    });
    $kode = insduKirimJembatan($pdo, $antre);
    $hasil['diterapkan'] = ($kode[$antre[0][1]] ?? '') === 'YA' ? 'YA' : 'TIDAK';
    return $hasil;
}

/** Hapus gardu tunggakan laporan sebelumnya dari laporan (status_ukur = BATAL, baris tetap); hanya laporan terakhir tim, tanpa temuan. */
function aksiHapusRealisasiInsDu(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    $d = hartekValidasi($data, ['realisasiId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0]]);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $r = hartekCari($pdo, 'ins_du_realisasi', 'realisasi_id', $d['realisasiId']);
        if ($r === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'gardu');
        if ((string)$r['tim_id'] !== $p['timId']) throw hartekGalat('BUKAN_MILIK_TIM', 'gardu');
        if (insduBatal($r)) return ['realisasiId' => (string)$r['realisasi_id'], 'duplikat' => true];
        $tunggak = insduTunggakan($pdo, $p['timId']);
        $ada = false;
        foreach ($tunggak['realisasi'] ?? [] as $x) if ($x['realisasiId'] === (string)$r['realisasi_id']) $ada = true;
        if (!$ada) throw hartekGalat('TANGGAL_DI_LUAR_BATAS', 'gardu');
        $q = $pdo->prepare('SELECT COUNT(*) FROM ins_temuan WHERE realisasi_id = ?');
        $q->execute([(string)$r['realisasi_id']]);
        if ((int)$q->fetchColumn() > 0) throw hartekGalat('GARDU_PUNYA_TEMUAN', teks($r['no_gardu']));
        $rev = hartekUbah($pdo, 'ins_du_realisasi', 'realisasi_id', (string)$r['realisasi_id'], ['status_ukur' => 'BATAL', 'timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $p['userId']], (int)$d['revision']);
        hartekAudit($pdo, $p, 'INSDU_REALISASI_HAPUS', (string)$r['kode_realisasi'], teks($r['no_gardu']));
        return ['realisasiId' => (string)$r['realisasi_id'], 'revision' => $rev];
    });
}

/* ===== temuan gardu ===== */

const INSDU_SKEMA_TEMUAN = [
    'tierInspeksi' => ['t' => 'pilihan', 'pilihan' => INSJAR_TIER], 'jenisTemuanId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60],
    'deskripsi' => ['t' => 'teks', 'maks' => 500, 'multiBaris' => true], 'koordinat' => ['t' => 'koordinat', 'wajib' => true],
];

/** Tier temuan = salah satu tier gardu: satu tier = otomatis, dua tier = wajib dipilih. */
function insduTierTemuan(?array $r, ?string $diminta): string
{
    $l = insduTierDaftar($r['tier'] ?? null);
    if ($diminta !== null && $diminta !== '') {
        if ($l && !in_array($diminta, $l, true)) throw hartekGalat('TIER_TIDAK_SESUAI', $diminta);
        return $diminta;
    }
    if (count($l) === 1) return $l[0];
    throw hartekGalat('FIELD_WAJIB', 'tierInspeksi');
}

function aksiSimpanTemuanInsDu(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    $foto = $data['foto'] ?? null;
    unset($data['foto']);
    $d = hartekValidasi($data, ['realisasiId' => ['t' => 'uuid', 'wajib' => true], 'idBaris' => ['t' => 'uuid']] + INSDU_SKEMA_TEMUAN);
    $fotoSiap = hartekBacaFoto($foto, 'TEMUAN');
    $pdo = db();
    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $fotoSiap): array {
        $ulang = hartekBarisUlang($pdo, 'ins_temuan', 'temuan_id', $d['idBaris'] ?? null, $p);
        if ($ulang) return ['temuanId' => (string)$ulang['temuan_id'], 'kodeTemuan' => (string)$ulang['kode_temuan'], 'duplikat' => true];
        $r = insduInduk($pdo, 'ins_du_realisasi', 'realisasi_id', $d['realisasiId'], $p, 'gardu');
        $tier = insduTierTemuan($r, $d['tierInspeksi'] ?? null);
        $jenis = insJenisTemuan($pdo, $d['jenisTemuanId'], 'Gardu', $tier);
        $awalan = $r['kode_realisasi'] . '-TGD.';
        $kode = $awalan . hartekUrutKode($pdo, 'ins_temuan', 'kode_temuan', $awalan);
        $id = $d['idBaris'] ?? uuidV4();
        $tanggal = hartekTanggal($pdo, $r, INSDU_HEADER['tanggalAwalan']);
        hartekSimpan($pdo, 'ins_temuan', hartekAuditKolom([
            'kode_header' => $r['kode_header'], 'kode_realisasi' => $r['kode_realisasi'], 'kode_temuan' => $kode, 'tanggal' => $tanggal, 'hari' => hartekNamaHari($tanggal), 'ulp' => $r['ulp'], 'tim' => $r['tim'],
            'objek_inspeksi' => 'Gardu', 'tier_inspeksi' => $tier, 'penyulang' => teks($r['penyulang'] ?? null), 'tier' => $tier, 'section' => teks($r['section'] ?? null), 'nomor_tiang' => '', 'jenis_temuan' => $jenis['nama'],
            'deskripsi' => $d['deskripsi'] ?? '', 'koordinat' => hartekTeksKoordinat($d['koordinat']), 'lat' => $d['koordinat']['lat'], 'lng' => $d['koordinat']['lng'],
            'status' => INSJAR_STATUS_TEMUAN, 'sumber' => 'INSPEKSI', 'temuan_id' => $id, 'jenis_temuan_id' => $jenis['jenisTemuanId'], 'section_id' => teks($r['section_id'] ?? null),
            'realisasi_id' => $r['realisasi_id'], 'header_id' => $r['header_id'], 'tim_id' => $p['timId'], 'no_gardu' => teks($r['no_gardu'] ?? null), 'gardu_id' => teks($r['gardu_id'] ?? null),
        ], $p, sekarangIsoTiang()));
        $h = insduHitungTemuan($pdo, (string)$r['realisasi_id']);
        insduTulisRingkas($pdo, (string)$r['realisasi_id'], $h);
        hartekAudit($pdo, $p, 'INSDU_TEMUAN_SIMPAN', $kode, $jenis['nama']);
        $hasil = ['temuanId' => $id, 'kodeTemuan' => $kode, 'jumlahTemuan' => $h['jumlah_temuan'], 'revision' => 1];
        if ($fotoSiap) $hasil['foto'] = hartekSimpanFoto($pdo, 'TEMUAN', $id, (string)$r['kode_header'], $fotoSiap, $dibuat);
        return $hasil;
    });
}

/** Ubah temuan gardu hari ini. Isian lengkap seperti form; revision wajib; terkunci bila WO sudah diteruskan / dimulai. */
function aksiUbahTemuanInsDu(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0]] + INSDU_SKEMA_TEMUAN);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $t = insduInduk($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $p, 'temuan');
        if (teks($t['objek_inspeksi'] ?? null) !== 'Gardu') throw hartekGalat('BUKAN_MILIK_TIM', 'temuan');
        insCekTemuanBolehDiubah($t);
        if ((int)$t['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['temuanId']);
        $induk = hartekCari($pdo, 'ins_du_realisasi', 'realisasi_id', teks($t['realisasi_id'] ?? null));
        $minta = $d['tierInspeksi'] ?? (teks($t['tier_inspeksi'] ?? null) !== '' ? teks($t['tier_inspeksi']) : null);
        $tier = $induk !== null ? insduTierTemuan($induk, $minta) : ($minta ?? teks($t['tier'] ?? null));
        $jenis = insJenisTemuan($pdo, $d['jenisTemuanId'], 'Gardu', $tier);
        $u = ['tier_inspeksi' => $tier, 'jenis_temuan' => $jenis['nama'], 'jenis_temuan_id' => $jenis['jenisTemuanId'], 'deskripsi' => $d['deskripsi'] ?? '',
            'koordinat' => hartekTeksKoordinat($d['koordinat']), 'lat' => $d['koordinat']['lat'], 'lng' => $d['koordinat']['lng'], 'timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $p['userId']];
        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $u, (int)$d['revision']);
        hartekAudit($pdo, $p, 'INSDU_TEMUAN_UBAH', (string)$t['kode_temuan'], $jenis['nama']);
        return ['temuanId' => $d['temuanId'], 'kodeTemuan' => teks($t['kode_temuan']), 'revision' => $rev, 'temuan' => insTemuanKeHp($pdo, hartekCari($pdo, 'ins_temuan', 'temuan_id', $d['temuanId']))];
    });
}

function aksiGetFotoTemuanInsDu(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    return insFotoTemuan($data, fn ($t) => (string)$t['tim_id'] === $p['timId']);
}

/** Foto temuan / gardu (slot TEMUAN / TIANG) milik tim Inspeksi Gardu hari ini; hanya temuan objek Gardu. */
function aksiUploadFotoInsDu(array $data, array $tiket): array
{
    $p = insduWajibPetugas($tiket);
    return insUnggahFotoTemuan($data, $p, function ($pdo, $id) use ($p) {
        $t = hartekIndukMilikTim($pdo, 'ins_temuan', 'temuan_id', $id, $p, 'temuan', INSDU_HEADER['tanggalAwalan']);
        if (teks($t['objek_inspeksi'] ?? null) !== 'Gardu') throw hartekGalat('BUKAN_MILIK_TIM', 'temuan');
        return $t;
    });
}

/* ===== registri ===== */

return [
    'getMasterInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetMasterInsDu'],
    'getInsDuHarian' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetInsDuHarian'],
    'buatHeaderInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiBuatHeaderInsDu'],
    'ubahHeaderInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahHeaderInsDu'],
    'simpanRealisasiInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanRealisasiInsDu'],
    'ubahRealisasiInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahRealisasiInsDu'],
    'simpanPengukuranInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanPengukuranInsDu'],
    'hapusRealisasiInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiHapusRealisasiInsDu'],
    'simpanTemuanInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanTemuanInsDu'],
    'ubahTemuanInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahTemuanInsDu'],
    'uploadFotoInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUploadFotoInsDu'],
    'getFotoTemuanInsDu' => ['menu' => 'OPS_INSDU_INPUT', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetFotoTemuanInsDu'],
];
