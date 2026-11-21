import 'dart:io';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';
import 'package:path_provider/path_provider.dart';

import '../../core/deps.dart';
import '../../core/gps.dart';
import '../../core/sesi.dart';
import '../../core/wib.dart';
import '../../theme/app_colors.dart';
import '../../widgets/foto_slot.dart';
import '../../widgets/kolom_pilih.dart';
import '../../widgets/sisi_loader.dart';
import '../../widgets/sisi_widgets.dart';
import '../row/foto_repository.dart';
import '../row/row_model.dart';
import '../row/watermark.dart';
import 'ba_antrean.dart';
import 'ba_bantu.dart';
import 'ba_repository.dart';

/// Bagian yang sama di semua form BA HP (Pengoperasian, Penggantian, Pemeriksaan / Relokasi / Pembongkaran, Switching):
/// foto (kotak, ambil kamera + watermark / galeri, unduh foto tersimpan), kolom tanggal, kartu Pemeriksa, konfirmasi keluar,
/// dan kirim ke antrean latar belakang.

/// Satu foto form BA.
class FotoBa {
  FotoBa(this.path, this.sumber, {this.asli, this.wm, this.server = false});
  String path; // yang dikirim / ditampilkan (kamera = sudah ber-watermark)
  final String sumber; // KAMERA | GALERI | SERVER (v0.76.0: foto BA tersimpan, diunduh untuk edit)
  final bool server;
  final String? asli; // kamera: foto asli tanpa watermark (render ulang kalau No Gardu berubah)
  DataWatermark? wm;
  String? shaTerkirim;

  /// Data watermark untuk antrean (dipasang ulang bila No Gardu berubah). null = tanpa watermark.
  Map<String, dynamic>? get wmJson {
    final w = wm;
    if (w == null) return null;
    return {
      'ulp': w.ulp,
      'bagian': w.slot,
      'waktu': w.waktu.toIso8601String(),
      'koordinat': w.koordinat,
      'akurasiM': w.akurasiM,
      'noGardu': w.kodeEksekusi
    };
  }
}

/// Foto BA tersimpan di server (mode ubah) diunduh ke folder sementara: slot -> FotoBa SERVER.
Future<Map<String, FotoBa>> unduhFotoBa(BaRepository repo, Sesi sesi, String baId, List<dynamic>? slot) async {
  final dir = await getTemporaryDirectory();
  final foto = <String, FotoBa>{};
  for (final sl in (slot ?? const <dynamic>[]).map((e) => '$e')) {
    final b = await repo.foto(sesi, baId, sl);
    final f = File('${dir.path}/ba_edit_${baId.substring(0, 8)}_${sl}_${DateTime.now().millisecondsSinceEpoch}.jpg');
    await f.writeAsBytes(b, flush: true);
    foto[sl] = FotoBa(f.path, 'SERVER', server: true);
  }
  return foto;
}

const _lihat = '__LIHAT__';

