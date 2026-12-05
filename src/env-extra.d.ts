// Bindings `wrangler types` doesn't know about: secrets and optional test/self-hosting bindings.
// - ANTHROPIC_API_KEY: Claude API key (secret); without it, Hikmat Assist is unavailable.
// - AI_MODEL: overrides the model (default `claude-sonnet-5-5`).
// - MAIL_RELAY: receives outgoing email instead of Cloudflare Email Service (tests).
// - CLAUDE: routes model requests through a service instead of api.anthropic.com (tests, gateways).
interface Env {
  ANTHROPIC_API_KEY?: string;
  AI_MODEL?: string;
  CLAUDE?: Fetcher;
  MAIL_RELAY?: Fetcher;
}
declare namespace Cloudflare {
  interface Env {
    ANTHROPIC_API_KEY?: string;
    AI_MODEL?: string;
    CLAUDE?: Fetcher;
    MAIL_RELAY?: Fetcher;
  }
}
