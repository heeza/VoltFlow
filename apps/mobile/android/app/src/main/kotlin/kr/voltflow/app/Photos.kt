package kr.voltflow.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ColorSpace
import android.graphics.Matrix
import android.location.Geocoder
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.io.IOException
import java.text.ParseException
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors
import kotlin.math.max

private const val PICK_REQUEST = 4201
private const val OPEN_REQUEST = 4202
private const val MOST_PHOTOS = 100
private const val LONG_SIDE = 1800

/**
 * The Android side of lib/features/diary/phone_photos.dart. The system's pickers hand over only what the owner taps, so
 * the app asks for no permission.
 */
class Photos(private val activity: Activity, messenger: BinaryMessenger) : MethodChannel.MethodCallHandler {
    private val channel = MethodChannel(messenger, "kr.voltflow.app/photos")
    private val work = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var picking: MethodChannel.Result? = null
    private var opening: MethodChannel.Result? = null

    init {
        channel.setMethodCallHandler(this)
    }

    fun close() {
        channel.setMethodCallHandler(null)
        work.shutdown()
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "folder" -> result.success(activity.filesDir.path)
            "pick" -> pick(result)
            "save" -> later(result) { save(Uri.parse(call.argument<String>("ref")), File(call.argument<String>("path")!!)) }
            "open" -> open(result)
            "name" -> later(result) { name(call.argument<Double>("lat")!!, call.argument<Double>("lng")!!, call.argument<String>("language")!!) }
            else -> result.notImplemented()
        }
    }

    private fun later(result: MethodChannel.Result, job: () -> Any?) = work.execute {
        val answer = runCatching(job)
        // A job without an answer returns Unit, which the channel can't carry: sending it would end the app.
        main.post { answer.fold({ result.success(it.takeIf { it != Unit }) }) { result.error("failed", it.javaClass.simpleName, null) } }
    }

    private fun pick(result: MethodChannel.Result) {
        picking?.success(emptyList<Any>())
        picking = result
        val intent = if (Build.VERSION.SDK_INT >= 33) {
            Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*")
                .putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, minOf(MOST_PHOTOS, MediaStore.getPickImagesMaxLimit()))
        } else {
            Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        }
        start(intent, PICK_REQUEST) { picking = null }
    }

    private fun open(result: MethodChannel.Result) {
        opening?.success(null)
        opening = result
        // Drives and file managers disagree about the type of a zip, so the app looks at the content instead.
        start(Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE), OPEN_REQUEST) { opening = null }
    }

    private fun start(intent: Intent, request: Int, forget: () -> Unit) {
        try {
            @Suppress("DEPRECATION")
            activity.startActivityForResult(intent, request)
        } catch (_: ActivityNotFoundException) {
            (picking.takeIf { request == PICK_REQUEST } ?: opening)?.error("failed", "no picker", null)
            forget()
        }
    }

    fun onActivityResult(request: Int, data: Intent?) {
        when (request) {
            PICK_REQUEST -> {
                val result = picking ?: return
                picking = null
                val clip = data?.clipData
                val chosen = if (clip != null) List(clip.itemCount) { clip.getItemAt(it).uri } else listOfNotNull(data?.data)
                later(result) { chosen.map { mapOf("ref" to it.toString(), "taken" to taken(it)) } }
            }
            OPEN_REQUEST -> {
                val result = opening ?: return
                opening = null
                val uri = data?.data ?: return result.success(null)
                later(result) {
                    val copy = File.createTempFile("diary", ".zip", activity.cacheDir)
                    input(uri).use { from -> copy.outputStream().use { from.copyTo(it) } }
                    copy.path
                }
            }
        }
    }

    private fun input(uri: Uri) = activity.contentResolver.openInputStream(uri) ?: throw IOException("no stream")

    private fun exif(uri: Uri): ExifInterface? = runCatching { input(uri).use { ExifInterface(it) } }.getOrNull()

    /** Milliseconds since 1970. A camera writes local time, and newer ones the offset too. */
    private fun taken(uri: Uri): Long? {
        val exif = exif(uri)
        val written = exif?.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL)
        val offset = exif?.getAttribute("OffsetTimeOriginal")?.trim()
        if (written != null && offset != null && Regex("[+-]\\d\\d:\\d\\d").matches(offset)) {
            time(written, TimeZone.getTimeZone("GMT$offset"))?.let { return it }
        }
        // The photo's own time comes first: for a photo that was sent or copied, the picker may name the time of the file.
        return written?.let { time(it, TimeZone.getDefault()) } ?: known(uri)
    }

    private fun time(text: String, zone: TimeZone): Long? = try {
        SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US).apply { timeZone = zone }.parse(text)?.time?.takeIf { it > 0 }
    } catch (_: ParseException) {
        null
    }

    private fun known(uri: Uri): Long? = runCatching {
        activity.contentResolver.query(uri, arrayOf("datetaken"), null, null, null)?.use {
            if (it.moveToFirst() && !it.isNull(0)) it.getLong(0).takeIf { ms -> ms > 0 } else null
        }
    }.getOrNull()

    /** A new file holds only the picture: the place it was taken and the camera's other notes stay behind. */
    private fun save(uri: Uri, to: File) {
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        input(uri).use { BitmapFactory.decodeStream(it, null, size) }
        val long = max(size.outWidth, size.outHeight)
        if (long <= 0) throw IOException("not a picture")
        val options = BitmapFactory.Options().apply {
            inSampleSize = Integer.highestOneBit(max(1, long / LONG_SIDE))
            if (Build.VERSION.SDK_INT >= 26) inPreferredColorSpace = ColorSpace.get(ColorSpace.Named.SRGB)
        }
        val raw = input(uri).use { BitmapFactory.decodeStream(it, null, options) } ?: throw IOException("not a picture")
        val scale = minOf(1f, LONG_SIDE / max(raw.width, raw.height).toFloat())
        val turn = Matrix().apply {
            postScale(scale, scale)
            when (exif(uri)?.getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) {
                2 -> postScale(-1f, 1f)
                3 -> postRotate(180f)
                4 -> postScale(1f, -1f)
                5 -> { postRotate(90f); postScale(-1f, 1f) }
                6 -> postRotate(90f)
                7 -> { postRotate(270f); postScale(-1f, 1f) }
                8 -> postRotate(270f)
            }
        }
        val upright = if (turn.isIdentity) raw else Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, turn, true)
        to.outputStream().use { if (!upright.compress(Bitmap.CompressFormat.JPEG, 85, it)) throw IOException("not written") }
        if (upright !== raw) upright.recycle()
        raw.recycle()
    }

    private fun name(lat: Double, lng: Double, language: String): Map<String, String?> {
        if (!Geocoder.isPresent()) return emptyMap()
        @Suppress("DEPRECATION")
        val found = Geocoder(activity, Locale.forLanguageTag(language)).getFromLocation(lat, lng, 5).orEmpty()
        fun first(part: (android.location.Address) -> String?) = found.firstNotNullOfOrNull { a -> part(a)?.takeIf(String::isNotBlank) }
        return mapOf(
            "city" to (first { it.locality } ?: first { it.subAdminArea } ?: first { it.adminArea }),
            "spot" to (first { it.subLocality } ?: first { it.thoroughfare }),
        )
    }
}
