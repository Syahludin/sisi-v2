import '../switching/switching_model.dart' show JaringanSwitching, jarakMeter;

/// Verifikasi Tiang + Segmen (menu OPS_VERIFIKASI_TIANG, ADMIN / SUPER): model + logika murni (diuji di test/tiang_test.dart).
/// Data: getVerifikasiTiang (jalur + pilihan isian), getTiangJalur (tiang satu kode jalur), getSegmen.

String _t(Object? v) => v == null ? '' : '$v'.trim();
double? _n(Object? v) => v is num ? v.toDouble() : double.tryParse(_t(v));
List<Map<String, dynamic>> _daftar(Object? v) => [for (final x in (v as List? ?? const []).whereType<Map<dynamic, dynamic>>()) Map<String, dynamic>.from(x)];

/// Status verifikasi: label + kelas warna ('ok' hijau, 'proses' kuning, 'hilang' abu, 'belum' merah).
(String, String) infoStatusTiang(String s) => switch (s) {
      'TERVERIFIKASI' => ('Terverifikasi', 'ok'),
      'PERLU_PERBAIKAN' => ('Perlu Perbaikan', 'proses'),
      'TIDAK_DITEMUKAN' => ('Tidak Ditemukan', 'hilang'),
      'PERLU_DILENGKAPI' => ('Perlu Dilengkapi', 'proses'),
      _ => ('Belum', 'belum'),
    };

const statusTiang = [('TERVERIFIKASI', 'Terverifikasi'), ('PERLU_PERBAIKAN', 'Perlu Perbaikan'), ('TIDAK_DITEMUKAN', 'Tidak Ditemukan')];
const jenisTiang = ['BETON', 'BESI', 'KAYU'];
/// Cadangan bila db_Ukuran_Tiang belum diisi admin; daftar utama dari sheet (PilihanTiang.ukuran).
const ukuranTiang = [
  '9 Meter 100 daN',
  '9 Meter 200 daN',
  '11 Meter 200 daN',
  '11 Meter 350 daN',
  '12 Meter 200 daN',
  '12 Meter 350 daN',
  '13 Meter 350 daN',
  '14 Meter 350 daN'
];
/// Keterangan bawaan (boleh diubah admin) untuk Tiang Awal SKTM dan sirkuit tanpa switching hulu.
const ketTitikAwal = 'Tiang Awal SKTM', ketTanpaSwitching = 'Tidak ada switching';
/// Posisi penyulang di tiang: 1 penyulang selalu Atas, lebih dari 1 dipilih dan tidak boleh kembar (server: TIANG_POSISI_).
const posisiSirkuit = [('ATAS', 'Atas'), ('TENGAH', 'Tengah'), ('BAWAH', 'Bawah')];
/// Sisi jalan tiang: penyulang di sisi berbeda berarti tiang berbeda (server: TIANG_SISI_JALAN_).
const sisiJalan = [('KIRI', 'Kiri'), ('KANAN', 'Kanan')];
const peranTitik = [('biasa', 'Biasa'), ('switching', 'Switching'), ('gardu', 'Gardu'), ('percabangan', 'Percabangan'), ('ujung', 'Ujung')];
const jenisKabel = ['AAAC', 'AAACS', 'MVTIC', 'XLPE', 'A3CS'];
const ukuranKabel = [35, 50, 70, 95, 120, 150, 240];
const slotFotoTiang = [('TIANG', 'Full Tiang'), ('KEPALA', 'Konstruksi SUTM')];

/// Nama foto di daftar kekurangan data lama (sebelum 1.0.74): cache jalur di HP masih memakai nama ini.
const _namaFotoLama = {'TIANG': 'Tiang Utuh', 'KEPALA': 'Kepala Tiang'};

class Sirkuit {
  Sirkuit(this.d);
  final Map<String, dynamic> d;
  String teks(String k) => _t(d[k]);
  double? angka(String k) => _n(d[k]);
  String get id => teks('sirkuitId');
  String get induk => teks('indukTiangId');
  String get penyulang => teks('penyulang');

  /// Peralatan tingkat PENYULANG (id) + nama + keterangan (aturan v19-7).
  List<String> get peralatan => [for (final x in (d['peralatan'] as List? ?? const [])) _t(x)].where((x) => x.isNotEmpty).toList();
  List<String> get peralatanNama => [for (final x in (d['peralatanNama'] as List? ?? const [])) _t(x)].where((x) => x.isNotEmpty).toList();
  String get peralatanKeterangan => teks('peralatanKeterangan');
  bool get peralatanTurunan => d['peralatanTurunan'] == true;
  bool get peralatanPerluCek => d['peralatanPerluCek'] == true;

  /// Switching tercatat di master switching lewat switching_di_tiang.
  bool get adaSwitching => d['adaSwitching'] == true || teks('switchingDiTiang').isNotEmpty;
}

class Tiang {
  Tiang(this.d) : sirkuit = [for (final s in _daftar(d['sirkuit'])) Sirkuit(s)];
  final Map<String, dynamic> d;
  final List<Sirkuit> sirkuit;

  String teks(String k) => _t(d[k]);
  String get id => teks('tiangId');
  String get nama => teks('nama');

  /// Nomor berformat baru (PLS0001.C0215.B0071A) yang ditetapkan admin; kosong = belum bernomor. [nama] tetap nomor ITB / GIS.
  String get nomorTiang => teks('nomorTiang');
  String get nomorLama => teks('nomorLama');
  /// Nomor yang ditampilkan: nomor baru bila ada, selain itu nomor lama.
  String get nomorTampil => nomorTiang.isNotEmpty ? nomorTiang : nomorLama;

  /// Peralatan tingkat TIANG saja (GSW / IGSW); server lama tanpa kunci ini = semua peralatan tiang.
  List<String> get peralatanTiang => d.containsKey('peralatanTiang')
      ? [for (final x in (d['peralatanTiang'] as List? ?? const [])) _t(x)].where((x) => x.isNotEmpty).toList()
      : peralatan;

  /// Peralatan penyulang [penyulang] beserta kategorinya (Arrester / Switching / Gardu).
  Set<String> peralatanPenyulang(String penyulang) {
    final s = sirkuitPenyulang(penyulang);
    if (s == null) return kategoriPeralatan(peralatanNama);
    final nama = s.d.containsKey('peralatanNama') ? s.peralatanNama : peralatanNama;
    return kategoriPeralatan(nama, adaSwitching: s.adaSwitching);
  }

