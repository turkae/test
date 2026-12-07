package com.turkae.uygulamam.automation

import android.content.Context
import com.turkae.nexus.core.model.AccentColor
import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.DndMode
import com.turkae.nexus.core.model.FailurePolicy
import com.turkae.nexus.core.model.RingerMode
import com.turkae.nexus.core.model.SettingsPanel
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode
import com.turkae.nexus.core.model.VolumeStream
import com.turkae.uygulamam.R
import com.turkae.uygulamam.data.newId

/** İlk açılışta eklenen örnek otomasyonlar. Kullanıcı düzenleyebilir veya silebilir. */
object DefaultAutomations {
    private fun n(step: Step, policy: FailurePolicy = FailurePolicy.CONTINUE, condition: Condition? = null, enabled: Boolean = true) =
        StepNode(newId(), step, condition = condition, onFailure = policy, enabled = enabled)

    fun create(context: Context): List<Automation> {
        fun s(id: Int) = context.getString(id)
        return listOf(
            Automation(
                id = newId(),
                name = s(R.string.seed_night_name),
                description = s(R.string.seed_night_desc),
                icon = "moon",
                color = AccentColor.VIOLET,
                favorite = true,
                keywords = listOf("gece"),
                steps = listOf(
                    n(Step.SetVolume(VolumeStream.MEDIA, 15)),
                    n(Step.SetBrightness(12)),
                    n(Step.SetDnd(DndMode.PRIORITY)),
                    n(Step.OpenSettings(SettingsPanel.DARK_THEME), enabled = false),
                    n(Step.StatusReport),
                ),
            ),
            Automation(
                id = newId(),
                name = s(R.string.seed_work_name),
                description = s(R.string.seed_work_desc),
                icon = "work",
                color = AccentColor.BLUE,
                favorite = true,
                keywords = listOf("ofis", "çalışma"),
                steps = listOf(
                    n(Step.SetRingerMode(RingerMode.VIBRATE)),
                    n(Step.SetVolume(VolumeStream.MEDIA, 30)),
                    n(Step.SetBrightness(70)),
                    n(Step.SetDnd(DndMode.OFF)),
                    n(Step.StatusReport),
                ),
            ),
            Automation(
                id = newId(),
                name = s(R.string.seed_quick_name),
                description = s(R.string.seed_quick_desc),
                icon = "speed",
                color = AccentColor.CYAN,
                favorite = true,
                keywords = listOf("hızlı kontrol", "durum"),
                steps = listOf(n(Step.StatusReport, FailurePolicy.STOP)),
            ),
            Automation(
                id = newId(),
                name = s(R.string.seed_net_name),
                description = s(R.string.seed_net_desc),
                icon = "wifi",
                color = AccentColor.GREEN,
                keywords = listOf("internet kontrolü"),
                steps = listOf(
                    n(Step.ShowMessage(s(R.string.seed_net_offline)), condition = Condition.NetworkConnected(false)),
                    n(Step.OpenSettings(SettingsPanel.INTERNET_PANEL), condition = Condition.NetworkConnected(false)),
                    n(Step.StatusReport),
                ),
            ),
            Automation(
                id = newId(),
                name = s(R.string.seed_morning_name),
                description = s(R.string.seed_morning_desc),
                icon = "sun",
                color = AccentColor.ORANGE,
                keywords = listOf("başlangıç", "sabah"),
                steps = listOf(
                    n(Step.SetDnd(DndMode.OFF)),
                    n(Step.SetRingerMode(RingerMode.NORMAL)),
                    n(Step.SetAutoBrightness(true)),
                    n(Step.SetVolume(VolumeStream.MEDIA, 45)),
                    n(Step.ShowMessage(s(R.string.seed_morning_low_battery)), condition = Condition.BatteryBelow(30)),
                    n(Step.StatusReport),
                ),
            ),
        )
    }
}
