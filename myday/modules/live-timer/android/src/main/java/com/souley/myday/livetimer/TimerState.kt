package com.souley.myday.livetimer

import org.json.JSONObject

/** Copie du minuteur Focus tenue par Android : elle suffit à l'afficher et à le terminer sans l'application. */
internal data class TimerState(
  /** Instant de départ, qui identifie la session. */
  val startedAt: Long,
  val isBreak: Boolean,
  /** Durée prévue, ou null en mode libre. */
  val plannedMs: Long?,
  /** Instant de la dernière reprise, ou null en pause. */
  val runningSince: Long?,
  val accumulatedMs: Long,
  /** Signal sonore à la fin. */
  val chime: Boolean,
) {
  /** Instant prévu de la fin, ou null en pause et en mode libre. */
  val endsAt: Long?
    get() = if (plannedMs == null || runningSince == null) null else runningSince + plannedMs - accumulatedMs

  fun elapsedMs(now: Long): Long {
    val total = accumulatedMs + if (runningSince == null) 0 else maxOf(0, now - runningSince)
    return if (plannedMs == null) total else minOf(total, plannedMs)
  }

  fun paused(now: Long) = copy(accumulatedMs = elapsedMs(now), runningSince = null)

  fun resumed(now: Long) = if (runningSince == null) copy(runningSince = now) else this

  fun toJson(): String =
    JSONObject()
      .put("startedAt", startedAt)
      .put("isBreak", isBreak)
      .put("plannedMs", plannedMs ?: JSONObject.NULL)
      .put("runningSince", runningSince ?: JSONObject.NULL)
      .put("accumulatedMs", accumulatedMs)
      .put("chime", chime)
      .toString()

  companion object {
    fun fromJson(text: String): TimerState {
      val json = JSONObject(text)
      fun optional(key: String) = if (json.isNull(key)) null else json.getLong(key)
      return TimerState(
        startedAt = json.getLong("startedAt"),
        isBreak = json.getBoolean("isBreak"),
        plannedMs = optional("plannedMs"),
        runningSince = optional("runningSince"),
        accumulatedMs = json.getLong("accumulatedMs"),
        chime = json.getBoolean("chime"),
      )
    }
  }
}
