package com.turkae.uygulamam.data

import com.turkae.nexus.core.engine.RunReport
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.engine.RunStatus
import com.turkae.nexus.core.engine.StepLog
import com.turkae.nexus.core.model.AccentColor
import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.NexusJson
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode
import com.turkae.uygulamam.data.db.AutomationDao
import com.turkae.uygulamam.data.db.AutomationEntity
import com.turkae.uygulamam.data.db.HistoryDao
import com.turkae.uygulamam.data.db.NotificationDao
import com.turkae.uygulamam.data.db.NotificationEntity
import com.turkae.uygulamam.data.db.RunHistoryEntity
import com.turkae.uygulamam.logging.NexusLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import java.util.UUID

fun newId(): String = UUID.randomUUID().toString()

class AutomationRepository(private val dao: AutomationDao, scope: CoroutineScope) {
    private val keywords = ListSerializer(String.serializer())

    val automations: StateFlow<List<Automation>> = dao.observeAll()
        .map { list -> list.mapNotNull(::toDomain) }
        .stateIn(scope, SharingStarted.Eagerly, emptyList())

    suspend fun getAll(): List<Automation> = dao.getAll().mapNotNull(::toDomain)
    suspend fun get(id: String): Automation? = dao.get(id)?.let(::toDomain)
    suspend fun count(): Int = dao.count()

    suspend fun save(automation: Automation): Automation {
        val now = System.currentTimeMillis()
        val existing = dao.get(automation.id)
        val toSave = automation.copy(
            createdAt = existing?.createdAt ?: automation.createdAt.takeIf { it > 0 } ?: now,
            updatedAt = now,
            sortOrder = existing?.sortOrder ?: (dao.maxSortOrder() + 1),
        )
        dao.upsert(toEntity(toSave))
        return toSave
    }

    suspend fun delete(id: String) = dao.delete(id)

    suspend fun setFavorite(id: String, favorite: Boolean) {
        get(id)?.let { save(it.copy(favorite = favorite)) }
    }

    suspend fun duplicate(id: String, copySuffix: String): Automation? {
        val source = get(id) ?: return null
        return save(
            source.copy(
                id = newId(),
                name = source.name + copySuffix,
                favorite = false,
                createdAt = 0,
                steps = reId(source.steps),
                triggers = source.triggers.map { it.copy(id = newId(), enabled = false) },
            ),
        )
    }

    suspend fun move(id: String, up: Boolean) {
        val list = dao.getAll().toMutableList()
        val index = list.indexOfFirst { it.id == id }
        val target = if (up) index - 1 else index + 1
        if (index < 0 || target !in list.indices) return
        val a = list[index]; val b = list[target]
        dao.upsertAll(listOf(a.copy(sortOrder = b.sortOrder), b.copy(sortOrder = a.sortOrder)))
        if (a.sortOrder == b.sortOrder) {
            list.add(target, list.removeAt(index))
            dao.upsertAll(list.mapIndexed { i, e -> e.copy(sortOrder = i) })
        }
    }

    suspend fun exportAll(): String = NexusJson.exportBundle(getAll(), System.currentTimeMillis())

    /** İçe aktarılan otomasyonlar mevcutların üzerine yazılmaz; yeni kimlik alır, tetikleyicileri kapalı gelir. */
    suspend fun importAll(text: String): Int {
        val imported = NexusJson.importBundle(text)
        val idMap = imported.associate { it.id to newId() }
        imported.forEach { a ->
            save(
                a.copy(
                    id = idMap.getValue(a.id),
                    createdAt = 0,
                    steps = remap(a.steps, idMap),
                    triggers = a.triggers.map { it.copy(id = newId(), enabled = false) },
                ),
            )
        }
        return imported.size
    }

    private fun reId(nodes: List<StepNode>): List<StepNode> = nodes.map { it.copy(id = newId(), fallback = reId(it.fallback)) }

