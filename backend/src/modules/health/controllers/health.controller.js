import { databaseStatus } from '../../../config/database.js';
import { sendSuccess } from '../../../utils/response.js';

/**
 * Always answers 200 while the process is alive. Render restarts a service whose health
 * check fails, and restarting us would not fix a database outage.
 */
export function createHealthController({ env }) {
  return function getHealth(_req, res) {
    const database = databaseStatus();

    res.set('Cache-Control', 'no-store');
    sendSuccess(res, {
      status: database === 'up' ? 'ok' : 'degraded',
      database,
      version: env.RENDER_GIT_COMMIT?.slice(0, 7) ?? 'local',
      uptimeSeconds: Math.floor(process.uptime()),
    });
  };
}
