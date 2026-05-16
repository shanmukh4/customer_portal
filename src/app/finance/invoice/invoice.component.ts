import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { Invoice } from '../finance.service';
import { InvoiceService } from './invoice.service';
import { ChartData, ChartOptions } from 'chart.js';

interface DateRange {
  start: string;
  end: string;
}

interface PdfDocument {
  invoiceNo: string;
  /** Sanitized blob URL for iframe */
  safeUrl?: SafeResourceUrl;
  /** Raw object URL — kept so we can revoke it on close */
  objectUrl?: string;
  base64?: string;
  error?: string;
}

@Component({
  selector: 'app-invoice',
  templateUrl: './invoice.component.html',
  styleUrls: ['./invoice.component.scss'],
})
export class InvoiceComponent implements OnChanges {
  @Input() invoices: Invoice[] = [];
  @Input() customerId = '';

  /** Expose Math so templates can call Math.ceil() */
  Math = Math;

  searchTerm = '';
  dateRange: DateRange = { start: '', end: '' };
  pageSizeOptions = [5, 10, 20];
  pageSize = 5;
  pageIndex = 0;
  filteredInvoices: Invoice[] = [];

  selectedInvoiceMap: Record<string, boolean> = {};
  selectAll = false;
  isLoadingPdf = false;
  previewOpen = false;
  previewTitle = '';
  previewDocuments: PdfDocument[] = [];

  invoiceBarData: ChartData<'bar'> = { labels: [], datasets: [] };
  invoiceLineData: ChartData<'line'> = { labels: [], datasets: [] };

