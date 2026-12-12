"""Pembuat paket Peta Offline Pulau Bangka (+ kepulauan sekitar) untuk SiSi.

Rancangan: docs/superpowers/specs/2026-12-10-peta-offline-bangka-design.md (K1-K4).
Dijalankan di laptop (bukan server). Semua tahap bisa diulang; data yang sudah ada dilewati.

  python scripts/peta/buat_paket.py osm        # unduh data OSM (Overpass, per petak, disimpan di cache)
  python scripts/peta/buat_paket.py daratan    # poligon daratan dari garis pantai + pita laut 2 km
  python scripts/peta/buat_paket.py satelit    # tile Sentinel-2 cloudless 2016 (EOX, CC BY 4.0) z10-14
  python scripts/peta/buat_paket.py gambar     # gambar tile OSM z10-16 (Pillow) -> MBTiles
  python scripts/peta/buat_paket.py manifest   # ukuran + sha256 -> manifest.json
  python scripts/peta/buat_paket.py semua

Keluaran: <KELUAR>/osm-<VERSI_OSM>.mbtiles, satelit-<VERSI_SAT>.mbtiles, manifest.json
Butuh: requests, Pillow, shapely (pip install shapely).
"""
import hashlib
import io
import json
import math
import multiprocessing as mp
import os
import pickle
import sqlite3
import sys
import time

import requests

