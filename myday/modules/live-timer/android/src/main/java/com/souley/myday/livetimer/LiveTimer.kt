package com.souley.myday.livetimer

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import androidx.core.content.edit

/**
 * Minuteur visible hors de l'application : sa notification, l'alarme de fin et la commande pause / reprise.
 * Tout fonctionne même si Android a fermé l'application ; la base de données est mise à jour à sa réouverture.
 */
internal object LiveTimer {
  private const val STATE = "state"
  private const val CHANGE = "change"

  /** Fin constatée par l'application avant que l'alarme n'ait sonné : l'utilisateur est prévenu quand même. */
  private const val LATE_MS = 60_000L

  /** Prévient l'application, si elle est en mémoire, que la notification a changé ou terminé le minuteur. */
  @Volatile
  var onChange: (() -> Unit)? = null

  /** Vrai tant que l'application est à l'écran : elle montre déjà le minuteur, la notification serait de trop. */
  private var inApp = false

  /** Vrai une fois l'état pris en compte par ce processus : inutile de refaire l'affichage à l'identique. */
  private var synced = false

  private fun prefs(context: Context): SharedPreferences =
    context.getSharedPreferences("live_timer", Context.MODE_PRIVATE)

  private fun read(context: Context, key: String): TimerState? =
    prefs(context).getString(key, null)?.let { runCatching { TimerState.fromJson(it) }.getOrNull() }

  /** Pause ou reprise faite depuis la notification et pas encore enregistrée par l'application. */
  @Synchronized
  fun pendingChange(context: Context): TimerState? = read(context, CHANGE)

  /** L'application a enregistré `change`. Une commande arrivée entre-temps reste à traiter. */
  @Synchronized
  fun confirmChange(context: Context, change: String) {
    if (prefs(context).getString(CHANGE, null) == change) prefs(context).edit(commit = true) { remove(CHANGE) }
  }

  /** L'application donne l'état du minuteur. */
  @Synchronized
  fun show(context: Context, next: TimerState) {
    // La notification en sait plus que l'application : elle attend que celle-ci ait enregistré la commande.
    if (read(context, CHANGE)?.startedAt == next.startedAt) return
    val end = next.endsAt
    if (end != null && end <= System.currentTimeMillis()) return
    if (synced && read(context, STATE) == next) return
    display(context, next)
  }

  /** L'application revient à l'écran : ses notifications n'ont plus d'utilité. */
  @Synchronized
  fun enterApp(context: Context) {
    inApp = true
    TimerNotification.cancelLive(context)
    TimerNotification.cancelEnd(context)
  }

  /** L'application quitte l'écran, ou l'écran s'éteint. */
  @Synchronized
  fun leaveApp(context: Context) {
    inApp = false
    val state = read(context, STATE) ?: return
    if (state.endsAt?.let { it <= System.currentTimeMillis() } == true) finish(context)
    else TimerNotification.postLive(context, state)
  }

  /** Plus de minuteur : arrêté par l'utilisateur, ou arrivé à son terme. */
  @Synchronized
  fun clear(context: Context) {
    val state = read(context, STATE) ?: return
    val late = state.endsAt?.let { System.currentTimeMillis() - it }
    if (late != null && late in 0..LATE_MS) finish(context) else remove(context)
  }

  /** Commande reçue de la notification. */
  @Synchronized
  fun toggle(context: Context, startedAt: Long, pause: Boolean) {
    val state = read(context, STATE) ?: return
    val now = System.currentTimeMillis()
    // Bouton d'une ancienne notification, ou appuyé deux fois.
    if (state.startedAt != startedAt || pause == (state.runningSince == null)) return
    if (state.endsAt?.let { it <= now } == true) return finish(context)
    val next = if (pause) state.paused(now) else state.resumed(now)
    prefs(context).edit(commit = true) { putString(CHANGE, next.toJson()) }
    display(context, next)
    onChange?.invoke()
  }

  /** L'alarme de fin a sonné, ou l'application a constaté la fin. */
  @Synchronized
  fun finish(context: Context) {
    val state = read(context, STATE) ?: return
    val end = state.endsAt ?: return
    if (System.currentTimeMillis() < end) return schedule(context, state)
    remove(context)
    // À l'écran, l'application donne elle-même le signal de fin.
    if (!inApp) TimerNotification.postEnd(context, state)
    onChange?.invoke()
  }

  /** Après un redémarrage ou une mise à jour, Android a oublié la notification et l'alarme. */
  @Synchronized
  fun restore(context: Context) {
    val state = read(context, STATE) ?: return
    if (state.endsAt?.let { it <= System.currentTimeMillis() } == true) finish(context) else display(context, state)
  }

  private fun display(context: Context, state: TimerState) {
    prefs(context).edit(commit = true) { putString(STATE, state.toJson()) }
    schedule(context, state)
    if (!inApp) TimerNotification.postLive(context, state)
    synced = true
  }

  private fun remove(context: Context) {
    prefs(context).edit(commit = true) { remove(STATE) }
    alarms(context).cancel(endIntent(context))
    TimerNotification.cancelLive(context)
    synced = false
  }

  private fun schedule(context: Context, state: TimerState) {
    val alarms = alarms(context)
    val end = state.endsAt ?: return alarms.cancel(endIntent(context))
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()
    if (exact) {
      alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, endIntent(context))
    } else {
      alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, endIntent(context))
    }
  }

  private fun alarms(context: Context) = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun endIntent(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      0,
      Intent(context, LiveTimerReceiver::class.java).setAction(LiveTimerReceiver.END),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}