  /// Tiang dicatat tidak ditemukan oleh petugas inspeksi, menunggu cek admin.
  bool get perluCekLapangan => d['perluCekLapangan'] == true;

  /// Akurasi GPS yang dicatat server (meter); null = tidak diketahui.
  double? get akurasiM => _n(d['akurasiM']);

  /// Penyulang terdaftar (urut sirkuit, tanpa kembar).
  List<String> get daftarPenyulang => [for (final p in sirkuit.map((s) => s.penyulang).toSet()) if (p.isNotEmpty) p];

  Sirkuit? sirkuitPenyulang(String penyulang) => sirkuit.where((s) => s.penyulang == penyulang).firstOrNull;

  /// Usulan perubahan menunggu admin (null = tidak ada).
  UsulanTiang? get usulan => d['usulan'] is Map ? UsulanTiang(Map<String, dynamic>.from(d['usulan'] as Map)) : null;
  String get nomorUsulan => teks('nomorUsulan');
  bool get perluReview => d['perluReview'] == true;

  /// Terverifikasi = terkunci: dibuka baca-saja, hanya admin yang boleh mengubah lewat tombol Edit.
  bool get terkunci => status == 'TERVERIFIKASI';
  bool get dataAwal => status == 'DATA_AWAL';
  String get status => teks('statusVerifikasi').isEmpty ? 'BELUM' : teks('statusVerifikasi');
  int get revision => (d['revision'] as num?)?.toInt() ?? 0;

  /// 1 Des 2026: peralatan yang ada di tiang (id db_jenis_peralatan) + nama untuk ditampilkan.
  List<String> get peralatan => [for (final x in (d['peralatan'] as List? ?? const [])) _t(x)].where((x) => x.isNotEmpty).toList();
  List<String> get peralatanNama => [for (final x in (d['peralatanNama'] as List? ?? const [])) _t(x)].where((x) => x.isNotEmpty).toList();
  String get peralatanKeterangan => teks('peralatanKeterangan');

  /// Kekurangan data tiang berstatus Terverifikasi; server yang menghitung (kurangLengkapTiang_), kosong = lengkap.
  List<String> get kurang => [for (final x in (d['kurang'] as List? ?? const [])) _t(x)].where((x) => x.isNotEmpty).toList();

  /// Hijau hanya bila Terverifikasi dan datanya lengkap; Terverifikasi tetapi kurang = Perlu Dilengkapi.
  String get statusTampil => status == 'TERVERIFIKASI' && kurang.isNotEmpty ? 'PERLU_DILENGKAPI' : status;
  /// Draf yang belum diterima server: 'belumTerkirim' / 'perluDiperbaiki' ('' = data dari server). Draf tidak dihitung selesai.
  String get draf => teks('draf');
  bool get selesai => draf.isEmpty && (statusTampil == 'TERVERIFIKASI' || status == 'TIDAK_DITEMUKAN');

  /// Salinan setelah foto [slots] terkirim: kekurangan foto itu gugur tanpa menunggu server (foto dikirim sesudah simpan).
  Tiang denganFoto(Set<String> slots) {
    if (slots.isEmpty) return this;
    bool gugur(String k, String slot) => k == 'Foto ${slotFotoTiang.firstWhere((x) => x.$1 == slot).$2}' || k == 'Foto ${_namaFotoLama[slot]}';
    return Tiang({
      ...d,
      'foto': {...(d['foto'] is Map ? d['foto'] as Map : const {}), for (final s in slots) s: true},
      if (d['kurang'] is List) 'kurang': [for (final k in kurang) if (!slots.any((s) => gugur(k, s))) k],
      'sirkuit': [for (final s in sirkuit) s.d],
    });
  }
  double? get lat => _n(d['lat']);
  double? get lng => _n(d['lng']);
  double? get latAset => _n(d['latAset']);
  double? get lngAset => _n(d['lngAset']);
  bool get adaTitik => lat != null && lng != null;
  bool get bertanda => teks('tandaCek').isNotEmpty || sirkuit.any((s) => s.teks('tandaCekGawang').isNotEmpty);
  List<String> get tanda =>
      {...teks('tandaCek').split('|'), for (final s in sirkuit) ...s.teks('tandaCekGawang').split('|')}.where((x) => x.isNotEmpty).toList();
  String get induk => sirkuit.isEmpty ? '' : sirkuit.first.induk;
  bool adaFoto(String slot) => (d['foto'] is Map) && (d['foto'] as Map)[slot] == true;
  Map<String, dynamic> get json => {
        ...d,
        'sirkuit': [for (final s in sirkuit) s.d]
      };
}

/// Label tanda cek untuk petugas.
String labelTanda(String k) => switch (k) {
      'koordinat_kosong' => 'Koordinat kosong',
      'kemungkinan_double_feeder' => 'Kemungkinan double feeder',
      'nama_ganda' => 'Nama ganda',
      'nama_tidak_baku' => 'Nama tidak baku',
      'status_invalid' => 'Status INVALID',
      'tanpa_induk' => 'Tanpa induk',
      'jauh' => 'Gawang > 5 km',
      'gawang_panjang' => 'Gawang panjang',
      'gawang_pendek' => 'Gawang pendek',
      'gawang_tak_terhitung' => 'Gawang tak terhitung',
      'zigzag' => 'Zig-zag',
      _ => k,
    };

class Jalur {
  Jalur(Map<String, dynamic> d)
      : kode = _t(d['kode']),
        jumlah = (d['jumlah'] as num?)?.toInt() ?? 0,
        terverifikasi = (d['terverifikasi'] as num?)?.toInt() ?? 0,
        perluDilengkapi = (d['perluDilengkapi'] as num?)?.toInt() ?? 0,
        perluPerbaikan = (d['perluPerbaikan'] as num?)?.toInt() ?? 0,
        tidakDitemukan = (d['tidakDitemukan'] as num?)?.toInt() ?? 0,
        bertanda = (d['bertanda'] as num?)?.toInt() ?? 0;
  final String kode;
  final int jumlah, terverifikasi, perluDilengkapi, perluPerbaikan, tidakDitemukan, bertanda;
  int get selesai => terverifikasi + tidakDitemukan;
  int get persen => jumlah == 0 ? 0 : (selesai * 100 / jumlah).round();
}

