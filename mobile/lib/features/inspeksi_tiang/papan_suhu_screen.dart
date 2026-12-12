import 'dart:async';

import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../../core/api_client.dart';
import '../../core/gps.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../hartek/foto_lapangan.dart';
import '../insjar/insjar_form.dart' show watermarkTemuan;
import '../insjar/insjar_header.dart';
import '../tiang/tiang_model.dart';
import '../tiang/tiang_repository.dart';
import 'daftar_model.dart' show koordinatDariTiang;
import 'data_tiang_kartu.dart';
import 'data_tiang_model.dart';
import 'papan_api.dart';
import 'papan_model.dart';
import 'papan_periksa_screen.dart' show PemilihPenyulang;
import 'suhu_model.dart';

/// Tier 2 (ThermoVision) satu tiang pada satu penyulang: titik ukur per fasa (isolator, arrester, switching, sambungan di tiang, joint di gawang),
/// selisih terhadap acuan menentukan status NORMAL / WASPADA / KRITIS (batas dari master). Server menghitung ulang dan membuat temuan otomatis.
/// 3 Des 2026: Data Tiang hanya dibaca (v15 / v19-8), foto termal wajib bila WASPADA / KRITIS dan dikirim menyusul data (aturan H4).
class PapanSuhuScreen extends StatefulWidget {
  const PapanSuhuScreen({
    super.key,
    required this.sesi,
    required this.api,
    required this.tiang,
    required this.penyulang,
    required this.master,
    this.section = '',
    this.sectionId = '',
    this.urutanJalur,
    this.repo,
    this.pilihan,
    this.sectionDari,
    this.daftar = const [],
  });
  final Sesi sesi;
  final PapanApi api;
  final Tiang tiang;
  final String penyulang, section, sectionId;
  final int? urutanJalur;
  final MasterPapan master;
  final TiangRepository? repo;
  final PilihanTiang? pilihan;
  final ({String section, String sectionId, String segmen, String segmenId}) Function(Tiang t, String penyulang)? sectionDari;

  /// Tiang jalur (untuk pilihan gawang "tiang hulu → tiang ini" / "tiang ini → tiang hilir"); kosong = gawang diisi manual.
  final List<Tiang> daftar;

  @override
  State<PapanSuhuScreen> createState() => _PapanSuhuScreenState();
}

class _PapanSuhuScreenState extends State<PapanSuhuScreen> {
  late String _penyulang = widget.tiang.daftarPenyulang.length == 1
      ? widget.tiang.daftarPenyulang.first
      : (widget.tiang.daftarPenyulang.length > 1 ? '' : widget.penyulang);
  late PapanSuhu _s = _baru();
  final _idLokal = const Uuid().v4();
  String? _galat;
  bool _sibuk = false, _coba = false;

  /// Komponen Arrester / Switching mengikuti peralatan penyulang yang dipilih (v17); tombol aktif per komponen ada di daftar komponen.
  /// S11 Tier 2: titik suhu yang sudah tersimpan hari ini dimuat untuk diubah (simpan = menimpa); isian yang sudah diketik tidak ditimpa.
  final Set<String> _dicoba = {};
  bool _dimuat = false;

  Future<void> _muatTersimpan() async {
    final pny = _penyulang;
    if (pny.isEmpty || !_dicoba.add(pny)) return;
    final r = await widget.api.isianTersimpan(widget.tiang.id, pny, tier: 'Tier 2');
    if (r == null || !mounted || pny != _penyulang || r.suhu.isEmpty) return;
    if (_s.titik.any((t) => t.suhuC != null)) return;
    final baru = _baru();
    if (baru.muatTersimpan(r.suhu, beban: r.bebanA, tanpa: r.tanpaSambungan) == 0) return;
    setState(() {
      _s = baru;
      _dimuat = true;
    });
  }

  @override
  void initState() {
    super.initState();
    unawaited(_muatTersimpan());
  }

  PapanSuhu _baru() => PapanSuhu(batas: widget.master.batasSuhu, peralatanPenyulang: widget.tiang.peralatanPenyulang(_penyulang))..siapkanKomponen('ISOLATOR');

  String get _nomor => widget.tiang.nomorTiang.isNotEmpty ? widget.tiang.nomorTiang : widget.tiang.nama;

