import 'package:http/http.dart' as http;

import '../../core/api_client.dart';
import '../../core/sesi.dart';
import '../tiang/tiang_api.dart';
import '../tiang/tiket_tiang.dart';

/// Semua aksi inspeksi yang dilayani `inspeksi.php` (Hartek, Inspeksi Jaringan / Gardu, temuan admin, WO). Sumber tunggal di HP;
/// disamakan dengan registri PHP oleh tests/inspeksi-php.test.js.
const Set<String> kAksiInspeksi = {
  // Hartek
  'getJaringanHartek', 'buatHeaderHartek', 'ubahHeaderHartek', 'getJenisPekerjaanHartek', 'getMaterialHartek', 'simpanPgHartek', 'simpanPekerjaanHartek',
  'ubahPekerjaanHartek', 'simpanMaterialHartek', 'simpanGroundingHartek', 'simpanPemerataanHartek', 'getHartekHarian',
  // Inspeksi Jaringan + temuan admin
  'getMasterInspeksiTiang', 'getTemuanTerbukaTiang', 'getInspeksiTiangHarian', 'getIsianInspeksiTiang', 'simpanInspeksiTiang',   // 3 Des 2026: inspeksi per tiang
  'unggahFotoInspeksiTiang',   // 3 Des 2026 (lanjutan): foto menyusul data (aturan offline H4)
  'getMasterInsJar', 'getInsJarHarian', 'buatHeaderInsJar', 'ubahHeaderInsJar', 'bukaKembaliHeaderInsJar', 'getInsJarAdminHariIni', 'simpanRealisasiInsJar', 'ubahRealisasiInsJar', 'simpanTemuanInsJar',
  'ubahTemuanInsJar', 'uploadFotoInsJar', 'uploadFotoTemuanInspeksi', 'getFotoTemuanInsJar', 'getMasterTemuanInspeksi', 'getTemuanInspeksi',
  'simpanTemuanInspeksi', 'getFotoTemuanInspeksi',
  // Inspeksi Gardu
  'getMasterInsDu', 'getInsDuHarian', 'buatHeaderInsDu', 'ubahHeaderInsDu', 'simpanRealisasiInsDu', 'ubahRealisasiInsDu', 'simpanPengukuranInsDu',
  'hapusRealisasiInsDu', 'simpanTemuanInsDu', 'ubahTemuanInsDu', 'uploadFotoInsDu', 'getFotoTemuanInsDu',
  // WO tindak lanjut (admin + tim)
  'getWoAdmin', 'teruskanWo', 'getFotoWoAdmin', 'getWoPindah', 'getFotoWoPindah', 'pindahWo', 'tarikWo', 'getWoGanda', 'getFotoWoGanda', 'putuskanWoGanda',
  'hapusPekerjaanWoAdmin', 'hapusWo', 'getPetaTemuan', 'getRekapJenisTemuan', 'getFotoPetaTemuan', 'hapusPekerjaanWo', 'getWoTim', 'getFotoWoTim', 'mulaiWo',
  'simpanPekerjaanWo', 'ubahPekerjaanWo', 'uploadFotoWo', 'selesaiWo',
};

/// Aksi baca satu foto (WO + temuan). Foto lama hanya di Google Drive: inspeksi.php menjawab `{sumber: 'drive', fileId, link}` TANPA `data`;
/// [InspeksiApi] lalu mengulang aksi yang sama lewat Apps Script (aksi bernama sama di router; membaca file Drive dari kolom *_file_id).
const Set<String> kAksiBacaFoto = {
  'getFotoTemuanInsJar', 'getFotoTemuanInspeksi', 'getFotoTemuanInsDu',
  'getFotoWoAdmin', 'getFotoWoPindah', 'getFotoWoGanda', 'getFotoPetaTemuan', 'getFotoWoTim',
};

/// Aksi yang mengunggah satu foto: jawabannya wajib memuat sha256 yang sama bila server menyebutkannya.
const Set<String> _aksiUnggahFoto = {'uploadFotoInsJar', 'uploadFotoInsDu', 'uploadFotoTemuanInspeksi', 'uploadFotoWo'};

/// Pintu ke API inspeksi di Hostinger (`<alamat>/inspeksi.php`). Dipasang sebagai [ApiClient.pengarah]: SATU titik pengarah, jadi store dan layar
/// tetap memanggil `api.call(...)` seperti dulu. Alamat kosong atau aksi lain = jalur Apps Script lama.
/// Tiket, kirim ulang bila tiket ditolak, dan pemetaan 422 -> [GalatValidasi] dipakai bersama dengan [TiangApi] (berkas lain).
/// Kiriman ulang antrean memakai data yang sama (id baris dibuat HP: server mengenali duplikat), tanpa opId tambahan.
class InspeksiApi implements PengarahApi {
  InspeksiApi({required String Function() alamat, required ApiClient lama, http.Client? client})
      : _alamat = alamat,
        _lama = lama,
        _pintu = TiangApi(alamat: alamat, tiket: TiketTiang.dariApi(lama), lama: lama, berkas: 'inspeksi.php', client: client);

  final String Function() _alamat;
  final ApiClient _lama;
  final TiangApi _pintu;

  bool get aktif => _alamat().isNotEmpty;

  /// Temuan Laporan C4A (simpanTemuanInspeksi dengan c4aId) tetap lewat Apps Script: laporan C4A ada di Sheet, Apps Script yang memeriksanya lalu
  /// menyimpan temuannya ke Hostinger (internal_inspeksi.php).
  @override
  bool menangani(String aksi, [Map<String, dynamic>? data]) {
    if (!aktif || !kAksiInspeksi.contains(aksi)) return false;
    if (aksi == 'simpanTemuanInspeksi' && '${data?['c4aId'] ?? ''}'.isNotEmpty) return false;
    return true;
  }

  @override
  Future<Map<String, dynamic>> panggil(String aksi, String token, Map<String, dynamic> data, [Duration timeout = const Duration(seconds: 60)]) async {
    // tiket di-cache per token (satu token = satu sesi akun); Sesi hanya pembungkus kunci tiket
    final s = Sesi(token: token, profil: {'userId': token}, menu: const [], offlineSampai: DateTime.fromMillisecondsSinceEpoch(0));
    final r = await _pintu.panggil(s, aksi, data, timeout: timeout);
    // foto lama hanya di Drive: SATU kali ulang lewat Apps Script (callAppsScript = tanpa pengarah, jadi tidak kembali ke sini). Galatnya apa adanya.
    if (kAksiBacaFoto.contains(aksi) && r['sumber'] == 'drive' && r['data'] == null) {
      return _lama.callAppsScript(aksi, token: token, data: data, timeout: timeout);
    }
    if (_aksiUnggahFoto.contains(aksi)) {
      final kirim = '${data['sha256'] ?? ''}', balas = '${r['sha256'] ?? ''}';
      // foto lokal hanya boleh dihapus bila server menyimpan foto YANG SAMA; jawaban tanpa sha256 (foto lama di Drive) diterima
      if (kirim.isNotEmpty && balas.isNotEmpty && kirim != balas) throw ApiException('FOTO_TIDAK_SAMA');
    }
    return r;
  }
}
