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
    navigator.serviceWorker
      .register("sw.js")
      .then(reg => {
        const notify = () => window.dispatchEvent(new CustomEvent("sirna:sw-update"));
        if (reg.waiting && navigator.serviceWorker.controller) notify();
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) notify();
          });
        });
        const checkUpdate = () => reg.update().catch(() => {});
        window.addEventListener("focus", checkUpdate);
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") checkUpdate();
        });
      })
      .catch(() => {});
  });
  let notifiedController = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (notifiedController) return;
    notifiedController = true;
    window.dispatchEvent(new CustomEvent("sirna:sw-update"));
  });
}
