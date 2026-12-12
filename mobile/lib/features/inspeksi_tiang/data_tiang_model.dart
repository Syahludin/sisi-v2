/// Bagian "1 Data Tiang" di layar inspeksi tiang (spec realisasi-tiang, satu layar + v15/v19-8): keadaan data tiang, kunci Papan Periksa,
/// dan tombol yang tampil. Murni Dart (diuji di test/data_tiang_test.dart).
library;

import '../tiang/tiang_model.dart';

enum KeadaanDataTiang {
  /// Belum ada data (BELUM / PERLU_PERBAIKAN tanpa draf): form data awal wajib diisi, Papan Periksa terkunci.
  belumAda,

  /// Data awal tersimpan di HP, belum diterima server (menunggu sinyal): Papan Periksa boleh diisi.
  drafDiHp,

  /// Data di HP ditolak server karena server sudah berubah (tiang sudah terverifikasi / data awal rekan): tertahan, Pilih Data yang Dipakai.
  tertahan,

  /// DATA_AWAL menunggu admin. Pengirim yang sama masih boleh mengubah data awalnya.
  menungguVerifikasi,

  /// TERVERIFIKASI: baca saja + Ada Perubahan Data (usulan).
  terverifikasi,

  /// TERVERIFIKASI / DATA_AWAL dengan usulan perubahan menunggu admin (data lama tetap berlaku).
  usulanMenunggu,
}

/// Keadaan Data Tiang untuk [t] (tiang dari server, bertanda draf oleh TiangRepository: draf / drafJenis / drafPesan) dan akun [userId].
/// Tertahan = data awal di HP ditolak karena server sudah berubah: tiang sudah terverifikasi, atau data awal milik petugas lain.
KeadaanDataTiang keadaanDataTiang(Tiang t, String userId) {
  final draf = t.draf, jenis = t.teks('drafJenis');
  // status server asli (tiang bertanda draf data awal memakai tampilan isian HP)
  final server = t.teks('statusServer').isNotEmpty ? t.teks('statusServer') : t.status;
  final olehServer = t.d.containsKey('dataAwalOlehServer') ? t.teks('dataAwalOlehServer') : t.teks('dataAwalOleh');
  if (draf == 'perluDiperbaiki' && jenis == 'TIANG_AWAL' && (server == 'TERVERIFIKASI' || (server == 'DATA_AWAL' && olehServer != userId))) {
    return KeadaanDataTiang.tertahan;
  }
  if (t.usulan != null || jenis == 'TIANG_USULAN') return KeadaanDataTiang.usulanMenunggu;
  if (server == 'TERVERIFIKASI') return KeadaanDataTiang.terverifikasi;
  if (draf.isNotEmpty && jenis == 'TIANG_AWAL') return draf == 'perluDiperbaiki' ? KeadaanDataTiang.belumAda : KeadaanDataTiang.drafDiHp;
  if (server == 'DATA_AWAL') return KeadaanDataTiang.menungguVerifikasi;
  return KeadaanDataTiang.belumAda;
}

/// Papan Periksa Tier 1 terbuka bila data tiang sudah ada (di server atau di HP). Tertahan tetap boleh: hasil inspeksi masuk server,
/// data tiang tertahan di HP (Ketua 2 Des 2026).
bool papanTerbuka(KeadaanDataTiang k) => k != KeadaanDataTiang.belumAda;

/// Tier 2: 6 Des 2026 (Ketua) boleh langsung diisi tanpa Data Tiang awal (penyulang dipilih di layar Tier 2); Data Tiang tetap dibaca saja.
bool tier2Boleh(Tiang t) => true;

/// Tombol di kartu Data Tiang (Tier 1). Tier 2: tidak ada tombol.
({bool isi, bool ubahAwal, bool usulan, bool pilihData}) tombolDataTiang(Tiang t, String userId, {required bool tier2}) {
  if (tier2) return (isi: false, ubahAwal: false, usulan: false, pilihData: false);
  final k = keadaanDataTiang(t, userId);
  return (
    isi: k == KeadaanDataTiang.belumAda,
    // pengirim yang sama masih boleh mengubah data awalnya; draf di HP boleh dibuka lagi
    ubahAwal: k == KeadaanDataTiang.drafDiHp ||
        (k == KeadaanDataTiang.menungguVerifikasi && (t.d.containsKey('dataAwalOlehServer') ? t.teks('dataAwalOlehServer') : t.teks('dataAwalOleh')) == userId),
    usulan: k == KeadaanDataTiang.terverifikasi || k == KeadaanDataTiang.usulanMenunggu,
    pilihData: k == KeadaanDataTiang.tertahan,
  );
}

