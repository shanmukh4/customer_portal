import { HttpClientModule } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule } from '@angular/platform-browser';
import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { DashboardComponent } from './dashboard/dashboard.component';
import { LoginComponent } from './login/login.component';
import { ProfileComponent } from './profile/profile.component';
import { FinanceComponent } from './finance/finance.component';
import { InvoiceComponent } from './finance/invoice/invoice.component';
import { FinanceService } from './finance/finance.service';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { NgChartsModule } from 'ng2-charts';

@NgModule({
  declarations: [AppComponent, LoginComponent, DashboardComponent, ProfileComponent, FinanceComponent, InvoiceComponent, SidebarComponent],
  imports: [BrowserModule, AppRoutingModule, FormsModule, ReactiveFormsModule, HttpClientModule, NgChartsModule],
  providers: [FinanceService],
  bootstrap: [AppComponent],
})
export class AppModule {}
