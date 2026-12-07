package com.turkae.nexus.core.engine

import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.GlobalNav
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode

data class ValidationIssue(val path: String, val message: String)

/**
 * Bir planın (yapay zekâ çıktısı, içe aktarılan dosya veya kullanıcı düzenlemesi)
 * çalıştırılmadan önce güvenlik ve uygulanabilirlik kontrolü.
 */
class PlanValidator(private val knownAutomationIds: Set<String>) {

    fun validate(nodes: List<StepNode>): List<ValidationIssue> {
        val issues = mutableListOf<ValidationIssue>()
        if (countNodes(nodes) > MAX_NODES) issues += ValidationIssue("-", "En fazla $MAX_NODES adım olabilir")
        check(nodes, "", 0, issues)
        return issues
    }

    private fun countNodes(nodes: List<StepNode>): Int = nodes.sumOf { 1 + countNodes(it.fallback) }

    private fun check(nodes: List<StepNode>, prefix: String, depth: Int, issues: MutableList<ValidationIssue>) {
        if (depth > MAX_FALLBACK_DEPTH) {
            issues += ValidationIssue(prefix, "Alternatif adımlar en fazla $MAX_FALLBACK_DEPTH seviye iç içe olabilir")
            return
        }
        nodes.forEachIndexed { i, node ->
            val path = if (prefix.isEmpty()) "${i + 1}" else "$prefix.${i + 1}"
            fun issue(msg: String) { issues += ValidationIssue(path, msg) }
            if (node.repeat !in 1..AutomationEngine.MAX_REPEAT) issue("Tekrar sayısı 1-${AutomationEngine.MAX_REPEAT} arasında olmalı")
            if (node.delayAfterMs !in 0..AutomationEngine.MAX_WAIT_MS) issue("Bekleme süresi en fazla 10 dakika olabilir")
            if (node.timeoutMs !in AutomationEngine.MIN_TIMEOUT_MS..AutomationEngine.MAX_TIMEOUT_MS) issue("Zaman aşımı 1-120 sn arasında olmalı")
            node.condition?.let { checkCondition(it, ::issue) }
            checkStep(node.step, ::issue)
            if (node.fallback.isNotEmpty()) check(node.fallback, "$path-alt", depth + 1, issues)
        }
    }

    private fun checkCondition(c: Condition, issue: (String) -> Unit) {
        when (c) {
            is Condition.BatteryBelow -> if (c.percent !in 0..100) issue("Pil eşiği 0-100 olmalı")
            is Condition.BatteryAbove -> if (c.percent !in 0..100) issue("Pil eşiği 0-100 olmalı")
            is Condition.TimeBetween -> if (c.startMinute !in 0..1439 || c.endMinute !in 0..1439) issue("Saat aralığı geçersiz")
            is Condition.AppInForeground -> if (!PACKAGE.matches(c.packageName)) issue("Paket adı geçersiz")
            is Condition.TextOnScreen -> if (c.text.isBlank() || c.text.length > MAX_TEXT) issue("Aranan metin geçersiz")
            is Condition.Not -> checkCondition(c.condition, issue)
            is Condition.Charging, is Condition.NetworkConnected, is Condition.WifiConnected -> Unit
        }
    }

    private fun checkStep(step: Step, issue: (String) -> Unit) {
        when (step) {
            is Step.SetVolume -> if (step.percent !in 0..100) issue("Ses yüzdesi 0-100 olmalı")
            is Step.AdjustVolume -> if (step.deltaPercent !in -100..100) issue("Ses değişimi -100..100 olmalı")
            is Step.SetBrightness -> if (step.percent !in 0..100) issue("Parlaklık yüzdesi 0-100 olmalı")
            is Step.SetScreenTimeout -> if (step.seconds !in 5..1800) issue("Ekran zaman aşımı 5 sn - 30 dk arasında olmalı")
            is Step.OpenApp -> if (step.packageName.isNullOrBlank() && step.label.isNullOrBlank()) issue("Açılacak uygulama belirtilmedi")
                else if (step.packageName != null && !PACKAGE.matches(step.packageName)) issue("Paket adı geçersiz")
            is Step.OpenAppSettings -> if (step.packageName.isNullOrBlank() && step.label.isNullOrBlank()) issue("Uygulama belirtilmedi")
            is Step.OpenUrl -> if (!isSafeUrl(step.url)) issue("Yalnızca http/https bağlantıları açılabilir")
            is Step.TapText -> if (step.text.isBlank() || step.text.length > MAX_TEXT) issue("Dokunulacak metin geçersiz")
            is Step.TapViewId -> if (step.viewId.isBlank()) issue("Öğe kimliği boş")
            is Step.InputText -> if (step.text.length > MAX_TEXT) issue("Yazı en fazla $MAX_TEXT karakter olabilir")
            is Step.WaitForText -> if (step.text.isBlank() || step.timeoutMs !in 500..AutomationEngine.MAX_TIMEOUT_MS) issue("Metin bekleme ayarı geçersiz")
            is Step.WaitForApp -> if (!PACKAGE.matches(step.packageName)) issue("Paket adı geçersiz")
            is Step.Wait -> if (step.millis !in 0..AutomationEngine.MAX_WAIT_MS) issue("Bekleme en fazla 10 dakika olabilir")
            is Step.ShowMessage -> if (step.text.isBlank() || step.text.length > MAX_TEXT) issue("Mesaj geçersiz")
            is Step.RunAutomation -> if (step.automationId !in knownAutomationIds) issue("Çağrılan otomasyon bulunamadı")
            else -> Unit
        }
    }

    companion object {
        const val MAX_NODES = 60
        const val MAX_TEXT = 500
        const val MAX_FALLBACK_DEPTH = 2
        private val PACKAGE = Regex("^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z0-9_]+)+$")

        fun isSafeUrl(url: String): Boolean {
            val lower = url.trim().lowercase()
            return (lower.startsWith("https://") || lower.startsWith("http://")) &&
                lower.length in 10..2000 && !lower.contains(' ')
        }

        /**
         * Yalnızca bilgi okuyan, cihazda hiçbir şeyi değiştirmeyen ve başka uygulama açmayan adımlar.
         * Komut ekranında bu adımlardan oluşan planlar ek dokunuş gerekmeden çalıştırılıp sonuç ekranda gösterilir.
         */
        fun isReadOnly(step: Step): Boolean = when (step) {
            Step.StatusReport, Step.GetLocation, is Step.Wait -> true
            else -> false
        }

        /** Kullanıcının ekranında iz bırakan veya geri alınamayan adımlar; yapay zekâ planlarında ayrıca vurgulanır. */
        fun isSensitive(step: Step): Boolean = when (step) {
            is Step.InputText, is Step.TapText, is Step.TapViewId, is Step.OpenUrl -> true
            is Step.GlobalAction -> step.action == GlobalNav.LOCK_SCREEN || step.action == GlobalNav.POWER_DIALOG
            else -> false
        }
    }
}
