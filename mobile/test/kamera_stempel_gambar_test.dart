import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:sisi_row/features/kamera/stempel_data.dart';
import 'package:sisi_row/features/row/watermark.dart';
import 'package:sisi_row/features/kamera/stempel_gambar.dart';

DataStempel _data({String rincian = 'Cek tiang PLS0001', bool gps = true}) => DataStempel(
      unit: 'Toboali',
      rincian: rincian,
      waktu: DateTime.utc(2026, 11, 24, 7, 32),
      namaPetugas: 'Budi Santoso',
      lat: gps ? -3.00012 : null,
      lng: gps ? 106.50051 : null,
      akurasiM: gps ? 4 : null,
    );

/// Foto uji gradien terang (mendekati putih di kanan-bawah); derau halus bila [derau].
Uint8List _foto(int w, int h, {bool derau = false}) {
  final r = Random(7);
  final g = img.Image(width: w, height: h);
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      final n = derau ? r.nextInt(17) - 8 : 0;
      int v(int a) => (a + n).clamp(0, 255);
      g.setPixelRgb(x, y, v(150 + 100 * x ~/ w), v(150 + 100 * y ~/ h), v(200));
    }
  }
  return Uint8List.fromList(img.encodeJpg(g, quality: 92));
}

void main() {
  group('hitungTataLetak', () {
    test('lanskap 1600x1200', () {
      final t = hitungTataLetak(1600, 1200, _data());
      expect(t.lanskap, isTrue);
      expect(t.blok.height, closeTo(0.36 * 1200, 0.01)); // lanskap: tinggi penuh, lebar mengikuti isi
      expect(t.blok.width, lessThanOrEqualTo(0.40 * 1600)); // font uji (Ahem) lebar, jadi bisa penuh
      expect(t.blok.width, greaterThan(0.25 * 1600));
      expect(t.peta.width, closeTo(0.15 * 1600, 0.01 * 1600));
      const batas = ui.Rect.fromLTWH(0, 0, 1600, 1200);
      expect(batas.contains(t.blok.topLeft) && batas.contains(t.blok.bottomRight - const ui.Offset(0.01, 0.01)), isTrue);
      expect(t.blok.left, 0);
      expect(t.blok.bottom, closeTo(1200, 0.01));
      expect(t.peta.overlaps(t.blok), isFalse);
      expect(t.merek.right, greaterThan(1600 * 0.9));
      expect(t.merek.top, lessThan(1200 * 0.1));
      expect(t.peta.left, closeTo(0.02 * 1600, 0.01));
      expect(t.peta.top, closeTo(0.02 * 1600, 0.01));
    });

    test('potret 1200x1600', () {
      final t = hitungTataLetak(1200, 1600, _data());
      expect(t.lanskap, isFalse);
      expect(t.blok.width, closeTo(0.48 * 1200, 0.01)); // potret: lebar penuh, tinggi mengikuti isi
      expect(t.blok.height, lessThan(0.40 * 1600));
      expect(t.blok.height, greaterThan(0.20 * 1600));
      expect(t.peta.width, closeTo(0.27 * 1200, 0.01 * 1200));
      expect(t.peta.overlaps(t.blok), isFalse);
      expect(t.merek.overlaps(t.peta), isFalse);
    });

    test('foto persegi diperlakukan lanskap', () {
      expect(hitungTataLetak(1000, 1000, _data()).lanskap, isTrue);
    });

    test('blok tidak melebihi batas untuk semua ukuran dan isi rincian; potret berlebar tetap', () {
      final panjang = 'x' * 60;
      final banyak = List.generate(80, (i) => 'kata$i').join(' ');
      for (final r in [panjang, banyak]) {
        for (final (w, h) in [(1600.0, 1200.0), (1200.0, 1600.0), (640.0, 480.0)]) {
          final t = hitungTataLetak(w, h, _data(rincian: r));
          final l = w >= h;
          final maxW = (l ? 0.40 : 0.48) * w, maxH = (l ? 0.55 : 0.40) * h;
          expect(t.blok.width, lessThanOrEqualTo(maxW + 0.01), reason: '$w x $h');
          expect(t.blok.height, lessThanOrEqualTo(maxH + 0.01), reason: '$w x $h');
          if (!l) expect(t.blok.width, closeTo(maxW, 0.01), reason: '$w x $h'); // potret: lebar tetap penuh
        }
      }
    });

    test('lanskap: rincian panjang turun ke bawah (blok lebih tinggi), huruf tidak mengecil', () {
      final pendek = hitungTataLetak(1600, 1200, _data(rincian: 'Cek'));
      final panjang = hitungTataLetak(1600, 1200, _data(rincian: 'Pemeriksaan jaringan tegangan menengah penyulang Toboali 3 ' * 1));
      expect(panjang.barisSub, greaterThan(pendek.barisSub));
      expect(panjang.blok.height, greaterThan(pendek.blok.height));
      expect(panjang.u, closeTo(pendek.u, 0.0001));
    });

    test('rincian pendek membuat blok potret lebih rendah dari rincian panjang', () {
      final pendek = hitungTataLetak(1200, 1600, _data(rincian: 'a'));
      final panjang = hitungTataLetak(1200, 1600, _data(rincian: List.generate(40, (i) => 'kata$i').join(' ')));
      expect(pendek.blok.height, lessThanOrEqualTo(panjang.blok.height));
    });
  });

  group('pasangStempel', () {
    Future<img.Image> dekode(Uint8List b) async => img.decodeJpg(b)!;

    testWidgets('lanskap tanpa peta: ukuran sama, tengah blok lebih gelap, pojok kanan-bawah utuh', (t) async {
      await t.runAsync(() async {
        final asli = _foto(1600, 1200);
        final hasil = await pasangStempel(asli, _data());
        final a = img.decodeJpg(asli)!, b = await dekode(hasil);
        expect((b.width, b.height), (1600, 1200));
        final tl = hitungTataLetak(1600, 1200, _data());
        // sudut kiri-bawah blok yang kosong (di bawah baris Petugas) harus lebih gelap
        final px = (tl.blok.left + tl.blok.width * 0.97).round(), py = (tl.blok.bottom - tl.blok.height * 0.03).round();
        expect(b.getPixel(px, py).luminance, lessThan(a.getPixel(px, py).luminance));
        final ra = a.getPixel(1590, 1190), rb = b.getPixel(1590, 1190);
        expect((ra.r - rb.r).abs() + (ra.g - rb.g).abs() + (ra.b - rb.b).abs(), lessThan(6));
      });
    });

    testWidgets('potret dan dengan peta jadi', (t) async {
      await t.runAsync(() async {
        final rec = ui.PictureRecorder();
        ui.Canvas(rec).drawRect(const ui.Rect.fromLTWH(0, 0, 256, 256), ui.Paint()..color = const ui.Color(0xFF88AA66));
        final peta = await rec.endRecording().toImage(256, 256);
        final hasil = await pasangStempel(_foto(1200, 1600), _data(gps: false), peta: peta);
        final b = img.decodeJpg(hasil)!;
        expect((b.width, b.height), (1200, 1600));
      });
    });

    testWidgets('foto besar diperkecil ke 1600 dan hasil <= 2 MB', (t) async {
      await t.runAsync(() async {
        final hasil = await pasangStempel(_foto(2400, 1800, derau: true), _data());
        final b = img.decodeJpg(hasil)!;
        expect((b.width, b.height), (1600, 1200));
        expect(hasil.lengthInBytes, lessThanOrEqualTo(2 * 1024 * 1024));
      });
    });
  });

  group('stempel foto modul (Watermark.pasang)', () {
    final wm = DataWatermark(
      kodeEksekusi: 'R01-16130261003001-PNY.001-EKS.001',
      ulp: 'Toboali',
      tim: 'ROW 1',
      subTim: 'Sub 2',
      penyulang: 'PLS-01',
      section: 'SEC-3',
      waktu: DateTime.utc(2026, 11, 24, 7, 32, 9),
      koordinat: '-3.000120, 106.500510',
      akurasiM: 4.6,
      diameter: 30,
      jenis: 'Pemangkasan',
      slot: 'Sebelum',
      modul: 'ROW',
    );

    test('stempelDari: kode jadi sub-judul, label modul ikut, baris diringkas per kebutuhan, tanpa peta, tanggal ber-WIB', () {
      final d = stempelDari(wm);
      expect(d.subJudul, 'Kode Eksekusi: R01-16130261003001-PNY.001-EKS.001'); // label + kode = sub-judul besar
      expect(d.tagModul, 'ROW');
      expect(d.judul, 'ULP Toboali');
      expect(d.baris, [
        'Foto Sebelum',
        'Tim ROW 1 · Sub-Tim Sub 2',
        'Penyulang PLS-01 · Section SEC-3',
        'Pemangkasan · Ø 30 cm',
        'Koordinat: -3.000120, 106.500510 (±5 m)',
      ]);
      expect(d.denganPeta, isFalse);
      expect(d.tanggal, endsWith('WIB'));
    });

    test('stempelDari: P0 memakai Kode P0, tanpa diameter; BA memakai No Gardu + bagian foto', () {
      final p0 = stempelDari(DataWatermark(
        kodeEksekusi: 'P0-2026-0012',
        ulp: 'Toboali',
        tim: 'Yandal 1',
        subTim: 'Budi, Ani',
        penyulang: 'PLS-01',
        section: null,
        waktu: DateTime.utc(2026, 11, 24),
        koordinat: null,
        diameter: null,
        jenis: 'Pengecekan',
        slot: 'Sebelum',
        labelKode: 'Kode P0',
        labelSubTim: 'Petugas',
        tampilDiameter: false,
        modul: 'P0',
      ));
      expect(p0.subJudul, 'Kode P0: P0-2026-0012');
      expect(p0.tagModul, 'P0');
      expect(p0.baris, ['Foto Sebelum', 'Tim Yandal 1 · Petugas Budi, Ani', 'Penyulang PLS-01', 'Pengecekan', 'Koordinat: -']);

      final ba = stempelDari(DataWatermark(
        kodeEksekusi: 'GD-001',
        ulp: 'Toboali',
        tim: '',
        subTim: '',
        penyulang: null,
        section: null,
        waktu: DateTime.utc(2026, 11, 24),
        koordinat: '-3.1, 106.5',
        diameter: null,
        jenis: 'Penggantian',
        slot: 'Kubikel',
        judulKhusus: 'BA Penggantian',
        modul: 'BA',
        barisKhusus: [('No Gardu', 'GD-001'), ('Foto', 'Kubikel'), ('Tanggal', 'x'), ('Koordinat', '-3.1, 106.5 (input)')],
      ));
      expect(ba.subJudul, 'No Gardu: GD-001');
      expect(ba.baris, ['BA Penggantian · Kubikel', 'Koordinat: -3.1, 106.5 (input)']);
    });

    test('Hartek: label Kode Pekerjaan / Kode Rincian; foto galeri tidak menampilkan Sumber', () {
      final d = stempelDari(DataWatermark(
        kodeEksekusi: 'HP-0042',
        ulp: 'Toboali',
        tim: 'Hartek 1',
        subTim: 'Budi',
        penyulang: null,
        section: null,
        waktu: DateTime.utc(2026, 11, 24),
        koordinat: null,
        diameter: null,
        jenis: 'Ganti isolator',
        slot: 'Sesudah',
        sumber: 'GALERI',
        labelKode: 'Kode Pekerjaan',
        labelSubTim: 'Akun',
        tampilDiameter: false,
        modul: 'HARTEK',
      ));
      expect(d.subJudul, 'Kode Pekerjaan: HP-0042');
      expect(d.tagModul, 'HARTEK');
      expect(d.baris.any((b) => b.startsWith('Sumber')), isFalse);
    });

    test('foto modul: kode satu baris penuh (tidak turun), huruf mengecil bila kode panjang, blok tetap di batas lebar', () {
      DataWatermark dengan(String kode) => DataWatermark(
            kodeEksekusi: kode,
            ulp: 'Toboali',
            tim: 'ROW 1',
            subTim: 'Sub 2',
            penyulang: 'PLS-01',
            section: 'SEC-3',
            waktu: DateTime.utc(2026, 11, 24),
            koordinat: '-3.000120, 106.500510',
            diameter: 30,
            jenis: 'Pemangkasan',
            slot: 'Sebelum',
            modul: 'ROW',
          );
      final pendek = hitungTataLetak(1600, 1200, stempelDari(dengan('EKS.001')));
      final panjang = hitungTataLetak(1600, 1200, stempelDari(dengan('R01-16130261003001-PNY.001-EKS.001-TAMBAHAN-PANJANG-SEKALI')));
      for (final t in [pendek, panjang]) {
        expect(t.barisSub, 1);
        expect(t.blok.width, lessThanOrEqualTo(0.70 * 1600 + 0.01));
      }
      expect(panjang.u, lessThanOrEqualTo(pendek.u)); // kode panjang = huruf tidak lebih besar
    });

    test('foto menu Kamera tidak punya label modul', () {
      expect(_data().tagModul, isNull);
    });

    test('banyak baris: blok lanskap tetap di dalam batas (tinggi <= 55%, lebar <= 70%)', () {
      final t = hitungTataLetak(1600, 1200, stempelDari(wm));
      expect(t.blok.height, lessThanOrEqualTo(0.55 * 1200 + 0.01));
      expect(t.blok.width, lessThanOrEqualTo(0.70 * 1600 + 0.01));
      expect(t.blok.left, 0);
      expect(t.blok.bottom, closeTo(1200, 0.01));
    });

    testWidgets('Watermark.pasang: ukuran sama, blok gelap di kiri bawah, pojok kanan-bawah utuh', (t) async {
      await t.runAsync(() async {
        final asli = _foto(1600, 1200);
        final hasil = await Watermark.pasang(asli, wm);
        final a = img.decodeJpg(asli)!, b = img.decodeJpg(hasil)!;
        expect((b.width, b.height), (1600, 1200));
        final tl = hitungTataLetak(1600, 1200, stempelDari(wm));
        final px = (tl.blok.left + tl.blok.width * 0.97).round(), py = (tl.blok.bottom - tl.blok.height * 0.03).round();
        expect(b.getPixel(px, py).luminance, lessThan(a.getPixel(px, py).luminance));
        final ra = a.getPixel(1590, 1190), rb = b.getPixel(1590, 1190);
        expect((ra.r - rb.r).abs() + (ra.g - rb.g).abs() + (ra.b - rb.b).abs(), lessThan(6));
      });
    });
  });
}
