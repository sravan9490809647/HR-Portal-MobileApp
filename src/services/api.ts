import { environment, getApiUrl } from '../environments/environment';
import {
  Announcement,
  Attendance,
  AuthResponse,
  DashboardSummary,
  EmployeeDocument,
  EmployeeTask,
  Expense,
  Holiday,
  LeaveBalance,
  LeaveRequest,
  Project,
  Tenant,
  User,
} from '../types/models';
import {
  ChatAttachment,
  ChatColleague,
  ChatConversation,
  ChatMessage,
  ChatReactionGroup,
  ChatSearchResult,
  ChatUserSettings,
} from '../types/chat';

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const setApiToken = (token: string | null) => {
  authToken = token;
};

export const getApiToken = (): string | null => authToken;

export const setUnauthorizedHandler = (handler: () => void) => {
  onUnauthorized = handler;
};

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(message: string, status: number, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = getApiUrl(path);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), environment.requestTimeoutMs);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  try {
    const fetchPromise = fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new ApiError('Request timed out. Check backend connection.', 408)),
        environment.requestTimeoutMs
      )
    );
    const res = await Promise.race([fetchPromise, timeoutPromise]);

    if (res.status === 401 && onUnauthorized && !path.includes('/api/auth/login')) {
      onUnauthorized();
    }

    const contentType = res.headers.get('content-type') || '';
    let data: any = null;
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const text = await res.text();
      data = text ? { message: text } : null;
    }

    if (!res.ok) {
      throw new ApiError(
        data?.message || data?.title || `Request failed (${res.status})`,
        res.status,
        data
      );
    }

    return data as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new ApiError('Request timed out. Check backend connection.', 408);
    }
    if (err instanceof ApiError) throw err;
    throw new ApiError(
      err?.message || `Unable to reach ${environment.apiBaseUrl}`,
      0
    );
  } finally {
    clearTimeout(timer);
  }
}

const qs = (params: Record<string, string | number | undefined | null>) => {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null && v !== ''
  );
  if (entries.length === 0) return '';
  return (
    '?' +
    entries
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&')
  );
};

