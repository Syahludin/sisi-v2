/// Diagram tiang Papan Periksa (mockup Tim v24, fungsi `diagram()`): gambar kepala tiang, tiap bagian checklist bisa diketuk dan
/// diwarnai menurut isian (hijau Baik, merah Temuan, abu Tidak dicek, hijau tua Belum), gembok kecil bila ada temuan lama terbuka.
/// Bagian digambar hanya bila item-nya ada di master / penyulang ini (Arrester hanya bila penyulang punya Arrester).
library;

import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'papan_model.dart';

const _warnaBelum = Color(0xFF5D7A6C);
const _warnaBaik = Color(0xFF3FBF7F);
const _warnaTemuan = Color(0xFFFF6B5E);
const _warnaTidak = Color(0xFF9AA9A1);
const _teksTerang = Color(0xFFA9C7B8);
const _emasTerang = Color(0xFFF0D77A);
const _tintaGelap = Color(0xFF0F2C20);

/// Warna bagian menurut status isian.
Color warnaBagian(StatusItem? s) => switch (s) {
      null => _warnaBelum,
      StatusItem.baik => _warnaBaik,
      StatusItem.adaTemuan => _warnaTemuan,
      StatusItem.tidakDicek => _warnaTidak,
    };

/// Item pertama papan menurut kelompok (+ fasa / kata label); null bila tidak ada di papan ini.
ItemPapan? cariItemDiagram(PapanPeriksa papan, String kelompok, {String fasa = '', String kata = ''}) {
  for (final i in papan.item) {
    if (i.kelompok.toLowerCase() != kelompok.toLowerCase()) continue;
    if (fasa.isNotEmpty && i.fasa.toUpperCase() != fasa) continue;
    if (kata.isNotEmpty && !i.label.toLowerCase().contains(kata)) continue;
    return i;
  }
  return null;
}

/// Satu bagian gambar: item master + area ketuk (koordinat viewBox 340 x 236 seperti mockup).
class _Bagian {
  _Bagian(this.item, this.area);
  final ItemPapan item;
  final Rect area;
}

class DiagramTiang extends StatelessWidget {
  const DiagramTiang({super.key, required this.papan, required this.nomor, required this.onKetuk});
  final PapanPeriksa papan;
  final String nomor;
  final void Function(ItemPapan) onKetuk;

  static const lebar = 340.0, tinggi = 236.0;

  ItemPapan? _cari(String kelompok, {String fasa = '', String kata = ''}) => cariItemDiagram(papan, kelompok, fasa: fasa, kata: kata);

  Color _warna(ItemPapan? i) => warnaBagian(i == null ? null : papan.isian[i.itemId]?.status);
  bool _gembok(ItemPapan? i) => i != null && papan.terkunci(i).isNotEmpty;

  @override
  Widget build(BuildContext context) {
    final total = papan.item.length;
    final belum = papan.rekap.belum;
    final bagian = <_Bagian>[];
    final gambar = _Gambar(this, bagian);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
      decoration: BoxDecoration(
        gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF0F2C20), Color(0xFF123A2A)]),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: Text('KEPALA TIANG $nomor'.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: _emasTerang, fontWeight: FontWeight.w900, fontSize: 12, letterSpacing: .8))),
          Text('${total - belum}/$total diperiksa', style: const TextStyle(color: _teksTerang, fontSize: 10)),
        ]),
        const SizedBox(height: 4),
        LayoutBuilder(builder: (_, c) {
          final skala = c.maxWidth / lebar;
          return GestureDetector(
            key: const ValueKey('diagram-tiang'),
            behavior: HitTestBehavior.opaque,
            onTapUp: (d) {
              final p = d.localPosition / skala;
              for (final b in bagian.reversed) {
                if (b.area.inflate(4).contains(p)) {
                  onKetuk(b.item);
                  return;
                }
              }
            },
            child: SizedBox(
              width: c.maxWidth,
              height: c.maxWidth * tinggi / lebar,
              child: CustomPaint(painter: _PelukisDiagram(gambar, skala)),
            ),
          );
        }),
        const SizedBox(height: 2),
        const Wrap(alignment: WrapAlignment.center, spacing: 10, runSpacing: 2, children: [
          _Ket(_warnaBaik, 'Baik'),
          _Ket(_warnaTemuan, 'Temuan'),
          _Ket(_warnaTidak, 'Tidak dicek'),
          _Ket(_warnaBelum, 'Belum'),
          Text('🔒 lama', style: TextStyle(color: _teksTerang, fontSize: 9.5, fontWeight: FontWeight.w700)),
        ]),
      ]),
    );
  }
}

