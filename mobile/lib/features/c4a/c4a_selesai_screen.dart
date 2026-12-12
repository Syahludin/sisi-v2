import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../hartek/hartek_gaya.dart';
import '../insjar/insjar_header.dart';
import 'c4a_model.dart';

/// C4A mockup v25 layar 8 "C4A selesai": ringkasan laporan yang baru ditutup — jarak jalan dari server (bila sudah
/// dijawab; sebelum itu "sedang dihitung"), jumlah temuan, berapa yang tertaut ke tiang dan berapa yang tanpa tiang,
/// serta status kirim ke file UIW (antrean HP).
class SelesaiC4AScreen extends StatelessWidget {
  const SelesaiC4AScreen({
    super.key,
    required this.laporan,
    this.jumlahTemuan = 0,
    this.tertautTiang = 0,
    this.tanpaTiang = 0,
    this.jamTutup,
  });

  final LaporanC4A laporan;
  final int jumlahTemuan, tertautTiang, tanpaTiang;

  /// Jam HP saat tombol tutup ditekan (mockup menampilkan rentang waktu; rentang lengkap hanya ada di server).
  final DateTime? jamTutup;

  @override
  Widget build(BuildContext context) {
    final km = laporan.jarakKm;
    final jam = jamTutup ?? DateTime.now();
    final jamTeks = '${jam.hour.toString().padLeft(2, '0')}:${jam.minute.toString().padLeft(2, '0')}';
    return Scaffold(
      backgroundColor: HartekGaya.latar,
      body: SafeArea(
        bottom: false,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: HeaderInsJar(
              kicker: 'Laporan ditutup',
              judul: 'C4A selesai',
              sub: '${laporan.penyulang}${laporan.section.isEmpty ? '' : ' · ${laporan.section}'}',
              ikon: Icons.check_circle_rounded,
            ),
          ),
          Expanded(
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 12), children: [
              if (laporan.kodeC4a.isNotEmpty) Text(laporan.kodeC4a, style: HartekGaya.kode),
              const SizedBox(height: 10),
              KartuHartek(
                child: Column(children: [
                  _baris('Jarak (jarak jalan)', km == null ? 'sedang dihitung' : '${km.toStringAsFixed(2).replaceAll('.', ',')} kms'),
                  _baris('Selesai pukul', jamTeks),
                  _baris('Temuan', '$jumlahTemuan'),
                  _baris('· tertaut ke tiang', '$tertautTiang'),
                  _baris('· tanpa tiang (koordinat)', '$tanpaTiang'),
                  _baris('Kirim ke UIW', 'dalam antrean'),
                ]),
              ),
            ]),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 14),
              child: FilledButton(
                key: const ValueKey('c4a-selesai-kembali'),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                onPressed: () => Navigator.maybePop(context),
                child: const Text('Kembali ke Laporan C4A'),
              ),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _baris(String label, String nilai) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: Text(label, style: HartekGaya.sekunder)),
          const SizedBox(width: 10),
          Text(nilai, style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.brand950)),
        ]),
      );
}
