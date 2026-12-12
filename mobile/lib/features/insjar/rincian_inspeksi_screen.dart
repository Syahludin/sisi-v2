/// Rincian dari angka ringkasan kartu Tier (6 Des 2026, permintaan Ketua): layar BACA SAJA, tampilan berkartu.
///  - [RincianPenyulangScreen]: satu kartu per penyulang (jumlah tiang, jumlah temuan) berisi temuan penyulang itu yang dikelompokkan per jenis.
///  - [RincianTemuanScreen]: temuan dikelompokkan per JENIS temuan (bukan per penyulang) dengan tiang + penyulang + kode di tiap baris.
/// Data dari simpanan HP (`realisasi[].temuan[]`), jadi tetap tampil tanpa sinyal.
library;

import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import 'insjar_header.dart';

String _t(Object? v) => v == null ? '' : v.toString().trim();

/// Satu temuan dari simpanan HP (penyulang diisi dari realisasi induknya bila kosong).
class TemuanRincian {
  TemuanRincian(Map<String, dynamic> t, String penyulangInduk)
      : penyulang = _t(t['penyulang']).isEmpty ? penyulangInduk : _t(t['penyulang']),
        jenis = _t(t['jenisTemuan']).isEmpty ? 'Tanpa jenis' : _t(t['jenisTemuan']),
        tiang = _t(t['nomorTiang']).isEmpty ? '-' : _t(t['nomorTiang']),
        kode = _t(t['kodeTemuan']),
        keterangan = _t(t['deskripsi']),
        tierInspeksi = _t(t['tierInspeksi']);
  final String penyulang, jenis, tiang, kode, keterangan, tierInspeksi;
}

List<TemuanRincian> kumpulkanTemuan(List<Map<String, dynamic>> realisasi) => [
      for (final r in realisasi)
        for (final t in (r['temuan'] is List ? r['temuan'] as List : const []))
          if (t is Map) TemuanRincian(Map<String, dynamic>.from(t), _t(r['penyulang'])),
    ];

/// Kotak ringkas angka (ikon berwarna + nilai + label).
class _Angka extends StatelessWidget {
  const _Angka(this.ikon, this.nilai, this.label, this.warna);
  final IconData ikon;
  final String nilai, label;
  final Color warna;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.garisGading)),
          child: Column(children: [
            Icon(ikon, color: warna, size: 20),
            const SizedBox(height: 4),
            Text(nilai, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: warna, height: 1.1)),
            Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
          ]),
        ),
      );
}

class _Pil extends StatelessWidget {
  const _Pil(this.teks, this.warna, this.latar);
  final String teks;
  final Color warna, latar;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: latar, borderRadius: BorderRadius.circular(20)),
        child: Text(teks, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: warna)),
      );
}

/// Baris satu temuan: nomor tiang tebal, kode kecil, keterangan; [tampilPenyulang] menambah pil penyulang (layar per temuan).
class _BarisTemuan extends StatelessWidget {
  const _BarisTemuan(this.t, {this.tampilPenyulang = false});
  final TemuanRincian t;
  final bool tampilPenyulang;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 6),
        padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
        decoration: BoxDecoration(color: AppColors.red100.withValues(alpha: .55), borderRadius: BorderRadius.circular(10)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Icon(Icons.location_on_outlined, size: 16, color: AppColors.red700),
            const SizedBox(width: 4),
            Text(t.tiang, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5, color: AppColors.brand950)),
            if (tampilPenyulang && t.penyulang.isNotEmpty) ...[
              const SizedBox(width: 8),
              _Pil(t.penyulang, AppColors.brand700, AppColors.brand100),
            ],
          ]),
          if (t.kode.isNotEmpty)
            Padding(padding: const EdgeInsets.only(top: 2), child: Text(t.kode, style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.neutral500))),
          if (t.keterangan.isNotEmpty)
            Padding(padding: const EdgeInsets.only(top: 2), child: Text(t.keterangan, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.neutral700))),
        ]),
      );
}

