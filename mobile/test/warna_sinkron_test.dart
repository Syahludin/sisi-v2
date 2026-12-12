import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/theme/app_colors.dart';

/// Palet HP = palet web (spec 2026-11-21-hijau-mengalir §3): nilai dibaca dari web/src/styles/tokens.css blok :root.
Map<String, String> _tokenWeb() {
  final css = File('../web/src/styles/tokens.css').readAsStringSync();
  final root = RegExp(r':root\s*\{([^}]*)\}').firstMatch(css)!.group(1)!;
  return {
    for (final m in RegExp(r'--([a-z0-9-]+)\s*:\s*#([0-9a-fA-F]{6})\b').allMatches(root)) m.group(1)!: m.group(2)!.toUpperCase(),
  };
}

String _hex(Color c) => c.toARGB32().toRadixString(16).padLeft(8, '0').substring(2).toUpperCase();

void main() {
  test('warna HP sama dengan token web (terang)', () {
    final web = _tokenWeb();
    const pasangan = <String, Color>{
      'zona-hijau': AppColors.zonaHijau,
      'gading': AppColors.gading,
      'gading-terang': AppColors.gadingTerang,
      'garis-gading': AppColors.garisGading,
      'garis-gading-halus': AppColors.garisGadingHalus,
      'emas': AppColors.emas,
      'emas-terang': AppColors.emasTerang,
      'emas-gelap': AppColors.emasGelap,
      'emas-teks': AppColors.emasTeks,
      'di-hijau-redup': AppColors.diHijauRedup,
      'angka-bahaya-di-hijau': AppColors.angkaBahayaDiHijau,
      'bar-garis': AppColors.barGaris,
      'bar-redup': AppColors.barRedup,
      'status-terus-latar': AppColors.statusTerusLatar,
      'status-terus-teks': AppColors.statusTerusTeks,
      'putih': AppColors.surface,
      'neutral-50': AppColors.neutral50,
      'neutral-100': AppColors.neutral100,
      'neutral-150': AppColors.neutral150,
      'neutral-200': AppColors.neutral200,
      'neutral-300': AppColors.neutral300,
      'neutral-400': AppColors.neutral400,
      'neutral-500': AppColors.neutral500,
      'neutral-700': AppColors.neutral700,
      'neutral-900': AppColors.neutral900,
      'neutral-950': AppColors.neutral950,
      'accent-100': AppColors.accent100,
      'accent-400': AppColors.accent400,
      'accent-600': AppColors.accent600,
      'accent-700': AppColors.accent700,
      'success-100': AppColors.success100,
      'success-600': AppColors.success600,
      'success-700': AppColors.success700,
      'red-100': AppColors.red100,
      'red-600': AppColors.red600,
      'red-700': AppColors.red700,
      'brand-950': AppColors.brand950,
      'brand-900': AppColors.brand900,
      'brand-800': AppColors.brand800,
      'brand-700': AppColors.brand700,
      'brand-600': AppColors.brand600,
      'brand-500': AppColors.brand500,
      'brand-100': AppColors.brand100,
      'brand-50': AppColors.brand50,
    };
    final beda = [
      for (final e in pasangan.entries)
        if (web[e.key] != _hex(e.value)) '${e.key}: web ${web[e.key]} hp ${_hex(e.value)}'
    ];
    expect(beda, isEmpty);
  });

  test('zonaPudar: 5 titik OKLCH dari zona hijau ke gading', () {
    expect(AppColors.zonaPudar, hasLength(5));
    expect(AppColors.zonaPudar.first, AppColors.zonaHijau);
    expect(AppColors.zonaPudar.last, AppColors.gading);
  });
}
