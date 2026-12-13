export {};

declare global {
  interface TelegramWebApp {
    initData: string;
    initDataUnsafe: Record<string, unknown>;
    colorScheme: "light" | "dark";
    themeParams: Record<string, string>;
    viewportHeight: number;
    isExpanded: boolean;
    ready(): void;
    expand(): void;
    close(): void;
  }

  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}
