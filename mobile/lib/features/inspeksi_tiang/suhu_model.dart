/// Tier 2 (ThermoVision) satu tiang: titik ukur suhu per fasa, selisih terhadap acuan, status menurut batas master.
/// Murni Dart. Server menghitung ulang dT dan status dari master `db_Batas_Suhu`; hitungan di sini hanya untuk tampilan dan validasi awal.
library;

const komponenSuhu = ['ISOLATOR', 'ARRESTER', 'SWITCHING', 'SAMBUNGAN', 'JOINT'];
const fasaSuhu = ['R', 'S', 'T'];

String _t(Object? v) => v == null ? '' : v.toString().trim();

/// Batas selisih suhu satu komponen (dari `batasSuhu` master).
class BatasKomponen {
  BatasKomponen(Map<String, dynamic> j)
      : komponen = _t(j['komponen']),
        nama = _t(j['nama']),
        perluPeralatan = _t(j['perluPeralatan']),
        waspada = (j['dtWaspadaC'] as num?)?.toDouble() ?? 10,
        kritis = (j['dtKritisC'] as num?)?.toDouble() ?? 25;
  final String komponen, nama, perluPeralatan;
  final double waspada, kritis;

  String status(double dt) => dt >= kritis ? 'KRITIS' : (dt >= waspada ? 'WASPADA' : 'NORMAL');
}

/// Satu titik ukur. Sambungan di tiang dan joint di gawang boleh lebih dari satu titik per fasa (v19-3).
class TitikSuhu {
  TitikSuhu({this.komponen = 'ISOLATOR', this.lokasi = 'TIANG', this.fasa = 'R', this.suhuC, this.acuanC, this.sumberAcuan = 'FASA_LAIN'});
  String komponen, lokasi, fasa, sumberAcuan;
  double? suhuC, acuanC;
  String jenisSambunganId = '', gawangDari = '', gawangKe = '', keterangan = '', titikSama = '';

  /// Foto termal titik ini (berkas di HP); wajib bila WASPADA / KRITIS, dikirim menyusul data (aturan H4).
  String fotoPath = '';

  /// Foto termal titik ini sudah ada di server (isian tersimpan dimuat); foto baru tidak wajib.
  bool fotoServer = false;

  String get lokasiKirim => komponen == 'JOINT' ? 'GAWANG' : 'TIANG';

  /// Identitas titik di server (sama dengan tiangInsKunciTitik): kunci foto termal yang menyusul.
  Map<String, dynamic> get titikServer => {
        'komponen': komponen,
        'lokasi': lokasiKirim,
        'fasa': fasa,
        'jenisSambunganId': sambungan ? jenisSambunganId : '',
        'gawangDari': gawangDari,
        'gawangKe': gawangKe,
        'titikKe': titikKe,
      };
  double? jarakDariTiangM;
  int titikKe = 1;

  /// Nomor grup kartu sambungan (0 = bukan bagian kartu sambungan); satu kartu = satu titik fisik dengan fasa R / S / T.
  int grup = 0;

  bool get sambungan => komponen == 'SAMBUNGAN' || komponen == 'JOINT';
  double? get dt => suhuC == null || acuanC == null ? null : double.parse((suhuC! - acuanC!).toStringAsFixed(1));
}

/// Satu kartu sambungan / joint (mockup `kartuSamb`): isian bersama untuk semua fasa di titik fisik yang sama.
class GrupSambungan {
  GrupSambungan(this.id, this.komponen);
  final int id;
  final String komponen;
  String jenisSambunganId = '', gawangDari = '', gawangKe = '';
  double? jarakM;

  /// Acuan ΔT bila hanya satu fasa: suhu konduktor di dekat sambungan.
  double? acuanKonduktorC;

  bool get joint => komponen == 'JOINT';
}

class PapanSuhu {
  PapanSuhu({required List<Map<String, dynamic>> batas, this.peralatanPenyulang = const {}})
      : batas = {for (final b in batas.map(BatasKomponen.new)) b.komponen: b};
  final Map<String, BatasKomponen> batas;
  final Set<String> peralatanPenyulang;
  final List<TitikSuhu> titik = [];
  final List<GrupSambungan> grupSamb = [];
  int _grupBerikut = 0;

  /// Beban saat ukur (A, opsional) dan penanda "tidak ada titik sambungan di tiang maupun gawangnya" (mockup).
  double? bebanA;
  bool tanpaSambungan = false;

  /// Komponen opsional (Arrester / Switching) yang tombolnya dinyalakan petugas (v15: bawaan mati).
  final Set<String> diaktifkan = {};

