import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Principal } from '../auth/auth.types';
import { CleaningTask, Room, Staff } from '../database/entities';
import { Role, RoomStatus, TaskStatus } from '../database/enums';

const CLEANERS = [Role.Housekeeping, Role.Staff] as string[];

/** Row -> JSON the frontend expects (+ roomNumber so screens can show it without another call). */
const view = (t: CleaningTask, roomNumber?: string) => ({ ...t, ...(roomNumber ? { roomNumber } : {}) });

@Injectable()
export class HousekeepingService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** Give the room to the active housekeeper with the fewest open tasks (nobody available = the manager assigns later). */
  async autoAssign(m: EntityManager, roomId: number): Promise<CleaningTask | null> {
    const open = await m.getRepository(CleaningTask).exist({ where: [{ roomId, status: TaskStatus.Pending }, { roomId, status: TaskStatus.InProgress }] });
    if (open) return null;
    const rows = await m.query(
      `SELECT s.staff_id FROM staff s
       LEFT JOIN cleaning_task t ON t.staff_id = s.staff_id AND t.status <> 'Completed'
       WHERE s.role = $1 AND s.employment_status = 'Active'
       GROUP BY s.staff_id ORDER BY COUNT(t.task_id), s.staff_id LIMIT 1`, [Role.Housekeeping]);
    if (!rows.length) return null;
    const repo = m.getRepository(CleaningTask);
    return repo.save(repo.create({ roomId, staffId: rows[0].staff_id, scheduledAt: new Date(), completedAt: null, status: TaskStatus.Pending }));
  }

  async mine(user: Principal) {
    const rows = await this.ds.getRepository(CleaningTask).createQueryBuilder('t')
      .innerJoin(Room, 'r', 'r.room_id = t.room_id').addSelect('r.room_number', 'room_number')
      .where('t.staff_id = :id', { id: user.subjectId })
      // open tasks first (soonest first), then recently finished ones
      .orderBy(`CASE WHEN t.status = 'Completed' THEN 1 ELSE 0 END`, 'ASC').addOrderBy('t.scheduled_at', 'ASC').limit(100).getRawAndEntities();
    return rows.entities.map((t, i) => view(t, rows.raw[i].room_number));
  }

  async create(body: { roomId: number; staffId: number; scheduledAt: string }) {
    const when = new Date(body.scheduledAt);
    if (Number.isNaN(when.getTime())) throw new UnprocessableEntityException({ code: 'VALIDATION_ERROR', message: 'scheduledAt must be a valid date-time.' });
    return this.ds.transaction(async tx => {
      const room = await tx.getRepository(Room).createQueryBuilder('r').setLock('pessimistic_write', undefined, ['r']).where('r.room_id = :id', { id: body.roomId }).getOne();
      if (!room) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Room not found.' });
      const staff = await tx.getRepository(Staff).findOne({ where: { staffId: body.staffId } });
      if (!staff || staff.employmentStatus !== 'Active' || !CLEANERS.includes(staff.role))
        throw new UnprocessableEntityException({ code: 'INVALID_STAFF', message: 'Choose an active housekeeping staff member.' });
      if (await tx.getRepository(CleaningTask).exist({ where: [{ roomId: room.roomId, status: TaskStatus.Pending }, { roomId: room.roomId, status: TaskStatus.InProgress }] }))
        throw new ConflictException({ code: 'TASK_EXISTS', message: 'This room already has an open cleaning task.' });
      const repo = tx.getRepository(CleaningTask);
      const task = await repo.save(repo.create({ roomId: room.roomId, staffId: staff.staffId, scheduledAt: when, completedAt: null, status: TaskStatus.Pending }));
      if (room.status === RoomStatus.Available) await tx.getRepository(Room).update(room.roomId, { status: RoomStatus.Cleaning });
      return view(task, room.roomNumber);
    });
  }

  /** The assigned housekeeper (or an admin) finishes the task. Room becomes Available only if the inspection passed. */
  async complete(user: Principal, taskId: number, inspectionPassed: boolean) {
    return this.ds.transaction(async tx => {
      const task = await tx.getRepository(CleaningTask).createQueryBuilder('t').setLock('pessimistic_write').where('t.task_id = :taskId', { taskId }).getOne();
      if (!task || (user.role !== Role.Admin && task.staffId !== user.subjectId))
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Task not found.' });
      if (task.status === TaskStatus.Completed) throw new ConflictException({ code: 'TASK_ALREADY_COMPLETED', message: 'This task is already completed.' });
      const room = (await tx.getRepository(Room).createQueryBuilder('r').setLock('pessimistic_write', undefined, ['r']).where('r.room_id = :id', { id: task.roomId }).getOne())!;
      await tx.getRepository(CleaningTask).update(task.taskId, { status: TaskStatus.Completed, completedAt: new Date() });
      if (inspectionPassed) {
        // A room with a broken AC etc. stays out of service even if it is clean.
        if (room.status === RoomStatus.Cleaning || room.status === RoomStatus.Reserved) await tx.getRepository(Room).update(room.roomId, { status: RoomStatus.Available });
      } else {
        // Failed inspection: the room stays in Cleaning and the same person must clean it again.
        const repo = tx.getRepository(CleaningTask);
        await repo.save(repo.create({ roomId: room.roomId, staffId: task.staffId, scheduledAt: new Date(), completedAt: null, status: TaskStatus.Pending }));
      }
      const fresh = (await tx.getRepository(CleaningTask).findOne({ where: { taskId } }))!;
      return view(fresh, room.roomNumber);
    });
  }
}
