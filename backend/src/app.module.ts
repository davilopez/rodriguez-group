import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AuthController } from './auth/auth.controller';
import { UsersController } from './users/users.controller';
import { AuditController } from './audit/audit.controller';
import { AgreementsController } from './agreements/agreements.controller';
import { ImportController } from './import/import.controller';
import { InboxController } from './inbox/inbox.controller';
import { OpportunitiesController } from './opportunities/opportunities.controller';
import { LabelsController } from './labels/labels.controller';
import { CategoriesController } from './categories/categories.controller';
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
    UsersController,
    AuditController,
    AgreementsController,
    ImportController,
    InboxController,
    OpportunitiesController,
    LabelsController,
    CategoriesController,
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