class PilihanTiang {
  PilihanTiang(this.jalur, this.konstruksi, this.jaringan, this.segmen, this.switching, [this.ukuran = const [], this.peralatan = const []]);
  final List<Jalur> jalur;
  final List<(String, String)> konstruksi; // (konstruksiId, kode)
  final List<String> ukuran; // nama dari db_Ukuran_Tiang; kosong = pakai ukuranTiang bawaan
  final List<JaringanSwitching> jaringan;
  final List<Map<String, dynamic>> segmen; // {segmenId, nama, penyulang, sectionId}
  final List<Map<String, dynamic>> switching; // {switchingId, jenis, nama, penyulang}
  final List<Map<String, dynamic>> peralatan; // 1 Des 2026: {peralatanId, nama} dari db_jenis_peralatan (INSJAR / KEDUANYA)

  factory PilihanTiang.dariJson(Map<String, dynamic> j) => PilihanTiang(
        [for (final x in _daftar(j['jalur'])) Jalur(x)],
        [for (final x in _daftar(j['konstruksi'])) (_t(x['konstruksiId']), _t(x['kode']))],
        [for (final x in _daftar(j['jaringan'])) JaringanSwitching(_t(x['sectionId']), _t(x['penyulang']), _t(x['section']))],
        _daftar(j['segmen']),
        _daftar(j['switching']),
        [for (final x in (j['ukuran'] is List ? j['ukuran'] as List : const [])) _t(x)].where((x) => x.isNotEmpty).toList(),
        _daftar(j['peralatan']),
      );

  List<String> get pilihanUkuran => ukuran.isEmpty ? ukuranTiang : ukuran;

  List<String> get penyulang => ({
        for (final x in jaringan)
          if (x.penyulang.isNotEmpty) x.penyulang
      }.toList()
        ..sort());
  List<JaringanSwitching> sectionDari(String p) => [
        for (final x in jaringan)
          if (x.penyulang == p) x
      ];
  List<Map<String, dynamic>> segmenDari(String p, String sectionId) => [
        for (final s in segmen)
          if (_t(s['penyulang']) == p && (sectionId.isEmpty || _t(s['sectionId']) == sectionId)) s
      ];
  List<Map<String, dynamic>> switchingDari(String p) => [
        for (final s in switching)
          if (p.isEmpty || _t(s['penyulang']) == p) s
      ];
  int get totalTiang => jalur.fold(0, (a, j) => a + j.jumlah);
  int get totalSelesai => jalur.fold(0, (a, j) => a + j.selesai);
}

int _segmenNama(Tiang t) => '.'.allMatches(t.nama).length;

/// Baris daftar jalur: tiang + kedalaman cabang (0 = jalur utama) + awal cabang.
typedef BarisJalur = ({Tiang tiang, int dalam, bool cabang});

/// Urutan berjalan sepanjang jalur: mulai dari tiang tanpa induk (atau induknya di luar jalur ini), lalu anak-anaknya (urut nama);
/// jalur utama (anak pertama) diteruskan di kedalaman yang sama, cabang lain masuk satu tingkat. Putaran data aman (dikunjungi sekali).
List<BarisJalur> urutanJalur(List<Tiang> tiang) {
  final ada = {for (final t in tiang) t.id: t};
  final anak = <String, List<Tiang>>{};
  for (final t in tiang) {
    if (t.induk.isNotEmpty && ada.containsKey(t.induk)) (anak[t.induk] ??= []).add(t);
  }
  for (final l in anak.values) {
    // lanjutan jalur yang sama (segmen nama paling sedikit, mis. PLS0003) dulu, cabang (PLS0002.C0001) sesudahnya
    l.sort((a, b) => _segmenNama(a).compareTo(_segmenNama(b)) != 0 ? _segmenNama(a).compareTo(_segmenNama(b)) : a.nama.compareTo(b.nama));
  }
  final akar = [
    for (final t in tiang)
      if (t.induk.isEmpty || !ada.containsKey(t.induk)) t
  ]..sort((a, b) => a.nama.compareTo(b.nama));
  final hasil = <BarisJalur>[], lihat = <String>{};
  void jalan(Tiang mulai, int dalam, bool cabang) {
    Tiang? t = mulai;
    var awal = cabang;
    while (t != null && lihat.add(t.id)) {
      hasil.add((tiang: t, dalam: dalam, cabang: awal));
      awal = false;
      final k = anak[t.id] ?? const <Tiang>[];
      for (final c in k.skip(1)) {
        jalan(c, dalam + 1, true);
      }
      t = k.isEmpty ? null : k.first;
    }
  }

  for (final a in akar) {
    jalan(a, 0, false);
  }
  for (final t in tiang) {
    if (!lihat.contains(t.id)) jalan(t, 0, false); // sisa (putaran data)
  }
  return hasil;
}

/// Tiang berikutnya yang belum selesai sesudah [id] dalam urutan jalur (null = semua selesai).
Tiang? berikutnya(List<BarisJalur> urut, String id) {
  final i = urut.indexWhere((b) => b.tiang.id == id);
  for (var k = i + 1; k < urut.length; k++) {
    if (!urut[k].tiang.selesai) return urut[k].tiang;
  }
  return null;
}

/// Selisih maksimum (m) koordinat GPS dari koordinat terdaftar tanpa harus memilih koordinat mana yang dipakai (server: TIANG_TOLERANSI_M_).
const toleransiKoordinatM = 10;

/// Selisih (m) koordinat lapangan dari koordinat aset; null bila salah satunya kosong.
double? selisihAset(Tiang t, double? lat, double? lng) =>
    t.latAset == null || t.lngAset == null || lat == null || lng == null ? null : jarakMeter(t.latAset!, t.lngAset!, lat, lng);

final _polaKoord = RegExp(r'^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$');
(double, double)? uraiKoordinat(String s) {
  final m = _polaKoord.firstMatch(s);
  return m == null ? null : (double.parse(m.group(1)!), double.parse(m.group(2)!));
}

