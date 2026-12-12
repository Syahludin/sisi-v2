import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/suhu_model.dart';

PapanSuhu _p({Set<String> alat = const {}}) => PapanSuhu(batas: [
      {'komponen': 'ISOLATOR', 'dtWaspadaC': 10, 'dtKritisC': 25},
      {'komponen': 'ARRESTER', 'perluPeralatan': 'Arrester', 'dtWaspadaC': 10, 'dtKritisC': 25},
      {'komponen': 'SAMBUNGAN', 'dtWaspadaC': 10, 'dtKritisC': 25},
      {'komponen': 'JOINT', 'dtWaspadaC': 10, 'dtKritisC': 25},
    ], peralatanPenyulang: alat);

void main() {
  test('komponen opsional (v15): Arrester tampil bila tombolnya dinyalakan; "tercatat" mengikuti peralatan penyulang', () {
    expect(_p().komponen, ['ISOLATOR', 'SAMBUNGAN', 'JOINT']);
    expect(_p(alat: {'arrester'}).komponen, ['ISOLATOR', 'SAMBUNGAN', 'JOINT'], reason: 'bawaan mati walau tercatat');
    expect(_p(alat: {'arrester'}).tercatat('ARRESTER'), isTrue);
    expect(_p().tercatat('ARRESTER'), isFalse);
    final p = _p()..aktifkan('ARRESTER', true);
    expect(p.komponen, ['ISOLATOR', 'ARRESTER', 'SAMBUNGAN', 'JOINT']);
    p.tambah().komponen = 'ARRESTER';
    p.aktifkan('ARRESTER', false);
    expect(p.titik, isEmpty, reason: 'titik komponen yang dimatikan ikut dibuang');
  });

  test('status dari selisih suhu dan batas master: <10 normal, >=10 waspada, >=25 kritis', () {
    final p = _p();
    final t = p.tambah()..suhuC = 39.9..acuanC = 30;
    expect(p.statusTitik(t), 'NORMAL');
    t.suhuC = 40;
    expect(p.statusTitik(t), 'WASPADA');
    t.suhuC = 55;
    expect(p.statusTitik(t), 'KRITIS');
    expect([p.waspada, p.kritis], [0, 1]);
    t.acuanC = null;
    expect(p.statusTitik(t), '');
  });

  test('kekurangan: titik, suhu, acuan, jenis sambungan, gawang joint; joint dikirim sebagai lokasi GAWANG', () {
    final p = _p();
    expect(p.kekurangan, ['Tambahkan minimal satu titik ukur']);
    final j = p.tambah()..komponen = 'JOINT';
    expect(p.kekurangan.length, 4);
    j
      ..suhuC = 50
      ..acuanC = 30
      ..jenisSambunganId = 'js1'
      ..gawangDari = 'T1'
      ..gawangKe = 'T2'
      ..jarakDariTiangM = 12;
    expect(p.kekurangan, ['JOINT fasa R: foto termal wajib (WASPADA)'], reason: 'dT 20 = WASPADA: foto termal wajib');
    j.fotoPath = '/foto/termal.jpg';
    expect(p.bisaSimpan, isTrue);
    final out = p.payload().single;
    expect([out['lokasi'], out['jenisSambunganId'], out['gawangDari'], out['jarakDariTiangM']], ['GAWANG', 'js1', 'T1', 12.0]);
    expect(out.containsKey('foto'), isFalse, reason: 'foto tidak ikut data (aturan H4)');
    expect(p.fotoMenyusul(), [
      {
        'jenis': 'THERMAL',
        'titik': {'komponen': 'JOINT', 'lokasi': 'GAWANG', 'fasa': 'R', 'jenisSambunganId': 'js1', 'gawangDari': 'T1', 'gawangKe': 'T2', 'titikKe': 1},
        'path': '/foto/termal.jpg',
      }
    ]);
  });

  test('foto termal: NORMAL tidak wajib; KRITIS wajib; arrester / switching diukur dari titik', () {
    final p = _p()..aktifkan('ARRESTER', true);
    for (final a in p.titikKomponen('ARRESTER')) {
      a.suhuC = 31;
    }
    for (final i in p.titikKomponen('ISOLATOR')) {
      i.suhuC = 31;
    }
    p.hitungAcuanFasa();
    final t = p.titikKomponen('ARRESTER').first;
    expect(p.kekurangan.single, contains('Titik sambungan'));
    p.tanpaSambungan = true;
    expect(p.bisaSimpan, isTrue);
    expect([p.arresterDiukur, p.switchingDiukur], [true, false]);
    t.suhuC = 60;
    p.hitungAcuanFasa();
    expect(p.kekurangan.single, contains('foto termal wajib (KRITIS)'));
  });

  test('joint kedua di fasa + gawang sama diberi nomor titik ke-2; fasa lain mulai dari 1', () {
    final p = _p();
    TitikSuhu joint(String fasa) => p.tambah()
      ..komponen = 'JOINT'
      ..fasa = fasa
      ..jenisSambunganId = 'js1'
      ..gawangDari = 'A'
      ..gawangKe = 'B';
    final a = joint('R'), b = joint('R'), c = joint('S');
    p.ubah();
    expect([a.titikKe, b.titikKe, c.titikKe], [1, 2, 1]);
    p.hapus(a);
    expect(b.titikKe, 1);
  });

  test('R5 S23: kartu komponen = tiga titik R/S/T; acuan = fasa terendah lainnya; status komponen; kemajuan', () {
    final p = _p()..siapkanKomponen('ISOLATOR');
    expect(p.titikKomponen('ISOLATOR').map((t) => t.fasa), ['R', 'S', 'T']);
    p.siapkanKomponen('ISOLATOR');
    expect(p.titikKomponen('ISOLATOR').length, 3, reason: 'idempoten');
    final [r, s, t] = p.titikKomponen('ISOLATOR');
    r.suhuC = 50;
    p.hitungAcuanFasa();
    expect(r.acuanC, isNull, reason: 'fasa lain belum diisi');
    s.suhuC = 32;
    t.suhuC = 30;
    p.hitungAcuanFasa();
    expect([r.acuanC, s.acuanC, t.acuanC], [30, 30, 32], reason: 'terendah di antara fasa lain');
    expect([r.dt, s.dt, t.dt], [20, 2, -2]);
    expect(p.statusKomponen('ISOLATOR'), 'WASPADA');
    expect(p.kemajuan, (diukur: 2, total: 3), reason: 'R waspada belum berfoto');
    r.fotoPath = 'foto.jpg';
    expect(p.kemajuan, (diukur: 3, total: 3));
    expect(p.kekurangan.single, contains('Titik sambungan'), reason: 'harus ada sambungan atau dicentang tidak ada');
    p.tanpaSambungan = true;
    expect(p.kekurangan, isEmpty);
    r.suhuC = 60;
    p.hitungAcuanFasa();
    expect(p.statusKomponen('ISOLATOR'), 'KRITIS');
  });

  test('R5 S23: mengaktifkan Arrester menyiapkan tiga titik; mematikannya membuangnya', () {
    final p = _p(alat: {'arrester'})..aktifkan('ARRESTER', true);
    expect(p.titikKomponen('ARRESTER').map((t) => t.fasa), ['R', 'S', 'T']);
    p.aktifkan('ARRESTER', false);
    expect(p.titikKomponen('ARRESTER'), isEmpty);
    expect(p.statusKomponen('ARRESTER'), '');
  });

  test('R5 S23: kartu sambungan = isian bersama + fasa; acuan fasa lain atau konduktor; joint wajib jarak; tambahan beban', () {
    final p = _p();
    final g = p.tambahSambungan('SAMBUNGAN')..jenisSambunganId = 'js1';
    p.ubah();
    expect(p.titikGrup(g).map((t) => t.fasa), ['R', 'S', 'T']);
    expect(p.titikGrup(g).every((t) => t.jenisSambunganId == 'js1'), isTrue, reason: 'isian bersama disalin');
    p.toggleFasaGrup(g, 'S');
    p.toggleFasaGrup(g, 'T');
    expect(p.titikGrup(g).map((t) => t.fasa), ['R']);
    final r = p.titikGrup(g).single..suhuC = 41;
    g.acuanKonduktorC = 30;
    p.hitungAcuanFasa();
    expect([r.sumberAcuan, r.acuanC, r.dt], ['KONDUKTOR', 30, 11]);
    p.toggleFasaGrup(g, 'T');
    expect(p.titikGrup(g).map((t) => t.fasa), ['R', 'T'], reason: 'urutan R,S,T dipertahankan');
    p.titikGrup(g).last.suhuC = 35;
    p.hitungAcuanFasa();
    expect([r.sumberAcuan, r.acuanC], ['FASA_LAIN', 35]);
    final j = p.tambahSambungan('JOINT');
    expect(p.titikGrup(j), isEmpty);
    expect(p.kekurangan, contains('Joint 2: pilih fasa yang ada sambungannya'));
    p.toggleFasaGrup(j, 'S');
    expect(p.kekurangan.any((k) => k.contains('Joint 2: jarak dari tiang wajib diisi')), isTrue);
    p.hapusGrup(j);
    expect(p.grupSamb.length, 1);
    p.bebanA = 120;
    expect(p.tambahan, {'bebanA': 120});
    p.hapusGrup(g);
    p.tanpaSambungan = true;
    expect(p.tambahan, {'bebanA': 120, 'tanpaSambungan': true});
  });
}
