import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./components/projects/projects.css";
import { setAuthTokenGetter } from "@workspace/api-client-react";

setAuthTokenGetter(() => localStorage.getItem("slh_token"));

createRoot(document.getElementById("root")!).render(<App />);
