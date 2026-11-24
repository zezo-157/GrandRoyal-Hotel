// Every database table, as a class. Property names = JSON names the frontend expects;
// the snake_case naming strategy turns them into column names (fullName -> full_name).
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, OneToOne, PrimaryGeneratedColumn, Relation } from 'typeorm';
import { BookingStatus, IssueStatus, PaymentStatus, RefundStatus, RequestStatus, RoomStatus, TaskStatus } from './enums';
import { moneyTransformer } from './transformers';

const money = { type: 'numeric', precision: 12, scale: 2, transformer: moneyTransformer } as const;
const when = { type: 'timestamptz' } as const;

@Entity('nationality')
export class Nationality {
  @PrimaryGeneratedColumn() nationalityId!: number;
  @Column({ length: 120, unique: true }) countryName!: string;
}

@Entity('guest')
export class Guest {
  @PrimaryGeneratedColumn() guestId!: number;
  @Column({ length: 160 }) fullName!: string;
  @Column({ length: 254, unique: true }) email!: string;
  @Column({ length: 40 }) phone!: string;
  /** Never sent to the browser (select:false = not loaded unless asked for). */
  @Column({ length: 255, select: false }) passwordHash!: string;
  @Column() nationalityId!: number;
  @ManyToOne(() => Nationality, { eager: true }) @JoinColumn({ name: 'nationality_id' }) nationality!: Relation<Nationality>;
}

@Entity('staff')
export class Staff {
  @PrimaryGeneratedColumn() staffId!: number;
  @Column({ length: 160 }) fullName!: string;
  @Column({ length: 254, unique: true }) email!: string;
  @Column({ length: 40 }) phone!: string;
  @Column({ length: 255, select: false }) passwordHash!: string;
  /** Admin | Receptionist | Housekeeping | Maintenance | Staff */
  @Column({ length: 60 }) role!: string;
  /** Not in the ERD: job title shown in the staff screens (the form has a free-text "position"). */
  @Column({ type: 'varchar', length: 120, nullable: true }) position!: string | null;
  @Column({ length: 40 }) employmentStatus!: string;
}

/** One row per issued refresh token. Only a SHA-256 hash is stored; rotated on every refresh. */
@Entity('refresh_token')
export class RefreshToken {
  @PrimaryGeneratedColumn() tokenId!: number;
  @Index({ unique: true }) @Column({ length: 64 }) tokenHash!: string;
  @Column({ type: 'int', nullable: true }) guestId!: number | null;
  @Column({ type: 'int', nullable: true }) staffId!: number | null;
  @Column(when) expiresAt!: Date;
  @Column({ ...when, nullable: true }) revokedAt!: Date | null;
  @CreateDateColumn(when) createdAt!: Date;
}

/** One row per "forgot password" request. Only a SHA-256 hash of the emailed token is stored; single use. */
@Entity('password_reset_token')
export class PasswordResetToken {
  @PrimaryGeneratedColumn() resetId!: number;
  @Index({ unique: true }) @Column({ length: 64 }) tokenHash!: string;
  @Column({ type: 'int', nullable: true }) guestId!: number | null;
  @Column({ type: 'int', nullable: true }) staffId!: number | null;
  @Column(when) expiresAt!: Date;
  @Column({ ...when, nullable: true }) usedAt!: Date | null;
  @CreateDateColumn(when) createdAt!: Date;
}

@Entity('contact_message')
export class ContactMessage {
  @PrimaryGeneratedColumn() messageId!: number;
  @Column({ length: 160 }) fullName!: string;
  @Column({ length: 254 }) email!: string;
  @Column({ type: 'varchar', length: 40, nullable: true }) phone!: string | null;
  @Column({ length: 200 }) subject!: string;
  @Column('text') message!: string;
  @CreateDateColumn(when) createdAt!: Date;
}

@Entity('hotel_policy')
export class HotelPolicy {
  @PrimaryGeneratedColumn() policyId!: number;
  @Column({ length: 80 }) policyType!: string;
  @Column('text') policyText!: string;
  @Column({ default: true }) isActive!: boolean;
}

