import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/diagnosis.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/diagnosis/diagnosis_ui.dart';

class _ApiPalsu extends ApiClient {
  _ApiPalsu(this.jawab);
  Map<String, dynamic> Function(Map<String, dynamic> data) jawab;
  final panggilan = <Map<String, dynamic>>[];

  @override
  Future<Map<String, dynamic>> call(String action,
      {String? token,
      Map<String, dynamic> data = const {},
      Duration timeout = const Duration(seconds: 60)}) async {
    panggilan.add(data);
    return {'ok': true, 'data': jawab(data)};
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Directory tmp;
  late Diagnosis d;
  final sekarang = DateTime(2026, 12, 10, 1, 0, 0);
  final sesi = Sesi(
    token: 'tok',
    profil: const {'nama': 'Uji Coba', 'role': 'PETUGAS', 'ulp': 'TOBOALI'},
    menu: const [],
    offlineSampai: DateTime(2026, 12, 11),
  );

  setUp(() async {
    tmp = await Directory.systemTemp.createTemp('diagnosis_ui_');
    const kanal = MethodChannel('sisi/diagnosis');
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
            kanal,
            (c) async => {
                  'model': 'samsung SM-S918B',
                  'android': '14 (API 34)',
                  'keluar': <Map<String, Object?>>[]
                });
    d = Diagnosis(
        folder: () async => tmp, kanal: kanal, sekarang: () => sekarang);
    await d.catatGalat(StateError('galat uji A'), null);
    await d.catatPeristiwa('beranda dibuka');
  });
  tearDown(() async => tmp.delete(recursive: true));

  /// Membangun layar; IO berkas nyata, jadi bagian awal dikerjakan di runAsync supaya event loop berjalan.
  /// Tidak memakai pumpAndSettle: selama data belum termuat ada pemintal yang beranimasi terus.
  Future<void> buka(WidgetTester tester, ApiClient api) async {
    await tester.runAsync(() async {
      await tester.pumpWidget(
          MaterialApp(home: DiagnosisScreen(api: api, sesi: sesi, diagnosis: d)));
      await Future<void>.delayed(const Duration(milliseconds: 300));
    });
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 120));
  }

  testWidgets('halaman log diagnostik menampilkan isi kejadian yang menunggu',
      (tester) async {
    await buka(tester, _ApiPalsu((_) => {'diterima': true}));
    expect(find.textContaining('Menunggu dikirim (1)'), findsOneWidget);
    expect(find.textContaining('GALAT_DART'), findsOneWidget,
        reason:
            'sebab sebenarnya harus terlihat, bukan hanya alasan keluar Android');
    expect(find.textContaining('Kirim laporan (1 kejadian'), findsOneWidget);
  });
}
