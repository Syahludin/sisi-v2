import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/peta_offline_kendali.dart';
import '../../core/unduh_peta.dart';
import '../../theme/app_colors.dart';
import '../../widgets/popup_berhasil.dart';

/// Peta Offline di Pengaturan (kartu seperti Master Data) + bilah unduhan di Beranda.

String mb(int byte) => '${(byte / 1e6).toStringAsFixed(byte < 10e6 ? 1 : 0)} MB';

/// Kartu "Peta Offline" di Pengaturan (mockup wo-tim-peta-besar layar 3), seragam dengan kartu Master Data:
/// ikon, judul, keterangan, tombol Download. "Tersinkron `waktu`" hijau = master peta offline lengkap; gagal = kartu
/// merah, "Gagal sinkron `waktu`" menggantikan keterangan, tombol Coba Ulang (lanjut dari byte terakhir).
class DownloadPetaOfflineCard extends StatelessWidget {
  const DownloadPetaOfflineCard({super.key, required this.kendali});
  final KendaliPetaOffline kendali;

  static const _merah = Color(0xFFDC2626);
  static const _merahMuda = Color(0xFFFEE2E2);
  static const _merahGaris = Color(0xFFFCA5A5);
  static String _waktu(DateTime t) => DateFormat('dd MMM yyyy, HH:mm', 'id_ID').format(t.toLocal());

  Future<void> _download(BuildContext context) async {
    if (kendali.berjalan) return;
    await kendali.segarkanManifest();
    if (kendali.manifest == null) return;
    if (!kendali.perluUnduh) {
      if (context.mounted) await tampilPopupBerhasil(context, judul: 'Peta Offline sudah terbaru', keterangan: 'Semua lapisan peta sudah ada di HP');
      return;
    }
    var pakaiData = false;
    if (kendali.wifiSaja && !await kendali.cekWifi()) {
      if (!context.mounted) return;
      if (await tanyaPakaiData(context, kendali.sisaByte) != true) return;
      pakaiData = true;
    }
    await kendali.unduhSemua(pakaiData: pakaiData);
    if (context.mounted && kendali.lengkap && kendali.gagalPada == null) {
      await tampilPopupBerhasil(context, judul: 'Peta Offline berhasil didownload', keterangan: 'Tersimpan di HP, peta tetap tampil tanpa sinyal');
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: kendali,
        builder: (context, _) {
          final m = kendali.manifest;
          final jalan = kendali.berjalan;
          final gagal = !jalan && kendali.gagalPada != null && kendali.galat != null;
          final t = kendali.terakhirSinkron;
          final persen = m == null || m.ukuranTotal == 0
              ? 0
              : ((m.lapisan.fold<int>(0, (a, l) => a + (kendali.sedang == l.id ? kendali.diterima : (kendali.status[l.id]?.keadaan == KeadaanLapisan.terpasang ? l.ukuran : kendali.status[l.id]?.diterima ?? 0)))) * 100 ~/ m.ukuranTotal).clamp(0, 100);
          final String ket;
          final Color warnaKet;
          if (gagal) {
            ket = 'Gagal sinkron ${_waktu(kendali.gagalPada!)} · ${kendali.galat}';
            warnaKet = _merah;
          } else if (jalan) {
            ket = 'Mengunduh... $persen%';
            warnaKet = AppColors.success700;
          } else if (m == null) {
            ket = kendali.url.isEmpty ? 'Peta offline belum disediakan server' : 'Belum tersinkron';
            warnaKet = AppColors.neutral500;
          } else if (kendali.lengkap) {
            ket = 'Tersinkron ${t == null ? '' : _waktu(t)} · ${m.wilayah} · ${mb(m.ukuranTotal)}'.replaceAll('  ', ' ');
            warnaKet = AppColors.success700;
          } else {
            ket = 'Belum tersinkron · ${m.wilayah} ±${mb(m.ukuranTotal)}';
            warnaKet = AppColors.neutral500;
          }
          final warna = gagal ? _merah : AppColors.navy700;
          return Container(
            key: const Key('kartuPetaOffline'),
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: gagal ? _merahMuda : Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: gagal ? _merahGaris : AppColors.neutral200),
              boxShadow: [BoxShadow(color: (gagal ? _merah : AppColors.navy950).withValues(alpha: .055), blurRadius: 14, offset: const Offset(0, 5))],
            ),
            child: Column(children: [
              Padding(
                padding: const EdgeInsets.all(15),
                child: Row(children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(color: warna.withValues(alpha: .12), borderRadius: BorderRadius.circular(14)),
                    child: Icon(gagal ? Icons.error_outline_rounded : Icons.map_rounded, color: warna, size: 24),
                  ),
                  const SizedBox(width: 11),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('Peta Offline', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                      const SizedBox(height: 2),
                      Text(ket,
                          key: const Key('petaKeterangan'),
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 10.5, height: 1.2, color: warnaKet, fontWeight: FontWeight.w600)),
                    ]),
                  ),
                  const SizedBox(width: 8),
                  SizedBox(
                    height: 38,
                    child: gagal
                        ? OutlinedButton.icon(
                            key: const Key('petaCobaUlang'),
                            onPressed: () => _download(context),
                            icon: const Icon(Icons.refresh_rounded, size: 18),
                            label: const Text('Coba Ulang', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                            style: OutlinedButton.styleFrom(
                              side: const BorderSide(color: _merah),
                              foregroundColor: _merah,
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(11)),
                            ),
                          )
                        : FilledButton.icon(
                            key: const Key('petaDownload'),
                            onPressed: jalan || kendali.url.isEmpty ? null : () => _download(context),
                            icon: const Icon(Icons.download_rounded, size: 18),
                            label: const Text('Download', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                            style: FilledButton.styleFrom(
                              minimumSize: const Size(0, 38),
                              backgroundColor: AppColors.navy700,
                              padding: const EdgeInsets.symmetric(horizontal: 13),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(11)),
                            ),
                          ),
                  ),
                ]),
              ),
              if (m != null && (jalan || gagal)) ...[
                const Divider(height: 1),
                Container(
                  color: gagal ? Colors.white.withValues(alpha: .5) : AppColors.neutral50,
                  padding: const EdgeInsets.fromLTRB(15, 12, 15, 6),
                  child: Column(children: [for (final l in m.lapisan) _barisLapisan(l, gagal)]),
                ),
              ],
            ]),
          );
        },
      );

  Widget _barisLapisan(LapisanPeta l, bool gagal) {
    final st = kendali.status[l.id];
    final jalan = kendali.sedang == l.id;
    final n = jalan ? kendali.diterima : (st?.diterima ?? 0);
    final p = l.ukuran == 0 ? 0.0 : (n / l.ukuran).clamp(0.0, 1.0);
    final (String teks, Color warna, double nilai) = st?.keadaan == KeadaanLapisan.terpasang
        ? ('Selesai', AppColors.success700, 1.0)
        : jalan
            ? ('Mengunduh ${(p * 100).round()}%', AppColors.navy700, p)
            : gagal
                ? ('Gagal ${(p * 100).round()}%', _merah, p)
                : ('Menunggu', AppColors.neutral500, p);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: Text('${l.nama} · ${mb(l.ukuran)}', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600))),
          if (teks == 'Selesai') const Icon(Icons.check_circle_rounded, size: 14, color: AppColors.success700),
          const SizedBox(width: 4),
          Text(teks, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: warna)),
        ]),
        const SizedBox(height: 5),
        LinearProgressIndicator(value: nilai, minHeight: 5, borderRadius: BorderRadius.circular(5), color: warna, backgroundColor: AppColors.neutral200),
      ]),
    );
  }
}

