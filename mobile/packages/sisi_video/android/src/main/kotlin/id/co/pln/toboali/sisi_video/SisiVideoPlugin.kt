// Video menu Kamera (25 Nov 2026): kanal "sisi/video" (perintah), "sisi/video/peristiwa" (rekam mulai / status / selesai), dan
// PlatformView "sisi/video_pratinjau" (PreviewView CameraX yang ditanam di layar Kamera Flutter). Logika kamera: PerekamVideo.
package id.co.pln.toboali.sisi_video

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.os.Handler
import android.os.Looper
import android.view.View
import androidx.camera.view.PreviewView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import io.flutter.embedding.engine.plugins.FlutterPlugin
import io.flutter.embedding.engine.plugins.activity.ActivityAware
import io.flutter.embedding.engine.plugins.activity.ActivityPluginBinding
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugin.common.PluginRegistry
import io.flutter.plugin.common.StandardMessageCodec
import io.flutter.plugin.platform.PlatformView
import io.flutter.plugin.platform.PlatformViewFactory
import java.util.concurrent.Executors

class SisiVideoPlugin : FlutterPlugin, MethodChannel.MethodCallHandler, ActivityAware, PluginRegistry.RequestPermissionsResultListener {
    private var kanal: MethodChannel? = null
    private var aliran: EventChannel? = null
    private var penerima: EventChannel.EventSink? = null
    private var activity: Activity? = null
    private var binding: ActivityPluginBinding? = null
    private var perekam: PerekamVideo? = null
    private var tungguIzin: MethodChannel.Result? = null
    private val kerjaBelakang = Executors.newSingleThreadExecutor()
    private val utama = Handler(Looper.getMainLooper())

    private companion object {
        const val KODE_IZIN = 4118
    }

    override fun onAttachedToEngine(b: FlutterPlugin.FlutterPluginBinding) {
        val p = PerekamVideo(b.applicationContext) { m -> penerima?.success(m) }
        perekam = p
        kanal = MethodChannel(b.binaryMessenger, "sisi/video").also { it.setMethodCallHandler(this) }
        aliran = EventChannel(b.binaryMessenger, "sisi/video/peristiwa").also {
            it.setStreamHandler(object : EventChannel.StreamHandler {
                override fun onListen(args: Any?, sink: EventChannel.EventSink?) { penerima = sink }
                override fun onCancel(args: Any?) { penerima = null }
            })
        }
        b.platformViewRegistry.registerViewFactory("sisi/video_pratinjau", object : PlatformViewFactory(StandardMessageCodec.INSTANCE) {
            override fun create(context: Context, viewId: Int, args: Any?): PlatformView {
                // TextureView (COMPATIBLE): bisa diputar / dipotong oleh tampilan Flutter. FILL_CENTER: kotak Flutter sudah serasio video (16:9).
                val pv = PreviewView(context).apply {
                    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                    scaleType = PreviewView.ScaleType.FILL_CENTER
                }
                p.tampilan = pv
                return object : PlatformView {
                    override fun getView(): View = pv
                    override fun dispose() { if (p.tampilan === pv) p.tampilan = null }
                }
            }
        })
    }

    override fun onDetachedFromEngine(b: FlutterPlugin.FlutterPluginBinding) {
        perekam?.tutup {}
        kanal?.setMethodCallHandler(null)
        aliran?.setStreamHandler(null)
        kanal = null
        aliran = null
        perekam = null
    }

    override fun onAttachedToActivity(b: ActivityPluginBinding) {
        activity = b.activity
        binding = b
        b.addRequestPermissionsResultListener(this)
    }

    override fun onDetachedFromActivityForConfigChanges() = onDetachedFromActivity()
    override fun onReattachedToActivityForConfigChanges(b: ActivityPluginBinding) = onAttachedToActivity(b)
    override fun onDetachedFromActivity() {
        binding?.removeRequestPermissionsResultListener(this)
        binding = null
        activity = null
    }

    override fun onRequestPermissionsResult(kode: Int, izin: Array<out String>, hasil: IntArray): Boolean {
        if (kode != KODE_IZIN) return false
        tungguIzin?.success(hasil.isNotEmpty() && hasil[0] == PackageManager.PERMISSION_GRANTED)
        tungguIzin = null
        return true
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        val p = perekam ?: return result.error("TIDAK_SIAP", "Perekam belum siap", null)
        when (call.method) {
            "izinMikrofon" -> {
                val a = activity
                when {
                    a == null -> result.success(false)
                    ContextCompat.checkSelfPermission(a, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED -> result.success(true)
                    tungguIzin != null -> result.success(false)
                    else -> {
                        tungguIzin = result
                        ActivityCompat.requestPermissions(a, arrayOf(Manifest.permission.RECORD_AUDIO), KODE_IZIN)
                    }
                }
            }
            "buka" -> p.buka { result.success(it) }
            "tutup" -> p.tutup { result.success(null) }
            "zoom" -> {
                p.zoom((call.argument<Double>("rasio") ?: 1.0).toFloat())
                result.success(null)
            }
            "senter" -> result.success(p.senter(call.argument<Boolean>("nyala") == true))
            "arah" -> {
                p.arah(call.argument<Int>("putaran") ?: 0)
                result.success(null)
            }
            "stempel" -> {
                p.stempel(call.argument<ByteArray>("potret"), call.argument<ByteArray>("lanskap"))
                result.success(null)
            }
            "mulai" -> {
                val path = call.argument<String>("path") ?: return result.error("ARGUMEN", "path kosong", null)
                result.success(p.mulai(path, call.argument<Boolean>("suara") == true, (call.argument<Number>("batasMs") ?: 300_000).toLong()))
            }
            "berhenti" -> {
                p.berhenti()
                result.success(null)
            }
            "gambarMini" -> {
                val video = call.argument<String>("video")
                val keluaran = call.argument<String>("keluaran")
                val sisi = call.argument<Int>("sisi") ?: 320
                if (video == null || keluaran == null) return result.error("ARGUMEN", "path kosong", null)
                kerjaBelakang.execute {
                    val ok = p.gambarMini(video, keluaran, sisi)
                    utama.post { result.success(ok) }
                }
            }
            else -> result.notImplemented()
        }
    }
}