/// Lembar pilihan foto satu slot (lihat / kamera ber-watermark / galeri / hapus) lalu ambil fotonya. Hasil lewat [onUbah]
/// (null = dihapus); [onSibuk] true selama watermark dipasang. [belumSiap] = pesan bila kamera belum boleh (nama untuk
/// watermark belum ada). Koordinat isian dipakai bila sah, selain itu GPS (8 detik).
Future<void> ambilFotoBa(
  BuildContext context, {
  required String slot,
  required String label,
  required FotoBa? foto,
  required String jenis,
  required String ulp,
  required String baId,
  required String nama,
  required String? belumSiap,
  required String koordinat,
  double? akurasi,
  String ketKamera = 'Watermark otomatis: No Gardu, bagian foto, tanggal, koordinat',
  String ketGaleri = 'Tanpa watermark',
  bool bolehHapusTersimpan = true,
  required void Function(FotoBa? f) onUbah,
  required void Function(bool sibuk) onSibuk,
}) async {
  final sumber = await showModalBottomSheet<Object>(
    context: context,
    showDragHandle: true,
    builder: (c) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Text(label, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.navy900)),
        ),
        // v0.76.0: review foto (perbesar, watermark terbaca) sebelum diganti / dikirim
        if (foto != null)
          ListTile(
            leading: const Icon(Icons.zoom_in_rounded, color: AppColors.brand700),
            title: const Text('Lihat foto'),
            subtitle: const Text('Perbesar dan cek watermark'),
            onTap: () => Navigator.pop(c, _lihat),
          ),
        ListTile(
          leading: const Icon(Icons.photo_camera_outlined),
          title: const Text('Kamera'),
          subtitle: Text(ketKamera),
          onTap: () => Navigator.pop(c, ImageSource.camera),
        ),
        ListTile(
          leading: const Icon(Icons.photo_library_outlined),
          title: const Text('Galeri'),
          subtitle: Text(ketGaleri),
          onTap: () => Navigator.pop(c, ImageSource.gallery),
        ),
        if (foto != null && (bolehHapusTersimpan || !foto.server))
          ListTile(
            leading: const Icon(Icons.delete_outline_rounded, color: AppColors.red600),
            title: const Text('Hapus foto', style: TextStyle(color: AppColors.red600)),
            onTap: () {
              Navigator.pop(c);
              onUbah(null);
            },
          ),
        const SizedBox(height: 8),
      ]),
    ),
  );
  if (sumber == null || !context.mounted) return;
  if (sumber == _lihat) {
    if (foto != null) await lihatFoto(context, path: foto.path, slot: label, keterangan: '$nama · $label');
    return;
  }
  if (sumber == ImageSource.camera && belumSiap != null) {
    tampilPesan(context, belumSiap);
    return;
  }
  if (sumber is! ImageSource) return;
  final x = await FotoRepository.ambil(sumber);
  if (x == null || !context.mounted) return;
  if (sumber == ImageSource.gallery) {
    onUbah(FotoBa(x.path, 'GALERI'));
    return;
  }
  // v0.72.0: kamera = watermark dibakar SESUDAH jepret, ukuran mengikuti rasio foto (potret / lanskap)
  final waktu = DateTime.now();
  onSibuk(true);
  var titik = Koordinat.cek(koordinat, wajib: true) == null ? koordinat.trim() : '';
  var akurasiM = titik.isEmpty ? null : akurasi;
  if (titik.isEmpty) {
    final p = await Gps.sampelPertama(batas: const Duration(seconds: 8));
    if (p != null && !p.isMocked) {
      titik = Koordinat.format(p.latitude, p.longitude);
      akurasiM = p.accuracy;
    }
  }
  final wm = watermarkBa(ulp: ulp, jenisBa: jenis, noGardu: nama, bagian: label, waktu: waktu, koordinat: titik, akurasiM: akurasiM);
  try {
    final jadi = await pasangWatermarkBa(x.path, wm, '${baId.substring(0, 8)}_$slot');
    if (context.mounted) onUbah(FotoBa(jadi, 'KAMERA', asli: x.path, wm: wm));
  } catch (_) {
    if (context.mounted) tampilPesan(context, 'Watermark gagal dipasang. Coba ambil foto lagi.');
  } finally {
    if (context.mounted) onSibuk(false);
  }
}

/// Pilih Tanggal BA ([ba]) / Tanggal Pekerjaan: tidak sesudah hari ini (WIB), pekerjaan tidak sesudah Tanggal BA. null = batal.
Future<String?> pilihTanggalBa(BuildContext context, {required bool ba, required String tglBa, required String tglKerja}) async {
  final hariIni = DateTime.parse(Wib.tanggal(DateTime.now()));
  final awal = DateTime.parse(ba ? tglBa : tglKerja);
  final t = await showDatePicker(
    context: context,
    initialDate: awal.isAfter(hariIni) ? hariIni : awal,
    firstDate: DateTime(2020, 1, 1),
    lastDate: ba ? hariIni : DateTime.parse(tglBa),
    helpText: ba ? 'Tanggal BA' : 'Tanggal Pekerjaan',
  );
  return t == null ? null : DateFormat('yyyy-MM-dd').format(t);
}

/// Konfirmasi keluar form dengan isian belum disimpan. true = buang.
Future<bool> konfirmasiBuangBa(BuildContext context) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      title: const Text('Buang isian BA?'),
      content: const Text('Isian dan foto yang belum disimpan akan hilang.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Lanjut isi')),
        FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Buang')),
      ],
    ),
  );
  return ok == true;
}

/// Isian ubahBaGardu: isian simpan tanpa kunci [tetap] (jenis / nomor / gardu / Tanggal BA), + baId + revision detail.
Map<String, dynamic> isiUbahBa(Map<String, dynamic> semua, String baId, Map<String, dynamic>? detail, Set<String> tetap) => {
      'baId': baId,
      'revision': (detail?['revision'] as num?)?.toInt() ?? 0,
      for (final e in semua.entries)
        if (!tetap.contains(e.key) && e.key != 'baId') e.key: e.value,
    };

