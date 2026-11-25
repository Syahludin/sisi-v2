// Video menu Kamera (25 Nov 2026): CameraX Preview + VideoCapture + OverlayEffect. Stempel (PNG dari Flutter) digambar ke tiap
// bingkai video, jadi file video langsung jadi dengan stempel tertanam (tanpa proses sesudah rekam).
//  - Pratinjau = PreviewView yang ditanam di layar Flutter (PlatformView); stempel pratinjau digambar Flutter di atasnya.
//  - Arah FILE video = arah fisik HP saat rekam dimulai (satu file hanya punya satu arah). HP diputar di tengah rekaman =
//    stempel di video ikut berputar dan berganti versi potret / lanskap, searah gambar, dengan peralihan memudar.
//  - Kamera dilepas penuh (tunggu CLOSED) sebelum efek ditutup: kamera Flutter (foto) memakai CameraX yang sama.
package id.co.pln.toboali.sisi_video

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.Rect
import android.graphics.RectF
import android.hardware.display.DisplayManager
import android.media.MediaMetadataRetriever
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.view.Surface
import androidx.camera.core.Camera
import androidx.camera.core.CameraEffect
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.Preview
import androidx.camera.core.UseCaseGroup
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.effects.OverlayEffect
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.video.FallbackStrategy
import androidx.camera.video.FileOutputOptions
import androidx.camera.video.Quality
import androidx.camera.video.QualitySelector
import androidx.camera.video.Recorder
import androidx.camera.video.Recording
import androidx.camera.video.VideoCapture
import androidx.camera.video.VideoRecordEvent
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.Observer
import java.io.File
import java.io.FileOutputStream

class PerekamVideo(private val konteks: Context, private val kirim: (Map<String, Any?>) -> Unit) {
    companion object {
        // utas efek dipakai bersama dan tidak dimatikan: pelepasan GL berjalan tidak langsung di utas ini
        private val utasEfek by lazy { HandlerThread("sisi-video-efek").apply { start() } }

        /** HD hemat (keputusan Master Guswan 25 Nov 2026): ~3,5 Mbps video, ±30 MB per menit dengan suara. */
        private const val BITRATE = 3_500_000
        private const val PERALIHAN_MS = 350L
    }

    /** Siklus hidup kamera sendiri (bukan Activity Flutter): kamera menyala tepat dari buka sampai tutup. */
    private class Siklus : LifecycleOwner {
        val r = LifecycleRegistry(this)
        override val lifecycle: Lifecycle get() = r
    }

    private val utama = Handler(Looper.getMainLooper())
    private val penangan by lazy { Handler(utasEfek.looper) }
    private val kertas = Paint(Paint.FILTER_BITMAP_FLAG)

    /** PreviewView terakhir yang dibuat layar Flutter (diisi oleh pabrik PlatformView). Diganti saat kamera menyala = pratinjau pindah. */
    var tampilan: PreviewView? = null
        set(v) {
            field = v
            if (v != null) pratinjau?.setSurfaceProvider(v.surfaceProvider)
        }

    private var siklus: Siklus? = null
    private var penyedia: ProcessCameraProvider? = null
    private var kamera: Camera? = null
    private var pratinjau: Preview? = null
    private var videoCapture: VideoCapture<Recorder>? = null
    private var efek: OverlayEffect? = null
    private var rekaman: Recording? = null
    private var pathRekam: String? = null
    private var statusTerakhirMs = 0L

    // dibaca utas efek tiap bingkai
    @Volatile private var stempelPotret: Bitmap? = null
    @Volatile private var stempelLanskap: Bitmap? = null
    @Volatile private var putaranVideo = 0 // derajat searah jarum jam yang diterapkan pemutar pada file
    @Volatile private var putaranAwal = Surface.ROTATION_0 // arah fisik HP saat rekam dimulai
    @Volatile private var putaranKini = Surface.ROTATION_0 // arah fisik HP sekarang
    @Volatile private var derajatLama = -1
    @Volatile private var peralihanMulai = 0L

    private val pendengarLayar = object : DisplayManager.DisplayListener {
        override fun onDisplayAdded(id: Int) {}
        override fun onDisplayRemoved(id: Int) {}
        override fun onDisplayChanged(id: Int) {
            tampilan?.display?.rotation?.let { pratinjau?.targetRotation = it }
        }
    }

    val merekam get() = rekaman != null

