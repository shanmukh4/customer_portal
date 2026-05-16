import { Component, OnInit, QueryList, ViewChildren } from '@angular/core';
import { forkJoin, finalize } from 'rxjs';
import { ThemeService } from '../services/theme.service';
import { DashboardService } from './dashboard.service';
import { ChartData, ChartOptions, ChartType } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';

interface SalesOrder {
  salesDoc: string;
  createdDate: string;
  netValue: string;
  currency: string;
  status: string;
}

interface Delivery {
  deliveryDoc: string;
  giDate: string;
  deliveryType: string;
}

interface Inquiry {
  inquiryDoc: string;
  createdDate: string;
  docType: string;
}

interface DateRange {
  start: string;
  end: string;
}

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
})
export class DashboardComponent implements OnInit {
  customerId = '';

  salesData: SalesOrder[] = [];
  deliveryData: Delivery[] = [];
  inquiryData: Inquiry[] = [];

  filteredSalesData: SalesOrder[] = [];
  filteredDeliveryData: Delivery[] = [];
  filteredInquiryData: Inquiry[] = [];

  pageSizes = [5, 10, 20];
  salesPageIndex = 0;
  salesPageSize = 5;
  deliveryPageIndex = 0;
  deliveryPageSize = 5;
  inquiryPageIndex = 0;
  inquiryPageSize = 5;

  salesSearch = '';
  deliverySearch = '';
  inquirySearch = '';

  salesDateRange: DateRange = { start: '', end: '' };
  deliveryDateRange: DateRange = { start: '', end: '' };
  inquiryDateRange: DateRange = { start: '', end: '' };
  analyticsDateRange: DateRange = { start: '', end: '' };

  activeSection: 'sales' | 'delivery' | 'inquiry' = 'sales';
  loading = true;
  errorMessage = '';
  
  showAnalytics = false;

  salesKpis = {
    totalOrders: 0,
    totalRevenue: 0,
    completedOrders: 0,
    pendingOrders: 0,
  };

  deliveryKpis = {
    totalDeliveries: 0,
    uniqueTypes: 0,
  };

  inquiryKpis = {
    totalInquiries: 0,
  };

  salesOrdersLineData: ChartData<'line'> = { labels: [], datasets: [] };
  salesRevenueBarData: ChartData<'bar'> = { labels: [], datasets: [] };
  salesRevenuePieData: ChartData<'pie'> = { labels: [], datasets: [] };
  salesStatusPieData: ChartData<'pie'> = { labels: [], datasets: [] };

  deliveryBarData: ChartData<'bar'> = { labels: [], datasets: [] };
  deliveryTypePieData: ChartData<'pie'> = { labels: [], datasets: [] };

  inquiriesLineData: ChartData<'line'> = { labels: [], datasets: [] };
  inquiryTypePieData: ChartData<'pie'> = { labels: [], datasets: [] };

