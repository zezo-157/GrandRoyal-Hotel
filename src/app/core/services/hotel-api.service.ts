import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, AuthLoginRequest, AuthRegisterRequest, AuthSession, PasswordResetRequest, ContactMessageCommand,
  Booking, BookingCreated, CreateBookingCommand, ModifyBookingCommand, ModifyBookingResult, CancelBookingCommand,
  CancellationQuote, PaymentCreateCommand, PaymentResult, DiscountValidationCommand,
  DiscountValidationResult, Room, RoomType, RoomAvailabilityQuery, Refund, CheckInCommand,
  CheckOutPreview, CheckOutResult, CleaningTask, CompleteCleaningTaskCommand,
  CreateCleaningTaskCommand, MaintenanceIssue, CreateMaintenanceIssueCommand, Nationality,
  ServiceRequest, CreateServiceRequestCommand, Feedback, CreateFeedbackCommand,
  Invoice, HotelPolicy, Staff, CreateRoomCommand, CreateStaffCommand, UpdateStaffCommand,
  UpdateRoomTypePriceCommand, ChatMessageCommand, ChatMessageResult, AdminReportQuery,
  UpdateServiceRequestCommand, UpdateMaintenanceIssueCommand, CreateHotelPolicyCommand, UpdateHotelPolicyCommand,
  AdminReport } from '../models/hotel-api.contract';

