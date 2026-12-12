import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;

import 'peta_offline.dart';
import 'unduh_peta.dart';

/// Kendali Peta Offline (rancangan 2026-12-10-peta-offline-bangka-design.md, K5 + keputusan Ketua 1.a):
/// - app mulai: lapisan yang sudah terpasang langsung dibuka (tanpa jaringan);
/// - ping membawa alamat manifest -> diingat di HP; sekali per jalannya app dicek apakah perlu unduh;
/// - unduh otomatis hanya lewat Wi-Fi (pengaturan "Unduh hanya lewat Wi-Fi" + "Unduh otomatis sesudah login");
///   tanpa Wi-Fi = tawaran sekali [Nanti] [Pakai data] di Beranda;
/// - satu unduhan berjalan pada satu waktu, lapisan berurutan; terputus = lanjut dari byte terakhir.
class KendaliPetaOffline extends ChangeNotifier {
  KendaliPetaOffline({PengunduhPeta? pengunduh, Future<Directory> Function()? folder, Future<bool> Function()? adaWifi})
      : _folder = folder ?? PetaOffline.folder,
        _adaWifi = adaWifi ?? _cekWifi {
    _pengunduh = pengunduh ?? PengunduhPeta(folder: _folder);
  }

  static KendaliPetaOffline i = KendaliPetaOffline();

  /// Jam (tes mengganti).
  DateTime Function() jam = DateTime.now;

  final Future<Directory> Function() _folder;
  final Future<bool> Function() _adaWifi;
  late final PengunduhPeta _pengunduh;

  String url = '';
  ManifestPeta? manifest;
  final Map<String, StatusLapisan> status = {};

  /// Lapisan yang sedang diunduh + byte diterima.
  String? sedang;
  int diterima = 0, total = 0;
  String? galat;
  bool wifiSaja = true, otomatis = true;

  /// Penanda (mockup wo-tim-peta-besar layar 3): waktu semua lapisan terakhir lengkap terunduh / waktu gagal terakhir.
  DateTime? terakhirSinkron, gagalPada;

  /// Semua lapisan manifest terpasang = master peta offline lengkap.
  bool get lengkap => manifest != null && manifest!.lapisan.every((l) => status[l.id]?.keadaan == KeadaanLapisan.terpasang);

  /// true = unduh otomatis tertahan karena tidak ada Wi-Fi; Beranda menawarkan [Nanti] [Pakai data].
  bool tawarkanData = false;
  bool _dicek = false, _batal = false;

  bool get berjalan => sedang != null;
  int get terpasang => status.values.where((s) => s.keadaan == KeadaanLapisan.terpasang).length;

  /// Ada lapisan yang belum / perlu diperbarui / setengah jalan.
  bool get perluUnduh => manifest != null && manifest!.lapisan.any((l) => status[l.id]?.keadaan != KeadaanLapisan.terpasang);

  /// Byte yang masih harus diunduh (perkiraan untuk pesan "±N MB").
  int get sisaByte => manifest == null
      ? 0
      : manifest!.lapisan.fold(0, (a, l) => a + (status[l.id]?.keadaan == KeadaanLapisan.terpasang ? 0 : l.ukuran - (status[l.id]?.diterima ?? 0)));

  static Future<bool> _cekWifi() async {
    final r = await Connectivity().checkConnectivity();
    return r.contains(ConnectivityResult.wifi) || r.contains(ConnectivityResult.ethernet);
  }

  Future<File> _berkasSetelan() async => File(p.join((await _folder()).path, 'setelan.json'));

  /// App mulai: baca setelan + alamat terakhir, buka lapisan terpasang. Tidak menyentuh jaringan.
  Future<void> mulai() async {
    try {
      final f = await _berkasSetelan();
      if (f.existsSync()) {
        final m = jsonDecode(await f.readAsString());
        if (m is Map) {
          url = '${m['url'] ?? ''}';
          wifiSaja = m['wifiSaja'] != false;
          otomatis = m['otomatis'] != false;
          terakhirSinkron = DateTime.tryParse('${m['terakhirSinkron'] ?? ''}');
          gagalPada = DateTime.tryParse('${m['gagalPada'] ?? ''}');
          final g = '${m['galat'] ?? ''}';
          galat = gagalPada == null || g.isEmpty ? null : g;
          final mf = m['manifest'];
          if (mf != null) manifest = ManifestPeta.dariJson(mf);
        }
      }
    } catch (_) {/* setelan rusak: pakai bawaan */}
    try {
      await _pengunduh.pasangYangAda();
    } catch (_) {}
    await _segarkanStatus();
  }

  Future<void> _simpanSetelan(Object? manifestJson) async {
    try {
      final f = await _berkasSetelan();
      Object? mf = manifestJson;
      if (mf == null && f.existsSync()) {
        final lama = jsonDecode(await f.readAsString());
        if (lama is Map) mf = lama['manifest'];
      }
      await f.writeAsString(jsonEncode({
        'url': url,
        'wifiSaja': wifiSaja,
        'otomatis': otomatis,
        'manifest': mf,
        'terakhirSinkron': terakhirSinkron?.toIso8601String(),
        'gagalPada': gagalPada?.toIso8601String(),
        'galat': galat,
      }));
    } catch (_) {}
  }

