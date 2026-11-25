import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart';
import 'package:flutter/services.dart' show rootBundle;

import '../row/watermark.dart';
import 'stempel_data.dart';

/// Tata letak stempel: ukuran isi turun dari satuan [u] = huruf / 18; blok menyesuaikan isi (lihat [hitungTataLetak]).
/// Murni (hanya Rect), supaya bisa diuji tanpa kanvas.
class TataLetakStempel {
  const TataLetakStempel({
    required this.peta,
    required this.merek,
    required this.blok,
    required this.huruf,
    required this.lanskap,
    required this.barisSub,
  });

  final Rect peta;
  final Rect merek;
  final Rect blok;

  /// Ukuran huruf judul unit (px); ukuran lain = kelipatannya.
  final double huruf;
  final bool lanskap;

  /// Jumlah baris sub-judul (rincian) yang dialokasikan; sisanya dipotong dengan "…".
  final int barisSub;

  /// Satuan dasar: 1.0 = ukuran pada mockup lanskap 640 px (judul 18 px).
  double get u => huruf / 18;
}

// Tinggi blok dalam satuan u (lihat urutan gambar di bawah).
const double _hLogo = 54, _hJudul = 18 * 1.2, _hSub = 17 * 1.2;

/// [baris] = baris sub-judul (rincian), [isi] = jumlah baris isi di bawah jam (3 pada kamera bebas, lebih banyak pada foto modul).
double _tinggiBlokU(int baris, int isi) =>
    6 + 6 + 3 + 12 + 2 + 46 + 6 + isi * (13 * 1.3) + (isi - 1) * 5 + 12 + math.max(_hLogo, _hJudul + _hSub * math.max(baris, 1));

/// Perkiraan jumlah baris sub-judul: bungkus kata, lebar huruf rata-rata 0.58 em (tebal).
int _perkirakanBaris(String? teks, double lebarU) {
  if (teks == null) return 0;
  final cpl = math.max(1, (lebarU / (17 * 0.58)).floor());
  var baris = 1, isi = 0;
  for (final kata in teks.split(RegExp(r'\s+')).where((k) => k.isNotEmpty)) {
    var sisa = kata.length;
    if (isi > 0 && isi + 1 + sisa <= cpl) {
      isi += 1 + sisa;
      continue;
    }
    if (isi > 0) baris++;
    while (sisa > cpl) {
      baris++;
      sisa -= cpl;
    }
    isi = sisa;
  }
  return baris;
}

/// Batas blok stempel (potret 48% x 40%, diukur dari foto Timemark; lanskap 40% x 36%).
double rasioLebarBlok(bool lanskap) => lanskap ? 0.40 : 0.48;
double rasioTinggiBlok(bool lanskap) => lanskap ? 0.36 : 0.40;

