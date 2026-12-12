import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

Tiang _t(Map<String, dynamic> d) => Tiang(d);

void main() {
  test('8 Des 2026: titik yang sudah ada selalu dibuka lagi apa pun sumbernya, akurasi ikut', () {
    // kiriman petugas dengan sumber huruf besar (GPS) dulu tampil kosong di HP admin
    final gps = _t({'tiangId': 't1', 'lat': -3.1234, 'lng': 106.4321, 'sumberKoordinat': 'GPS', 'akurasiM': 4.5});
    final a = koordinatAwalTiang(gps)!;
    expect(a.teks, '-3.1234, 106.4321');
    expect(a.akurasi, 4.5, reason: 'akurasi GPS tidak boleh hilang');
    expect(a.sumber, '', reason: 'GPS = sumber bawaan, bukan peta');

    final peta = _t({'tiangId': 't2', 'lat': -3.5, 'lng': 106.5, 'sumberKoordinat': 'peta'});
    final b = koordinatAwalTiang(peta)!;
    expect(b.sumber, 'PETA');
    expect(b.akurasi, isNull);

    // lapangan seperti biasa
    final lap = _t({'tiangId': 't3', 'lat': -3.6, 'lng': 106.6, 'sumberKoordinat': 'lapangan', 'akurasiM': 8});
    expect(koordinatAwalTiang(lap)!.akurasi, 8);
    // tanpa titik = tidak ada isian
    expect(koordinatAwalTiang(_t({'tiangId': 't4'})), isNull);
    expect(koordinatAwalTiang(null), isNull);
  });

  test('8 Des 2026: simpan ulang tanpa mengubah titik tetap mengirim akurasi (tidak dikosongkan)', () {
    final t = _t({'tiangId': 't1', 'lat': -3.1234, 'lng': 106.4321, 'sumberKoordinat': 'GPS', 'akurasiM': 4.5});
    final a = koordinatAwalTiang(t)!;
    final i = IsianTiang(t, kode: 'ABC')..status = 'TERVERIFIKASI';
    i.setKoordinat(a.teks, akurasiM: a.akurasi, sumber: a.sumber);
    final p = i.payload();
    expect(p['koordinat'], '-3.1234, 106.4321');
    expect(p['akurasiM'], 4.5, reason: 'akurasi ikut terkirim saat admin menyimpan');
    expect(p.containsKey('sumberKoordinat'), isFalse, reason: 'bukan peta = server mencatat lapangan');
  });
}
