import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { loadDotEnvFile } from './config/load-dot-env';

async function bootstrap() {
  loadDotEnvFile();
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`VoltFlow API running on http://localhost:${port}/api/v1`);
}

bootstrap();
