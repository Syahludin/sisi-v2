import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:sisi_row/core/peta_offline.dart';
import 'package:sisi_row/core/peta_tile.dart';

/// Tile uji 256 px: kuadran kiri atas merah, kanan atas hijau, kiri bawah biru, kanan bawah putih.
Uint8List _tileKuadran() {
  final g = img.Image(width: 256, height: 256);
  for (var y = 0; y < 256; y++) {
    for (var x = 0; x < 256; x++) {
      final kanan = x >= 128, bawah = y >= 128;
      if (!kanan && !bawah) {
        g.setPixelRgb(x, y, 255, 0, 0);
      } else if (kanan && !bawah) {
        g.setPixelRgb(x, y, 0, 255, 0);
      } else if (!kanan && bawah) {
        g.setPixelRgb(x, y, 0, 0, 255);
      } else {
        g.setPixelRgb(x, y, 255, 255, 255);
      }
    }
  }
  return Uint8List.fromList(img.encodePng(g));
}

void main() {
  setUp(() {
    ModeOffline.reset();
    ModeOffline.jam = DateTime.now;
    PetaOffline.pasangUji('osm', null);
    PetaOffline.pasangUji('satelit', null);
  });

  test('PaketPetaLokal: zoom <= maks dibaca dengan baris TMS (y dibalik)', () async {
    final diminta = <String>[];
    final paket = PaketPetaLokal(zoomMaks: 16, baca: (z, x, yTms) async {
      diminta.add('$z/$x/$yTms');
      return Uint8List.fromList([1, 2, 3]);
    });
    expect(await paket.tile(14, 13000, 8300), [1, 2, 3]);
    expect(diminta, ['14/13000/${(1 << 14) - 1 - 8300}']);
  });

  test('PaketPetaLokal: zoom di atas maks = potongan tile induk yang diperbesar (overzoom)', () async {
    final induk = _tileKuadran();
    final diminta = <String>[];
    final paket = PaketPetaLokal(zoomMaks: 14, baca: (z, x, yTms) async {
      diminta.add('$z/$x/$yTms');
      return induk;
    });
    // z15 anak kanan-bawah dari induk (100, 200) = (201, 401) -> kuadran putih
    final b = await paket.tile(15, 201, 401);
    expect(diminta, ['14/100/${(1 << 14) - 1 - 200}']);
    final g = img.decodeImage(b!)!;
    expect([g.width, g.height], [256, 256]);
    final p = g.getPixel(128, 128);
    expect([p.r, p.g, p.b], [255, 255, 255]);
    // anak kanan-atas (201, 400) -> hijau
    final h = img.decodeImage((await paket.tile(15, 201, 400))!)!.getPixel(60, 60);
    expect([h.r, h.g, h.b], [0, 255, 0]);
  });

  test('PaketPetaLokal: di bawah zoomMin / induk tidak ada = null', () async {
    final paket = PaketPetaLokal(zoomMaks: 14, zoomMin: 10, baca: (z, x, yTms) async => null);
    expect(await paket.tile(9, 1, 1), isNull);
    expect(await paket.tile(16, 1, 1), isNull);
  });

  test('ambilBytesTile: online berhasil dipakai, lokal tidak disentuh', () async {
    var lokal = 0;
    final b = await ambilBytesTile(online: () async => Uint8List.fromList([9]), lokal: () async {
      lokal++;
      return Uint8List.fromList([1]);
    });
    expect(b, [9]);
    expect(lokal, 0);
    expect(ModeOffline.aktif, isFalse);
  });

  test('ambilBytesTile: online gagal -> tile lokal + mode offline 60 dtk (online tidak dicoba lagi), lalu pulih', () async {
    var t = DateTime(2026, 12, 10, 9);
    ModeOffline.jam = () => t;
    var online = 0;
    Future<Uint8List?> putus() async {
      online++;
      throw Exception('tanpa sinyal');
    }

    expect(await ambilBytesTile(online: putus, lokal: () async => Uint8List.fromList([7])), [7]);
    expect(ModeOffline.aktif, isTrue);
    expect(ModeOffline.aktifNotifier.value, isTrue);
    expect(await ambilBytesTile(online: putus, lokal: () async => Uint8List.fromList([7])), [7]);
    expect(online, 1, reason: 'selama mode offline tile langsung dari HP');
    t = t.add(const Duration(seconds: 61));
    expect(await ambilBytesTile(online: () async => Uint8List.fromList([5]), lokal: () async => null), [5]);
    expect(ModeOffline.aktif, isFalse);
  });

  test('ambilBytesTile: jawaban online kosong (mis. 404) -> lokal, tetapi BUKAN mode offline', () async {
    expect(await ambilBytesTile(online: () async => null, lokal: () async => Uint8List.fromList([3])), [3]);
    expect(ModeOffline.aktif, isFalse);
  });

  test('GambarTileGabungan: tile tidak ada di mana pun = PNG transparan sah (bukan galat)', () {
    expect(img.decodePng(GambarTileGabungan.kosong)!.width, 1);
  });

  test('PetaTile: penyedia gabungan hanya dipakai bila paket lapisannya terpasang', () {
    expect(PetaTile.penyediaApp, isNot(isA<PenyediaTileGabungan>()));
    expect(PetaTile.penyediaSatelit, isNull);
    PetaOffline.pasangUji('osm', PaketPetaLokal(zoomMaks: 16, baca: (z, x, y) async => null));
    PetaOffline.pasangUji('satelit', PaketPetaLokal(zoomMaks: 14, baca: (z, x, y) async => null));
    expect((PetaTile.penyediaApp as PenyediaTileGabungan).lapisan, 'osm');
    expect(PetaTile.penyediaSatelit!.headers['User-Agent'], contains('SiSi-ULP-Toboali'));
    expect((PetaTile.penyediaSatelit as PenyediaTileGabungan).lapisan, 'satelit');
  });
}
