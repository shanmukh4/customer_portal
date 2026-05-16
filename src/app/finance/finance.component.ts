import { Component, OnInit } from '@angular/core';
import { forkJoin, finalize } from 'rxjs';
import { ThemeService } from '../services/theme.service';
import { FinanceService, Invoice, Aging, Memo } from './finance.service';
import { ChartData, ChartOptions } from 'chart.js';

interface DateRange {
  start: string;
  end: string;
}

@Component({
  selector: 'app-finance',
  templateUrl: './finance.component.html',
  styleUrls: ['./finance.component.css'],
})
export class FinanceComponent implements OnInit {
  customerId: string = '';

  // Raw data from SAP
  invoiceData: Invoice[] = [];
  agingData: Aging[] = [];
  memoData: Memo[] = [];
  totalSales: string = '0';

  // Pagination state
  pageSizes = [5, 10, 20];
  invoicePageIndex = 0;
  invoicePageSize = 5;
  agingPageIndex = 0;
  agingPageSize = 5;
  memoPageIndex = 0;
  memoPageSize = 5;

  // Filtered data for display (based on search)
  filteredInvoiceData: Invoice[] = [];
  filteredAgingData: Aging[] = [];
  filteredMemoData: Memo[] = [];

  // Chart data
  invoiceBarData: ChartData<'bar'> = { labels: [], datasets: [] };
  invoiceLineData: ChartData<'line'> = { labels: [], datasets: [] };
  memoBarData: ChartData<'bar'> = { labels: [], datasets: [] };

  // Search filters per section
  invoiceSearch = '';
  agingSearch = '';
  memoSearch = '';

  // Date ranges per section
  invoiceDateRange: DateRange = { start: '', end: '' };
  agingDateRange: DateRange = { start: '', end: '' };
  memoDateRange: DateRange = { start: '', end: '' };

  // State management
  activeSection: 'invoice' | 'aging' | 'memo' | 'sales' = 'invoice';
  loading = true;
  errorMessage = '';
  showAnalytics = false;
  analyticsDateRange: DateRange = { start: '', end: '' };

  constructor(
    private financeService: FinanceService,
    public themeService: ThemeService
  ) {}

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

  ngOnInit(): void {
    this.themeService.initTheme();
    this.loadFinanceData();
  }

  /**
   * Load all finance data in parallel using forkJoin
   */
  private loadFinanceData(): void {
    const customerId = sessionStorage.getItem('user');
    
    if (!customerId) {
      this.errorMessage = 'Customer ID not found. Please login again.';
      this.loading = false;
      return;
    }

    this.customerId = customerId;
    this.loading = true;
    this.errorMessage = '';

    forkJoin([
      this.financeService.getInvoices(customerId),
      this.financeService.getAging(customerId),
      this.financeService.getMemos(customerId),
      this.financeService.getSalesSummary(customerId),
    ])
      .pipe(
        finalize(() => {
          this.loading = false;
        })
      )
      .subscribe({
        next: ([invoiceResult, agingResult, memoResult, salesResult]) => {
          this.invoiceData = invoiceResult.data || [];
          this.agingData = this.normalizeAgingData(agingResult.data || []);
          this.memoData = memoResult.data || [];
          this.totalSales = salesResult.total || '0';

          // Initialize filtered data
          this.filteredInvoiceData = [...this.invoiceData];
          this.filteredAgingData = [...this.agingData];
          this.filteredMemoData = [...this.memoData];

          // Update analytics if shown
          if (this.showAnalytics) {
            this.updateAnalytics();
          }
        },
        error: (error) => {
          this.errorMessage =
            error?.message || 'Failed to load finance data. Please try again later.';
        },
      });
  }

  /**
   * Toggle active section (accordion behavior)
   * Only one section can be open at a time
   */
  toggleSection(section: 'invoice' | 'aging' | 'memo' | 'sales'): void {
    if (this.activeSection === section) {
      // Close if already open
      this.activeSection = null as any;
    } else {
      // Open new section (closes previous)
      this.activeSection = section;
    }
  }

  /**
   * Check if section is currently active/expanded
   */
  isSectionActive(section: string): boolean {
    return this.activeSection === section;
  }

