/// 11 Des 2026 (Ketua): penyulang tiang belum terverifikasi diisi petugas di kartu 1 "Foto & Titik Tiang"
/// (Jumlah Penyulang 1-3, lalu per penyulang: Penyulang -> Section -> Segmen). Model murni, tanpa Flutter.
/// Payload `sirkuit` ikut kirimFotoTiangPetugas (kontrak: list 1-3 {penyulang, sectionId, segmenId}).
class PenyulangAwal {
  PenyulangAwal({this.penyulang = '', this.sectionId = '', this.segmenId = ''});
  String penyulang, sectionId, segmenId;

  bool get lengkap => penyulang.isNotEmpty && sectionId.isNotEmpty && segmenId.isNotEmpty;
  Map<String, String> get payload => {'penyulang': penyulang, 'sectionId': sectionId, 'segmenId': segmenId};
}

class DaftarPenyulangAwal {
  static const maks = 3;

  final List<PenyulangAwal> blok = [];

  /// Jumlah penyulang yang dipilih petugas (0 = belum dipilih).
  int get banyak => blok.length;

  /// Atur jumlah penyulang (1-3): blok baru kosong, blok yang tetap dipertahankan, kelebihan dipotong dari belakang.
  void jumlah(int n) {
    final t = n.clamp(1, maks);
    while (blok.length < t) {
      blok.add(PenyulangAwal());
    }
    if (blok.length > t) blok.removeRange(t, blok.length);
  }

  void pilihPenyulang(int i, String p) {
    if (i < 0 || i >= blok.length) return;
    final b = blok[i];
    if (b.penyulang == p) return;
    b.penyulang = p;
    b.sectionId = '';
    b.segmenId = '';
  }

  /// Section hanya bisa dipilih setelah penyulang.
  void pilihSection(int i, String id) {
    if (i < 0 || i >= blok.length || blok[i].penyulang.isEmpty) return;
    if (blok[i].sectionId == id) return;
    blok[i].sectionId = id;
    blok[i].segmenId = '';
  }

  /// Segmen hanya bisa dipilih setelah section.
  void pilihSegmen(int i, String id) {
    if (i < 0 || i >= blok.length || blok[i].sectionId.isEmpty) return;
    blok[i].segmenId = id;
  }

  /// Blok [i] memakai penyulang yang sudah dipilih blok sebelumnya (blok belakangan yang ditandai).
  bool kembar(int i) {
    if (i < 0 || i >= blok.length || blok[i].penyulang.isEmpty) return false;
    for (var k = 0; k < i; k++) {
      if (blok[k].penyulang == blok[i].penyulang) return true;
    }
    return false;
  }

  /// Bagian blok [i] yang belum benar (kosong = blok lengkap).
  List<String> galat(int i) {
    final b = blok[i];
    return [
      if (kembar(i)) 'Penyulang kembar' else if (b.penyulang.isEmpty) 'Penyulang',
      if (b.sectionId.isEmpty) 'Section',
      if (b.segmenId.isEmpty) 'Segmen',
    ];
  }

  bool get lengkap => blok.isNotEmpty && [for (var i = 0; i < blok.length; i++) galat(i)].every((g) => g.isEmpty);

  /// Pesan kekurangan untuk bar simpan / snackbar.
  List<String> get kurang => blok.isEmpty
      ? const ['Jumlah penyulang']
      : [
          for (var i = 0; i < blok.length; i++)
            if (galat(i).isNotEmpty) 'Penyulang ${i + 1}: ${galat(i).join(', ')}',
        ];

  /// Penyulang yang boleh ditawarkan di blok [i]: semua kecuali yang sudah dipilih blok lain (pilihan blok ini sendiri tetap ada).
  List<String> pilihanBebas(Iterable<String> semua, int i) => [
        for (final p in semua)
          if (p == blok[i].penyulang || !blok.asMap().entries.any((e) => e.key != i && e.value.penyulang == p)) p
      ];

  List<String> get daftarNama => [for (final b in blok) b.penyulang];

  /// Kunci `sirkuit` kirimFotoTiangPetugas; kosong bila belum lengkap.
  List<Map<String, String>> get payload => lengkap ? [for (final b in blok) b.payload] : const [];
}