  get chartOptions(): ChartOptions {
    const isDark = this.themeService.isDarkMode;
    const textColor = isDark ? '#f8f8f8' : '#000000';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.1)';

    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: textColor,
            font: {
              size: 12,
            },
          },
        },
        tooltip: {
          mode: 'index',
          intersect: false,
        },
      },
      scales: {
        x: {
          ticks: {
            color: textColor,
          },
          grid: {
            color: gridColor,
          },
        },
        y: {
          ticks: {
            color: textColor,
          },
          grid: {
            color: gridColor,
          },
        },
      },
      elements: {
        line: {
          borderWidth: 3,
          tension: 0.35,
        },
        point: {
          radius: 4,
          hoverRadius: 6,
        },
      },
    };
  }

  lineChartType: ChartType = 'line';
  barChartType: ChartType = 'bar';
  pieChartType: ChartType = 'pie';

  @ViewChildren(BaseChartDirective) chartDirectives?: QueryList<BaseChartDirective>;

  constructor(
    public themeService: ThemeService,
    private dashboardService: DashboardService
  ) {}

  private refreshCharts(): void {
    setTimeout(() => {
      this.chartDirectives?.forEach((chart) => chart.update());
    });
  }

  ngOnInit(): void {
    this.themeService.initTheme();
    this.loadDashboardData();
  }

  loadDashboardData(): void {
    this.loading = true;
    this.errorMessage = '';

    this.customerId = sessionStorage.getItem('user') || '';
    if (!this.customerId) {
      this.errorMessage = 'Customer ID not found. Please log in again.';
      this.loading = false;
      return;
    }

    forkJoin([
      this.dashboardService.getSalesOrders(this.customerId),
      this.dashboardService.getDeliveries(this.customerId),
      this.dashboardService.getInquiries(this.customerId),
    ])
      .pipe(
        finalize(() => {
          this.loading = false;
        })
      )
      .subscribe({
        next: ([salesResult, deliveryResult, inquiryResult]) => {
          this.salesData = (salesResult.data || []).map((item) => ({
            ...item,
            status: this.mapSalesStatus(item.status),
          }));
          this.deliveryData = deliveryResult.data || [];
          this.inquiryData = inquiryResult.data || [];

          this.applyAllFilters();
          this.refreshCharts();
        },
        error: () => {
          this.errorMessage =
            'Backend unavailable. Please try again later.';
        },
      });
  }

  retry(): void {
    this.loadDashboardData();
  }

  toggleAnalytics(): void {
    this.showAnalytics = !this.showAnalytics;
  }

  clearSalesDateRange(): void {
    this.salesDateRange = { start: '', end: '' };
    this.applySalesFilters();
    this.refreshCharts();
  }

  clearDeliveryDateRange(): void {
    this.deliveryDateRange = { start: '', end: '' };
    this.applyDeliveryFilters();
    this.refreshCharts();
  }

  clearInquiryDateRange(): void {
    this.inquiryDateRange = { start: '', end: '' };
    this.applyInquiryFilters();
    this.refreshCharts();
  }

  toggleSection(section: 'sales' | 'delivery' | 'inquiry'): void {
    this.activeSection = this.activeSection === section ? null as any : section;
  }

  isSectionActive(section: string): boolean {
    return this.activeSection === section;
  }

  onSalesSearchChange(): void {
    this.applySalesFilters();
  }

  onDeliverySearchChange(): void {
    this.applyDeliveryFilters();
  }

  onInquirySearchChange(): void {
    this.applyInquiryFilters();
  }

  onSalesDateChange(): void {
    this.applySalesFilters();
  }

  onDeliveryDateChange(): void {
    this.applyDeliveryFilters();
  }

  onInquiryDateChange(): void {
    this.applyInquiryFilters();
  }

  onAnalyticsDateChange(): void {
    this.applyAnalyticsFilters();
  }

  clearAnalyticsDateRange(): void {
    this.analyticsDateRange = { start: '', end: '' };
    this.applyAnalyticsFilters();
  }

  private applyAllFilters(): void {
    this.applySalesFilters();
    this.applyDeliveryFilters();
    this.applyInquiryFilters();
    this.applyAnalyticsFilters();
  }

  private parseDate(value: string): Date | null {
    if (!value) {
      return null;
    }

    const normalized = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
      return new Date(normalized);
    }
    if (/^\d{2}-\d{2}-\d{4}$/.test(normalized)) {
      const [day, month, year] = normalized.split('-');
      return new Date(`${year}-${month}-${day}`);
    }

    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private applySalesFilters(): void {
    const startDate = this.parseDate(this.salesDateRange.start);
    const endDate = this.parseDate(this.salesDateRange.end);

    this.filteredSalesData = this.salesData.filter((item) => {
      const searchTerm = this.salesSearch.toLowerCase();
      const itemDate = this.parseDate(item.createdDate);
      const dateMatches =
        (!startDate || (itemDate && itemDate >= startDate)) &&
        (!endDate || (itemDate && itemDate <= endDate));
      const textMatches =
        item.salesDoc.toLowerCase().includes(searchTerm) ||
        item.createdDate.toLowerCase().includes(searchTerm) ||
        item.netValue.toLowerCase().includes(searchTerm) ||
        item.currency.toLowerCase().includes(searchTerm) ||
        this.getSalesStatusLabel(item.status).toLowerCase().includes(searchTerm);
      return dateMatches && textMatches;
    });
    this.salesPageIndex = 0;
    this.updateSalesAnalytics();
  }

  private applyDeliveryFilters(): void {
    const startDate = this.parseDate(this.deliveryDateRange.start);
    const endDate = this.parseDate(this.deliveryDateRange.end);

    this.filteredDeliveryData = this.deliveryData.filter((item) => {
      const searchTerm = this.deliverySearch.toLowerCase();
      const itemDate = this.parseDate(item.giDate);
      const dateMatches =
        (!startDate || (itemDate && itemDate >= startDate)) &&
        (!endDate || (itemDate && itemDate <= endDate));
      const textMatches =
        item.deliveryDoc.toLowerCase().includes(searchTerm) ||
        item.giDate.toLowerCase().includes(searchTerm) ||
        item.deliveryType.toLowerCase().includes(searchTerm);
      return dateMatches && textMatches;
    });
    this.deliveryPageIndex = 0;
    this.updateDeliveryAnalytics();
  }

  private applyInquiryFilters(): void {
    const startDate = this.parseDate(this.inquiryDateRange.start);
    const endDate = this.parseDate(this.inquiryDateRange.end);

    this.filteredInquiryData = this.inquiryData.filter((item) => {
      const searchTerm = this.inquirySearch.toLowerCase();
      const itemDate = this.parseDate(item.createdDate);
      const dateMatches =
        (!startDate || (itemDate && itemDate >= startDate)) &&
        (!endDate || (itemDate && itemDate <= endDate));
      const textMatches =
        item.inquiryDoc.toLowerCase().includes(searchTerm) ||
        item.createdDate.toLowerCase().includes(searchTerm) ||
        item.docType.toLowerCase().includes(searchTerm);
      return dateMatches && textMatches;
    });
    this.inquiryPageIndex = 0;
    this.updateInquiryAnalytics();
  }

  private applyAnalyticsFilters(): void {
    // Filter sales data for analytics
    const analyticsStartDate = this.parseDate(this.analyticsDateRange.start);
    const analyticsEndDate = this.parseDate(this.analyticsDateRange.end);

    const filteredSalesForAnalytics = this.salesData.filter((item) => {
      const itemDate = this.parseDate(item.createdDate);
      return (!analyticsStartDate || (itemDate && itemDate >= analyticsStartDate)) &&
             (!analyticsEndDate || (itemDate && itemDate <= analyticsEndDate));
    });

    const filteredDeliveryForAnalytics = this.deliveryData.filter((item) => {
      const itemDate = this.parseDate(item.giDate);
      return (!analyticsStartDate || (itemDate && itemDate >= analyticsStartDate)) &&
             (!analyticsEndDate || (itemDate && itemDate <= analyticsEndDate));
    });

    const filteredInquiryForAnalytics = this.inquiryData.filter((item) => {
      const itemDate = this.parseDate(item.createdDate);
      return (!analyticsStartDate || (itemDate && itemDate >= analyticsStartDate)) &&
             (!analyticsEndDate || (itemDate && itemDate <= analyticsEndDate));
    });

    // Update analytics with filtered data
    this.updateSalesAnalytics(filteredSalesForAnalytics);
    this.updateDeliveryAnalytics(filteredDeliveryForAnalytics);
    this.updateInquiryAnalytics(filteredInquiryForAnalytics);
  }

  private updateSalesAnalytics(data?: SalesOrder[]): void {
    const visible = data || this.filteredSalesData;
    this.salesKpis.totalOrders = visible.length;
    this.salesKpis.totalRevenue = visible.reduce((sum, item) => sum + Number(item.netValue || '0'), 0);
    this.salesKpis.completedOrders = visible.filter((item) => this.getSalesStatusLabel(item.status) === 'COMPLETED').length;
    this.salesKpis.pendingOrders = visible.filter((item) => this.getSalesStatusLabel(item.status) !== 'COMPLETED').length;

    const orderCountsByDate = this.aggregateCountByDate(visible, 'createdDate');
    this.salesOrdersLineData = {
      labels: orderCountsByDate.map((item) => item.label),
      datasets: [
        {
          data: orderCountsByDate.map((item) => item.value),
          label: 'Orders',
          borderColor: '#d47e30',
          backgroundColor: 'rgba(212, 126, 48, 0.25)',
          tension: 0.35,
          fill: true,
        },
      ],
    };

    const revenueByDate = this.aggregateSumByDate(visible, 'createdDate');
    this.salesRevenueBarData = {
      labels: revenueByDate.map((item) => item.label),
      datasets: [
        {
          data: revenueByDate.map((item) => item.value),
          label: 'Revenue',
          backgroundColor: '#22c55e',
          borderColor: '#16a34a',
          borderWidth: 2,
        },
      ],
    };

    const statusStats = this.aggregateStatus(visible);
    this.salesStatusPieData = {
      labels: Object.keys(statusStats),
      datasets: [
        {
          data: Object.values(statusStats),
          backgroundColor: ['#22c55e', '#3b82f6', '#f59e0b', '#a855f7'],
        },
      ],
    };

    // Update the new pie chart data for analytics
    this.salesRevenuePieData = {
      labels: Object.keys(statusStats),
      datasets: [
        {
          data: Object.values(statusStats),
          backgroundColor: ['#22c55e', '#3b82f6', '#f59e0b', '#a855f7'],
        },
      ],
    };
    this.refreshCharts();
  }

  private updateDeliveryAnalytics(data?: Delivery[]): void {
    const visible = data || this.filteredDeliveryData;
    this.deliveryKpis.totalDeliveries = visible.length;
    this.deliveryKpis.uniqueTypes = new Set(visible.map((item) => item.deliveryType)).size;

    const deliveriesByDate = this.aggregateCountByDate(visible, 'giDate');
    this.deliveryBarData = {
      labels: deliveriesByDate.map((item) => item.label),
      datasets: [
        {
          data: deliveriesByDate.map((item) => item.value),
          label: 'Deliveries',
          backgroundColor: '#3b82f6',
          borderColor: '#2563eb',
          borderWidth: 2,
        },
      ],
    };

    const typeStats = this.aggregateCountByField(visible, 'deliveryType');
    this.deliveryTypePieData = {
      labels: Object.keys(typeStats),
      datasets: [
        {
          data: Object.values(typeStats),
          backgroundColor: ['#2563eb', '#f97316', '#10b981', '#6366f1'],
        },
      ],
    };
    this.refreshCharts();
  }

  private updateInquiryAnalytics(data?: Inquiry[]): void {
    const visible = data || this.filteredInquiryData;
    this.inquiryKpis.totalInquiries = visible.length;

    const inquiriesByDate = this.aggregateCountByDate(visible, 'createdDate');
    this.inquiriesLineData = {
      labels: inquiriesByDate.map((item) => item.label),
      datasets: [
        {
          data: inquiriesByDate.map((item) => item.value),
          label: 'Inquiries',
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.35)',
          tension: 0.35,
          fill: true,
          borderWidth: 3,
        },
      ],
    };

    const inquiryTypeStats = this.aggregateCountByField(visible, 'docType');
    this.inquiryTypePieData = {
      labels: Object.keys(inquiryTypeStats),
      datasets: [
        {
          data: Object.values(inquiryTypeStats),
          backgroundColor: ['#8b5cf6', '#ec4899', '#f59e0b', '#14b8a6'],
        },
      ],
    };
    this.refreshCharts();
  }

  private aggregateCountByDate(items: any[], dateKey: string) {
    const map: Record<string, number> = {};
    items.forEach((item) => {
      const label = item[dateKey] || 'Unknown';
      map[label] = (map[label] || 0) + 1;
    });
    return Object.entries(map)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  private aggregateSumByDate(items: any[], dateKey: string) {
    const map: Record<string, number> = {};
    items.forEach((item) => {
      const label = item[dateKey] || 'Unknown';
      const value = Number(String(item.netValue).replace(/[^0-9.-]+/g, '')) || 0;
      map[label] = (map[label] || 0) + value;
    });
    return Object.entries(map)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  private aggregateStatus(items: SalesOrder[]) {
    const map: Record<string, number> = {};
    items.forEach((item) => {
      const status = this.getSalesStatusLabel(item.status);
      map[status] = (map[status] || 0) + 1;
    });
    return map;
  }

  private aggregateCountByField(items: any[], field: string) {
    const map: Record<string, number> = {};
    items.forEach((item) => {
      const value = item[field] || 'Unknown';
      map[value] = (map[value] || 0) + 1;
    });
    return map;
  }

  private mapSalesStatus(status: string): string {
    const normalized = String(status || '').trim().toUpperCase();
    const mapping: { [key: string]: string } = {
      A: 'NEW',
      B: 'PARTIAL',
      C: 'COMPLETED',
      P: 'PARTIAL',
      PENDING: 'PARTIAL',
      OPEN: 'OPEN',
      CLOSED: 'COMPLETED',
    };
    return mapping[normalized] || status || 'UNKNOWN';
  }

  getSalesStatusLabel(status: string): string {
    return this.mapSalesStatus(status);
  }

  getSalesStatusClass(status: string): string {
    const label = this.getSalesStatusLabel(status).toUpperCase();
    if (label === 'NEW' || label === 'OPEN') {
      return 'status-open';
    }
    if (label === 'COMPLETED') {
      return 'status-closed';
    }
    return 'status-pending';
  }

  getRangeLabel(items: any[], pageIndex: number, pageSize: number): string {
    const total = items.length;
    if (total === 0) {
      return 'Showing 0 to 0 of 0 entries';
    }
    const start = pageIndex * pageSize + 1;
    const end = Math.min(total, start + pageSize - 1);
    return `Showing ${start} to ${end} of ${total} entries`;
  }

  changePage(section: 'sales' | 'delivery' | 'inquiry', direction: number): void {
    if (section === 'sales') {
      const pageCount = this.getPageCount(this.filteredSalesData, this.salesPageSize);
      this.salesPageIndex = Math.min(Math.max(this.salesPageIndex + direction, 0), pageCount - 1);
    } else if (section === 'delivery') {
      const pageCount = this.getPageCount(this.filteredDeliveryData, this.deliveryPageSize);
      this.deliveryPageIndex = Math.min(Math.max(this.deliveryPageIndex + direction, 0), pageCount - 1);
    } else {
      const pageCount = this.getPageCount(this.filteredInquiryData, this.inquiryPageSize);
      this.inquiryPageIndex = Math.min(Math.max(this.inquiryPageIndex + direction, 0), pageCount - 1);
    }
  }

  getPageCount(items: any[], pageSize: number): number {
    const safePageSize = pageSize || 1;
    return Math.max(Math.ceil((items.length || 0) / safePageSize), 1);
  }

  getPagedItems(items: any[], pageIndex: number, pageSize: number): any[] {
    const start = pageIndex * pageSize;
    return items.slice(start, start + pageSize);
  }

  onPageSizeChange(section: 'sales' | 'delivery' | 'inquiry', size: number): void {
    if (section === 'sales') {
      this.salesPageSize = size;
      this.salesPageIndex = 0;
    } else if (section === 'delivery') {
      this.deliveryPageSize = size;
      this.deliveryPageIndex = 0;
    } else {
      this.inquiryPageSize = size;
      this.inquiryPageIndex = 0;
    }
  }
}
