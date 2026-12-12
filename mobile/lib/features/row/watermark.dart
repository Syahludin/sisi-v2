import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';
import 'package:image/image.dart' as img;

import '../../core/wib.dart';
import '../kamera/stempel_data.dart';
import '../kamera/stempel_gambar.dart';

/// Isi watermark modul -> isi stempel. Label modul (ROW, P0, ...) di kanan judul dan `Label: kode` (kode pekerjaan / eksekusi / P0 / ...) sebagai
/// sub-judul besar satu baris yang tidak boleh turun atau terpotong (blok melebar mengikuti isi), supaya admin langsung tahu foto ini dari modul mana (foto menu Kamera tidak punya keduanya). Baris di bawah jam
/// diringkas per kebutuhan modul: jenis foto, tim, lokasi jaringan, pekerjaan, koordinat. ULP (sudah di judul) dan Waktu (jam besar +
/// tanggal) tidak diulang. Tanpa peta mini; lebar blok boleh lebih besar karena isinya lebih panjang.
DataStempel stempelDari(DataWatermark d) {
  final r = {for (final b in d.baris) b.$1: b.$2};
  String? ada(String k) {
    final v = r[k]?.trim();
    return v == null || v.isEmpty || v == '-' ? null : v;
  }

  final khusus = d.barisKhusus != null;
  final kode = khusus ? ada('No Gardu') : ada(d.labelKode);
  final koordinat = ada('Koordinat');
  final baris = <String>[];
  if (khusus) {
    final bagian = ada('Foto');
    baris.add(bagian == null ? d.judul : '${d.judul} · $bagian');
  } else {
    baris.add(d.judul);
    final tim = ada('Tim'), orang = ada(d.labelSubTim);
    final timBaris = [if (tim != null) 'Tim $tim', if (orang != null) '${d.labelSubTim} $orang'].join(' · ');
    if (timBaris.isNotEmpty) baris.add(timBaris);
    final lokasi = [if (ada('Penyulang') != null) 'Penyulang ${ada('Penyulang')}', if (ada('Section') != null) 'Section ${ada('Section')}'].join(' · ');
    if (lokasi.isNotEmpty) baris.add(lokasi);
    final jenis = ada('Jenis Pekerjaan'), diameter = d.tampilDiameter ? ada('Diameter') : null;
    final kerja = [if (jenis != null) jenis, if (diameter != null) 'Ø $diameter'].join(' · ');
    if (kerja.isNotEmpty) baris.add(kerja);
  }
  baris.add('Koordinat: ${koordinat ?? '-'}');
  return DataStempel(
    unit: d.ulp,
    rincian: kode == null ? '' : '${khusus ? 'No Gardu' : d.labelKode}: $kode',
    waktu: d.waktu,
    namaPetugas: '',
    barisLain: baris,
    denganPeta: false,
    lebarRasio: 0.70,
    satuBaris: true,
    tambahWib: true,
    tagModul: d.modul,
  );
}

/// Isi watermark foto ROW (keputusan 3 Okt 2026, v0.28-v0.29). Urutan baris = urutan tampil.
class DataWatermark {
  const DataWatermark({
    required this.kodeEksekusi,
    required this.ulp,
    required this.tim,
    required this.subTim,
    required this.penyulang,
    required this.section,
    required this.waktu,
    required this.koordinat,
    this.akurasiM,
    required this.diameter,
    required this.jenis,
    required this.slot,
    this.sumber = 'KAMERA',
    this.labelKode = 'Kode Eksekusi',
    this.labelSubTim = 'Sub-Tim',
    this.tampilDiameter = true,
    this.gpsSusulanDetik,
    this.barisKhusus,
    this.judulKhusus,
    this.modul,
  });

  final String kodeEksekusi;
  final String ulp;
  final String tim;
  final String subTim;
  final String? penyulang;
  final String? section;
  final DateTime waktu; // waktu foto diambil
  final String? koordinat; // "lat, lng"
  final double? akurasiM; // ada = koordinat dari GPS saat foto diambil; null = koordinat input form
  final int? diameter;
  final String? jenis;
  final String slot; // label: Sebelum | Pekerjaan | Sesudah
  final String sumber; // KAMERA | GALERI

  /// v0.64.0: watermark P0 Yandal memakai baris yang sama dengan label lain (Kode P0, Petugas, tanpa Diameter).
  /// Default = ROW, isi watermark ROW tidak berubah.
  final String labelKode;
  final String labelSubTim;
  final bool tampilDiameter;

  /// v0.65.2 (P0): titik GPS menyusul N detik sesudah jepret, ditulis di baris Koordinat. null = ROW / fix saat jepret.
  final int? gpsSusulanDetik;

  /// v0.72.0 (BA Gardu): isi baris + judul sendiri (mis. No Gardu, Foto, Waktu, Koordinat). null = baris ROW / P0.
  final List<(String, String)>? barisKhusus;
  final String? judulKhusus;

  /// Modul asal foto (ROW, P0, HARTEK, ...): tampil sebagai label di stempel supaya admin tahu foto ini dari modul mana,
  /// bukan dari menu Kamera. null = tanpa label.
  final String? modul;

  static String _isi(String? v) => (v == null || v.trim().isEmpty) ? '-' : v.trim();

  /// dd/MM/yyyy HH:mm:ss WIB
  static String formatWaktu(DateTime t) {
    final w = Wib.dinding(t);
    String d(int n) => n.toString().padLeft(2, '0');
    return '${d(w.day)}/${d(w.month)}/${w.year} ${d(w.hour)}:${d(w.minute)}:${d(w.second)} WIB';
  }

