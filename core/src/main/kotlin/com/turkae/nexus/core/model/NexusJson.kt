package com.turkae.nexus.core.model

import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

object NexusJson {
    val json: Json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        classDiscriminator = "type"
        explicitNulls = false
        isLenient = true
    }

    val pretty: Json = Json(json) { prettyPrint = true }

    private val nodes = ListSerializer(StepNode.serializer())
    private val triggers = ListSerializer(TriggerSpec.serializer())

    fun encodeNodes(value: List<StepNode>): String = json.encodeToString(nodes, value)
    fun decodeNodes(value: String): List<StepNode> = json.decodeFromString(nodes, value)
    fun encodeTriggers(value: List<TriggerSpec>): String = json.encodeToString(triggers, value)
    fun decodeTriggers(value: String): List<TriggerSpec> = json.decodeFromString(triggers, value)

    fun exportBundle(automations: List<Automation>, now: Long): String =
        pretty.encodeToString(ExportBundle.serializer(), ExportBundle(exportedAt = now, automations = automations))

    /** Dışa aktarma dosyasını okur; biçim veya sürüm uyumsuzsa IllegalArgumentException fırlatır. */
    fun importBundle(text: String): List<Automation> {
        val bundle = json.decodeFromString(ExportBundle.serializer(), text)
        require(bundle.format == ExportBundle.FORMAT) { "Bu dosya bir NEXUS otomasyon dosyası değil" }
        require(bundle.version <= ExportBundle.VERSION) { "Dosya daha yeni bir NEXUS sürümüyle oluşturulmuş" }
        return bundle.automations
    }
}