Future<bool?> tanyaPakaiData(BuildContext context, int byte) => showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Tidak ada Wi-Fi'),
        content: Text('Peta offline ±${mb(byte)}. Unduh dengan data seluler?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Nanti')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Pakai data')),
        ],
      ),
    );

/// Beranda (mockup layar 2): bilah kecil unduhan di latar + tawaran sekali saat tanpa Wi-Fi. Kosong bila tidak ada apa-apa.
class BilahUnduhPeta extends StatelessWidget {
  const BilahUnduhPeta({super.key, required this.kendali});
  final KendaliPetaOffline kendali;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: kendali,
        builder: (context, _) {
          if (kendali.berjalan) {
            final p = kendali.total == 0 ? 0.0 : kendali.diterima / kendali.total;
            return Container(
              key: const Key('bilahUnduhPeta'),
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: AppColors.brand950, borderRadius: BorderRadius.circular(14)),
              child: Row(children: [
                const Icon(Icons.download_rounded, color: Colors.white, size: 20),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Text('Mengunduh peta offline', style: TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 4),
                    LinearProgressIndicator(value: p, minHeight: 5, color: const Color(0xFFC9A227), backgroundColor: Colors.white24),
                  ]),
                ),
                const SizedBox(width: 10),
                Text('${(p * 100).round()}%', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
              ]),
            );
          }
          if (kendali.tawarkanData) {
            return Container(
              key: const Key('tawaranPetaData'),
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.neutral200)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('Peta offline belum terpasang (±${mb(kendali.sisaByte)}). Unduh lewat Wi-Fi di Pengaturan › Peta Offline, atau pakai data seluler.',
                    style: const TextStyle(fontSize: 12.5)),
                Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                  TextButton(onPressed: kendali.nantiSaja, child: const Text('Nanti')),
                  TextButton(onPressed: () => kendali.unduhSemua(pakaiData: true), child: const Text('Pakai data')),
                ]),
              ]),
            );
          }
          return const SizedBox.shrink();
        },
      );
}
