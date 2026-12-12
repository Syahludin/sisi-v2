/// Ringkasan "Data terisi hari ini" (6 Des 2026, permintaan Ketua): kartu ringkasan di Daftar Tiang; ketuk = layar BACA SAJA berisi tiang yang sudah
/// diisi hari ini. Ketuk satu tiang = lembar baca isian tersimpan (Tier 1: status tiap item + temuan beserta kode; Tier 2: titik suhu).
/// Tidak ada tombol ubah / simpan di sini; mengubah tetap lewat Daftar -> Papan Periksa.
library;

import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../insjar/insjar_header.dart';
import 'daftar_model.dart';
import 'daftar_widgets.dart' show labelHasil, warnaStatusTiang;
import 'papan_api.dart';
import 'papan_model.dart';

/// Kartu ringkas di awal Daftar: "x/n tiang diinspeksi hari ini · y temuan · z belum terverifikasi".
class KartuRingkasanDaftar extends StatelessWidget {
  const KartuRingkasanDaftar({super.key, required this.daftar, required this.onTap});
  final DaftarInspeksi daftar;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    Widget angka(String nilai, String label, Color warna) => Expanded(
          child: Column(children: [
            Text(nilai, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: warna)),
            Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
          ]),
        );
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
      child: InkWell(
        key: const ValueKey('kartu-ringkasan'),
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
          decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.garisGading)),
          child: Row(children: [
            angka('${daftar.diinspeksi}/${daftar.total}', 'tiang diinspeksi hari ini', AppColors.brand700),
            angka('${daftar.denganTemuan}', 'ada temuan', daftar.denganTemuan > 0 ? AppColors.red700 : AppColors.neutral500),
            angka('${daftar.perluVerifikasi}', 'belum terverifikasi', daftar.perluVerifikasi > 0 ? const Color(0xFFEA7A0B) : AppColors.neutral500),
            const Icon(Icons.chevron_right_rounded, color: AppColors.neutral500),
          ]),
        ),
      ),
    );
  }
}

/// Layar baca saja: tiang yang sudah diisi hari ini, per kelompok.
class DataTerisiScreen extends StatelessWidget {
  const DataTerisiScreen({super.key, required this.daftar, required this.api, this.master});
  final DaftarInspeksi daftar;
  final PapanApi api;
  final MasterPapan? master;

  static bool terisi(TiangDaftar b) => b.hasil != HasilHariIni.belum;

  @override
  Widget build(BuildContext context) {
    final kelompok = [
      for (final k in daftar.kelompok)
        (k, [for (final b in k.tiang) if (terisi(b)) b])
    ].where((e) => e.$2.isNotEmpty).toList();
    return Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Inspeksi Tiang · hanya lihat',
            judul: 'Data terisi hari ini',
            sub: '${daftar.diinspeksi}/${daftar.total} tiang · ${daftar.denganTemuan} ada temuan',
            ikon: Icons.fact_check_outlined,
            aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context))],
          ),
          isi: kelompok.isEmpty
              ? const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('Belum ada tiang yang diisi hari ini.', style: TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700))))
              : ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(12)),
                    child: const Text('Halaman ini hanya untuk melihat data yang sudah diisi. Untuk mengubah, buka tiangnya dari Daftar.', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.neutral700)),
                  ),
                  for (final (k, baris) in kelompok) ...[
                    Padding(padding: const EdgeInsets.only(top: 6, bottom: 4), child: Text('${k.nama.isEmpty ? 'Tanpa penyulang' : k.nama} · ${baris.length} tiang', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.brand950))),
                    for (final b in baris) _BarisTerisi(b, onTap: () => _bukaDetail(context, b)),
                  ],
                ]),
        ),
      ),
    );
  }

  void _bukaDetail(BuildContext context, TiangDaftar b) => Navigator.of(context).push<void>(MaterialPageRoute(
        builder: (_) => _DetailTerisi(tiangId: b.tiang.id, judul: '${b.nomor}${b.penyulang.isEmpty ? '' : ' · ${b.penyulang}'}', hasil: labelHasil(b.hasil), penyulang: b.penyulang, api: api, master: master),
      ));
}

