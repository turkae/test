package com.turkae.nexus.core

import com.turkae.nexus.core.command.AppRef
import com.turkae.nexus.core.command.AutomationRef
import com.turkae.nexus.core.command.CommandParser
import com.turkae.nexus.core.command.TurkishText
import com.turkae.nexus.core.model.DndMode
import com.turkae.nexus.core.model.GlobalNav
import com.turkae.nexus.core.model.RingerMode
import com.turkae.nexus.core.model.ScrollDirection
import com.turkae.nexus.core.model.SettingsPanel
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.VolumeStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CommandParserTest {
    private val apps = listOf(
        AppRef("WhatsApp", "com.whatsapp"),
        AppRef("Chrome", "com.android.chrome"),
        AppRef("Ayarlar", "com.android.settings"),
        AppRef("YouTube Music", "com.google.android.apps.youtube.music"),
        AppRef("Instagram", "com.instagram.android"),
    )
    private val automations = listOf(
        AutomationRef("night", "Gece Modu", listOf("gece")),
        AutomationRef("work", "Çalışma Modu", listOf("ofis")),
        AutomationRef("quick", "Hızlı Telefon Kontrolü", listOf("hızlı kontrol")),
    )
    private val parser = CommandParser(apps, automations)

    private fun steps(cmd: String) = parser.parse(cmd).steps

    @Test fun normalizesTurkish() {
        assertEquals("whatsapp ac", TurkishText.normalize("WhatsApp'ı  Aç"))
        assertEquals("isik", TurkishText.normalize("IŞIK"))
        assertEquals("istanbul", TurkishText.normalize("İSTANBUL"))
    }

    @Test fun opensApp() = assertEquals(listOf(Step.OpenApp("com.whatsapp", "WhatsApp")), steps("WhatsApp'ı aç."))

    @Test fun opensMultiWordApp() =
        assertEquals(listOf(Step.OpenApp("com.google.android.apps.youtube.music", "YouTube Music")), steps("YouTube Music'i başlat"))

    @Test fun startDoesNotBecomeTap() = assertTrue(steps("Instagram'ı başlat").single() is Step.OpenApp)

    @Test fun chromeWithUrlMerges() =
        assertEquals(listOf(Step.OpenUrl("https://example.com", "com.android.chrome")), steps("Chrome'u aç ve example.com'a git"))

    @Test fun runsAutomationByName() = assertEquals(listOf(Step.RunAutomation("work")), steps("Çalışma modumu başlat."))

    @Test fun runsAutomationByKeyword() = assertEquals(listOf(Step.RunAutomation("work")), steps("ofis"))

    @Test fun locationQueries() {
        listOf("Konumu bul", "Konumumu göster", "Neredeyim?", "Konumum nedir").forEach {
            assertEquals(it, listOf<Step>(Step.GetLocation), steps(it))
        }
    }

    @Test fun locationSettingsStillOpenSettings() {
        assertEquals(listOf<Step>(Step.OpenSettings(SettingsPanel.LOCATION)), steps("Konumu aç"))
        assertEquals(listOf<Step>(Step.OpenSettings(SettingsPanel.LOCATION)), steps("Konum ayarlarını aç"))
    }

    @Test fun batteryStatus() = assertEquals(listOf(Step.StatusReport), steps("Pil durumumu kontrol et."))

    @Test fun volumeAbsolute() =
        assertEquals(listOf(Step.SetVolume(VolumeStream.MEDIA, 40)), steps("medya sesini %40 yap"))

    @Test fun volumeRelative() =
        assertEquals(listOf(Step.AdjustVolume(VolumeStream.MEDIA, -20)), steps("sesi kıs"))

    @Test fun alarmVolume() =
        assertEquals(listOf(Step.SetVolume(VolumeStream.ALARM, 80)), steps("alarm sesini 80 yap"))

    @Test fun silentMode() = assertEquals(listOf(Step.SetRingerMode(RingerMode.SILENT)), steps("telefonu sessize al"))

    @Test fun brightnessAndTorch() = assertEquals(
        listOf(Step.SetBrightness(20), Step.SetTorch(true)),
        steps("parlaklığı azalt ve feneri aç"),
    )

    @Test fun torchOff() = assertEquals(listOf(Step.SetTorch(false)), steps("el fenerini kapat"))

    @Test fun dnd() = assertEquals(listOf(Step.SetDnd(DndMode.PRIORITY)), steps("rahatsız etme modunu aç"))

    @Test fun wifiPanel() = assertEquals(listOf(Step.OpenSettings(SettingsPanel.WIFI)), steps("Wi-Fi'yi aç"))

    @Test fun darkTheme() = assertEquals(listOf(Step.OpenSettings(SettingsPanel.DARK_THEME)), steps("karanlık modu aç"))

    @Test fun back() = assertEquals(listOf(Step.GlobalAction(GlobalNav.BACK)), steps("Ekrandaki geri butonuna bas"))

    @Test fun home() = assertEquals(listOf(Step.GlobalAction(GlobalNav.HOME)), steps("ana ekrana dön"))

    @Test fun inputIntoField() = assertEquals(
        listOf(Step.InputText("Merhaba dünya", "arama")),
        steps("arama alanına \"Merhaba dünya\" yaz"),
    )

    @Test fun tapQuoted() = assertEquals(listOf(Step.TapText("Bildirimler", exact = true)), steps("\"Bildirimler\" yazısına dokun"))

    @Test fun tapUnquoted() = assertEquals(listOf(Step.TapText("ayarlar", exact = false)), steps("ayarlar butonuna tıkla"))

    @Test fun scrollAndWait() = assertEquals(
        listOf(Step.Scroll(ScrollDirection.DOWN), Step.Wait(3_000)),
        steps("aşağı kaydır, sonra 3 saniye bekle"),
    )

    @Test fun appPermissions() = assertEquals(
        listOf(Step.OpenAppSettings("com.whatsapp", "WhatsApp")),
        steps("WhatsApp izinlerini göster"),
    )

    @Test fun unknownIsReported() {
        val r = parser.parse("telefonumu gece kullanımına hazırla")
        assertTrue(r.steps.isEmpty())
        assertEquals(listOf("telefonumu gece kullanımına hazırla"), r.unknown)
    }

    @Test fun mixedKnownAndUnknown() {
        val r = parser.parse("sesi kıs ve bana bir şiir oku")
        assertEquals(1, r.steps.size)
        assertEquals(1, r.unknown.size)
    }

    @Test fun stemCandidates() = assertTrue("ayarlar" in TurkishText.stemCandidates("ayarlara"))
}
