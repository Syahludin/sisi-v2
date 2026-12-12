/// Km kendaraan (odometer) per Tier Inspeksi Tiang (rilis R1, keputusan Ketua K7, K12-K16). Model murni tanpa Flutter.
/// - Km awal WAJIB di awal (form km, sebelum daftar tiang); km akhir (> km awal) menutup Tier itu dan HARUS pada tanggal (WIB) yang sama
///   dengan km awal (K12). Tidak ada tutup otomatis: baris yang tidak ditutup di harinya hanya menampilkan banner, perbaikannya lewat admin.
/// - Km hanya catatan odometer; panjang realisasi dihitung server dari jarak tiang ke tiang, bukan dari km.
/// - Km awal boleh diubah selama km akhir belum diisi (K14) dan boleh antre saat offline (K16); km akhir harus online.
library;

/// Dua Tier yang punya baris km sendiri (nama sama dengan kolom `tier` server).
const kTierKm = ['Tier 1', 'Tier 2'];

String namaTierKm(String tier) => tier == 'Tier 2' ? 'Tier 2 · ThermoVision' : 'Tier 1 · Visual';

/// Tanggal yyyy-mm-dd menurut WIB (UTC+7), sama dengan `hartekHariIni()` di server.
String tanggalWib([DateTime? sekarang]) {
  final d = (sekarang ?? DateTime.now()).toUtc().add(const Duration(hours: 7));
  return '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
}

/// Angka km dari isian (koma desimal diterima); null = bukan angka.
double? bacaKm(String teks) => double.tryParse(teks.trim().replaceAll(',', '.'));

const _batasKm = 100000;

/// Km awal: kosong / bukan angka / negatif / di atas batas server ditolak. null = sah.
String? cekKmAwal(String awal) {
  if (awal.trim().isEmpty) return 'Km awal wajib diisi.';
  final a = bacaKm(awal);
  if (a == null) return 'Km awal harus berupa angka.';
  if (a < 0) return 'Km tidak boleh negatif.';
  if (a > _batasKm) return 'Km awal terlalu besar.';
  return null;
}

/// Km akhir terhadap km awal tersimpan: kosong / bukan angka / negatif / akhir <= awal ditolak. null = sah.
String? cekKmAkhir(double kmAwal, String akhir) {
  if (akhir.trim().isEmpty) return 'Km akhir wajib diisi.';
  final b = bacaKm(akhir);
  if (b == null) return 'Km akhir harus berupa angka.';
  if (b < 0) return 'Km tidak boleh negatif.';
  if (b > _batasKm) return 'Km akhir terlalu besar.';
  if (b <= kmAwal) return 'Km akhir harus lebih besar dari km awal.';
  return null;
}