/// Blok mengikuti isi. Potret: lebar tetap, tinggi sesuai isi (paling tinggi batas). Lanskap: huruf mengikuti tinggi
/// satu baris rincian, rincian yang panjang turun ke bawah (tinggi menyesuaikan, paling tinggi 55% foto) dan lebar
/// sesuai isi (paling lebar batas). Sisi yang fleksibel tidak menyisakan ruang kosong berlebih.
TataLetakStempel hitungTataLetak(double lebar, double tinggi, DataStempel d) {
  final lanskap = lebar >= tinggi; // persegi = lanskap
  final isi = d.baris.length;
  final banyak = isi > 3; // foto modul: banyak baris, blok boleh lebih tinggi
  final lebarMaks = lebar * (lanskap ? (d.lebarRasio ?? rasioLebarBlok(lanskap)) : (d.satuBaris ? 0.85 : (d.lebarRasio ?? rasioLebarBlok(lanskap))));
  final tinggiMaks = tinggi * (lanskap || banyak ? 0.55 : rasioTinggiBlok(false));
  final sisiPeta = lebar * (lanskap ? 0.15 : 0.27);
  final tepi = lebar * 0.02;
  // Mockup: blok 243 px = judul 18 px. u tidak boleh membuat isi lebih lebar dari lebarMaks atau lebih tinggi dari tinggiMaks.
  final uLebar = lebarMaks / 243;
  // Lanskap: huruf dari tinggi acuan (satu baris rincian = 36% tinggi foto); rincian panjang menambah baris, bukan mengecilkan huruf.
  final uAcuan = lanskap ? tinggi * (banyak ? 0.50 : rasioTinggiBlok(true)) / _tinggiBlokU(1, isi) : double.infinity;
  final u0 = math.min(uLebar, uAcuan);
  var n = d.satuBaris ? 1 : _perkirakanBaris(d.subJudul, lebarMaks / u0 - (12 + _hLogo + 10 + 12));
  // Pertahankan baris sub-judul dengan mengecilkan huruf sedikit (paling banyak 10%); bila masih tinggi, kurangi baris.
  while (n > 1 && tinggiMaks / _tinggiBlokU(n, isi) < u0 * 0.9) {
    n--;
  }
  var u = math.min(u0, tinggiMaks / _tinggiBlokU(n, isi));
  // Satu baris penuh: lebar isi berbanding lurus dengan u, jadi u dikecilkan bila isi (kode, tim, koordinat) lebih lebar dari batas.
  if (d.satuBaris) {
    final alami1 = _susunIsi(d, 1, 1, 100000).lebarAlami;
    if (alami1 * u > lebarMaks) u = lebarMaks / alami1;
  }
  final tinggiBlok = _tinggiBlokU(n, isi) * u;
  final lebarBlok = lanskap || d.satuBaris ? math.min(lebarMaks, _susunIsi(d, u, n, lebarMaks).lebarAlami) : lebarMaks;
  return TataLetakStempel(
    peta: Rect.fromLTWH(tepi, tepi, sisiPeta, sisiPeta),
    merek: Rect.fromLTWH(lebar - tepi - 110 * _skalaMerek * u, tepi, 110 * _skalaMerek * u, 34 * _skalaMerek * u),
    blok: Rect.fromLTWH(0, tinggi - tinggiBlok, lebarBlok, tinggiBlok),
    huruf: 18 * u,
    lanskap: lanskap,
    barisSub: n,
  );
}

/// Logo + tulisan SiSi di kanan atas, diperbesar dibanding satuan dasar agar terbaca.
const double _skalaMerek = 1.7;

const _limau = Color(0xFFB6F03C);
const _kuningSisi = Color(0xFFFFD23F);
const _kuningPln = Color(0xFFFDE000);
const _biru = Color(0xFF1A73E8);

final Map<String, ui.Image> _aset = {};

Future<ui.Image?> _muat(String path) async {
  final ada = _aset[path];
  if (ada != null) return ada;
  try {
    final data = await rootBundle.load(path);
    final codec = await ui.instantiateImageCodec(data.buffer.asUint8List());
    final f = await codec.getNextFrame();
    codec.dispose();
    return _aset[path] = f.image;
  } catch (_) {
    return null; // logo tidak ada: stempel tetap jalan tanpa logo
  }
}

TextPainter _teks(String s, double ukuran,
    {FontWeight berat = FontWeight.w600,
    Color warna = const Color(0xFFFFFFFF),
    double tinggiBaris = 1.2,
    double spasi = 0,
    int? maxBaris,
    double maks = double.infinity,
    List<Shadow>? bayang}) {
  final tp = TextPainter(
    text: TextSpan(
      text: s,
      style: TextStyle(color: warna, fontSize: ukuran, fontWeight: berat, height: tinggiBaris, letterSpacing: spasi, shadows: bayang),
    ),
    textDirection: TextDirection.ltr,
    maxLines: maxBaris,
    ellipsis: maxBaris == null ? null : '…',
    textWidthBasis: TextWidthBasis.longestLine,
  );
  tp.layout(maxWidth: maks < 1 ? 1 : maks);
  return tp;
}

/// Satu-satunya penggambar stempel: dipakai pratinjau langsung dan foto hasil.
Future<void> gambarStempel(Canvas c, double lebar, double tinggi, DataStempel d, {ui.Image? peta}) async {
  final t = hitungTataLetak(lebar, tinggi, d);
  final u = t.u;
  final sisi = await _muat(Watermark.logoSisi);
  final pln = await _muat(Watermark.logoPln);

  if (d.denganPeta) _gambarPeta(c, t.peta, peta, u);
  _gambarMerek(c, t.merek, sisi, u);
  _gambarBlok(c, t, d, pln);
}

