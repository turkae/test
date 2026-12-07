package com.turkae.uygulamam.data.db

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "automations")
data class AutomationEntity(
    @PrimaryKey val id: String,
    val name: String,
    val description: String,
    val icon: String,
    val color: String,
    val favorite: Boolean,
    val keywordsJson: String,
    val stepsJson: String,
    val triggersJson: String,
    val sortOrder: Int,
    val createdAt: Long,
    val updatedAt: Long,
)

@Entity(tableName = "run_history", indices = [Index("startedAt")])
data class RunHistoryEntity(
    @PrimaryKey val runId: String,
    val automationId: String,
    val automationName: String,
    val source: String,
    val status: String,
    val startedAt: Long,
    val finishedAt: Long,
    val entriesJson: String,
)

@Entity(tableName = "notifications", indices = [Index("postedAt"), Index("packageName")])
data class NotificationEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val packageName: String,
    val appLabel: String,
    val title: String?,
    val text: String?,
    val postedAt: Long,
)

@Entity(tableName = "logs", indices = [Index("time")])
data class LogEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val time: Long,
    val level: String,
    val tag: String,
    val message: String,
)

data class AppNotificationCount(
    val packageName: String,
    val appLabel: String,
    val count: Int,
    val lastPostedAt: Long,
)

@Dao
interface AutomationDao {
    @Query("SELECT * FROM automations ORDER BY sortOrder ASC, createdAt ASC")
    fun observeAll(): Flow<List<AutomationEntity>>

    @Query("SELECT * FROM automations ORDER BY sortOrder ASC, createdAt ASC")
    suspend fun getAll(): List<AutomationEntity>

    @Query("SELECT * FROM automations WHERE id = :id")
    suspend fun get(id: String): AutomationEntity?

    @Upsert
    suspend fun upsert(entity: AutomationEntity)

    @Upsert
    suspend fun upsertAll(entities: List<AutomationEntity>)

    @Query("DELETE FROM automations WHERE id = :id")
    suspend fun delete(id: String)

    @Query("SELECT COUNT(*) FROM automations")
    suspend fun count(): Int

    @Query("SELECT COALESCE(MAX(sortOrder), 0) FROM automations")
    suspend fun maxSortOrder(): Int
}

@Dao
interface HistoryDao {
    @Query("SELECT * FROM run_history ORDER BY startedAt DESC LIMIT :limit")
    fun observeRecent(limit: Int): Flow<List<RunHistoryEntity>>

    @Insert(onConflict = androidx.room.OnConflictStrategy.REPLACE)
    suspend fun insert(entity: RunHistoryEntity)

    @Query("DELETE FROM run_history WHERE runId NOT IN (SELECT runId FROM run_history ORDER BY startedAt DESC LIMIT :keep)")
    suspend fun trim(keep: Int)

    @Query("DELETE FROM run_history")
    suspend fun clear()
}

@Dao
interface NotificationDao {
    @Query("SELECT * FROM notifications ORDER BY postedAt DESC LIMIT :limit")
    fun observeRecent(limit: Int): Flow<List<NotificationEntity>>

    @Query(
        "SELECT packageName, appLabel, COUNT(*) AS count, MAX(postedAt) AS lastPostedAt FROM notifications " +
            "GROUP BY packageName ORDER BY count DESC",
    )
    fun observeCounts(): Flow<List<AppNotificationCount>>

    @Insert
    suspend fun insert(entity: NotificationEntity)

    @Query("DELETE FROM notifications WHERE postedAt < :before")
    suspend fun deleteOlderThan(before: Long)

    @Query("DELETE FROM notifications WHERE packageName = :packageName")
    suspend fun deleteForPackage(packageName: String)

    @Query("DELETE FROM notifications")
    suspend fun clear()
}

@Dao
interface LogDao {
    @Query("SELECT * FROM logs ORDER BY id DESC LIMIT :limit")
    fun observeRecent(limit: Int): Flow<List<LogEntity>>

    @Insert
    suspend fun insert(entity: LogEntity)

    @Query("DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY id DESC LIMIT :keep)")
    suspend fun trim(keep: Int)

    @Query("DELETE FROM logs")
    suspend fun clear()
}

@Database(
    entities = [AutomationEntity::class, RunHistoryEntity::class, NotificationEntity::class, LogEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class NexusDatabase : RoomDatabase() {
    abstract fun automations(): AutomationDao
    abstract fun history(): HistoryDao
    abstract fun notifications(): NotificationDao
    abstract fun logs(): LogDao

    companion object {
        fun create(context: Context): NexusDatabase =
            Room.databaseBuilder(context, NexusDatabase::class.java, "nexus.db").build()
    }
}
