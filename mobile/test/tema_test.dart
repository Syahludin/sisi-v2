import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/theme/app_colors.dart';
import 'package:sisi_row/theme/app_theme.dart';

/// Tema Hijau Mengalir (spec 2026-11-21 §8, §9): latar gading, bilah atas = zona hijau bergaris emas tipis, font sendiri <= 400 KB.
void main() {
  test('tema: latar gading, AppBar zona hijau dengan garis emas 1 px', () {
    final t = AppTheme.light;
    expect(t.scaffoldBackgroundColor, AppColors.gading);
    expect(t.appBarTheme.backgroundColor, AppColors.zonaHijau);
    final garis = (t.appBarTheme.shape! as Border).bottom;
    expect(garis.width, 1);
    expect(garis.color, AppColors.emas.withAlpha(0x40)); // emas .25
    expect(t.textTheme.headlineSmall!.fontFamily, AppTheme.fontJudul);
  });

  test('font: Fraunces + IBM Plex Mono terdaftar, total <= 400 KB', () {
    final pubspec = File('pubspec.yaml').readAsStringSync();
    expect(pubspec, contains('family: ${AppTheme.fontJudul}'));
    expect(pubspec, contains('family: ${AppTheme.fontKode}'));
    final ttf = Directory('assets/fonts').listSync().whereType<File>().where((f) => f.path.endsWith('.ttf')).toList();
    expect(ttf, hasLength(3));
    expect(ttf.fold<int>(0, (n, f) => n + f.lengthSync()), lessThanOrEqualTo(400 * 1024));
  });
}