  String get _koordinat {
    final k = _isi(koordinat);
    if (k == '-') return k;
    final a = akurasiM;
    if (a == null) return '$k (input)';
    final n = gpsSusulanDetik;
    return n == null ? '$k (±${a.toStringAsFixed(0)} m)' : '$k (±${a.toStringAsFixed(0)} m, susulan $n dtk)';
  }

  List<(String, String)> get baris => barisKhusus ?? [
        (labelKode, _isi(kodeEksekusi)),
        ('ULP', _isi(ulp)),
        ('Tim', _isi(tim)),
        (labelSubTim, _isi(subTim)),
        ('Penyulang', _isi(penyulang)),
        ('Section', _isi(section)),
        ('Waktu', formatWaktu(waktu)),
        ('Koordinat', _koordinat),
        if (tampilDiameter) ('Diameter', diameter == null ? '-' : '$diameter cm'),
        ('Jenis Pekerjaan', _isi(jenis)),
        if (sumber == 'GALERI') ('Sumber', 'Galeri (bukan kamera SiSi)'),
      ];

  String get judul => judulKhusus ?? 'Foto $slot';

  /// Tanda isi watermark. Beda = foto perlu dirender ulang dari file asli (mis. kode / diameter berubah).
  String get tanda => [judul, modul ?? '', ...baris.map((b) => '${b.$1}=${b.$2}')].join('|');

  DataWatermark copyWith({DateTime? waktu, String? koordinat, double? akurasiM, bool hapusAkurasi = false, String? sumber}) => DataWatermark(
        kodeEksekusi: kodeEksekusi,
        ulp: ulp,
        tim: tim,
        subTim: subTim,
        penyulang: penyulang,
        section: section,
        waktu: waktu ?? this.waktu,
        koordinat: koordinat ?? this.koordinat,
        akurasiM: hapusAkurasi ? null : (akurasiM ?? this.akurasiM),
        diameter: diameter,
        jenis: jenis,
        slot: slot,
        sumber: sumber ?? this.sumber,
        labelKode: labelKode,
        labelSubTim: labelSubTim,
        tampilDiameter: tampilDiameter,
        gpsSusulanDetik: gpsSusulanDetik,
        barisKhusus: barisKhusus,
        judulKhusus: judulKhusus,
        modul: modul,
      );
}

/// Watermark dibakar ke foto di HP dengan gaya stempel SiSi (satu penggambar dengan kamera bebas, `kamera/stempel_gambar.dart`):
/// blok kiri bawah (logo PLN, ULP, jenis foto, jam, baris isi modul), logo SiSi di kanan atas. Foto diperkecil ke sisi terpanjang 1600 px.
class Watermark {
  Watermark._();

  static const String logoSisi = 'assets/images/logo-sisi.png';
  static const String logoPln = 'assets/images/logo-pln.png';
  static const int sisiMaks = 1600;
  static const int kualitas = 85;

  static Future<ui.Image> _decode(Uint8List b) async {
    final codec = await ui.instantiateImageCodec(b);
    final f = await codec.getNextFrame();
    codec.dispose();
    return f.image;
  }

  /// Lebar >= tinggi setelah orientasi EXIF diterapkan decoder.
  static Future<bool> landscape(Uint8List jpeg) async {
    final i = await _decode(jpeg);
    final ok = i.width >= i.height;
    i.dispose();
    return ok;
  }

  /// Foto diperkecil (sisi terpanjang 1600) tanpa watermark, untuk disimpan sebagai file asli.
  static Future<Uint8List> perkecil(Uint8List jpeg) => _render(jpeg, null, 90);

  /// Foto + watermark -> JPEG baru (kualitas 85). Foto asli tidak diubah.
  static Future<Uint8List> pasang(Uint8List jpeg, DataWatermark d) => _render(jpeg, d, kualitas);

  static Future<Uint8List> _render(Uint8List jpeg, DataWatermark? d, int q) =>
      renderDengan(jpeg, (c, lebar, tinggi) async {
        if (d != null) await gambarStempel(c, lebar, tinggi, stempelDari(d));
      }, q);

  /// Dekode + perkecil (sisi terpanjang 1600) + [gambar] di atas foto + encode JPEG. Dipakai juga stempel kamera.
  static Future<Uint8List> renderDengan(Uint8List jpeg, Future<void> Function(Canvas, double, double) gambar, int q) async {
    final foto = await _decode(jpeg);
    final terpanjang = foto.width > foto.height ? foto.width : foto.height;
    final k = terpanjang > sisiMaks ? sisiMaks / terpanjang : 1.0;
    final pw = (foto.width * k).round(), ph = (foto.height * k).round();
    final lebar = pw.toDouble(), tinggi = ph.toDouble();
    final rec = ui.PictureRecorder();
    final c = Canvas(rec);
    c.drawImageRect(foto, Rect.fromLTWH(0, 0, foto.width.toDouble(), foto.height.toDouble()), Rect.fromLTWH(0, 0, lebar, tinggi),
        Paint()..filterQuality = FilterQuality.high);
    await gambar(c, lebar, tinggi);
    final hasil = await rec.endRecording().toImage(pw, ph);
    final data = await hasil.toByteData(format: ui.ImageByteFormat.rawRgba);
    foto.dispose();
    hasil.dispose();
    if (data == null) throw StateError('watermark: gagal membaca piksel');
    return compute(_keJpeg, (data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes), pw, ph, q));
  }
}

Uint8List _keJpeg((Uint8List, int, int, int) a) {
  final px = Uint8List.fromList(a.$1); // salinan rapat (offset 0) supaya aman dibaca sebagai buffer
  final gambar = img.Image.fromBytes(width: a.$2, height: a.$3, bytes: px.buffer, numChannels: 4, order: img.ChannelOrder.rgba);
  return img.encodeJpg(gambar, quality: a.$4);
}