void _gambarPeta(Canvas c, Rect kotak, ui.Image? peta, double u) {
  final bingkai = kotak.width * 0.022;
  final rr = RRect.fromRectAndRadius(kotak, Radius.circular(10 * u));
  c.save();
  c.clipRRect(rr);
  if (peta != null) {
    c.drawImageRect(peta, Rect.fromLTWH(0, 0, peta.width.toDouble(), peta.height.toDouble()), kotak, Paint()..filterQuality = FilterQuality.high);
  } else {
    c.drawRect(kotak, Paint()..color = const Color(0xFFD9DCDF));
  }
  // penanda biru di tengah
  final pusat = kotak.center;
  final r = kotak.width * 0.06;
  c.drawCircle(pusat, r, Paint()..color = _biru);
  c.drawCircle(
      pusat,
      r,
      Paint()
        ..color = const Color(0xFFFFFFFF)
        ..style = PaintingStyle.stroke
        ..strokeWidth = bingkai);
  // atribusi OSM di pojok kanan-bawah kotak
  final at = _teks('© OpenStreetMap contributors', kotak.width * 0.05,
      berat: FontWeight.w500, warna: const Color(0xFF333333), maxBaris: 1, maks: kotak.width - bingkai * 2);
  final pad = kotak.width * 0.012;
  final lat =
      Rect.fromLTWH(kotak.right - bingkai - at.width - pad * 2, kotak.bottom - bingkai - at.height - pad, at.width + pad * 2, at.height + pad);
  c.drawRect(lat, Paint()..color = const Color(0xB3FFFFFF));
  at.paint(c, Offset(lat.left + pad, lat.top + pad / 2));
  c.restore();
  // bingkai putih
  c.drawRRect(
      rr.deflate(bingkai / 2),
      Paint()
        ..color = const Color(0xFFFFFFFF)
        ..style = PaintingStyle.stroke
        ..strokeWidth = bingkai);
}

void _gambarMerek(Canvas c, Rect kotak, ui.Image? logo, double u0) {
  final u = u0 * _skalaMerek;
  const bayang = [Shadow(color: Color(0x99000000), blurRadius: 3, offset: Offset(1, 1))];
  final nama = _teks('SiSi', 22 * u, berat: FontWeight.w800, warna: _kuningSisi, bayang: bayang);
  final chip = Rect.fromLTWH(kotak.right - nama.width - 8 * u - 34 * u, kotak.top, 34 * u, 34 * u);
  c.drawRRect(RRect.fromRectAndRadius(chip, Radius.circular(8 * u)), Paint()..color = const Color(0xFFFFFFFF));
  if (logo != null) {
    c.drawImageRect(
        logo, Rect.fromLTWH(0, 0, logo.width.toDouble(), logo.height.toDouble()), chip.deflate(2 * u), Paint()..filterQuality = FilterQuality.high);
  }
  nama.paint(c, Offset(kotak.right - nama.width, chip.top + (34 * u - nama.height) / 2));
}

const double _lebarTanda = 9, _jarakTanda = 8; // petak kilat penanda baris

/// Isi blok yang sudah diukur pada skala [u] dan lebar blok tertentu.
class _IsiBlok {
  _IsiBlok(this.judul, this.sub, this.jam, this.hari, this.tgl, this.baris, this.panah, this.tag, this.lebarAlami);
  final TextPainter judul, jam, hari, tgl, panah;
  final TextPainter? sub, tag;
  final List<TextPainter> baris;

  /// Lebar terkecil yang memuat semua isi tanpa terpotong.
  final double lebarAlami;
}