  ({String section, String sectionId, String segmen, String segmenId}) get _sec =>
      widget.sectionDari != null && _penyulang.isNotEmpty ? widget.sectionDari!(widget.tiang, _penyulang) : (section: widget.section, sectionId: widget.sectionId, segmen: '', segmenId: '');

  Future<void> _foto(TitikSuhu t) async {
    try {
      final path = await FotoLapangan.ambil(context,
          label: 'Foto termal',
          pratinjau: watermarkTemuan(widget.sesi,
              kode: _nomor, nilai: {'penyulang': _penyulang, 'section': _sec.section, 'nomorTiang': _nomor, 'jenisTemuan': '${t.komponen} fasa ${t.fasa}'}, slot: 'THERMAL'),
          folder: 'inspeksi_tiang',
          pathAda: t.fotoPath,
          bolehGaleri: true);
      if (path != null && mounted) setState(() => t.fotoPath = path);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  /// Gawang yang menyentuh tiang ini pada penyulang terpilih: hulu → ini, dan ini → tiap tiang hilir (mockup `gaw`).
  List<({String dari, String ke})> get _pilihanGawang {
    final t = widget.tiang;
    String nomor(Tiang x) => x.nomorTiang.isNotEmpty ? x.nomorTiang : x.nama;
    final hasil = <({String dari, String ke})>[];
    final induk = t.sirkuitPenyulang(_penyulang)?.induk ?? '';
    final hulu = induk.isEmpty ? null : widget.daftar.where((x) => x.id == induk).firstOrNull;
    if (hulu != null) hasil.add((dari: nomor(hulu), ke: nomor(t)));
    for (final x in widget.daftar) {
      if (x.id != t.id && x.sirkuitPenyulang(_penyulang)?.induk == t.id) hasil.add((dari: nomor(t), ke: nomor(x)));
    }
    return hasil;
  }

  void _ubahSuhu() => setState(() {
        _s.ubah();
        _s.hitungAcuanFasa();
      });

  Future<void> _simpan() async {
    if (_penyulang.isEmpty || !_s.bisaSimpan) {
      setState(() => _coba = true);
      return;
    }
    setState(() { _sibuk = true; _galat = null; });
    try {
      var koord = koordinatDariTiang(widget.tiang);   // 6 Des 2026: titik dari data verifikasi tiang; GPS hanya bila tiang tanpa koordinat
      if (koord == null) {
        final izin = await Gps.siapkan();
        if (izin != null) throw ApiException('GPS_TIDAK_SIAP');
        final pos = await Gps.sampelPertama();
        if (pos == null) throw ApiException('GPS_TIDAK_SIAP');
        koord = (koordinat: teksKoordinat(pos.latitude, pos.longitude), akurasiM: pos.accuracy, sumber: 'GPS');
      }
      final data = dasarSimpanTiang(
        idLokal: _idLokal, tiangId: widget.tiang.id, nomorTiang: _nomor, penyulang: _penyulang, tier: 'Tier 2',
        hasil: _s.waspada + _s.kritis > 0 ? 'PERLU_PERBAIKAN' : 'BAIK', section: _sec.section, sectionId: _sec.sectionId, segmen: _sec.segmen, segmenId: _sec.segmenId,
        urutanJalur: widget.urutanJalur, koordinat: koord.koordinat, akurasiM: koord.akurasiM, sumberKoordinat: koord.sumber,
        statusVerifikasiTiang: widget.tiang.status, penghubung: !widget.tiang.terkunci,
        tambahan: {if (_s.arresterDiukur) 'arresterDiukur': true, if (_s.switchingDiukur) 'switchingDiukur': true, ..._s.tambahan});
      final r = await widget.api.simpanAntre({...data, 'suhu': _s.payload()}, _s.fotoMenyusul());
      if (mounted) Navigator.pop(context, r);
    } on ApiException catch (e) {
      if (mounted) setState(() => _galat = e.kode == 'GPS_TIDAK_SIAP' ? 'Lokasi GPS belum siap. Aktifkan GPS lalu coba lagi.' : pesanInspeksiTiang(e.kode) ?? 'Gagal menyimpan (${e.kode}).');
    } catch (_) {
      if (mounted) setState(() => _galat = 'Gagal menyimpan. Coba lagi.');
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final k = _s.kekurangan;
    final boleh = tier2Boleh(widget.tiang);
    // tiang tanpa data awal: penyulang dipilih dari master jaringan (6 Des 2026)
    final daftarPny = widget.tiang.daftarPenyulang.isNotEmpty
        ? widget.tiang.daftarPenyulang
        : (<String>{if (widget.pilihan != null) for (final j in widget.pilihan!.jaringan) if (j.penyulang.isNotEmpty) j.penyulang}.toList()..sort());
    return Scaffold(
      backgroundColor: AppColors.gading,
      body: SafeArea(
        top: false,
        child: HalamanHeaderTetap(
          menempel: true,
          lebarMaks: 680,
          header: HeaderInsJar(
            kicker: 'Inspeksi Tier 2 · ThermoVision',
            judul: _nomor,
            sub: _penyulang.isEmpty ? 'Pilih penyulang yang diinspeksi' : '$_penyulang · ${_s.waspada} waspada · ${_s.kritis} kritis',
            ikon: Icons.thermostat_rounded,
            aksi: [tombolHeaderInsJar(Icons.arrow_back_rounded, 'Kembali', () => Navigator.maybePop(context))],
          ),
          isi: Column(children: [
            Expanded(
              child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
                if (daftarPny.length > 1 || (widget.tiang.daftarPenyulang.isEmpty && daftarPny.isNotEmpty))
                  PemilihPenyulang(daftar: daftarPny, terpilih: _penyulang, coba: _coba, onPilih: (v) { setState(() { _penyulang = v; _s = _baru(); _dimuat = false; }); unawaited(_muatTersimpan()); }),
                // Tier 2: Data Tiang dibaca saja, tanpa tombol ubah (v15)
                KartuDataTiang(sesi: widget.sesi, tiang: widget.tiang, repo: widget.repo, pilihan: widget.pilihan, tier2: true),
                if (!boleh)
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: AppColors.red100, borderRadius: BorderRadius.circular(12)),
                    child: const Text('Data Tiang hanya di Inspeksi Tier 1. Isi Data Tiang lewat Tier 1 dulu.', style: TextStyle(color: AppColors.red700, fontWeight: FontWeight.w800)),
                  )
                else if (_penyulang.isNotEmpty) ...[
                  if (_dimuat)
                    Container(
                      key: const ValueKey('banner-dimuat'),
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(color: AppColors.accent100, borderRadius: BorderRadius.circular(13)),
                      child: const Text('Pengukuran tiang ini yang sudah tersimpan hari ini dimuat. Simpan akan menimpa data lama; foto termal lama tetap dipakai.', style: TextStyle(color: AppColors.emasTeks, fontWeight: FontWeight.w800, fontSize: 12.5)),
                    ),
                  // Peralatan di tiang ini (mockup `bagSuhu`): Isolator selalu; Arrester / Switching lewat tombol aktif (bawaan mati, v15 / v17)
                  const Padding(padding: EdgeInsets.only(top: 4, bottom: 6), child: Text('Peralatan di tiang ini', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.neutral700))),
                  if (_s.batas.containsKey('ISOLATOR')) _KartuKomponen(s: _s, k: 'ISOLATOR', coba: _coba, onUbah: _ubahSuhu, onFoto: _foto),
                  for (final k in _s.opsional) ...[
                    SwitchListTile(
                      key: ValueKey('aktif-$k'),
                      contentPadding: EdgeInsets.zero,
                      value: _s.diaktifkan.contains(k),
                      title: Text('Ukur ${_s.batas[k]!.nama.isEmpty ? k : _s.batas[k]!.nama}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5)),
                      subtitle: Text(_s.diaktifkan.contains(k) ? 'aktif · diukur${_s.tercatat(k) ? ' · tercatat di data tiang' : ''}' : 'ketuk untuk mengukur${_s.tercatat(k) ? ' · tercatat di data tiang' : ''}', style: const TextStyle(fontSize: 11.5, color: AppColors.brand700, fontWeight: FontWeight.w700)),
                      onChanged: (v) => setState(() { _s.aktifkan(k, v); _s.hitungAcuanFasa(); }),
                    ),
                    if (_s.diaktifkan.contains(k) && PapanSuhu.komponenKartu.contains(k)) _KartuKomponen(s: _s, k: k, coba: _coba, onUbah: _ubahSuhu, onFoto: _foto),
                  ],
                  const Padding(padding: EdgeInsets.only(top: 12, bottom: 6), child: Text('Titik sambungan · semua wajib diukur', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.neutral700))),
                  for (final g in List.of(_s.grupSamb))
                    _KartuSambungan(
                      key: ValueKey('samb-${g.id}'), s: _s, g: g, jenis: widget.master.jenisSambungan, coba: _coba,
                      onUbah: _ubahSuhu, onHapus: () => setState(() => _s.hapusGrup(g)), onFoto: _foto, gawang: _pilihanGawang),
                  if (_s.grupSamb.isEmpty)
                    CheckboxListTile(
                      key: const ValueKey('tanpa-sambungan'),
                      contentPadding: EdgeInsets.zero,
                      controlAffinity: ListTileControlAffinity.leading,
                      value: _s.tanpaSambungan,
                      title: Text('Tidak ada titik sambungan di tiang ini maupun di gawangnya', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: _coba && !_s.tanpaSambungan ? AppColors.red700 : AppColors.neutral700)),
                      onChanged: (v) => setState(() => _s.tanpaSambungan = v ?? false),
                    ),
                  Row(children: [
                    if (_s.batas.containsKey('SAMBUNGAN'))
                      Expanded(child: OutlinedButton.icon(key: const ValueKey('tambah-sambungan'), onPressed: () => setState(() { _s.tambahSambungan('SAMBUNGAN'); }), icon: const Icon(Icons.add_rounded, size: 18), label: const Text('Sambungan di tiang', style: TextStyle(fontSize: 12.5)))),
                    if (_s.batas.containsKey('SAMBUNGAN') && _s.batas.containsKey('JOINT')) const SizedBox(width: 8),
                    if (_s.batas.containsKey('JOINT'))
                      Expanded(child: OutlinedButton.icon(key: const ValueKey('tambah-joint'), onPressed: () => setState(() { _s.tambahSambungan('JOINT'); }), icon: const Icon(Icons.add_rounded, size: 18), label: const Text('Joint di gawang', style: TextStyle(fontSize: 12.5)))),
                  ]),
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: TextFormField(
                      key: const ValueKey('beban'),
                      initialValue: _s.bebanA == null ? '' : '${_s.bebanA}',
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(labelText: 'Beban saat ukur (opsional)', suffixText: 'A', isDense: true, hintText: '—'),
                      onChanged: (v) => _s.bebanA = double.tryParse(v.trim().replaceAll(',', '.')),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Wrap(alignment: WrapAlignment.spaceAround, runSpacing: 4, spacing: 12, children: [
                      Text('${_s.kemajuan.diukur}/${_s.kemajuan.total} titik lengkap', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
                      Text('${_s.waspada} waspada', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: _s.waspada > 0 ? AppColors.emasTeks : AppColors.neutral500)),
                      Text('${_s.kritis} kritis', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: _s.kritis > 0 ? AppColors.red700 : AppColors.neutral500)),
                    ]),
                  ),
                ],
                if (_galat != null)
                  Padding(padding: const EdgeInsets.only(top: 8), child: Text(_galat!, style: const TextStyle(color: AppColors.red700, fontWeight: FontWeight.w700, fontSize: 13))),
              ]),
            ),
            Container(
              padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.paddingOf(context).bottom),
              decoration: const BoxDecoration(color: AppColors.gadingTerang, border: Border(top: BorderSide(color: AppColors.garisGading))),
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (_coba && _penyulang.isEmpty)
                  const Padding(padding: EdgeInsets.only(bottom: 8), child: Text('Pilih penyulang yang diinspeksi dulu.', style: TextStyle(color: AppColors.red700, fontSize: 12.5, fontWeight: FontWeight.w700)))
                else if (_coba && k.isNotEmpty)
                  Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(k.first, style: const TextStyle(color: AppColors.red700, fontSize: 12.5, fontWeight: FontWeight.w700))),
                FilledButton(
                  onPressed: _sibuk || !boleh ? null : _simpan,
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: AppColors.brand700),
                  child: _sibuk ? const CircularProgressIndicator(color: Colors.white) : Text(k.isEmpty || !_coba ? 'Simpan Tier 2' : 'Simpan Tier 2 (${k.length} belum lengkap)'),
                ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Kartu satu titik sambungan / joint (mockup `kartuSamb`): jenis, fasa yang ada (R/S/T), gawang + jarak untuk joint, kotak suhu per fasa,
/// acuan konduktor bila satu fasa, jawaban "titik sama?" dan foto termal per fasa Waspada / Kritis.
class _KartuSambungan extends StatelessWidget {
  const _KartuSambungan({super.key, required this.s, required this.g, required this.jenis, required this.coba, required this.onUbah, required this.onHapus, required this.onFoto, this.gawang = const []});
  final PapanSuhu s;
  final GrupSambungan g;
  final List<({String dari, String ke})> gawang;
  final List<Map<String, dynamic>> jenis;
  final bool coba;
  final VoidCallback onUbah, onHapus;
  final Future<void> Function(TitikSuhu) onFoto;

  double? _angka(String v) => double.tryParse(v.trim().replaceAll(',', '.'));

  @override
  Widget build(BuildContext context) {
    final titik = s.titikGrup(g);
    final pilih = [for (final j in jenis) if (j['lokasi'] == (g.joint ? 'GAWANG' : 'TIANG')) j];
    final urut = s.grupSamb.where((x) => x.komponen == g.komponen).toList().indexOf(g) + 1;
    final stat = [for (final t in titik) s.statusTitik(t)];
    final st = stat.contains('KRITIS') ? 'KRITIS' : stat.contains('WASPADA') ? 'WASPADA' : (stat.isNotEmpty && stat.every((x) => x == 'NORMAL') ? 'NORMAL' : '');
    final warna = _KartuKomponen.warnaStatus(st);
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: AppColors.gadingTerang, borderRadius: BorderRadius.circular(14), border: Border.all(color: warna.withValues(alpha: .55), width: 1.5)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: Text('${g.joint ? 'Joint' : 'Sambungan'} $urut', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950))),
          if (st.isNotEmpty) Text(st == 'NORMAL' ? 'Normal' : st == 'WASPADA' ? 'Waspada' : 'Kritis', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: warna)),
          IconButton(key: ValueKey('hapus-samb-${g.id}'), tooltip: 'Hapus titik sambungan', onPressed: onHapus, icon: const Icon(Icons.delete_outline_rounded, color: AppColors.red600)),
        ]),
        DropdownButtonFormField<String>(
          key: ValueKey('jenis-${g.id}'),
          initialValue: pilih.any((j) => j['jenisSambunganId'] == g.jenisSambunganId) ? g.jenisSambunganId : null,
          isExpanded: true,
          decoration: InputDecoration(labelText: 'Jenis *', isDense: true, errorText: coba && g.jenisSambunganId.isEmpty ? 'Pilih jenis' : null),
          items: [for (final j in pilih) DropdownMenuItem(value: '${j['jenisSambunganId']}', child: Text('${j['nama']}'))],
          onChanged: (v) { g.jenisSambunganId = v ?? ''; onUbah(); },
        ),
        const SizedBox(height: 8),
        const Text('Fasa yang ada *', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.neutral700)),
        const SizedBox(height: 4),
        Row(children: [
          for (final f in fasaSuhu) ...[
            Expanded(
              child: OutlinedButton(
                key: ValueKey('fasa-${g.id}-$f'),
                style: OutlinedButton.styleFrom(
                  backgroundColor: titik.any((t) => t.fasa == f) ? AppColors.brand700 : null,
                  foregroundColor: titik.any((t) => t.fasa == f) ? Colors.white : AppColors.neutral700,
                  side: BorderSide(color: coba && titik.isEmpty ? AppColors.red600 : AppColors.garisGading),
                ),
                onPressed: () { s.toggleFasaGrup(g, f); onUbah(); },
                child: Text(f, style: const TextStyle(fontWeight: FontWeight.w900)),
              ),
            ),
            if (f != fasaSuhu.last) const SizedBox(width: 6),
          ],
        ]),
        if (g.joint) ...[
          const SizedBox(height: 8),
          if (gawang.isNotEmpty)
            DropdownButtonFormField<String>(
              key: ValueKey('gawang-${g.id}'),
              initialValue: gawang.any((x) => x.dari == g.gawangDari && x.ke == g.gawangKe) ? '${g.gawangDari}|${g.gawangKe}' : null,
              isExpanded: true,
              decoration: InputDecoration(labelText: 'Gawang *', isDense: true, errorText: coba && (g.gawangDari.isEmpty || g.gawangKe.isEmpty) ? 'Wajib' : null),
              items: [for (final x in gawang) DropdownMenuItem(value: '${x.dari}|${x.ke}', child: Text('${x.dari} → ${x.ke}', overflow: TextOverflow.ellipsis))],
              onChanged: (v) {
                final p = (v ?? '|').split('|');
                g.gawangDari = p.first;
                g.gawangKe = p.length > 1 ? p[1] : '';
                onUbah();
              },
            )
          else
            Row(children: [
              Expanded(child: TextFormField(initialValue: g.gawangDari, decoration: InputDecoration(labelText: 'Gawang dari *', isDense: true, errorText: coba && g.gawangDari.isEmpty ? 'Wajib' : null), onChanged: (v) { g.gawangDari = v.trim(); onUbah(); })),
              const SizedBox(width: 8),
              Expanded(child: TextFormField(initialValue: g.gawangKe, decoration: InputDecoration(labelText: 'Gawang ke *', isDense: true, errorText: coba && g.gawangKe.isEmpty ? 'Wajib' : null), onChanged: (v) { g.gawangKe = v.trim(); onUbah(); })),
            ]),
          const SizedBox(height: 8),
          TextFormField(
            initialValue: g.jarakM == null ? '' : '${g.jarakM}',
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(labelText: 'Jarak dari Tiang ke Titik Sambungan *', suffixText: 'm', isDense: true, errorText: coba && g.jarakM == null ? 'Wajib' : null),
            onChanged: (v) { g.jarakM = _angka(v); onUbah(); },
          ),
        ] else
          const SizedBox.shrink(),
        if (titik.isEmpty)
          const Padding(padding: EdgeInsets.only(top: 6), child: Text('Pilih fasa yang ada sambungannya.', style: TextStyle(fontSize: 11.5, color: AppColors.neutral500, fontWeight: FontWeight.w600)))
        else ...[
          const SizedBox(height: 8),
          Row(children: [
            for (final t in titik) ...[
              Expanded(child: _KotakFasa(s: s, t: t, coba: coba, onUbah: onUbah, angka: _angka)),
              if (t != titik.last) const SizedBox(width: 8),
            ],
          ]),
        ],
        if (titik.length == 1) ...[
          const SizedBox(height: 8),
          TextFormField(
            key: ValueKey('acuan-${g.id}'),
            initialValue: g.acuanKonduktorC == null ? '' : '${g.acuanKonduktorC}',
            keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
            decoration: InputDecoration(labelText: 'Acuan ΔT: suhu konduktor di dekat sambungan *', suffixText: '°C', isDense: true, errorText: coba && g.acuanKonduktorC == null ? 'Wajib' : null),
            onChanged: (v) { g.acuanKonduktorC = _angka(v); onUbah(); },
          ),
        ],
        for (final t in titik)
          if (['WASPADA', 'KRITIS'].contains(s.statusTitik(t))) ...[
            const SizedBox(height: 8),
            const Text('Bila ada temuan lama di titik ini, apakah titik ini sama?', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: AppColors.neutral700)),
            const SizedBox(height: 4),
            SegmentedButton<String>(
              key: ValueKey('sama-${g.id}-${t.fasa}'),
              emptySelectionAllowed: true,
              showSelectedIcon: false,
              segments: [ButtonSegment(value: 'SAMA', label: Text('Fasa ${t.fasa}: Sama · tautkan', style: const TextStyle(fontSize: 11))), ButtonSegment(value: 'LAIN', label: Text('Titik lain · baru', style: const TextStyle(fontSize: 11)))],
              selected: t.titikSama.isEmpty ? <String>{} : {t.titikSama},
              onSelectionChanged: (v) { t.titikSama = v.isEmpty ? '' : v.first; onUbah(); },
            ),
            OutlinedButton.icon(
              key: ValueKey('foto-${g.id}-${t.fasa}'),
              onPressed: () => onFoto(t),
              style: OutlinedButton.styleFrom(foregroundColor: t.fotoPath.isNotEmpty ? AppColors.success700 : (coba ? AppColors.red700 : AppColors.neutral700)),
              icon: Icon(t.fotoPath.isNotEmpty ? Icons.check_circle_outline_rounded : Icons.photo_camera_outlined, size: 18),
              label: Text(t.fotoPath.isNotEmpty ? 'Fasa ${t.fasa}: foto termal ✓' : 'Fasa ${t.fasa}: ambil foto termal (wajib, ${s.statusTitik(t).toLowerCase()})', style: const TextStyle(fontSize: 12.5)),
            ),
          ],
      ]),
    );
  }
}

