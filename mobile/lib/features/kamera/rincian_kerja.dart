import 'dart:convert';

import '../hartek/hartek_store.dart' show GudangHartek;

/// Rincian pekerjaan terakhir yang diketik petugas, diingat per akun supaya tidak mengetik ulang.
class RincianKerja {
  RincianKerja(this._gudang);
  final GudangHartek _gudang;
  static const int maks = 60;
  static const _awalan = 'kamera_rincian_';

  Future<String> baca(String userId) async {
    try {
      final r = await _gudang.bacaMaster('$_awalan$userId');
      if (r == null) return '';
      return bersihkan('${jsonDecode(r.json) ?? ''}');
    } catch (_) {
      return '';
    }
  }

  Future<void> simpan(String userId, String teks) async {
    try {
      await _gudang.tulisMaster('$_awalan$userId', jsonEncode(bersihkan(teks)));
    } catch (_) {/* hanya pengingat */}
  }

  /// Satu baris, dipangkas, paling banyak [maks] huruf (per karakter, emoji tidak dibelah).
  static String bersihkan(String t) {
    final s = t.replaceAll(RegExp(r'[\r\n\t]+'), ' ').trim();
    final h = s.runes.toList();
    if (h.length <= maks) return s;
    return String.fromCharCodes(h.take(maks)).trim();
  }
}
