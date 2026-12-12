/// Layar "Pilih Data yang Dipakai" (Ketua 2 Des 2026): data tiang yang tertahan di HP karena server sudah berubah dibandingkan per kolom
/// dengan data server; pilihan petugas dikirim sebagai USULAN ke admin (kirimUsulanTiang), kedua versi tercatat di catatan perubahan.
/// Murni Dart (diuji di test/pilih_data_test.dart).
library;

import 'dart:convert';

/// Kolom yang dibandingkan (urutan tampil). 'sirkuit' = Penyulang & Peralatan (satu blok, v17).
const kolomBandingTiang = [
  ('koordinat', 'Koordinat'),
  ('jenisTiang', 'Fisik Tiang'),
  ('ukuranTiang', 'Ukuran Tiang'),
  ('sisiJalan', 'Sisi Jalan'),
  ('peralatan', 'Peralatan di Tiang'),
  ('sirkuit', 'Penyulang & Peralatan'),
];

class BarisBanding {
  BarisBanding({required this.kunci, required this.label, required this.hp, required this.server, required this.teksHp, required this.teksServer});
  final String kunci, label, teksHp, teksServer;
  final Object? hp, server;

  /// true = isian HP dipakai (bawaan: HP, karena itulah yang dicatat petugas di lapangan).
  bool pakaiHp = true;
}

Object? _norm(Object? v) {
  if (v is Map) {
    final k = v.keys.map((e) => '$e').toList()..sort();
    return {for (final x in k) x: _norm(v[x])};
  }
  if (v is List) return [for (final x in v) _norm(x)];
  if (v is String) return v.trim();
  return v;
}

bool _sama(Object? a, Object? b) => jsonEncode(_norm(a)) == jsonEncode(_norm(b));

/// Teks tampil satu nilai. [namaAlat] = id peralatan -> nama.
String teksNilaiTiang(String kunci, Object? v, {Map<String, String> namaAlat = const {}}) {
  if (v == null || (v is String && v.trim().isEmpty) || (v is List && v.isEmpty)) return '-';
  if (kunci == 'peralatan' && v is List) return [for (final x in v) namaAlat['$x'] ?? '$x'].join(', ');
  if (kunci == 'sirkuit' && v is List) {
    return [
      for (final s in v.whereType<Map<dynamic, dynamic>>())
        [
          '${s['penyulang'] ?? '-'}',
          if ('${s['posisi'] ?? ''}'.isNotEmpty) '${s['posisi']}',
          if (s['peralatan'] is List && (s['peralatan'] as List).isNotEmpty) 'alat: ${[for (final x in s['peralatan'] as List) namaAlat['$x'] ?? '$x'].join(', ')}',
        ].join(' · '),
    ].join('\n');
  }
  return '$v';
}

/// Baris yang BERBEDA antara isian HP [hp] dan data server [server] (bentuk payload simpan tiang). Kolom sama tidak ditampilkan.
List<BarisBanding> bandingDataTiang(Map<String, dynamic> hp, Map<String, dynamic> server, {Map<String, String> namaAlat = const {}}) => [
      for (final (k, label) in kolomBandingTiang)
        if (!_sama(hp[k], server[k]))
          BarisBanding(
              kunci: k,
              label: label,
              hp: hp[k],
              server: server[k],
              teksHp: teksNilaiTiang(k, hp[k], namaAlat: namaAlat),
              teksServer: teksNilaiTiang(k, server[k], namaAlat: namaAlat)),
    ];

/// Isian usulan: data server + kolom yang dipilih dari HP. Kunci lain (dasarKoordinat, akurasi, sumber) ikut versi koordinat yang dipakai.
Map<String, dynamic> gabungDataTiang(Map<String, dynamic> hp, Map<String, dynamic> server, List<BarisBanding> baris) {
  final o = Map<String, dynamic>.from(server);
  for (final b in baris) {
    if (!b.pakaiHp) continue;
    if (b.hp == null) {
      o.remove(b.kunci);
    } else {
      o[b.kunci] = b.hp;
    }
    if (b.kunci == 'koordinat') {
      for (final k in const ['dasarKoordinat', 'sumberKoordinat', 'akurasiM']) {
        if (hp.containsKey(k)) {
          o[k] = hp[k];
        } else {
          o.remove(k);
        }
      }
    }
  }
  return o;
}

/// Ringkasan versi HP untuk catatan perubahan server (kolom versiHp, maks 2000 karakter).
String ringkasVersiHp(List<BarisBanding> baris) {
  final s = [for (final b in baris) '${b.label}: HP ${b.teksHp.replaceAll('\n', '; ')} | server ${b.teksServer.replaceAll('\n', '; ')} -> ${b.pakaiHp ? 'HP' : 'server'}'].join(' || ');
  return s.length > 2000 ? s.substring(0, 2000) : s;
}

/// Masih ada yang memakai versi HP (kalau semua memilih server, tidak ada usulan yang perlu dikirim).
bool adaPilihanHp(List<BarisBanding> baris) => baris.any((b) => b.pakaiHp);
