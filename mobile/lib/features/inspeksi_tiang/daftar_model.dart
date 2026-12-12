/// Daftar tiang Inspeksi Tiang (mockup Tim v9-v22): kartu progres, kelompok per penyulang dengan bilah progres, jalur tiang berurutan,
/// tiang "Berikutnya", tanda per tiang, dan warna pin peta. Murni Dart (diuji di test/daftar_inspeksi_test.dart).
library;

import '../tiang/tiang_model.dart';
import 'papan_model.dart';

/// Hasil inspeksi hari ini satu tiang pada satu penyulang.
enum HasilHariIni {
  belum,
  baik,
  temuan,

  /// Tiang tidak ditemukan dan pernah diinspeksi sebelumnya: dihitung (v22-2).
  tidakDitemukan,

  /// Tiang tidak ditemukan tanpa riwayat inspeksi: dicatat, tanda ke admin, TIDAK dihitung (v22-2).
  tidakDihitung,

  /// Hanya Tier 2 tersimpan: tampil "Tier 2 · Tier 1 belum", belum dihitung di progres (v21-I).
  tier2Saja,
}

extension HasilHariIniX on HasilHariIni {
  /// Dihitung "sudah diinspeksi" di progres (Tier 1 tersimpan, atau tidak ditemukan yang dihitung).
  bool get dihitung => this == HasilHariIni.baik || this == HasilHariIni.temuan || this == HasilHariIni.tidakDitemukan;
}

/// Satu tiang pada jalur satu penyulang.
class TiangDaftar {
  TiangDaftar({required this.tiang, required this.penyulang, required this.urutan, required this.cabang, required this.hasil, required this.tanda, this.adaTemuan = false});
  final Tiang tiang;
  final String penyulang;

  /// Nomor jalur (1, 2, 3, ...) dalam penyulang ini.
  int urutan;
  final bool cabang;
  final HasilHariIni hasil;

  /// Paling banyak satu tanda terpenting (v21): tertahan > cek admin > n terbuka > perubahan data > 2 penyulang. '' = tanpa tanda.
  final String tanda;
  bool berikutnya = false;

  /// Ada temuan di tiang ini: hasil hari ini "ada temuan" ATAU masih ada temuan terbuka (belum ditindaklanjuti).
  final bool adaTemuan;

  /// Warna status tiang (6 Des 2026): prioritas merah (ada temuan) > orange (menunggu verifikasi) > abu-abu (belum ada data) > hijau (terverifikasi).
  WarnaTiang get warna => warnaTiang(tiang, adaTemuan: adaTemuan);

  String get nomor => tiang.nomorTiang.isNotEmpty ? tiang.nomorTiang : tiang.nama;
}

class KelompokPenyulang {
  KelompokPenyulang(this.nama, this.tiang, {this.dariKode = false});

  /// Nama penyulang (tiang terverifikasi) atau 3 huruf pertama nomor tiang ([dariKode], tiang belum terverifikasi).
  final String nama;
  final List<TiangDaftar> tiang;
  final bool dariKode;

  Set<String> get idTiang => {for (final t in tiang) t.tiang.id};

  int get total => tiang.length;
  int get diinspeksi => tiang.where((t) => t.hasil.dihitung).length;
  double get progres => total == 0 ? 0 : diinspeksi / total;
  TiangDaftar? get berikutnya => tiang.where((t) => t.berikutnya).firstOrNull;
}

/// Label status verifikasi tiang di daftar (chip pertama).
enum WarnaTiang { merah, orange, abu, hijau }

/// Warna status tiang: prioritas merah (ada temuan) > orange (menunggu verifikasi admin / perubahan menunggu) > abu-abu (belum ada data) > hijau (terverifikasi).
WarnaTiang warnaTiang(Tiang t, {bool adaTemuan = false}) {
  if (adaTemuan) return WarnaTiang.merah;
  final l = labelVerifikasi(t);
  if (l == 'Menunggu verifikasi' || l == 'Perubahan menunggu admin') return WarnaTiang.orange;
  if (l == 'Terverifikasi') return WarnaTiang.hijau;
  return WarnaTiang.abu;
}

