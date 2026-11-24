/**
 * Canonical HTTP contract for the Grand Royal Hotel Node.js API.
 * Property names use camelCase JSON; database columns retain the ERD names.
 * IDs are numeric according to the UML class diagram.
 */
import {
  Booking, CleaningTask, Discount, Feedback, HotelPolicy, Invoice, MaintenanceIssue,
  Payment, Refund, Room, RoomAvailabilityQuery as DomainRoomAvailabilityQuery, RoomType, ServiceRequest, Staff, Nationality,
} from './hotel.models';

export type ApiId = number;
export interface RoomAvailabilityQuery extends Omit<DomainRoomAvailabilityQuery, 'roomTypeId'> { roomTypeId?: ApiId; }
export type BookingStatus = 'Pending' | 'Confirmed' | 'CheckedIn' | 'CheckedOut' | 'Cancelled';
export type RoomStatus = 'Available' | 'Reserved' | 'Occupied' | 'Cleaning' | 'Maintenance';
export type PaymentStatus = 'Pending' | 'Authorized' | 'Paid' | 'Failed' | 'Refunded' | 'PartiallyRefunded';
export type RefundStatus = 'Pending' | 'Processing' | 'Succeeded' | 'Failed';
export type TaskStatus = 'Pending' | 'InProgress' | 'Completed';
export type IssueStatus = 'Open' | 'Assigned' | 'InProgress' | 'Resolved' | 'Closed';
export type RequestStatus = 'Pending' | 'Assigned' | 'InProgress' | 'Completed' | 'Cancelled';

export interface ApiResponse<T> { data: T; meta?: { page?: number; pageSize?: number; total?: number }; }
export interface ApiError { statusCode: number; code: string; message: string; details?: unknown; }
export interface AuthRegisterRequest { fullName: string; email: string; phone: string; password: string; nationalityId: ApiId; }
export interface AuthLoginRequest { email: string; password: string; }
export interface PasswordResetRequest { email: string; }
export interface ContactMessageCommand { fullName: string; email: string; phone?: string; subject: string; message: string; }
export interface AuthUser { guestId: ApiId; fullName: string; email: string; phone: string; nationalityId: ApiId; roles: string[]; }
export interface AuthSession { accessToken: string; expiresIn: number; user: AuthUser; }
export interface CreateBookingCommand extends RoomAvailabilityQuery {
  roomId: ApiId;
  fullName: string;
  email: string;
  phone: string;
  nationalityId: ApiId;
  discountCode?: string;
  specialRequests?: string;
}
export interface BookingCreated { booking: Booking; paymentRequired: boolean; payment?: Payment; paymentCheckoutUrl?: string; }
export interface ModifyBookingResult { booking: Booking; paymentRequired: boolean; paymentCheckoutUrl?: string; }
export interface ModifyBookingCommand { checkInDate: string; checkOutDate: string; guestsCount: number; roomId?: ApiId; }
export interface CancelBookingCommand { reason: string; additionalDetails?: string; }
export interface CancellationQuote { bookingId: ApiId; canCancel: boolean; cancellationFee: number; refundAmount: number; currency: string; policyText: string; }
export interface PaymentCreateCommand { bookingId: ApiId; method: string; returnUrl: string; }
export interface PaymentResult { payment: Payment; checkoutUrl?: string; }
export interface DiscountValidationCommand { code: string; bookingAmount: number; checkInDate: string; }
export interface DiscountValidationResult { valid: boolean; discountAmount: number; finalAmount: number; discount?: Discount; reason?: string; }
export interface CheckInCommand { guestIdDocumentReference: string; nationalityId: ApiId; }
export interface CheckOutPreview { booking: Booking; subtotal: number; taxAmount: number; totalAmount: number; currency: string; }
export interface CheckOutResult { booking: Booking; invoice: Invoice; }
export interface CreateServiceRequestCommand { bookingReference: string; requestType: string; description: string; }
export interface UpdateServiceRequestCommand { status: RequestStatus; assignedStaffId?: ApiId | null; }
export interface UpdateMaintenanceIssueCommand { status: IssueStatus; priority?: string; assignedStaffId?: ApiId | null; }
export interface CreateHotelPolicyCommand { policyType: string; policyText: string; isActive: boolean; }
export interface UpdateHotelPolicyCommand { policyType?: string; policyText?: string; isActive?: boolean; }
export interface CreateFeedbackCommand { bookingReference: string; rating: number; comments: string; }
export interface CreateMaintenanceIssueCommand { roomId: ApiId; description: string; priority: string; assignedStaffId?: ApiId; }
export interface CreateCleaningTaskCommand { roomId: ApiId; staffId: ApiId; scheduledAt: string; }
export interface CompleteCleaningTaskCommand { inspectionPassed: boolean; }
export interface CreateRoomCommand { roomNumber: string; floor: number; status: RoomStatus; roomTypeId: ApiId; }
export interface UpdateRoomTypePriceCommand { basePrice: number; }
export interface CreateStaffCommand { fullName: string; email: string; phone: string; role: string; position?: string; employmentStatus: string; }
export interface UpdateStaffCommand extends Partial<CreateStaffCommand> {}
export interface ChatMessageCommand { conversationId?: ApiId; messageText: string; }
export interface ChatMessageResult { conversationId: ApiId; message: { messageId: ApiId; senderType: string; messageText: string; sentAt: string }; }
export interface AdminReportQuery { from: string; to: string; reportType: 'occupancy' | 'revenue' | 'bookings' | 'operations'; }
export interface AdminReport { reportType: string; from: string; to: string; generatedAt: string; summary?: { totalRevenue?: number; currency?: string; occupancyRate?: number; bookingCount?: number; taskCompletionRate?: number; }; rows: Record<string, string | number | boolean | null>[]; }

// Re-export domain records to make the contract convenient to consume.
export type { Booking, CleaningTask, Discount, Feedback, HotelPolicy, Invoice, MaintenanceIssue, Payment, Refund, Room, RoomType, ServiceRequest, Staff, Nationality };
