import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api_client.dart';
import '../../core/deps.dart';
import '../../core/diagnosis.dart';
import '../../core/kode_error.dart';
import '../../core/lonceng.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../arsip/arsip_tim.dart';
import '../diagnosis/diagnosis_ui.dart';
import '../arsip/arsip_tim_view.dart';
import '../kamera/kamera_bebas_screen.dart';
import '../hartek/hartek_screen.dart';
import '../home/beranda_screen.dart';
import '../insdu/insdu_screen.dart';
import '../insjar/input_temuan_inspeksi_screen.dart';
import '../insjar/insjar_screen.dart';
import '../operasi/operasi_screen.dart';
import '../row/laporan_row_screen.dart';
import '../settings/pengaturan_screen.dart';
import '../wo/wo_tim_screen.dart';
import '../yandal/approval_p0_screen.dart';
import '../yandal/shift_yandal_screen.dart';

/// Kerangka dashboard (desain lama): latar bg-sisi.png 50%, bottom bar putih dengan gelembung navy.
/// PETUGAS: Laporan · Beranda · Pengaturan. ADMIN / SUPER / ADMIN_ES (v0.50): Operasi · Beranda · Pengaturan.
/// v1.0.11: tim ROW / HARTEK / YANDAL ber-menu OPS_WO_TIM: Laporan · Beranda · WO · Pengaturan; tim Inspeksi Gardu = tab Inspeksi Gardu.
/// v1.0.19 (permintaan Master Guswan 23 Okt 2026): Beranda selalu di tengah. Tim ber-WO: Laporan · WO · Beranda · Arsip · Pengaturan
/// (arsip keluar dari menu Laporan); lainnya tetap 3 menu. Kalender hanya di Beranda.
/// 24 Nov 2026: tab Arsip diganti Kamera (di kanan Beranda, semua yang punya menu OPS_KAMERA, termasuk admin); arsip kembali ke Laporan.
class DashboardShell extends StatefulWidget {
  const DashboardShell({super.key, required this.deps, required this.sesi, required this.onSesiBerubah});
  final Deps deps;
  final Sesi sesi;
  final void Function(Sesi?) onSesiBerubah;

  @override
  State<DashboardShell> createState() => _DashboardShellState();
}