Widget _kerangka(BuildContext context, {required String kicker, required String judul, required String sub, required IconData ikon, required Widget isi}) => Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: kicker,
            judul: judul,
            sub: sub,
            ikon: ikon,
            aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context))],
          ),
          isi: isi,
        ),
      ),
    );

/// Rincian per penyulang: kartu penyulang + temuan penyulang itu dikelompokkan per jenis.
class RincianPenyulangScreen extends StatelessWidget {
  const RincianPenyulangScreen({super.key, required this.tier, required this.realisasi, this.onLihatTiang});
  final String tier;
  final List<Map<String, dynamic>> realisasi;

  /// Tombol "Lihat tiang yang sudah diisi" (layar baca tiang dari server). null = tombol tidak tampil.
  final VoidCallback? onLihatTiang;

  @override
  Widget build(BuildContext context) {
    final semua = kumpulkanTemuan(realisasi);
    final totalTiang = realisasi.fold<int>(0, (a, r) => a + (num.tryParse(_t(r['totalTiang']))?.round() ?? 0));
    final urut = [...realisasi]..sort((a, b) => _t(a['penyulang']).compareTo(_t(b['penyulang'])));
    return _kerangka(
      context,
      kicker: 'Rincian per penyulang · hanya lihat',
      judul: tier.isEmpty ? 'Penyulang hari ini' : 'Penyulang · $tier',
      sub: '${realisasi.length} penyulang · $totalTiang tiang · ${semua.length} temuan',
      ikon: Icons.electrical_services_rounded,
      isi: ListView(key: const ValueKey('rincian-penyulang'), padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
        Row(children: [
          _Angka(Icons.electrical_services_rounded, '${realisasi.length}', 'Penyulang', AppColors.brand700),
          const SizedBox(width: 8),
          _Angka(Icons.vertical_align_top_rounded, '$totalTiang', 'Total tiang', AppColors.brand700),
          const SizedBox(width: 8),
          _Angka(Icons.report_gmailerrorred_rounded, '${semua.length}', 'Temuan', semua.isEmpty ? AppColors.success600 : AppColors.red700),
        ]),
        const SizedBox(height: 12),
        if (urut.isEmpty)
          const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('Belum ada penyulang yang diinspeksi.', style: TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w700)))),
        for (final r in urut) _KartuPenyulang(r, [for (final t in semua) if (t.penyulang == _t(r['penyulang'])) t]),
        if (onLihatTiang != null)
          OutlinedButton.icon(
            key: const ValueKey('lihat-tiang-terisi'),
            onPressed: onLihatTiang,
            icon: const Icon(Icons.visibility_outlined),
            label: const Text('Lihat tiang yang sudah diisi'),
            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46)),
          ),
      ]),
    );
  }
}

class _KartuPenyulang extends StatelessWidget {
  const _KartuPenyulang(this.r, this.temuan);
  final Map<String, dynamic> r;
  final List<TemuanRincian> temuan;

