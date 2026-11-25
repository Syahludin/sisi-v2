import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sisi_row/features/kamera/peta_mini.dart';

// PNG 1x1 valid
final Uint8List _png = base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
const _agen = 'SiSi-Tes/1 (contact: a@b.c)';

class _CacheGagal extends CacheKeping {
  _CacheGagal(super.dir);
  @override
  Future<void> tulis(Keping k, Uint8List b, {Duration? umur, String? etag}) async => throw const FileSystemException('disk penuh');
}

void main() {
  group('rencanaPeta', () {
    void cek(double lat, double lng) {
      final r = rencanaPeta(lat, lng);
      expect(r.keping.length, 4);
      final n = 1 << 17;
      for (final k in r.keping) {
        expect(k.z, 17);
        expect(k.x, inInclusiveRange(0, n - 1));
        expect(k.y, inInclusiveRange(0, n - 1));
      }
      expect(r.ofsetX, inInclusiveRange(0, 256));
      expect(r.ofsetY, inInclusiveRange(0, 256));
    }

    test('titik biasa: 4 kepingan bersebelahan, titik di pusat potongan', () {
      final r = rencanaPeta(-3.00012, 106.50051);
      final k = r.keping;
      expect(k[1].x, k[0].x + 1);
      expect(k[1].y, k[0].y);
      expect(k[2].x, k[0].x);
      expect(k[2].y, k[0].y + 1);
      expect(k[3].x, k[1].x);
      expect(k[3].y, k[2].y);
      final n = 1 << 17;
      final px = (106.50051 + 180) / 360 * n * 256;
      final latR = -3.00012 * 3.141592653589793 / 180;
      final py = (1 - (math.log(math.tan(latR) + 1 / math.cos(latR)) / 3.141592653589793)) / 2 * n * 256;
      expect(((k[0].x * 256 + r.ofsetX + 128) - px).abs(), lessThanOrEqualTo(1));
      expect(((k[0].y * 256 + r.ofsetY + 128) - py).abs(), lessThanOrEqualTo(1));
    });

    test('sudut kepingan, ekuator, lintang ekstrem, bujur ekstrem', () {
      cek(0, 0);
      cek(85, 106);
      cek(-85, 106);
      cek(85.05, 0);
      cek(-90, 0);
      cek(0, 180);
      cek(0, -180);
      cek(85, 180);
      cek(-85, -180);
      cek(0, 0.00000001);
    });
  });

  group('PengambilPeta', () {
    late Directory dir;
    late DateTime kini;
    setUp(() {
      dir = Directory.systemTemp.createTempSync('peta_tes');
      kini = DateTime.utc(2026, 11, 24, 10);
    });
    tearDown(() {
      try {
        dir.deleteSync(recursive: true);
      } catch (_) {}
    });

    PengambilPeta buat(http.Client c,
            {CacheKeping? cache, Duration batas = const Duration(seconds: 6), Future<ui.Image> Function(Uint8List)? dekode}) =>
        PengambilPeta(
          klien: c,
          urlTemplate: 'https://t.example/{z}/{x}/{y}.png',
          agen: _agen,
          cache: cache ?? CacheKeping(dir, sekarang: () => kini),
          batas: batas,
          sekarang: () => kini,
          dekode: dekode,
        );

    testWidgets('header benar, hasil 256x256, cache dipakai ulang', (t) async {
      await t.runAsync(() async {
        final h = <http.BaseRequest>[];
        final c = MockClient((q) async {
          h.add(q);
          return http.Response.bytes(_png, 200);
        });
        final p = buat(c);
        final img = await p.petaMini(-3.00012, 106.50051);
        expect(img, isNotNull);
        expect(img!.width, 256);
        expect(img.height, 256);
        expect(h.length, 4);
        for (final q in h) {
          expect(q.headers['User-Agent'], _agen);
          final kunci = q.headers.keys.map((e) => e.toLowerCase()).toList();
          expect(kunci, isNot(contains('pragma')));
          expect(kunci, isNot(contains('cache-control')));
        }
        await p.petaMini(-3.00012, 106.50051);
        expect(h.length, 4, reason: 'cache belum kedaluwarsa tidak diminta lagi');
      });
    });

    testWidgets('kedaluwarsa -> If-None-Match, 304 memakai berkas lama', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final h = <http.BaseRequest>[];
        final c = MockClient((q) async {
          h.add(q);
          n++;
          if (n <= 4) return http.Response.bytes(_png, 200, headers: {'etag': '"abc"', 'cache-control': 'max-age=60'});
          return http.Response('', 304);
        });
        final p = buat(c);
        await p.petaMini(1, 2);
        kini = kini.add(const Duration(minutes: 5));
        final img = await p.petaMini(1, 2);
        expect(img, isNotNull);
        expect(h.length, 8);
        expect(h.skip(4).every((q) => q.headers['If-None-Match'] == '"abc"'), isTrue);
      });
    });

    testWidgets('tanpa header cache disimpan 7 hari', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final c = MockClient((q) async {
          n++;
          return http.Response.bytes(_png, 200);
        });
        final p = buat(c);
        await p.petaMini(1, 2);
        kini = kini.add(const Duration(days: 6, hours: 23));
        await p.petaMini(1, 2);
        expect(n, 4);
        kini = kini.add(const Duration(hours: 2));
        await p.petaMini(1, 2);
        expect(n, 8);
      });
    });

    testWidgets('berkas cache rusak diabaikan lalu diminta ulang', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final c = MockClient((q) async {
          n++;
          return http.Response.bytes(_png, 200);
        });
        await buat(c).petaMini(1, 2);
        for (final f in dir.listSync(recursive: true).whereType<File>().where((f) => f.path.endsWith('.png'))) {
          f.writeAsBytesSync([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        }
        final img = await buat(c).petaMini(1, 2);
        expect(img, isNotNull);
        expect(n, 8);
      });
    });

    for (final kode in [403, 429]) {
      testWidgets('jawaban $kode -> null dan jeda 10 menit', (t) async {
        await t.runAsync(() async {
          var n = 0;
          final c = MockClient((q) async {
            n++;
            return http.Response('', kode);
          });
          final p = buat(c);
          expect(await p.petaMini(1, 2), isNull);
          final awal = n;
          expect(await p.petaMini(1, 2), isNull);
          expect(n, awal, reason: 'dalam jeda tidak menghubungi server');
          kini = kini.add(const Duration(minutes: 11));
          await p.petaMini(1, 2);
          expect(n, greaterThan(awal));
        });
      });
    }

    testWidgets('galat jaringan -> null dan jeda', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final c = MockClient((q) async {
          n++;
          throw const SocketException('mati');
        });
        final p = buat(c);
        expect(await p.petaMini(1, 2), isNull);
        final awal = n;
        expect(await p.petaMini(1, 2), isNull);
        expect(n, awal);
      });
    });

    testWidgets('waktu habis -> null cepat dan jeda', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final c = MockClient((q) async {
          n++;
          await Future<void>.delayed(const Duration(milliseconds: 400));
          return http.Response.bytes(_png, 200);
        });
        final p = buat(c, batas: const Duration(milliseconds: 100));
        final sw = Stopwatch()..start();
        expect(await p.petaMini(1, 2), isNull);
        expect(sw.elapsedMilliseconds, lessThan(1500));
        final awal = n;
        expect(await p.petaMini(1, 2), isNull);
        expect(n, awal);
      });
    });

    testWidgets('dua petaMini bersamaan: satu permintaan per kepingan', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final c = MockClient((q) async {
          n++;
          await Future<void>.delayed(const Duration(milliseconds: 50));
          return http.Response.bytes(_png, 200);
        });
        final p = buat(c);
        final r = await Future.wait([p.petaMini(1, 2), p.petaMini(1, 2)]);
        expect(r.every((e) => e != null), isTrue);
        expect(n, 4);
      });
    });

    testWidgets('PNG terpotong (header valid) di cache diabaikan lalu diminta ulang', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final c = MockClient((q) async {
          n++;
          return http.Response.bytes(_png, 200);
        });
        await buat(c).petaMini(1, 2);
        for (final f in dir.listSync(recursive: true).whereType<File>().where((f) => f.path.endsWith('.png'))) {
          f.writeAsBytesSync(_png.sublist(0, 30));
        }
        expect(await buat(c).petaMini(1, 2), isNotNull);
        expect(n, 8);
      });
    });

    testWidgets('jawaban 200 HTML tidak dicache dan tidak memulai jeda', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final c = MockClient((q) async {
          n++;
          return http.Response('<html>login wifi</html>', 200);
        });
        final p = buat(c);
        expect(await p.petaMini(1, 2), isNull);
        expect(n, 4);
        expect(dir.listSync(recursive: true).whereType<File>().where((f) => f.path.contains('.png')), isEmpty);
        expect(await p.petaMini(1, 2), isNull);
        expect(n, 8, reason: 'tanpa jeda: server tetap dihubungi');
      });
    });

    testWidgets('galat dekode lokal tidak memulai jeda', (t) async {
      await t.runAsync(() async {
        var n = 0;
        final c = MockClient((q) async {
          n++;
          return http.Response.bytes(_png, 200);
        });
        var panggil = 0;
        final p = buat(c, dekode: (b) async {
          panggil++;
          if (panggil == 5) throw StateError('dekode gagal'); // 4 pemeriksaan lolos, penggabungan gagal
          final cdc = await ui.instantiateImageCodec(b);
          return (await cdc.getNextFrame()).image;
        });
        expect(await p.petaMini(1, 2), isNull);
        final awal = n;
        expect(await p.petaMini(40, 100), isNotNull);
        expect(n, greaterThan(awal));
      });
    });

    testWidgets('satu tenggat batas untuk seluruh proses', (t) async {
      await t.runAsync(() async {
        final c = MockClient((q) async {
          await Future<void>.delayed(const Duration(milliseconds: 300));
          return http.Response.bytes(_png, 200);
        });
        final p = buat(c, batas: const Duration(milliseconds: 600), dekode: (b) async {
          await Future<void>.delayed(const Duration(milliseconds: 200));
          final cdc = await ui.instantiateImageCodec(b);
          return (await cdc.getNextFrame()).image;
        });
        final sw = Stopwatch()..start();
        expect(await p.petaMini(1, 2), isNull);
        expect(sw.elapsedMilliseconds, lessThan(900));
        await Future<void>.delayed(const Duration(milliseconds: 900)); // biarkan sisa pekerjaan latar selesai
      });
    });

    testWidgets('max-age raksasa tidak menggagalkan jawaban 200 dan dibatasi 30 hari', (t) async {
      await t.runAsync(() async {
        for (final cc in ['max-age=99999999999999999999999', 'max-age=9223372036854775807']) {
          kini = DateTime.utc(2026, 11, 24, 10);
          var n = 0;
          final c = MockClient((q) async {
            n++;
            return http.Response.bytes(_png, 200, headers: {'cache-control': cc});
          });
          final d = Directory.systemTemp.createTempSync('peta_ma');
          final p = buat(c, cache: CacheKeping(d, sekarang: () => kini));
          expect(await p.petaMini(1, 2), isNotNull, reason: cc);
          expect(n, 4);
          kini = kini.add(const Duration(days: 31));
          await p.petaMini(1, 2);
          expect(n, 8, reason: 'dibatasi 30 hari: $cc');
          d.deleteSync(recursive: true);
        }
      });
    });

    testWidgets('penulisan cache gagal tetap mengembalikan peta', (t) async {
      await t.runAsync(() async {
        final c = MockClient((q) async => http.Response.bytes(_png, 200));
        final img = await buat(c, cache: _CacheGagal(dir)).petaMini(1, 2);
        expect(img, isNotNull);
      });
    });
  });
}