const _kolomSirkuit = [
  'penyulang',
  'posisi',
  'konstruksiId',
  'sectionId',
  'segmenId',
  'indukTiangId',
  'peranTitik',
  'switchingId',
  'switchingDiTiang',
  'jenisKabel',
  'indukStatus',
  'indukKeterangan',
  'switchingKeterangan'
];

/// Isian satu sirkuit di form.
class IsianSirkuit {
  IsianSirkuit({this.id = ''});
  String id;
  final Map<String, String> t = {for (final k in _kolomSirkuit) k: ''};

  /// Peralatan di penyulang ini (id master tingkat PENYULANG) + keterangan bebas (aturan v19-7).
  List<String> peralatan = [];
  String peralatanKeterangan = '';
  num? ukuranMm2;

  /// Induk usulan (hasil migrasi ITB atau tiang sebelumnya): memilih induk lain = Diganti, tetap = harus ditekan Induk Benar.
  String indukAsli = '';

  factory IsianSirkuit.dari(Sirkuit s) {
    final i = IsianSirkuit(id: s.id);
    i.indukAsli = s.induk;
    for (final k in _kolomSirkuit) {
      i.t[k] = s.teks(k);
    }
    if (!posisiSirkuit.any((p) => p.$1 == i.t['posisi'])) i.t['posisi'] = ''; // posisi lama (Kiri / Kanan) dipilih ulang
    i.ukuranMm2 = s.angka('ukuranMm2');
    // 11 Des 2026: peralatan penyulang yang sudah tercatat ikut ke isian (dulu kosong, sehingga usulan / simpan mengirim [] dan bisa mengosongkan data)
    i.peralatan = [...s.peralatan];
    i.peralatanKeterangan = s.peralatanKeterangan;
    return i;
  }

  /// Salinan isian (tanpa ID) untuk sirkuit lain / tiang berikutnya; induk dan switching di tiang tidak ikut.
  IsianSirkuit salin({String induk = ''}) {
    final i = IsianSirkuit()..ukuranMm2 = ukuranMm2;
    i.t.addAll(t);
    i.t['indukTiangId'] = induk;
    i.indukAsli = induk;
    i.t['indukStatus'] = '';
    i.t['indukKeterangan'] = '';
    i.t['switchingDiTiang'] = '';
    return i;
  }

  /// Pilih induk tiang: sama dengan usulan = belum dikonfirmasi (tekan Induk Benar), beda = Diganti.
  void pilihInduk(String v) {
    t['indukTiangId'] = v;
    t['indukKeterangan'] = '';
    t['indukStatus'] = v.isEmpty || v == indukAsli ? '' : 'DIGANTI';
  }

  /// Tiang Awal SKTM: tanpa induk tiang, keterangan wajib (diisi bawaan, boleh diubah).
  void jadikanTiangAwal() {
    t['indukTiangId'] = '';
    t['indukStatus'] = 'TITIK_AWAL';
    if (t['indukKeterangan']!.trim().isEmpty) t['indukKeterangan'] = ketTitikAwal;
  }

  /// Switching hulu dipilih, atau keterangan tanpa switching (bawaan, boleh diubah).
  void pilihSwitching(String v) {
    t['switchingId'] = v;
    if (v.isNotEmpty) {
      t['switchingKeterangan'] = '';
    } else if (t['switchingKeterangan']!.trim().isEmpty) {
      t['switchingKeterangan'] = ketTanpaSwitching;
    }
  }

  /// Isian wajib sirkuit yang masih kosong, per kunci kolom (form menandai kolomnya merah). Kunci: kolom di [t] + 'ukuranMm2', 'induk',
  /// 'indukKeterangan', 'switching'. Posisi hanya wajib bila penyulang ganda (tunggal selalu Atas).
  Set<String> kunciKosong(bool ganda) {
    final k = <String>{
      for (final kunci in const ['penyulang', 'sectionId', 'segmenId', 'konstruksiId', 'peranTitik', 'jenisKabel'])
        if (t[kunci]!.trim().isEmpty) kunci,
      if (ganda && t['posisi']!.trim().isEmpty) 'posisi',
      if (ukuranMm2 == null || ukuranMm2 == 0) 'ukuranMm2',
    };
    if (t['indukStatus'] == 'TITIK_AWAL') {
      if (t['indukKeterangan']!.trim().isEmpty) k.add('indukKeterangan');
    } else if (!const ['BENAR', 'DIGANTI'].contains(t['indukStatus']) || t['indukTiangId']!.trim().isEmpty) {
      k.add('induk');
    }
    if (t['switchingId']!.trim().isEmpty && t['switchingKeterangan']!.trim().isEmpty) k.add('switching');
    return k;
  }

  /// Kekurangan sirkuit ini untuk status Terverifikasi (cermin kurangLengkapTiang_ di server); awalan "Sirkuit n: " bila [ganda].
  List<String> kurang(int no, bool ganda) {
    final p = ganda ? 'Penyulang ${no + 1}: ' : '';
    final k = <String>[
      for (final (kunci, label) in const [
        ('penyulang', 'Penyulang'),
        ('sectionId', 'Section'),
        ('segmenId', 'Segmen'),
        ('konstruksiId', 'Konstruksi'),
        ('peranTitik', 'Peran Titik'),
        ('jenisKabel', 'Jenis Kabel')
      ])
        if (t[kunci]!.trim().isEmpty) '$p$label',
      if (ganda && t['posisi']!.trim().isEmpty) '${p}Posisi',
      if (ukuranMm2 == null || ukuranMm2 == 0) '${p}Ukuran mm²',
    ];
    if (t['indukStatus'] == 'TITIK_AWAL') {
      if (t['indukKeterangan']!.trim().isEmpty) k.add('${p}Keterangan Tiang Awal SKTM');
    } else if (!const ['BENAR', 'DIGANTI'].contains(t['indukStatus']) || t['indukTiangId']!.trim().isEmpty) {
      k.add('${p}Konfirmasi Tiang Hulu');
    }
    if (t['switchingId']!.trim().isEmpty && t['switchingKeterangan']!.trim().isEmpty) k.add('${p}Switching Hulu atau Keterangan Tanpa Switching');
    return k;
  }

