import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';

import 'api_client.dart';
import 'kode_error.dart';
import 'versi.dart';

/// Satu kejadian yang bisa dilaporkan: app berhenti tidak wajar (alasan dari Android) atau galat Dart yang tak tertangkap.
class KejadianDiagnosis {
  KejadianDiagnosis({
    required this.kunci,
    required this.waktu,
    required this.alasan,
    required this.jejak,
    this.model = '',
    this.android = '',
    this.ditanya = false,
  });

  /// Id kejadian: server menerima satu kunci hanya sekali, jadi kirim ulang aman.
  final String kunci;
  final DateTime waktu;
  final String alasan;
  final List<String> jejak;
  final String model, android;

  /// true = petugas sudah ditanya lewat dialog (dijawab Nanti): dialog tidak muncul lagi, tetap bisa dikirim dari menu Diagnosis.
  bool ditanya;

  Map<String, dynamic> toJson() => {
        'kunci': kunci,
        'waktu': waktu.toUtc().toIso8601String(),
        'alasan': alasan,
        'jejak': jejak,
        'model': model,
        'android': android,
        'ditanya': ditanya,
      };

  static KejadianDiagnosis? dariJson(Object? j) {
    if (j is! Map) return null;
    final w = DateTime.tryParse('${j['waktu']}');
    if (w == null || '${j['kunci']}'.isEmpty) return null;
    return KejadianDiagnosis(
      kunci: '${j['kunci']}',
      waktu: w,
      alasan: '${j['alasan'] ?? ''}',
      jejak: [
        for (final x in (j['jejak'] is List ? j['jejak'] as List : const []))
          '$x'
      ],
      model: '${j['model'] ?? ''}',
      android: '${j['android'] ?? ''}',
      ditanya: j['ditanya'] == true,
    );
  }

  /// Isi panggilan `laporDiagnosis` (batas panjang sama dengan backend 0111_Diagnosis.js).
  Map<String, dynamic> untukServer() => {
        'kunci': kunci,
        'waktu': waktu.toUtc().toIso8601String(),
        'model': model,
        'android': android,
        'versiApp': versiApp,
        'alasan': alasan.length > 200 ? alasan.substring(0, 200) : alasan,
        'jejak': _jejakTeks(jejak),
      };

  static String _jejakTeks(List<String> j) {
    final t = j.length > 60 ? j.sublist(j.length - 60) : j;
    final s = t.join('\n');
    return s.length > 3000 ? s.substring(s.length - 3000) : s;
  }
}

/// Satu catatan dari ApplicationExitInfo Android 11+ (alasan proses app berhenti).
class KeluarApp {
  const KeluarApp(
      {required this.alasan,
      required this.waktuMs,
      required this.pid,
      required this.pentingnya,
      required this.keterangan});
  final int alasan, waktuMs, pid, pentingnya;
  final String keterangan;

  String get nama => namaAlasan(alasan);

  static const _nama = {
    0: 'UNKNOWN',
    1: 'EXIT_SELF',
    2: 'SIGNALED',
    3: 'LOW_MEMORY',
    4: 'CRASH',
    5: 'CRASH_NATIVE',
    6: 'ANR',
    7: 'INITIALIZATION_FAILURE',
    8: 'PERMISSION_CHANGE',
    9: 'EXCESSIVE_RESOURCE_USAGE',
    10: 'USER_REQUESTED',
    11: 'USER_STOPPED',
    12: 'DEPENDENCY_DIED',
    13: 'OTHER',
    14: 'FREEZER',
    15: 'PACKAGE_STATE_CHANGE',
    16: 'PACKAGE_UPDATED',
  };
  static String namaAlasan(int a) => _nama[a] ?? 'ALASAN_$a';

