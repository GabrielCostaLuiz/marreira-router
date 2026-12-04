export default {
  id: "anthropic",
  priority: 30,
  alias: "anthropic",
  display: {
    name: "Anthropic",
    icon: "smart_toy",
    color: "#D97757",
    textIcon: "AN",
    website: "https://console.anthropic.com",
    notice: {
      apiKeyUrl: "https://console.anthropic.com/settings/keys",
    },
  },
  category: "apikey",
  transport: {
    baseUrl: "https://api.anthropic.com/v1/messages",
    format: "claude",
    headers: {
      "anthropic-version": "2023-06-01",
      // marreira-router (vendor/patches/010): without "claude-code-20250219". That flag, like the Claude Code phrase the
      // translator puts in `system`, marks the request as Claude Code traffic; on a plain API key Anthropic then answers
      // 400 "credit balance is too low" although the key has credit. Checked live on 2026-12-01: one funded key answers
      // 200 without the flag and 400 with it.
      "Anthropic-Beta": "interleaved-thinking-2025-05-14",
    },
  },
  models: [
    { id: "claude-sonnet-4-20250514", name: "Claude Sonnet 4" },
    { id: "claude-opus-4-20250514", name: "Claude Opus 4" },
    { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet" },
  ],
  serviceKinds: ["llm","imageToText"],
};
