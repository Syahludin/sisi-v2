import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;
import 'package:image/image.dart' as img;
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart';

/// Peta Offline Pulau Bangka (10 Des 2026, rancangan docs/superpowers/specs/2026-12-10-peta-offline-bangka-design.md).
///
/// Paket peta = berkas MBTiles (SQLite, baris TMS) per lapisan: `osm` (peta jalan, zoom s.d. 16) dan `satelit`
/// (Sentinel-2 2016, zoom s.d. 14). K9: saat ada sinyal peta tetap online seperti biasa; tile lokal dipakai bila
/// tile online gagal. Sesudah satu kegagalan, HP dianggap offline 60 detik supaya tiap tile tidak menunggu jaringan.
/// Zoom di atas batas paket = potongan tile induk yang diperbesar (overzoom).

/// Pembaca satu tile mentah dari paket: (z, x, yTms) -> bytes / null.
typedef BacaTileMentah = Future<Uint8List?> Function(int z, int x, int yTms);

/// Satu lapisan paket lokal.
class PaketPetaLokal {
  PaketPetaLokal({required this.baca, required this.zoomMaks, this.zoomMin = 0});

  final BacaTileMentah baca;
  final int zoomMaks, zoomMin;

  /// Tile XYZ (y dari atas). Di atas [zoomMaks] dipotong dari tile induk lalu diperbesar ke 256 px.
  Future<Uint8List?> tile(int z, int x, int y) async {
    if (z < zoomMin) return null;
    if (z <= zoomMaks) return baca(z, x, (1 << z) - 1 - y);
    final d = z - zoomMaks;
    final ix = x >> d, iy = y >> d;
    final induk = await baca(zoomMaks, ix, (1 << zoomMaks) - 1 - iy);
    if (induk == null) return null;
    return potongPerbesar(induk, d, x - (ix << d), y - (iy << d));
  }
}

/// Bagian (ox, oy) dari 2^d x 2^d potongan tile [induk], diperbesar ke ukuran tile semula. PNG.
Uint8List? potongPerbesar(Uint8List induk, int d, int ox, int oy) {
  final g = img.decodeImage(induk);
  if (g == null) return null;
  final n = 1 << d;
  final w = g.width ~/ n, h = g.height ~/ n;
  if (w < 1 || h < 1) return null;
  final pot = img.copyCrop(g, x: ox * w, y: oy * h, width: w, height: h);
  return Uint8List.fromList(img.encodePng(img.copyResize(pot, width: g.width, height: g.height, interpolation: img.Interpolation.linear)));
}

/// Penanda "HP sedang tanpa sinyal" bersama semua layar peta.
class ModeOffline {
  ModeOffline._();

  static DateTime? _sampai;
  static DateTime Function() jam = DateTime.now;
  static const lama = Duration(seconds: 60);

  /// Pemberi tahu layar (chip OFFLINE, sembunyikan tombol Google Maps).
  static final ValueNotifier<bool> aktifNotifier = ValueNotifier<bool>(false);

  static bool get aktif {
    final s = _sampai;
    final a = s != null && jam().isBefore(s);
    if (aktifNotifier.value != a) aktifNotifier.value = a;
    return a;
  }

  static void tandaiGagal() {
    _sampai = jam().add(lama);
    aktifNotifier.value = true;
  }

  static void tandaiBerhasil() {
    _sampai = null;
    aktifNotifier.value = false;
  }

  @visibleForTesting
  static void reset() {
    _sampai = null;
    aktifNotifier.value = false;
  }
}

/// Inti keputusan sumber tile (dipisah supaya bisa diuji tanpa jaringan / gambar):
/// online dulu (kecuali mode offline aktif), gagal -> lokal.
Future<Uint8List?> ambilBytesTile({
  required Future<Uint8List?> Function() online,
  required Future<Uint8List?> Function() lokal,
}) async {
  if (!ModeOffline.aktif) {
    try {
      final b = await online();
      if (b != null && b.isNotEmpty) {
        ModeOffline.tandaiBerhasil();
        return b;
      }
      // server menjawab tetapi tile kosong / bukan 200: bukan tanda tanpa sinyal (10 Des 2026, Error1 Ketua)
    } catch (_) {
      ModeOffline.tandaiGagal(); // sinyal putus / batas waktu: paket lokal dipakai 60 dtk
    }
  }
  return lokal();
}

/// Daftar paket lokal yang terpasang (diisi [PetaOffline.muat] / pengunduh).
class PetaOffline {
  PetaOffline._();

  static final Map<String, PaketPetaLokal> _lapisan = {};
  static final Map<String, Database> _db = {};

