import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { createCepBridge } from "./services/afterEffectsBridge.js";
import "./styles/global.css";
import "./styles/editor.css";
import "./styles/components.css";

const bridge = createCepBridge(window);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App bridge={bridge} />
  </StrictMode>,
);
