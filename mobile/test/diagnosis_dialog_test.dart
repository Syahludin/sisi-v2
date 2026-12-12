import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/api_client.dart';
import 'package:sisi_row/core/diagnosis.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/diagnosis/diagnosis_ui.dart';

class _ApiPalsu extends ApiClient {
  int panggilan = 0;
  @override
  Future<Map<String, dynamic>> call(String action,
      {String? token,
      Map<String, dynamic> data = const {},
      Duration timeout = const Duration(seconds: 60)}) async {
    panggilan++;
    return {
      'ok': true,
      'data': {'diterima': true}
    };
  }
}

Sesi _sesi() => Sesi(
      token: 't',
      profil: {'userId': 'u1', 'username': 'u1', 'role': 'PETUGAS'},
      menu: const [],
      offlineSampai: DateTime(2030),
    );

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<(Diagnosis, Directory)> siap() async {
    final tmp = await Directory.systemTemp.createTemp('diag_ui_');
    const kanal = MethodChannel('sisi/diagnosis');
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(kanal,
            (c) async => {'model': 'M', 'android': '14', 'keluar': <Object>[]});
    return (Diagnosis(folder: () async => tmp, kanal: kanal), tmp);
  }

  /// IO berkas jalan di jam asli (runAsync), lalu layar digambar ulang.
  Future<void> tunggu(WidgetTester t) async {
    // tiap await berkas butuh satu putaran jam asli + satu pump (jam palsu)
    for (var i = 0; i < 20; i++) {
      await t.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 40)));
      await t.pump(const Duration(milliseconds: 100));
    }
  }

  Widget aplikasi(Diagnosis d, _ApiPalsu api, GlobalKey kunci) => MaterialApp(
        home: Scaffold(
            body: Builder(
                builder: (c) => TextButton(
                    key: kunci,
                    onPressed: () =>
                        tawarkanLaporanDiagnosis(c, api, _sesi(), diagnosis: d),
                    child: const Text('x')))),
      );

  testWidgets('tidak ada kejadian = tidak ada dialog', (t) async {
    final (d, tmp) = (await t.runAsync(siap))!;
    final api = _ApiPalsu();
    await t.pumpWidget(aplikasi(d, api, GlobalKey()));
    await t.runAsync(() async {});
    await t.tap(find.text('x'));
    await tunggu(t);
    expect(find.text('Kirim Laporan'), findsNothing);
    await t.runAsync(() async {
      try {
        await tmp.delete(recursive: true);
      } catch (_) {}
    });
  });

  testWidgets(
      'Kirim Laporan mengirim kejadian; Nanti tidak mengirim dan tidak menanyakan lagi',
      (t) async {
    final (d, tmp) = (await t.runAsync(siap))!;
    final api = _ApiPalsu();
    await t.runAsync(() async {
      await Diagnosis(folder: () async => tmp)
          .catatGalat(StateError('a'), null);
    });
    await t.pumpWidget(aplikasi(d, api, GlobalKey()));

    await t.tap(find.text('x'));
    await tunggu(t);
    expect(find.text('Aplikasi sempat berhenti sendiri'), findsOneWidget);
    await t.tap(find.text('Nanti'));
    await tunggu(t);
    expect(api.panggilan, 0);
    await t.tap(find.text('x'));
    await tunggu(t);
    expect(find.text('Kirim Laporan'), findsNothing,
        reason: 'sudah dijawab Nanti');

    await t.runAsync(() async {
      await Diagnosis(folder: () async => tmp)
          .catatGalat(StateError('b'), null);
    });
    await t.tap(find.text('x'));
    await tunggu(t);
    await t.tap(find.text('Kirim Laporan'));
    await t.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tunggu(t);
    expect(api.panggilan, 1);
    final sisa =
        await t.runAsync(() => Diagnosis(folder: () async => tmp).tertunda());
    expect(sisa!.where((k) => !k.ditanya), isEmpty,
        reason: 'kejadian yang terkirim keluar dari antrean');
    await t.runAsync(() async {
      try {
        await tmp.delete(recursive: true);
      } catch (_) {}
    });
  });
}