  static bool ada(String id) => _lapisan.containsKey(id);

  @visibleForTesting
  static void pasangUji(String id, PaketPetaLokal? paket) => paket == null ? _lapisan.remove(id) : _lapisan[id] = paket;

  static Future<Uint8List?> tile(String id, int z, int x, int y) async => _lapisan[id]?.tile(z, x, y);

  /// Folder paket di HP: `<dokumen>/peta`.
  static Future<Directory> folder() async {
    final d = Directory(p.join((await getApplicationDocumentsDirectory()).path, 'peta'));
    if (!d.existsSync()) d.createSync(recursive: true);
    return d;
  }

  /// Buka berkas MBTiles [berkas] sebagai lapisan [id] (read-only). Berkas lama lapisan itu ditutup dulu.
  static Future<void> buka(String id, String berkas, {required int zoomMaks, int zoomMin = 0}) async {
    await tutup(id);
    final db = await openDatabase(berkas, readOnly: true, singleInstance: false);
    _db[id] = db;
    _lapisan[id] = PaketPetaLokal(
      zoomMaks: zoomMaks,
      zoomMin: zoomMin,
      baca: (z, x, yTms) async {
        final r = await db.rawQuery('select tile_data from tiles where zoom_level=? and tile_column=? and tile_row=? limit 1', [z, x, yTms]);
        if (r.isEmpty) return null;
        final v = r.first['tile_data'];
        return v is Uint8List ? v : (v is List<int> ? Uint8List.fromList(v) : null);
      },
    );
  }

  static Future<void> tutup(String id) async {
    _lapisan.remove(id);
    final db = _db.remove(id);
    if (db != null) await db.close();
  }
}

/// TileProvider gabungan: online (http, header User-Agent app) lalu paket lokal [lapisan].
class PenyediaTileGabungan extends TileProvider {
  PenyediaTileGabungan({required this.lapisan, super.headers, http.Client? klien, this.batasWaktu = const Duration(seconds: 8)})
      : _klien = klien ?? http.Client();

  final String lapisan;
  final Duration batasWaktu;
  final http.Client _klien;

  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) => GambarTileGabungan(
        url: getTileUrl(coordinates, options),
        lapisan: lapisan,
        z: coordinates.z,
        x: coordinates.x,
        y: coordinates.y,
        ambil: () => ambilBytesTile(
          online: () async {
            final r = await _klien.get(Uri.parse(getTileUrl(coordinates, options)), headers: headers).timeout(batasWaktu);
            return r.statusCode == 200 ? r.bodyBytes : null;
          },
          lokal: () => PetaOffline.tile(lapisan, coordinates.z, coordinates.x, coordinates.y),
        ),
      );
}

class GambarTileGabungan extends ImageProvider<GambarTileGabungan> {
  const GambarTileGabungan({required this.url, required this.lapisan, required this.z, required this.x, required this.y, required this.ambil});

  final String url, lapisan;
  final int z, x, y;
  final Future<Uint8List?> Function() ambil;

  @override
  Future<GambarTileGabungan> obtainKey(ImageConfiguration configuration) => SynchronousFuture(this);

  @override
  ImageStreamCompleter loadImage(GambarTileGabungan key, ImageDecoderCallback decode) =>
      MultiFrameImageStreamCompleter(codec: _muat(decode), scale: 1);

  /// PNG 1x1 transparan: tile tidak ada online maupun di paket (mis. zoom < 10 / di luar Bangka saat tanpa sinyal).
  /// 10 Des 2026 (Error1 Ketua): dulu dilempar StateError TILE_TIDAK_ADA dan tercatat sebagai GALAT_DART di Diagnosis.
  static final Uint8List kosong = base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB' 'CAYAAAAfFcSJAAAADUlEQVR42mNkYPhf' 'DwAChwGA60e6kgAAAABJRU5ErkJggg==');

  Future<ui.Codec> _muat(ImageDecoderCallback decode) async {
    final b = await ambil();
    if (b == null || b.isEmpty) {
      // jangan disimpan di cache gambar: saat sinyal kembali tile ini diminta ulang
      scheduleMicrotask(() => PaintingBinding.instance.imageCache.evict(this));
      return decode(await ui.ImmutableBuffer.fromUint8List(kosong));
    }
    return decode(await ui.ImmutableBuffer.fromUint8List(b));
  }

  @override
  bool operator ==(Object other) => other is GambarTileGabungan && other.url == url && other.lapisan == lapisan;

  @override
  int get hashCode => Object.hash(url, lapisan);
}