KELUAR = os.environ.get("PETA_KELUAR", "D:/hermes/cache/scratch/peta_bangka")
CACHE = os.path.join(KELUAR, "cache")
BATAS = (105.05, -3.30, 107.25, -1.45)  # lon0, lat0, lon1, lat1 (K1)
PETAK = 0.25  # derajat per permintaan Overpass
PITA_LAUT = 0.018  # ±2 km (K4)
ZOOM_OSM = (10, 16)
ZOOM_SAT = (10, 14)
VERSI_OSM = "2026.12"
VERSI_SAT = "2016.1"
AGEN = {"User-Agent": "SiSi-ULP-Toboali-peta-offline/1.0 (admin@ulptoboali.com)"}
# Cermin (kumi, private.coffee) menjawab halaman galat HTML untuk kueri ini (diuji 10 Des 2026); server utama saja.
OVERPASS = ["https://overpass-api.de/api/interpreter"]
EOX = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# ---------- koordinat ----------
def px(lat, lon, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def tile_lonlat(x, y, z):
    n = 2 ** z
    lon = x / n * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    return lon, lat


def kotak_tile(x, y, z):
    lon0, lat1 = tile_lonlat(x, y, z)
    lon1, lat0 = tile_lonlat(x + 1, y + 1, z)
    return lon0, lat0, lon1, lat1


def tile_dari(lat, lon, z):
    a, b = px(lat, lon, z)
    return int(a // 256), int(b // 256)


# ---------- MBTiles ----------
def buka_mb(path, meta):
    baru = not os.path.exists(path)
    c = sqlite3.connect(path)
    if baru:
        c.execute("create table metadata(name text, value text)")
        c.execute("create table tiles(zoom_level int, tile_column int, tile_row int, tile_data blob)")
        c.execute("create unique index tile_index on tiles(zoom_level, tile_column, tile_row)")
        c.executemany("insert into metadata values(?,?)", meta.items())
        c.commit()
    return c


def ada_tile(c, z, x, y):
    return c.execute("select 1 from tiles where zoom_level=? and tile_column=? and tile_row=?", (z, x, 2 ** z - 1 - y)).fetchone()


def simpan_tile(c, z, x, y, data):
    c.execute("insert or replace into tiles values(?,?,?,?)", (z, x, 2 ** z - 1 - y, data))


# ---------- 1. OSM ----------
KUERI = """[out:json][timeout:300];
(way["highway"]({s},{w},{n},{e});
 way["natural"~"^(water|wetland|wood|scrub|beach|coastline|sand|bare_rock)$"]({s},{w},{n},{e});
 way["waterway"]({s},{w},{n},{e});
 way["landuse"]({s},{w},{n},{e});
 way["building"]({s},{w},{n},{e});
 node["place"~"^(city|town|village|hamlet|island|islet)$"]({s},{w},{n},{e});
);out geom;"""


def unduh_osm():
    os.makedirs(CACHE, exist_ok=True)
    lon0, lat0, lon1, lat1 = BATAS
    petak = []
    la = lat0
    while la < lat1 - 1e-9:
        lo = lon0
        while lo < lon1 - 1e-9:
            petak.append((round(la, 3), round(lo, 3), round(min(la + PETAK, lat1), 3), round(min(lo + PETAK, lon1), 3)))
            lo += PETAK
        la += PETAK
    gagal = []
    for i, (s, w, n, e) in enumerate(petak):
        f = os.path.join(CACHE, f"osm_{s}_{w}.json")
        if os.path.exists(f):
            continue
        for coba in range(3):
            try:
                r = requests.post(OVERPASS[(i + coba) % len(OVERPASS)], data={"data": KUERI.format(s=s, w=w, n=n, e=e)}, headers=AGEN, timeout=400)
                sah = False
                if r.status_code == 200:
                    try:  # server sibuk kadang menjawab 200 berisi halaman galat XML/HTML
                        j = r.json()
                        sah = "elements" in j and "error" not in j.get("remark", "").lower()
                    except ValueError:
                        sah = False
                if sah:
                    open(f, "wb").write(r.content)
                    log(f"osm petak {i + 1}/{len(petak)} {len(r.content) // 1024} KB")
                    break
                log(f"osm petak {i + 1} HTTP {r.status_code} / jawaban tidak sah, ulang")
            except Exception as ex:  # noqa: BLE001
                log(f"osm petak {i + 1} galat {ex}, ulang")
            time.sleep(10 * (coba + 1))
        else:
            if _petak_dipecah(s, w, n, e, f):
                log(f"osm petak {i + 1}/{len(petak)} (dipecah 4 petak kecil)")
            else:
                gagal.append((s, w))
                log(f"osm petak {i + 1} DILEWATI sementara (server sibuk); jalankan ulang tahap osm")
        time.sleep(3)
    if gagal:
        raise SystemExit(f"OSM belum lengkap: {len(gagal)} petak gagal {gagal}. Jalankan ulang: buat_paket.py osm")
    log("osm selesai", len(petak), "petak")


def _ambil_kueri(s, w, n, e, coba=6):
    for k in range(coba):
        try:
            r = requests.post(OVERPASS[k % len(OVERPASS)], data={"data": KUERI.format(s=s, w=w, n=n, e=e)}, headers=AGEN, timeout=400)
            if r.status_code == 200:
                j = r.json()
                if "elements" in j and "error" not in j.get("remark", "").lower():
                    return j
        except Exception:  # noqa: BLE001
            pass
        time.sleep(10 * (k + 1))
    return None


def _petak_dipecah(s, w, n, e, f):
    ms, mw = round((s + n) / 2, 4), round((w + e) / 2, 4)
    semua = {}
    for (a, b, c, d) in [(s, w, ms, mw), (s, mw, ms, e), (ms, w, n, mw), (ms, mw, n, e)]:
        j = _ambil_kueri(a, b, c, d)
        if j is None:
            return False
        for el in j["elements"]:
            semua[(el["type"], el["id"])] = el
        time.sleep(3)
    json.dump({"elements": list(semua.values())}, open(f, "w", encoding="utf-8"))
    return True


def muat_osm():
    """Gabung semua petak, buang duplikat (id), simpan pickle ringkas."""
    pk = os.path.join(CACHE, "osm.pkl")
    if os.path.exists(pk):
        return pickle.load(open(pk, "rb"))
    ways, places = {}, {}
    for f in sorted(os.listdir(CACHE)):
        if not (f.startswith("osm_") and f.endswith(".json")):
            continue
        for el in json.load(open(os.path.join(CACHE, f), encoding="utf-8"))["elements"]:
            tg = el.get("tags", {})
            if el["type"] == "way" and "geometry" in el:
                ways[el["id"]] = (tg, [(p["lat"], p["lon"]) for p in el["geometry"]])
            elif el["type"] == "node":
                places[el["id"]] = (tg, el["lat"], el["lon"])
    data = {"ways": list(ways.values()), "places": list(places.values())}
    pickle.dump(data, open(pk, "wb"))
    return data


# ---------- 2. daratan ----------
def buat_daratan():
    from shapely.geometry import LineString, Polygon
    from shapely.ops import linemerge, polygonize, unary_union

    data = muat_osm()
    garis = [LineString([(lo, la) for la, lo in g]) for tg, g in data["ways"] if tg.get("natural") == "coastline" and len(g) > 1]
    log("garis pantai", len(garis))
    gabung = linemerge(garis)
    poli = list(polygonize(gabung))
    # cincin yang tidak tertutup (terpotong batas) diabaikan; laporkan supaya terlihat
    tidak_tutup = [ls for ls in (gabung.geoms if hasattr(gabung, "geoms") else [gabung]) if not ls.is_closed]
    darat = unary_union([p for p in poli if p.area > 0])
    log(f"poligon daratan {len(poli)}, garis tidak tertutup {len(tidak_tutup)}, luas {darat.area:.3f} deg2")
    pita = darat.buffer(PITA_LAUT)
    pickle.dump({"darat": darat, "pita": pita}, open(os.path.join(CACHE, "daratan.pkl"), "wb"))
    if not darat.is_valid or darat.area < 0.5:
        log("PERINGATAN: daratan tampak tidak wajar (Pulau Bangka ~0,95 deg2)")


def muat_daratan():
    return pickle.load(open(os.path.join(CACHE, "daratan.pkl"), "rb"))


def daftar_tile(z, pita):
    from shapely.geometry import box
    from shapely.prepared import prep

    pp = prep(pita)
    lon0, lat0, lon1, lat1 = BATAS
    x0, y0 = tile_dari(lat1, lon0, z)
    x1, y1 = tile_dari(lat0, lon1, z)
    keluar = []
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            if pp.intersects(box(*kotak_tile(x, y, z))):
                keluar.append((x, y))
    return keluar


# ---------- 3. satelit ----------
def unduh_satelit():
    pita = muat_daratan()["pita"]
    path = os.path.join(KELUAR, f"satelit-{VERSI_SAT}.mbtiles")
    c = buka_mb(path, {"name": "Satelit Pulau Bangka (Sentinel-2 cloudless 2016)", "format": "jpg", "type": "baselayer",
                       "minzoom": str(ZOOM_SAT[0]), "maxzoom": str(ZOOM_SAT[1]), "version": VERSI_SAT,
                       "bounds": ",".join(map(str, BATAS)),
                       "attribution": "Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0"})
    s = requests.Session()
    s.headers.update(AGEN)
    for z in range(ZOOM_SAT[0], ZOOM_SAT[1] + 1):
        semua = daftar_tile(z, pita)
        n = 0
        for x, y in semua:
            if ada_tile(c, z, x, y):
                continue
            for coba in range(5):
                try:
                    r = s.get(EOX.format(z=z, x=x, y=y), timeout=60)
                    if r.status_code == 200:
                        simpan_tile(c, z, x, y, r.content)
                        break
                except Exception:  # noqa: BLE001
                    pass
                time.sleep(3 * (coba + 1))
            n += 1
            if n % 200 == 0:
                c.commit()
                log(f"satelit z{z} {n}/{len(semua)}")
            time.sleep(0.08)
        c.commit()
        log(f"satelit z{z} selesai {len(semua)} tile")
    c.close()


# ---------- 4. gambar OSM ----------
JALAN = {"motorway": (10, "#e892a2"), "trunk": (9, "#f0a35e"), "primary": (8, "#f6c26b"), "secondary": (7, "#f8d77f"),
         "tertiary": (6, "#fff3b0"), "unclassified": (5, "#ffffff"), "residential": (5, "#ffffff"),
         "living_street": (4, "#ffffff"), "service": (3, "#ffffff"), "track": (3, "#b08850"), "path": (2, "#c06040"),
         "footway": (2, "#c06040"), "cycleway": (2, "#5a7fd0")}
URUT_JALAN = ["track", "path", "footway", "cycleway", "service", "living_street", "residential", "unclassified",
              "tertiary", "secondary", "primary", "trunk", "motorway"]
JALAN_KECIL = {"service", "path", "footway", "living_street", "cycleway", "track"}
LAHAN = {"orchard": "#cfe8b0", "plantation": "#cfe8b0", "farmland": "#eef0d5", "residential": "#e8e4e0",
         "cemetery": "#c8dcc0", "forest": "#b5d6a0", "reservoir": "#aad3df", "basin": "#aad3df",
         "commercial": "#f2dad9", "retail": "#f2dad9", "industrial": "#ebdbe8", "quarry": "#d6d0c8",
         "meadow": "#d8ecc0", "grass": "#d8ecc0", "aquaculture": "#aad3df"}
ALAM = {"water": "#aad3df", "wood": "#b5d6a0", "wetland": "#d4e6d8", "beach": "#fff1ba", "sand": "#f5e9c6",
        "scrub": "#c8d7ab", "bare_rock": "#e0dcd4"}
LAUT, DARAT = "#aad3df", "#f2efe9"
KUNCI_Z = 12  # indeks spasial per tile z12

_G = {}


def _siap_pekerja(pk_osm, pk_darat):
    from shapely.prepared import prep

    d = pickle.load(open(pk_osm, "rb"))
    dr = pickle.load(open(pk_darat, "rb"))
    _G["ways"], _G["places"], _G["indeks"] = d["ways"], d["places"], d["indeks"]
    _G["darat"] = dr["darat"]
    _G["darat_p"] = prep(dr["darat"])


def _fitur_tile(z, x, y):
    if z >= KUNCI_Z:
        k = 2 ** (z - KUNCI_Z)
        return _G["indeks"].get((x // k, y // k), [])
    k = 2 ** (KUNCI_Z - z)
    hasil = set()
    for i in range(x * k, (x + 1) * k):
        for j in range(y * k, (y + 1) * k):
            hasil.update(_G["indeks"].get((i, j), []))
    return sorted(hasil)


def _gambar(arg):
    try:
        return _gambar_inti(arg)
    except Exception:  # noqa: BLE001  RAM sempit dsb.: tile dilewati, jalankan ulang tahap gambar untuk sisanya
        return arg[0], arg[1], arg[2], None


def _gambar_inti(arg):
    from PIL import Image, ImageDraw, ImageFont
    from shapely.geometry import box

    z, x, y = arg
    S = 2
    ox, oy = x * 256, y * 256

    def P(g):
        return [((px(la, lo, z)[0] - ox) * S, (px(la, lo, z)[1] - oy) * S) for la, lo in g]

    def P2(coords):
        return [((px(la, lo, z)[0] - ox) * S, (px(la, lo, z)[1] - oy) * S) for lo, la in coords]

    kt = box(*kotak_tile(x, y, z))
    if _G["darat_p"].contains(kt):
        im = Image.new("RGB", (256 * S, 256 * S), DARAT)
    else:
        im = Image.new("RGB", (256 * S, 256 * S), LAUT)
        if _G["darat_p"].intersects(kt):
            d0 = ImageDraw.Draw(im)
            pot = _G["darat"].intersection(kt.buffer((kt.bounds[2] - kt.bounds[0]) * 0.05))
            for pg in getattr(pot, "geoms", [pot]):
                if pg.geom_type != "Polygon" or pg.is_empty:
                    continue
                d0.polygon(P2(pg.exterior.coords), fill=DARAT)
                for h in pg.interiors:
                    d0.polygon(P2(h.coords), fill=LAUT)
    d = ImageDraw.Draw(im)
    ws = [_G["ways"][i] for i in _fitur_tile(z, x, y)]
    k = max(0.35, min(1.6, (z - 12) / 4 + 0.6))
    for tg, g in ws:
        col = LAHAN.get(tg.get("landuse")) or ALAM.get(tg.get("natural"))
        if col and len(g) > 2 and tg.get("natural") != "coastline":
            d.polygon(P(g), fill=col)
    for tg, g in ws:
        if "waterway" in tg and len(g) > 1:
            lebar = 5 if tg.get("waterway") == "river" else 3
            d.line(P(g), fill="#7fb8d8", width=max(1, int(lebar * k * S / 2)))
    if z >= 15:
        for tg, g in ws:
            if "building" in tg and len(g) > 2:
                d.polygon(P(g), fill="#d9d0c9", outline="#c4b6ab")
    for h in URUT_JALAN:
        if z < 13 and h in JALAN_KECIL:
            continue
        if z < 11 and h in ("residential", "unclassified"):
            continue
        w, c = JALAN[h]
        for tg, g in ws:
            if tg.get("highway") == h and len(g) > 1:
                pts = P(g)
                ww = max(1, int(w * k * S / 2))
                if c == "#ffffff":
                    d.line(pts, fill="#c8c0b8", width=ww + 2)
                d.line(pts, fill=c, width=ww)
    if z >= 11:
        try:
            F = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 22 if z >= 13 else 18)
        except OSError:
            F = ImageFont.load_default()
        lon0, lat0, lon1, lat1 = kotak_tile(x, y, z)
        mlon, mlat = (lon1 - lon0) * 0.3, (lat1 - lat0) * 0.3
        for tg, la, lo in _G["places"]:
            jenis = tg.get("place")
            if z < 13 and jenis not in ("city", "town", "island"):
                continue
            if z < 12 and jenis != "city" and jenis != "town":
                continue
            if not (lon0 - mlon <= lo <= lon1 + mlon and lat0 - mlat <= la <= lat1 + mlat):
                continue
            nm = tg.get("name", "")
            if nm:
                a, b = px(la, lo, z)
                d.text(((a - ox) * S, (b - oy) * S), nm, font=F, fill="#333", stroke_width=3, stroke_fill="#fff", anchor="mm")
    im = im.resize((256, 256), Image.LANCZOS)
    try:
        im = im.quantize(64)
    except ValueError:  # "quantization error" (jarang, RAM sempit): simpan RGB apa adanya
        pass
    bio = io.BytesIO()
    im.save(bio, "PNG", optimize=True)
    return z, x, y, bio.getvalue()


def siapkan_indeks():
    pk = os.path.join(CACHE, "osm_indeks.pkl")
    if os.path.exists(pk):
        return pk
    data = muat_osm()
    indeks = {}
    for i, (tg, g) in enumerate(data["ways"]):
        if tg.get("natural") == "coastline":
            continue
        las = [p[0] for p in g]
        los = [p[1] for p in g]
        xa, ya = tile_dari(max(las), min(los), KUNCI_Z)
        xb, yb = tile_dari(min(las), max(los), KUNCI_Z)
        for xx in range(xa, xb + 1):
            for yy in range(ya, yb + 1):
                indeks.setdefault((xx, yy), []).append(i)
    data["indeks"] = indeks
    pickle.dump(data, open(pk, "wb"))
    log("indeks", len(data["ways"]), "way,", len(indeks), "kunci z12")
    return pk


def gambar_osm(pekerja=int(os.environ.get("PETA_PEKERJA", "4"))):  # 10 pekerja kehabisan RAM (GEOS bad allocation)
    pk = siapkan_indeks()
    pk_darat = os.path.join(CACHE, "daratan.pkl")
    pita = muat_daratan()["pita"]
    path = os.path.join(KELUAR, f"osm-{VERSI_OSM}.mbtiles")
    c = buka_mb(path, {"name": "Peta jalan Pulau Bangka (OSM)", "format": "png", "type": "baselayer",
                       "minzoom": str(ZOOM_OSM[0]), "maxzoom": str(ZOOM_OSM[1]), "version": VERSI_OSM,
                       "bounds": ",".join(map(str, BATAS)), "attribution": "© OpenStreetMap contributors (ODbL)"})
    tugas = []
    for z in range(ZOOM_OSM[0], ZOOM_OSM[1] + 1):
        for x, y in daftar_tile(z, pita):
            if not ada_tile(c, z, x, y):
                tugas.append((z, x, y))
    log("tile OSM yang akan digambar:", len(tugas))
    with mp.Pool(pekerja, initializer=_siap_pekerja, initargs=(pk, pk_darat)) as pool:
        gagal = 0
        for n, (z, x, y, b) in enumerate(pool.imap_unordered(_gambar, tugas, chunksize=16), 1):
            if b is None:
                gagal += 1
                continue
            simpan_tile(c, z, x, y, b)
            if n % 1000 == 0:
                c.commit()
                log(f"gambar {n}/{len(tugas)}")
    c.commit()
    if gagal:
        c.close()
        raise SystemExit(f"{gagal} tile gagal digambar; jalankan ulang tahap gambar")
    c.execute("vacuum")
    c.close()
    log("gambar selesai")


# ---------- 5. manifest ----------
def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for blok in iter(lambda: f.read(1 << 20), b""):
            h.update(blok)
    return h.hexdigest()


def buat_manifest():
    lap = []
    for id_, nama, versi, berkas, zmin, zmaks, ztampil, atr in [
        ("osm", "Peta jalan (OSM)", VERSI_OSM, f"osm-{VERSI_OSM}.mbtiles", *ZOOM_OSM, ZOOM_OSM[1], "© OpenStreetMap contributors"),
        ("satelit", "Satelit (Sentinel-2 2016)", VERSI_SAT, f"satelit-{VERSI_SAT}.mbtiles", *ZOOM_SAT, 16, "Sentinel-2 cloudless 2016 © EOX (CC BY 4.0)"),
    ]:
        p = os.path.join(KELUAR, berkas)
        c = sqlite3.connect(p)
        n = c.execute("select count(*) from tiles").fetchone()[0]
        c.close()
        lap.append({"id": id_, "nama": nama, "versi": versi, "berkas": berkas, "ukuran": os.path.getsize(p),
                    "sha256": sha256(p), "jumlahTile": n, "zoomMin": zmin, "zoomMaks": zmaks, "zoomTampil": ztampil,
                    "atribusi": atr})
    m = {"wilayah": "Pulau Bangka", "versi": VERSI_OSM, "bounds": list(BATAS), "lapisan": lap}
    json.dump(m, open(os.path.join(KELUAR, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for x in lap:
        log(f"{x['id']}: {x['jumlahTile']} tile, {x['ukuran'] / 1e6:.1f} MB")


if __name__ == "__main__":
    os.makedirs(CACHE, exist_ok=True)
    langkah = sys.argv[1] if len(sys.argv) > 1 else "semua"
    if langkah in ("osm", "semua"):
        unduh_osm()
    if langkah in ("daratan", "semua"):
        buat_daratan()
    if langkah in ("satelit", "semua"):
        unduh_satelit()
    if langkah in ("gambar", "semua"):
        gambar_osm()
    if langkah in ("manifest", "semua"):
        buat_manifest()
