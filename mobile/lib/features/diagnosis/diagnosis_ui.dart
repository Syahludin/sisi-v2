import 'dart:async';

import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/api_client.dart';
import '../../core/diagnosis.dart';
import '../../core/sesi.dart';
import '../../core/versi.dart';
import '../../theme/app_colors.dart';
import '../../widgets/sisi_loader.dart';

/// Tanyakan ke petugas apakah laporan kejadian tertunda mau dikirim (app sempat berhenti sendiri / galat). Dipanggil dari Beranda
/// saat dibuka, saat app kembali ke depan, dan saat ada kejadian baru. Tidak menampilkan apa pun bila tidak ada yang belum ditanya.
/// Satu dialog sekaligus ([_terbuka]); Nanti = kejadian itu tidak ditanyakan lagi (tetap bisa dikirim dari menu Diagnosis).
bool _terbuka = false;

Future<void> tawarkanLaporanDiagnosis(
    BuildContext context, ApiClient api, Sesi sesi,
    {Diagnosis? diagnosis}) async {
  final d = diagnosis ?? Diagnosis.aktif;
  if (_terbuka) return;
  final baru = (await d.tertunda()).where((k) => !k.ditanya).toList();
  if (baru.isEmpty || !context.mounted) return;
  _terbuka = true;
  try {
    final kirim = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (c) => AlertDialog(
        icon: const Icon(Icons.support_agent_rounded,
            size: 34, color: AppColors.brand700),
        title: const Text('Aplikasi sempat berhenti sendiri'),
        content: const Text(
          'SiSi mencatat aplikasi berhenti tidak wajar di HP ini. Kirim laporan ke tim SiSi supaya bisa diperbaiki?\n\n'
          'Isi laporan: model HP, versi Android, versi aplikasi, dan jejak singkat. Tanpa data pekerjaan, nama, atau lokasi.',
          style: TextStyle(fontSize: 14, height: 1.4),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Nanti')),
          FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Kirim Laporan')),
        ],
      ),
    );
    if (kirim != true) {
      await d.tandaiDitanya();
      return;
    }
    var ok = 0;
    var sebab = HasilKirim.terkirim;
    for (final k in baru) {
      final h = await d.kirim(api, sesi.token, k);
      if (h.diterimaServer) {
        ok++;
      } else {
        sebab = h;
      }
    }
    await d.tandaiDitanya();
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(ok == baru.length
            ? 'Terima kasih, laporan terkirim.'
            : 'Laporan belum terkirim: ${sebab.label}. Coba lagi dari halaman Diagnosis (ketuk kartu versi 5 kali).'),
      ));
    }
  } finally {
    _terbuka = false;
  }
}

/// Menu Diagnosis (tersembunyi: ketuk kartu versi aplikasi 5 kali di Pengaturan): saklar layanan latar, alasan app berhenti,
/// kirim laporan, bagikan catatan.
class DiagnosisScreen extends StatefulWidget {
  const DiagnosisScreen(
      {super.key, required this.api, required this.sesi, this.diagnosis});
  final ApiClient api;
  final Sesi sesi;
  final Diagnosis? diagnosis;

  @override
  State<DiagnosisScreen> createState() => _DiagnosisScreenState();
}

class _DiagnosisScreenState extends State<DiagnosisScreen> {
  late final Diagnosis _d = widget.diagnosis ?? Diagnosis.aktif;
  bool _muat = true, _latar = true, _kirim = false;
  String _model = '', _android = '';
  List<KeluarApp> _keluar = const [];
  List<String> _jejak = const [];
  List<KejadianDiagnosis> _antre = const [];

  @override
  void initState() {
    super.initState();
    unawaited(_segarkan());
  }

  Future<void> _segarkan() async {
    final info = await _d.infoPerangkat();
    final latar = await _d.layananLatarAktif();
    final jejak = await _d.jejak();
    final antre = await _d.tertunda();
    if (!mounted) return;
    setState(() {
      _muat = false;
      _latar = latar;
      _model = info.model;
      _android = info.android;
      _keluar = info.keluar.toList()
        ..sort((a, b) => b.waktuMs.compareTo(a.waktuMs));
      _jejak = jejak.reversed.toList();
      _antre = antre.reversed.toList();
    });
  }

