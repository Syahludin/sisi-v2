import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import '../../core/gps.dart';
import '../../core/peta_offline.dart';
import '../../core/peta_tile.dart';
import '../../theme/app_colors.dart';
import 'wo_bantu.dart';
import 'wo_peta.dart';

/// Peta WO tim (mockup 9 Des 2026): semua temuan WO yang punya koordinat, filter penyulang, ketuk titik = kartu
/// informasi dengan tombol "Lihat Detail" dan "Navigasi". Warna titik: merah = baru, biru = dikerjakan, hijau = selesai.
/// 10 Des 2026 (permintaan Ketua): ditambah TITIK POSISI PETUGAS (bulatan biru berlabel "Anda") + jarak "… dari titik
/// Anda" di kartu titik WO, sesuai janji mockup yang dulu hanya teks contoh. GPS diminta saat peta dibuka saja.
class PetaWoTim extends StatefulWidget {
  const PetaWoTim({
    super.key,
    required this.daftar,
    required this.onLihatDetail,
    required this.onNavigasi,
    this.pilihId = '',
    this.onPilih,
    this.jumlahTanpaTitik = 0,
    this.onLihatDaftar,
    this.ambilPosisi,
    this.alirPosisi,
    this.tinggi = 330,
    this.penuh = false,
    this.onLayarPenuh,
  });

  /// WO yang dipetakan (sudah disaring tab + penyulang).
  final List<Map<String, dynamic>> daftar;
  final String pilihId;
  final void Function(Map<String, dynamic> t)? onPilih;
  final void Function(Map<String, dynamic> t) onLihatDetail;
  final void Function(Map<String, dynamic> t) onNavigasi;

  /// WO pada filter yang sama tetapi tanpa koordinat (tidak bisa dipetakan).
  final int jumlahTanpaTitik;
  final VoidCallback? onLihatDaftar;

  /// Jalur posisi petugas. null = GPS HP (produksi); tes mengisi pembaca palsu supaya tidak menyentuh perangkat.
  final Future<LatLng?> Function()? ambilPosisi;

  /// 10 Des 2026 (Peta Offline, K6): aliran posisi berkala (titik + akurasi m). null = GPS HP tiap 3 detik
  /// (produksi); tes mengisi aliran palsu. Bila [ambilPosisi] diisi tanpa aliran ini, tidak ada pembaruan berkala.
  final Stream<({LatLng titik, double akurasi})>? alirPosisi;

  /// Tinggi kotak peta (10 Des 2026, mockup wo-tim-peta-besar: peta mengisi sisa layar).
  final double tinggi;

  /// true = mode layar penuh: sudut tidak membulat, spanduk di bawah peta tidak ditampilkan.
  final bool penuh;

  /// Tombol ⛶ Layar penuh (null = tombol tidak tampil, mis. sudah di layar penuh).
  final VoidCallback? onLayarPenuh;

  static const warnaBaru = AppColors.red600, warnaKerja = Color(0xFF2563EB);

  /// Citra Esri (satelit). Di wilayah ULP Toboali citra resminya berhenti di zoom 18 — di atas itu servernya hanya
  /// mengirim ubin "tidak ada citra", jadi batas zoom citra = 18 dan ubin 18 diperbesar.
  static const urlSatelit = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

  /// Batas zoom peta (10 Des 2026, keputusan Ketua): peta jalan 19 (batas ubin OSM; z20+ ditolak server), citra 18.
  static const int zoomMaksPeta = 19, zoomMaksSatelit = 18;

  /// Alamat ubin sesuai pilihan tampilan.
  static String urlTile(bool satelit) => satelit ? urlSatelit : PetaTile.alamat(PetaTile.diingat);

  /// Batas zoom sesuai pilihan tampilan.
  static int zoomMaks(bool satelit) => satelit ? zoomMaksSatelit : zoomMaksPeta;

  /// Warna titik posisi petugas (biru tua, sama dengan "Dikerjakan" supaya palet tetap 3 warna).
  static const warnaPetugas = Color(0xFF1D4ED8);

  static Color warnaStatus(String status) =>
      status == StatusWo.selesai ? AppColors.success700 : status == StatusWo.dikerjakan ? warnaKerja : warnaBaru;

  /// Jarak untuk manusia: di bawah 1 km dalam meter, di atasnya dalam km.
  static String teksJarak(double meter) {
    if (meter.isNaN || meter < 0) return '-';
    if (meter < 1000) return '${meter.round()} m';
    final km = meter / 1000;
    return '${km < 10 ? km.toStringAsFixed(1) : km.round().toString()} km';
  }