/// Ringkasan judul kartu (tertutup): "Beton · 12 Meter 200 daN".
String ringkasDataTiang(Tiang t) {
  String rapi(String s) => s.isEmpty ? '' : s[0].toUpperCase() + s.substring(1).toLowerCase();
  final jenis = t.teks('jenisTiang').isNotEmpty ? t.teks('jenisTiang') : t.teks('jenisTiangAset');
  final ukuran = t.teks('ukuranTiang').isNotEmpty ? t.teks('ukuranTiang') : t.teks('ukuranTiangAset');
  return [rapi(jenis), ukuran].where((x) => x.isNotEmpty).join(' · ');
}

/// Penyulang yang bisa dipilih untuk inspeksi: penyulang terdaftar tiang (dari server atau draf HP).
List<String> penyulangInspeksi(Tiang t) => t.daftarPenyulang;

// ------------------------------
// 11 Des 2026 (Ketua): Tier 1 tiang TERVERIFIKASI = kartu History Tiang (foto lama pembanding + foto terbaru wajib) + cek Sama / Tidak sama
// per komponen Data Tiang. Komponen yang Tidak sama dikirim sebagai USULAN (kirimUsulanTiang, data lama berlaku sampai admin menyetujui);
// foto terbaru menggantikan acuan foto di data tiang (kirimFotoTiangPetugas). Rancangan: docs/superpowers/specs/ (2026-12-11, inspeksi tiang terverifikasi)
// ------------------------------

/// Cara kartu awal layar Inspeksi Tiang (sebelum kartu Data Inspeksi) untuk satu tiang pada Tier 1.
enum ModeAwalInspeksi {
  /// Alur lama: kartu Data Tiang (form data awal / usulan lewat layar form).
  lama,

  /// Tiang TERVERIFIKASI: kartu 1 History Tiang + kartu 2 Data Tiang (Sama / Tidak sama); Data Inspeksi = kartu 3.
  terverifikasi,

  /// Tiang belum bernomor data (belum ada data tiang): kartu 1 Foto & Titik Tiang; Data Inspeksi = kartu 2.
  fotoTitik,
}

/// Mode kartu awal. [alurBaru] = layar punya repositori + pilihan (uji lama tanpa keduanya tetap alur lama); [tier1] = hanya Tier 1.
ModeAwalInspeksi modeAwalInspeksi(Tiang t, String userId, {required bool alurBaru, bool tier1 = true}) {
  if (!alurBaru || !tier1) return ModeAwalInspeksi.lama;
  if (t.terkunci && t.draf.isEmpty) return ModeAwalInspeksi.terverifikasi;
  if (keadaanDataTiang(t, userId) == KeadaanDataTiang.belumAda && t.draf.isEmpty) return ModeAwalInspeksi.fotoTitik;
  return ModeAwalInspeksi.lama;
}

/// Slot foto yang wajib diganti pada Tier 1 (kunci kiriman server: TIANG = Full Tiang, KEPALA = Konstruksi).
const slotFotoTerbaru = ['TIANG', 'KEPALA'];

bool fotoTerbaruLengkap(Map<String, String> foto) => slotFotoTerbaru.every((s) => (foto[s] ?? '').isNotEmpty);

/// Komponen Data Tiang yang dicek petugas (urutan kartu).
enum KomponenCek { fisik, ukuran, sisi, peralatanTiang, penyulang, peralatanPenyulang }

String labelKomponenCek(KomponenCek k) => switch (k) {
      KomponenCek.fisik => 'Fisik Tiang',
      KomponenCek.ukuran => 'Ukuran Tiang',
      KomponenCek.sisi => 'Sisi Tiang',
      KomponenCek.peralatanTiang => 'Peralatan di Tiang',
      KomponenCek.penyulang => 'Jumlah Penyulang',
      KomponenCek.peralatanPenyulang => 'Peralatan di Penyulang',
    };

/// Isian cek Sama / Tidak sama satu tiang terverifikasi. Menyimpan salinan isian tiang ([isian], mode usulan); jawaban Sama memulihkan nilai
/// asli komponen itu, jawaban Tidak sama membiarkan petugas mengubahnya. Murni Dart (diuji di test/cek_data_tiang_test.dart).
class CekDataTiang {
  CekDataTiang(this.tiang, {this.pilihan}) : isian = IsianTiang(tiang, usulan: true);