class _Ket extends StatelessWidget {
  const _Ket(this.warna, this.teks);
  final Color warna;
  final String teks;

  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 8, height: 8, decoration: BoxDecoration(color: warna, borderRadius: BorderRadius.circular(2))),
        const SizedBox(width: 4),
        Text(teks, style: const TextStyle(color: _teksTerang, fontSize: 9.5, fontWeight: FontWeight.w700)),
      ]);
}

/// Daftar perintah gambar yang dihitung sekali per build; ikut mengisi daftar area ketuk.
class _Gambar {
  _Gambar(this.d, this.bagian);
  final DiagramTiang d;
  final List<_Bagian> bagian;

  void lukis(Canvas c) {
    bagian.clear();
    final paint = Paint();
    void teks(String s, double x, double y, double ukuran, {FontWeight w = FontWeight.w700, Color warna = _teksTerang, TextAlign rata = TextAlign.center}) {
      final tp = TextPainter(
        text: TextSpan(text: s, style: TextStyle(fontSize: ukuran, fontWeight: w, color: warna)),
        textDirection: TextDirection.ltr,
      )..layout();
      final dx = switch (rata) { TextAlign.end || TextAlign.right => -tp.width, TextAlign.start || TextAlign.left => 0.0, _ => -tp.width / 2 };
      tp.paint(c, Offset(x + dx, y - tp.height * .78));
    }

    void gembok(ItemPapan? i, double x, double y) {
      if (!d._gembok(i)) return;
      teks('🔒', x + 5, y + 8, 10);
    }

    void daftar(ItemPapan? i, Rect area) {
      if (i != null) bagian.add(_Bagian(i, area));
    }

    // tanah
    c.drawLine(const Offset(8, 222), const Offset(332, 222), paint..color = const Color(0xFF2E5A47)..strokeWidth = 2);

    // ROW: pohon di samping tiang
    final row = d._cari('ROW');
    if (row != null) {
      final w = d._warna(row);
      final batang = Path()
        ..moveTo(304, 222)..lineTo(304, 178)..lineTo(295, 166)
        ..moveTo(304, 186)..lineTo(314, 172)
        ..moveTo(304, 178)..lineTo(305, 158);
      c.drawPath(batang, Paint()..style = PaintingStyle.stroke..strokeWidth = 5..strokeCap = StrokeCap.round..color = const Color(0xFF6B5233));
      for (final (x, y, r) in const [(291.0, 158.0, 12.0), (318.0, 156.0, 12.0), (305.0, 145.0, 15.0), (294.0, 138.0, 10.0), (316.0, 135.0, 10.0), (305.0, 164.0, 10.0)]) {
        c.drawCircle(Offset(x, y), r, Paint()..color = w);
        c.drawCircle(Offset(x, y), r, Paint()..style = PaintingStyle.stroke..strokeWidth = 1..color = _tintaGelap.withValues(alpha: .3));
      }
      teks('ROW', 296, 210, 8.5, w: FontWeight.w800, rata: TextAlign.end);
      gembok(row, 320, 126);
      daftar(row, const Rect.fromLTWH(278, 128, 56, 98));
    }

    // skur / guy wire
    final skur = d._cari('Tiang', kata: 'skur');
    if (skur != null) {
      final w = d._warna(skur);
      c.drawLine(const Offset(170, 150), const Offset(236, 222), Paint()..color = w..strokeWidth = 3);
      c.drawRect(const Rect.fromLTWH(230, 217, 12, 6), Paint()..color = w);
      teks('Skur', 214, 182, 8.5, w: FontWeight.w800);
      gembok(skur, 240, 205);
      daftar(skur, const Rect.fromLTWH(166, 146, 80, 80));
    }

    // tiang
    final tiang = d._cari('Tiang', kata: 'kondisi') ?? d._cari('Tiang');
    if (tiang != null) {
      c.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(162, 62, 16, 160), const Radius.circular(3)), Paint()..color = d._warna(tiang).withValues(alpha: .9));
      teks('Tiang', 152, 200, 8.5, w: FontWeight.w800, rata: TextAlign.end);
      gembok(tiang, 182, 214);
      daftar(tiang, const Rect.fromLTWH(150, 62, 40, 160));
    }

    // akar merambat
    final akar = d._cari('Akar Merambat');
    if (akar != null) {
      final jalur = Path()
        ..moveTo(164, 222)..cubicTo(150, 214, 168, 206, 158, 196)
        ..moveTo(176, 222)..cubicTo(190, 212, 172, 204, 182, 192)
        ..moveTo(166, 222)..cubicTo(172, 210, 160, 204, 166, 190);
      c.drawPath(jalur, Paint()..style = PaintingStyle.stroke..strokeWidth = 2.5..strokeCap = StrokeCap.round..color = d._warna(akar));
      teks('Akar', 196, 216, 8.5, w: FontWeight.w800, rata: TextAlign.start);
      gembok(akar, 196, 204);
      daftar(akar, const Rect.fromLTWH(148, 186, 70, 38));
    }

    // switching (LBS) bila penyulang punya, hanya penanda (Tier 2 memakai Papan Suhu)
    if (d.papan.peralatanPenyulang.any((p) => p.toLowerCase() == 'switching')) {
      c.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(146, 112, 48, 24), const Radius.circular(5)), Paint()..color = _warnaBelum);
      teks('LBS', 170, 128, 9, w: FontWeight.w900, warna: _tintaGelap);
    }

    // travers
    final travers = d._cari('Perlengkapan', kata: 'travers');
    if (travers != null) {
      c.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(34, 62, 272, 9), const Radius.circular(3)), Paint()..color = d._warna(travers));
      teks('Travers', 304, 84, 8.5, w: FontWeight.w800, rata: TextAlign.end);
      gembok(travers, 250, 84);
      daftar(travers, const Rect.fromLTWH(34, 58, 272, 18));
    }

    // arrester per fasa (ujung travers)
    for (final (f, x) in const [('R', 42.0), ('S', 132.0), ('T', 224.0)]) {
      final a = d._cari('Perlengkapan', fasa: f, kata: 'arrester');
      if (a == null) continue;
      final w = d._warna(a);
      c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x - 5, 71, 10, 18), const Radius.circular(2)), Paint()..color = w);
      final petir = Path()..moveTo(x, 90)..relativeLineTo(-4, 5)..relativeLineTo(6, 0)..relativeLineTo(-4, 5);
      c.drawPath(petir, Paint()..style = PaintingStyle.stroke..strokeWidth = 1.6..color = w);
      teks('Arr $f', x, 110, 7.5, w: FontWeight.w800);
      gembok(a, x + 6, 84);
      daftar(a, Rect.fromLTWH(x - 12, 68, 24, 44));
    }

    // sarang / benda asing
    final sarang = d._cari('Lain-lain');
    if (sarang != null) {
      c.drawOval(Rect.fromCenter(center: const Offset(124, 57), width: 24, height: 11), Paint()..color = d._warna(sarang));
      c.drawOval(Rect.fromCenter(center: const Offset(124, 57), width: 24, height: 11), Paint()..style = PaintingStyle.stroke..strokeWidth = 1..color = _tintaGelap);
      teks('sarang', 124, 60, 7.5, w: FontWeight.w900, warna: _tintaGelap);
      gembok(sarang, 134, 52);
      daftar(sarang, const Rect.fromLTWH(108, 48, 32, 18));
    }

    final topTies = d._cari('Perlengkapan', kata: 'top');
    for (final (f, x) in const [('R', 78.0), ('S', 170.0), ('T', 262.0)]) {
      final andong = d._cari('Andongan', fasa: f);
      if (andong != null) {
        final kurva = Path()..moveTo(x - 40, 6)..quadraticBezierTo(x, 26, x + 40, 6);
        _garisPutus(c, kurva, Paint()..style = PaintingStyle.stroke..strokeWidth = 3..strokeCap = StrokeCap.round..color = d._warna(andong), 5, 3);
        gembok(andong, x + 30, 6);
        daftar(andong, Rect.fromLTWH(x - 40, 0, 80, 24));
      }
      final kon = d._cari('Konduktor', fasa: f);
      if (kon != null) {
        c.drawLine(Offset(x - 40, 25), Offset(x + 40, 49), Paint()..color = d._warna(kon)..strokeWidth = 4..strokeCap = StrokeCap.round);
        gembok(kon, x - 40, 32);
        daftar(kon, Rect.fromLTWH(x - 40, 22, 80, 30));
      }
      final iso = d._cari('Isolator', fasa: f);
      if (iso != null) {
        c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x - 8, 34, 16, 28), const Radius.circular(5)), Paint()..color = d._warna(iso));
        final garis = Paint()..style = PaintingStyle.stroke..strokeWidth = 1.4..color = _tintaGelap.withValues(alpha: .35);
        c.drawCircle(Offset(x, 41), 6, garis);
        c.drawCircle(Offset(x, 52), 6, garis);
        gembok(iso, x + 9, 26);
        daftar(iso, Rect.fromLTWH(x - 14, 32, 28, 32));
      }
      if (topTies != null) {
        c.drawCircle(Offset(x, 37), 4, Paint()..color = d._warna(topTies));
        c.drawCircle(Offset(x, 37), 4, Paint()..style = PaintingStyle.stroke..strokeWidth = 1.2..color = _tintaGelap);
        daftar(topTies, Rect.fromLTWH(x - 6, 31, 12, 12));
      }
      teks(f, x, 100, 14, w: FontWeight.w900, warna: _emasTerang);
      final nama = (iso ?? kon ?? andong)?.fasaNama ?? '';
      if (nama.isNotEmpty) teks(nama, x, 111, 9);
    }
    teks('● top ties · putus-putus andongan · miring konduktor', 334, 234, 8.5, warna: const Color(0xFF7FA594), rata: TextAlign.end);
  }

  /// Garis putus-putus sepanjang [jalur].
  static void _garisPutus(Canvas c, Path jalur, Paint paint, double isi, double kosong) {
    for (final m in jalur.computeMetrics()) {
      var jarak = 0.0;
      while (jarak < m.length) {
        c.drawPath(m.extractPath(jarak, (jarak + isi).clamp(0, m.length)), paint);
        jarak += isi + kosong;
      }
    }
  }
}

