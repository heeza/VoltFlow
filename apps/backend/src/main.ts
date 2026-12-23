import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { loadDotEnvFile } from './config/load-dot-env';

async function bootstrap() {
  loadDotEnvFile();
  // Open live-status streams must not hold up a restart.
  const app = await NestFactory.create(AppModule, { forceCloseConnections: true });
  configureApp(app);
  // Containers stop with SIGTERM: finish worker shutdown and close the pools before exiting.
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`VoltFlow API running on http://localhost:${port}/api/v1`);
}

bootstrap();
