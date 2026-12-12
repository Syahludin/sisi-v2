import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/pilih_data_model.dart';

void main() {
  final hp = <String, dynamic>{
    'koordinat': {'lat': -3.1, 'lng': 106.2},
    'jenisTiang': 'BETON',
    'ukuranTiang': '12 Meter 200 daN',
    'peralatan': ['ALT-1', 'ALT-2'],
    'sirkuit': [{'penyulang': 'PNY-A', 'posisi': 'KANAN', 'peralatan': ['ALT-3']}],
    'dasarKoordinat': 'GPS',
    'akurasiM': 4.0,
  };
  final server = <String, dynamic>{
    'koordinat': {'lat': -3.1, 'lng': 106.2},
    'jenisTiang': 'BESI',
    'ukuranTiang': ' 12 Meter 200 daN ',
    'peralatan': ['ALT-2', 'ALT-1'],
    'sirkuit': [{'penyulang': 'PNY-A', 'posisi': 'KIRI', 'peralatan': []}],
  };
  const nama = {'ALT-1': 'Arrester', 'ALT-3': 'LBS'};

  test('banding: hanya kolom yang berbeda (spasi diabaikan; urutan daftar tetap dibandingkan)', () {
    final b = bandingDataTiang(hp, server, namaAlat: nama);
    expect(b.map((x) => x.kunci), ['jenisTiang', 'peralatan', 'sirkuit']);
    expect(b.firstWhere((x) => x.kunci == 'peralatan').teksHp, 'Arrester, ALT-2');
    expect(b.last.teksHp, 'PNY-A · KANAN · alat: LBS');
    expect(b.last.teksServer, 'PNY-A · KIRI');
    expect(bandingDataTiang(server, server), isEmpty);
  });

  test('gabung: bawaan memakai HP; yang dipilih server tetap; koordinat membawa dasar + akurasi', () {
    final b = bandingDataTiang(hp, server);
    b.firstWhere((x) => x.kunci == 'peralatan').pakaiHp = false;
    final g = gabungDataTiang(hp, server, b);
    expect(g['jenisTiang'], 'BETON');
    expect(g['peralatan'], ['ALT-2', 'ALT-1']);
    expect(g.containsKey('dasarKoordinat'), isFalse, reason: 'koordinat sama, tidak ada baris koordinat');
    final k = bandingDataTiang({...hp, 'koordinat': {'lat': 1.0, 'lng': 2.0}}, server);
    final g2 = gabungDataTiang({...hp, 'koordinat': {'lat': 1.0, 'lng': 2.0}}, server, k);
    expect([g2['dasarKoordinat'], g2['akurasiM']], ['GPS', 4.0]);
  });

  test('nilai kosong tampil "-"; HP kosong menghapus kolom server bila dipilih', () {
    expect(teksNilaiTiang('jenisTiang', null), '-');
    expect(teksNilaiTiang('peralatan', const []), '-');
    final b = bandingDataTiang({'ukuranTiang': ''}, {'ukuranTiang': '9 Meter'});
    expect(gabungDataTiang({'ukuranTiang': ''}, {'ukuranTiang': '9 Meter'}, b)['ukuranTiang'], '');
    final c = bandingDataTiang({}, {'sisiJalan': 'KIRI'});
    expect(gabungDataTiang({}, {'sisiJalan': 'KIRI'}, c).containsKey('sisiJalan'), isFalse);
  });

  test('ringkas versi HP dipotong 2000; adaPilihanHp', () {
    final b = bandingDataTiang(hp, server);
    expect(ringkasVersiHp(b), contains('Fisik Tiang: HP BETON | server BESI -> HP'));
    expect(adaPilihanHp(b), isTrue);
    for (final x in b) { x.pakaiHp = false; }
    expect(adaPilihanHp(b), isFalse);
    final panjang = [BarisBanding(kunci: 'jenisTiang', label: 'x' * 3000, hp: 1, server: 2, teksHp: '1', teksServer: '2')];
    expect(ringkasVersiHp(panjang).length, 2000);
  });
}
