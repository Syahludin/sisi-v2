import 'dart:async';
import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show DeviceOrientation;
import 'package:geolocator/geolocator.dart';
import 'package:sensors_plus/sensors_plus.dart';
import 'package:sisi_video/sisi_video.dart';

import '../../core/deps.dart';
import '../../core/gps.dart';
import '../../core/sesi.dart';
import '../../widgets/mock_gps_warning_dialog.dart';
import '../../widgets/sisi_widgets.dart' show tampilPesan;
import '../hartek/hartek_store.dart' show GudangHartekSql;
import '../row/row_repository.dart' show RowError;
import 'foto_lokal.dart';
import 'foto_lokal_screen.dart';
import 'hasil_kamera_screen.dart';
import 'kamera_ui.dart';
import 'lembar_rincian.dart';
import 'peta_bersama.dart';
import 'proses_foto.dart';
import 'rincian_kerja.dart';
import 'stempel_data.dart';
import 'stempel_gambar.dart';

/// Kamera bebas bergaya Timemark (24 Nov 2026): foto potret / lanskap + stempel (ULP, rincian pekerjaan, jam, koordinat, peta).
/// Pratinjau stempel digambar oleh [gambarStempel] yang sama dengan foto hasil. Tidak memblokir jepret bila GPS belum ada:
/// stempel menulis "Koordinat belum didapat" dan layar hasil memberi peringatan. Lokasi palsu = foto ditolak.
/// Hasil: foto terakhir yang dibuat (null = tidak ada).
///
/// Video (25 Nov 2026): tab VIDEO di layar yang sama. Kamera video = CameraX bawaan Android (paket sisi_video) yang menanam
/// stempel ke tiap bingkai; kamera foto Flutter dilepas dulu (keduanya memakai CameraX yang sama, tidak boleh bersamaan).
/// Stempel video dibuat ulang di sini tiap isinya berubah (jam per menit, koordinat) lalu dikirim ke perekam. Maks 5 menit,
/// langsung tersimpan di Foto Lokal (90 hari, tidak dikirim ke server). Lokasi palsu = rekam ditolak.
class KameraBebasScreen extends StatefulWidget {
  const KameraBebasScreen({super.key, required this.sesi, required this.deps});
  final Sesi sesi;
  final Deps deps;

  @override
  State<KameraBebasScreen> createState() => _KameraBebasScreenState();
}

class _KameraBebasScreenState extends State<KameraBebasScreen> with WidgetsBindingObserver {
  CameraController? _c;
  int _genKamera = 0;
  String? _galat;
  FlashMode _flash = FlashMode.off;
  double _zoom = 1, _zMin = 1, _zMax = 1, _zAwal = 1;

  StreamSubscription<Position>? _gps;
  Position? _pos; // fix terbaik terakhir (bukan palsu)
  bool _palsu = false;
  String? _galatGps;

  StreamSubscription<AccelerometerEvent>? _sensor;
  DeviceOrientation _arah = DeviceOrientation.portraitUp; // posisi fisik HP (dari gravitasi), bukan orientasi layar

  Timer? _jam;
  DateTime _sekarang = DateTime.now();

  String _rincian = '';
  late final RincianKerja _simpanRincian = RincianKerja(GudangHartekSql(widget.deps.db));

  ui.Image? _peta;
  ({double lat, double lng})? _titikPeta;
  int _urutPeta = 0; // hasil peta yang lebih lama dari permintaan terbaru diabaikan

  bool _jepret = false;
  final FotoLokal _lokal = FotoLokal();
  File? _terakhir; // foto / video terbaru di Foto Lokal (gambar mini tombol kiri-bawah)

