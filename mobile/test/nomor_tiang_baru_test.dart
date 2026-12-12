import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

// Vektor bersama dengan PHP (tiang_nomor.php), Apps Script, dan web: salinan dari tests/fixtures/nomorTiangBaru.json.
void main() {
  final vektor = jsonDecode(File('test/fixtures/nomorTiangBaru.json').readAsStringSync()) as Map<String, dynamic>;
  final daftar = (vektor['vektor'] as List).cast<Map<String, dynamic>>();
  final tolak = (vektor['tolak'] as List).cast<String>();

  test('pola gabungan HP sama dengan berkas vektor', () {
    expect(polaNomorBaru.pattern, vektor['pola']);
  });

  test('setiap nomor baru di vektor diterima pola HP, setiap teks tolak ditolak', () {
    for (final v in daftar.where((x) => x['baru'] != null)) {
      expect(polaNomorBaru.hasMatch(v['baru'] as String), isTrue, reason: '${v['baru']} seharusnya sah');
    }
    expect(tolak.length, greaterThanOrEqualTo(8));
    for (final t in tolak) {
      expect(polaNomorBaru.hasMatch(t), isFalse, reason: '$t seharusnya ditolak');
    }
  });

  test('utama dan cabang dibedakan sesuai vektor', () {
    final utama = RegExp(vektor['polaUtama'] as String);
    final cabang = RegExp(vektor['polaCabang'] as String);
    for (final v in daftar.where((x) => x['baru'] != null)) {
      final nomor = v['baru'] as String;
      if (v['induk'] == '') {
        expect(utama.hasMatch(nomor), isTrue, reason: nomor);
      } else {
        expect(cabang.hasMatch(nomor), isTrue, reason: nomor);
      }
    }
  });

  test('nomorTampil memilih nomor baru, lalu nomor lama bila nomor baru belum ada', () {
    expect(Tiang({'nomorTiang': 'BIKANG.0071', 'nomorLama': 'PLS0001.C0215.B0071'}).nomorTampil, 'BIKANG.0071');
    expect(Tiang({'nomorTiang': '', 'nomorLama': 'PLS0001.C0215.B0071'}).nomorTampil, 'PLS0001.C0215.B0071');
    expect(Tiang({'nomorTiang': '', 'nomorLama': ''}).nomorTampil, '');
  });
}
