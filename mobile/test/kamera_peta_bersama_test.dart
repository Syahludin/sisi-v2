import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sisi_row/features/kamera/alamat_peta.dart';
import 'package:sisi_row/core/peta_tile.dart';
import 'package:sisi_row/features/hartek/hartek_store.dart';
import 'package:sisi_row/features/kamera/peta_bersama.dart';

class _Gudang implements GudangHartek {
  final master = <String, String>{};
  @override
  Future<({String json, DateTime diambil})?> bacaMaster(String kunci) async =>
      master[kunci] == null ? null : (json: master[kunci]!, diambil: DateTime.now());
  @override
  Future<void> tulisMaster(String kunci, String json) async => master[kunci] = json;
  @override
  dynamic noSuchMethod(Invocation i) => throw UnimplementedError();
}

void main() {
  testWidgets('PetaBersama: sesudah 403, pemakaian kedua tidak menghubungi server dalam 10 menit', (t) async {
    await t.runAsync(() async {
      PetaBersama.lupakanUntukUji();
      var n = 0;
      var jam = DateTime.utc(2026, 11, 24, 7);
      final dir = Directory.systemTemp.createTempSync('pb');
      final a = await PetaBersama.ambil(
          klien: MockClient((r) async {
            n++;
            return http.Response('', 403);
          }),
          dir: dir,
          sekarang: () => jam);
      expect(await a.petaMini(-3, 106.5), isNull);
      final awal = n;
      expect(awal, greaterThan(0));
      final b = await PetaBersama.ambil(); // kunjungan kedua: instans sama
      expect(identical(a, b), isTrue);
      expect(await b.petaMini(-3, 106.5), isNull);
      expect(n, awal);
      jam = jam.add(const Duration(minutes: 11));
      await b.petaMini(-3, 106.5);
      expect(n, greaterThan(awal));
      PetaBersama.lupakanUntukUji();
      dir.deleteSync(recursive: true);
    });
  });

  test('AlamatPeta: muat / perbarui / bersih', () async {
    final g = _Gudang();
    final a = AlamatPeta(g);
    PetaTile.diingat = '';
    await a.muat();
    expect(PetaTile.diingat, '');
    await a.perbarui('https://t.contoh.id/{z}/{x}/{y}.png');
    expect(PetaTile.diingat, 'https://t.contoh.id/{z}/{x}/{y}.png');
    PetaTile.diingat = '';
    await AlamatPeta(g).muat();
    expect(PetaTile.diingat, 'https://t.contoh.id/{z}/{x}/{y}.png');
    await a.perbarui('http://jelek'); // tidak sah = OSM = kosong
    expect(PetaTile.diingat, '');
    await a.perbarui(null); // tanpa info: tidak berubah
    expect(PetaTile.diingat, '');
    PetaTile.diingat = '';
  });
}
