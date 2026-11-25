import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/sesi.dart';
import 'package:sisi_row/features/kamera/hasil_kamera_screen.dart';
import 'package:sisi_row/features/kamera/lembar_rincian.dart';
import 'package:sisi_row/features/kamera/kamera_bebas_screen.dart' show zoomCubit;
import 'package:sisi_row/features/kamera/proses_foto.dart';

// PNG 1x1 valid (cukup untuk Image.memory di uji).
final Uint8List _gambar = base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');

Sesi _sesi() => Sesi(token: 't', profil: {'nama': 'Budi', 'ulp': 'Toboali'}, menu: const [], offlineSampai: DateTime.utc(2026, 12, 1));

void main() {
  ujiPerbaikan();
  ujiAkhir();
  ujiLihatUlang();
  testWidgets('lembar rincian: maks 60 huruf dan ikut berubah langsung', (t) async {
    String? terakhir;
    await t.pumpWidget(MaterialApp(
      home: Scaffold(body: LembarRincian(awal: '', unit: 'Toboali', onUbah: (v) => terakhir = v)),
    ));
    await t.enterText(find.byType(TextField), 'b' * 80);
    await t.pump();
    expect(terakhir!.length, 60);
    expect(find.text('60/60'), findsOneWidget);
    expect(find.byIcon(Icons.lock_outline_rounded), findsWidgets);
  });

  testWidgets('hasil tanpa koordinat: kartu peringatan tampil, Simpan lewat penyimpan', (t) async {
    var disimpan = 0;
    final h = HasilKamera(jpeg: _gambar, adaKoordinat: false, adaPeta: false, waktu: DateTime.utc(2026, 11, 24, 7, 32));
    await t.pumpWidget(MaterialApp(
      home: HasilKameraScreen(
          hasil: h,
          sesi: _sesi(),
          simpanGaleri: (_) async {
            disimpan++;
            return 'Izin galeri ditolak';
          }),
    ));
    expect(find.textContaining('Koordinat belum didapat'), findsOneWidget);
    await t.tap(find.text('Simpan'));
    await t.pump();
    expect(disimpan, 1);
    expect(find.textContaining('Izin galeri ditolak'), findsOneWidget);
    expect(find.text('Foto lagi'), findsOneWidget);
  });
}

void ujiLihatUlang() {
  testWidgets('lihat ulang: Download Foto dan Bagikan satu baris, ikon hapus kanan atas, tanpa tombol Tutup', (t) async {
    var dihapus = 0;
    final h = HasilKamera(jpeg: _gambar, adaKoordinat: true, adaPeta: true, waktu: DateTime.utc(2026, 11, 24, 7, 32), berkas: '/x/y.jpg');
    await t.pumpWidget(MaterialApp(
      home: HasilKameraScreen(hasil: h, sesi: _sesi(), lihatUlang: true, onHapus: () async => dihapus++),
    ));
    expect(find.text('Download Foto'), findsOneWidget);
    expect(find.text('Bagikan'), findsOneWidget);
    expect(t.getCenter(find.text('Download Foto')).dy, closeTo(t.getCenter(find.text('Bagikan')).dy, 0.5));
    expect(find.text('Tutup'), findsNothing);
    expect(find.text('Hapus'), findsNothing); // tombol teks diganti ikon
    await t.tap(find.byIcon(Icons.delete_outline_rounded));
    await t.pumpAndSettle();
    await t.tap(find.text('Hapus'));
    await t.pumpAndSettle();
    expect(dihapus, 1);
  });
}

void ujiPerbaikan() {
  test('zoomCubit: dari zoom awal, dijepit, berulang tetap sama', () {
    expect(zoomCubit(1.5, 2.0, 1, 8), 3.0);
    expect(zoomCubit(1.5, 2.0, 1, 8), 3.0);
    expect(zoomCubit(1.5, 10, 1, 8), 8);
    expect(zoomCubit(1.5, 0.1, 1, 8), 1);
  });

  test('nama berkas unik per foto walau detik sama', () {
    final w = DateTime.utc(2026, 11, 24, 7, 32, 1, 5);
    expect(HasilKameraScreen.namaBerkas(w, 1), isNot(HasilKameraScreen.namaBerkas(w, 2)));
    expect(HasilKameraScreen.namaBerkas(w, 1), contains('005'));
  });
}

void ujiAkhir() {
  testWidgets('kembali tanpa simpan: tanya dulu; sesudah simpan: langsung keluar', (t) async {
    final h = HasilKamera(jpeg: _gambar, adaKoordinat: true, adaPeta: false, waktu: DateTime.utc(2026, 11, 24, 7, 32));
    await t.pumpWidget(MaterialApp(
      home: Builder(
        builder: (c) => TextButton(
          onPressed: () => Navigator.of(c)
              .push(MaterialPageRoute<void>(builder: (_) => HasilKameraScreen(hasil: h, sesi: _sesi(), simpanGaleri: (_) async => null))),
          child: const Text('buka'),
        ),
      ),
    ));
    await t.tap(find.text('buka'));
    await t.pumpAndSettle();
    await t.tap(find.text('Foto lagi'));
    await t.pumpAndSettle();
    expect(find.text('Foto belum disimpan. Buang?'), findsOneWidget);
    await t.tap(find.text('Batal'));
    await t.pumpAndSettle();
    expect(find.text('Simpan'), findsOneWidget);
    await t.tap(find.text('Simpan'));
    await t.pumpAndSettle();
    await t.tap(find.text('Foto lagi'));
    await t.pumpAndSettle();
    expect(find.text('buka'), findsOneWidget); // tanpa dialog
  });
}
