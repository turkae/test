import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PlatformPill, ShareGuide } from "./ShareGuide";

describe("ShareGuide", () => {
  it("Instagram: 4 adım, son adımda 'Instagram'da paylaş!' çağrısı yapılır", async () => {
    const go = vi.fn();
    render(<ShareGuide platform="instagram" onClose={() => {}} onGo={go} />);
    expect(screen.queryByTestId("guide-go")).toBeNull();
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId("guide-next"));
    expect(screen.getByTestId("guide-title")).toHaveTextContent("Bağlantıyı çerçevele");
    fireEvent.click(screen.getByTestId("guide-go"));
    await waitFor(() => expect(go).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("guide-go")).toHaveTextContent("Instagram'da paylaş!");
  });
  it("WhatsApp: tek adım, doğrudan 'WhatsApp'ta paylaş!'", () => {
    render(<ShareGuide platform="whatsapp" onClose={() => {}} onGo={() => {}} />);
    expect(screen.getByTestId("guide-go")).toHaveTextContent("WhatsApp'ta paylaş!");
    expect(screen.queryByTestId("guide-next")).toBeNull();
  });
  it("platform hapı seçimi bildirir", () => {
    const on = vi.fn();
    render(<PlatformPill value="instagram" onChange={on} />);
    fireEvent.click(screen.getByRole("radio", { name: "X" }));
    expect(on).toHaveBeenCalledWith("x");
  });
});
