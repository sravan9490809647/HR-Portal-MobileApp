export type UserRole =
  | 'SuperAdmin'
  | 'CompanyAdmin'
  | 'HRAdmin'
  | 'Manager'
  | 'Finance'
  | 'Employee';

export interface User {
  id: number;
  tenantId: number;
  employeeCode: string;
  fullName: string;
  email: string;
  role: UserRole;
  departmentName: string;
  designationName: string;
  reportingManagerId?: number;
  reportingManagerName?: string;
  workLocation: string;
  phone: string;
  avatarUrl?: string;
  joiningDate: string;
  dateOfBirth?: string;
  isActive: boolean;
  companyName?: string;
}

export interface AuthResponse {
  token: string;
  userId: number;
  tenantId: number;
  fullName: string;
  email: string;
  role: UserRole | string;
  designation: string;
  department: string;
  companyName: string;
  employeeCode: string;
}

export interface Attendance {
  id: number;
  tenantId: number;
  userId: number;
  date: string;
  checkInTime?: string;
  checkOutTime?: string;
  workMinutes: number;
  status: string;
  isLate: boolean;
  isEarlyLogout: boolean;
  workMode: string; // Office | WFH | OnDuty
  checkInLatitude?: number;
  checkInLongitude?: number;
  checkInDistanceMeters?: number;
  isWithinGeofence: boolean;
  checkInLocationText: string;
  isRegularisationRequested: boolean;
  regularisationReason?: string;
  regularisationStatus: string;
  approverNotes?: string;
}

export interface LeaveBalance {
  id?: number;
  tenantId?: number;
  userId?: number;
  year: number;
  casualLeave: number;
  sickLeave: number;
  earnedLeave: number;
  optionalHoliday: number;
}

export interface LeaveRequest {
  id: number;
  tenantId: number;
  userId: number;
  employeeName: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  daysCount: number;
  reason: string;
  status: string;
  managerComments?: string;
  createdAt: string;
}

export interface Project {
  id: number;
  tenantId: number;
  projectName: string;
  clientName: string;
  description: string;
  startDate: string;
  endDate?: string;
  status: string;
}

export interface EmployeeTask {
  id: number;
  tenantId: number;
  projectId: number;
  projectName: string;
  clientName: string;
  title: string;
  description: string;
  assignedToUserId: number;
  assignedToName: string;
  assignedByUserId: number;
  assignedByName: string;
  dueDate: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Not Started' | 'In Progress' | 'Waiting' | 'Completed' | 'Cancelled';
  progressPercent: number;
  notes?: string;
  completedAt?: string;
}

export interface Expense {
  id: number;
  tenantId: number;
  userId: number;
  employeeName: string;
  date: string;
  category: string;
  amount: number;
  clientOrProject: string;
  description: string;
  receiptUrl?: string;
  receiptFileName?: string;
  paymentMethod: string;
  status: 'Pending' | 'Approved' | 'FinanceApproved' | 'Paid' | 'Rejected';
  managerComments?: string;
  financeComments?: string;
  paidDate?: string;
  createdAt: string;
}

export interface EmployeeDocument {
  id: number;
  tenantId: number;
  userId: number;
  employeeName?: string;
  title: string;
  documentType: string;
  fileName: string;
  filePath: string;
  fileSizeBytes: number;
  monthYear?: string;
  uploadedAt: string;
}

export interface Announcement {
  id: number;
  tenantId: number;
  title: string;
  content: string;
  category: string;
  priority: string;
  publishDate: string;
  createdByName: string;
}

export interface Holiday {
  id: number;
  tenantId: number;
  name: string;
  date: string;
  type: string;
  description: string;
  year: number;
}

export interface Tenant {
  id: number;
  companyName: string;
  companyCode: string;
  domain: string;
  address: string;
  contactEmail: string;
  contactPhone: string;
  officeLatitude: number;
  officeLongitude: number;
  geofenceRadiusMeters: number;
  isActive: boolean;
  createdAt: string;
  employeeCount?: number;
  adminName?: string;
  adminEmail?: string;
}

export interface DashboardSummary {
  [key: string]: any;
}