/** Typed endpoint facade. Route names are the agreed proposed REST contract in docs/backend-handoff/openapi.yaml. */
@Injectable({ providedIn: 'root' })
export class HotelApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl.replace(/\/$/, '');
  private url(path: string): string { return `${this.baseUrl}/${path.replace(/^\//, '')}`; }

  register(body: AuthRegisterRequest): Observable<ApiResponse<AuthSession>> { return this.http.post<ApiResponse<AuthSession>>(this.url('auth/register'), body, { withCredentials: true }); }
  login(body: AuthLoginRequest): Observable<ApiResponse<AuthSession>> { return this.http.post<ApiResponse<AuthSession>>(this.url('auth/login'), body, { withCredentials: true }); }
  refresh(): Observable<ApiResponse<AuthSession>> { return this.http.post<ApiResponse<AuthSession>>(this.url('auth/refresh'), {}, { withCredentials: true }); }
  logout(): Observable<void> { return this.http.post<void>(this.url('auth/logout'), {}, { withCredentials: true }); }
  requestPasswordReset(body: PasswordResetRequest): Observable<void> { return this.http.post<void>(this.url('auth/forgot-password'), body); }
  sendContactMessage(body: ContactMessageCommand): Observable<void> { return this.http.post<void>(this.url('contact/messages'), body); }

  searchAvailability(query: RoomAvailabilityQuery): Observable<ApiResponse<Room[]>> {
    let params = new HttpParams().set('checkInDate', query.checkInDate).set('checkOutDate', query.checkOutDate)
      .set('guestsCount', query.guestsCount);
    if (query.roomTypeId != null) params = params.set('roomTypeId', query.roomTypeId);
    return this.http.get<ApiResponse<Room[]>>(this.url('rooms/availability'), { params });
  }
  getRooms(): Observable<ApiResponse<Room[]>> { return this.http.get<ApiResponse<Room[]>>(this.url('rooms')); }
  getNationalities(): Observable<ApiResponse<Nationality[]>> { return this.http.get<ApiResponse<Nationality[]>>(this.url('nationalities')); }
  getRoomTypes(): Observable<ApiResponse<RoomType[]>> { return this.http.get<ApiResponse<RoomType[]>>(this.url('room-types')); }
  createBooking(body: CreateBookingCommand): Observable<ApiResponse<BookingCreated>> { return this.http.post<ApiResponse<BookingCreated>>(this.url('bookings'), body); }
  getMyBookings(): Observable<ApiResponse<Booking[]>> { return this.http.get<ApiResponse<Booking[]>>(this.url('bookings/me')); }
  getAdminBookings(): Observable<ApiResponse<Booking[]>> { return this.http.get<ApiResponse<Booking[]>>(this.url('admin/bookings')); }
  getBooking(id: number): Observable<ApiResponse<Booking>> { return this.http.get<ApiResponse<Booking>>(this.url(`bookings/${id}`)); }
  getBookingByReference(reference: string): Observable<ApiResponse<Booking>> { return this.http.get<ApiResponse<Booking>>(this.url(`bookings/by-reference/${encodeURIComponent(reference)}`)); }
  modifyBooking(id: number, body: ModifyBookingCommand): Observable<ApiResponse<ModifyBookingResult>> { return this.http.patch<ApiResponse<ModifyBookingResult>>(this.url(`bookings/${id}`), body); }
  getCancellationQuote(id: number): Observable<ApiResponse<CancellationQuote>> { return this.http.get<ApiResponse<CancellationQuote>>(this.url(`bookings/${id}/cancellation-quote`)); }
  cancelBooking(id: number, body: CancelBookingCommand): Observable<ApiResponse<{ booking: Booking; refund?: Refund }>> { return this.http.post<ApiResponse<{ booking: Booking; refund?: Refund }>>(this.url(`bookings/${id}/cancel`), body); }

  validateDiscount(body: DiscountValidationCommand): Observable<ApiResponse<DiscountValidationResult>> { return this.http.post<ApiResponse<DiscountValidationResult>>(this.url('discounts/validate'), body); }
  createPayment(body: PaymentCreateCommand): Observable<ApiResponse<PaymentResult>> { return this.http.post<ApiResponse<PaymentResult>>(this.url('payments'), body); }
  verifyPayment(paymentId: number): Observable<ApiResponse<PaymentResult>> { return this.http.post<ApiResponse<PaymentResult>>(this.url(`payments/${paymentId}/verify`), {}); }
  getRefund(refundId: number): Observable<ApiResponse<Refund>> { return this.http.get<ApiResponse<Refund>>(this.url(`refunds/${refundId}`)); }

  getPolicies(): Observable<ApiResponse<HotelPolicy[]>> { return this.http.get<ApiResponse<HotelPolicy[]>>(this.url('policies')); }
  getAdminPolicies(): Observable<ApiResponse<HotelPolicy[]>> { return this.http.get<ApiResponse<HotelPolicy[]>>(this.url('admin/policies')); }
  createPolicy(body: CreateHotelPolicyCommand): Observable<ApiResponse<HotelPolicy>> { return this.http.post<ApiResponse<HotelPolicy>>(this.url('admin/policies'), body); }
  updatePolicy(policyId: number, body: UpdateHotelPolicyCommand): Observable<ApiResponse<HotelPolicy>> { return this.http.patch<ApiResponse<HotelPolicy>>(this.url(`admin/policies/${policyId}`), body); }
  createServiceRequest(body: CreateServiceRequestCommand): Observable<ApiResponse<ServiceRequest>> { return this.http.post<ApiResponse<ServiceRequest>>(this.url('service-requests'), body); }
  getMyServiceRequests(): Observable<ApiResponse<ServiceRequest[]>> { return this.http.get<ApiResponse<ServiceRequest[]>>(this.url('service-requests/me')); }
  getMyAssignedServiceRequests(): Observable<ApiResponse<ServiceRequest[]>> { return this.http.get<ApiResponse<ServiceRequest[]>>(this.url('service-requests/assigned-to-me')); }
  getAdminServiceRequests(): Observable<ApiResponse<ServiceRequest[]>> { return this.http.get<ApiResponse<ServiceRequest[]>>(this.url('admin/service-requests')); }
  updateServiceRequest(requestId: number, body: UpdateServiceRequestCommand): Observable<ApiResponse<ServiceRequest>> { return this.http.patch<ApiResponse<ServiceRequest>>(this.url(`service-requests/${requestId}`), body); }
  submitFeedback(body: CreateFeedbackCommand): Observable<ApiResponse<Feedback>> { return this.http.post<ApiResponse<Feedback>>(this.url('feedback'), body); }
  sendChatMessage(body: ChatMessageCommand): Observable<ApiResponse<ChatMessageResult>> { return this.http.post<ApiResponse<ChatMessageResult>>(this.url('chatbot/messages'), body, { withCredentials: true }); }

  receptionistCheckIn(bookingId: number, body: CheckInCommand): Observable<ApiResponse<Booking>> { return this.http.post<ApiResponse<Booking>>(this.url(`reception/bookings/${bookingId}/check-in`), body); }
  previewCheckOut(bookingId: number): Observable<ApiResponse<CheckOutPreview>> { return this.http.get<ApiResponse<CheckOutPreview>>(this.url(`reception/bookings/${bookingId}/checkout-preview`)); }
  confirmCheckOut(bookingId: number): Observable<ApiResponse<CheckOutResult>> { return this.http.post<ApiResponse<CheckOutResult>>(this.url(`reception/bookings/${bookingId}/check-out`), {}); }
  getAdminInvoices(): Observable<ApiResponse<Invoice[]>> { return this.http.get<ApiResponse<Invoice[]>>(this.url('admin/invoices')); }
  getInvoice(bookingId: number): Observable<ApiResponse<Invoice>> { return this.http.get<ApiResponse<Invoice>>(this.url(`invoices/by-booking/${bookingId}`)); }

  getAssignedCleaningTasks(): Observable<ApiResponse<CleaningTask[]>> { return this.http.get<ApiResponse<CleaningTask[]>>(this.url('housekeeping/tasks/me')); }
  createCleaningTask(body: CreateCleaningTaskCommand): Observable<ApiResponse<CleaningTask>> { return this.http.post<ApiResponse<CleaningTask>>(this.url('housekeeping/tasks'), body); }
  completeCleaningTask(taskId: number, body: CompleteCleaningTaskCommand): Observable<ApiResponse<CleaningTask>> { return this.http.post<ApiResponse<CleaningTask>>(this.url(`housekeeping/tasks/${taskId}/complete`), body); }
  reportMaintenanceIssue(body: CreateMaintenanceIssueCommand): Observable<ApiResponse<MaintenanceIssue>> { return this.http.post<ApiResponse<MaintenanceIssue>>(this.url('maintenance/issues'), body); }
  getMaintenanceIssues(): Observable<ApiResponse<MaintenanceIssue[]>> { return this.http.get<ApiResponse<MaintenanceIssue[]>>(this.url('admin/maintenance/issues')); }
  getMyMaintenanceIssues(): Observable<ApiResponse<MaintenanceIssue[]>> { return this.http.get<ApiResponse<MaintenanceIssue[]>>(this.url('maintenance/issues/me')); }
  updateMaintenanceIssue(issueId: number, body: UpdateMaintenanceIssueCommand): Observable<ApiResponse<MaintenanceIssue>> { return this.http.patch<ApiResponse<MaintenanceIssue>>(this.url(`maintenance/issues/${issueId}`), body); }

  getAdminRooms(): Observable<ApiResponse<Room[]>> { return this.http.get<ApiResponse<Room[]>>(this.url('admin/rooms')); }
  createRoom(body: CreateRoomCommand): Observable<ApiResponse<Room>> { return this.http.post<ApiResponse<Room>>(this.url('admin/rooms'), body); }
  updateRoom(roomId: number, body: Partial<CreateRoomCommand>): Observable<ApiResponse<Room>> { return this.http.patch<ApiResponse<Room>>(this.url(`admin/rooms/${roomId}`), body); }
  deactivateRoom(roomId: number): Observable<void> { return this.http.delete<void>(this.url(`admin/rooms/${roomId}`)); }
  resetPassword(body: { token: string; newPassword: string }): Observable<void> { return this.http.post<void>(this.url('auth/reset-password'), body); }
  changePassword(body: { currentPassword: string; newPassword: string }): Observable<void> { return this.http.post<void>(this.url('auth/change-password'), body, { withCredentials: true }); }
  resetStaffPassword(staffId: number): Observable<ApiResponse<{ staffId: number; temporaryPassword: string }>> { return this.http.post<ApiResponse<{ staffId: number; temporaryPassword: string }>>(this.url(`admin/staff/${staffId}/reset-password`), {}); }
  getStaff(): Observable<ApiResponse<Staff[]>> { return this.http.get<ApiResponse<Staff[]>>(this.url('admin/staff')); }
  createStaff(body: CreateStaffCommand): Observable<ApiResponse<Staff>> { return this.http.post<ApiResponse<Staff>>(this.url('admin/staff'), body); }
  updateStaff(staffId: number, body: UpdateStaffCommand): Observable<ApiResponse<Staff>> { return this.http.patch<ApiResponse<Staff>>(this.url(`admin/staff/${staffId}`), body); }
  updateRoomTypePrice(roomTypeId: number, body: UpdateRoomTypePriceCommand): Observable<ApiResponse<RoomType>> { return this.http.patch<ApiResponse<RoomType>>(this.url(`admin/room-types/${roomTypeId}/price`), body); }
  getAdminReport(query: AdminReportQuery): Observable<ApiResponse<AdminReport>> {
    const params = new HttpParams().set('from', query.from).set('to', query.to).set('reportType', query.reportType);
    return this.http.get<ApiResponse<AdminReport>>(this.url('admin/reports'), { params });
  }
}
