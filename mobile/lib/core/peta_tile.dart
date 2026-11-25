import 'package:flutter_map/flutter_map.dart';

import 'versi.dart' show versiApp;

/// Sumber peta bersama (24 Nov 2026). Kebijakan tile OSM: User-Agent yang mengenali app + kontak, tanpa header no-cache,
/// dan alamat tile bisa diganti dari server (Script Property PETA_TILE_URL -> ping versi.petaTileUrl) tanpa rilis app.
/// Satelit Esri tidak lewat sini.
class PetaTile {
  PetaTile._();

  static const String urlOsm = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  /// Alamat yang diingat di HP (diisi Deps dari ping; '' = OSM). Layar peta memakai `alamat(PetaTile.diingat)`.
  static String diingat = '';

  /// Penyedia siap pakai untuk TileLayer OSM layar peta (versi app saat ini).
  static final NetworkTileProvider penyediaApp = penyedia(versiApp);

  static String agen(String versiApp) => 'SiSi-ULP-Toboali/$versiApp (contact: admin@ulptoboali.com)';

  /// Alamat dari server bila https dan memuat {z}, {x}, {y}; selain itu OSM.
  static String alamat(String? dariServer) {
    final s = (dariServer ?? '').trim();
    if (!s.startsWith('https://')) return urlOsm;
    if (!s.contains('{z}') || !s.contains('{x}') || !s.contains('{y}')) return urlOsm;
    return s;
  }

  /// Penyedia tile dengan User-Agent sendiri (flutter_map memakai putIfAbsent, jadi header ini yang terkirim).
  static NetworkTileProvider penyedia(String versiApp) => NetworkTileProvider(headers: {'User-Agent': agen(versiApp)});
}
