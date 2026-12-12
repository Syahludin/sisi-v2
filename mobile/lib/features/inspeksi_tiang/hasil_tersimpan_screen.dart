/// Layar hasil sesudah Simpan Tier 1 (mockup Tim v24, frame "Tersimpan Tier 1"): kartu hasil (Baik / ada temuan, data lama ditimpa,
/// menunggu dikirim), tiga angka, daftar temuan baru (jenis, bagian, jumlah, foto), tombol "Lanjut: tiang berikutnya" dan "Kembali ke Daftar".
/// Isi diambil dari ringkasan lokal yang dibawa Papan Periksa (kode TJR per temuan belum dikirim server: lihat catatan S10).
library;

import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../theme/app_colors.dart';
import '../insjar/insjar_header.dart';
import 'papan_api.dart';
import 'papan_model.dart';

/// Ringkasan satu temuan baru untuk layar hasil.
class RingkasTemuan {
  const RingkasTemuan({required this.jenis, required this.bagian, required this.jumlah, required this.adaFoto, this.kode = '', this.digabung = false});
  final String jenis, bagian;

  /// Kode temuan dari server (TJR), kosong bila belum dikirim (antrean tanpa sinyal).
  final String kode;
  final int jumlah;
  final bool adaFoto;

  /// Kriteria dipakai bersama (kategori Digabung, M3): tampil chip "🔗 Digabung".
  final bool digabung;
}

/// Ringkasan simpan Tier 1 (dibuat Papan Periksa dari isian + jawaban simpan).
class RingkasSimpan {
  const RingkasSimpan({
    required this.nomor,
    required this.penyulang,
    required this.diperiksa,
    required this.total,
    required this.temuan,
    required this.antre,
    required this.menimpa,
    this.ditautkan = const [],
    this.tertahan = false,
    this.tiangId = '',
    this.baik = 0,
    this.temuanItem = 0,
    this.tidakDicek = 0,
    this.digabungBertemuan = 0,
  });

  final String nomor, penyulang;
  final int diperiksa, total;
  final List<RingkasTemuan> temuan;
  final bool antre, menimpa;
  final List<String> ditautkan;

  /// Data tiang tertahan di HP (bentrok dengan server); hasil inspeksi tetap masuk server (mockup S25 "Sebagian tersimpan").
  final bool tertahan;
  final String tiangId;

  /// Rekap item kiriman ini (Baik / Item temuan / Tidak dicek).
  final int baik, temuanItem, tidakDicek;

  /// Kiriman lebih dari 1 penyulang ke-2 dst.: jumlah kriteria Digabung yang bertemuan (statusnya ikut, temuannya sudah di kiriman 1).
  final int digabungBertemuan;

  bool get adaTemuan => temuan.isNotEmpty;

