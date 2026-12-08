import { describe, expect, it } from "vitest";
import { feedLinkPath } from "./adminService";

describe("feedLinkPath", () => {
  it("ngl ve soru zarı → /u/<kullanıcı>; kart → ?c=<kart>", () => {
    expect(feedLinkPath({ recipientName: "ali", questionId: "" })).toBe("/u/ali");
    expect(feedLinkPath({ recipientName: "ali", questionId: "c:ngl" })).toBe("/u/ali");
    expect(feedLinkPath({ recipientName: "ali", questionId: "c:tbh" })).toBe("/u/ali?c=tbh");
  });
});
