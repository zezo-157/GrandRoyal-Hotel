import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Principal } from '../auth/auth.types';
import { MaintenanceIssue, Room, Staff } from '../database/entities';
import { IssueStatus, Role, RoomStatus } from '../database/enums';
import { HousekeepingService } from '../housekeeping/housekeeping.service';

export const PRIORITIES = ['Low', 'Medium', 'High'] as const;
const REPAIRERS = [Role.Maintenance, Role.Staff] as string[];
const OPEN = [IssueStatus.Open, IssueStatus.Assigned, IssueStatus.InProgress];
/** Allowed moves. Staying on the same status (just changing priority/assignee) is always fine. */
const NEXT: Record<IssueStatus, IssueStatus[]> = {
  [IssueStatus.Open]: [IssueStatus.Assigned, IssueStatus.InProgress, IssueStatus.Resolved],
  [IssueStatus.Assigned]: [IssueStatus.Open, IssueStatus.InProgress, IssueStatus.Resolved],
  [IssueStatus.InProgress]: [IssueStatus.Resolved],
  [IssueStatus.Resolved]: [IssueStatus.Closed],
  [IssueStatus.Closed]: [],
};

@Injectable()
export class MaintenanceService {
  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly housekeeping: HousekeepingService) {}

  private async assertRepairer(m: EntityManager, staffId: number) {
    const s = await m.getRepository(Staff).findOne({ where: { staffId } });
    if (!s || s.employmentStatus !== 'Active' || !REPAIRERS.includes(s.role))
      throw new UnprocessableEntityException({ code: 'INVALID_STAFF', message: 'Choose an active maintenance staff member.' });
  }

  private async withRooms(rows: MaintenanceIssue[]) {
    if (!rows.length) return [];
    const rooms: { room_id: number; room_number: string }[] = await this.ds.query('SELECT room_id, room_number FROM room WHERE room_id = ANY($1)', [[...new Set(rows.map(r => r.roomId))]]);
    const num = new Map(rooms.map(r => [r.room_id, r.room_number]));
    return rows.map(r => ({ ...r, roomNumber: num.get(r.roomId) }));
  }

  async report(user: Principal, body: { roomId: number; description: string; priority: string; assignedStaffId?: number }) {
    const id = await this.ds.transaction(async tx => {
      const room = await tx.getRepository(Room).createQueryBuilder('r').setLock('pessimistic_write', undefined, ['r']).where('r.room_id = :id', { id: body.roomId }).getOne();
      if (!room) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Room not found.' });
      if (body.assignedStaffId) await this.assertRepairer(tx, body.assignedStaffId);
      const repo = tx.getRepository(MaintenanceIssue);
      const issue = await repo.save(repo.create({
        roomId: room.roomId, reportedByStaffId: user.subjectId, description: body.description.trim(), priority: body.priority,
        assignedStaffId: body.assignedStaffId ?? null, status: body.assignedStaffId ? IssueStatus.Assigned : IssueStatus.Open,
      }));
      // Take the room out of service, unless a guest is sleeping in it right now (then it is handled after check-out).
      if (room.status !== RoomStatus.Occupied) await tx.getRepository(Room).update(room.roomId, { status: RoomStatus.Maintenance });
      return issue.issueId;
    });
    return (await this.withRooms([(await this.ds.getRepository(MaintenanceIssue).findOne({ where: { issueId: id } }))!]))[0];
  }

  async mine(user: Principal) {
    const rows = await this.ds.getRepository(MaintenanceIssue).find({
      where: [{ assignedStaffId: user.subjectId }, { reportedByStaffId: user.subjectId }], order: { issueId: 'DESC' }, take: 200 });
    return this.withRooms(rows);
  }

  async all() { return this.withRooms(await this.ds.getRepository(MaintenanceIssue).find({ order: { issueId: 'DESC' }, take: 500 })); }

  async update(user: Principal, issueId: number, body: { status: IssueStatus; priority?: string; assignedStaffId?: number | null }) {
    const manager = user.role === Role.Admin || user.role === Role.Maintenance;
    await this.ds.transaction(async tx => {
      const issue = await tx.getRepository(MaintenanceIssue).createQueryBuilder('i').setLock('pessimistic_write').where('i.issue_id = :issueId', { issueId }).getOne();
      if (!issue) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Issue not found.' });
      // Other staff may only touch issues assigned to them.
      if (!manager && issue.assignedStaffId !== user.subjectId) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Issue not found.' });
      if (body.status !== issue.status && !NEXT[issue.status].includes(body.status))
        throw new ConflictException({ code: 'INVALID_TRANSITION', message: `An issue cannot go from ${issue.status} to ${body.status}.` });
      // Only managers may reassign or unassign.
      const reassign = body.assignedStaffId !== undefined && body.assignedStaffId !== issue.assignedStaffId;
      if (reassign && !manager) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only a manager can change the assignment.' });
      const assignee = body.assignedStaffId === undefined ? issue.assignedStaffId : body.assignedStaffId;
      if (reassign && assignee) await this.assertRepairer(tx, assignee);
      if (body.status === IssueStatus.Assigned && !assignee) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'Assign a staff member before using the Assigned status.' });
      if (assignee && body.status === IssueStatus.Open) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'An assigned issue cannot be Open; use Assigned.' });
      await tx.getRepository(MaintenanceIssue).update(issueId, { status: body.status, assignedStaffId: assignee, ...(body.priority ? { priority: body.priority } : {}) });

      if (body.status === IssueStatus.Resolved && issue.status !== IssueStatus.Resolved) {
        // Fixed: if no other repair is pending on this room, it needs a clean + inspection before guests return.
        const others = await tx.getRepository(MaintenanceIssue).count({ where: OPEN.map(s => ({ roomId: issue.roomId, status: s })) });
        const room = (await tx.getRepository(Room).findOne({ where: { roomId: issue.roomId } }))!;
        if (others === 0 && room.status === RoomStatus.Maintenance) {
          await tx.getRepository(Room).update(room.roomId, { status: RoomStatus.Cleaning });
          await this.housekeeping.autoAssign(tx, room.roomId);
        }
      }
    });
    return (await this.withRooms([(await this.ds.getRepository(MaintenanceIssue).findOne({ where: { issueId } }))!]))[0];
  }
}