  // ---- video
  static const batasVideo = Duration(minutes: 5);
  final _kunciPratinjauVideo = GlobalKey(); // pratinjau native tidak dibuat ulang saat tata letak potret <-> lanskap berganti
  bool _video = false; // tab VIDEO aktif
  bool _videoSiap = false; // kamera video menyala
  bool _merekam = false;
  bool _senter = false;
  bool _suara = false;
  bool _izinDitanya = false;
  bool _mintaIzin = false; // dialog izin mikrofon terbuka: perubahan siklus app diabaikan
  bool _tutupSesudahSimpan = false;
  DateTime? _mulaiRekam;
  Duration _durasi = Duration.zero;
  File? _berkasRekam;
  StreamSubscription<Map<String, dynamic>>? _peristiwa;
  String _tandaStempelVideo = '';
  bool _membuatStempel = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // orientasi sengaja tidak dikunci: potret dan lanskap
    _jam = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() {
        _sekarang = DateTime.now();
        final m = _mulaiRekam;
        if (m != null) _durasi = _sekarang.difference(m);
      });
      if (_video && _videoSiap) unawaited(_kirimStempelVideo());
    });
    _peristiwa = SisiVideo.peristiwa.listen(_peristiwaVideo, onError: (_) {});
    unawaited(_muatRincian());
    unawaited(_muatTerakhir());
    unawaited(_bukaKamera());
    unawaited(_mulaiGps());
    _mulaiSensor();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _jam?.cancel();
    _gps?.cancel();
    _sensor?.cancel();
    _urutPeta++;
    final akhir = _peta;
    _peta = null;
    if (akhir != null) WidgetsBinding.instance.addPostFrameCallback((_) => akhir.dispose());
    _tundaLepas?.cancel();
    unawaited(_tutupAman(_c));
    _peristiwa?.cancel();
    if (_video) unawaited(SisiVideo.tutup()); // rekaman berjalan dihentikan dan tetap tersimpan
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (_mintaIzin) return;
    if (_video) {
      // app ke latar = rekaman dihentikan (tersimpan) dan kamera dilepas; kembali = kamera video dinyalakan lagi
      // 26 Nov 2026 (Samsung S): kedipan inactive<->resumed tidak boleh menghentikan rekaman; inactive menjadwalkan, resumed membatalkan.
      if (state == AppLifecycleState.inactive && _videoSiap) {
        _tundaLepas?.cancel();
        _tundaLepas = Timer(const Duration(seconds: 5), _lepasVideo);
      } else if ((state == AppLifecycleState.paused || state == AppLifecycleState.hidden) && _videoSiap) {
        _tundaLepas?.cancel();
        _lepasVideo();
      } else if (state == AppLifecycleState.resumed) {
        if (_tundaLepas?.isActive ?? false) {
          _tundaLepas!.cancel();
        } else if (!_videoSiap && _diAtas) {
          unawaited(_bukaVideo());
        }
      }
      return;
    }
    final c = _c;
    // 26 Nov 2026 (Samsung S): inactive <-> resumed berulang tiap beberapa detik; kamera tidak lagi dilepas pada kedipan
    // (lihat kamera_screen.dart). inactive menjadwalkan pelepasan, resumed sebelum jeda habis membatalkannya.
    if (state == AppLifecycleState.inactive) {
      _tundaLepas?.cancel();
      _tundaLepas = Timer(const Duration(seconds: 5), _lepasKamera);
    } else if (state == AppLifecycleState.paused || state == AppLifecycleState.hidden) {
      _tundaLepas?.cancel();
      _lepasKamera();
    } else if (state == AppLifecycleState.resumed && (_tundaLepas?.isActive ?? false)) {
      _tundaLepas!.cancel();
    } else if (state == AppLifecycleState.resumed && c == null && _diAtas) {
      // Hanya saat layar ini yang tampil. Kalau ada halaman lain di atasnya (uji video, Foto Lokal, hasil), kamera Flutter yang
      // dibuka diam-diam di belakang direbut lagi oleh layar rekam video berikutnya dan dilepas di tengah jalan (CameraX dipakai
      // bersama satu proses), sehingga kamera video tertutup sendiri: layar hitam, galat 8. Dibuka lagi saat halaman itu ditutup.
      unawaited(_bukaKamera());
    }
  }

  Timer? _tundaLepas;

  void _lepasVideo() {
    if (!_videoSiap) return;
    _genKamera++;
    _videoSiap = false;
    unawaited(SisiVideo.tutup());
    if (mounted) setState(() {});
  }

  void _lepasKamera() {
    final c = _c;
    _genKamera++;
    _c = null;
    unawaited(_tutupAman(c));
    if (mounted) setState(() {});
  }

  /// Pelepasan yang gagal tidak boleh menjadi galat tak tertangani (GALAT_DART PlatformException di log Samsung S).
  Future<void> _tutupAman(CameraController? c) async {
    try {
      await c?.dispose();
    } catch (_) {/* sudah terlepas */}
  }

  /// Hapus foto lokal yang lewat 3 bulan, lalu ambil yang terbaru untuk gambar mini.
  Future<void> _muatTerakhir() async {
    try {
      await _lokal.bersihkan(DateTime.now());
      final d = await _lokal.daftar();
      if (mounted) setState(() => _terakhir = d.isEmpty ? null : d.first);
    } catch (_) {/* penyimpanan tidak terbaca: kamera tetap jalan */}
  }

  /// Tab VIDEO: kamera foto Flutter dilepas dulu (kamera tidak boleh dipegang dua sesi), izin mikrofon diminta sekali,
  /// lalu pratinjau video tampil; kamera video dinyalakan begitu pratinjau native siap ([_bukaVideo]).
  Future<void> _keVideo() async {
    if (_video || _jepret) return;
    final c = _c;
    _genKamera++;
    setState(() {
      _c = null;
      _video = true;
      _videoSiap = false;
      _galat = null;
    });
    await _tutupAman(c);
    if (!_izinDitanya) {
      _izinDitanya = true;
      _mintaIzin = true;
      try {
        _suara = await SisiVideo.izinMikrofon();
      } catch (_) {
        _suara = false;
      } finally {
        _mintaIzin = false;
      }
      if (mounted && !_suara) tampilPesan(context, 'Izin mikrofon ditolak: video direkam tanpa suara.');
    }
  }

  /// Tab FOTO: kamera video dilepas sampai tertutup, lalu kamera foto dibuka lagi.
  Future<void> _keFoto() async {
    if (!_video || _merekam) return;
    _genKamera++;
    setState(() {
      _video = false;
      _videoSiap = false;
      _senter = false;
    });
    await SisiVideo.tutup();
    if (mounted && !_video) unawaited(_bukaKamera());
  }

  Future<void> _bukaVideo() async {
    if (!_video || _videoSiap) return;
    final gen = ++_genKamera;
    try {
      final h = await SisiVideo.buka();
      if (!mounted || gen != _genKamera || !_video) return;
      if (h['galat'] != null) {
        setState(() => _galat = 'Kamera video tidak bisa dibuka (${h['galat']}).');
        return;
      }
      final zMin = (h['zoomMin'] as num?)?.toDouble() ?? 1, zMax = (h['zoomMax'] as num?)?.toDouble() ?? 1;
      setState(() {
        _videoSiap = true;
        _galat = null;
        _zMin = zMin;
        _zMax = zMax;
        _zoom = 1.0.clamp(zMin, zMax).toDouble();
      });
      await SisiVideo.arah(putaranVideo(_arah));
      _tandaStempelVideo = '';
      await _kirimStempelVideo();
    } catch (e) {
      if (mounted && gen == _genKamera) setState(() => _galat = 'Kamera video tidak bisa dibuka.');
    }
  }

  /// Stempel video (potret 720x1280 + lanskap 1280x720) dibuat ulang bila isinya berubah, lalu dikirim ke perekam.
  /// Keduanya selalu segar supaya HP yang diputar saat merekam langsung memakai stempel terbaru.
  Future<void> _kirimStempelVideo() async {
    if (_membuatStempel) return;
    final d = _dataPratinjau, peta = _peta;
    final tanda = '${d.tanda}|${peta?.hashCode}';
    if (tanda == _tandaStempelVideo) return;
    _membuatStempel = true;
    try {
      final potret = await _pngStempel(d, peta, 720, 1280);
      final lanskap = await _pngStempel(d, peta, 1280, 720);
      if (!_video) return;
      await SisiVideo.stempel(potret: potret, lanskap: lanskap);
      _tandaStempelVideo = tanda;
    } catch (_) {
      // gagal membuat stempel: dicoba lagi detik berikutnya
    } finally {
      _membuatStempel = false;
    }
  }

  Future<Uint8List> _pngStempel(DataStempel d, ui.Image? peta, int w, int h) async {
    final rec = ui.PictureRecorder();
    await gambarStempel(Canvas(rec), w.toDouble(), h.toDouble(), d, peta: peta);
    final gambar = await rec.endRecording().toImage(w, h);
    try {
      final png = await gambar.toByteData(format: ui.ImageByteFormat.png);
      return png!.buffer.asUint8List();
    } finally {
      gambar.dispose();
    }
  }

  Future<void> _rekam() async {
    if (!_videoSiap || _merekam) return;
    if (_palsu) {
      await tampilkanMockGpsWarning(context);
      return;
    }
    try {
      final f = await _lokal.berkasVideoBaru(DateTime.now());
      _tandaStempelVideo = '';
      await _kirimStempelVideo();
      await SisiVideo.arah(putaranVideo(_arah)); // arah file = arah HP saat rekam dimulai
      final ok = await SisiVideo.mulai(path: f.path, suara: _suara, batas: batasVideo);
      if (!mounted) return;
      if (!ok) {
        tampilPesan(context, 'Kamera video belum siap. Coba lagi.');
        return;
      }
      setState(() {
        _berkasRekam = f;
        _merekam = true;
        _mulaiRekam = DateTime.now();
        _durasi = Duration.zero;
      });
    } catch (_) {
      if (mounted) tampilPesan(context, 'Video gagal dimulai. Coba lagi.');
    }
  }

  Future<void> _berhentiRekam() async {
    if (!_merekam) return;
    try {
      await SisiVideo.berhenti();
    } catch (_) {}
  }

  /// Rekaman selesai (ditekan berhenti, batas 5 menit, app ke latar, atau galat): simpan / buang berkas, buat gambar mini.
  Future<void> _peristiwaVideo(Map<String, dynamic> e) async {
    if (!mounted) return;
    switch (e['jenis']) {
      case 'status':
        final ms = (e['durasiMs'] as num?)?.toInt();
        if (ms != null && _merekam) setState(() => _durasi = Duration(milliseconds: ms));
      case 'galat':
        tampilPesan(context, 'Kamera video: ${e['pesan']}');
      case 'selesai':
        final path = e['path'] as String? ?? _berkasRekam?.path;
        final galat = (e['galat'] as num?)?.toInt() ?? 0;
        setState(() {
          _merekam = false;
          _mulaiRekam = null;
          _berkasRekam = null;
        });
        final f = path == null ? null : File(path);
        final ada = f != null && await f.exists() && await f.length() > 0;
        // 5..8 = format / encoder / perekam gagal / tanpa data: berkas tidak bisa dipakai. Galat lain (batas waktu, ruang
        // penuh, kamera dilepas) tetap menyisakan video yang bisa diputar.
        if (!ada || const {5, 6, 7, 8}.contains(galat)) {
          if (f != null) await _lokal.hapus(f);
          if (mounted) tampilPesan(context, 'Video gagal direkam (kode $galat). Coba lagi.');
        } else {
          try {
            await SisiVideo.gambarMini(video: f.path, keluaran: FotoLokal.mini(f).path);
          } catch (_) {}
          if (!mounted) return;
          setState(() => _terakhir = f);
          tampilPesan(context, galat == 9 ? 'Batas 5 menit tercapai. Video tersimpan di Foto Lokal.' : 'Video tersimpan di Foto Lokal.');
        }
        if (_tutupSesudahSimpan && mounted) Navigator.pop(context);
    }
  }

  /// Tutup kamera. Sedang merekam = hentikan dulu, layar ditutup sesudah video tersimpan.
  void _tutupLayar() {
    if (_merekam) {
      _tutupSesudahSimpan = true;
      unawaited(_berhentiRekam());
      return;
    }
    Navigator.pop(context);
  }

  Future<void> _gantiSenter() async {
    final baru = !_senter;
    if (await SisiVideo.senter(baru)) {
      if (mounted) setState(() => _senter = baru);
    } else if (mounted) {
      tampilPesan(context, 'HP ini tidak punya lampu senter.');
    }
  }

  /// Layar ini halaman teratas (tidak tertutup halaman lain).
  bool get _diAtas => mounted && (ModalRoute.of(context)?.isCurrent ?? true);

  /// Sesudah halaman di atas ditutup: buka lagi kamera bila sempat dilepas (app ke latar selama halaman itu terbuka).
  void _bukaLagiBilaPerlu() {
    if (!_diAtas) return;
    if (_video) {
      if (!_videoSiap) unawaited(_bukaVideo());
    } else if (_c == null) {
      unawaited(_bukaKamera());
    }
  }

  Future<void> _bukaFotoLokal() async {
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => FotoLokalScreen(sesi: widget.sesi, lokal: _lokal)));
    _bukaLagiBilaPerlu();
    await _muatTerakhir();
  }

  Future<void> _muatRincian() async {
    final r = await _simpanRincian.baca(widget.sesi.userId);
    if (mounted) setState(() => _rincian = RincianKerja.bersihkan(r));
  }

  Future<ui.Image?> _ambilPeta(double lat, double lng) async {
    try {
      return await (await PetaBersama.ambil()).petaMini(lat, lng);
    } catch (_) {
      return null; // tanpa peta: foto tetap jalan
    }
  }

  Future<void> _bukaKamera() async {
    if (_video) return; // mode video: kamera dipegang perekam video
    final gen = ++_genKamera;
    try {
      final daftar = await availableCameras();
      if (daftar.isEmpty) throw CameraException('NoCamera', 'tidak ada kamera');
      final belakang = daftar.firstWhere((k) => k.lensDirection == CameraLensDirection.back, orElse: () => daftar.first);
      final c = CameraController(belakang, ResolutionPreset.veryHigh, enableAudio: false, imageFormatGroup: ImageFormatGroup.jpeg);
      try {
        await c.initialize();
        await c.setFlashMode(_flash);
        try {
          _zMin = await c.getMinZoomLevel();
          _zMax = await c.getMaxZoomLevel();
          _zoom = _zMin;
        } catch (_) {
          _zMin = _zMax = _zoom = 1;
        }
      } catch (_) {
        await _tutupAman(c);
        rethrow;
      }
      if (!mounted || gen != _genKamera || _video) {
        await _tutupAman(c);
        return;
      }
      setState(() {
        _c = c;
        _galat = null;
      });
    } on CameraException catch (e) {
      if (!mounted || gen != _genKamera) return;
      setState(() => _galat = e.code.startsWith('CameraAccess')
          ? 'Izin kamera ditolak. Izinkan kamera untuk SiSi di Pengaturan HP.'
          : 'Kamera tidak bisa dibuka (${e.code}).');
    }
  }

  /// Layar tidak ikut berputar bila rotasi otomatis HP mati, dan plugin kamera hanya melaporkan orientasi layar. Posisi fisik
  /// dibaca dari gravitasi supaya pratinjau, stempel, dan foto tetap mengikuti HP yang dimiringkan.
  void _mulaiSensor() {
    try {
      _sensor = accelerometerEventStream(samplingPeriod: SensorInterval.uiInterval).listen((e) {
        final baru = arahDariGravitasi(e.x, e.y, e.z, _arah);
        if (baru != _arah && mounted) {
          setState(() => _arah = baru);
          // video: belum merekam = arah file berikutnya; sedang merekam = stempel video ikut berputar
          if (_video && _videoSiap) unawaited(SisiVideo.arah(putaranVideo(baru)));
        }
      }, onError: (_) {});
    } catch (_) {/* tanpa sensor: tetap mengikuti layar */}
  }

  Future<void> _mulaiGps() async {
    final masalah = await Gps.siapkan();
    if (!mounted) return;
    if (masalah != null) {
      setState(() => _galatGps = masalah);
      return;
    }
    unawaited(Gps.mulaiHangat());
    _gps = Gps.aliran().listen((x) {
      if (!mounted) return;
      if (x.isMocked) {
        setState(() => _palsu = true);
        return;
      }
      if (!Gps.valid(x)) return;
      final lama = _pos;
      final segar = lama != null && Gps.segar(lama);
      if (segar && x.accuracy > lama.accuracy && DateTime.now().difference(lama.timestamp).abs() < const Duration(seconds: 10)) return;
      setState(() {
        _palsu = false;
        _pos = x;
        _galatGps = null;
      });
      _perbaruiPeta(x);
    }, onError: (_) {
      if (mounted) setState(() => _galatGps = 'GPS gagal');
    });
  }

  /// Peta pratinjau: diambil di titik pertama dan lagi bila bergeser > 40 m (hanya kepingan yang dipakai, ada cache).
  void _perbaruiPeta(Position x) {
    final t = _titikPeta;
    if (t != null && Gps.jarakM(t.lat, t.lng, x.latitude, x.longitude) < 40) return;
    _titikPeta = (lat: x.latitude, lng: x.longitude);
    final nomor = ++_urutPeta;
    unawaited(_ambilPeta(x.latitude, x.longitude).then((g) {
      if (g == null) return;
      if (!mounted || nomor != _urutPeta) {
        g.dispose(); // basi / layar sudah ditutup
        return;
      }
      final lama = _peta;
      setState(() => _peta = g);
      // gambar lama baru dibuang sesudah frame yang menggantinya, supaya tidak dilukis saat sudah dibuang
      if (lama != null) WidgetsBinding.instance.addPostFrameCallback((_) => lama.dispose());
    }));
  }

  /// Fix dipakai untuk foto hanya bila segar (tidak memakai posisi basi).
  PosisiFoto? get _posisiFoto {
    final x = _pos;
    if (_palsu) return const PosisiFoto(lat: 0, lng: 0, akurasiM: 0, palsu: true);
    if (x == null || !Gps.segar(x)) return null;
    return PosisiFoto(lat: x.latitude, lng: x.longitude, akurasiM: x.accuracy, palsu: false);
  }

  DataStempel get _dataPratinjau {
    final x = _pos;
    final ok = x != null && !_palsu && Gps.segar(x);
    return DataStempel.dariSesi(widget.sesi,
        rincian: _rincian, waktu: _sekarang, lat: ok ? x.latitude : null, lng: ok ? x.longitude : null, akurasiM: ok ? x.accuracy : null);
  }

  Future<void> _gantiFlash() async {
    final c = _c;
    if (c == null) return;
    final baru = _flash == FlashMode.off ? FlashMode.auto : (_flash == FlashMode.auto ? FlashMode.always : FlashMode.off);
    try {
      await c.setFlashMode(baru);
      if (mounted) setState(() => _flash = baru);
    } on CameraException catch (_) {/* HP tanpa flash */}
  }

  Future<void> _aturZoom(double z) async {
    if (_video) {
      if (!_videoSiap || _zMax <= _zMin) return;
      final baru = z.clamp(_zMin, _zMax).toDouble();
      if ((baru - _zoom).abs() < 0.01) return;
      setState(() => _zoom = baru);
      try {
        await SisiVideo.zoom(baru);
      } catch (_) {}
      return;
    }
    final c = _c;
    if (c == null || !c.value.isInitialized || _zMax <= _zMin) return;
    final baru = z.clamp(_zMin, _zMax).toDouble();
    if ((baru - _zoom).abs() < 0.01) return;
    setState(() => _zoom = baru);
    try {
      await c.setZoomLevel(baru);
    } catch (_) {}
  }

  Future<void> _ambil() async {
    final c = _c;
    if (c == null || !c.value.isInitialized || c.value.isTakingPicture || _jepret) return;
    final posisi = _posisiFoto; // dikunci saat ketuk
    if (posisi != null && posisi.palsu) {
      await tampilkanMockGpsWarning(context);
      return;
    }
    setState(() => _jepret = true);
    try {
      // foto mengikuti posisi fisik HP (layar boleh tidak berputar): pratinjau, stempel, dan JPEG sama arahnya
      try {
        await c.lockCaptureOrientation(_arah);
      } catch (_) {/* HP tanpa dukungan: arah bawaan */}
      final f = await c.takePicture();
      final b = await f.readAsBytes();
      final proses = ProsesFotoKamera(
        peta: _ambilPeta,
        pasang: (j, d, {ui.Image? peta}) => pasangStempel(j, d, peta: peta),
        sekarang: DateTime.now,
      );
      final hasil = await proses.proses(b, widget.sesi, _rincian, posisi);
      try {
        await File(f.path).delete(); // foto mentah tanpa stempel tidak disimpan
      } catch (_) {}
      if (!mounted) return;
      var tampil = hasil;
      try {
        final f = await _lokal.simpan(hasil.jpeg, hasil.waktu); // langsung masuk Foto Lokal
        tampil = hasil.denganBerkas(f.path);
        if (mounted) setState(() => _terakhir = f);
      } catch (_) {
        /* ruang penuh dll.: foto tetap bisa disimpan / dibagikan dari layar hasil */
      }
      if (!mounted) return;
      await _bukaHasil(tampil);
    } on RowError catch (e) {
      if (!mounted) return;
      if (e.pesan.toLowerCase().contains('palsu')) {
        await tampilkanMockGpsWarning(context);
      } else {
        tampilPesan(context, e.pesan);
      }
    } on CameraException catch (e) {
      if (mounted) tampilPesan(context, 'Gagal mengambil foto (${e.code}).');
    } catch (_) {
      if (mounted) tampilPesan(context, 'Foto gagal dibuat. Coba lagi.');
    } finally {
      try {
        await c.unlockCaptureOrientation();
      } catch (_) {}
      if (mounted) setState(() => _jepret = false);
    }
  }

  Future<void> _bukaHasil(HasilKamera h) async {
    final berkas = h.berkas;
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => HasilKameraScreen(
        hasil: h,
        sesi: widget.sesi,
        onHapus: berkas == null ? null : () => _lokal.hapus(File(berkas)),
      ),
    ));
    _bukaLagiBilaPerlu();
    if (mounted) unawaited(_muatTerakhir());
  }

  Future<void> _bukaRincian() async {
    await LembarRincian.tampil(context, awal: _rincian, unit: widget.sesi.ulp, onUbah: (v) => setState(() => _rincian = v));
    unawaited(_simpanRincian.simpan(widget.sesi.userId, _rincian));
  }

  Widget _putarTampilan(int putar, Widget isi) => putar == 0 ? isi : RotatedBox(quarterTurns: putar, child: isi);

  Widget _bulat(IconData ikon, String label, VoidCallback? aksi) => TombolBulatKamera(ikon: ikon, label: label, onTap: aksi);

  Widget _chipGps() {
    final x = _pos;
    final (String teks, Color warna) = _palsu
        ? ('Lokasi palsu', merahGpsKamera)
        : x == null || !Gps.segar(x)
            ? (_galatGps ?? 'Mencari GPS...', merahGpsKamera)
            : ('GPS ±${x.accuracy.toStringAsFixed(0)} m', warnaAkurasiKamera(x.accuracy));
    return ChipGpsKamera(teks: teks, warna: warna);
  }

  Widget _tombolAmbil() => _video
      ? TombolRekamKamera(merekam: _merekam, onTap: !_videoSiap ? null : (_merekam ? () => unawaited(_berhentiRekam()) : () => unawaited(_rekam())))
      : TombolRanaKamera(jepret: _jepret, onTap: _ambil);

  /// Foto: lampu kilat (mati / otomatis / nyala). Video: senter (mati / nyala).
  Widget _tombolLampu(bool siap) {
    if (_video) {
      return _bulat(
          _senter ? Icons.flashlight_on_rounded : Icons.flashlight_off_rounded, 'Senter', _videoSiap ? () => unawaited(_gantiSenter()) : null);
    }
    final ikon = _flash == FlashMode.off ? Icons.flash_off_rounded : (_flash == FlashMode.auto ? Icons.flash_auto_rounded : Icons.flash_on_rounded);
    return _bulat(ikon, 'Lampu kilat', siap ? _gantiFlash : null);
  }

  /// Chip GPS; saat merekam diganti penanda rekam (lama / batas).
  Widget _chipAtas() => _merekam ? ChipRekamKamera(durasi: _durasi, batas: batasVideo) : _chipGps();

  Widget _fotoTerakhir() {
    final t = _terakhir;
    return Semantics(
      label: 'Foto Lokal',
      button: true,
      child: GestureDetector(
        onTap: _merekam ? null : () => unawaited(_bukaFotoLokal()),
        child: Container(
          width: 48,
          height: 48,
          decoration: BoxDecoration(
            color: Colors.white12,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: Colors.white54, width: 2),
          ),
          clipBehavior: Clip.antiAlias,
          child: t == null
              ? const Icon(Icons.photo_library_outlined, color: Colors.white54, size: 22)
              : Stack(fit: StackFit.expand, children: [
                  Image.file(FotoLokal.video(t.path) ? FotoLokal.mini(t) : t,
                      fit: BoxFit.cover, cacheWidth: 120, gaplessPlayback: true, errorBuilder: (_, __, ___) => const SizedBox.shrink()),
                  if (FotoLokal.video(t.path)) const Center(child: Icon(Icons.play_arrow_rounded, color: Colors.white, size: 22)),
                ]),
        ),
      ),
    );
  }

  /// Tab FOTO / VIDEO (yang aktif kuning). Tidak bisa berganti selama merekam atau memproses foto.
  Widget _tab() {
    Widget pilihan(String teks, bool aktif, Future<void> Function() ke) => GestureDetector(
          onTap: aktif || _merekam || _jepret ? null : () => unawaited(ke()),
          child: Padding(
            padding: const EdgeInsets.all(4),
            child: Text(teks,
                style:
                    TextStyle(color: aktif ? kuningKamera : (_merekam ? Colors.white24 : Colors.white54), fontWeight: FontWeight.w800, fontSize: 13)),
          ),
        );
    return Row(mainAxisSize: MainAxisSize.min, children: [
      pilihan('FOTO', !_video, _keFoto),
      const SizedBox(width: 14),
      pilihan('VIDEO', _video, _keVideo),
    ]);
  }

  Widget _zoomKamera(Axis arah) => PilihanZoomKamera(zoom: _zoom, zMin: _zMin, zMax: _zMax, onPilih: (z) => unawaited(_aturZoom(z)), arah: arah);

  Widget _pratinjau(CameraController c, bool layarLanskap) {
    final putar = putaranFisik(_arah, layarLanskap);
    final lanskap = layarLanskap || putar != 0;
    final r = c.value.aspectRatio;
    final sensor = r >= 1 ? r : 1 / r; // lebar / tinggi sensor (selalu >= 1)
    final rasio = lanskap ? sensor : 1 / sensor;
    // CameraPreview memutar dan mengubah rasionya begitu arah foto dikunci (saat jepret), sehingga gambar tiba-tiba menjadi
    // potret. Pada layar potret kita pakai tekstur kamera langsung dan mengatur putarannya sendiri.
    // Seluruh tampilan sudah diputar [putar]; gambar kamera menempel pada badan HP, jadi diputar balik agar tetap searah dunia.
    final gambar = AspectRatio(aspectRatio: 1 / sensor, child: c.buildPreview());
    final Widget kamera = layarLanskap ? CameraPreview(c) : (putar == 0 ? gambar : RotatedBox(quarterTurns: (4 - putar) % 4, child: gambar));
    return Center(
      child: AspectRatio(
        aspectRatio: rasio,
        child: GestureDetector(
          onScaleStart: (_) => _zAwal = _zoom,
          onScaleUpdate: (d) {
            if (d.pointerCount >= 2) unawaited(_aturZoom(zoomCubit(_zAwal, d.scale, _zMin, _zMax)));
          },
          child: Stack(fit: StackFit.expand, children: [
            kamera,
            IgnorePointer(child: StempelPratinjau(data: _dataPratinjau, peta: _peta)),
          ]),
        ),
      ),
    );
  }

  /// Pratinjau video: kotak serasio video (16:9) berisi PreviewView native + stempel pratinjau Flutter, ditata sama dengan foto.
  Widget _pratinjauVideo(bool layarLanskap) {
    const sensor = 16 / 9;
    final putar = putaranFisik(_arah, layarLanskap);
    final lanskap = layarLanskap || putar != 0;
    // Layar ikut berputar: PreviewView menegakkan gambarnya sendiri. Layar tetap potret: diputar balik seperti foto.
    // Struktur pohon tetap sama di semua arah (hanya angka putaran berubah) supaya pratinjau native tidak dibuat ulang.
    final kamera = RotatedBox(
      quarterTurns: layarLanskap ? 0 : (4 - putar) % 4,
      child: AspectRatio(
        aspectRatio: layarLanskap ? sensor : 1 / sensor,
        child: PratinjauVideo(key: _kunciPratinjauVideo, onSiap: () => unawaited(_bukaVideo())),
      ),
    );
    return Center(
      child: AspectRatio(
        aspectRatio: lanskap ? sensor : 1 / sensor,
        child: GestureDetector(
          onScaleStart: (_) => _zAwal = _zoom,
          onScaleUpdate: (d) {
            if (d.pointerCount >= 2) unawaited(_aturZoom(zoomCubit(_zAwal, d.scale, _zMin, _zMax)));
          },
          child: Stack(fit: StackFit.expand, children: [
            kamera,
            if (!_videoSiap)
              ColoredBox(
                color: latarKamera,
                child: Center(
                  child: _galat != null
                      ? Padding(
                          padding: const EdgeInsets.all(24),
                          child: Text(_galat!, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white)),
                        )
                      : const CircularProgressIndicator(),
                ),
              ),
            IgnorePointer(child: StempelPratinjau(data: _dataPratinjau, peta: _peta)),
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = _c;
    final siap = c != null && c.value.isInitialized;
    final layarLanskap = MediaQuery.of(context).orientation == Orientation.landscape;
    // HP dimiringkan tetapi layar tidak berputar: seluruh tampilan diputar dan ditata sebagai lanskap
    final putar = putaranFisik(_arah, layarLanskap);
    final lanskap = layarLanskap || putar != 0;

    final atas = [
      _bulat(Icons.close_rounded, 'Tutup kamera', _tutupLayar),
      _chipAtas(),
      _tombolLampu(siap),
    ];
    final bawah = [
      _fotoTerakhir(),
      _tombolAmbil(),
      _bulat(Icons.tune_rounded, 'Rincian pekerjaan', _bukaRincian),
    ];

    final isi = _video
        ? _pratinjauVideo(layarLanskap)
        : siap
            ? _pratinjau(c, layarLanskap)
            : Center(
                child: _galat != null
                    ? Padding(
                        padding: const EdgeInsets.all(24),
                        child: Text(_galat!, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white)),
                      )
                    : const CircularProgressIndicator(),
              );

    // Pratinjau dan tombol tidak bertumpuk (seperti Timemark): tombol di panel sendiri supaya stempel tidak tertutup.
    // Tombol kembali saat merekam = hentikan dulu, layar ditutup sesudah video tersimpan.
    return PopScope(
      canPop: !_merekam,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _tutupLayar();
      },
      child: Scaffold(
        backgroundColor: latarKamera,
        body: SafeArea(
          child: _putarTampilan(
            putar,
            lanskap
                ? Row(children: [
                    Expanded(
                      child: Stack(children: [
                        Positioned.fill(child: isi),
                        Positioned(top: 12, left: 12, child: _chipAtas()),
                        // zoom di tepi kanan pratinjau (panel samping sudah penuh)
                        Positioned(
                          right: 8,
                          top: 0,
                          bottom: 0,
                          child: Center(
                              child: PilihanZoomKamera(
                                  zoom: _zoom,
                                  zMin: _zMin,
                                  zMax: _zMax,
                                  onPilih: (z) => unawaited(_aturZoom(z)),
                                  arah: Axis.vertical,
                                  diAtasGambar: true)),
                        ),
                      ]),
                    ),
                    Container(
                      width: 92,
                      margin: const EdgeInsets.all(8),
                      decoration: BoxDecoration(color: Colors.white10, borderRadius: BorderRadius.circular(20)),
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Column(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                        atas.first,
                        _tombolLampu(siap),
                        _tombolAmbil(),
                        _fotoTerakhir(),
                        bawah.last,
                        _tab(),
                      ]),
                    ),
                  ])
                : Column(children: [
                    Expanded(
                      child: Stack(children: [
                        Positioned.fill(child: isi),
                        Positioned(top: 8, left: 14, right: 14, child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: atas)),
                      ]),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(top: 6, bottom: 12),
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        Center(child: _zoomKamera(Axis.horizontal)),
                        const SizedBox(height: 4),
                        _tab(),
                        const SizedBox(height: 12),
                        Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: bawah),
                      ]),
                    ),
                  ]),
          ),
        ),
      ),
    );
  }
}