_IsiBlok _susunIsi(DataStempel d, double u, int barisSub, double lebarBlok) {
  final xIsi = 12 * u;
  final lebarTeks = lebarBlok - (12 + _hLogo + 10 + 12) * u;
  final tagTeks = d.tagModul?.trim() ?? '';
  final tag = tagTeks.isEmpty ? null : _teks(tagTeks.toUpperCase(), 11 * u, berat: FontWeight.w900, warna: const Color(0xFF12210A), maxBaris: 1, maks: lebarTeks * 0.45);
  final lebarTag = tag == null ? 0.0 : tag.width + 12 * u + 8 * u;
  final judul = _teks(d.judul, 18 * u, berat: FontWeight.w800, warna: _limau, maxBaris: 1, maks: lebarTeks - lebarTag);
  final subTeks = d.subJudul;
  final sub = subTeks == null ? null : _teks(subTeks, 17 * u, berat: FontWeight.w800, maxBaris: barisSub, maks: lebarTeks);
  final jam = _teks(d.jam, 46 * u, berat: FontWeight.w700, warna: _limau, tinggiBaris: 1, spasi: -1 * u);
  final sisaTanggal = lebarBlok - xIsi - jam.width - 8 * u - 12 * u;
  var ukTgl = 15.0;
  var tgl = _teks(d.tanggal, ukTgl * u, maxBaris: 1, maks: sisaTanggal);
  while (tgl.didExceedMaxLines && ukTgl > 10) {
    ukTgl -= 1; // mengecil dulu daripada terpotong
    tgl = _teks(d.tanggal, ukTgl * u, maxBaris: 1, maks: sisaTanggal);
  }
  final hari = _teks(d.hari, ukTgl * u, maxBaris: 1, maks: sisaTanggal);
  final lebarBaris = lebarBlok - (12 + _lebarTanda + _jarakTanda + 12) * u;
  final baris = d.baris.map((s) => _teks(s, 13 * u, tinggiBaris: 1.3, maxBaris: 1, maks: lebarBaris)).toList();
  final panah = _teks('>' * 80, 10 * u, warna: const Color(0xFF9AA89F), spasi: -1 * u, maxBaris: 1);

  final kepala = xIsi + (_hLogo + 10) * u + math.max(judul.width + lebarTag, sub?.width ?? 0) + 12 * u;
  final waktu = xIsi + jam.width + 8 * u + math.max(hari.width, tgl.width) + 12 * u;
  final rincian = (12 + _lebarTanda + _jarakTanda) * u + baris.fold<double>(0, (a, b) => math.max(a, b.width)) + 12 * u;
  // sedikit kelonggaran agar pembulatan tidak memotong teks yang tepat muat
  final alami = math.max(kepala, math.max(waktu, rincian)) + 2 * u;
  return _IsiBlok(judul, sub, jam, hari, tgl, baris, panah, tag, alami);
}

/// Kilat kecil (penanda baris), kotak 9u x 13u mulai dari [o].
Path _kilat(Offset o, double u) {
  const titik = [(0.62, 0.0), (0.08, 0.58), (0.46, 0.58), (0.30, 1.0), (0.92, 0.36), (0.52, 0.36)];
  final w = _lebarTanda * u, h = 13 * u;
  return Path()..addPolygon([for (final (x, y) in titik) Offset(o.dx + x * w, o.dy + y * h)], true);
}

/// Denyut listrik: garis datar dengan lonjakan berulang (pengganti deretan panah), terpotong pada [kotak].
void _gambarDenyut(Canvas c, Rect kotak, double u) {
  const pola = [(0.0, 0.0), (8.0, 0.0), (10.0, -4.0), (13.0, 5.0), (16.0, -6.0), (18.0, 0.0), (28.0, 0.0)];
  final p = Path()..moveTo(kotak.left, kotak.center.dy);
  for (var x0 = 12 * u; x0 < kotak.width + 28 * u; x0 += 28 * u) {
    for (final (dx, dy) in pola) {
      p.lineTo(kotak.left + x0 + dx * u, kotak.center.dy + dy * u);
    }
  }
  c.save();
  c.clipRect(kotak);
  c.drawPath(
      p,
      Paint()
        ..color = _limau.withValues(alpha: 0.8)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5 * u
        ..strokeJoin = StrokeJoin.round);
  c.restore();
}