class _BarisTerisi extends StatelessWidget {
  const _BarisTerisi(this.b, {required this.onTap});
  final TiangDaftar b;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final w = warnaStatusTiang(b.warna);
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Material(
        color: Colors.white,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: AppColors.garisGading)),
        child: ListTile(
        key: ValueKey('terisi-${b.tiang.id}'),
        dense: true,
        onTap: onTap,
        leading: Container(width: 14, height: 14, decoration: BoxDecoration(color: w, shape: BoxShape.circle)),
        title: Text(b.nomor, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
        subtitle: Text(labelHasil(b.hasil), style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: b.hasil == HasilHariIni.temuan ? AppColors.red700 : AppColors.neutral500)),
        trailing: const Icon(Icons.visibility_outlined, size: 18, color: AppColors.neutral500),
      ),
    ));
  }
}

/// Lembar baca satu tiang: isian Tier 1 dan / atau Tier 2 yang tersimpan di server (butuh sinyal; tanpa sinyal = pesan).
class _DetailTerisi extends StatelessWidget {
  const _DetailTerisi({required this.tiangId, required this.judul, required this.hasil, required this.penyulang, required this.api, this.master, this.tier = ''});
  final String tiangId, judul, hasil, penyulang;

  /// '1' / '2' = hanya Tier itu; kosong = keduanya.
  final String tier;
  final PapanApi api;
  final MasterPapan? master;

