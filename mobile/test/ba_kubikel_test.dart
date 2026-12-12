import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/gardu/ba_kubikel.dart';
import 'package:sisi_row/features/gardu/ba_pemeriksaan_screen.dart';
import 'package:sisi_row/features/gardu/ba_penggantian_screen.dart';
import 'package:sisi_row/features/gardu/ba_pengoperasian_screen.dart';
import 'package:sisi_row/features/gardu/detail_ba_screen.dart';
import 'package:sisi_row/features/gardu/gardu_model.dart';

/// 19 Nov 2026: BA gardu Beton (kubikel menggantikan PHB-TR). Aturan sama server (wajibFotoBa_, kubikelSesudahWajib_) dan web (baForm.js).
void main() {
  test('Pengoperasian: konstruksi Beton = 4 foto kubikel menggantikan nameplate / box PHB-TR', () {
    expect([for (final s in slotFotoPengoperasianBa('Portal')) s.$1], ['NAMEPLATE', 'FULL_GARDU', 'NAMEPLATE_PHB', 'BOX_PHB']);
    expect([
      for (final s in slotFotoPengoperasianBa('Beton')) s.$1
    ], [
      'NAMEPLATE',
      'FULL_GARDU',
      'NAMEPLATE_KUBIKEL_INCOMING',
      'NAMEPLATE_KUBIKEL_OUTGOING',
      'FOTO_KUBIKEL_INCOMING',
      'FOTO_KUBIKEL_OUTGOING',
    ]);
    const portal = {'NAMEPLATE', 'FULL_GARDU', 'NAMEPLATE_PHB', 'BOX_PHB'};
    expect(cekKelengkapanBa(prefix: 'TB', sectionId: 's', petugas1Id: 'p', slotTerisi: portal), isNull);
    expect(cekKelengkapanBa(prefix: 'TB', sectionId: 's', petugas1Id: 'p', slotTerisi: portal, konstruksi: 'Beton'),
        'Foto belum lengkap: Nameplate Kubikel Incoming, Nameplate Kubikel Outgoing, Foto Kubikel Incoming, Foto Kubikel Outgoing.');
  });

  test('Penggantian: pemetaan konstruksi -> kubikel sesudah / PHB-TR sesudah wajib', () {
    expect(kubikelBaruBa('Beton', '', false), isFalse, reason: 'Beton -> Beton tanpa ganti');
    expect(kubikelBaruBa('Beton', '', true), isTrue);
    expect(kubikelBaruBa('Portal', 'Beton', false), isTrue, reason: 'berubah ke Beton');
    expect(phbBaruBa('Beton', 'Cantol'), isTrue);
    expect(phbBaruBa('Portal', 'Cantol'), isFalse);
    expect(phbGantiBa('Portal', '', true), isTrue);
    expect(phbGantiBa('Beton', '', true), isFalse, reason: 'sesudah Beton tidak memakai PHB-TR');

    List<String> slot(String k, String ks, {bool phb = false, bool kub = false}) =>
        [for (final s in slotFotoPenggantianBa(konstruksi: k, konstruksiSesudah: ks, phbDiganti: phb, kubikelDiganti: kub).slot) s.$1];
    Set<String> wajib(String k, String ks, {bool phb = false, bool kub = false}) =>
        slotFotoPenggantianBa(konstruksi: k, konstruksiSesudah: ks, phbDiganti: phb, kubikelDiganti: kub).wajib;

    expect(slot('Portal', ''), ['NAMEPLATE', 'NAMEPLATE_SESUDAH', 'FULL_GARDU', 'FULL_GARDU_SESUDAH']);
    expect(slot('Portal', '', phb: true).length, 6);
    expect(slot('Beton', '').length, 4);
    expect(wajib('Beton', ''), {'NAMEPLATE', 'NAMEPLATE_SESUDAH'});
    final kubSes = {for (final s in slotKubikelSesudahBa) s.$1};
    expect(wajib('Beton', '', kub: true), {'NAMEPLATE', 'NAMEPLATE_SESUDAH', ...kubSes});
    expect(wajib('Portal', 'Beton'), {'NAMEPLATE', 'NAMEPLATE_SESUDAH', ...kubSes});
    expect(wajib('Beton', 'Portal'), {'NAMEPLATE', 'NAMEPLATE_SESUDAH', 'NAMEPLATE_PHB_SESUDAH', 'BOX_PHB_SESUDAH'});

    // cekKelengkapanPenggantianBa mengikuti slot wajib dari konstruksi
    expect(cekKelengkapanPenggantianBa(garduId: 'g', petugas1Id: 'p', slotTerisi: {'NAMEPLATE', 'NAMEPLATE_SESUDAH'}), isNull);
    expect(
        cekKelengkapanPenggantianBa(
            garduId: 'g', petugas1Id: 'p', slotTerisi: {'NAMEPLATE', 'NAMEPLATE_SESUDAH'}, slotWajib: wajib('Portal', 'Beton')),
        'Foto belum lengkap: Nameplate Kubikel Incoming Sesudah, Nameplate Kubikel Outgoing Sesudah, Foto Kubikel Incoming Sesudah, Foto Kubikel Outgoing Sesudah.');
  });

  test('Pemeriksaan Kubikel: dua nameplate wajib, lampiran opsional; Pemeriksaan Trafo tidak berubah', () {
    expect(cekKelengkapanPemeriksaanBa(garduId: 'g', petugas1Id: 'p', slotTerisi: {'NAMEPLATE'}), isNull);
    expect(cekKelengkapanPemeriksaanBa(garduId: 'g', petugas1Id: 'p', kubikel: true, slotTerisi: {'NAMEPLATE_KUBIKEL_INCOMING'}),
        'Foto belum lengkap: Nameplate Trafo, Nameplate Kubikel Outgoing.');
    expect(
        cekKelengkapanPemeriksaanBa(
            garduId: 'g', petugas1Id: 'p', kubikel: true, slotTerisi: {'NAMEPLATE', 'NAMEPLATE_KUBIKEL_INCOMING', 'NAMEPLATE_KUBIKEL_OUTGOING'}),
        isNull);
    expect(slotFotoPemeriksaanKubikelBa.length, 9);
  });

  test('21 Nov 2026: Relokasi + Pembongkaran: nameplate trafo wajib, foto wajib per jenis', () {
    expect(cekKelengkapanPemeriksaanBa(garduId: 'g', petugas1Id: 'p', jenis: 'Relokasi Trafo', slotTerisi: {'NAMEPLATE'}),
        'Foto belum lengkap: Konstruksi Lokasi Baru.');
    expect(
        cekKelengkapanPemeriksaanBa(garduId: 'g', petugas1Id: 'p', jenis: 'Relokasi Trafo', slotTerisi: {'NAMEPLATE', 'FULL_GARDU_SESUDAH'}), isNull);
    expect(cekKelengkapanPemeriksaanBa(garduId: 'g', petugas1Id: 'p', jenis: 'Pembongkaran Trafo', slotTerisi: {'FULL_GARDU'}),
        'Foto belum lengkap: Nameplate Trafo.');
    expect(cekKelengkapanPemeriksaanBa(garduId: 'g', petugas1Id: 'p', jenis: 'Pembongkaran Sementara Trafo', slotTerisi: {'NAMEPLATE', 'FULL_GARDU'}),
        isNull);
    expect([for (final s in fotoKartuBa(slotFotoRelokasiBa, 'TRAFO_SESUDAH')) s.$1], ['FULL_GARDU_SESUDAH']);
    expect(fotoKartuBa(slotFotoBongkarBa, ''), isEmpty, reason: 'semua foto pembongkaran ada di kartu datanya');
    expect(jenisBaBongkar['Pembongkaran Trafo'], 'BATAL');
  });

  test('KubikelCtrl: isi dari master / detail, payload tanpa kosong, cek wajib + tahun', () {
    final k = KubikelCtrl();
    addTearDown(k.dispose);
    expect(k.payload(''), isEmpty);
    expect(k.cek('', wajib: false, tahunIni: 2026), isNull);
    expect(k.cek('', wajib: true, tahunIni: 2026), 'Merk Kubikel Incoming: Wajib diisi');

    k.dariMaster({'merkKubikelIncoming': 'ABB', 'seriKubikelIncoming': 'KI-1', 'tahunKubikelIncoming': '2020'});
    expect(k.payload(''), {'merkKubikelIncoming': 'ABB', 'seriKubikelIncoming': 'KI-1', 'tahunKubikelIncoming': 2020});
    expect(k.payload('Sesudah'), {'merkKubikelIncomingSesudah': 'ABB', 'seriKubikelIncomingSesudah': 'KI-1', 'tahunKubikelIncomingSesudah': 2020},
        reason: 'sesudah = salinan master sampai dicentang diganti');
    expect(k.cek('', wajib: true, tahunIni: 2026), 'Merk Kubikel Outgoing: Wajib diisi');
    k.c['tahunKubikelIncoming']!.text = '1900';
    expect(k.cek('', wajib: false, tahunIni: 2026), startsWith('Tahun Kubikel Incoming: '));

    k.dariDetail({'merkKubikelOutgoingSesudah': 'Siemens', 'tahunKubikelOutgoingSesudah': 2026, 'merkKubikelIncoming': 'X'});
    expect(k.c['merkKubikelOutgoingSesudah']!.text, 'Siemens');
    expect(k.c['tahunKubikelOutgoingSesudah']!.text, '2026');
    expect(k.c['merkKubikelIncoming']!.text, 'X');
    expect(k.c['seriKubikelIncoming']!.text, '', reason: 'detail menimpa semua kolom');
  });

  test('Gardu.dariJson membaca kubikel master (incoming / outgoing -> kunci datar), master lama = kosong', () {
    final g = Gardu.dariJson({
      'id': 'g1',
      'no': 'TB0001',
      'status': 'AKTIF',
      'konstruksi': 'Beton',
      'kubikel': {
        'incoming': {'merk': 'ABB', 'seri': 'KI-1', 'tahun': 2020},
        'outgoing': {'merk': 'Schneider', 'seri': '', 'tahun': null},
      },
    });
    expect(
        g.kubikel, {'merkKubikelIncoming': 'ABB', 'seriKubikelIncoming': 'KI-1', 'tahunKubikelIncoming': '2020', 'merkKubikelOutgoing': 'Schneider'});
    expect(Gardu.dariJson({'id': 'g2', 'no': 'TB0002', 'status': 'AKTIF'}).kubikel, isEmpty);
    expect(g.denganUkurTerbaru(tglUkur: '2026-11-19').kubikel, g.kubikel, reason: 'salinan tidak menghilangkan kubikel');
  });

  test('ringkasKubikelBa + label isian', () {
    expect(ringkasKubikelBa({'merkKubikelIncoming': 'ABB', 'tahunKubikelIncoming': 2020}, 'Incoming'), 'ABB / - / 2020');
    expect(ringkasKubikelBa(null, 'Outgoing'), '-');
    expect(labelKubikelBa('seriKubikelOutgoing', sesudah: true), 'Nomor Seri Kubikel Outgoing Sesudah');
    expect(konstruksiSesudahBa('Beton', ''), 'Beton');
    expect(konstruksiSesudahBa('Beton', 'Portal'), 'Portal');
  });

  test('konstruksi sesudah menurut kapasitas: > 250 kVA Beton, <= 250 kVA Portal / Cantol', () {
    expect(konstruksiSesudahMenurutKva('Portal', '', 315), 'Beton');
    expect(konstruksiSesudahMenurutKva('Beton', '', 1250), '', reason: 'tetap Beton = sama dengan sebelum');
    expect(konstruksiSesudahMenurutKva('Portal', '', 250), '', reason: '250 kVA masih Portal / Cantol');
    expect(konstruksiSesudahMenurutKva('Cantol', 'Portal', 160), 'Portal');
    expect(konstruksiSesudahMenurutKva('Cantol', 'Cantol', 160), '');
    expect(konstruksiSesudahMenurutKva('Portal', '', null), '');
    expect(konstruksiSesudahMenurutKva('Beton', '', 100), 'Portal', reason: 'sementara; layar mewajibkan pilihan');
    expect(perluPilihKonstruksiBa('Beton', '', 100), isTrue);
    expect(perluPilihKonstruksiBa('Beton', 'Cantol', 100), isFalse);
    expect(perluPilihKonstruksiBa('Beton', '', 400), isFalse);
    expect(perluPilihKonstruksiBa('Portal', '', 100), isTrue, reason: 'semua konstruksi sebelum: wajib dipilih, tanpa bawaan');
    expect(perluPilihKonstruksiBa('Portal', 'Portal', 100), isFalse);
    expect(perluPilihKonstruksiBa('Portal', '', null), isFalse, reason: 'kapasitas belum diisi: dicek di kolom kapasitas');
    expect(perluPilihKonstruksiBa('Beton', '', null), isFalse);
  });

  test('slot foto kubikel dipisah per arah (tampil di kartu arahnya)', () {
    final s = slotFotoPengoperasianBa('Beton');
    expect([for (final x in slotKubikelArah(s, 'INCOMING', sesudah: false)) x.$1], ['NAMEPLATE_KUBIKEL_INCOMING', 'FOTO_KUBIKEL_INCOMING']);
    expect([for (final x in slotKubikelArah(s, 'OUTGOING', sesudah: false)) x.$1], ['NAMEPLATE_KUBIKEL_OUTGOING', 'FOTO_KUBIKEL_OUTGOING']);
    expect(slotKubikelArah(s, 'INCOMING', sesudah: true), isEmpty);
    expect(adalahSlotKubikel('NAMEPLATE_PHB'), isFalse);
    expect([for (final x in fotoKartuBa(s, 'TRAFO')) x.$1], ['NAMEPLATE', 'FULL_GARDU']);
    expect(fotoKartuBa(s, ''), isEmpty, reason: 'Pengoperasian: semua foto ada di kartu datanya');
    expect([for (final x in fotoKartuBa(slotFotoPengoperasianBa('Portal'), 'PHB')) x.$1], ['NAMEPLATE_PHB', 'BOX_PHB']);
    final p = slotFotoPenggantianBa(konstruksi: 'Portal', konstruksiSesudah: '', phbDiganti: true, kubikelDiganti: false).slot;
    expect([for (final x in fotoKartuBa(p, 'PHB_SESUDAH')) x.$1], ['NAMEPLATE_PHB_SESUDAH', 'BOX_PHB_SESUDAH']);
    expect([for (final x in fotoKartuBa(p, 'TRAFO_SESUDAH')) x.$1], ['NAMEPLATE_SESUDAH', 'FULL_GARDU_SESUDAH']);
    expect(kartuFotoBa('LAMPIRAN_1'), '');
    final g = slotFotoPenggantianBa(konstruksi: 'Portal', konstruksiSesudah: 'Beton', phbDiganti: false, kubikelDiganti: false).slot;
    expect([for (final x in slotKubikelArah(g, 'OUTGOING', sesudah: true)) x.$1],
        ['NAMEPLATE_KUBIKEL_OUTGOING_SESUDAH', 'FOTO_KUBIKEL_OUTGOING_SESUDAH']);
  });

  test('detail BA: hanya slot berfoto, label sesuai form jenisnya (Relokasi / Pembongkaran dikenali, kubikel tidak muncul di gardu non-Beton)', () {
    List<String> nama(String j, Set<String> ada, [String k = 'Portal']) => [for (final s in slotFotoDetailBa(j, ada, k)) s.$1];
    expect(nama('Pengoperasian Trafo', {'NAMEPLATE', 'FULL_GARDU', 'BOX_PHB'}), ['NAMEPLATE', 'FULL_GARDU', 'BOX_PHB']);
    expect(nama('Pengoperasian Trafo', {}), ['NAMEPLATE', 'FULL_GARDU', 'NAMEPLATE_PHB', 'BOX_PHB'], reason: 'antrean belum terkirim, gardu Portal');
    expect(nama('Pengoperasian Trafo', {}, 'Beton').any((s) => s.contains('KUBIKEL')), isTrue);
    expect(nama('Pengoperasian Trafo', {}).any((s) => s.contains('KUBIKEL')), isFalse);
    expect(nama('Relokasi Trafo', {'NAMEPLATE', 'FULL_GARDU_SESUDAH'}), ['NAMEPLATE', 'FULL_GARDU_SESUDAH']);
    expect(slotFotoDetailBa('Relokasi Trafo', {'FULL_GARDU_SESUDAH'}, 'Portal').single.$2, 'Konstruksi Lokasi Baru');
    expect(slotFotoDetailBa('Pembongkaran Trafo', {'FULL_GARDU_SESUDAH'}, 'Portal').single.$2, 'Lokasi Sesudah Dibongkar');
  });
}