  @override
  Widget build(BuildContext context) {
    final nama = _t(r['penyulang']).isEmpty ? 'Tanpa penyulang' : _t(r['penyulang']);
    final tiang = num.tryParse(_t(r['totalTiang']))?.round() ?? 0;
    final section = _t(r['section']);
    final adaTemuan = temuan.isNotEmpty;
    final perJenis = <String, List<TemuanRincian>>{};
    for (final t in temuan) {
      perJenis.putIfAbsent(t.jenis, () => []).add(t);
    }
    final jenis = perJenis.keys.toList()..sort((a, b) => perJenis[b]!.length.compareTo(perJenis[a]!.length));
    final aksen = adaTemuan ? AppColors.red600 : AppColors.success600;
    return Container(
      key: ValueKey('kartu-pny-$nama'),
      margin: const EdgeInsets.only(bottom: 12),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppColors.garisGading)),
      child: IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Container(width: 5, color: aksen),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(children: [
                  CircleAvatar(
                    radius: 18,
                    backgroundColor: AppColors.brand100,
                    child: Text(nama.substring(0, nama.length < 3 ? nama.length : 3).toUpperCase(), style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w900, color: AppColors.brand700)),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(nama, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: AppColors.brand950)),
                      if (section.isNotEmpty) Text(section, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: AppColors.neutral500)),
                    ]),
                  ),
                ]),
                const SizedBox(height: 8),
                Wrap(spacing: 6, runSpacing: 4, children: [
                  _Pil('$tiang tiang', AppColors.brand700, AppColors.brand100),
                  _Pil(adaTemuan ? '${temuan.length} temuan' : 'Tanpa temuan', adaTemuan ? AppColors.red700 : AppColors.success700, adaTemuan ? AppColors.red100 : AppColors.success100),
                ]),
                for (final j in jenis) ...[
                  const SizedBox(height: 10),
                  Row(children: [
                    Expanded(child: Text(j, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: AppColors.brand950))),
                    _Pil('${perJenis[j]!.length}', Colors.white, AppColors.red600),
                  ]),
                  for (final t in perJenis[j]!) _BarisTemuan(t),
                ],
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}

/// Rincian temuan: dikelompokkan per JENIS temuan (terbanyak dulu), tiap baris = satu tiang + penyulangnya.
class RincianTemuanScreen extends StatelessWidget {
  const RincianTemuanScreen({super.key, required this.tier, required this.realisasi});
  final String tier;
  final List<Map<String, dynamic>> realisasi;

  @override
  Widget build(BuildContext context) {
    final semua = kumpulkanTemuan(realisasi);
    final perJenis = <String, List<TemuanRincian>>{};
    for (final t in semua) {
      perJenis.putIfAbsent(t.jenis, () => []).add(t);
    }
    final jenis = perJenis.keys.toList()
      ..sort((a, b) {
        final d = perJenis[b]!.length.compareTo(perJenis[a]!.length);
        return d != 0 ? d : a.compareTo(b);
      });
    final penyulang = {for (final t in semua) t.penyulang}.length;
    return _kerangka(
      context,
      kicker: 'Rincian temuan · hanya lihat',
      judul: tier.isEmpty ? 'Temuan hari ini' : 'Temuan · $tier',
      sub: '${semua.length} temuan · ${jenis.length} jenis · $penyulang penyulang',
      ikon: Icons.report_gmailerrorred_rounded,
      isi: ListView(key: const ValueKey('rincian-temuan'), padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
        Row(children: [
          _Angka(Icons.report_gmailerrorred_rounded, '${semua.length}', 'Temuan', semua.isEmpty ? AppColors.success600 : AppColors.red700),
          const SizedBox(width: 8),
          _Angka(Icons.category_outlined, '${jenis.length}', 'Jenis temuan', AppColors.brand700),
          const SizedBox(width: 8),
          _Angka(Icons.electrical_services_rounded, '$penyulang', 'Penyulang', AppColors.brand700),
        ]),
        const SizedBox(height: 12),
        if (jenis.isEmpty)
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(color: AppColors.success100, borderRadius: BorderRadius.circular(14)),
            child: const Row(children: [
              Icon(Icons.check_circle_outline_rounded, color: AppColors.success700),
              SizedBox(width: 10),
              Expanded(child: Text('Belum ada temuan pada Tier ini.', style: TextStyle(fontWeight: FontWeight.w800, color: AppColors.success700))),
            ]),
          ),
        for (final j in jenis)
          Container(
            key: ValueKey('jenis-$j'),
            margin: const EdgeInsets.only(bottom: 12),
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppColors.garisGading)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Container(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                color: AppColors.red100,
                child: Row(children: [
                  Expanded(child: Text(j, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: Color(0xFF8F1D18)))),
                  _Pil('${perJenis[j]!.length} temuan', Colors.white, AppColors.red600),
                ]),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final t in perJenis[j]!) _BarisTemuan(t, tampilPenyulang: true),
                ]),
              ),
            ]),
          ),
      ]),
    );
  }
}
