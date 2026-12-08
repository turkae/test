package com.shadow.app

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UrlPolicyTest {
    private val base = "https://shadow-dfb6f.web.app"

    @Test fun ownHostStaysInApp() {
        assertTrue(UrlPolicy.isInternal("https://shadow-dfb6f.web.app/u/ali", base))
        assertTrue(UrlPolicy.isInternal("https://SHADOW-dfb6f.web.app/", base))
        assertTrue(UrlPolicy.isInternal(UrlPolicy.OFFLINE_URL, base))
    }

    @Test fun otherHostsAndSchemesGoToSystem() {
        assertFalse(UrlPolicy.isInternal("https://evil.example/u/ali", base))
        assertFalse(UrlPolicy.isInternal("https://shadow-dfb6f.web.app.evil.example/", base))
        assertFalse(UrlPolicy.isInternal("http://shadow-dfb6f.web.app/", base))
        assertFalse(UrlPolicy.isInternal("intent://scan/#Intent;scheme=zxing;end", base))
        assertFalse(UrlPolicy.isInternal("javascript:alert(1)", base))
        assertFalse(UrlPolicy.isInternal(null, base))
        assertFalse(UrlPolicy.isInternal("", base))
        assertFalse(UrlPolicy.isInternal("not a url", base))
    }

    @Test fun onlyOwnHttpsLinksAreShareable() {
        assertTrue(UrlPolicy.isShareableLink("https://shadow-dfb6f.web.app/u/ali", base))
        assertFalse(UrlPolicy.isShareableLink("https://example.com/", base))
        assertFalse(UrlPolicy.isShareableLink(UrlPolicy.OFFLINE_URL, base))
        assertFalse(UrlPolicy.isShareableLink("https://shadow-dfb6f.web.app/" + "a".repeat(400), base))
    }

    @Test fun adminSitesiKardesAnaMakineUygulamaIcindeAcilir() {
        assertTrue(UrlPolicy.isInternal("https://shadow-admin-dfb6f.web.app/live", base))
        assertFalse(UrlPolicy.isInternal("https://shadow-admin-baska.web.app/", base))
        assertFalse(UrlPolicy.isInternal("http://shadow-admin-dfb6f.web.app/", base))
        assertFalse(UrlPolicy.isInternal("https://shadow-admin-dfb6f.web.app.evil.example/", base))
    }
}
