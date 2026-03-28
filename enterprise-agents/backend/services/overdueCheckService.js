// ============================================
// services/overdueCheckService.js
// Scheduled job to check for overdue tasks and send alerts
// ============================================
const cron = require('node-cron');
const { Task, User } = require('../models');
const { sendOverdueTaskEmail } = require('./communicationService');
const { logAction } = require('./loggerService');

let overdueCheckJob = null;
let isRunning = false;

/**
 * Check for tasks that are overdue but haven't had emails sent yet
 * Send email to the task owner
 */
async function checkForOverdueTasks() {
  if (isRunning) {
    console.log('⏳ Overdue check already running, skipping...');
    return;
  }

  isRunning = true;
  const checkId = `check_${Date.now()}`;

  try {
    console.log(`\n🔍 [OverdueCheck-${checkId}] Starting overdue task scan...`);

    // Find all tasks that are:
    // 1. NOT completed
    // 2. Have a deadline that's in the past
    // 3. Haven't had an overdue email sent yet
    const now = new Date();
    const overdueTasks = await Task.find({
      status: { $ne: 'COMPLETED' },
      deadline: { $lt: now },
      overdueEmailSent: false
    });

    console.log(`📊 [OverdueCheck-${checkId}] Found ${overdueTasks.length} overdue tasks without email notification`);

    if (overdueTasks.length === 0) {
      await logAction({
        agentName: 'OrchestratorAgent',
        action: '✅ No new overdue tasks detected',
        status: 'INFO',
        details: { checkId, timestamp: new Date().toISOString() }
      });
      isRunning = false;
      return;
    }

    // Process each overdue task
    let emailsSent = 0;
    let emailsFailed = 0;

    for (const task of overdueTasks) {
      try {
        // Skip if task has no owner or is unassigned
        if (!task.owner || task.owner === 'UNASSIGNED') {
          console.log(`⏭️  Skipping task "${task.title}" - UNASSIGNED`);
          continue;
        }

        // Find the owner's email
        let ownerEmail = task.ownerEmail;

        if (!ownerEmail) {
          // Try to find email from User model
          const ownerUser = await User.findOne(
            { $or: [{ name: task.owner }, { email: task.owner }] },
            { email: 1 }
          );
          ownerEmail = ownerUser?.email;
        }

        // If still no email, skip this task
        if (!ownerEmail) {
          console.log(`⚠️  No email found for owner "${task.owner}" of task "${task.title}"`);
          await logAction({
            agentName: 'OrchestratorAgent',
            action: `⚠️ Could not find email for task owner "${task.owner}"`,
            status: 'FAILURE',
            details: { taskId: task._id, taskTitle: task.title, owner: task.owner }
          });
          continue;
        }

        // Calculate days overdue
        const daysOverdue = Math.floor((now - new Date(task.deadline)) / (1000 * 60 * 60 * 24));

        // Send email
        const emailResult = await sendOverdueTaskEmail({
          to: ownerEmail,
          ownerName: task.owner,
          taskTitle: task.title,
          description: task.description || '',
          deadline: task.deadline,
          priority: task.priority || 'HIGH',
          daysOverdue
        });

        if (emailResult.success) {
          // Mark email as sent
          await Task.updateOne(
            { _id: task._id },
            { overdueEmailSent: true }
          );

          emailsSent++;

          await logAction({
            agentName: 'OrchestratorAgent',
            action: `📧 Overdue alert email sent to ${ownerEmail}`,
            status: 'SUCCESS',
            details: {
              taskId: task._id,
              taskTitle: task.title,
              owner: task.owner,
              ownerEmail,
              daysOverdue,
              priority: task.priority
            }
          });

          console.log(`✅ Email sent for task: "${task.title}" (${daysOverdue} days overdue)`);
        } else {
          emailsFailed++;

          await logAction({
            agentName: 'OrchestratorAgent',
            action: `❌ Failed to send overdue alert for "${task.title}": ${emailResult.error}`,
            status: 'FAILURE',
            details: {
              taskId: task._id,
              taskTitle: task.title,
              owner: task.owner,
              error: emailResult.error
            }
          });

          console.log(`❌ Failed to send email for task: "${task.title}" - ${emailResult.error}`);
        }
      } catch (err) {
        emailsFailed++;
        console.error(`❌ Error processing task ${task._id}:`, err.message);

        await logAction({
          agentName: 'OrchestratorAgent',
          action: `❌ Error sending overdue alert for "${task.title}"`,
          status: 'FAILURE',
          details: {
            taskId: task._id,
            taskTitle: task.title,
            error: err.message
          }
        });
      }
    }

    console.log(`\n📊 [OverdueCheck-${checkId}] Summary:`);
    console.log(`   ✅ Emails sent: ${emailsSent}`);
    console.log(`   ❌ Emails failed: ${emailsFailed}`);
    console.log(`   Total processed: ${emailsSent + emailsFailed}/${overdueTasks.length}\n`);

    await logAction({
      agentName: 'OrchestratorAgent',
      action: `✅ Overdue task check completed`,
      status: 'SUCCESS',
      details: {
        checkId,
        tasksFound: overdueTasks.length,
        emailsSent,
        emailsFailed,
        timestamp: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error(`❌ [OverdueCheck-${checkId}] Error in overdue check:`, err.message);

    await logAction({
      agentName: 'OrchestratorAgent',
      action: `❌ Overdue check failed`,
      status: 'FAILURE',
      details: {
        checkId,
        error: err.message,
        timestamp: new Date().toISOString()
      }
    });
  } finally {
    isRunning = false;
  }
}

/**
 * Start the scheduled overdue check job
 * Runs every 30 minutes
 */
function startOverdueCheckSchedule() {
  if (overdueCheckJob) {
    console.log('⚠️  Overdue check schedule already running');
    return;
  }

  // Run every 30 minutes (*/30 * * * *)
  overdueCheckJob = cron.schedule('*/30 * * * *', async () => {
    console.log(`⏰ [${new Date().toISOString()}] Running scheduled overdue task check...`);
    await checkForOverdueTasks();
  });

  console.log('✅ Overdue task check schedule started (every 30 minutes)');
}

/**
 * Stop the scheduled job
 */
function stopOverdueCheckSchedule() {
  if (overdueCheckJob) {
    overdueCheckJob.stop();
    overdueCheckJob = null;
    console.log('🛑 Overdue task check schedule stopped');
  }
}

/**
 * Manually trigger the check (for testing or immediate execution)
 */
async function triggerOverdueCheck() {
  console.log('🔔 Manually triggering overdue task check...');
  await checkForOverdueTasks();
}

module.exports = {
  checkForOverdueTasks,
  startOverdueCheckSchedule,
  stopOverdueCheckSchedule,
  triggerOverdueCheck
};