class _DashboardShellState extends State<DashboardShell> with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  /// v1.0.27 (permintaan Master Guswan 23 Okt 2026): bar bawah muncul (naik + pudar) SEKALI saat dashboard pertama dibuka;
  /// [_masukBeranda] naik setiap tab Beranda dibuka lagi (Beranda mengulang animasi pop up kartunya).
  late final AnimationController _barMasuk = AnimationController(vsync: this, duration: const Duration(milliseconds: 650))..forward();
  final _masukBeranda = ValueNotifier<int>(0);

  /// 24 Nov 2026 (permintaan Master Guswan): tab Kamera di kanan Beranda, menggantikan tab Arsip tim (arsip kembali ke dalam menu
  /// Laporan / Shift). Ketuk Kamera membuka kamera layar penuh; tab aktif tidak berpindah.
  late final bool _kamera = widget.sesi.aksiMenu('OPS_KAMERA') != null;
  late final int _beranda = widget.sesi.petugasWo ? 2 : 1; // indeks Beranda (setelah Laporan / Shift dan tab WO)
  late int _tab = _beranda;

  /// v1.0.20 (permintaan Master Guswan 23 Okt 2026): navigator per tab, bottom bar tetap tampil di halaman rincian. Form dibuka
  /// di navigator akar (bukaForm) sehingga menutupi bar. [_dalam] = jumlah halaman di tiap tab (1 = halaman utama tab).
  final Map<int, GlobalKey<NavigatorState>> _nav = {};
  final Map<int, _PengamatTab> _pengamat = {};

  GlobalKey<NavigatorState> _navTab(int i) => _nav.putIfAbsent(i, () => GlobalKey<NavigatorState>(debugLabel: 'tab$i'));
  _PengamatTab _pengamatTab(int i) => _pengamat.putIfAbsent(i, _PengamatTab.new);

  /// Halaman bertumpuk di tab aktif ditutup dulu; di halaman utama tab lain = ke Beranda; di Beranda = keluar app.
  void _kembali() {
    final nav = _navTab(_tab).currentState;
    if (nav != null && nav.canPop()) {
      unawaited(nav.maybePop());
    } else if (_tab != _beranda) {
      _keTab(_beranda);
    } else {
      unawaited(SystemNavigator.pop());
    }
  }

  /// Ketuk tab yang sedang aktif = kembali ke halaman utama tab itu.
  void _pilihTab(int i) {
    if (_kamera && i == _beranda + 1) {
      unawaited(Navigator.of(context, rootNavigator: true)
          .push(MaterialPageRoute<void>(builder: (_) => KameraBebasScreen(sesi: widget.sesi, deps: widget.deps))));
      return;
    }
    if (i == _tab) {
      _navTab(i).currentState?.popUntil((r) => r.isFirst);
    } else {
      _keTab(i);
    }
  }

  /// Halaman tab: navigator sendiri (halaman utama = page deklaratif supaya sesi baru tetap sampai), halaman rincian
  /// diberi ruang di bawah setinggi bottom bar.
  Widget _tabDenganNavigator(int i, Widget halaman, double tinggiBar) => ValueListenableBuilder<int>(
        valueListenable: _pengamatTab(i).dalam,
        builder: (context, dalam, child) {
          final rincian = dalam > 1;
          return Padding(
            padding: EdgeInsets.only(bottom: rincian ? tinggiBar : 0),
            child: rincian ? MediaQuery.removePadding(context: context, removeBottom: true, child: child!) : child,
          );
        },
        child: Navigator(
          key: _navTab(i),
          observers: [_pengamatTab(i)],
          pages: [MaterialPage<void>(key: ValueKey('tab-$i'), child: halaman)],
          onDidRemovePage: (_) {},
        ),
      );

  @override
  void initState() {
    super.initState();
    _segarkanSesi();
    // 25 Nov 2026: diagnosis. Alasan app berhenti dibaca saat dibuka; kejadian baru / galat Dart menanyakan "Kirim laporan?"
    Diagnosis.catat('beranda dibuka');
    WidgetsBinding.instance.addObserver(this);
    Diagnosis.aktif.menunggu.addListener(_tawarkanLaporan);
    unawaited(Diagnosis.aktif.periksaKeluar().then((_) => _tawarkanLaporan()));
    // v1.0.19: lonceng notifikasi header (P0 / temuan untuk admin, WO untuk tim)
    Lonceng.i
      ..mulai(widget.deps.api, widget.sesi)
      ..buka = _bukaNotifikasi;
  }

  @override
  void didUpdateWidget(DashboardShell lama) {
    super.didUpdateWidget(lama);
    if (lama.sesi.token != widget.sesi.token) Lonceng.i.mulai(widget.deps.api, widget.sesi);
  }

  void _tawarkanLaporan() {
    if (!mounted) return;
    unawaited(tawarkanLaporanDiagnosis(context, widget.deps.api, widget.sesi));
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _tawarkanLaporan();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    Diagnosis.aktif.menunggu.removeListener(_tawarkanLaporan);
    Lonceng.i.berhenti();
    _barMasuk.dispose();
    _masukBeranda.dispose();
    super.dispose();
  }

  /// Item lonceng diketuk: WO = tab WO, P0 = Approval P0, temuan = Temuan Inspeksi.
  void _bukaNotifikasi(Map<String, dynamic> x) {
    final s = widget.sesi;
    // v1.0.20: langsung ke datanya (WO terbuka, P0 di tanggalnya + terbuka, temuan = rincian temuan)
    final tujuan = x['tujuan'] is Map ? Map<String, dynamic>.from(x['tujuan'] as Map) : const <String, dynamic>{};
    String t(String k) => '${tujuan[k] ?? ''}'.trim();
    switch ('${x['jenis']}') {
      case 'WO':
        if (s.petugasWo) {
          _keTab(1);
          Lonceng.i.tujuanWo.value = t('temuanId');
        }
      case 'P0':
        final p0 = '${x['kunci']}'.startsWith('P0:') ? '${x['kunci']}'.substring(3) : null;
        _keTab(0);
        unawaited(_navTab(0)
            .currentState
            ?.push(MaterialPageRoute<void>(builder: (_) => ApprovalP0Screen(deps: widget.deps, sesi: s, tanggalAwal: t('tanggal'), p0Id: p0))));
      case 'TEMUAN':
        _keTab(0);
        unawaited(_navTab(0)
            .currentState
            ?.push(MaterialPageRoute<void>(builder: (_) => InputTemuanInspeksiScreen(deps: widget.deps, sesi: s, bukaTemuanId: t('temuanId')))));
    }
  }

  /// Alur A: saat app dibuka & online -> cekSesi + getMaster + sync (tanpa menahan layar).
  Future<void> _segarkanSesi() async {
    try {
      final baru = await widget.deps.auth.cekSesi(widget.sesi);
      if (!mounted) return; // v0.62.5: sudah logout / ganti akun selama cekSesi berjalan
      widget.onSesiBerubah(baru);
      await widget.deps.master.segarkan(baru);
    } on ApiException catch (e) {
      if (e.kode == KodeError.sesiBerganti) return; // v0.62.5: sesi ini sudah bukan sesi aktif, jangan sync
      // offline atau sesi habis: SyncController / ApiClient yang menangani sesi habis
    } catch (_) {
      // offline (timeout / soket)
    }
    if (!mounted) return;
    await widget.deps.syncCtl.sinkron();
  }

  void _keTab(int i) {
    final keBeranda = i == _beranda && i != _tab;
    setState(() => _tab = i);
    if (keBeranda) _masukBeranda.value++;
  }

  @override
  Widget build(BuildContext context) {
    final halaman = [
      if (widget.sesi.modeAdmin)
        OperasiScreen(deps: widget.deps, sesi: widget.sesi)
      else if (widget.sesi.petugasYandal)
        ShiftYandalScreen(deps: widget.deps, sesi: widget.sesi, denganArsip: true) // v0.63.0; v1.0.16: TO P0 = tab WO di bottom bar
      // v1.0.17: Hartek / Inspeksi Jaringan / Inspeksi Gardu = pil "Hari ini | Arsip" (pola Laporan Harian ROW)
      else if (widget.sesi.petugasHartek) // v0.88.0: menu OPS_HARTEK_INPUT
        LaporanTimDenganArsip(
            hariIni: HartekScreen(deps: widget.deps, sesi: widget.sesi),
            arsip: ArsipTimView(deps: widget.deps, sesi: widget.sesi, modul: ModulArsipTim.hartek))
      else if (widget.sesi.petugasInsJar) // v1.0.0: menu OPS_INSJAR_INPUT
        LaporanTimDenganArsip(
            hariIni: InsJarScreen(deps: widget.deps, sesi: widget.sesi), arsip: ArsipTimView(deps: widget.deps, sesi: widget.sesi, modul: ModulArsipTim.insjar))
      else if (widget.sesi.petugasInsDu) // v1.0.11: menu OPS_INSDU_INPUT
        LaporanTimDenganArsip(
            hariIni: InsDuScreen(deps: widget.deps, sesi: widget.sesi), arsip: ArsipTimView(deps: widget.deps, sesi: widget.sesi, modul: ModulArsipTim.insdu))
      else
        LaporanRowScreen(deps: widget.deps, sesi: widget.sesi),
      if (widget.sesi.petugasWo) WoTimScreen(deps: widget.deps, sesi: widget.sesi), // v1.0.11: tab WO
      BerandaScreen(deps: widget.deps, sesi: widget.sesi, keLaporan: () => _keTab(0), masuk: _masukBeranda),
      if (_kamera) const SizedBox.shrink(), // tempat tab Kamera: ketukannya membuka layar kamera (lihat _pilihTab)
      PengaturanScreen(deps: widget.deps, sesi: widget.sesi, onLogout: () => widget.onSesiBerubah(null)),
    ];
    // v1.0.20: keyboard terbuka = bar disembunyikan (isian tidak tertutup); halaman tab mengatur insetnya sendiri
    final keyboard = MediaQuery.viewInsetsOf(context).bottom > 0;
    final tinggiBar = 80 + MediaQuery.paddingOf(context).bottom;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _kembali();
      },
      child: Scaffold(
        backgroundColor: Colors.transparent,
        extendBody: true,
        resizeToAvoidBottomInset: false,
        body: Container(
          color: AppColors.gading, // Hijau Mengalir: latar isi = gading polos (bg-sisi.png tidak dipakai lagi di kerangka)
          child: IndexedStack(index: _tab.clamp(0, halaman.length - 1), children: [
            for (var i = 0; i < halaman.length; i++) _tabDenganNavigator(i, halaman[i], keyboard ? 0 : tinggiBar),
          ]), // v1.0.11: tab WO bisa hilang saat menu berubah
        ),
        bottomNavigationBar: keyboard
            ? const SizedBox.shrink()
            : ValueListenableBuilder<int>(
                valueListenable: _pengamatTab(_tab.clamp(0, halaman.length - 1)).popup,
                builder: (context, popup, bar) => popup > 0
                    ? const SizedBox.shrink()
                    : AnimatedBuilder(
                        animation: _barMasuk,
                        child: bar,
                        builder: (context, bar) {
                          final v = Curves.easeOutBack.transform(_barMasuk.value);
                          return Opacity(
                            opacity: Curves.easeOut.transform(_barMasuk.value),
                            child: Transform.translate(offset: Offset(0, (1 - v) * 90), child: bar),
                          );
                        },
                      ),
                child: SisiBottomBar(
                  indeks: _tab.clamp(0, halaman.length - 1),
                  onPilih: _pilihTab,
                  pertama: widget.sesi.modeAdmin
                      ? const ItemNav('Operasi', Icons.dashboard_customize_outlined)
                      : widget.sesi.petugasYandal
                          ? const ItemNav('Shift', Icons.badge_outlined)
                          : widget.sesi.petugasHartek
                              ? const ItemNav('Laporan', Icons.handyman_rounded) // v1.0.26: menu Laporan Hartek
                              : widget.sesi.petugasInsJar
                                  ? const ItemNav('Inspeksi', Icons.travel_explore_rounded)
                                  : widget.sesi.petugasInsDu
                                      ? const ItemNav('Gardu', Icons.electrical_services_rounded)
                                      : const ItemNav('Laporan', Icons.assignment_outlined),
                  wo: widget.sesi.petugasWo,
                  kamera: _kamera,
                  labelWo: widget.sesi.petugasYandal ? 'TO P0' : 'WO', // v1.0.16: WO Yandal = TO P0
                ),
              ),
      ),
    );
  }
}

