package kr.voltflow.app

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

private const val ALERTS = "alerts"
private const val PERMISSION_REQUEST = 4101

/** Later than this the car has driven off with its own navigation. */
private const val ROUTE_VALID_MS = 10 * 60_000L

/** The apps a push may open, by the scheme of their links. */
private val NAVIGATION = mapOf("tmap" to "com.skt.tmap.ku", "nmap" to "com.nhn.android.nmap")

/** The Android side of lib/features/push/push_platform.dart. Tokens are never logged. */
class Push(private val activity: Activity, messenger: BinaryMessenger) : MethodChannel.MethodCallHandler {
    private val channel = MethodChannel(messenger, "kr.voltflow.app/push")
    private val prefs = activity.getSharedPreferences("push", Context.MODE_PRIVATE)
    private var listening = false
    private var waiting: Map<String, String>? = null
    private var asking: MethodChannel.Result? = null

    init {
        channel.setMethodCallHandler(this)
        createChannel(activity)
        current = this
    }

    fun close() {
        channel.setMethodCallHandler(null)
        if (current === this) current = null
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "status" -> result.success(status())
            "ask" -> ask(result)
            "token" -> messaging(result)?.token?.addOnCompleteListener { task ->
                if (task.isSuccessful) prefs.edit().putBoolean("token", true).apply()
                result.success(if (task.isSuccessful) task.result else null)
            }
            "forget" -> forget(result)
            "openSettings" -> {
                activity.startActivity(
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName),
                )
                result.success(null)
            }
            "opensAlone" -> result.success(Settings.canDrawOverlays(activity))
            "askOpenAlone" -> {
                val page = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.fromParts("package", activity.packageName, null))
                try {
                    activity.startActivity(page)
                } catch (_: ActivityNotFoundException) {
                    // Some phones, such as those with little memory, have no such page.
                }
                result.success(null)
            }
            "listen" -> {
                listening = true
                result.success(waiting)
                waiting = null
            }
            else -> result.notImplemented()
        }
    }

    /** Without android/app/google-services.json there is no Firebase and no push. */
    private fun messaging(result: MethodChannel.Result): FirebaseMessaging? {
        if (FirebaseApp.getApps(activity).isEmpty()) {
            result.success(null)
            return null
        }
        return FirebaseMessaging.getInstance()
    }

    private fun status(): String {
        if (FirebaseApp.getApps(activity).isEmpty()) return "unavailable"
        if (activity.getSystemService(NotificationManager::class.java).areNotificationsEnabled()) return "on"
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return "off"
        val granted = activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        // Android shows its own question at most twice. After that only the phone's settings can change it.
        val canAsk = !prefs.getBoolean("asked", false) ||
            activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)
        return if (!granted && canAsk) "ask" else "off"
    }

    private fun ask(result: MethodChannel.Result) {
        if (status() != "ask" || asking != null) return result.success(status())
        asking = result
        activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), PERMISSION_REQUEST)
    }

    fun onPermissionResult(requestCode: Int, grantResults: IntArray) {
        if (requestCode != PERMISSION_REQUEST) return
        // Empty means the question was interrupted, not answered.
        if (grantResults.isNotEmpty()) prefs.edit().putBoolean("asked", true).apply()
        asking?.success(status())
        asking = null
    }

    private fun forget(result: MethodChannel.Result) {
        if (!prefs.getBoolean("token", false)) return result.success(true)
        messaging(result)?.deleteToken()?.addOnCompleteListener { task ->
            if (task.isSuccessful) prefs.edit().putBoolean("token", false).apply()
            result.success(task.isSuccessful)
        }
    }

    fun opened(intent: Intent?) {
        val alert = intent?.getStringExtra("alertId") ?: return
        val data = mapOf("alertId" to alert, "vehicleId" to (intent.getStringExtra("vehicleId") ?: ""))
        if (listening) channel.invokeMethod("opened", data) else waiting = data
    }

    fun tokenChanged(token: String) = channel.invokeMethod("token", token)

    fun received() = channel.invokeMethod("received", null)

    companion object {
        /** Set while the app's screen exists. Used on the main thread only. */
        var current: Push? = null

        fun createChannel(context: Context) = context.getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel(ALERTS, context.getString(R.string.alerts_channel), NotificationManager.IMPORTANCE_HIGH))
    }
}

/** Firebase shows the notification itself unless the app is on screen; then it arrives here. A route always does: it has no notification part. */
class PushService : FirebaseMessagingService() {
    private val main = Handler(Looper.getMainLooper())

    override fun onNewToken(token: String) {
        main.post { Push.current?.tokenChanged(token) }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val alert = message.data["alertId"] ?: return
        message.data["openUrl"]?.let { return route(alert, it, message.data) }
        val shown = message.notification ?: return
        val open = Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("alertId", alert)
            .putExtra("vehicleId", message.data["vehicleId"])
        show(alert, shown.title, shown.body, open)
        main.post { Push.current?.received() }
    }

    /** The car's destination in a navigation app: by itself where the owner allowed it, and with a tap everywhere. */
    private fun route(alert: String, link: String, data: Map<String, String>) {
        val uri = Uri.parse(link)
        val app = NAVIGATION[uri.scheme] ?: return
        val navigate = Intent(Intent.ACTION_VIEW, uri).setPackage(app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val installed = navigate.resolveActivity(packageManager) != null
        val open = if (installed) {
            navigate
        } else {
            Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$app")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        // Also when it opens by itself, because some phones block that without a word.
        show(alert, data["title"], data["body"], open, ROUTE_VALID_MS)
        val inUse = getSystemService(PowerManager::class.java).isInteractive && !getSystemService(KeyguardManager::class.java).isKeyguardLocked
        if (!installed || !inUse || !Settings.canDrawOverlays(this)) return
        try {
            startActivity(navigate)
        } catch (_: ActivityNotFoundException) {
            // The notification is there.
        } catch (_: SecurityException) {
            // The same.
        }
    }

    private fun show(alert: String, title: String?, body: String?, open: Intent, validMs: Long? = null) {
        Push.createChannel(this)
        val notification = android.app.Notification.Builder(this, ALERTS)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(getColor(R.color.green))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(android.app.Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(
                PendingIntent.getActivity(this, alert.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE),
            )
        if (validMs != null) notification.setTimeoutAfter(validMs)
        // Without the permission Android drops it.
        getSystemService(NotificationManager::class.java).notify(alert, 0, notification.build())
    }
}
