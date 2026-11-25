import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../../core/peta_tile.dart';
import '../../core/versi.dart' show versiApp;
import 'peta_mini.dart';

/// Satu [PengambilPeta] untuk seluruh app: jeda 10 menit sesudah 403 / 429 dan permintaan yang sedang jalan
/// tetap berlaku walau layar kamera dibuka berkali-kali. Alamat dan User-Agent dibaca saat permintaan.
/// Klien http hidup selama app (satu saja, tidak bocor per kunjungan).
class PetaBersama {
  PetaBersama._();
  static Future<PengambilPeta>? _ada;

  /// Parameter hanya dipakai pada panggilan pertama (uji menyuntikkan klien, folder, dan jam).
  static Future<PengambilPeta> ambil({http.Client? klien, Directory? dir, DateTime Function()? sekarang}) => _ada ??= _buat(klien, dir, sekarang);

  static Future<PengambilPeta> _buat(http.Client? klien, Directory? dir, DateTime Function()? sekarang) async {
    final d = dir ?? Directory(p.join((await getApplicationDocumentsDirectory()).path, 'kamera_peta'));
    return PengambilPeta(
      klien: klien ?? http.Client(),
      urlDari: () => PetaTile.alamat(PetaTile.diingat),
      agenDari: () => PetaTile.agen(versiApp),
      cache: CacheKeping(d),
      sekarang: sekarang,
    );
  }

  static void lupakanUntukUji() => _ada = null;
}
