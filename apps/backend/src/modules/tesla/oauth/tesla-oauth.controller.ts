import { Body, Controller, Get, Header, HttpCode, HttpException, Post, Query, Res } from '@nestjs/common';
import { CurrentUserId } from '../../auth/current-user.decorator';
import { Public } from '../../auth/public.decorator';
import { renderOauthCallbackHtml } from './oauth-callback-page';
import { TeslaOAuthError, TeslaOAuthService } from './tesla-oauth.service';

interface CallbackResponse {
  status(code: number): CallbackResponse;
  type(value: string): CallbackResponse;
  set(name: string, value: string): CallbackResponse;
  send(body: string): void;
}

@Controller('auth/tesla')
export class TeslaOAuthController {
  constructor(private readonly oauth: TeslaOAuthService) {}

  @Get('authorize')
  @Header('Cache-Control', 'no-store')
  async authorize(@CurrentUserId() userId: string) {
    // The user id comes from the verified bearer token. A `userId` query parameter is ignored.
    try {
      return await this.oauth.beginAuthorization({ userId });
    } catch (error) {
      throw toHttpException(error);
    }
  }

  // Tesla redirects the browser here, so there is no bearer token. The one-time `state` binds it to the authorize call.
  @Public()
  @Get('callback')
  async callbackGet(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Query('format') format: string | undefined,
    @Res() res: CallbackResponse,
  ): Promise<void> {
    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    if (oauthError) {
      res.status(400).type('text/html; charset=utf-8').send(renderOauthCallbackHtml({ kind: 'error', error: oauthError }));
      return;
    }
    try {
      const result = await this.oauth.completeAuthorization({ code: code ?? '', state: state ?? '' });
      if (format === 'json') {
        res.status(200).type('application/json; charset=utf-8').send(JSON.stringify(result));
        return;
      }
      res.status(200).type('text/html; charset=utf-8').send(renderOauthCallbackHtml({ kind: 'connected' }));
    } catch (error) {
      const mapped = describe(error);
      res.status(mapped.status).type('text/html; charset=utf-8').send(renderOauthCallbackHtml({ kind: 'error', error: mapped.error }));
    }
  }

  @Public()
  @Post('callback')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async callbackPost(@Body() body: { code?: string; state?: string }) {
    try {
      return await this.oauth.completeAuthorization({ code: body?.code ?? '', state: body?.state ?? '' });
    } catch (error) {
      throw toHttpException(error);
    }
  }
}

function toHttpException(error: unknown): HttpException {
  const mapped = describe(error);
  return new HttpException({ error: mapped.error }, mapped.status);
}

function describe(error: unknown): { status: number; error: string } {
  if (error instanceof TeslaOAuthError) return { status: error.httpStatus, error: error.code };
  return { status: 500, error: 'tesla_oauth_failed' };
}
