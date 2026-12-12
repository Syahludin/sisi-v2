import 'dart:math' as math;

/// C4A (mockup v25, langkah 1 "Pilih Tiang"): tiang yang boleh ditautkan ke temuan C4A hanyalah tiang
/// TERVERIFIKASI dalam radius [radiusTiangC4A] dari titik pegawai. Logika murni di sini supaya bisa diuji tanpa
/// widget: saringan radius, urutan terdekat, sebaran radar, pengelompokan penyulang, dan teks jarak.
const double radiusTiangC4A = 70;

/// Jarak meter dua koordinat (haversine, bumi bulat 6371000 m).
double jarakMeterC4A(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371000.0;
  final dLat = (lat2 - lat1) * math.pi / 180;
  final dLng = (lng2 - lng1) * math.pi / 180;
  final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
      math.cos(lat1 * math.pi / 180) * math.cos(lat2 * math.pi / 180) * math.sin(dLng / 2) * math.sin(dLng / 2);
  return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a));
}

/// Satu tiang kandidat pada daftar "Tiang di dekat Anda" (dari simpanan HP, jalan tanpa sinyal).
/// [jenisTiang]/[ukuranTiang]/[sisiJalan]/[peralatan] = data verifikasi untuk layar Cek Tiang (mockup langkah 2).
class CalonTiangC4A {
  const CalonTiangC4A({
    required this.tiangId,
    this.nomor = '',
    this.penyulang = '',
    this.status = 'TERVERIFIKASI',
    this.lat,
    this.lng,
    this.penyulangSemua = const [],
    this.jenisTiang = '',
    this.ukuranTiang = '',
    this.sisiJalan = '',
    this.peralatan = const [],
    this.segmen = '',
    this.hulu = '',
    this.oleh = '',
  });

  final String tiangId, nomor, penyulang, status;
  final double? lat, lng;

  /// Semua penyulang terdaftar di tiang (mockup menampilkan tiang 2 penyulang di dua kelompok).
  final List<String> penyulangSemua;
  final String jenisTiang, ukuranTiang, sisiJalan, segmen, hulu;

  /// Nama peralatan tiang (Arrester / GSW / LBS / ...) untuk fakta Cek Tiang.
  final List<String> peralatan;

  /// Nama verifikator (bukan id) bila server mengirimnya.
  final String oleh;

  /// Penyulang untuk pengelompokan: daftar lengkap bila ada, selain itu satu penyulang utama.
  List<String> get daftarPenyulang {
    final s = [for (final p in penyulangSemua) if (p.trim().isNotEmpty) p.trim()];
    if (s.isEmpty && penyulang.trim().isNotEmpty) return [penyulang.trim()];
    return s;
  }
}

/// Satu tiang pada daftar "Tiang di dekat Anda".
class TiangDekat {
  const TiangDekat({
    required this.tiangId,
    required this.nomor,
    required this.penyulang,
    required this.lat,
    required this.lng,
    required this.jarakM,
    this.penyulangSemua = const [],
    this.jenisTiang = '',
    this.ukuranTiang = '',
    this.sisiJalan = '',
    this.peralatan = const [],
    this.segmen = '',
    this.hulu = '',
    this.oleh = '',
  });

  final String tiangId;
  final String nomor;
  final String penyulang;
  final double lat;
  final double lng;
  final double jarakM;
  final List<String> penyulangSemua, peralatan;
  final String jenisTiang, ukuranTiang, sisiJalan, segmen, hulu, oleh;

  /// Label baris: nomor tiang (nomor baru, selain itu nomor lama) atau id bila belum bernomor.
  String get label => nomor.isEmpty ? tiangId : nomor;

  /// Penyulang untuk pengelompokan (semua penyulang tiang, selain itu satu penyulang utama).
  List<String> get daftarPenyulang {
    final s = [for (final p in penyulangSemua) if (p.trim().isNotEmpty) p.trim()];
    if (s.isEmpty && penyulang.trim().isNotEmpty) return [penyulang.trim()];
    return s;
  }

  /// Fakta ringkas kartu Cek Tiang: "Beton · 12 m · Kanan" (bagian kosong dibuang).
  String get fakta => [jenisTiang, ukuranTiang, sisiJalan].where((x) => x.trim().isNotEmpty).join(' · ');
}

/// Tiang TERVERIFIKASI dalam radius [radiusM] dari titik, urut TERDEKAT. Tiang tanpa koordinat / status lain dibuang.
List<TiangDekat> tiangDalamRadiusC4A(Iterable<CalonTiangC4A> calon,
    {required double lat, required double lng, double radiusM = radiusTiangC4A}) {
  final hasil = <TiangDekat>[];
  for (final t in calon) {
    if (t.status != 'TERVERIFIKASI') continue;
    final tLat = t.lat, tLng = t.lng;
    if (tLat == null || tLng == null) continue;
    if (tLat.abs() < 0.000001 && tLng.abs() < 0.000001) continue; // 0,0 = koordinat kosong yang tersimpan sebagai nol
    final j = jarakMeterC4A(lat, lng, tLat, tLng);
    if (j > radiusM) continue;
    hasil.add(_dekat(t, tLat, tLng, j));
  }
  hasil.sort((a, b) => a.jarakM.compareTo(b.jarakM));
  return hasil;
}