  chartOptions: ChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom' },
      tooltip: { mode: 'index', intersect: false },
    },
    scales: {
      x: {
        ticks: { color: '#ffffff' },
        grid: { color: 'rgba(255,255,255,0.08)' },
      },
      y: {
        ticks: { color: '#ffffff' },
        grid: { color: 'rgba(255,255,255,0.08)' },
      },
    },
  };

  constructor(
    private invoiceService: InvoiceService,
    private sanitizer: DomSanitizer
  ) {}

  // ─── Getters ──────────────────────────────────────────────────────────────

  get selectedCount(): number {
    return Object.values(this.selectedInvoiceMap).filter(Boolean).length;
  }

  get hasSelection(): boolean {
    return this.selectedCount > 0;
  }

  // ─── Lifecycle ────────────────────────────────────────────────────────────

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['invoices']) {
      this.applyFilters();
      this.updateCharts();
    }
  }

  // ─── Filtering & Pagination ───────────────────────────────────────────────

  applyFilters(): void {
    const search = this.searchTerm.trim().toLowerCase();
    const start = this.parseDate(this.dateRange.start);
    const end = this.parseDate(this.dateRange.end);

    this.filteredInvoices = this.invoices.filter((invoice) => {
      const matchesSearch =
        search === '' ||
        invoice.invoiceNo.toLowerCase().includes(search) ||
        invoice.billType.toLowerCase().includes(search) ||
        invoice.currency.toLowerCase().includes(search);

      if (!matchesSearch) return false;

      const billDate = this.parseDate(invoice.billDate);
      if (billDate) {
        if (start && billDate < start) return false;
        if (end && billDate > end) return false;
      }
      return true;
    });

    this.pageIndex = 0;
    this.selectAll =
      this.filteredInvoices.length > 0 &&
      this.filteredInvoices.every((inv) => this.selectedInvoiceMap[inv.invoiceNo]);
  }

  toggleSelection(invoice: Invoice): void {
    this.selectedInvoiceMap[invoice.invoiceNo] = !this.selectedInvoiceMap[invoice.invoiceNo];
    this.selectAll =
      this.filteredInvoices.length > 0 &&
      this.filteredInvoices.every((item) => this.selectedInvoiceMap[item.invoiceNo]);
  }

  toggleSelectAll(): void {
    const active = !this.selectAll;
    this.selectAll = active;
    this.filteredInvoices.forEach((inv) => {
      this.selectedInvoiceMap[inv.invoiceNo] = active;
    });
  }

  clearSelection(): void {
    this.selectedInvoiceMap = {};
    this.selectAll = false;
  }

  getPagedInvoices(): Invoice[] {
    const start = this.pageIndex * this.pageSize;
    return this.filteredInvoices.slice(start, start + this.pageSize);
  }

  getRangeLabel(): string {
    const length = this.filteredInvoices.length;
    if (length === 0) return 'No invoices found';
    const start = this.pageIndex * this.pageSize + 1;
    const end = Math.min(start + this.pageSize - 1, length);
    return `${start} – ${end} of ${length}`;
  }

  changePage(direction: number): void {
    const safePageSize = this.pageSize || 1;
    const maxIndex = Math.max(
      Math.ceil((this.filteredInvoices.length || 0) / safePageSize) - 1,
      0
    );
    this.pageIndex = Math.min(Math.max(this.pageIndex + direction, 0), maxIndex);
  }

  clearDateRange(): void {
    this.dateRange = { start: '', end: '' };
    this.applyFilters();
  }

  // ─── Preview Modal ────────────────────────────────────────────────────────

  async previewSelected(): Promise<void> {
    const invoiceNos = this.filteredInvoices
      .filter((inv) => this.selectedInvoiceMap[inv.invoiceNo])
      .map((inv) => inv.invoiceNo);

    if (!invoiceNos.length) return;

    this.isLoadingPdf = true;
    this.previewDocuments = [];
    this.previewTitle =
      invoiceNos.length === 1 ? `Invoice ${invoiceNos[0]}` : 'Selected Invoices';

    const settled = await Promise.allSettled(
      invoiceNos.map((no) => this.loadInvoiceDocument(no))
    );

    this.previewDocuments = settled.map((result, i) =>
      result.status === 'fulfilled'
        ? result.value
        : { invoiceNo: invoiceNos[i], error: `Preview failed for invoice ${invoiceNos[i]}` }
    );

    this.isLoadingPdf = false;
    this.previewOpen = true;
  }

  closePreviewModal(): void {
    this.previewOpen = false;
    // Revoke all blob URLs to free memory
    this.previewDocuments.forEach((doc) => {
      if (doc.objectUrl) {
        URL.revokeObjectURL(doc.objectUrl);
      }
    });
    this.previewDocuments = [];
    this.isLoadingPdf = false;
  }

  // ─── Download ─────────────────────────────────────────────────────────────

  /**
   * Reliable cross-browser PDF download.
   * Appends a hidden <a> to the DOM, clicks it, then removes it.
   */
  downloadPdf(base64: string | undefined, invoiceNo: string): void {
    if (!base64) {
      console.warn('No base64 data available for', invoiceNo);
      return;
    }

    try {
      const cleanBase64 = this.padBase64(base64.replace(/\s+/g, ''));
      const byteChars = atob(cleanBase64);
      const byteArray = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteArray[i] = byteChars.charCodeAt(i);
      }

      const blob = new Blob([byteArray], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `Invoice_${invoiceNo}.pdf`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();

      // Clean up
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 200);
    } catch (err) {
      console.error('PDF download failed for', invoiceNo, err);
      alert(`Could not download PDF for invoice ${invoiceNo}. Please try again.`);
    }
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private async loadInvoiceDocument(invoiceNo: string): Promise<PdfDocument> {
    console.log('[InvoiceComponent] Loading PDF for:', invoiceNo);
    const response = await firstValueFrom(
      this.invoiceService.getInvoicePdf(this.customerId, invoiceNo)
    );

    const rawXml = response.rawResponse || '';
    // Prefer pre-extracted base64 from the server; fall back to client-side XML parsing
    const rawBase64 = response.base64 || this.extractBase64FromXml(rawXml);
    const base64 = this.padBase64(rawBase64.replace(/\s+/g, ''));

    console.log('[InvoiceComponent] Base64 length for', invoiceNo, ':', base64.length);

    if (!base64) {
      return { invoiceNo, error: `No PDF data returned for invoice ${invoiceNo}` };
    }

    // Build blob URL and sanitize it so Angular lets it through the iframe src binding
    const blob = this.base64ToBlob(base64);
    const objectUrl = URL.createObjectURL(blob);
    const safeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl);

    return { invoiceNo, safeUrl, objectUrl, base64 };
  }

  /**
   * Extract <EV_PDF_BASE64> from raw SOAP XML on the client side (fallback).
   */
  private extractBase64FromXml(xml: string): string {
    if (!xml) return '';
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'text/xml');
    const node =
      doc.getElementsByTagName('EV_PDF_BASE64')[0] ||
      doc.getElementsByTagName('EV_PDF')[0];
    return node?.textContent?.trim() || '';
  }

  /**
   * Ensure base64 string length is a multiple of 4 (RFC 4648 padding).
   */
  private padBase64(base64: string): string {
    const mod = base64.length % 4;
    if (mod === 0) return base64;
    return base64 + '='.repeat(4 - mod);
  }

  /**
   * Convert a clean, padded base64 string into a Blob.
   */
  private base64ToBlob(base64: string, mimeType = 'application/pdf'): Blob {
    const byteChars = atob(base64);
    const byteArray = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteArray[i] = byteChars.charCodeAt(i);
    }
    return new Blob([byteArray], { type: mimeType });
  }

  private parseDate(value: string): Date | null {
    if (!value) return null;
    const parsed = new Date(value);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  private updateCharts(): void {
    const invoices =
      this.filteredInvoices.length > 0 ? this.filteredInvoices : this.invoices;
    const labels = invoices.map((inv) => inv.invoiceNo || inv.billDate || '—');
    const amounts = invoices.map(
      (inv) => Number(inv.amount.replace(/[^0-9.-]+/g, '')) || 0
    );

    this.invoiceBarData = {
      labels,
      datasets: [
        {
          label: 'Invoice Amount',
          data: amounts,
          backgroundColor: '#5b8def',
        },
      ],
    };

    this.invoiceLineData = {
      labels,
      datasets: [
        {
          label: 'Invoice Amount Trend',
          data: amounts,
          borderColor: '#0f6cff',
          fill: false,
          tension: 0.3,
        },
      ],
    };
  }
}
