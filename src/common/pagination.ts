import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  /** 0 — hammasi (Excel eksport uchun). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  limit?: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** TypeORM `skip`/`take` qiymatlari. `limit = 0` — cheklovsiz. */
export function pageWindow(query: PageQueryDto, defaultLimit = 20) {
  const page = query.page ?? 1;
  const limit = query.limit ?? defaultLimit;
  return {
    page,
    limit,
    skip: limit === 0 ? undefined : (page - 1) * limit,
    take: limit === 0 ? undefined : limit,
  };
}
