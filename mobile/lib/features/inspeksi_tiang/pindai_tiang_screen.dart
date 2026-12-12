/// Pindai kode (QR / barcode) pada plat nomor tiang untuk mengisi kolom Cari tiang (mockup S13). Mengembalikan teks kode, null bila ditutup.
library;

import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../theme/app_colors.dart';

class PindaiTiangScreen extends StatefulWidget {
  const PindaiTiangScreen({super.key});

  @override
  State<PindaiTiangScreen> createState() => _PindaiTiangScreenState();
}

class _PindaiTiangScreenState extends State<PindaiTiangScreen> {
  final _kontrol = MobileScannerController(formats: const [BarcodeFormat.qrCode, BarcodeFormat.code128, BarcodeFormat.code39, BarcodeFormat.ean13], detectionSpeed: DetectionSpeed.noDuplicates);
  bool _selesai = false;

  /// Isi kode dibersihkan: spasi dibuang; bila berupa alamat / teks panjang, ambil token terakhir yang terlihat seperti nomor tiang.
  static String bersihkan(String mentah) {
    final t = mentah.trim();
    final cocok = RegExp(r'[A-Za-z]{2,}[A-Za-z0-9.\-_/]*\d[A-Za-z0-9.\-_/]*').allMatches(t).map((m) => m.group(0)!).toList();
    return cocok.isEmpty ? t : cocok.last;
  }

  @override
  void dispose() {
    _kontrol.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: Colors.black,
        appBar: AppBar(title: const Text('Pindai kode tiang'), backgroundColor: AppColors.brand900, foregroundColor: Colors.white),
        body: Stack(children: [
          MobileScanner(
            controller: _kontrol,
            errorBuilder: (c, e) => Center(child: Padding(padding: const EdgeInsets.all(24), child: Text('Kamera tidak bisa dibuka (${e.errorCode.name}). Ketik nomor tiang saja.', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white)))),
            onDetect: (hasil) {
              if (_selesai) return;
              final v = hasil.barcodes.map((x) => x.rawValue ?? '').firstWhere((x) => x.trim().isNotEmpty, orElse: () => '');
              if (v.isEmpty) return;
              _selesai = true;
              Navigator.pop(context, bersihkan(v));
            },
          ),
          const Align(alignment: Alignment.bottomCenter, child: Padding(padding: EdgeInsets.all(24), child: Text('Arahkan kamera ke kode pada plat tiang', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)))),
        ]),
      );
}
