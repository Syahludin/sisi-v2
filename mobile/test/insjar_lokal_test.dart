import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/hartek/hartek_lokal.dart';
import 'package:sisi_row/features/insjar/insjar_form.dart';
import 'package:sisi_row/features/inspeksi_tiang/papan_api.dart' show dasarSimpanTiang;
import 'package:sisi_row/features/insjar/insjar_lokal.dart';
import 'package:sisi_row/features/insjar/insjar_store.dart' show pesanInsJar;

/// v1.0.0: dokumen Inspeksi Jaringan lokal (header > penyulang utama > temuan + foto), gabung server, teks WA.
void main() {
  Map<String, dynamic> docAwal() {
    final d = InsJarLokal.kosong('2026-10-19');
    InsJarLokal.buatHeader(d, {'headerId': 'h1', 'kodeHeader': '', 'revision': 1});
    InsJarLokal.tambahRealisasi(d, {'realisasiId': 'r1', 'headerId': 'h1', 'penyulang': 'PNY-A', 'tier': 'Tier 1', 'section': 'SEC-1', 'totalTiang': 12});
    InsJarLokal.tambahTemuan(d, 'r1', {'temuanId': 't1', 'jenisTemuan': 'Isolator retak', 'section': 'SEC-1'});
    return d;
  }

  test('induk antrean, hitung menunggu, diterima mengisi kode', () {
    final d = docAwal();
    expect(InsJarLokal.induk('simpanRealisasi', {'headerId': 'h1'}), 'h1');
    expect(InsJarLokal.induk('simpanTemuan', {'realisasiId': 'r1'}), 'r1');
    expect(InsJarLokal.induk('uploadFoto', {'temuanId': 't1'}), 't1');
    expect(InsJarLokal.aksiBuat('ubahRealisasi'), isFalse);
    expect(InsJarLokal.aksiBuat('uploadFoto'), isFalse);
    expect(InsJarLokal.hitung(d).menunggu, 3);
    InsJarLokal.diterima(d, 'buatHeader', 'h1', {'kodeHeader': 'IJR-1'});
    InsJarLokal.diterima(d, 'simpanRealisasi', 'r1', {'kodeRealisasi': 'IJR-1-PNY.001'});
    expect(InsJarLokal.realisasi(d, 'r1')!['kodeRealisasi'], 'IJR-1-PNY.001');
    expect(InsJarLokal.hitung(d).menunggu, 1);
    expect(InsJarLokal.idTurunan(d, 'h1'), ['h1', 'r1', 't1']);
    expect(InsJarLokal.jumlahTemuan(d), 1);
    expect(InsJarLokal.totalTiang(d), 12);
  });

  test('penyulang + tier ganda ditolak di HP, tier lain boleh', () {
    final d = docAwal();
    expect(InsJarLokal.realisasiGanda(d, 'PNY-A', 'Tier 1', 'SEC-1'), isTrue);
    expect(InsJarLokal.realisasiGanda(d, 'PNY-A', 'Tier 1', 'SEC-2'), isFalse, reason: 'v1.0.5: section lain boleh');
    expect(InsJarLokal.realisasiGanda(d, 'PNY-A', 'Tier 2', 'SEC-1'), isFalse);
    expect(InsJarLokal.realisasiGanda(d, 'PNY-A', 'Tier 1', 'SEC-1', kecuali: 'r1'), isFalse);
  });

  test('foto temuan: menunggu, ditolak, diterima; bertahan saat gabung dengan server', () {
    final d = docAwal();
    for (final id in ['h1', 'r1', 't1']) {
      InsJarLokal.tandai(d, id, null);
    }
    InsJarLokal.tambahFoto(d, 't1', 'TEMUAN', '/hp/t.jpg');
    InsJarLokal.tambahFoto(d, 't1', 'TIANG', '/hp/g.jpg');
    expect(InsJarLokal.hitung(d).menunggu, 2);
    InsJarLokal.tandaiFoto(d, 't1', 'TEMUAN', null, link: 'https://drive/t');
    InsJarLokal.tandaiFoto(d, 't1', 'TIANG', InsJarLokal.gagal, pesan: 'ditolak');
    final server = {
      'tanggal': '2026-10-19',
      'header': {'headerId': 'h1', 'kodeHeader': 'IJR-1', 'revision': 1},
      'realisasi': [
        {
          'realisasiId': 'r1',
          'headerId': 'h1',
          'kodeRealisasi': 'IJR-1-PNY.001',
          'penyulang': 'PNY-A',
          'tier': 'Tier 1',
          'revision': 1,
          'temuan': [
            {
              'temuanId': 't1',
              'kodeTemuan': 'IJR-1-PNY.001-TJR.001',
              'foto': {'TEMUAN': 'https://drive/t'}
            }
          ],
        }
      ],
    };
    final g = InsJarLokal.gabung(d, server);
    final t = InsJarLokal.temuan(g, 't1')!;
    expect(t['kodeTemuan'], 'IJR-1-PNY.001-TJR.001');
    expect(HartekLokal.fotoDiServer(t)['TEMUAN'], 'https://drive/t');
    expect(HartekLokal.statusFoto(t, 'TIANG'), HartekLokal.gagal);
    expect(HartekLokal.fotoDiHp(t)['TIANG'], '/hp/g.jpg');
    expect(InsJarLokal.hitung(g).gagal, 1);
    expect(InsJarLokal.buangFoto(g, 't1', 'TIANG'), '/hp/g.jpg');
    expect(InsJarLokal.hitung(g).gagal, 0);
  });

  test('perubahan penyulang utama yang belum terkirim tetap tampil saat gabung', () {
    final d = docAwal();
    for (final id in ['h1', 'r1', 't1']) {
      InsJarLokal.tandai(d, id, null);
    }
    InsJarLokal.ubahIsianRealisasi(d, 'r1', {'totalTiang': 20}, tandaiUbah: true);
    final server = {
      'tanggal': '2026-10-19',
      'header': {'headerId': 'h1', 'kodeHeader': 'IJR-1', 'revision': 1},
      'realisasi': [
        {'realisasiId': 'r1', 'headerId': 'h1', 'penyulang': 'PNY-A', 'tier': 'Tier 1', 'totalTiang': 12, 'revision': 1, 'temuan': []}
      ],
    };
    final g = InsJarLokal.gabung(d, server);
    expect(InsJarLokal.realisasi(g, 'r1')!['totalTiang'], 20);
    expect(InsJarLokal.hitung(g).menunggu, 1);
    InsJarLokal.tandaiUbah(g, 'r1', null);
    expect(InsJarLokal.hitung(g).menunggu, 0);
  });

  test('pisahTemuan: data server tanpa foto, foto per slot, admin + penyulang', () {
    final m = MasterInsJar({
      'penyulang': [
        {
          'nama': 'PNY-A',
          'section': ['SEC-1', 'SEC-2']
        }
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'jt-1', 'nama': 'Isolator retak'}
      ],
      'tier': ['Tier 1', 'Tier 2'],
    });
    expect(m.section('PNY-A'), ['SEC-1', 'SEC-2']);
    final p = pisahTemuan({
      'penyulang': 'PNY-A',
      'section': 'SEC-1',
      'jenisTemuan': 'Isolator retak',
      'nomorTiang': 'tb-12',
      'foto_TEMUAN': '/hp/t.jpg',
    }, m, admin: true);
    expect(p.data['jenisTemuanId'], 'jt-1');
    expect(p.data['penyulang'], 'PNY-A');
    expect(p.data.keys.any((k) => k.startsWith('foto')), isFalse);
    expect(p.foto, {'TEMUAN': '/hp/t.jpg'});
    expect(p.tampil['nomorTiang'], 'TB-12');
  });

  test('teks WA mengikuti format v1 (per tier, temuan per jenis, total tiang)', () {
    final teks = waTeksInsJar(tanggalTampil: 'Senin, 19 Oktober 2026', header: {
      'koordinatAwal': '-3.1, 106.5',
      'kmAwal': 10,
      'kmAkhir': 30,
    }, realisasi: [
      {
        'penyulang': 'PNY-A',
        'tier': 'Tier 1',
        'section': 'SEC-1',
        'totalTiang': 12,
        'temuan': [
          {'jenisTemuan': 'Isolator retak'},
          {'jenisTemuan': 'Isolator retak'},
        ],
      },
      {'penyulang': 'PNY-B', 'tier': 'Tier 2', 'section': '', 'totalTiang': 5, 'temuan': []},
    ]);
    expect(teks, contains('*Realisasi Inspeksi Jaringan*'));
    expect(teks, contains('Stand KM Awal / Akhir : 10 / 30'));
    expect(teks, contains('- Isolator retak : 2 Titik'));
    expect(teks, contains('- Nihil'));
    expect(teks, contains('Jumlah Tiang yang di Inspeksi Penyulang PNY-A : *12 Tiang*'));
    expect(teks, contains('Jumlah Tiang yang di Inspeksi Penyulang PNY-B : *5 Tiang*'));
    expect(teks, contains('A. Section : SEC-1'));
    expect(teks, contains('> Segmen : -'), reason: 'realisasi tanpa rincian segmen masuk Segmen : -');
  });

  test('H9 WA per header: judul memuat Tier header itu; hanya realisasi header itu; koordinat kosong tidak dicetak', () {
    final d = <String, dynamic>{
      'tanggal': '2026-12-04',
      'headers': [
        {'headerId': 'h1', 'tier': 'Tier 1', 'kmAwal': 100, 'kmAkhir': 150},
        {'headerId': 'h2', 'tier': 'Tier 2', 'kmAwal': 200, 'kmAkhir': null},
      ],
      'realisasi': [
        {'realisasiId': 'r1', 'headerId': 'h1', 'penyulang': 'PNY-A', 'tier': 'Tier 1', 'totalTiang': 3, 'temuan': []},
        {'realisasiId': 'r2', 'headerId': 'h2', 'penyulang': 'PNY-B', 'tier': 'Tier 2', 'totalTiang': 5, 'temuan': []},
      ],
    };
    final teks = waTeksInsJar(
        tanggalTampil: 'Jumat, 4 Desember 2026', header: InsJarLokal.headerTier(d, 'Tier 2')!, realisasi: InsJarLokal.realisasiHeader(d, 'h2'));
    expect(teks, contains('*Realisasi Inspeksi Jaringan · Tier 2*'));
    expect(teks, contains('Penyulang : *PNY-B*'));
    expect(teks, isNot(contains('PNY-A')), reason: 'realisasi Tier 1 tidak ikut WA Tier 2');
    expect(teks, isNot(contains('Koordinat')), reason: 'koordinat kosong tidak dicetak');
    expect(teks, contains('Stand KM Awal / Akhir : 200 / -'));
  });

  test('8 Des 2026: admin buka kembali - km akhir + kendala header & tanda tutup realisasi dilepas, km awal tetap', () {
    final d = <String, dynamic>{
      'tanggal': '2026-12-08',
      'headers': [
        {'headerId': 'h1', 'tier': 'Tier 1', 'kmAwal': 100, 'kmAkhir': 150, 'kendala': 'jalan macet'},
        {'headerId': 'h2', 'tier': 'Tier 2', 'kmAwal': 200, 'kmAkhir': 260, 'kendala': 'hujan'},
      ],
      'realisasi': [
        {'realisasiId': 'r1', 'headerId': 'h1', 'penyulang': 'PNY-A', 'ditutupPada': '2026-12-08T10:00:00Z', 'statusPanjang': 'MENUNGGU', 'metodePanjang': 'TIANG'},
        {'realisasiId': 'r2', 'headerId': 'h2', 'penyulang': 'PNY-B', 'ditutupPada': '2026-12-08T10:05:00Z', 'statusPanjang': 'MENUNGGU', 'metodePanjang': 'TIANG'},
      ],
    };
    expect(InsJarLokal.bukaKembali(d, 'h1'), 1);
    final h1 = InsJarLokal.headerId(d, 'h1')!;
    expect(h1['kmAwal'], 100, reason: 'km awal dipertahankan');
    expect(h1['kmAkhir'], '');
    expect(h1['kendala'], '');
    expect(InsJarLokal.ditutup(h1), isFalse, reason: 'kartu Tier kembali Berjalan');
    final r1 = InsJarLokal.realisasiHeader(d, 'h1').first;
    expect(r1['ditutupPada'], '');
    expect(r1['statusPanjang'], '');
    expect(r1['metodePanjang'], '');
    expect(InsJarLokal.headerId(d, 'h2')!['kmAkhir'], 260, reason: 'Tier lain tidak ikut dibuka');
    expect(InsJarLokal.realisasiHeader(d, 'h2').first['ditutupPada'], '2026-12-08T10:05:00Z');
    expect(InsJarLokal.bukaKembali(d, 'h1'), 0, reason: 'sudah dibuka = tidak dihitung lagi');
    expect(InsJarLokal.bukaKembali(d, 'tidak-ada'), 0);
    expect(pesanInsJar('LAPORAN_BUKAN_HARI_INI'), contains('Hanya laporan hari ini'), reason: 'pesan galat server terbaca petugas');
    expect(pesanInsJar('LAPORAN_BELUM_DITUTUP'), contains('belum diisi KM akhir'));
  });

  test('v1.0.2: temuan yang foto temuan / tiangnya belum ada dihitung (syarat kirim WA)', () {
    final d = docAwal();
    expect(InsJarLokal.temuanFotoKurang(d), 1);
    InsJarLokal.tambahFoto(d, 't1', 'TEMUAN', '/hp/t.jpg');
    expect(InsJarLokal.temuanFotoKurang(d), 1);
    InsJarLokal.tambahFoto(d, 't1', 'TIANG', '/hp/g.jpg');
    expect(InsJarLokal.temuanFotoKurang(d), 0);
    expect(fotoTemuanWajib, isTrue);
  });

  test('M4 (6 Des 2026): temuan Inspeksi Tiang Tier 1 cukup foto temuan (foto tiang dari server); temuan Tier 2 (foto termal) hanya foto temuan', () {
    final d = docAwal();
    Iterable<Map<dynamic, dynamic>> semua() => [for (final r in (d['realisasi'] as List)) for (final t in ((r as Map)['temuan'] as List)) t as Map];
    for (final t in semua()) {
      t['sumber'] = 'INSPEKSI';
      t['tierInspeksi'] = 'Tier 1';
    }
    expect(InsJarLokal.temuanFotoKurang(d), 1);
    InsJarLokal.tambahFoto(d, 't1', 'TEMUAN', '/hp/t.jpg');
    expect(InsJarLokal.temuanFotoKurang(d), 0, reason: 'foto tiang tidak diminta lagi');
    final d2 = docAwal();
    for (final r in (d2['realisasi'] as List)) {
      for (final t in ((r as Map)['temuan'] as List)) {
        (t as Map)['sumber'] = 'INSPEKSI';
        t['tierInspeksi'] = 'Tier 2';
      }
    }
    InsJarLokal.tambahFoto(d2, 't1', 'TEMUAN', '/hp/t.jpg');
    expect(InsJarLokal.temuanFotoKurang(d2), 0, reason: 'Tier 2 hanya foto termal');
  });

  test('v1.0.5: ubah temuan (isian lengkap, dikosongkan), antrean ubahTemuan, bertahan saat gabung', () {
    final d = docAwal();
    for (final id in ['h1', 'r1', 't1']) {
      InsJarLokal.tandai(d, id, null);
    }
    InsJarLokal.temuan(d, 't1')!['nomorTiang'] = 'TB-1';
    expect(InsJarLokal.aksiUbah('ubahTemuan'), isTrue);
    expect(InsJarLokal.aksiBuat('ubahTemuan'), isFalse);
    expect(InsJarLokal.induk('ubahTemuan', {'temuanId': 't1'}), 't1');
    expect(InsJarLokal.endpoint['ubahTemuan'], 'ubahTemuanInsJar');
    InsJarLokal.ubahIsianTemuan(d, 't1', {'jenisTemuan': 'Pohon', 'section': 'SEC-2'}, tandaiUbah: true);
    final t = InsJarLokal.temuan(d, 't1')!;
    expect([t['jenisTemuan'], t['section'], t['nomorTiang']], ['Pohon', 'SEC-2', '']);
    expect(InsJarLokal.hitung(d).menunggu, 1);
    final server = {
      'tanggal': '2026-10-19',
      'header': {'headerId': 'h1', 'kodeHeader': 'IJR-1', 'revision': 1},
      'realisasi': [
        {
          'realisasiId': 'r1',
          'headerId': 'h1',
          'penyulang': 'PNY-A',
          'tier': 'Tier 1',
          'revision': 1,
          'temuan': [
            {'temuanId': 't1', 'jenisTemuan': 'Isolator retak', 'section': 'SEC-1', 'nomorTiang': 'TB-1', 'revision': 3}
          ],
        }
      ],
    };
    final g = InsJarLokal.gabung(d, server);
    final tg = InsJarLokal.temuan(g, 't1')!;
    expect([tg['jenisTemuan'], tg['section'], tg['nomorTiang'], tg['revision']], ['Pohon', 'SEC-2', '', 3]);
    expect(InsJarLokal.hitung(g).menunggu, 1);
  });

  test('v1.0.5: grup temuan per jenis (terbanyak dulu), semua penyulang', () {
    final d = docAwal();
    InsJarLokal.tambahRealisasi(d, {'realisasiId': 'r2', 'headerId': 'h1', 'penyulang': 'PNY-B', 'tier': 'Tier 1', 'totalTiang': 3});
    InsJarLokal.tambahTemuan(d, 'r2', {'temuanId': 't2', 'jenisTemuan': 'Pohon'});
    InsJarLokal.tambahTemuan(d, 'r2', {'temuanId': 't3', 'jenisTemuan': 'Isolator retak'});
    final g = InsJarLokal.grupTemuan(d);
    expect(g.map((x) => x.jenis).toList(), ['Isolator retak', 'Pohon']);
    expect(g.first.isi.map((x) => x.realisasi['penyulang']).toList(), ['PNY-A', 'PNY-B']);
    expect(InsJarLokal.semuaTemuan(d).length, 3);
  });

  test('v1.0.5: segmen temuan hanya object Jaringan (form + data kirim), awal form ubah', () {
    final m = MasterInsJar({
      'penyulang': [
        {
          'nama': 'PNY-A',
          'section': ['SEC-1']
        }
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'jt-1', 'nama': 'Isolator retak'}
      ],
    });
    final pj = pisahTemuan({'objekInspeksi': 'Jaringan', 'section': 'SEC-1', 'jenisTemuan': 'Isolator retak', 'segmen': 'SG-1'}, m);
    final pg = pisahTemuan({'objekInspeksi': 'Gardu', 'section': 'SEC-1', 'jenisTemuan': 'Isolator retak', 'segmen': 'SG-1'}, m, admin: true);
    expect([pj.data['segmen'], pj.tampil['segmen']], ['SG-1', 'SG-1']);
    expect([pg.data.containsKey('segmen'), pg.tampil['segmen']], [false, '']);
    expect(segmenBerlaku('Jaringan'), isTrue);
    expect(segmenBerlaku('Gardu'), isFalse);
    expect(awalTemuan({'jenisTemuan': 'Isolator retak', 'section': 'SEC-1', 'nomorTiang': '', 'revision': 2}),
        {'jenisTemuan': 'Isolator retak', 'section': 'SEC-1', 'objekInspeksi': 'Jaringan'});
  });

  test('v1.0.5: section lain di penyulang yang sama dikelompokkan dalam satu kartu penyulang', () {
    final d = docAwal();
    InsJarLokal.tambahRealisasi(d, {'realisasiId': 'r2', 'headerId': 'h1', 'penyulang': 'PNY-A', 'tier': 'Tier 1', 'section': 'SEC-2', 'totalTiang': 3});
    InsJarLokal.tambahRealisasi(d, {'realisasiId': 'r3', 'headerId': 'h1', 'penyulang': 'PNY-B', 'tier': 'Tier 2', 'section': 'SEC-X', 'totalTiang': 1});
    final g = InsJarLokal.grupPenyulang(d);
    expect(g.map((x) => x.penyulang).toList(), ['PNY-A', 'PNY-B']);
    expect(g.first.realisasi.map((r) => r['section']).toList(), ['SEC-1', 'SEC-2']);
    expect(InsJarLokal.realisasiPenyulang(d, 'PNY-A').length, 2);
  });

  test('v1.0.5: petugas tidak mengirim section (dari penyulang utama), admin mengirim section + penyulang', () {
    final m = MasterInsJar({
      'penyulang': [
        {
          'nama': 'PNY-A',
          'section': ['SEC-1']
        }
      ],
      'jenisTemuan': [
        {'jenisTemuanId': 'jt-1', 'nama': 'Isolator retak'}
      ],
    });
    final n = {'objekInspeksi': 'Jaringan', 'section': 'SEC-1', 'jenisTemuan': 'Isolator retak', 'realisasiId': 'r1'};
    final petugas = pisahTemuan(n, m);
    expect(petugas.data.containsKey('section'), isFalse);
    expect(petugas.tampil['section'], 'SEC-1');
    final admin = pisahTemuan({...n, 'penyulang': 'PNY-A'}, m, admin: true);
    expect(admin.data['section'], 'SEC-1');
    expect(admin.data['penyulang'], 'PNY-A');
  });

  test('26 Nov 2026: WA memakai satuan master per jenis; tanpa satuan = Titik; teks lain tidak berubah', () {
    final realisasi = [
      {
        'penyulang': 'Bikang',
        'tier': 'Tier 1',
        'section': 'A - B',
        'totalTiang': 10,
        'temuan': [
          {'jenisTemuan': 'Pangkas'},
          {'jenisTemuan': 'Pangkas'},
          {'jenisTemuan': 'Pangkas'},
          {'jenisTemuan': 'Tiang Miring'},
          {'jenisTemuan': 'Rabas / Tebang'},
        ]
      },
    ];
    final tanpa = waTeksInsJar(tanggalTampil: 'Senin', header: const {}, realisasi: realisasi);
    expect(tanpa, contains('- Pangkas : 3 Titik'));
    final dengan = waTeksInsJar(tanggalTampil: 'Senin', header: const {}, realisasi: realisasi, satuanJenis: const {'Pangkas': 'Gwg', 'Rabas / Tebang': 'Btg'});
    expect(dengan, contains('- Pangkas : 3 Gwg'));
    expect(dengan, contains('- Tiang Miring : 1 Titik'));
    expect(dengan, contains('- Rabas / Tebang : 1 Btg'));
    expect(dengan.replaceAll(RegExp(r' (Gwg|Btg)'), ' Titik'), tanpa);
  });

  test('v1.0.6: WA: penyulang sama digabung, tiap section punya segmen sendiri (realisasi tanpa rincian = Segmen : -)', () {
    final teks = waTeksInsJar(tanggalTampil: 'Senin', header: const {}, realisasi: [
      {
        'penyulang': 'Bikang',
        'tier': 'Tier 1',
        'section': 'A - B',
        'totalTiang': 10,
        'temuan': [
          {'jenisTemuan': 'a'}
        ]
      },
      {'penyulang': 'Bikang', 'tier': 'Tier 1', 'section': 'B - C', 'totalTiang': 5, 'temuan': []},
    ]);
    expect(
        teks,
        contains('1. Penyulang : *Bikang*\nA. Section : A - B\n> Segmen : -\nTemuan :\n- a : 1 Titik\nJumlah Tiang yang di Inspeksi Segmen - : *10 Tiang*\n\n'
            'B. Section : B - C\n> Segmen : -\nTemuan :\n- Nihil\nJumlah Tiang yang di Inspeksi Segmen - : *5 Tiang*\n\n'
            'Jumlah Tiang yang di Inspeksi Penyulang Bikang : *15 Tiang*'));
    expect(RegExp(r'^1\. Penyulang : \*Bikang\*', multiLine: true).allMatches(teks).length, 1);
  });

  test('6 Des 2026: WA per Penyulang > Section > Segmen: temuan per segmen, tiang dan kms per segmen, total penyulang dari panjang jalan server', () {
    final teks = waTeksInsJar(tanggalTampil: 'Senin', header: {'tier': 'Tier 1', 'kmAwal': 1, 'kmAkhir': 2}, satuanJenis: const {'Pangkas': 'Gwg'}, realisasi: [
      {
        'penyulang': 'A',
        'tier': 'Tier 1',
        'section': 'A - B',
        'totalTiang': 7,
        'statusPanjang': 'SELESAI',
        'panjangKm': 3.5,
        'kmTiang': 3.5,
        'segmenRinci': [
          {'segmen': 'C - D', 'tiang': 4, 'km': 1.234},
          {'segmen': 'E - F', 'tiang': 3, 'km': 0.5},
        ],
        'temuan': [
          {'jenisTemuan': 'Pangkas', 'segmen': 'C - D', 'nomorTiang': 'T1'},
          {'jenisTemuan': 'Pangkas', 'segmen': 'C - D', 'nomorTiang': 'T2'},
          {'jenisTemuan': 'Tiang Miring', 'segmen': 'E - F', 'nomorTiang': 'T5'},
        ],
      },
    ]);
    expect(teks, contains('*Realisasi Inspeksi Jaringan · Tier 1*'));
    expect(teks, contains('—- Inspeksi *Tier 1* —-'));
    expect(
        teks,
        contains('1. Penyulang : *A*\nA. Section : A - B\n> Segmen : C - D\nTemuan :\n- Pangkas : 2 Gwg\n'
            'Jumlah Tiang yang di Inspeksi Segmen C - D : *4 Tiang* / *1,23 kms*\n\n'
            '> Segmen : E - F\nTemuan :\n- Tiang Miring : 1 Titik\n'
            'Jumlah Tiang yang di Inspeksi Segmen E - F : *3 Tiang* / *0,5 kms*\n\n'
            'Jumlah Tiang yang di Inspeksi Penyulang A : *7 Tiang* / *3,5 kms*'));
  });

  test('8 Des 2026: WA kms penyulang = kmTiang (total jarak antar tiang hari itu); tanpa kmTiang = jumlah kms segmen; tanpa tiang = panjang jalan', () {
    final r = {
      'penyulang': 'A', 'tier': 'Tier 1', 'section': 'S1', 'totalTiang': 4, 'statusPanjang': 'SELESAI', 'panjangKm': 9.9,
      'segmenRinci': [{'segmen': 'X', 'tiang': 2, 'km': 1.0}, {'segmen': 'Y', 'tiang': 2, 'km': 2.0}],
      'kmTiang': 3.4, 'temuan': <Map<String, dynamic>>[],
    };
    var teks = waTeksInsJar(tanggalTampil: 'Senin', header: const {}, realisasi: [r]);
    expect(teks, contains('Jumlah Tiang yang di Inspeksi Penyulang A : *4 Tiang* / *3,4 kms*'));
    teks = waTeksInsJar(tanggalTampil: 'Senin', header: const {}, realisasi: [{...r}..remove('kmTiang')]);
    expect(teks, contains('*4 Tiang* / *3 kms*'), reason: 'tanpa kmTiang = jumlah kms segmen (1 + 2)');
    teks = waTeksInsJar(tanggalTampil: 'Senin', header: const {}, realisasi: [{...r, 'segmenRinci': <Map<String, dynamic>>[]}..remove('kmTiang')]);
    expect(teks, contains('*4 Tiang* / *9,9 kms*'), reason: 'tanpa tiang = panjang jalan server');
  });

  test('6 Des 2026: WA kms penyulang = jumlah kms segmen selama panjang jalan belum dihitung (MENUNGGU); dua section dihuruf A. dan B.', () {
    final teks = waTeksInsJar(tanggalTampil: 'Senin', header: const {}, realisasi: [
      {
        'penyulang': 'A', 'tier': 'Tier 1', 'section': 'S1', 'totalTiang': 2, 'statusPanjang': 'MENUNGGU', 'panjangKm': '',
        'segmenRinci': [{'segmen': 'X', 'tiang': 2, 'km': 1.0}], 'temuan': [],
      },
      {
        'penyulang': 'A', 'tier': 'Tier 1', 'section': 'S2', 'totalTiang': 3, 'statusPanjang': 'MENUNGGU', 'panjangKm': '',
        'segmenRinci': [{'segmen': 'Y', 'tiang': 3, 'km': 2.25}], 'temuan': [{'jenisTemuan': 'Lain', 'segmen': 'Z'}],
      },
    ]);
    expect(teks, contains('A. Section : S1'));
    expect(teks, contains('B. Section : S2'));
    expect(teks, contains('Jumlah Tiang yang di Inspeksi Penyulang A : *5 Tiang* / *3,25 kms*'));
    // temuan di segmen yang tidak punya rincian tiang tetap tampil, tanpa baris jumlah tiang
    expect(teks, contains('> Segmen : Z\nTemuan :\n- Lain : 1 Titik\n'));
    expect(teks, isNot(contains('Segmen Z :')));
  });

  test('6 Des 2026: foto sudah diterima server tapi belum diarsip ke Drive (daftar fotoServer, tanpa link) tidak dihitung kurang -> WA siap', () {
    final d = docAwal();
    for (final r in (d['realisasi'] as List)) {
      for (final t in ((r as Map)['temuan'] as List)) {
        (t as Map)['sumber'] = 'INSPEKSI';
        t['tierInspeksi'] = 'Tier 1';
        t['foto'] = <String, dynamic>{};
      }
    }
    expect(InsJarLokal.temuanFotoKurang(d), 1);
    for (final r in (d['realisasi'] as List)) {
      for (final t in ((r as Map)['temuan'] as List)) {
        (t as Map)['fotoServer'] = ['TEMUAN'];
      }
    }
    expect(InsJarLokal.temuanFotoKurang(d), 0, reason: 'M4: foto temuan di server sudah cukup');
    for (final r in (d['realisasi'] as List)) {
      for (final t in ((r as Map)['temuan'] as List)) {
        (t as Map)['fotoServer'] = ['TEMUAN', 'TIANG'];
      }
    }
    expect(InsJarLokal.temuanFotoKurang(d), 0, reason: 'kedua foto sudah di server');
  });

  test('6 Des 2026: kiriman tiang membawa segmen + segmenId (kolom segmen ins_tiang dan db_temuan_inspeksi)', () {
    final data = dasarSimpanTiang(
        idLokal: 'l1', tiangId: 't1', nomorTiang: 'TB-12', penyulang: 'A', tier: 'Tier 1', hasil: 'BAIK', section: 'A - B', sectionId: 's1', segmen: 'C - D', segmenId: 'g1');
    expect(data['segmen'], 'C - D');
    expect(data['segmenId'], 'g1');
    expect(data['nomorTiang'], 'TB-12');
    final tanpa = dasarSimpanTiang(idLokal: 'l1', tiangId: 't1', nomorTiang: '', penyulang: 'A', tier: 'Tier 1', hasil: 'BAIK');
    expect(tanpa.containsKey('segmen'), isFalse);
  });
}