  Future<(IsianTersimpan?, IsianTersimpan?, MasterPapan?)> _muat() async {
    final t1 = tier == '2' ? null : await api.isianTersimpan(tiangId, penyulang, tier: 'Tier 1');
    final t2 = tier == '1' ? null : await api.isianTersimpan(tiangId, penyulang, tier: 'Tier 2');
    MasterPapan? m = master;
    if (m == null && t1 != null) {
      try {
        m = await api.master();
      } catch (_) {
        m = null;
      }
    }
    return (t1, t2, m);
  }


  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.gading,
        body: SafeArea(
          top: false,
          child: HalamanHeaderTetap(
            menempel: true,
            lebarMaks: 680,
            // 6 Des 2026 (Ketua): layar penuh dengan tombol kembali + header identitas tiang (bukan lembar bawah tanpa tombol kembali)
            header: HeaderInsJar(
              kicker: 'Detail tiang · hanya lihat',
              judul: judul,
              sub: tier == '2' ? 'Tier 2 · ThermoVision' : tier == '1' ? 'Tier 1 · Visual' : 'Tier 1 dan Tier 2',
              ikon: Icons.vertical_align_top_rounded,
              aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context))],
            ),
            isi: FutureBuilder<(IsianTersimpan?, IsianTersimpan?, MasterPapan?)>(
            future: _muat(),
            builder: (c, s) {
              final adaTemuan = hasil.contains('temuan') && !hasil.contains('Tidak');
              final kepala = Container(
                margin: const EdgeInsets.fromLTRB(16, 0, 16, 10),
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
                decoration: BoxDecoration(color: AppColors.brand900, borderRadius: BorderRadius.circular(16)),
                child: Row(children: [
                  const Icon(Icons.vertical_align_top_rounded, color: Colors.white, size: 22),
                  const SizedBox(width: 10),
                  Expanded(child: Text(judul, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: Colors.white))),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(color: adaTemuan ? AppColors.red600 : AppColors.success600, borderRadius: BorderRadius.circular(20)),
                    child: Text(hasil, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: Colors.white)),
                  ),
                ]),
              );
              if (s.connectionState != ConnectionState.done) {
                return Column(mainAxisSize: MainAxisSize.min, children: [kepala, const Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())]);
              }
              final (t1, t2, mst) = s.data ?? (null, null, null);
              if (t1 == null && t2 == null) {
                return Column(mainAxisSize: MainAxisSize.min, children: [
                  kepala,
                  const Padding(padding: EdgeInsets.fromLTRB(16, 8, 16, 24), child: Text('Isian tiang ini belum bisa dimuat dari server (butuh sinyal), atau tersimpan oleh tim lain.', style: TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700))),
                ]);
              }
              return ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
                kepala,
                _identitas((t1 ?? t2)?.identitas ?? const {}, penyulang),
                if (t1 != null) ..._tier1(t1, mst ?? master),
                if (t2 != null) ..._tier2(t2),
              ]);
            },
          ),
        ),
        ),
      );

  /// Kartu identitas tiang: nomor, penyulang, section, segmen, sisi jalan (data verifikasi), Tier, jam.
  static Widget _identitas(Map<String, dynamic> i, String penyulangCadangan) {
    String v(String k) => '${i[k] ?? ''}'.trim();
    final sisi = switch (v('sisiJalan').toUpperCase()) { 'KIRI' => 'Kiri', 'KANAN' => 'Kanan', final x => x };
    final baris = [
      ('Nomor tiang', v('nomorTiang')),
      ('Penyulang', v('penyulang').isEmpty ? penyulangCadangan : v('penyulang')),
      ('Section', v('section')),
      ('Segmen', v('segmen')),
      ('Sisi jalan', sisi),
      ('Tier', v('tier')),
      ('Jam inspeksi', v('jam')),
    ].where((e) => e.$2.isNotEmpty).toList();
    if (baris.isEmpty) return const SizedBox.shrink();
    return Container(
      key: const ValueKey('identitas-tiang'),
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.garisGading)),
      child: Wrap(spacing: 18, runSpacing: 6, children: [
        for (final (k, x) in baris)
          Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text(k.toUpperCase(), style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w900, letterSpacing: .6, color: AppColors.neutral500)),
            Text(x, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: AppColors.brand900)),
          ]),
      ]),
    );
  }

  static Widget _pil(String teks, Color warna, Color latar) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
        decoration: BoxDecoration(color: latar, borderRadius: BorderRadius.circular(20)),
        child: Text(teks, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: warna)),
      );

  static Widget _pilStatus(String k) => switch (k) {
        'BAIK' => _pil('Baik', AppColors.success700, AppColors.success100),
        'ADA_TEMUAN' => _pil('Ada temuan', Colors.white, AppColors.red600),
        'TIDAK_DICEK' => _pil('Tidak dicek', AppColors.neutral700, AppColors.neutral100),
        _ => _pil(k, AppColors.neutral700, AppColors.neutral100),
      };

  /// Tier 1 dikelompokkan per kelompok item (kartu per kelompok); kelompok yang berisi temuan di atas, item bertemuan di atas tiap kelompok.
  List<Widget> _tier1(IsianTersimpan r, MasterPapan? master) {
    final item = {for (final i in master?.item ?? const <ItemPapan>[]) i.itemId: i};
    final per = <String, List<Map<String, dynamic>>>{};
    for (final x in r.item) {
      per.putIfAbsent(item['${x['itemId']}']?.kelompok.isNotEmpty == true ? item['${x['itemId']}']!.kelompok : 'Lainnya', () => []).add(x);
    }
    int nTemuan(List<Map<String, dynamic>> l) => l.fold<int>(0, (a, x) => a + (x['temuan'] as List? ?? const []).length);
    final kelompok = per.keys.toList()..sort((a, b) => nTemuan(per[b]!).compareTo(nTemuan(per[a]!)));
    final total = nTemuan(r.item);
    return [
      _JudulBaca('Tier 1 · Visual', ringkas: '${r.item.length} item · ${total == 0 ? 'tanpa temuan' : '$total temuan'}', merah: total > 0),
      for (final k in kelompok)
        Container(
          margin: const EdgeInsets.only(bottom: 10),
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: nTemuan(per[k]!) > 0 ? const Color(0xFFF3C1BD) : AppColors.garisGading)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Container(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
              color: nTemuan(per[k]!) > 0 ? AppColors.red100 : AppColors.neutral100,
              child: Row(children: [
                Expanded(child: Text(k, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.brand950))),
                if (nTemuan(per[k]!) > 0) _pil('${nTemuan(per[k]!)} temuan', Colors.white, AppColors.red600) else const Icon(Icons.check_circle_rounded, size: 16, color: AppColors.success600),
              ]),
            ),
            for (final x in (per[k]!..sort((a, b) => (b['temuan'] as List? ?? const []).length.compareTo((a['temuan'] as List? ?? const []).length))))
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 7, 12, 7),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(item['${x['itemId']}']?.label ?? 'Item ${x['itemId']}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700))),
                    _pilStatus('${x['status']}'),
                  ]),
                  for (final t in (x['temuan'] as List? ?? const []))
                    if (t is Map)
                      Container(
                        margin: const EdgeInsets.only(top: 6),
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(color: AppColors.red100.withValues(alpha: .6), borderRadius: BorderRadius.circular(8)),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(master?.jenisById('${t['jenisTemuanId']}')?.nama ?? 'Temuan', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w900, color: Color(0xFF8F1D18))),
                          if ('${t['kodeTemuan'] ?? ''}'.isNotEmpty) Text('${t['kodeTemuan']}', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
                          if ((t['jumlah'] as num? ?? 1) > 1) Text('Jumlah ${t['jumlah']}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.neutral700)),
                          if ('${t['keterangan'] ?? ''}'.isNotEmpty) Text('${t['keterangan']}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.neutral700)),
                          Row(children: [
                            Padding(
                              padding: const EdgeInsets.only(top: 4, right: 6),
                              child: _pil('Foto temuan ${((t['fotoServer'] as List? ?? const []).contains('TEMUAN')) ? '✓' : '–'}', AppColors.neutral700, Colors.white),
                            ),
                          ]),
                        ]),
                      ),
                ]),
              ),
          ]),
        ),
    ];
  }

  List<Widget> _tier2(IsianTersimpan r) => [
        _JudulBaca('Tier 2 · ThermoVision', ringkas: '${r.suhu.length} titik${r.bebanA != null ? ' · beban ${r.bebanA} A' : ''}'),
        if (r.tanpaSambungan) const Padding(padding: EdgeInsets.only(bottom: 8), child: Text('Tidak ada titik sambungan.', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700))),
        for (final x in r.suhu)
          Container(
            margin: const EdgeInsets.only(bottom: 6),
            padding: const EdgeInsets.fromLTRB(12, 9, 12, 9),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
            child: Row(children: [
              Expanded(
                child: Text('${x['komponen']} fasa ${x['fasa']}${'${x['gawangDari'] ?? ''}'.isEmpty ? '' : ' · ${x['gawangDari']} → ${x['gawangKe']}'}', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
              ),
              Text('${x['suhuC'] ?? '-'} °C  ', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w900)),
              switch ('${x['status']}') {
                'KRITIS' => _pil('Kritis', Colors.white, AppColors.red600),
                'WASPADA' => _pil('Waspada', AppColors.emasTeks, AppColors.accent100),
                _ => _pil('${x['status'] ?? ''}'.isEmpty ? 'Normal' : '${x['status']}', AppColors.success700, AppColors.success100),
              },
            ]),
          ),
      ];
}

