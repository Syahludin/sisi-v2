"""Uji engine (jalankan di Cloud Shell sebelum deploy):
    python3 -m venv /tmp/v && /tmp/v/bin/pip install -q -r requirements.txt && /tmp/v/bin/python -m unittest -v test_engine
Tidak butuh jaringan / Google. Contoh PDF ditulis ke ~/contoh-ba-pengoperasian.pdf (unduh: cloudshell download ~/contoh-ba-pengoperasian.pdf).
"""
import base64
import io
import json
import os
import time
import unittest

os.environ["PDF_SECRET"] = "r" * 40
os.environ["ENGINE_DAILY_REQUEST_BUDGET"] = "1000"

from PIL import Image  # noqa: E402

import app as engine  # noqa: E402

DATA = {
    "nomorBA": "BA-GRD-TBL-202610-001", "nomorBAFull": "No. 001 / BA - TRF / ULP - TBL / 10 / 2026",
    "nomorTrafo": "TB0422", "tanggalBA": "2026-10-09", "tanggalPekerjaan": "2026-10-08",
    "jenisPekerjaan": "Pengoperasian Trafo", "penyulang": "TB-01", "section": "Kampung Baru - TB0005",
    "koordinat": "-3.012345, 106.456789", "alamat": "Jl. Raya Toboali Desa Kampung Baru Kecamatan Toboali Kabupaten Bangka Selatan",
    "kapasitas": "100", "merk": "Trafindo", "nomorSeri": "SN-123", "tahun": "2025", "konstruksi": "Portal",
    "jurusan": "4", "kepemilikan": "PLN", "ownerId": "07020304", "externalRef": "SECTION - LBS - LBS Kampung Baru",
    "perluasan": "0,5", "vendor": "CV Maju", "phbMerk": "Schneider", "phbSeri": "P-1", "phbTahun": "2025",
    "petugas1": "Andi", "jabatan1": "Supervisor Teknik", "petugas2": "Budi", "jabatan2": "Teknisi",
    "mengetahui": "Citra", "jabatanMengetahui": "Manager ULP Toboali",
}


def jpeg_b64(w=1600, h=1200, warna=(30, 90, 160)):
    out = io.BytesIO()
    Image.new("RGB", (w, h), warna).save(out, format="JPEG", quality=80)
    return base64.b64encode(out.getvalue()).decode()