TiangDekat _dekat(CalonTiangC4A t, double tLat, double tLng, double jarak) => TiangDekat(
      tiangId: t.tiangId,
      nomor: t.nomor,
      penyulang: t.penyulang,
      lat: tLat,
      lng: tLng,
      jarakM: jarak,
      penyulangSemua: t.daftarPenyulang,
      jenisTiang: t.jenisTiang,
      ukuranTiang: t.ukuranTiang,
      sisiJalan: t.sisiJalan,
      peralatan: t.peralatan,
      segmen: t.segmen,
      hulu: t.hulu,
      oleh: t.oleh,
    );

/// Satu baris layar Pilih Tiang: tiang + alasan bila TIDAK bisa dipilih (mockup menampilkan daftar abu-abu).
class BarisTiangC4A {
  const BarisTiangC4A(this.tiang, {this.bisa = true, this.alasan = ''});
  final TiangDekat tiang;
  final bool bisa;
  final String alasan;
}

/// SEMUA tiang berkoordinat di sekitar titik (untuk radar + kelompok penyulang + daftar "tidak bisa dipilih"):
/// bisa dipilih dulu (urut terdekat), sesudah itu yang tidak bisa (alasan: belum terverifikasi / di luar radius).
List<BarisTiangC4A> tiangSekitarC4A(Iterable<CalonTiangC4A> calon,
    {required double lat, required double lng, double radiusM = radiusTiangC4A}) {
  final bisa = <BarisTiangC4A>[];
  final tidak = <BarisTiangC4A>[];
  for (final t in calon) {
    final tLat = t.lat, tLng = t.lng;
    if (tLat == null || tLng == null) continue;
    if (tLat.abs() < 0.000001 && tLng.abs() < 0.000001) continue;
    final j = jarakMeterC4A(lat, lng, tLat, tLng);
    final dekat = _dekat(t, tLat, tLng, j);
    if (t.status != 'TERVERIFIKASI') {
      tidak.add(BarisTiangC4A(dekat, bisa: false, alasan: 'belum terverifikasi'));
    } else if (j > radiusM) {
      tidak.add(BarisTiangC4A(dekat, bisa: false, alasan: 'di luar radius ${radiusM.round()} m'));
    } else {
      bisa.add(BarisTiangC4A(dekat));
    }
  }
  bisa.sort((a, b) => a.tiang.jarakM.compareTo(b.tiang.jarakM));
  tidak.sort((a, b) => a.tiang.jarakM.compareTo(b.tiang.jarakM));
  return [...bisa, ...tidak];
}

/// Kelompok per penyulang terdaftar (mockup: "Penyulang X · n tiang"); tiang 2 penyulang muncul di keduanya,
/// penyulang laporan selalu paling atas, sisanya urut abjad. Tiang tanpa penyulang tidak masuk kelompok mana pun.
List<({String penyulang, List<TiangDekat> tiang})> kelompokPenyulangC4A(Iterable<TiangDekat> tiang,
    {String penyulangLaporan = ''}) {
  final peta = <String, List<TiangDekat>>{};
  for (final t in tiang) {
    for (final p in t.daftarPenyulang) {
      (peta[p] ??= <TiangDekat>[]).add(t);
    }
  }
  final kunci = peta.keys.toList()
    ..sort((a, b) {
      final aLap = a == penyulangLaporan, bLap = b == penyulangLaporan;
      if (aLap != bLap) return aLap ? -1 : 1;
      return a.toLowerCase().compareTo(b.toLowerCase());
    });
  return [for (final p in kunci) (penyulang: p, tiang: peta[p]!)];
}

/// Satu titik pada radar mockup: posisi persen (0–100) dari pusat; [bisa] = boleh diketuk.
class TitikRadarC4A {
  const TitikRadarC4A({required this.tiang, required this.x, required this.y, required this.bisa});
  final TiangDekat tiang;
  final double x, y;
  final bool bisa;
}

/// Sebaran radar langkah 1: tiang dipetakan menurut arah + jarak (utara di atas) ke kotak persen; tiang di luar
/// radius menempel di tepi lingkaran (tetap tampil, tetapi mati).
List<TitikRadarC4A> sebaranRadarC4A(List<BarisTiangC4A> semua,
    {required double lat, required double lng, double radiusM = radiusTiangC4A}) {
  final hasil = <TitikRadarC4A>[];
  const meterPerLat = 111320.0;
  final meterPerLng = 111320.0 * math.cos(lat * math.pi / 180);
  for (final b in semua) {
    final dLat = (b.tiang.lat - lat) * meterPerLat;
    final dLng = (b.tiang.lng - lng) * (meterPerLng.abs() < 1 ? 1 : meterPerLng);
    final rMeter = math.sqrt(dLat * dLat + dLng * dLng);
    final sudut = math.atan2(dLng, dLat); // 0 = utara
    final r = radiusM <= 0 ? 0.0 : (rMeter / radiusM).clamp(0.0, 1.0);
    final x = 50 + 44 * r * math.sin(sudut);
    final y = 50 - 44 * r * math.cos(sudut);
    hasil.add(TitikRadarC4A(tiang: b.tiang, x: x, y: y, bisa: b.bisa));
  }
  return hasil;
}

/// "18 m" / "1,2 km" (desimal koma seperti salinan UI lain).
String teksJarakC4A(double meter) {
  if (!meter.isFinite || meter < 0) return '-';
  if (meter < 1000) return '${meter.round()} m';
  final km = meter / 1000;
  return '${km.toStringAsFixed(1).replaceAll('.', ',')} km';
}
