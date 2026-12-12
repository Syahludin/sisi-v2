import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/theme/app_colors.dart';
import 'package:sisi_row/theme/app_theme.dart';
import 'package:sisi_row/widgets/sisi_widgets.dart';
import 'package:sisi_row/widgets/zona_hijau.dart';

Widget _bungkus(Widget w) => MaterialApp(home: Scaffold(body: SingleChildScrollView(child: w)));

/// Zona hijau HP (spec 2026-11-21-hijau-mengalir §6, §9): label emas, judul Fraunces, KPI angka emas, pita pudar 40 px.
void main() {
  testWidgets('ZonaHijau menempel: label kapital, KPI emas / bahaya Fraunces, pita 40 px', (t) async {
    await t.pumpWidget(_bungkus(const ZonaHijau(
      label: 'Temuan & Penerusan',
      judul: 'WO tim',
      kpi: [SelKpi('Baru', '3', bahaya: true), SelKpi('Dikerjakan', '1'), SelKpi('Selesai', '7')],
    )));
    expect(find.text('TEMUAN & PENERUSAN'), findsOneWidget);
    expect(find.text('WO tim'), findsOneWidget);
    final tiga = t.widget<Text>(find.text('3')).style!;
    expect(tiga.color, AppColors.angkaBahayaDiHijau);
    expect(tiga.fontFamily, AppTheme.fontJudul);
    expect(t.widget<Text>(find.text('7')).style!.color, AppColors.emas);
    expect(t.getSize(find.byKey(const ValueKey('pita-zona'))).height, 40);
  });

  testWidgets('ZonaHijau kartu (menempel: false): tanpa pita, sudut membulat', (t) async {
    await t.pumpWidget(_bungkus(const ZonaHijau(label: 'Monitoring', judul: 'History Gangguan', menempel: false)));
    expect(find.byKey(const ValueKey('pita-zona')), findsNothing);
    final kotak = t.widget<DecoratedBox>(find.byKey(const ValueKey('kartu-zona')));
    expect((kotak.decoration as BoxDecoration).borderRadius, isNotNull);
  });

  testWidgets('ZonaHijau atasAman: area status bar ikut hijau', (t) async {
    await t.pumpWidget(_bungkus(const ZonaHijau(label: 'L', judul: 'J', atasAman: 24)));
    final atasLabel = t.getTopLeft(find.text('L')).dy - t.getTopLeft(find.byType(ZonaHijau)).dy;
    expect(atasLabel, greaterThanOrEqualTo(24));
  });

  testWidgets('pola guilloché emas (artboard G): di zona hijau (menempel + kartu) dan di sisiAppBar', (t) async {
    await t.pumpWidget(_bungkus(const ZonaHijau(label: 'L', judul: 'J')));
    expect(find.byKey(const ValueKey('guilloche-zona')), findsOneWidget);
    await t.pumpWidget(_bungkus(const ZonaHijau(label: 'L', judul: 'J', menempel: false)));
    expect(find.byKey(const ValueKey('guilloche-zona')), findsOneWidget);
    await t.pumpWidget(MaterialApp(home: Scaffold(appBar: sisiAppBar('Beranda'))));
    expect(find.byKey(const ValueKey('guilloche-bilah')), findsOneWidget);
  });
  testWidgets('tekstur grain artboard G: di zona hijau (menempel + kartu) dan di sisiAppBar', (t) async {
    await t.pumpWidget(_bungkus(const ZonaHijau(label: 'L', judul: 'J')));
    expect(find.byKey(const ValueKey('grain-zona')), findsOneWidget);
    await t.pumpWidget(_bungkus(const ZonaHijau(label: 'L', judul: 'J', menempel: false)));
    expect(find.byKey(const ValueKey('grain-zona')), findsOneWidget);
    await t.pumpWidget(MaterialApp(home: Scaffold(appBar: sisiAppBar('Beranda'))));
    expect(find.byKey(const ValueKey('grain-bilah')), findsOneWidget);
  });

  test('titik grain: ubin 64 px tetap (seed tetap), kepadatan sekitar 55%, semua di dalam ubin', () {
    final a = TeksturGrain.titik, b = TeksturGrain.titik;
    expect(identical(a, b), isTrue);
    final n = a.length ~/ 2, kandidat = (64 / TeksturGrain.langkah) * (64 / TeksturGrain.langkah);
    expect(n / kandidat, inInclusiveRange(.5, .6));
    for (final v in a) {
      expect(v, inInclusiveRange(0, 64));
    }
  });
  testWidgets('grain = satu persegi ber-shader ubin per frame (bukan ratusan ribu titik), ubin dibuat sekali per DPR', (t) async {
    await t.pumpWidget(_bungkus(const SizedBox(width: 390, height: 300, child: LapisGrain(kunci: ValueKey('g')))));
    final ro = t.renderObject(find.byKey(const ValueKey('g')));
    expect(ro, paintsExactlyCountTimes(#drawRawPoints, 0));
    expect(ro, paints..rect(rect: const Rect.fromLTWH(0, 0, 390, 300)));
    expect(identical(TeksturGrain.ubinGambar(3), TeksturGrain.ubinGambar(3)), isTrue);
    expect(TeksturGrain.ubinGambar(3).width, 192);
  });
}
