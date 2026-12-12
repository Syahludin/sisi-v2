/// Papan Periksa tiang Inspeksi Jaringan (rencana 2 Des 2026 tahap D; aturan spec realisasi-tiang v19-v27).
/// Berkas ini murni Dart (tanpa Flutter): master, isian per item, kunci temuan terbuka, validasi, dan bentuk kiriman ke `simpanInspeksiTiang`.
library;

import 'dart:typed_data';

String _t(Object? v) => v == null ? '' : v.toString().trim();
int _i(Object? v, [int dasar = 0]) => v is num ? v.toInt() : int.tryParse(_t(v)) ?? dasar;
bool _ya(Object? v) => v == true || const ['YA', 'TRUE', '1'].contains(_t(v).toUpperCase());
List<Map<String, dynamic>> _daftar(Object? v) => [
      for (final x in (v is List ? v : const [])) if (x is Map) Map<String, dynamic>.from(x)
    ];

/// Satu item Papan Periksa (master `db_Checklist_Tiang`).
class ItemPapan {
  ItemPapan(Map<String, dynamic> j)
      : itemId = _t(j['itemId']),
        kelompok = _t(j['kelompok']),
        subKelompok = _t(j['subKelompok']),
        label = _t(j['label']),
        fasa = _t(j['fasa']),
        fasaNama = _t(j['fasaNama']),
        perluPeralatan = _t(j['perluPeralatan']),
        tier = _t(j['tier']),
        dipakaiBersama = _ya(j['dipakaiBersama']);

  final String itemId, kelompok, subKelompok, label, fasa, fasaNama, perluPeralatan, tier;

  /// ROW, Akar Merambat, Tiang: tiangnya satu fisik, jadi temuan terbukanya berlaku untuk semua penyulang (aturan v19-1).
  final bool dipakaiBersama;

  /// Kotak di Papan Periksa Tier 1 (item `tier = 2` hanya tempat temuan Tier 2).
  bool get kotakTier1 => tier != '2';

  /// Judul kotak: fasa + nama fasa (Jalan / Tengah / Hutan) untuk kelompok berfasa.
  String get judulKotak => fasa.isEmpty ? label : '$fasa${fasaNama.isEmpty ? '' : ' · $fasaNama'}';
}

/// Satu jenis temuan Papan Periksa (master `db_Jenis_Temuan` yang punya kelompok).
class JenisPapan {
  JenisPapan(Map<String, dynamic> j)
      : jenisTemuanId = _t(j['jenisTemuanId']),
        nama = _t(j['nama']),
        kelompok = _t(j['kelompok']),
        item = [for (final x in (j['item'] is List ? j['item'] as List : const [])) _t(x)].where((x) => x.isNotEmpty).toList(),
        tier = _t(j['tier']),
        pakaiJumlah = _ya(j['pakaiJumlah']),
        satuan = _t(j['satuan']);

  final String jenisTemuanId, nama, kelompok, tier, satuan;
  final List<String> item;
  final bool pakaiJumlah;

  static final _polaFasa = RegExp(r'\(\s*Fasa\s+([RST])\s*\)', caseSensitive: false);

  /// Fasa yang disebut di nama jenis, mis. "Isolator Pecah (Fasa R)" = 'R'; '' bila tidak menyebut.
  String get fasaNama => _polaFasa.firstMatch(nama)?.group(1)?.toUpperCase() ?? '';

  bool untuk(ItemPapan i) {
    if (kelompok != i.kelompok) return false;
    if (item.isNotEmpty && !item.contains(i.itemId)) return false;
    if (tier.isNotEmpty && tier != '1') return false;
    // jenis yang menyebut fasa hanya tampil di item fasa itu (v v3-v5)
    return fasaNama.isEmpty || i.fasa.isEmpty || fasaNama == i.fasa;
  }
}