/// Pratinjau stempel: Picture direkam lewat [gambarStempel] (penggambar yang sama dengan foto hasil), lalu dilukis.
/// Gambar ulang hanya saat ukuran / isi stempel berubah (jam tiap menit, koordinat, rincian, peta).
class StempelPratinjau extends StatefulWidget {
  const StempelPratinjau({super.key, required this.data, this.peta});
  final DataStempel data;
  final ui.Image? peta;

  @override
  State<StempelPratinjau> createState() => _StempelPratinjauState();
}

class _StempelPratinjauState extends State<StempelPratinjau> {
  ui.Picture? _gambar;
  String _kunci = '';
  int _urut = 0;

  String _kunciDari(Size u, DataStempel d, ui.Image? peta) => '${u.width.round()}x${u.height.round()}|${d.tanda}|${peta?.hashCode}';

  void _jadwal(Size u) {
    final k = _kunciDari(u, widget.data, widget.peta);
    if (k == _kunci || u.isEmpty) return;
    _kunci = k;
    final nomor = ++_urut;
    final data = widget.data, peta = widget.peta;
    scheduleMicrotask(() async {
      try {
        final rec = ui.PictureRecorder();
        await gambarStempel(Canvas(rec), u.width, u.height, data, peta: peta);
        final pic = rec.endRecording();
        if (!mounted || nomor != _urut) {
          pic.dispose();
          return;
        }
        setState(() {
          _gambar?.dispose();
          _gambar = pic;
        });
      } catch (_) {/* pratinjau gagal: foto hasil tetap dibuat terpisah */}
    });
  }