/// Kartu satu komponen berfasa (mockup `kartuKomp`): tiga kotak R / S / T, tiap kotak suhu + ΔT terhadap fasa terendah lainnya,
/// lencana status komponen, tombol foto termal untuk fasa Waspada / Kritis.
class _KartuKomponen extends StatelessWidget {
  const _KartuKomponen({required this.s, required this.k, required this.coba, required this.onUbah, required this.onFoto});
  final PapanSuhu s;
  final String k;
  final bool coba;
  final VoidCallback onUbah;
  final Future<void> Function(TitikSuhu) onFoto;

  static Color warnaStatus(String st) => switch (st) { 'KRITIS' => AppColors.red600, 'WASPADA' => AppColors.emasTeks, 'NORMAL' => AppColors.success600, _ => AppColors.neutral500 };
  double? _angka(String v) => double.tryParse(v.trim().replaceAll(',', '.'));

  @override
  Widget build(BuildContext context) {
    final st = s.statusKomponen(k);
    final warna = warnaStatus(st);
    final titik = s.titikKomponen(k);
    return Container(
      key: ValueKey('komp-$k'),
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.gadingTerang,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: warna.withValues(alpha: .55), width: 1.5),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: Text(s.batas[k]!.nama.isEmpty ? k : s.batas[k]!.nama, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.brand950))),
          if (st.isNotEmpty)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
              decoration: BoxDecoration(color: warna.withValues(alpha: .14), borderRadius: BorderRadius.circular(20)),
              child: Text(st == 'NORMAL' ? 'Normal' : st == 'WASPADA' ? 'Waspada' : 'Kritis', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: warna)),
            ),
        ]),
        const SizedBox(height: 8),
        Row(children: [
          for (final t in titik) ...[
            Expanded(child: _KotakFasa(s: s, t: t, coba: coba, onUbah: onUbah, angka: _angka)),
            if (t != titik.last) const SizedBox(width: 8),
          ],
        ]),
        for (final t in titik)
          if (['WASPADA', 'KRITIS'].contains(s.statusTitik(t)))
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: OutlinedButton.icon(
                key: ValueKey('foto-$k-${t.fasa}'),
                onPressed: () => onFoto(t),
                style: OutlinedButton.styleFrom(foregroundColor: t.fotoPath.isNotEmpty ? AppColors.success700 : (coba ? AppColors.red700 : AppColors.neutral700)),
                icon: Icon(t.fotoPath.isNotEmpty ? Icons.check_circle_outline_rounded : Icons.photo_camera_outlined, size: 18),
                label: Text(t.fotoPath.isNotEmpty ? 'Fasa ${t.fasa}: foto termal ✓' : 'Fasa ${t.fasa}: ambil foto termal (wajib, ${s.statusTitik(t).toLowerCase()})', style: const TextStyle(fontSize: 12.5)),
              ),
            ),
      ]),
    );
  }
}

