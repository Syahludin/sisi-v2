import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:sisi_row/features/tiang/peta_data_awal.dart';
import 'package:sisi_row/features/tiang/tiang_form_screen.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

void main() {
  test('kelompokTiang: 3 huruf pertama huruf besar; kosong = LAINNYA', () {
    expect(kelompokTiang('pls0001'), 'PLS');
    expect(kelompokTiang(' TBL-12'), 'TBL');
    expect(kelompokTiang('AB'), 'AB');
    expect(kelompokTiang(''), 'LAINNYA');
  });

  test('itemTiangBerkelompok: judul kelompok tak bisa dipilih, urut abjad, LAINNYA terakhir, urutan dalam kelompok dipertahankan', () {
    final items = itemTiangBerkelompok([
      ('1', 'TBL0002', 'TBL0002 · 40 m'),
      ('2', 'PLS0009', 'PLS0009 · 10 m'),
      ('3', '', 'id-tanpa-nama'),
      ('4', 'PLS0001', 'PLS0001 · 90 m'),
    ]);
    final judul = items.where((i) => !i.enabled).map((i) => (i.child as Text).data).toList();
    expect(judul, ['PLS · 2 tiang', 'TBL · 1 tiang', 'LAINNYA · 1 tiang']);
    expect(items.where((i) => i.enabled).map((i) => i.value).toList(), ['2', '4', '1', '3']);
    expect(items.map((i) => i.value).toSet().length, items.length); // tidak ada nilai ganda
  });

  test('tiangTerdekat: terdekat dalam batas; di luar batas atau tanpa koordinat = null', () {
    Tiang t(String id, double? lat, double? lng, [String status = 'BELUM']) => Tiang({'tiangId': id, 'nama': id, 'lat': lat, 'lng': lng, 'statusVerifikasi': status});
    final daftar = [t('A', -3.0000, 106.5000), t('B', -3.0002, 106.5000), t('C', null, null), t('D', -3.0100, 106.5000)];
    const titik = LatLng(-3.00015, 106.5000);
    expect(tiangTerdekat(daftar, titik, 20)?.id, 'B'); // B ~5 m, A ~17 m
    expect(tiangTerdekat(daftar, const LatLng(-3.05, 106.5), 20), isNull);
    expect(tiangTerdekat([t('C', null, null)], titik, 1000), isNull);
  });

  test('warnaStatusTiang: terverifikasi hijau, menunggu kuning, lainnya abu-abu', () {
    Tiang t(String st) => Tiang({'tiangId': 'X', 'statusVerifikasi': st});
    expect(warnaStatusTiang(t('TERVERIFIKASI')), const Color(0xFF16A34A));
    expect(warnaStatusTiang(t('DATA_AWAL')), const Color(0xFFF59E0B));
    expect(warnaStatusTiang(t('BELUM')), const Color(0xFF9CA3AF));
  });
}
