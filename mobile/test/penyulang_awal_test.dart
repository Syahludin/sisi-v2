import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/penyulang_awal.dart';

// 11 Des 2026: penyulang yang diisi petugas pada kartu 1 tiang belum terverifikasi (Jumlah Penyulang + Penyulang / Section / Segmen).

void main() {
  test('awalnya kosong: belum lengkap, kurang menyebut Jumlah penyulang, tanpa payload', () {
    final d = DaftarPenyulangAwal();
    expect(d.banyak, 0);
    expect(d.lengkap, isFalse);
    expect(d.kurang, ['Jumlah penyulang']);
    expect(d.payload, isEmpty);
  });

  test('jumlah(n) dibatasi 1-3; menambah blok kosong, mengurangi memotong dari belakang, isian blok yang tetap dipertahankan', () {
    final d = DaftarPenyulangAwal()..jumlah(2);
    expect(d.banyak, 2);
    d.pilihPenyulang(0, 'PNY-A');
    d.jumlah(3);
    expect(d.banyak, 3);
    expect(d.blok[0].penyulang, 'PNY-A');
    expect(d.blok[2].penyulang, isEmpty);
    d.jumlah(1);
    expect(d.banyak, 1);
    expect(d.blok.single.penyulang, 'PNY-A');
    d.jumlah(9);
    expect(d.banyak, 3);
    d.jumlah(0);
    expect(d.banyak, 1);
  });

  test('berjenjang: ganti penyulang mengosongkan section + segmen; ganti section mengosongkan segmen; penyulang sama tidak mereset', () {
    final d = DaftarPenyulangAwal()..jumlah(1);
    d.pilihPenyulang(0, 'PNY-A');
    d.pilihSection(0, 'sec1');
    d.pilihSegmen(0, 'sg1');
    expect(d.lengkap, isTrue);
    d.pilihPenyulang(0, 'PNY-A');
    expect(d.blok[0].segmenId, 'sg1', reason: 'pilihan yang sama tidak mereset');
    d.pilihSection(0, 'sec2');
    expect([d.blok[0].sectionId, d.blok[0].segmenId], ['sec2', '']);
    d.pilihSegmen(0, 'sg2');
    d.pilihPenyulang(0, 'PNY-B');
    expect([d.blok[0].penyulang, d.blok[0].sectionId, d.blok[0].segmenId], ['PNY-B', '', '']);
    expect(d.lengkap, isFalse);
  });

  test('section hanya bisa dipilih setelah penyulang, segmen setelah section (pilihan di luar urutan diabaikan)', () {
    final d = DaftarPenyulangAwal()..jumlah(1);
    d.pilihSection(0, 'sec1');
    expect(d.blok[0].sectionId, isEmpty);
    d.pilihPenyulang(0, 'PNY-A');
    d.pilihSegmen(0, 'sg1');
    expect(d.blok[0].segmenId, isEmpty);
  });

  test('galat per blok menyebut bagian yang kurang; kurang menyebut nomor penyulang', () {
    final d = DaftarPenyulangAwal()..jumlah(2);
    d.pilihPenyulang(0, 'PNY-A');
    d.pilihSection(0, 'sec1');
    expect(d.galat(0), ['Segmen']);
    expect(d.galat(1), ['Penyulang', 'Section', 'Segmen']);
    expect(d.kurang, ['Penyulang 1: Segmen', 'Penyulang 2: Penyulang, Section, Segmen']);
    expect(d.lengkap, isFalse);
  });

  test('penyulang kembar antar blok: blok yang belakangan ditandai kembar, tidak lengkap, tanpa payload valid', () {
    final d = DaftarPenyulangAwal()..jumlah(2);
    for (final i in [0, 1]) {
      d.pilihPenyulang(i, 'PNY-A');
      d.pilihSection(i, 'sec1');
      d.pilihSegmen(i, 'sg1');
    }
    expect(d.kembar(0), isFalse);
    expect(d.kembar(1), isTrue);
    expect(d.galat(1), ['Penyulang kembar']);
    expect(d.lengkap, isFalse);
    expect(d.kurang, ['Penyulang 2: Penyulang kembar']);
    d.pilihPenyulang(1, 'PNY-B');
    expect(d.kembar(1), isFalse);
    expect(d.pilihanBebas(['PNY-A', 'PNY-B', 'PNY-C'], 1), ['PNY-B', 'PNY-C'], reason: 'penyulang blok lain tidak ditawarkan; pilihan sendiri tetap ada');
  });

  test('payload sirkuit: list {penyulang, sectionId, segmenId} urut blok, hanya saat lengkap', () {
    final d = DaftarPenyulangAwal()..jumlah(2);
    d.pilihPenyulang(0, 'PNY-A');
    d.pilihSection(0, 'sec1');
    d.pilihSegmen(0, 'sg1');
    expect(d.payload, isEmpty, reason: 'belum lengkap');
    d.pilihPenyulang(1, 'PNY-B');
    d.pilihSection(1, 'sec9');
    d.pilihSegmen(1, 'sg9');
    expect(d.lengkap, isTrue);
    expect(d.payload, [
      {'penyulang': 'PNY-A', 'sectionId': 'sec1', 'segmenId': 'sg1'},
      {'penyulang': 'PNY-B', 'sectionId': 'sec9', 'segmenId': 'sg9'},
    ]);
    expect(d.daftarNama, ['PNY-A', 'PNY-B']);
  });
}
