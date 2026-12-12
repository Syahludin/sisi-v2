<?php
/**
 * Aksi WO tindak lanjut di inspeksi.php (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md Task 7), sisi ADMIN: daftar
 * (getWoAdmin / getWoPindah), teruskan, pindah, tarik, foto. Aturan dipindah APA ADANYA dari backend/src/modules/07_Inspeksi/0707_TindakLanjut.js:
 * temuan "Penugasan Tim" -> admin meneruskan ke tim aktif (ROW / HARTEK / YANDAL) = TERKIRIM + "Progress Pekerjaan"; selama TERKIRIM boleh dipindah
 * (menu Pindah Tim TO) atau ditarik; sesudah tim menekan Mulai (DIKERJAKAN) WO terkunci.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/inspeksi_umum.php';
require_once __DIR__ . '/inspeksi_jembatan.php';

const WO_JENIS_TIM = ['ROW', 'HARTEK', 'YANDAL'];
const WO_STATUS = ['kirim' => 'TERKIRIM', 'kerja' => 'DIKERJAKAN', 'selesai' => 'SELESAI', 'batal' => 'BATAL'];
const WO_TEMUAN_STATUS = ['tugas' => 'Penugasan Tim', 'progress' => 'Progress Pekerjaan', 'selesai' => 'Selesai', 'batal' => 'BATAL'];
const WO_SLOT = ['SEBELUM' => 'foto_sebelum', 'PEKERJAAN' => 'foto_pekerjaan', 'SESUDAH' => 'foto_sesudah'];
const WO_SELISIH_TUMPANG_MS = 180000;

function woWajibAdmin(array $tiket): array
{
    return insWajibAdmin($tiket);
}

function woTeks($v): string
{
    return teks($v);
}

function woGandaAktif(array $g): bool
{
    $s = woTeks($g['status'] ?? null);
    return $s === 'KLAIM' || $s === 'SIAP';
}

/** Baris db_wo_ganda satu temuan (semua status). */
function woGandaTemuan(PDO $pdo, string $temuanId): array
{
    $q = $pdo->prepare('SELECT * FROM ins_wo_ganda WHERE temuan_id = ?');
    $q->execute([$temuanId]);
    return $q->fetchAll();
}

/** Tim tujuan WO: db_Tim aktif berjenis ROW / HARTEK / YANDAL. */
function woTimTujuan(PDO $pdo): array
{
    $hasil = [];
    foreach (hartekMasterSemua($pdo, 'db_Tim') as $r) {
        $jenis = strtoupper(woTeks($r['jenis'] ?? null));
        if (woTeks($r['tim_id'] ?? null) === '' || !hartekAktif($r['aktif'] ?? null) || !in_array($jenis, WO_JENIS_TIM, true)) continue;
        $hasil[] = ['timId' => (string)$r['tim_id'], 'nama' => woTeks($r['nama'] ?? null), 'kode' => woTeks($r['kode'] ?? null), 'jenis' => $jenis];
    }
    usort($hasil, fn ($a, $b) => strcmp($a['jenis'], $b['jenis']) ?: hartekBanding($a['nama'], $b['nama']));
    return $hasil;
}

function woTemuan(PDO $pdo, string $temuanId): array
{
    $t = hartekCari($pdo, 'ins_temuan', 'temuan_id', $temuanId);
    if ($t === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'temuan');
    return $t;
}

/** Catat penugasan ke riwayat WO (TERUSKAN / PINDAH / TARIK). */
function woCatatRiwayat(PDO $pdo, array $t, ?array $tim, string $aksi, array $p): void
{
    $sekarang = sekarangIsoTiang();
    hartekSimpan($pdo, 'ins_wo_riwayat', hartekAuditKolom([
        'kode_temuan' => woTeks($t['kode_temuan']), 'tim' => $tim ? $tim['nama'] : '', 'jenis_tim' => $tim ? $tim['jenis'] : '', 'aksi' => $aksi, 'waktu' => $sekarang,
        'oleh' => $p['timNama'] !== '' ? $p['timNama'] : $p['userId'], 'riwayat_id' => uuidV4(), 'temuan_id' => (string)$t['temuan_id'], 'tim_id' => $tim ? $tim['timId'] : '',
    ], $p, $sekarang));
}

/** Rincian WO Hartek: {pekerjaan: [{id, jenisId, nama, jumlah, satuan, material: [...]}], material: [daftar datar]}; baris lama tanpa rincian = 1 pekerjaan. */
function woRincian(array $r): array
{
    $o = woTeks($r['rincian'] ?? null) !== '' ? json_decode((string)$r['rincian'], true) : null;
    $pk = is_array($o) && !empty($o['pekerjaan']) && is_array($o['pekerjaan']) ? $o['pekerjaan'] : [[
        'id' => (string)$r['tl_id'], 'jenisId' => woTeks($r['jenis_id'] ?? null), 'nama' => woTeks($r['pekerjaan'] ?? null), 'jumlah' => (float)($r['jumlah'] ?? 0), 'satuan' => woTeks($r['satuan'] ?? null),
    ]];
    $lepas = is_array($o) && isset($o['material']) && is_array($o['material']) ? $o['material'] : [];
    $datar = [];
    foreach ($pk as $i => $x) {
        $id = $i === 0 ? (string)$r['tl_id'] : (string)($x['id'] ?? '');
        $mt = is_array($x['material'] ?? null) ? $x['material'] : [];
        foreach ($lepas as $m) if (!empty($m['pekerjaanId']) ? (string)$m['pekerjaanId'] === $id : $i === 0) $mt[] = $m;
        $mt = array_map(fn ($m) => ['pekerjaanId' => $id] + $m, $mt);
        foreach ($mt as &$m) $m['pekerjaanId'] = $id;
        unset($m);
        $pk[$i] = ['id' => $id, 'material' => $mt] + $x;
        $datar = array_merge($datar, $mt);
    }
    return ['pekerjaan' => array_values($pk), 'material' => $datar];
}

function woTanggalSel($v): string
{
    $t = woTeks($v);
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $t)) return $t;
    try { return (new DateTimeImmutable($t))->setTimezone(new DateTimeZone('Asia/Jakarta'))->format('Y-m-d'); } catch (Throwable $e) { return ''; }
}

function woTlKeHp(PDO $pdo, array $r): array
{
    $foto = [];
    foreach (WO_SLOT as $s => $kolom) $foto[$s] = woTeks($r[$kolom . '_link'] ?? null);
    $q = $pdo->prepare('SELECT slot FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ?');
    $q->execute(['TL', (string)$r['tl_id']]);
    return [
        'tlId' => (string)$r['tl_id'], 'kodeTl' => woTeks($r['kode_tl'] ?? null), 'temuanId' => woTeks($r['temuan_id'] ?? null), 'tanggal' => woTanggalSel($r['tanggal'] ?? null),
        'pekerjaan' => woTeks($r['pekerjaan'] ?? null), 'pekerjaanLainnya' => woTeks($r['pekerjaan_lainnya'] ?? null), 'jumlah' => (float)($r['jumlah'] ?? 0), 'satuan' => woTeks($r['satuan'] ?? null),
        'diameter' => ($r['diameter'] ?? '') === '' || $r['diameter'] === null ? null : (float)$r['diameter'], 'nomorTiang' => woTeks($r['nomor_tiang'] ?? null), 'section' => woTeks($r['section'] ?? null),
        'sectionId' => woTeks($r['section_id'] ?? null), 'koordinat' => woTeks($r['koordinat'] ?? null), 'catatan' => woTeks($r['catatan'] ?? null), 'jenisId' => woTeks($r['jenis_id'] ?? null),
        'status' => woTeks($r['status'] ?? null), 'kodeRealisasiModul' => woTeks($r['kode_realisasi_modul'] ?? null), 'revision' => hartekRev($r['revision'] ?? null), 'foto' => $foto,
        'fotoServer' => $q->fetchAll(PDO::FETCH_COLUMN), 'rincian' => woTeks($r['jenis_tim'] ?? null) === 'HARTEK' ? woRincian($r) : null,
    ];
}

/** Temuan + pekerjaan WO-nya (tanpa BATAL); [timId] = hanya pekerjaan tim itu. */
function woKeHp(PDO $pdo, array $t, array $tls, ?string $timId = null): array
{
    $o = insTemuanKeHp($pdo, $t);
    $o['pekerjaanWo'] = array_values(array_map(fn ($x) => woTlKeHp($pdo, $x), array_filter($tls, fn ($x) => (string)$x['temuan_id'] === (string)$t['temuan_id']
        && woTeks($x['status'] ?? null) !== 'BATAL' && ($timId === null || (string)$x['tim_id'] === $timId))));
    return $o;
}

function woWaktuMs($v): int
{
    $t = woTeks($v);
    if ($t === '') return 0;
    $ms = strtotime($t);
    return $ms === false ? 0 : $ms * 1000;
}

function woTemuanBatal(array $t): bool
{
    return woTeks($t['status_wo'] ?? null) === 'BATAL' || woTeks($t['status'] ?? null) === 'BATAL';
}

/* ===== ADMIN: daftar ===== */

function woDaftarAdmin(array $data, bool $tanpaBatas = false): array
{
    $d = hartekValidasi($data, [
        'status' => ['t' => 'pilihan', 'pilihan' => ['BARU', 'TERKIRIM', 'DIKERJAKAN', 'SELESAI', 'AKTIF', 'SEMUA']],
        'dari' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'sampai' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'],
        'sejak' => ['t' => 'teks', 'maks' => 40, 'pola' => '/^\d{4}-\d{2}-\d{2}T/'],
    ]);
    $pdo = db();
    $kursor = sekarangIsoTiang();
    $status = $d['status'] ?? 'AKTIF';
    $semua = $pdo->query('SELECT * FROM ins_temuan ORDER BY urut')->fetchAll();
    $tls = $pdo->query('SELECT * FROM ins_tindak_lanjut ORDER BY urut')->fetchAll();
    $gandaSemua = $pdo->query('SELECT * FROM ins_wo_ganda ORDER BY urut')->fetchAll();
    $berubah = null;
    if (isset($d['sejak'])) {
        $batas = woWaktuMs($d['sejak']) - WO_SELISIH_TUMPANG_MS;
        $berubah = [];
        foreach ($semua as $t) if (woWaktuMs($t['timestamp_update'] ?? null) > $batas) $berubah[(string)$t['temuan_id']] = true;
        foreach ($tls as $r) if (woWaktuMs($r['timestamp_update'] ?? null) > $batas) $berubah[(string)$r['temuan_id']] = true;
        foreach ($gandaSemua as $g) {
            $ms = max(woWaktuMs($g['timestamp_update'] ?? null), woWaktuMs($g['waktu_klaim'] ?? null), woWaktuMs($g['waktu_siap'] ?? null), woWaktuMs($g['waktu_putusan'] ?? null));
            if ($ms > $batas) $berubah[(string)$g['temuan_id']] = true;
        }
    }
    $baris = [];
    foreach ($semua as $t) {
        $tgl = hartekTanggal($pdo, $t, INSJAR_HEADER['tanggalAwalan']);
        $s = woTeks($t['status_wo'] ?? null);
        if ($berubah === null && woTemuanBatal($t)) continue;
        if (isset($d['dari']) && $tgl < $d['dari']) continue;
        if (isset($d['sampai']) && $tgl > $d['sampai']) continue;
        if ($berubah !== null) $cocok = isset($berubah[(string)$t['temuan_id']]);
        elseif ($status === 'SEMUA') $cocok = true;
        elseif ($status === 'AKTIF') $cocok = $s !== WO_STATUS['selesai'];
        elseif ($status === 'BARU') $cocok = $s === '';
        else $cocok = $s === ['TERKIRIM' => WO_STATUS['kirim'], 'DIKERJAKAN' => WO_STATUS['kerja'], 'SELESAI' => WO_STATUS['selesai']][$status];
        if ($cocok) $baris[] = ['t' => $t, 'tgl' => $tgl];
    }
    usort($baris, fn ($a, $b) => ($b['tgl'] <=> $a['tgl']) ?: ((int)$b['t']['urut'] <=> (int)$a['t']['urut']));
    $ringkas = ['baru' => 0, 'terkirim' => 0, 'dikerjakan' => 0, 'selesai' => 0];
    foreach ($semua as $t) {
        $s = woTeks($t['status_wo'] ?? null);
        if ($s === '') $ringkas['baru']++;
        elseif ($s === WO_STATUS['kirim']) $ringkas['terkirim']++;
        elseif ($s === WO_STATUS['kerja']) $ringkas['dikerjakan']++;
        elseif ($s === WO_STATUS['selesai']) $ringkas['selesai']++;
    }
    $gandaId = [];
    $gPer = [];
    foreach ($gandaSemua as $g) {
        $gPer[(string)$g['temuan_id']][] = $g;
        if (woGandaAktif($g)) $gandaId[(string)$g['temuan_id']] = true;
    }
    $ringkas['ganda'] = count($gandaId);
    $potong = $berubah !== null || $tanpaBatas ? $baris : array_slice($baris, 0, 500);
    $temuan = [];
    foreach ($potong as $x) {
        $o = woKeHp($pdo, $x['t'], $tls);
        $o['wo']['ganda'] = isset($gandaId[(string)$x['t']['temuan_id']]);
        $temuan[] = $o;
    }
    return ['status' => $status, 'selisih' => $berubah !== null, 'kursor' => $kursor, 'ringkas' => $ringkas, 'tim' => woTimTujuan($pdo), 'temuan' => $temuan];
}

