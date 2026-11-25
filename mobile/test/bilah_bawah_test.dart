import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/shell/dashboard_shell.dart';
import 'package:sisi_row/theme/app_colors.dart';

/// Bilah bawah bergaya pemutus (spec 2026-11-21-hijau-mengalir §9): latar zona hijau, satu pemutus kuning = tab aktif.
void main() {
  testWidgets('bilah bawah: satu pemutus aktif kuning, ketuk label memanggil onPilih', (t) async {
    final dipilih = <int>[];
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        bottomNavigationBar: SisiBottomBar(
          indeks: 1,
          onPilih: dipilih.add,
          pertama: const ItemNav('Operasi', Icons.dashboard_customize_outlined),
          wo: true,
        ),
      ),
    ));
    await t.pumpAndSettle();
    expect(find.byKey(const ValueKey('pemutus-aktif')), findsOneWidget);
    final aktif = t.widget<Container>(find.byKey(const ValueKey('pemutus-aktif')));
    expect((aktif.decoration! as BoxDecoration).color, AppColors.accent600);
    expect(find.text('Beranda'), findsOneWidget);
    await t.tap(find.text('Pengaturan'));
    expect(dipilih, [3]);
  });
}