/// Master Papan Periksa dari `getMasterInspeksiTiang`.
class MasterPapan {
  MasterPapan(Map<String, dynamic> j)
      : item = [for (final x in _daftar(j['checklist'])) ItemPapan(x)],
        jenis = [for (final x in _daftar(j['jenisTemuan'])) JenisPapan(x)],
        batasSuhu = _daftar(j['batasSuhu']),
        jenisSambungan = _daftar(j['jenisSambungan']);

  final List<ItemPapan> item;
  final List<JenisPapan> jenis;
  final List<Map<String, dynamic>> batasSuhu, jenisSambungan;

  bool get kosong => item.where((i) => i.kotakTier1).isEmpty;

  JenisPapan? jenisById(String id) => jenis.where((j) => j.jenisTemuanId == id).firstOrNull;
}

/// Temuan yang masih terbuka pada tiang (belum ditindaklanjuti tim perbaikan): melekat dan terkunci di Papan Periksa.
class TemuanTerbuka {
  TemuanTerbuka(Map<String, dynamic> j)
      : json = Map.unmodifiable(j),
        temuanId = _t(j['temuanId']),
        kode = _t(j['kodeTemuan']),
        tiangId = _t(j['tiangId']),
        penyulang = _t(j['penyulang']),
        itemId = _t(j['itemId']),
        jenisTemuanId = _t(j['jenisTemuanId']),
        jenisTemuan = _t(j['jenisTemuan']),
        statusWo = _t(j['statusWo']),
        fasa = _t(j['fasa']),
        jumlah = j['jumlah'] is num ? (j['jumlah'] as num).toInt() : 1;

  final String temuanId, kode, tiangId, penyulang, itemId, jenisTemuanId, jenisTemuan, statusWo, fasa;
  final int jumlah;

  /// Bentuk asal (disimpan ke HP untuk dipakai tanpa sinyal).
  final Map<String, dynamic> json;

  /// "Dalam WO-..." / "Penugasan" untuk label kunci.
  String get keadaan => statusWo.isEmpty ? 'belum ditindaklanjuti' : switch (statusWo) { 'TERKIRIM' => 'WO diteruskan', 'DIKERJAKAN' => 'WO dikerjakan', _ => statusWo.toLowerCase() };
}

enum StatusItem {
  baik('BAIK', 'Baik'),
  adaTemuan('ADA_TEMUAN', 'Ada Temuan'),
  tidakDicek('TIDAK_DICEK', 'Tidak Dicek');

  const StatusItem(this.kode, this.label);
  final String kode, label;
}

/// Satu kartu temuan baru di sebuah item: jenis (dropdown kelompok), foto (wajib), keterangan tambahan, jumlah (hanya jenis berjumlah).
class TemuanIsian {
  TemuanIsian({this.jenisTemuanId = '', this.keterangan = '', this.jumlah = 1, this.fotoPath = ''});

  /// Temuan yang sudah tersimpan di server: id + slot foto (TEMUAN / TIANG) yang SUDAH ada di server (foto lokal HP dihapus setelah terkirim).
  String temuanId = '';
  Set<String> fotoServer = {};

  /// Unduh foto server slot ini (miniatur); diisi layar. null = tidak bisa.
  Future<Uint8List?> Function(String slot)? muatFoto;

  /// Foto temuan (slot TEMUAN). Foto tiang tidak diambil di HP: server menyalin foto tiang dari data verifikasi (M4, 6 Des 2026).
  String jenisTemuanId, keterangan, fotoPath;
  int jumlah;

  /// Temuan yang sudah tersimpan di server hari ini (S11): foto lama tetap di server, jadi foto baru tidak wajib selama jenisnya tidak diganti.
  String kodeServer = '', jenisAsal = '';
  bool get dariServer => kodeServer.isNotEmpty && jenisAsal == jenisTemuanId;

  /// Salinan untuk penyulang lain pada inspeksi gabungan (path foto sama, tidak diunggah ulang di sini).
  TemuanIsian salin() => TemuanIsian(jenisTemuanId: jenisTemuanId, keterangan: keterangan, jumlah: jumlah, fotoPath: fotoPath)
    ..temuanId = temuanId
    ..fotoServer = {...fotoServer}
    ..muatFoto = muatFoto
    ..kodeServer = kodeServer
    ..jenisAsal = jenisAsal;
}