  void _info(String t) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _ubahLatar(bool v) async {
    await _d.aturLayananLatar(v);
    if (!mounted) return;
    setState(() => _latar = v);
    _info(v
        ? 'Layanan latar dinyalakan. Berlaku saat ada data belum terkirim.'
        : 'Layanan latar dimatikan. Data tetap terkirim saat aplikasi dibuka.');
  }

  /// Kirim kejadian tertunda LEBIH DULU, catatan keadaan sekarang sesudahnya: kegagalan catatan tidak lagi
  /// menutupi hasil kejadian penting (10 Des 2026, Ketua: "kirim log ke server tapi gagal").
  Future<void> _kirimSekarang() async {
    setState(() => _kirim = true);
    try {
      final antre = await _d.tertunda();
      final hasil = <HasilKirim, int>{};
      void hitung(HasilKirim h) => hasil[h] = (hasil[h] ?? 0) + 1;
      for (final k in antre) {
        hitung(await _d.kirim(widget.api, widget.sesi.token, k));
      }
      hitung(await _d.kirim(
          widget.api, widget.sesi.token, await _d.kejadianManual()));
      if (!mounted) return;
      await _tampilHasil(hasil);
    } finally {
      if (mounted) setState(() => _kirim = false);
      unawaited(_segarkan());
    }
  }

