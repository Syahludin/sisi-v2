import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/hartek/hartek_store.dart' show GudangHartek;
import 'package:sisi_row/features/kamera/rincian_kerja.dart';
import 'package:sisi_row/features/kamera/stempel_data.dart';

/// Gudang master palsu: hanya bacaMaster / tulisMaster.
class _GudangUji implements GudangHartek {
  final Map<String, String> isi = {};
  @override
  Future<({String json, DateTime diambil})?> bacaMaster(String kunci) async =>
      isi[kunci] == null ? null : (json: isi[kunci]!, diambil: DateTime.now());
  @override
  Future<void> tulisMaster(String kunci, String json) async => isi[kunci] = json;
  @override
  dynamic noSuchMethod(Invocation i) => throw UnimplementedError('${i.memberName}');
}

Sesi _sesi() => Sesi(
      token: 't',
      profil: {'nama': 'Budi Santoso', 'ulp': 'Toboali'},
      menu: const [],
      offlineSampai: DateTime.utc(2026, 12, 1),
    );

DataStempel _data({String rincian = '', double? lat, double? lng, double? akurasiM}) =>
    DataStempel.dariSesi(_sesi(), rincian: rincian, waktu: DateTime.utc(2026, 11, 24, 7, 32), lat: lat, lng: lng, akurasiM: akurasiM);

void main() {
  test('stempel: jam, hari, tanggal WIB dalam bahasa Indonesia', () {
    final d = _data();
    expect(d.jam, '14:32');
    expect(d.hari, 'Selasa');
    expect(d.tanggal, '24 November 2026');
    expect(d.judul, 'ULP Toboali');
    expect(d.petugas, 'Petugas: Budi Santoso');
  });

  test('stempel: koordinat enam desimal dengan arah mata angin', () {
    expect(_data(lat: -3.00012, lng: 106.50051).koordinat, '3.000120°S, 106.500510°E');
    expect(_data(lat: 3.00012, lng: 106.50051).koordinat, '3.000120°N, 106.500510°E');
    expect(_data(lat: -3.00012, lng: -106.50051).koordinat, '3.000120°S, 106.500510°W');
    expect(_data(lat: -3.0, lng: 106.5).adaKoordinat, isTrue);
  });

  test('stempel: tanpa lat / lng = belum didapat', () {
    for (final d in [_data(), _data(lat: -3.0), _data(lng: 106.5)]) {
      expect(d.koordinat, 'Koordinat belum didapat');
      expect(d.adaKoordinat, isFalse);
    }
  });

  test('stempel: akurasi dibulatkan, null = tidak tersedia', () {
    expect(_data(akurasiM: 4.4).akurasi, 'Akurasi GPS ±4 m');
    expect(_data(akurasiM: 4.6).akurasi, 'Akurasi GPS ±5 m');
    expect(_data().akurasi, 'Akurasi GPS tidak tersedia');
  });

  test('stempel: subJudul null bila rincian kosong / spasi saja', () {
    expect(_data().subJudul, isNull);
    expect(_data(rincian: '   ').subJudul, isNull);
    expect(_data(rincian: 'Ganti tiang').subJudul, 'Ganti tiang');
  });

  test('rincian: bersihkan memangkas, meratakan baris baru / tab, memotong 60 huruf', () {
    expect(RincianKerja.bersihkan('  Ganti\ntiang\tTM  '), 'Ganti tiang TM');
    expect(RincianKerja.bersihkan('a' * 80).length, 60);
    final e = RincianKerja.bersihkan('😀' * 70);
    expect(e.runes.length, 60);
    expect(e, '😀' * 60);
  });

  test('rincian: simpan lalu baca per akun terpisah', () async {
    final r = RincianKerja(_GudangUji());
    expect(await r.baca('u1'), '');
    await r.simpan('u1', ' Ganti tiang ');
    await r.simpan('u2', 'Pangkas pohon');
    expect(await r.baca('u1'), 'Ganti tiang');
    expect(await r.baca('u2'), 'Pangkas pohon');
    await r.simpan('u1', 'Baru');
    expect(await r.baca('u2'), 'Pangkas pohon');
  });
}
