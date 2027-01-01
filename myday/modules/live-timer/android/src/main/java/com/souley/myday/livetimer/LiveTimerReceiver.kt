package com.souley.myday.livetimer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper

/** Reçoit les boutons de la notification, l'alarme de fin et le redémarrage du téléphone. */
class LiveTimerReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val app = context.applicationContext
    when (intent.action) {
      PAUSE, RESUME -> LiveTimer.toggle(app, intent.getLongExtra(STARTED_AT, 0), pause = intent.action == PAUSE)
      END -> LiveTimer.finish(app)
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> LiveTimer.restore(app)
    }
    if (LiveTimer.onChange == null) return
    // L'application est en mémoire : ce délai l'empêche d'être figée avant d'avoir enregistré le changement.
    val result = goAsync()
    Handler(Looper.getMainLooper()).postDelayed({ result.finish() }, SAVE_MS)
  }

  internal companion object {
    const val PAUSE = "com.souley.myday.livetimer.PAUSE"
    const val RESUME = "com.souley.myday.livetimer.RESUME"
    const val END = "com.souley.myday.livetimer.END"
    const val STARTED_AT = "startedAt"
    private const val SAVE_MS = 3_000L
  }
}
