import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";

const renderAt = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);

describe("kullanıcı uygulaması", () => {
  it("ana sayfa marka, slogan ve yapılandırma durumunu gösterir", () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1, name: "SHADOW" })).toBeInTheDocument();
    expect(screen.getByText("SIRLARIN. DÜNYAN.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Firebase yapılandırılmadı");
  });
  it("profil yolu henüz mesaj gönderme sunmaz ve bunu açıkça söyler", () => {
    renderAt("/ornek");
    expect(screen.getByText("@ornek")).toBeInTheDocument();
    expect(screen.getByText(/Henüz mesaj gönderilemez/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
