import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_model.dart';

Map<String, dynamic> _master() => {
      'checklist': [
        {'itemId': '01', 'kelompok': 'Isolator', 'label': 'Isolator Fasa R', 'fasa': 'R', 'fasaNama': 'Jalan', 'tier': '1'},
        {'itemId': '02', 'kelompok': 'Isolator', 'label': 'Isolator Fasa S', 'fasa': 'S', 'fasaNama': 'Tengah', 'tier': '1'},
        {'itemId': '08', 'kelompok': 'ROW', 'label': 'ROW Antar Gawang', 'tier': '1', 'dipakaiBersama': true},
        {'itemId': '14', 'kelompok': 'Perlengkapan', 'label': 'Arrester Fasa R', 'fasa': 'R', 'perluPeralatan': 'Arrester', 'tier': '1'},
        {'itemId': '15', 'kelompok': 'Perlengkapan', 'label': 'Switching Fasa R', 'fasa': 'R', 'tier': '2'},
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'j1', 'nama': 'Isolator Pecah (Fasa R)', 'kelompok': 'Isolator', 'item': [], 'tier': '1', 'pakaiJumlah': true, 'satuan': 'Buah'},
        {'jenisTemuanId': 'j2', 'nama': 'Isolator Flashover', 'kelompok': 'Isolator', 'item': [], 'tier': '1', 'pakaiJumlah': true},
        {'jenisTemuanId': 'j3', 'nama': 'Rabas', 'kelompok': 'ROW', 'item': ['08'], 'tier': '', 'pakaiJumlah': false},
        {'jenisTemuanId': 'j4', 'nama': 'Arrester Tidak Ada', 'kelompok': 'Perlengkapan', 'item': [], 'tier': '1', 'pakaiJumlah': false},
        {'jenisTemuanId': 'j5', 'nama': 'Suhu tinggi', 'kelompok': 'Isolator', 'item': [], 'tier': '2'},
      ],
    };

PapanPeriksa _papan({Set<String> alat = const {}, List<Map<String, dynamic>> terbuka = const [], String penyulang = 'PNY-A'}) =>
    PapanPeriksa(master: MasterPapan(_master()), penyulang: penyulang, peralatanPenyulang: alat, terbuka: [for (final t in terbuka) TemuanTerbuka(t)]);