  private normalizeAgingData(items: Aging[]): Aging[] {
    return items
      .map((item) => {
        const daysOverdue = this.getAgingDays(item.dueDate, item.billDate, item.daysOverdue);
        const due = this.parseDateString(item.dueDate);
        const bill = this.parseDateString(item.billDate);
        return {
          ...item,
          docNo: this.stripXmlTags(item.docNo),
          amount: this.normalizeAmount(item.amount),
          dueDate: due ? this.formatDateString(due) : item.dueDate,
          billDate: bill ? this.formatDateString(bill) : item.billDate,
          daysOverdue,
          agingBucket: item.agingBucket || this.getAgingBucket(daysOverdue),
        };
      })
      .sort((a, b) => b.daysOverdue - a.daysOverdue);
  }

  private stripXmlTags(value: string): string {
    if (!value) return '';
    // Extract both ZEILE and EBELP tag values and merge them
    const zeileMatch = value.match(/<ZEILE>([^<]*)<\/ZEILE>/);
    const ebelpMatch = value.match(/<EBELP>([^<]*)<\/EBELP>/);
    
    const zeile = zeileMatch ? zeileMatch[1].trim() : '';
    const ebelp = ebelpMatch ? ebelpMatch[1].trim() : '';
    
    // Merge the values with a hyphen separator
    if (zeile && ebelp) {
      return `${zeile}-${ebelp}`;
    }
    return zeile || ebelp || value;
  }

  private normalizeAmount(value: string): string {
    if (!value) {
      return '';
    }
    return String(value).trim().replace(/^-+/, '');
  }

  private getAgingDays(dueDate: string, billDate: string, fallback: number): number {
    const due = this.parseDateString(dueDate);
    const bill = this.parseDateString(billDate);

    if (!due || !bill) {
      return fallback ?? 0;
    }

    const diff = bill.getTime() - due.getTime();
    return Math.round(diff / (1000 * 60 * 60 * 24));
  }