@Entity('room_type')
export class RoomType {
  @PrimaryGeneratedColumn() roomTypeId!: number;
  @Column({ length: 120 }) typeName!: string;
  @Column() capacity!: number;
  @Column(money) basePrice!: number;
}

@Entity('room')
export class Room {
  @PrimaryGeneratedColumn() roomId!: number;
  @Column({ length: 30, unique: true }) roomNumber!: string;
  @Column() floor!: number;
  @Column({ type: 'varchar', length: 40 }) status!: RoomStatus;
  /** false = deactivated (soft delete). Hidden from guests, kept for history. */
  @Column({ default: true }) isActive!: boolean;
  @Column() roomTypeId!: number;
  @ManyToOne(() => RoomType, { eager: true }) @JoinColumn({ name: 'room_type_id' }) roomType!: Relation<RoomType>;
}

@Entity('discount')
export class Discount {
  @PrimaryGeneratedColumn() discountId!: number;
  @Column({ length: 80, unique: true }) code!: string;
  /** Percentage | Fixed */
  @Column({ length: 40 }) discountType!: string;
  @Column(money) discountValue!: number;
  @Column({ type: 'date' }) validFrom!: string;
  @Column({ type: 'date' }) validTo!: string;
}

@Entity('booking')
@Index(['guestId', 'checkInDate', 'checkOutDate'])
@Index(['roomId', 'checkInDate', 'checkOutDate'])
export class Booking {
  @PrimaryGeneratedColumn() bookingId!: number;
  @Column() guestId!: number;
  @Column() roomId!: number;
  @Column({ type: 'date' }) checkInDate!: string;
  @Column({ type: 'date' }) checkOutDate!: string;
  @Column({ type: 'varchar', length: 40 }) bookingStatus!: BookingStatus;
  @Column() guestsCount!: number;
  @Column(money) priceAtBooking!: number;
  @Column({ type: 'int', nullable: true }) discountId!: number | null;
  /** Not in the ERD: used to release unpaid (Pending) bookings after a while. */
  @CreateDateColumn(when) createdAt!: Date;
  /** Not in the ERD: the guest's notes from the booking form. */
  @Column({ type: 'text', nullable: true }) specialRequests!: string | null;
  /** Not in the ERD: why the guest cancelled (shown to staff). */
  @Column({ type: 'text', nullable: true }) cancellationReason!: string | null;
  /** Not in the ERD: ID/passport reference noted at check-in. select:false = never sent to guests or listings. */
  @Column({ type: 'varchar', length: 80, nullable: true, select: false }) idDocumentReference!: string | null;
  @ManyToOne(() => Guest, { eager: true }) @JoinColumn({ name: 'guest_id' }) guest!: Relation<Guest>;
  @ManyToOne(() => Room, { eager: true }) @JoinColumn({ name: 'room_id' }) room!: Relation<Room>;
  @ManyToOne(() => Discount, { nullable: true }) @JoinColumn({ name: 'discount_id' }) discount!: Relation<Discount> | null;
  @OneToMany(() => Payment, p => p.booking) payments!: Relation<Payment[]>;
}

@Entity('payment')
export class Payment {
  @PrimaryGeneratedColumn() paymentId!: number;
  @Index() @Column() bookingId!: number;
  @Column(money) amount!: number;
  @CreateDateColumn(when) paymentDate!: Date;
  @Column({ length: 60 }) method!: string;
  @Column({ type: 'varchar', length: 40 }) status!: PaymentStatus;
  @Column({ type: 'varchar', length: 255, nullable: true }) gatewayReference!: string | null;
  @ManyToOne(() => Booking, b => b.payments) @JoinColumn({ name: 'booking_id' }) booking!: Relation<Booking>;
}