String labelVerifikasi(Tiang t) {
  if (t.usulan != null || t.teks('drafJenis') == 'TIANG_USULAN') return 'Perubahan menunggu admin';
  return switch (t.status) {
    'TERVERIFIKASI' => 'Terverifikasi',
    'DATA_AWAL' => 'Menunggu verifikasi',
    _ => t.draf.isNotEmpty ? 'Data di HP' : 'Belum',
  };
}

/// Kelompok daftar satu tiang (R4, 5 Des 2026): tiang terverifikasi admin dan punya penyulang -> nama penyulangnya (satu per penyulang);
/// selain itu -> 3 huruf pertama nomor tiang (BEN0001 -> BEN). Nomor kosong = "Lainnya".
List<String> kelompokTiang(Tiang t) {
  if (t.status == 'TERVERIFIKASI' && t.daftarPenyulang.isNotEmpty) return t.daftarPenyulang;
  return [kodeKelompok(t)];
}

/// 3 huruf pertama nomor tiang (huruf besar); kurang dari 3 huruf dipakai utuh; kosong = "Lainnya".
String kodeKelompok(Tiang t) {
  final n = (t.nomorTiang.isNotEmpty ? t.nomorTiang : t.nama).trim();
  if (n.isEmpty) return 'Lainnya';
  return (n.length < 3 ? n : n.substring(0, 3)).toUpperCase();
}