function aksiGetWoAdmin(array $data, array $tiket): array
{
    woWajibAdmin($tiket);
    return woDaftarAdmin($data);
}

/** Daftar Pindah Tim TO = WO TERKIRIM; hanya status SEMUA (sinkron lokal HP) yang lolos. */
function aksiGetWoPindah(array $data, array $tiket): array
{
    woWajibAdmin($tiket);
    return woDaftarAdmin(($data['status'] ?? null) === 'SEMUA' ? $data : ['status' => 'TERKIRIM'] + $data);
}

/* ===== ADMIN: teruskan / pindah / tarik ===== */

/** Teruskan (Penerusan WO) atau pindah (Pindah Tim TO) satu WO ke tim aktif. [$pindahSaja] = mode Pindah Tim TO. */
function woKirimKeTim(array $data, array $p, bool $pindahSaja): array
{
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'timId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60],
        'catatan' => ['t' => 'teks', 'maks' => 300, 'multiBaris' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0]]);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p, $pindahSaja): array {
        $t = woTemuan($pdo, $d['temuanId']);
        $s = woTeks($t['status_wo'] ?? null);
        if ($s === WO_STATUS['kerja']) throw hartekGalat('WO_SUDAH_DIMULAI', woTeks($t['kode_temuan']));
        if ($s === WO_STATUS['selesai']) throw hartekGalat('WO_SUDAH_SELESAI', woTeks($t['kode_temuan']));
        // kiriman ulang antrean HP sesudah timeout (WO sudah TERKIRIM ke tim + catatan yang sama) = berhasil
        if ((int)$t['revision'] !== (int)$d['revision'] && $s === WO_STATUS['kirim'] && (string)($t['tim_tindak_lanjut_id'] ?? '') === $d['timId']
            && (!isset($d['catatan']) || $d['catatan'] === woTeks($t['catatan_admin'] ?? null))) {
            return ['temuanId' => $d['temuanId'], 'revision' => hartekRev($t['revision']), 'pindah' => false, 'duplikat' => true, 'temuan' => woKeHp($pdo, $t, [])];
        }
        if ((int)$t['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['temuanId']);
        if (array_filter(woGandaTemuan($pdo, $d['temuanId']), 'woGandaAktif')) throw hartekGalat('WO_GANDA_MENUNGGU', woTeks($t['kode_temuan']));
        $tim = null;
        foreach (woTimTujuan($pdo) as $x) if ($x['timId'] === $d['timId']) $tim = $x;
        if ($tim === null) throw hartekGalat('TIM_TIDAK_VALID', $d['timId']);
        // 10 Des 2026 (Ketua): saat diteruskan, identitas tim harus lengkap — tidak boleh ada yang kosong di temuan
        if (trim((string)$tim['nama']) === '' || trim((string)($tim['jenis'] ?? '')) === '') throw hartekGalat('TIM_TIDAK_LENGKAP', $d['timId']);
        $pindah = $s === WO_STATUS['kirim'] && (string)($t['tim_tindak_lanjut_id'] ?? '') !== $tim['timId'];
        if ($pindahSaja && $s !== WO_STATUS['kirim']) throw hartekGalat('WO_BELUM_DITERUSKAN', woTeks($t['kode_temuan']));
        if ($pindah && !$pindahSaja) throw hartekGalat('WO_PINDAH_DI_MENU_PINDAH', woTeks($t['kode_temuan']));
        $sekarang = sekarangIsoTiang();
        $u = ['status' => WO_TEMUAN_STATUS['progress'], 'status_wo' => WO_STATUS['kirim'], 'tim_tindak_lanjut' => $tim['nama'], 'jenis_tim_tindak_lanjut' => $tim['jenis'],
            'tim_tindak_lanjut_id' => $tim['timId'], 'catatan_admin' => $d['catatan'] ?? woTeks($t['catatan_admin'] ?? null), 'diteruskan_oleh' => $p['timNama'] !== '' ? $p['timNama'] : $p['userId'],
            'waktu_diteruskan' => $sekarang, 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']];
        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $u, (int)$d['revision']);
        if ((string)($t['tim_tindak_lanjut_id'] ?? '') !== $tim['timId']) woCatatRiwayat($pdo, $t, $tim, $pindah ? 'PINDAH' : 'TERUSKAN', $p);
        hartekAudit($pdo, $p, $pindah ? 'WO_PINDAH' : 'WO_TERUSKAN', woTeks($t['kode_temuan']), ($pindah ? woTeks($t['tim_tindak_lanjut']) . ' -> ' : '') . $tim['nama']);
        return ['temuanId' => $d['temuanId'], 'revision' => $rev, 'pindah' => $pindah, 'temuan' => woKeHp($pdo, array_merge($t, $u, ['revision' => $rev]), [])];
    });
}

/**
 * Foto tindak lanjut satu temuan untuk salinan Sheet: slot SEBELUM / PEKERJAAN / SESUDAH dari tabel tiang_foto
 * (pemilik TL). Bila beberapa pekerjaan, dipakai berkas terakhir yang terisi per slot. Hasil: [kolom => path].
 * 10 Des 2026 (Ketua): foto realisasi ikut ditulis ke db_temuan_inspeksi.
 */
function woFotoTindakLanjut(PDO $pdo, array $tlIds): array
{
    $hasil = [];
    if (!$tlIds) return $hasil;
    $tanda = implode(',', array_fill(0, count($tlIds), '?'));
    $q = $pdo->prepare("SELECT pemilik_id, slot, path FROM tiang_foto WHERE pemilik = 'TL' AND pemilik_id IN ($tanda)");
    $q->execute(array_values($tlIds));
    $kolom = ['SEBELUM' => 'foto_tl_sebelum_path', 'PEKERJAAN' => 'foto_tl_pekerjaan_path', 'SESUDAH' => 'foto_tl_sesudah_path'];
    foreach ($q->fetchAll() as $r) {
        $k = $kolom[strtoupper((string)$r['slot'])] ?? '';
        $path = teks($r['path'] ?? null);
        if ($k !== '' && $path !== '') $hasil[$k] = $path;
    }
    return $hasil;
}

function aksiTeruskanWo(array $data, array $tiket): array
{
    return woKirimKeTim($data, woWajibAdmin($tiket), false);
}

function aksiPindahWo(array $data, array $tiket): array
{
    return woKirimKeTim($data, woWajibAdmin($tiket), true);
}

/** Tarik WO TERKIRIM kembali ke admin (belum dimulai tim). */
function aksiTarikWo(array $data, array $tiket): array
{
    $p = woWajibAdmin($tiket);
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0]]);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $t = woTemuan($pdo, $d['temuanId']);
        $s = woTeks($t['status_wo'] ?? null);
        if ($s === WO_STATUS['kerja']) throw hartekGalat('WO_SUDAH_DIMULAI', woTeks($t['kode_temuan']));
        if ($s === WO_STATUS['selesai']) throw hartekGalat('WO_SUDAH_SELESAI', woTeks($t['kode_temuan']));
        // kiriman ulang antrean HP sesudah timeout (WO sudah ditarik, revisi HP tertinggal) = berhasil
        if ($s !== WO_STATUS['kirim'] && (int)$t['revision'] !== (int)$d['revision']) return ['temuanId' => $d['temuanId'], 'revision' => hartekRev($t['revision']), 'duplikat' => true, 'temuan' => woKeHp($pdo, $t, [])];
        if ($s !== WO_STATUS['kirim']) throw hartekGalat('WO_BELUM_DITERUSKAN', woTeks($t['kode_temuan']));
        if ((int)$t['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['temuanId']);
        if (array_filter(woGandaTemuan($pdo, $d['temuanId']), 'woGandaAktif')) throw hartekGalat('WO_GANDA_MENUNGGU', woTeks($t['kode_temuan']));
        $u = ['status' => WO_TEMUAN_STATUS['tugas'], 'status_wo' => '', 'tim_tindak_lanjut' => '', 'jenis_tim_tindak_lanjut' => '', 'tim_tindak_lanjut_id' => '',
            'diteruskan_oleh' => '', 'waktu_diteruskan' => '', 'timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $p['userId']];
        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $u, (int)$d['revision']);
        woCatatRiwayat($pdo, $t, null, 'TARIK', $p);
        hartekAudit($pdo, $p, 'WO_TARIK', woTeks($t['kode_temuan']), woTeks($t['tim_tindak_lanjut'] ?? null));
        return ['temuanId' => $d['temuanId'], 'revision' => $rev, 'temuan' => woKeHp($pdo, array_merge($t, $u, ['revision' => $rev]), [])];
    });
}

/* ===== foto temuan / pekerjaan WO untuk admin ===== */

/**
 * {temuanId, tlId?, slot TEMUAN|TIANG (foto temuan) atau SEBELUM|PEKERJAAN|SESUDAH (foto pekerjaan, wajib tlId), ukuran}. Berkas server dulu,
 * foto lama hanya di Drive dijawab {sumber:'drive', fileId, link}.
 */
function aksiGetFotoWoAdmin(array $data, array $tiket): array
{
    woWajibAdmin($tiket);
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'tlId' => ['t' => 'uuid'],
        'slot' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => array_merge(array_keys(INSPEKSI_FOTO['TEMUAN']['slot']), array_keys(WO_SLOT))],
        'ukuran' => ['t' => 'pilihan', 'pilihan' => ['KECIL', 'PENUH']]]);
    $pdo = db();
    $t = woTemuan($pdo, $d['temuanId']);
    if (isset(INSPEKSI_FOTO['TEMUAN']['slot'][$d['slot']])) return insFotoTemuan($data, fn () => true);
    if (!isset($d['tlId'])) throw hartekGalat('FIELD_WAJIB', 'tlId');
    $r = hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId']);
    if ($r === null || (string)$r['temuan_id'] !== (string)$t['temuan_id']) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
    return woFotoPekerjaan($pdo, $d, $r);
}

/** Foto pekerjaan WO: berkas server, atau {sumber:'drive'} bila hanya di Drive; 404 FOTO_TIDAK_ADA. */
function woFotoPekerjaan(PDO $pdo, array $d, array $r): array
{
    try {
        return ['temuanId' => $d['temuanId'], 'tlId' => $d['tlId']] + jawabFotoBerkas($pdo, 'TL', $d['tlId'], $d['slot'], $d['ukuran'] ?? 'KECIL');
    } catch (TiangGalat $e) {
        $awalan = WO_SLOT[$d['slot']];
        $fileId = woTeks($r[$awalan . '_file_id'] ?? null);
        if ($e->kode === 'FOTO_TIDAK_ADA' && $fileId !== '') return ['temuanId' => $d['temuanId'], 'tlId' => $d['tlId'], 'slot' => $d['slot'], 'sumber' => 'drive', 'fileId' => $fileId, 'link' => woTeks($r[$awalan . '_link'] ?? null)];
        throw $e;
    }
}

/* ===== sisi TIM Hartek (ROW / Yandal menunggu jembatan Task 8) ===== */

const WO_RINCIAN_MAKS = ['pekerjaan' => 15, 'material' => 30];
const WO_SLOT_WAJIB = ['ROW' => ['SEBELUM', 'PEKERJAAN', 'SESUDAH'], 'YANDAL' => ['SEBELUM', 'PEKERJAAN', 'SESUDAH'], 'HARTEK' => ['SEBELUM', 'SESUDAH']];
const WO_SELESAI_HARI = 7;

/** Petugas tim tindak lanjut ROW / HARTEK / YANDAL. Realisasi ROW / Yandal ditulis ke Sheet lewat jembatan (inspeksi_jembatan.php). */
function woWajibPetugas(array $tiket): array
{
    $jt = (string)($tiket['jt'] ?? '');
    if (($tiket['role'] ?? '') !== 'PETUGAS' || !in_array($jt, WO_JENIS_TIM, true) || ($tiket['tim'] ?? '') === '') throw hartekGalat('AKSES_DITOLAK', 'WO hanya petugas ROW / HARTEK / YANDAL');
    $p = insWajibPetugas($tiket, $jt);
    $p['nama'] = (string)($tiket['nm'] ?? '') !== '' ? (string)$tiket['nm'] : $p['userId'];
    $p['jenisTim'] = $jt;
    return $p;
}

