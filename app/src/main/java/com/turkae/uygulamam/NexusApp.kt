package com.turkae.uygulamam

import android.app.Application
import com.turkae.uygulamam.logging.CrashHandler

class NexusApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        CrashHandler.install(this)
        container = AppContainer(this)
        container.start()
        CrashHandler.reportPrevious(this)
    }
}