  Map<String, dynamic> payload() => {
        if (id.isNotEmpty) 'sirkuitId': id,
        for (final k in _kolomSirkuit)
          if (t[k]!.trim().isNotEmpty) k: t[k]!.trim(),
        if (ukuranMm2 != null) 'ukuranMm2': ukuranMm2,
        'peralatan': [...peralatan],
        if (peralatanKeterangan.trim().isNotEmpty) 'peralatanKeterangan': peralatanKeterangan.trim(),
      };
}

/// Isian form verifikasi satu tiang (atau tiang baru dari lapangan bila [tiang] null).
class IsianTiang {
  IsianTiang(this.tiang, {String kode = '', List<IsianSirkuit>? contoh, this.petugas = false, this.usulan = false})
      : kode = tiang?.teks('kode') ?? kode,
        status = '' {
    final t = tiang;
    if (t != null) {
      jenis = t.teks('jenisTiang').isNotEmpty ? t.teks('jenisTiang') : t.teks('jenisTiangAset');
      ukuran = t.teks('ukuranTiang').isNotEmpty ? t.teks('ukuranTiang') : t.teks('ukuranTiangAset');
      sisiJalan = t.teks('sisiJalan');
      peralatan = [...t.peralatan];
      peralatanKeterangan = t.peralatanKeterangan;
      if (const ['TERVERIFIKASI', 'PERLU_PERBAIKAN', 'TIDAK_DITEMUKAN'].contains(t.status)) status = t.status; // belum diverifikasi = harus dipilih
    }
    final lama = [for (final s in t?.sirkuit ?? const <Sirkuit>[]) IsianSirkuit.dari(s)];
    if (lama.isEmpty) lama.add(IsianSirkuit());
    // sirkuit yang belum diisi penyulangnya diusulkan dari tiang sebelumnya (induk tetap milik tiang ini)
    final c = contoh ?? const <IsianSirkuit>[];
    for (var i = 0; i < c.length; i++) {
      if (i < lama.length && lama[i].t['penyulang']!.isEmpty) {
        final usul = c[i].salin(induk: lama[i].t['indukTiangId']!)..id = lama[i].id;
        usul.t['peranTitik'] = lama[i].t['peranTitik']!;
        lama[i] = usul;
      }
    }
    sirkuit = lama;
    _rapikanPosisi();
    if (t != null) {
      nomorTiang = t.nomorTiang;
      kategori = KategoriTiang.dariKode(t.teks('kategoriTiang'));
      kategoriLain = t.teks('kategoriLain');
      refSebelumId = t.teks('refSebelumId');
      refSesudahId = t.teks('refSesudahId');
    }
    // data awal petugas: kelengkapan diperiksa seperti Terverifikasi; server memaksa status DATA_AWAL dan mengabaikan nomor tiang
    if (petugas || usulan) status = 'TERVERIFIKASI';
  }

  /// true = form petugas (kirim data awal): tanpa hasil verifikasi dan nama / nomor tiang.
  final bool petugas;

  /// 10 Des 2026 (Ketua): form petugas dipangkas jadi tiga isian (foto tiang, foto konstruksi, titik otomatis) —
  /// field fisik/ukuran/sisi/peralatan/penyulang tidak diperiksa.
  bool ringkasPetugas = false;

  /// 3 Des 2026: usulan perubahan tiang (kirimUsulanTiang): isian sama dengan data awal + alasan wajib; foto & status tidak dikirim.
  final bool usulan;
  String alasan = '';

  /// Isian HP yang tertahan (layar Pilih Data yang Dipakai): dicatat server di catatan perubahan.
  String versiHp = '';

  /// Nomor berformat baru, hanya diisi admin (usulan sistem boleh diubah). Kosong = tidak diubah. Petugas tidak mengirimnya.
  String nomorTiang = '';

  /// Tiang baru dari lapangan (hanya petugas): kategori + tiang sebelum / sesudah menggantikan nama tiang.
  KategoriTiang? kategori;
  String kategoriLain = '';
  String refSebelumId = '';
  String refSesudahId = '';

  final Tiang? tiang;
  final String kode;
  /// '' = hasil verifikasi belum dipilih (wajib).
  String status;
  String nama = '';
  String jenis = '';
  String ukuran = '';
  String sisiJalan = '';
  String koordinat = '';
  /// 1 Des 2026: peralatan di tiang (id master) + keterangan bebas; opsional, tidak memengaruhi status Terverifikasi.
  List<String> peralatan = [];
  String peralatanKeterangan = '';
  double? akurasiM;

  /// 'PETA' = titik dipilih di peta (bukan GPS di lokasi); '' = GPS / diketik. Server mencatat sumber 'peta', akurasi dikosongkan.
  String sumberKoordinat = '';

  /// Dasar koordinat bila selisih GPS dari koordinat terdaftar > [toleransiKoordinatM]: 'TERDAFTAR' (pakai koordinat aset) atau 'LAPANGAN'.
  String dasarKoordinat = '';
  late List<IsianSirkuit> sirkuit;

  /// Selisih (m) koordinat yang diketik / diambil dari koordinat terdaftar tiang; null bila tidak bisa dibandingkan.
  double? get selisihM {
    final t = tiang, k = uraiKoordinat(koordinat);
    return t == null || k == null ? null : selisihAset(t, k.$1, k.$2);
  }

  bool get perluDasar => !hilang && (selisihM ?? 0) > toleransiKoordinatM;

  /// Ganti koordinat. Pilihan [dasarKoordinat] dipertahankan selama selisih masih > batas (tidak tereset saat GPS diambil ulang / diketik / dipilih di peta);
  /// dibuang hanya bila koordinat kembali dalam batas (dasar tak lagi dibutuhkan).
  void setKoordinat(String k, {double? akurasiM, String sumber = ''}) {
    koordinat = k;
    this.akurasiM = akurasiM;
    sumberKoordinat = sumber;
    if (!perluDasar) dasarKoordinat = '';
  }

  bool get baru => tiang == null;

  /// Tiang yang belum ada di server (baru, atau draf tiang baru yang belum diterima).
  bool get tiangBaru => baru || sementara;

  /// Tiang baru yang belum diterima server (id sementara LOKAL-...): dikirim sebagai tiang baru, bukan ubahan.
  bool get sementara => tiang != null && tiang!.id.startsWith('LOKAL-');
  bool get hilang => status == 'TIDAK_DITEMUKAN';
  bool get statusDipilih => status.isNotEmpty;

