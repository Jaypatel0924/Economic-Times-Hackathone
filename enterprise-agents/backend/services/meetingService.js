// ============================================
// services/meetingService.js
// Meeting organization and task grouping
// ============================================
const { Task, Meeting } = require('../models');

/**
 * Format folder name from meeting datetime and title
 * Format: "YYYY-MM-DD HH:mm - Meeting Title"
 */
function formatFolderName(datetime, title) {
  const date = new Date(datetime);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  
  return `${year}-${month}-${day} ${hours}:${minutes} - ${title || 'Untitled Meeting'}`;
}

/**
 * Create or update meeting record
 */
async function createMeeting({ meetingId, title, datetime, transcript }) {
  try {
    const folderName = formatFolderName(datetime, title);
    
    let meeting = await Meeting.findOne({ meetingId });
    
    if (meeting) {
      // Update existing meeting
      meeting.title = title;
      meeting.datetime = datetime;
      meeting.folderName = folderName;
      meeting.transcript = transcript;
      await meeting.save();
    } else {
      // Create new meeting
      meeting = await Meeting.create({
        meetingId,
        title,
        datetime,
        folderName,
        transcript
      });
    }
    
    return { success: true, message: 'Meeting created/updated', meeting };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Get all meetings with task counts
 */
async function getAllMeetings() {
  try {
    const meetings = await Meeting.find().sort({ datetime: -1 });
    
    // Enhance with task counts
    const enhancedMeetings = await Promise.all(
      meetings.map(async (meeting) => {
        const taskCount = await Task.countDocuments({ meetingId: meeting.meetingId });
        const completedCount = await Task.countDocuments({ 
          meetingId: meeting.meetingId, 
          status: 'COMPLETED' 
        });
        
        return {
          ...meeting.toObject(),
          taskCount,
          completedCount,
          progressPercent: taskCount > 0 ? Math.round((completedCount / taskCount) * 100) : 0
        };
      })
    );

    return { success: true, meetings: enhancedMeetings };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Get a specific meeting with all its tasks
 * Can filter by user role and assignment
 */
async function getMeetingDetails(meetingId, userRole = null, userEmail = null) {
  try {
    const meeting = await Meeting.findOne({ meetingId });
    if (!meeting) {
      return { success: false, error: 'Meeting not found', statusCode: 404 };
    }

    // Get all tasks for this meeting
    let tasksQuery = { meetingId };
    
    // If user is employee, only show assigned tasks
    if (userRole === 'employee' && userEmail) {
      const user = require('../models').User.findOne({ email: userEmail });
      if (user) {
        // Employee sees only their own tasks
        tasksQuery.owner = user.name;
      }
    }
    // Owner/Admin sees all tasks
    
    const tasks = await Task.find(tasksQuery).sort({ priority: -1, deadline: 1 });
    
    const taskCount = tasks.length;
    const completedCount = tasks.filter(t => t.status === 'COMPLETED').length;
    const inProgressCount = tasks.filter(t => t.status === 'IN_PROGRESS').length;
    const pendingCount = tasks.filter(t => t.status === 'PENDING').length;
    
    return {
      success: true,
      meeting: {
        ...meeting.toObject(),
        tasks,
        taskCount,
        completedCount,
        inProgressCount,
        pendingCount,
        progressPercent: taskCount > 0 ? Math.round((completedCount / taskCount) * 100) : 0
      }
    };
  } catch (err) {
    return { success: false, error: err.message, statusCode: 500 };
  }
}

/**
 * Update task meeting information when a task is created
 */
async function addTaskToMeeting(taskId, meetingId, meetingTitle, meetingDateTime) {
  try {
    const folderName = formatFolderName(meetingDateTime, meetingTitle);
    
    await Task.findByIdAndUpdate(
      taskId,
      {
        meetingId,
        meetingTitle,
        meetingDateTime,
        meetingFolder: folderName
      },
      { new: true }
    );
    
    // Update meeting task count
    const taskCount = await Task.countDocuments({ meetingId });
    await Meeting.findOneAndUpdate(
      { meetingId },
      { taskCount },
      { new: true }
    );
    
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Get tasks grouped by meeting for dashboard view
 * Respects user access control
 */
async function getTasksByMeetingFolder(userRole, userEmail) {
  try {
    const meetings = await Meeting.find().sort({ datetime: -1 });
    
    const foldersData = [];
    
    for (const meeting of meetings) {
      // Build query for tasks
      let tasksQuery = { meetingId: meeting.meetingId };
      
      // If employee, only show assigned tasks
      if (userRole === 'employee' && userEmail) {
        const { User } = require('../models');
        const user = await User.findOne({ email: userEmail });
        if (user) {
          tasksQuery.owner = user.name;
        }
      }
      
      const tasks = await Task.find(tasksQuery);
      
      if (tasks.length > 0) { // Only include folders with tasks
        foldersData.push({
          folderName: meeting.folderName,
          meetingId: meeting.meetingId,
          meetingTitle: meeting.title,
          datetime: meeting.datetime,
          taskCount: tasks.length,
          completedCount: tasks.filter(t => t.status === 'COMPLETED').length,
          tasks: tasks.map(t => ({
            _id: t._id,
            title: t.title,
            description: t.description,
            owner: t.owner,
            status: t.status,
            priority: t.priority,
            deadline: t.deadline,
            comments: t.comments || [],
            completionFile: t.completionFile || null
          }))
        });
      }
    }
    
    return { success: true, folders: foldersData };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

module.exports = {
  formatFolderName,
  createMeeting,
  getAllMeetings,
  getMeetingDetails,
  addTaskToMeeting,
  getTasksByMeetingFolder
};
