import 'package:flutter_map/flutter_map.dart';

import 'peta_offline.dart';
import 'versi.dart' show versiApp;

/// Sumber peta bersama (24 Nov 2026). Kebijakan tile OSM: User-Agent yang mengenali app + kontak, tanpa header no-cache,
/// dan alamat tile bisa diganti dari server (Script Property PETA_TILE_URL -> ping versi.petaTileUrl) tanpa rilis app.
/// Satelit Esri tidak lewat sini.
class PetaTile {
  PetaTile._();

  static const String urlOsm = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  /// Alamat yang diingat di HP (diisi Deps dari ping; '' = OSM). Layar peta memakai `alamat(PetaTile.diingat)`.
  static String diingat = '';

  static final NetworkTileProvider _jaringan = penyedia(versiApp);
  static final PenyediaTileGabungan _gabunganOsm = PenyediaTileGabungan(lapisan: 'osm', headers: {'User-Agent': agen(versiApp)});
  static final PenyediaTileGabungan _gabunganSatelit = PenyediaTileGabungan(lapisan: 'satelit', headers: {'User-Agent': agen(versiApp)});

  /// Penyedia siap pakai untuk TileLayer OSM layar peta (versi app saat ini). 10 Des 2026 (Peta Offline): paket OSM
  /// terpasang = online dulu, gagal -> tile dari paket HP; belum terpasang = penyedia jaringan seperti sebelumnya.
  static TileProvider get penyediaApp => PetaOffline.ada('osm') ? _gabunganOsm : _jaringan;

  /// Penyedia lapisan satelit (citra online tetap Esri); paket satelit terpasang = cadangan Sentinel-2 dari HP.
  /// null = bawaan flutter_map (perilaku lama).
  static TileProvider? get penyediaSatelit => PetaOffline.ada('satelit') ? _gabunganSatelit : null;

  static String agen(String versiApp) => 'SiSi-ULP-Toboali/$versiApp (contact: admin@ulptoboali.com)';

  /// Alamat dari server bila https dan memuat {z}, {x}, {y}; selain itu OSM.
  static String alamat(String? dariServer) {
    final s = (dariServer ?? '').trim();
    if (!s.startsWith('https://')) return urlOsm;
    if (!s.contains('{z}') || !s.contains('{x}') || !s.contains('{y}')) return urlOsm;
    return s;
  }

  /// Penyedia tile dengan User-Agent sendiri (flutter_map memakai putIfAbsent, jadi header ini yang terkirim).
  ///
  /// 10 Des 2026 (laporan Ketua: peta WO hilang saat di-zoom 4-5 kali, muncul lagi bila di-zoom lagi):
  /// `abortObsoleteRequests` dimatikan. Bawaannya flutter_map membatalkan permintaan tile yang "sudah tidak
  /// tampil" saat zoom cepat; tile yang batal itu dibuang dan TIDAK diminta ulang sampai peta bergerak/zoom
  /// lagi, sehingga layar tampak kosong. Dengan dimatikan, permintaan tile tetap diselesaikan lalu digambar.
  static NetworkTileProvider penyedia(String versiApp) =>
      NetworkTileProvider(headers: {'User-Agent': agen(versiApp)}, abortObsoleteRequests: false);
}
