import 'dart:async';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/kamera/proses_foto.dart';
import 'package:sisi_row/features/kamera/stempel_data.dart';
import 'package:sisi_row/features/row/row_repository.dart' show RowError;

Sesi _sesi() => Sesi(
      token: 't',
      profil: {'nama': 'Budi Santoso', 'ulp': 'Toboali'},
      menu: const [],
      offlineSampai: DateTime.utc(2026, 12, 1),
    );

final _jpeg = Uint8List.fromList([1, 2, 3]);
const _pos = PosisiFoto(lat: -3.0, lng: 106.5, akurasiM: 4, palsu: false);

class _Uji {
  _Uji({Future<ui.Image?> Function(double, double)? peta, DateTime Function()? jam, Duration batas = const Duration(milliseconds: 50)}) {
    proses = ProsesFotoKamera(
      peta: peta ?? (a, b) async => null,
      pasang: (j, d, {ui.Image? peta}) async {
        data.add(d);
        return Uint8List.fromList([9, 9]);
      },
      sekarang: jam ?? () => DateTime.utc(2026, 11, 24, 7, 32),
      batasPeta: batas,
    );
  }
  late final ProsesFotoKamera proses;
  final data = <DataStempel>[];
}

void main() {
  test('peta null: tetap jadi JPEG, adaPeta false', () async {
    final u = _Uji();
    final h = await u.proses.proses(_jpeg, _sesi(), 'Cek tiang', _pos);
    expect(h.jpeg, isNotEmpty);
    expect(h.adaPeta, isFalse);
    expect(h.adaKoordinat, isTrue);
    expect(u.data.single.lat, -3.0);
  });

  test('peta menggantung: tetap selesai dalam batas', () async {
    final u = _Uji(peta: (a, b) => Completer<ui.Image?>().future);
    final h = await u.proses.proses(_jpeg, _sesi(), 'x', _pos).timeout(const Duration(seconds: 2));
    expect(h.jpeg, isNotEmpty);
    expect(h.adaPeta, isFalse);
  });

  test('peta melempar: tidak menggagalkan foto', () async {
    final u = _Uji(peta: (a, b) async => throw StateError('x'));
    final h = await u.proses.proses(_jpeg, _sesi(), 'x', _pos);
    expect(h.adaPeta, isFalse);
  });

  test('tanpa posisi: Koordinat belum didapat', () async {
    final u = _Uji();
    final h = await u.proses.proses(_jpeg, _sesi(), 'x', null);
    expect(h.adaKoordinat, isFalse);
    expect(u.data.single.koordinat, 'Koordinat belum didapat');
  });

  test('posisi palsu: RowError dan tidak ada foto', () async {
    final u = _Uji();
    await expectLater(
      u.proses.proses(_jpeg, _sesi(), 'x', const PosisiFoto(lat: 1, lng: 1, akurasiM: 3, palsu: true)),
      throwsA(isA<RowError>().having((e) => e.pesan.toLowerCase(), 'pesan', contains('palsu'))),
    );
    expect(u.data, isEmpty);
  });

  test('waktu stempel = sekarang() saat proses dipanggil', () async {
    var t = DateTime.utc(2026, 11, 24, 7, 32);
    final u = _Uji(jam: () => t);
    final f = u.proses.proses(_jpeg, _sesi(), 'x', _pos);
    t = DateTime.utc(2026, 11, 24, 9, 0); // sesudah dipanggil: tidak boleh dipakai
    final h = await f;
    expect(u.data.single.waktu, DateTime.utc(2026, 11, 24, 7, 32));
    expect(h.waktu, DateTime.utc(2026, 11, 24, 7, 32));
  });

  test('rincian dipotong 60 huruf', () async {
    final u = _Uji();
    await u.proses.proses(_jpeg, _sesi(), 'a' * 100, _pos);
    expect(u.data.single.rincian.length, 60);
  });
}
