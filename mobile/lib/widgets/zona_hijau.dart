import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/lonceng.dart';
import '../theme/app_colors.dart';
import '../theme/app_theme.dart';
import 'sel_kpi.dart';

export 'sel_kpi.dart';

/// Zona hijau kepala halaman (spec 2026-11-21-hijau-mengalir §6, §9; sama dengan .hlm-header web): label kategori emas, judul
/// Fraunces, kalimat tujuan, aksi, KPI (maks 3), lalu pita pudar 40 px ke gading berornamen emas (hijau berhenti di bawah KPI).
/// [menempel] false = kartu bersudut tanpa pita (header di dalam daftar berpadding). [atasAman] = tinggi status bar yang ikut hijau.
class ZonaHijau extends StatelessWidget {
  const ZonaHijau({
    super.key,
    required this.label,
    required this.judul,
    this.sub = '',
    this.aksi = const <Widget>[],
    this.kpi = const <SelKpi>[],
    this.menempel = true,
    this.atasAman = 0,
    this.lonceng = false,
    this.child,
  });

  final String label, judul, sub;
  final List<Widget> aksi;
  final List<SelKpi> kpi;
  final bool menempel;
  final double atasAman;
  final bool lonceng;

  /// Isi tambahan di bawah kalimat tujuan (mis. yel-yel K3 Beranda).
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    final isi = Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label.toUpperCase(),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1.5, color: AppColors.emas)),
            const SizedBox(height: 4),
            Text(judul,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontFamily: AppTheme.fontJudul, fontSize: 26, height: 1.12, fontWeight: FontWeight.w500, color: Colors.white)),
          ]),
        ),
        if (lonceng) LoncengNotifikasi(latar: Colors.white.withValues(alpha: .16)),
        if (aksi.isNotEmpty) ...[const SizedBox(width: 8), ...aksi],
      ]),
      if (sub.isNotEmpty) ...[
        const SizedBox(height: 6),
        Text(sub, style: const TextStyle(fontSize: 13, height: 1.4, color: AppColors.diHijauRedup)),
      ],
      if (child != null) ...[const SizedBox(height: 12), child!],
      if (kpi.isNotEmpty) ...[const SizedBox(height: 14), _BarisKpi(kpi)],
    ]);

    if (!menempel) {
      return DecoratedBox(
        key: const ValueKey('kartu-zona'),
        decoration: BoxDecoration(color: AppColors.zonaHijau, borderRadius: BorderRadius.circular(20)),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(20),
          child: Stack(children: [
            const Positioned.fill(child: LapisGrain(kunci: ValueKey('grain-zona'))),
            const Positioned.fill(child: LapisGuilloche(kunci: ValueKey('guilloche-zona'))),
            Padding(padding: const EdgeInsets.fromLTRB(16, 16, 12, 16), child: isi),
          ]),
        ),
      );
    }
    final zona = Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      ColoredBox(
        color: AppColors.zonaHijau,
        child: Stack(children: [
          const Positioned.fill(child: LapisGrain(kunci: ValueKey('grain-zona'))),
          const Positioned.fill(child: LapisGuilloche(kunci: ValueKey('guilloche-zona'))),
          Padding(padding: EdgeInsets.fromLTRB(16, 14 + atasAman, 12, 4), child: isi),
        ]),
      ),
      const _Pita(),
    ]);
    return atasAman > 0 ? AnnotatedRegion<SystemUiOverlayStyle>(value: SystemUiOverlayStyle.light, child: zona) : zona;
  }
}

class _BarisKpi extends StatelessWidget {
  const _BarisKpi(this.sel);
  final List<SelKpi> sel;

  @override
  Widget build(BuildContext context) => IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (var i = 0; i < sel.length; i++)
            Expanded(
              child: Container(
                padding: EdgeInsets.only(left: i == 0 ? 0 : 12, right: 8),
                decoration: i == 0 ? null : const BoxDecoration(border: Border(left: BorderSide(color: Color(0x73C9A227)))), // emas .45
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(sel[i].label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5, color: AppColors.diHijauRedup)),
                  Text(sel[i].nilai,
                      maxLines: 1,
                      style: TextStyle(
                        fontFamily: AppTheme.fontJudul,
                        fontSize: 28,
                        height: 1.15,
                        fontWeight: FontWeight.w500,
                        fontFeatures: const [FontFeature.tabularFigures()],
                        color: sel[i].bahaya ? AppColors.angkaBahayaDiHijau : AppColors.emas,
                      )),
                  if (sel[i].sub.isNotEmpty)
                    Text(sel[i].sub, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: AppColors.diHijauRedup)),
                ]),
              ),
            ),
        ]),
      );
}

/// Pita peralihan 40 px (zonaPudar, 5 titik OKLCH) dengan ornamen emas: dua garis memudar + belah ketupat. Tanpa teks / kontrol.
class _Pita extends StatelessWidget {
  const _Pita();

  @override
  Widget build(BuildContext context) => Container(
        key: const ValueKey('pita-zona'),
        height: 40,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        decoration: const BoxDecoration(
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: AppColors.zonaPudar),
        ),
        child: Row(children: [
          const Expanded(child: _Garis(kiri: true)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Transform.rotate(angle: .785398, child: Container(width: 7, height: 7, color: AppColors.emas)),
          ),
          const Expanded(child: _Garis(kiri: false)),
        ]),
      );
}