class IsianItem {
  StatusItem? status;

  /// 6 Des 2026: penyulang lain di tiang yang sama tempat status item "dipakai bersama" ini diambil (kosong = diisi petugas).
  String dari = '';
  String keterangan = '';
  final List<TemuanIsian> temuan = [];

  /// Salin status, keterangan, dan daftar temuan dari [s] (kriteria dipakai bersama, inspeksi lebih dari 1 penyulang).
  void tiru(IsianItem s) {
    status = s.status;
    keterangan = s.keterangan;
    temuan.clear();
    temuan.addAll([for (final t in s.temuan) t.salin()]);
  }
}

/// Rekap 4 angka di atas Papan Periksa.
typedef RekapPapan = ({int baik, int temuan, int tidakDicek, int belum});

class PapanPeriksa {
  /// [peralatanPenyulang] = nama peralatan yang dicatat pada penyulang yang diinspeksi (mis. {'Arrester', 'Switching'}): item
  /// `perluPeralatan` hanya tampil bila penyulang punya peralatan itu (v5-2).
  PapanPeriksa({required this.master, required this.penyulang, this.peralatanPenyulang = const {}, List<TemuanTerbuka> terbuka = const []})
      : terbuka = List.unmodifiable(terbuka) {
    for (final i in item) {
      isian[i.itemId] = IsianItem();
    }
    // item yang punya temuan terbuka otomatis Ada Temuan (Baik / Tidak Dicek dinonaktifkan)
    for (final i in item) {
      if (terkunci(i).isNotEmpty) isian[i.itemId]!.status = StatusItem.adaTemuan;
    }
  }

  final MasterPapan master;
  final String penyulang;
  final Set<String> peralatanPenyulang;
  final List<TemuanTerbuka> terbuka;
  final Map<String, IsianItem> isian = {};

  /// Kotak yang tampil, urut master.
  late final List<ItemPapan> item = [
    for (final i in master.item)
      if (i.kotakTier1 && (i.perluPeralatan.isEmpty || peralatanPenyulang.any((p) => p.toLowerCase() == i.perluPeralatan.toLowerCase()))) i
  ];

  /// Kelompok berurutan sesuai kemunculan di master.
  List<String> get kelompok => [
        for (final k in item.map((i) => i.kelompok).toSet()) k
      ];

  List<ItemPapan> itemKelompok(String k) => [for (final i in item) if (i.kelompok == k) i];

  /// Temuan terbuka yang melekat pada [i] di penyulang ini (kelompok dipakai bersama = semua penyulang).
  List<TemuanTerbuka> terkunci(ItemPapan i) =>
      [for (final t in terbuka) if (t.itemId == i.itemId && (i.dipakaiBersama || t.penyulang == penyulang)) t];

  /// Jenis yang bisa dipilih untuk [i] pada kartu [kartu] (null = kartu baru): jenis terbuka / sudah dipilih kartu lain ditandai alasannya.
  List<({JenisPapan jenis, String alasan})> pilihanJenis(ItemPapan i, {TemuanIsian? kartu}) {
    final terkunciId = {for (final t in terkunci(i)) t.jenisTemuanId: t.kode};
    final dipakai = {for (final t in isian[i.itemId]!.temuan) if (!identical(t, kartu) && t.jenisTemuanId.isNotEmpty) t.jenisTemuanId};
    return [
      for (final j in master.jenis)
        if (j.untuk(i))
          (jenis: j, alasan: terkunciId.containsKey(j.jenisTemuanId) ? '${terkunciId[j.jenisTemuanId]} (terbuka)' : dipakai.contains(j.jenisTemuanId) ? 'sudah dipilih di kartu lain' : '')
    ];
  }

