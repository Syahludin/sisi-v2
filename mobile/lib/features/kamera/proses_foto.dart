import 'dart:async';
import 'dart:typed_data';
import 'dart:ui' as ui;

import '../../core/sesi.dart';
import '../row/row_repository.dart' show RowError;
import 'rincian_kerja.dart';
import 'stempel_data.dart';

/// Titik GPS saat foto diambil. [palsu] = lokasi tiruan (mock): foto ditolak.
class PosisiFoto {
  const PosisiFoto({required this.lat, required this.lng, required this.akurasiM, required this.palsu});
  final double lat, lng, akurasiM;
  final bool palsu;
}

/// Foto jadi (sudah berstempel) + keterangan untuk layar hasil.
class HasilKamera {
  const HasilKamera({required this.jpeg, required this.adaKoordinat, required this.adaPeta, required this.waktu, this.berkas});
  final Uint8List jpeg;
  final bool adaKoordinat;
  final bool adaPeta;
  final DateTime waktu;

  /// Salinan di penyimpanan lokal aplikasi (null = belum disimpan ke sana).
  final String? berkas;

  HasilKamera denganBerkas(String path) => HasilKamera(jpeg: jpeg, adaKoordinat: adaKoordinat, adaPeta: adaPeta, waktu: waktu, berkas: path);
}

/// Alur satu foto: ambil peta (dibatasi waktu) lalu pasang stempel. Tanpa widget / kamera supaya bisa diuji.
class ProsesFotoKamera {
  ProsesFotoKamera({
    required this.peta,
    required this.pasang,
    required this.sekarang,
    this.batasPeta = const Duration(seconds: 6),
  });

  final Future<ui.Image?> Function(double lat, double lng) peta;
  final Future<Uint8List> Function(Uint8List, DataStempel, {ui.Image? peta}) pasang;
  final DateTime Function() sekarang;

  /// Peta macet / gagal tidak boleh menahan foto. 6 dtk = sama dengan batas bawaan PengambilPeta (rencana: maks 6 dtk).
  final Duration batasPeta;

  Future<HasilKamera> proses(Uint8List jpeg, Sesi sesi, String rincian, PosisiFoto? posisi) async {
    if (posisi != null && posisi.palsu) {
      throw RowError('Lokasi palsu terdeteksi. Foto tidak dibuat.');
    }
    final waktu = sekarang(); // jam stempel = saat jepret, bukan saat selesai diproses
    ui.Image? gambarPeta;
    if (posisi != null) {
      try {
        gambarPeta = await peta(posisi.lat, posisi.lng).timeout(batasPeta);
      } catch (_) {
        gambarPeta = null;
      }
    }
    final data = DataStempel.dariSesi(
      sesi,
      rincian: RincianKerja.bersihkan(rincian),
      waktu: waktu,
      lat: posisi?.lat,
      lng: posisi?.lng,
      akurasiM: posisi?.akurasiM,
    );
    final hasil = await pasang(jpeg, data, peta: gambarPeta);
    return HasilKamera(jpeg: hasil, adaKoordinat: data.adaKoordinat, adaPeta: gambarPeta != null, waktu: waktu);
  }
}
