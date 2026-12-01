import "@fontsource-variable/plus-jakarta-sans";
import "./style.css";
import { StrictMode, createElement } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(createElement(StrictMode, null, createElement(App)));
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
