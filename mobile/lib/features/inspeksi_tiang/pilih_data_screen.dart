import 'package:flutter/material.dart';

import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../insjar/insjar_header.dart';
import '../tiang/draf_tiang.dart';
import '../tiang/tiang_model.dart';
import '../tiang/tiang_repository.dart';
import 'pilih_data_model.dart';

/// Pilih Data yang Dipakai (Ketua 2 Des 2026): data tiang yang tertahan di HP dibandingkan per kolom dengan data server. Pilihan dikirim
/// sebagai usulan ke admin (kedua versi tercatat di catatan perubahan); memilih server semua = data HP dibuang.
class PilihDataScreen extends StatefulWidget {
  const PilihDataScreen({super.key, required this.sesi, required this.repo, required this.server, required this.dataHp, this.pilihan});
  final Sesi sesi;
  final TiangRepository repo;
  final Tiang server;
  final Map<String, dynamic> dataHp;
  final PilihanTiang? pilihan;

  @override
  State<PilihDataScreen> createState() => _PilihDataScreenState();
}

class _PilihDataScreenState extends State<PilihDataScreen> {
  late final Map<String, dynamic> _server = () {
    final i = IsianTiang(widget.server, usulan: true);
    final t = widget.server;
    if (t.adaTitik) i.koordinat = '${t.lat}, ${t.lng}';
    return i.payload();
  }();
  late final Map<String, String> _namaAlat = {for (final p in widget.pilihan?.peralatan ?? const <Map<String, dynamic>>[]) '${p['peralatanId']}': '${p['nama']}'};
  late final List<BarisBanding> _baris = bandingDataTiang(widget.dataHp, _server, namaAlat: _namaAlat);
  String _alasan = 'Data lapangan tertahan di HP (server sudah berubah).';
  bool _sibuk = false;
  String? _galat;

  Future<void> _kirim() async {
    if (_alasan.trim().isEmpty) return setState(() => _galat = 'Alasan wajib diisi.');
    setState(() {
      _sibuk = true;
      _galat = null;
    });
    final data = {
      ...gabungDataTiang(widget.dataHp, _server, _baris),
      'tiangId': widget.server.id,
      'alasan': _alasan.trim(),
      'versiHp': ringkasVersiHp(_baris),
    };
    data.remove('revision');
    final h = await widget.repo.kirimUsulanData(widget.sesi, widget.server, data);
    if (!mounted) return;
    setState(() => _sibuk = false);
    switch (h) {
      case Terkirim():
        Navigator.pop(context, 'Usulan terkirim. Admin akan memverifikasi ulang.');
      case BelumTerkirim():
        Navigator.pop(context, 'Usulan tersimpan di HP, dikirim saat ada sinyal.');
      case Ditolak(:final pesan, :final galat):
        setState(() => _galat = galat.isNotEmpty ? galat.first.pesan : pesan);
    }
  }

  Future<void> _pakaiServer() async {
    setState(() => _sibuk = true);
    await widget.repo.buangDraf(widget.sesi, widget.server.id);
    if (mounted) Navigator.pop(context, 'Data server dipakai. Data di HP dibuang.');
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.server;
    return Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Data Tiang · Tertahan di HP',
            judul: 'Pilih Data yang Dipakai',
            sub: t.nomorTiang.isNotEmpty ? t.nomorTiang : t.nama,
            ikon: Icons.compare_arrows_rounded,
            aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context))],
          ),
          isi: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
            if (_baris.isEmpty)
              const Padding(
                padding: EdgeInsets.all(8),
                child: Text('Isian di HP sama dengan data server. Data HP bisa dibuang.', style: TextStyle(fontWeight: FontWeight.w700)),
              ),
            for (final b in _baris)
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text(b.label, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5, color: AppColors.brand950)),
                  const SizedBox(height: 6),
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Expanded(child: _Pilihan(judul: 'Isian HP', teks: b.teksHp, aktif: b.pakaiHp, onTap: () => setState(() => b.pakaiHp = true))),
                    const SizedBox(width: 8),
                    Expanded(child: _Pilihan(judul: 'Server', teks: b.teksServer, aktif: !b.pakaiHp, onTap: () => setState(() => b.pakaiHp = false))),
                  ]),
                ]),
              ),
            const SizedBox(height: 6),
            TextFormField(
              initialValue: _alasan,
              maxLines: 2,
              maxLength: 300,
              decoration: const InputDecoration(labelText: 'Alasan perubahan *', border: OutlineInputBorder()),
              onChanged: (v) => _alasan = v,
            ),
            if (_galat != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_galat!, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700))),
            if (adaPilihanHp(_baris))
              FilledButton.icon(
                onPressed: _sibuk ? null : _kirim,
                icon: const Icon(Icons.send_rounded),
                label: Text('Kirim Usulan (${_baris.where((b) => b.pakaiHp).length} kolom dari HP)'),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: AppColors.brand700),
              ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: _sibuk ? null : _pakaiServer,
              icon: const Icon(Icons.cloud_done_outlined),
              label: const Text('Pakai Data Server, Buang Data HP'),
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46)),
            ),
          ]),
        ),
      ),
    );
  }
}

class _Pilihan extends StatelessWidget {
  const _Pilihan({required this.judul, required this.teks, required this.aktif, required this.onTap});
  final String judul, teks;
  final bool aktif;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(
          constraints: const BoxConstraints(minHeight: 56),
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: aktif ? AppColors.brand100 : AppColors.gadingTerang,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: aktif ? AppColors.brand600 : AppColors.garisGading, width: aktif ? 1.6 : 1),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(aktif ? Icons.radio_button_checked : Icons.radio_button_off, size: 16, color: aktif ? AppColors.brand700 : AppColors.neutral400),
              const SizedBox(width: 4),
              Text(judul, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.neutral700)),
            ]),
            const SizedBox(height: 4),
            Text(teks, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.brand950)),
          ]),
        ),
      );
}
