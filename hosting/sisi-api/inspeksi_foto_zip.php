<?php
/**
 * Ekspor foto (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md Task 11), menu OPS_EKSPOR_FOTO (admin):
 *   getDaftarFoto({jenis, dari?, sampai?, penyulang?, tim?, kode?}) -> {baru, lama, ukuranByte, bagian}
 *   unduhFotoZip({..., bagian})        -> berkas ZIP: foto BARU (ada di server), nama <kode>_<SLOT>.jpg; tiap bagian <= 100 MB atau 300 foto
 *   unduhDaftarFotoLama({...})         -> CSV kode,slot,link_drive: foto LAMA (hanya link Drive; tidak ada di server)
 * jenis: wo (pekerjaan WO), temuan (foto temuan + tiang), hartek (grounding + pemerataan beban).
 * ZIP ditulis sendiri (metode "stored": JPEG tidak mengecil) ke berkas sementara lalu dialirkan, jadi tidak bergantung ekstensi zip dan hemat memori.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/inspeksi_umum.php';

const FOTO_ZIP_MAKS_BYTE = 100 * 1024 * 1024;
const FOTO_ZIP_MAKS_FOTO = 300;
const FOTO_JENIS = ['wo' => ['TL'], 'temuan' => ['TEMUAN'], 'hartek' => ['HGROUND', 'HPEMERATA']];

const FOTO_SKEMA = ['jenis' => ['t' => 'pilihan', 'wajib' => true, 'pilihan' => ['wo', 'temuan', 'hartek']],
    'dari' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'], 'sampai' => ['t' => 'teks', 'maks' => 10, 'pola' => '/^\d{4}-\d{2}-\d{2}$/'],
    'penyulang' => ['t' => 'teks', 'maks' => 80], 'tim' => ['t' => 'teks', 'maks' => 80], 'kode' => ['t' => 'teks', 'maks' => 80]];

/** { baru: [{kode, slot, path, bytes}], lama: [{kode, slot, link}] } urut kode lalu slot, menurut saringan. */
function fotoKumpulan(PDO $pdo, array $d): array
{
    $baru = [];
    $lama = [];
    $cocok = fn ($v, $q) => $q === null || str_contains(strtolower((string)$v), strtolower($q));
    foreach (FOTO_JENIS[$d['jenis']] as $pemilik) {
        $f = INSPEKSI_FOTO[$pemilik];
        $server = [];
        $q = $pdo->prepare('SELECT pemilik_id, slot, path, bytes FROM tiang_foto WHERE pemilik = ?');
        $q->execute([$pemilik]);
        foreach ($q->fetchAll() as $x) $server[(string)$x['pemilik_id']][(string)$x['slot']] = $x;
        foreach ($pdo->query('SELECT * FROM ' . $f['tabel'] . ' ORDER BY urut')->fetchAll() as $r) {
            $tgl = hartekTanggal($pdo, $r, $pemilik === 'TL' || $pemilik === 'TEMUAN' ? INSJAR_HEADER['tanggalAwalan'] : null);
            if ((isset($d['dari']) && $tgl < $d['dari']) || (isset($d['sampai']) && $tgl > $d['sampai'])) continue;
            if (!$cocok($r['penyulang'] ?? '', $d['penyulang'] ?? null) || !$cocok($r['tim'] ?? '', $d['tim'] ?? null)) continue;
            $kode = teks($r[$f['kode']] ?? null);
            if (isset($d['kode']) && !$cocok($kode . ' ' . teks($r['kode_temuan'] ?? null), $d['kode'])) continue;
            foreach ($f['slot'] as $slot => $awalan) {
                $s = $server[(string)$r[$f['kunci']]][$slot] ?? null;
                if ($s !== null) $baru[] = ['kode' => $kode, 'slot' => $slot, 'path' => (string)$s['path'], 'bytes' => (int)$s['bytes']];
                elseif (teks($r[$awalan . '_link'] ?? null) !== '') $lama[] = ['kode' => $kode, 'slot' => $slot, 'link' => teks($r[$awalan . '_link'])];
            }
        }
    }
    $urut = fn ($a, $b) => strcmp($a['kode'] . "\0" . $a['slot'], $b['kode'] . "\0" . $b['slot']);
    usort($baru, $urut);
    usort($lama, $urut);
    return ['baru' => $baru, 'lama' => $lama];
}

/** Bagi foto baru ke bagian: <= 300 foto dan <= 100 MB (satu foto lebih besar dari batas = bagian sendiri). */
function fotoBagian(array $baru): array
{
    $bagian = [];
    $kini = [];
    $byte = 0;
    foreach ($baru as $f) {
        if ($kini && (count($kini) >= FOTO_ZIP_MAKS_FOTO || $byte + $f['bytes'] > FOTO_ZIP_MAKS_BYTE)) { $bagian[] = $kini; $kini = []; $byte = 0; }
        $kini[] = $f;
        $byte += $f['bytes'];
    }
    if ($kini) $bagian[] = $kini;
    return $bagian;
}

function fotoWajibAdmin(array $tiket): void
{
    insWajibAdmin($tiket);
}

