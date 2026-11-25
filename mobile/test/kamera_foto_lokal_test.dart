import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/kamera/foto_lokal.dart';

void main() {
  late Directory tmp;
  late FotoLokal lokal;

  setUp(() async {
    tmp = await Directory.systemTemp.createTemp('foto_lokal_');
    lokal = FotoLokal(folder: () async => Directory('${tmp.path}/kamera'));
  });
  tearDown(() async => tmp.delete(recursive: true));

  final b = Uint8List.fromList([1, 2, 3]);

  test('simpan lalu daftar: terbaru dulu, waktu terbaca dari nama', () async {
    final lama = await lokal.simpan(b, DateTime.utc(2026, 11, 1));
    final baru = await lokal.simpan(b, DateTime.utc(2026, 11, 24));
    final d = await lokal.daftar();
    expect(d.map((f) => f.path), [baru.path, lama.path]);
    expect(FotoLokal.waktuDari(baru.path), DateTime.utc(2026, 11, 24));
  });

  test('dua foto di milidetik yang sama tidak saling menimpa', () async {
    final w = DateTime.utc(2026, 11, 24, 7, 32);
    final a = await lokal.simpan(b, w), c = await lokal.simpan(b, w);
    expect(a.path, isNot(c.path));
    expect((await lokal.daftar()).length, 2);
  });

  test('bersihkan: lebih tua dari 90 hari dihapus, yang lebih baru tetap', () async {
    final sekarang = DateTime.utc(2026, 11, 24);
    await lokal.simpan(b, sekarang.subtract(const Duration(days: 91)));
    final masih = await lokal.simpan(b, sekarang.subtract(const Duration(days: 89)));
    expect(await lokal.bersihkan(sekarang), 1);
    expect((await lokal.daftar()).map((f) => f.path), [masih.path]);
  });

  test('berkas lain di folder diabaikan dan tidak dihapus; hapus berkas yang sudah hilang tidak error', () async {
    final f = await lokal.simpan(b, DateTime.utc(2026, 1, 1));
    final lain = File('${f.parent.path}/catatan.txt')..writeAsStringSync('x');
    expect(await lokal.bersihkan(DateTime.utc(2026, 11, 24)), 1);
    expect(lain.existsSync(), isTrue);
    await lokal.hapus(f); // sudah terhapus
  });

  test('folder belum ada: daftar kosong', () async {
    expect(await lokal.daftar(), isEmpty);
  });

  // Video menu Kamera (25 Nov 2026): video ikut Foto Lokal (urutan waktu, 90 hari, hapus bersama gambar mininya)
  Future<File> rekam(DateTime w) async => (await lokal.berkasVideoBaru(w))..writeAsBytesSync(b);

  test('video: nama berwaktu, foto dan video bercampur urut menurut waktu (bukan nama)', () async {
    final foto1 = await lokal.simpan(b, DateTime.utc(2026, 11, 20));
    final video = await rekam(DateTime.utc(2026, 11, 22));
    final foto2 = await lokal.simpan(b, DateTime.utc(2026, 11, 24));
    expect(FotoLokal.video(video.path), isTrue);
    expect(FotoLokal.video(foto1.path), isFalse);
    expect(FotoLokal.waktuDari(video.path), DateTime.utc(2026, 11, 22));
    expect((await lokal.daftar()).map((f) => f.path), [foto2.path, video.path, foto1.path]);
  });

  test('video: hapus ikut menghapus gambar mini; gambar mini tidak muncul di daftar', () async {
    final video = await rekam(DateTime.utc(2026, 11, 24));
    final mini = FotoLokal.mini(video)..createSync(recursive: true);
    expect((await lokal.daftar()).map((f) => f.path), [video.path]);
    await lokal.hapus(video);
    expect(video.existsSync(), isFalse);
    expect(mini.existsSync(), isFalse);
  });

  test('video: lebih tua dari 90 hari dihapus otomatis bersama gambar mininya', () async {
    final sekarang = DateTime.utc(2026, 11, 24);
    final lama = await rekam(sekarang.subtract(const Duration(days: 91)));
    final mini = FotoLokal.mini(lama)..createSync(recursive: true);
    final baru = await rekam(sekarang.subtract(const Duration(days: 1)));
    expect(await lokal.bersihkan(sekarang), 1);
    expect(mini.existsSync(), isFalse);
    expect((await lokal.daftar()).map((f) => f.path), [baru.path]);
  });
}