  /// Dari papan yang baru disimpan + jawaban simpan ([jawab]: antre / menimpa / ditautkan).
  /// [tanpaGabungan] = kiriman ke-2 dst. pada Simpan lebih dari 1 penyulang: temuan kriteria Digabung tidak dihitung sebagai temuan baru.
  factory RingkasSimpan.dari(PapanPeriksa p,
      {required String nomor, required String penyulang, required Map<String, dynamic> jawab, bool tertahan = false, String tiangId = '', bool tanpaGabungan = false}) {
    final temuan = <RingkasTemuan>[];
    // S10: server mengembalikan temuan baris ini lengkap dengan kode TJR; yang baru ditampilkan (tertaut / lama ada di hitungan Tertaut)
    final dariServer = jawab['temuan'];
    if (dariServer is List) {
      for (final x in dariServer) {
        if (x is! Map || x['baru'] != true) continue;
        final item = p.item.where((i) => i.itemId == '${x['itemId'] ?? ''}').firstOrNull;
        temuan.add(RingkasTemuan(
          kode: '${x['kodeTemuan'] ?? ''}',
          jenis: '${x['jenisTemuan'] ?? ''}'.isEmpty ? (item?.label ?? '') : '${x['jenisTemuan']}',
          bagian: item == null ? '' : (item.fasa.isEmpty ? item.label : '${item.label}${item.fasaNama.isEmpty ? '' : ' (${item.fasaNama})'}'),
          jumlah: (x['jumlah'] is num) ? (x['jumlah'] as num).round() : 1,
          adaFoto: true,
          digabung: item?.dipakaiBersama ?? false,
        ));
      }
    }
    for (final i in p.item) {
      if (dariServer is List) break;
      if (tanpaGabungan && i.dipakaiBersama) continue;
      for (final t in p.isian[i.itemId]!.temuan) {
        temuan.add(RingkasTemuan(
          jenis: p.master.jenisById(t.jenisTemuanId)?.nama ?? i.label,
          bagian: i.fasa.isEmpty ? i.label : '${i.label}${i.fasaNama.isEmpty ? '' : ' (${i.fasaNama})'}',
          jumlah: t.jumlah,
          adaFoto: t.fotoPath.isNotEmpty,
          digabung: i.dipakaiBersama,
        ));
      }
    }
    return RingkasSimpan(
      nomor: nomor,
      penyulang: penyulang,
      diperiksa: p.item.length - p.rekap.belum,
      total: p.item.length,
      temuan: temuan,
      antre: jawab['antre'] == true,
      menimpa: jawab['menimpa'] == true,
      ditautkan: [for (final x in (jawab['ditautkan'] as List? ?? const [])) '$x'],
      tertahan: tertahan,
      tiangId: tiangId,
      baik: p.rekap.baik,
      temuanItem: p.rekap.temuan,
      tidakDicek: p.rekap.tidakDicek,
      digabungBertemuan: tanpaGabungan ? [for (final i in p.item) if (i.dipakaiBersama && p.isian[i.itemId]!.status == StatusItem.adaTemuan) i].length : 0,
    );
  }
}

/// Satu kiriman penyulang pada Simpan lebih dari 1 penyulang (M3). [kirim] = simpan lewat antrean HP; galat satu penyulang
/// tidak membatalkan kiriman lain. [jalankan] dipakai untuk pertama kali dan untuk "Kirim ulang" tanpa mengisi lagi.
class KirimPenyulang {
  KirimPenyulang({required this.penyulang, required this.kirim});
  final String penyulang;
  final Future<RingkasSimpan> Function() kirim;

  RingkasSimpan? ringkas;
  String galat = '';

  bool get gagal => ringkas == null;

  Future<void> jalankan() async {
    try {
      ringkas = await kirim();
      galat = '';
    } on ApiException catch (e) {
      ringkas = null;
      galat = pesanInspeksiTiang(e.kode) ?? 'Gagal menyimpan (${e.kode}).';
    } catch (_) {
      ringkas = null;
      galat = 'Gagal menyimpan. Periksa sinyal lalu coba lagi.';
    }
  }
}

class HasilTersimpanScreen extends StatelessWidget {
  const HasilTersimpanScreen({super.key, required this.ringkas, this.berikutnya = ''});
  final RingkasSimpan ringkas;

  /// Nomor tiang berikutnya yang belum diinspeksi ('' = tidak ada).
  final String berikutnya;

