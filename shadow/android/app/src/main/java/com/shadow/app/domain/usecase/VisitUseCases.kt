package com.shadow.app.domain.usecase

import com.shadow.app.domain.VisitRepository
import com.shadow.app.domain.model.VisitLoad
import com.shadow.app.domain.model.VisitStatsResult
import com.shadow.app.domain.model.aggregateVisits
import java.time.Instant
import javax.inject.Inject

class LoadVisitStatsUseCase @Inject constructor(private val repo: VisitRepository) {
    suspend operator fun invoke(uid: String, now: Instant = Instant.now()): VisitStatsResult = when (val r = repo.load(uid)) {
        is VisitLoad.Locked -> VisitStatsResult.Locked
        is VisitLoad.Ok -> VisitStatsResult.Ok(aggregateVisits(r.records, now), r.truncated)
    }
}

class ClearVisitsUseCase @Inject constructor(private val repo: VisitRepository) {
    suspend operator fun invoke(uid: String): Int = repo.clear(uid)
}
