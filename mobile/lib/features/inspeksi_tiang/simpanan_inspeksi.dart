import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

/// Simpanan lokal Inspeksi Tiang per akun (aturan offline H1, 3 Des 2026): master Papan Periksa, data hari ini, dan temuan terbuka
/// per jalur disimpan saat ada sinyal (pagi hari) supaya daftar tiang dan Papan Periksa tetap terbuka tanpa sinyal.
/// Daftar tiang per jalur + pilihan isian disimpan TiangRepository (berkas `inspeksi_kode`, `pilihan_awal`).
class SimpananInspeksi {
  SimpananInspeksi(this._dir, String userId) : _awalan = userId.replaceAll(RegExp(r'[^0-9A-Za-z_-]'), '');
  final Directory _dir;
  final String _awalan;

  static Future<SimpananInspeksi> buka(String userId) async =>
      SimpananInspeksi(Directory(p.join((await getApplicationSupportDirectory()).path, 'inspeksi_tiang')), userId);

  File _berkas(String nama) => File(p.join(_dir.path, '${_awalan}_${nama.replaceAll(RegExp(r'[^0-9A-Za-z_-]'), '_')}.json'));

  Future<Map<String, dynamic>?> baca(String nama) async {
    try {
      final f = _berkas(nama);
      if (!await f.exists()) return null;
      final j = jsonDecode(await f.readAsString());
      return j is Map ? Map<String, dynamic>.from(j) : null;
    } catch (_) {
      return null;
    }
  }

  Future<void> tulis(String nama, Map<String, dynamic> j) async {
    try {
      await _dir.create(recursive: true);
      final f = _berkas(nama), tmp = File('${f.path}.tmp');
      await tmp.writeAsString(jsonEncode(j), flush: true);
      await tmp.rename(f.path);
    } catch (_) {
      // simpanan lokal hanya pelengkap
    }
  }
}

/// Tanggal lokal yyyy-mm-dd (kunci "berlaku hari ini").
String tanggalHariIni([DateTime? sekarang]) {
  final d = sekarang ?? DateTime.now();
  return '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
}

/// Simpanan data harian hanya berlaku pada hari yang sama (aturan H1: sampai hari berganti).
bool berlakuHariIni(Map<String, dynamic>? j, [DateTime? sekarang]) => j != null && '${j['_tanggal'] ?? ''}' == tanggalHariIni(sekarang);