  Future<void> _segarkanStatus() async {
    final m = manifest;
    if (m != null) {
      for (final l in m.lapisan) {
        status[l.id] = await _pengunduh.status(l);
      }
    }
    notifyListeners();
  }

  Future<void> aturSetelan({bool? wifiSaja, bool? otomatis}) async {
    if (wifiSaja != null) this.wifiSaja = wifiSaja;
    if (otomatis != null) this.otomatis = otomatis;
    await _simpanSetelan(null);
    notifyListeners();
  }

  /// Alamat manifest dari ping. Kosong = fitur tidak ditawarkan (paket yang sudah ada tetap dipakai).
  /// Sekali per jalannya app: ambil manifest, lalu unduh otomatis bila perlu.
  Future<void> aturUrl(String? baru) async {
    final u = (baru ?? '').trim();
    if (u.isEmpty) return;
    if (u != url) {
      url = u;
      _dicek = false;
      await _simpanSetelan(null);
    }
    if (_dicek) return;
    _dicek = true;
    await segarkanManifest();
    if (otomatis && perluUnduh) await unduhOtomatis();
  }

  Future<void> segarkanManifest() async {
    if (url.isEmpty) return;
    try {
      final m = await _pengunduh.ambilManifest(url);
      manifest = m;
      await _simpanSetelan({
        'wilayah': m.wilayah,
        'versi': m.versi,
        'lapisan': [
          for (final l in m.lapisan)
            {'id': l.id, 'nama': l.nama, 'versi': l.versi, 'berkas': l.berkas, 'ukuran': l.ukuran, 'sha256': l.sha256,
             'zoomMin': l.zoomMin, 'zoomMaks': l.zoomMaks, 'zoomTampil': l.zoomTampil, 'atribusi': l.atribusi},
        ],
      });
      galat = null;
    } catch (e) {
      galat = 'Daftar peta belum bisa diambil ($e).';
    }
    await _segarkanStatus();
  }

  /// Unduh otomatis: Wi-Fi saja kecuali setelan dimatikan; tanpa Wi-Fi = tawarkan di Beranda.
  Future<void> unduhOtomatis() async {
    if (wifiSaja && !await _adaWifi()) {
      tawarkanData = true;
      notifyListeners();
      return;
    }
    await unduhSemua();
  }

  void nantiSaja() {
    tawarkanData = false;
    notifyListeners();
  }

  /// Unduh / lanjutkan semua lapisan yang belum terpasang, berurutan. [pakaiData] = izin data seluler sekali ini.
  Future<void> unduhSemua({bool pakaiData = false}) async {
    final m = manifest;
    if (m == null || berjalan) return;
    if (wifiSaja && !pakaiData && !await _adaWifi()) {
      tawarkanData = true;
      notifyListeners();
      return;
    }
    tawarkanData = false;
    _batal = false;
    galat = null;
    try {
      for (final l in m.lapisan) {
        if (status[l.id]?.keadaan == KeadaanLapisan.terpasang) continue;
        sedang = l.id;
        diterima = status[l.id]?.diterima ?? 0;
        total = l.ukuran;
        notifyListeners();
        var terakhir = DateTime.now();
        await _pengunduh.unduh(url, l, batal: () => _batal, kemajuan: (n, t) {
          diterima = n;
          total = t;
          final kini = DateTime.now();
          if (kini.difference(terakhir) > const Duration(milliseconds: 300) || n >= t) {
            terakhir = kini;
            notifyListeners();
          }
        });
        status[l.id] = await _pengunduh.status(l);
      }
      terakhirSinkron = jam();
      gagalPada = null;
    } on GalatUnduhPeta catch (e) {
      galat = e.kode == 'DIBATALKAN' ? null : _pesan(e.kode);
      if (galat != null) gagalPada = jam();
    } catch (_) {
      galat = 'Download terputus. Cek sinyal / Wi-Fi lalu coba ulang.';
      gagalPada = jam();
    } finally {
      sedang = null;
      await _simpanSetelan(null);
      await _segarkanStatus();
    }
  }

  void batalkan() => _batal = true;

  Future<bool> cekWifi() => _adaWifi();

  Future<void> hapus(String id) async {
    final l = manifest?.lapisan.where((x) => x.id == id).firstOrNull;
    if (l == null || berjalan) return;
    await _pengunduh.hapus(l);
    await _segarkanStatus();
  }

  static String _pesan(String kode) => switch (kode) {
        'PETA_RUSAK' => 'Berkas peta rusak saat diunduh dan sudah dibuang. Tekan Coba Ulang.',
        'PETA_BELUM_LENGKAP' => 'Download belum lengkap. Tekan Coba Ulang.',
        _ => 'Unduhan gagal ($kode). Coba lagi.',
      };
}