    /** Nyalakan kamera belakang. Hasil: { zoomMin, zoomMax } atau { galat }. */
    fun buka(hasil: (Map<String, Any?>) -> Unit) {
        val pv = tampilan ?: return hasil(mapOf("galat" to "Pratinjau belum siap"))
        if (siklus != null) return hasil(infoZoom())
        val depan = ProcessCameraProvider.getInstance(konteks)
        depan.addListener({
            try {
                val penyedia = depan.get().also { this.penyedia = it }
                // pratinjau 16:9 = sama dengan bingkai video (bawaan CameraX 4:3), jadi yang terlihat = yang terekam
                val p = Preview.Builder()
                    .setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY).build())
                    .setTargetRotation(pv.display?.rotation ?: Surface.ROTATION_0)
                    .build()
                p.setSurfaceProvider(pv.surfaceProvider)
                pratinjau = p
                val perekam = Recorder.Builder()
                    .setQualitySelector(QualitySelector.from(Quality.HD, FallbackStrategy.lowerQualityOrHigherThan(Quality.SD)))
                    .setTargetVideoEncodingBitRate(BITRATE)
                    .build()
                val vc = VideoCapture.Builder(perekam).setTargetRotation(putaranKini).build()
                videoCapture = vc
                val e = OverlayEffect(CameraEffect.VIDEO_CAPTURE, 0, penangan) { t -> kirimUtama(mapOf("jenis" to "galat", "pesan" to "efek: ${t.message}")) }
                e.setOnDrawListener { b -> gambarBingkai(b.overlayCanvas); true }
                efek = e
                val s = Siklus().also { siklus = it }
                s.r.currentState = Lifecycle.State.RESUMED
                penyedia.unbindAll() // kamera Flutter (foto) sudah dilepas layar Kamera sebelum mode video
                kamera = penyedia.bindToLifecycle(s, CameraSelector.DEFAULT_BACK_CAMERA,
                    UseCaseGroup.Builder().addUseCase(p).addUseCase(vc).addEffect(e).build())
                arah(putaranKini)
                konteks.getSystemService(DisplayManager::class.java)?.registerDisplayListener(pendengarLayar, utama)
                hasil(infoZoom())
            } catch (ex: Exception) {
                tutup {}
                hasil(mapOf("galat" to "${ex.javaClass.simpleName}: ${ex.message}"))
            }
        }, ContextCompat.getMainExecutor(konteks))
    }

    private fun infoZoom(): Map<String, Any?> {
        val z = kamera?.cameraInfo?.zoomState?.value
        return mapOf("zoomMin" to (z?.minZoomRatio ?: 1f).toDouble(), "zoomMax" to (z?.maxZoomRatio ?: 1f).toDouble())
    }

    /** Lepas kamera: hentikan rekaman, lepas use case, tunggu kamera TERTUTUP (maks 2 detik), tutup efek, lalu [selesai]. */
    fun tutup(selesai: () -> Unit) {
        konteks.getSystemService(DisplayManager::class.java)?.unregisterDisplayListener(pendengarLayar)
        try { rekaman?.stop() } catch (_: Exception) {}
        rekaman = null
        val s = siklus
        val k = kamera
        siklus = null
        kamera = null
        var sudah = false
        var pengamat: Observer<CameraState>? = null
        val akhir = {
            if (!sudah) {
                sudah = true
                pengamat?.let { k?.cameraInfo?.cameraState?.removeObserver(it) }
                try { efek?.close() } catch (_: Exception) {}
                efek = null
                s?.r?.currentState = Lifecycle.State.DESTROYED
                selesai()
            }
        }
        try { penyedia?.unbind(*listOfNotNull(pratinjau, videoCapture).toTypedArray()) } catch (_: Exception) {}
        pratinjau = null
        videoCapture = null
        if (k == null) return akhir()
        pengamat = Observer<CameraState> { st -> if (st.type == CameraState.Type.CLOSED) akhir() }.also { k.cameraInfo.cameraState.observeForever(it) }
        utama.postDelayed({ akhir() }, 2000)
    }

    fun zoom(rasio: Float) {
        kamera?.cameraControl?.setZoomRatio(rasio)
    }

    fun senter(nyala: Boolean): Boolean {
        val k = kamera ?: return false
        if (!k.cameraInfo.hasFlashUnit()) return false
        k.cameraControl.enableTorch(nyala)
        return true
    }

    /** Arah fisik HP (Surface.ROTATION_*). Belum merekam = arah video berikutnya; sedang merekam = putar stempel video. */
    fun arah(putaran: Int) {
        if (rekaman == null) {
            videoCapture?.targetRotation = putaran
            putaranVideo = videoCapture?.resolutionInfo?.rotationDegrees ?: 0
            putaranAwal = putaran
        } else if (putaran != putaranKini) {
            derajatLama = derajatStempel()
            peralihanMulai = SystemClock.elapsedRealtime()
        }
        putaranKini = putaran
    }

    /** Stempel baru (PNG transparan): potret 720x1280 / lanskap 1280x720. null = tetap yang lama. Didekode di utas efek. */
    fun stempel(potret: ByteArray?, lanskap: ByteArray?) {
        penangan.post {
            potret?.let { b -> BitmapFactory.decodeByteArray(b, 0, b.size)?.let { stempelPotret = it } }
            lanskap?.let { b -> BitmapFactory.decodeByteArray(b, 0, b.size)?.let { stempelLanskap = it } }
        }
    }

    /** Mulai rekam ke [path], berhenti sendiri di [batasMs]. false = kamera belum siap / sedang merekam. */
    @SuppressLint("MissingPermission")
    fun mulai(path: String, suara: Boolean, batasMs: Long): Boolean {
        val vc = videoCapture ?: return false
        if (rekaman != null) return false
        arah(putaranKini) // arah file = arah HP sekarang
        derajatLama = -1
        val f = File(path).also { it.parentFile?.mkdirs() }
        var siap = vc.output.prepareRecording(konteks, FileOutputOptions.Builder(f).setDurationLimitMillis(batasMs).build())
        if (suara) siap = siap.withAudioEnabled()
        pathRekam = path
        statusTerakhirMs = 0L
        rekaman = siap.start(ContextCompat.getMainExecutor(konteks)) { e ->
            val st = e.recordingStats
            when (e) {
                is VideoRecordEvent.Start -> kirim(mapOf("jenis" to "mulai"))
                is VideoRecordEvent.Status -> {
                    val now = SystemClock.elapsedRealtime()
                    if (now - statusTerakhirMs >= 1000) {
                        statusTerakhirMs = now
                        kirim(mapOf("jenis" to "status", "byte" to st.numBytesRecorded, "durasiMs" to st.recordedDurationNanos / 1_000_000))
                    }
                }
                is VideoRecordEvent.Finalize -> {
                    rekaman = null
                    kirim(mapOf(
                        "jenis" to "selesai", "path" to pathRekam, "galat" to e.error, "sebab" to e.cause?.message,
                        "byte" to st.numBytesRecorded, "durasiMs" to st.recordedDurationNanos / 1_000_000,
                    ))
                }
            }
        }
        return true
    }

    fun berhenti() {
        rekaman?.stop()
    }

    private fun kirimUtama(m: Map<String, Any?>) = utama.post { kirim(m) }

    /** Putaran stempel di video (searah jarum jam) = seberapa jauh HP berputar sejak rekam dimulai. */
    private fun derajatStempel(kini: Int = putaranKini) = ((kini - putaranAwal) * 90 + 360) % 360

    /**
     * Satu bingkai video (utas efek). Kanvas = buffer kamera; pemutar memutar file [putaranVideo] searah jarum jam. Stempel
     * digambar di ruang "tegak menurut HP sekarang", diputar ke ruang tampilan video, lalu diputar balik ke ruang buffer.
     * HP baru diputar = stempel arah lama memudar sementara stempel arah baru muncul.
     */
    private fun gambarBingkai(c: Canvas) {
        c.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
        val r = putaranVideo
        val w = c.width.toFloat()
        val h = c.height.toFloat()
        val (lebar, tinggi) = if (r % 180 == 0) w to h else h to w
        val k = ((SystemClock.elapsedRealtime() - peralihanMulai).toFloat() / PERALIHAN_MS).coerceIn(0f, 1f)
        val lama = derajatLama
        val beralih = lama >= 0 && k < 1f
        if (beralih) gambarStempel(c, lama, r, lebar, tinggi, ((1f - k) * 255).toInt())
        gambarStempel(c, derajatStempel(), r, lebar, tinggi, if (beralih) (k * 255).toInt() else 255)
    }

    private fun gambarStempel(c: Canvas, t: Int, r: Int, lebar: Float, tinggi: Float, alfa: Int) {
        val (lebarS, tinggiS) = if (t % 180 == 0) lebar to tinggi else tinggi to lebar
        val bmp = (if (tinggiS > lebarS) stempelPotret else stempelLanskap) ?: return
        val m = Matrix()
        m.postRotate((t - r).toFloat())
        val batas = RectF(0f, 0f, lebarS, tinggiS)
        m.mapRect(batas)
        m.postTranslate(-batas.left, -batas.top)
        c.save()
        c.concat(m)
        kertas.alpha = alfa
        c.drawBitmap(bmp, null, Rect(0, 0, lebarS.toInt(), tinggiS.toInt()), kertas)
        c.restore()
    }

    /** Gambar mini video (bingkai awal, JPEG sisi terpanjang [sisi] px) ke [keluaran]. false = gagal. */
    fun gambarMini(video: String, keluaran: String, sisi: Int): Boolean {
        val mmr = MediaMetadataRetriever()
        return try {
            mmr.setDataSource(video)
            val b = mmr.getFrameAtTime(0) ?: return false
            val skala = sisi.toFloat() / maxOf(b.width, b.height)
            val kecil = if (skala < 1f) Bitmap.createScaledBitmap(b, (b.width * skala).toInt(), (b.height * skala).toInt(), true) else b
            File(keluaran).also { it.parentFile?.mkdirs() }.let { f -> FileOutputStream(f).use { kecil.compress(Bitmap.CompressFormat.JPEG, 80, it) } }
            true
        } catch (_: Exception) {
            false
        } finally {
            try { mmr.release() } catch (_: Exception) {}
        }
    }
}
