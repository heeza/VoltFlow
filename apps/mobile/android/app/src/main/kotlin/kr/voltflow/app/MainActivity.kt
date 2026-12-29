package kr.voltflow.app

import android.content.Intent
import android.os.Bundle
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/** Receives text shared from map apps and hands it to ShareIntent in Dart. Push.kt does the same for a tapped notification. */
class MainActivity : FlutterActivity() {
    private var channel: MethodChannel? = null
    private var waiting: String? = null
    private var push: Push? = null
    private var photos: Photos? = null
    private var fresh = false

    override fun onCreate(savedInstanceState: Bundle?) {
        // A recreated activity still holds the old intent; it was handled before.
        fresh = savedInstanceState == null
        if (fresh) waiting = sharedText(intent)
        super.onCreate(savedInstanceState)
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "kr.voltflow.app/share").apply {
            setMethodCallHandler { call, result ->
                if (call.method == "take") {
                    result.success(waiting)
                    waiting = null
                } else {
                    result.notImplemented()
                }
            }
        }
        push = Push(this, flutterEngine.dartExecutor.binaryMessenger).also { if (fresh) it.opened(intent) }
        photos = Photos(this, flutterEngine.dartExecutor.binaryMessenger)
    }

    override fun cleanUpFlutterEngine(flutterEngine: FlutterEngine) {
        push?.close()
        push = null
        photos?.close()
        photos = null
        super.cleanUpFlutterEngine(flutterEngine)
    }

    @Deprecated("FlutterActivity is no ComponentActivity, so there is no newer way")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        photos?.onActivityResult(requestCode, if (resultCode == RESULT_OK) data else null)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        push?.onPermissionResult(requestCode, grantResults)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        push?.opened(intent)
        val text = sharedText(intent) ?: return
        channel?.invokeMethod("shared", text)
    }

    private fun sharedText(intent: Intent?): String? =
        if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain") {
            intent.getStringExtra(Intent.EXTRA_TEXT)?.take(2000)
        } else {
            null
        }
}