  /// Komponen ber-`perluPeralatan` (tombol on/off di layar).
  List<String> get opsional => [for (final k in komponenSuhu) if (batas.containsKey(k) && batas[k]!.perluPeralatan.isNotEmpty) k];

  /// Peralatan komponen [k] tercatat di data tiang penyulang ini (keterangan "tercatat di data tiang", v15 / v17).
  bool tercatat(String k) {
    final p = batas[k]?.perluPeralatan ?? '';
    return p.isNotEmpty && peralatanPenyulang.any((x) => x.toLowerCase() == p.toLowerCase());
  }

  /// Nyalakan / matikan komponen opsional; titik komponen yang dimatikan ikut dibuang.
  void aktifkan(String k, bool nyala) {
    if (nyala) {
      diaktifkan.add(k);
      if (komponenKartu.contains(k)) siapkanKomponen(k);
    } else {
      diaktifkan.remove(k);
      titik.removeWhere((t) => t.komponen == k);
      _nomori();
    }
  }

  /// Komponen yang boleh diukur: tanpa `perluPeralatan` selalu; Arrester / Switching bila tombolnya dinyalakan (v15).
  List<String> get komponen => [
        for (final k in komponenSuhu)
          if (batas.containsKey(k) && (batas[k]!.perluPeralatan.isEmpty || diaktifkan.contains(k))) k
      ];

  TitikSuhu tambah() {
    final t = TitikSuhu(komponen: komponen.isEmpty ? 'ISOLATOR' : komponen.first);
    titik.add(t);
    _nomori();
    return t;
  }

  void hapus(TitikSuhu t) {
    titik.remove(t);
    _nomori();
  }

  /// Joint / sambungan pada fasa + jenis + lokasi yang sama diberi nomor titik ke-1, 2, ...
  void _nomori() {
    final hitung = <String, int>{};
    for (final t in titik) {
      final k = '${t.komponen}|${t.lokasi}|${t.fasa}|${t.jenisSambunganId}|${t.gawangDari}|${t.gawangKe}';
      t.titikKe = hitung[k] = (hitung[k] ?? 0) + 1;
    }
  }

  void ubah() {
    _sinkronGrup();
    _nomori();
  }

  /// Kartu sambungan baru: Sambungan di tiang langsung berfasa R / S / T; Joint di gawang mulai tanpa fasa (petugas memilih).
  GrupSambungan tambahSambungan(String komponen) {
    final g = GrupSambungan(++_grupBerikut, komponen);
    grupSamb.add(g);
    tanpaSambungan = false;
    if (!g.joint) {
      for (final f in fasaSuhu) {
        titik.add(TitikSuhu(komponen: komponen, fasa: f)..grup = g.id);
      }
    }
    _sinkronGrup();
    _nomori();
    return g;
  }

  List<TitikSuhu> titikGrup(GrupSambungan g) => [for (final t in titik) if (t.grup == g.id) t];

  void hapusGrup(GrupSambungan g) {
    titik.removeWhere((t) => t.grup == g.id);
    grupSamb.remove(g);
    _nomori();
  }

  /// Pilih / lepas fasa pada kartu sambungan; urutan titik tetap R, S, T.
  void toggleFasaGrup(GrupSambungan g, String f) {
    final ada = titik.where((t) => t.grup == g.id && t.fasa == f).firstOrNull;
    if (ada != null) {
      titik.remove(ada);
    } else {
      final baru = TitikSuhu(komponen: g.komponen, fasa: f)..grup = g.id;
      var sisip = titik.length;
      for (var i = 0; i < titik.length; i++) {
        if (titik[i].grup == g.id && fasaSuhu.indexOf(titik[i].fasa) > fasaSuhu.indexOf(f)) {
          sisip = i;
          break;
        }
      }
      if (sisip == titik.length) {
        final akhir = titik.lastIndexWhere((t) => t.grup == g.id);
        sisip = akhir == -1 ? titik.length : akhir + 1;
      }
      titik.insert(sisip, baru);
    }
    _sinkronGrup();
    _nomori();
  }

  /// Isian bersama kartu sambungan disalin ke tiap titiknya (jenis, gawang, jarak).
  void _sinkronGrup() {
    for (final g in grupSamb) {
      for (final t in titik.where((t) => t.grup == g.id)) {
        t.jenisSambunganId = g.jenisSambunganId;
        t.gawangDari = g.gawangDari;
        t.gawangKe = g.gawangKe;
        t.jarakDariTiangM = g.jarakM;
      }
    }
  }

