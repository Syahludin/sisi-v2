import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;

import 'peta_offline.dart';

/// Pengunduh paket Peta Offline (rancangan 2026-12-10-peta-offline-bangka-design.md, K5).
///
/// - Manifest (`ping` -> versi.petaOfflineUrl) menyebut lapisan, berkas, ukuran, sha256.
/// - Unduh ke `<berkas>.part` dengan `Range: bytes=N-`: terputus = lanjut dari byte terakhir, tidak dari awal.
/// - Berkas baru dipakai sesudah ukuran + sha256 cocok (peta setengah jadi tidak pernah tampil), lalu versi lama
///   lapisan itu dihapus dan lapisan dibuka di [PetaOffline].

String _t(Object? v) => v?.toString().trim() ?? '';
int _n(Object? v) => v is num ? v.toInt() : int.tryParse(_t(v)) ?? 0;

class LapisanPeta {
  const LapisanPeta({
    required this.id,
    required this.nama,
    required this.versi,
    required this.berkas,
    required this.ukuran,
    required this.sha256,
    required this.zoomMin,
    required this.zoomMaks,
    required this.zoomTampil,
    required this.atribusi,
  });

  final String id, nama, versi, berkas, sha256, atribusi;
  final int ukuran, zoomMin, zoomMaks, zoomTampil;

  static LapisanPeta? dariJson(Object? j) {
    if (j is! Map) return null;
    final l = LapisanPeta(
      id: _t(j['id']),
      nama: _t(j['nama']),
      versi: _t(j['versi']),
      berkas: _t(j['berkas']),
      ukuran: _n(j['ukuran']),
      sha256: _t(j['sha256']).toLowerCase(),
      zoomMin: _n(j['zoomMin']),
      zoomMaks: _n(j['zoomMaks']),
      zoomTampil: _n(j['zoomTampil']),
      atribusi: _t(j['atribusi']),
    );
    // nama berkas tanpa jalur (bukan '../'), ukuran + sha wajib
    final sah = RegExp(r'^[a-z]+$').hasMatch(l.id) &&
        RegExp(r'^[A-Za-z0-9._-]+\.mbtiles$').hasMatch(l.berkas) &&
        l.ukuran > 0 &&
        RegExp(r'^[0-9a-f]{64}$').hasMatch(l.sha256) &&
        l.zoomMaks > 0;
    return sah ? l : null;
  }
}

class ManifestPeta {
  const ManifestPeta({required this.wilayah, required this.versi, required this.lapisan});

  final String wilayah, versi;
  final List<LapisanPeta> lapisan;

  int get ukuranTotal => lapisan.fold(0, (a, l) => a + l.ukuran);

  static ManifestPeta dariJson(Object? j) {
    if (j is! Map) throw const FormatException('MANIFEST_PETA_SALAH');
    final l = [for (final x in (j['lapisan'] is List ? j['lapisan'] as List : const [])) LapisanPeta.dariJson(x)].whereType<LapisanPeta>().toList();
    if (l.isEmpty) throw const FormatException('MANIFEST_PETA_SALAH');
    return ManifestPeta(wilayah: _t(j['wilayah']), versi: _t(j['versi']), lapisan: l);
  }
}

enum KeadaanLapisan { belum, sebagian, terpasang, perluPerbarui }

class StatusLapisan {
  const StatusLapisan(this.keadaan, {this.diterima = 0, this.versiTerpasang = ''});
  final KeadaanLapisan keadaan;
  final int diterima;
  final String versiTerpasang;
}

class GalatUnduhPeta implements Exception {
  const GalatUnduhPeta(this.kode);
  final String kode;
  @override
  String toString() => kode;
}

class PengunduhPeta {
  PengunduhPeta({http.Client? klien, Future<Directory> Function()? folder})
      : _klien = klien ?? http.Client(),
        _folder = folder ?? PetaOffline.folder;

  final http.Client _klien;
  final Future<Directory> Function() _folder;

  /// Alamat berkas lapisan = folder manifest + nama berkas.
  static Uri alamatBerkas(String urlManifest, LapisanPeta l) => Uri.parse(urlManifest).resolve(l.berkas);

  Future<ManifestPeta> ambilManifest(String url) async {
    final r = await _klien.get(Uri.parse(url)).timeout(const Duration(seconds: 20));
    if (r.statusCode != 200) throw GalatUnduhPeta('MANIFEST_HTTP_${r.statusCode}');
    try {
      return ManifestPeta.dariJson(jsonDecode(utf8.decode(r.bodyBytes)));
    } on FormatException {
      throw const GalatUnduhPeta('MANIFEST_PETA_SALAH');
    }
  }

  Future<File> _meta(String id) async => File(p.join((await _folder()).path, '$id.json'));

  /// Catatan lapisan terpasang: {versi, berkas, zoomMin, zoomMaks}.
  Future<Map<String, dynamic>?> terpasang(String id) async {
    final f = await _meta(id);
    if (!f.existsSync()) return null;
    try {
      final m = jsonDecode(await f.readAsString());
      if (m is! Map<String, dynamic>) return null;
      if (!File(p.join((await _folder()).path, _t(m['berkas']))).existsSync()) return null;
      return m;
    } catch (_) {
      return null;
    }
  }

