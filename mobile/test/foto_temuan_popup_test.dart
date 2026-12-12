import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/insjar/foto_temuan_popup.dart';
import 'package:sisi_row/features/insjar/ringkasan_temuan.dart';

/// PNG 1x1 transparan: cukup untuk Image.memory di pratinjau.
final Uint8List _png = base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8bQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');

Future<Map<String, dynamic>> _muat(Map<String, dynamic> data, {Duration? timeout}) async =>
    {'temuanId': data['temuanId'], 'slot': data['slot'], 'data': base64Encode(_png)};

DataRingkasTemuan _data() => DataRingkasTemuan(
      temuan: [
        {'temuanId': 'tm1', 'kodeTemuan': 'TJR.0001', 'jenisTemuan': 'Isolator Tarik Flash', 'penyulang': 'Bikang', 'section': 'A - B', 'nomorTiang': 'T1', 'fotoServer': ['TEMUAN', 'TIANG']},
      ],
      urutan: const {},
      kartu: (c, t) => SizedBox(key: const ValueKey('kartu'), height: 60, child: Text('${t['kodeTemuan']}')),
    );

void main() {
  test('8 Des 2026: slot foto temuan dibaca dari peta foto + daftar fotoServer; kosong = TEMUAN', () {
    expect(slotFotoTemuan({'fotoServer': ['TIANG', 'TEMUAN']}), ['TEMUAN', 'TIANG']);
    expect(slotFotoTemuan({'foto': {'TEMUAN': '/hp/a.jpg'}}), ['TEMUAN']);
    expect(slotFotoTemuan({}), ['TEMUAN']);
    expect(namaBerkasFoto('TJR.0001', 'TEMUAN'), 'TJR.0001_TEMUAN.jpg');
  });

  testWidgets('8 Des 2026: halaman rincian temuan - ketuk kartu memanggil popup (onKetuk)', (tester) async {
    Map<String, dynamic>? diketuk;
    await tester.pumpWidget(MaterialApp(
      home: DaftarTemuanScreen(
        data: _data(),
        judul: 'Bikang',
        onKetuk: (c, t) async => diketuk = t,
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('kartu')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('kartu')));
    await tester.pumpAndSettle();
    expect(diketuk?['kodeTemuan'], 'TJR.0001');
  });

  testWidgets('8 Des 2026: popup foto temuan menampilkan pratinjau tiap slot + tombol Lihat dan Unduh', (tester) async {
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (c) => Scaffold(
          body: Center(
            child: FilledButton(
              onPressed: () => bukaFotoTemuan(c, muat: _muat, temuan: _data().temuan.first),
              child: const Text('buka'),
            ),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('buka'));
    await tester.pump();
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 80)));
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('TJR.0001'), findsOneWidget);
    expect(find.text('Isolator Tarik Flash'), findsOneWidget);
    expect(find.text('Foto temuan'), findsOneWidget);
    expect(find.text('Foto tiang'), findsOneWidget);
    expect(find.text('Unduh'), findsNWidgets(2), reason: 'satu tombol unduh per slot foto');
    expect(find.text('Lihat'), findsNWidgets(2));
    expect(find.text('Tutup'), findsWidgets);

    // tanpa izin ubah: tombol Ubah temuan tidak ada
    expect(find.text('Ubah temuan'), findsNothing);
  });

  testWidgets('8 Des 2026: popup menampilkan tombol Ubah temuan bila layar induk mengizinkan', (tester) async {
    var diubah = false;
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (c) => Scaffold(
          body: Center(
            child: FilledButton(
              onPressed: () => bukaFotoTemuan(c, muat: _muat, temuan: _data().temuan.first, onUbah: () async => diubah = true),
              child: const Text('buka'),
            ),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('buka'));
    await tester.pump();
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 80)));
    await tester.pump(const Duration(milliseconds: 100));
    // Tekan tombol lewat widget-nya (bukan hit-test) supaya tidak terganggu guliran dialog.
    final tombol = tester.widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'Ubah temuan'));
    tombol.onPressed!();
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
    await tester.pump(const Duration(milliseconds: 100));
    expect(diubah, isTrue);
    expect(find.text('Ubah temuan'), findsNothing, reason: 'popup ditutup sebelum mengubah');
  });
}