  final Tiang tiang;
  final PilihanTiang? pilihan;

  /// Isian yang diubah petugas; hasilnya menjadi payload usulan.
  final IsianTiang isian;
  final Map<KomponenCek, bool> _jawab = {};

  /// Catatan Perubahan (= alasan usulan); wajib bila ada komponen Tidak sama.
  String catatan = '';

  /// true = Sama, false = Tidak sama, null = belum dijawab.
  bool? jawaban(KomponenCek k) => _jawab[k];

  int get belumDijawab => KomponenCek.values.where((k) => !_jawab.containsKey(k)).length;
  bool get adaPerubahan => _jawab.values.any((sama) => !sama);
  bool get catatanKurang => adaPerubahan && catatan.trim().isEmpty;
  bool get lengkap => belumDijawab == 0 && !catatanKurang;

  /// Nama bagian yang belum lengkap (untuk pesan simpan).
  List<String> get kurang => [
        for (final k in KomponenCek.values)
          if (!_jawab.containsKey(k)) labelKomponenCek(k),
        if (catatanKurang) 'Catatan Perubahan',
      ];

  void jawab(KomponenCek k, bool sama) {
    _jawab[k] = sama;
    if (sama) _pulihkan(k);
  }

  /// Kembalikan nilai asli komponen [k] (jawaban berubah dari Tidak sama ke Sama).
  void _pulihkan(KomponenCek k) {
    final asli = IsianTiang(tiang, usulan: true);
    switch (k) {
      case KomponenCek.fisik:
        isian.jenis = asli.jenis;
      case KomponenCek.ukuran:
        isian.ukuran = asli.ukuran;
      case KomponenCek.sisi:
        isian.sisiJalan = asli.sisiJalan;
      case KomponenCek.peralatanTiang:
        isian.peralatan = [...asli.peralatan];
        isian.peralatanKeterangan = asli.peralatanKeterangan;
      case KomponenCek.penyulang:
        // rincian penyulang kembali ke data tiang; peralatan penyulang tidak ikut (komponen sendiri)
        final alat = [for (final s in isian.sirkuit) (List<String>.of(s.peralatan), s.peralatanKeterangan)];
        isian.sirkuit = asli.sirkuit;
        if (_jawab[KomponenCek.peralatanPenyulang] != true) {
          for (var i = 0; i < isian.sirkuit.length && i < alat.length; i++) {
            isian.sirkuit[i].peralatan = alat[i].$1;
            isian.sirkuit[i].peralatanKeterangan = alat[i].$2;
          }
        }
      case KomponenCek.peralatanPenyulang:
        for (var i = 0; i < isian.sirkuit.length; i++) {
          if (i < asli.sirkuit.length) {
            isian.sirkuit[i].peralatan = [...asli.sirkuit[i].peralatan];
            isian.sirkuit[i].peralatanKeterangan = asli.sirkuit[i].peralatanKeterangan;
          } else {
            isian.sirkuit[i].peralatan = [...asli.sirkuit.first.peralatan];
          }
        }
    }
  }

  // ---- ubah isian (dipanggil kartu bila komponen Tidak sama) ----
  void ubahPeralatanTiang(String id, bool pilih) {
    if (pilih) {
      if (isian.peralatan.length < 10 && !isian.peralatan.contains(id)) isian.peralatan.add(id);
    } else {
      isian.peralatan.remove(id);
    }
  }

  void ubahPeralatanSirkuit(int i, String id, bool pilih) {
    if (i < 0 || i >= isian.sirkuit.length) return;
    final l = isian.sirkuit[i].peralatan;
    if (pilih) {
      if (l.length < 10 && !l.contains(id)) l.add(id);
    } else {
      l.remove(id);
    }
  }

