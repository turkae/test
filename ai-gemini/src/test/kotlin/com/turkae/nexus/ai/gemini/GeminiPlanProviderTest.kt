package com.turkae.nexus.ai.gemini

import com.turkae.nexus.core.ai.AiPlanRequest
import com.turkae.nexus.core.ai.AiPlanResult
import com.turkae.nexus.core.model.Step
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class GeminiPlanProviderTest {
    private val okBody = """
        {"candidates":[{"content":{"role":"model","parts":[{"text":"{\"explanation\":\"Fener açılır\",\"steps\":[{\"type\":\"set_torch\",\"enabled\":true}],\"unsupported\":[]}"}]},"finishReason":"STOP"}]}
    """.trimIndent()

    @Test
    fun requestBodyHasSystemInstructionAndJsonMode() {
        val body = Json.parseToJsonElement(GeminiPlanProvider.requestBody(AiPlanRequest("feneri aç", emptyList()))).jsonObject
        assertTrue(body["systemInstruction"]!!.jsonObject["parts"]!!.jsonArray.isNotEmpty())
        val user = body["contents"]!!.jsonArray[0].jsonObject
        assertEquals("user", user["role"]!!.jsonPrimitive.content)
        assertTrue(user["parts"]!!.jsonArray[0].jsonObject["text"]!!.jsonPrimitive.content.contains("feneri aç"))
        assertEquals("application/json", body["generationConfig"]!!.jsonObject["responseMimeType"]!!.jsonPrimitive.content)
    }

    @Test
    fun parsesPlan() {
        val r = GeminiPlanProvider.parseResponse(okBody)
        assertTrue(r is AiPlanResult.Plan)
        assertEquals(listOf<Step>(Step.SetTorch(true)), (r as AiPlanResult.Plan).steps)
    }

    @Test
    fun blockedPromptIsError() {
        val r = GeminiPlanProvider.parseResponse("""{"promptFeedback":{"blockReason":"SAFETY"}}""")
        assertTrue(r is AiPlanResult.Error)
    }

    @Test
    fun safetyFinishWithoutTextIsError() {
        val r = GeminiPlanProvider.parseResponse("""{"candidates":[{"finishReason":"SAFETY"}]}""") as AiPlanResult.Error
        assertTrue(r.message.contains("SAFETY"))
        assertFalse(r.retryable)
    }

    @Test
    fun httpErrorsAreMapped() {
        val badKey = """{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}"""
        assertTrue((GeminiPlanProvider.httpError(400, badKey) as AiPlanResult.Error).message.contains("geçersiz"))
        assertTrue((GeminiPlanProvider.httpError(429, "") as AiPlanResult.Error).retryable)
        assertTrue((GeminiPlanProvider.httpError(404, "{}") as AiPlanResult.Error).message.contains("Model bulunamadı"))
    }

    @Test
    fun providerSendsKeyInHeaderNotUrl() = runTest {
        var seenUrl = ""; var seenKey = ""
        val p = GeminiPlanProvider({ " AQ.test-key " }, "gemini-x", { url, key, _ -> seenUrl = url; seenKey = key; 200 to okBody })
        val r = p.plan(AiPlanRequest("feneri aç", emptyList()))
        assertTrue(r is AiPlanResult.Plan)
        assertEquals("AQ.test-key", seenKey)
        assertFalse(seenUrl.contains("key="))
        assertTrue(seenUrl.endsWith("/models/gemini-x:generateContent"))
    }

    @Test
    fun missingKeyAndNetworkErrors() = runTest {
        assertTrue(GeminiPlanProvider({ null }).plan(AiPlanRequest("x", emptyList())) is AiPlanResult.Error)
        val r = GeminiPlanProvider({ "k" }, transport = { _, _, _ -> throw IOException("no net") }).plan(AiPlanRequest("x", emptyList()))
        assertTrue((r as AiPlanResult.Error).retryable)
    }

    @Test
    fun modelListKeepsGenerativeGeminiModels() {
        val list = GeminiPlanProvider.parseModelList(
            """{"models":[
              {"name":"models/gemini-b","supportedGenerationMethods":["generateContent","countTokens"]},
              {"name":"models/text-embedding-004","supportedGenerationMethods":["embedContent"]},
              {"name":"models/gemini-a","supportedGenerationMethods":["generateContent"]}]}""",
        )
        assertEquals(listOf("gemini-a", "gemini-b"), list)
    }
}
