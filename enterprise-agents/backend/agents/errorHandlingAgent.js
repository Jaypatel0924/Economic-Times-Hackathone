// ============================================
// agents/errorHandlingAgent.js
// Wraps API calls with retry + escalation logic
// ============================================
const { logAction } = require('../services/loggerService');

const ERROR_PROBABILITY = parseFloat(process.env.ERROR_PROBABILITY || '0.3');
const MAX_RETRIES = 2;

/**
 * Simulate a flaky external API call.
 * Randomly throws an error based on ERROR_PROBABILITY.
 */
async function flakyApiCall(fn) {
  if (Math.random() < ERROR_PROBABILITY) {
    throw new Error('Simulated API failure (30% probability)');
  }
  return fn();
}

/**
 * Execute a function with automatic retry and escalation.
 *
 * @param {Function} fn          - Async function to execute
 * @param {object}  opts
 * @param {string}  opts.agentName    - Which agent owns this call
 * @param {string}  opts.action       - Label for logging
 * @param {string}  opts.workflowId   - Current workflow run ID
 * @param {number}  opts.step         - Orchestrator step number
 * @param {boolean} opts.simulate     - Whether to inject random failures
 * @returns {object} { result, retries, escalated }
 */
async function withRetry(fn, { agentName, action, workflowId, step, simulate = false }) {
  let lastError;
  let retries = 0;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      // On first attempt, maybe inject a failure for demo purposes
      const result = simulate && attempt === 0
        ? await flakyApiCall(fn)
        : await fn();

      // ── SUCCESS ─────────────────────────────
      const status = retries > 0 ? 'SUCCESS' : 'SUCCESS';
      await logAction({
        agentName: 'ErrorHandlingAgent',
        action: retries > 0
          ? `✅ Retry ${retries} succeeded for: ${action}`
          : `✅ ${action} succeeded on first attempt`,
        status: 'SUCCESS',
        details: { attempt: attempt + 1, retries },
        workflowId,
        step
      });

      return { result, retries, escalated: false };

    } catch (err) {
      lastError = err;
      retries++;

      if (attempt < MAX_RETRIES) {
        // ── RETRY ────────────────────────────
        await logAction({
          agentName: 'ErrorHandlingAgent',
          action: `⚠️ Attempt ${attempt + 1} failed for "${action}" — retrying... (${err.message})`,
          status: 'RETRY',
          details: { attempt: attempt + 1, error: err.message },
          workflowId,
          step
        });

        // Exponential backoff: 500ms, 1000ms
        await new Promise(r => setTimeout(r, 500 * (attempt + 1)));

      } else {
        // ── ESCALATE ─────────────────────────
        await logAction({
          agentName: 'ErrorHandlingAgent',
          action: `🚨 All ${MAX_RETRIES} retries exhausted for "${action}" — ESCALATING to supervisor`,
          status: 'ESCALATED',
          details: { totalRetries: retries, finalError: err.message },
          workflowId,
          step
        });

        return {
          result: null,
          retries,
          escalated: true,
          error: err.message
        };
      }
    }
  }
}

module.exports = { withRetry, flakyApiCall };