class _PelukisDiagram extends CustomPainter {
  _PelukisDiagram(this.gambar, this.skala);
  final _Gambar gambar;
  final double skala;

  @override
  void paint(Canvas canvas, ui.Size size) {
    canvas.save();
    canvas.scale(skala);
    gambar.lukis(canvas);
    canvas.restore();
  }

  // isian berubah tanpa mengganti objek; menggambar murah (puluhan bentuk)
  @override
  bool shouldRepaint(covariant CustomPainter old) => true;
}

/// Area ketuk transparan di atas gambar bertingkat; [warna] = warna status bagian itu (dibaca tes).
class SasaranDiagram extends StatelessWidget {
  const SasaranDiagram({super.key, required this.warna, required this.onTap});
  final Color warna;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GestureDetector(behavior: HitTestBehavior.opaque, onTap: onTap, child: const SizedBox.expand());
}

/// Indikator kepala tiang BERTINGKAT (mockup 11 Des 2026, `diagramN()`): dipakai bila 2 atau 3 penyulang dipilih.
/// Satu traves per penyulang (atas ke bawah urut pilih), masing-masing 3 isolator R S T + titik top ties, lencana nomor di kiri,
/// nama penyulang + section di kanan atas tiap tingkat. Tiang, ROW, Skur, Akar satu gambar dari isian gabungan (penyulang pertama).
/// Andongan, konduktor, arrester, sarang tidak digambar (tetap ada di Komponen).
class DiagramTingkat extends StatelessWidget {
  const DiagramTingkat({super.key, required this.gab, required this.nomor, required this.ketKanan, required this.onKetuk});
  final PapanGabungan gab;
  final String nomor;

