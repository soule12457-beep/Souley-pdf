package com.souley.myday.livetimer

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat

/** Raccourcis proposés en maintenant l'icône de MyDay : chacun ouvre directement le bon écran. */
internal object AppShortcuts {
  fun publish(context: Context) {
    val shortcut = { id: String, label: String, icon: Int, url: String ->
      ShortcutInfoCompat.Builder(context, id)
        .setShortLabel(label)
        .setIcon(IconCompat.createWithResource(context, icon))
        .setIntent(Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(context.packageName))
        .build()
    }
    try {
      ShortcutManagerCompat.setDynamicShortcuts(
        context,
        listOf(
          shortcut("task", "Nouvelle tâche", R.drawable.shortcut_task, "myday:///quick-add?day=today"),
          shortcut("event", "Nouvel événement", R.drawable.shortcut_event, "myday:///quick-add?day=today&kind=event"),
          shortcut("focus", "Focus", R.drawable.shortcut_focus, "myday:///focus"),
        ),
      )
    } catch (error: RuntimeException) {
      // Certains lanceurs refusent les raccourcis : l'application s'en passe.
      Log.w("MyDay", "Raccourcis non publiés", error)
    }
  }
}
