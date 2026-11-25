import 'dart:convert';

import '../../core/peta_tile.dart';
import '../hartek/hartek_store.dart' show GudangHartek;

/// Alamat tile peta (`ping` -> versi.petaTileUrl) yang diingat di HP, seperti AlamatTiang: info server menang, start tanpa sinyal
/// memakai ingatan terakhir. Nilai juga disalin ke [PetaTile.diingat] agar layar peta cukup memanggil `PetaTile.alamat(PetaTile.diingat)`.
class AlamatPeta {
  AlamatPeta(this._gudang);
  final GudangHartek _gudang;
  static const kunci = 'peta_tile_url';

  Future<void> muat() async {
    try {
      final r = await _gudang.bacaMaster(kunci);
      if (r != null) PetaTile.diingat = _bersih(jsonDecode(r.json));
    } catch (_) {
      PetaTile.diingat = '';
    }
  }

  /// Dipanggil bila `ping` memberi info baru ('' = pakai OSM).
  Future<void> perbarui(String? dariServer) async {
    if (dariServer == null) return;
    final baru = _bersih(dariServer);
    if (baru == PetaTile.diingat) return;
    PetaTile.diingat = baru;
    try {
      await _gudang.tulisMaster(kunci, jsonEncode(baru));
    } catch (_) {/* hanya pengingat: server tetap sumber */}
  }

  static String _bersih(Object? v) {
    final s = PetaTile.alamat('${v ?? ''}');
    return s == PetaTile.urlOsm ? '' : s;
  }
}