class _KotakFasa extends StatelessWidget {
  const _KotakFasa({required this.s, required this.t, required this.coba, required this.onUbah, required this.angka});
  final PapanSuhu s;
  final TitikSuhu t;
  final bool coba;
  final VoidCallback onUbah;
  final double? Function(String) angka;

  @override
  Widget build(BuildContext context) {
    final st = s.statusTitik(t);
    final warna = _KartuKomponen.warnaStatus(st);
    final dt = t.dt;
    return Container(
      padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
      decoration: BoxDecoration(color: st.isEmpty ? Colors.white : warna.withValues(alpha: .1), borderRadius: BorderRadius.circular(11), border: Border.all(color: st.isEmpty ? AppColors.garisGading : warna)),
      child: Column(children: [
        Text('Fasa ${t.fasa}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: AppColors.neutral700)),
        TextFormField(
          key: ValueKey('suhu-${t.komponen}-${t.fasa}'),
          initialValue: t.suhuC == null ? '' : '${t.suhuC}',
          keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
          textAlign: TextAlign.center,
          decoration: InputDecoration(isDense: true, hintText: '—', suffixText: '°C', errorText: coba && t.suhuC == null ? 'Wajib' : null, errorStyle: const TextStyle(fontSize: 9.5)),
          onChanged: (v) { t.suhuC = angka(v); onUbah(); },
        ),
        const SizedBox(height: 2),
        Text(dt == null ? (t.suhuC != null ? 'perlu acuan' : ' ') : 'ΔT ${dt > 0 ? '+' : ''}${dt.toStringAsFixed(0)} °C', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: st.isEmpty ? AppColors.neutral500 : warna)),
      ]),
    );
  }
}