class ItemNav {
  const ItemNav(this.label, this.ikon);
  final String label;
  final IconData ikon;
}

/// Bilah bawah gaya pemutus (spec 2026-11-21-hijau-mengalir §9, sama dengan menu atas web): latar zona hijau, bus di atas,
/// tiap tab = pemutus di cabang bus; aktif = pemutus kuning petir bercahaya, lainnya bingkai hijau muda kosong.
class SisiBottomBar extends StatelessWidget {
  const SisiBottomBar({super.key, required this.indeks, required this.onPilih, required this.pertama, this.wo = false, this.kamera = false, this.labelWo = 'WO'});
  final int indeks;
  final ValueChanged<int> onPilih;
  final ItemNav pertama; // Laporan (PETUGAS) atau Operasi (admin, v0.50)
  final bool wo; // v1.0.11: tab WO tindak lanjut (tim ROW / HARTEK / YANDAL)
  final bool kamera; // 24 Nov 2026: tab Kamera di kanan Beranda (ada menu OPS_KAMERA)
  final String labelWo;

  List<ItemNav> get _item => [
        pertama,
        if (wo) ItemNav(labelWo, Icons.assignment_turned_in_outlined),
        const ItemNav('Beranda', Icons.home_rounded),
        if (kamera) const ItemNav('Kamera', Icons.photo_camera_outlined),
        const ItemNav('Pengaturan', Icons.settings_outlined),
      ];

