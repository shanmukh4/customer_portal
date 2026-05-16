import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';

export interface Invoice {
  invoiceNo: string;
  billDate: string;
  amount: string;
  currency: string;
  billType: string;
}

export interface Aging {
  docNo: string;
  amount: string;
  dueDate: string;
  billDate: string;
  daysOverdue: number;
  agingBucket?: string;
}

export interface Memo {
  docNo: string;
  billDate: string;
  amount: string;
  currency: string;
  docType: string;
}

export interface FinanceResponse<T> {
  data: T[];
  message: string;
}

export interface SalesResponse {
  total: string;
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class FinanceService {
  constructor(private http: HttpClient) {}

  /**
   * Fetch Invoices from SAP via SOAP service
   * Service: ZWS_INVOICE_SDR
   * Function: ZCP_FM_CUST_INVOICE
   */
  getInvoices(customerId: string): Observable<FinanceResponse<Invoice>> {
    return this.http
      .post<FinanceResponse<Invoice>>('/api/finance/invoices', { customerId })
      .pipe(
        map((response) => ({
          data: response.data || [],
          message: response.message || 'Invoices retrieved',
        })),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Failed to fetch invoices';
          return throwError(() => ({ message }));
        })
      );
  }

  /**
   * Fetch Aging from SAP via SOAP service
   * Service: ZWS_AGING_SDR
   * Function: ZCP_FM_CUST_AGING
   */
  getAging(customerId: string): Observable<FinanceResponse<Aging>> {
    return this.http
      .post<FinanceResponse<Aging>>('/api/finance/aging', { customerId })
      .pipe(
        map((response) => ({
          data: response.data || [],
          message: response.message || 'Aging data retrieved',
        })),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Failed to fetch aging data';
          return throwError(() => ({ message }));
        })
      );
  }

  /**
   * Fetch Credit/Debit Memos from SAP via SOAP service
   * Service: ZWS_MEMO_SDR
   * Function: ZCP_FM_CUST_MEMO
   */
  getMemos(customerId: string): Observable<FinanceResponse<Memo>> {
    return this.http
      .post<FinanceResponse<Memo>>('/api/finance/memos', { customerId })
      .pipe(
        map((response) => ({
          data: response.data || [],
          message: response.message || 'Memos retrieved',
        })),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Failed to fetch memos';
          return throwError(() => ({ message }));
        })
      );
  }

  /**
   * Fetch Sales Summary from SAP via SOAP service
   * Service: ZWS_SALES_SUM_SDR
   * Function: ZCP_FM_CUST_SALES_SUM
   */
  getSalesSummary(customerId: string): Observable<SalesResponse> {
    return this.http
      .post<SalesResponse>('/api/finance/sales-summary', { customerId })
      .pipe(
        map((response) => ({
          total: response.total || '0',
          message: response.message || 'Sales summary retrieved',
        })),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Failed to fetch sales summary';
          return throwError(() => ({ message }));
        })
      );
  }
}
