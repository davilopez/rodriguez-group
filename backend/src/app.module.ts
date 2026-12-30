import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AuthController } from './auth/auth.controller';
import { DashboardController } from './dashboard/dashboard.controller';
import { ClientsController } from './clients/clients.controller';
import { ProvidersController } from './providers/providers.controller';
import { ProductsController } from './products/products.controller';
import { OrdersController } from './orders/orders.controller';
import { LotsController } from './lots/lots.controller';
import { ShipmentsController } from './shipments/shipments.controller';
import { ClaimsController } from './claims/claims.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [
    AuthController,
    DashboardController,
    ClientsController,
    ProvidersController,
    ProductsController,
    OrdersController,
    LotsController,
    ShipmentsController,
    ClaimsController,
  ],
})
export class AppModule {}
