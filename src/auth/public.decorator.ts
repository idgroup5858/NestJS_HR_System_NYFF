import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Tokensiz ochiq endpoint (login, terminal push va h.k.). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
