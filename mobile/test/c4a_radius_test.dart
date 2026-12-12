import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/c4a/c4a_radius.dart';

void main() {
  // titik acuan di Toboali; 1 derajat lintang ~ 111.320 m
  const lat = -2.9820, lng = 106.4546;

  CalonTiangC4A calon(String id, double dLatM,
          {String status = 'TERVERIFIKASI', String nomor = '', List<String> penyulang = const ['PALAS']}) =>
      CalonTiangC4A(
        tiangId: id,
        nomor: nomor,
        penyulang: penyulang.isEmpty ? '' : penyulang.first,
        penyulangSemua: penyulang,
        status: status,
        lat: lat + dLatM / 111320,
        lng: lng,
      );

  test('hanya tiang TERVERIFIKASI dalam radius 70 m, urut terdekat', () {
    final h = tiangDalamRadiusC4A([
      calon('t18', 18, nomor: 'PALAS.0002'),
      calon('t46', 46, nomor: 'PALAS.0003'),
      calon('t95', 95, nomor: 'PALAS.0004'),
      calon('tawal', 12, status: 'DATA_AWAL', nomor: 'PALAS.0005'),
      calon('tbelum', 30, status: 'BELUM', nomor: 'PALAS.0006'),
    ], lat: lat, lng: lng);

    expect(h.map((t) => t.tiangId).toList(), ['t18', 't46']);
    expect(h.first.jarakM, closeTo(18, 1));
    expect(h.first.label, 'PALAS.0002');
  });

  test('tiang tanpa koordinat / koordinat nol tidak ikut', () {
    final h = tiangDalamRadiusC4A([
      const CalonTiangC4A(tiangId: 'x', nomor: 'A', lat: null, lng: null),
      const CalonTiangC4A(tiangId: 'y', nomor: 'B', lat: 0.0, lng: 0.0),
    ], lat: lat, lng: lng);
    expect(h, isEmpty);
  });

  test('label jatuh ke id bila nomor kosong; teks jarak meter / km', () {
    final h = tiangDalamRadiusC4A([calon('TIANG-9', 5)], lat: lat, lng: lng);
    expect(h.single.label, 'TIANG-9');
    expect(teksJarakC4A(18), '18 m');
    expect(teksJarakC4A(1234), '1,2 km');
    expect(teksJarakC4A(double.nan), '-');
  });

  test('radar: tiang di utara di atas pusat, yang jauh menempel tepi lingkaran', () {
    final semua = tiangSekitarC4A([
      calon('t30', 30, nomor: 'PALAS.0001'),
      calon('t200', 200, nomor: 'PALAS.0009'),
    ], lat: lat, lng: lng);
    final r = sebaranRadarC4A(semua, lat: lat, lng: lng);
    final dekat = r.firstWhere((x) => x.tiang.tiangId == 't30');
    final jauh = r.firstWhere((x) => x.tiang.tiangId == 't200');
    expect(dekat.x, closeTo(50, 1));      // segaris utara: x tetap tengah
    expect(dekat.y, lessThan(50));         // utara = atas layar
    expect(jauh.y, closeTo(6, 1));         // di luar radius: menempel tepi (50 - 44)
  });

  test('tiangSekitarC4A: bisa dipilih dulu urut jarak, lalu yang mati + alasannya', () {
    final b = tiangSekitarC4A([
      calon('t95', 95, nomor: 'PALAS.0004'),
      calon('t18', 18, nomor: 'PALAS.0002'),
      calon('tawal', 12, status: 'DATA_AWAL', nomor: 'PALAS.0005'),
    ], lat: lat, lng: lng);
    // bisa dipilih dulu (t18), lalu yang mati urut jarak (tawal 12 m, t95 95 m)
    expect(b.map((x) => x.tiang.tiangId).toList(), ['t18', 'tawal', 't95']);
    expect(b.map((x) => x.bisa).toList(), [true, false, false]);
    expect(b[1].alasan, 'belum terverifikasi');
    expect(b[2].alasan, 'di luar radius 70 m');
  });

  test('kelompokPenyulangC4A: tiang 2 penyulang masuk dua kelompok, penyulang laporan paling atas', () {
    final t18 = calon('t18', 18, nomor: 'PALAS.0002');
    final t46 = calon('t46', 46, nomor: 'RIAS.0001', penyulang: ['RIAS', 'PALAS']);
    final h = tiangDalamRadiusC4A([t18, t46], lat: lat, lng: lng);
    final k = kelompokPenyulangC4A(h, penyulangLaporan: 'RIAS');
    expect(k.map((x) => x.penyulang).toList(), ['RIAS', 'PALAS']);
    expect(k[1].tiang.map((t) => t.tiangId).toList(), ['t18', 't46']);
  });

  test('fakta tiang: jenis · ukuran · sisi, bagian kosong dibuang', () {
    final t = CalonTiangC4A(
        tiangId: 'a', nomor: 'PALAS.0001', jenisTiang: 'Beton', ukuranTiang: '12 m', sisiJalan: 'Kanan', lat: lat, lng: lng);
    final d = tiangDalamRadiusC4A([t], lat: lat, lng: lng, radiusM: 1).single;
    expect(d.fakta, 'Beton · 12 m · Kanan');
  });

  test('radius bisa diperlebar (mis. 100 m)', () {
    final h = tiangDalamRadiusC4A([calon('t95', 95)], lat: lat, lng: lng, radiusM: 100);
    expect(h.single.tiangId, 't95');
  });
}