  /// Tambah / kurangi sirkuit menjadi [n] (1-3); sirkuit baru menyalin sirkuit pertama.
  void aturJumlahSirkuit(int n) {
    while (sirkuit.length < n) {
      final baru = sirkuit.first.salin(induk: sirkuit.first.t['indukTiangId']!)..t['posisi'] = '';
      sirkuit.add(baru);
      baru.t['posisi'] = const ['BAWAH', 'TENGAH', 'ATAS'].firstWhere((p) => !sirkuit.any((s) => s.t['posisi'] == p), orElse: () => '');
    }
    if (sirkuit.length > n) sirkuit = sirkuit.sublist(0, n);
    _rapikanPosisi();
  }

  /// Penyulang tunggal selalu di posisi Atas.
  void _rapikanPosisi() {
    if (sirkuit.length == 1) sirkuit.first.t['posisi'] = 'ATAS';
  }

  /// Posisi yang sudah dipakai penyulang lain di tiang ini (pilihan posisi penyulang [no] menyingkirkannya).
  Set<String> posisiTerpakai(int no) => {
        for (var n = 0; n < sirkuit.length; n++)
          if (n != no && sirkuit[n].t['posisi']!.isNotEmpty) sirkuit[n].t['posisi']!
      };

  /// Kekurangan data untuk status Terverifikasi (kosong = boleh). [fotoAda] = slot foto yang sudah ada (di server atau baru diambil).
  List<String> kurang(Set<String> fotoAda) => [
        if (jenis.isEmpty) 'Jenis Tiang',
        if (ukuran.isEmpty) 'Ukuran Tiang',
        if (sisiJalan.isEmpty) 'Sisi Jalan',
        for (final (slot, label) in slotFotoTiang)
          if (!fotoAda.contains(slot)) 'Foto $label',
        for (var n = 0; n < sirkuit.length; n++) ...sirkuit[n].kurang(n, sirkuit.length > 1),
      ];

  /// Galat sebelum dikirim (server tetap memeriksa ulang); kosong = boleh disimpan. Semua isian wajib diperiksa untuk status Terverifikasi
  /// maupun Perlu Perbaikan; Tidak Ditemukan hanya butuh statusnya. Kunci (urutan form): 'status', 'nama', 'koordinat', 'dasar', 'foto',
  /// 'jenis', 'ukuran', 'sisi', 'sirkuit<i>', 'posisi'.
  Map<String, String> cek(List<String> penyulang, [Set<String> fotoAda = const {}]) {
    final g = <String, String>{};
    if (!statusDipilih) g['status'] = 'Pilih hasil verifikasi.';
    if (usulan && alasan.trim().isEmpty) g['alasan'] = 'Alasan perubahan wajib diisi.';
    if (baru && !petugas && !usulan && nama.trim().isEmpty) g['nama'] = 'Nama tiang wajib diisi.';
    if (petugas && tiangBaru) {
      if (kategori == null) g['kategori'] = 'Pilih kategori tiang.';
      if (kategori == KategoriTiang.lainnya && kategoriLain.trim().isEmpty) g['kategoriLain'] = 'Isi kategori tiang lain-lain.';
      if (refSebelumId.isEmpty) g['refSebelum'] = 'Pilih tiang sebelum.';
      if (refSesudahId.isEmpty) g['refSesudah'] = 'Pilih tiang sesudah.';
    }
    if (hilang) return g;
    if (!petugas && nomorTiang.trim().isNotEmpty && !polaNomorTiang.hasMatch(nomorTiang.trim().toUpperCase())) {
      g['nomor'] = 'Nomor tiang harus berpola PLS0001.C0215.B0071 (akhiran huruf untuk tiang sisip).';
    }
    if (uraiKoordinat(koordinat) == null) g['koordinat'] = 'Koordinat tiang wajib diisi. Ambil dengan GPS atau pilih di peta.';
    if (perluDasar && dasarKoordinat.isEmpty) g['dasar'] = 'Selisih koordinat lebih dari ${toleransiKoordinatM.round()} m: pilih koordinat yang dipakai.';
    final fotoKurang = [for (final (slot, label) in slotFotoTiang) if (!fotoAda.contains(slot)) label];
    if (fotoKurang.isNotEmpty && !usulan) g['foto'] = 'Foto wajib diambil: ${fotoKurang.join(', ')}.';
    if (ringkasPetugas) return g;
    if (jenis.isEmpty) g['jenis'] = 'Pilih jenis tiang.';
    if (ukuran.isEmpty) g['ukuran'] = 'Pilih ukuran tiang.';
    if (sisiJalan.isEmpty) g['sisi'] = 'Pilih lokasi sisi tiang.';
    for (var i = 0; i < sirkuit.length; i++) {
      final kosong = sirkuit[i].kunciKosong(sirkuit.length > 1);
      if (!penyulang.contains(sirkuit[i].t['penyulang'])) {
        g['sirkuit$i'] = 'Pilih penyulang ${i + 1}.';
      } else if (kosong.isNotEmpty) {
        g['sirkuit$i'] = 'Penyulang ${i + 1} belum lengkap, isi kolom yang bertanda merah.';
      }
    }
    final posisi = [for (final s in sirkuit) s.t['posisi']!].where((p) => p.isNotEmpty).toList();
    if (posisi.length != posisi.toSet().length) g['posisi'] = 'Posisi penyulang tidak boleh sama.';
    return g;
  }

