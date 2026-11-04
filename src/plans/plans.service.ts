import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { appError, notFound } from '../common/errors';
import { Staff } from '../staff/staff.entity';
import { CreatePlanDto, UpdatePlanDto } from './plan.dto';
import { Plan } from './plan.entity';

@Injectable()
export class PlansService {
  constructor(
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Staff) private readonly staff: Repository<Staff>,
  ) {}

  async findAll() {
    const plans = await this.plans.find({ order: { id: 'ASC' } });
    const counts: { planId: number; count: string }[] = await this.staff
      .createQueryBuilder('s')
      .select('s.planId', 'planId')
      .addSelect('COUNT(*)', 'count')
      .where('s.planId IS NOT NULL')
      .andWhere("s.status = 'active'")
      .groupBy('s.planId')
      .getRawMany();
    const byPlan = new Map(counts.map((row) => [Number(row.planId), Number(row.count)]));
    return plans.map((plan) => ({ ...plan, staffCount: byPlan.get(plan.id) ?? 0 }));
  }

  async findOne(id: number) {
    const plan = await this.plans.findOneBy({ id });
    if (!plan) throw notFound('Ish rejasi topilmadi');
    return plan;
  }

  create(dto: CreatePlanDto) {
    return this.plans.save(this.plans.create({ ...dto, workDays: [...dto.workDays].sort() }));
  }

  async update(id: number, dto: UpdatePlanDto) {
    const plan = await this.findOne(id);
    Object.assign(plan, dto);
    if (dto.workDays) plan.workDays = [...dto.workDays].sort();
    return this.plans.save(plan);
  }

  async remove(id: number) {
    const plan = await this.findOne(id);
    // Bo'shatilgan xodimlar ham rejaga bog'langan bo'lishi mumkin — ular ham hisobga olinadi
    if (await this.staff.existsBy({ planId: id })) {
      throw appError(HttpStatus.CONFLICT, 'PLAN_IN_USE', 'Ish rejasi xodimlarga biriktirilgan');
    }
    await this.plans.remove(plan);
  }
}
