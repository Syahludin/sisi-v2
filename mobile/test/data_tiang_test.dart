import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/inspeksi_tiang/data_tiang_model.dart';
import 'package:sisi_row/features/tiang/tiang_model.dart';

Tiang _t(Map<String, dynamic> d) => Tiang({'tiangId': 't1', 'nama': 't1', 'sirkuit': <Map<String, dynamic>>[], ...d});

void main() {
  const saya = 'u1';

  test('keadaan: belum ada, draf di HP, tertahan, menunggu verifikasi, terverifikasi, usulan menunggu', () {
    expect(keadaanDataTiang(_t({}), saya), KeadaanDataTiang.belumAda);
    expect(keadaanDataTiang(_t({'draf': 'belumTerkirim', 'drafJenis': 'TIANG_AWAL', 'statusVerifikasi': 'DATA_AWAL'}), saya), KeadaanDataTiang.drafDiHp);
    expect(keadaanDataTiang(_t({'draf': 'perluDiperbaiki', 'drafJenis': 'TIANG_AWAL', 'statusServer': 'TERVERIFIKASI'}), saya), KeadaanDataTiang.tertahan);
    expect(keadaanDataTiang(_t({'draf': 'perluDiperbaiki', 'drafJenis': 'TIANG_AWAL', 'statusServer': 'DATA_AWAL', 'dataAwalOlehServer': 'u2'}), saya), KeadaanDataTiang.tertahan);
    // draf ditolak tetapi server belum berubah = isi ulang dari awal
    expect(keadaanDataTiang(_t({'draf': 'perluDiperbaiki', 'drafJenis': 'TIANG_AWAL', 'statusServer': 'BELUM'}), saya), KeadaanDataTiang.belumAda);
    expect(keadaanDataTiang(_t({'statusVerifikasi': 'DATA_AWAL', 'dataAwalOleh': 'u2'}), saya), KeadaanDataTiang.menungguVerifikasi);
    expect(keadaanDataTiang(_t({'statusVerifikasi': 'TERVERIFIKASI'}), saya), KeadaanDataTiang.terverifikasi);
    expect(keadaanDataTiang(_t({'statusVerifikasi': 'TERVERIFIKASI', 'usulan': {'oleh': 'u2'}}), saya), KeadaanDataTiang.usulanMenunggu);
    expect(keadaanDataTiang(_t({'statusVerifikasi': 'TERVERIFIKASI', 'draf': 'belumTerkirim', 'drafJenis': 'TIANG_USULAN'}), saya), KeadaanDataTiang.usulanMenunggu);
  });

  test('Papan Periksa terkunci hanya saat belum ada data; tertahan tetap boleh', () {
    expect(papanTerbuka(KeadaanDataTiang.belumAda), isFalse);
    for (final k in KeadaanDataTiang.values.where((k) => k != KeadaanDataTiang.belumAda)) {
      expect(papanTerbuka(k), isTrue, reason: '$k');
    }
  });

  test('Tier 2 (6 Des 2026): boleh langsung diisi walau data awal belum ada; tidak ada tombol Data Tiang', () {
    expect(tier2Boleh(_t({})), isTrue, reason: 'tanpa data awal pun boleh');
    expect(tier2Boleh(_t({'statusVerifikasi': 'DATA_AWAL'})), isTrue);
    expect(tier2Boleh(_t({'statusVerifikasi': 'TERVERIFIKASI'})), isTrue);
    expect(tier2Boleh(_t({'draf': 'belumTerkirim', 'drafJenis': 'TIANG_AWAL'})), isTrue);
    final b = tombolDataTiang(_t({'statusVerifikasi': 'TERVERIFIKASI'}), saya, tier2: true);
    expect([b.isi, b.ubahAwal, b.usulan, b.pilihData], [false, false, false, false]);
  });

  test('tombol Tier 1: isi / ubah data awal sendiri / usulan / pilih data', () {
    var b = tombolDataTiang(_t({}), saya, tier2: false);
    expect([b.isi, b.usulan], [true, false]);
    b = tombolDataTiang(_t({'statusVerifikasi': 'DATA_AWAL', 'dataAwalOleh': saya}), saya, tier2: false);
    expect([b.isi, b.ubahAwal], [false, true]);
    b = tombolDataTiang(_t({'statusVerifikasi': 'DATA_AWAL', 'dataAwalOleh': 'u2'}), saya, tier2: false);
    expect(b.ubahAwal, isFalse, reason: 'data awal rekan tidak boleh diubah');
    b = tombolDataTiang(_t({'statusVerifikasi': 'TERVERIFIKASI'}), saya, tier2: false);
    expect([b.usulan, b.isi, b.pilihData], [true, false, false]);
    b = tombolDataTiang(_t({'draf': 'perluDiperbaiki', 'drafJenis': 'TIANG_AWAL', 'statusServer': 'TERVERIFIKASI'}), saya, tier2: false);
    expect([b.pilihData, b.usulan], [true, false]);
  });

  test('ringkas data tiang', () {
    expect(ringkasDataTiang(_t({'jenisTiang': 'BETON', 'ukuranTiang': '12 Meter 200 daN'})), 'Beton · 12 Meter 200 daN');
    expect(ringkasDataTiang(_t({'jenisTiangAset': 'BESI'})), 'Besi');
    expect(ringkasDataTiang(_t({})), '');
  });
}
