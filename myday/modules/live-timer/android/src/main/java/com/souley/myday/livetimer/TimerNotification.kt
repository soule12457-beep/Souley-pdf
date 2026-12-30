package com.souley.myday.livetimer

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.format.DateUtils
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Aspect des deux notifications du minuteur. Sans autorisation, Android les ignore sans erreur. */
@SuppressLint("MissingPermission")
internal object TimerNotification {
  private const val LIVE_ID = 7001
  private const val END_ID = 7002
  private const val LIVE_CHANNEL = "minuteur"
  private const val COLOR = 0xFF6C55E0.toInt()

  /** Durée d'affichage après la fin, si l'alarme tarde. */
  private const val LINGER_MS = 2_000L

  /**
   * Samsung (One UI 8.5 et plus) n'affiche les notifications en direct d'Android que pour les applications
   * de sa liste, sauf si elles portent cette clé. Les autres téléphones l'ignorent.
   */
  private const val SAMSUNG_LIVE = "android.ongoingActivityNoti.automation"

  fun postLive(context: Context, state: TimerState) {
    val manager = NotificationManagerCompat.from(context)
    // Importance normale mais sans son : une notification « silencieuse » peut être masquée sur l'écran verrouillé.
    manager.createNotificationChannel(
      NotificationChannelCompat.Builder(LIVE_CHANNEL, NotificationManagerCompat.IMPORTANCE_DEFAULT)
        .setName("Minuteur Focus en cours")
        .setDescription("Temps restant et bouton pause, hors de l'application")
        .setSound(null, null)
        .setVibrationEnabled(false)
        .setShowBadge(false)
        .build(),
    )
    manager.notify(LIVE_ID, live(context, state))
  }

  fun cancelLive(context: Context) = NotificationManagerCompat.from(context).cancel(LIVE_ID)

  private fun live(context: Context, state: TimerState): Notification {
    val now = System.currentTimeMillis()
    val end = state.endsAt
    val running = state.runningSince != null
    val builder =
      NotificationCompat.Builder(context, LIVE_CHANNEL)
        .setSmallIcon(R.drawable.live_timer_icon)
        .setColor(COLOR)
        .setContentTitle(
          when {
            state.isBreak -> if (running) "Pause" else "Pause suspendue"
            else -> if (running) "Concentration" else "Concentration en pause"
          },
        )
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setContentIntent(openFocus(context))
        .addAction(toggleAction(context, state.startedAt, pause = running))
        // Compte à rebours dans la barre d'état et sur l'écran verrouillé, à partir d'Android 16.
        .setRequestPromotedOngoing(true)
        .addExtras(Bundle().apply { putBoolean(SAMSUNG_LIVE, true) })
    if (running) {
      // Android fait avancer le temps lui-même : rien ne tourne dans l'application.
      builder
        .setContentText(if (end != null) "Fin à ${clockTime(end)}" else "Sans limite")
        .setWhen(end ?: (now - state.elapsedMs(now)))
        .setShowWhen(true)
        .setUsesChronometer(true)
        .setChronometerCountDown(end != null)
      if (end != null) builder.setTimeoutAfter(maxOf(1, end - now) + LINGER_MS)
    } else {
      val elapsed = state.elapsedMs(now)
      // Arrondi vers le haut du temps restant, comme dans l'application.
      val seconds = if (state.plannedMs != null) (state.plannedMs - elapsed + 999) / 1000 else elapsed / 1000
      val clock = DateUtils.formatElapsedTime(seconds)
      builder
        .setContentText(if (state.plannedMs != null) "Reste $clock" else clock)
        .setShowWhen(false)
        .setShortCriticalText(clock)
    }
    return builder.build()
  }

  fun postEnd(context: Context, state: TimerState) {
    val notification =
      NotificationCompat.Builder(context, if (state.chime) "focus" else "focus-discret")
        .setSmallIcon(R.drawable.live_timer_icon)
        .setColor(COLOR)
        .setContentTitle(if (state.isBreak) "Pause terminée" else "Session Focus terminée")
        .setContentText(if (state.isBreak) "Prêt pour une nouvelle session ?" else "Bravo ! Prends une pause.")
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        // Sans effet à partir d'Android 8, où le canal décide.
        .setDefaults(if (state.chime) NotificationCompat.DEFAULT_ALL else NotificationCompat.DEFAULT_VIBRATE)
        .setAutoCancel(true)
        .setContentIntent(openFocus(context))
        // À l'écran, l'application donne elle-même le signal de fin.
        .setSilent(isOnScreen())
        .build()
    NotificationManagerCompat.from(context).notify(END_ID, notification)
  }

  private fun isOnScreen(): Boolean {
    val process = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(process)
    return process.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  private fun clockTime(at: Long) = SimpleDateFormat("HH:mm", Locale.FRANCE).format(Date(at))

  private fun toggleAction(context: Context, startedAt: Long, pause: Boolean): NotificationCompat.Action {
    val intent =
      Intent(context, LiveTimerReceiver::class.java)
        .setAction(if (pause) LiveTimerReceiver.PAUSE else LiveTimerReceiver.RESUME)
        .putExtra(LiveTimerReceiver.STARTED_AT, startedAt)
    val pending =
      PendingIntent.getBroadcast(
        context,
        0,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    return NotificationCompat.Action.Builder(
      if (pause) R.drawable.live_timer_pause else R.drawable.live_timer_play,
      if (pause) "Pause" else "Reprendre",
      pending,
    ).build()
  }

  private fun openFocus(context: Context): PendingIntent =
    PendingIntent.getActivity(
      context,
      0,
      Intent(Intent.ACTION_VIEW, Uri.parse("myday:///focus")).setPackage(context.packageName),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}