  /// Tidak wajar = crash / ANR / gagal mulai / dimatikan sistem saat app sedang terlihat atau berjalan di depan.
  /// SIGNALED dan EXIT_SELF hanya dihitung bila app masih terlihat (importance <= 200): app yang disapu dari daftar terbaru
  /// atau dibersihkan di latar bukan masalah.
  bool get takWajar {
    if (const {4, 5, 6, 7, 8, 9, 12}.contains(alasan)) return true;
    return (alasan == 1 || alasan == 2) && pentingnya <= 200;
  }

  static KeluarApp? dariMap(Object? m) {
    if (m is! Map) return null;
    final w = m['waktuMs'];
    final a = m['alasan'];
    if (w is! num || a is! num) return null;
    return KeluarApp(
      alasan: a.toInt(),
      waktuMs: w.toInt(),
      pid: (m['pid'] as num?)?.toInt() ?? 0,
      pentingnya: (m['pentingnya'] as num?)?.toInt() ?? 1000,
      keterangan: '${m['keterangan'] ?? ''}',
    );
  }
}

/// Hasil satu kiriman `laporDiagnosis` (10 Des 2026): sebab kegagalan dibedakan supaya halaman Diagnosis menyebut
/// alasan sebenarnya (batas per jam, sesi habis, wajib update). Dulu semua kegagalan tampil "periksa sinyal".
enum HasilKirim {
  terkirim,
  duplikat,
  terlaluSering,
  sesiHabis,
  wajibUpdate,
  tanpaSinyal,
  galatServer;

  /// true = server sudah memegang kejadian ini, jadi boleh dibuang dari antrean HP.
  bool get diterimaServer =>
      this == HasilKirim.terkirim || this == HasilKirim.duplikat;

  String get label => switch (this) {
        HasilKirim.terkirim => 'Terkirim',
        HasilKirim.duplikat => 'Sudah pernah diterima server',
        HasilKirim.terlaluSering =>
          'Tertunda: batas 10 laporan per jam, coba lagi nanti',
        HasilKirim.sesiHabis => 'Gagal: sesi habis, silakan login ulang',
        HasilKirim.wajibUpdate => 'Gagal: aplikasi wajib diperbarui dulu',
        HasilKirim.tanpaSinyal =>
          'Gagal: tidak ada sinyal / server tidak terjangkau',
        HasilKirim.galatServer => 'Gagal: ditolak server',
      };
}

/// Diagnosis app (25 Nov 2026, permintaan Master Guswan): app yang keluar sendiri tanpa pesan (mis. Samsung seri S) tidak bisa
/// melapor saat kejadian, jadi: jejak peristiwa singkat disimpan di HP, dan saat app dibuka lagi alasan keluarnya dibaca dari
/// Android lalu petugas ditanya "Kirim laporan?". Jejak hanya berisi nama peristiwa (login, beranda, layanan latar, ...): tanpa
/// data pekerjaan, nama, koordinat, atau token.
class Diagnosis {
  Diagnosis(
      {Future<Directory> Function()? folder,
      MethodChannel? kanal,
      DateTime Function()? sekarang})
      : _folder = folder ?? _folderBawaan,
        _kanal = kanal ?? const MethodChannel('sisi/diagnosis'),
        _sekarang = sekarang ?? DateTime.now;

  /// Satu instans untuk seluruh app (dipanggil dari mana saja lewat [catat]).
  static final Diagnosis aktif = Diagnosis();

  /// Jumlah kejadian yang menunggu ditanyakan ke petugas (Beranda mendengarkan ini).
  final ValueNotifier<int> menunggu = ValueNotifier(0);

  static const maksJejak = 60;
  static const maksTertunda = 5;

  final Future<Directory> Function() _folder;
  final MethodChannel _kanal;
  final DateTime Function() _sekarang;
  Future<void> _antre = Future.value();

  static Future<Directory> _folderBawaan() async {
    final d =
        Directory('${(await getApplicationSupportDirectory()).path}/diagnosis');
    await d.create(recursive: true);
    return d;
  }