function woWajibDikerjakan(array $t): void
{
    $s = woTeks($t['status_wo'] ?? null);
    if ($s === WO_STATUS['selesai']) throw hartekGalat('WO_SUDAH_SELESAI', woTeks($t['kode_temuan']));
    if ($s !== WO_STATUS['kerja']) throw hartekGalat('WO_BELUM_DIMULAI', woTeks($t['kode_temuan']));
}

/**
 * Akses kerja petugas atas WO: pemilik (tim_tindak_lanjut_id) = {t, pemilik}; tim lama dengan klaim aktif = {t, klaim}; pernah ditugaskan tanpa klaim = WO_DIPINDAH;
 * selain itu BUKAN_MILIK_TIM.
 */
function woAkses(PDO $pdo, string $temuanId, array $p): array
{
    $t = woTemuan($pdo, $temuanId);
    if ((string)($t['tim_tindak_lanjut_id'] ?? '') === $p['timId'] && woTeks($t['status_wo'] ?? null) !== '') return ['t' => $t, 'pemilik' => true, 'klaim' => null];
    foreach (woGandaTemuan($pdo, $temuanId) as $g) if ((string)$g['tim_id'] === $p['timId'] && woGandaAktif($g)) return ['t' => $t, 'pemilik' => false, 'klaim' => $g];
    $q = $pdo->prepare('SELECT COUNT(*) FROM ins_wo_riwayat WHERE temuan_id = ? AND tim_id = ?');
    $q->execute([$temuanId, $p['timId']]);
    if ((int)$q->fetchColumn() > 0) throw hartekGalat('WO_DIPINDAH', woTeks($t['tim_tindak_lanjut'] ?? null) ?: 'ditarik admin');
    throw hartekGalat('BUKAN_MILIK_TIM', 'WO');
}

function woBolehKerja(array $a): void
{
    if ($a['pemilik']) { woWajibDikerjakan($a['t']); return; }
    if (woTeks($a['klaim']['status'] ?? null) !== 'KLAIM') throw hartekGalat('WO_MENUNGGU_VERIFIKASI', woTeks($a['t']['kode_temuan']));
}

/** Jenis PG Hartek dari temuan: objek Gardu ber-gardu = Gardu, selain itu Jaringan. */
function woJenisPg(array $t): string
{
    return strtolower(woTeks($t['objek_inspeksi'] ?? null)) === 'gardu' && (woTeks($t['gardu_id'] ?? null) !== '' || woTeks($t['no_gardu'] ?? null) !== '') ? 'Gardu' : 'Jaringan';
}

function woMasterHartek(array $tiket): array
{
    return aksiGetJenisPekerjaanHartek([], $tiket) + aksiGetMaterialHartek([], $tiket);
}

/** Master pekerjaan ROW: jenis ROW aktif (+ batas diameter) dan section aktif milik penyulang WO tim. */
function woMasterRow(PDO $pdo, array $rowsWo): array
{
    $jenis = [];
    foreach (hartekMasterSemua($pdo, 'db_Jenis_Pekerjaan') as $j) {
        if (strtoupper(trim(woTeks($j['modul'] ?? null))) !== 'ROW' || woTeks($j['jenis_id'] ?? null) === '' || !hartekAktif($j['aktif'] ?? null)) continue;
        $jenis[] = ['jenisId' => (string)$j['jenis_id'], 'nama' => woTeks($j['nama'] ?? null), 'satuan' => woTeks($j['satuan'] ?? null),
            'diameterMin' => woBatas($j['diameter_min'] ?? null), 'diameterMax' => woBatas($j['diameter_max'] ?? null)];
    }
    $peny = [];
    foreach ($rowsWo as $t) $peny[strtolower(woTeks($t['penyulang'] ?? null))] = true;
    $section = [];
    foreach (hartekMasterSemua($pdo, 'db_Jaringan') as $r) {
        if (woTeks($r['section_id'] ?? null) === '' || !hartekAktif($r['aktif'] ?? null) || !isset($peny[strtolower(trim(woTeks($r['penyulang'] ?? null)))])) continue;
        $section[] = ['sectionId' => (string)$r['section_id'], 'penyulang' => trim(woTeks($r['penyulang'])), 'section' => trim(woTeks($r['section'] ?? null)), 'urutan' => (int)hartekUrutNum($r['urutan'] ?? null)];
    }
    usort($section, fn ($a, $b) => hartekBanding($a['penyulang'], $b['penyulang']) ?: ($a['urutan'] <=> $b['urutan']));
    return ['jenis' => $jenis, 'section' => $section];
}

function woBatas($v)
{
    return $v === '' || $v === null ? null : (float)$v + 0;
}

/** Master pekerjaan Yandal: jenis YANDAL aktif selain Pengecekan Switching / Gardu (punya form sendiri di modul Yandal). */
function woMasterYandal(PDO $pdo): array
{
    $jenis = [];
    foreach (hartekMasterSemua($pdo, 'db_Jenis_Pekerjaan') as $r) {
        if (woTeks($r['jenis_id'] ?? null) === '' || strtoupper(trim(woTeks($r['modul'] ?? null))) !== 'YANDAL' || !hartekAktif($r['aktif'] ?? null) || woYandalKhusus($r['nama'] ?? null)) continue;
        $jenis[] = ['jenisId' => (string)$r['jenis_id'], 'nama' => woTeks($r['nama'] ?? null)];
    }
    return ['jenis' => $jenis];
}

function woYandalKhusus($nama): bool
{
    return in_array(woKunciNama($nama), ['pengecekan switching', 'pengecekan gardu'], true);
}

function aksiGetWoTim(array $data, array $tiket): array
{
    $p = woWajibPetugas($tiket);
    hartekValidasi($data, []);
    $pdo = db();
    $batas = (new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta')))->modify('-' . WO_SELESAI_HARI . ' days')->format('Y-m-d');
    $tls = $pdo->query('SELECT * FROM ins_tindak_lanjut ORDER BY urut')->fetchAll();
    $gandaSemua = $pdo->query('SELECT * FROM ins_wo_ganda ORDER BY urut')->fetchAll();
    $klaim = [];
    foreach ($gandaSemua as $g) {
        if ((string)$g['tim_id'] !== $p['timId']) continue;
        if (woGandaAktif($g) || substr(woTeks($g['waktu_putusan'] ?? null), 0, 10) >= $batas) $klaim[(string)$g['temuan_id']] = $g;
    }
    $rows = array_values(array_filter($pdo->query('SELECT * FROM ins_temuan ORDER BY urut')->fetchAll(), function ($t) use ($p, $klaim, $batas) {
        if ((string)($t['tim_tindak_lanjut_id'] ?? '') !== $p['timId']) return isset($klaim[(string)$t['temuan_id']]);
        $s = woTeks($t['status_wo'] ?? null);
        if ($s === WO_STATUS['kirim'] || $s === WO_STATUS['kerja']) return true;
        return $s === WO_STATUS['selesai'] && substr(woTeks($t['waktu_selesai'] ?? null), 0, 10) >= $batas;
    }));
    $urutan = ['DIKERJAKAN' => 0, 'TERKIRIM' => 1, 'SELESAI' => 2];
    usort($rows, fn ($a, $b) => (($urutan[woTeks($a['status_wo'])] ?? 0) <=> ($urutan[woTeks($b['status_wo'])] ?? 0)) ?: strcmp(woTeks($b['waktu_diteruskan'] ?? null), woTeks($a['waktu_diteruskan'] ?? null)));
    $gPer = [];
    foreach ($gandaSemua as $g) $gPer[(string)$g['temuan_id']][] = $g;
    $wo = [];
    foreach ($rows as $t) {
        $id = (string)$t['temuan_id'];
        $o = woKeHp($pdo, $t, $tls, $p['timId']);
        $g = $klaim[$id] ?? null;
        $lain = (bool)array_filter($gPer[$id] ?? [], fn ($x) => woGandaAktif($x) && (string)$x['tim_id'] !== $p['timId']);
        $o['wo']['ganda'] = $g || $lain ? ['status' => $g ? woTeks($g['status']) : '', 'pemilik' => (string)($t['tim_tindak_lanjut_id'] ?? '') === $p['timId'],
            'menunggu' => ($g ? woGandaAktif($g) : false) || $lain, 'waktuPutusan' => $g ? woTeks($g['waktu_putusan'] ?? null) : '', 'catatan' => $g ? woTeks($g['catatan'] ?? null) : ''] : null;
        $wo[] = $o;
    }
    $ada = null;   // laporan utama ROW / Yandal ada di Sheet: tidak diketahui PHP (Apps Script memeriksanya lewat jembatan)
    if ($p['jenisTim'] === 'HARTEK') {
        $q = $pdo->prepare('SELECT header_id, kode_header, tanggal, status FROM ins_hartek_header WHERE tim_id = ?');
        $q->execute([$p['timId']]);
        $ada = false;
        foreach ($q->fetchAll() as $h) if (teks($h['status']) === 'AKTIF' && hartekTanggal($pdo, $h) === hartekHariIni()) $ada = true;
    }
    $master = $p['jenisTim'] === 'HARTEK' ? woMasterHartek($tiket) : ($p['jenisTim'] === 'ROW' ? woMasterRow($pdo, $rows) : woMasterYandal($pdo));
    return ['jenisTim' => $p['jenisTim'], 'slotWajib' => WO_SLOT_WAJIB[$p['jenisTim']], 'master' => $master, 'wo' => $wo, 'laporanUtamaAda' => $ada];
}

/** Foto temuan (TEMUAN / TIANG) atau pekerjaan (SEBELUM / PEKERJAAN / SESUDAH + tlId) WO yang boleh diakses petugas. */
function aksiGetFotoWoTim(array $data, array $tiket): array
{
    $p = woWajibPetugas($tiket);
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'tlId' => ['t' => 'uuid'],
        'slot' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => array_merge(array_keys(INSPEKSI_FOTO['TEMUAN']['slot']), array_keys(WO_SLOT))], 'ukuran' => ['t' => 'pilihan', 'pilihan' => ['KECIL', 'PENUH']]]);
    $pdo = db();
    $a = woAkses($pdo, $d['temuanId'], $p);
    if (isset(INSPEKSI_FOTO['TEMUAN']['slot'][$d['slot']])) return insFotoTemuan(['temuanId' => $d['temuanId'], 'slot' => $d['slot']] + (isset($d['ukuran']) ? ['ukuran' => $d['ukuran']] : []), fn () => true);
    if (!isset($d['tlId'])) throw hartekGalat('FIELD_WAJIB', 'tlId');
    $r = hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId']);
    if ($r === null || (string)$r['temuan_id'] !== (string)$a['t']['temuan_id']) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
    if ((string)$r['tim_id'] !== $p['timId']) throw hartekGalat('BUKAN_MILIK_TIM', 'pekerjaan');
    return woFotoPekerjaan($pdo, $d, $r);
}

/* ===== mulai / klaim ===== */

function aksiMulaiWo(array $data, array $tiket): array
{
    $p = woWajibPetugas($tiket);
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0], 'paksa' => ['t' => 'bool']]);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        try {
            $a = woAkses($pdo, $d['temuanId'], $p);
        } catch (TiangGalat $e) {
            if ($e->kode !== 'WO_DIPINDAH' || empty($d['paksa'])) throw $e;
            return woKlaim($pdo, woTemuan($pdo, $d['temuanId']), $p);
        }
        if ($a['klaim'] !== null) return ['temuanId' => $d['temuanId'], 'revision' => hartekRev($a['t']['revision']), 'duplikat' => true, 'ganda' => true, 'temuan' => woKeHp($pdo, $a['t'], [], $p['timId'])];
        $t = $a['t'];
        $s = woTeks($t['status_wo'] ?? null);
        if ($s === WO_STATUS['kerja']) return ['temuanId' => $d['temuanId'], 'revision' => hartekRev($t['revision']), 'duplikat' => true, 'temuan' => woKeHp($pdo, $t, [])];
        if ($s === WO_STATUS['selesai']) throw hartekGalat('WO_SUDAH_SELESAI', woTeks($t['kode_temuan']));
        if ((int)$t['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['temuanId']);
        $sekarang = sekarangIsoTiang();
        $u = ['status_wo' => WO_STATUS['kerja'], 'dimulai_oleh' => $p['nama'], 'waktu_mulai' => $sekarang, 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']];
        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $u, (int)$d['revision']);
        hartekAudit($pdo, $p, 'WO_MULAI', woTeks($t['kode_temuan']), $p['timNama']);
        return ['temuanId' => $d['temuanId'], 'revision' => $rev, 'temuan' => woKeHp($pdo, array_merge($t, $u, ['revision' => $rev]), [])];
    });
}