  @override
  void dispose() {
    _gambar?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, k) {
        final ukuran = Size(k.maxWidth, k.maxHeight);
        _jadwal(ukuran);
        return CustomPaint(size: ukuran, painter: _LukisPicture(_gambar));
      });
}

class _LukisPicture extends CustomPainter {
  _LukisPicture(this.gambar);
  final ui.Picture? gambar;

  @override
  void paint(Canvas canvas, Size size) {
    final g = gambar;
    if (g != null) canvas.drawPicture(g);
  }

  @override
  bool shouldRepaint(_LukisPicture old) => old.gambar != gambar;
}

/// Putaran seperempat (searah jarum jam) untuk menegakkan tampilan bila HP dipegang miring tetapi layar tetap potret
/// (rotasi otomatis mati). HP miring ke kiri (atas HP ke kiri) -> tampilan diputar searah jarum jam, miring ke kanan sebaliknya.
int putaranFisik(DeviceOrientation o, bool layarLanskap) {
  if (layarLanskap) return 0;
  return o == DeviceOrientation.landscapeLeft ? 1 : (o == DeviceOrientation.landscapeRight ? 3 : 0);
}

/// Posisi fisik HP dari gravitasi akselerometer (x ke kanan layar, y ke atas layar; bacaan = arah "atas" dunia).
/// Berpindah hanya bila sumbu lain menang dengan selisih jelas (histeresis); HP tergeletak datar mempertahankan arah terakhir.
DeviceOrientation arahDariGravitasi(double x, double y, double z, DeviceOrientation sebelum) {
  if (z.abs() > 8.5) return sebelum;
  final lanskapSebelum = sebelum == DeviceOrientation.landscapeLeft || sebelum == DeviceOrientation.landscapeRight;
  if (lanskapSebelum) {
    if (y.abs() > x.abs() + 2) return y >= 0 ? DeviceOrientation.portraitUp : DeviceOrientation.portraitDown;
    return x >= 0 ? DeviceOrientation.landscapeLeft : DeviceOrientation.landscapeRight;
  }
  if (x.abs() > y.abs() + 2) return x >= 0 ? DeviceOrientation.landscapeLeft : DeviceOrientation.landscapeRight;
  return y >= 0 ? DeviceOrientation.portraitUp : DeviceOrientation.portraitDown;
}

/// Arah fisik HP untuk perekam video (Surface.ROTATION_*): tegak 0, miring kiri 1, terbalik 2, miring kanan 3.
/// Sama dengan [putaranFisik] (miring kiri = 1, kanan = 3) ditambah terbalik, karena video juga boleh direkam terbalik.
int putaranVideo(DeviceOrientation o) => switch (o) {
      DeviceOrientation.portraitUp => 0,
      DeviceOrientation.landscapeLeft => 1,
      DeviceOrientation.portraitDown => 2,
      DeviceOrientation.landscapeRight => 3,
    };

/// Zoom hasil cubit: dihitung dari zoom saat cubit mulai x skala kumulatif, dijepit ke batas perangkat.
double zoomCubit(double awal, double skala, double zMin, double zMax) => (awal * skala).clamp(zMin, zMax).toDouble();
