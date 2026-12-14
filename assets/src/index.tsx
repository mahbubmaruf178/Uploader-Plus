import { render } from "solid-js/web";
import "./index.css";
import { installGlobalErrorHandlers } from "@/lib/errorReporter";
import { installCustomAlertOverride } from "@/lib/dialog";
import App from "./App";

installGlobalErrorHandlers();
installCustomAlertOverride();

const root = document.getElementById("app");
if (root) {
  root.innerHTML = "";
  render(() => <App />, root);
}