  @override
  Widget build(BuildContext context) {
    final r = ringkas;
    final temuan = r.adaTemuan;
    final warna = temuan ? AppColors.red700 : AppColors.success600;
    return Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Inspeksi Tier 1 · Visual',
            judul: r.tertahan ? 'Sebagian tersimpan' : 'Tersimpan',
            sub: r.tertahan ? 'Inspeksi masuk server · data tiang tertahan di HP' : [r.nomor, r.penyulang].where((x) => x.isNotEmpty).join(' · '),
            ikon: Icons.fact_check_outlined,
            aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.pop(context, false))],
          ),
          isi: Column(children: [
            Expanded(
              child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 16), children: [
                Container(
                  key: const ValueKey('hasil-hero'),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(color: warna.withValues(alpha: .1), borderRadius: BorderRadius.circular(16), border: Border.all(color: warna.withValues(alpha: .4))),
                  child: Row(children: [
                    Icon(temuan ? Icons.report_problem_rounded : Icons.check_circle_rounded, color: warna, size: 34),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(temuan ? 'Ada ${r.temuan.length} temuan baru' : 'Tiang dalam keadaan baik', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: warna)),
                        if (r.menimpa) const Text('Data lama ditimpa', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.neutral700)),
                        if (r.antre) const Text('Menunggu dikirim (belum ada sinyal), dikirim otomatis nanti', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.emasTeks)),
                      ]),
                    ),
                  ]),
                ),
                if (r.tertahan)
                  Container(
                    key: const ValueKey('banner-tertahan'),
                    margin: const EdgeInsets.only(top: 10),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: AppColors.red100, borderRadius: BorderRadius.circular(13), border: Border.all(color: const Color(0xFFF3C1BD))),
                    child: const Text(
                      'Data tiang tertahan di HP. Data tiang ini diubah orang lain setelah Anda membukanya. Isian Anda tidak hilang: disimpan di HP sampai Anda memilih data yang dipakai. Hasil inspeksi di bawah sudah masuk server.',
                      style: TextStyle(color: Color(0xFF8F1D18), fontWeight: FontWeight.w700, fontSize: 12.5),
                    ),
                  ),
                const SizedBox(height: 10),
                Row(children: [
                  _Angka('${r.diperiksa}/${r.total}', 'Item diperiksa', AppColors.brand700),
                  const SizedBox(width: 8),
                  _Angka('${r.temuan.length}', 'Temuan baru', temuan ? AppColors.red700 : AppColors.neutral500),
                  const SizedBox(width: 8),
                  _Angka('${r.ditautkan.length}', 'Tertaut lama', AppColors.neutral700),
                ]),
                if (r.ditautkan.isNotEmpty)
                  Padding(padding: const EdgeInsets.only(top: 8), child: Text('Ditautkan ke ${r.ditautkan.join(', ')}', style: const TextStyle(fontSize: 12, color: AppColors.neutral700, fontWeight: FontWeight.w700))),
                if (temuan) ...[
                  const SizedBox(height: 14),
                  const Text('Temuan baru', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5, color: AppColors.brand950)),
                  const SizedBox(height: 6),
                  for (final t in r.temuan)
                    Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
                      child: Row(children: [
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(t.jenis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: AppColors.brand950)),
                            Text([if (t.kode.isNotEmpty) t.kode, t.bagian, if (t.jumlah > 1) 'jumlah ${t.jumlah}'].where((x) => x.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 11.5, color: AppColors.neutral500, fontWeight: FontWeight.w600)),
                          ]),
                        ),
                        if (t.adaFoto) const Icon(Icons.photo_camera_outlined, size: 18, color: AppColors.neutral500),
                      ]),
                    ),
                ],
              ]),
            ),
            Container(
              padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.paddingOf(context).bottom),
              decoration: const BoxDecoration(color: AppColors.gadingTerang, border: Border(top: BorderSide(color: AppColors.garisGading))),
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (r.tertahan) ...[
                  FilledButton(
                    onPressed: () => Navigator.pop(context, 'pilih'),
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: AppColors.brand700),
                    child: const Text('Pilih Data yang Dipakai ›'),
                  ),
                  const SizedBox(height: 8),
                ],
                if (berikutnya.isNotEmpty)
                  FilledButton(
                    onPressed: () => Navigator.pop(context, true),
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: r.tertahan ? AppColors.neutral500 : AppColors.brand700),
                    child: Text('Lanjut: $berikutnya ›'),
                  ),
                if (berikutnya.isNotEmpty) const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: () => Navigator.pop(context, false),
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46)),
                  child: Text(r.tertahan ? 'Nanti saja (tetap di HP)' : 'Kembali ke Daftar'),
                ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Layar "Tersimpan" Simpan lebih dari 1 penyulang (mockup `rSimpanM`): hero, tiga angka total, lalu satu kartu per kiriman penyulang
