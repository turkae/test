package com.turkae.nexus.ai.anthropic

import com.anthropic.client.AnthropicClient
import com.anthropic.client.okhttp.AnthropicOkHttpClient
import com.anthropic.errors.AnthropicIoException
import com.anthropic.errors.AnthropicServiceException
import com.anthropic.errors.BadRequestException
import com.anthropic.errors.InternalServerException
import com.anthropic.errors.PermissionDeniedException
import com.anthropic.errors.RateLimitException
import com.anthropic.errors.UnauthorizedException
import com.anthropic.models.beta.AnthropicBeta
import com.anthropic.models.beta.messages.BetaOutputConfig
import com.anthropic.models.beta.messages.BetaStopReason
import com.anthropic.models.beta.messages.MessageCreateParams
import com.turkae.nexus.core.ai.AiPlanPrompt
import com.turkae.nexus.core.ai.AiPlanProvider
import com.turkae.nexus.core.ai.AiPlanRequest
import com.turkae.nexus.core.ai.AiPlanResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.Duration

/**
 * Claude (Anthropic API) ile komut planlama. API anahtarı uygulamaya gömülmez;
 * kullanıcının Android Keystore ile şifrelenmiş anahtarı her çağrıda [apiKeyProvider] ile okunur.
 */
class AnthropicPlanProvider(
    private val apiKeyProvider: suspend () -> String?,
    private val model: String = DEFAULT_MODEL,
) : AiPlanProvider {

    override val displayName: String = "Claude ($model)"

    @Volatile private var cached: Pair<String, AnthropicClient>? = null

    private fun client(key: String): AnthropicClient {
        cached?.let { (k, c) -> if (k == key) return c }
        val created = AnthropicOkHttpClient.builder()
            .apiKey(key)
            .timeout(Duration.ofSeconds(90))
            .maxRetries(2)
            .build()
        cached?.second?.close()
        cached = key to created
        return created
    }

    override suspend fun plan(request: AiPlanRequest): AiPlanResult {
        val key = apiKeyProvider()?.trim()
        if (key.isNullOrEmpty()) return AiPlanResult.Error("Claude API anahtarı eklenmemiş")
        return withContext(Dispatchers.IO) {
            try {
                val params = MessageCreateParams.builder()
                    .model(model)
                    .maxTokens(16_000L)
                    .system(AiPlanPrompt.system)
                    .outputConfig(BetaOutputConfig.builder().effort(BetaOutputConfig.Effort.MEDIUM).build())
                    .fallbacksDefault()
                    .addBeta(AnthropicBeta.SERVER_SIDE_FALLBACK_2026_07_01)
                    .addUserMessage(AiPlanPrompt.userMessage(request))
                    .build()
                val message = client(key).beta().messages().create(params)
                val stop = message.stopReason().orElse(null)
                if (stop == BetaStopReason.REFUSAL) {
                    return@withContext AiPlanResult.Error("Claude bu isteği güvenlik nedeniyle reddetti")
                }
                val text = message.content()
                    .mapNotNull { block -> block.text().orElse(null)?.text() }
                    .joinToString("\n")
                if (text.isBlank()) {
                    return@withContext AiPlanResult.Error(
                        if (stop == BetaStopReason.MAX_TOKENS) "Yanıt yarıda kesildi" else "Claude boş yanıt döndürdü",
                        retryable = true,
                    )
                }
                AiPlanPrompt.parse(text)
            } catch (e: UnauthorizedException) {
                AiPlanResult.Error("API anahtarı geçersiz (401)")
            } catch (e: PermissionDeniedException) {
                AiPlanResult.Error("Bu API anahtarının modele erişim izni yok (403)")
            } catch (e: RateLimitException) {
                AiPlanResult.Error("İstek sınırına ulaşıldı, biraz sonra tekrar deneyin (429)", retryable = true)
            } catch (e: BadRequestException) {
                AiPlanResult.Error("İstek reddedildi (400): ${e.message.orEmpty().take(200)}")
            } catch (e: InternalServerException) {
                AiPlanResult.Error("Anthropic sunucu hatası (${e.statusCode()}), tekrar deneyin", retryable = true)
            } catch (e: AnthropicServiceException) {
                AiPlanResult.Error("API hatası (${e.statusCode()}): ${e.message.orEmpty().take(200)}", retryable = true)
            } catch (e: AnthropicIoException) {
                AiPlanResult.Error("İnternet bağlantısı kurulamadı", retryable = true)
            }
        }
    }

    companion object {
        const val DEFAULT_MODEL = "claude-opus-5-5"
    }
}
