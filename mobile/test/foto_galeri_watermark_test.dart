import 'dart:io';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:image_picker/image_picker.dart';
import 'package:path/path.dart' as p;
import 'package:sisi_row/features/hartek/foto_lapangan.dart';
import 'package:sisi_row/features/row/foto_repository.dart';
import 'package:sisi_row/features/row/watermark.dart';

/// Rata-rata luminans persegi panjang relatif (0..1) — satu piksel bisa jatuh di huruf putih watermark.
double _rata(img.Image g, double x0, double y0, double x1, double y1) {
  var jml = 0.0, n = 0;
  for (var y = (g.height * y0).round(); y < (g.height * y1).round(); y++) {
    for (var x = (g.width * x0).round(); x < (g.width * x1).round(); x++) {
      jml += g.getPixel(x, y).luminance;
      n++;
    }
  }
  return jml / n;
}

/// Foto uji potret (tinggi > lebar) gradien terang: foto galeri boleh potret, kamera SiSi wajib landscape.
Uint8List _fotoPotret(int w, int h) {
  final g = img.Image(width: w, height: h);
  final r = Random(3);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      final n = r.nextInt(9) - 4;
      int v(int a) => (a + n).clamp(0, 255);
      g.setPixelRgb(x, y, v(170 + 80 * x ~/ w), v(170 + 80 * y ~/ h), v(210));
    }
  }
  return Uint8List.fromList(img.encodeJpg(g, quality: 90));
}

DataWatermark _wm() => DataWatermark(
      kodeEksekusi: 'IJR-16130261210001-PNY.001-TJR.001',
      ulp: 'Toboali',
      tim: 'Inspeksi 01',
      subTim: 'Budi',
      penyulang: 'PNY-A',
      section: 'ACR Palas',
      waktu: DateTime.utc(2026, 12, 10),
      koordinat: '-3.012345, 106.512345',
      diameter: null,
      jenis: 'Isolator retak',
      slot: 'Temuan',
      modul: 'INSPEKSI JARINGAN',
      labelKode: 'Kode Inspeksi',
      labelSubTim: 'Akun',
      tampilDiameter: false,
    );

void main() {
  late Directory tmp;
  setUp(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    tmp = await Directory.systemTemp.createTemp('sisi_galeri_wm');
    // path_provider: semua jalur dokumen = folder sementara uji (pola sama dengan insjar_screen_ui_test)
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(const MethodChannel('plugins.flutter.io/path_provider'), (c) async => tmp.path);
  });
  tearDown(() async => tmp.delete(recursive: true));

  test('DataWatermark.copyWith(sumber): hanya tanda yang berubah, isi baris sama', () {
    final a = _wm();
    final b = a.copyWith(sumber: 'GALERI');
    expect([a.sumber, b.sumber], ['KAMERA', 'GALERI']);
    expect(b.copyWith(waktu: DateTime.utc(2026, 1, 1)).sumber, 'GALERI', reason: 'sumber terbawa saat copyWith lain');
  });

  testWidgets('foto galeri temuan inspeksi: ber-watermark (blok gelap kiri bawah), potret diterima, berawalan galeri_, tanpa meta GPS', (t) async {
    await t.runAsync(() async {
      final src = File(p.join(tmp.path, 'asal.jpg'))..writeAsBytesSync(_fotoPotret(900, 1400));
      final f = FotoBaru(XFile(src.path), 'GALERI', diambil: DateTime.utc(2026, 12, 9, 3));
      final path = await FotoLapangan.simpanGaleriBerWatermark(f, _wm(), 'insjar');
      expect(FotoLapangan.dariGaleri(path), isTrue, reason: 'awalan galeri_ dipertahankan');
      expect(File('$path.meta.json').existsSync(), isFalse, reason: 'foto galeri tidak punya GPS / jam jepret kamera');
      final asli = img.decodeJpg(src.readAsBytesSync())!;
      final hasil = img.decodeJpg(File(path).readAsBytesSync())!;
      expect(hasil.height, greaterThan(hasil.width), reason: 'tetap potret');
      // blok watermark gelap di kiri bawah: rata-rata luminans turun jauh; pojok kanan atas dibiarkan (hanya logo kecil)
      expect(_rata(hasil, 0.02, 0.85, 0.40, 0.98), lessThan(_rata(asli, 0.02, 0.85, 0.40, 0.98) * 0.85));
    });
  });

  testWidgets('foto galeri tanpa watermarkGaleri (simpanGaleri): tidak diberi watermark, isi piksel sama dengan perkecilan', (t) async {
    await t.runAsync(() async {
      final src = File(p.join(tmp.path, 'asal.jpg'))..writeAsBytesSync(_fotoPotret(900, 1400));
      final f = FotoBaru(XFile(src.path), 'GALERI');
      final polos = await FotoLapangan.simpanGaleri(f, 'insjar');
      final hasil = img.decodeJpg(File(polos).readAsBytesSync())!;
      final asli = img.decodeJpg(src.readAsBytesSync())!;
      expect(_rata(hasil, 0.02, 0.85, 0.40, 0.98), closeTo(_rata(asli, 0.02, 0.85, 0.40, 0.98), 6), reason: 'kiri bawah tidak digelapkan');
    });
  });

  testWidgets('berkas bukan JPEG ditolak dengan pesan jelas', (t) async {
    await t.runAsync(() async {
      final src = File(p.join(tmp.path, 'x.png'))..writeAsBytesSync([0x89, 0x50, 0x4E, 0x47, 0, 0]);
      final f = FotoBaru(XFile(src.path), 'GALERI');
      await expectLater(FotoLapangan.simpanGaleriBerWatermark(f, _wm(), 'insjar'), throwsA(predicate((e) => '$e'.contains('JPEG'))));
    });
  });
}