/** Tim lama tetap mengunggah WO yang sudah dipindah = baris KLAIM di WO ganda (Selesai tim mana pun ditahan sampai admin memutuskan). */
function woKlaim(PDO $pdo, array $t, array $p): array
{
    if (woTeks($t['status_wo'] ?? null) === WO_STATUS['selesai']) throw hartekGalat('WO_SUDAH_SELESAI', woTeks($t['kode_temuan']));
    foreach (woGandaTemuan($pdo, (string)$t['temuan_id']) as $g) {
        if (((string)$g['tim_id'] === $p['timId'] && woTeks($g['status']) === 'DITOLAK') || woTeks($g['status']) === 'DIPILIH') throw hartekGalat('WO_GANDA_SUDAH_DIPUTUSKAN', woTeks($t['kode_temuan']));
    }
    $sekarang = sekarangIsoTiang();
    hartekSimpan($pdo, 'ins_wo_ganda', hartekAuditKolom([
        'kode_temuan' => woTeks($t['kode_temuan']), 'tim' => $p['timNama'], 'jenis_tim' => $p['jenisTim'], 'status' => 'KLAIM', 'waktu_klaim' => $sekarang, 'diklaim_oleh' => $p['nama'],
        'ganda_id' => uuidV4(), 'temuan_id' => (string)$t['temuan_id'], 'tim_id' => $p['timId'],
    ], $p, $sekarang));
    hartekAudit($pdo, $p, 'WO_KLAIM_GANDA', woTeks($t['kode_temuan']), $p['timNama'] . ' (WO milik ' . (woTeks($t['tim_tindak_lanjut'] ?? null) ?: '-') . ')');
    return ['temuanId' => (string)$t['temuan_id'], 'revision' => hartekRev($t['revision']), 'ganda' => true, 'temuan' => woKeHp($pdo, $t, [], $p['timId'])];
}

/* ===== pekerjaan WO (DRAFT) ===== */

/** Skema isian pekerjaan WO menurut jenis tim (ROW: diameter; HARTEK: jenis + jumlah atau rincian; YANDAL: nama pekerjaan). */
function woSkemaPekerjaan(string $jenisTim): array
{
    $s = ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'catatan' => ['t' => 'teks', 'maks' => 300, 'multiBaris' => true], 'koordinat' => ['t' => 'koordinat', 'wajib' => true]];
    if ($jenisTim === 'ROW') return $s + ['diameter' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0, 'max' => 1000], 'sectionId' => ['t' => 'teks', 'maks' => 60], 'nomorTiang' => ['t' => 'teks', 'maks' => 40]];
    if ($jenisTim === 'HARTEK') return $s + ['jenisId' => ['t' => 'teks', 'maks' => 60], 'jumlah' => ['t' => 'angka', 'min' => 0, 'max' => 999999], 'rincian' => ['t' => 'teks', 'maks' => 8000]];
    return $s + ['namaPekerjaan' => ['t' => 'teks', 'wajib' => true, 'maks' => 100], 'pekerjaanLainnya' => ['t' => 'teks', 'maks' => 100]];
}

/**
 * Rincian Hartek dari HP (JSON): {pekerjaan: [{id, jenisId, jumlah, material: [{id, materialId, jumlah, kepemilikan}]}], material: [...]} (material lepas = milik pekerjaan pertama).
 * Nama / satuan dari master; id pekerjaan pertama = id baris WO (tl_id); kepemilikan wajib salah satu master aktif.
 */