class _JudulBaca extends StatelessWidget {
  const _JudulBaca(this.t, {this.ringkas = '', this.merah = false});
  final String t, ringkas;
  final bool merah;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 6, bottom: 8),
        child: Row(children: [
          Container(width: 4, height: 18, decoration: BoxDecoration(color: AppColors.brand700, borderRadius: BorderRadius.circular(2))),
          const SizedBox(width: 8),
          Expanded(child: Text(t, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950))),
          if (ringkas.isNotEmpty) Text(ringkas, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: merah ? AppColors.red700 : AppColors.neutral500)),
        ]),
      );
}

/// Layar baca saja dari Ringkasan hari ini (Laporan Utama): tiang yang sudah diisi hari ini per Tier + penyulang, dari jawaban server
/// `getInspeksiTiangHarian` (tidak butuh Daftar Tiang). Ketuk satu tiang = lembar baca isian tersimpan.
class DataHariIniScreen extends StatelessWidget {
  const DataHariIniScreen({super.key, required this.harian, required this.api, this.tier = ''});
  final RingkasanHarian harian;
  final PapanApi api;

  /// 'Tier 1' / 'Tier 2' = hanya baris Tier itu; kosong = semua.
  final String tier;

  static String _hasil(String h) => switch (h) {
        'BAIK' => 'Baik',
        'PERLU_PERBAIKAN' => 'Ada temuan',
        'TIDAK_DITEMUKAN' => 'Tidak ditemukan',
        _ => h.isEmpty ? '-' : h,
      };

