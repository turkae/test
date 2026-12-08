import { ipKeyOf, lookupNet, parseDevice, referrerOf, _resetNetCacheForTests } from "./telemetryService";

describe("telemetri: cihaz çözümleme (tam user-agent saklanmaz)", () => {
  it("Android Chrome", () => {
    const d = parseDevice("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36", 412, 915);
    expect(d).toEqual({ deviceType: "android", os: "Android 14 · SM-S911B", browser: "Chrome 126", screen: "412x915" });
  });
  it("iPhone Safari, Windows Edge, Mac, Linux Firefox", () => {
    expect(parseDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1", 390, 844))
      .toMatchObject({ deviceType: "iphone", os: "iOS 17.5 · iPhone", browser: "Safari 17" });
    expect(parseDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 Edg/126.0", 1920, 1080))
      .toMatchObject({ deviceType: "windows", browser: "Edge 126" });
    expect(parseDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15", 1440, 900)).toMatchObject({ deviceType: "mac", os: "macOS" });
    expect(parseDevice("Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0", 1280, 720)).toMatchObject({ deviceType: "linux", browser: "Firefox 127" });
  });
  it("Android WebView etiketlenir; bilinmeyen UA 'other' olur", () => {
    expect(parseDevice("Mozilla/5.0 (Linux; Android 13; Pixel; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0 Mobile Safari/537.36", 400, 800).browser).toContain("WebView");
    expect(parseDevice("", 0, 0).deviceType).toBe("other");
  });
  it("Shadow Android uygulaması (ShadowAndroid/ imzası) ve cihaz modeli ayrıştırılır", () => {
    const d = parseDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 Version/4.0 Chrome/126.0 Mobile Safari/537.36 ShadowAndroid/1.0", 412, 915);
    expect(d.os).toBe("Android 14 · Pixel 8");
    expect(d.browser).toContain("Shadow Android uygulaması");
  });
});

describe("telemetri: IP arama (üçüncü taraf, istemci beyanı)", () => {
  beforeEach(() => _resetNetCacheForTests());
  it("başarılı yanıt alanlara eşlenir ve oturum boyunca tek istek yapılır", async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ success: true, ip: "203.0.113.7", country: "Türkiye", city: "İstanbul", connection: { isp: "ExampleNet" } }) })) as unknown as typeof fetch;
    expect(await lookupNet(f)).toEqual({ ip: "203.0.113.7", country: "Türkiye", city: "İstanbul", isp: "ExampleNet" });
    await lookupNet(f); expect(f).toHaveBeenCalledTimes(1);
  });
  it("ağ hatası / hatalı yanıt 'bilinmiyor' döndürür; asla fırlatmaz", async () => {
    expect((await lookupNet((async () => { throw new Error("offline"); }) as unknown as typeof fetch)).ip).toBe("bilinmiyor");
    _resetNetCacheForTests();
    expect((await lookupNet((async () => ({ ok: true, json: async () => ({ success: false }) })) as unknown as typeof fetch)).ip).toBe("bilinmiyor");
  });
  it("IP anahtarı SHA-256 (64 hex) ve büyük/küçük harf duyarsız", async () => {
    const k = await ipKeyOf("2001:DB8::1"); expect(k).toMatch(/^[0-9a-f]{64}$/); expect(await ipKeyOf("2001:db8::1")).toBe(k);
  });
});

describe("telemetri: geldiği kaynak (referrer)", () => {
  it("boş veya aynı site → 'doğrudan'; dış site → ana makine + yol", () => {
    expect(referrerOf("", "x.web.app")).toBe("doğrudan");
    expect(referrerOf("https://x.web.app/app/me", "x.web.app")).toBe("doğrudan");
    expect(referrerOf("https://l.instagram.com/?u=abc#x", "x.web.app")).toBe("l.instagram.com");
    expect(referrerOf("not a url", "x.web.app")).toBe("doğrudan");
  });
});
