package com.masrafy.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.os.Bundle
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterFragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        createPushChannel()
    }

    /// The channel Firebase pushes land on (v37.12.0, `push_channel_id` — the manifest's FCM
    /// default). High importance so a push drops down as a banner. Created on every launch:
    /// the call is a no-op once it exists, and it renames the channel when the phone's language
    /// changes. A push that arrives before the first launch has no token to arrive on.
    private fun createPushChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            getString(R.string.push_channel_id),
            getString(R.string.push_channel_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply { description = getString(R.string.push_channel_description) }
        getSystemService(NotificationManager::class.java)?.createNotificationChannel(channel)
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "masrafy/dev_host")
            .setMethodCallHandler { call, result ->
                if (call.method == "resolve") result.success(devHost()) else result.notImplemented()
            }
    }

    /// Host the dev backend is reached at: the emulator's alias for the build
    /// machine, else the build machine's LAN address baked in by the debug
    /// build (`dev_host_ip`, absent from release builds → null).
    private fun devHost(): String? {
        if (isEmulator()) return "10.0.2.2"
        val id = resources.getIdentifier("dev_host_ip", "string", packageName)
        if (id == 0) return null
        return getString(id).ifBlank { null }
    }

    private fun isEmulator(): Boolean =
        Build.HARDWARE == "ranchu" || Build.HARDWARE == "goldfish" ||
            Build.FINGERPRINT.startsWith("generic") || Build.PRODUCT.contains("sdk")
}
