"""Renderer PDF Berita Acara Gardu SiSi v2.

Layout = port langsung dari engine v1 `ba-pdf-engine` (main.py + ba_layout_fix.py) supaya format cetak SAMA:
kop PLN, kalimat pembuka terbilang, blok petugas, DATA TRAFO / DATA PHB-TR tanpa border (nilai tidak pernah
dipotong), tanda tangan Mengetahui / Pemeriksa, halaman 2 lampiran foto 2x2.

Bedanya dengan v1: renderer ini TIDAK membaca spreadsheet dan TIDAK menyentuh Drive. Semua data + foto dikirim
Apps Script di body request, hasilnya bytes PDF.
"""
import contextvars
import datetime
import io
import os
import re

from PIL import Image
from reportlab.lib.colors import HexColor, black
from reportlab.lib.pagesizes import A4, portrait
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
LOGO_PLN_PATH = os.path.join(BASE_DIR, "assets", "logo_pln.png")

FONT_REG = "Times-Roman"
FONT_BOLD = "Times-Bold"
BLUE = HexColor("#1E3A8A")

PAGE_W, PAGE_H = portrait(A4)
# Margin kiri lebih lebar dari kanan supaya teks tidak kena lubang arsip (sama v1).
MARGIN_LEFT = 25 * mm
MARGIN_RIGHT = 16 * mm
MARGIN_Y = 14 * mm

BULAN_ID = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]

# Slot foto Pengoperasian Trafo (nama slot = BA_SLOT_FOTO_ di Apps Script) -> sel lampiran (urutan grid 2x2 v1).
SLOT_PENGOPERASIAN = ["NAMEPLATE", "FULL_GARDU", "NAMEPLATE_PHB", "BOX_PHB"]
SLOT_PENGGANTIAN = ["NAMEPLATE", "NAMEPLATE_SESUDAH", "FULL_GARDU", "FULL_GARDU_SESUDAH", "NAMEPLATE_PHB_SESUDAH", "BOX_PHB_SESUDAH"]
SLOT_PEMERIKSAAN = ["LAMPIRAN_%d" % i for i in range(1, 7)]   # v1: foto megger 1..6, semua opsional
SLOT_SWITCHING = ["NAMEPLATE", "KONSTRUKSI", "NAMEPLATE_SESUDAH", "KONSTRUKSI_SESUDAH", "SLD_SEBELUM", "SLD_SESUDAH"]

# BA kubikel (konstruksi Beton): 2 unit, incoming + outgoing. Foto kubikel opsional di mesin (kewajiban dijaga Apps Script).
SLOT_KUBIKEL = ["NAMEPLATE_KUBIKEL_INCOMING", "NAMEPLATE_KUBIKEL_OUTGOING", "FOTO_KUBIKEL_INCOMING", "FOTO_KUBIKEL_OUTGOING"]
SLOT_KUBIKEL_SESUDAH = [k + "_SESUDAH" for k in SLOT_KUBIKEL]
SLOT_PENGOPERASIAN = SLOT_PENGOPERASIAN + SLOT_KUBIKEL
SLOT_PENGGANTIAN = SLOT_PENGGANTIAN + SLOT_KUBIKEL + SLOT_KUBIKEL_SESUDAH
SLOT_PEMERIKSAAN_KUBIKEL = ["NAMEPLATE"] + SLOT_KUBIKEL[:2] + SLOT_PEMERIKSAAN   # 21 Nov 2026: + nameplate trafo
SLOT_RELOKASI = ["NAMEPLATE", "FULL_GARDU", "FULL_GARDU_SESUDAH", "NAMEPLATE_PHB", "BOX_PHB"]   # 21 Nov 2026
SLOT_BONGKAR = ["NAMEPLATE", "FULL_GARDU", "FULL_GARDU_SESUDAH", "NAMEPLATE_PHB"]               # sementara + permanen
SLOT_PEMERIKSAAN_TRAFO = ["NAMEPLATE"] + SLOT_PEMERIKSAAN   # 21 Nov 2026: + nameplate trafo (opsional)
FOTO_MAKS_PX = 1400


# =========================================================
# HELPERS (sama v1)
# =========================================================
def _safe(value):
    return "" if value is None else str(value).strip()


def _kva(value):
    text = _safe(value)
    if not text:
        return ""
    return text if "kva" in text.lower() else text + " kVA"


def _beton(konstruksi):
    return _safe(konstruksi).strip().lower() == "beton"


def _draw_kubikel(pdf, x, y, width, data, sufiks="", ekor=(), max_x=None):
    """DATA KUBIKEL dipisah per unit: sub-judul Kubikel Incoming lalu Kubikel Outgoing (Merk / Nomor Seri / Tahun),
    [ekor] (Jurusan, Koordinat) di bawahnya. Kunci datar dari Apps Script; sufiks 'Sesudah' untuk data sesudah.
    Lebar label disamakan antar blok supaya titik dua sejajar."""
    label = ["Merk", "Nomor Seri", "Tahun"] + [_safe(l) for l, _ in ekor]
    for arah in ("Incoming", "Outgoing"):
        pdf.setFillColor(black)
        pdf.setFont(FONT_BOLD, 9)
        pdf.drawString(x, y - 11, "Kubikel " + arah)
        y = _draw_defs(pdf, x, y - 14, width, [
            ("Merk", data.get("kubikel%sMerk%s" % (arah, sufiks))),
            ("Nomor Seri", data.get("kubikel%sSeri%s" % (arah, sufiks))),
            ("Tahun", data.get("kubikel%sTahun%s" % (arah, sufiks))),
        ], line_h=16, max_x=max_x, label_lain=label) - 6
    if ekor:
        y = _draw_defs(pdf, x, y, width, list(ekor), line_h=16, max_x=max_x, label_lain=label)
    return y


def _kms(value):
    text = _safe(value)
    if not text:
        return ""
    return text if "kms" in text.lower() else text + " kms"


def _hari_id(date_obj):
    return ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][date_obj.weekday()]


def _parse_date(value):
    """ISO (2026-07-14), DD/MM/YYYY, DD-MM-YYYY, atau '14 Juli 2026'. None kalau tidak terbaca."""
    text = _safe(value)
    if not text:
        return None
    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})", text)
    if m:
        try:
            return datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            return None
    m = re.match(r"^(\d{1,2})[/-](\d{1,2})[/-](\d{4})", text)
    if m:
        try:
            return datetime.date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
        except ValueError:
            return None
    m = re.match(r"^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})", text)
    if m:
        bulan_lower = [b.lower() for b in BULAN_ID]
        nama = m.group(2).lower()
        if nama in bulan_lower:
            try:
                return datetime.date(int(m.group(3)), bulan_lower.index(nama) + 1, int(m.group(1)))
            except ValueError:
                return None
    return None


def _tanggal_panjang(value):
    obj = _parse_date(value)
    if not obj:
        return _safe(value)
    return "%d %s %d" % (obj.day, BULAN_ID[obj.month - 1], obj.year)


