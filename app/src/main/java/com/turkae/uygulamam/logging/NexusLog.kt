package com.turkae.uygulamam.logging

import android.content.Context
import android.util.Log
import com.turkae.uygulamam.data.db.LogDao
import com.turkae.uygulamam.data.db.LogEntity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.io.File

/**
 * Merkezi kayıt sistemi. Kayıtlar cihazda kalır (Ayarlar > Kayıtlar).
 * Bildirim içeriği, yazılan metinler ve API anahtarı asla kaydedilmez.
 */
object NexusLog {
    private var dao: LogDao? = null
    private var scope: CoroutineScope? = null
    private var counter = 0

    fun init(dao: LogDao, scope: CoroutineScope) {
        this.dao = dao
        this.scope = scope
    }

    fun i(tag: String, message: String) = write("INFO", tag, message, null)
    fun w(tag: String, message: String, t: Throwable? = null) = write("WARN", tag, message, t)
    fun e(tag: String, message: String, t: Throwable? = null) = write("ERROR", tag, message, t)

    private fun write(level: String, tag: String, message: String, t: Throwable?) {
        val full = if (t != null) "$message — ${t::class.java.simpleName}: ${t.message.orEmpty()}" else message
        when (level) {
            "ERROR" -> Log.e("NEXUS/$tag", full, t)
            "WARN" -> Log.w("NEXUS/$tag", full, t)
            else -> Log.i("NEXUS/$tag", full)
        }
        val d = dao ?: return
        scope?.launch(Dispatchers.IO) {
            runCatching {
                d.insert(LogEntity(time = System.currentTimeMillis(), level = level, tag = tag, message = full.take(4000)))
                if (++counter % 50 == 0) d.trim(1500)
            }
        }
    }
}

/** Beklenmeyen çökmeleri bir sonraki açılışta kayıtlara aktarır. */
object CrashHandler {
    private const val FILE = "last_crash.txt"

    fun install(context: Context) {
        val app = context.applicationContext
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            runCatching { File(app.filesDir, FILE).writeText("${thread.name}: ${Log.getStackTraceString(error)}".take(16_000)) }
            previous?.uncaughtException(thread, error)
        }
    }

    fun reportPrevious(context: Context) {
        val file = File(context.filesDir, FILE)
        if (!file.exists()) return
        runCatching { NexusLog.e("CRASH", "Önceki oturum beklenmedik şekilde kapandı:\n" + file.readText().take(3_500)) }
        file.delete()
    }
}