  /// Baik / Tidak Dicek ditolak pada item yang punya temuan terbuka.
  bool bolehStatus(ItemPapan i, StatusItem s) => s == StatusItem.adaTemuan || terkunci(i).isEmpty;

  void pilih(ItemPapan i, StatusItem s) {
    if (!bolehStatus(i, s)) return;
    final x = isian[i.itemId]!;
    x.status = s;
    x.dari = '';
    if (s != StatusItem.adaTemuan) x.temuan.clear();
  }

  /// 6 Des 2026 (Ketua): tiang yang sama sudah diinspeksi di penyulang lain hari ini -> item "dipakai bersama" (ROW, Akar Merambat, Kondisi Tiang,
  /// Skur) yang belum diisi mengikuti status di sana (Baik / Tidak Dicek). Item ber-temuan sudah otomatis terkunci lewat temuan terbuka, jadi tidak
  /// disalin. Hanya mengisi yang masih kosong; hasil = jumlah item yang terisi. [asal] = nama penyulang sumber.
  int terapkanDariPenyulangLain(String asal, List<Map<String, dynamic>> item) {
    var n = 0;
    for (final r in item) {
      final i = this.item.where((x) => x.itemId == _t(r['itemId'])).firstOrNull;
      if (i == null || !i.dipakaiBersama) continue;
      final x = isian[i.itemId]!;
      if (x.status != null) continue;
      final st = StatusItem.values.where((s) => s.kode == _t(r['status'])).firstOrNull;
      if (st == null || st == StatusItem.adaTemuan || !bolehStatus(i, st)) continue;
      x.status = st;
      x.dari = asal;
      n++;
    }
    return n;
  }

  /// Tombol "Sisa Baik": semua item kelompok yang belum dipilih menjadi Baik (item terkunci dilewati).
  int sisaBaik(String k) {
    var n = 0;
    for (final i in itemKelompok(k)) {
      final x = isian[i.itemId]!;
      if (x.status == null && bolehStatus(i, StatusItem.baik)) {
        x.status = StatusItem.baik;
        n++;
      }
    }
    return n;
  }

  /// Isi Papan dari isian yang sudah tersimpan hari ini (S11). Item yang tidak dikenal master / tidak tampil dilewati.
  /// Mengembalikan jumlah item yang terisi.
  int muatTersimpan(List<Map<String, dynamic>> tersimpan) {
    var n = 0;
    for (final r in tersimpan) {
      final id = _t(r['itemId']);
      final x = isian[id];
      if (x == null) continue;
      final st = StatusItem.values.where((s) => s.kode == _t(r['status'])).firstOrNull;
      if (st == null) continue;
      x.status = st;
      x.keterangan = _t(r['keterangan']);
      x.temuan.clear();
      for (final t in _daftar(r['temuan'])) {
        x.temuan.add(TemuanIsian(jenisTemuanId: _t(t['jenisTemuanId']), keterangan: _t(t['keterangan']), jumlah: _i(t['jumlah'], 1))
          ..temuanId = _t(t['temuanId'])
          ..fotoServer = {for (final s in (t['fotoServer'] as List? ?? const [])) '$s'}
          ..kodeServer = _t(t['kodeTemuan'])
          ..jenisAsal = _t(t['jenisTemuanId']));
      }
      n++;
    }
    return n;
  }

  /// Tombol "Sisa yang belum: Tidak Dicek": semua item yang belum dipilih menjadi Tidak Dicek (item terkunci dilewati).
  int sisaTidakDicek() {
    var n = 0;
    for (final i in item) {
      final x = isian[i.itemId]!;
      if (x.status == null && bolehStatus(i, StatusItem.tidakDicek)) {
        x.status = StatusItem.tidakDicek;
        n++;
      }
    }
    return n;
  }

  /// Jumlah temuan lama (terbuka) yang terkunci di penyulang ini, seluruh item.
  int get jumlahTerkunci => item.fold(0, (a, i) => a + terkunci(i).length);