  /// Kerjakan berurutan: tulisan jejak dan setelan tidak saling menimpa.
  Future<T> _urut<T>(Future<T> Function() kerja) {
    final c = Completer<T>();
    _antre = _antre.then((_) async {
      try {
        c.complete(await kerja());
      } catch (e, s) {
        c.completeError(e, s);
      }
    });
    return c.future;
  }

  Future<File> _berkas(String nama) async =>
      File('${(await _folder()).path}/$nama');

  Future<Map<String, dynamic>> _bacaSetelan() async {
    try {
      final f = await _berkas('setelan.json');
      if (!await f.exists()) return {};
      final j = jsonDecode(await f.readAsString());
      return j is Map<String, dynamic> ? j : {};
    } catch (_) {
      return {};
    }
  }

  Future<void> _tulisSetelan(Map<String, dynamic> s) async =>
      (await _berkas('setelan.json')).writeAsString(jsonEncode(s), flush: true);

  // ---- jejak peristiwa

  /// Catat satu peristiwa (nama saja). Tidak pernah melempar: diagnosis tidak boleh mengganggu app.
  static void catat(String peristiwa) =>
      unawaited(aktif.catatPeristiwa(peristiwa));

  Future<void> catatPeristiwa(String peristiwa) async {
    try {
      await _urut(() async {
        final f = await _berkas('jejak.txt');
        final lama = await f.exists() ? await f.readAsLines() : <String>[];
        final t = _sekarang().toLocal();
        String d2(int n) => n.toString().padLeft(2, '0');
        lama.add(
            '${d2(t.day)}/${d2(t.month)} ${d2(t.hour)}:${d2(t.minute)}:${d2(t.second)} $peristiwa');
        final sisa = lama.length > maksJejak
            ? lama.sublist(lama.length - maksJejak)
            : lama;
        await f.writeAsString('${sisa.join('\n')}\n', flush: true);
      });
    } catch (_) {}
  }

  Future<List<String>> jejak() async {
    try {
      final f = await _berkas('jejak.txt');
      return await f.exists()
          ? (await f.readAsLines()).where((l) => l.trim().isNotEmpty).toList()
          : <String>[];
    } catch (_) {
      return <String>[];
    }
  }

  // ---- saklar layanan latar

  /// Layanan latar sinkron (foreground service). Bawaan menyala; dimatikan dari menu Diagnosis bila HP bermasalah.
  Future<bool> layananLatarAktif() async =>
      (await _bacaSetelan())['layananLatar'] != false;

  Future<void> aturLayananLatar(bool aktif) async {
    await _urut(() async {
      final s = await _bacaSetelan();
      s['layananLatar'] = aktif;
      await _tulisSetelan(s);
    });
    await catatPeristiwa('setelan layanan latar: ${aktif ? 'nyala' : 'mati'}');
  }

  // ---- perangkat + alasan keluar

  Future<({String model, String android, List<KeluarApp> keluar})>
      infoPerangkat() async {
    try {
      final m = await _kanal.invokeMapMethod<String, dynamic>('riwayatKeluar');
      final daftar = (m?['keluar'] is List ? m!['keluar'] as List : const [])
          .map(KeluarApp.dariMap)
          .whereType<KeluarApp>()
          .toList();
      return (
        model: '${m?['model'] ?? ''}',
        android: '${m?['android'] ?? ''}',
        keluar: daftar
      );
    } catch (_) {
      return (model: '', android: '', keluar: <KeluarApp>[]);
    }
  }

  // ---- kejadian tertunda

  Future<List<KejadianDiagnosis>> tertunda() async {
    final s = await _bacaSetelan();
    final l = s['tertunda'];
    return (l is List ? l : const [])
        .map(KejadianDiagnosis.dariJson)
        .whereType<KejadianDiagnosis>()
        .toList();
  }