  @override
  Widget build(BuildContext context) {
    // Area gesture/tombol sistem di bawah bar ikut hijau, supaya isi layar tidak terlihat di bawahnya.
    final bawah = MediaQuery.paddingOf(context).bottom;
    final item = _item;
    return ColoredBox(
      color: AppColors.zonaHijau,
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        SizedBox(
          height: 76, // ruang isi kerangka tetap 80 (tinggiBar)
          child: Stack(children: [
            const Positioned(left: 0, right: 0, top: 10, height: 3, child: ColoredBox(color: AppColors.barGaris)), // bus
            Row(children: [
              for (var i = 0; i < item.length; i++) Expanded(child: _Pemutus(item: item[i], aktif: i == indeks, onTap: () => onPilih(i))),
            ]),
          ]),
        ),
        SizedBox(height: bawah),
      ]),
    );
  }
}

class _Pemutus extends StatelessWidget {
  const _Pemutus({required this.item, required this.aktif, required this.onTap});
  final ItemNav item;
  final bool aktif;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final warna = aktif ? AppColors.accent600 : AppColors.barRedup;
    return InkWell(
      onTap: onTap,
      child: Column(children: [
        Container(width: 2, height: 3, margin: const EdgeInsets.only(top: 13), color: aktif ? AppColors.accent600 : AppColors.barGaris), // cabang bus
        Container(
          key: aktif ? const ValueKey('pemutus-aktif') : null,
          width: 16,
          height: 16,
          decoration: BoxDecoration(
            color: aktif ? AppColors.accent600 : AppColors.zonaHijau,
            borderRadius: BorderRadius.circular(2),
            border: Border.all(color: aktif ? AppColors.accent600 : AppColors.barGaris, width: 2.5),
            boxShadow: aktif ? [BoxShadow(color: AppColors.accent600.withValues(alpha: .55), blurRadius: 10)] : null,
          ),
        ),
        const SizedBox(height: 4),
        Icon(item.ikon, size: 20, color: warna),
        const SizedBox(height: 2),
        Text(item.label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: aktif ? 11.5 : 11, fontWeight: aktif ? FontWeight.w800 : FontWeight.w500, color: warna)),
      ]),
    );
  }
}

/// v1.0.20: menghitung halaman (PageRoute) dan lembar / menu (popup) di navigator satu tab. Halaman > 1 = rincian
/// (diberi ruang setinggi bar); popup terbuka = bar disembunyikan supaya tombol lembar bawah tidak tertimpa.
class _PengamatTab extends NavigatorObserver {
  final ValueNotifier<int> dalam = ValueNotifier<int>(0);
  final ValueNotifier<int> popup = ValueNotifier<int>(0);

  void _ubah(Route<dynamic> r, int n) => WidgetsBinding.instance.addPostFrameCallback((_) {
        final v = r is PageRoute ? dalam : popup;
        v.value = (v.value + n).clamp(0, 999);
      });

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) => _ubah(route, 1);

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) => _ubah(route, -1);

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) => _ubah(route, -1);
}
