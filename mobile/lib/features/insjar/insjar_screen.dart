import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/deps.dart';
import '../../core/env.dart';
import '../../core/sesi.dart';
import '../../theme/app_colors.dart';
import '../../widgets/popup_berhasil.dart';
import '../../widgets/status_sinkron.dart';
import '../../widgets/kartu_laporan_tim.dart';
import '../../widgets/sisi_motif.dart';
import '../../widgets/wa_panel.dart';
import '../hartek/hartek_form.dart';
import '../hartek/hartek_gaya.dart';
import '../hartek/hartek_rincian.dart' show TandaSinkronHartek;
import 'insjar_form.dart';
import 'insjar_header.dart';
import 'insjar_lokal.dart';
import 'rincian_inspeksi_screen.dart';
import 'insjar_store.dart';
import '../inspeksi_tiang/antrean_inspeksi_tiang.dart' show galatSementara;
import '../inspeksi_tiang/inspeksi_tiang_screen.dart';
import '../inspeksi_tiang/data_terisi_screen.dart' show DataHariIniScreen;
import '../inspeksi_tiang/papan_api.dart';
import '../../widgets/sisi_loader.dart';
import '../../widgets/refresh_sisi.dart';

/// v1.0.0 (permintaan Master Guswan 19 Okt 2026): Inspeksi Jaringan untuk petugas tim INSPEKSI_JARINGAN (menu OPS_INSJAR_INPUT).
/// Tampilan memakai pola Hartek: kartu laporan tim navy, kartu putih, form layar penuh. Semua tersimpan di HP dulu,
/// dikirim otomatis (InsJarStore).
/// 1.0.99 (5 Des 2026): satu pintu inspeksi. Layar hanya halaman utama (kartu per Tier); penyulang dan temuan dilihat/diisi lewat
/// Daftar Tiang (InspeksiTiangScreen). Halaman penyulang / temuan manual dan tombolnya dihapus.
class InsJarScreen extends StatefulWidget {
  const InsJarScreen({super.key, required this.deps, required this.sesi});
  final Deps deps;
  final Sesi sesi;

  @override
  State<InsJarScreen> createState() => _InsJarScreenState();
}

class _InsJarScreenState extends State<InsJarScreen> {
  InsJarStore get _store => widget.deps.insjar;
  Sesi get _sesi => widget.sesi;

  Map<String, dynamic>? _doc;
  bool _sibuk = false, _segar = false;
  int _tanggalLain = 0;

  bool get _akses => _sesi.aksiMenu(InsJarStore.menu) != null && _sesi.petugasInsJar;
  bool get _boleh => _sesi.petugasInsJar && _sesi.bisaUbah(InsJarStore.menu) && _sesi.bolehInput(DateTime.now());

  /// 4 Des 2026: satu header PER TIER per hari (urut pembuatan); tiap header = satu kartu Tier.
  List<Map<String, dynamic>> get _headers => InsJarLokal.headers(_doc);

  static String _labelTier(Map<String, dynamic> h) => _teks(h['tier']).isEmpty ? 'Tanpa Tier' : _teks(h['tier']);
  String get _tanggal => _teks(_doc?['tanggal']);
  final ScrollController _scroll = ScrollController();

  static String _teks(Object? v) => v?.toString().trim() ?? '';

  @override
  void initState() {
    super.initState();
    _doc = _store.docInstan(_sesi);
    _store.addListener(_dengar);
    if (!_akses) return;
    unawaited(_bacaLokal());
    unawaited(widget.deps.syncCtl.sinkron());
  }

  @override
  void dispose() {
    _store.removeListener(_dengar);
    _scroll.dispose();
    super.dispose();
  }

  void _dengar() {
    final d = _store.docInstan(_sesi);
    if (mounted && d != null && !identical(d, _doc)) setState(() => _doc = d);
    unawaited(_hitungTanggalLain());
  }

  Future<void> _bacaLokal() async {
    final d = await _store.doc(_sesi);
    if (mounted) setState(() => _doc = d);
    await _hitungTanggalLain();
  }

