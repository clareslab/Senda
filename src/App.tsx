import { useEffect } from "react";

import { HomePage } from "./pages/HomePage";
import { initializeTelegram } from "./services/telegram";

export function App() {
  useEffect(() => {
    initializeTelegram();
  }, []);

  return <HomePage />;
}
