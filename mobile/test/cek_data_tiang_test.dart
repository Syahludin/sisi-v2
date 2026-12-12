import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/data_tiang_model.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

Tiang _terverifikasi({Map<String, dynamic> tambah = const {}, List<Map<String, dynamic>>? sirkuit}) => Tiang({
      'tiangId': 't1',
      'nama': 'PLS0001',
      'nomorTiang': 'PLS0001.C0001.B0001',
      'statusVerifikasi': 'TERVERIFIKASI',
      'lat': -2.5,
      'lng': 106.4,
      'jenisTiang': 'BETON',
      'ukuranTiang': '12 Meter 200 daN',
      'sisiJalan': 'KANAN',
      'peralatan': ['gsw'],
      'foto': {'TIANG': true, 'KEPALA': true},
      'sirkuit': sirkuit ??
          [
            {
              'sirkuitId': 's1',
              'penyulang': 'PNY-A',
              'posisi': 'ATAS',
              'konstruksiId': 'k1',
              'sectionId': 'sec1',
              'segmenId': 'sg1',
              'indukTiangId': 't0',
              'indukStatus': 'BENAR',
              'peranTitik': 'biasa',
              'switchingKeterangan': 'Tidak ada switching',
              'jenisKabel': 'AAAC',
              'ukuranMm2': 70,
              'peralatan': ['arr']
            }
          ],
      ...tambah,
    });

final _pilihan = PilihanTiang.dariJson({
  'jaringan': [
    {'sectionId': 'sec1', 'penyulang': 'PNY-A', 'section': 'Section 1'},
    {'sectionId': 'sec2', 'penyulang': 'PNY-B', 'section': 'Section 2'},
  ],
  'segmen': [
    {'segmenId': 'sg1', 'nama': 'Segmen A', 'penyulang': 'PNY-A', 'sectionId': 'sec1'},
    {'segmenId': 'sg2', 'nama': 'Segmen B', 'penyulang': 'PNY-B', 'sectionId': 'sec2'},
  ],
  'konstruksi': [
    {'konstruksiId': 'k1', 'kode': 'TM-1'},
    {'konstruksiId': 'k2', 'kode': 'TM-2'},
  ],
  'peralatan': [
    {'peralatanId': 'gsw', 'nama': 'GSW', 'tingkat': 'TIANG'},
    {'peralatanId': 'arr', 'nama': 'Arrester', 'tingkat': 'PENYULANG'},
  ],
});

