import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { LocationsService } from './locations.service';

/** No `:vehicleId` in these paths, so ownership is checked inside the service. */
@Controller('locations')
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  @Get()
  list(@CurrentUserId() userId: string) {
    return this.locations.list(userId);
  }

  @Post()
  create(@CurrentUserId() userId: string, @Body() body: unknown) {
    return this.locations.create(userId, body);
  }

  @Patch(':locationId')
  update(@CurrentUserId() userId: string, @Param('locationId') locationId: string, @Body() body: unknown) {
    return this.locations.update(userId, locationId, body);
  }

  @Delete(':locationId')
  remove(@CurrentUserId() userId: string, @Param('locationId') locationId: string) {
    return this.locations.remove(userId, locationId);
  }
}