  /// Teks kanan atas satu tingkat (penyulang · section).
  final String Function(String penyulang) ketKanan;
  final void Function(ItemPapan item, String penyulang) onKetuk;

  static const lebar = 340.0, _atas = 44.0, _jarak = 60.0;
  static const warnaPenyulang = [Color(0xFF12603A), Color(0xFF1D4F91), Color(0xFF6B46C1)];
  static const _x = {'R': 78.0, 'S': 170.0, 'T': 262.0};

  double _ty(int k) => _atas + k * _jarak;
  double get _tanah => _ty(gab.urutan.length - 1) + 112;
  double get tinggi => _tanah + 18;

  @override
  Widget build(BuildContext context) {
    final urut = gab.urutan;
    final bersama = gab.papan[urut.first]!;
    final gy = _tanah;
    return Container(
      key: const ValueKey('diagram-tingkat'),
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
      decoration: BoxDecoration(
        gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF0F2C20), Color(0xFF123A2A)]),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('KEPALA TIANG $nomor'.toUpperCase(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: _emasTerang, fontWeight: FontWeight.w900, fontSize: 12, letterSpacing: .8)),
        const SizedBox(height: 4),
        LayoutBuilder(builder: (_, c) {
          final s = c.maxWidth / lebar;
          final sasaran = <Widget>[];
          void tambah(String kunci, ItemPapan? i, PapanPeriksa papan, String pny, Rect area) {
            if (i == null) return;
            sasaran.add(Positioned.fromRect(
              rect: Rect.fromLTWH(area.left * s, area.top * s, area.width * s, area.height * s),
              child: SasaranDiagram(key: ValueKey(kunci), warna: _warna(papan, i), onTap: () => onKetuk(i, pny)),
            ));
          }

          final pertama = urut.first;
          tambah('row', cariItemDiagram(bersama, 'ROW'), bersama, pertama, Rect.fromLTWH(278, gy - 100, 56, 100));
          tambah('skur', cariItemDiagram(bersama, 'Tiang', kata: 'skur'), bersama, pertama, Rect.fromLTWH(166, gy - 76, 80, 80));
          tambah('tiang', cariItemDiagram(bersama, 'Tiang', kata: 'kondisi') ?? cariItemDiagram(bersama, 'Tiang'), bersama, pertama, Rect.fromLTWH(150, _ty(0) - 6, 40, gy - _ty(0) + 6));
          tambah('akar', cariItemDiagram(bersama, 'Akar Merambat'), bersama, pertama, Rect.fromLTWH(148, gy - 36, 70, 38));
          for (var k = 0; k < urut.length; k++) {
            final papan = gab.papan[urut[k]]!, y = _ty(k);
            tambah('traves-$k', cariItemDiagram(papan, 'Perlengkapan', kata: 'travers'), papan, urut[k], Rect.fromLTWH(34, y - 2, 272, 13));
            for (final f in _x.keys) {
              tambah('isolator-$k-$f', cariItemDiagram(papan, 'Isolator', fasa: f), papan, urut[k], Rect.fromLTWH(_x[f]! - 14, y - 32, 28, 34));
            }
            for (final f in _x.keys) {
              tambah('top-ties-$k-$f', cariItemDiagram(papan, 'Perlengkapan', kata: 'top'), papan, urut[k], Rect.fromLTWH(_x[f]! - 7, y - 40, 14, 14));
            }
          }
          return SizedBox(
            width: c.maxWidth,
            height: tinggi * s,
            child: Stack(children: [
              Positioned.fill(child: CustomPaint(painter: _PelukisTingkat(this, s))),
              ...sasaran,
            ]),
          );
        }),
        const SizedBox(height: 2),
        const Wrap(alignment: WrapAlignment.center, spacing: 10, runSpacing: 2, children: [
          _Ket(_warnaBaik, 'Baik'),
          _Ket(_warnaTemuan, 'Temuan'),
          _Ket(_warnaTidak, 'Tidak dicek'),
          _Ket(_warnaBelum, 'Belum'),
        ]),
      ]),
    );
  }

  static Color _warna(PapanPeriksa p, ItemPapan i) => warnaBagian(p.isian[i.itemId]?.status);
}