  private parseDateString(value: string): Date | null {
    const raw = String(value || '').trim();
    if (!raw) {
      return null;
    }

    if (/^\d{8}$/.test(raw)) {
      return new Date(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`);
    }

    if (/^\d{14}$/.test(raw)) {
      return new Date(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(8, 10)}:${raw.slice(10, 12)}:${raw.slice(12, 14)}`);
    }

    if (/^\d{8}\s+\d{6}$/.test(raw)) {
      return new Date(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(9, 11)}:${raw.slice(11, 13)}:${raw.slice(13, 15)}`);
    }

    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
      return new Date(raw);
    }

    const dotMatch = raw.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
    if (dotMatch) {
      return new Date(`${dotMatch[3]}-${dotMatch[2]}-${dotMatch[1]}`);
    }

    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private formatDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private getAgingBucket(daysOverdue: number): string {
    if (daysOverdue < 0) {
      return 'Pre-due';
    }
    if (daysOverdue === 0) {
      return 'Current';
    }
    if (daysOverdue <= 30) {
      return '1-30';
    }
    if (daysOverdue <= 60) {
      return '31-60';
    }
    if (daysOverdue <= 90) {
      return '61-90';
    }
    return '90+';
  }

  /**
   * Filter invoice data based on search term and date range
   * Searches across all columns
   */
  onInvoiceSearchChange(): void {
    this.applyInvoiceFilters();
  }

  onInvoiceDateChange(): void {
    this.applyInvoiceFilters();
  }

  clearInvoiceDateRange(): void {
    this.invoiceDateRange = { start: '', end: '' };
    this.applyInvoiceFilters();
  }

  private applyInvoiceFilters(): void {
    const startDate = this.parseDate(this.invoiceDateRange.start);
    const endDate = this.parseDate(this.invoiceDateRange.end);

    this.filteredInvoiceData = this.invoiceData.filter((item) => {
      const searchTerm = this.invoiceSearch.toLowerCase();
      const itemDate = this.parseDate(item.billDate);
      const dateMatches =
        (!startDate || (itemDate && itemDate >= startDate)) &&
        (!endDate || (itemDate && itemDate <= endDate));
      const textMatches =
        item.invoiceNo.toLowerCase().includes(searchTerm) ||
        item.billDate.toLowerCase().includes(searchTerm) ||
        item.amount.toLowerCase().includes(searchTerm) ||
        item.currency.toLowerCase().includes(searchTerm) ||
        item.billType.toLowerCase().includes(searchTerm);
      return dateMatches && textMatches;
    });
    this.resetPagination('invoice');
  }

  /**
   * Filter aging data based on search term and date range
   * Searches across all columns
   */
  onAgingSearchChange(): void {
    this.applyAgingFilters();
  }

  onAgingDateChange(): void {
    this.applyAgingFilters();
  }

  clearAgingDateRange(): void {
    this.agingDateRange = { start: '', end: '' };
    this.applyAgingFilters();
  }

  private applyAgingFilters(): void {
    const startDate = this.parseDate(this.agingDateRange.start);
    const endDate = this.parseDate(this.agingDateRange.end);

    this.filteredAgingData = this.agingData.filter((item) => {
      const searchTerm = this.agingSearch.toLowerCase();
      const itemDate = this.parseDate(item.billDate);
      const dateMatches =
        (!startDate || (itemDate && itemDate >= startDate)) &&
        (!endDate || (itemDate && itemDate <= endDate));
      const textMatches =
        item.docNo.toLowerCase().includes(searchTerm) ||
        item.amount.toLowerCase().includes(searchTerm) ||
        item.dueDate.toLowerCase().includes(searchTerm) ||
        item.billDate.toLowerCase().includes(searchTerm) ||
        item.daysOverdue.toString().includes(searchTerm) ||
        (item.agingBucket || '').toLowerCase().includes(searchTerm);
      return dateMatches && textMatches;
    });
    this.resetPagination('aging');
  }

  /**
   * Filter memo data based on search term
   * Searches across all columns
   */
  onMemoSearchChange(): void {
    this.filteredMemoData = this.memoData.filter((item) => {
      const searchTerm = this.memoSearch.toLowerCase();
      return (
        item.docNo.toLowerCase().includes(searchTerm) ||
        item.billDate.toLowerCase().includes(searchTerm) ||
        item.amount.toLowerCase().includes(searchTerm) ||
        item.currency.toLowerCase().includes(searchTerm) ||
        item.docType.toLowerCase().includes(searchTerm)
      );
    });
    this.resetPagination('memo');
  }

  private resetPagination(section: 'invoice' | 'aging' | 'memo'): void {
    if (section === 'invoice') {
      this.invoicePageIndex = 0;
    } else if (section === 'aging') {
      this.agingPageIndex = 0;
    } else {
      this.memoPageIndex = 0;
    }
  }

  getPagedItems<T>(items: T[], pageIndex: number, pageSize: number): T[] {
    const start = pageIndex * pageSize;
    return items.slice(start, start + pageSize);
  }

  getPageCount(items: any[], pageSize: number): number {
    const safePageSize = pageSize || 1;
    return Math.max(Math.ceil((items.length || 0) / safePageSize), 1);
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

  changePage(section: 'invoice' | 'aging' | 'memo', direction: number): void {
    if (section === 'invoice') {
      const pageCount = this.getPageCount(this.filteredInvoiceData, this.invoicePageSize);
      this.invoicePageIndex = Math.min(Math.max(this.invoicePageIndex + direction, 0), pageCount - 1);
    } else if (section === 'aging') {
      const pageCount = this.getPageCount(this.filteredAgingData, this.agingPageSize);
      this.agingPageIndex = Math.min(Math.max(this.agingPageIndex + direction, 0), pageCount - 1);
    } else {
      const pageCount = this.getPageCount(this.filteredMemoData, this.memoPageSize);
      this.memoPageIndex = Math.min(Math.max(this.memoPageIndex + direction, 0), pageCount - 1);
    }
  }

  onPageSizeChange(section: 'invoice' | 'aging' | 'memo', size: number): void {
    if (section === 'invoice') {
      this.invoicePageSize = size;
      this.invoicePageIndex = 0;
    } else if (section === 'aging') {
      this.agingPageSize = size;
      this.agingPageIndex = 0;
    } else {
      this.memoPageSize = size;
      this.memoPageIndex = 0;
    }
  }

  /**
   * Convert memo doc type codes to readable format
   */
  getMemoTypeLabel(docType: string): string {
    const mapping: { [key: string]: string } = {
      G2: 'Credit Memo',
      L2: 'Debit Memo',
    };
    return mapping[docType] || docType;
  }

  /**
   * Check if days overdue, return true if positive
   */
  isOverdue(daysOverdue: number): boolean {
    return daysOverdue > 0;
  }

  /**
   * Toggle analytics view
   */
  toggleAnalytics(): void {
    this.showAnalytics = !this.showAnalytics;
    if (this.showAnalytics) {
      this.applyAnalyticsFilters();
    }
  }

  onAnalyticsDateChange(): void {
    this.applyAnalyticsFilters();
  }

  clearAnalyticsDateRange(): void {
    this.analyticsDateRange = { start: '', end: '' };
    this.applyAnalyticsFilters();
  }

  private applyAnalyticsFilters(): void {
    // Filter invoice data for analytics
    const analyticsStartDate = this.parseDate(this.analyticsDateRange.start);
    const analyticsEndDate = this.parseDate(this.analyticsDateRange.end);

    const filteredInvoicesForAnalytics = this.invoiceData.filter((item) => {
      const itemDate = this.parseDate(item.billDate);
      return (!analyticsStartDate || (itemDate && itemDate >= analyticsStartDate)) &&
             (!analyticsEndDate || (itemDate && itemDate <= analyticsEndDate));
    });

    const filteredMemosForAnalytics = this.memoData.filter((item) => {
      const itemDate = this.parseDate(item.billDate);
      return (!analyticsStartDate || (itemDate && itemDate >= analyticsStartDate)) &&
             (!analyticsEndDate || (itemDate && itemDate <= analyticsEndDate));
    });

    // Update analytics with filtered data
    this.updateInvoiceAnalytics(filteredInvoicesForAnalytics);
    this.updateInvoiceDateAnalytics(filteredInvoicesForAnalytics);
    this.updateMemoAnalytics(filteredMemosForAnalytics);
  }

  /**
   * Update analytics charts
   */
  private updateAnalytics(): void {
    this.updateInvoiceAnalytics();
    this.updateInvoiceDateAnalytics();
    this.updateMemoAnalytics();
  }

  private updateInvoiceAnalytics(data?: Invoice[]): void {
    const visible = data || this.filteredInvoiceData;
    const amountsByType = visible.reduce((acc, item) => {
      const type = item.billType || 'Unknown';
      acc[type] = (acc[type] || 0) + Number(item.amount || 0);
      return acc;
    }, {} as { [key: string]: number });

    this.invoiceBarData = {
      labels: Object.keys(amountsByType),
      datasets: [
        {
          data: Object.values(amountsByType),
          label: 'Invoice Amounts',
          backgroundColor: '#22c55e',
          borderColor: '#16a34a',
          borderWidth: 2,
        },
      ],
    };
  }

  private updateInvoiceDateAnalytics(data?: Invoice[]): void {
    const visible = data || this.filteredInvoiceData;
    const countsByDate = visible.reduce((acc, item) => {
      const date = item.billDate;
      if (date) {
        acc[date] = (acc[date] || 0) + 1;
      }
      return acc;
    }, {} as { [key: string]: number });

    // Sort dates
    const sortedDates = Object.keys(countsByDate).sort();

    this.invoiceLineData = {
      labels: sortedDates,
      datasets: [
        {
          data: sortedDates.map(date => countsByDate[date]),
          label: 'Invoice Count',
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.25)',
          tension: 0.35,
          fill: true,
        },
      ],
    };
  }

  private updateMemoAnalytics(data?: Memo[]): void {
    const visible = data || this.filteredMemoData;
    const amountsByType = visible.reduce((acc, item) => {
      const type = this.getMemoTypeLabel(item.docType);
      acc[type] = (acc[type] || 0) + Number(item.amount || 0);
      return acc;
    }, {} as { [key: string]: number });

    this.memoBarData = {
      labels: Object.keys(amountsByType),
      datasets: [
        {
          data: Object.values(amountsByType),
          label: 'Memo Amounts',
          backgroundColor: '#f59e0b',
          borderColor: '#d97706',
          borderWidth: 2,
        },
      ],
    };
  }

  private parseDate(value: string): Date | null {
    if (!value) return null;
    const normalized = value.trim();
    
    // Handle YYYY-MM-DD format
    if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
      return new Date(normalized);
    }

    // Handle DD.MM.YYYY or DD/MM/YYYY format
    const dotMatch = normalized.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
    if (dotMatch) {
      return new Date(`${dotMatch[3]}-${dotMatch[2]}-${dotMatch[1]}`);
    }

    // Handle YYYYMMDDHHMMSS format (SAP format)
    if (/^\d{14}$/.test(normalized)) {
      const year = normalized.slice(0, 4);
      const month = normalized.slice(4, 6);
      const day = normalized.slice(6, 8);
      return new Date(`${year}-${month}-${day}`);
    }

    // Handle YYYYMMDD format
    if (/^\d{8}$/.test(normalized)) {
      const year = normalized.slice(0, 4);
      const month = normalized.slice(4, 6);
      const day = normalized.slice(6, 8);
      return new Date(`${year}-${month}-${day}`);
    }

    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  /**
   * Retry loading data
   */
  retry(): void {
    this.loadFinanceData();
  }
}
