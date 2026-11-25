import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// Video menu Kamera: kamera + perekam CameraX bawaan Android yang menanam stempel (PNG dari Flutter) ke tiap bingkai video.
/// Pratinjau = [PratinjauVideo] (PreviewView yang ditanam di layar Flutter). Satu perekam untuk seluruh app.
class SisiVideo {
  static const _kanal = MethodChannel('sisi/video');
  static const _aliran = EventChannel('sisi/video/peristiwa');

  /// Peristiwa rekaman: {jenis: mulai} / {jenis: status, byte, durasiMs} (tiap ±1 dtk) /
  /// {jenis: selesai, path, galat (kode Recorder, 0 = baik), sebab, byte, durasiMs} / {jenis: galat, pesan}.
  static final Stream<Map<String, dynamic>> peristiwa =
      _aliran.receiveBroadcastStream().map((e) => Map<String, dynamic>.from(e as Map)).asBroadcastStream();

  /// Minta izin mikrofon (sekali). false = video direkam tanpa suara.
  static Future<bool> izinMikrofon() async => await _kanal.invokeMethod<bool>('izinMikrofon') ?? false;

  /// Nyalakan kamera belakang ke [PratinjauVideo] yang sedang tampil. Hasil: {zoomMin, zoomMax} atau {galat}.
  static Future<Map<String, dynamic>> buka() async =>
      Map<String, dynamic>.from(await _kanal.invokeMethod<Map<Object?, Object?>>('buka') ?? const {'galat': 'tanpa jawaban'});

  /// Lepas kamera sampai benar-benar tertutup (kamera foto Flutter boleh dibuka sesudahnya). Rekaman berjalan dihentikan.
  static Future<void> tutup() => _kanal.invokeMethod<void>('tutup');

  static Future<void> zoom(double rasio) => _kanal.invokeMethod<void>('zoom', {'rasio': rasio});

  /// Senter (lampu terus menyala). false = HP tanpa lampu.
  static Future<bool> senter(bool nyala) async => await _kanal.invokeMethod<bool>('senter', {'nyala': nyala}) ?? false;

  /// Arah fisik HP, 0..3 = Surface.ROTATION_0/90/180/270 (tegak, miring kiri, terbalik, miring kanan).
  static Future<void> arah(int putaran) => _kanal.invokeMethod<void>('arah', {'putaran': putaran});

  /// Stempel baru untuk video: PNG transparan potret 720x1280 / lanskap 1280x720. null = tetap yang lama.
  static Future<void> stempel({Uint8List? potret, Uint8List? lanskap}) =>
      _kanal.invokeMethod<void>('stempel', {'potret': potret, 'lanskap': lanskap});

  /// Mulai rekam ke [path]; berhenti sendiri setelah [batas]. false = kamera belum siap / sedang merekam.
  static Future<bool> mulai({required String path, required bool suara, required Duration batas}) async =>
      await _kanal.invokeMethod<bool>('mulai', {'path': path, 'suara': suara, 'batasMs': batas.inMilliseconds}) ?? false;

  /// Hentikan rekaman; hasilnya lewat peristiwa `selesai`.
  static Future<void> berhenti() => _kanal.invokeMethod<void>('berhenti');

  /// Gambar mini video (JPEG, sisi terpanjang [sisi] px) ke [keluaran].
  static Future<bool> gambarMini({required String video, required String keluaran, int sisi = 320}) async =>
      await _kanal.invokeMethod<bool>('gambarMini', {'video': video, 'keluaran': keluaran, 'sisi': sisi}) ?? false;
}

/// Pratinjau kamera video (PreviewView Android mode TextureView, sehingga bisa diputar tampilan Flutter).
/// [onSiap] dipanggil sesudah tampilan dibuat (baru kemudian [SisiVideo.buka]).
class PratinjauVideo extends StatelessWidget {
  const PratinjauVideo({super.key, this.onSiap});
  final VoidCallback? onSiap;

  @override
  Widget build(BuildContext context) {
    if (defaultTargetPlatform != TargetPlatform.android) return const SizedBox.shrink();
    return AndroidView(viewType: 'sisi/video_pratinjau', onPlatformViewCreated: (_) => onSiap?.call());
  }
}