  Future<void> _simpanTertunda(
      Map<String, dynamic> s, List<KejadianDiagnosis> l) async {
    final potong =
        l.length > maksTertunda ? l.sublist(l.length - maksTertunda) : l;
    s['tertunda'] = [for (final k in potong) k.toJson()];
    await _tulisSetelan(s);
    menunggu.value = potong.where((k) => !k.ditanya).length;
  }

  /// Dipanggil saat app dibuka: baca alasan keluar baru dari Android, simpan yang tidak wajar sebagai kejadian tertunda.
  /// Mengembalikan jumlah kejadian baru.
  Future<int> periksaKeluar() async {
    final info = await infoPerangkat();
    return _urut(() async {
      final s = await _bacaSetelan();
      final terakhir = (s['keluarTerakhirMs'] as num?)?.toInt() ?? 0;
      // pertama kali (belum ada patokan): jangan menuduh riwayat lama, mulai dari sekarang
      final pertama = !s.containsKey('keluarTerakhirMs');
      final baru = info.keluar.where((k) => k.waktuMs > terakhir).toList()
        ..sort((a, b) => a.waktuMs.compareTo(b.waktuMs));
      if (baru.isNotEmpty) s['keluarTerakhirMs'] = baru.last.waktuMs;
      if (pertama && baru.isEmpty) {
        s['keluarTerakhirMs'] = _sekarang().millisecondsSinceEpoch;
      }
      final l = await tertunda();
      var n = 0;
      if (!pertama) {
        final j = await jejak();
        for (final k in baru.where((k) => k.takWajar)) {
          final kunci = 'k-${k.waktuMs}-${k.pid}';
          if (l.any((x) => x.kunci == kunci)) continue;
          l.add(KejadianDiagnosis(
            kunci: kunci,
            waktu: DateTime.fromMillisecondsSinceEpoch(k.waktuMs),
            alasan:
                k.keterangan.isEmpty ? k.nama : '${k.nama}: ${k.keterangan}',
            jejak: j,
            model: info.model,
            android: info.android,
          ));
          n++;
        }
      }
      await _simpanTertunda(s, l);
      return n;
    });
  }

  /// Galat Dart yang tak tertangkap. Kejadian yang sama (jenis + awal pesan) dalam satu hari hanya dicatat sekali.
  Future<void> catatGalat(Object galat, StackTrace? tumpukan) async {
    try {
      var pesan = '$galat'.replaceAll(RegExp(r'\s+'), ' ');
      if (pesan.length > 150) pesan = pesan.substring(0, 150);
      final t = _sekarang();
      final kunci =
          'g-${galat.runtimeType}-${pesan.hashCode.toRadixString(16)}-${t.year}${t.month}${t.day}';
      final j = await jejak();
      await _urut(() async {
        final s = await _bacaSetelan();
        final l = await tertunda();
        if (l.any((x) => x.kunci == kunci)) return;
        l.add(KejadianDiagnosis(
            kunci: kunci,
            waktu: t,
            alasan: 'GALAT_DART ${galat.runtimeType}: $pesan',
            jejak: j));
        await _simpanTertunda(s, l);
      });
    } catch (_) {}
  }

  /// Petugas menjawab Nanti: dialog tidak menanyakan kejadian ini lagi.
  Future<void> tandaiDitanya() => _urut(() async {
        final s = await _bacaSetelan();
        final l = await tertunda();
        for (final k in l) {
          k.ditanya = true;
        }
        await _simpanTertunda(s, l);
      });