  /// Jumlah kartu temuan baru yang sedang diisi.
  int get jumlahTemuanBaru => item.fold(0, (a, i) => a + isian[i.itemId]!.temuan.length);

  TemuanIsian tambahTemuan(ItemPapan i) {
    final x = isian[i.itemId]!..status = StatusItem.adaTemuan;
    final pilihan = pilihanJenis(i).where((p) => p.alasan.isEmpty).toList();
    // bila tinggal satu jenis yang bisa dipakai, langsung terpilih (v3)
    final t = TemuanIsian(jenisTemuanId: pilihan.length == 1 ? pilihan.first.jenis.jenisTemuanId : '');
    x.temuan.add(t);
    return t;
  }

  void hapusTemuan(ItemPapan i, TemuanIsian t) => isian[i.itemId]!.temuan.remove(t);

  RekapPapan get rekap {
    var b = 0, t = 0, d = 0, n = 0;
    for (final i in item) {
      switch (isian[i.itemId]!.status) {
        case StatusItem.baik:
          b++;
        case StatusItem.adaTemuan:
          t++;
        case StatusItem.tidakDicek:
          d++;
        case null:
          n++;
      }
    }
    return (baik: b, temuan: t, tidakDicek: d, belum: n);
  }

  int terisi(String k) => itemKelompok(k).where((i) => isian[i.itemId]!.status != null).length;

  /// Alasan item belum lengkap (kosong = boleh disimpan). Satu kalimat per masalah, menyebut item-nya.
  List<String> get kekurangan {
    final m = <String>[];
    for (final i in item) {
      final x = isian[i.itemId]!;
      final nama = '${i.kelompok} ${i.judulKotak}';
      if (x.status == null) {
        m.add('$nama belum dipilih');
        continue;
      }
      if (x.status != StatusItem.adaTemuan) continue;
      if (x.temuan.isEmpty && terkunci(i).isEmpty) m.add('$nama: tambahkan temuan');
      for (final t in x.temuan) {
        final j = master.jenisById(t.jenisTemuanId);
        if (j == null) {
          m.add('$nama: jenis temuan belum dipilih');
        } else {
          // foto wajib per slot: dari HP (baru diambil) ATAU sudah ada di server
          if (t.fotoPath.isEmpty && !(t.dariServer && t.fotoServer.contains('TEMUAN'))) m.add('$nama · ${j.nama}: foto temuan wajib');
          if (j.pakaiJumlah && t.jumlah < 1) m.add('$nama · ${j.nama}: jumlah minimal 1');
        }
      }
    }
    return m;
  }

  bool get bisaSimpan => kekurangan.isEmpty;

  /// Foto temuan baru yang dikirim menyusul data (aturan offline H4): kunci server = item + jenis temuan pada baris tiang yang sama.
  List<Map<String, dynamic>> fotoMenyusul() => [
        for (final i in item)
          for (final t in isian[i.itemId]!.temuan)
            if (t.fotoPath.isNotEmpty && t.jenisTemuanId.isNotEmpty) {'jenis': 'TEMUAN', 'slot': 'TEMUAN', 'itemId': i.itemId, 'jenisTemuanId': t.jenisTemuanId, 'path': t.fotoPath},
      ];

  /// Isian `item` untuk `simpanInspeksiTiang`; [foto] mengubah path berkas menjadi `{TEMUAN: {sha256, ukuranByte, data}}` (null = tanpa foto).
  List<Map<String, dynamic>> payloadItem({Map<String, dynamic>? Function(String path)? foto}) => [
        for (final i in item)
          {
            'itemId': i.itemId,
            'status': isian[i.itemId]!.status!.kode,
            if (isian[i.itemId]!.keterangan.trim().isNotEmpty) 'keterangan': isian[i.itemId]!.keterangan.trim(),
            'temuan': [
              for (final t in isian[i.itemId]!.temuan)
                {
                  'jenisTemuanId': t.jenisTemuanId,
                  if (t.keterangan.trim().isNotEmpty) 'keterangan': t.keterangan.trim(),
                  // jumlah hanya untuk jenis berjumlah; selain itu dicatat 1 oleh server
                  if (master.jenisById(t.jenisTemuanId)?.pakaiJumlah ?? false) 'jumlah': t.jumlah,
                  if (t.fotoPath.isNotEmpty && foto != null) 'foto': {'TEMUAN': foto(t.fotoPath)},
                },
            ],
          }
      ];
}