  Map<String, dynamic> payload() => usulan
      ? {
          'tiangId': tiang!.id,
          'alasan': alasan.trim(),
          if (versiHp.trim().isNotEmpty) 'versiHp': versiHp.trim(),
          'koordinat': koordinat.trim(),
          if (perluDasar && dasarKoordinat.isNotEmpty) 'dasarKoordinat': dasarKoordinat,
          if (sumberKoordinat == 'PETA') 'sumberKoordinat': 'PETA',
          if (akurasiM != null && sumberKoordinat != 'PETA') 'akurasiM': double.parse(akurasiM!.toStringAsFixed(1)),
          if (jenis.isNotEmpty) 'jenisTiang': jenis,
          if (ukuran.isNotEmpty) 'ukuranTiang': ukuran,
          if (sisiJalan.isNotEmpty) 'sisiJalan': sisiJalan,
          'peralatan': peralatan,
          if (peralatanKeterangan.trim().isNotEmpty) 'peralatanKeterangan': peralatanKeterangan.trim(),
          'sirkuit': [for (final s in sirkuit) s.payload()],
        }
      : {
        if (!baru && !sementara) 'tiangId': tiang!.id,
        if (!baru && !sementara) 'revision': tiang!.revision,
        if ((baru || sementara) && !(petugas && baru)) 'nama': baru ? nama.trim() : tiang!.nama,
        if (petugas && tiangBaru) ...{
          'kategoriTiang': kategori!.kode,
          if (kategori == KategoriTiang.lainnya) 'kategoriLain': kategoriLain.trim(),
          'refSebelumId': refSebelumId,
          'refSesudahId': refSesudahId,
        },
        if ((baru || sementara) && RegExp(r'^[A-Z]{3}$').hasMatch(kode)) 'kode': kode,
        'statusVerifikasi': status,
        if (!hilang) ...{
          if (!petugas && nomorTiang.trim().isNotEmpty) 'nomorTiang': nomorTiang.trim().toUpperCase(),
          'koordinat': koordinat.trim(),
          if (perluDasar && dasarKoordinat.isNotEmpty) 'dasarKoordinat': dasarKoordinat,
          if (sumberKoordinat == 'PETA') 'sumberKoordinat': 'PETA',
          if (akurasiM != null && sumberKoordinat != 'PETA') 'akurasiM': double.parse(akurasiM!.toStringAsFixed(1)),
          if (jenis.isNotEmpty) 'jenisTiang': jenis,
          if (ukuran.isNotEmpty) 'ukuranTiang': ukuran,
          if (sisiJalan.isNotEmpty) 'sisiJalan': sisiJalan,
          'peralatan': peralatan,
          if (peralatanKeterangan.trim().isNotEmpty) 'peralatanKeterangan': peralatanKeterangan.trim(),
          'sirkuit': [for (final s in sirkuit) s.payload()],
        },
      };
}

/// Segmen dari getSegmen.
class Segmen {
  Segmen(this.d);
  final Map<String, dynamic> d;
  String teks(String k) => _t(d[k]);
  String get id => teks('segmenId');
  bool get aktif => d['aktif'] == true;
  int get revision => (d['revision'] as num?)?.toInt() ?? 0;
  bool get kabelTanah => d['jenisSegmen'] == 'KABEL_TANAH';
  bool get dataKabelKurang => kabelTanah && teks('statusData') == 'KURANG';

  /// Draf yang belum diterima server: 'belumTerkirim' / 'perluDiperbaiki' ('' = data dari server).
  String get draf => teks('draf');
}

const awalSegmen = [
  ('GI', 'GI'),
  ('SWITCHING', 'Switching'),
  ('GARDU', 'Gardu'),
  ('PERCABANGAN', 'Percabangan'),
  ('UJUNG_KABEL', 'Ujung Kabel (Tiang Naik/Turun)')
];
const akhirSegmen = [
  ('SWITCHING', 'Switching'),
  ('GARDU', 'Gardu'),
  ('PERCABANGAN', 'Percabangan'),
  ('UJUNG_KABEL', 'Ujung Kabel (Tiang Naik/Turun)'),
  ('UJUNG', 'Ujung')
];

/// Segmen seragam: udara (berisi tiang) atau kabel tanah (tanpa tiang; data kabel di segmen).
const jenisSegmen = [('UDARA', 'Udara (SUTM)'), ('KABEL_TANAH', 'Kabel Tanah (SKTM)')];

/// Jenis kabel tanah dari data aset ITB (kategori SKTM).
const jenisKabelTanah = [('N2XSEBY - 1 CORE', 'N2XSEBY - 1 CORE'), ('NA2XSEYBY - 3 CORE', 'NA2XSEYBY - 3 CORE')];
const _kolomKabel = ['jenisKabel', 'ukuranMm2', 'panjangKabelM', 'penghantarId'];
const _kolomSegmen = [
  'nama',
  'jenisSegmen',
  'penyulang',
  'sectionId',
  'indukSegmenId',
  'awalJenis',
  'awalNama',
  'awalSwitchingId',
  'akhirJenis',
  'akhirNama',
  'akhirSwitchingId',
  'segmenItb',
  'catatan'
];

/// Isian form segmen (baru / ubah).
class IsianSegmen {
  IsianSegmen([Segmen? s]) : asal = s {
    for (final k in [..._kolomSegmen, ..._kolomKabel]) {
      t[k] = s?.teks(k) ?? '';
    }
    if (s == null) {
      t['awalJenis'] = 'SWITCHING';
      t['akhirJenis'] = 'GARDU';
    }
    if (t['jenisSegmen']!.isEmpty) t['jenisSegmen'] = 'UDARA';
    urutan = s?.teks('urutan') ?? '';
    aktif = s?.aktif ?? true;
  }
  final Segmen? asal;
  final Map<String, String> t = {};
  String urutan = '';
  bool aktif = true;
  bool get baru => asal == null;

  /// Segmen baru yang belum diterima server (id sementara LOKAL-...): dikirim sebagai segmen baru, bukan ubahan.
  bool get sementara => asal != null && asal!.id.startsWith('LOKAL-');
  bool get kabelTanah => t['jenisSegmen'] == 'KABEL_TANAH';

  static double? _angka(String v) => double.tryParse(v.trim().replaceAll(',', '.'));

  Map<String, String> cek(List<String> penyulang) => {
        if (t['nama']!.trim().isEmpty) 'nama': 'Nama segmen wajib diisi.',
        if (!penyulang.contains(t['penyulang'])) 'penyulang': 'Pilih penyulang.',
        if (t['sectionId']!.isEmpty) 'sectionId': 'Pilih section.',
        if (t['awalNama']!.trim().isEmpty) 'awalNama': 'Nama titik awal wajib diisi.',
        if (t['akhirNama']!.trim().isEmpty) 'akhirNama': 'Nama titik akhir wajib diisi.',
        if (urutan.trim().isNotEmpty && int.tryParse(urutan.trim()) == null) 'urutan': 'Isi angka bulat.',
        if (kabelTanah && t['ukuranMm2']!.trim().isNotEmpty && (_angka(t['ukuranMm2']!) ?? 0) <= 0) 'ukuranMm2': 'Isi angka lebih dari 0.',
        if (kabelTanah && t['panjangKabelM']!.trim().isNotEmpty && (_angka(t['panjangKabelM']!) ?? 0) <= 0) 'panjangKabelM': 'Isi angka lebih dari 0.',
      };

