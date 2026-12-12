import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/core/peta_tile.dart';
import 'package:sisi_row/core/versi.dart';

void main() {
  test('agen: identitas nyata sesuai kebijakan tile OSM', () {
    expect(PetaTile.agen('1.0.84'), 'SiSi-ULP-Toboali/1.0.84 (contact: admin@ulptoboali.com)');
  });

  test('alamat: kosong / bukan https / tanpa {z}{x}{y} = OSM', () {
    expect(PetaTile.alamat(null), PetaTile.urlOsm);
    expect(PetaTile.alamat(''), PetaTile.urlOsm);
    expect(PetaTile.alamat('http://x/{z}/{x}/{y}.png'), PetaTile.urlOsm);
    expect(PetaTile.alamat('https://x/tile.png'), PetaTile.urlOsm);
    expect(PetaTile.alamat('https://x/{z}/{x}.png'), PetaTile.urlOsm);
  });

  test('alamat: https lengkap dipakai', () {
    expect(PetaTile.alamat('https://t.contoh.id/{z}/{x}/{y}.png'), 'https://t.contoh.id/{z}/{x}/{y}.png');
  });

  test('penyedia: User-Agent dipakai, tanpa header no-cache', () {
    final p = PetaTile.penyedia('1.0.84');
    expect(p.headers['User-Agent'], PetaTile.agen('1.0.84'));
    final kunci = p.headers.keys.map((k) => k.toLowerCase()).toList();
    expect(kunci, isNot(contains('cache-control')));
    expect(kunci, isNot(contains('pragma')));
  });

  test('penyedia: permintaan tile yang batal TIDAK dihentikan (peta tidak kosong saat zoom)', () {
    // 10 Des 2026: laporan Ketua "peta WO hilang saat di-zoom 4-5 kali". Bawaan flutter_map membatalkan permintaan
    // tile lama saat zoom cepat; tile yang batal tidak diminta ulang sampai peta bergerak lagi.
    expect(PetaTile.penyedia('1.0.84').abortObsoleteRequests, isFalse);
    // tanpa paket Peta Offline penyedia app = penyedia jaringan yang sama (perilaku lama)
    expect((PetaTile.penyediaApp as NetworkTileProvider).abortObsoleteRequests, isFalse);
  });

  test('InfoVersi.petaOfflineUrl: default kosong, https .json dibawa, selain itu dibuang', () {
    expect(const InfoVersi(server: '1.0.0', minimum: '1.0.0').petaOfflineUrl, '');
    expect(InfoVersi.dariJson({'server': '1.0.0', 'petaOfflineUrl': 'https://a.id/peta/manifest.json'})!.petaOfflineUrl, 'https://a.id/peta/manifest.json');
    expect(InfoVersi.dariJson({'server': '1.0.0', 'petaOfflineUrl': 'http://a.id/peta/manifest.json'})!.petaOfflineUrl, '');
    expect(InfoVersi.dariJson({'server': '1.0.0', 'petaOfflineUrl': 'https://a.id/peta/osm.mbtiles'})!.petaOfflineUrl, '');
  });

  test('InfoVersi.petaTileUrl: default kosong, https dibawa, http dibuang', () {
    expect(const InfoVersi(server: '1.0.0', minimum: '1.0.0').petaTileUrl, '');
    expect(InfoVersi.dariJson({'server': '1.0.0', 'petaTileUrl': 'https://t.id/{z}/{x}/{y}.png'})!.petaTileUrl, 'https://t.id/{z}/{x}/{y}.png');
    expect(InfoVersi.dariJson({'server': '1.0.0', 'petaTileUrl': 'http://t.id/{z}/{x}/{y}.png'})!.petaTileUrl, '');
    expect(InfoVersi.dariJson({'server': '1.0.0'})!.petaTileUrl, '');
  });

  test('PetaTile.diingat: alamat tersimpan lewat alamat()', () {
    PetaTile.diingat = 'https://t.contoh.id/{z}/{x}/{y}.png';
    expect(PetaTile.alamat(PetaTile.diingat), 'https://t.contoh.id/{z}/{x}/{y}.png');
    PetaTile.diingat = '';
    expect(PetaTile.alamat(PetaTile.diingat), PetaTile.urlOsm);
  });
}