function aksiGetDaftarFoto(array $data, array $tiket): array
{
    fotoWajibAdmin($tiket);
    $d = hartekValidasi($data, FOTO_SKEMA);
    $k = fotoKumpulan(db(), $d);
    return ['baru' => count($k['baru']), 'lama' => count($k['lama']), 'ukuranByte' => array_sum(array_column($k['baru'], 'bytes')), 'bagian' => count(fotoBagian($k['baru']))];
}

/** Tulis ZIP "stored" ke berkas sementara: entri berurutan, lalu direktori pusat. Nama kembar diberi akhiran _2, _3. */
function fotoTulisZip(array $foto, string $berkas): void
{
    $h = fopen($berkas, 'wb');
    if ($h === false) throw new RuntimeException('berkas sementara tidak bisa dibuat');
    $dos = getdate();
    $waktu = (($dos['hours'] << 11) | ($dos['minutes'] << 5) | intdiv($dos['seconds'], 2)) & 0xFFFF;
    $tanggal = ((max(1980, $dos['year']) - 1980) << 9 | ($dos['mon'] << 5) | $dos['mday']) & 0xFFFF;
    $pusat = '';
    $dipakai = [];
    $n = 0;
    foreach ($foto as $f) {
        $nama = preg_replace('/[^0-9A-Za-z._-]/', '_', $f['kode'] . '_' . $f['slot']) . '.jpg';
        for ($i = 2; isset($dipakai[$nama]); $i++) $nama = preg_replace('/(_\d+)?\.jpg$/', '', $nama) . '_' . $i . '.jpg';
        $dipakai[$nama] = true;
        $abs = fotoDirTiang() . '/' . $f['path'];
        $ukuran = (int)filesize($abs);
        $crc = hexdec(hash_file('crc32b', $abs));
        $offset = ftell($h);
        fwrite($h, pack('VvvvvvVVVvv', 0x04034b50, 20, 0, 0, $waktu, $tanggal, $crc, $ukuran, $ukuran, strlen($nama), 0) . $nama);
        $in = fopen($abs, 'rb');
        stream_copy_to_stream($in, $h);
        fclose($in);
        $pusat .= pack('VvvvvvvVVVvvvvvVV', 0x02014b50, 20, 20, 0, 0, $waktu, $tanggal, $crc, $ukuran, $ukuran, strlen($nama), 0, 0, 0, 0, 0, $offset) . $nama;
        $n++;
    }
    $mulai = ftell($h);
    fwrite($h, $pusat);
    fwrite($h, pack('VvvvvVVv', 0x06054b50, 0, 0, $n, $n, strlen($pusat), $mulai, 0));
    fclose($h);
}

function aksiUnduhFotoZip(array $data, array $tiket): array
{
    fotoWajibAdmin($tiket);
    $d = hartekValidasi($data, FOTO_SKEMA + ['bagian' => ['t' => 'angka', 'min' => 1, 'max' => 100000, 'bulat' => true]]);
    $bagian = fotoBagian(fotoKumpulan(db(), $d)['baru']);
    $no = (int)($d['bagian'] ?? 1);
    if (!isset($bagian[$no - 1])) throw new TiangGalat(404, 'DATA_TIDAK_DITEMUKAN', [['field' => 'bagian', 'pesan' => 'Bagian tidak ada.']]);
    $tmp = tempnam(sys_get_temp_dir(), 'sisi-zip-');
    fotoTulisZip($bagian[$no - 1], $tmp);
    hartekAudit(db(), insWajibAdmin($tiket), 'FOTO_ZIP', $d['jenis'], 'bagian ' . $no . ' / ' . count($bagian) . ', ' . count($bagian[$no - 1]) . ' foto');
    return ['_mentah' => ['tipe' => 'application/zip', 'nama' => 'foto-' . $d['jenis'] . '-bagian-' . $no . '-dari-' . count($bagian) . '.zip', 'berkas' => $tmp, 'hapus' => true]];
}

function fotoCsv($v): string
{
    $s = (string)$v;
    return preg_match('/[",\r\n]/', $s) ? '"' . str_replace('"', '""', $s) . '"' : $s;
}

function aksiUnduhDaftarFotoLama(array $data, array $tiket): array
{
    fotoWajibAdmin($tiket);
    $d = hartekValidasi($data, FOTO_SKEMA);
    $baris = ["kode,slot,link_drive"];
    foreach (fotoKumpulan(db(), $d)['lama'] as $f) $baris[] = fotoCsv($f['kode']) . ',' . $f['slot'] . ',' . fotoCsv($f['link']);
    return ['_mentah' => ['tipe' => 'text/csv; charset=utf-8', 'nama' => 'foto-lama-' . $d['jenis'] . '.csv', 'isi' => "\xEF\xBB\xBF" . implode("\r\n", $baris) . "\r\n"]];
}

return [
    'getDaftarFoto' => ['menu' => 'OPS_EKSPOR_FOTO', 'ubah' => false, 'fn' => 'aksiGetDaftarFoto'],
    'unduhFotoZip' => ['menu' => 'OPS_EKSPOR_FOTO', 'ubah' => false, 'fn' => 'aksiUnduhFotoZip'],
    'unduhDaftarFotoLama' => ['menu' => 'OPS_EKSPOR_FOTO', 'ubah' => false, 'fn' => 'aksiUnduhDaftarFotoLama'],
];
