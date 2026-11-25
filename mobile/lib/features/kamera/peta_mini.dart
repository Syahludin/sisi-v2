import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:http/http.dart' as http;
import '../../core/peta_tile.dart';

/// Peta mini untuk stempel foto (24 Nov 2026). Mengikuti kebijakan tile OSM: User-Agent asli, cache sesuai header
/// (atau >= 7 hari), tanpa header no-cache, tanpa prefetch, hanya kepingan yang benar-benar dipakai.

class Keping {
  const Keping(this.z, this.x, this.y);
  final int z, x, y;
  @override
  bool operator ==(Object other) => other is Keping && other.z == z && other.x == x && other.y == y;
  @override
  int get hashCode => Object.hash(z, x, y);
  @override
  String toString() => '$z/$x/$y';
}

class RencanaPeta {
  const RencanaPeta(this.keping, this.ofsetX, this.ofsetY);

  /// 4 kepingan 2x2, berurutan baris (kiri-atas, kanan-atas, kiri-bawah, kanan-bawah).
  final List<Keping> keping;

  /// Pojok kiri-atas potongan 256x256 yang berpusat di titik, dalam kanvas gabungan 512x512.
  final int ofsetX, ofsetY;
}

/// Web Mercator standar. Lintang dijepit ke +-85.0511; bujur ke-ujung dibungkus; tak ada indeks di luar rentang.
RencanaPeta rencanaPeta(double lat, double lng, {int z = 17}) {
  final n = 1 << z;
  final la = lat.isNaN ? 0.0 : lat.clamp(-85.0511287798, 85.0511287798).toDouble();
  final lo = lng.isNaN ? 0.0 : lng.clamp(-180.0, 180.0).toDouble();
  final px = (lo + 180) / 360 * n * 256;
  final r = la * math.pi / 180;
  final py = (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n * 256;
  final x0 = ((px - 128) / 256).floor();
  var y0 = ((py - 128) / 256).floor();
  y0 = y0.clamp(0, n - 2);
  int bungkus(int v) => ((v % n) + n) % n;
  final ox = (px - 128 - x0 * 256).round().clamp(0, 256);
  final oy = (py - 128 - y0 * 256).round().clamp(0, 256);
  return RencanaPeta([
    Keping(z, bungkus(x0), y0),
    Keping(z, bungkus(x0 + 1), y0),
    Keping(z, bungkus(x0), y0 + 1),
    Keping(z, bungkus(x0 + 1), y0 + 1),
  ], ox, oy);
}

class CacheIsi {
  const CacheIsi(this.bytes, this.kedaluwarsa, this.etag);
  final Uint8List bytes;
  final bool kedaluwarsa;
  final String? etag;
}

/// Cache berkas: `<dir>/<z>/<x>_<y>.png` + `.meta` (JSON: kedaluwarsa epoch ms, etag).
class CacheKeping {
  CacheKeping(this.dir, {DateTime Function()? sekarang}) : _sekarang = sekarang ?? DateTime.now;
  final Directory dir;
  final DateTime Function() _sekarang;

  static const _tandaPng = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

  File _png(Keping k) => File('${dir.path}${Platform.pathSeparator}${k.z}${Platform.pathSeparator}${k.x}_${k.y}.png');
  File _meta(Keping k) => File('${_png(k).path}.meta');

  static bool _pngValid(Uint8List b) {
    if (b.length < 20) return false;
    for (var i = 0; i < 8; i++) {
      if (b[i] != _tandaPng[i]) return false;
    }
    // Penutup PNG: kepingan IEND (4 byte nama) + CRC 4 byte di ujung berkas; berkas terpotong tidak punya.
    const iend = [0x49, 0x45, 0x4E, 0x44];
    for (var i = 0; i < 4; i++) {
      if (b[b.length - 8 + i] != iend[i]) return false;
    }
    return true;
  }

  Future<CacheIsi?> baca(Keping k) async {
    try {
      final f = _png(k);
      if (!await f.exists()) return null;
      final b = await f.readAsBytes();
      if (!_pngValid(b)) {
        await hapus(k);
        return null;
      }
      var exp = 0;
      String? etag;
      try {
        final m = jsonDecode(await _meta(k).readAsString());
        if (m is Map) {
          exp = (m['kedaluwarsa'] as num?)?.toInt() ?? 0;
          etag = m['etag'] as String?;
        }
      } catch (_) {/* tanpa meta = dianggap kedaluwarsa */}
      return CacheIsi(b, _sekarang().millisecondsSinceEpoch >= exp, etag);
    } catch (_) {
      return null;
    }
  }

  Future<void> tulis(Keping k, Uint8List b, {Duration? umur, String? etag}) async {
    final f = _png(k);
    await f.parent.create(recursive: true);
    final exp = _sekarang().add(umur ?? const Duration(days: 7)).millisecondsSinceEpoch;
    // Atomik: tulis ke berkas sementara lalu rename, agar berkas terpotong tidak pernah jadi entri cache.
    final tm = File('${_meta(k).path}.tmp');
    await tm.writeAsString(jsonEncode({'kedaluwarsa': exp, 'etag': etag}), flush: true);
    await tm.rename(_meta(k).path);
    final tp = File('${f.path}.tmp');
    await tp.writeAsBytes(b, flush: true);
    await tp.rename(f.path);
  }

  /// Buang entri (berkas rusak / tidak bisa didekode) agar diminta ulang.
  Future<void> hapus(Keping k) async {
    for (final f in [_png(k), _meta(k)]) {
      try {
        if (await f.exists()) await f.delete();
      } catch (_) {}
    }
  }
}

class PengambilPeta {
  PengambilPeta({
    required this.klien,
    this.urlTemplate = PetaTile.urlOsm,
    this.urlDari,
    this.agen = '',
    this.agenDari,
    required this.cache,
    this.batas = const Duration(seconds: 6),
    DateTime Function()? sekarang,
    Future<ui.Image> Function(Uint8List)? dekode,
  })  : _sekarang = sekarang ?? DateTime.now,
        _dekode = dekode ?? _dekodeBawaan;

  final http.Client klien;
  final String urlTemplate;

  /// Bila diisi, dibaca tiap permintaan (alamat dari server bisa berubah tanpa membuat ulang pengambil).
  final String Function()? urlDari;
  final String Function()? agenDari;
  final String agen;
  final CacheKeping cache;
  final Duration batas;
  final DateTime Function() _sekarang;
  final Future<ui.Image> Function(Uint8List) _dekode;

  static const _jeda = Duration(minutes: 10);
  static const _umurBawaan = Duration(days: 7);

  DateTime? _jedaSampai;
  final Map<Keping, Future<Uint8List?>> _berjalan = {};

  bool get _dalamJeda => _jedaSampai != null && _sekarang().isBefore(_jedaSampai!);
  void _mulaiJeda() => _jedaSampai = _sekarang().add(_jeda);

  /// Peta 256x256 berpusat di titik; null = tanpa peta. Tidak pernah melempar dan kembali dalam [batas].
  Future<ui.Image?> petaMini(double lat, double lng) async {
    try {
      // Satu tenggat [batas] untuk seluruh proses (ambil + dekode + gabung).
      return await _susun(lat, lng).timeout(batas);
    } on TimeoutException {
      // Batas waktu habis: hentikan permintaan baru agar tidak membanjiri server.
      _mulaiJeda();
      return null;
    } catch (_) {
      return null; // galat lokal (dekode / gabung) bukan salah server: tanpa jeda
    }
  }

  Future<ui.Image?> _susun(double lat, double lng) async {
    final rencana = rencanaPeta(lat, lng);
    final bytes = await Future.wait(rencana.keping.map(_ambil));
    if (bytes.any((b) => b == null)) return null;
    return _gabung(rencana, bytes.cast<Uint8List>());
  }

  static Future<ui.Image> _dekodeBawaan(Uint8List b) async {
    final c = await ui.instantiateImageCodec(b);
    try {
      return (await c.getNextFrame()).image;
    } finally {
      c.dispose();
    }
  }

  /// Bisa didekode? (gambar langsung dibuang)
  Future<bool> _sah(Uint8List b) async {
    try {
      (await _dekode(b)).dispose();
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<Uint8List?> _ambil(Keping k) {
    final ada = _berjalan[k];
    if (ada != null) return ada;
    final f = _ambilBaru(k).whenComplete(() {
      _berjalan.remove(k); // blok, bukan ekspresi: whenComplete menunggu Future yang dikembalikan
    });
    _berjalan[k] = f;
    return f;
  }

  Future<Uint8List?> _ambilBaru(Keping k) async {
    try {
      var lama = await cache.baca(k);
      if (lama != null && !await _sah(lama.bytes)) {
        await cache.hapus(k);
        lama = null;
      }
      if (lama != null && !lama.kedaluwarsa) return lama.bytes;
      if (_dalamJeda) return null;

      final url = (urlDari?.call() ?? urlTemplate).replaceAll('{z}', '${k.z}').replaceAll('{x}', '${k.x}').replaceAll('{y}', '${k.y}');
      final h = <String, String>{'User-Agent': agenDari?.call() ?? agen};
      if (lama?.etag != null) h['If-None-Match'] = lama!.etag!;
      final r = await klien.get(Uri.parse(url), headers: h).timeout(batas);

      if (r.statusCode == 304 && lama != null) {
        await _simpan(k, lama.bytes, _umur(r.headers), lama.etag);
        return lama.bytes;
      }
      if (r.statusCode == 200) {
        // Jawaban 200 yang bukan PNG utuh (portal tawanan, terpotong) tidak dicache dan bukan alasan jeda.
        if (!CacheKeping._pngValid(r.bodyBytes) || !await _sah(r.bodyBytes)) return null;
        await _simpan(k, r.bodyBytes, _umur(r.headers), r.headers['etag']);
        return r.bodyBytes;
      }
      _mulaiJeda(); // 403 / 429 / selain itu
      return null;
    } catch (_) {
      _mulaiJeda();
      return null;
    }
  }

  Future<void> _simpan(Keping k, Uint8List b, Duration umur, String? etag) async {
    try {
      await cache.tulis(k, b, umur: umur, etag: etag);
    } catch (_) {/* disk penuh: peta tetap dipakai */}
  }

  /// max-age dari server (kebijakan OSM: cache sesuai header); tanpa header = 7 hari.
  static Duration _umur(Map<String, String> h) {
    final cc = h['cache-control'];
    if (cc != null) {
      final m = RegExp(r'max-age\s*=\s*(\d+)').firstMatch(cc);
      if (m != null) {
        const maks = 30 * 24 * 3600;
        final n = int.tryParse(m.group(1)!) ?? maks; // angka terlalu besar -> dibatasi
        return Duration(seconds: n > maks ? maks : n);
      }
    }
    return _umurBawaan;
  }

  Future<ui.Image> _gabung(RencanaPeta r, List<Uint8List> b) async {
    final gambar = <ui.Image>[];
    try {
      for (final x in b) {
        gambar.add(await _dekode(x));
      }
      final rec = ui.PictureRecorder();
      final cv = ui.Canvas(rec, const ui.Rect.fromLTWH(0, 0, 256, 256));
      final p = ui.Paint()..filterQuality = ui.FilterQuality.medium;
      for (var i = 0; i < 4; i++) {
        final im = gambar[i];
        final dx = (i % 2) * 256.0 - r.ofsetX;
        final dy = (i ~/ 2) * 256.0 - r.ofsetY;
        cv.drawImageRect(
          im,
          ui.Rect.fromLTWH(0, 0, im.width.toDouble(), im.height.toDouble()),
          ui.Rect.fromLTWH(dx, dy, 256, 256),
          p,
        );
      }
      final pic = rec.endRecording();
      final hasil = await pic.toImage(256, 256);
      pic.dispose();
      return hasil;
    } finally {
      for (final im in gambar) {
        im.dispose();
      }
    }
  }
}
