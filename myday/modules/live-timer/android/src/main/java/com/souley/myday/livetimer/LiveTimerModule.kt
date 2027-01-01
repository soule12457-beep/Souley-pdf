package com.souley.myday.livetimer

import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LiveTimerModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  /** Les états passent en JSON : ce sont ceux que `LiveTimer` conserve. */
  override fun definition() = ModuleDefinition {
    Name("LiveTimer")
    Events("onChange")

    OnCreate {
      LiveTimer.onChange = { sendEvent("onChange") }
      AppShortcuts.publish(context)
    }
    OnDestroy { LiveTimer.onChange = null }
    OnActivityEntersForeground { LiveTimer.enterApp(context) }
    OnActivityEntersBackground { LiveTimer.leaveApp(context) }

    Function("show") { state: String -> LiveTimer.show(context, TimerState.fromJson(state)) }
    Function("clear") { LiveTimer.clear(context) }
    Function("getChange") { LiveTimer.pendingChange(context)?.toJson() }
    Function("confirmChange") { change: String -> LiveTimer.confirmChange(context, change) }

    /** Compte à rebours dans la barre d'état : absent avant Android 16, et l'utilisateur peut l'interdire. */
    Function("getChipStatus") {
      when {
        Build.VERSION.SDK_INT < 36 -> "unsupported"
        context.getSystemService(NotificationManager::class.java).canPostPromotedNotifications() -> "allowed"
        else -> "blocked"
      }
    }
    Function("openChipSettings") {
      val open = { action: String ->
        context.startActivity(
          Intent(action)
            .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
      }
      try {
        open(Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS)
      } catch (_: ActivityNotFoundException) {
        open(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
      }
    }
  }
}
