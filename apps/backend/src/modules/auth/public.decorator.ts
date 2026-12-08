import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'voltflow:isPublic';

/** Opt a route (or controller) out of the global bearer-token guard. Use sparingly. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);
