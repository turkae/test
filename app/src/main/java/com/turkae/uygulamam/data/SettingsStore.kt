package com.turkae.uygulamam.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

enum class DashboardCard { STATUS, QUICK_CONTROLS, COMMAND, FAVORITES, RECENT_RUNS, HEALTH, PERMISSIONS, NOTIFICATIONS }

/** Kullanıcının seçtiği yapay zekâ sağlayıcısı. */
enum class AiProviderId { CLAUDE, GEMINI }

data class NexusSettings(
    val cardOrder: List<DashboardCard> = DashboardCard.entries,
    val hiddenCards: Set<DashboardCard> = emptySet(),
    val aiEnabled: Boolean = false,
    val aiModel: String = DEFAULT_MODEL,
    val aiProvider: AiProviderId = AiProviderId.CLAUDE,
    val geminiModel: String = DEFAULT_GEMINI_MODEL,
    val notificationCapture: Boolean = true,
    val notificationStoreContent: Boolean = false,
    val notificationRetentionDays: Int = 7,
    val triggersSuspended: Boolean = false,
    val seeded: Boolean = false,
) {
    val visibleCards: List<DashboardCard> get() = cardOrder.filter { it !in hiddenCards }

    companion object {
        const val DEFAULT_MODEL = "claude-opus-5-5"
        const val DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
    }
}

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "nexus_settings")

class SettingsStore(context: Context, scope: CoroutineScope) {
    private val store = context.applicationContext.dataStore

    private object Keys {
        val cardOrder = stringPreferencesKey("card_order")
        val hiddenCards = stringPreferencesKey("hidden_cards")
        val aiEnabled = booleanPreferencesKey("ai_enabled")
        val aiModel = stringPreferencesKey("ai_model")
        val aiProvider = stringPreferencesKey("ai_provider")
        val geminiModel = stringPreferencesKey("gemini_model")
        val notifCapture = booleanPreferencesKey("notif_capture")
        val notifContent = booleanPreferencesKey("notif_content")
        val notifRetention = intPreferencesKey("notif_retention")
        val triggersSuspended = booleanPreferencesKey("triggers_suspended")
        val seeded = booleanPreferencesKey("seeded")
    }

    private fun parseCards(raw: String?): List<DashboardCard> =
        raw?.split(',')?.mapNotNull { name -> DashboardCard.entries.firstOrNull { it.name == name } }.orEmpty()

    private fun toSettings(p: Preferences): NexusSettings {
        val stored = parseCards(p[Keys.cardOrder])
        // Yeni sürümlerde eklenen kartlar sona eklenir.
        val order = stored + DashboardCard.entries.filter { it !in stored }
        return NexusSettings(
            cardOrder = order,
            hiddenCards = parseCards(p[Keys.hiddenCards]).toSet(),
            aiEnabled = p[Keys.aiEnabled] ?: false,
            aiModel = p[Keys.aiModel] ?: NexusSettings.DEFAULT_MODEL,
            aiProvider = AiProviderId.entries.firstOrNull { it.name == p[Keys.aiProvider] } ?: AiProviderId.CLAUDE,
            geminiModel = p[Keys.geminiModel] ?: NexusSettings.DEFAULT_GEMINI_MODEL,
            notificationCapture = p[Keys.notifCapture] ?: true,
            notificationStoreContent = p[Keys.notifContent] ?: false,
            notificationRetentionDays = p[Keys.notifRetention] ?: 7,
            triggersSuspended = p[Keys.triggersSuspended] ?: false,
            seeded = p[Keys.seeded] ?: false,
        )
    }

    val settings: StateFlow<NexusSettings> = store.data.map(::toSettings)
        .stateIn(scope, SharingStarted.Eagerly, NexusSettings())

    /** Diskten okunmuş güncel ayarlar (uygulama soğuk başlarken StateFlow henüz dolmamış olabilir). */
    suspend fun current(): NexusSettings = toSettings(store.data.first())

    suspend fun setCardOrder(order: List<DashboardCard>) = store.edit { it[Keys.cardOrder] = order.joinToString(",") { c -> c.name } }
    suspend fun setCardHidden(card: DashboardCard, hidden: Boolean) = store.edit { p ->
        val set = parseCards(p[Keys.hiddenCards]).toMutableSet()
        if (hidden) set += card else set -= card
        p[Keys.hiddenCards] = set.joinToString(",") { it.name }
    }
    suspend fun resetLayout() = store.edit { it.remove(Keys.cardOrder); it.remove(Keys.hiddenCards) }
    suspend fun setAiEnabled(value: Boolean) = store.edit { it[Keys.aiEnabled] = value }
    suspend fun setAiModel(value: String) = store.edit { it[Keys.aiModel] = value.trim().ifEmpty { NexusSettings.DEFAULT_MODEL } }
    suspend fun setAiProvider(value: AiProviderId) = store.edit { it[Keys.aiProvider] = value.name }
    suspend fun setGeminiModel(value: String) = store.edit { it[Keys.geminiModel] = value.trim().removePrefix("models/").ifEmpty { NexusSettings.DEFAULT_GEMINI_MODEL } }
    suspend fun setNotificationCapture(value: Boolean) = store.edit { it[Keys.notifCapture] = value }
    suspend fun setNotificationStoreContent(value: Boolean) = store.edit { it[Keys.notifContent] = value }
    suspend fun setNotificationRetention(days: Int) = store.edit { it[Keys.notifRetention] = days.coerceIn(1, 90) }
    suspend fun setTriggersSuspended(value: Boolean) = store.edit { it[Keys.triggersSuspended] = value }
    suspend fun markSeeded() = store.edit { it[Keys.seeded] = true }
}