/// Inspeksi lebih dari 1 penyulang pada satu tiang (6 Des 2026): satu [PapanPeriksa] per penyulang terpilih, urut pilih.
/// Kriteria dipakai bersama (ROW, Akar Merambat, Kondisi Tiang, Skur) diisi di satu penyulang lalu disalin ke yang lain ([bagikan]).
class PapanGabungan {
  /// [peralatan]: peralatan tiap penyulang terpilih (urut pilih = urutan kiriman; kunci = nama penyulang).
  PapanGabungan({required this.master, required Map<String, Set<String>> peralatan, List<TemuanTerbuka> terbuka = const []})
      : papan = {
          for (final e in peralatan.entries) e.key: PapanPeriksa(master: master, penyulang: e.key, peralatanPenyulang: e.value, terbuka: terbuka)
        };

  final MasterPapan master;
  final Map<String, PapanPeriksa> papan;

  /// Nama penyulang urut pilih (= urutan kiriman).
  List<String> get urutan => papan.keys.toList();

  bool _bersama(String itemId) => master.item.any((i) => i.itemId == itemId && i.dipakaiBersama);

  /// Salin isian kriteria dipakai bersama [itemId] dari [dari] ke penyulang lain. Item per penyulang tidak ikut.
  void bagikan(String dari, String itemId) {
    if (!_bersama(itemId)) return;
    final sumber = papan[dari]!.isian[itemId];
    if (sumber == null || sumber.status == null) return;
    for (final e in papan.entries) {
      if (e.key == dari) continue;
      e.value.isian[itemId]?.tiru(sumber);
    }
  }

  /// Tombol "Sisa Baik" kategori [k] di penyulang [dari]; kriteria dipakai bersama yang terisi ikut ke penyulang lain.
  int sisaBaik(String dari, String k) {
    final n = papan[dari]!.sisaBaik(k);
    for (final i in papan[dari]!.itemKelompok(k)) {
      bagikan(dari, i.itemId);
    }
    return n;
  }

  /// Tombol "Sisa yang belum: Tidak Dicek" untuk semua penyulang. Isian dipakai bersama sudah sama di tiap penyulang
  /// (selalu disalin), jadi tiap penyulang mengisi sisanya sendiri-sendiri.
  void sisaTidakDicek() {
    for (final p in papan.values) {
      p.sisaTidakDicek();
    }
  }

  /// Rekap 4 angka seluruh penyulang terpilih.
  RekapPapan get rekapTotal {
    var b = 0, t = 0, d = 0, n = 0;
    for (final p in papan.values) {
      final r = p.rekap;
      b += r.baik;
      t += r.temuan;
      d += r.tidakDicek;
      n += r.belum;
    }
    return (baik: b, temuan: t, tidakDicek: d, belum: n);
  }

  /// Jumlah kotak yang belum diisi per penyulang.
  Map<String, int> get belumPerPenyulang => {for (final e in papan.entries) e.key: e.value.rekap.belum};

  /// Isian `item` untuk kiriman ke-[i]. Kiriman ke-2 dst. tidak membawa temuan baru kriteria dipakai bersama
  /// (temuan itu sudah terbuka dari kiriman pertama; server memakai temuan terbuka yang ada).
  List<Map<String, dynamic>> payload(int i, {Map<String, dynamic>? Function(String path)? foto}) {
    final isi = papan[urutan[i]]!.payloadItem(foto: foto);
    if (i == 0) return isi;
    return [
      for (final m in isi)
        if (_bersama(m['itemId'] as String)) {...m, 'temuan': <Map<String, dynamic>>[]} else m
    ];
  }

