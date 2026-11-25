import 'dart:io';
import 'dart:typed_data';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

/// Penyimpanan lokal foto dan video kamera di folder aplikasi `kamera/` (seperti galeri di dalam aplikasi).
/// Setiap foto / video langsung disimpan saat jadi; yang lebih tua dari [hariSimpan] hari dihapus otomatis.
/// Nama berkas memuat waktu (ms epoch), jadi urutan dan umur dibaca dari nama tanpa membuka berkas.
/// Video (25 Nov 2026): `SiSi_Video_<ms>_<n>.mp4`, gambar mininya di `kamera/mini/<nama video>.jpg`.
class FotoLokal {
  FotoLokal({Future<Directory> Function()? folder, this.hariSimpan = 90}) : _folder = folder ?? _folderBawaan;

  final Future<Directory> Function() _folder;
  final int hariSimpan;

  static Future<Directory> _folderBawaan() async => Directory(p.join((await getApplicationDocumentsDirectory()).path, 'kamera'));

  static final RegExp _pola = RegExp(r'^SiSi_(?:Kamera_(\d{10,})_\d+\.jpg|Video_(\d{10,})_\d+\.mp4)$');
  int _urut = 0;

  /// Waktu foto / video dari nama berkas; null bila bukan berkas kamera ini.
  static DateTime? waktuDari(String path) {
    final m = _pola.firstMatch(p.basename(path));
    return m == null ? null : DateTime.fromMillisecondsSinceEpoch(int.parse(m.group(1) ?? m.group(2)!), isUtc: true);
  }

  static bool video(String path) => path.toLowerCase().endsWith('.mp4');

  /// Gambar mini video (dibuat sesudah rekam selesai; bisa belum ada).
  static File mini(File video) => File(p.join(p.dirname(video.path), 'mini', '${p.basename(video.path)}.jpg'));

  /// Berkas tujuan video baru (perekam menulis langsung ke sini).
  Future<File> berkasVideoBaru(DateTime waktu) async {
    final dir = await _folder();
    await dir.create(recursive: true);
    return File(p.join(dir.path, 'SiSi_Video_${waktu.millisecondsSinceEpoch}_${_urut++}.mp4'));
  }

  Future<File> simpan(Uint8List jpeg, DateTime waktu) async {
    final dir = await _folder();
    await dir.create(recursive: true);
    final f = File(p.join(dir.path, 'SiSi_Kamera_${waktu.millisecondsSinceEpoch}_${_urut++}.jpg'));
    await f.writeAsBytes(jpeg, flush: true);
    return f;
  }

  /// Terbaru dulu (foto dan video bercampur, diurutkan menurut waktu di nama).
  Future<List<File>> daftar() async {
    final dir = await _folder();
    if (!await dir.exists()) return [];
    final hasil = <File>[
      await for (final e in dir.list())
        if (e is File && waktuDari(e.path) != null) e,
    ];
    hasil.sort((a, b) {
      final w = waktuDari(b.path)!.compareTo(waktuDari(a.path)!);
      return w != 0 ? w : p.basename(b.path).compareTo(p.basename(a.path));
    });
    return hasil;
  }

  Future<void> hapus(File f) async {
    for (final x in [f, if (video(f.path)) mini(f)]) {
      try {
        await x.delete();
      } on PathNotFoundException {
        // sudah tidak ada
      }
    }
  }

  /// Hapus foto / video yang lebih tua dari [hariSimpan] hari. Mengembalikan jumlah yang dihapus.
  Future<int> bersihkan(DateTime sekarang) async {
    final batas = sekarang.subtract(Duration(days: hariSimpan));
    var n = 0;
    for (final f in await daftar()) {
      final w = waktuDari(f.path);
      if (w != null && w.isBefore(batas)) {
        await hapus(f);
        n++;
      }
    }
    return n;
  }
}