    private fun remap(nodes: List<StepNode>, idMap: Map<String, String>): List<StepNode> = nodes.map { node ->
        val step = node.step
        node.copy(
            step = if (step is Step.RunAutomation) Step.RunAutomation(idMap[step.automationId] ?: step.automationId) else step,
            fallback = remap(node.fallback, idMap),
        )
    }

    private fun toEntity(a: Automation) = AutomationEntity(
        id = a.id,
        name = a.name,
        description = a.description,
        icon = a.icon,
        color = a.color.name,
        favorite = a.favorite,
        keywordsJson = NexusJson.json.encodeToString(keywords, a.keywords),
        stepsJson = NexusJson.encodeNodes(a.steps),
        triggersJson = NexusJson.encodeTriggers(a.triggers),
        sortOrder = a.sortOrder,
        createdAt = a.createdAt,
        updatedAt = a.updatedAt,
    )

    private fun toDomain(e: AutomationEntity): Automation? = try {
        Automation(
            id = e.id,
            name = e.name,
            description = e.description,
            icon = e.icon,
            color = AccentColor.entries.firstOrNull { it.name == e.color } ?: AccentColor.CYAN,
            favorite = e.favorite,
            keywords = NexusJson.json.decodeFromString(keywords, e.keywordsJson),
            steps = NexusJson.decodeNodes(e.stepsJson),
            triggers = NexusJson.decodeTriggers(e.triggersJson),
            sortOrder = e.sortOrder,
            createdAt = e.createdAt,
            updatedAt = e.updatedAt,
        )
    } catch (ex: Exception) {
        NexusLog.e("Repo", "Otomasyon okunamadı: ${e.name}", ex)
        null
    }
}

class HistoryRepository(private val dao: HistoryDao) {
    private val entries = ListSerializer(StepLog.serializer())

    fun observe(limit: Int = 100): Flow<List<RunReport>> = dao.observeRecent(limit).map { list -> list.mapNotNull(::toDomain) }

    suspend fun record(report: RunReport) {
        dao.insert(
            RunHistoryEntity(
                runId = report.runId,
                automationId = report.automationId,
                automationName = report.automationName,
                source = report.source.name,
                status = report.status.name,
                startedAt = report.startedAt,
                finishedAt = report.finishedAt,
                entriesJson = NexusJson.json.encodeToString(entries, report.entries),
            ),
        )
        dao.trim(KEEP)
    }

    suspend fun clear() = dao.clear()

    private fun toDomain(e: RunHistoryEntity): RunReport? = try {
        RunReport(
            runId = e.runId,
            automationId = e.automationId,
            automationName = e.automationName,
            source = RunSource.valueOf(e.source),
            startedAt = e.startedAt,
            finishedAt = e.finishedAt,
            status = RunStatus.valueOf(e.status),
            entries = NexusJson.json.decodeFromString(entries, e.entriesJson),
        )
    } catch (ex: Exception) {
        null
    }

    companion object { const val KEEP = 300 }
}

class NotificationRepository(private val dao: NotificationDao, private val settings: SettingsStore) {
    fun observeRecent(limit: Int = 300) = dao.observeRecent(limit)
    fun observeCounts() = dao.observeCounts()

    /** Ayarlara göre yalnızca uygulama+zaman, ya da başlık/metin ile birlikte kaydeder. */
    suspend fun record(packageName: String, appLabel: String, title: String?, text: String?, allowContent: Boolean) {
        val s = settings.current()
        if (!s.notificationCapture) return
        val keepContent = s.notificationStoreContent && allowContent
        dao.insert(
            NotificationEntity(
                packageName = packageName,
                appLabel = appLabel,
                title = if (keepContent) title?.take(200) else null,
                text = if (keepContent) text?.take(500) else null,
                postedAt = System.currentTimeMillis(),
            ),
        )
        dao.deleteOlderThan(System.currentTimeMillis() - s.notificationRetentionDays * DAY_MS)
    }

    suspend fun clear() = dao.clear()
    suspend fun clearPackage(packageName: String) = dao.deleteForPackage(packageName)

    companion object { private const val DAY_MS = 24L * 60 * 60 * 1000 }
}