  Future<StatusLapisan> status(LapisanPeta l) async {
    final m = await terpasang(l.id);
    if (m != null && _t(m['versi']) == l.versi && _t(m['berkas']) == l.berkas) {
      return StatusLapisan(KeadaanLapisan.terpasang, diterima: l.ukuran, versiTerpasang: l.versi);
    }
    final part = File(p.join((await _folder()).path, '${l.berkas}.part'));
    final n = part.existsSync() ? part.lengthSync() : 0;
    if (n > 0) return StatusLapisan(KeadaanLapisan.sebagian, diterima: n, versiTerpasang: _t(m?['versi']));
    return StatusLapisan(m == null ? KeadaanLapisan.belum : KeadaanLapisan.perluPerbarui, versiTerpasang: _t(m?['versi']));
  }

  /// Unduh (atau lanjutkan) satu lapisan. [kemajuan] (diterima, total). [batal] dicek tiap potongan.
  Future<void> unduh(String urlManifest, LapisanPeta l, {void Function(int diterima, int total)? kemajuan, bool Function()? batal}) async {
    final dir = await _folder();
    final part = File(p.join(dir.path, '${l.berkas}.part'));
    var awal = part.existsSync() ? part.lengthSync() : 0;
    if (awal > l.ukuran) {
      part.deleteSync();
      awal = 0;
    }
    if (awal < l.ukuran) {
      final req = http.Request('GET', alamatBerkas(urlManifest, l));
      if (awal > 0) req.headers['Range'] = 'bytes=$awal-';
      final res = await _klien.send(req).timeout(const Duration(seconds: 30));
      if (res.statusCode == 200) {
        awal = 0; // server tidak mendukung Range: mulai dari awal
      } else if (res.statusCode != 206) {
        throw GalatUnduhPeta('PETA_HTTP_${res.statusCode}');
      }
      final out = part.openWrite(mode: awal == 0 ? FileMode.write : FileMode.append);
      var n = awal;
      try {
        await for (final potong in res.stream) {
          if (batal?.call() ?? false) throw const GalatUnduhPeta('DIBATALKAN');
          out.add(potong);
          n += potong.length;
          kemajuan?.call(n, l.ukuran);
        }
      } finally {
        await out.flush();
        await out.close();
      }
    }
    if (part.lengthSync() != l.ukuran) throw const GalatUnduhPeta('PETA_BELUM_LENGKAP');
    final sha = (await sha256.bind(part.openRead()).first).toString();
    if (sha != l.sha256) {
      part.deleteSync();
      throw const GalatUnduhPeta('PETA_RUSAK');
    }
    final lama = await terpasang(l.id);
    final tujuan = File(p.join(dir.path, l.berkas));
    await PetaOffline.tutup(l.id);
    if (tujuan.existsSync()) tujuan.deleteSync();
    part.renameSync(tujuan.path);
    await (await _meta(l.id)).writeAsString(jsonEncode({'versi': l.versi, 'berkas': l.berkas, 'zoomMin': l.zoomMin, 'zoomMaks': l.zoomMaks}));
    final berkasLama = _t(lama?['berkas']);
    if (berkasLama.isNotEmpty && berkasLama != l.berkas) {
      final f = File(p.join(dir.path, berkasLama));
      if (f.existsSync()) f.deleteSync();
    }
    await _buka(l.id, tujuan.path, l.zoomMaks, l.zoomMin);
  }

  /// Buka semua lapisan yang sudah terpasang (dipanggil saat app mulai, tanpa jaringan).
  Future<List<String>> pasangYangAda({List<String> id = const ['osm', 'satelit']}) async {
    final ok = <String>[];
    for (final x in id) {
      final m = await terpasang(x);
      if (m == null) continue;
      try {
        await _buka(x, p.join((await _folder()).path, _t(m['berkas'])), _n(m['zoomMaks']), _n(m['zoomMin']));
        ok.add(x);
      } catch (_) {/* berkas rusak: biarkan, menu Pengaturan menawarkan unduh ulang */}
    }
    return ok;
  }

  /// Hapus lapisan (berkas aktif + sisa unduhan).
  Future<void> hapus(LapisanPeta l) async {
    await PetaOffline.tutup(l.id);
    final dir = await _folder();
    final m = await terpasang(l.id);
    for (final n in {l.berkas, '${l.berkas}.part', _t(m?['berkas'])}) {
      if (n.isEmpty) continue;
      final f = File(p.join(dir.path, n));
      if (f.existsSync()) f.deleteSync();
    }
    final meta = await _meta(l.id);
    if (meta.existsSync()) meta.deleteSync();
  }

  /// Pembuka lapisan; tes mengganti supaya tidak membuka SQLite sungguhan.
  @visibleForTesting
  static Future<void> Function(String id, String berkas, int zoomMaks, int zoomMin) buka =
      (id, berkas, zoomMaks, zoomMin) => PetaOffline.buka(id, berkas, zoomMaks: zoomMaks, zoomMin: zoomMin);

  Future<void> _buka(String id, String berkas, int zoomMaks, int zoomMin) => buka(id, berkas, zoomMaks, zoomMin);
}