  /// Muat titik suhu yang sudah tersimpan hari ini (S11 Tier 2). Mengembalikan jumlah titik dimuat.
  int muatTersimpan(List<Map<String, dynamic>> baris, {double? beban, bool tanpa = false}) {
    double? d(Object? v) => v is num ? v.toDouble() : double.tryParse('${v ?? ''}');
    var n = 0;
    final grup = <String, GrupSambungan>{};
    for (final r in baris) {
      final k = '${r['komponen'] ?? ''}', f = '${r['fasa'] ?? ''}';
      if (!batas.containsKey(k) || !fasaSuhu.contains(f)) continue;
      TitikSuhu t;
      if (komponenKartu.contains(k)) {
        if (k != 'ISOLATOR') aktifkan(k, true);
        siapkanKomponen(k);
        t = titik.firstWhere((x) => x.komponen == k && x.fasa == f);
      } else {
        final kunci = '$k|${r['jenisSambunganId'] ?? ''}|${r['gawangDari'] ?? ''}|${r['gawangKe'] ?? ''}|${r['titikKe'] ?? ''}';
        final g = grup.putIfAbsent(kunci, () {
          final baru = GrupSambungan(++_grupBerikut, k)
            ..jenisSambunganId = '${r['jenisSambunganId'] ?? ''}'
            ..gawangDari = '${r['gawangDari'] ?? ''}'
            ..gawangKe = '${r['gawangKe'] ?? ''}'
            ..jarakM = d(r['jarakDariTiangM']);
          grupSamb.add(baru);
          return baru;
        });
        if (titik.any((x) => x.grup == g.id && x.fasa == f)) continue;
        t = TitikSuhu(komponen: k, fasa: f)..grup = g.id;
        titik.add(t);
        if ('${r['sumberAcuan'] ?? ''}' == 'KONDUKTOR') g.acuanKonduktorC = d(r['acuanC']);
      }
      t
        ..suhuC = d(r['suhuC'])
        ..fotoServer = r['adaFoto'] == true;
      n++;
    }
    bebanA = beban;
    tanpaSambungan = tanpa && grupSamb.isEmpty;
    ubah();
    hitungAcuanFasa();
    return n;
  }

  bool get adaTitikSambungan => titik.any((t) => t.sambungan);

  /// Komponen yang diukur sebagai satu kartu dengan kotak R / S / T (mockup `kartuKomp`); Sambungan dan Joint tetap titik per titik.
  static const komponenKartu = ['ISOLATOR', 'ARRESTER', 'SWITCHING'];

  List<TitikSuhu> titikKomponen(String k) => [for (final t in titik) if (t.komponen == k) t];

  /// Pastikan komponen [k] punya tepat tiga titik R / S / T (dipakai kartu komponen; titik yang sudah ada dipertahankan).
  void siapkanKomponen(String k) {
    if (!batas.containsKey(k)) return;
    for (final f in fasaSuhu) {
      if (!titik.any((t) => t.komponen == k && t.fasa == f)) titik.add(TitikSuhu(komponen: k, fasa: f));
    }
    _nomori();
  }

  /// Acuan kotak fasa (mockup `dtFasa`): suhu terendah di antara fasa lain pada komponen yang sama. Kosong bila fasa lain belum diisi.
  void hitungAcuanFasa() {
    _sinkronGrup();
    for (final g in grupSamb) {
      final l = titikGrup(g);
      for (final t in l) {
        final lain = [for (final x in l) if (x != t && x.suhuC != null) x.suhuC!];
        if (l.length == 1) {
          t.sumberAcuan = 'KONDUKTOR';
          t.acuanC = g.acuanKonduktorC;
        } else {
          t.sumberAcuan = 'FASA_LAIN';
          t.acuanC = lain.isEmpty ? null : lain.reduce((a, b) => a < b ? a : b);
        }
      }
    }
    for (final k in komponenKartu) {
      final l = titikKomponen(k);
      for (final t in l) {
        final lain = [for (final x in l) if (x != t && x.suhuC != null) x.suhuC!];
        t.sumberAcuan = 'FASA_LAIN';
        t.acuanC = lain.isEmpty ? null : lain.reduce((a, b) => a < b ? a : b);
      }
    }
  }

  /// Status kartu komponen: KRITIS > WASPADA > NORMAL bila ketiga fasa sudah berstatus; selain itu ''.
  String statusKomponen(String k) {
    final st = [for (final t in titikKomponen(k)) statusTitik(t)];
    if (st.contains('KRITIS')) return 'KRITIS';
    if (st.contains('WASPADA')) return 'WASPADA';
    return st.isNotEmpty && st.every((x) => x == 'NORMAL') ? 'NORMAL' : '';
  }