  Map<String, dynamic> payload() => {
        for (final k in _kolomSegmen)
          if (t[k]!.trim().isNotEmpty) k: t[k]!.trim(),
        if (kabelTanah) ...{
          if (t['jenisKabel']!.isNotEmpty) 'jenisKabel': t['jenisKabel']!,
          if (t['penghantarId']!.trim().isNotEmpty) 'penghantarId': t['penghantarId']!.trim(),
          if (_angka(t['ukuranMm2']!) != null) 'ukuranMm2': _angka(t['ukuranMm2']!),
          if (_angka(t['panjangKabelM']!) != null) 'panjangKabelM': _angka(t['panjangKabelM']!),
        },
        if (int.tryParse(urutan.trim()) != null) 'urutan': int.parse(urutan.trim()),
        if (!baru && !sementara) ...{'segmenId': asal!.id, 'revision': asal!.revision},
        if (!baru) 'aktif': aktif,
      };
}

/// Kategori tiang baru dari lapangan (hanya petugas, 24 Nov 2026). Kode = nilai di server.
enum KategoriTiang {
  sisip('SISIP', 'Tiang Sisip'),
  doubleGardu('DOUBLE_GARDU', 'Tiang Double (Gardu)'),
  doubleKooi('DOUBLE_KOOI', 'Tiang Double (Kooi)'),
  lainnya('LAINNYA', 'Lain-lain');

  const KategoriTiang(this.kode, this.label);
  final String kode;
  final String label;

  static KategoriTiang? dariKode(String k) {
    for (final v in values) {
      if (v.kode == k) return v;
    }
    return null;
  }
}

/// Pola nomor tiang berformat baru: awalan 3 huruf + 4 angka, lalu .C#### / .B####, akhiran huruf = tiang sisip (sama dengan server).
final polaNomorTiang = RegExp(r'^[A-Z]{3}\d{4}(\.[A-Z]\d{4})*[A-Z]{0,2}$');

/// Satu baris antrean verifikasi admin (getAntrianTiang): tiang dengan data awal petugas / tiang baru yang menunggu.
class ItemAntrean {
  ItemAntrean(this.d);
  final Map<String, dynamic> d;
  String teks(String k) => _t(d[k]);
  String get id => teks('tiangId');
  String get kode => teks('kode').isEmpty ? 'LAINNYA' : teks('kode');
  String get judul => teks('nomorUsulan').isNotEmpty ? teks('nomorUsulan') : (teks('nama').isNotEmpty ? teks('nama') : id);
  bool get baru => d['perluReview'] == true;
  KategoriTiang? get kategori => KategoriTiang.dariKode(teks('kategoriTiang'));

  /// Usulan perubahan dari petugas inspeksi (menunggu keputusan admin) dan tanda tiang tidak ditemukan.
  UsulanTiang? get usulan => d['usulan'] is Map ? UsulanTiang(Map<String, dynamic>.from(d['usulan'] as Map)) : null;
  bool get perluCekLapangan => d['perluCekLapangan'] == true;

}


/// Usulan perubahan data tiang dari petugas yang menunggu admin (kolom usulan_* di server).
class UsulanTiang {
  UsulanTiang(Map<String, dynamic> j)
      : oleh = _t(j['oleh']),
        pada = _t(j['pada']),
        alasan = _t(j['alasan']),
        beda = [for (final x in (j['beda'] as List? ?? const [])) _t(x)].where((x) => x.isNotEmpty).toList(),
        data = j['data'] is Map ? Map<String, dynamic>.from(j['data'] as Map) : const {};
  final String oleh, pada, alasan;
  final List<String> beda;
  final Map<String, dynamic> data;
}

/// Penyulang untuk daftar tiang Inspeksi: nama + jumlah tiang aktif penyulang itu.
class PenyulangInspeksi {
  PenyulangInspeksi(Map<String, dynamic> d)
      : nama = _t(d['nama']),
        jumlah = (d['jumlah'] as num?)?.toInt() ?? 0;
  final String nama;
  final int jumlah;
}

/// Kategori peralatan untuk item Papan Periksa / komponen suhu: nama master dicocokkan menurut makna.
Set<String> kategoriPeralatan(Iterable<String> nama, {bool adaSwitching = false}) {
  final hasil = <String>{};
  for (final n in nama) {
    final x = n.trim();
    if (x.isEmpty) continue;
    hasil.add(x);
    if (RegExp(r'arrester|\bLA\b', caseSensitive: false).hasMatch(x)) hasil.add('Arrester');
    if (RegExp(r'switching|\bLBS\b|load\s*break|recloser|sectionali[sz]er|\bABSW?\b|\bDS\b|pemisah', caseSensitive: false).hasMatch(x)) hasil.add('Switching');
    if (RegExp(r'gardu|trafo', caseSensitive: false).hasMatch(x)) hasil.add('Gardu');
  }
  if (adaSwitching) hasil.add('Switching');
  return hasil;
}

/// Koordinat yang SUDAH ada di tiang dibuka lagi di form, apa pun sumbernya; sumber 'peta' tetap 'PETA'.
({String teks, double? akurasi, String sumber})? koordinatAwalTiang(Tiang? t) {
  if (t == null || !t.adaTitik) return null;
  final sumber = t.teks('sumberKoordinat').toLowerCase();
  return (teks: '${t.lat}, ${t.lng}', akurasi: t.akurasiM, sumber: sumber == 'peta' ? 'PETA' : '');
}


/// Pola nomor tiang baru (spec 2026-12-09 §1, sama dengan server): utama TOKEN.NNNN, cabang TOKEN.NNNN-A.NNNN, akhiran huruf = tiang sisip.
final polaNomorBaru = RegExp(r'^[A-Z][A-Z0-9]{2,11}\.\d{4}(?:-[A-D]\.\d{4})?(?:[A-Z]{1,2})?$');

/// Pola nomor lama (masa transisi, tetap terbaca): awalan 3 huruf + 4 angka, lalu .C#### / .B####.