class _Garis extends StatelessWidget {
  const _Garis({required this.kiri});
  final bool kiri;

  @override
  Widget build(BuildContext context) {
    const pudar = Color(0x00C9A227), kuat = Color(0xB3C9A227); // emas 0 -> .7
    return Container(height: 1, decoration: BoxDecoration(gradient: LinearGradient(colors: kiri ? const [pudar, kuat] : const [kuat, pudar])));
  }
}

/// Pola guilloché emas artboard G (sama dengan --pola-guilloche web, ubin HP 64 x 24): dua gelombang berjalin per baris.
class PolaGuilloche extends CustomPainter {
  const PolaGuilloche();

  @override
  void paint(Canvas canvas, Size size) {
    final cat = Paint()
      ..color = AppColors.emas
      ..style = PaintingStyle.stroke
      ..strokeWidth = .8;
    final garis = Path();
    for (var y = 0.0; y < size.height; y += 24) {
      for (final atas in [true, false]) {
        garis.moveTo(0, y + 12);
        for (var x = 0.0; x < size.width; x += 64) {
          garis
            ..quadraticBezierTo(x + 16, atas ? y : y + 24, x + 32, y + 12)
            ..quadraticBezierTo(x + 48, atas ? y + 24 : y, x + 64, y + 12);
        }
      }
    }
    canvas.drawPath(garis, cat);
  }

  @override
  bool shouldRepaint(PolaGuilloche old) => false;
}

/// Lapisan guilloché .18; [pudar] = memudar ke bawah (habis di ujung hijau), false = rata (app bar).
class LapisGuilloche extends StatelessWidget {
  const LapisGuilloche({super.key, this.kunci, this.pudar = true});
  final Key? kunci;
  final bool pudar;

  @override
  Widget build(BuildContext context) {
    final pola = Opacity(opacity: .18, child: CustomPaint(key: kunci, painter: const PolaGuilloche(), size: Size.infinite));
    return IgnorePointer(
      child: pudar
          ? ShaderMask(
              blendMode: BlendMode.dstIn,
              shaderCallback: (r) => const LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [Colors.white, Color(0x40FFFFFF), Color(0x00FFFFFF)],
                stops: [0, .5, 1],
              ).createShader(r),
              child: pola,
            )
          : pola,
    );
  }
}

/// Tekstur grain artboard G (sama dengan --tekstur-grain web, noise putih alfa .05): titik putih acak berbenih tetap, ubin 64 px.
/// Flutter tidak punya feTurbulence; rata-rata terangnya disamakan (55% titik x alfa .05 = ~.027), butir sehalus web.
/// Review 22 Nov 2026: titik ubin direkam SEKALI per DPR jadi gambar (ubinGambar), lalu tiap frame cukup satu persegi ber-ImageShader
/// berulang (dulu ±250 ribu titik per zona hijau setiap raster, berat di HP murah).
class TeksturGrain extends CustomPainter {
  const TeksturGrain({this.dpr = 1});

  /// Device pixel ratio layar: ubin dibuat setajam piksel fisik.
  final double dpr;

  static const double langkah = .5, ubin = 64;

  /// Pasangan x, y titik dalam satu ubin; dihitung sekali.
  static final Float32List titik = () {
    final acak = Random(85), hasil = <double>[];
    for (var y = 0.0; y < ubin; y += langkah) {
      for (var x = 0.0; x < ubin; x += langkah) {
        if (acak.nextDouble() < .55) hasil.addAll([x + acak.nextDouble() * langkah, y + acak.nextDouble() * langkah]);
      }
    }
    return Float32List.fromList(hasil);
  }();

  static final Map<double, ui.Image> _ubinGambar = {};

  /// Ubin [ubin] x [ubin] logis dalam piksel fisik [dpr], dibuat sekali per DPR (toImageSync: tanpa menunggu).
  static ui.Image ubinGambar(double dpr) => _ubinGambar.putIfAbsent(dpr, () {
        final rekam = ui.PictureRecorder();
        Canvas(rekam)
          ..scale(dpr)
          ..drawRawPoints(
              ui.PointMode.points,
              titik,
              Paint()
                ..color = const Color(0x0DFFFFFF)
                ..strokeWidth = langkah
                ..strokeCap = StrokeCap.square);
        final px = (ubin * dpr).round();
        return rekam.endRecording().toImageSync(px, px);
      });

  @override
  void paint(Canvas canvas, Size size) {
    final gambar = ubinGambar(dpr);
    final skala = ubin / gambar.width;
    canvas.drawRect(
        Offset.zero & size,
        Paint()
          ..shader = ImageShader(gambar, TileMode.repeated, TileMode.repeated, Matrix4.diagonal3Values(skala, skala, 1).storage)
          ..filterQuality = FilterQuality.none);
  }

  @override
  bool shouldRepaint(TeksturGrain old) => old.dpr != dpr;
}

/// Lapisan grain rata (tidak memudar), di-raster sekali lewat RepaintBoundary.
class LapisGrain extends StatelessWidget {
  const LapisGrain({super.key, this.kunci});
  final Key? kunci;

  @override
  Widget build(BuildContext context) => IgnorePointer(
      child: RepaintBoundary(
          child: CustomPaint(key: kunci, painter: TeksturGrain(dpr: MediaQuery.maybeDevicePixelRatioOf(context) ?? 1), size: Size.infinite)));
}