class DaftarInspeksi {
  /// [tiang] = satu jalur; [harian] = data hari ini; [terbuka] = temuan terbuka tiang-tiang itu; [bersama] = item checklist yang dipakai
  /// bersama semua penyulang (ROW, Akar Merambat, Tiang); [tertahan] = tiang dengan data tertahan di HP (draf ditolak / antrean gagal).
  DaftarInspeksi({
    required List<Tiang> tiang,
    RingkasanHarian? harian,
    List<TemuanTerbuka> terbuka = const [],
    Set<String> bersama = const {},
    Set<String> tertahan = const {},
    // true = server lama: tiang satu penyulang dimuat dari server, kelompok memakai nama penyulang saja
    bool perPenyulang = false,
  }) {
    final perNama = <String, List<Tiang>>{};
    final tanpa = <Tiang>[];
    for (final t in tiang) {
      final p = perPenyulang ? t.daftarPenyulang : kelompokTiang(t);
      if (p.isEmpty) tanpa.add(t);
      for (final x in p) {
        (perNama[x] ??= []).add(t);
      }
    }
    final nama = perNama.keys.toList()..sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase()));
    for (final n in nama) {
      final l = perNama[n]!;
      // jalur hulu-hilir hanya bila semua anggota memang tersirkuit di penyulang itu
      final jalur = l.every((t) => t.sirkuitPenyulang(n) != null);
      if (jalur) {
        kelompok.add(KelompokPenyulang(n, [
          for (final (t, cabang) in _urut(l, n)) _baris(t, n, cabang, harian, terbuka, bersama, tertahan),
        ]));
      } else {
        final urut = [...l]..sort((a, b) => _nomorTiang(a).compareTo(_nomorTiang(b)));
        kelompok.add(KelompokPenyulang(n, [
          for (final t in urut) _baris(t, t.daftarPenyulang.length == 1 ? t.daftarPenyulang.first : '', false, harian, terbuka, bersama, tertahan),
        ], dariKode: true));
      }
    }
    if (tanpa.isNotEmpty) {
      kelompok.add(KelompokPenyulang('', [for (final t in tanpa) _baris(t, '', false, harian, terbuka, bersama, tertahan)]));
    }
    for (final k in kelompok) {
      var no = 0;
      for (final t in k.tiang) {
        t.urutan = ++no;
      }
      k.tiang.where((t) => t.hasil == HasilHariIni.belum).firstOrNull?.berikutnya = true;
    }
    // Semua (5 Des 2026): tiang sekali saja, urut jalur (kode) lalu urut dari server (urut sheet)
    for (final kode in {for (final t in tiang) _kodeJalur(t)}.toList()..sort()) {
      for (final t in tiang) {
        if (_kodeJalur(t) == kode) semuaBaris.add(_baris(t, '', false, harian, terbuka, bersama, tertahan));
      }
    }
    for (var i = 0; i < semuaBaris.length; i++) {
      semuaBaris[i].urutan = i + 1;
    }
    _tiang = {for (final t in tiang) t.id: t};
  }

  final List<KelompokPenyulang> kelompok = [];

  /// Semua tiang (satu baris per tiang) untuk pilihan "Semua" (v29, 5 Des 2026).
  final List<TiangDaftar> semuaBaris = [];
  late final Map<String, Tiang> _tiang;

  static String _nomorTiang(Tiang t) => t.nomorTiang.isNotEmpty ? t.nomorTiang : t.nama;

  static String _kodeJalur(Tiang t) => t.teks('kode').isEmpty ? 'LAINNYA' : t.teks('kode');

  /// Progres dihitung per penyulang: tiang 2 penyulang dihitung 2 (v14-6).
  int get total => kelompok.where((k) => k.nama.isNotEmpty).fold(0, (a, k) => a + k.total);
  int get diinspeksi => kelompok.where((k) => k.nama.isNotEmpty).fold(0, (a, k) => a + k.diinspeksi);
  int get denganTemuan => kelompok.fold(0, (a, k) => a + k.tiang.where((t) => t.hasil == HasilHariIni.temuan).length);

  /// Tiang (unik) yang belum terverifikasi.
  int get perluVerifikasi => _tiang.values.where((t) => t.status != 'TERVERIFIKASI').length;

  /// Peta v29: semua tiang yang berkoordinat, terverifikasi dan belum (aturan v14-3 digantikan); tanpa koordinat = tidakDiPeta.
  late final List<Tiang> tiangPeta = [for (final t in _tiang.values) if (titikTiang(t) != null) t];
  int get tidakDiPeta => _tiang.length - tiangPeta.length;

  /// Warna pin satu tiang dari hasil seluruh penyulangnya: temuan > tidak ditemukan > baik (semua dihitung) > belum.
  /// Dihitung sekali (peta memanggilnya untuk ribuan tiang; versi lama memindai seluruh kelompok tiap panggilan = O(n^2)).
  late final Map<String, HasilHariIni> _hasilPin = () {
    final per = <String, List<HasilHariIni>>{};
    for (final k in kelompok) {
      for (final t in k.tiang) {
        (per[t.tiang.id] ??= []).add(t.hasil);
      }
    }
    return {
      for (final e in per.entries)
        e.key: e.value.contains(HasilHariIni.temuan)
            ? HasilHariIni.temuan
            : e.value.any((x) => x == HasilHariIni.tidakDitemukan || x == HasilHariIni.tidakDihitung)
                ? HasilHariIni.tidakDitemukan
                : e.value.every((x) => x == HasilHariIni.baik)
                    ? HasilHariIni.baik
                    : HasilHariIni.belum,
    };
  }();

  HasilHariIni hasilTiang(String tiangId) => _hasilPin[tiangId] ?? HasilHariIni.belum;

  /// Warna status tiang untuk pin peta: ada temuan di salah satu penyulangnya = merah; selain itu menurut status verifikasi.
  late final Map<String, WarnaTiang> _warnaPin = () {
    final m = <String, WarnaTiang>{};
    for (final k in kelompok) {
      for (final t in k.tiang) {
        final lama = m[t.tiang.id];
        m[t.tiang.id] = lama == WarnaTiang.merah || t.adaTemuan ? WarnaTiang.merah : t.warna;
      }
    }
    return m;
  }();

  WarnaTiang warnaPin(Tiang t) => _warnaPin[t.id] ?? warnaTiang(t);

  /// Saring kelompok menurut penyulang terpilih (null = semua).
  List<KelompokPenyulang> saring(String? penyulang) => penyulang == null ? kelompok : [for (final k in kelompok) if (k.nama == penyulang) k];

  /// Urutan jalur hulu -> hilir dalam satu penyulang menurut induk sirkuit penyulang itu (cabang sesudah lanjutan utama).
  static List<(Tiang, bool)> _urut(List<Tiang> l, String penyulang) {
    final ada = {for (final t in l) t.id: t};
    String induk(Tiang t) => t.sirkuitPenyulang(penyulang)?.induk ?? '';
    final anak = <String, List<Tiang>>{};
    for (final t in l) {
      final i = induk(t);
      if (i.isNotEmpty && ada.containsKey(i) && i != t.id) (anak[i] ??= []).add(t);
    }
    for (final a in anak.values) {
      a.sort((x, y) => x.nama.compareTo(y.nama));
    }
    final akar = [for (final t in l) if (induk(t).isEmpty || !ada.containsKey(induk(t)) || induk(t) == t.id) t]..sort((x, y) => x.nama.compareTo(y.nama));
    final hasil = <(Tiang, bool)>[];
    final lihat = <String>{};
    void jalan(Tiang t, bool cabang) {
      if (!lihat.add(t.id)) return;
      hasil.add((t, cabang));
      final a = anak[t.id] ?? const <Tiang>[];
      for (var i = 0; i < a.length; i++) {
        jalan(a[i], i > 0); // anak pertama = lanjutan jalur, anak berikutnya = cabang
      }
    }

    for (final t in akar) {
      jalan(t, false);
    }
    for (final t in l) {
      if (!lihat.contains(t.id)) jalan(t, false); // siklus induk: tetap tampil
    }
    return hasil;
  }

  static TiangDaftar _baris(Tiang t, String penyulang, bool cabang, RingkasanHarian? h, List<TemuanTerbuka> terbuka, Set<String> bersama, Set<String> tertahan) {
    var hasil = HasilHariIni.belum;
    if (h != null) {
      final t1 = h.tiangTersimpan(t.id, penyulang, '1');
      final td = h.baris.where((b) => '${b['tiangId']}' == t.id && '${b['hasil']}' == 'TIDAK_DITEMUKAN' && ('${b['penyulang']}' == penyulang || penyulang.isEmpty)).firstOrNull;
      if (td != null) {
        hasil = td['dihitung'] == false ? HasilHariIni.tidakDihitung : HasilHariIni.tidakDitemukan;
      } else if (t1 != null) {
        hasil = '${t1['hasil']}' == 'PERLU_PERBAIKAN' || '${t1['adaTemuan']}' == 'YA' ? HasilHariIni.temuan : HasilHariIni.baik;
      } else if (h.tiangTersimpan(t.id, penyulang, '2') != null) {
        hasil = HasilHariIni.tier2Saja;
      }
    }
    // baris "Semua" (penyulang kosong) menghitung temuan terbuka dari semua penyulang tiang itu
    final nTerbuka = terbuka.where((x) => x.tiangId == t.id && (penyulang.isEmpty || x.penyulang == penyulang || bersama.contains(x.itemId))).length;
    final String tanda;
    if (tertahan.contains(t.id) || t.draf == 'perluDiperbaiki') {
      tanda = 'Tertahan di HP';
    } else if (t.perluCekLapangan) {
      tanda = 'Cek admin';
    } else if (nTerbuka > 0) {
      tanda = '$nTerbuka terbuka';
    } else if (t.usulan != null) {
      tanda = 'Ada perubahan data';
    } else if (t.daftarPenyulang.length > 1) {
      tanda = '${t.daftarPenyulang.length} penyulang';
    } else {
      tanda = '';
    }
    return TiangDaftar(tiang: t, penyulang: penyulang, urutan: 0, cabang: cabang, hasil: hasil, tanda: tanda, adaTemuan: hasil == HasilHariIni.temuan || nTerbuka > 0);
  }
}

/// 6 Des 2026 (Ketua): koordinat kiriman inspeksi = koordinat data verifikasi tiang (lapangan, selain itu terdaftar), petugas tidak mengambil GPS lagi.
/// null = tiang tanpa koordinat sama sekali -> pemanggil mengambil GPS. sumber: GPS (hasil verifikasi lapangan) / ASET (koordinat terdaftar).
({String koordinat, double? akurasiM, String sumber})? koordinatDariTiang(Tiang t) {
  final k = titikTiang(t);
  if (k == null) return null;
  return (koordinat: teksKoordinat(k.$1, k.$2), akurasiM: null, sumber: t.lat != null && t.lng != null ? 'GPS' : 'ASET');
}

/// Titik tiang untuk peta: koordinat lapangan, selain itu koordinat terdaftar. null = tanpa koordinat.
(double, double)? titikTiang(Tiang t) {
  if (t.lat != null && t.lng != null) return (t.lat!, t.lng!);
  if (t.latAset != null && t.lngAset != null) return (t.latAset!, t.lngAset!);
  return null;
}
