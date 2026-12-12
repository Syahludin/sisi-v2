import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/c4a/c4a_bagian.dart';

void main() {
  final checklist = <dynamic>[
    {'itemId': 'I-R', 'kelompok': 'ISOLATOR', 'label': 'Isolator', 'fasa': 'R', 'fasaNama': 'Jalan'},
    {'itemId': 'I-S', 'kelompok': 'ISOLATOR', 'label': 'Isolator', 'fasa': 'S', 'fasaNama': 'Tengah'},
    {'itemId': 'I-T', 'kelompok': 'ISOLATOR', 'label': 'Isolator', 'fasa': 'T', 'fasaNama': 'Hutan'},
    {'itemId': 'A-R', 'kelompok': 'ANDONGAN', 'label': 'Andongan', 'fasa': 'R', 'fasaNama': 'Jalan'},
    {'itemId': 'AKAR', 'kelompok': 'AKAR MERAMBAT', 'label': 'Akar Merambat', 'fasa': '', 'fasaNama': ''},
    {'kelompok': 'ISOLATOR', 'label': 'tanpa id'}, // dibuang: itemId kosong
    'bukan map',
  ];

  test('checklist dikelompokkan per kelompok, item tanpa id / bukan map dibuang', () {
    final k = kelompokBagianC4A(checklist);
    expect(k.keys.toList(), ['ISOLATOR', 'ANDONGAN', 'AKAR MERAMBAT']);
    expect(k['ISOLATOR']!.length, 3);
    expect(k['AKAR MERAMBAT']!.single.itemId, 'AKAR');
  });

  test('chip menampilkan fasa + namanya, item tanpa fasa memakai label', () {
    final k = kelompokBagianC4A(checklist);
    expect(k['ISOLATOR']!.map((b) => b.chip).toList(), ['R · Jalan', 'S · Tengah', 'T · Hutan']);
    expect(k['AKAR MERAMBAT']!.single.chip, 'Akar Merambat');
  });

  test('peralatan tiang: bagian ber-perlu_peralatan yang tidak ada disembunyikan', () {
    final k = kelompokBagianC4A([
      {'itemId': 'ISO', 'kelompok': 'ISOLATOR', 'label': 'Isolator'},
      {'itemId': 'ARR', 'kelompok': 'PERLENGKAPAN', 'label': 'Arrester', 'perluPeralatan': 'Arrester'},
      {'itemId': 'LBS', 'kelompok': 'PERLENGKAPAN', 'label': 'LBS', 'perluPeralatan': 'Switching'},
    ], peralatanTiang: {'Arrester'});
    expect(k['PERLENGKAPAN']!.map((b) => b.itemId).toList(), ['ARR']);
    expect(k['ISOLATOR']!.single.itemId, 'ISO'); // tanpa perlu_peralatan selalu tampil
  });

  test('peralatan tiang kosong = belum diketahui: semua bagian tetap tampil', () {
    final k = kelompokBagianC4A([
      {'itemId': 'ARR', 'kelompok': 'PERLENGKAPAN', 'label': 'Arrester', 'perluPeralatan': 'Arrester'},
    ]);
    expect(k['PERLENGKAPAN']!.single.itemId, 'ARR');
    expect(kelompokBagianC4A(const [], peralatanTiang: const {}), isEmpty);
  });

  test('bagian tanpa kelompok masuk "Lainnya"', () {
    final k = kelompokBagianC4A([
      {'itemId': 'X1', 'label': 'Bebas'},
    ]);
    expect(k.keys.toList(), ['Lainnya']);
  });
}
