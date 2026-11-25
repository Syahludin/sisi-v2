import 'package:flutter/material.dart';

import '../../core/gps.dart';
import '../../widgets/sisi_loader.dart';

/// Bagian tampilan kamera yang dipakai bersama oleh kamera bebas (menu Kamera) dan kamera modul (ROW, P0, Hartek, ...):
/// satu template supaya tombol, chip GPS, tombol rana, dan zoom sama di semua tempat.
const Color latarKamera = Color(0xFF101512);
const Color kuningKamera = Color(0xFFFFD23F);

/// Titik warna akurasi GPS pada chip: hijau <= target, kuning <= sedang, merah sisanya.
Color warnaAkurasiKamera(double akurasiM) => akurasiM <= Gps.target
    ? const Color(0xFF5FD38A)
    : (akurasiM <= Gps.sedang ? const Color(0xFFFFB74D) : const Color(0xFFEF5350));

const Color merahGpsKamera = Color(0xFFB91C1C);

/// Tombol bulat gelap berikon (tutup, kilat, rincian).
class TombolBulatKamera extends StatelessWidget {
  const TombolBulatKamera({super.key, required this.ikon, required this.label, required this.onTap});
  final IconData ikon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        label: label,
        button: true,
        child: GestureDetector(
          onTap: onTap,
          child: Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(color: Colors.black.withValues(alpha: onTap == null ? 0.25 : 0.4), shape: BoxShape.circle),
            child: Icon(ikon, color: onTap == null ? Colors.white38 : Colors.white, size: 20),
          ),
        ),
      );
}

/// Chip status GPS: titik berwarna + teks.
class ChipGpsKamera extends StatelessWidget {
  const ChipGpsKamera({super.key, required this.teks, required this.warna});
  final String teks;
  final Color warna;

  @override
  Widget build(BuildContext context) => Container(
        height: 32,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.45), borderRadius: BorderRadius.circular(16)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Container(width: 8, height: 8, decoration: BoxDecoration(color: warna, shape: BoxShape.circle)),
          const SizedBox(width: 8),
          Text(teks, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
        ]),
      );
}

/// Tombol rana: lingkaran putih berlogo S SiSi; saat foto diproses logo S beranimasi (loading SiSi).
class TombolRanaKamera extends StatelessWidget {
  const TombolRanaKamera({super.key, required this.jepret, required this.onTap});
  final bool jepret;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        label: jepret ? 'Memproses foto' : 'Ambil foto',
        button: true,
        child: GestureDetector(
          onTap: jepret ? null : onTap,
          child: Container(
            width: 72,
            height: 72,
            padding: const EdgeInsets.all(5),
            decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 4)),
            child: Container(
              alignment: Alignment.center,
              decoration: BoxDecoration(color: onTap == null && !jepret ? Colors.white54 : Colors.white, shape: BoxShape.circle),
              child: SisiLoader(ukuran: 40, diam: !jepret),
            ),
          ),
        ),
      );
}

/// Tombol rekam video: lingkaran merah; saat merekam berubah jadi kotak merah (ketuk = berhenti).
class TombolRekamKamera extends StatelessWidget {
  const TombolRekamKamera({super.key, required this.merekam, required this.onTap});
  final bool merekam;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        label: merekam ? 'Berhenti merekam' : 'Mulai rekam video',
        button: true,
        child: GestureDetector(
          onTap: onTap,
          child: Container(
            width: 72,
            height: 72,
            alignment: Alignment.center,
            decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 4)),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              width: merekam ? 28 : 54,
              height: merekam ? 28 : 54,
              decoration: BoxDecoration(
                color: onTap == null ? const Color(0x88E53935) : const Color(0xFFE53935),
                borderRadius: BorderRadius.circular(merekam ? 6 : 27),
              ),
            ),
          ),
        ),
      );
}

/// Penanda sedang merekam: titik merah + lama rekam / batas. Mendekati batas (sisa <= 30 dtk) = kuning + sisa waktu.
class ChipRekamKamera extends StatelessWidget {
  const ChipRekamKamera({super.key, required this.durasi, required this.batas});
  final Duration durasi, batas;

  static String _mm(Duration d) => '${d.inMinutes.toString().padLeft(2, '0')}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    final sisa = batas - durasi;
    final hampir = sisa <= const Duration(seconds: 30);
    return Container(
      height: 32,
      padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(color: hampir ? kuningKamera : const Color(0xCCB91C1C), borderRadius: BorderRadius.circular(16)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 8, height: 8, decoration: BoxDecoration(color: hampir ? const Color(0xFFB91C1C) : Colors.white, shape: BoxShape.circle)),
        const SizedBox(width: 8),
        Text(
          hampir ? '${_mm(durasi)} · sisa ${sisa.isNegative ? 0 : sisa.inSeconds} dtk' : '${_mm(durasi)} / ${_mm(batas)}',
          style: TextStyle(color: hampir ? const Color(0xFF12210A) : Colors.white, fontSize: 12, fontWeight: FontWeight.w800),
        ),
      ]),
    );
  }
}

/// Pilihan zoom cepat 1x / 2x / 4x (yang masih di dalam jangkauan perangkat); yang aktif kuning.
/// [diAtasGambar]: tiap pilihan diberi latar gelap supaya terbaca di atas pratinjau.
class PilihanZoomKamera extends StatelessWidget {
  const PilihanZoomKamera({
    super.key,
    required this.zoom,
    required this.zMin,
    required this.zMax,
    required this.onPilih,
    this.arah = Axis.horizontal,
    this.diAtasGambar = false,
  });
  final double zoom, zMin, zMax;
  final void Function(double z) onPilih;
  final Axis arah;
  final bool diAtasGambar;

  @override
  Widget build(BuildContext context) {
    if (zMax <= zMin) return const SizedBox.shrink();
    final pilih = [for (final z in const [1.0, 2.0, 4.0]) if (z >= zMin && z <= zMax) z];
    return Flex(direction: arah, mainAxisSize: MainAxisSize.min, children: [
      for (final z in pilih)
        GestureDetector(
          onTap: () => onPilih(z),
          child: Container(
            margin: diAtasGambar ? const EdgeInsets.symmetric(vertical: 3) : EdgeInsets.zero,
            padding: EdgeInsets.all(diAtasGambar ? 8 : 6),
            decoration: diAtasGambar ? BoxDecoration(color: Colors.black45, borderRadius: BorderRadius.circular(99)) : null,
            child: Text('${z.toInt()}x',
                style: TextStyle(color: (zoom - z).abs() < 0.3 ? kuningKamera : Colors.white, fontWeight: FontWeight.w800, fontSize: 13)),
          ),
        ),
    ]);
  }
}
