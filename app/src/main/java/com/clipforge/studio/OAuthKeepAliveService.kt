package com.clipforge.studio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

/**
 * Lightweight foreground keep-alive strictly during browser OAuth login so
 * Android/OEM battery freezers do not suspend the 127.0.0.1 callback listener.
 */
class OAuthKeepAliveService : Service() {

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureNotificationChannel()
        val notif = Notification.Builder(this, CHANNEL_ID)
            .setContentTitle("ClipForge Studio")
            .setContentText("Completing Google OAuth sign-in…")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE)
        } else {
            startForeground(NOTIF_ID, notif)
        }
        return START_NOT_STICKY
    }

    override fun onTimeout(startId: Int) {
        stopSelf()
    }

    private fun ensureNotificationChannel() {
        val mgr = getSystemService(NotificationManager::class.java) ?: return
        if (mgr.getNotificationChannel(CHANNEL_ID) == null) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Google OAuth Sign-In",
                NotificationManager.IMPORTANCE_LOW
            )
            ch.description = "Keeps local OAuth callback responsive while signing in."
            mgr.createNotificationChannel(ch)
        }
    }

    companion object {
        private const val CHANNEL_ID = "clipforge_oauth_keepalive"
        private const val NOTIF_ID = 9102

        fun start(context: Context) {
            try {
                context.startForegroundService(Intent(context, OAuthKeepAliveService::class.java))
            } catch (_: Throwable) {}
        }

        fun stop(context: Context) {
            try {
                context.stopService(Intent(context, OAuthKeepAliveService::class.java))
            } catch (_: Throwable) {}
        }
    }
}
