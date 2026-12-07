package com.turkae.uygulamam.ai

import com.turkae.nexus.ai.anthropic.AnthropicPlanProvider
import com.turkae.nexus.ai.gemini.GeminiPlanProvider
import com.turkae.nexus.core.ai.AiPlanProvider
import com.turkae.nexus.core.ai.AiPlanRequest
import com.turkae.nexus.core.ai.AiPlanResult
import com.turkae.nexus.core.command.AutomationRef
import com.turkae.nexus.core.command.CommandParser
import com.turkae.nexus.core.engine.PlanValidator
import com.turkae.nexus.core.engine.ValidationIssue
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode
import com.turkae.uygulamam.automation.StepTexts
import com.turkae.uygulamam.data.AiProviderId
import com.turkae.uygulamam.data.AutomationRepository
import com.turkae.uygulamam.data.SecretStore
import com.turkae.uygulamam.data.SettingsStore
import com.turkae.uygulamam.data.newId
import com.turkae.uygulamam.device.AppCatalog
import com.turkae.uygulamam.logging.NexusLog
import com.turkae.uygulamam.permissions.NexusPermission
import com.turkae.uygulamam.permissions.PermissionCenter

enum class PlanSource { LOCAL, AI }

data class CommandAnalysis(
    val command: String,
    val source: PlanSource,
    val nodes: List<StepNode>,
    val explanation: String = "",
    val unknown: List<String> = emptyList(),
    val unsupported: List<String> = emptyList(),
    val issues: List<ValidationIssue> = emptyList(),
    val missingPermissions: Set<NexusPermission> = emptySet(),
    val aiError: String? = null,
    /** Yapay zekânın soruya doğrudan verdiği yanıt (komut ekranında gösterilir). */
    val answer: String = "",
) {
    /** Doğrulama hatası olan plan çalıştırılamaz. */
    val runnable: Boolean get() = nodes.isNotEmpty() && issues.isEmpty()
    val hasSensitiveSteps: Boolean get() = nodes.any { PlanValidator.isSensitive(it.step) }
    /** Yalnızca bilgi okuyan, izinleri tam bir plan: ek dokunuş gerekmeden çalıştırılıp sonucu ekranda gösterilir. */
    val autoRunnable: Boolean get() = runnable && missingPermissions.isEmpty() && nodes.all { PlanValidator.isReadOnly(it.step) }
}

/**
 * Komut → plan. Önce cihaz üzerindeki Türkçe çözücü denenir; tam anlaşılamayan komutlar
 * (yapay zekâ etkinse) Claude'a gönderilir. Her plan doğrulanır ve izinleri kontrol edilir;
 * hiçbir plan kullanıcı onayı olmadan çalışmaz.
 */
