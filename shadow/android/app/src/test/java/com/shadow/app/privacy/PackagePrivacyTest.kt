package com.shadow.app.privacy

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Aşama 9 sözleşme testleri: Android paketinde admin kodu/yetkisi ve hassas veri izinleri BULUNMAZ.
 * Gradle birim testlerinin çalışma dizini `app` modülüdür.
 */
class PackagePrivacyTest {
    private val root: File = generateSequence(File("").absoluteFile) { it.parentFile }.firstOrNull { File(it, "src/main").isDirectory } ?: error("src/main bulunamadı")
    private val sources: List<File> get() = File(root, "src/main/java").walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()

    @Test fun `kaynak agaci bulunur`() { assertTrue(sources.size > 30) }

    @Test fun `android kaynaklarinda admin koleksiyonlari ve yonetim kodu yoktur`() {
        val forbidden = listOf("admin_allowlist", "admin_audit_logs", "sender_bans", "security_events", "analytics_daily", "SUPER ADMIN", "adminLogin", "isAdminUid")
        sources.forEach { f -> val t = f.readText(); forbidden.forEach { k -> assertFalse("${f.name} içinde '$k' var", t.contains(k)) } }
    }

    @Test fun `admin_settings yalnizca herkese acik public belgesi okunur`() {
        sources.forEach { f ->
            Regex("""admin_settings[^\n]*""").findAll(f.readText()).forEach { m ->
                assertTrue("${f.name}: ${m.value}", m.value.contains("public") || m.value.startsWith("admin_settings/public"))
            }
        }
    }

    @Test fun `manifest konum telefon durumu reklam kimligi ve depolama izni istemez`() {
        val manifest = File(root, "src/main/AndroidManifest.xml").readText()
        val perms = Regex("""uses-permission[^>]*android:name="([^"]+)"""").findAll(manifest).map { it.groupValues[1] }.toList()
        assertEquals(listOf("android.permission.INTERNET"), perms)
        listOf("LOCATION", "READ_PHONE", "AD_ID", "STORAGE", "CONTACTS", "CAMERA", "RECORD_AUDIO").forEach { assertFalse(it, manifest.contains(it)) }
    }

    @Test fun `anonim oturum acilmaz`() {
        sources.forEach { f -> assertFalse("${f.name}: signInAnonymously", f.readText().contains("signInAnonymously")) }
    }

    @Test fun `parmak izi reklam kimligi ve konum API si yoktur`() {
        val bad = listOf("getHostAddress", "ipify", "ANDROID_ID", "getDeviceId", "getImei", "LocationManager", "FusedLocation", "AdvertisingIdClient")
        sources.forEach { f -> val t = f.readText(); bad.forEach { k -> assertFalse("${f.name} içinde '$k' var", t.contains(k)) } }
    }

    @Test fun `ip arama servisi yalnizca TelemetryReporter icindedir`() {
        val users = sources.filter { it.readText().contains("ipwho.is") }.map { it.name }
        assertEquals(listOf("TelemetryReporter.kt"), users)
    }
}