  /// Titik lengkap (suhu + acuan + foto bila perlu) dari total titik, untuk ringkasan "x/y titik lengkap".
  ({int diukur, int total}) get kemajuan {
    var ok = 0;
    for (final t in titik) {
      final st = statusTitik(t);
      final foto = (st != 'WASPADA' && st != 'KRITIS') || t.fotoPath.isNotEmpty || t.fotoServer;
      if (t.suhuC != null && t.acuanC != null && foto) ok++;
    }
    return (diukur: ok, total: titik.length);
  }

  String statusTitik(TitikSuhu t) {
    final d = t.dt, b = batas[t.komponen];
    return d == null || b == null ? '' : b.status(d);
  }

  int get waspada => titik.where((t) => statusTitik(t) == 'WASPADA').length;
  int get kritis => titik.where((t) => statusTitik(t) == 'KRITIS').length;

  /// Alasan belum bisa disimpan (kosong = boleh). Tier 2 boleh tanpa titik bila petugas menandai tanpa sambungan di tempat lain; di sini minimal satu titik.
  List<String> get kekurangan {
    final m = <String>[];
    if (titik.isEmpty) m.add('Tambahkan minimal satu titik ukur');
    if (titik.isNotEmpty && !adaTitikSambungan && !tanpaSambungan) m.add('Titik sambungan: tambahkan atau centang "tidak ada titik sambungan"');
    for (final g in grupSamb) {
      final nama = g.joint ? 'Joint ${g.id}' : 'Sambungan ${g.id}';
      if (titikGrup(g).isEmpty) m.add('$nama: pilih fasa yang ada sambungannya');
      if (g.joint && g.jarakM == null && titikGrup(g).isNotEmpty) m.add('$nama: jarak dari tiang wajib diisi');
    }
    for (final t in titik) {
      final nama = '${t.komponen} fasa ${t.fasa}';
      if (t.suhuC == null) m.add('$nama: suhu wajib diisi');
      if (t.acuanC == null) m.add('$nama: acuan wajib diisi');
      if (t.sambungan && t.jenisSambunganId.isEmpty) m.add('$nama: pilih jenis sambungan');
      if (t.komponen == 'JOINT' && (t.gawangDari.isEmpty || t.gawangKe.isEmpty)) m.add('$nama: isi gawang dari dan ke');
      if (t.komponen != 'JOINT' && t.lokasi == 'GAWANG') m.add('$nama: gawang hanya untuk joint');
      final st = statusTitik(t);
      if ((st == 'WASPADA' || st == 'KRITIS') && t.fotoPath.isEmpty && !t.fotoServer) m.add('$nama: foto termal wajib ($st)');
    }
    return m;
  }

  bool get bisaSimpan => kekurangan.isEmpty;

  /// Foto termal yang dikirim menyusul (titik NORMAL boleh berfoto juga; server menyimpannya).
  List<Map<String, dynamic>> fotoMenyusul() => [
        for (final t in titik)
          if (t.fotoPath.isNotEmpty) {'jenis': 'THERMAL', 'titik': t.titikServer, 'path': t.fotoPath},
      ];

  /// Arrester / Switching ikut diukur (kolom arrester_diukur / switching_diukur insjar_tiang).
  bool get arresterDiukur => titik.any((t) => t.komponen == 'ARRESTER');
  bool get switchingDiukur => titik.any((t) => t.komponen == 'SWITCHING');

  /// Isian tingkat laporan Tier 2 yang ikut dikirim (server sudah menerimanya: bebanA, tanpaSambungan).
  Map<String, dynamic> get tambahan => {
        if (bebanA != null) 'bebanA': bebanA,
        if (tanpaSambungan) 'tanpaSambungan': true,
      };

  List<Map<String, dynamic>> payload() => [
        for (final t in titik)
          {
            'komponen': t.komponen,
            'lokasi': t.lokasiKirim,
            'fasa': t.fasa,
            'suhuC': t.suhuC,
            'acuanC': t.acuanC,
            'sumberAcuan': t.sumberAcuan,
            if (t.sambungan) 'jenisSambunganId': t.jenisSambunganId,
            if (t.gawangDari.isNotEmpty) 'gawangDari': t.gawangDari,
            if (t.gawangKe.isNotEmpty) 'gawangKe': t.gawangKe,
            if (t.jarakDariTiangM != null) 'jarakDariTiangM': t.jarakDariTiangM,
            'titikKe': t.titikKe,
            if (t.titikSama.isNotEmpty) 'titikSama': t.titikSama,
            if (t.keterangan.trim().isNotEmpty) 'keterangan': t.keterangan.trim(),
          }
      ];
}