class CommandCenter(
    private val apps: AppCatalog,
    private val automations: AutomationRepository,
    private val settings: SettingsStore,
    private val secrets: SecretStore,
    private val permissions: PermissionCenter,
) {
    private var provider: Pair<String, AiPlanProvider>? = null

    /** Seçili sağlayıcı; yapay zekâ kapalıysa veya seçili sağlayıcının anahtarı yoksa null. */
    private suspend fun aiProvider(): AiPlanProvider? {
        val s = settings.current()
        if (!s.aiEnabled) return null
        val cacheKey = "${s.aiProvider}:${if (s.aiProvider == AiProviderId.GEMINI) s.geminiModel else s.aiModel}"
        val created: AiPlanProvider = when (s.aiProvider) {
            AiProviderId.CLAUDE -> {
                if (!secrets.hasAnthropicKey.value) return null
                provider?.let { (k, p) -> if (k == cacheKey) return p }
                AnthropicPlanProvider(apiKeyProvider = { secrets.get(SecretStore.ANTHROPIC_KEY) }, model = s.aiModel)
            }
            AiProviderId.GEMINI -> {
                if (!secrets.hasGeminiKey.value) return null
                provider?.let { (k, p) -> if (k == cacheKey) return p }
                GeminiPlanProvider(
                    apiKeyProvider = { secrets.get(SecretStore.GEMINI_KEY) },
                    model = s.geminiModel,
                    onModelResolved = { m ->
                        NexusLog.i("AI", "Gemini modeli otomatik seçildi: $m")
                        settings.setGeminiModel(m)
                    },
                )
            }
        }
        provider = cacheKey to created
        return created
    }

    /** Ayarlar ekranı: Gemini anahtarının erişebildiği modeller. */
    suspend fun listGeminiModels(): Result<List<String>> =
        GeminiPlanProvider(apiKeyProvider = { secrets.get(SecretStore.GEMINI_KEY) }).listModels()

    suspend fun aiAvailable(): Boolean = aiProvider() != null

    private suspend fun refs(): List<AutomationRef> =
        automations.getAll().map { AutomationRef(it.id, it.name, it.keywords) }

    /**
     * [history]: aynı sohbetteki önceki komutlar ve NEXUS'un yanıtları; takip soruları için yapay zekâya gönderilir.
     */
    suspend fun analyze(command: String, forceAi: Boolean = false, history: List<Pair<String, String>> = emptyList()): CommandAnalysis {
        val text = command.trim()
        val automationRefs = refs()
        val local = CommandParser(apps.appRefs(), automationRefs).parse(text)
        val ai = aiProvider()

        if ((local.fullyUnderstood && !forceAi) || ai == null) {
            return finish(text, PlanSource.LOCAL, local.steps, unknown = local.unknown, aiError = null)
        }

        val now = java.text.SimpleDateFormat("d MMMM yyyy EEEE HH:mm", java.util.Locale("tr", "TR")).format(java.util.Date())
        return when (val result = ai.plan(AiPlanRequest(text, automationRefs, now = now, history = history))) {
            is AiPlanResult.Plan -> {
                NexusLog.i("AI", "Plan alındı: ${result.steps.size} adım")
                finish(text, PlanSource.AI, result.steps.map { resolveApps(it) }, explanation = result.explanation, unsupported = result.unsupported, aiError = null, answer = result.answer)
            }
            is AiPlanResult.Error -> {
                NexusLog.w("AI", "Plan alınamadı: ${result.message}")
                finish(text, PlanSource.LOCAL, local.steps, unknown = local.unknown, aiError = result.message)
            }
        }
    }

    /** Yapay zekânın etiketle verdiği uygulamaları cihazdaki paket adlarıyla eşleştirir. */
    private suspend fun resolveApps(step: Step): Step = when (step) {
        is Step.OpenApp -> apps.resolve(step.packageName, step.label)?.let { Step.OpenApp(it.packageName, it.label) } ?: step
        is Step.OpenAppSettings -> apps.resolve(step.packageName, step.label)?.let { Step.OpenAppSettings(it.packageName, it.label) } ?: step
        else -> step
    }

    private suspend fun finish(
        command: String,
        source: PlanSource,
        steps: List<Step>,
        explanation: String = "",
        unknown: List<String> = emptyList(),
        unsupported: List<String> = emptyList(),
        aiError: String?,
        answer: String = "",
    ): CommandAnalysis {
        val nodes = steps.map { StepNode(newId(), it) }
        val ids = automations.getAll().map { it.id }.toSet()
        val issues = PlanValidator(ids).validate(nodes)
        val granted = permissions.refresh()
        val missing = steps.flatMap { StepTexts.requiredPermissions(it) }.filter { granted[it] != true }.toSet()
        return CommandAnalysis(command, source, nodes, explanation, unknown, unsupported, issues, missing, aiError, answer)
    }

    /** Ayarlar ekranındaki "Bağlantıyı test et". */
    suspend fun testConnection(): String? {
        val ai = aiProvider() ?: return "Yapay zekâ kapalı veya seçili sağlayıcının API anahtarı yok"
        return when (val r = ai.plan(AiPlanRequest("Pil durumumu göster", emptyList()))) {
            is AiPlanResult.Plan -> null
            is AiPlanResult.Error -> r.message
        }
    }
}
