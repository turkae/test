package com.turkae.nexus.core.schedule

import com.turkae.nexus.core.model.Trigger
import java.time.LocalTime
import java.time.ZonedDateTime

object Schedule {
    /** Zamanlı tetikleyicinin [now] sonrasındaki ilk çalışma anı. */
    fun nextOccurrence(now: ZonedDateTime, trigger: Trigger.TimeOfDay): ZonedDateTime {
        val time = LocalTime.of(trigger.hour.coerceIn(0, 23), trigger.minute.coerceIn(0, 59))
        for (d in 0L..7L) {
            val date = now.toLocalDate().plusDays(d)
            val candidate = ZonedDateTime.of(date, time, now.zone)
            if (!candidate.isAfter(now)) continue
            if (trigger.days.isEmpty() || candidate.dayOfWeek.value in trigger.days) return candidate
        }
        return ZonedDateTime.of(now.toLocalDate().plusDays(1), time, now.zone)
    }

    fun minuteInRange(minuteOfDay: Int, start: Int, end: Int): Boolean =
        if (start <= end) minuteOfDay in start..end else minuteOfDay >= start || minuteOfDay <= end

    /** Pil eşiği bir önceki ölçümden bu yana geçildi mi. */
    fun batteryCrossed(previous: Int?, current: Int, threshold: Int, below: Boolean): Boolean {
        if (previous == null) return false
        return if (below) previous > threshold && current <= threshold
        else previous < threshold && current >= threshold
    }
}
