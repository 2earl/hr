import { systemClock } from './adapters/system';
import { app } from './app';
import { DIGEST_CRON, runDailyUpkeep, sendDailyDigests } from './upkeep';

export { AccountEvents } from './account-events';

export default {
  fetch: app.fetch,
  /** Daily upkeep (retention, leavers, sessions) and the weekday digest (wrangler.jsonc `triggers`). */
  async scheduled(event: ScheduledController, env: Env) {
    if (event.cron === DIGEST_CRON) await sendDailyDigests(env, systemClock.now());
    else await runDailyUpkeep(env, systemClock.now());
  },
} satisfies ExportedHandler<Env>;