  /// Kirim satu kejadian. Hasilnya membedakan diterima / duplikat / tertunda (batas per jam) / sesi habis /
  /// wajib update / tanpa sinyal / ditolak server, supaya layar bisa menyebut sebabnya (10 Des 2026).
  /// Kejadian hanya dibuang dari antrean bila server menerimanya (terkirim atau duplikat).
  Future<HasilKirim> kirim(
      ApiClient api, String token, KejadianDiagnosis k) async {
    try {
      final r =
          await api.call('laporDiagnosis', token: token, data: k.untukServer());
      final d = r['data'];
      final alasan = d is Map ? '${d['alasan'] ?? ''}' : '';
      if (d is Map && d['diterima'] == true) {
        await _buangKejadian(k.kunci);
        return HasilKirim.terkirim;
      }
      if (alasan == 'duplikat') {
        await _buangKejadian(k.kunci);
        return HasilKirim.duplikat;
      }
      if (alasan == 'terlalu_sering') return HasilKirim.terlaluSering;
      return HasilKirim.galatServer;
    } on ApiException catch (e) {
      if (e.kode == 'UPDATE_APLIKASI_DULU') return HasilKirim.wajibUpdate;
      if (KodeError.sesiHabis.contains(e.kode)) return HasilKirim.sesiHabis;
      return HasilKirim.galatServer;
    } catch (_) {
      return HasilKirim.tanpaSinyal;
    }
  }

  /// Buang satu kejadian dari antrean (server sudah memegangnya).
  Future<void> _buangKejadian(String kunci) => _urut(() async {
        final s = await _bacaSetelan();
        final l = (await tertunda())..removeWhere((x) => x.kunci == kunci);
        await _simpanTertunda(s, l);
      });

  /// Kejadian dari catatan sekarang (tombol di menu Diagnosis): jejak terkini + alasan keluar terakhir apa pun jenisnya.
  /// Kuncinya PER JAM (10 Des 2026): menekan Kirim berkali-kali dalam satu jam dijawab server `duplikat`, tidak
  /// menghabiskan kuota 10 laporan/jam — dulu tiap ketukan membuat kunci baru sehingga percobaan ulang selalu gagal.
  Future<KejadianDiagnosis> kejadianManual() async {
    final info = await infoPerangkat();
    final terakhir = info.keluar.isEmpty
        ? null
        : (info.keluar.toList()..sort((a, b) => b.waktuMs.compareTo(a.waktuMs)))
            .first;
    final t = _sekarang();
    String d2(int n) => n.toString().padLeft(2, '0');
    return KejadianDiagnosis(
      kunci: 'm-${t.year}${d2(t.month)}${d2(t.day)}${d2(t.hour)}',
      waktu: t,
      alasan: terakhir == null
          ? 'MANUAL'
          : 'MANUAL, keluar terakhir ${terakhir.nama}${terakhir.keterangan.isEmpty ? '' : ': ${terakhir.keterangan}'}',
      jejak: await jejak(),
      model: info.model,
      android: info.android,
    );
  }

  /// Teks untuk dibagikan (WhatsApp, dll.) bila tidak ada sinyal.
  Future<String> teksBagikan() async {
    final info = await infoPerangkat();
    final b = StringBuffer(
        'Diagnosis SiSi $versiApp\nModel: ${info.model}\nAndroid: ${info.android}\n\nAlasan app berhenti (terbaru dulu):\n');
    final daftar = info.keluar.toList()
      ..sort((a, b) => b.waktuMs.compareTo(a.waktuMs));
    for (final k in daftar.take(5)) {
      b.writeln(
          '- ${DateTime.fromMillisecondsSinceEpoch(k.waktuMs).toLocal().toString().substring(0, 19)} ${k.nama}'
          '${k.keterangan.isEmpty ? '' : ' (${k.keterangan})'}');
    }
    b.writeln('\nJejak:');
    b.writeln((await jejak()).join('\n'));
    return b.toString();
  }

  /// Hapus jejak dan kejadian tertunda (setelan tetap).
  Future<void> bersihkan() => _urut(() async {
        final f = await _berkas('jejak.txt');
        if (await f.exists()) await f.delete();
        final s = await _bacaSetelan();
        s['tertunda'] = <dynamic>[];
        await _tulisSetelan(s);
        menunggu.value = 0;
      });

  /// Muat jumlah menunggu awal (saat app mulai).
  Future<void> muat() async {
    menunggu.value = (await tertunda()).where((k) => !k.ditanya).length;
  }
}
