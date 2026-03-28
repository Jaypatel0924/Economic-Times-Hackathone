// ============================================
// pages/MeetingFolders.js
// Meeting-based Task Organization View
// Tasks organized by meeting folders with access control
// ============================================
import React, { useState, useEffect } from 'react';
import MeetingDetailsModal from '../components/MeetingDetailsModal';

export default function MeetingFolders({ user, token, notify }) {
  const [folders, setFolders] = useState([]);
  const [expandedFolder, setExpandedFolder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, pending, inprogress, completed
  const [assignmentModal, setAssignmentModal] = useState({
    isOpen: false,
    taskId: null,
    taskTitle: '',
    folderIndex: null,
    taskIndex: null,
    selectedUser: '',
    availableUsers: []
  });
  const [fileUploadModal, setFileUploadModal] = useState({
    isOpen: false,
    taskId: null,
    taskTitle: '',
    file: null,
    uploading: false
  });
  const [descriptionModal, setDescriptionModal] = useState({
    isOpen: false,
    taskId: null,
    taskTitle: '',
    description: '',
    folderIndex: null,
    taskIndex: null,
    saving: false
  });
  const [taskDetailsModal, setTaskDetailsModal] = useState({
    isOpen: false,
    taskId: null,
    taskTitle: '',
    task: null,
    comment: '',
    newStatus: '',
    saving: false,
    folderIndex: null,
    taskIndex: null
  });
  const [meetingDetailsModal, setMeetingDetailsModal] = useState({
    isOpen: false,
    meetingId: null
  });

  useEffect(() => {
    loadFolders();
    loadEmployees();
  }, []);

  const loadEmployees = async () => {
    try {
      const response = await fetch('http://localhost:5000/api/users/employees', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.employees) {
          const employeeNames = data.employees.map(emp => emp.name);
          setAssignmentModal(prev => ({
            ...prev,
            availableUsers: employeeNames
          }));
        }
      }
    } catch (err) {
      // Fallback to hardcoded list if API fails
      console.error('Failed to fetch employees:', err);
    }
  };

  const loadFolders = async () => {
    try {
      setLoading(true);
      const response = await fetch('http://localhost:5000/api/meetings/folders/all', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!response.ok) {
        throw new Error('Failed to load meetings');
      }

      const data = await response.json();
      if (data.success) {
        setFolders(data.folders || []);
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const toggleFolder = (folderName) => {
    setExpandedFolder(expandedFolder === folderName ? null : folderName);
  };

  const handleAssignTask = (taskId, taskTitle, folderIndex, taskIndex) => {
    setAssignmentModal({
      ...assignmentModal,
      isOpen: true,
      taskId,
      taskTitle,
      folderIndex,
      taskIndex,
      selectedUser: ''
    });
  };

  const handleConfirmAssignment = async () => {
    if (!assignmentModal.selectedUser) {
      notify('Please select a user to assign', 'error');
      return;
    }
    try {
      const taskId = assignmentModal.taskId;
      
      // Call backend API to update task ownership
      const response = await fetch(`http://localhost:5000/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          owner: assignmentModal.selectedUser,
          status: 'PENDING' // Reset status to PENDING when assigned
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update task on server');
      }

      // Update local state
      const updatedFolders = [...folders];
      if (assignmentModal.folderIndex !== null && assignmentModal.taskIndex !== null) {
        updatedFolders[assignmentModal.folderIndex].tasks[assignmentModal.taskIndex].owner = assignmentModal.selectedUser;
        updatedFolders[assignmentModal.folderIndex].tasks[assignmentModal.taskIndex].status = 'PENDING';
        setFolders(updatedFolders);
      }
      setAssignmentModal({ ...assignmentModal, isOpen: false });
      notify(`Task assigned to ${assignmentModal.selectedUser}!`, 'success');
    } catch (err) {
      notify(err.message || 'Failed to assign task', 'error');
    }
  };

  const handleOpenFileUpload = (taskId, taskTitle) => {
    setFileUploadModal({
      isOpen: true,
      taskId,
      taskTitle,
      file: null,
      uploading: false
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 100 * 1024 * 1024) {
        notify('File must be smaller than 100MB', 'error');
        return;
      }
      setFileUploadModal(prev => ({ ...prev, file }));
    }
  };

  const handleUploadFile = async () => {
    if (!fileUploadModal.file) {
      notify('Please select a file', 'error');
      return;
    }

    setFileUploadModal(prev => ({ ...prev, uploading: true }));
    
    try {
      const formData = new FormData();
      formData.append('file', fileUploadModal.file);
      formData.append('taskId', fileUploadModal.taskId);
      formData.append('uploadedBy', user.name);
      formData.append('taskTitle', fileUploadModal.taskTitle);

      console.log('Uploading file:', {
        taskId: fileUploadModal.taskId,
        fileName: fileUploadModal.file.name,
        fileSize: fileUploadModal.file.size
      });

      const response = await fetch('http://localhost:5000/api/tasks/upload-completion', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'File upload failed');
      }

      notify(`File uploaded successfully: ${fileUploadModal.file.name}`, 'success');
      setFileUploadModal({ isOpen: false, taskId: null, taskTitle: '', file: null, uploading: false });
      loadFolders(); // Refresh tasks
    } catch (err) {
      console.error('Upload error:', err);
      notify(err.message || 'Failed to upload file', 'error');
    } finally {
      setFileUploadModal(prev => ({ ...prev, uploading: false }));
    }
  };

  const handleOpenDescriptionModal = (taskId, taskTitle, currentDescription, folderIndex, taskIndex) => {
    setDescriptionModal({
      isOpen: true,
      taskId,
      taskTitle,
      description: currentDescription || '',
      folderIndex,
      taskIndex,
      saving: false
    });
  };

  const handleSaveDescription = async () => {
    setDescriptionModal(prev => ({ ...prev, saving: true }));
    
    try {
      const response = await fetch(`http://localhost:5000/api/tasks/${descriptionModal.taskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          description: descriptionModal.description
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update task description');
      }

      // Update local state
      const updatedFolders = [...folders];
      if (descriptionModal.folderIndex !== null && descriptionModal.taskIndex !== null) {
        updatedFolders[descriptionModal.folderIndex].tasks[descriptionModal.taskIndex].description = descriptionModal.description;
        setFolders(updatedFolders);
      }

      setDescriptionModal({ isOpen: false, taskId: null, taskTitle: '', description: '', folderIndex: null, taskIndex: null, saving: false });
      notify('Task description updated successfully!', 'success');
    } catch (err) {
      notify(err.message || 'Failed to update description', 'error');
    } finally {
      setDescriptionModal(prev => ({ ...prev, saving: false }));
    }
  };

  const handleOpenTaskDetails = (task, folderIndex, taskIndex) => {
    setTaskDetailsModal({
      isOpen: true,
      taskId: task._id || taskIndex,
      taskTitle: task.title,
      task: task,
      comment: '',
      newStatus: task.status,
      saving: false,
      folderIndex,
      taskIndex
    });
  };

  const handleSubmitComment = async () => {
    if (!taskDetailsModal.comment.trim()) {
      notify('Please write a comment', 'error');
      return;
    }

    setTaskDetailsModal(prev => ({ ...prev, saving: true }));
    
    try {
      const response = await fetch(`http://localhost:5000/api/tasks/${taskDetailsModal.taskId}/comment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          comment: taskDetailsModal.comment,
          commentedBy: user.name
        })
      });

      if (!response.ok) {
        throw new Error('Failed to add comment');
      }

      notify('Comment added successfully!', 'success');
      setTaskDetailsModal(prev => ({ ...prev, comment: '' }));
      loadFolders(); // Refresh tasks
    } catch (err) {
      notify(err.message || 'Failed to add comment', 'error');
    } finally {
      setTaskDetailsModal(prev => ({ ...prev, saving: false }));
    }
  };

  const handleChangeStatus = async () => {
    if (taskDetailsModal.newStatus === taskDetailsModal.task?.status) {
      notify('Status is the same', 'info');
      return;
    }

    // Check role: Only employees and managers can perform tasks
    if (user?.role === 'admin' || user?.role === 'owner') {
      notify('❌ Admins and Owners cannot perform tasks. Only managers and employees can execute tasks.', 'error');
      return;
    }

    setTaskDetailsModal(prev => ({ ...prev, saving: true }));
    
    try {
      const response = await fetch(`http://localhost:5000/api/tasks/${taskDetailsModal.taskId}/perform`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          status: taskDetailsModal.newStatus
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update status');
      }

      // Update local state
      const updatedFolders = [...folders];
      if (taskDetailsModal.folderIndex !== null && taskDetailsModal.taskIndex !== null) {
        updatedFolders[taskDetailsModal.folderIndex].tasks[taskDetailsModal.taskIndex].status = taskDetailsModal.newStatus;
        setFolders(updatedFolders);
      }

      notify(`✓ Status changed to ${taskDetailsModal.newStatus}!`, 'success');
      setTaskDetailsModal(prev => ({ ...prev, isOpen: false }));
    } catch (err) {
      notify(err.message || 'Failed to change status', 'error');
    } finally {
      setTaskDetailsModal(prev => ({ ...prev, saving: false }));
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'COMPLETED':
        return '#4caf50';
      case 'IN_PROGRESS':
        return '#2196f3';
      case 'PENDING':
        return '#ff9800';
      case 'ESCALATED':
        return '#f44336';
      default:
        return '#999';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'COMPLETED':
        return '✓';
      case 'IN_PROGRESS':
        return '⟳';
      case 'PENDING':
        return '◯';
      case 'ESCALATED':
        return '⚠';
      default:
        return '?';
    }
  };

  const getPriorityBadge = (priority) => {
    const colors = {
      CRITICAL: '#f44336',
      HIGH: '#ff9800',
      MEDIUM: '#2196f3',
      LOW: '#4caf50'
    };
    return colors[priority] || '#999';
  };

  const filterTasks = (tasks) => {
    let filtered = tasks;
    
    // If user is employee, only show tasks assigned to them
    if (user?.role === 'employee' && user?.name) {
      const employeeName = user.name.trim();
      filtered = filtered.filter(t => {
        const taskOwner = (t.owner || '').trim();
        // Show task if it's assigned to this employee
        return taskOwner === employeeName;
      });
    }
    
    // Apply status filter
    if (filter === 'all') return filtered;
    return filtered.filter(t => t.status === filter.toUpperCase());
  };

  if (loading) {
    return (
      <div className="meeting-folders">
        <div className="loading">Loading meeting folders...</div>
      </div>
    );
  }

  if (folders.length === 0) {
    return (
      <div className="meeting-folders">
        <div className="empty-state">
          <div className="empty-icon">📁</div>
          <h3>No Meeting Tasks Yet</h3>
          <p>Create a meeting and extract tasks to see them organized here.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="meeting-folders">
      <div className="folder-header">
        <h2>Meeting Task Folders</h2>
        <p>Tasks organized by meeting date and time</p>
        <p className="user-info">Logged in as: <strong>{user.name}</strong> ({user.role})</p>
      </div>

      <div className="folder-filter">
        <button
          className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          All Tasks
        </button>
        <button
          className={`filter-btn ${filter === 'pending' ? 'active' : ''}`}
          onClick={() => setFilter('pending')}
        >
          Pending
        </button>
        <button
          className={`filter-btn ${filter === 'inprogress' ? 'active' : ''}`}
          onClick={() => setFilter('inprogress')}
        >
          In Progress
        </button>
        <button
          className={`filter-btn ${filter === 'completed' ? 'active' : ''}`}
          onClick={() => setFilter('completed')}
        >
          Completed
        </button>
      </div>

      <div className="folders-container">
        {folders.map(folder => {
          const filteredTasks = filterTasks(folder.tasks);
          const isExpanded = expandedFolder === folder.folderName;

          return (
            <div key={folder.meetingId} className="folder-item">
              <div
                className={`folder-header-bar ${isExpanded ? 'expanded' : ''}`}
                onClick={() => toggleFolder(folder.folderName)}
              >
                <div className="folder-toggle">
                  <span className="toggle-icon">{isExpanded ? '▼' : '▶'}</span>
                  <span className="folder-icon">📁</span>
                </div>

                <div className="folder-info">
                  <div className="folder-name">{folder.folderName}</div>
                  <div className="folder-meta">
                    {folder.taskCount} tasks · {folder.completedCount} completed
                  </div>
                </div>

                <div className="folder-progress">
                  <div className="progress-bar">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${(folder.completedCount / folder.taskCount) * 100}%`,
                        backgroundColor: folder.completedCount === folder.taskCount ? 'var(--green)' : 'var(--accent)'
                      }}
                    ></div>
                  </div>
                  <span className="progress-text">
                    {Math.round((folder.completedCount / folder.taskCount) * 100)}%
                  </span>
                </div>

                <button
                  className="btn-icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMeetingDetailsModal({
                      isOpen: true,
                      meetingId: folder.meetingId
                    });
                  }}
                  style={{
                    background: 'var(--accent)',
                    color: '#000',
                    border: 'none',
                    borderRadius: 'var(--radius)',
                    padding: '6px 12px',
                    cursor: 'pointer',
                    fontSize: 11,
                    fontWeight: 600,
                    minWidth: 80,
                    marginLeft: 12
                  }}
                  title="View meeting details and attendees"
                >
                  📋 Details
                </button>
              </div>

              {isExpanded && filteredTasks.length > 0 && (
                <div className="folder-tasks">
                  {filteredTasks.map((task, idx) => (
                    <div key={idx} className="task-item">
                      <div className="task-left">
                        <div
                          className="task-status"
                          style={{ backgroundColor: getStatusColor(task.status) }}
                          title={task.status}
                        >
                          {getStatusIcon(task.status)}
                        </div>
                        <div className="task-content">
                          <div className="task-title">{task.title}</div>
                          <div className="task-meta">
                            Owner: <strong>{task.owner}</strong>
                          </div>
                          {task.description && (
                            <div className="task-description">
                              {task.description}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="task-right">
                        <div
                          className="task-priority"
                          style={{ backgroundColor: getPriorityBadge(task.priority) }}
                        >
                          {task.priority}
                        </div>
                        {task.deadline && (
                          <div className="task-deadline">
                            {new Date(task.deadline).toLocaleDateString()}
                          </div>
                        )}
                        {task.owner === 'UNASSIGNED' && (
                          <button 
                            className="assign-btn"
                            onClick={() => handleAssignTask(task._id || idx, task.title, folders.indexOf(folder), folder.tasks.indexOf(task))}
                          >
                            👤 Assign
                          </button>
                        )}
                        {user?.role !== 'employee' && (
                          <>
                            <button 
                              className="edit-btn"
                              onClick={() => handleOpenDescriptionModal(task._id || idx, task.title, task.description, folders.indexOf(folder), folder.tasks.indexOf(task))}
                              title="Edit task description/instructions"
                            >
                              📝 Details
                            </button>
                            <button 
                              className="work-btn"
                              onClick={() => handleOpenTaskDetails(task, folders.indexOf(folder), folder.tasks.indexOf(task))}
                              title="View submitted comments and files"
                            >
                              👁️ View Submitted
                            </button>
                          </>
                        )}
                        {user?.role === 'employee' && task.owner === user?.name && (
                          <button 
                            className="work-btn"
                            onClick={() => handleOpenTaskDetails(task, folders.indexOf(folder), folder.tasks.indexOf(task))}
                            title="View task, add comments, change status"
                          >
                            💼 My Task
                          </button>
                        )}
                        {task.status === 'COMPLETED' && task.owner === user?.name && (
                          <button 
                            className="upload-btn"
                            onClick={() => handleOpenFileUpload(task._id || idx, task.title)}
                            title="Upload completion files"
                          >
                            📤 Upload
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isExpanded && filteredTasks.length === 0 && (
                <div className="folder-empty">
                  No {filter !== 'all' ? filter : 'tasks'} in this folder
                </div>
              )}
            </div>
          );
        })}
      </div>

      <style>{`
        .meeting-folders {
          padding: 30px;
          background: var(--bg-base);
          min-height: 100vh;
        }

        .folder-header {
          margin-bottom: 30px;
          background: var(--bg-elevated);
          padding: 25px;
          border-radius: 8px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.3);
          border: 1px solid var(--border);
        }

        .folder-header h2 {
          margin: 0 0 10px 0;
          font-size: 28px;
          color: var(--text-primary);
        }

        .folder-header p {
          margin: 5px 0;
          color: var(--text-secondary);
          font-size: 14px;
        }

        .user-info {
          margin-top: 15px;
          padding-top: 15px;
          border-top: 1px solid var(--border);
          color: var(--accent);
          font-size: 13px;
        }

        .folder-filter {
          display: flex;
          gap: 10px;
          margin-bottom: 25px;
          flex-wrap: wrap;
        }

        .filter-btn {
          padding: 10px 16px;
          background: var(--bg-surface);
          border: 2px solid var(--border);
          border-radius: 6px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 600;
          transition: all 0.2s;
          color: var(--text-secondary);
        }

        .filter-btn:hover {
          border-color: var(--accent);
          color: var(--accent);
        }

        .filter-btn.active {
          background: var(--accent);
          border-color: var(--accent);
          color: var(--bg-base);
        }

        .folders-container {
          display: grid;
          gap: 15px;
        }

        .folder-item {
          background: var(--bg-elevated);
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 2px 4px rgba(0,0,0,0.3);
          transition: box-shadow 0.2s;
          border: 1px solid var(--border);
        }

        .folder-item:hover {
          box-shadow: 0 4px 12px rgba(0, 212, 255, 0.2);
        }

        .folder-header-bar {
          display: grid;
          grid-template-columns: auto 1fr auto;
          gap: 20px;
          align-items: center;
          padding: 16px 20px;
          cursor: pointer;
          user-select: none;
          transition: background 0.2s;
          border-left: 4px solid var(--accent);
        }

        .folder-header-bar:hover {
          background: var(--bg-hover);
        }

        .folder-header-bar.expanded {
          background: var(--bg-hover);
        }

        .folder-toggle {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 18px;
          color: var(--accent);
          min-width: 50px;
        }

        .toggle-icon {
          font-size: 12px;
          width: 20px;
          text-align: center;
        }

        .folder-icon {
          font-size: 20px;
        }

        .folder-info {
          min-width: 0;
        }

        .folder-name {
          font-size: 16px;
          font-weight: 600;
          color: var(--text-primary);
          margin-bottom: 4px;
        }

        .folder-meta {
          font-size: 12px;
          color: var(--text-muted);
        }

        .folder-progress {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 180px;
        }

        .progress-bar {
          flex: 1;
          height: 6px;
          background: var(--border);
          border-radius: 3px;
          overflow: hidden;
        }

        .progress-fill {
          height: 100%;
          transition: width 0.3s;
        }

        .progress-text {
          font-size: 12px;
          font-weight: 600;
          color: var(--text-secondary);
          min-width: 40px;
          text-align: right;
        }

        .folder-tasks {
          padding: 0 20px 15px;
          display: grid;
          gap: 10px;
        }

        .task-item {
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 15px;
          align-items: center;
          padding: 12px;
          background: var(--bg-surface);
          border-radius: 6px;
          border-left: 3px solid var(--border);
          transition: all 0.2s;
        }

        .task-item:hover {
          background: var(--bg-hover);
          border-left-color: var(--accent);
        }

        .task-left {
          display: flex;
          gap: 12px;
          align-items: flex-start;
          min-width: 0;
        }

        .task-status {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          font-weight: bold;
          flex-shrink: 0;
        }

        .task-content {
          min-width: 0;
        }

        .task-title {
          font-size: 14px;
          font-weight: 600;
          color: var(--text-primary);
          margin-bottom: 4px;
          word-break: break-word;
        }

        .task-meta {
          font-size: 12px;
          color: var(--text-muted);
          margin-bottom: 8px;
        }

        .task-description {
          font-size: 13px;
          color: var(--text-secondary);
          line-height: 1.5;
          padding: 8px 0;
          border-left: 3px solid var(--accent);
          padding-left: 10px;
          font-style: italic;
          background: var(--bg-elevated);
          padding: 8px 10px;
          border-radius: 3px;
        }

        .task-right {
          display: flex;
          gap: 10px;
          align-items: center;
          justify-content: flex-end;
        }

        .task-priority {
          padding: 4px 10px;
          border-radius: 4px;
          color: white;
          font-size: 11px;
          font-weight: 600;
          white-space: nowrap;
        }

        .task-deadline {
          font-size: 12px;
          color: var(--text-secondary);
          white-space: nowrap;
        }

        .folder-empty {
          padding: 20px;
          text-align: center;
          color: var(--text-muted);
          font-size: 14px;
          background: var(--bg-surface);
        }

        .empty-state {
          text-align: center;
          padding: 60px 20px;
          color: var(--text-muted);
        }

        .empty-icon {
          font-size: 60px;
          margin-bottom: 20px;
          opacity: 0.5;
        }

        .empty-state h3 {
          margin: 0 0 10px 0;
          font-size: 20px;
          color: var(--text-secondary);
        }

        .empty-state p {
          margin: 0;
          font-size: 14px;
        }

        .loading {
          text-align: center;
          padding: 40px 20px;
          color: var(--text-muted);
        }

        @media (max-width: 768px) {
          .folder-header-bar {
            grid-template-columns: auto 1fr;
            gap: 10px;
          }

          .folder-progress {
            display: none;
          }

          .task-item {
            grid-template-columns: 1fr;
          }

          .task-right {
            justify-content: flex-start;
          }

          .assign-btn {
            padding: 6px 12px;
            font-size: 12px;
          }
        }

        .assign-btn {
          padding: 8px 14px;
          background: var(--accent);
          border: none;
          border-radius: 4px;
          color: var(--bg-base);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .assign-btn:hover {
          opacity: 0.9;
          transform: translateY(-2px);
        }

        .assign-btn:active {
          transform: translateY(0);
        }

        .upload-btn {
          padding: 8px 14px;
          background: var(--green);
          border: none;
          border-radius: 4px;
          color: var(--bg-base);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          white-space: nowrap;
          flex-shrink: 0;
          margin-left: 8px;
        }

        .upload-btn:hover {
          opacity: 0.9;
          transform: translateY(-2px);
        }

        .upload-btn:active {
          transform: translateY(0);
        }

        .edit-btn {
          padding: 8px 14px;
          background: var(--yellow);
          border: none;
          border-radius: 4px;
          color: var(--bg-base);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          white-space: nowrap;
          flex-shrink: 0;
          margin-left: 8px;
        }

        .edit-btn:hover {
          opacity: 0.9;
          transform: translateY(-2px);
        }

        .edit-btn:active {
          transform: translateY(0);
        }

        .work-btn {
          padding: 8px 14px;
          background: var(--accent);
          border: none;
          border-radius: 4px;
          color: var(--bg-base);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          white-space: nowrap;
          flex-shrink: 0;
          margin-left: 8px;
        }

        .work-btn:hover {
          opacity: 0.9;
          transform: translateY(-2px);
        }

        .work-btn:active {
          transform: translateY(0);
        }

        /* Modal Styles */
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.7);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
        }

        .modal-content {
          background: var(--bg-elevated);
          border-radius: 8px;
          padding: 30px;
          min-width: 400px;
          max-width: 500px;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
          animation: slideUp 0.3s ease-out;
          border: 1px solid var(--border);
        }

        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .modal-header {
          font-size: 18px;
          font-weight: 700;
          margin-bottom: 16px;
          color: var(--text-primary);
        }

        .modal-task-info {
          font-size: 12px;
          color: var(--text-secondary);
          margin-bottom: 20px;
          padding: 12px;
          background: var(--bg-surface);
          border-radius: 4px;
          font-family: monospace;
          border: 1px solid var(--border);
        }

        .modal-form-group {
          margin-bottom: 20px;
        }

        .modal-form-label {
          display: block;
          font-size: 12px;
          font-weight: 600;
          margin-bottom: 8px;
          color: var(--text-secondary);
        }

        .modal-select {
          width: 100%;
          padding: 10px 12px;
          border-radius: 4px;
          border: 1px solid var(--border);
          font-size: 13px;
          font-family: inherit;
          background: var(--bg-surface);
          color: var(--text-primary);
          cursor: pointer;
        }

        .modal-select:hover {
          border-color: var(--accent);
        }

        .modal-select:focus {
          outline: none;
          border-color: var(--accent);
          box-shadow: 0 0 0 3px var(--accent-dim);
        }

        .modal-buttons {
          display: flex;
          gap: 12px;
          justify-content: flex-end;
        }

        .modal-btn {
          padding: 10px 20px;
          border-radius: 4px;
          border: none;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }

        .modal-btn-cancel {
          background: var(--bg-hover);
          color: var(--text-primary);
          border: 1px solid var(--border);
        }

        .modal-btn-cancel:hover {
          background: var(--border);
        }

        .modal-btn-assign {
          background: var(--accent);
          color: var(--bg-base);
        }

        .modal-btn-assign:hover {
          opacity: 0.9;
        }

        /* Task Details Modal Styles */
        .task-info-section {
          background: var(--bg-surface);
          padding: 15px;
          border-radius: 6px;
          margin-bottom: 20px;
          border-left: 4px solid var(--accent);
          border: 1px solid var(--border);
        }

        .info-label {
          font-size: 11px;
          font-weight: 700;
          color: var(--text-muted);
          text-transform: uppercase;
          margin-bottom: 6px;
          letter-spacing: 0.5px;
        }

        .comments-section {
          background: var(--accent-dim);
          padding: 15px;
          border-radius: 6px;
          margin-bottom: 15px;
          border-left: 4px solid var(--accent);
          border: 1px solid var(--border);
        }

        .section-title {
          font-size: 13px;
          font-weight: 700;
          color: var(--text-primary);
          margin-bottom: 12px;
        }
      `}</style>

      {/* Assignment Modal */}
      {assignmentModal.isOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">Assign Task</div>
            <div className="modal-task-info">
              Task: {assignmentModal.taskTitle}
            </div>

            <div className="modal-form-group">
              <label className="modal-form-label">Select User</label>
              <select
                value={assignmentModal.selectedUser}
                onChange={(e) => setAssignmentModal({ ...assignmentModal, selectedUser: e.target.value })}
                className="modal-select"
              >
                <option value="">-- Select a user --</option>
                {assignmentModal.availableUsers.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>

            <div className="modal-buttons">
              <button
                className="modal-btn modal-btn-cancel"
                onClick={() => setAssignmentModal({ ...assignmentModal, isOpen: false })}
              >
                Cancel
              </button>
              <button
                className="modal-btn modal-btn-assign"
                onClick={handleConfirmAssignment}
              >
                Assign Task
              </button>
            </div>
          </div>
        </div>
      )}

      {/* File Upload Modal */}
      {fileUploadModal.isOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">Upload Completion Files</div>
            <div className="modal-task-info">
              Task: {fileUploadModal.taskTitle}
            </div>

            <div className="modal-form-group">
              <label className="modal-form-label">Select File (Max 100MB)</label>
              <input
                type="file"
                onChange={handleFileChange}
                disabled={fileUploadModal.uploading}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '4px',
                  border: '1px solid #ddd',
                  fontSize: '13px',
                  cursor: fileUploadModal.uploading ? 'not-allowed' : 'pointer'
                }}
              />
              {fileUploadModal.file && (
                <div style={{
                  marginTop: '10px',
                  fontSize: '12px',
                  color: '#667eea',
                  fontWeight: 600
                }}>
                  ✓ Selected: {fileUploadModal.file.name} ({(fileUploadModal.file.size / 1024 / 1024).toFixed(2)}MB)
                </div>
              )}
            </div>

            <div className="modal-buttons">
              <button
                className="modal-btn modal-btn-cancel"
                onClick={() => setFileUploadModal({ isOpen: false, taskId: null, taskTitle: '', file: null, uploading: false })}
                disabled={fileUploadModal.uploading}
              >
                Cancel
              </button>
              <button
                className="modal-btn modal-btn-assign"
                onClick={handleUploadFile}
                disabled={!fileUploadModal.file || fileUploadModal.uploading}
                style={{
                  opacity: !fileUploadModal.file || fileUploadModal.uploading ? 0.5 : 1,
                  cursor: !fileUploadModal.file || fileUploadModal.uploading ? 'not-allowed' : 'pointer'
                }}
              >
                {fileUploadModal.uploading ? '⏳ Uploading...' : '📤 Upload File'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Description Modal */}
      {descriptionModal.isOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">Edit Task Description</div>
            <div className="modal-task-info">
              Task: {descriptionModal.taskTitle}
            </div>

            <div className="modal-form-group">
              <label className="modal-form-label">What should be done? (Instructions)</label>
              <textarea
                value={descriptionModal.description}
                onChange={(e) => setDescriptionModal({ ...descriptionModal, description: e.target.value })}
                disabled={descriptionModal.saving}
                placeholder="Enter detailed instructions about what needs to be done for this task..."
                style={{
                  width: '100%',
                  minHeight: '150px',
                  padding: '12px',
                  borderRadius: '4px',
                  border: '1px solid #ddd',
                  fontSize: '13px',
                  fontFamily: 'inherit',
                  resize: 'vertical',
                  cursor: descriptionModal.saving ? 'not-allowed' : 'text'
                }}
              />
            </div>

            <div className="modal-buttons">
              <button
                className="modal-btn modal-btn-cancel"
                onClick={() => setDescriptionModal({ isOpen: false, taskId: null, taskTitle: '', description: '', folderIndex: null, taskIndex: null, saving: false })}
                disabled={descriptionModal.saving}
              >
                Cancel
              </button>
              <button
                className="modal-btn modal-btn-assign"
                onClick={handleSaveDescription}
                disabled={descriptionModal.saving}
              >
                {descriptionModal.saving ? '💾 Saving...' : '💾 Save Description'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Details Modal - For Employees */}
      {taskDetailsModal.isOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '600px', maxHeight: '80vh', overflowY: 'auto' }}>
            <div className="modal-header">📋 {taskDetailsModal.taskTitle}</div>
            
            {/* Task Info */}
            <div className="task-info-section">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '20px' }}>
                <div>
                  <div className="info-label">Status</div>
                  {user?.role === 'employee' ? (
                    <select
                      value={taskDetailsModal.newStatus}
                      onChange={(e) => setTaskDetailsModal(prev => ({ ...prev, newStatus: e.target.value }))}
                      disabled={taskDetailsModal.saving}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '4px',
                        border: '1px solid #ddd',
                        fontSize: '13px',
                        backgroundColor: 'var(--bg-elevated)'
                      }}
                    >
                      <option value="PENDING">🔴 Pending</option>
                      <option value="IN_PROGRESS">🟡 In Progress</option>
                      <option value="COMPLETED">🟢 Completed</option>
                    </select>
                  ) : (
                    <div style={{ padding: '8px 12px', backgroundColor: 'var(--bg-surface)', borderRadius: '4px', fontSize: '13px', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                      {taskDetailsModal.task?.status === 'PENDING' && '🔴 Pending'}
                      {taskDetailsModal.task?.status === 'IN_PROGRESS' && '🟡 In Progress'}
                      {taskDetailsModal.task?.status === 'COMPLETED' && '🟢 Completed'}
                    </div>
                  )}
                </div>
                <div>
                  <div className="info-label">Owner</div>
                  <div style={{ padding: '8px 12px', backgroundColor: 'var(--bg-surface)', borderRadius: '4px', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                    {taskDetailsModal.task?.owner}
                  </div>
                </div>
              </div>
              {(user?.role === 'employee' || user?.role === 'manager') && taskDetailsModal.newStatus !== taskDetailsModal.task?.status && (
                <button
                  className="modal-btn modal-btn-assign"
                  onClick={handleChangeStatus}
                  disabled={taskDetailsModal.saving}
                  style={{ width: '100%', marginBottom: '20px' }}
                >
                  {taskDetailsModal.saving ? '⏳ Updating...' : '✓ Perform Task'}
                </button>
              )}
              {(user?.role === 'admin' || user?.role === 'owner') && (
                <div style={{
                  padding: '12px',
                  backgroundColor: '#e3f2fd',
                  border: '1px solid #2196f3',
                  borderRadius: '4px',
                  marginBottom: '20px',
                  color: '#1976d2',
                  fontSize: '0.9rem',
                  fontWeight: '500'
                }}>
                  👁️ <strong>View-Only Mode:</strong> Admins and Owners can only monitor tasks. Team members execute task updates.
                </div>
              )}
            </div>

            {/* Comments Section */}
            <div className="comments-section">
              <div className="section-title">💬 Comments & Updates</div>
              
              {/* Previous Comments Display */}
              {taskDetailsModal.task?.comments && taskDetailsModal.task.comments.length > 0 && (
                <div style={{
                  maxHeight: '200px',
                  overflowY: 'auto',
                  marginBottom: '15px',
                  padding: '12px',
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: '4px',
                  borderLeft: '3px solid var(--green)'
                }}>
                  <div style={{ fontSize: '12px', fontWeight: 'bold', marginBottom: '10px', color: '#666' }}>
                    Previous Comments ({taskDetailsModal.task.comments.length})
                  </div>
                  {taskDetailsModal.task.comments.map((cmt, idx) => (
                    <div key={idx} style={{
                      marginBottom: '10px',
                      paddingBottom: '10px',
                      borderBottom: idx < taskDetailsModal.task.comments.length - 1 ? '1px solid #e0e0e0' : 'none'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
                        <span style={{ fontWeight: 'bold', fontSize: '12px', color: '#333' }}>👤 {cmt.commentedBy}</span>
                        <span style={{ fontSize: '11px', color: '#999' }}>
                          {new Date(cmt.commentedAt).toLocaleDateString()} {new Date(cmt.commentedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div style={{ fontSize: '13px', color: '#555', lineHeight: '1.4' }}>
                        {cmt.comment}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              
              {/* Only show input for employees and managers/owners */}
              {(user?.role === 'employee' || user?.role === 'manager' || user?.role === 'owner') && (
                <>
                  <textarea
                    value={taskDetailsModal.comment}
                    onChange={(e) => setTaskDetailsModal(prev => ({ ...prev, comment: e.target.value }))}
                    disabled={taskDetailsModal.saving}
                    placeholder={user?.role === 'employee' ? 'Write your update, progress, or comments here...' : 'Write your feedback or response here...'}
                    style={{
                      width: '100%',
                      minHeight: '100px',
                      padding: '12px',
                      borderRadius: '4px',
                      border: '1px solid #ddd',
                      fontSize: '13px',
                      resize: 'vertical',
                      marginBottom: '10px',
                      fontFamily: 'inherit'
                    }}
                  />
                  
                  <button
                    className="modal-btn modal-btn-assign"
                    onClick={handleSubmitComment}
                    disabled={taskDetailsModal.saving || !taskDetailsModal.comment.trim()}
                    style={{ width: '100%' }}
                  >
                    {taskDetailsModal.saving ? '⏳ Saving...' : '💬 Add Comment'}
                  </button>
                </>
              )}
            </div>

            {/* Submitted Files Section */}
            <div className="submitted-files-section">
              <div className="section-title">📎 Submitted Files</div>
              
              {taskDetailsModal.task?.completionFile && taskDetailsModal.task.completionFile.fileName ? (
                <div style={{
                  padding: '12px',
                  backgroundColor: 'var(--accent-dim)',
                  borderRadius: '4px',
                  borderLeft: '3px solid var(--accent)',
                  marginBottom: '10px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--accent)' }}>
                      📄 {taskDetailsModal.task.completionFile.fileName}
                    </div>
                    <span style={{ fontSize: '11px', color: '#666' }}>
                      {taskDetailsModal.task.completionFile.fileSize ? `${(taskDetailsModal.task.completionFile.fileSize / 1024 / 1024).toFixed(2)} MB` : ''}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#666' }}>
                    <span>Uploaded by: {taskDetailsModal.task.completionFile.uploadedBy}</span>
                    <span>{new Date(taskDetailsModal.task.completionFile.uploadedAt).toLocaleDateString()} {new Date(taskDetailsModal.task.completionFile.uploadedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <button
                    className="modal-btn modal-btn-assign"
                    onClick={() => window.open(`http://localhost:5000/api/tasks/download/${taskDetailsModal.taskId}?token=${token}`, '_blank')}
                    style={{ width: '100%', marginTop: '10px', fontSize: '12px' }}
                  >
                    👁️ Open File
                  </button>
                </div>
              ) : (
                <div style={{
                  padding: '12px',
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: '4px',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  fontSize: '12px',
                  border: '1px solid var(--border)'
                }}>
                  {user?.role === 'employee' && taskDetailsModal.task?.status === 'COMPLETED' ? (
                    <>No files submitted yet - Click "📤 Upload File" button below</>
                  ) : (
                    <>No files submitted yet</>
                  )}
                </div>
              )}
            </div>

            {/* Employee File Upload Section */}
            {user?.role === 'employee' && taskDetailsModal.task?.status === 'COMPLETED' && !taskDetailsModal.task?.completionFile?.fileName && (
              <div style={{
                padding: '12px',
                backgroundColor: 'var(--accent-dim)',
                borderRadius: '4px',
                marginBottom: '15px',
                border: '1px dashed var(--accent)'
              }}>
                <div style={{ fontSize: '12px', fontWeight: 'bold', marginBottom: '10px', color: '#1976D2' }}>
                  ✓ Task Completed - Upload your work files here
                </div>
                <label htmlFor="upload-modal-file" style={{
                  display: 'block',
                  padding: '8px 12px',
                  backgroundColor: '#2196F3',
                  color: 'white',
                  borderRadius: '4px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  fontSize: '12px',
                  marginBottom: '8px'
                }}>
                  📤 Choose File to Upload (Max 100MB)
                </label>
                <input
                  id="upload-modal-file"
                  type="file"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      setFileUploadModal({
                        isOpen: true,
                        taskId: taskDetailsModal.taskId,
                        taskTitle: taskDetailsModal.taskTitle,
                        file: e.target.files[0],
                        uploading: false
                      });
                      setTaskDetailsModal(prev => ({ ...prev, isOpen: false }));
                    }
                  }}
                />
              </div>
            )}



            {/* Close Button */}
            <button
              className="modal-btn modal-btn-cancel"
              onClick={() => setTaskDetailsModal(prev => ({ ...prev, isOpen: false }))}
              disabled={taskDetailsModal.saving}
              style={{ width: '100%', marginTop: '15px' }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Meeting Details Modal */}
      <MeetingDetailsModal
        meetingId={meetingDetailsModal.meetingId}
        isOpen={meetingDetailsModal.isOpen}
        onClose={() => setMeetingDetailsModal({ isOpen: false, meetingId: null })}
        notify={notify}
      />
    </div>
  );
}
