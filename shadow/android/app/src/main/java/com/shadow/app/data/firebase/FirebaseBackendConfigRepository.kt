package com.shadow.app.data.firebase

import android.content.Context
import com.google.firebase.FirebaseApp
import com.shadow.app.domain.BackendConfigRepository
import com.shadow.app.domain.model.BackendStatus
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject

/**
 * google-services.json yoksa Firebase otomatik başlatılmaz; bu durumda FirebaseApp listesi boştur.
 * Yalnızca gerçekten başlatılmış bir Firebase uygulaması varsa CONFIGURED döner.
 */
class FirebaseBackendConfigRepository @Inject constructor(
    @ApplicationContext private val context: Context,
) : BackendConfigRepository {
    override fun status(): BackendStatus =
        if (FirebaseApp.getApps(context).isNotEmpty()) BackendStatus.CONFIGURED else BackendStatus.NOT_CONFIGURED
}