void _gambarBlok(Canvas c, TataLetakStempel t, DataStempel d, ui.Image? pln) {
  final u = t.u;
  final blok = t.blok;
  final lebarBlok = blok.width;
  final xIsi = 12 * u;
  final isi = _susunIsi(d, u, t.barisSub, lebarBlok);
  final (judul, sub, jam, hari, tgl, baris, panah) = (isi.judul, isi.sub, isi.jam, isi.hari, isi.tgl, isi.baris, isi.panah);
  final tag = isi.tag;

  final tinggiKepala = math.max(_hLogo * u, judul.height + (sub?.height ?? 0));
  final tinggiIsi = (6 + 6 + 3 + 2 + 6 + 12 + 2 * 5) * u + tinggiKepala + panah.height + jam.height + baris.fold<double>(0, (a, b) => a + b.height);
  final ruang = math.max(0.0, (blok.height - tinggiIsi) / 2);

  // Papan gelap dengan sudut kanan-atas terpotong (seperti pelat peralatan) dan garis kuning PLN di tepi kiri.
  final potong = 14 * u;
  final papan = Path()
    ..moveTo(blok.left, blok.top)
    ..lineTo(blok.right - potong, blok.top)
    ..lineTo(blok.right, blok.top + potong)
    ..lineTo(blok.right, blok.bottom)
    ..lineTo(blok.left, blok.bottom)
    ..close();
  c.drawPath(papan, Paint()..shader = ui.Gradient.linear(Offset(blok.left, 0), Offset(blok.right, 0), const [Color(0x80000000), Color(0x57000000)]));
  c.drawRect(Rect.fromLTWH(blok.left, blok.top, 4 * u, blok.height), Paint()..color = _kuningPln);

  var y = blok.top + ruang + 6 * u;
  // logo PLN: hanya kotak kuning di bagian atas (tanpa tulisan PLN di bawahnya)
  final kotakLogo = Rect.fromLTWH(xIsi, y + (tinggiKepala - _hLogo * u) / 2, _hLogo * u, _hLogo * u);
  c.drawRect(kotakLogo, Paint()..color = _kuningPln);
  if (pln != null) {
    final w = pln.width.toDouble();
    c.drawImageRect(pln, Rect.fromLTWH(0, 0, w, w), kotakLogo, Paint()..filterQuality = FilterQuality.high);
  }
  final xTeks = xIsi + _hLogo * u + 10 * u;
  final tTeks = judul.height + (sub?.height ?? 0);
  final yTeks = y + (tinggiKepala - tTeks) / 2;
  judul.paint(c, Offset(xTeks, yTeks));
  if (tag != null) {
    // label modul: kapsul limau di ujung kanan baris judul
    final kapsul = Rect.fromLTWH(blok.right - 12 * u - tag.width - 12 * u, yTeks + (judul.height - tag.height - 4 * u) / 2, tag.width + 12 * u, tag.height + 4 * u);
    c.drawRRect(RRect.fromRectAndRadius(kapsul, Radius.circular(7 * u)), Paint()..color = _limau);
    tag.paint(c, Offset(kapsul.left + 6 * u, kapsul.top + 2 * u));
  }
  sub?.paint(c, Offset(xTeks, yTeks + judul.height));
  y += tinggiKepala + 6 * u;

  c.drawRect(Rect.fromLTWH(blok.left, y, lebarBlok, 3 * u), Paint()..color = _limau);
  y += 3 * u;
  _gambarDenyut(c, Rect.fromLTWH(blok.left, y, lebarBlok, panah.height), u);
  y += panah.height + 2 * u;

  jam.paint(c, Offset(xIsi, y));
  final xTgl = xIsi + jam.width + 8 * u;
  final yTgl = y + (jam.height - hari.height - tgl.height) / 2;
  hari.paint(c, Offset(xTgl, yTgl));
  tgl.paint(c, Offset(xTgl, yTgl + hari.height));
  y += jam.height + 6 * u;

  for (final b in baris) {
    c.drawPath(_kilat(Offset(xIsi, y + 2 * u), u), Paint()..color = _limau);
    b.paint(c, Offset(xIsi + (_lebarTanda + _jarakTanda) * u, y));
    y += b.height + 5 * u;
  }
}

/// Foto + stempel -> JPEG baru (kualitas 85, sisi terpanjang <= 1600). Foto asli tidak diubah.
Future<Uint8List> pasangStempel(Uint8List jpeg, DataStempel d, {ui.Image? peta}) =>
    Watermark.renderDengan(jpeg, (c, lebar, tinggi) => gambarStempel(c, lebar, tinggi, d, peta: peta), Watermark.kualitas);
