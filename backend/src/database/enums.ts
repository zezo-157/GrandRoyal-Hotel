// Allowed values. They match the frontend contract (hotel-api.contract.ts) exactly.
export enum BookingStatus { Pending = 'Pending', Confirmed = 'Confirmed', CheckedIn = 'CheckedIn', CheckedOut = 'CheckedOut', Cancelled = 'Cancelled' }
export enum RoomStatus { Available = 'Available', Reserved = 'Reserved', Occupied = 'Occupied', Cleaning = 'Cleaning', Maintenance = 'Maintenance' }
export enum PaymentStatus { Pending = 'Pending', Authorized = 'Authorized', Paid = 'Paid', Failed = 'Failed', Refunded = 'Refunded', PartiallyRefunded = 'PartiallyRefunded' }
export enum RefundStatus { Pending = 'Pending', Processing = 'Processing', Succeeded = 'Succeeded', Failed = 'Failed' }
export enum TaskStatus { Pending = 'Pending', InProgress = 'InProgress', Completed = 'Completed' }
export enum IssueStatus { Open = 'Open', Assigned = 'Assigned', InProgress = 'InProgress', Resolved = 'Resolved', Closed = 'Closed' }
export enum RequestStatus { Pending = 'Pending', Assigned = 'Assigned', InProgress = 'InProgress', Completed = 'Completed', Cancelled = 'Cancelled' }

/** Who can log in. Guests are always 'Guest'; staff rows carry one of the others. */
export enum Role { Guest = 'Guest', Admin = 'Admin', Receptionist = 'Receptionist', Housekeeping = 'Housekeeping', Maintenance = 'Maintenance', Staff = 'Staff' }
