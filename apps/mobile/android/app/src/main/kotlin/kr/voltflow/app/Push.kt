package kr.voltflow.app

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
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

/** Firebase shows the notification itself unless the app is on screen; then it arrives here. */
class PushService : FirebaseMessagingService() {
    private val main = Handler(Looper.getMainLooper())

    override fun onNewToken(token: String) {
        main.post { Push.current?.tokenChanged(token) }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val shown = message.notification ?: return
        val alert = message.data["alertId"] ?: return
        Push.createChannel(this)
        val open = Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("alertId", alert)
            .putExtra("vehicleId", message.data["vehicleId"])
        val notification = android.app.Notification.Builder(this, ALERTS)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(getColor(R.color.green))
            .setContentTitle(shown.title)
            .setContentText(shown.body)
            .setStyle(android.app.Notification.BigTextStyle().bigText(shown.body))
            .setAutoCancel(true)
            .setContentIntent(
                PendingIntent.getActivity(this, alert.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE),
            )
            .build()
        // Without the permission Android drops it.
        getSystemService(NotificationManager::class.java).notify(alert, 0, notification)
        main.post { Push.current?.received() }
    }
}
