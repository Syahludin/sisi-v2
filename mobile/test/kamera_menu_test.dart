import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/shell/dashboard_shell.dart';

/// 24 Nov 2026: Kamera = tab di kanan Beranda pada bilah bawah (menggantikan tab Arsip tim; admin mendapat 1 tab tambahan).
Future<List<int>> _pasang(WidgetTester t, {required bool kamera, bool wo = false}) async {
  final dipilih = <int>[];
  await t.pumpWidget(MaterialApp(
    home: Scaffold(
      bottomNavigationBar: SisiBottomBar(
        indeks: 0,
        onPilih: dipilih.add,
        pertama: const ItemNav('Operasi', Icons.dashboard_customize_outlined),
        wo: wo,
        kamera: kamera,
      ),
    ),
  ));
  await t.pumpAndSettle();
  return dipilih;
}

void main() {
  testWidgets('admin: Operasi · Beranda · Kamera · Pengaturan; Kamera tepat di kanan Beranda', (t) async {
    final dipilih = await _pasang(t, kamera: true);
    expect(t.getTopLeft(find.text('Kamera')).dx, greaterThan(t.getTopLeft(find.text('Beranda')).dx));
    expect(t.getTopLeft(find.text('Kamera')).dx, lessThan(t.getTopLeft(find.text('Pengaturan')).dx));
    await t.tap(find.text('Kamera'));
    await t.tap(find.text('Pengaturan'));
    expect(dipilih, [2, 3]);
  });

  testWidgets('tim ber-WO: Laporan · WO · Beranda · Kamera · Pengaturan, tanpa tab Arsip', (t) async {
    final dipilih = await _pasang(t, kamera: true, wo: true);
    expect(find.text('Arsip'), findsNothing);
    await t.tap(find.text('Kamera'));
    expect(dipilih, [3]);
  });

  testWidgets('tanpa menu OPS_KAMERA tidak ada tab Kamera', (t) async {
    await _pasang(t, kamera: false);
    expect(find.text('Kamera'), findsNothing);
  });
}