  @override
  State<PetaWoTim> createState() => _PetaWoTimState();
}

class _PetaWoTimState extends State<PetaWoTim> {
  final _peta = MapController();
  LatLng? _saya;
  String? _galatPosisi;
  bool _cariPosisi = false;
  bool _satelit = false;

  // 10 Des 2026 (Peta Offline): posisi petugas diperbarui berkala (panel panah/jarak/getar dihapus atas permintaan Ketua)
  StreamSubscription<({LatLng titik, double akurasi})>? _subPosisi;

  @override
  void initState() {
    super.initState();
    ModeOffline.aktifNotifier.addListener(_offlineBerubah);
    unawaited(_ambilPosisi());
    if (widget.alirPosisi != null) _mulaiAliran();
  }

  @override
  void dispose() {
    ModeOffline.aktifNotifier.removeListener(_offlineBerubah);
    unawaited(_subPosisi?.cancel());
    _peta.dispose();
    super.dispose();
  }

  void _offlineBerubah() {
    if (mounted) setState(() {});
  }

  static LocationSettings _setelanBerkala() => !kIsWeb && defaultTargetPlatform == TargetPlatform.android
      ? AndroidSettings(accuracy: LocationAccuracy.high, distanceFilter: 0, intervalDuration: const Duration(seconds: 3))
      : const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 0);

  /// Mulai pembaruan berkala (K6): posisi tiap 3 detik, hanya selama layar ini terbuka.
  void _mulaiAliran() {
    if (_subPosisi != null) return;
    final alir = widget.alirPosisi ??
        (widget.ambilPosisi != null
            ? null
            : Geolocator.getPositionStream(locationSettings: _setelanBerkala())
                .where((p) => p.accuracy.isFinite && p.accuracy > 0)
                .map((p) => (titik: LatLng(p.latitude, p.longitude), akurasi: p.accuracy)));
    if (alir == null) return;
    _subPosisi = alir.listen((p) {
      if (!mounted) return;
      setState(() {
        _saya = p.titik;
        _galatPosisi = null;
      });
    }, onError: (_) {});
  }

  /// Ambil posisi petugas sekali. Gagal (GPS mati / izin ditolak) tidak mengganggu titik WO — hanya pita keterangan.
  Future<void> _ambilPosisi({bool mintaIzin = false}) async {
    if (_cariPosisi) return;
    setState(() => _cariPosisi = true);
    try {
      final ambil = widget.ambilPosisi;
      if (ambil != null) {
        final p = await ambil();
        if (!mounted) return;
        setState(() {
          _saya = p;
          _galatPosisi = p == null ? 'Posisi petugas belum terbaca.' : null;
        });
        return;
      }
      final galat = await Gps.siapkan(mintaIzin: mintaIzin);
      if (galat != null) {
        if (mounted) setState(() => _galatPosisi = galat);
        return;
      }
      final p = await Geolocator.getLastKnownPosition() ?? await Gps.sampelPertama(batas: const Duration(seconds: 15));
      if (!mounted) return;
      setState(() {
        _saya = p == null ? null : LatLng(p.latitude, p.longitude);
        _galatPosisi = p == null ? 'Posisi petugas belum terbaca. Coba di tempat terbuka.' : null;
      });
      _mulaiAliran(); // izin + GPS siap: pembaruan berkala tiap 3 detik
    } catch (_) {
      if (mounted) setState(() => _galatPosisi = 'Posisi petugas belum terbaca.');
    } finally {
      if (mounted) setState(() => _cariPosisi = false);
    }
  }

  /// Tombol "Titik saya": belum ada posisi = minta lagi, sudah ada = pusatkan kamera ke petugas.
  void _titikSaya() {
    final s = _saya;
    if (s == null) {
      unawaited(_ambilPosisi(mintaIzin: true));
      return;
    }
    _peta.move(s, 17);
  }

  /// Tukar peta jalan <-> citra. Citra berhenti di zoom 18, jadi kamera diturunkan bila sedang lebih dekat.
  void _ubahSatelit() {
    setState(() => _satelit = !_satelit);
    final z = _peta.camera.zoom;
    final maks = PetaWoTim.zoomMaks(_satelit).toDouble();
    if (z > maks) _peta.move(_peta.camera.center, maks);
  }

  @override
  Widget build(BuildContext context) {
    final daftar = widget.daftar;
    final tit = [for (final t in daftar) titikWo(t)!];
    final pilih = daftar.where((t) => teksWo(t['temuanId']) == widget.pilihId).firstOrNull;
    final saya = _saya;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SizedBox(
        height: widget.tinggi,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(widget.penuh ? 0 : 16),
          child: Stack(children: [
            FlutterMap(
              mapController: _peta,
              // kunci berubah saat filter/tab berubah supaya kamera pas ke titik yang tampil (posisi petugas tidak ikut
              // menggeser kamera: peta tetap fokus ke titik WO, petugas bisa dipusatkan lewat tombol "Titik saya").
              key: ValueKey('peta-wo-${daftar.length}-${daftar.isEmpty ? '' : teksWo(daftar.first['temuanId'])}'),
              options: MapOptions(
                initialCameraFit: tit.isEmpty ? null : CameraFit.coordinates(coordinates: tit, padding: const EdgeInsets.all(48), maxZoom: 16),
                initialCenter: const LatLng(-3.0, 106.45),
                initialZoom: 11,
                // 10 Des 2026: batas zoom supaya tidak masuk wilayah tanpa ubin (z20+ ditolak OSM; citra Esri berhenti di 18)
                maxZoom: PetaWoTim.zoomMaks(_satelit).toDouble(),
                // 10 Des 2026: warna latar lembut saat tile belum tiba (bukan putih kosong yang terlihat seperti galat)
                backgroundColor: const Color(0xFFE7EDE9),
                interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
                onTap: (_, __) => widget.onPilih?.call(const <String, dynamic>{}),
              ),
              children: [
                TileLayer(
                    urlTemplate: PetaWoTim.urlTile(_satelit),
                    userAgentPackageName: 'id.co.pln.toboali.sisi_row',
                    tileProvider: _satelit ? PetaTile.penyediaSatelit : PetaTile.penyediaApp,
                    // tile di sekitar layar disimpan lebih banyak, jadi zoom cepat tidak memicu pemuatan ulang penuh
                    keepBuffer: 4,
                    maxNativeZoom: PetaWoTim.zoomMaks(_satelit)),
                if (saya != null)
                  CircleLayer(circles: [
                    CircleMarker(
                        point: saya,
                        radius: 28,
                        useRadiusInMeter: true,
                        color: PetaWoTim.warnaPetugas.withValues(alpha: .16),
                        borderColor: PetaWoTim.warnaPetugas.withValues(alpha: .35),
                        borderStrokeWidth: 1),
                  ]),
                MarkerLayer(markers: [
                  for (final t in daftar)
                    Marker(
                      point: titikWo(t)!,
                      width: 34,
                      height: 34,
                      child: GestureDetector(
                        onTap: () => widget.onPilih?.call(t),
                        child: Icon(Icons.location_on_rounded,
                            size: teksWo(t['temuanId']) == widget.pilihId ? 38 : 32,
                            color: PetaWoTim.warnaStatus(statusWoDari(t)),
                            shadows: const [Shadow(color: Color(0x66000000), blurRadius: 4)]),
                      ),
                    ),
                  if (saya != null)
                    Marker(
                      point: saya,
                      width: 34,
                      height: 34,
                      child: IgnorePointer(
                        child: Center(
                          child: Container(
                            key: const ValueKey('wo-titik-petugas'),
                            width: 20,
                            height: 20,
                            decoration: BoxDecoration(
                              color: Colors.white,
                              shape: BoxShape.circle,
                              border: Border.all(color: PetaWoTim.warnaPetugas, width: 3.5),
                              boxShadow: const [BoxShadow(color: Color(0x44000000), blurRadius: 4)],
                            ),
                          ),
                        ),
                      ),
                    ),
                ]),
              ],
            ),
            Positioned(
              top: 8,
              left: 8,
              child: Material(
                color: Colors.white.withValues(alpha: .94),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: const BorderSide(color: AppColors.neutral200)),
                child: IconButton(
                  key: const ValueKey('wo-titik-saya'),
                  tooltip: saya == null ? 'Tampilkan posisi saya' : 'Pusatkan ke posisi saya',
                  visualDensity: VisualDensity.compact,
                  onPressed: _cariPosisi ? null : _titikSaya,
                  icon: Icon(Icons.my_location_rounded, size: 20, color: saya == null ? AppColors.neutral500 : PetaWoTim.warnaPetugas),
                ),
              ),
            ),
            Positioned(
              top: 52,
              left: 8,
              child: Material(
                color: Colors.white.withValues(alpha: .94),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: const BorderSide(color: AppColors.neutral200)),
                child: IconButton(
                  key: const ValueKey('wo-peta-satelit'),
                  tooltip: _satelit ? 'Peta jalan' : 'Citra satelit',
                  visualDensity: VisualDensity.compact,
                  onPressed: _ubahSatelit,
                  icon: Icon(_satelit ? Icons.map_rounded : Icons.satellite_alt_rounded,
                      size: 20, color: _satelit ? PetaWoTim.warnaPetugas : AppColors.neutral500),
                ),
              ),
            ),
            if (widget.onLayarPenuh != null)
              Positioned(
                top: 96,
                left: 8,
                child: Material(
                  color: Colors.white.withValues(alpha: .94),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: const BorderSide(color: AppColors.neutral200)),
                  child: IconButton(
                    key: const ValueKey('wo-layar-penuh'),
                    tooltip: 'Layar penuh',
                    visualDensity: VisualDensity.compact,
                    onPressed: widget.onLayarPenuh,
                    icon: const Icon(Icons.fullscreen_rounded, size: 22, color: AppColors.neutral700),
                  ),
                ),
              ),
            Positioned(
              top: 8,
              right: 8,
              child: _Legenda(
                  selesai: daftar.any((t) => statusWoDari(t) == StatusWo.selesai), adaPetugas: saya != null),
            ),
            if (ModeOffline.aktifNotifier.value)
              const Positioned(
                bottom: 8,
                left: 8,
                child: IgnorePointer(
                  child: DecoratedBox(
                    key: ValueKey('wo-chip-offline'),
                    decoration: BoxDecoration(color: Color(0xEB153F2C), borderRadius: BorderRadius.all(Radius.circular(99))),
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                      child: Text('● OFFLINE · peta dari HP', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Colors.white)),
                    ),
                  ),
                ),
              ),
            if (daftar.isEmpty)
              const Center(
                child: Card(child: Padding(padding: EdgeInsets.all(14), child: Text('Tidak ada WO berkoordinat pada filter ini.', style: TextStyle(fontWeight: FontWeight.w700)))),
              ),
            if (pilih != null)
              Positioned(
                left: 8,
                right: 8,
                bottom: 8,
                child: KartuTitikWo(
                  t: pilih,
                  posisi: saya,
                  onLihatDetail: () => widget.onLihatDetail(pilih),
                  onNavigasi: () => widget.onNavigasi(pilih),
                  navigasiTampil: !ModeOffline.aktifNotifier.value, // K8: Google Maps disembunyikan saat offline
                  onTutup: () => widget.onPilih?.call(const <String, dynamic>{}),
                ),
              ),
          ]),
        ),
      ),
      if (_galatPosisi != null && !widget.penuh)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Material(
            color: const Color(0xFFEFF4FB),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: Color(0xFFBFD2EA))),
            child: InkWell(
              key: const ValueKey('wo-posisi-gagal'),
              borderRadius: BorderRadius.circular(12),
              onTap: _cariPosisi ? null : () => unawaited(_ambilPosisi(mintaIzin: true)),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 8),
                child: Row(children: [
                  const Icon(Icons.my_location_rounded, size: 16, color: Color(0xFF1D4ED8)),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text('Posisi petugas belum aktif: $_galatPosisi',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF1B3A66))),
                  ),
                  const Text('Aktifkan', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: Color(0xFF1D4ED8))),
                ]),
              ),
            ),
          ),
        ),
      if (widget.jumlahTanpaTitik > 0 && !widget.penuh)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Material(
            color: const Color(0xFFFFF8E1),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: Color(0xFFE9D08A))),
            child: InkWell(
              key: const ValueKey('wo-tanpa-titik'),
              borderRadius: BorderRadius.circular(12),
              onTap: widget.onLihatDaftar,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 8),
                child: Row(children: [
                  Expanded(
                    child: Text('${widget.jumlahTanpaTitik} WO tanpa koordinat · lihat daftar',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF5C4500))),
                  ),
                  const Icon(Icons.chevron_right_rounded, size: 18, color: Color(0xFF7A5C00)),
                ]),
              ),
            ),
          ),
        ),
    ]);
  }
}