class EngineTest(unittest.TestCase):
    def setUp(self):
        self.c = engine.flask_app.test_client()

    def kirim(self, path, body, rahasia=None, waktu=None, ubah_tanda=False):
        raw = json.dumps(body).encode("utf-8")
        w = str(int(waktu if waktu is not None else time.time()))
        t = engine.tanda(rahasia or os.environ["PDF_SECRET"], w, raw)
        if ubah_tanda:
            t = ("0" if t[0] != "0" else "1") + t[1:]
        return self.c.post(path, data=raw, content_type="application/json",
                           headers={"X-SiSi-Waktu": w, "X-SiSi-Tanda": t})

    def test_health_tanpa_tanda(self):
        self.assertEqual(self.c.get("/").data, b"ok")

    def test_cek(self):
        r = self.kirim("/v2/cek", {})
        self.assertEqual(r.status_code, 200)
        self.assertIn("pengoperasian-trafo", r.get_json()["jenis"])
        self.assertIn("penggantian-trafo", r.get_json()["jenis"])
        self.assertIn("pemeriksaan-trafo", r.get_json()["jenis"])
        self.assertIn("switching", r.get_json()["jenis"])

    def test_tanda_salah_kedaluwarsa_tanpa_tanda(self):
        self.assertEqual(self.kirim("/v2/cek", {}, ubah_tanda=True).get_json()["kode"], "TANDA_SALAH")
        self.assertEqual(self.kirim("/v2/cek", {}, rahasia="x" * 40).status_code, 401)
        self.assertEqual(self.kirim("/v2/cek", {}, waktu=time.time() - 600).get_json()["kode"], "WAKTU_KEDALUWARSA")
        self.assertEqual(self.c.post("/v2/cek", json={}).status_code, 401)

    def test_render_pengoperasian(self):
        foto = {"NAMEPLATE": jpeg_b64(), "FULL_GARDU": jpeg_b64(900, 1600), "NAMEPLATE_PHB": jpeg_b64(800, 600)}
        r = self.kirim("/v2/ba/pengoperasian-trafo", {"versi": 1, "idBa": DATA["nomorBA"], "data": DATA, "foto": foto})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertEqual(r.mimetype, "application/pdf")
        self.assertTrue(r.data.startswith(b"%PDF"))
        self.assertEqual(r.data.count(b"/Type /Page\n") + r.data.count(b"/Type /Page "), 2)
        with open(os.path.expanduser("~/contoh-ba-pengoperasian.pdf"), "wb") as f:
            f.write(r.data)

    def test_tolak_isi_salah(self):
        p = "/v2/ba/pengoperasian-trafo"
        self.assertEqual(self.kirim(p, {"versi": 2, "data": {}}).get_json()["kode"], "FORMAT_SALAH")
        self.assertEqual(self.kirim(p, {"versi": 1, "data": {}, "foto": {"SLD": jpeg_b64()}}).get_json()["kode"], "FORMAT_SALAH")
        self.assertEqual(self.kirim(p, {"versi": 1, "data": {"a": "x" * 3000}}).get_json()["kode"], "FORMAT_SALAH")
        self.assertEqual(self.kirim(p, {"versi": 1, "data": {"a": {"b": 1}}}).get_json()["kode"], "FORMAT_SALAH")
        self.assertEqual(self.kirim("/v2/ba/kerusakan-trafo", {"versi": 1, "data": {}}).get_json()["kode"], "JENIS_TIDAK_ADA")

    def test_render_lokasi_bongkar(self):
        """21 Nov 2026: Penggantian semua komponen berubah, Relokasi, Pembongkaran Sementara / Permanen."""
        halaman = lambda b: b.count(b"/Type /Page" + bytes([10])) + b.count(b"/Type /Page ")
        kub = {"kubikelIncomingMerk": "ABB", "kubikelIncomingSeri": "KI-1", "kubikelIncomingTahun": "2020",
               "kubikelOutgoingMerk": "Schneider", "kubikelOutgoingSeri": "KO-1", "kubikelOutgoingTahun": "2021"}
        ganti = {**DATA, **{k + "Sesudah": v for k, v in kub.items()}, "jenisPekerjaan": "Penggantian Trafo",
                 "konstruksiSesudah": "Beton", "kapasitasSesudah": "400", "merkSesudah": "UNINDO", "nomorSeriSesudah": "U-1",
                 "tahunSesudah": "2026", "asalTrafo": "TB0100", "penyulangSesudah": "TB-02", "sectionSesudah": "Serdang",
                 "ownerIdSesudah": "", "externalRefSesudah": "", "jurusanSesudah": "6", "catatan": "Semua komponen diganti."}
        r = self.kirim("/v2/ba/penggantian-trafo", {"versi": 1, "idBa": DATA["nomorBA"], "data": ganti,
                                                    "foto": {"NAMEPLATE": jpeg_b64(), "NAMEPLATE_SESUDAH": jpeg_b64()}})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertEqual(halaman(r.data), 3, "isi lanjut ke halaman 2 + lampiran")
        relok = {**DATA, "jenisPekerjaan": "Relokasi Trafo", "alamatSesudah": "Jl. Baru", "koordinatSesudah": "-3.02, 106.47",
                 "penyulangSesudah": "TB-02", "sectionSesudah": "Serdang", "ownerIdSesudah": "07020399", "externalRefSesudah": "X"}
        r = self.kirim("/v2/ba/relokasi-trafo", {"versi": 1, "idBa": DATA["nomorBA"], "data": relok,
                                                 "foto": {"NAMEPLATE": jpeg_b64(), "FULL_GARDU_SESUDAH": jpeg_b64()}})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertIn(halaman(r.data), (2, 3))
        for jalur in ("pembongkaran-sementara-trafo", "pembongkaran-trafo"):
            bongkar = {**DATA, "alasanBongkar": "Pelebaran jalan", "lokasiPenyimpanan": "Gudang ULP", "statusGarduSesudah": "TIDAK AKTIF"}
            r = self.kirim("/v2/ba/" + jalur, {"versi": 1, "idBa": DATA["nomorBA"], "data": bongkar,
                                               "foto": {"NAMEPLATE": jpeg_b64(), "FULL_GARDU": jpeg_b64()}})
            self.assertEqual(r.status_code, 200, r.data[:300])
            self.assertEqual(halaman(r.data), 2, "isi 1 halaman + lampiran")
        # slot jenis lain ditolak
        self.assertEqual(self.kirim("/v2/ba/relokasi-trafo", {"versi": 1, "data": relok, "foto": {"LAMPIRAN_1": jpeg_b64()}}).get_json()["kode"], "FORMAT_SALAH")

    def test_render_penggantian(self):
        data = {
            **DATA,
            "jenisPekerjaan": "Penggantian Trafo",
            "kapasitasSesudah": "50",
            "merkSesudah": "SINARINDO",
            "nomorSeriSesudah": "163308344",
            "tahunSesudah": "2016",
            "asalTrafo": "Gudang UP3 (Rekondisi)",
            "phbMerkSesudah": "MZM",
            "phbSeriSesudah": "195",
            "phbTahunSesudah": "2016",
            "jurusanSesudah": "2",
        }
        foto = {"NAMEPLATE": jpeg_b64(), "NAMEPLATE_SESUDAH": jpeg_b64(900, 1600)}
        r = self.kirim("/v2/ba/penggantian-trafo", {"versi": 1, "idBa": data["nomorBA"], "data": data, "foto": foto})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertEqual(r.mimetype, "application/pdf")
        self.assertTrue(r.data.startswith(b"%PDF"))
        self.assertEqual(r.data.count(b"/Type /Page\n") + r.data.count(b"/Type /Page "), 2)   # 23 Nov 2026: format Pengoperasian, isi 1 halaman + 1 lampiran

    def test_render_pemeriksaan(self):
        data = {**DATA, "jenisPekerjaan": "Pemeriksaan Trafo",
                "kesimpulan": "Tahanan isolasi baik, trafo layak operasi. " * 6, "catatan": "Megger 5 kV"}
        halaman = lambda b: b.count(b"/Type /Page" + bytes([10])) + b.count(b"/Type /Page ")
        r = self.kirim("/v2/ba/pemeriksaan-trafo", {"versi": 1, "idBa": data["nomorBA"], "data": data,
                                                    "foto": {"NAMEPLATE": jpeg_b64(), "LAMPIRAN_1": jpeg_b64(), "LAMPIRAN_4": jpeg_b64(900, 1600), "LAMPIRAN_6": jpeg_b64()}})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertTrue(r.data.startswith(b"%PDF"))
        self.assertEqual(halaman(r.data), 2)
        # tanpa lampiran = 1 halaman (sama v1)
        r = self.kirim("/v2/ba/pemeriksaan-trafo", {"versi": 1, "idBa": data["nomorBA"], "data": data, "foto": {}})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertEqual(halaman(r.data), 1)

    def test_render_kubikel(self):
        """BA kubikel (konstruksi Beton): Pengoperasian, Penggantian Portal -> Beton, Pemeriksaan Kubikel."""
        halaman = lambda b: b.count(b"/Type /Page" + bytes([10])) + b.count(b"/Type /Page ")
        kub = {"kubikelIncomingMerk": "ABB", "kubikelIncomingSeri": "KI-1", "kubikelIncomingTahun": "2020",
               "kubikelOutgoingMerk": "Schneider", "kubikelOutgoingSeri": "KO-1", "kubikelOutgoingTahun": "2021"}
        ses = {k + "Sesudah": v.replace("1", "2") for k, v in kub.items()}
        foto_kub = {k: jpeg_b64() for k in ("NAMEPLATE_KUBIKEL_INCOMING", "NAMEPLATE_KUBIKEL_OUTGOING",
                                            "FOTO_KUBIKEL_INCOMING", "FOTO_KUBIKEL_OUTGOING")}
        # Pengoperasian Beton: 6 foto (nameplate trafo, konstruksi, 4 kubikel), tanpa PHB-TR
        op = {**DATA, "konstruksi": "Beton", "phbMerk": "", "phbSeri": "", "phbTahun": "", **kub}
        r = self.kirim("/v2/ba/pengoperasian-trafo", {"versi": 1, "idBa": op["nomorBA"], "data": op,
                                                      "foto": {"NAMEPLATE": jpeg_b64(), "FULL_GARDU": jpeg_b64(), **foto_kub}})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertEqual(halaman(r.data), 2)
        # Penggantian Portal -> Beton: kubikel baru wajib sesudah, PHB-TR sebelum tetap tampil
        gt = {**DATA, "jenisPekerjaan": "Penggantian Trafo", "konstruksiSesudah": "Beton", "kubikelDiganti": "YA", **ses,
              "kapasitasSesudah": "50", "merkSesudah": "SINARINDO", "nomorSeriSesudah": "163308344", "tahunSesudah": "2016",
              "asalTrafo": "Gudang UP3", "jurusanSesudah": "2"}
        foto = {"NAMEPLATE": jpeg_b64(), "NAMEPLATE_SESUDAH": jpeg_b64(), **{k + "_SESUDAH": v for k, v in foto_kub.items()}}
        r = self.kirim("/v2/ba/penggantian-trafo", {"versi": 1, "idBa": gt["nomorBA"], "data": gt, "foto": foto})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertEqual(halaman(r.data), 3)   # 21 Nov 2026: tabel sebelum | sesudah 2 halaman + lampiran
        # Penggantian Beton -> Portal: kubikel sebelum tampil, PHB-TR baru sesudah
        bp = {**DATA, "jenisPekerjaan": "Penggantian Trafo", "konstruksi": "Beton", "konstruksiSesudah": "Portal", **kub,
              "phbMerkSesudah": "MZM", "phbSeriSesudah": "195", "phbTahunSesudah": "2026", "kapasitasSesudah": "50"}
        r = self.kirim("/v2/ba/penggantian-trafo", {"versi": 1, "idBa": bp["nomorBA"], "data": bp,
                                                    "foto": {"NAMEPLATE": jpeg_b64(), "NAMEPLATE_SESUDAH": jpeg_b64(), "NAMEPLATE_PHB_SESUDAH": jpeg_b64()}})
        self.assertEqual(r.status_code, 200, r.data[:300])
        # Pemeriksaan Kubikel: nameplate incoming + outgoing + lampiran; tanpa foto = 1 halaman
        pk = {**DATA, "jenisPekerjaan": "Pemeriksaan Kubikel", "konstruksi": "Beton", "kesimpulan": "Kubikel baik.", "catatan": "Cek visual", **kub}
        r = self.kirim("/v2/ba/pemeriksaan-kubikel", {"versi": 1, "idBa": pk["nomorBA"], "data": pk,
                                                      "foto": {"NAMEPLATE_KUBIKEL_INCOMING": jpeg_b64(), "NAMEPLATE_KUBIKEL_OUTGOING": jpeg_b64(), "LAMPIRAN_2": jpeg_b64()}})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertTrue(r.data.startswith(b"%PDF"))
        self.assertEqual(halaman(r.data), 2)
        r = self.kirim("/v2/ba/pemeriksaan-kubikel", {"versi": 1, "idBa": pk["nomorBA"], "data": pk, "foto": {}})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertEqual(halaman(r.data), 1)
        # slot kubikel ditolak di jenis lain
        r = self.kirim("/v2/ba/pemeriksaan-trafo", {"versi": 1, "idBa": "x", "data": DATA, "foto": {"NAMEPLATE_KUBIKEL_INCOMING": jpeg_b64()}})
        self.assertEqual(r.status_code, 400)
        r = self.kirim("/v2/cek", {})
        self.assertIn("pemeriksaan-kubikel", r.get_json()["jenis"])

    def test_render_switching(self):
        halaman = lambda b: b.count(b"/Type /Page" + bytes([10])) + b.count(b"/Type /Page ")
        sw = {**DATA, "jenisPekerjaan": "Pengoperasian Switching", "jenisSwitching": "LBS Motorized", "namaSwitching": "LBS SPBU Bukit",
              "tipe": "RL27", "keteranganTambahan": "Uji fungsi baik"}
        foto = {"KONSTRUKSI": jpeg_b64(), "SLD_SEBELUM": jpeg_b64(), "SLD_SESUDAH": jpeg_b64(900, 1600)}
        r = self.kirim("/v2/ba/switching", {"versi": 1, "idBa": sw["nomorBA"], "data": sw, "foto": foto})
        self.assertEqual(r.status_code, 200, r.data[:300])
        self.assertEqual(halaman(r.data), 2)
        ganti = {**sw, "jenisPekerjaan": "Penggantian Switching", "jenisSwitchingSesudah": "Recloser", "namaSwitchingSesudah": "REC Bukit",
                 "asalSwitching": "Gudang UP3"}
        r = self.kirim("/v2/ba/switching", {"versi": 1, "idBa": sw["nomorBA"], "data": ganti, "foto": {**foto, "KONSTRUKSI_SESUDAH": jpeg_b64()}})
        self.assertEqual(r.status_code, 200, r.data[:300])

    def test_foto_rusak_jadi_placeholder(self):
        r = self.kirim("/v2/ba/pengoperasian-trafo",
                       {"versi": 1, "data": DATA, "foto": {"NAMEPLATE": base64.b64encode(b"bukan gambar").decode()}})
        self.assertEqual(r.status_code, 200)


if __name__ == "__main__":
    unittest.main()