  @override
  Widget build(BuildContext context) {
    final baris = [for (final x in harian.baris) if (tier.isEmpty || ('${x['tier']}' == '2' ? 'Tier 2' : 'Tier 1') == tier) x];
    final kelompok = <String, List<Map<String, dynamic>>>{};
    for (final x in baris) {
      final tier = '${x['tier']}' == '2' ? 'Tier 2 · ThermoVision' : 'Tier 1 · Visual';
      kelompok.putIfAbsent('$tier · ${'${x['penyulang']}'.isEmpty ? 'Tanpa penyulang' : x['penyulang']}', () => []).add(x);
    }
    final kunci = kelompok.keys.toList()..sort();
    return Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Ringkasan hari ini · hanya lihat',
            judul: 'Data terisi hari ini',
            sub: tier.isEmpty ? '${harian.tiangDiinspeksi} tiang · ${harian.temuanBaru} temuan baru' : '$tier · ${baris.length} tiang · ${baris.fold<int>(0, (a, x) => a + (x['jumlahTemuan'] is num ? (x['jumlahTemuan'] as num).toInt() : 0))} temuan',
            ikon: Icons.fact_check_outlined,
            aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context))],
          ),
          isi: baris.isEmpty
              ? const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('Belum ada tiang yang diisi hari ini.', style: TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700))))
              : ListView(key: const ValueKey('data-hari-ini'), padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
                  for (final k in kunci) ...[
                    Padding(padding: const EdgeInsets.only(top: 8, bottom: 4), child: Text('$k · ${kelompok[k]!.length} tiang', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.brand950))),
                    for (final x in kelompok[k]!)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: Material(
                          color: Colors.white,
                          clipBehavior: Clip.antiAlias,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: AppColors.garisGading)),
                          child: ListTile(
                          key: ValueKey('hari-${x['tiangRealisasiId']}'),
                          dense: true,
                          onTap: () => Navigator.of(context).push<void>(MaterialPageRoute(
                            builder: (_) => _DetailTerisi(
                              tiangId: '${x['tiangId']}',
                              judul: '${x['nomorTiang']}${'${x['penyulang']}'.isEmpty ? '' : ' · ${x['penyulang']}'}',
                              hasil: _hasil('${x['hasil']}'),
                              penyulang: '${x['penyulang']}',
                              tier: '${x['tier']}' == '2' ? '2' : '1',
                              api: api,
                            ),
                          )),
                          title: Text('${x['nomorTiang']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
                          subtitle: Text(
                            [_hasil('${x['hasil']}'), if (x['jumlahTemuan'] is num && (x['jumlahTemuan'] as num) > 0) '${x['jumlahTemuan']} temuan'].join(' · '),
                            style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: '${x['hasil']}' == 'PERLU_PERBAIKAN' ? AppColors.red700 : AppColors.neutral500),
                          ),
                          trailing: const Icon(Icons.visibility_outlined, size: 18, color: AppColors.neutral500),
                        ),
                      )),
                  ],
                ]),
        ),
      ),
    );
  }
}