def _terbilang(n):
    try:
        n = int(n)
    except (TypeError, ValueError):
        return ""
    satuan = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam",
              "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"]
    if n < 0:
        return "Minus " + _terbilang(-n)
    if n < 12:
        return satuan[n]
    if n < 20:
        return _terbilang(n - 10) + " Belas"
    if n < 100:
        return _terbilang(n // 10) + " Puluh" + ((" " + _terbilang(n % 10)) if n % 10 else "")
    if n < 200:
        return "Seratus" + ((" " + _terbilang(n - 100)) if n > 100 else "")
    if n < 1000:
        return _terbilang(n // 100) + " Ratus" + ((" " + _terbilang(n % 100)) if n % 100 else "")
    if n < 2000:
        return "Seribu" + ((" " + _terbilang(n - 1000)) if n > 1000 else "")
    if n < 1000000:
        return _terbilang(n // 1000) + " Ribu" + ((" " + _terbilang(n % 1000)) if n % 1000 else "")
    if n < 1000000000:
        return _terbilang(n // 1000000) + " Juta" + ((" " + _terbilang(n % 1000000)) if n % 1000000 else "")
    return str(n)


def _kalimat_pembuka(value):
    obj = _parse_date(value)
    if not obj:
        return "Pada hari ini, " + _safe(value) + ", Kami yang bertugas dibawah ini :"
    return (
        "Pada hari ini, " + _hari_id(obj) + " Tanggal " + _terbilang(obj.day)
        + " Bulan " + BULAN_ID[obj.month - 1] + " Tahun " + _terbilang(obj.year)
        + " (%02d - %02d - %04d)" % (obj.day, obj.month, obj.year)
        + ", Kami yang bertugas dibawah ini :"
    )


def _wrap(text, font, size, width):
    words = _safe(text).split()
    if not words:
        return [""]
    lines, current = [], ""
    for word in words:
        candidate = (current + " " + word).strip()
        if stringWidth(candidate, font, size) <= width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


# =========================================================
# BLOK DEFINISI (port ba_layout_fix.py v1: tanpa border, nilai tidak dipotong)
# =========================================================
def _metrics(clean_pairs, width, requested_size, line_h, full_width, label_lain=()):
    label_size = min(8.5, requested_size)
    max_label = max((stringWidth(label, FONT_BOLD, label_size) for label in [l for l, _ in clean_pairs] + list(label_lain)),
                    default=0)
    label_w = min(max_label + 4, width * 0.45)
    colon_w = 8
    value_x = label_w + colon_w
    value_w = max(28, full_width - value_x)
    target_h = max(14.0, float(line_h))
    font_sz = min(8.5, requested_size)
    choices = ((font_sz, target_h), (font_sz, target_h - 1.0), (8.0, 13.5), (7.5, 12.5), (7.0, 11.5))
    selected = choices[1]
    for candidate, row_h in choices:
        total_h = 0
        for _label, value in clean_pairs:
            total_h += max(1, len(_wrap(value or "-", FONT_REG, candidate, value_w))) * row_h
        if total_h <= 340:
            selected = (candidate, row_h)
            break
    return label_size, label_w, value_x, value_w, selected[0], selected[1]


def _draw_defs(pdf, x, y, width, pairs, line_h=16, size=8.5, max_x=None, batas_kanan=None, label_lain=()):
    """batas_kanan(y_atas) opsional: tepi kanan nilai per baris. Dipakai kolom DATA TRAFO: baris yang sejajar
    DATA PHB-TR berhenti sebelum kolom kanan, baris di bawahnya boleh sampai margin kertas (alamat 1 baris)."""
    clean_pairs = [(_safe(label), _safe(value)) for label, value in pairs]
    paper_right = max_x if max_x is not None else (PAGE_W - MARGIN_RIGHT)
    label_size, label_w, value_x, value_w, value_size, row_h = _metrics(
        clean_pairs, width, size, line_h, paper_right - x, label_lain)
    pdf.setFillColor(black)
    for label, value in clean_pairs:
        lebar = value_w
        if batas_kanan is not None:
            lebar = max(28, min(value_w, batas_kanan(y) - x - value_x))
        lines = _wrap(value or "-", FONT_REG, value_size, lebar)
        baseline = y - row_h + 3.5
        pdf.setFont(FONT_BOLD, label_size)
        pdf.drawString(x, baseline, label)
        pdf.setFont(FONT_REG, value_size)
        pdf.drawString(x + label_w, baseline, ":")
        for index, line in enumerate(lines):
            pdf.drawString(x + value_x, baseline - index * row_h, line)
        y -= max(1, len(lines)) * row_h
    return y


# =========================================================
# PRIMITIF (sama v1)
# =========================================================
def _draw_logo(pdf, x, y, height):
    if not os.path.exists(LOGO_PLN_PATH):
        return 0
    try:
        with Image.open(LOGO_PLN_PATH) as image:   # ditutup (ResourceWarning di uji Cloud Shell)
            width = height * (image.size[0] / image.size[1])
        pdf.drawImage(LOGO_PLN_PATH, x, y, width=width, height=height, mask="auto")
        return width
    except Exception:
        return 0


# v1.0.50 multi-unit: nama ULP dari data["ulp"] (backend cfg ULP_NAMA), bawaan Toboali. ContextVar = aman antar-permintaan.
_ULP = contextvars.ContextVar("ulp", default="Toboali")


def _pakai_ulp(data):
    nama = _safe((data or {}).get("ulp")) or "Toboali"
    _ULP.set(nama)
    return nama


def _draw_kop(pdf, top_y, judul, sub):
    left = MARGIN_LEFT
    right = PAGE_W - MARGIN_RIGHT
    logo_w = _draw_logo(pdf, left, top_y - 42, 42)
    pdf.setFont(FONT_BOLD, 12)
    pdf.drawString(left + logo_w + 10, top_y - 14, "PT. PLN (Persero)")
    pdf.setFont(FONT_REG, 9)
    pdf.drawString(left + logo_w + 10, top_y - 27, "UIW Bangka Belitung")
    pdf.drawString(left + logo_w + 10, top_y - 38, "UP3 Bangka ULP " + _ULP.get())
    y = top_y - 50
    pdf.setLineWidth(1.4)
    pdf.line(left, y, right, y)
    pdf.setLineWidth(0.5)
    pdf.line(left, y - 2.5, right, y - 2.5)
    y -= 22
    pdf.setFont(FONT_BOLD, 13)
    pdf.drawCentredString(PAGE_W / 2, y, judul)
    jw = stringWidth(judul, FONT_BOLD, 13)
    pdf.setLineWidth(0.8)
    pdf.line(PAGE_W / 2 - jw / 2, y - 2, PAGE_W / 2 + jw / 2, y - 2)
    if sub:
        y -= 14
        pdf.setFont(FONT_REG, 10)
        pdf.drawCentredString(PAGE_W / 2, y, sub)
    return y - 16


def _draw_signatures(pdf, x, y, width, data):
    col = width / 2
    right_x = x + col
    tanggal = _tanggal_panjang(data.get("tanggalBA"))
    num_x = right_x + 32
    name_x = right_x + 48
    right_edge = x + width
    sign_x = name_x + 120
    sign_w = (right_edge - sign_x) if (right_edge - sign_x) > 50 else 50
    garis_titik = "."
    while stringWidth(garis_titik + ".", FONT_REG, 9) < sign_w:
        garis_titik += "."
    head_y = y
    sub_y = y - 14
    row_h = 48
    p1_y = sub_y - 20
    p2_y = p1_y - row_h

    pdf.setFont(FONT_REG, 9)
    pdf.drawString(name_x, head_y, _ULP.get() + ", " + (tanggal or ""))
    pdf.drawString(name_x, sub_y, "Pemeriksa,")

    def pemeriksa(base_y, no, nama, jabatan):
        pdf.setFont(FONT_REG, 9)
        pdf.drawString(num_x, base_y, str(no) + ".")
        nama_txt = _safe(nama) or "-"
        pdf.drawString(name_x, base_y, nama_txt)
        nw = stringWidth(nama_txt, FONT_REG, 9)
        pdf.setLineWidth(0.4)
        pdf.line(name_x, base_y - 2, name_x + nw, base_y - 2)
        pdf.setFont(FONT_REG, 8)
        pdf.drawString(name_x, base_y - 11, _safe(jabatan))
        pdf.setFont(FONT_REG, 9)
        pdf.drawString(sign_x, base_y, garis_titik)

    pemeriksa(p1_y, 1, data.get("petugas1"), data.get("jabatan1") or "Petugas 1")
    pemeriksa(p2_y, 2, data.get("petugas2"), data.get("jabatan2") or "Petugas 2")

    mgr_x = x + 20
    jabatan_m = _safe(data.get("jabatanMengetahui")) or "Manager ULP " + _ULP.get()
    nama_m = _safe(data.get("mengetahui")) or "(...................)"
    # Mengetahui, jabatan, nama: satu sumbu tengah (tengah teks jabatan), nama + garis bawah center (permintaan Master Guswan)
    mgr_cx = mgr_x + stringWidth(jabatan_m, FONT_REG, 9) / 2
    pdf.setFont(FONT_REG, 9)
    pdf.drawCentredString(mgr_cx, sub_y, "Mengetahui")
    pdf.drawCentredString(mgr_cx, p1_y, jabatan_m)
    m_y = p2_y - 11
    pdf.setFont(FONT_BOLD, 9)
    pdf.drawCentredString(mgr_cx, m_y, nama_m)
    mw = stringWidth(nama_m, FONT_BOLD, 9)
    pdf.setLineWidth(0.4)
    pdf.line(mgr_cx - mw / 2, m_y - 2, mgr_cx + mw / 2, m_y - 2)


def _gambar(raw, max_px=FOTO_MAKS_PX):
    """bytes foto -> ImageReader JPEG <= max_px (Pillow). None kalau kosong / rusak (sel diberi placeholder)."""
    if not raw:
        return None
    try:
        image = Image.open(io.BytesIO(raw))
        try:
            from PIL import ImageOps
            image = ImageOps.exif_transpose(image)   # foto HP: hormati orientasi EXIF
        except Exception:
            pass
        image = image.convert("RGB")
        image.thumbnail((max_px, max_px), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        image.save(out, format="JPEG", quality=72, optimize=True)
        out.seek(0)
        return ImageReader(out)
    except Exception:
        return None


def _draw_photo_cell(pdf, x, y, width, height, title, subcaption, image_reader):
    pdf.setFillColor(black)
    pdf.setFont(FONT_BOLD, 10)
    pdf.drawCentredString(x + width / 2, y - 12, title)
    box_top = y - 20
    sub_h = 16 if subcaption else 0
    box_h = height - 20 - sub_h
    pdf.setStrokeColor(black)
    pdf.setLineWidth(0.8)
    pdf.rect(x, box_top - box_h, width, box_h, stroke=1, fill=0)
    inner_x, inner_y = x + 4, box_top - box_h + 4
    inner_w, inner_h = width - 8, box_h - 8
    drawn = False
    if image_reader:
        try:
            iw, ih = image_reader.getSize()
            scale = min(inner_w / iw, inner_h / ih)
            dw, dh = iw * scale, ih * scale
            pdf.drawImage(image_reader, inner_x + (inner_w - dw) / 2, inner_y + (inner_h - dh) / 2,
                          width=dw, height=dh, preserveAspectRatio=True, mask="auto")
            drawn = True
        except Exception:
            drawn = False
    if not drawn:
        pdf.setFont(FONT_REG, 9)
        pdf.setFillColor(HexColor("#999999"))
        pdf.drawCentredString(x + width / 2, box_top - box_h / 2, "(Foto tidak tersedia)")
        pdf.setFillColor(black)
    if subcaption:
        pdf.setFont(FONT_BOLD, 9)
        pdf.setFillColor(black)
        pdf.drawCentredString(x + width / 2, box_top - box_h - 12, subcaption)


def _halaman(pdf, ke, total):
    pdf.setFont(FONT_REG, 7)
    pdf.drawRightString(PAGE_W - MARGIN_RIGHT, MARGIN_Y + 4, "Halaman %d dari %d" % (ke, total))


# =========================================================
# PENGOPERASIAN TRAFO
# =========================================================
def _page1_pengoperasian(pdf, data):
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    nomor = _safe(data.get("nomorBAFull")) or _safe(data.get("nomorBA")) or "-"
    nomor = re.sub(r"^\s*No\.?\s*", "", nomor) or "-"   # hindari "No. No. 001 ..."
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, "BERITA ACARA PENGOPERASIAN TRAFO", "No. " + nomor)

    y -= 4
    pdf.setFont(FONT_REG, 9)
    for line in _wrap(_kalimat_pembuka(data.get("tanggalBA")), FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    y -= 32

    col = width / 2

    def petugas_row(nama, jabatan):
        nonlocal y
        pdf.setFont(FONT_REG, 9)
        pdf.drawString(x + 18, y, "Nama :")
        pdf.drawString(x + col, y, "Jabatan :")
        y -= 16
        pdf.drawString(x + 30, y, _safe(nama) or "-")
        pdf.drawString(x + col + 12, y, _safe(jabatan) or "-")
        y -= 18

    petugas_row(data.get("petugas1"), data.get("jabatan1"))
    petugas_row(data.get("petugas2"), data.get("jabatan2"))
    y -= 2

    pengantar = ("Telah melakukan Pengoperasian Trafo " + (_safe(data.get("nomorTrafo")) or "-")
                 + ", Pada tanggal " + (_tanggal_panjang(data.get("tanggalPekerjaan")) or "-")
                 + " dengan kondisi sebagai berikut :")
    for line in _wrap(pengantar, FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    y -= 26

    gap, tab = 18, 20
    col_w = (width - tab - gap) / 2
    left_x = x + tab
    right_x = left_x + col_w + gap
    head_y = y
    pdf.setFont(FONT_BOLD, 10)
    beton = _beton(data.get("konstruksi"))
    pdf.drawString(left_x, head_y, "DATA TRAFO")
    pdf.drawString(right_x, head_y, "DATA KUBIKEL" if beton else "DATA PHB-TR")
    head_y -= 14

    trafo_pairs = [
        ("Nomor Gardu", data.get("nomorTrafo")),
        ("Kapasitas", _kva(data.get("kapasitas"))),
        ("Merk", data.get("merk")),
        ("Nomor Seri", data.get("nomorSeri")),
        ("Tahun", data.get("tahun")),
        ("Konstruksi", data.get("konstruksi")),
        ("Alamat", data.get("alamat")),
        ("Penyulang", data.get("penyulang")),
        ("Section", data.get("section")),
        ("Koordinat", data.get("koordinat")),
        ("Kepemilikan", data.get("kepemilikan")),
        ("OwnerID", data.get("ownerId")),
        ("External Reference", data.get("externalRef")),
        ("Perluasan SUTM", _kms(data.get("perluasan"))),
        ("Vendor Pelaksana", data.get("vendor")),
    ]
    # DATA PHB-TR digambar dulu: baris kiri yang sejajar PHB-TR berhenti sebelum kolom kanan (tidak menimpa),
    # baris di bawah PHB-TR (Alamat dst.) memakai lebar sampai margin kanan kertas = alamat muat 1 baris.
    if beton:
        y_right = _draw_kubikel(pdf, right_x, head_y, col_w, data, ekor=[("Jurusan", data.get("jurusan"))])
    else:
        y_right = _draw_defs(pdf, right_x, head_y, col_w, [
            ("Merk", data.get("phbMerk")),
            ("Nomor Seri", data.get("phbSeri")),
            ("Tahun", data.get("phbTahun")),
            ("Jurusan", data.get("jurusan")),
        ], line_h=16)
    tepi_kertas = PAGE_W - MARGIN_RIGHT
    y_left = _draw_defs(pdf, left_x, head_y, col_w, trafo_pairs, line_h=16,
                        batas_kanan=lambda y_atas: tepi_kertas if y_atas <= y_right + 0.5 else right_x - 6)
    y = min(y_left, y_right) - 14

    pdf.setFont(FONT_REG, 9)
    for line in _wrap("Demikian berita acara ini kami buat, untuk dapat dipergunakan sebagaimana mestinya.",
                      FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)

    _draw_signatures(pdf, x, y - 26, width, data)
    _halaman(pdf, 1, 2)
    pdf.showPage()


def _page2_pengoperasian(pdf, data, foto):
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, "Lampiran", "")
    gap = 16
    grid_top = y - 6
    grid_bottom = MARGIN_Y + 20
    cell_w = (width - gap) / 2
    cells = [
        ("Trafo", _safe(data.get("nomorSeri")), foto.get("NAMEPLATE")),
        ("Konstruksi Trafo", "", foto.get("FULL_GARDU")),
    ]
    if _beton(data.get("konstruksi")):
        cells += [
            ("Nameplate Kubikel Incoming", _safe(data.get("kubikelIncomingSeri")), foto.get("NAMEPLATE_KUBIKEL_INCOMING")),
            ("Nameplate Kubikel Outgoing", _safe(data.get("kubikelOutgoingSeri")), foto.get("NAMEPLATE_KUBIKEL_OUTGOING")),
            ("Kubikel Incoming", "", foto.get("FOTO_KUBIKEL_INCOMING")),
            ("Kubikel Outgoing", "", foto.get("FOTO_KUBIKEL_OUTGOING")),
        ]
    else:
        cells += [
            ("Nameplate PHB-TR", _safe(data.get("phbSeri")), foto.get("NAMEPLATE_PHB")),
            ("PHB-TR", "", foto.get("BOX_PHB")),
        ]
    n_rows = (len(cells) + 1) // 2
    cell_h = (grid_top - grid_bottom - gap * (n_rows - 1)) / n_rows
    for i, (title, sub, raw) in enumerate(cells):
        r, c = divmod(i, 2)
        _draw_photo_cell(pdf, x + c * (cell_w + gap), grid_top - r * (cell_h + gap), cell_w, cell_h, title, sub, _gambar(raw))
    _halaman(pdf, 2, 2)
    pdf.showPage()


def build_pengoperasian_trafo(data, foto):
    """data = dict kunci v1 (nomorBA, nomorBAFull, nomorTrafo, ...), foto = {slot: bytes}. -> bytes PDF."""
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(PAGE_W, PAGE_H))
    pdf.setTitle("Berita Acara Pengoperasian Trafo " + (_safe(data.get("nomorTrafo")) or ""))
    pdf.setAuthor("SiSi ULP " + _pakai_ulp(data))
    pdf.setCreator("sisi-pdf-engine")
    _page1_pengoperasian(pdf, data)
    _page2_pengoperasian(pdf, data, foto)
    pdf.save()
    return buffer.getvalue()



# =========================================================
# PENGGANTIAN TRAFO
# =========================================================
def _page2_penggantian(pdf, data, foto, ke=2, total=2):
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, "Lampiran", "")
    gap = 16
    grid_top = y - 6
    grid_bottom = MARGIN_Y + 20
    cell_w = (width - gap) / 2
    ada_kubikel = any(foto.get(k) for k in SLOT_KUBIKEL + SLOT_KUBIKEL_SESUDAH)
    ada_tambahan = ada_kubikel or any(foto.get(k) for k in ("FULL_GARDU", "FULL_GARDU_SESUDAH", "NAMEPLATE_PHB_SESUDAH", "BOX_PHB_SESUDAH"))
    if not ada_tambahan:
        cell_h = grid_top - grid_bottom
        _draw_photo_cell(pdf, x, grid_top, cell_w, cell_h,
                         "Nameplate Trafo Sebelum", _safe(data.get("nomorSeri")), _gambar(foto.get("NAMEPLATE")))
        _draw_photo_cell(pdf, x + cell_w + gap, grid_top, cell_w, cell_h,
                         "Nameplate Trafo Sesudah", _safe(data.get("nomorSeriSesudah")), _gambar(foto.get("NAMEPLATE_SESUDAH")))
    else:
        ada_konstruksi = any(foto.get(k) for k in ("FULL_GARDU", "FULL_GARDU_SESUDAH"))
        ada_phb = any(foto.get(k) for k in ("NAMEPLATE_PHB_SESUDAH", "BOX_PHB_SESUDAH"))
        rows = [
            (("Nameplate Trafo Sebelum", _safe(data.get("nomorSeri")), foto.get("NAMEPLATE")),
             ("Nameplate Trafo Sesudah", _safe(data.get("nomorSeriSesudah")), foto.get("NAMEPLATE_SESUDAH"))),
        ]
        if ada_konstruksi:
            rows.append((
                ("Konstruksi Trafo Sebelum", "", foto.get("FULL_GARDU")),
                ("Konstruksi Trafo Sesudah", "", foto.get("FULL_GARDU_SESUDAH")),
            ))
        if ada_phb:
            rows.append((
                ("Nameplate PHB-TR Sesudah", _safe(data.get("phbSeriSesudah")) or _safe(data.get("phbSeri")), foto.get("NAMEPLATE_PHB_SESUDAH")),
                ("PHB-TR Sesudah", "", foto.get("BOX_PHB_SESUDAH")),
            ))
        if any(foto.get(k) for k in SLOT_KUBIKEL[:2] + SLOT_KUBIKEL_SESUDAH[:2]):
            rows.append((
                ("Nameplate Kubikel Incoming Sesudah", _safe(data.get("kubikelIncomingSeriSesudah")), foto.get("NAMEPLATE_KUBIKEL_INCOMING_SESUDAH")),
                ("Nameplate Kubikel Outgoing Sesudah", _safe(data.get("kubikelOutgoingSeriSesudah")), foto.get("NAMEPLATE_KUBIKEL_OUTGOING_SESUDAH")),
            ))
        if any(foto.get(k) for k in SLOT_KUBIKEL[2:] + SLOT_KUBIKEL_SESUDAH[2:]):
            rows.append((
                ("Kubikel Incoming Sesudah", "", foto.get("FOTO_KUBIKEL_INCOMING_SESUDAH")),
                ("Kubikel Outgoing Sesudah", "", foto.get("FOTO_KUBIKEL_OUTGOING_SESUDAH")),
            ))
        if any(foto.get(k) for k in SLOT_KUBIKEL):   # foto kubikel sebelum (opsional)
            rows.append((
                ("Nameplate Kubikel Incoming Sebelum", _safe(data.get("kubikelIncomingSeri")), foto.get("NAMEPLATE_KUBIKEL_INCOMING")),
                ("Nameplate Kubikel Outgoing Sebelum", _safe(data.get("kubikelOutgoingSeri")), foto.get("NAMEPLATE_KUBIKEL_OUTGOING")),
            ))
            rows.append((
                ("Kubikel Incoming Sebelum", "", foto.get("FOTO_KUBIKEL_INCOMING")),
                ("Kubikel Outgoing Sebelum", "", foto.get("FOTO_KUBIKEL_OUTGOING")),
            ))
        n_rows = len(rows)
        cell_h = (grid_top - grid_bottom - gap * (n_rows - 1)) / n_rows
        for idx, (kiri, kanan) in enumerate(rows):
            cy = grid_top - idx * (cell_h + gap)
            _draw_photo_cell(pdf, x, cy, cell_w, cell_h, kiri[0], kiri[1], _gambar(kiri[2]))
            _draw_photo_cell(pdf, x + cell_w + gap, cy, cell_w, cell_h, kanan[0], kanan[1], _gambar(kanan[2]))
    _halaman(pdf, ke, total)
    pdf.showPage()


def build_penggantian_trafo(data, foto):
    """21 Nov 2026: tabel URAIAN | SEBELUM | SESUDAH (gardu, penyulang / section / OwnerId, trafo, PHB-TR / kubikel),
    isi lanjut ke halaman 2 bila tidak muat, lalu lampiran foto."""
    return _bangun("Berita Acara Penggantian Trafo", data,
                   _isi_banding("BERITA ACARA PENGGANTIAN TRAFO", "Penggantian Trafo", _rows_penggantian),
                   lambda pdf, ke, total: _page2_penggantian(pdf, data, foto, ke, total))


# =========================================================
# 21 Nov 2026: struktur BA acuan Pengoperasian Trafo, isi boleh lanjut ke halaman berikut
#   Penggantian / Relokasi : tabel URAIAN | SEBELUM | SESUDAH (nilai sesudah yang berubah dicetak tebal)
#   Pembongkaran (sementara / permanen) : DATA TRAFO | DATA PHB-TR / KUBIKEL + DATA PEMBONGKARAN
# =========================================================
ABU_JUDUL = HexColor("#E5E7EB")
ABU_GRUP = HexColor("#F3F4F6")
BATAS_BAWAH = MARGIN_Y + 14          # di atas tulisan "Halaman n dari m"
TB_PAD, TB_LINE, TB_SIZE = 4, 11, 8.5
TINGGI_PENUTUP = 135                 # "Demikian ..." (12) + tanda tangan (26 + 14 + 20 + 48 + 11 + jabatan)


def _nomor_ba(data):
    nomor = _safe(data.get("nomorBAFull")) or _safe(data.get("nomorBA")) or "-"
    return re.sub(r"^\s*No\.?\s*", "", nomor) or "-"   # hindari "No. No. 001 ..."


class _Alur:
    """Halaman isi BA: halaman baru = kop + judul (lanjutan), nomor halaman dari total yang dihitung lebih dulu."""

    def __init__(self, judul, data, total):
        self.judul, self.data, self.total, self.ke = judul, data, total, 1

    def baru(self, pdf):
        _halaman(pdf, self.ke, self.total)
        pdf.showPage()
        self.ke += 1
        return _draw_kop(pdf, PAGE_H - MARGIN_Y, self.judul, "No. " + _nomor_ba(self.data) + " (lanjutan)") - 4

    def pastikan(self, pdf, y, perlu):
        return self.baru(pdf) if y - perlu < BATAS_BAWAH else y

    def tutup(self, pdf):
        _halaman(pdf, self.ke, self.total)
        pdf.showPage()


def _pembuka(pdf, data, judul, pekerjaan):
    """Kop, kalimat pembuka, petugas, pengantar (sama Pengoperasian Trafo). -> y."""
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, judul, "No. " + _nomor_ba(data))
    y -= 4
    pdf.setFont(FONT_REG, 9)
    for line in _wrap(_kalimat_pembuka(data.get("tanggalBA")), FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    y -= 32
    col = width / 2
    for nama, jabatan in ((data.get("petugas1"), data.get("jabatan1")), (data.get("petugas2"), data.get("jabatan2"))):
        pdf.setFont(FONT_REG, 9)
        pdf.drawString(x + 18, y, "Nama :")
        pdf.drawString(x + col, y, "Jabatan :")
        y -= 16
        pdf.drawString(x + 30, y, _safe(nama) or "-")
        pdf.drawString(x + col + 12, y, _safe(jabatan) or "-")
        y -= 18
    y -= 2
    pengantar = ("Telah melakukan " + pekerjaan + " " + (_safe(data.get("nomorTrafo")) or "-")
                 + ", Pada tanggal " + (_tanggal_panjang(data.get("tanggalPekerjaan")) or "-")
                 + " dengan kondisi sebagai berikut :")
    for line in _wrap(pengantar, FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    return y - 22


def _paragraf_alur(pdf, alur, x, y, width, judul, isi):
    """Paragraf berjudul (KESIMPULAN / CATATAN) yang pindah halaman bila tidak muat."""
    if not _safe(isi):
        return y
    baris = _wrap(_safe(isi), FONT_REG, 9, width)
    y = alur.pastikan(pdf, y, 14 + 13 * min(len(baris), 4) + 8)
    return _paragraf_judul(pdf, x, y, width, judul, _safe(isi))


def _penutup(pdf, alur, x, y, width, data):
    y = alur.pastikan(pdf, y, TINGGI_PENUTUP)
    pdf.setFont(FONT_REG, 9)
    for line in _wrap("Demikian berita acara ini kami buat, untuk dapat dipergunakan sebagaimana mestinya.",
                      FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    _draw_signatures(pdf, x, y - 26, width, data)
    alur.tutup(pdf)


def _beda(a, b):
    return re.sub(r"\s+", " ", _safe(a)).strip().lower() != re.sub(r"\s+", " ", _safe(b)).strip().lower()


def _tabel_banding(pdf, alur, x, y, width, rows):
    """rows: (judul,) = baris grup; (label, nilai) = satu nilai (tetap); (label, sebelum, sesudah).
    Pindah halaman = kepala tabel diulang. Baris grup tidak dibiarkan sendirian di dasar halaman."""
    lw = 118
    cw = (width - lw) / 2
    h1 = TB_LINE + 2 * TB_PAD

    def kotak(yy, h, kolom):
        pdf.setLineWidth(0.5)
        pdf.setStrokeColor(black)
        pdf.rect(x, yy - h, width, h, stroke=1, fill=0)
        for k in kolom:
            pdf.line(k, yy, k, yy - h)

    def kepala(yy):
        pdf.setFillColor(ABU_JUDUL)
        pdf.rect(x, yy - h1, width, h1, stroke=0, fill=1)
        pdf.setFillColor(black)
        pdf.setFont(FONT_BOLD, TB_SIZE)
        for teks, kx in (("URAIAN", x), ("SEBELUM", x + lw), ("SESUDAH", x + lw + cw)):
            pdf.drawString(kx + TB_PAD, yy - TB_PAD - 8, teks)
        kotak(yy, h1, (x + lw, x + lw + cw))
        return yy - h1

    def tulis(kx, yy, lines, font):
        pdf.setFont(font, TB_SIZE)
        for i, line in enumerate(lines):
            pdf.drawString(kx + TB_PAD, yy - TB_PAD - 8 - i * TB_LINE, line)

    y = kepala(y)
    for row in rows:
        if len(row) == 1:
            if y - 2 * h1 < BATAS_BAWAH:
                y = kepala(alur.baru(pdf))
            pdf.setFillColor(ABU_GRUP)
            pdf.rect(x, y - h1, width, h1, stroke=0, fill=1)
            pdf.setFillColor(black)
            tulis(x, y, [row[0]], FONT_BOLD)
            kotak(y, h1, ())
            y -= h1
            continue
        label = _safe(row[0])
        lab = _wrap(label, FONT_BOLD, TB_SIZE, lw - 2 * TB_PAD)
        if len(row) == 2:
            nil = _wrap(_safe(row[1]) or "-", FONT_REG, TB_SIZE, 2 * cw - 2 * TB_PAD)
            h = max(len(lab), len(nil)) * TB_LINE + 2 * TB_PAD
            if y - h < BATAS_BAWAH:
                y = kepala(alur.baru(pdf))
            tulis(x, y, lab, FONT_BOLD)
            tulis(x + lw, y, nil, FONT_REG)
            kotak(y, h, (x + lw,))
        else:
            seb, ses = _safe(row[1]) or "-", _safe(row[2]) or "-"
            tebal = _beda(row[1], row[2])
            a = _wrap(seb, FONT_REG, TB_SIZE, cw - 2 * TB_PAD)
            b = _wrap(ses, FONT_BOLD if tebal else FONT_REG, TB_SIZE, cw - 2 * TB_PAD)
            h = max(len(lab), len(a), len(b)) * TB_LINE + 2 * TB_PAD
            if y - h < BATAS_BAWAH:
                y = kepala(alur.baru(pdf))
            tulis(x, y, lab, FONT_BOLD)
            tulis(x + lw, y, a, FONT_REG)
            tulis(x + lw + cw, y, b, FONT_BOLD if tebal else FONT_REG)
            kotak(y, h, (x + lw, x + lw + cw))
        y -= h
    pdf.setFont(FONT_REG, 7.5)
    pdf.drawString(x, y - 10, "Nilai SESUDAH yang berubah dicetak tebal.")
    return y - 30


def _ses(data, kunci, kunci_ses):
    """Nilai sesudah: kunci sesudah dikirim = dipakai apa adanya (OwnerId kosong memang kosong), tidak = nilai sebelum."""
    return data.get(kunci_ses) if kunci_ses in data else data.get(kunci)


def _baris_kubikel(data, beton_seb, beton_ses):
    rows = []
    for arah in ("Incoming", "Outgoing"):
        rows.append(("DATA KUBIKEL " + arah.upper(),))
        for f, label in (("Merk", "Merk"), ("Seri", "Nomor Seri"), ("Tahun", "Tahun")):
            k = "kubikel%s%s" % (arah, f)
            rows.append((label, data.get(k) if beton_seb else "-", data.get(k + "Sesudah") if beton_ses else "-"))
    return rows


def _rows_penggantian(data):
    kons_seb = _safe(data.get("konstruksi"))
    kons_ses = _safe(data.get("konstruksiSesudah")) or kons_seb
    beton_seb, beton_ses = _beton(kons_seb), _beton(kons_ses)
    rows = [
        ("DATA GARDU",),
        ("Nomor Gardu", data.get("nomorTrafo")),
        ("Penyulang", data.get("penyulang"), _ses(data, "penyulang", "penyulangSesudah")),
        ("Section", data.get("section"), _ses(data, "section", "sectionSesudah")),
        ("OwnerID", data.get("ownerId"), _ses(data, "ownerId", "ownerIdSesudah")),
        ("External Reference", data.get("externalRef"), _ses(data, "externalRef", "externalRefSesudah")),
        ("Alamat", data.get("alamat"), _safe(data.get("alamatSesudah")) or data.get("alamat")),
        ("Koordinat", data.get("koordinat"), _safe(data.get("koordinatSesudah")) or data.get("koordinat")),
        ("Kepemilikan", data.get("kepemilikan")),
        ("DATA TRAFO",),
        ("Kapasitas", _kva(data.get("kapasitas")), _kva(data.get("kapasitasSesudah"))),
        ("Merk", data.get("merk"), data.get("merkSesudah")),
        ("Nomor Seri", data.get("nomorSeri"), data.get("nomorSeriSesudah")),
        ("Tahun", data.get("tahun"), data.get("tahunSesudah")),
        ("Konstruksi", kons_seb, kons_ses),
        ("Asal Trafo", "-", data.get("asalTrafo")),
    ]
    if not (beton_seb and beton_ses):
        rows += [
            ("DATA PHB-TR",),
            ("Merk PHB-TR", "-" if beton_seb else data.get("phbMerk"), "-" if beton_ses else (_safe(data.get("phbMerkSesudah")) or data.get("phbMerk"))),
            ("Nomor Seri PHB-TR", "-" if beton_seb else data.get("phbSeri"), "-" if beton_ses else (_safe(data.get("phbSeriSesudah")) or data.get("phbSeri"))),
            ("Tahun PHB-TR", "-" if beton_seb else data.get("phbTahun"), "-" if beton_ses else (_safe(data.get("phbTahunSesudah")) or data.get("phbTahun"))),
        ]
    if beton_seb or beton_ses:
        rows += _baris_kubikel(data, beton_seb, beton_ses)
    rows.append(("Jumlah Jurusan", data.get("jurusan"), _safe(data.get("jurusanSesudah")) or data.get("jurusan")))
    return rows


def _rows_relokasi(data):
    beton = _beton(data.get("konstruksi"))
    rows = [
        ("DATA LOKASI GARDU",),
        ("Nomor Gardu", data.get("nomorTrafo")),
        ("Alamat", data.get("alamat"), data.get("alamatSesudah")),
        ("Koordinat", data.get("koordinat"), data.get("koordinatSesudah")),
        ("Penyulang", data.get("penyulang"), _ses(data, "penyulang", "penyulangSesudah")),
        ("Section", data.get("section"), _ses(data, "section", "sectionSesudah")),
        ("OwnerID", data.get("ownerId"), _ses(data, "ownerId", "ownerIdSesudah")),
        ("External Reference", data.get("externalRef"), _ses(data, "externalRef", "externalRefSesudah")),
        ("DATA TRAFO (TETAP)",),
        ("Kapasitas", _kva(data.get("kapasitas"))),
        ("Merk", data.get("merk")),
        ("Nomor Seri", data.get("nomorSeri")),
        ("Tahun", data.get("tahun")),
        ("Konstruksi", data.get("konstruksi")),
        ("Kepemilikan", data.get("kepemilikan")),
    ]
    if beton:
        for arah in ("Incoming", "Outgoing"):
            rows.append(("DATA KUBIKEL " + arah.upper() + " (TETAP)",))
            rows += [(label, data.get("kubikel%s%s" % (arah, f))) for f, label in (("Merk", "Merk"), ("Seri", "Nomor Seri"), ("Tahun", "Tahun"))]
    else:
        rows += [("DATA PHB-TR (TETAP)",), ("Merk PHB-TR", data.get("phbMerk")), ("Nomor Seri PHB-TR", data.get("phbSeri")),
                 ("Tahun PHB-TR", data.get("phbTahun"))]
    rows.append(("Jumlah Jurusan", data.get("jurusan")))
    if _safe(data.get("vendor")):
        rows.append(("Vendor Pelaksana", data.get("vendor")))
    return rows


def _isi_banding(judul, pekerjaan, rows_fn):
    def gambar(pdf, data, total):
        x = MARGIN_LEFT
        width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
        alur = _Alur(judul, data, total)
        y = _pembuka(pdf, data, judul, pekerjaan)
        y = _tabel_banding(pdf, alur, x, y, width, rows_fn(data))
        y = _paragraf_alur(pdf, alur, x, y, width, "CATATAN", data.get("catatan"))
        _penutup(pdf, alur, x, y, width, data)
        return alur
    return gambar


def _isi_bongkar(judul, pekerjaan):
    def gambar(pdf, data, total):
        x = MARGIN_LEFT
        width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
        alur = _Alur(judul, data, total)
        y = _pembuka(pdf, data, judul, pekerjaan)
        gap, tab = 18, 20
        col_w = (width - tab - gap) / 2
        left_x = x + tab
        right_x = left_x + col_w + gap
        beton = _beton(data.get("konstruksi"))
        trafo_pairs = [
            ("Nomor Gardu", data.get("nomorTrafo")),
            ("Kapasitas", _kva(data.get("kapasitas"))),
            ("Merk", data.get("merk")),
            ("Nomor Seri", data.get("nomorSeri")),
            ("Tahun", data.get("tahun")),
            ("Konstruksi", data.get("konstruksi")),
            ("Alamat", data.get("alamat")),
            ("Penyulang", data.get("penyulang")),
            ("Section", data.get("section")),
            ("Koordinat", data.get("koordinat")),
            ("Kepemilikan", data.get("kepemilikan")),
            ("OwnerID", data.get("ownerId")),
            ("External Reference", data.get("externalRef")),
        ]
        y = alur.pastikan(pdf, y, 15 * len(trafo_pairs) + 30)
        pdf.setFont(FONT_BOLD, 10)
        pdf.drawString(left_x, y, "DATA TRAFO")
        pdf.drawString(right_x, y, "DATA KUBIKEL" if beton else "DATA PHB-TR")
        head_y = y - 14
        if beton:
            y_right = _draw_kubikel(pdf, right_x, head_y, col_w, data, ekor=[("Jurusan", data.get("jurusan"))])
        else:
            y_right = _draw_defs(pdf, right_x, head_y, col_w, [
                ("Merk", data.get("phbMerk")), ("Nomor Seri", data.get("phbSeri")),
                ("Tahun", data.get("phbTahun")), ("Jurusan", data.get("jurusan")),
            ], line_h=15)
        tepi_kertas = PAGE_W - MARGIN_RIGHT
        y_left = _draw_defs(pdf, left_x, head_y, col_w, trafo_pairs, line_h=15,
                            batas_kanan=lambda y_atas: tepi_kertas if y_atas <= y_right + 0.5 else right_x - 6)
        y = min(y_left, y_right) - 14
        bongkar = [
            ("Alasan Pembongkaran", data.get("alasanBongkar")),
            ("Lokasi Penyimpanan Trafo", data.get("lokasiPenyimpanan")),
            ("Status Gardu Sesudah", data.get("statusGarduSesudah")),
        ]
        if _safe(data.get("vendor")):
            bongkar.append(("Vendor Pelaksana", data.get("vendor")))
        y = alur.pastikan(pdf, y, 15 * len(bongkar) + 40)
        pdf.setFont(FONT_BOLD, 10)
        pdf.drawString(left_x, y, "DATA PEMBONGKARAN")
        y = _draw_defs(pdf, left_x, y - 14, width - tab, bongkar, line_h=15, max_x=tepi_kertas) - 14
        y = _paragraf_alur(pdf, alur, x, y, width, "CATATAN", data.get("catatan"))
        _penutup(pdf, alur, x, y, width, data)
        return alur
    return gambar


def _lampiran(pdf, cells, ke, total):
    """Halaman lampiran foto grid 2 kolom (sama Pengoperasian): cells = [(judul, sub, bytes)]."""
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, "Lampiran", "")
    gap = 16
    grid_top = y - 6
    grid_bottom = MARGIN_Y + 20
    cell_w = (width - gap) / 2
    n_rows = max(1, (len(cells) + 1) // 2)
    cell_h = (grid_top - grid_bottom - gap * (n_rows - 1)) / n_rows
    for i, (title, sub, raw) in enumerate(cells):
        r, c = divmod(i, 2)
        _draw_photo_cell(pdf, x + c * (cell_w + gap), grid_top - r * (cell_h + gap), cell_w, cell_h, title, sub, _gambar(raw))
    _halaman(pdf, ke, total)
    pdf.showPage()


def _bangun(judul_dok, data, isi, lampiran):
    """isi(pdf, data, total) -> _Alur. Jumlah halaman isi dihitung di kanvas buangan dulu supaya 'Halaman n dari m' benar.
    lampiran(pdf, ke, total) menggambar 1 halaman lampiran (None = tanpa lampiran)."""
    uji = canvas.Canvas(io.BytesIO(), pagesize=(PAGE_W, PAGE_H))
    n_isi = isi(uji, data, 99).ke
    total = n_isi + (1 if lampiran else 0)
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(PAGE_W, PAGE_H))
    pdf.setTitle(judul_dok + " " + (_safe(data.get("nomorTrafo")) or ""))
    pdf.setAuthor("SiSi ULP " + _pakai_ulp(data))
    pdf.setCreator("sisi-pdf-engine")
    isi(pdf, data, total)
    if lampiran:
        lampiran(pdf, n_isi + 1, total)
    pdf.save()
    return buffer.getvalue()


def build_relokasi_trafo(data, foto):
    """BA Relokasi Trafo: lokasi sebelum | sesudah, trafo + PHB-TR / kubikel tetap; lampiran nameplate + konstruksi."""
    cells = [("Nameplate Trafo", _safe(data.get("nomorSeri")), foto.get("NAMEPLATE")),
             ("Konstruksi Lokasi Baru", "", foto.get("FULL_GARDU_SESUDAH"))]
    for slot, judul in (("FULL_GARDU", "Konstruksi Lokasi Lama"), ("NAMEPLATE_PHB", "Nameplate PHB-TR"), ("BOX_PHB", "Box PHB-TR")):
        if foto.get(slot):
            cells.append((judul, "", foto.get(slot)))
    return _bangun("Berita Acara Relokasi Trafo", data,
                   _isi_banding("BERITA ACARA RELOKASI TRAFO", "Relokasi Trafo", _rows_relokasi),
                   lambda pdf, ke, total: _lampiran(pdf, cells, ke, total))


def _build_bongkar(judul, pekerjaan, judul_dok):
    def build(data, foto):
        cells = [("Nameplate Trafo", _safe(data.get("nomorSeri")), foto.get("NAMEPLATE")),
                 ("Gardu Sebelum Dibongkar", "", foto.get("FULL_GARDU"))]
        for slot, j in (("FULL_GARDU_SESUDAH", "Lokasi Sesudah Dibongkar"), ("NAMEPLATE_PHB", "Nameplate PHB-TR")):
            if foto.get(slot):
                cells.append((j, "", foto.get(slot)))
        return _bangun(judul_dok, data, _isi_bongkar(judul, pekerjaan), lambda pdf, ke, total: _lampiran(pdf, cells, ke, total))
    return build


build_pembongkaran_sementara_trafo = _build_bongkar("BERITA ACARA PEMBONGKARAN SEMENTARA TRAFO", "Pembongkaran Sementara Trafo",
                                                    "Berita Acara Pembongkaran Sementara Trafo")
build_pembongkaran_trafo = _build_bongkar("BERITA ACARA PEMBONGKARAN TRAFO", "Pembongkaran Trafo", "Berita Acara Pembongkaran Trafo")


# =========================================================
# PEMERIKSAAN TRAFO (port v1 _build_page1_pemeriksaan / _build_page2_pemeriksaan)
# =========================================================
def _sel_pemeriksaan(foto):
    """Lampiran yang benar-benar terisi (maks 6), dinomori ulang 1..n (1 foto = 1 kotak, sama v1)."""
    sel = []
    for slot in SLOT_PEMERIKSAAN:
        if foto.get(slot):
            sel.append(("Lampiran %d" % (len(sel) + 1), foto.get(slot)))
    return sel


def _paragraf_judul(pdf, x, y, width, judul, isi):
    pdf.setFont(FONT_BOLD, 10)
    pdf.drawString(x, y, judul)
    y -= 14
    pdf.setFont(FONT_REG, 9)
    for line in _wrap(isi, FONT_REG, 9, width):
        pdf.drawString(x, y, line)
        y -= 13
    return y - 8


def _page1_pemeriksaan(pdf, data, total, kubikel=False):
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    nomor = _safe(data.get("nomorBAFull")) or _safe(data.get("nomorBA")) or "-"
    nomor = re.sub(r"^\s*No\.?\s*", "", nomor) or "-"
    nama_jenis = "KUBIKEL" if kubikel else "TRAFO"
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, "BERITA ACARA PEMERIKSAAN " + nama_jenis, "No. " + nomor)

    y -= 4
    pdf.setFont(FONT_REG, 9)
    for line in _wrap(_kalimat_pembuka(data.get("tanggalBA")), FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    y -= 32

    col = width / 2

    def petugas_row(nama, jabatan):
        nonlocal y
        pdf.setFont(FONT_REG, 9)
        pdf.drawString(x + 18, y, "Nama :")
        pdf.drawString(x + col, y, "Jabatan :")
        y -= 16
        pdf.drawString(x + 30, y, _safe(nama) or "-")
        pdf.drawString(x + col + 12, y, _safe(jabatan) or "-")
        y -= 18

    petugas_row(data.get("petugas1"), data.get("jabatan1"))
    petugas_row(data.get("petugas2"), data.get("jabatan2"))
    y -= 2

    pengantar = ("Telah melakukan Pemeriksaan " + ("Kubikel Gardu " if kubikel else "Trafo ") + (_safe(data.get("nomorTrafo")) or "-")
                 + ", Pada tanggal " + (_tanggal_panjang(data.get("tanggalPekerjaan")) or "-")
                 + " dengan kondisi sebagai berikut :")
    for line in _wrap(pengantar, FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    y -= 26

    gap, tab = 18, 20
    col_w = (width - tab - gap) / 2
    left_x = x + tab
    right_x = left_x + col_w + gap
    head_y = y
    pdf.setFont(FONT_BOLD, 10)
    pdf.drawString(left_x, head_y, "DATA TRAFO")
    pdf.drawString(right_x, head_y, "DATA KUBIKEL" if kubikel else "DATA PHB-TR")
    head_y -= 14

    trafo_pairs = [
        ("Nomor Gardu", data.get("nomorTrafo")),
        ("Kapasitas", _kva(data.get("kapasitas"))),
        ("Merk", data.get("merk")),
        ("Nomor Seri", data.get("nomorSeri")),
        ("Tahun", data.get("tahun")),
        ("Konstruksi", data.get("konstruksi")),
        ("Penyulang", data.get("penyulang")),
        ("Section", data.get("section")),
        ("Alamat", data.get("alamat")),
    ]
    ekor = [("Jumlah Jurusan", data.get("jurusan")), ("Koordinat", data.get("koordinat"))]
    # kolom kanan digambar dulu (sama Pengoperasian): Alamat boleh selebar kertas hanya di bawah kolom kanan
    if kubikel:
        y_right = _draw_kubikel(pdf, right_x, head_y, col_w, data, ekor=ekor)
    else:
        y_right = _draw_defs(pdf, right_x, head_y, col_w, [
            ("Merk PHB-TR", data.get("phbMerk")),
            ("Nomor Seri PHB-TR", data.get("phbSeri")),
            ("Tahun PHB-TR", data.get("phbTahun")),
        ] + ekor, line_h=16)
    tepi_kertas = PAGE_W - MARGIN_RIGHT
    y_left = _draw_defs(pdf, left_x, head_y, col_w, trafo_pairs, line_h=16,
                        batas_kanan=lambda y_atas: tepi_kertas if y_atas <= y_right + 0.5 else right_x - 6)
    y = min(y_left, y_right) - 20

    if _safe(data.get("kesimpulan")):
        y = _paragraf_judul(pdf, x, y, width, "KESIMPULAN", _safe(data.get("kesimpulan")))
    if _safe(data.get("catatan")):
        y = _paragraf_judul(pdf, x, y, width, "CATATAN", _safe(data.get("catatan")))

    pdf.setFont(FONT_REG, 9)
    for line in _wrap("Demikian berita acara ini kami buat, untuk dapat dipergunakan sebagaimana mestinya.",
                      FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)

    _draw_signatures(pdf, x, y - 26, width, data)
    _halaman(pdf, 1, total)
    pdf.showPage()


def _page2_pemeriksaan(pdf, sel, total):
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, "Lampiran", "")
    gap = 16
    cols = 1 if len(sel) == 1 else 2
    rows = (len(sel) + cols - 1) // cols
    grid_top = y - 6
    grid_bottom = MARGIN_Y + 20
    cell_w = (width - gap * (cols - 1)) / cols
    cell_h = (grid_top - grid_bottom - gap * (rows - 1)) / rows
    for i, (judul, raw) in enumerate(sel):
        r, c = divmod(i, cols)
        _draw_photo_cell(pdf, x + c * (cell_w + gap), grid_top - r * (cell_h + gap), cell_w, cell_h, judul, "", _gambar(raw))
    _halaman(pdf, 2, total)
    pdf.showPage()


def build_pemeriksaan_trafo(data, foto):
    """Nameplate trafo (opsional) + lampiran 1..6; tanpa foto = PDF 1 halaman (sama v1)."""
    sel = ([("Nameplate Trafo", foto.get("NAMEPLATE"))] if foto.get("NAMEPLATE") else []) + _sel_pemeriksaan(foto)
    total = 2 if sel else 1
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(PAGE_W, PAGE_H))
    pdf.setTitle("Berita Acara Pemeriksaan Trafo " + (_safe(data.get("nomorTrafo")) or ""))
    pdf.setAuthor("SiSi ULP " + _pakai_ulp(data))
    pdf.setCreator("sisi-pdf-engine")
    _page1_pemeriksaan(pdf, data, total)
    if sel:
        _page2_pemeriksaan(pdf, sel, total)
    pdf.save()
    return buffer.getvalue()


def build_pemeriksaan_kubikel(data, foto):
    """BA Pemeriksaan Kubikel (gardu Beton): nameplate trafo, nameplate kubikel incoming + outgoing, lalu lampiran 1..6 opsional."""
    sel = []
    for slot, judul in (("NAMEPLATE", "Nameplate Trafo"), ("NAMEPLATE_KUBIKEL_INCOMING", "Nameplate Kubikel Incoming"), ("NAMEPLATE_KUBIKEL_OUTGOING", "Nameplate Kubikel Outgoing")):
        if foto.get(slot):
            sel.append((judul, foto.get(slot)))
    sel += _sel_pemeriksaan(foto)
    total = 2 if sel else 1
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(PAGE_W, PAGE_H))
    pdf.setTitle("Berita Acara Pemeriksaan Kubikel " + (_safe(data.get("nomorTrafo")) or ""))
    pdf.setAuthor("SiSi ULP " + _pakai_ulp(data))
    pdf.setCreator("sisi-pdf-engine")
    _page1_pemeriksaan(pdf, data, total, kubikel=True)
    if sel:
        _page2_pemeriksaan(pdf, sel, total)
    pdf.save()
    return buffer.getvalue()


# =========================================================
# SWITCHING (port v1 _build_page1_switching / _build_page2_switching, satu jalur untuk semua jenis switching)
# =========================================================
def _switching_flags(data):
    jl = _safe(data.get("jenisPekerjaan")).lower()
    return ("penggantian" in jl) or ("relokasi" in jl), ("pemeriksaan" in jl) or ("kerusakan" in jl)


def _page1_switching(pdf, data):
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    jenis = _safe(data.get("jenisPekerjaan")) or "Switching"
    perlu_sesudah, perlu_kerusakan = _switching_flags(data)
    nomor = _safe(data.get("nomorBAFull")) or _safe(data.get("nomorBA")) or "-"
    nomor = re.sub(r"^\s*No\.?\s*", "", nomor) or "-"
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, "BERITA ACARA " + jenis.upper(), "No. " + nomor)

    y -= 4
    pdf.setFont(FONT_REG, 9)
    for line in _wrap(_kalimat_pembuka(data.get("tanggalBA")), FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    y -= 32

    col = width / 2

    def petugas_row(nama, jabatan):
        nonlocal y
        pdf.setFont(FONT_REG, 9)
        pdf.drawString(x + 18, y, "Nama :")
        pdf.drawString(x + col, y, "Jabatan :")
        y -= 16
        pdf.drawString(x + 30, y, _safe(nama) or "-")
        pdf.drawString(x + col + 12, y, _safe(jabatan) or "-")
        y -= 18

    petugas_row(data.get("petugas1"), data.get("jabatan1"))
    petugas_row(data.get("petugas2"), data.get("jabatan2"))
    y -= 2

    pengantar = ("Telah melakukan " + jenis + " " + (_safe(data.get("namaSwitching")) or "-")
                 + ", Pada tanggal " + (_tanggal_panjang(data.get("tanggalPekerjaan")) or "-")
                 + " dengan kondisi sebagai berikut :")
    for line in _wrap(pengantar, FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)
    y -= 26

    tab = 20
    sebelum = [
        ("Jenis Switching", data.get("jenisSwitching")),
        ("Nama Switching", data.get("namaSwitching")),
        ("Merk", data.get("merk")),
        ("Tipe", data.get("tipe")),
        ("Nomor Seri", data.get("nomorSeri")),
        ("Penyulang", data.get("penyulang")),
        ("Section", data.get("section")),
        ("Koordinat", data.get("koordinat")),
    ]
    if perlu_sesudah:
        gap = 18
        col_w = (width - tab - gap) / 2
        left_x = x + tab
        right_x = left_x + col_w + gap
        pdf.setFont(FONT_BOLD, 10)
        pdf.drawString(left_x, y, "DATA SWITCHING SEBELUM")
        pdf.drawString(right_x, y, "DATA SWITCHING SESUDAH")
        sesudah = [
            ("Jenis Switching", data.get("jenisSwitchingSesudah")),
            ("Nama Switching", data.get("namaSwitchingSesudah")),
            ("Merk", data.get("merkSesudah")),
            ("Tipe", data.get("tipeSesudah")),
            ("Nomor Seri", data.get("nomorSeriSesudah")),
            ("Penyulang", data.get("penyulangSesudah")),
            ("Section", data.get("sectionSesudah")),
            ("Koordinat", data.get("koordinatSesudah")),
            ("Asal Switching", data.get("asalSwitching")),
        ]
        y_left = _draw_defs(pdf, left_x, y - 14, col_w, sebelum, line_h=16)
        y_right = _draw_defs(pdf, right_x, y - 14, col_w, sesudah, line_h=16)
        y = min(y_left, y_right) - 14
    else:
        left_x = x + tab
        pdf.setFont(FONT_BOLD, 10)
        pdf.drawString(left_x, y, "DATA SWITCHING")
        y = _draw_defs(pdf, left_x, y - 14, width - tab, sebelum, line_h=16) - 14

    ket = []
    if _safe(data.get("keteranganTambahan")):
        ket.append(("Keterangan Tambahan", data.get("keteranganTambahan")))
    if perlu_kerusakan and _safe(data.get("keteranganKerusakan")):
        ket.append(("Keterangan Kerusakan / Pemeriksaan", data.get("keteranganKerusakan")))
    if ket:
        left_x = x + tab
        pdf.setFont(FONT_BOLD, 10)
        pdf.drawString(left_x, y, "KETERANGAN")
        y = _draw_defs(pdf, left_x, y - 14, width - tab, ket, line_h=16) - 14

    pdf.setFont(FONT_REG, 9)
    for line in _wrap("Demikian berita acara ini kami buat, untuk dapat dipergunakan sebagaimana mestinya.",
                      FONT_REG, 9, width):
        y -= 12
        pdf.drawString(x, y, line)

    _draw_signatures(pdf, x, y - 26, width, data)
    _halaman(pdf, 1, 2)
    pdf.showPage()


def _page2_switching(pdf, data, foto):
    x = MARGIN_LEFT
    width = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT
    y = _draw_kop(pdf, PAGE_H - MARGIN_Y, "Lampiran", "")
    perlu_sesudah, _ = _switching_flags(data)
    # sama v1: nameplate hanya kalau fotonya ada, konstruksi selalu, SLD kalau ada
    sel = []
    if perlu_sesudah:
        if foto.get("NAMEPLATE"):
            sel.append(("Nameplate Switching Sebelum", _safe(data.get("nomorSeri")), foto.get("NAMEPLATE")))
        if foto.get("NAMEPLATE_SESUDAH"):
            sel.append(("Nameplate Switching Sesudah", _safe(data.get("nomorSeriSesudah")), foto.get("NAMEPLATE_SESUDAH")))
        sel.append(("Konstruksi Switching Sebelum", "", foto.get("KONSTRUKSI")))
        sel.append(("Konstruksi Switching Sesudah", "", foto.get("KONSTRUKSI_SESUDAH")))
    else:
        if foto.get("NAMEPLATE"):
            sel.append(("Nameplate Switching", _safe(data.get("nomorSeri")), foto.get("NAMEPLATE")))
        sel.append(("Konstruksi Switching", "", foto.get("KONSTRUKSI")))
    if foto.get("SLD_SEBELUM"):
        sel.append(("SLD Sebelum", "", foto.get("SLD_SEBELUM")))
    if foto.get("SLD_SESUDAH"):
        sel.append(("SLD Sesudah", "", foto.get("SLD_SESUDAH")))
    gap = 16
    rows = max(1, (len(sel) + 1) // 2)
    grid_top = y - 6
    grid_bottom = MARGIN_Y + 20
    cell_w = (width - gap) / 2
    cell_h = (grid_top - grid_bottom - gap * (rows - 1)) / rows
    for i, (judul, sub, raw) in enumerate(sel):
        r, c = divmod(i, 2)
        _draw_photo_cell(pdf, x + c * (cell_w + gap), grid_top - r * (cell_h + gap), cell_w, cell_h, judul, sub, _gambar(raw))
    _halaman(pdf, 2, 2)
    pdf.showPage()


def build_switching(data, foto):
    """Semua jenis BA Switching (jenisPekerjaan di data)."""
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(PAGE_W, PAGE_H))
    pdf.setTitle("Berita Acara " + (_safe(data.get("jenisPekerjaan")) or "Switching") + " " + (_safe(data.get("namaSwitching")) or ""))
    pdf.setAuthor("SiSi ULP " + _pakai_ulp(data))
    pdf.setCreator("sisi-pdf-engine")
    _page1_switching(pdf, data)
    _page2_switching(pdf, data, foto)
    pdf.save()
    return buffer.getvalue()


# jenis (path) -> (builder, slot foto yang diterima)
JENIS = {
    "pengoperasian-trafo": (build_pengoperasian_trafo, SLOT_PENGOPERASIAN),
    "penggantian-trafo": (build_penggantian_trafo, SLOT_PENGGANTIAN),
    "pemeriksaan-trafo": (build_pemeriksaan_trafo, SLOT_PEMERIKSAAN_TRAFO),
    "pemeriksaan-kubikel": (build_pemeriksaan_kubikel, SLOT_PEMERIKSAAN_KUBIKEL),
    "relokasi-trafo": (build_relokasi_trafo, SLOT_RELOKASI),                                   # 21 Nov 2026
    "pembongkaran-sementara-trafo": (build_pembongkaran_sementara_trafo, SLOT_BONGKAR),
    "pembongkaran-trafo": (build_pembongkaran_trafo, SLOT_BONGKAR),
    "switching": (build_switching, SLOT_SWITCHING),
}