  /// Lembar hasil per jenis: terkirim / sudah pernah / tertunda batas per jam / gagal + sebabnya.
  /// Tombol Coba lagi hanya muncul bila masih ada yang belum diterima server.
  Future<void> _tampilHasil(Map<HasilKirim, int> hasil) async {
    final urut = [
      HasilKirim.terkirim,
      HasilKirim.duplikat,
      HasilKirim.terlaluSering,
      HasilKirim.sesiHabis,
      HasilKirim.wajibUpdate,
      HasilKirim.tanpaSinyal,
      HasilKirim.galatServer,
    ].where((h) => (hasil[h] ?? 0) > 0).toList();
    final adaGagal = urut.any((h) => !h.diterimaServer);
    final lagi = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Hasil kirim log',
            style: TextStyle(fontWeight: FontWeight.w800)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final h in urut)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Text('${hasil[h]} \u00b7 ${h.label}',
                    style: const TextStyle(fontSize: 13.5, height: 1.3)),
              ),
            if (adaGagal) ...[
              const SizedBox(height: 8),
              const Text(
                  'Yang tertunda / gagal tetap tersimpan di HP dan bisa dikirim lagi.',
                  style:
                      TextStyle(fontSize: 12.5, color: AppColors.neutral500)),
            ],
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Tutup')),
          if (adaGagal)
            FilledButton(
                onPressed: () => Navigator.pop(c, true),
                child: const Text('Coba lagi')),
        ],
      ),
    );
    if (lagi == true && mounted) await _kirimSekarang();
  }

  /// dd/MM HH:mm waktu lokal untuk daftar kejadian menunggu.
  static String _waktuPendek(DateTime w) {
    final l = w.toLocal();
    String d2(int n) => n.toString().padLeft(2, '0');
    return '${d2(l.day)}/${d2(l.month)} ${d2(l.hour)}:${d2(l.minute)}';
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.neutral100,
        appBar: AppBar(title: const Text('Diagnosis')),
        body: _muat
            ? const Center(child: SisiLoader(ukuran: 40))
            : ListView(padding: const EdgeInsets.all(16), children: [
                _Kartu(children: [
                  Text('SiSi $versiApp',
                      style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy900)),
                  const SizedBox(height: 2),
                  Text('$_model · Android $_android',
                      style: const TextStyle(
                          fontSize: 12.5, color: AppColors.neutral500)),
                ]),
                const SizedBox(height: 12),
                _Kartu(children: [
                  Text('Menunggu dikirim (${_antre.length})',
                      style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy900)),
                  const SizedBox(height: 6),
                  if (_antre.isEmpty)
                    const Text(
                        'Tidak ada kejadian menunggu. Tombol kirim tetap mengirim catatan keadaan sekarang.',
                        style: TextStyle(
                            fontSize: 12.5, color: AppColors.neutral500))
                  else ...[
                    const Text(
                        'Ini isi yang akan dikirim: waktu dan sebab yang dicatat HP.',
                        style: TextStyle(
                            fontSize: 12.5, color: AppColors.neutral500)),
                    const SizedBox(height: 6),
                    for (final k in _antre)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 3),
                        child: Text(
                          '${_waktuPendek(k.waktu)}  ${k.alasan}',
                          style: const TextStyle(
                              fontSize: 12.5, color: AppColors.neutral700),
                        ),
                      ),
                  ],
                ]),
                const SizedBox(height: 12),
                _Kartu(children: [
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Layanan latar sinkron',
                        style: TextStyle(
                            fontSize: 14, fontWeight: FontWeight.w800)),
                    subtitle: const Text(
                      'Menjaga sinkron berjalan saat aplikasi di latar. Matikan bila aplikasi sering keluar sendiri beberapa detik setelah masuk.',
                      style: TextStyle(fontSize: 12.5),
                    ),
                    value: _latar,
                    onChanged: _ubahLatar,
                  ),
                ]),
                const SizedBox(height: 12),
                _Kartu(children: [
                  const Text('Alasan aplikasi berhenti (terbaru)',
                      style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy900)),
                  const SizedBox(height: 6),
                  if (_keluar.isEmpty)
                    const Text(
                        'Tidak ada catatan (Android 10 ke bawah tidak menyimpannya).',
                        style: TextStyle(
                            fontSize: 12.5, color: AppColors.neutral500))
                  else
                    for (final k in _keluar.take(5))
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 3),
                        child: Text(
                          '${DateTime.fromMillisecondsSinceEpoch(k.waktuMs).toLocal().toString().substring(0, 16)}  ${k.nama}'
                          '${k.takWajar ? '  ⚠' : ''}${k.keterangan.isEmpty ? '' : '\n${k.keterangan}'}',
                          style: TextStyle(
                              fontSize: 12.5,
                              color: k.takWajar
                                  ? AppColors.red700
                                  : AppColors.neutral700),
                        ),
                      ),
                ]),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: _kirim ? null : _kirimSekarang,
                  icon: _kirim
                      ? const SisiLoader(ukuran: 18, warna: Colors.white)
                      : const Icon(Icons.send_rounded),
                  label: Text(_antre.isNotEmpty
                      ? 'Kirim laporan (${_antre.length} kejadian + catatan ini)'
                      : 'Kirim laporan sekarang'),
                  style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(50)),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () async => Share.share(await _d.teksBagikan(),
                      subject: 'Diagnosis SiSi'),
                  icon: const Icon(Icons.share_rounded),
                  label: const Text('Bagikan catatan (tanpa sinyal)'),
                  style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(50)),
                ),
                const SizedBox(height: 12),
                _Kartu(children: [
                  const Text('Jejak peristiwa (terbaru di atas)',
                      style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy900)),
                  const SizedBox(height: 6),
                  if (_jejak.isEmpty)
                    const Text('Belum ada.',
                        style: TextStyle(
                            fontSize: 12.5, color: AppColors.neutral500))
                  else
                    for (final l in _jejak.take(40))
                      Text(l,
                          style: const TextStyle(
                              fontSize: 12,
                              fontFamily: 'monospace',
                              color: AppColors.neutral700)),
                ]),
                TextButton(
                  onPressed: () async {
                    await _d.bersihkan();
                    unawaited(_segarkan());
                  },
                  child: const Text('Hapus catatan'),
                ),
              ]),
      );
}

/// Kartu putih berbingkai. Memakai Material (bukan Container berwarna) supaya ListTile di dalamnya —
/// mis. saklar layanan latar — tetap terlihat efek sentuhnya dan tidak memicu assert "ink splashes may be invisible".
class _Kartu extends StatelessWidget {
  const _Kartu({required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: const BorderSide(color: AppColors.neutral200)),
        clipBehavior: Clip.antiAlias,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: SizedBox(
            width: double.infinity,
            child: Column(
                crossAxisAlignment: CrossAxisAlignment.start, children: children),
          ),
        ),
      );
}
