import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../../widgets/sisi_loader.dart';
import '../insjar/insjar_header.dart';
import 'data_terisi_screen.dart';
import 'papan_api.dart';
import 'km_tier_model.dart';
import 'papan_model.dart';

/// Laporan Utama Inspeksi Jaringan (aturan v24-v25, diubah rilis R1): ringkasan hari ini + satu baris km per Tier (km awal / km akhir odometer,
/// hanya catatan; tombol Km Akhir membuka form km yang sama dan menutup Tier itu untuk semua penyulang) + satu kartu per penyulang.
/// Panjang realisasi dihitung server dari jarak jalan tiang ke tiang, bukan dari km kendaraan.
class LaporanUtamaScreen extends StatefulWidget {
  const LaporanUtamaScreen({super.key, required this.sesi, required this.api, this.totalTiang = const {}});
  final Sesi sesi;
  final PapanApi api;

  /// Jumlah tiang per penyulang di jalur (untuk "x/n tiang" dan bilah progres kartu penyulang); kosong = tanpa bilah.
  final Map<String, int> totalTiang;

  @override
  State<LaporanUtamaScreen> createState() => _LaporanUtamaScreenState();
}

class _LaporanUtamaScreenState extends State<LaporanUtamaScreen> {
  RingkasanHarian? _h;
  String? _galat;
  bool _muat = true;

  @override
  void initState() {
    super.initState();
    unawaited(_isi());
  }

  Future<void> _isi() async {
    setState(() { _muat = true; _galat = null; });
    try {
      try {
        final a = await PapanApi.antrean(widget.sesi);
        await a.kirim((d) => widget.api.kirimAntre(d));
      } catch (_) {
        // antrean tetap; km akhir menunggu antrean Tier itu kosong
      }
      final h = await widget.api.harian();
      if (mounted) setState(() => _h = h);
    } on ApiException catch (e) {
      if (mounted) setState(() => _galat = 'Laporan belum bisa dimuat (${e.kode}).');
    } catch (_) {
      if (mounted) setState(() => _galat = 'Laporan belum bisa dimuat. Periksa sinyal lalu coba lagi.');
    } finally {
      if (mounted) setState(() => _muat = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final h = _h;
    return Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Inspeksi Jaringan',
            judul: 'Laporan Utama',
            sub: widget.sesi.timNama,
            ikon: Icons.assignment_outlined,
            aksi: [tombolSegarkanHeader(_isi, tip: 'Segarkan', sibuk: _muat), tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context))],
          ),
          isi: h == null
              ? Center(child: _galat == null ? const SisiLoader() : Text(_galat!, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700)))
              : Column(children: [
                  Expanded(
                    child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 16), children: [
                      _Ringkasan(h, onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => DataHariIniScreen(harian: h, api: widget.api)))),
                      for (final t in kTierKm) _BarisTier(tier: t, header: h.headerTier(t)),
                      const Padding(padding: EdgeInsets.only(top: 8, bottom: 6), child: Text('Per penyulang', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: AppColors.neutral700))),
                      if (h.penyulang.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('Belum ada tiang yang diinspeksi hari ini.', style: TextStyle(color: AppColors.neutral500)))),
                      for (final p in h.penyulang) _KartuPenyulang(p, total: widget.totalTiang[p.nama]),
                      Container(
                        margin: const EdgeInsets.only(top: 4),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(12)),
                        child: const Text.rich(TextSpan(children: [
                          TextSpan(text: 'Catatan  ', style: TextStyle(fontWeight: FontWeight.w900)),
                          TextSpan(text: 'Laporan Tier 1 dan Tier 2 dikirim terpisah. Setelah dikirim, Tier itu terkunci untuk penyulang tersebut.'),
                        ]), style: TextStyle(fontSize: 12, color: AppColors.neutral700, fontWeight: FontWeight.w600)),
                      ),
                    ]),
                  ),
                  Container(
                    padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.paddingOf(context).bottom),
                    decoration: const BoxDecoration(color: AppColors.gadingTerang, border: Border(top: BorderSide(color: AppColors.garisGading))),
                    child: OutlinedButton(onPressed: () => Navigator.maybePop(context), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46)), child: const Text('Kembali ke Daftar Tiang')),
                  ),
                ]),
        ),
      ),
    );
  }
}

class _Ringkasan extends StatelessWidget {
  const _Ringkasan(this.h, {required this.onTap});
  final RingkasanHarian h;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final laporan = h.penyulang.fold<int>(0, (a, p) => a + (p.laporan1 != null ? 1 : 0) + (p.laporan2 != null ? 1 : 0));
    final terkirim = h.penyulang.fold<int>(0, (a, p) => a + (p.laporan1?.terkirim == true ? 1 : 0) + (p.laporan2?.terkirim == true ? 1 : 0));
    Widget angka(String nilai, String label) => Expanded(
          child: Column(children: [
            Text(nilai, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)),
            Text(label, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.diHijauRedup, fontSize: 10.5, fontWeight: FontWeight.w700)),
          ]),
        );
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
      key: const ValueKey('ringkasan-hari-ini'),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.fromLTRB(12, 14, 12, 12),
      decoration: BoxDecoration(color: AppColors.brand900, borderRadius: BorderRadius.circular(16)),
      child: Column(children: [
        const Text('Ringkasan hari ini', style: TextStyle(color: AppColors.diHijauRedup, fontSize: 11.5, fontWeight: FontWeight.w700)),
        Text('${h.tiangDiinspeksi}', style: const TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900, height: 1.1)),
        const Text('tiang diinspeksi (dihitung per penyulang)', style: TextStyle(color: AppColors.diHijauRedup, fontSize: 11, fontWeight: FontWeight.w600)),
        const SizedBox(height: 10),
        Row(children: [
          angka('${h.temuanBaru}', 'temuan baru'),
          angka('$terkirim/$laporan', 'laporan terkirim'),
          angka(h.kmTerlaporkan.toStringAsFixed(1), 'km terlaporkan'),
        ]),
        const SizedBox(height: 8),
        const Text('Ketuk untuk melihat data yang sudah diisi', style: TextStyle(color: AppColors.diHijauRedup, fontSize: 10.5, fontWeight: FontWeight.w700)),
      ]),
    ));
  }
}

