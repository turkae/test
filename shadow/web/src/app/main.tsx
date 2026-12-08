import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "../shared/ui/tokens.css";
import "./app.css";
import "./ngl.css";
import { App } from "./App";
import { LocaleProvider } from "../shared/i18n/useLocale";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LocaleProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </LocaleProvider>
  </React.StrictMode>,
);
