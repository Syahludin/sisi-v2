import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/daftar_model.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

Tiang _t(String id, {double? lat, double? lng, Map<String, dynamic> lain = const {}}) => Tiang({'tiangId': id, 'nama': id, 'lat': lat, 'lng': lng, ...lain, 'sirkuit': []});

void main() {
  test('6 Des 2026: koordinat kiriman inspeksi diambil dari data verifikasi tiang (tanpa GPS); tiang tanpa koordinat = null (pemanggil memakai GPS)', () {
    final lapangan = koordinatDariTiang(_t('a', lat: -3.1, lng: 106.5));
    expect(lapangan, isNotNull);
    expect(lapangan!.koordinat, '-3.100000, 106.500000');
    expect(lapangan.sumber, 'GPS');
    expect(lapangan.akurasiM, isNull);
    final aset = koordinatDariTiang(_t('b', lain: {'latAset': -3.2, 'lngAset': 106.6}));
    expect(aset!.koordinat, '-3.200000, 106.600000');
    expect(aset.sumber, 'ASET');
    expect(koordinatDariTiang(_t('c')), isNull);
  });
}