/// Teks satu baris pada kanvas: [rata] end = berakhir di x, start = mulai di x, selain itu di tengah x.
void _lukisTeks(Canvas c, String s, double x, double y, double ukuran, {FontWeight w = FontWeight.w700, Color warna = _teksTerang, TextAlign rata = TextAlign.center}) {
  final tp = TextPainter(text: TextSpan(text: s, style: TextStyle(fontSize: ukuran, fontWeight: w, color: warna)), textDirection: TextDirection.ltr)..layout();
  final dx = switch (rata) { TextAlign.end || TextAlign.right => -tp.width, TextAlign.start || TextAlign.left => 0.0, _ => -tp.width / 2 };
  tp.paint(c, Offset(x + dx, y - tp.height * .78));
}

class _PelukisTingkat extends CustomPainter {
  _PelukisTingkat(this.d, this.skala);
  final DiagramTingkat d;
  final double skala;

  @override
  void paint(Canvas c, ui.Size size) {
    c.save();
    c.scale(skala);
    final urut = d.gab.urutan;
    final b = d.gab.papan[urut.first]!;
    final gy = d._tanah;
    Color w(PapanPeriksa p, ItemPapan? i) => i == null ? _warnaBelum : DiagramTingkat._warna(p, i);
    final garis = Paint()..style = PaintingStyle.stroke..strokeWidth = 1.4..color = _tintaGelap.withValues(alpha: .35);

    c.drawLine(Offset(8, gy), Offset(332, gy), Paint()..color = const Color(0xFF2E5A47)..strokeWidth = 2);

    // ROW
    final row = cariItemDiagram(b, 'ROW');
    if (row != null) {
      final wr = w(b, row);
      final batang = Path()
        ..moveTo(304, gy)..lineTo(304, gy - 44)..lineTo(295, gy - 56)
        ..moveTo(304, gy - 36)..lineTo(314, gy - 50)
        ..moveTo(304, gy - 44)..lineTo(305, gy - 64);
      c.drawPath(batang, Paint()..style = PaintingStyle.stroke..strokeWidth = 5..strokeCap = StrokeCap.round..color = const Color(0xFF6B5233));
      for (final (x, y, r) in [(291.0, gy - 64, 12.0), (318.0, gy - 66, 12.0), (305.0, gy - 77, 15.0)]) {
        c.drawCircle(Offset(x, y), r, Paint()..color = wr);
        c.drawCircle(Offset(x, y), r, Paint()..style = PaintingStyle.stroke..strokeWidth = 1..color = _tintaGelap.withValues(alpha: .3));
      }
      _lukisTeks(c, 'ROW${b.terkunci(row).isNotEmpty ? ' 🔒' : ''}', 296, gy - 12, 8.5, w: FontWeight.w800, rata: TextAlign.end);
    }

    // skur
    final skur = cariItemDiagram(b, 'Tiang', kata: 'skur');
    if (skur != null) {
      final ws = w(b, skur);
      c.drawLine(Offset(170, gy - 72), Offset(236, gy), Paint()..color = ws..strokeWidth = 3);
      c.drawRect(Rect.fromLTWH(230, gy - 5, 12, 6), Paint()..color = ws);
      _lukisTeks(c, 'Skur${b.terkunci(skur).isNotEmpty ? ' 🔒' : ''}', 214, gy - 40, 8.5, w: FontWeight.w800);
    }

    // tiang (dari traves pertama sampai tanah)
    final tiang = cariItemDiagram(b, 'Tiang', kata: 'kondisi') ?? cariItemDiagram(b, 'Tiang');
    if (tiang != null) {
      final atas = d._ty(0) - 6;
      c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(162, atas, 16, gy - atas), const Radius.circular(3)), Paint()..color = w(b, tiang).withValues(alpha: .9));
      _lukisTeks(c, 'Tiang${b.terkunci(tiang).isNotEmpty ? ' 🔒' : ''}', 152, gy - 22, 8.5, w: FontWeight.w800, rata: TextAlign.end);
    }

    // akar merambat
    final akar = cariItemDiagram(b, 'Akar Merambat');
    if (akar != null) {
      final jalur = Path()
        ..moveTo(164, gy)..cubicTo(150, gy - 8, 168, gy - 16, 158, gy - 26)
        ..moveTo(176, gy)..cubicTo(190, gy - 10, 172, gy - 18, 182, gy - 30);
      c.drawPath(jalur, Paint()..style = PaintingStyle.stroke..strokeWidth = 2.5..strokeCap = StrokeCap.round..color = w(b, akar));
      _lukisTeks(c, 'Akar${b.terkunci(akar).isNotEmpty ? ' 🔒' : ''}', 196, gy - 6, 8.5, w: FontWeight.w800, rata: TextAlign.start);
    }

    // satu tingkat per penyulang terpilih
    for (var k = 0; k < urut.length; k++) {
      final p = d.gab.papan[urut[k]]!, y = d._ty(k), warnaPny = DiagramTingkat.warnaPenyulang[k % DiagramTingkat.warnaPenyulang.length];
      c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(2, y - 34, 336, DiagramTingkat._jarak - 8), const Radius.circular(8)), Paint()..color = warnaPny.withValues(alpha: .12));
      final travers = cariItemDiagram(p, 'Perlengkapan', kata: 'travers');
      c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(34, y, 272, 9), const Radius.circular(3)), Paint()..color = w(p, travers));
      final topTies = cariItemDiagram(p, 'Perlengkapan', kata: 'top');
      for (final e in DiagramTingkat._x.entries) {
        final x = e.value, iso = cariItemDiagram(p, 'Isolator', fasa: e.key);
        c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x - 8, y - 30, 16, 30), const Radius.circular(5)), Paint()..color = w(p, iso));
        c.drawCircle(Offset(x, y - 22), 6, garis);
        c.drawCircle(Offset(x, y - 9), 6, garis);
        _lukisTeks(c, e.key, x + 16, y - 12, 9, w: FontWeight.w900, warna: _emasTerang, rata: TextAlign.start);
        if (topTies != null) {
          c.drawCircle(Offset(x, y - 33), 3.5, Paint()..color = w(p, topTies));
          c.drawCircle(Offset(x, y - 33), 3.5, Paint()..style = PaintingStyle.stroke..strokeWidth = 1..color = _tintaGelap);
        }
      }
      c.drawCircle(Offset(16, y - 14), 10, Paint()..color = warnaPny);
      _lukisTeks(c, '${k + 1}', 16, y - 10, 11, w: FontWeight.w900, warna: Colors.white);
      _lukisTeks(c, d.ketKanan(urut[k]), 332, y - 36, 9, w: FontWeight.w900, warna: _emasTerang, rata: TextAlign.end);
    }
    _lukisTeks(c, 'R Jalan · S Tengah · T Hutan', 170, gy + 13, 8.5, warna: const Color(0xFF7FA594));
    c.restore();
  }

  @override
  bool shouldRepaint(covariant CustomPainter old) => true;
}