class _Legenda extends StatelessWidget {
  const _Legenda({required this.selesai, this.adaPetugas = false});
  final bool selesai;
  final bool adaPetugas;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: .94),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: AppColors.neutral200),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _baris(PetaWoTim.warnaBaru, 'Baru'),
          _baris(PetaWoTim.warnaKerja, 'Dikerjakan'),
          if (selesai) _baris(AppColors.success700, 'Selesai'),
          if (adaPetugas) _baris(PetaWoTim.warnaPetugas, 'Anda'),
        ]),
      );

  Widget _baris(Color w, String t) => Padding(
        padding: const EdgeInsets.only(top: 1),
        child: Row(children: [
          Container(width: 8, height: 8, decoration: BoxDecoration(color: w, shape: BoxShape.circle)),
          const SizedBox(width: 5),
          Text(t, style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: AppColors.neutral500)),
        ]),
      );
}

/// Kartu informasi satu titik WO (mockup): kode + status, jenis temuan, penyulang · section, jarak dari titik petugas,
/// tombol Lihat Detail + Navigasi.
class KartuTitikWo extends StatelessWidget {
  const KartuTitikWo(
      {super.key, required this.t, required this.onLihatDetail, required this.onNavigasi, this.onTutup, this.posisi, this.navigasiTampil = true});