  /// Ubah jumlah penyulang (1-3). Penyulang tambahan menyalin data hulu / kabel penyulang pertama (UI tidak menampilkan data tiang hulu,
  /// tetapi server memeriksa kelengkapannya); penyulang, section, segmen, konstruksi, dan peralatan dipilih petugas.
  void jumlahPenyulang(int n) {
    final lama = isian.sirkuit.length;
    isian.aturJumlahSirkuit(n.clamp(1, 3));
    final awal = isian.sirkuit.first;
    for (var i = lama; i < isian.sirkuit.length; i++) {
      final s = isian.sirkuit[i];
      for (final k in const ['indukTiangId', 'indukStatus', 'indukKeterangan', 'peranTitik', 'switchingId', 'switchingKeterangan', 'jenisKabel']) {
        s.t[k] = awal.t[k] ?? '';
      }
      s.indukAsli = awal.indukAsli;
      s.ukuranMm2 = awal.ukuranMm2;
      for (final k in const ['penyulang', 'sectionId', 'segmenId', 'konstruksiId']) {
        s.t[k] = '';   // dipilih petugas (kalau tidak, penyulang kedua kembar dengan yang pertama)
      }
      s.peralatan = [];
      s.peralatanKeterangan = '';
    }
  }

  void pilihPenyulang(int i, String p) {
    final t = isian.sirkuit[i].t;
    if (t['penyulang'] == p) return;
    t['penyulang'] = p;
    t['sectionId'] = '';
    t['segmenId'] = '';
  }

  void pilihSection(int i, String id) {
    final t = isian.sirkuit[i].t;
    t['sectionId'] = id;
    t['segmenId'] = '';
  }

  void pilihSegmen(int i, String id) => isian.sirkuit[i].t['segmenId'] = id;
  void pilihKonstruksi(int i, String id) => isian.sirkuit[i].t['konstruksiId'] = id;

  /// Nilai asli komponen untuk ditampilkan di kartu ("Beton", "12 Meter 200 daN", "GSW, IGSW", "2 penyulang", ...).
  String nilaiAsli(KomponenCek k) {
    final asli = IsianTiang(tiang, usulan: true);
    String rapi(String s) => s.isEmpty ? '-' : s[0].toUpperCase() + s.substring(1).toLowerCase();
    String nama(List<String> ids, String tingkat) {
      final master = [for (final p in pilihan?.peralatan ?? const <Map<String, dynamic>>[]) p];
      final n = [
        for (final id in ids)
          for (final p in master)
            if ('${p['peralatanId']}' == id) '${p['nama'] ?? id}'
      ];
      return n.isEmpty ? (ids.isEmpty ? '-' : ids.join(', ')) : n.join(', ');
    }

    return switch (k) {
      KomponenCek.fisik => rapi(asli.jenis),
      KomponenCek.ukuran => asli.ukuran.isEmpty ? '-' : asli.ukuran,
      KomponenCek.sisi => rapi(asli.sisiJalan),
      KomponenCek.peralatanTiang => nama(asli.peralatan, 'TIANG'),
      KomponenCek.penyulang => '${asli.sirkuit.length} penyulang',
      KomponenCek.peralatanPenyulang => asli.sirkuit.map((s) => '${s.t['penyulang']}: ${nama(s.peralatan, 'PENYULANG')}').join(' · '),
    };
  }

  /// Payload kirimUsulanTiang; null bila tidak ada komponen Tidak sama. [koordinat] = posisi HP (K2: titik baru ikut usulan bila ada perubahan);
  /// null / kosong = titik tiang dipakai. Selisih dari titik terdaftar melebihi batas = dasar koordinat LAPANGAN (petugas ada di lokasi).
  Map<String, dynamic>? payloadUsulan({String koordinat = '', double? akurasiM}) {
    if (!adaPerubahan) return null;
    isian.alasan = catatan.trim();
    final k = koordinat.trim();
    if (k.isNotEmpty && uraiKoordinat(k) != null) {
      isian.setKoordinat(k, akurasiM: akurasiM);
    } else if (isian.koordinat.trim().isEmpty) {
      final t = tiang;
      if (t.lat != null && t.lng != null) isian.setKoordinat(_teksTitik(t.lat!, t.lng!));
    }
    if (isian.perluDasar) isian.dasarKoordinat = 'LAPANGAN';
    return isian.payload();
  }

  /// Galat isian usulan (kosong = boleh dikirim): memakai aturan form usulan yang sama dengan server.
  Map<String, String> galatIsian(List<String> penyulang) {
    isian.alasan = catatan.trim();
    if (isian.koordinat.trim().isEmpty && tiang.lat != null && tiang.lng != null) isian.setKoordinat(_teksTitik(tiang.lat!, tiang.lng!));
    return isian.cek(penyulang, const {'TIANG', 'KEPALA'});
  }
}

String _teksTitik(double lat, double lng) => '${lat.toStringAsFixed(6)}, ${lng.toStringAsFixed(6)}';
