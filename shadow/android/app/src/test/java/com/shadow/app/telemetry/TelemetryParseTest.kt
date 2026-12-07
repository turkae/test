package com.shadow.app.telemetry

import com.shadow.app.data.telemetry.TelemetryReporter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TelemetryParseTest {
    @Test fun `IP servisi sabit adrestir ve https kullanir`() {
        assertEquals("https://ipwho.is/", TelemetryReporter.IP_LOOKUP_URL)
        assertTrue(TelemetryReporter.IP_LOOKUP_URL.startsWith("https://"))
    }
}