  /// false = HP tanpa sinyal (K8): tombol Navigasi (Google Maps) disembunyikan.
  final bool navigasiTampil;

  final Map<String, dynamic> t;
  final VoidCallback onLihatDetail, onNavigasi;
  final VoidCallback? onTutup;

  /// Posisi petugas (null = belum terbaca): memunculkan baris "… dari titik Anda".
  final LatLng? posisi;

  @override
  Widget build(BuildContext context) {
    final s = statusWoDari(t);
    final (warna, latar, label) = s == StatusWo.selesai
        ? (AppColors.success700, AppColors.success100, 'Selesai')
        : s == StatusWo.dikerjakan
            ? (PetaWoTim.warnaKerja, const Color(0xFFE6EFFA), 'Dikerjakan')
            : (AppColors.red700, AppColors.red100, 'Baru');
    final lokasi = [teksWo(t['penyulang']), teksWo(t['section'])].where((x) => x.isNotEmpty).join(' · ');
    final titik = titikWo(t);
    final jarak = posisi == null || titik == null
        ? null
        : PetaWoTim.teksJarak(Gps.jarakM(posisi!.latitude, posisi!.longitude, titik.latitude, titik.longitude));
    return Material(
      color: Colors.white,
      elevation: 6,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 10, 8, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Row(children: [
            Expanded(
              child: Text(teksWo(t['kodeTemuan']).isEmpty ? 'WO' : teksWo(t['kodeTemuan']),
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: AppColors.brand950)),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
              decoration: BoxDecoration(color: latar, borderRadius: BorderRadius.circular(99)),
              child: Text(label, style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w900, color: warna)),
            ),
            if (onTutup != null)
              IconButton(
                key: const ValueKey('wo-kartu-tutup'),
                tooltip: 'Tutup',
                visualDensity: VisualDensity.compact,
                onPressed: onTutup,
                icon: const Icon(Icons.close_rounded, size: 18, color: AppColors.neutral500),
              ),
          ]),
          Text(teksWo(t['jenisTemuan']), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.neutral700)),
          if (lokasi.isNotEmpty) Text(lokasi, style: const TextStyle(fontSize: 11.5, color: AppColors.neutral500)),
          if (jarak != null)
            Padding(
              padding: const EdgeInsets.only(top: 3),
              child: Text('📍 $jarak dari titik Anda',
                  key: const ValueKey('wo-jarak-petugas'),
                  style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: PetaWoTim.warnaPetugas)),
            ),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(
              child: FilledButton.icon(
                key: const ValueKey('wo-lihat-detail'),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(44)),
                onPressed: onLihatDetail,
                icon: const Icon(Icons.open_in_new_rounded, size: 18),
                label: const Text('Lihat Detail'),
              ),
            ),
            if (navigasiTampil) const SizedBox(width: 8),
            if (navigasiTampil)
            Expanded(
              child: OutlinedButton.icon(
                key: const ValueKey('wo-navigasi'),
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(44)),
                onPressed: onNavigasi,
                icon: const Icon(Icons.navigation_outlined, size: 18),
                label: const Text('Navigasi'),
              ),
            ),
          ]),
        ]),
      ),
    );
  }
}
