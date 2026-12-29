export interface ChatColleague {
  id: number;
  fullName: string;
  email: string;
  employeeCode: string;
  role: string;
  departmentName: string;
  designationName: string;
  reportingManagerName: string;
  workLocation: string;
  avatarUrl?: string;
  isActive?: boolean;
  isOnline: boolean;
  hrStatus: string;
  customStatusText: string;
  lastSeenAt?: string | null;
}

export interface ChatMember {
  userId: number;
  role: 'Admin' | 'Member';
  lastReadMessageId: number;
  joinedAt: string;
  fullName: string;
  departmentName: string;
  designationName: string;
  employeeCode: string;
  isActive: boolean;
  isOnline: boolean;
  hrStatus: string;
  customStatusText: string;
}

export interface ChatConversation {
  id: number;
  type: 'Direct' | 'Group' | 'Department' | 'Project';
  name: string;
  description: string;
  avatarColor: string;
  linkedDepartmentName: string;
  createdByUserId: number;
  lastMessageId: number;
  lastMessagePreview: string;
  lastMessageSenderName: string;
  lastMessageAt?: string;
  createdAt: string;
  myRole: 'Admin' | 'Member';
  isMuted: boolean;
  isPinned: boolean;
  lastReadMessageId: number;
  unreadCount: number;
  memberCount: number;
  peer?: ChatColleague | null;
  members: ChatMember[];
}

export interface ChatAttachment {
  id: number;
  messageId?: number;
  originalFileName: string;
  contentType: string;
  fileSizeBytes: number;
  uploadedByUserId?: number;
  uploadedAt: string;
}

export interface ChatReactionGroup {
  emoji: string;
  userIds: number[];
}

export interface ChatReplyPreview {
  id: number;
  senderName: string;
  content: string;
}

export interface ChatPollOption {
  id: number;
  text: string;
  voterIds: number[];
}

export interface ChatPollData {
  Question?: string;
  Options?: Array<{ Id?: number; Text?: string; VoterIds?: number[]; id?: number; text?: string; voterIds?: number[] }>;
  question?: string;
  options?: ChatPollOption[];
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderUserId: number;
  senderName: string;
  messageType: 'Text' | 'File' | 'System' | 'Poll' | 'Card';
  content: string;
  replyToMessageId: number;
  replyTo?: ChatReplyPreview | null;
  metadataJson: string;
  isEdited: boolean;
  isDeleted: boolean;
  isPinned: boolean;
  createdAt: string;
  editedAt?: string | null;
  attachments: ChatAttachment[];
  reactions: ChatReactionGroup[];
}

export interface ChatUserSettings {
  presencePreference: 'Online' | 'Offline';
  customStatusText: string;
  soundNotifications: boolean;
  desktopNotifications: boolean;
  enterToSend: boolean;
  showReadReceipts: boolean;
  lastSeenAt?: string | null;
  isEffectivelyOnline: boolean;
}

export interface ChatSearchResult {
  id: number;
  conversationId: number;
  conversationName: string;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface TypingEvent {
  conversationId: number;
  userId: number;
  userName: string;
  isTyping: boolean;
}

export interface PresenceEvent {
  userId: number;
  isOnline: boolean;
  customStatusText: string;
  lastSeenAt?: string | null;
}

export interface CallParticipantInfo {
  userId: number;
  userName: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  handRaisedAt?: string | null;
  joinedAt: string;
}

export interface CallSnapshot {
  callId: string;
  conversationId: number;
  conversationName: string;
  callType: 'audio' | 'video';
  startedByUserId: number;
  startedByName: string;
  startedAt: string;
  huddleLimitMinutes: number;
  participantCount: number;
  participants: CallParticipantInfo[];
}

export interface IncomingCallAlert {
  conversationId: number;
  conversationType: string;
  conversationName: string;
  callerUserId: number;
  callerName: string;
  callType: 'audio' | 'video';
  huddleLimitMinutes: number;
  call: CallSnapshot;
}

export interface FloatingCallReaction {
  id: string;
  userId: number;
  userName: string;
  emoji: string;
  leftPercent: number;
}

export interface LaserDot {
  userId: number;
  userName: string;
  screenOwnerUserId: number;
  x: number;
  y: number;
  active: boolean;
}
