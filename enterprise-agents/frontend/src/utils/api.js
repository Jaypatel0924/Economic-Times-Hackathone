// src/utils/api.js — Axios wrapper for backend calls
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000 // 60s (LLM can be slow)
});

// Add JWT token to all requests automatically
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export const runWorkflow       = (data)       => api.post('/workflow/run', data);
export const processMeeting    = (transcript) => api.post('/meeting/process', { transcript });
export const startOnboarding   = (data)       => api.post('/onboarding/start', data);
export const checkSLA          = ()           => api.post('/sla/check');
export const fetchTasks        = ()           => api.get('/tasks');
export const fetchLogs         = (limit = 100)=> api.get(`/logs?limit=${limit}`);
export const fetchMetrics      = ()           => api.get('/metrics');
export const seedOverdueTasks  = ()           => api.post('/tasks/seed-overdue');
export const updateTask        = (id, data)   => api.patch(`/tasks/${id}`, data);

// ── SKILLS MANAGEMENT API ──────────────────
export const getEmployeeSkills        = (employeeId) => api.get(`/skills/employees/${employeeId}`);
export const addEmployeeSkill         = (employeeId, skill) => api.post(`/skills/employees/${employeeId}`, skill);
export const updateSkillProficiency   = (employeeId, skillId, proficiency) => api.put(`/skills/employees/${employeeId}/${skillId}`, { proficiency });
export const deleteEmployeeSkill      = (employeeId, skillId) => api.delete(`/skills/employees/${employeeId}/${skillId}`);
export const verifySkill              = (employeeId, skillId) => api.post(`/skills/employees/${employeeId}/${skillId}/verify`);
export const endorseSkill             = (employeeId, skillId, endorsedBy) => api.post(`/skills/employees/${employeeId}/${skillId}/endorse`, { endorsedBy });
export const addCertification         = (employeeId, cert) => api.post(`/skills/employees/${employeeId}/certifications`, cert);
export const calculateSkillMatch      = (employeeId, requiredSkills, minProficiency) => api.post('/skills/match', { employeeId, requiredSkills, minProficiency });
export const analyzeTeamSkillGaps     = (teamMemberIds, projectRequiredSkills) => api.post('/skills/team-gap-analysis', { teamMemberIds, projectRequiredSkills });
export const logSkillUsage            = (employeeId, usage) => api.post(`/skills/employees/${employeeId}/log-usage`, usage);
export const getSkillsSummary         = (employeeId) => api.get(`/skills/summary/${employeeId}`);

// ── MEETING MANAGEMENT API ────────────────
export const getMeetings              = () => api.get('/meetings');
export const getMeetingDetails        = (meetingId) => api.get(`/meetings/${meetingId}`);
export const updateMeeting            = (meetingId, data) => api.put(`/meetings/${meetingId}`, data);
export const updateMeetingStatus      = (meetingId, status) => api.put(`/meetings/${meetingId}/status`, { status });
export const respondToMeeting         = (meetingId, response) => api.post(`/meetings/${meetingId}/respond`, { response });
export const getTasksByMeetingFolder  = (folderName) => api.get(`/meetings/folders/${folderName}/tasks`);
export const getEmployees             = () => api.get('/employees');

export default api;

