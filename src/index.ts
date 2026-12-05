import { systemClock } from './adapters/system';
import { app } from './app';
import { runDailyUpkeep } from './upkeep';

export { AccountEvents } from './account-events';

export default {
  fetch: app.fetch,
  /** Daily upkeep: retention erasure and expired sessions (wrangler.jsonc `triggers`). */
  async scheduled(_event: ScheduledController, env: Env) {
    await runDailyUpkeep(env, systemClock.now());
  },
} satisfies ExportedHandler<Env>;