  /// Foto temuan yang dikirim menyusul data untuk kiriman ke-[i]; foto temuan gabungan hanya ikut kiriman pertama.
  List<Map<String, dynamic>> fotoMenyusul(int i) => [
        for (final f in papan[urutan[i]]!.fotoMenyusul())
          if (i == 0 || !_bersama(f['itemId'] as String)) f
      ];
}

/// Koordinat "lat, lng" dari [lat] dan [lng].
String teksKoordinat(double lat, double lng) => '${lat.toStringAsFixed(6)}, ${lng.toStringAsFixed(6)}';

/// Satu laporan Tier (realisasi penyulang + tier) dari `getInspeksiTiangHarian`.
/// Header Inspeksi Jaringan hari ini (`headers[]` pada `getInspeksiTiangHarian`): satu per Tier (R1, 4 Des 2026).
class HeaderHarian {
  HeaderHarian(Map<String, dynamic> j)
      : headerId = _t(j['headerId']),
        kodeHeader = _t(j['kodeHeader']),
        tier = _t(j['tier']),
        kmAwal = _angka(j['kmAwal']),
        kmAkhir = _angka(j['kmAkhir']),
        kendala = _t(j['kendala']),
        revision = _i(j['revision']),
        ditutup = _ya(j['ditutup']);

  final String headerId, kodeHeader;

  /// 'Tier 1' / 'Tier 2'; header lama sebelum rilis R1 = ''.
  final String tier;
  final double? kmAwal, kmAkhir;
  final String kendala;
  final int revision;
  final bool ditutup;

  static double? _angka(Object? v) => v is num ? v.toDouble() : double.tryParse(_t(v));
}

class LaporanTier {
  LaporanTier(Map<String, dynamic> j)
      : realisasiId = _t(j['realisasiId']),
        kode = _t(j['kodeRealisasi']),
        penyulang = _t(j['penyulang']),
        tier = _t(j['tier']),
        section = _t(j['section']),
        totalTiang = _i(j['totalTiang']),
        jumlahTemuan = _i(j['jumlahTemuan']),
        kmAwal = double.tryParse(_t(j['kmAwal'])),
        kmAkhir = double.tryParse(_t(j['kmAkhir'])),
        kendala = _t(j['kendala']),
        ditutupPada = _t(j['ditutupPada']),
        panjangKm = double.tryParse(_t(j['panjangKm'])),
        statusPanjang = _t(j['statusPanjang']);

  final String realisasiId, kode, penyulang, tier, section, kendala, ditutupPada, statusPanjang;
  final int totalTiang, jumlahTemuan;
  final double? kmAwal, kmAkhir, panjangKm;

  bool get terkirim => ditutupPada.isNotEmpty;
  bool get tier1 => tier == 'Tier 1';
}

/// Ringkasan satu penyulang di Laporan Utama.
class RingkasPenyulang {
  RingkasPenyulang(this.nama);
  final String nama;
  final Set<String> tiang1 = {}, tiang2 = {}, tidakDitemukan = {};
  int temuanBaru = 0;
  LaporanTier? laporan1, laporan2;

  /// Tiang diinspeksi = tiang unik (Tier 1 atau Tier 2) + tiang tidak ditemukan (digabung satu angka, v25-2).
  int get tiangDiinspeksi => {...tiang1, ...tiang2, ...tidakDitemukan}.length;
}