@Entity('refund')
export class Refund {
  @PrimaryGeneratedColumn() refundId!: number;
  @Index() @Column() paymentId!: number;
  @Column(money) amount!: number;
  @CreateDateColumn(when) refundDate!: Date;
  @Column({ type: 'varchar', length: 40 }) status!: RefundStatus;
}

@Entity('invoice')
export class Invoice {
  @PrimaryGeneratedColumn() invoiceId!: number;
  /** unique = one invoice per booking */
  @Column({ unique: true }) bookingId!: number;
  @CreateDateColumn(when) issuedAt!: Date;
  @Column(money) subtotal!: number;
  @Column(money) taxAmount!: number;
  @Column(money) totalAmount!: number;
  @OneToOne(() => Booking) @JoinColumn({ name: 'booking_id' }) booking!: Relation<Booking>;
}

@Entity('cleaning_task')
@Index(['staffId', 'status'])
export class CleaningTask {
  @PrimaryGeneratedColumn() taskId!: number;
  @Column() roomId!: number;
  @Column() staffId!: number;
  @Column(when) scheduledAt!: Date;
  @Column({ ...when, nullable: true }) completedAt!: Date | null;
  @Column({ type: 'varchar', length: 40 }) status!: TaskStatus;
}

@Entity('maintenance_issue')
@Index(['roomId', 'status'])
export class MaintenanceIssue {
  @PrimaryGeneratedColumn() issueId!: number;
  @Column() roomId!: number;
  @Column() reportedByStaffId!: number;
  @Column({ type: 'int', nullable: true }) assignedStaffId!: number | null;
  @Column('text') description!: string;
  @Column({ length: 40 }) priority!: string;
  @Column({ type: 'varchar', length: 40 }) status!: IssueStatus;
  @CreateDateColumn(when) reportedAt!: Date;
}

@Entity('service_request')
@Index(['guestId', 'status'])
export class ServiceRequest {
  @PrimaryGeneratedColumn() requestId!: number;
  @Column() bookingId!: number;
  @Column() guestId!: number;
  @Column({ length: 80 }) requestType!: string;
  @Column('text') description!: string;
  @Column({ type: 'varchar', length: 40 }) status!: RequestStatus;
  @CreateDateColumn(when) requestedAt!: Date;
  @Column({ type: 'int', nullable: true }) assignedStaffId!: number | null;
  @ManyToOne(() => Guest, { eager: true }) @JoinColumn({ name: 'guest_id' }) guest!: Relation<Guest>;
}

@Entity('feedback')
export class Feedback {
  @PrimaryGeneratedColumn() feedbackId!: number;
  @Column() guestId!: number;
  @Column() bookingId!: number;
  @Column() rating!: number;
  @Column('text') comments!: string;
  @CreateDateColumn(when) submittedAt!: Date;
}

@Entity('chatbot_conversation')
export class ChatbotConversation {
  @PrimaryGeneratedColumn() conversationId!: number;
  @Column({ type: 'int', nullable: true }) guestId!: number | null;
  /** Not in the ERD: who may continue this chat (signed-in id, or a hash of the anonymous visitor's cookie). */
  @Index() @Column({ type: 'varchar', length: 80, nullable: true }) ownerKey!: string | null;
  @CreateDateColumn(when) startedAt!: Date;
  @Column({ length: 160 }) topic!: string;
}

@Entity('chatbot_message')
@Index(['conversationId', 'sentAt'])
export class ChatbotMessage {
  @PrimaryGeneratedColumn() messageId!: number;
  @Column() conversationId!: number;
  @Column({ length: 40 }) senderType!: string;
  @Column('text') messageText!: string;
  @CreateDateColumn(when) sentAt!: Date;
}

export const ALL_ENTITIES = [
  Nationality, Guest, Staff, RefreshToken, PasswordResetToken, ContactMessage, HotelPolicy, RoomType, Room, Discount, Booking,
  Payment, Refund, Invoice, CleaningTask, MaintenanceIssue, ServiceRequest, Feedback, ChatbotConversation, ChatbotMessage,
];
