/**
 * Front-end domain contracts aligned with the Grand Royal Hotel ERD.
 * These are client-safe models: authentication secrets and database-only
 * implementation details must never be exposed to browser code.
 */

export type Id = number;
export type IsoDate = string; // YYYY-MM-DD
export type IsoDateTime = string; // ISO 8601
export type Money = number; // Decimal values are represented as numbers in JSON.

export interface HotelPolicy {
  policyId: Id;
  policyType: string;
  policyText: string;
  isActive: boolean;
}

export interface RoomType {
  roomTypeId: Id;
  typeName: string;
  capacity: number;
  basePrice: Money;
  currency?: string;
}

export interface Room {
  roomId: Id;
  roomNumber: string;
  floor: number;
  status: string;
  roomTypeId: Id;
  roomType?: RoomType;
}

export interface Staff {
  staffId: Id;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  position?: string | null;
  employmentStatus: string;
}

export interface CleaningTask {
  taskId: Id;
  roomId: Id;
  roomNumber?: string;
  staffId: Id;
  scheduledAt: IsoDateTime;
  completedAt: IsoDateTime | null;
  status: string;
}

export interface MaintenanceIssue {
  issueId: Id;
  roomId: Id;
  reportedByStaffId: Id;
  description: string;
  priority: string;
  status: string;
  reportedAt: IsoDateTime;
  assignedStaffId?: Id | null;
}

export interface Guest {
  guestId: Id;
  fullName: string;
  email: string;
  phone: string;
  nationalityId: Id;
  nationality?: Nationality;
}

export interface Nationality {
  nationalityId: Id;
  countryName: string;
}

export interface Discount {
  discountId: Id;
  code: string;
  discountType: string;
  discountValue: Money;
  validFrom: IsoDate;
  validTo: IsoDate;
}

export interface Booking {
  bookingId: Id;
  bookingReference: string; // API display reference derived from bookingId; not a separate ERD column.
  guestId: Id;
  roomId: Id;
  checkInDate: IsoDate;
  checkOutDate: IsoDate;
  bookingStatus: string;
  guestsCount: number;
  priceAtBooking: Money;
  currency?: string;
  discountId: Id | null;
  guest?: Guest;
  room?: Room;
  discount?: Discount | null;
  payments?: Payment[];
}

export interface Payment {
  paymentId: Id;
  bookingId: Id;
  amount: Money;
  paymentDate: IsoDateTime;
  method: string;
  status: string;
  gatewayReference: string | null;
  currency?: string;
}

export interface Refund {
  refundId: Id;
  paymentId: Id;
  amount: Money;
  refundDate: IsoDateTime;
  status: string;
}

export interface Invoice {
  invoiceId: Id;
  bookingId: Id;
  issuedAt: IsoDateTime;
  subtotal: Money;
  taxAmount: Money;
  totalAmount: Money;
  currency?: string;
  booking?: Booking;
}

export interface Feedback {
  feedbackId: Id;
  guestId: Id;
  bookingId: Id;
  rating: number;
  comments: string;
  submittedAt: IsoDateTime;
}

export interface ServiceRequest {
  requestId: Id;
  bookingId: Id;
  guestId: Id;
  requestType: string;
  description: string;
  status: string;
  requestedAt: IsoDateTime;
  assignedStaffId: Id | null;
  guest?: Guest;
  room?: Room;
}

export interface ChatbotConversation {
  conversationId: Id;
  guestId: Id | null;
  startedAt: IsoDateTime;
  topic: string;
}

export interface ChatbotMessage {
  messageId: Id;
  conversationId: Id;
  senderType: string;
  messageText: string;
  sentAt: IsoDateTime;
}

/** Input DTO for a guest booking request; server assigns IDs and final status. */
export interface CreateBookingRequest {
  roomId: Id;
  fullName: string;
  email: string;
  phone: string;
  nationalityId?: Id;
  roomTypeId: Id;
  checkInDate: IsoDate;
  checkOutDate: IsoDate;
  guestsCount: number;
  discountCode?: string;
  specialRequests?: string;
}

/** Availability is authoritative only when returned by the backend. */
export interface RoomAvailabilityQuery {
  checkInDate: IsoDate;
  checkOutDate: IsoDate;
  guestsCount: number;
  roomTypeId?: Id;
}
