import 'package:flutter_test/flutter_test.dart';
import 'package:sisi_row/features/wo/wo_foto_server.dart';

void main() {
  test('gambarSah: JPEG/PNG/WebP diterima; HEIC dan kosong ditolak', () {
    expect(FotoServerWo.gambarSah([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0]), isTrue);
    expect(FotoServerWo.gambarSah([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]), isTrue);
    expect(FotoServerWo.gambarSah('RIFF\x00\x00\x00\x00WEBP'.codeUnits), isTrue);
    expect(FotoServerWo.gambarSah([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]), isFalse, reason: 'HEIC');
    expect(FotoServerWo.gambarSah([]), isFalse);
  });
}