// -------------------- Auth API --------------------
export const authApi = {
  login: (payload: { email: string; password: string; deviceInfo?: string }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyOtp: (payload: { email: string; otpCode: string; deviceInfo?: string }) =>
    request<AuthResponse>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  requestOtp: (email: string) =>
    request<{ message: string; demoOtp?: string }>('/api/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  forgotPassword: (email: string) =>
    request<{ message: string; demoOtp?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { email: string; otpCode: string; newPassword: string }) =>
    request<any>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSessions: () => request<any[]>('/api/auth/sessions'),
  logoutAllDevices: () =>
    request<any>('/api/auth/logout-all-devices', { method: 'POST' }),
};

// -------------------- HR API --------------------
export const hrApi = {
  getDashboardSummary: () =>
    request<DashboardSummary>('/api/dashboard/summary'),

  // Attendance
  getTodayAttendance: () =>
    request<{ attendance: Attendance | null; officeLocation: any }>('/api/attendance/today'),
  checkIn: (payload: {
    latitude: number;
    longitude: number;
    workMode: string;
    locationText: string;
  }) =>
    request<any>('/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkOut: (payload: { latitude: number; longitude: number }) =>
    request<any>('/api/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAttendanceHistory: (month?: number, year?: number) =>
    request<Attendance[]>(`/api/attendance/history${qs({ month, year })}`),
  getTeamTodayAttendance: () =>
    request<any[]>('/api/attendance/team-today'),
  regularizeAttendance: (attendanceId: number, reason: string) =>
    request<any>('/api/attendance/regularize', {
      method: 'POST',
      body: JSON.stringify({ attendanceId, reason }),
    }),
  actionRegularization: (attendanceId: number, status: string, notes?: string) =>
    request<any>('/api/attendance/regularize-action', {
      method: 'POST',
      body: JSON.stringify({ attendanceId, status, notes }),
    }),

  // Leaves
  getLeaveBalance: () => request<LeaveBalance>('/api/leaves/balance'),
  getMyLeaves: () => request<LeaveRequest[]>('/api/leaves/my-requests'),
  getPendingLeaveApprovals: () =>
    request<LeaveRequest[]>('/api/leaves/pending-approvals'),
  applyLeave: (payload: {
    leaveType: string;
    fromDate: string;
    toDate: string;
    reason: string;
  }) =>
    request<any>('/api/leaves/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  actionLeave: (leaveRequestId: number, status: string, comments?: string) =>
    request<any>('/api/leaves/action', {
      method: 'POST',
      body: JSON.stringify({ leaveRequestId, status, comments }),
    }),

  // Tasks & Projects
  getTasks: (status?: string, priority?: string, viewType?: string) =>
    request<EmployeeTask[]>(`/api/tasks${qs({ status, priority, viewType })}`),
  getProjects: () => request<Project[]>('/api/tasks/projects'),
  createTask: (payload: any) =>
    request<any>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTaskStatus: (
    taskId: number,
    status: string,
    progressPercent: number,
    notes?: string
  ) =>
    request<any>('/api/tasks/status', {
      method: 'PUT',
      body: JSON.stringify({ taskId, status, progressPercent, notes }),
    }),

  // Expenses
  getExpenses: (status?: string) =>
    request<Expense[]>(`/api/expenses${qs({ status })}`),
  submitExpense: (payload: any) =>
    request<any>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  actionExpense: (expenseId: number, action: string, comments?: string) =>
    request<any>('/api/expenses/action', {
      method: 'POST',
      body: JSON.stringify({ expenseId, action, comments }),
    }),

  // Documents
  getDocuments: (docType?: string) =>
    request<EmployeeDocument[]>(`/api/documents${qs({ docType })}`),

  // Announcements, Holidays & Celebrations
  getAnnouncements: (category?: string) =>
    request<Announcement[]>(`/api/announcements${qs({ category })}`),
  getHolidays: (year?: number) =>
    request<Holiday[]>(`/api/announcements/holidays${qs({ year })}`),
  getCelebrations: () =>
    request<{ birthdays: any[]; anniversaries: any[] }>(
      '/api/announcements/celebrations'
    ),

  // Directory & Admin
  getEmployees: (search?: string, department?: string) =>
    request<User[]>(`/api/employees${qs({ search, department })}`),
  getTenants: () => request<Tenant[]>('/api/tenants'),
  toggleTenantStatus: (id: number) =>
    request<any>(`/api/tenants/${id}/toggle-status`, { method: 'PUT' }),
};

// -------------------- Team Chat API --------------------
export const chatApi = {
  getSettings: () => request<ChatUserSettings>('/api/chat/settings'),
  saveSettings: (settings: Partial<ChatUserSettings>) =>
    request<ChatUserSettings>('/api/chat/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
  getUnreadCount: () =>
    request<{ totalUnread: number }>('/api/chat/unread-count'),
  getColleagues: (search?: string) =>
    request<ChatColleague[]>(`/api/chat/users${qs({ search })}`),
  getConversations: () =>
    request<ChatConversation[]>('/api/chat/conversations'),
  createOrGetDirect: (targetUserId: number) =>
    request<{ conversationId: number; existed: boolean }>(
      '/api/chat/conversations/direct',
      { method: 'POST', body: JSON.stringify({ targetUserId }) }
    ),
  createGroup: (name: string, description: string, memberUserIds: number[]) =>
    request<{ conversationId: number }>('/api/chat/conversations/group', {
      method: 'POST',
      body: JSON.stringify({ name, description, memberUserIds }),
    }),
  updateGroup: (id: number, name: string, description: string) =>
    request<any>(`/api/chat/conversations/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, description }),
    }),
  syncDepartments: () =>
    request<{ message: string; createdCount: number; syncedMembers: number }>(
      '/api/chat/conversations/sync-departments',
      { method: 'POST' }
    ),
  syncProjects: () =>
    request<{ message: string; createdCount: number; syncedMembers: number }>(
      '/api/chat/conversations/sync-projects',
      { method: 'POST' }
    ),
  addMembers: (conversationId: number, userIds: number[]) =>
    request<any>(`/api/chat/conversations/${conversationId}/members`, {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    }),
  removeMember: (conversationId: number, memberUserId: number) =>
    request<any>(
      `/api/chat/conversations/${conversationId}/members/${memberUserId}`,
      { method: 'DELETE' }
    ),
  updateMemberRole: (
    conversationId: number,
    memberUserId: number,
    role: 'Admin' | 'Member'
  ) =>
    request<any>(
      `/api/chat/conversations/${conversationId}/members/${memberUserId}/role`,
      { method: 'PUT', body: JSON.stringify({ role }) }
    ),
  updatePreferences: (
    conversationId: number,
    prefs: { isMuted?: boolean; isPinned?: boolean }
  ) =>
    request<any>(`/api/chat/conversations/${conversationId}/preferences`, {
      method: 'PUT',
      body: JSON.stringify(prefs),
    }),
  getMessages: (conversationId: number, beforeMessageId?: number, take = 40) =>
    request<{ messages: ChatMessage[]; hasMore: boolean }>(
      `/api/chat/conversations/${conversationId}/messages${qs({ beforeMessageId, take })}`
    ),
  sendMessage: (
    conversationId: number,
    content: string,
    replyToMessageId = 0
  ) =>
    request<ChatMessage>(`/api/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, replyToMessageId, messageType: 'Text' }),
    }),
  editMessage: (messageId: number, content: string) =>
    request<any>(`/api/chat/messages/${messageId}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),
  deleteMessage: (messageId: number) =>
    request<any>(`/api/chat/messages/${messageId}`, { method: 'DELETE' }),
  togglePinMessage: (messageId: number) =>
    request<{ isPinned: boolean }>(`/api/chat/messages/${messageId}/pin`, {
      method: 'PUT',
    }),
  markRead: (conversationId: number, lastMessageId: number) =>
    request<any>(`/api/chat/conversations/${conversationId}/read`, {
      method: 'POST',
      body: JSON.stringify({ lastMessageId }),
    }),
  searchMessages: (query: string) =>
    request<ChatSearchResult[]>(`/api/chat/search${qs({ q: query })}`),
  toggleReaction: (messageId: number, emoji: string) =>
    request<{ messageId: number; reactions: ChatReactionGroup[] }>(
      `/api/chat/messages/${messageId}/reactions`,
      { method: 'POST', body: JSON.stringify({ emoji }) }
    ),
  uploadAttachment: (
    conversationId: number,
    file: { uri: string; name: string; type: string },
    caption = '',
    replyToMessageId = 0
  ) => {
    const formData = new FormData();
    formData.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.type || 'application/octet-stream',
    } as any);
    if (caption) formData.append('caption', caption);
    if (replyToMessageId > 0) {
      formData.append('replyToMessageId', String(replyToMessageId));
    }
    return request<ChatMessage>(
      `/api/chat/conversations/${conversationId}/attachments`,
      { method: 'POST', body: formData }
    );
  },
  getAttachmentUrl: (attachmentId: number) =>
    getApiUrl(`/api/chat/attachments/${attachmentId}`),
  getConversationFiles: (conversationId: number) =>
    request<ChatAttachment[]>(`/api/chat/conversations/${conversationId}/files`),
  createPoll: (conversationId: number, question: string, options: string[]) =>
    request<ChatMessage>(`/api/chat/conversations/${conversationId}/polls`, {
      method: 'POST',
      body: JSON.stringify({ question, options }),
    }),
  votePoll: (messageId: number, optionId: number) =>
    request<{ messageId: number; metadataJson: string }>(
      `/api/chat/messages/${messageId}/poll-vote`,
      { method: 'POST', body: JSON.stringify({ optionId }) }
    ),
  createTaskFromMessage: (
    messageId: number,
    payload: {
      title: string;
      priority: string;
      assignedToUserId: number;
      dueDate: string;
    }
  ) =>
    request<any>(`/api/chat/messages/${messageId}/create-task`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSlashLeaveBalance: () => request<any>('/api/chat/slash/leave-balance'),
  getSlashHolidays: () => request<any[]>('/api/chat/slash/holidays'),

  // Optional push token registration endpoint (gracefully ignored if backend hasn't added it yet)
  registerPushToken: (token: string, platform: 'android' | 'ios' | 'web') =>
    request<any>('/api/chat/push-token', {
      method: 'POST',
      body: JSON.stringify({ token, platform }),
    }).catch(() => null),
};