/// Simpan BA sesudah isian lolos cek: pejabat MENGETAHUI tepat satu, BA tidak sedang diproses, foto baru (edit: yang diganti
/// saja) masuk antrean latar belakang, lalu layar ditutup. [isi] dipanggil sesudah semua cek. [onKirim] true sebelum antrean,
/// false bila gagal; [onTerkirim] sebelum layar ditutup.
Future<void> kirimFormBa(
  BuildContext context, {
  required Deps deps,
  required Sesi sesi,
  required String baId,
  required String jenis,
  required String judul,
  required bool edit,
  required bool kotor,
  required int jumlahMengetahui,
  required List<(String, String)> slot,
  required Map<String, FotoBa> foto,
  required Map<String, dynamic> Function() isi,
  String? prefix,
  String? batalId,
  required void Function(bool) onKirim,
  required void Function() onTerkirim,
}) async {
  if (jumlahMengetahui != 1) {
    tampilPesan(context, 'Pejabat MENGETAHUI aktif harus tepat satu di db_Pejabat_BA. Hubungi pemilik sistem.');
    return;
  }
  if (AntreanBa.i.adaUntuk(baId)) {
    tampilPesan(context, 'BA ini masih diproses di latar belakang. Tunggu selesai di Daftar BA.');
    return;
  }
  final kirim = [
    for (final sl in slot)
      if (foto[sl.$1] case final f? when !(edit && f.server))
        FotoTugasBa(slot: sl.$1, label: sl.$2, path: f.path, sumber: f.sumber, asli: f.asli, wm: f.wmJson, shaTerkirim: f.shaTerkirim),
  ];
  if (edit && kirim.isEmpty && !kotor) {
    tampilPesan(context, 'Belum ada yang diubah.');
    return;
  }
  onKirim(true);
  try {
    await AntreanBa.i.tambah(
      deps,
      sesi,
      TugasBa(
          baId: baId,
          userId: sesi.userId,
          mode: edit ? 'UBAH' : 'BARU',
          jenis: jenis,
          judul: judul,
          isi: isi(),
          foto: kirim,
          prefix: prefix,
          batalId: batalId),
    );
  } catch (_) {
    if (context.mounted) {
      onKirim(false);
      tampilPesan(context, 'BA gagal masuk antrean (penyimpanan HP). Coba lagi.');
    }
    return;
  }
  if (!context.mounted) return;
  onTerkirim();
  tampilPesan(
      context,
      edit
          ? 'Perubahan BA dikirim di latar belakang, PDF dibuat ulang otomatis.'
          : 'BA dikirim di latar belakang: foto, simpan, lalu PDF. Pantau di Daftar BA.');
  Navigator.pop(context, true);
}

/// Tanggal BA / Tanggal Pekerjaan (ketuk = kalender). [onTap] null = terkunci (edit BA: Tanggal BA tetap).
class KolomTanggalBa extends StatelessWidget {
  const KolomTanggalBa({super.key, required this.label, required this.nilai, required this.onTap});
  final String label;
  final String nilai;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: InputDecorator(
          decoration:
              sisiInput(label, suffix: Icon(onTap == null ? Icons.lock_outline_rounded : Icons.calendar_month_rounded, color: AppColors.neutral500)),
          child: Text(DateFormat('d MMM yyyy', 'id_ID').format(DateTime.parse(nilai)),
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.navy900)),
        ),
      );
}

/// Kotak foto satu slot: kosong = ajakan ambil (bintang bila [wajib]), terisi = pratinjau + sumber foto. [sibuk] = watermark dipasang.
class KotakFotoBa extends StatelessWidget {
  const KotakFotoBa({super.key, required this.label, required this.wajib, required this.foto, required this.onTap, this.sibuk = false});
  final String label;
  final bool wajib;
  final FotoBa? foto;
  final VoidCallback? onTap;
  final bool sibuk;