void main() {
  const saya = 'u1';

  test('mode kartu awal: terverifikasi = History + cek, belum ada data = Foto & Titik, selain itu / tanpa alur baru = lama', () {
    expect(modeAwalInspeksi(_terverifikasi(), saya, alurBaru: true), ModeAwalInspeksi.terverifikasi);
    expect(modeAwalInspeksi(_terverifikasi(), saya, alurBaru: false), ModeAwalInspeksi.lama, reason: 'uji lama tanpa repo / pilihan');
    expect(modeAwalInspeksi(_terverifikasi(), saya, alurBaru: true, tier1: false), ModeAwalInspeksi.lama);
    expect(modeAwalInspeksi(Tiang({'tiangId': 't2', 'nama': 'x', 'sirkuit': <Map<String, dynamic>>[]}), saya, alurBaru: true), ModeAwalInspeksi.fotoTitik);
    expect(modeAwalInspeksi(Tiang({'tiangId': 't2', 'statusVerifikasi': 'DATA_AWAL', 'dataAwalOleh': 'u2', 'sirkuit': <Map<String, dynamic>>[]}), saya, alurBaru: true), ModeAwalInspeksi.lama);
    expect(modeAwalInspeksi(_terverifikasi(tambah: {'draf': 'belumTerkirim', 'drafJenis': 'TIANG_USULAN'}), saya, alurBaru: true), ModeAwalInspeksi.lama,
        reason: 'usulan tertunda di HP memakai kartu lama');
  });

  test('foto terbaru lengkap hanya bila kedua slot terisi', () {
    expect(fotoTerbaruLengkap({}), isFalse);
    expect(fotoTerbaruLengkap({'TIANG': '/a.jpg'}), isFalse);
    expect(fotoTerbaruLengkap({'TIANG': '/a.jpg', 'KEPALA': ''}), isFalse);
    expect(fotoTerbaruLengkap({'TIANG': '/a.jpg', 'KEPALA': '/b.jpg'}), isTrue);
  });

  test('cek: enam komponen harus dijawab; Tidak sama mewajibkan Catatan Perubahan; tanpa perubahan tidak ada usulan', () {
    final c = CekDataTiang(_terverifikasi(), pilihan: _pilihan);
    expect(c.belumDijawab, 6);
    expect(c.lengkap, isFalse);
    expect(c.kurang, KomponenCek.values.map(labelKomponenCek).toList());
    for (final k in KomponenCek.values) {
      c.jawab(k, true);
    }
    expect(c.lengkap, isTrue);
    expect(c.adaPerubahan, isFalse);
    expect(c.payloadUsulan(), isNull);
    c.jawab(KomponenCek.ukuran, false);
    expect(c.adaPerubahan, isTrue);
    expect(c.lengkap, isFalse, reason: 'catatan wajib');
    expect(c.kurang, ['Catatan Perubahan']);
    c.catatan = '  tiang diganti 11 m  ';
    expect(c.lengkap, isTrue);
  });

  test('cek: nilai asli ditampilkan (nama peralatan dari master) dan jawaban Sama memulihkan isian yang sudah diubah', () {
    final c = CekDataTiang(_terverifikasi(), pilihan: _pilihan);
    expect(c.nilaiAsli(KomponenCek.fisik), 'Beton');
    expect(c.nilaiAsli(KomponenCek.ukuran), '12 Meter 200 daN');
    expect(c.nilaiAsli(KomponenCek.sisi), 'Kanan');
    expect(c.nilaiAsli(KomponenCek.peralatanTiang), 'GSW');
    expect(c.nilaiAsli(KomponenCek.penyulang), '1 penyulang');
    expect(c.nilaiAsli(KomponenCek.peralatanPenyulang), 'PNY-A: Arrester');
    c.jawab(KomponenCek.fisik, false);
    c.isian.jenis = 'BESI';
    c.jawab(KomponenCek.peralatanTiang, false);
    c.ubahPeralatanTiang('igsw', true);
    c.ubahPeralatanTiang('gsw', false);
    expect(c.isian.peralatan, ['igsw']);
    c.jawab(KomponenCek.fisik, true);
    c.jawab(KomponenCek.peralatanTiang, true);
    expect(c.isian.jenis, 'BETON');
    expect(c.isian.peralatan, ['gsw']);
  });

  test('payload usulan memuat hanya isian yang diubah di atas data tiang, alasan = catatan, titik tiang dipakai tanpa GPS', () {
    final c = CekDataTiang(_terverifikasi(), pilihan: _pilihan);
    for (final k in KomponenCek.values) {
      c.jawab(k, true);
    }
    c.jawab(KomponenCek.ukuran, false);
    c.isian.ukuran = '11 Meter 200 daN';
    c.catatan = 'Tiang diganti';
    final p = c.payloadUsulan()!;
    expect(p['tiangId'], 't1');
    expect(p['alasan'], 'Tiang diganti');
    expect(p['ukuranTiang'], '11 Meter 200 daN');
    expect(p['jenisTiang'], 'BETON');
    expect(p['koordinat'], '-2.500000, 106.400000');
    expect(p.containsKey('dasarKoordinat'), isFalse);
    expect((p['sirkuit'] as List).length, 1);
    expect(c.galatIsian(['PNY-A', 'PNY-B']), isEmpty, reason: 'tiang terverifikasi sudah lengkap');
  });

  test('titik HP ikut usulan; selisih jauh dari titik terdaftar = dasar LAPANGAN', () {
    final t = _terverifikasi(tambah: {'latAset': -2.5, 'lngAset': 106.4});
    final c = CekDataTiang(t, pilihan: _pilihan);
    for (final k in KomponenCek.values) {
      c.jawab(k, true);
    }
    c.jawab(KomponenCek.sisi, false);
    c.isian.sisiJalan = 'KIRI';
    c.catatan = 'sisi salah';
    final dekat = c.payloadUsulan(koordinat: '-2.500010, 106.400010', akurasiM: 6.04)!;
    expect(dekat['koordinat'], '-2.500010, 106.400010');
    expect(dekat['akurasiM'], 6.0);
    expect(dekat.containsKey('dasarKoordinat'), isFalse);
    final jauh = c.payloadUsulan(koordinat: '-2.600000, 106.500000', akurasiM: 8)!;
    expect(jauh['dasarKoordinat'], 'LAPANGAN');
  });

  test('tambah penyulang: penyulang baru menyalin data hulu + kabel penyulang pertama supaya usulan tetap lengkap; section / segmen dipilih ulang', () {
    final c = CekDataTiang(_terverifikasi(), pilihan: _pilihan);
    c.jawab(KomponenCek.penyulang, false);
    c.jumlahPenyulang(2);
    expect(c.isian.sirkuit.length, 2);
    final dua = c.isian.sirkuit[1].t;
    expect([dua['indukTiangId'], dua['indukStatus'], dua['peranTitik'], dua['jenisKabel']], ['t0', 'BENAR', 'biasa', 'AAAC']);
    expect(c.isian.sirkuit[1].ukuranMm2, 70);
    expect(dua['posisi'], isNot(c.isian.sirkuit[0].t['posisi']), reason: 'posisi tidak boleh kembar');
    c.catatan = 'ada penyulang kedua';
    expect(c.galatIsian(['PNY-A', 'PNY-B']).containsKey('sirkuit1'), isTrue, reason: 'penyulang baru belum dipilih');
    expect([dua['penyulang'], dua['sectionId'], dua['segmenId'], dua['konstruksiId']], ['', '', '', '']);
    c.pilihPenyulang(1, 'PNY-B');
    expect(dua['sectionId'], isEmpty);
    c.pilihSection(1, 'sec2');
    c.pilihSegmen(1, 'sg2');
    c.pilihKonstruksi(1, 'k2');
    expect(c.galatIsian(['PNY-A', 'PNY-B']), isEmpty);
    c.jawab(KomponenCek.penyulang, true);
    expect(c.isian.sirkuit.length, 1, reason: 'Sama memulihkan jumlah penyulang');
  });

  test('peralatan per penyulang dipisah: pilihan satu penyulang tidak mengubah yang lain; Sama memulihkan', () {
    final t = _terverifikasi(sirkuit: [
      for (final (i, p) in [('s1', 'PNY-A'), ('s2', 'PNY-B')].indexed)
        {
          'sirkuitId': p.$1,
          'penyulang': p.$2,
          'posisi': i == 0 ? 'ATAS' : 'BAWAH',
          'konstruksiId': 'k1',
          'sectionId': i == 0 ? 'sec1' : 'sec2',
          'segmenId': i == 0 ? 'sg1' : 'sg2',
          'indukTiangId': 't0',
          'indukStatus': 'BENAR',
          'peranTitik': 'biasa',
          'switchingKeterangan': 'Tidak ada switching',
          'jenisKabel': 'AAAC',
          'ukuranMm2': 70,
          'peralatan': ['arr']
        }
    ]);
    final c = CekDataTiang(t, pilihan: _pilihan);
    c.jawab(KomponenCek.peralatanPenyulang, false);
    c.ubahPeralatanSirkuit(1, 'arr', false);
    c.ubahPeralatanSirkuit(1, 'lbs', true);
    expect(c.isian.sirkuit[0].peralatan, ['arr']);
    expect(c.isian.sirkuit[1].peralatan, ['lbs']);
    expect(c.nilaiAsli(KomponenCek.peralatanPenyulang), 'PNY-A: Arrester · PNY-B: Arrester');
    c.jawab(KomponenCek.peralatanPenyulang, true);
    expect(c.isian.sirkuit[1].peralatan, ['arr']);
  });
}