/// Ringkasan hari ini dari jawaban `getInspeksiTiangHarian` (kartu hijau + kartu per penyulang di Laporan Utama, v24).
class RingkasanHarian {
  RingkasanHarian(Map<String, dynamic> j) : _json = j {
    final per = <String, RingkasPenyulang>{};
    RingkasPenyulang ambil(String n) => per.putIfAbsent(n, () => RingkasPenyulang(n));
    for (final l in _daftar(j['laporan']).map(LaporanTier.new)) {
      final r = ambil(l.penyulang);
      if (l.tier1) {
        r.laporan1 = l;
      } else {
        r.laporan2 = l;
      }
      laporan.add(l);
    }
    for (final t in _daftar(j['tiang'])) {
      final r = ambil(_t(t['penyulang']));
      final id = _t(t['tiangId']);
      if (_t(t['hasil']) == 'TIDAK_DITEMUKAN') {
        // tanpa riwayat inspeksi = dicatat + tanda ke admin, tidak dihitung (v22-2)
        if (t['dihitung'] != false) r.tidakDitemukan.add(id);
      } else if (_t(t['tier']) == '2') {
        r.tiang2.add(id);
      } else {
        r.tiang1.add(id);
      }
      r.temuanBaru += _i(t['jumlahTemuan']);
      baris.add(t);
    }
    penyulang = per.values.toList()..sort((a, b) => a.nama.compareTo(b.nama));
  }

  final List<LaporanTier> laporan = [];

  /// Header Inspeksi Jaringan hari ini (satu per Tier). Jawaban lama tanpa `headers` = daftar kosong.
  late final List<HeaderHarian> headers = [for (final h in _daftar(_json['headers'])) HeaderHarian(h)];

  /// Header dengan [tier] persis ('Tier 1' / 'Tier 2'); null bila belum dimulai.
  HeaderHarian? headerTier(String tier) {
    for (final h in headers) {
      if (h.tier == tier) return h;
    }
    return null;
  }

  final Map<String, dynamic> _json;
  final List<Map<String, dynamic>> baris = [];
  late final List<RingkasPenyulang> penyulang;

  int get tiangDiinspeksi => penyulang.fold(0, (a, p) => a + p.tiangDiinspeksi);
  int get temuanBaru => penyulang.fold(0, (a, p) => a + p.temuanBaru);
  int get laporanTerkirim => laporan.where((l) => l.terkirim).length;

  /// Tier yang sudah ditutup (km akhir diisi). Menutup Tier = menutup semua penyulang pada Tier itu (K11).
  bool tierDitutup(String tier) => (headerTier(tier)?.ditutup ?? false) || laporan.any((l) => l.tier == tier && l.terkirim);
  double get kmTerlaporkan => laporan.where((l) => l.terkirim && l.panjangKm != null).fold(0.0, (a, l) => a + l.panjangKm!);

  /// Baris tiang hari ini untuk penyulang + tier tertentu (kunci timpa: tiang + penyulang + tier).
  Map<String, dynamic>? tiangTersimpan(String tiangId, String penyulang, String tier) {
    for (final b in baris) {
      if (_t(b['tiangId']) == tiangId && _t(b['penyulang']) == penyulang && _t(b['tier']) == tier) return b;
    }
    return null;
  }

  bool tiangTidakDitemukan(String tiangId) => baris.any((b) => _t(b['tiangId']) == tiangId && _t(b['hasil']) == 'TIDAK_DITEMUKAN');
}

/// Isian Tier 1 satu tiang yang sudah tersimpan hari ini (jawaban `getIsianInspeksiTiang`).
class IsianTersimpan {
  IsianTersimpan(this.item, {this.ditutup = false, this.suhu = const [], this.bebanA, this.tanpaSambungan = false, this.identitas = const {}});
  final List<Map<String, dynamic>> item;

  /// 6 Des 2026: identitas tiang untuk header layar rincian (nomor, penyulang, section, segmen, sisiJalan, tier, jam).
  final Map<String, dynamic> identitas;

  /// Tier 2: titik suhu tersimpan + isian laporan.
  final List<Map<String, dynamic>> suhu;
  final double? bebanA;
  final bool tanpaSambungan;

  /// Laporan Tier penyulang ini sudah dikirim: server menolak simpan ulang.
  final bool ditutup;

  /// Id temuan milik baris ini: bukan "temuan terbuka milik orang lain", jadi tidak mengunci item.
  Set<String> get temuanId => {
        for (final i in item)
          for (final t in _daftar(i['temuan'])) _t(t['temuanId'])
      };
}