/// Satu baris Tier (baca saja): km awal / km akhir dari header Tier hari ini (`headers[]`). Km diisi di kartu Inspeksi Jaringan.
class _BarisTier extends StatelessWidget {
  const _BarisTier({required this.tier, required this.header});
  final String tier;
  final HeaderHarian? header;

  @override
  Widget build(BuildContext context) {
    final k = header;
    final ditutup = k?.ditutup == true;
    final status = k == null ? 'Belum dimulai' : (ditutup ? 'Ditutup' : 'Berjalan');
    final km = k?.kmAwal == null ? '' : ' · km ${k!.kmAwal!.toStringAsFixed(0)}${k.kmAkhir == null ? '' : ' → ${k.kmAkhir!.toStringAsFixed(0)}'}';
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.garisGading)),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(namaTierKm(tier), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
            const SizedBox(height: 2),
            Text('$status$km', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: ditutup ? AppColors.success700 : AppColors.neutral500)),
          ]),
        ),
        if (ditutup) const Icon(Icons.lock_outline_rounded, color: AppColors.neutral500),
      ]),
    );
  }
}

class _KartuPenyulang extends StatelessWidget {
  const _KartuPenyulang(this.p, {this.total});
  final RingkasPenyulang p;
  final int? total;

  @override
  Widget build(BuildContext context) {
    final sudah = p.tiangDiinspeksi;
    final n = total != null && total! >= sudah ? total! : null;
    final pr = n == null || n == 0 ? 0.0 : sudah / n;
    Widget kecil(String l, int v, {bool merah = false}) => Expanded(
          child: Column(children: [
            Text('$v', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17, color: merah && v > 0 ? AppColors.red700 : AppColors.brand950)),
            Text(l, textAlign: TextAlign.center, style: const TextStyle(fontSize: 10.5, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
          ]),
        );
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.garisGading)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Container(width: 9, height: 9, decoration: BoxDecoration(color: sudah > 0 ? AppColors.success600 : AppColors.neutral500, shape: BoxShape.circle)),
          const SizedBox(width: 8),
          Expanded(child: Text('Penyulang ${p.nama}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: AppColors.brand950))),
          Text(n == null ? '$sudah tiang' : '$sudah/$n tiang', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.brand700)),
        ]),
        if (n != null) ...[
          const SizedBox(height: 8),
          ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(key: ValueKey('bilah-${p.nama}'), value: pr, minHeight: 7, backgroundColor: AppColors.garisGading, color: AppColors.success600)),
        ],
        const SizedBox(height: 10),
        Row(children: [kecil('Tier 1', p.tiang1.length), kecil('Tier 2', p.tiang2.length), kecil('Temuan baru', p.temuanBaru, merah: true), kecil('Tdk ditemukan', p.tidakDitemukan.length)]),
        const SizedBox(height: 10),
        _BarisLaporan(tier: 'Tier 1', nama: 'Visual', l: p.laporan1),
        _BarisLaporan(tier: 'Tier 2', nama: 'ThermoVision', l: p.laporan2),
      ]),
    );
  }
}

class _BarisLaporan extends StatelessWidget {
  const _BarisLaporan({required this.tier, required this.nama, required this.l});
  final String tier, nama;
  final LaporanTier? l;

  String get _status {
    final l = this.l!;
    if (!l.terkirim) return '${l.totalTiang} tiang · menunggu km akhir Tier';
    final km = l.kmAwal != null && l.kmAkhir != null ? 'km ${l.kmAwal!.toStringAsFixed(0)} → ${l.kmAkhir!.toStringAsFixed(0)} · ' : '';
    final panjang = switch (l.statusPanjang) {
      'SELESAI' || 'PENGGANTI' => 'panjang ${l.panjangKm?.toStringAsFixed(2) ?? '-'} km${l.statusPanjang == 'PENGGANTI' ? ' (ada tiang pengganti)' : ''}',
      'GAGAL' => 'panjang gagal dihitung, diulang otomatis',
      'BUTUH_DATA' => 'panjang butuh data: ada tiang tanpa koordinat',
      'CURIGA' => 'panjang ${l.panjangKm?.toStringAsFixed(2) ?? '-'} km (periksa koordinat / induk tiang)',
      _ => 'panjang sedang dihitung',
    };
    return '$km$panjang';
  }

  @override
  Widget build(BuildContext context) {
    final aksen = tier == 'Tier 1' ? AppColors.brand600 : AppColors.emasTeks;
    final ada = l != null;
    return Container(
      key: ValueKey('laporan-$tier'),
      margin: const EdgeInsets.only(top: 6),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: ada ? aksen.withValues(alpha: .5) : AppColors.garisGading)),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${l?.terkirim == true ? '✓ ' : ''}$tier · $nama', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: ada ? aksen : AppColors.neutral500)),
            const SizedBox(height: 2),
            Text(ada ? _status : 'belum ada inspeksi tersimpan', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: !ada ? AppColors.neutral500 : l!.terkirim ? AppColors.success700 : AppColors.red600)),
          ]),
        ),
        if (l?.terkirim == true) const Icon(Icons.lock_outline_rounded, color: AppColors.neutral500),
      ]),
    );
  }
}