function woBacaRincian(PDO $pdo, string $teks, string $jenisPg, string $timId): array
{
    $o = json_decode($teks, true);
    if (!is_array($o) || array_is_list($o)) throw hartekGalat('FORMAT_SALAH', 'rincian');
    $pk = is_array($o['pekerjaan'] ?? null) ? $o['pekerjaan'] : [];
    $lepas = is_array($o['material'] ?? null) ? $o['material'] : [];
    if (!$pk) throw hartekGalat('FIELD_WAJIB', 'pekerjaan');
    $jumlahMt = count($lepas);
    foreach ($pk as $x) if (is_array($x) && is_array($x['material'] ?? null)) $jumlahMt += count($x['material']);
    if (count($pk) > WO_RINCIAN_MAKS['pekerjaan'] || $jumlahMt > WO_RINCIAN_MAKS['material']) throw hartekGalat('TERLALU_BANYAK', 'rincian');
    $pakai = [];
    $unik = function (string $v) use (&$pakai): string {
        if (isset($pakai[$v])) throw hartekGalat('ID_DIPAKAI', $v);
        $pakai[$v] = true;
        return $v;
    };
    $master = $jumlahMt ? array_values(array_filter(hartekMaterialUntukTim($pdo, $timId), fn ($r) => woTeks($r['nama_material'] ?? null) !== '')) : [];
    $milik = $jumlahMt ? hartekDaftarNama($pdo, 'db_Kepemilikan_Material', ['kepemilikan', 'nama_kepemilikan', 'nama'], 'kepemilikan_id', 'kepemilikanId', 'nama') : [];
    $bacaMt = function ($x) use ($pdo, $master, $milik, $unik): array {
        $v = hartekValidasi(is_array($x) ? $x : [], ['id' => ['t' => 'uuid', 'wajib' => true], 'materialId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60],
            'jumlah' => ['t' => 'angka', 'wajib' => true, 'min' => 0, 'max' => 999999], 'kepemilikan' => ['t' => 'teks', 'wajib' => true, 'maks' => 60]]);
        $m = null;
        foreach ($master as $r) if ((string)$r['material_id'] === $v['materialId']) { $m = $r; break; }
        if ($m === null) throw hartekGalat('MATERIAL_TIDAK_VALID', $v['materialId']);
        $km = null;
        foreach ($milik as $z) if (strtolower($z['nama']) === strtolower($v['kepemilikan']) || $z['kepemilikanId'] === $v['kepemilikan']) { $km = $z; break; }
        if ($km === null) throw hartekGalat('KEPEMILIKAN_TIDAK_VALID', $v['kepemilikan']);
        return ['id' => $unik($v['id']), 'materialId' => (string)$m['material_id'], 'nama' => woTeks($m['nama_material']), 'jumlah' => $v['jumlah'], 'satuan' => woTeks($m['satuan'] ?? null), 'kepemilikan' => $km['nama']];
    };
    $hasilPk = [];
    foreach (array_values($pk) as $i => $x) {
        if (!is_array($x) || array_is_list($x)) throw hartekGalat('FORMAT_SALAH', 'pekerjaan');
        $isi = $x;
        unset($isi['material']);
        $v = hartekValidasi($isi, ['id' => ['t' => 'uuid', 'wajib' => $i > 0], 'jenisId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60], 'jumlah' => ['t' => 'angka', 'wajib' => true, 'min' => 0, 'max' => 999999]]);
        $j = hartekJenisPekerjaan($pdo, $v['jenisId'], '', $jenisPg);
        $hasilPk[] = ['id' => $i > 0 ? $unik($v['id']) : '', 'jenisId' => $j['jenisId'], 'nama' => $j['nama'], 'jumlah' => $v['jumlah'], 'satuan' => $j['satuan'],
            'material' => array_map($bacaMt, is_array($x['material'] ?? null) ? $x['material'] : [])];
    }
    foreach ($lepas as $m) $hasilPk[0]['material'][] = $bacaMt($m);
    $datar = [];
    foreach ($hasilPk as $p) $datar = array_merge($datar, $p['material']);
    return ['pekerjaan' => $hasilPk, 'material' => $datar];
}

/** Kolom isian pekerjaan dari [$d] untuk temuan [$t] (Hartek: rincian pekerjaan + material atau satu jenis + jumlah). */
function woIsiPekerjaan(PDO $pdo, array $d, array $t, array $p): array
{
    $isi = ['pekerjaan' => '', 'pekerjaan_lainnya' => '', 'jumlah' => 1, 'satuan' => '', 'diameter' => null, 'nomor_tiang' => '', 'jenis_id' => '', 'section' => woTeks($t['section'] ?? null),
        'section_id' => woTeks($t['section_id'] ?? null), 'rincian' => ''];
    if ($p['jenisTim'] === 'ROW') return woIsiRow($pdo, $d, $t, $isi);
    if ($p['jenisTim'] === 'YANDAL') return woIsiYandal($pdo, $d, $isi);
    $rc = isset($d['rincian']) ? woBacaRincian($pdo, $d['rincian'], woJenisPg($t), $p['timId']) : null;
    $jh = $rc ? $rc['pekerjaan'][0] : hartekJenisPekerjaan($pdo, $d['jenisId'] ?? null, '', woJenisPg($t));
    return array_merge($isi, ['pekerjaan' => $jh['nama'], 'satuan' => $jh['satuan'], 'jumlah' => $rc ? $jh['jumlah'] : $d['jumlah'], 'jenis_id' => $jh['jenisId'],
        'rincian' => $rc ? json_encode(['pekerjaan' => $rc['pekerjaan']], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '']);
}

/** Jenis ROW dari diameter (batas min / maks master; tumpang tindih = JENIS_AMBIGU, di luar semua = DIAMETER_DI_LUAR_KATEGORI). */
function woKlasifikasiJenis(PDO $pdo, $diameter): array
{
    $cocok = [];
    foreach (hartekMasterSemua($pdo, 'db_Jenis_Pekerjaan') as $j) {
        if (strtoupper(trim(woTeks($j['modul'] ?? null))) !== 'ROW' || woTeks($j['jenis_id'] ?? null) === '' || !hartekAktif($j['aktif'] ?? null)) continue;
        $min = woBatas($j['diameter_min'] ?? null);
        $max = woBatas($j['diameter_max'] ?? null);
        if ($min === null && $max === null) continue;
        if (($min === null || $diameter >= $min) && ($max === null || $diameter <= $max)) $cocok[] = $j;
    }
    if (count($cocok) > 1) throw hartekGalat('JENIS_AMBIGU', (string)$diameter);
    if (!$cocok) throw hartekGalat('DIAMETER_DI_LUAR_KATEGORI', (string)$diameter);
    return $cocok[0];
}

/** ROW: diameter -> jenis; section dari pilihan petugas atau temuan (harus aktif dan satu penyulang); section + nomor tiang temuan terkunci. */
function woIsiRow(PDO $pdo, array $d, array $t, array $isi): array
{
    $jenis = woKlasifikasiJenis($pdo, $d['diameter']);
    $secId = $d['sectionId'] ?? woTeks($t['section_id'] ?? null);
    if ($secId === '') throw hartekGalat('FIELD_WAJIB', 'sectionId');
    $jar = [];
    foreach (hartekMasterSemua($pdo, 'db_Jaringan') as $r) if (woTeks($r['section_id'] ?? null) !== '') $jar[(string)$r['section_id']] = $r;
    $sec = $jar[$secId] ?? null;
    if ($sec === null || !hartekAktif($sec['aktif'] ?? null) || strtolower(trim(woTeks($sec['penyulang']))) !== strtolower(woTeks($t['penyulang'] ?? null))) throw hartekGalat('SECTION_TIDAK_COCOK', $secId);
    $secTemuan = woTeks($t['section_id'] ?? null);
    if ($secTemuan !== '' && isset($jar[$secTemuan]) && hartekAktif($jar[$secTemuan]['aktif'] ?? null) && $secId !== $secTemuan) throw hartekGalat('SECTION_TERKUNCI', $secId);
    $tiangTemuan = strtoupper(woTeks($t['nomor_tiang'] ?? null));
    $tiang = strtoupper($d['nomorTiang'] ?? '');
    if ($tiangTemuan !== '' && $tiang !== '' && $tiang !== $tiangTemuan) throw hartekGalat('TIANG_TERKUNCI', $d['nomorTiang']);
    return array_merge($isi, ['pekerjaan' => woTeks($jenis['nama']), 'satuan' => woTeks($jenis['satuan'] ?? null), 'diameter' => $d['diameter'], 'jenis_id' => (string)$jenis['jenis_id'],
        'nomor_tiang' => $tiangTemuan !== '' ? $tiangTemuan : $tiang, 'section' => trim(woTeks($sec['section'] ?? null)), 'section_id' => $secId]);
}

/** Yandal: jenis P0 aktif dari master YANDAL (Lain - Lain wajib keterangan; Pengecekan Switching / Gardu punya form sendiri). */
function woIsiYandal(PDO $pdo, array $d, array $isi): array
{
    $semua = array_values(array_filter(hartekMasterSemua($pdo, 'db_Jenis_Pekerjaan'), fn ($r) => woTeks($r['jenis_id'] ?? null) !== '' && strtoupper(trim(woTeks($r['modul'] ?? null))) === 'YANDAL'));
    $nama = $d['namaPekerjaan'];
    if (woKunciNama($nama) === 'lain - lain') {
        if (woTeks($d['pekerjaanLainnya'] ?? null) === '') throw hartekGalat('FIELD_WAJIB', 'pekerjaanLainnya');
        $j = null;
        foreach ($semua as $r) if (woKunciNama($r['nama'] ?? null) === 'lain - lain') { $j = $r; break; }
        return array_merge($isi, ['pekerjaan' => 'Lain - Lain', 'pekerjaan_lainnya' => $d['pekerjaanLainnya'], 'jenis_id' => $j ? (string)$j['jenis_id'] : '']);
    }
    $j = null;
    foreach ($semua as $r) if (hartekAktif($r['aktif'] ?? null) && woKunciNama($r['nama'] ?? null) === woKunciNama($nama)) { $j = $r; break; }
    if ($j === null) throw hartekGalat('PEKERJAAN_TIDAK_DIKENAL', $nama);
    if (woYandalKhusus($j['nama'])) throw hartekGalat('PEKERJAAN_TIDAK_DIDUKUNG', woTeks($j['nama']));
    return array_merge($isi, ['pekerjaan' => trim(woTeks($j['nama'])), 'jenis_id' => (string)$j['jenis_id']]);
}

function woCekIsianHartek(array $d): void
{
    if (!isset($d['rincian']) && (!isset($d['jenisId']) || !isset($d['jumlah']))) throw hartekGalat('FIELD_WAJIB', isset($d['jenisId']) ? 'jumlah' : 'jenisId');
}

function aksiSimpanPekerjaanWo(array $data, array $tiket): array
{
    $p = woWajibPetugas($tiket);
    $d = hartekValidasi($data, woSkemaPekerjaan($p['jenisTim']) + ['idBaris' => ['t' => 'uuid']]);
    if ($p['jenisTim'] === 'HARTEK') woCekIsianHartek($d);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $ada = isset($d['idBaris']) ? hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', $d['idBaris']) : null;
        if ($ada !== null) {
            if ((string)$ada['tim_id'] !== $p['timId'] || (string)$ada['temuan_id'] !== $d['temuanId']) throw hartekGalat('ID_DIPAKAI', $d['idBaris']);
            return ['tlId' => (string)$ada['tl_id'], 'kodeTl' => woTeks($ada['kode_tl']), 'duplikat' => true, 'pekerjaan' => woTlKeHp($pdo, $ada)];
        }
        $a = woAkses($pdo, $d['temuanId'], $p);
        woBolehKerja($a);
        $t = $a['t'];
        $isi = woIsiPekerjaan($pdo, $d, $t, $p);
        $awalan = woTeks($t['kode_temuan']) . '-TL.';
        $kode = $awalan . hartekUrutKode($pdo, 'ins_tindak_lanjut', 'kode_tl', $awalan);
        $id = $d['idBaris'] ?? uuidV4();
        $baris = hartekAuditKolom($isi + [
            'kode_temuan' => woTeks($t['kode_temuan']), 'kode_tl' => $kode, 'tanggal' => hartekHariIni(), 'tim' => $p['timNama'], 'jenis_tim' => $p['jenisTim'], 'objek_inspeksi' => woTeks($t['objek_inspeksi'] ?? null),
            'penyulang' => woTeks($t['penyulang'] ?? null), 'no_gardu' => woTeks($t['no_gardu'] ?? null), 'koordinat' => hartekTeksKoordinat($d['koordinat']), 'lat' => $d['koordinat']['lat'], 'lng' => $d['koordinat']['lng'],
            'catatan' => $d['catatan'] ?? '', 'foto_meta' => '{}', 'status' => 'DRAFT', 'tl_id' => $id, 'temuan_id' => (string)$t['temuan_id'], 'tim_id' => $p['timId'],
        ], $p, sekarangIsoTiang());
        hartekSimpan($pdo, 'ins_tindak_lanjut', $baris);
        hartekAudit($pdo, $p, 'WO_PEKERJAAN_SIMPAN', $kode, $isi['pekerjaan']);
        return ['tlId' => $id, 'kodeTl' => $kode, 'revision' => 1, 'pekerjaan' => woTlKeHp($pdo, hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', $id))];
    });
}

/** Ubah pekerjaan WO yang masih DRAFT sesudah foto SEBELUM dan SEBELUM foto SESUDAH diambil. Revision wajib; foto tetap. */
function aksiUbahPekerjaanWo(array $data, array $tiket): array
{
    $p = woWajibPetugas($tiket);
    $d = hartekValidasi($data, woSkemaPekerjaan($p['jenisTim']) + ['tlId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0]]);
    if ($p['jenisTim'] === 'HARTEK') woCekIsianHartek($d);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $r = hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId']);
        if ($r === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
        if ((string)$r['tim_id'] !== $p['timId'] || (string)$r['temuan_id'] !== $d['temuanId']) throw hartekGalat('BUKAN_MILIK_TIM', 'pekerjaan');
        if (woTeks($r['status'] ?? null) !== 'DRAFT') throw hartekGalat('WO_SUDAH_SELESAI', woTeks($r['kode_tl']));
        if (!woAdaFoto($pdo, $r, 'SEBELUM')) throw hartekGalat('FOTO_SEBELUM_BELUM_ADA', woTeks($r['kode_tl']));
        if (woAdaFoto($pdo, $r, 'SESUDAH')) throw hartekGalat('FOTO_SESUDAH_SUDAH_ADA', woTeks($r['kode_tl']));
        $a = woAkses($pdo, $d['temuanId'], $p);
        woBolehKerja($a);
        $isi = woIsiPekerjaan($pdo, $d, $a['t'], $p) + ['koordinat' => hartekTeksKoordinat($d['koordinat']), 'lat' => $d['koordinat']['lat'], 'lng' => $d['koordinat']['lng'],
            'catatan' => $d['catatan'] ?? '', 'timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $p['userId']];
        $rev = hartekUbah($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId'], $isi, (int)$d['revision']);
        hartekAudit($pdo, $p, 'WO_PEKERJAAN_UBAH', woTeks($r['kode_tl']), $isi['pekerjaan']);
        return ['tlId' => $d['tlId'], 'kodeTl' => woTeks($r['kode_tl']), 'revision' => $rev, 'pekerjaan' => woTlKeHp($pdo, hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId']))];
    });
}

/** Foto slot ini sudah ada (berkas server atau link Drive lama). */
function woAdaFoto(PDO $pdo, array $r, string $slot): bool
{
    if (woTeks($r[WO_SLOT[$slot] . '_link'] ?? null) !== '') return true;
    $q = $pdo->prepare('SELECT COUNT(*) FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?');
    $q->execute(['TL', (string)$r['tl_id'], $slot]);
    return (int)$q->fetchColumn() > 0;
}

/** Foto pekerjaan WO satu per satu (SEBELUM / PEKERJAAN / SESUDAH): alur WO bertahap, jadi tidak ikut paket simpan. Slot sama + isi sama = DUPLIKAT. */
function aksiUploadFotoWo(array $data, array $tiket): array
{
    $p = woWajibPetugas($tiket);
    $d = hartekValidasi(array_diff_key($data, ['sha256' => 1, 'ukuranByte' => 1, 'data' => 1]), ['tlId' => ['t' => 'uuid', 'wajib' => true],
        'slot' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => array_keys(WO_SLOT)], 'sumber' => ['t' => 'pilihan', 'pilihan' => ['KAMERA', 'GALERI']],
        'waktu' => ['t' => 'teks', 'maks' => 40, 'pola' => '/^\d{4}-\d{2}-\d{2}T/'], 'lat' => ['t' => 'angka', 'min' => -90, 'max' => 90], 'lng' => ['t' => 'angka', 'min' => -180, 'max' => 180],
        'akurasiM' => ['t' => 'angka', 'min' => 0, 'max' => 100000]]);
    if (isset($d['lat']) !== isset($d['lng'])) throw hartekGalat('FIELD_WAJIB', isset($d['lat']) ? 'lng' : 'lat');
    if ($p['jenisTim'] === 'YANDAL' && ($d['sumber'] ?? '') === 'GALERI') throw hartekGalat('FOTO_HARUS_KAMERA', $d['slot']);   // Yandal di lapangan: kamera SiSi saja
    $foto = hartekBacaFoto([$d['slot'] => array_intersect_key($data, ['sha256' => 1, 'ukuranByte' => 1, 'data' => 1])], 'TL')[$d['slot']];
    $pdo = db();
    return hartekDenganFoto($pdo, function (array &$dibuat) use ($pdo, $d, $p, $foto): array {
        $r = hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId']);
        if ($r === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
        if ((string)$r['tim_id'] !== $p['timId']) throw hartekGalat('BUKAN_MILIK_TIM', 'pekerjaan');
        $meta = json_decode(woTeks($r['foto_meta'] ?? null) ?: '{}', true);
        $meta = is_array($meta) ? $meta : [];
        if (woAdaFoto($pdo, $r, $d['slot'])) {
            if (($meta[$d['slot']]['sha256'] ?? null) === $foto['sha256']) return ['tlId' => $d['tlId'], 'slot' => $d['slot'], 'link' => woTeks($r[WO_SLOT[$d['slot']] . '_link'] ?? null), 'status' => 'DUPLIKAT', 'revision' => hartekRev($r['revision']), 'sha256' => (string)($meta[$d['slot']]['sha256'] ?? '')];
            throw hartekGalat('FOTO_SUDAH_ADA', $d['slot']);
        }
        if (woTeks($r['status'] ?? null) !== 'DRAFT') throw hartekGalat('WO_SUDAH_SELESAI', woTeks($r['kode_tl']));
        woBolehKerja(woAkses($pdo, (string)$r['temuan_id'], $p));
        $sekarang = sekarangIsoTiang();
        $meta[$d['slot']] = ['waktu' => $d['waktu'] ?? $sekarang, 'sumber' => $d['sumber'] ?? 'KAMERA', 'sha256' => $foto['sha256'], 'ukuran' => strlen($foto['simpan']),
            'lat' => $d['lat'] ?? null, 'lng' => $d['lng'] ?? null, 'akurasi' => $d['akurasiM'] ?? null];
        hartekSimpanFoto($pdo, 'TL', $d['tlId'], 'WO_' . woTeks($r['kode_temuan']), [$d['slot'] => $foto], $dibuat);
        $rev = hartekUbah($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId'], ['foto_meta' => json_encode($meta, JSON_UNESCAPED_UNICODE), 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']], hartekRev($r['revision']));
        hartekAudit($pdo, $p, 'WO_FOTO_UPLOAD', woTeks($r['kode_tl']), $d['slot']);
        return ['tlId' => $d['tlId'], 'slot' => $d['slot'], 'link' => '', 'status' => 'OK', 'revision' => $rev, 'sha256' => $foto['sha256']];
    });
}

/* ===== Selesai ===== */

/** Ringkasan isian kolom tindak_lanjut temuan, mis. "Ganti Isolator 2 bh, Perbaikan Grounding 1". */
function woRingkasTindakLanjut(array $tls): string
{
    $urut = [];
    $jml = [];
    $sat = [];
    $tambah = function (string $n, $jumlah, string $satuan) use (&$urut, &$jml, &$sat): void {
        if (!array_key_exists($n, $jml)) { $urut[] = $n; $jml[$n] = 0; $sat[$n] = $satuan; }
        $jml[$n] += (float)$jumlah;
    };
    foreach ($tls as $x) {
        if (woTeks($x['jenis_tim'] ?? null) === 'HARTEK') {
            foreach (woRincian($x)['pekerjaan'] as $p) $tambah(woTeks($p['nama'] ?? null), $p['jumlah'] ?? 0, woTeks($p['satuan'] ?? null));
            continue;
        }
        $tambah(woTeks($x['pekerjaan'] ?? null) . (woTeks($x['pekerjaan_lainnya'] ?? null) !== '' ? ' (' . woTeks($x['pekerjaan_lainnya']) . ')' : ''), $x['jumlah'] ?? 0, woTeks($x['satuan'] ?? null));
    }
    return implode(', ', array_map(fn ($n) => $n . ' ' . rtrim(rtrim(number_format($jml[$n], 4, '.', ''), '0'), '.') . ($sat[$n] !== '' ? ' ' . $sat[$n] : ''), $urut));
}

/** Pekerjaan Hartek dari pekerjaan WO (tl): PG hari ini dipakai / dibuat, pekerjaan + material dicatat dengan id dari rincian (id pekerjaan pertama = tl_id). */
function woCatatRealisasiHartek(PDO $pdo, array $p, array $t, array $tls, array $d): array
{
    $hdr = null;
    $q = $pdo->prepare('SELECT * FROM ins_hartek_header WHERE tim_id = ?');
    $q->execute([$p['timId']]);
    foreach ($q->fetchAll() as $h) if (teks($h['status']) === 'AKTIF' && hartekTanggal($pdo, $h) === hartekHariIni()) { $hdr = $h; break; }
    if ($hdr === null) throw hartekGalat('WO_BUTUH_LAPORAN_UTAMA', 'HARTEK');
    $jenisPg = woJenisPg($t);
    $tag = hartekTagObjek($jenisPg);
    $sekarang = sekarangIsoTiang();
    $pgs = hartekPerHeader($pdo, 'ins_hartek_penyulanggardu', (string)$hdr['header_id']);
    $pg = null;
    if ($jenisPg === 'Gardu') {
        $gid = woTeks($t['gardu_id'] ?? null);
        $ng = strtoupper(woTeks($t['no_gardu'] ?? null));
        $g = null;
        foreach (hartekMasterSemua($pdo, 'db_Gardu') as $r) if ($gid !== '' ? (string)($r['gardu_id'] ?? '') === $gid : strtoupper(woTeks($r['No Gardu'] ?? null)) === $ng) { $g = $r; break; }
        if ($g === null) throw hartekGalat('GARDU_TIDAK_ADA', $ng ?: $gid);
        foreach ($pgs as $x) if ((string)$x['gardu_id'] === (string)($g['gardu_id'] ?? '') && woTeks($x['jenis_pekerjaan']) === 'Gardu') { $pg = $x; break; }
        if ($pg === null) {
            $aw = $hdr['kode_header'] . '-' . $tag . '.';
            $baris = hartekAuditKolom(['pg_id' => uuidV4(), 'kode_pg' => $aw . hartekUrutKode($pdo, 'ins_hartek_penyulanggardu', 'kode_pg', $aw), 'header_id' => $hdr['header_id'], 'kode_header' => $hdr['kode_header'],
                'tim_id' => $p['timId'], 'tanggal' => hartekTanggal($pdo, $hdr), 'hari' => $hdr['hari'], 'ulp' => $hdr['ulp'], 'jenis_pekerjaan' => 'Gardu', 'penyulang' => woTeks($g['Penyulang'] ?? null),
                'section' => woTeks($g['Section'] ?? null), 'gardu_id' => (string)($g['gardu_id'] ?? ''), 'no_gardu' => strtoupper(woTeks($g['No Gardu'] ?? null)), 'daerah' => woTeks($g['Alamat'] ?? null),
                'jumlah_gawang' => null, 'koordinat' => hartekKoordinatGardu($g)], $p, $sekarang);
            hartekSimpan($pdo, 'ins_hartek_penyulanggardu', $baris);
            $pg = $baris;
        }
    } else {
        $mp = null;
        foreach (hartekJaringanAktif($pdo) as $r) if (strtolower(woTeks($r['penyulang'])) === strtolower(woTeks($t['penyulang'] ?? null)) && woTeks($r['section']) === woTeks($t['section'] ?? null)) { $mp = $r; break; }
        if ($mp === null) throw hartekGalat('SECTION_TIDAK_VALID', woTeks($t['penyulang'] ?? null) . ' / ' . woTeks($t['section'] ?? null));
        $pen = woTeks($mp['penyulang']);
        $sec = woTeks($mp['section']);
        foreach ($pgs as $x) if (woTeks($x['jenis_pekerjaan']) === 'Jaringan' && woTeks($x['penyulang']) === $pen && woTeks($x['section']) === $sec) { $pg = $x; break; }
        if ($pg === null) {
            if (!isset($d['daerah']) || $d['daerah'] === '') throw hartekGalat('FIELD_WAJIB', 'daerah');
            if (!isset($d['jumlahGawang'])) throw hartekGalat('FIELD_WAJIB', 'jumlahGawang');
            $aw = $hdr['kode_header'] . '-' . $tag . '.';
            $baris = hartekAuditKolom(['pg_id' => uuidV4(), 'kode_pg' => $aw . hartekUrutKode($pdo, 'ins_hartek_penyulanggardu', 'kode_pg', $aw), 'header_id' => $hdr['header_id'], 'kode_header' => $hdr['kode_header'],
                'tim_id' => $p['timId'], 'tanggal' => hartekTanggal($pdo, $hdr), 'hari' => $hdr['hari'], 'ulp' => $hdr['ulp'], 'jenis_pekerjaan' => 'Jaringan', 'penyulang' => $pen, 'section' => $sec,
                'gardu_id' => '', 'no_gardu' => '', 'daerah' => $d['daerah'], 'jumlah_gawang' => $d['jumlahGawang'], 'koordinat' => woTeks($t['koordinat'] ?? null)], $p, $sekarang);
            hartekSimpan($pdo, 'ins_hartek_penyulanggardu', $baris);
            $pg = $baris;
        }
    }
    $hasil = [];
    foreach ($tls as $tl) {
        $kodeTl = [];
        foreach (woRincian($tl)['pekerjaan'] as $pk) {
            $ada = hartekCari($pdo, 'ins_hartek_pekerjaan', 'pekerjaan_id', (string)$pk['id']);
            if ($ada !== null) { $kodeTl[] = (string)$ada['kode_pekerjaan']; woTulisMaterial($pdo, $p, $ada, $pk['material'] ?? [], $sekarang); continue; }
            $jenis = hartekJenisPekerjaan($pdo, woTeks($pk['jenisId'] ?? null), woTeks($pk['nama'] ?? null), $jenisPg);
            $aw = $pg['kode_pg'] . '-PKJ.';
            $kode = $aw . hartekUrutKode($pdo, 'ins_hartek_pekerjaan', 'kode_pekerjaan', $aw);
            $baris = hartekAuditKolom(['pekerjaan_id' => (string)$pk['id'], 'kode_pekerjaan' => $kode, 'pg_id' => $pg['pg_id'], 'kode_pg' => $pg['kode_pg'], 'header_id' => $pg['header_id'], 'kode_header' => $pg['kode_header'],
                'tim_id' => $p['timId'], 'tanggal' => hartekTanggal($pdo, $pg), 'hari' => $pg['hari'], 'ulp' => $pg['ulp'], 'jenis_pekerjaan' => $pg['jenis_pekerjaan'], 'penyulang' => $pg['penyulang'],
                'section' => $pg['section'], 'no_gardu' => $pg['no_gardu'], 'pekerjaan' => $jenis['nama'], 'jenis_id' => $jenis['jenisId'], 'jumlah_pekerjaan' => (float)($pk['jumlah'] ?? 0),
                'satuan_pekerjaan' => $jenis['satuan'] !== '' ? $jenis['satuan'] : woTeks($pk['satuan'] ?? null), 'kolom_gaspol' => $jenis['kolomGaspol']], $p, $sekarang);
            hartekSimpan($pdo, 'ins_hartek_pekerjaan', $baris);
            $kodeTl[] = $kode;
            woTulisMaterial($pdo, $p, $baris, $pk['material'] ?? [], $sekarang);
        }
        $hasil[] = ['tl' => $tl, 'kode' => implode(', ', $kodeTl), 'id' => (string)$tl['tl_id']];
    }
    return $hasil;
}

/** Material satu pekerjaan -> ins_hartek_material (pekerjaan itu); id sudah ada = dilewati (kirim ulang). */
function woTulisMaterial(PDO $pdo, array $p, array $induk, array $daftar, string $sekarang): void
{
    $aw = $induk['kode_pekerjaan'] . '-MAT.';
    foreach ($daftar as $m) {
        if (hartekCari($pdo, 'ins_hartek_material', 'material_id', (string)$m['id']) !== null) continue;
        hartekSimpan($pdo, 'ins_hartek_material', hartekAuditKolom(['material_id' => (string)$m['id'], 'kode_material' => $aw . hartekUrutKode($pdo, 'ins_hartek_material', 'kode_material', $aw),
            'pekerjaan_id' => $induk['pekerjaan_id'], 'kode_pekerjaan' => $induk['kode_pekerjaan'], 'pg_id' => $induk['pg_id'], 'header_id' => $induk['header_id'], 'kode_header' => $induk['kode_header'],
            'tim_id' => $p['timId'], 'tanggal' => hartekTanggal($pdo, $induk), 'material' => woTeks($m['nama'] ?? null), 'master_material_id' => woTeks($m['materialId'] ?? null),
            'jumlah' => (float)($m['jumlah'] ?? 0), 'satuan' => woTeks($m['satuan'] ?? null), 'kepemilikan' => woTeks($m['kepemilikan'] ?? null)], $p, $sekarang));
    }
}

/** Selesai ditahan: WO ganda aktif atau tim klaim; baris SIAP di WO ganda dengan isian daerah / gawang untuk kirim ulang HP. */
function woTahanSelesai(PDO $pdo, array $p, array $t, array $ganda, array $d): array
{
    $sekarang = sekarangIsoTiang();
    $g = null;
    foreach ($ganda as $x) if ((string)$x['tim_id'] === $p['timId'] && woGandaAktif($x)) { $g = $x; break; }
    $catatan = json_encode(['daerah' => $d['daerah'] ?? '', 'jumlahGawang' => $d['jumlahGawang'] ?? ''], JSON_UNESCAPED_UNICODE);
    if ($g !== null) {
        hartekUbah($pdo, 'ins_wo_ganda', 'ganda_id', (string)$g['ganda_id'], ['status' => 'SIAP', 'waktu_siap' => $sekarang, 'catatan' => $catatan, 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']]);
    } else {
        hartekSimpan($pdo, 'ins_wo_ganda', hartekAuditKolom(['kode_temuan' => woTeks($t['kode_temuan']), 'tim' => $p['timNama'], 'jenis_tim' => $p['jenisTim'], 'status' => 'SIAP', 'waktu_siap' => $sekarang,
            'catatan' => $catatan, 'ganda_id' => uuidV4(), 'temuan_id' => (string)$t['temuan_id'], 'tim_id' => $p['timId']], $p, $sekarang));
    }
    hartekAudit($pdo, $p, 'WO_SELESAI_DITAHAN', woTeks($t['kode_temuan']), $p['timNama']);
    return ['temuanId' => (string)$t['temuan_id'], 'revision' => hartekRev($t['revision']), 'menungguVerifikasi' => true, 'temuan' => woKeHp($pdo, $t, [], $p['timId'])];
}

/** Selesai WO: pekerjaan DRAFT (min. 1, foto wajib lengkap) masuk realisasi Hartek, baris jadi TERCATAT, temuan Selesai. */
function aksiSelesaiWo(array $data, array $tiket): array
{
    $p = woWajibPetugas($tiket);
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0],
        'daerah' => ['t' => 'teks', 'maks' => 200], 'jumlahGawang' => ['t' => 'angka', 'min' => 0, 'max' => 9999, 'bulat' => true]]);
    $pdo = db();
    $kirim = false;
    $hasil = denganTransaksi($pdo, function () use ($pdo, $d, $p, &$kirim): array {
        $a = woAkses($pdo, $d['temuanId'], $p);
        $t = $a['t'];
        if ($a['pemilik'] && woTeks($t['status_wo'] ?? null) === WO_STATUS['selesai']) return ['temuanId' => $d['temuanId'], 'revision' => hartekRev($t['revision']), 'duplikat' => true, 'temuan' => woKeHp($pdo, $t, [])];
        if ($a['pemilik']) woWajibDikerjakan($t);
        if ($a['pemilik'] && (int)$t['revision'] !== (int)$d['revision']) throw hartekGalat('KONFLIK_REVISION', $d['temuanId']);
        $q = $pdo->prepare('SELECT * FROM ins_tindak_lanjut WHERE temuan_id = ? AND tim_id = ? ORDER BY urut');
        $q->execute([(string)$t['temuan_id'], $p['timId']]);
        $milik = array_values(array_filter($q->fetchAll(), fn ($x) => woTeks($x['status'] ?? null) !== 'BATAL'));
        $draft = array_values(array_filter($milik, fn ($x) => woTeks($x['status'] ?? null) === 'DRAFT'));
        if (!$milik) throw hartekGalat('WO_TANPA_PEKERJAAN', woTeks($t['kode_temuan']));
        foreach ($draft as $x) foreach (WO_SLOT_WAJIB[$p['jenisTim']] as $slot) {
            if (!woAdaFoto($pdo, $x, $slot)) throw hartekGalat('FOTO_BELUM_LENGKAP', woTeks($x['kode_tl']) . ' ' . $slot);
        }
        $ganda = woGandaTemuan($pdo, (string)$t['temuan_id']);
        if (!$a['pemilik'] || array_filter($ganda, 'woGandaAktif')) return woTahanSelesai($pdo, $p, $t, $ganda, $d);
        if ($p['jenisTim'] === 'HARTEK') {
            $hasil = $draft ? woCatatRealisasiHartek($pdo, $p, $t, $draft, $d) : [];
        } else {   // ROW / YANDAL: realisasi ditulis Apps Script lewat jembatan (kode diisi saat terkirim)
            $hasil = array_map(fn ($x) => ['tl' => $x, 'kode' => '', 'id' => (string)$x['tl_id']], $draft);
            foreach ($draft as $x) jembatanCatat($pdo, $t, $x, $p['jenisTim'], $p);
            $kirim = (bool)$draft;
        }
        $sekarang = sekarangIsoTiang();
        foreach ($hasil as $h) {
            hartekUbah($pdo, 'ins_tindak_lanjut', 'tl_id', $h['id'], ['status' => 'TERCATAT', 'kode_realisasi_modul' => $h['kode'], 'realisasi_modul_id' => $h['id'], 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']]);
        }
        // 10 Des 2026 (Ketua): foto tindak lanjut dari realisasi (slot SEBELUM / PEKERJAAN / SESUDAH) ikut ditulis ke temuan
        // supaya terbaca di db_temuan_inspeksi (salinan Sheet). Bila beberapa pekerjaan, dipakai foto terakhir yang terisi.
        $fotoTl = woFotoTindakLanjut($pdo, array_map(fn ($x) => (string)$x['tl_id'], $milik));
        $u = ['status' => WO_TEMUAN_STATUS['selesai'], 'status_wo' => WO_STATUS['selesai'], 'belum_diperbaiki' => '', 'tindak_lanjut' => woRingkasTindakLanjut($milik), 'jumlah_pekerjaan' => count($milik),
            'diselesaikan_oleh' => $p['nama'], 'waktu_selesai' => $sekarang, 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']] + $fotoTl;
        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $u, (int)$d['revision']);
        hartekAudit($pdo, $p, 'WO_SELESAI', woTeks($t['kode_temuan']), $p['jenisTim'] . ' ' . implode(', ', array_map(fn ($h) => $h['kode'], $hasil)));
        return ['temuanId' => $d['temuanId'], 'revision' => $rev, 'tindakLanjut' => $u['tindak_lanjut'], 'realisasi' => array_map(fn ($h) => ['tlId' => $h['id'], 'kode' => $h['kode']], $hasil),
            'temuan' => woKeHp($pdo, array_merge($t, $u, ['revision' => $rev]), [])];
    });
    if ($kirim) {   // sesudah commit: Selesai tidak gagal bila Apps Script mati (baris tetap MENUNGGU, dicoba ulang tarikan 10 menit)
        try { jembatanKirimTemuan($pdo, $d['temuanId'], true); } catch (Throwable $e) { /* dicatat di baris jembatan */ }
        $hasil['jembatan'] = jembatanStatus($pdo, $d['temuanId']);
    }
    return $hasil;
}

/* ===== ADMIN: verifikasi WO ganda (menu OPS_WO_GANDA) ===== */

function woKunciNama($v): string
{
    return strtolower(trim((string)preg_replace('/\s+/', ' ', woTeks($v))));
}

/** ROW / Yandal menulis realisasi ke modul Sheet lama: dipakai bersama sisi tim sampai jembatan Task 8. */
function woGalatAppsScript(string $jenisTim): TiangGalat
{
    return new TiangGalat(501, 'ROW_YANDAL_DI_APPS_SCRIPT', [['field' => 'jenisTim', 'pesan' => 'WO tim ' . $jenisTim . ' masih lewat Apps Script.']]);
}

/**
 * WO yang diunggah lebih dari satu tim. status MENUNGGU (default) = ada klaim aktif; SELESAI = sudah diputuskan (30 hari terakhir).
 * Tiap tim: status klaim, pekerjaan + foto kirimannya.
 */
function aksiGetWoGanda(array $data, array $tiket): array
{
    woWajibAdmin($tiket);
    $d = hartekValidasi($data, ['status' => ['t' => 'pilihan', 'pilihan' => ['MENUNGGU', 'SELESAI']]]);
    $status = $d['status'] ?? 'MENUNGGU';
    $pdo = db();
    $batas = (new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta')))->modify('-30 days')->format('Y-m-d');
    $perTemuan = [];
    foreach ($pdo->query('SELECT * FROM ins_wo_ganda ORDER BY urut')->fetchAll() as $g) $perTemuan[(string)$g['temuan_id']][] = $g;
    $tls = $pdo->query('SELECT * FROM ins_tindak_lanjut ORDER BY urut')->fetchAll();
    $nama = [];
    foreach (woTimTujuan($pdo) as $x) $nama[$x['timId']] = $x;
    $hasil = [];
    $menunggu = 0;
    foreach ($perTemuan as $id => $gs) {
        $aktif = (bool)array_filter($gs, 'woGandaAktif');
        if ($aktif) $menunggu++;
        if ($status === 'MENUNGGU' ? !$aktif : ($aktif || !array_filter($gs, fn ($g) => substr(woTeks($g['waktu_putusan'] ?? null), 0, 10) >= $batas))) continue;
        $t = hartekCari($pdo, 'ins_temuan', 'temuan_id', (string)$id);
        if ($t === null) continue;
        $o = woKeHp($pdo, $t, []);
        $pemilik = (string)($t['tim_tindak_lanjut_id'] ?? '');
        $timIds = $pemilik !== '' ? [$pemilik] : [];
        foreach ($gs as $g) if (!in_array((string)$g['tim_id'], $timIds, true)) $timIds[] = (string)$g['tim_id'];
        $o['tim'] = array_map(function ($tid) use ($gs, $tls, $t, $id, $pemilik, $nama, $pdo) {
            $g = null;
            foreach ($gs as $x) if ((string)$x['tim_id'] === $tid) $g = $x;   // baris terakhir tim itu
            $pk = array_values(array_map(fn ($x) => woTlKeHp($pdo, $x), array_filter($tls, fn ($x) => (string)$x['temuan_id'] === (string)$id && (string)$x['tim_id'] === $tid && woTeks($x['status'] ?? null) !== 'BATAL')));
            $lawan = fn ($k, $kode) => $g ? woTeks($g[$kode] ?? null) : ($tid === $pemilik ? woTeks($t[$k] ?? null) : ($nama[$tid][$kode === 'tim' ? 'nama' : 'jenis'] ?? ''));
            return ['timId' => $tid, 'tim' => $lawan('tim_tindak_lanjut', 'tim'), 'jenisTim' => $lawan('jenis_tim_tindak_lanjut', 'jenis_tim'), 'pemilik' => $tid === $pemilik,
                'status' => $g ? woTeks($g['status']) : '', 'waktuKlaim' => $g ? woTeks($g['waktu_klaim'] ?? null) : '', 'diklaimOleh' => $g ? woTeks($g['diklaim_oleh'] ?? null) : '',
                'waktuSiap' => $g ? woTeks($g['waktu_siap'] ?? null) : '', 'diputuskanOleh' => $g ? woTeks($g['diputuskan_oleh'] ?? null) : '',
                'waktuPutusan' => $g ? woTeks($g['waktu_putusan'] ?? null) : '', 'pekerjaan' => $pk];
        }, $timIds);
        $o['keduanyaUnggah'] = count(array_filter($o['tim'], fn ($x) => $x['pekerjaan'])) > 1;
        $hasil[] = $o;
    }
    usort($hasil, fn ($a, $b) => strcmp($b['tanggal'], $a['tanggal']));
    return ['status' => $status, 'menunggu' => $menunggu, 'ganda' => $hasil];
}

/**
 * Putuskan tim yang sah mengeksekusi WO ganda. Tim terpilih = pemilik WO (DIKERJAKAN), klaimnya DIPILIH; tim lain DITOLAK + pekerjaan DRAFT BATAL.
 * HP tim terpilih mengirim ulang Selesai sendiri.
 */
function aksiPutuskanWoGanda(array $data, array $tiket): array
{
    $p = woWajibAdmin($tiket);
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'timId' => ['t' => 'teks', 'wajib' => true, 'maks' => 60],
        'catatan' => ['t' => 'teks', 'maks' => 300, 'multiBaris' => true]]);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $gs = woGandaTemuan($pdo, $d['temuanId']);
        if (!array_filter($gs, 'woGandaAktif')) throw hartekGalat('WO_GANDA_SUDAH_DIPUTUSKAN', $d['temuanId']);
        $t = woTemuan($pdo, $d['temuanId']);
        if (woTeks($t['status_wo'] ?? null) === WO_STATUS['selesai']) throw hartekGalat('WO_SUDAH_SELESAI', woTeks($t['kode_temuan']));
        $pemilik = (string)($t['tim_tindak_lanjut_id'] ?? '');
        $calon = array_map(fn ($g) => (string)$g['tim_id'], $gs);
        if ($pemilik !== '') $calon[] = $pemilik;
        if (!in_array($d['timId'], $calon, true)) throw hartekGalat('TIM_TIDAK_VALID', $d['timId']);
        $sekarang = sekarangIsoTiang();
        $oleh = $p['userId'];
        $catatan = $d['catatan'] ?? '';
        $gPilih = null;
        foreach ($gs as $g) {
            if ((string)$g['tim_id'] === $d['timId']) $gPilih = $g;
            if (!woGandaAktif($g)) continue;
            $pilih = (string)$g['tim_id'] === $d['timId'];
            hartekUbah($pdo, 'ins_wo_ganda', 'ganda_id', (string)$g['ganda_id'], ['status' => $pilih ? 'DIPILIH' : 'DITOLAK', 'diputuskan_oleh' => $oleh, 'waktu_putusan' => $sekarang,
                'catatan' => $pilih ? woTeks($g['catatan'] ?? null) : $catatan, 'timestamp_update' => $sekarang, 'diubah_oleh' => $oleh]);
        }
        $timInfo = null;
        foreach (woTimTujuan($pdo) as $x) if ($x['timId'] === $d['timId']) $timInfo = $x;
        $baris = fn (string $tim, string $jenis, string $status, string $timId, string $cat) => hartekSimpan($pdo, 'ins_wo_ganda', hartekAuditKolom([
            'kode_temuan' => woTeks($t['kode_temuan']), 'tim' => $tim, 'jenis_tim' => $jenis, 'status' => $status, 'diputuskan_oleh' => $oleh, 'waktu_putusan' => $sekarang,
            'catatan' => $cat, 'ganda_id' => uuidV4(), 'temuan_id' => (string)$t['temuan_id'], 'tim_id' => $timId], $p, $sekarang));
        if ($gPilih === null) $baris(woTeks($t['tim_tindak_lanjut'] ?? null), woTeks($t['jenis_tim_tindak_lanjut'] ?? null), 'DIPILIH', $d['timId'], '');
        if ($pemilik !== '' && $pemilik !== $d['timId'] && !array_filter($gs, fn ($g) => (string)$g['tim_id'] === $pemilik)) {
            $baris(woTeks($t['tim_tindak_lanjut'] ?? null), woTeks($t['jenis_tim_tindak_lanjut'] ?? null), 'DITOLAK', $pemilik, $catatan);
        }
        $dibatalkan = 0;
        $q = $pdo->prepare('SELECT tl_id FROM ins_tindak_lanjut WHERE temuan_id = ? AND tim_id <> ? AND status = ?');
        $q->execute([(string)$t['temuan_id'], $d['timId'], 'DRAFT']);
        foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $id) {
            hartekUbah($pdo, 'ins_tindak_lanjut', 'tl_id', (string)$id, ['status' => 'BATAL', 'timestamp_update' => $sekarang, 'diubah_oleh' => $oleh]);
            $dibatalkan++;
        }
        $g0 = $gPilih ?? [];
        $nama = $timInfo ? $timInfo['nama'] : (woTeks($g0['tim'] ?? null) ?: woTeks($t['tim_tindak_lanjut'] ?? null));
        $jenis = $timInfo ? $timInfo['jenis'] : (woTeks($g0['jenis_tim'] ?? null) ?: woTeks($t['jenis_tim_tindak_lanjut'] ?? null));
        $u = ['status' => WO_TEMUAN_STATUS['progress'], 'status_wo' => WO_STATUS['kerja'], 'tim_tindak_lanjut' => $nama, 'jenis_tim_tindak_lanjut' => $jenis,
            'tim_tindak_lanjut_id' => $d['timId'], 'timestamp_update' => $sekarang, 'diubah_oleh' => $oleh];
        if ($d['timId'] !== $pemilik || woTeks($t['waktu_mulai'] ?? null) === '') {
            $u['dimulai_oleh'] = woTeks($g0['diklaim_oleh'] ?? null) ?: woTeks($t['dimulai_oleh'] ?? null);
            $u['waktu_mulai'] = woTeks($g0['waktu_klaim'] ?? null) ?: (woTeks($t['waktu_mulai'] ?? null) ?: $sekarang);
        }
        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], $u, hartekRev($t['revision']));
        if ($d['timId'] !== $pemilik) woCatatRiwayat($pdo, $t, ['timId' => $d['timId'], 'nama' => $nama, 'jenis' => $jenis], 'VERIFIKASI', $p);
        hartekAudit($pdo, $p, 'WO_GANDA_PUTUSKAN', woTeks($t['kode_temuan']), $nama . ($dibatalkan ? ' (' . $dibatalkan . ' pekerjaan tim lain dibatalkan)' : ''));
        return ['temuanId' => $d['temuanId'], 'timId' => $d['timId'], 'tim' => $nama, 'revision' => $rev, 'dibatalkan' => $dibatalkan];
    });
}

/* ===== hapus pekerjaan / WO (BATAL, baris tetap ada) ===== */

/** Realisasi Hartek satu pekerjaan WO TERCATAT dihapus (pekerjaan + material); WO tetap menyimpan datanya sebagai BATAL. */
function woBatalRealisasiHartek(PDO $pdo, array $tl): void
{
    $ids = array_values(array_unique(array_map(fn ($x) => (string)$x['id'], woRincian($tl)['pekerjaan'])));
    if (!$ids) return;
    $in = implode(',', array_fill(0, count($ids), '?'));
    $pdo->prepare("DELETE FROM ins_hartek_material WHERE pekerjaan_id IN ($in)")->execute($ids);
    $pdo->prepare("DELETE FROM ins_hartek_pekerjaan WHERE pekerjaan_id IN ($in)")->execute($ids);
}

/** hapusPekerjaanWo { tlId, revision, alasan? }: petugas tim itu (admin: tim mana pun). Alasan wajib untuk pekerjaan TERCATAT. */
function woHapusPekerjaan(array $data, array $p, bool $admin): array
{
    $d = hartekValidasi($data, ['tlId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0], 'alasan' => ['t' => 'teks', 'maks' => 200]]);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p, $admin): array {
        $r = hartekCari($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId']);
        if ($r === null) throw hartekGalat('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
        if (!$admin && (string)$r['tim_id'] !== $p['timId']) throw hartekGalat('BUKAN_MILIK_TIM', 'pekerjaan');
        $st = woTeks($r['status'] ?? null);
        if ($st === 'BATAL') return ['tlId' => $d['tlId'], 'duplikat' => true];
        if ($st === 'DRAFT') {
            if (!$admin) woBolehKerja(woAkses($pdo, (string)$r['temuan_id'], $p));
        } elseif ($st === 'TERCATAT') {
            if (woTeks($d['alasan'] ?? null) === '') throw hartekGalat('FIELD_WAJIB', 'alasan');
            if (woTeks($r['jenis_tim'] ?? null) !== 'HARTEK') throw woGalatAppsScript(woTeks($r['jenis_tim'] ?? null));
            woBatalRealisasiHartek($pdo, $r);
        } else {
            throw hartekGalat('DATA_TIDAK_VALID', 'status ' . $st);
        }
        $sekarang = sekarangIsoTiang();
        $rev = hartekUbah($pdo, 'ins_tindak_lanjut', 'tl_id', $d['tlId'], ['status' => 'BATAL', 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']], (int)$d['revision']);
        if ($st === 'TERCATAT') {
            $q = $pdo->prepare('SELECT * FROM ins_tindak_lanjut WHERE temuan_id = ? AND tl_id <> ? AND status <> ? ORDER BY urut');
            $q->execute([(string)$r['temuan_id'], $d['tlId'], 'BATAL']);
            $sisa = $q->fetchAll();
            hartekUbah($pdo, 'ins_temuan', 'temuan_id', (string)$r['temuan_id'], ['tindak_lanjut' => woRingkasTindakLanjut($sisa), 'jumlah_pekerjaan' => count($sisa), 'timestamp_update' => $sekarang, 'diubah_oleh' => $p['userId']]);
        }
        hartekAudit($pdo, $p, 'WO_PEKERJAAN_HAPUS', woTeks($r['kode_tl']), woTeks($r['pekerjaan'] ?? null) . (woTeks($d['alasan'] ?? null) !== '' ? ' | ' . $d['alasan'] : ''));
        return ['tlId' => $d['tlId'], 'revision' => $rev, 'status' => 'BATAL'];
    });
}

function aksiHapusPekerjaanWo(array $data, array $tiket): array
{
    return woHapusPekerjaan($data, woWajibPetugas($tiket), false);
}

function aksiHapusPekerjaanWoAdmin(array $data, array $tiket): array
{
    return woHapusPekerjaan($data, woWajibAdmin($tiket), true);
}

/** hapusWo { temuanId, revision, alasan } (admin): semua pekerjaan harus sudah BATAL, tanpa klaim ganda aktif. Temuan + WO jadi BATAL. */
function aksiHapusWo(array $data, array $tiket): array
{
    $p = woWajibAdmin($tiket);
    $d = hartekValidasi($data, ['temuanId' => ['t' => 'uuid', 'wajib' => true], 'revision' => ['t' => 'angka', 'wajib' => true, 'bulat' => true, 'min' => 0], 'alasan' => ['t' => 'teks', 'wajib' => true, 'maks' => 200]]);
    $pdo = db();
    return denganTransaksi($pdo, function () use ($pdo, $d, $p): array {
        $t = woTemuan($pdo, $d['temuanId']);
        if (woTemuanBatal($t)) return ['temuanId' => $d['temuanId'], 'duplikat' => true];
        if (woTeks($t['status_wo'] ?? null) === '') throw hartekGalat('WO_TIDAK_ADA', woTeks($t['kode_temuan']));
        $q = $pdo->prepare('SELECT COUNT(*) FROM ins_tindak_lanjut WHERE temuan_id = ? AND status <> ?');
        $q->execute([(string)$t['temuan_id'], 'BATAL']);
        if ((int)$q->fetchColumn() > 0) throw hartekGalat('WO_MASIH_ADA_PEKERJAAN', woTeks($t['kode_temuan']));
        if (array_filter(woGandaTemuan($pdo, $d['temuanId']), 'woGandaAktif')) throw hartekGalat('WO_ADA_KLAIM', woTeks($t['kode_temuan']));
        $rev = hartekUbah($pdo, 'ins_temuan', 'temuan_id', $d['temuanId'], ['status' => WO_TEMUAN_STATUS['batal'], 'status_wo' => WO_STATUS['batal'], 'tindak_lanjut' => '', 'jumlah_pekerjaan' => 0,
            'timestamp_update' => sekarangIsoTiang(), 'diubah_oleh' => $p['userId']], (int)$d['revision']);
        hartekAudit($pdo, $p, 'WO_HAPUS', woTeks($t['kode_temuan']), $d['alasan']);
        return ['temuanId' => $d['temuanId'], 'revision' => $rev, 'status' => WO_TEMUAN_STATUS['batal']];
    });
}

/* ===== peta temuan ===== */

/** Daftar WO untuk menu Peta Temuan: isi sama dengan getWoAdmin, tanpa batas 500 (filter penyulang di browser tidak boleh kehilangan temuan lama). */
function aksiGetPetaTemuan(array $data, array $tiket): array
{
    woWajibAdmin($tiket);
    return woDaftarAdmin($data, true);
}

/** Rincian jenis temuan: jumlah baris temuan per penyulang + section + jenis temuan + tier (urutan = nomor urut section di db_Jaringan, 0 = tidak ada). */
function aksiGetRekapJenisTemuan(array $data, array $tiket): array
{
    woWajibAdmin($tiket);
    $d = hartekValidasi($data, ['dari' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'sampai' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/']]);
    $pdo = db();
    $urutan = [];
    foreach (hartekMasterSemua($pdo, 'db_Jaringan') as $j) $urutan[woKunciNama($j['penyulang'] ?? null) . '|' . woKunciNama($j['section'] ?? null)] = (int)hartekUrutNum($j['urutan'] ?? null);
    $hitung = [];
    foreach ($pdo->query('SELECT * FROM ins_temuan ORDER BY urut')->fetchAll() as $t) {
        $jenis = woTeks($t['jenis_temuan'] ?? null);
        $sec = woTeks($t['section'] ?? null);
        if ($jenis === '' || $sec === '' || woTemuanBatal($t)) continue;
        $tgl = hartekTanggal($pdo, $t, INSJAR_HEADER['tanggalAwalan']);
        if ((isset($d['dari']) && $tgl < $d['dari']) || (isset($d['sampai']) && $tgl > $d['sampai'])) continue;
        $peny = woTeks($t['penyulang'] ?? null);
        $tier = woTeks($t['tier'] ?? null);
        $k = implode("\x1f", [$peny, $sec, $jenis, $tier]);
        if (!isset($hitung[$k])) $hitung[$k] = ['penyulang' => $peny, 'section' => $sec, 'urutan' => $urutan[woKunciNama($peny) . '|' . woKunciNama($sec)] ?? 0, 'jenisTemuan' => $jenis, 'tier' => $tier, 'jumlah' => 0];
        $hitung[$k]['jumlah']++;
    }
    return ['dari' => $d['dari'] ?? '', 'sampai' => $d['sampai'] ?? '', 'baris' => array_values($hitung)];
}

/* ===== registri ===== */

return [
    'getWoAdmin' => ['menu' => 'OPS_PENERUSAN_WO', 'ubah' => false, 'fn' => 'aksiGetWoAdmin'],
    'teruskanWo' => ['menu' => 'OPS_PENERUSAN_WO', 'ubah' => true, 'fn' => 'aksiTeruskanWo'],
    'getFotoWoAdmin' => ['menu' => 'OPS_PENERUSAN_WO', 'ubah' => false, 'fn' => 'aksiGetFotoWoAdmin'],
    'getWoPindah' => ['menu' => 'OPS_PINDAH_TIM_TO', 'ubah' => false, 'fn' => 'aksiGetWoPindah'],
    'getFotoWoPindah' => ['menu' => 'OPS_PINDAH_TIM_TO', 'ubah' => false, 'fn' => 'aksiGetFotoWoAdmin'],
    'pindahWo' => ['menu' => 'OPS_PINDAH_TIM_TO', 'ubah' => true, 'fn' => 'aksiPindahWo'],
    'tarikWo' => ['menu' => 'OPS_PINDAH_TIM_TO', 'ubah' => true, 'fn' => 'aksiTarikWo'],
    'getWoGanda' => ['menu' => 'OPS_WO_GANDA', 'ubah' => false, 'fn' => 'aksiGetWoGanda'],
    'getFotoWoGanda' => ['menu' => 'OPS_WO_GANDA', 'ubah' => false, 'fn' => 'aksiGetFotoWoAdmin'],
    'putuskanWoGanda' => ['menu' => 'OPS_WO_GANDA', 'ubah' => true, 'fn' => 'aksiPutuskanWoGanda'],
    'hapusPekerjaanWoAdmin' => ['menu' => 'OPS_PENERUSAN_WO', 'ubah' => true, 'fn' => 'aksiHapusPekerjaanWoAdmin'],
    'hapusWo' => ['menu' => 'OPS_PENERUSAN_WO', 'ubah' => true, 'fn' => 'aksiHapusWo'],
    'getPetaTemuan' => ['menu' => 'OPS_PETA_TEMUAN', 'ubah' => false, 'fn' => 'aksiGetPetaTemuan'],
    'getRekapJenisTemuan' => ['menu' => 'OPS_PETA_TEMUAN', 'ubah' => false, 'fn' => 'aksiGetRekapJenisTemuan'],
    'getFotoPetaTemuan' => ['menu' => 'OPS_PETA_TEMUAN', 'ubah' => false, 'fn' => 'aksiGetFotoWoAdmin'],
    'hapusPekerjaanWo' => ['menu' => 'OPS_WO_TIM', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiHapusPekerjaanWo'],
    'getWoTim' => ['menu' => 'OPS_WO_TIM', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetWoTim'],
    'getFotoWoTim' => ['menu' => 'OPS_WO_TIM', 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetFotoWoTim'],
    'mulaiWo' => ['menu' => 'OPS_WO_TIM', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiMulaiWo'],
    'simpanPekerjaanWo' => ['menu' => 'OPS_WO_TIM', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSimpanPekerjaanWo'],
    'ubahPekerjaanWo' => ['menu' => 'OPS_WO_TIM', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUbahPekerjaanWo'],
    'uploadFotoWo' => ['menu' => 'OPS_WO_TIM', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUploadFotoWo'],
    'selesaiWo' => ['menu' => 'OPS_WO_TIM', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiSelesaiWo'],
];