  Future<void> _hitungTanggalLain() async {
    final n = await _store.jumlahTanggalLain(_sesi.userId);
    if (mounted && n != _tanggalLain) setState(() => _tanggalLain = n);
  }

  void _kirimLatar() => unawaited(widget.deps.syncCtl.sinkron());

  void _pesan(String p) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(p)));

  Future<void> _segarkan() async {
    if (_segar || !_akses) return;
    setState(() => _segar = true);
    try {
      await widget.deps.syncCtl.sinkron();
      try {
        await _store.segarkanMaster(_sesi, paksa: true);
      } catch (_) {/* master lama tetap dipakai */}
      final p = widget.deps.syncCtl.pesan;
      if (mounted && p != null) _pesan(p);
    } finally {
      if (mounted) setState(() => _segar = false);
    }
  }

  Future<void> _form(Future<Map<String, dynamic>?> Function() buka) async {
    if (_sibuk || !_boleh) return;
    setState(() => _sibuk = true);
    try {
      final hasil = await buka();
      if (!mounted) return;
      if (hasil != null) {
        unawaited(tampilDataTersimpan(context));
        _kirimLatar();
      }
    } on ApiException catch (e) {
      if (mounted) _pesan(pesanInsJar(e.kode));
    } catch (_) {
      if (mounted) _pesan('Daftar pilihan belum ada di HP. Sambungkan internet sekali untuk mengunduhnya.');
    } finally {
      if (mounted) setState(() => _sibuk = false);
    }
  }

  Future<MasterInsJar> _master() async => MasterInsJar(await _store.master(_sesi));

  /// Satuan master per jenis temuan untuk teks WA (26 Nov 2026). Master tak terbaca (offline, belum diunduh) = kosong: semua "Titik" seperti dulu.
  Future<Map<String, String>> _satuanJenis() async {
    try {
      return (await _master()).satuanJenis;
    } catch (_) {
      return const {};
    }
  }

  Future<void> _cobaUlang(String id, {bool ubah = false}) async {
    await _store.cobaUlang(_sesi, id, ubah: ubah);
    _kirimLatar();
  }

  Future<void> _buang(String id, {bool ubah = false}) async {
    final turunan = _doc == null ? 1 : InsJarLokal.idTurunan(_doc!, id).length;
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(ubah ? 'Batalkan perubahan?' : 'Buang data ini?'),
        content: Text(ubah
            ? 'Perubahan yang ditolak dibuang. Isian dari server dipakai lagi.'
            : turunan > 1
                ? 'Data ini dan ${turunan - 1} data di bawahnya belum diterima server dan akan dihapus dari HP.'
                : 'Data ini belum diterima server dan akan dihapus dari HP.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(ubah ? 'Batalkan perubahan' : 'Buang')),
        ],
      ),
    );
    if (ya != true || !mounted) return;
    await _store.buang(_sesi, id, ubah: ubah);
    if (ubah) _kirimLatar();
  }

  Future<void> _buangTanggalLain() async {
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Buang laporan hari sebelumnya?'),
        content: Text('$_tanggalLain data inspeksi dari hari sebelumnya tidak terkirim. Server hanya menerima laporan hari ini.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Buang')),
        ],
      ),
    );
    if (ya == true) await _store.buangTanggalLain(_sesi);
  }

  // ---------- header per Tier (4 Des 2026) ----------

  /// "Mulai inspeksi" = pilih Tier + KM awal (tanpa koordinat). [tier] = Tier yang sudah terisi (tombol "Mulai Tier n").
  Future<void> _mulai({String? tier}) => _form(() => bukaFormHartek(
        context,
        judulApp: 'Input Inspeksi Jaringan',
        judul: 'Mulai inspeksi',
        keterangan: '${_sesi.timNama} · ${tanggalHartek(_tanggal)}\nPilih Tier dan isi KM awal kendaraan.',
        daftar: (_) => isianMulaiInsJar,
        awal: {if (tier != null) 'tier': tier},
        tombol: 'Mulai inspeksi',
        cekTambahan: (n) {
          final t = (n['tier'] ?? '').trim();
          if (InsJarLokal.headerTier(_doc, t) != null) return {'tier': 'Tier ini sudah dimulai hari ini.'};
          if (t.isNotEmpty && !InsJarLokal.tierBolehDimulai(_doc, t)) return {'tier': pesanInsJar('TIER_LAIN_HARI_INI')};
          return const {};
        },
        simpan: (n) async {
          await _store.buatHeader(_sesi, {'tier': n['tier']!.trim(), 'kmAwal': angkaDari(n['kmAwal'])});
          return const {'lokal': true};
        },
      ));

  /// KM awal boleh diubah selama KM akhir belum diisi (K14).
  Future<void> _ubahKmAwal(Map<String, dynamic> h) => _form(() => bukaFormHartek(
        context,
        judulApp: 'Input Inspeksi Jaringan',
        judul: 'Ubah KM awal · ${_labelTier(h)}',
        keterangan: '${_sesi.timNama} · ${tanggalHartek(_tanggal)}',
        daftar: (_) => isianKmAwalInsJar,
        awal: {'kmAwal': _teks(h['kmAwal'])},
        tombol: 'Simpan perubahan',
        simpan: (n) async {
          await _store.ubahHeader(_sesi, _teks(h['headerId']), {'kmAwal': angkaDari(n['kmAwal'])});
          return const {'lokal': true};
        },
      ));

  /// KM akhir menutup Tier itu: harus lebih besar dari KM awal (K26), hari yang sama (K12), antrean tiang Tier itu kosong dan ada sinyal.
  /// 8 Des 2026 (Ketua): admin membuka kembali laporan Tier hari ini setelah KM akhir terisi. Konfirmasi dulu karena
  /// KM akhir + kendala dikosongkan (data tiang/temuan tetap) dan laporan WA bisa dikirim ulang.
  Future<void> _bukaKembali(Map<String, dynamic> h) async {
    final tier = _teks(h['tier']);
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(tier.isEmpty ? 'Buka kembali laporan?' : 'Buka kembali $tier?'),
        content: Text('KM akhir ${InsJarLokal.angka(h['kmAkhir']) ?? '-'} km dan kendala akan dikosongkan supaya petugas bisa '
            'melanjutkan inspeksi lalu mengisi KM akhir lagi.\n\nData tiang, temuan, dan foto tetap tersimpan. Laporan WA '
            'bisa dikirim ulang setelah ditutup kembali.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Buka kembali')),
        ],
      ),
    );
    if (ya != true || !mounted) return;
    await _form(() async {
      await _store.bukaKembaliHeader(_sesi, '${h['headerId']}');
      return const <String, dynamic>{};
    });
  }

  Future<void> _isiKmAkhir(Map<String, dynamic> h) => _form(() => bukaFormHartek(
        context,
        judulApp: 'Input Inspeksi Jaringan',
        judul: 'KM pulang · ${_labelTier(h)}',
        keterangan: 'Menutup laporan ${_labelTier(h)}. KM akhir harus lebih besar dari KM awal dan dikirim saat ada sinyal.',
        daftar: (_) => isianKmAkhirInsJar,
        awal: {'kmAwal': _teks(h['kmAwal']), 'kmAkhir': _teks(h['kmAkhir']), 'kendala': _teks(h['kendala'])},
        tombol: 'Simpan KM akhir & tutup Tier',
        cekTambahan: (n) {
          final a = angkaDari(_teks(h['kmAwal'])), b = angkaDari(n['kmAkhir']);
          return a != null && b != null && b <= a ? {'kmAkhir': 'KM akhir harus lebih besar dari KM awal'} : const {};
        },
        simpan: (n) async {
          await _pastikanBolehTutup(h);
          await _store.ubahHeader(_sesi, _teks(h['headerId']), {
            'kmAkhir': angkaDari(n['kmAkhir']),
            if ((n['kendala'] ?? '').trim().isNotEmpty) 'kendala': n['kendala']!.trim(),
          });
          return const {'lokal': true};
        },
      ));

  /// Syarat tutup Tier: antrean InsJar + antrean tiang Tier itu sudah terkirim (kalau tidak, tiang yang menyusul ditolak
  /// LAPORAN_SUDAH_DIKIRIM) dan ada sinyal (K16: km akhir harus online).
  Future<void> _pastikanBolehTutup(Map<String, dynamic> h) async {
    final tier = _teks(h['tier']);
    try {
      await widget.deps.syncCtl.sinkron();
      await PapanApi(widget.deps.api, _sesi, tiangApi: widget.deps.tiangApi).kirimSemuaAntrean();
    } catch (_) {/* sisanya diperiksa di bawah */}
    var menunggu = false;
    try {
      menunggu = tier.isNotEmpty && await (await PapanApi.antrean(_sesi)).adaUntukTier(tier);
    } catch (_) {/* antrean tak terbaca */}
    if (menunggu) throw ApiException('ANTREAN_BELUM_KOSONG');
    try {
      await widget.deps.api.call('getInsJarHarian', token: _sesi.token, data: const {}, timeout: const Duration(seconds: 20));
    } catch (e) {
      if (galatSementara(e)) throw ApiException('KM_AKHIR_ONLINE');
    }
  }

  /// Ikon peta (K20): Daftar Tiang Tier yang sedang berjalan. Dua Tier berjalan = pilih Tier dulu; Tier tertutup tidak ditawarkan.
  Future<void> _bukaDaftar([Map<String, dynamic>? h]) async {
    var pilih = h;
    if (pilih == null) {
      final jalan = InsJarLokal.berjalan(_doc).where((x) => _teks(x['tier']).isNotEmpty).toList();
      if (jalan.isEmpty) return;
      if (jalan.length == 1) {
        pilih = jalan.first;
      } else {
        pilih = await showModalBottomSheet<Map<String, dynamic>>(
          context: context,
          showDragHandle: true,
          builder: (c) => SafeArea(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Padding(
                padding: EdgeInsets.fromLTRB(20, 0, 20, 8),
                child: Text('Daftar tiang Tier mana?', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              ),
              for (final x in jalan)
                ListTile(
                  leading: const Icon(Icons.add_location_alt_outlined),
                  title: Text(_teks(x['tier'])),
                  subtitle: Text('KM awal ${_teks(x['kmAwal'])}'),
                  onTap: () => Navigator.pop(c, x),
                ),
            ]),
          ),
        );
      }
    }
    // header lama tanpa Tier tidak punya Daftar Tiang (4A.3)
    if (pilih == null || !mounted || _teks(pilih['tier']).isEmpty) return;
    final kunci = pilih;
    await Navigator.push<void>(
      context,
      MaterialPageRoute(builder: (_) => InspeksiTiangScreen(deps: widget.deps, sesi: _sesi, tier: _teks(kunci['tier']), headerId: _teks(kunci['headerId']))),
    );
    if (mounted) unawaited(_bacaLokal());
  }

  // ---------- WA ----------

  Future<void> _kirimWa(Map<String, dynamic> h) async {
    final real = InsJarLokal.realisasiHeader(_doc, _teks(h['headerId']));
    final bagian = {'headers': [h], 'realisasi': real};
    final kurang = <String>[
      if (!InsJarLokal.berKmAwal(h)) 'KM awal',
      if (!InsJarLokal.ditutup(h)) 'KM akhir (tutup ${_labelTier(h)})',
      if (real.isEmpty) 'Tiang yang diinspeksi (minimal 1 tiang, lewat ikon peta)',
      // v1.0.2: foto temuan + tiang wajib
      if (InsJarLokal.temuanFotoKurang(bagian) > 0) 'Foto temuan / foto tiang (${InsJarLokal.temuanFotoKurang(bagian)} temuan belum lengkap)',
    ];
    if (kurang.isNotEmpty) {
      // penyulang utama dibuat lewat Daftar Tiang (tidak ada tombol tambah penyulang di sini)
      final Future<void> Function()? lengkapi = !InsJarLokal.berKmAwal(h)
          ? () => _ubahKmAwal(h)
          : real.isEmpty && !InsJarLokal.ditutup(h)
              ? () => _bukaDaftar(h) // belum ada tiang diinspeksi: arahkan ke Daftar Tiang Tier ini
              : !InsJarLokal.ditutup(h)
                  ? () => _isiKmAkhir(h)
                  : null;
      await tampilkanWaBelumSiap(context, kurang: kurang, onLengkapi: !_boleh || _sibuk || lengkapi == null ? null : () => unawaited(lengkapi()));
      return;
    }
    // v1.0.17 (sinkron atomik): WA hanya sesudah semua data laporan diterima + divalidasi server
    final n = InsJarLokal.hitung(_doc);
    if (!await pastikanTersinkron(context, _store.tahapSinkronLaporan(widget.sesi, _doc),
        menunggu: n.menunggu, gagal: n.gagal, onSinkron: () => unawaited(widget.deps.syncCtl.sinkron()))) {
      return;
    }
    final satuan = await _satuanJenis();
    if (!mounted) return;
    await tampilkanWa(context,
        judul: 'Kirim laporan ${_labelTier(h)} ke WA',
        teks: waTeksInsJar(tanggalTampil: tanggalHartek(_tanggal), header: h, realisasi: real, satuanJenis: satuan));
  }

  /// v1.0.20: belum ada laporan = kartu Mulai inspeksi (pola Laporan ROW).
  List<Widget> _halamanAwal() => [
        JudulSeksiSisi('Laporan hari ini', keterangan: tanggalHartek(_tanggal)),
        KartuMulaiLaporan(
          judul: 'Belum ada inspeksi jaringan hari ini',
          ikon: Icons.travel_explore_rounded,
          langkah: const ['Mulai inspeksi: pilih Tier + KM awal', 'Daftar tiang: Papan Periksa / Papan Suhu per tiang', 'KM pulang menutup Tier'],
          labelMulai: 'Mulai inspeksi hari ini',
          onMulai: _boleh && !_sibuk ? _mulai : null,
        ),
      ];

  /// v1.0.17 (sinkron atomik): hijau hanya sesudah laporan disegel server (ringkasan = rincian = WA).
  Widget _statusKirim() {
    final n = InsJarLokal.hitung(_doc);
    return KartuStatusSinkron(
      tahap: _store.tahapSinkronLaporan(widget.sesi, _doc),
      menunggu: n.menunggu,
      gagal: n.gagal,
      keteranganTolak: 'Coba sinkron ulang; bila tetap ditolak, hubungi admin.',
      onSinkron: () => unawaited(widget.deps.syncCtl.sinkron()),
    );
  }

  /// Satu kartu per Tier: km awal, status (Berjalan / Ditutup), KM pulang, Daftar Tiang, WA. Header lama (tanpa Tier) = "Tanpa Tier".
  List<Widget> _kartuTier(Map<String, dynamic> h) {
    final id = _teks(h['headerId']);
    final real = InsJarLokal.realisasiHeader(_doc, id);
    final bagian = {'headers': [h], 'realisasi': real};
    final n = InsJarLokal.hitung(bagian);
    final tutup = InsJarLokal.ditutup(h), adaKm = InsJarLokal.berKmAwal(h), bisa = _boleh && !_sibuk;
    // 6 Des 2026: di staging Tier yang sudah ditutup tetap bisa diubah (km awal / km akhir); production terkunci
    final kunci = tutup && !Env.isStaging;
    // 8 Des 2026 (Ketua): laporan yang sudah diisi KM akhir boleh dibuka kembali, KHUSUS ADMIN/SUPER dan hanya hari ini.
    final admin = _sesi.role == 'ADMIN' || _sesi.role == 'SUPER';
    final tier = _teks(h['tier']);
    final catatan = !adaKm ? 'Belum diisi: KM awal.' : null;
    final status = !adaKm ? 'KM awal belum diisi' : tutup ? 'Ditutup' : 'Berjalan';
    return [
      KartuLaporanTim(
        key: ValueKey('tier-$id'),
        judul: tier.isEmpty ? 'Tanpa Tier (laporan lama)' : tier,
        sub: [if (_teks(h['kodeHeader']).isNotEmpty) _teks(h['kodeHeader']), tanggalHartek(_tanggal), status].join(' · '),
        ikon: Icons.travel_explore_rounded,
        kmAwal: InsJarLokal.angka(h['kmAwal']),
        kmAkhir: InsJarLokal.angka(h['kmAkhir']),
        koordinatAwal: _teks(h['koordinatAwal']),
        koordinatAkhir: _teks(h['koordinatAkhir']),
        sembunyikanKoordinatKosong: true,
        angka: [
          AngkaRingkas('Penyulang', real.length, onTap: () => _bukaRincianPenyulang(tier, real)),
          AngkaRingkas('Temuan', InsJarLokal.jumlahTemuan(bagian), onTap: () => _bukaRincianTemuan(tier, real)),
          AngkaRingkas('Total Tiang', InsJarLokal.totalTiang(bagian), onTap: () => unawaited(_bukaRingkas(tier))),
        ],
        onTapNilai: bisa && !kunci ? (k) => k == 'kmAkhir' && adaKm ? _isiKmAkhir(h) : _ubahKmAwal(h) : null,
        catatan: catatan,
        aksiBawah: kunci
            ? (admin && tutup
                ? Wrap(spacing: 8, runSpacing: 8, children: [
                    FilledButton.tonalIcon(
                      onPressed: _sibuk ? null : () => unawaited(_bukaKembali(h)),
                      icon: const Icon(Icons.lock_open_rounded, size: 18),
                      label: const Text('Buka Kembali Laporan'),
                    ),
                  ])
                : null)
            : Wrap(spacing: 8, runSpacing: 8, children: [
                if (adaKm)
                  FilledButton.tonalIcon(
                    onPressed: bisa ? () => unawaited(_isiKmAkhir(h)) : null,
                    icon: const Icon(Icons.speed_rounded, size: 18),
                    label: Text(tutup ? 'Ubah KM pulang' : 'Isi KM pulang'),
                  ),
                if (adaKm && tier.isNotEmpty)
                  FilledButton.tonalIcon(
                    onPressed: bisa ? () => unawaited(_bukaDaftar(h)) : null,
                    icon: const Icon(Icons.add_location_alt_outlined, size: 18),
                    label: const Text('Daftar Tiang'),
                  ),
              ]),
        bawahKiri: Row(children: [
          Icon(
            n.gagal > 0
                ? Icons.error_outline_rounded
                : n.menunggu > 0
                    ? Icons.cloud_upload_outlined
                    : Icons.cloud_done_rounded,
            size: 16,
            color: n.gagal > 0
                ? AppColors.red100
                : n.menunggu > 0
                    ? AppColors.accent400
                    : const Color(0xFF4ADE80),
          ),
          const SizedBox(width: 6),
          Expanded(
            child: Text('${real.length} penyulang · ${InsJarLokal.jumlahTemuan(bagian)} temuan · ketuk angka untuk detail',
                maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: Colors.white70)),
          ),
        ]),
        onUbah: bisa && !kunci ? () => _ubahKmAwal(h) : null,
        tampilWa: true,
        waSiap: adaKm && tutup && real.isNotEmpty,
        onKirimWa: _sibuk ? null : () => _kirimWa(h),
      ),
      TandaSinkronHartek(node: h, onCobaUlang: () => _cobaUlang(id), onBuang: () => _buang(id), padding: const EdgeInsets.only(top: 12)),
      TandaSinkronHartek(
          node: h,
          ubahHeader: true,
          onCobaUlang: () => _cobaUlang(id, ubah: true),
          onBuang: () => _buang(id, ubah: true),
          padding: const EdgeInsets.only(top: 12)),
      const SizedBox(height: 16),
    ];
  }

  /// Ketuk angka Penyulang: kartu per penyulang + temuannya per jenis (dari simpanan HP, tanpa sinyal pun tampil).
  void _bukaRincianPenyulang(String tier, List<Map<String, dynamic>> real) => Navigator.of(context).push(MaterialPageRoute<void>(
        builder: (_) => RincianPenyulangScreen(tier: tier, realisasi: real, onLihatTiang: () => unawaited(_bukaRingkas(tier))),
      ));

  /// Ketuk angka Temuan: temuan dikelompokkan per JENIS temuan (bukan per penyulang).
  void _bukaRincianTemuan(String tier, List<Map<String, dynamic>> real) =>
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => RincianTemuanScreen(tier: tier, realisasi: real)));

  /// Ketuk angka Total Tiang: layar BACA SAJA berisi tiang yang sudah diisi Tier ini (butuh sinyal; data dari server).
  Future<void> _bukaRingkas(String tier) async {
    final api = PapanApi(widget.deps.api, widget.sesi, tiangApi: widget.deps.tiangApi);
    try {
      final h = await api.harian();
      if (!mounted) return;
      await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => DataHariIniScreen(harian: h, api: api, tier: tier)));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Rincian belum bisa dimuat. Periksa sinyal lalu coba lagi.')));
    }
  }

  /// "Mulai Tier n" untuk Tier yang belum ada hari ini (tiap Tier sekali per hari; Tier 1 dan Tier 2 bebas urutan).
  List<Widget> _mulaiTierLain() {
    if (!_boleh) return const [];
    final ada = {for (final h in _headers) _teks(h['tier'])};
    return [
      for (final t in const ['Tier 1', 'Tier 2'])
        if (!ada.contains(t))
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              OutlinedButton.icon(
                onPressed: _sibuk ? null : () => unawaited(_mulai(tier: t)),
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                icon: const Icon(Icons.play_arrow_rounded),
                label: Text('Mulai $t'),
              ),
            ]),
          ),
    ];
  }

  List<Widget> _halamanLaporan() => [
        for (final h in _headers) ..._kartuTier(h),
        ..._mulaiTierLain(),
        _statusKirim(),
        if (_tanggalLain > 0)
          TextButton.icon(
            onPressed: _buangTanggalLain,
            icon: const Icon(Icons.history_rounded, size: 18),
            label: Text('$_tanggalLain data hari sebelumnya tidak terkirim · Buang'),
          ),
      ];

  List<Widget> _konten() {
    if (!_akses) {
      return [
        const SizedBox(height: 12),
        const KosongHartek(
            ikon: Icons.cloud_off_outlined,
            judul: 'Laporan belum bisa dimuat',
            petunjuk: 'Akses Input Inspeksi Jaringan belum tersedia untuk akun ini.'),
        const SizedBox(height: 14),
        OutlinedButton(
          onPressed: _segarkan,
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)),
          child: const Text('Coba lagi'),
        ),
      ];
    }
    if (_headers.isEmpty) return _halamanAwal();
    return _halamanLaporan();
  }

  Widget _headerHalaman() {
    final sub = [
      _sesi.timNama,
      if (_tanggal.isNotEmpty) tanggalHartek(_tanggal),
    ].where((s) => s.isNotEmpty).join(' · ');
    return HeaderInsJar(
      kicker: 'Inspeksi Jaringan',
      judul: 'Laporan Utama',
      sub: sub,
      ikon: Icons.travel_explore_rounded,
      lonceng: true, // v1.0.19
      aksi: [
        // 4 Des 2026 (K20/K21): ikon peta (kanan lonceng) = Daftar Tiang inspeksi; TIDAK tampil sebelum ada header ber-KM awal yang berjalan
        if (_boleh && InsJarLokal.berjalan(_doc).any((h) => _teks(h['tier']).isNotEmpty))
          tombolHeaderInsJar(Icons.add_location_alt_outlined, 'Daftar Tiang', () => unawaited(_bukaDaftar())),
        tombolSegarkanHeader(_segarkan, tip: 'Segarkan laporan', sibuk: _sibuk || _segar),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.transparent, // v1.0.19: latar bg-sisi
      body: SafeArea(
        top: false, // zona hijau header menutup status bar (Hijau Mengalir)
        bottom: false,
        child: HalamanHeaderTetap(
          menempel: true,
          // v1.0.28: header tetap, isi bergulir
          header: _headerHalaman(),
          lebarMaks: 680,
          isi: RefreshSisi(
          onRefresh: () async {
            if (!_sibuk) await _segarkan();
          },
          child: ListView(
            controller: _scroll,
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 120),
            children: [
              Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 680),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    if (_doc == null && _akses)
                      const Padding(padding: EdgeInsets.only(top: 40), child: Center(child: SisiLoader()))
                    else
                      ..._konten(),
                  ]),
                ),
              ),
            ],
          ),
        ),
        ),
      ),
    );
  }
}