/// dengan status kirim; kiriman gagal bisa dikirim ulang dari sini.
class HasilTersimpanGabunganScreen extends StatefulWidget {
  const HasilTersimpanGabunganScreen({super.key, required this.nomor, required this.kiriman});
  final String nomor;
  final List<KirimPenyulang> kiriman;

  @override
  State<HasilTersimpanGabunganScreen> createState() => _HasilTersimpanGabunganState();
}

class _HasilTersimpanGabunganState extends State<HasilTersimpanGabunganScreen> {
  final Set<KirimPenyulang> _sibuk = {};

  Future<void> _ulang(KirimPenyulang k) async {
    setState(() => _sibuk.add(k));
    await k.jalankan();
    if (mounted) setState(() => _sibuk.remove(k));
  }

  @override
  Widget build(BuildContext context) {
    final semua = widget.kiriman;
    final berhasil = [for (final k in semua) if (k.ringkas != null) k.ringkas!];
    final gagal = semua.length - berhasil.length;
    final baik = berhasil.fold(0, (a, r) => a + r.baik);
    final temuan = berhasil.fold(0, (a, r) => a + r.temuanItem);
    final tidak = berhasil.fold(0, (a, r) => a + r.tidakDicek);
    final temuanBaru = berhasil.fold(0, (a, r) => a + r.temuan.length);
    final ada = temuan > 0;
    final warna = ada ? AppColors.red700 : AppColors.success600;
    return Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Inspeksi Tier 1 · lebih dari 1 penyulang',
            judul: 'Tersimpan',
            sub: 'Tiang ${widget.nomor} · ${semua.map((k) => k.penyulang).join(' + ')}',
            ikon: Icons.fact_check_outlined,
            aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.pop(context))],
          ),
          isi: Column(children: [
            Expanded(
              child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 16), children: [
                Container(
                  key: const ValueKey('hasil-gabungan-hero'),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(color: warna.withValues(alpha: .1), borderRadius: BorderRadius.circular(16), border: Border.all(color: warna.withValues(alpha: .4))),
                  child: Row(children: [
                    Icon(ada ? Icons.report_problem_rounded : Icons.check_circle_rounded, color: warna, size: 34),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${berhasil.length} penyulang tersimpan', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: warna)),
                        Text('Tiang ${widget.nomor} · Inspeksi Tier 1 · koordinat dari data verifikasi tiang', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.neutral700)),
                        Text('${ada ? 'Ada temuan' : 'Baik'} · $temuanBaru temuan baru · ${semua.length} kiriman', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: warna)),
                        if (gagal > 0) Text('$gagal kiriman gagal, kirim ulang di bawah.', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.red700)),
                      ]),
                    ),
                  ]),
                ),
                const SizedBox(height: 10),
                Row(children: [
                  _Angka('$baik', 'Baik', AppColors.success600),
                  const SizedBox(width: 8),
                  _Angka('$temuan', 'Item temuan', temuan > 0 ? AppColors.red700 : AppColors.neutral500),
                  const SizedBox(width: 8),
                  _Angka('$tidak', 'Tidak dicek', AppColors.neutral500),
                ]),
                const SizedBox(height: 14),
                const Text('Kiriman per penyulang', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5, color: AppColors.brand950)),
                const SizedBox(height: 6),
                for (var i = 0; i < semua.length; i++) _kartuKiriman(i, semua[i]),
              ]),
            ),
            Container(
              padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.paddingOf(context).bottom),
              decoration: const BoxDecoration(color: AppColors.gadingTerang, border: Border(top: BorderSide(color: AppColors.garisGading))),
              child: FilledButton(
                onPressed: () => Navigator.pop(context),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: AppColors.brand700),
                child: const Text('Kembali ke Daftar'),
              ),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _kartuKiriman(int i, KirimPenyulang k) {
    final r = k.ringkas;
    final ada = (r?.temuanItem ?? 0) > 0;
    final warna = r == null ? AppColors.red700 : (ada ? AppColors.red700 : AppColors.success600);
    final status = r == null ? 'Gagal' : (r.antre ? 'Menunggu sinyal' : 'Terkirim');
    return Container(
      key: ValueKey('kiriman-$i'),
      margin: const EdgeInsets.only(bottom: 10),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.garisGading)),
      child: IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Container(width: 4, color: warna),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: Text('Kiriman ${i + 1} · ${k.penyulang}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950))),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(color: warna.withValues(alpha: .12), borderRadius: BorderRadius.circular(20)),
            child: Text(r == null ? 'Gagal' : (ada ? 'Ada temuan' : 'Baik'), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: warna)),
          ),
        ]),
        const SizedBox(height: 4),
        if (r == null)
          Text(k.galat, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.red700))
        else
          Text('${r.baik} Baik · ${r.temuanItem} item temuan · ${r.tidakDicek} Tidak dicek', style: const TextStyle(fontSize: 12, color: AppColors.neutral700, fontWeight: FontWeight.w600)),
        const SizedBox(height: 2),
        Text('Status kirim: $status', style: const TextStyle(fontSize: 11.5, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
        if (r != null) ...[
          if (r.temuan.isEmpty)
            const Padding(padding: EdgeInsets.only(top: 6), child: Text('✓ Tidak ada temuan baru', style: TextStyle(fontSize: 12, color: AppColors.neutral500, fontWeight: FontWeight.w700)))
          else
            for (final t in r.temuan)
              Container(
                margin: const EdgeInsets.only(top: 6),
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(t.jenis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: AppColors.brand950))),
                    if (t.digabung)
                      const Padding(padding: EdgeInsets.only(left: 6), child: Text('🔗 Digabung', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.emasTeks))),
                  ]),
                  Text([if (t.kode.isNotEmpty) t.kode, t.bagian, if (t.jumlah > 1) 'jumlah ${t.jumlah}'].where((x) => x.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 11.5, color: AppColors.neutral500, fontWeight: FontWeight.w600)),
                ]),
              ),
          Container(
            margin: const EdgeInsets.only(top: 8),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(12)),
            child: Text(_catatanDigabung(i, r), style: const TextStyle(fontSize: 12, color: AppColors.emasTeks, fontWeight: FontWeight.w700)),
          ),
        ],
        if (r == null)
          Align(
            alignment: Alignment.centerLeft,
            child: OutlinedButton(
              onPressed: _sibuk.contains(k) ? null : () => _ulang(k),
              child: Text(_sibuk.contains(k) ? 'Mengirim…' : 'Kirim ulang'),
            ),
          ),
              ]),
            ),
          ),
        ]),
      ),
    );
  }

  /// Catatan kriteria Digabung (mockup `rSimpanM`): kiriman pertama mencatat temuan sekali; kiriman berikutnya mengikuti kiriman pertama.
  String _catatanDigabung(int i, RingkasSimpan r) {
    if (i == 0) return '🔗 Temuan kriteria Digabung dicatat sekali di kiriman ini, tampil terkunci di semua penyulang tiang ini, dan di laporan WA muncul di penyulang ini saja.';
    if (r.digabungBertemuan > 0) return '🔗 ${r.digabungBertemuan} item Digabung yang bertemuan ikut tercatat statusnya saja (temuan sudah ada di kiriman 1).';
    return '🔗 Status kriteria Digabung mengikuti kiriman 1.';
  }
}

class _Angka extends StatelessWidget {
  const _Angka(this.nilai, this.label, this.warna);
  final String nilai, label;
  final Color warna;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.garisGading)),
          child: Column(children: [
            Text(nilai, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: warna)),
            Text(label, style: const TextStyle(fontSize: 10.5, color: AppColors.neutral500, fontWeight: FontWeight.w700)),
          ]),
        ),
      );
}