  @override
  Widget build(BuildContext context) {
    final f = foto;
    return AnimatedContainer(
      duration: const Duration(milliseconds: 250),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: f == null ? AppColors.neutral300 : AppColors.success600, width: f == null ? 1 : 2),
      ),
      child: Material(
        color: f == null ? AppColors.neutral50 : Colors.black,
        borderRadius: BorderRadius.circular(12),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Stack(fit: StackFit.expand, children: [
            if (f != null) Image.file(File(f.path), key: ValueKey(f.path), fit: BoxFit.cover, cacheWidth: 400),
            if (f == null)
              Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                Container(
                  width: 46,
                  height: 46,
                  decoration: const BoxDecoration(color: AppColors.brand100, shape: BoxShape.circle),
                  child: const Icon(Icons.add_a_photo_outlined, size: 24, color: AppColors.brand700),
                ),
                const SizedBox(height: 8),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Text(wajib ? '$label *' : label,
                      textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.navy900)),
                ),
                Text(wajib ? 'Ketuk untuk ambil' : 'Opsional', style: const TextStyle(fontSize: 10.5, color: AppColors.neutral500)),
              ]),
            if (f != null) ...[
              Positioned(
                top: 6,
                right: 6,
                child: Container(
                  padding: const EdgeInsets.all(3),
                  decoration: const BoxDecoration(color: AppColors.success600, shape: BoxShape.circle),
                  child: const Icon(Icons.check_rounded, size: 14, color: Colors.white),
                ),
              ),
              Positioned(
                top: 6,
                left: 6,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                  decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(999)),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(f.server ? Icons.cloud_done_rounded : (f.sumber == 'KAMERA' ? Icons.photo_camera_rounded : Icons.photo_library_rounded),
                        size: 11, color: Colors.white),
                    const SizedBox(width: 3),
                    Text(f.server ? 'Tersimpan' : (f.wm != null ? 'Kamera · WM' : 'Galeri'),
                        style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: Colors.white)),
                  ]),
                ),
              ),
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                  color: Colors.black54,
                  child: Row(children: [
                    Expanded(
                      child: Text(label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.white)),
                    ),
                    const Icon(Icons.edit_rounded, size: 13, color: Colors.white70),
                  ]),
                ),
              ),
            ],
            if (sibuk)
              const ColoredBox(
                color: Color(0xB3FFFFFF),
                child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                  SisiLoader(ukuran: 26),
                  SizedBox(height: 8),
                  Text('Memasang watermark...', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.navy900)),
                ]),
              ),
          ]),
        ),
      ),
    );
  }
}

/// Kartu Pemeriksa: Petugas 1 (wajib), Petugas 2 (opsional, bukan Petugas 1), Mengetahui (tepat satu pejabat aktif).
/// Pejabat belum diunduh = tombol [onUnduh].
class KartuPemeriksaBa extends StatelessWidget {
  const KartuPemeriksaBa({
    super.key,
    required this.pejabat,
    required this.petugas1,
    required this.petugas2,
    required this.onPetugas1,
    required this.onPetugas2,
    required this.onUnduh,
  });
  final List<Map<String, dynamic>> pejabat;
  final String? petugas1;
  final String? petugas2;
  final ValueChanged<String> onPetugas1;
  final ValueChanged<String?> onPetugas2;
  final Future<void> Function() onUnduh;

  static const _tanpa = '__TANPA__';

  @override
  Widget build(BuildContext context) {
    if (pejabat.isEmpty) {
      return SectionCard(judul: 'Pemeriksa', ikon: Icons.groups_outlined, children: [
        const Text('Daftar pejabat BA belum ada di HP. Download Master Gardu di Pengaturan (perlu internet).',
            style: TextStyle(fontSize: 12, color: AppColors.accent700, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        OutlinedButton.icon(onPressed: onUnduh, icon: const Icon(Icons.download_rounded), label: const Text('Download sekarang')),
      ]);
    }
    final pemeriksa = pejabat.where((p) => p['peran'] == 'PEMERIKSA').toList();
    final tahu = pejabat.where((p) => p['peran'] == 'MENGETAHUI').toList();
    String nama(Map<String, dynamic> p) => '${p['nama']} · ${p['jabatan']}';
    return SectionCard(judul: 'Pemeriksa', ikon: Icons.groups_outlined, children: [
      KolomPilih(
        label: 'Petugas 1 *',
        judulSheet: 'Petugas 1',
        pilihan: [for (final p in pemeriksa) PilihanItem('${p['id']}', nama(p))],
        nilaiAwal: petugas1,
        validator: (v) => v == null ? 'Wajib dipilih' : null,
        onChanged: onPetugas1,
      ),
      const SizedBox(height: 12),
      KolomPilih(
        key: ValueKey('p2-$petugas1-$petugas2'),
        label: 'Petugas 2',
        judulSheet: 'Petugas 2 (opsional)',
        pilihan: [
          const PilihanItem(_tanpa, 'Tidak ada'),
          for (final p in pemeriksa.where((p) => '${p['id']}' != petugas1)) PilihanItem('${p['id']}', nama(p)),
        ],
        nilaiAwal: petugas2,
        onChanged: (v) => onPetugas2(v == _tanpa ? null : v),
      ),
      const SizedBox(height: 12),
      Container(
        padding: const EdgeInsets.all(12),
        decoration:
            BoxDecoration(color: AppColors.neutral50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.neutral200)),
        child: tahu.length == 1
            ? Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const SizedBox(width: 100, child: Text('Mengetahui', style: TextStyle(fontSize: 12, color: AppColors.neutral500))),
                Expanded(
                    child: Text(nama(tahu.first), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.navy900))),
              ])
            : const Text('Pejabat MENGETAHUI aktif harus tepat satu di db_Pejabat_BA.',
                style: TextStyle(fontSize: 12, color: AppColors.red700, fontWeight: FontWeight.w600)),
      ),
    ]);
  }
}