void main() {
  test('master: item Tier 2 bukan kotak; item perlu peralatan hanya tampil bila penyulang punya peralatan itu', () {
    expect(_papan().item.map((i) => i.itemId), ['01', '02', '08']);
    expect(_papan(alat: {'arrester'}).item.map((i) => i.itemId), ['01', '02', '08', '14'], reason: 'tanpa beda huruf besar / kecil');
    expect(_papan().kelompok, ['Isolator', 'ROW']);
    expect(_papan().item.first.judulKotak, 'R · Jalan');
  });

  test('jenis temuan disaring kelompok, daftar item, tier, dan fasa yang disebut nama jenis', () {
    final p = _papan();
    final r = p.item.firstWhere((i) => i.itemId == '01'), s = p.item.firstWhere((i) => i.itemId == '02');
    expect(p.pilihanJenis(r).map((e) => e.jenis.jenisTemuanId), ['j1', 'j2'], reason: 'j5 = Tier 2');
    expect(p.pilihanJenis(s).map((e) => e.jenis.jenisTemuanId), ['j2'], reason: '(Fasa R) tidak tampil di fasa S');
    expect(p.pilihanJenis(p.item.firstWhere((i) => i.itemId == '08')).map((e) => e.jenis.jenisTemuanId), ['j3']);
  });

  test('temuan terbuka: item otomatis Ada Temuan, Baik / Tidak Dicek ditolak, jenisnya abu-abu bertanda kode', () {
    final p = _papan(terbuka: [
      {'temuanId': 't1', 'kodeTemuan': 'TJR.0003', 'penyulang': 'PNY-A', 'itemId': '01', 'jenisTemuanId': 'j1', 'statusWo': 'TERKIRIM'},
    ]);
    final i = p.item.first;
    expect(p.isian['01']!.status, StatusItem.adaTemuan);
    p.pilih(i, StatusItem.baik);
    expect(p.isian['01']!.status, StatusItem.adaTemuan);
    expect(p.bolehStatus(i, StatusItem.tidakDicek), isFalse);
    final j1 = p.pilihanJenis(i).firstWhere((e) => e.jenis.jenisTemuanId == 'j1');
    expect(j1.alasan, 'TJR.0003 (terbuka)');
    expect(p.pilihanJenis(i).firstWhere((e) => e.jenis.jenisTemuanId == 'j2').alasan, '');
    // item dengan temuan terbuka boleh lolos tanpa temuan baru
    expect(p.kekurangan.where((k) => k.contains('R · Jalan')), isEmpty);
  });

  test('temuan terbuka per penyulang, kecuali kelompok dipakai bersama (ROW) yang berlaku di semua penyulang', () {
    final terbuka = [
      {'temuanId': 't1', 'kodeTemuan': 'TJR.1', 'penyulang': 'PNY-B', 'itemId': '01', 'jenisTemuanId': 'j1'},
      {'temuanId': 't2', 'kodeTemuan': 'TJR.2', 'penyulang': 'PNY-B', 'itemId': '08', 'jenisTemuanId': 'j3'},
    ];
    final p = _papan(terbuka: terbuka);
    expect(p.isian['01']!.status, isNull, reason: 'isolator PNY-B tidak mengunci PNY-A');
    expect(p.isian['08']!.status, StatusItem.adaTemuan, reason: 'ROW dipakai bersama');
  });

  test('Ada Temuan: jenis, foto, dan jumlah (jenis berjumlah) wajib; jenis tunggal langsung terpilih; Baik menghapus kartu', () {
    final p = _papan();
    final row = p.item.firstWhere((i) => i.itemId == '08');
    final t = p.tambahTemuan(row);
    expect(t.jenisTemuanId, 'j3', reason: 'tinggal satu jenis');
    expect(p.kekurangan.any((k) => k.contains('ROW Antar Gawang · Rabas: foto temuan wajib')), isTrue);
    expect(p.kekurangan.any((k) => k.contains('foto tiang')), isFalse, reason: 'foto tiang diambil server dari data verifikasi (M4)');
    t.fotoPath = '/foto/a.jpg';
    expect(p.kekurangan.any((k) => k.contains('ROW Antar Gawang')), isFalse, reason: 'foto temuan saja sudah cukup');
    final iso = p.item.first;
    final t2 = p.tambahTemuan(iso);
    expect(t2.jenisTemuanId, '', reason: 'dua jenis, petugas memilih');
    expect(p.kekurangan.any((k) => k.contains('jenis temuan belum dipilih')), isTrue);
    t2.jenisTemuanId = 'j1';
    t2.fotoPath = '/foto/b.jpg';
    t2.jumlah = 0;
    expect(p.kekurangan.any((k) => k.contains('jumlah minimal 1')), isTrue);
    t2.jumlah = 2;
    p.pilih(iso, StatusItem.baik);
    expect(p.isian['01']!.temuan, isEmpty);
  });

  test('jenis yang sudah dipilih kartu lain pada item sama tidak bisa dipilih lagi', () {
    final p = _papan();
    final iso = p.item.first;
    final a = p.tambahTemuan(iso)..jenisTemuanId = 'j1';
    final b = p.tambahTemuan(iso);
    expect(p.pilihanJenis(iso, kartu: b).firstWhere((e) => e.jenis.jenisTemuanId == 'j1').alasan, 'sudah dipilih di kartu lain');
    expect(p.pilihanJenis(iso, kartu: a).firstWhere((e) => e.jenis.jenisTemuanId == 'j1').alasan, '', reason: 'kartu sendiri tetap boleh');
  });

  test('semua item wajib dipilih: kekurangan menyebut itemnya; rekap 4 angka; Sisa Baik per kelompok', () {
    final p = _papan();
    expect(p.rekap, (baik: 0, temuan: 0, tidakDicek: 0, belum: 3));
    expect(p.kekurangan, ['Isolator R · Jalan belum dipilih', 'Isolator S · Tengah belum dipilih', 'ROW ROW Antar Gawang belum dipilih']);
    p.pilih(p.item.first, StatusItem.adaTemuan);
    expect(p.sisaBaik('Isolator'), 1, reason: 'hanya yang belum dipilih');
    p.pilih(p.item.last, StatusItem.tidakDicek);
    expect(p.rekap, (baik: 1, temuan: 1, tidakDicek: 1, belum: 0));
    expect(p.terisi('Isolator'), 2);
    expect(p.bisaSimpan, isFalse, reason: 'Ada Temuan tanpa kartu');
  });

  test('payload: jumlah hanya untuk jenis berjumlah, foto lewat callback, item tanpa temuan membawa daftar kosong', () {
    final p = _papan();
    p.sisaBaik('ROW');
    final iso = p.item.first;
    p.tambahTemuan(iso)
      ..jenisTemuanId = 'j1'
      ..fotoPath = '/f/1.jpg'
      ..jumlah = 3
      ..keterangan = ' retak ';
    p.pilih(p.item[1], StatusItem.tidakDicek);
    final out = p.payloadItem(foto: (path) => {'sha256': 'x', 'path': path});
    expect(out.length, 3);
    expect(out[0], {
      'itemId': '01',
      'status': 'ADA_TEMUAN',
      'temuan': [
        {'jenisTemuanId': 'j1', 'keterangan': 'retak', 'jumlah': 3, 'foto': {'TEMUAN': {'sha256': 'x', 'path': '/f/1.jpg'}}}
      ],
    });
    expect(out[1], {'itemId': '02', 'status': 'TIDAK_DICEK', 'temuan': []});
    expect(out[2]['status'], 'BAIK');
  });

  // cekKmLaporan (dialog Kirim Laporan Tier) diganti form km di awal: lihat test/km_tier_test.dart
  test('ringkasan harian: tiang unik per penyulang (Tier 1 / 2 / tidak ditemukan digabung), temuan baru, laporan terkirim, km dari panjang', () {
    final r = RingkasanHarian({
      'laporan': [
        {'realisasiId': 'r1', 'penyulang': 'PNY-A', 'tier': 'Tier 1', 'ditutupPada': '2026-12-03T05:00:00Z', 'panjangKm': 4.5, 'statusPanjang': 'SELESAI'},
        {'realisasiId': 'r2', 'penyulang': 'PNY-A', 'tier': 'Tier 2'},
        {'realisasiId': 'r3', 'penyulang': 'PNY-B', 'tier': 'Tier 1', 'ditutupPada': '2026-12-03T06:00:00Z'},
      ],
      'tiang': [
        {'tiangId': 'a', 'penyulang': 'PNY-A', 'tier': '1', 'hasil': 'BAIK', 'jumlahTemuan': 0},
        {'tiangId': 'a', 'penyulang': 'PNY-A', 'tier': '2', 'hasil': 'PERLU_PERBAIKAN', 'jumlahTemuan': 2},
        {'tiangId': 'b', 'penyulang': 'PNY-A', 'tier': '1', 'hasil': 'PERLU_PERBAIKAN', 'jumlahTemuan': 1},
        {'tiangId': 'c', 'penyulang': 'PNY-A', 'tier': '', 'hasil': 'TIDAK_DITEMUKAN', 'jumlahTemuan': 0},
        {'tiangId': 'a', 'penyulang': 'PNY-B', 'tier': '1', 'hasil': 'BAIK', 'jumlahTemuan': 0},
      ],
    });
    expect(r.penyulang.map((p) => p.nama), ['PNY-A', 'PNY-B']);
    final a = r.penyulang.first;
    expect([a.tiang1.length, a.tiang2.length, a.tidakDitemukan.length, a.tiangDiinspeksi, a.temuanBaru], [2, 1, 1, 3, 3]);
    expect(r.tiangDiinspeksi, 4, reason: 'dihitung per penyulang');
    expect([r.temuanBaru, r.laporanTerkirim, r.kmTerlaporkan], [3, 2, 4.5]);
    expect(a.laporan1!.terkirim, isTrue);
    expect(a.laporan2!.terkirim, isFalse);
    expect(r.tiangTersimpan('a', 'PNY-A', '2'), isNotNull);
    expect(r.tiangTersimpan('a', 'PNY-B', '2'), isNull);
    expect(r.tiangTidakDitemukan('c'), isTrue);
  });

  test('S11 muatTersimpan: status + keterangan + temuan (jenis, jumlah, kode) dimuat; foto lama cukup; ganti jenis = foto baru wajib', () {
    final p = _papan();
    final n = p.muatTersimpan([
      {'itemId': '01', 'status': 'ADA_TEMUAN', 'keterangan': '', 'temuan': [{'temuanId': 'x1', 'kodeTemuan': 'RL-TJR.1', 'jenisTemuanId': 'j1', 'jumlah': 2, 'keterangan': 'pecah', 'fotoServer': ['TEMUAN', 'TIANG']}]},
      {'itemId': '02', 'status': 'BAIK', 'temuan': []},
      {'itemId': '99', 'status': 'BAIK', 'temuan': []},
    ]);
    expect(n, 2, reason: 'item 99 tidak ada di master');
    final t = p.isian['01']!.temuan.single;
    expect([t.jenisTemuanId, t.jumlah, t.keterangan, t.kodeServer, t.dariServer], ['j1', 2, 'pecah', 'RL-TJR.1', true]);
    expect(p.isian['02']!.status, StatusItem.baik);
    expect(p.kekurangan.any((k) => k.contains('foto temuan wajib') || k.contains('foto tiang wajib')), isFalse, reason: 'kedua foto lama masih di server');
    expect([t.temuanId, t.fotoServer], ['x1', {'TEMUAN', 'TIANG'}]);
    t.jenisTemuanId = 'j2';
    expect(t.dariServer, isFalse);
    expect(p.kekurangan.any((k) => k.contains('foto temuan wajib')), isTrue, reason: 'jenis diganti = temuan baru');
  });

  test('M4 (6 Des 2026): temuan tanpa foto tiang di HP tetap lengkap; foto temuan yang sudah di server tidak dikirim ulang', () {
    final p = _papan();
    p.muatTersimpan([
      {'itemId': '01', 'status': 'ADA_TEMUAN', 'temuan': [{'temuanId': 'x1', 'kodeTemuan': 'RL-TJR.1', 'jenisTemuanId': 'j1', 'jumlah': 1, 'fotoServer': ['TEMUAN']}]},
    ]);
    final t = p.isian['01']!.temuan.single;
    expect(p.kekurangan.any((k) => k.contains('foto')), isFalse, reason: 'foto temuan sudah di server; foto tiang tidak diminta');
    for (final i in p.item) {
      if (p.isian[i.itemId]!.status == null) p.pilih(i, StatusItem.baik);
    }
    final kosong = p.payloadItem(foto: (path) => {'path': path});
    expect(kosong.firstWhere((e) => e['itemId'] == '01')['temuan'], [
      {'jenisTemuanId': 'j1', 'jumlah': 1}
    ]);
    t.fotoPath = '/f/t.jpg';
    final out = p.payloadItem(foto: (path) => {'path': path});
    expect(out.firstWhere((e) => e['itemId'] == '01')['temuan'], [
      {'jenisTemuanId': 'j1', 'jumlah': 1, 'foto': {'TEMUAN': {'path': '/f/t.jpg'}}}
    ]);
  });

  test('6 Des 2026: item dipakai bersama mengikuti penyulang lain di tiang yang sama (Baik / Tidak Dicek); item per penyulang dan yang sudah diisi tidak disentuh', () {
    final p = _papan(penyulang: 'PNY-B');
    final n = p.terapkanDariPenyulangLain('PNY-A', [
      {'itemId': '08', 'status': 'BAIK'},
      {'itemId': '01', 'status': 'BAIK'},
    ]);
    expect(n, 1, reason: 'hanya item 08 yang dipakai bersama');
    expect(p.isian['08']!.status, StatusItem.baik);
    expect(p.isian['08']!.dari, 'PNY-A');
    expect(p.isian['01']!.status, isNull, reason: 'isolator per penyulang, tidak disalin');
    // diisi petugas lebih dulu: tidak ditimpa; pilih manual menghapus tanda asal
    final q = _papan(penyulang: 'PNY-B');
    q.pilih(q.item.firstWhere((i) => i.itemId == '08'), StatusItem.tidakDicek);
    expect(q.terapkanDariPenyulangLain('PNY-A', [{'itemId': '08', 'status': 'BAIK'}]), 0);
    expect(q.isian['08']!.status, StatusItem.tidakDicek);
    p.pilih(p.item.firstWhere((i) => i.itemId == '08'), StatusItem.tidakDicek);
    expect(p.isian['08']!.dari, '');
  });

  test('6 Des 2026: temuan dipakai bersama muncul terkunci di penyulang lain dan status Ada Temuan tidak disalin ulang', () {
    final p = _papan(penyulang: 'PNY-B', terbuka: [
      {'temuanId': 't9', 'kodeTemuan': 'TJR.0009', 'penyulang': 'PNY-A', 'itemId': '08', 'jenisTemuanId': 'j3', 'statusWo': 'TERKIRIM'},
    ]);
    final i = p.item.firstWhere((x) => x.itemId == '08');
    expect(p.terkunci(i).map((t) => t.kode), ['TJR.0009']);
    expect(p.isian['08']!.status, StatusItem.adaTemuan);
    expect(p.terapkanDariPenyulangLain('PNY-A', [{'itemId': '08', 'status': 'ADA_TEMUAN'}]), 0);
    expect(p.pilihanJenis(i).firstWhere((e) => e.jenis.jenisTemuanId == 'j3').alasan, 'TJR.0009 (terbuka)', reason: 'jenis yang sama tidak bisa ditambah lagi');
  });
}
