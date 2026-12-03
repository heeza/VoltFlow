import { Injectable } from '@nestjs/common';

export interface HttpRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

export interface HttpResponse {
  status: number;
  body: string;
}

export interface HttpTransport {
  request(input: HttpRequest): Promise<HttpResponse>;
}

@Injectable()
export class FetchHttpTransport implements HttpTransport {
  async request(input: HttpRequest): Promise<HttpResponse> {
    const response = await fetch(input.url, {
      method: input.method,
      headers: input.headers,
      body: input.body,
    });
    return { status: response.status, body: await response.text() };
  }
}
